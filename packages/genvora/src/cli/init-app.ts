import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { GENVORA_TABLES } from '../storage/schema.js'

export const INIT_FILES = ['genvora-handler.ts', 'genvora.env.example'] as const

export type InitFileAction = 'create' | 'skip' | 'overwrite' | 'refuse'

export type InitPlan = {
  ok: boolean
  dryRun: boolean
  files: { path: string; exists: boolean; action: InitFileAction }[]
  tables: readonly string[]
  code?: 'REFUSE_OVERWRITE'
}

const HANDLER_STUB = `import { createGenVora } from 'genvora/server'
import { createGenVoraHandler } from 'genvora/http'

/**
 * Host stub. Fill the four ports.
 * accountId and userId come from the host session, not the browser body.
 * ingest.onProviderOutput receives the provider URL. GenVora does not store the asset.
 */
const ports = {
  media: {
    async resolveUrl() {
      throw new Error('implement media.resolveUrl')
    },
    async openRead() {
      throw new Error('implement media.openRead')
    },
    async probe() {
      return {}
    },
    async putTemp() {
      throw new Error('implement media.putTemp')
    },
  },
  submissions: {
    async get() {
      throw new Error('implement submissions.get')
    },
    async markStatus() {},
    async appendProviderRequestId() {},
    async replaceInput() {},
  },
  billing: {
    async tryDebitWithAutoTopUp() {
      return { debited: true }
    },
    async refund() {},
  },
  ingest: {
    async onProviderOutput(output) {
      console.log(output.subjectId, output.url ?? output.text ?? '')
    },
  },
}

const genvora = createGenVora({ ports })
export const handler = createGenVoraHandler({ genvora })
`

const ENV_EXAMPLE = `# Copy to the host environment. Leave secrets empty in this file.
GENVORA_DATABASE_URL=sqlite:./genvora.sqlite
REDIS_URL=redis://127.0.0.1:6379
FAL_KEY=
ELEVENLABS_API_KEY=
FAL_MOCK_MODE=true
WEBHOOK_BASE_URL=
WEBHOOK_SECRET=
# Production sets WEBHOOK_BASE_URL to the public origin and leaves ENABLE_NGROK off.
# Local real providers: ENABLE_NGROK=1 and NGROK_AUTHTOKEN from the parent environment.
# Reuse the tunnel the parent already started. Do not start a second ngrok.
ENABLE_NGROK=0
SKIP_TUNNELS=0
`

export function planInit(directory: string, options?: { apply?: boolean; force?: boolean }): InitPlan {
  const apply = options?.apply === true
  const force = options?.force === true
  const files = INIT_FILES.map((name) => {
    const exists = existsSync(path.join(directory, name))
    let action: InitFileAction = 'create'
    if (exists && apply && force) action = 'overwrite'
    else if (exists && apply) action = 'refuse'
    else if (exists) action = 'skip'
    return { path: name, exists, action }
  })
  const refused = apply && files.some((file) => file.action === 'refuse')
  return {
    ok: !refused,
    dryRun: !apply,
    files,
    tables: GENVORA_TABLES,
    ...(refused ? { code: 'REFUSE_OVERWRITE' as const } : {}),
  }
}

export function applyInit(directory: string, force: boolean): InitPlan {
  const plan = planInit(directory, { apply: true, force })
  if (!plan.ok) return plan
  for (const file of plan.files) {
    if (file.action !== 'create' && file.action !== 'overwrite') continue
    const contents = file.path.endsWith('.ts') ? HANDLER_STUB : ENV_EXAMPLE
    writeFileSync(path.join(directory, file.path), contents, 'utf8')
  }
  return plan
}

export function initCli(options: { directory: string; apply: boolean; force: boolean; json: boolean }): number {
  const plan = options.apply ? applyInit(options.directory, options.force) : planInit(options.directory)
  if (options.json) process.stdout.write(`${JSON.stringify(plan)}\n`)
  else process.stdout.write(textPlan(plan))
  return plan.ok ? 0 : 1
}

function textPlan(plan: InitPlan): string {
  const lines = [
    plan.dryRun ? 'genvora init: dry run' : 'genvora init: wrote files',
    ...plan.files.map((file) => `${file.action} ${file.path}`),
    `tables ${plan.tables.join(', ')}`,
  ]
  if (plan.code) lines.push(`genvora: ${plan.code}`)
  return `${lines.join('\n')}\n`
}
