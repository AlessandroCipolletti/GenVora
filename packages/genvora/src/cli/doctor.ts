import { ffmpegVersion } from '../queue/ffmpeg.js'
import { pingRedis } from '../queue/redis.js'
import { describeWebhookBaseUrl, type WebhookBaseUrlState } from '../runtime/tunnel.js'
import { configFromEnv, currentEnv } from '../server/config.js'
import { openDriver, type SqlDriver } from '../storage/driver.js'
import { GenVoraStorageError } from '../storage/errors.js'
import { scrubSecrets } from './redact-output.js'

export type DoctorFlag = {
  ok: boolean
  code?: string
}

export type DoctorReport = {
  ok: boolean
  checks: {
    database: DoctorFlag
    redis: DoctorFlag
    ffmpeg: DoctorFlag
    webhookBaseUrl: { state: WebhookBaseUrlState; url?: string }
    fal: { mockMode: boolean; keyConfigured: boolean }
  }
}

/**
 * Local setup report. Does not migrate, does not start ngrok, and does not call a provider.
 * The JSON never includes NGROK_AUTHTOKEN, FAL_KEY, ELEVENLABS_API_KEY, WEBHOOK_SECRET, or a database password.
 */
export async function runDoctor(
  env: NodeJS.ProcessEnv = currentEnv(),
  options?: { ffmpegFixture?: string },
): Promise<DoctorReport> {
  const config = configFromEnv(env)
  const [database, redis, ffmpeg, webhookBaseUrl] = await Promise.all([
    checkDatabase(config.storage?.databaseUrl),
    checkRedis(config.queue.redisUrl),
    ffmpegFromFixture(options?.ffmpegFixture),
    describeWebhookBaseUrl({ env }),
  ])
  const fal = {
    mockMode: config.fal.mockMode,
    keyConfigured: Boolean(config.fal.apiKey && config.fal.apiKey.trim().length > 0),
  }
  const webhookOk =
    webhookBaseUrl.state === 'public' || webhookBaseUrl.state === 'reused' || webhookBaseUrl.state === 'skipped'
  const ok = database.ok && redis.ok && ffmpeg.ok && webhookOk && (fal.mockMode || fal.keyConfigured)
  return {
    ok,
    checks: {
      database,
      redis,
      ffmpeg,
      webhookBaseUrl: webhookBaseUrl.url ? { state: webhookBaseUrl.state, url: webhookBaseUrl.url } : { state: webhookBaseUrl.state },
      fal,
    },
  }
}

export async function doctorCli(options?: {
  json?: boolean
  env?: NodeJS.ProcessEnv
  /** `skipped` reports ffmpeg without probing the binary. */
  ffmpegFixture?: string
}): Promise<number> {
  const env = options?.env ?? currentEnv()
  try {
    const report = await runDoctor(env, { ffmpegFixture: options?.ffmpegFixture })
    const body = options?.json ? `${JSON.stringify(report)}\n` : textReport(report)
    process.stdout.write(scrubSecrets(body, env))
    return 0
  } catch {
    const body = options?.json
      ? `${JSON.stringify({ ok: false, code: 'DOCTOR_FAILED' })}\n`
      : 'genvora: DOCTOR_FAILED\n'
    process.stdout.write(scrubSecrets(body, env))
    return 1
  }
}

function textReport(report: DoctorReport): string {
  const webhook = report.checks.webhookBaseUrl
  const webhookLine = webhook.url ? `webhook base url: ${webhook.state} ${webhook.url}` : `webhook base url: ${webhook.state}`
  const falLine = report.checks.fal.mockMode ? 'fal: mock' : report.checks.fal.keyConfigured ? 'fal: key configured' : 'fal: key missing'
  return [
    flagLine('database', report.checks.database),
    flagLine('redis', report.checks.redis),
    flagLine('ffmpeg', report.checks.ffmpeg),
    webhookLine,
    falLine,
    '',
  ].join('\n')
}

function flagLine(name: string, flag: DoctorFlag): string {
  if (flag.ok) return `${name}: ok`
  return `${name}: ${flag.code ?? 'failed'}`
}

async function checkDatabase(databaseUrl: string | undefined): Promise<DoctorFlag> {
  if (!databaseUrl || databaseUrl.trim().length === 0) return { ok: false, code: 'DATABASE_URL_MISSING' }
  let db: SqlDriver | undefined
  try {
    db = await openDriver(databaseUrl)
    await db.get('SELECT 1 AS ok')
    return { ok: true }
  } catch (error) {
    const code = error instanceof GenVoraStorageError ? error.code : 'DATABASE_UNAVAILABLE'
    return { ok: false, code }
  } finally {
    if (db) await db.close()
  }
}

async function checkRedis(redisUrl: string | undefined): Promise<DoctorFlag> {
  if (!redisUrl || redisUrl.trim().length === 0) return { ok: false, code: 'REDIS_UNAVAILABLE' }
  const ping = await pingRedis(redisUrl, { timeoutMs: 800 })
  return ping.ok ? { ok: true } : { ok: false, code: 'REDIS_UNAVAILABLE' }
}

async function ffmpegFromFixture(fixture: string | undefined): Promise<DoctorFlag> {
  if (fixture === 'skipped') return { ok: false, code: 'skipped' }
  return checkFfmpeg()
}

async function checkFfmpeg(): Promise<DoctorFlag> {
  const probe = await ffmpegVersion({ timeoutMs: 2000 })
  if (probe.ok) return { ok: true }
  return { ok: false, code: 'FFMPEG_UNAVAILABLE' }
}
