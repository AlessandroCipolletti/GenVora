import { handleFalWebhook } from '../runtime/fal-webhook.js'
import type { GenVora } from '../server/create-genvora.js'

export type CreateGenVoraHandlerOptions = {
  genvora: GenVora
  /** Mount prefix. Defaults to `/genvora`. */
  basePath?: string
}

/**
 * Fal webhook and health routes.
 * `POST {basePath}/webhook/fal/:subjectId?token=&chunk=`
 * `GET {basePath}/health` returns `{ ok: true }` and no secrets.
 * `webhooks.legacyFalPath` also accepts `POST /api/webhook/fal/:subjectId`.
 */
export function createGenVoraHandler(
  options: CreateGenVoraHandlerOptions,
): (request: Request) => Promise<Response> {
  const basePath = normalizeBase(options.basePath)
  return async (request) => {
    const url = requestUrl(request)
    const pathname = normalizePath(url.pathname)
    if (request.method === 'GET' && pathname === joinPath(basePath, '/health')) {
      return json({ ok: true })
    }
    const subjectId = matchSubject(pathname, basePath, options.genvora.config.webhooks.legacyFalPath === true)
    if (!subjectId || request.method !== 'POST') return json({ ok: false }, 404)
    const parsed = await readJson(request)
    const result = await handleFalWebhook({
      genvora: options.genvora,
      subjectId,
      token: url.searchParams.get('token'),
      chunk: chunkIndex(url.searchParams.get('chunk')),
      body: parsed.value,
      invalidBody: !parsed.ok,
    })
    return json(result.body, result.status)
  }
}

function normalizeBase(basePath: string | undefined): string {
  if (basePath === undefined) return '/genvora'
  const raw = basePath.trim()
  if (!raw || raw === '/') return ''
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`
  return withSlash.replace(/\/+$/, '')
}

function joinPath(basePath: string, suffix: string): string {
  return `${basePath}${suffix}` || suffix
}

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.replace(/\/+$/, '')
  return pathname
}

function matchSubject(pathname: string, basePath: string, legacy: boolean): string | undefined {
  const prefixes = [joinPath(basePath, '/webhook/fal/')]
  if (legacy) prefixes.push('/api/webhook/fal/')
  for (const prefix of prefixes) {
    const subjectId = subjectFrom(pathname, prefix)
    if (subjectId) return subjectId
  }
  return undefined
}

function subjectFrom(pathname: string, prefix: string): string | undefined {
  if (!pathname.startsWith(prefix)) return undefined
  const rest = pathname.slice(prefix.length)
  if (!rest || rest.includes('/')) return undefined
  try {
    const decoded = decodeURIComponent(rest).trim()
    return decoded.length > 0 ? decoded : undefined
  } catch {
    return undefined
  }
}

function chunkIndex(value: string | null): number | undefined {
  if (value == null || value === '' || !/^\d+$/.test(value)) return undefined
  const index = Number(value)
  if (!Number.isInteger(index) || index < 0) return undefined
  return index
}

function requestUrl(request: Request): URL {
  try {
    return new URL(request.url)
  } catch {
    return new URL(request.url, 'http://127.0.0.1')
  }
}

async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; value: undefined }> {
  try {
    return { ok: true, value: await request.json() }
  } catch {
    return { ok: false, value: undefined }
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}
