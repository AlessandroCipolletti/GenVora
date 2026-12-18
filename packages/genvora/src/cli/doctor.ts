import { ffmpegVersion } from '../queue/ffmpeg.js'
import { pingRedis } from '../queue/redis.js'
import { describeWebhookBaseUrl, type WebhookBaseUrlState } from '../runtime/tunnel.js'
import { configFromEnv, currentEnv, type ResolvedGenVoraConfig } from '../server/config.js'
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
    fal?: { mockMode: boolean; keyConfigured: boolean }
    elevenLabs?: { keyConfigured: boolean }
    openai?: { keyConfigured: boolean }
    anthropic?: { keyConfigured: boolean }
    gemini?: { keyConfigured: boolean }
  }
}

export type DoctorProviderId = 'fal' | 'elevenlabs' | 'openai' | 'anthropic' | 'gemini'

const ALL_DOCTOR_PROVIDERS: readonly DoctorProviderId[] = ['fal', 'elevenlabs', 'openai', 'anthropic', 'gemini']

/**
 * Local setup report. Does not migrate, does not start ngrok, and does not call a provider.
 * The JSON never includes NGROK_AUTHTOKEN, FAL_KEY, ELEVENLABS_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY, WEBHOOK_SECRET, or a database password.
 */
export async function runDoctor(
  env: NodeJS.ProcessEnv = currentEnv(),
  options?: { ffmpegFixture?: string; config?: ResolvedGenVoraConfig; providers?: readonly DoctorProviderId[] },
): Promise<DoctorReport> {
  const config = options?.config ?? configFromEnv(env)
  const providers = options?.providers ?? ALL_DOCTOR_PROVIDERS
  const [database, redis, ffmpeg, webhookBaseUrl] = await Promise.all([
    checkDatabase(config.storage?.databaseUrl),
    checkRedis(config.queue.redisUrl),
    ffmpegFromFixture(options?.ffmpegFixture),
    describeWebhookBaseUrl({ env }),
  ])
  const checks: DoctorReport['checks'] = {
    database,
    redis,
    ffmpeg,
    webhookBaseUrl: webhookBaseUrl.url
      ? { state: webhookBaseUrl.state, url: webhookBaseUrl.url }
      : { state: webhookBaseUrl.state },
    ...providerChecks(config, providers),
  }
  return { ok: doctorIsHealthy(checks), checks }
}

export function providerChecks(
  config: Pick<ResolvedGenVoraConfig, 'fal' | 'elevenLabs' | 'openai' | 'anthropic' | 'gemini'>,
  providers: readonly DoctorProviderId[],
): Pick<DoctorReport['checks'], 'fal' | 'elevenLabs' | 'openai' | 'anthropic' | 'gemini'> {
  const checks: Pick<DoctorReport['checks'], 'fal' | 'elevenLabs' | 'openai' | 'anthropic' | 'gemini'> = {}
  if (providers.includes('fal')) {
    checks.fal = { mockMode: config.fal.mockMode, keyConfigured: configured(config.fal.apiKey) }
  }
  if (providers.includes('elevenlabs')) {
    checks.elevenLabs = { keyConfigured: configured(config.elevenLabs.apiKey) }
  }
  if (providers.includes('openai')) {
    checks.openai = { keyConfigured: configured(config.openai.apiKey) }
  }
  if (providers.includes('anthropic')) {
    checks.anthropic = { keyConfigured: configured(config.anthropic.apiKey) }
  }
  if (providers.includes('gemini')) {
    checks.gemini = { keyConfigured: configured(config.gemini.apiKey) }
  }
  return checks
}

/**
 * Database, Redis, and ffmpeg are required.
 * A missing Fal key, a missing ElevenLabs key, and a missing webhook URL do not fail the report
 * unless the parent is running live Fal (a Fal key is set and mock mode is off). In that case the webhook
 * state must be public, reused, or skipped.
 */
export function doctorIsHealthy(checks: DoctorReport['checks']): boolean {
  if (!checks.database.ok || !checks.redis.ok || !checks.ffmpeg.ok) return false
  const fal = checks.fal
  const liveFal = Boolean(fal?.keyConfigured && !fal.mockMode)
  if (!liveFal) return true
  const state = checks.webhookBaseUrl.state
  return state === 'public' || state === 'reused' || state === 'skipped'
}

function configured(value: string | undefined): boolean {
  return Boolean(value && value.trim().length > 0)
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
  const lines = [
    flagLine('database', report.checks.database),
    flagLine('redis', report.checks.redis),
    flagLine('ffmpeg', report.checks.ffmpeg),
    webhookLine,
  ]
  if (report.checks.fal) {
    const fal = report.checks.fal
    lines.push(fal.mockMode ? 'fal: mock' : fal.keyConfigured ? 'fal: key configured' : 'fal: key missing')
  }
  if (report.checks.elevenLabs) {
    lines.push(report.checks.elevenLabs.keyConfigured ? 'elevenlabs: key configured' : 'elevenlabs: key missing')
  }
  if (report.checks.openai) {
    lines.push(report.checks.openai.keyConfigured ? 'openai: key configured' : 'openai: key missing')
  }
  if (report.checks.anthropic) {
    lines.push(report.checks.anthropic.keyConfigured ? 'anthropic: key configured' : 'anthropic: key missing')
  }
  if (report.checks.gemini) {
    lines.push(report.checks.gemini.keyConfigured ? 'gemini: key configured' : 'gemini: key missing')
  }
  lines.push('')
  return lines.join('\n')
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
