import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { GenVoraQueueError } from 'genvora/server'
import { createTestGenVora } from 'genvora/testing'
import {
  DEFAULT_JOB_ATTEMPTS,
  DEFAULT_QUEUE_NAME,
  GENVORA_JOB,
  ffmpegVersion,
  jobAttempts,
  pingRedis,
  toWorkerFailure,
  workerListenLine,
  type GenVoraQueueClient,
} from 'genvora/worker'

const packageRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const bin = path.join(packageRoot, 'bin/genvora.js')
const srcRoot = path.join(packageRoot, 'src')

// Copied from Filevora. This test must not import the filevora package.
// PROCESSING_QUEUE in packages/filevora/src/queue/processing-queue.ts.
const FILEVORA_QUEUE = 'filevora'
const FILEVORA_PROCESSING_QUEUE = 'filevora-processing'

function codeWithoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

function fakeQueue(name: string): GenVoraQueueClient & { added: { name: string; subjectId: string; attempts: number }[] } {
  const added: { name: string; subjectId: string; attempts: number }[] = []
  return {
    name,
    added,
    async add(jobName, data, opts) {
      added.push({ name: jobName, subjectId: data.subjectId, attempts: opts.attempts })
      return { id: 'job-1' }
    },
    async close() {},
  }
}

test('default queue name is genvora and is not a Filevora queue', () => {
  assert.equal(DEFAULT_QUEUE_NAME, 'genvora')
  assert.notEqual(DEFAULT_QUEUE_NAME, FILEVORA_QUEUE)
  assert.notEqual(DEFAULT_QUEUE_NAME, FILEVORA_PROCESSING_QUEUE)
  const genvora = createTestGenVora()
  assert.equal(genvora.config.queue.name, 'genvora')
  assert.equal(genvora.config.queue.name, DEFAULT_QUEUE_NAME)
})

test('job names are the genvora prefixed constants', () => {
  assert.equal(GENVORA_JOB.falSubmit, 'genvora.fal.submit')
  assert.equal(GENVORA_JOB.prepFitVideo, 'genvora.prep.fit-video')
  assert.equal(GENVORA_JOB.prepSplitVideo, 'genvora.prep.split-video')
  assert.equal(GENVORA_JOB.elevenlabsTts, 'genvora.elevenlabs.tts')
  assert.equal(GENVORA_JOB.openaiChat, 'genvora.openai.chat')
  assert.equal(GENVORA_JOB.openaiTranscribe, 'genvora.openai.transcribe')
  assert.equal(GENVORA_JOB.anthropicMessages, 'genvora.anthropic.messages')
  assert.equal(GENVORA_JOB.geminiGenerate, 'genvora.gemini.generate')
  assert.equal(GENVORA_JOB.geminiLiveTranslate, 'genvora.gemini.live-translate')
  for (const name of Object.values(GENVORA_JOB)) {
    assert.match(name, /^genvora\.(fal|prep|elevenlabs|openai|anthropic|gemini)\./)
    assert.notEqual(name, FILEVORA_PROCESSING_QUEUE)
  }
})

test('enqueue uses the configured queue name genvora and does not open Redis for a forbidden name', async () => {
  const genvora = createTestGenVora()
  const queue = fakeQueue('genvora')
  let opened: string | undefined
  const enqueued = await genvora.jobs.enqueue(
    { name: GENVORA_JOB.falSubmit, data: { subjectId: 'subject-1' } },
    async (queueName) => {
      opened = queueName
      return queue
    },
  )
  assert.equal(opened, 'genvora')
  assert.equal(enqueued.queueName, 'genvora')
  assert.equal(queue.added[0]?.attempts, DEFAULT_JOB_ATTEMPTS)
  assert.equal(queue.added[0]?.attempts, 3)
  assert.equal(queue.added[0]?.name, 'genvora.fal.submit')
  assert.equal(queue.added[0]?.subjectId, 'subject-1')

  for (const forbidden of [FILEVORA_QUEUE, FILEVORA_PROCESSING_QUEUE]) {
    const blocked = createTestGenVora({ queue: { name: forbidden } })
    let called = false
    await assert.rejects(
      () =>
        blocked.jobs.enqueue({ name: GENVORA_JOB.falSubmit, data: { subjectId: 'subject-1' } }, async () => {
          called = true
          return fakeQueue(forbidden)
        }),
      (error: unknown) => {
        assert.ok(error instanceof GenVoraQueueError)
        assert.equal(error.code, 'FORBIDDEN_QUEUE')
        return true
      },
    )
    assert.equal(called, false, forbidden)
  }
})

