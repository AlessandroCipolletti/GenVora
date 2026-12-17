import { spawn } from 'node:child_process'
import { tunnelSettingsFromEnv } from '../server/config.js'

export const NGROK_AGENT_API = 'http://127.0.0.1:4040/api/tunnels'

export type WebhookBaseUrlState = 'public' | 'reused' | 'skipped' | 'missing'

export type WebhookBaseUrlReport = {
  state: WebhookBaseUrlState
  url?: string
}

export type AgentTunnel = {
  public_url?: string
  config?: { addr?: string }
}

export type WebhookTunnelOptions = {
  env?: NodeJS.ProcessEnv
  baseUrl?: string
  ngrokEnabled?: boolean
  skipTunnels?: boolean
  mockMode?: boolean
  customDomain?: string
  authToken?: string
  localPort?: string
  /** Test double for the local agent. `null` means the agent is not listening. */
  fetchAgent?: () => Promise<AgentTunnel[] | null>
  /** Test double for starting ngrok. Production spawns one agent only when none is listening. */
  spawnAgent?: (input: { port: string; domain?: string; authToken?: string; env: NodeJS.ProcessEnv }) => Promise<void>
  timeoutMs?: number
}

type Settings = {
  baseUrl: string
  ngrokEnabled: boolean
  skipTunnels: boolean
  mockMode: boolean
  customDomain: string
  authToken?: string
  localPort: string
  env: NodeJS.ProcessEnv
}

/**
 * Reports how the webhook base URL was chosen.
 * Does not start ngrok. The report never includes `NGROK_AUTHTOKEN`.
 * `public` is `WEBHOOK_BASE_URL`. `reused` is a matching tunnel already on the local agent.
 * `skipped` is `SKIP_TUNNELS=1` or `FAL_MOCK_MODE=true`. `missing` is no URL and no matching tunnel.
 */
export async function describeWebhookBaseUrl(options?: WebhookTunnelOptions): Promise<WebhookBaseUrlReport> {
  const current = settingsFrom(options)
  const offline = classifyOffline(current)
  if (offline) return offline
  const tunnels = await readAgent(options)
  const url = pickUrl(tunnels, current)
  if (url) return { state: 'reused', url }
  return { state: 'missing' }
}

/**
 * Resolves the public webhook origin. Starts ngrok only when `ENABLE_NGROK=1`,
 * `WEBHOOK_BASE_URL` is empty, skip and mock mode are off, and no agent is already listening.
 * A matching tunnel on `http://127.0.0.1:4040/api/tunnels` is reused. A second agent is not started.
 */
export async function ensureWebhookBaseUrl(options?: WebhookTunnelOptions): Promise<WebhookBaseUrlReport> {
  const current = settingsFrom(options)
  const offline = classifyOffline(current)
  if (offline) return offline
  const tunnels = await readAgent(options)
  const existing = pickUrl(tunnels, current)
  if (existing) return { state: 'reused', url: existing }
  // The agent is already up. Spawning another process is ERR_NGROK_6030. Other tunnels stay up.
  if (tunnels !== null) return { state: 'missing' }
  try {
    const spawnAgent = options?.spawnAgent ?? defaultSpawnAgent
    await spawnAgent({
      port: current.localPort,
      domain: ngrokUrlFlag(current.customDomain),
      authToken: current.authToken,
      env: current.env,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message.includes('ERR_NGROK_6030')) {
      const again = await readAgent(options)
      const recovered = pickUrl(again, current)
      if (recovered) return { state: 'reused', url: recovered }
    }
    return { state: 'missing' }
  }
  const url = await readStartedUrl(options, current)
  if (url) return { state: 'reused', url }
  return { state: 'missing' }
}

function settingsFrom(options?: WebhookTunnelOptions): Settings {
  const fromEnv = tunnelSettingsFromEnv(options?.env)
  const baseUrl = (options?.baseUrl ?? fromEnv.baseUrl).trim().replace(/\/+$/, '')
  const customDomain = (options?.customDomain ?? fromEnv.customDomain).trim()
  const localPort = (options?.localPort ?? fromEnv.localPort).trim() || '3006'
  return {
    baseUrl,
    ngrokEnabled: options?.ngrokEnabled ?? fromEnv.ngrokEnabled,
    skipTunnels: options?.skipTunnels ?? fromEnv.skipTunnels,
    mockMode: options?.mockMode ?? fromEnv.mockMode,
    customDomain,
    authToken: options?.authToken ?? fromEnv.authToken,
    localPort,
    env: options?.env ?? fromEnv.env,
  }
}

function classifyOffline(current: Settings): WebhookBaseUrlReport | undefined {
  if (current.baseUrl) return { state: 'public', url: current.baseUrl }
  if (current.skipTunnels || current.mockMode) return { state: 'skipped' }
  if (!current.ngrokEnabled) return { state: 'missing' }
  return undefined
}

async function readAgent(options?: WebhookTunnelOptions): Promise<AgentTunnel[] | null> {
  if (options?.fetchAgent) return options.fetchAgent()
  return fetchAgentApi(options?.timeoutMs ?? 400)
}

async function readStartedUrl(options: WebhookTunnelOptions | undefined, current: Settings): Promise<string | undefined> {
  if (options?.fetchAgent) {
    const tunnels = await options.fetchAgent()
    return pickUrl(tunnels, current)
  }
  const attempts = 5
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const tunnels = await fetchAgentApi(options?.timeoutMs ?? 400)
    const url = pickUrl(tunnels, current)
    if (url) return url
    if (attempt < attempts - 1) await delay(200)
  }
  return undefined
}

