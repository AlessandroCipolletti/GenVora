import { spawn } from 'node:child_process'

export type FfmpegVersionResult =
  | { ok: true; version: string }
  | { ok: false; code: 'FFMPEG_UNAVAILABLE'; message: string }

/**
 * Probes `ffmpeg -version` on PATH.
 * Importing this module does not spawn ffmpeg and does not download a binary.
 * A missing binary returns FFMPEG_UNAVAILABLE.
 */
export async function ffmpegVersion(options?: {
  command?: string
  timeoutMs?: number
}): Promise<FfmpegVersionResult> {
  const command = options?.command ?? 'ffmpeg'
  const timeoutMs = options?.timeoutMs ?? 3000
  return new Promise((resolve) => {
    let settled = false
    let stdout = ''
    const finish = (result: FfmpegVersionResult) => {
      if (settled) return
      settled = true
      clearTimeout(safety)
      resolve(result)
    }
    const child = spawn(command, ['-version'], {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: timeoutMs,
    })
    const safety = setTimeout(() => {
      child.kill('SIGKILL')
      finish({ ok: false, code: 'FFMPEG_UNAVAILABLE', message: 'ffmpeg -version timed out' })
    }, timeoutMs + 250)
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      if (stdout.length < 4096) stdout += chunk
    })
    child.on('error', () => {
      finish({ ok: false, code: 'FFMPEG_UNAVAILABLE', message: 'ffmpeg is not on PATH' })
    })
    child.on('close', (code) => {
      if (code === 0 && stdout.toLowerCase().includes('ffmpeg version')) {
        finish({ ok: true, version: stdout.split('\n')[0]?.trim() || 'ffmpeg version' })
        return
      }
      finish({ ok: false, code: 'FFMPEG_UNAVAILABLE', message: 'ffmpeg -version failed' })
    })
  })
}