test('enqueue without Redis fails before opening a queue', async () => {
  const genvora = createTestGenVora({ queue: { redisUrl: undefined } })
  assert.equal(genvora.config.queue.redisUrl, undefined)
  let called = false
  await assert.rejects(
    () =>
      genvora.jobs.enqueue({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'subject-1' } }, async () => {
        called = true
        return fakeQueue('genvora')
      }),
    (error: unknown) => {
      assert.ok(error instanceof GenVoraQueueError)
      assert.equal(error.code, 'REDIS_UNAVAILABLE')
      return true
    },
  )
  assert.equal(called, false)
})

test('unknown jobs fail with UNKNOWN_JOB and input restrictions are not retried', async () => {
  const genvora = createTestGenVora()
  await assert.rejects(
    () => genvora.jobs.dispatch({ name: 'genvora.missing', data: { subjectId: 'subject-1' } }),
    (error: unknown) => {
      assert.ok(error instanceof GenVoraQueueError)
      assert.equal(error.code, 'UNKNOWN_JOB')
      assert.equal(error.retryable, false)
      const failure = toWorkerFailure(error)
      assert.equal(failure.name, 'UnrecoverableError')
      assert.equal(failure.message, 'UNKNOWN_JOB')
      return true
    },
  )

  genvora.jobs.register(GENVORA_JOB.prepFitVideo, async () => {
    throw new GenVoraQueueError('INPUT_RESTRICTION', 'video is too long')
  })
  await assert.rejects(
    () => genvora.jobs.dispatch({ name: GENVORA_JOB.prepFitVideo, data: { subjectId: 'subject-1' } }),
    (error: unknown) => {
      assert.ok(error instanceof GenVoraQueueError)
      assert.equal(error.code, 'INPUT_RESTRICTION')
      assert.equal(error.retryable, false)
      assert.equal(toWorkerFailure(error).name, 'UnrecoverableError')
      return true
    },
  )

  const transient = new Error('ECONNRESET')
  genvora.jobs.register(GENVORA_JOB.falSubmit, async () => {
    throw transient
  })
  await assert.rejects(
    () => genvora.jobs.dispatch({ name: GENVORA_JOB.falSubmit, data: { subjectId: 'subject-1' } }),
    (error: unknown) => error === transient,
  )
  assert.equal(toWorkerFailure(transient), transient)
  assert.equal(jobAttempts(), 3)
  assert.equal(jobAttempts('INPUT_RESTRICTION'), 1)
  assert.equal(jobAttempts('UNKNOWN_JOB'), 1)
})

test('registered handlers receive the webhook base URL already on config', async () => {
  const genvora = createTestGenVora()
  let seen: string | undefined
  genvora.jobs.register(GENVORA_JOB.elevenlabsTts, async (job, context) => {
    seen = `${job.data.subjectId}:${context.webhookBaseUrl ?? ''}`
  })
  await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'subject-1' } })
  assert.equal(seen, `subject-1:${genvora.config.webhooks.baseUrl}`)
})

test('worker refuses to start on a Filevora queue name', async () => {
  const logs: string[] = []
  for (const forbidden of [FILEVORA_QUEUE, FILEVORA_PROCESSING_QUEUE]) {
    const genvora = createTestGenVora({ queue: { name: forbidden, redisUrl: 'redis://127.0.0.1:1' } })
    await assert.rejects(
      () => genvora.jobs.runWorker({ log: (line) => logs.push(line) }),
      (error: unknown) => {
        assert.ok(error instanceof GenVoraQueueError)
        assert.equal(error.code, 'FORBIDDEN_QUEUE')
        return true
      },
    )
  }
  assert.equal(logs.length, 0)
})

test('listen line is the queue name and omits Redis userinfo', () => {
  const secretUrl = 'redis://user:supersecret@127.0.0.1:6379/0'
  const line = workerListenLine('genvora')
  assert.equal(line, 'genvora worker: queue genvora')
  assert.equal(line.includes(secretUrl), false)
  assert.equal(line.includes('supersecret'), false)
  assert.equal(line.includes('user:'), false)
})

test('pingRedis returns REDIS_UNAVAILABLE without a server', async () => {
  assert.deepEqual(await pingRedis('   '), { ok: false, code: 'REDIS_UNAVAILABLE' })
  assert.deepEqual(await pingRedis('redis://127.0.0.1:1', { timeoutMs: 400 }), {
    ok: false,
    code: 'REDIS_UNAVAILABLE',
  })
})

test('ffmpeg missing path returns FFMPEG_UNAVAILABLE without throwing at import', async () => {
  const probed = await ffmpegVersion({
    command: path.join(packageRoot, 'missing-ffmpeg-bin'),
    timeoutMs: 500,
  })
  assert.equal(probed.ok, false)
  if (!probed.ok) assert.equal(probed.code, 'FFMPEG_UNAVAILABLE')
})