async function fetchAgentApi(timeoutMs: number): Promise<AgentTunnel[] | null> {
  try {
    const response = await fetch(NGROK_AGENT_API, { signal: AbortSignal.timeout(timeoutMs) })
    if (!response.ok) return null
    const data = (await response.json()) as { tunnels?: AgentTunnel[] }
    return Array.isArray(data.tunnels) ? data.tunnels : []
  } catch {
    return null
  }
}

function pickUrl(tunnels: AgentTunnel[] | null, current: Settings): string | undefined {
  if (!tunnels || tunnels.length === 0) return undefined
  const domainHost = domainHostname(current.customDomain)
  const matches: string[] = []
  for (const tunnel of tunnels) {
    const url = tunnelUrl(tunnel)
    if (!url) continue
    if (domainHost) {
      if (hostname(url) === domainHost) matches.push(url)
      continue
    }
    if (addrMatchesPort(tunnel.config?.addr ?? '', current.localPort)) matches.push(url)
  }
  return matches.find((url) => url.startsWith('https://')) ?? matches[0]
}

function tunnelUrl(tunnel: AgentTunnel): string | undefined {
  const raw = tunnel.public_url?.trim()
  if (!raw) return undefined
  return raw.replace(/\/+$/, '')
}

function hostname(url: string): string | undefined {
  try {
    return new URL(url).hostname
  } catch {
    return undefined
  }
}

function domainHostname(domain: string): string | undefined {
  if (!domain) return undefined
  const withScheme = domain.startsWith('http://') || domain.startsWith('https://') ? domain : `https://${domain}`
  try {
    return new URL(withScheme).hostname
  } catch {
    return undefined
  }
}

function ngrokUrlFlag(domain: string): string | undefined {
  if (!domain) return undefined
  if (domain.startsWith('http://') || domain.startsWith('https://')) return domain.replace(/\/+$/, '')
  return `https://${domain}`
}

function addrMatchesPort(addr: string, port: string): boolean {
  const trimmed = addr.trim()
  if (!trimmed) return false
  if (trimmed === port) return true
  try {
    const withScheme = trimmed.includes('://') ? trimmed : `http://${trimmed}`
    return new URL(withScheme).port === port
  } catch {
    return trimmed.endsWith(`:${port}`)
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

async function defaultSpawnAgent(input: {
  port: string
  domain?: string
  authToken?: string
  env: NodeJS.ProcessEnv
}): Promise<void> {
  const args = ['http', input.port, '--pooling-enabled']
  if (input.domain) args.push(`--url=${input.domain}`)
  const child = spawn('ngrok', args, {
    stdio: 'ignore',
    detached: true,
    env: {
      ...input.env,
      ...(input.authToken ? { NGROK_AUTHTOKEN: input.authToken } : {}),
    },
  })
  child.unref()
  child.on('error', () => undefined)
}