test('enqueue does not run ffmpeg and the worker does not start a tunnel', () => {
  const enqueue = codeWithoutComments(readFileSync(path.join(srcRoot, 'queue/enqueue.ts'), 'utf8'))
  assert.equal(enqueue.includes('ffmpeg'), false)
  assert.equal(enqueue.includes('child_process'), false)
  assert.equal(enqueue.includes('ngrok'), false)

  const files = ['worker/run.ts', 'worker/cli.ts', 'worker/index.ts', 'queue/dispatch.ts', 'queue/redis.ts']
  for (const relative of files) {
    const source = codeWithoutComments(readFileSync(path.join(srcRoot, relative), 'utf8'))
    assert.equal(source.includes('ngrok'), false, relative)
    assert.equal(source.includes('child_process'), false, relative)
  }
  const run = readFileSync(path.join(srcRoot, 'worker/run.ts'), 'utf8')
  assert.match(run, /log\(workerListenLine\(queueName\)\)/)
  const ffmpegOnly = readdirSync(path.join(srcRoot, 'queue')).filter((name) => {
    const source = readFileSync(path.join(srcRoot, 'queue', name), 'utf8')
    return source.includes('node:child_process')
  })
  assert.deepEqual(ffmpegOnly, ['ffmpeg.ts'])
})

test('genvora worker --help documents REDIS_URL and the queue name', () => {
  const result = spawnSync(process.execPath, [bin, 'worker', '--help'], { encoding: 'utf8' })
  assert.equal(result.status, 0)
  assert.match(result.stdout ?? '', /REDIS_URL/)
  assert.match(result.stdout ?? '', /queue name is genvora/)
  assert.match(result.stdout ?? '', /jobs\.runWorker/)
  assert.equal((result.stdout ?? '').includes(FILEVORA_PROCESSING_QUEUE), false)
})

test('a reachable Redis makes the worker CLI exit without subscribing', async () => {
  const { workerCli } = await import('../dist/worker/cli.js')
  const secretUrl = 'redis://user:supersecret@127.0.0.1:6379/0'
  const lines: string[] = []
  const write = process.stderr.write.bind(process.stderr)
  process.stderr.write = ((chunk: string | Uint8Array) => {
    lines.push(String(chunk))
    return true
  }) as typeof process.stderr.write
  try {
    const code = await workerCli({
      redisUrl: secretUrl,
      ping: async () => ({ ok: true }),
    })
    assert.equal(code, 1)
  } finally {
    process.stderr.write = write
  }
  const text = lines.join('')
  assert.match(text, /WORKER_HOST_REQUIRED/)
  assert.match(text, /jobs\.runWorker/)
  assert.equal(text.includes('supersecret'), false)
})

test('genvora worker without Redis exits and does not hang', () => {
  const env = { ...process.env }
  delete env.REDIS_URL
  const missing = spawnSync(process.execPath, [bin, 'worker'], { encoding: 'utf8', env, timeout: 5000 })
  assert.equal(missing.error, undefined)
  assert.equal(missing.status, 1)
  assert.match(missing.stderr ?? '', /REDIS_UNAVAILABLE/)
  assert.doesNotMatch(missing.stderr ?? '', /NOT_IMPLEMENTED/)

  const forbidden = spawnSync(
    process.execPath,
    [bin, 'worker', '--queue', FILEVORA_PROCESSING_QUEUE, '--redis-url', 'redis://:supersecret@127.0.0.1:1'],
    { encoding: 'utf8', env, timeout: 5000 },
  )
  assert.equal(forbidden.error, undefined)
  assert.equal(forbidden.status, 1)
  assert.match(forbidden.stderr ?? '', /FORBIDDEN_QUEUE/)
  assert.equal((forbidden.stderr ?? '').includes('supersecret'), false)
  assert.equal((forbidden.stdout ?? '').includes('supersecret'), false)

  const dead = spawnSync(process.execPath, [bin, 'worker'], {
    encoding: 'utf8',
    env: { ...env, REDIS_URL: 'redis://:supersecret@127.0.0.1:1' },
    timeout: 8000,
  })
  assert.equal(dead.error, undefined)
  assert.equal(dead.status, 1)
  assert.match(dead.stderr ?? '', /REDIS_UNAVAILABLE/)
  assert.equal((dead.stdout ?? '').includes('supersecret'), false)
  assert.equal((dead.stderr ?? '').includes('supersecret'), false)
  assert.equal((`${dead.stdout ?? ''}${dead.stderr ?? ''}`).includes('127.0.0.1'), false)
})
