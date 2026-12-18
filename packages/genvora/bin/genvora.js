#!/usr/bin/env node
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

function helpText() {
  return `Usage: genvora <command> [--json]

Headless TypeScript SDK for Fal.ai and ElevenLabs generation. No GenVora account.

Commands:
  init --dry-run | --apply   Plan or write a handler stub and env example
  doctor                     Check database, Redis, ffmpeg, webhook URL, and provider keys
  migrate                    Create genvora_* tables
  migrate status             Print schema version without applying it
  manifest                   Print the capability manifest
  features list              Print featureId, providerKind, executionRoute, and costFunction
  worker                     Check Redis, then exit WORKER_HOST_REQUIRED
  mcp                        Diagnostic tools only. Does not submit a generation

init --dry-run prints planned files and tables and exits 0. --apply refuses to overwrite unless --force.
doctor does not print NGROK_AUTHTOKEN, FAL_KEY, ELEVENLABS_API_KEY, OPENAI_API_KEY, WEBHOOK_SECRET, or a database password.
doctor does not start a tunnel.
migrate without GENVORA_DATABASE_URL or --database-url exits 1 and prints DATABASE_URL_MISSING.
worker checks REDIS_URL and exits WORKER_HOST_REQUIRED. It does not take jobs off the queue. Generation jobs run through jobs.runWorker().
mcp needs the optional peer @modelcontextprotocol/server. If it is missing, the command exits 1 with MCP_PEER_MISSING.

--json is accepted on init, doctor, migrate, manifest, features list, worker startup errors, and mcp when the peer is missing.

Options:
  --help                 Show this help and exit 0
  --json                 Print data as JSON
  --database-url <url>   Database URL for migrate (sqlite file or sqlite::memory:)
  --force                Overwrite init files
`
}

function workerHelpText() {
  return `Usage: genvora worker [--queue <name>] [--redis-url <url>] [--json]

Check Redis, then exit WORKER_HOST_REQUIRED. This command does not take jobs off the queue.

Generation jobs run in the host process:
  await genvora.jobs.runWorker()
That instance must be the createGenVora call that holds the host ports and providers.

Queue:
  The queue name is genvora unless --queue or queue.name sets another name.
  GenVora does not use another library's processing queue.

Environment:
  REDIS_URL           Redis server URL. Required when --redis-url is omitted.
                      A host may pass the same REDIS_URL it already uses for other workers.
                      The worker logs the queue name only. It never logs the password or URL userinfo.
  WEBHOOK_BASE_URL    Webhook base URL already chosen by the HTTP process.
                      The worker reads that value. It does not start a tunnel.

Enqueue does not run ffmpeg. Long work runs in this process.
A missing ffmpeg binary is reported as FFMPEG_UNAVAILABLE when probed.
Importing the package does not download ffmpeg and does not require it to be installed.

Options:
  --help              Show this help and exit 0
  --json              Print startup failures as JSON
  --queue <name>      Queue name. Default: genvora
  --redis-url <url>   Redis URL. Overrides REDIS_URL for this process
`
}

function flagValue(argv, flag) {
  const prefix = `${flag}=`
  for (const arg of argv) {
    if (arg.startsWith(prefix)) return arg.slice(prefix.length)
  }
  const index = argv.indexOf(flag)
  if (index === -1) return undefined
  const value = argv[index + 1]
  if (value === undefined || value.startsWith('--')) return ''
  return value
}

function wantsJson(argv) {
  return argv.includes('--json')
}

function redisUrlFrom(argv) {
  const flagged = flagValue(argv, '--redis-url')
  if (flagged !== undefined) return flagged
  const fromEnv = process.env.REDIS_URL
  if (typeof fromEnv === 'string' && fromEnv.trim()) return fromEnv.trim()
  return undefined
}

function databaseUrlFrom(argv) {
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--database-url') {
      const value = argv[index + 1]
      return value && value.trim() ? value.trim() : undefined
    }
    if (arg.startsWith('--database-url=')) {
      const value = arg.slice('--database-url='.length).trim()
      return value.length > 0 ? value : undefined
    }
  }
  const fromEnv = process.env.GENVORA_DATABASE_URL
  if (typeof fromEnv === 'string' && fromEnv.trim()) return fromEnv.trim()
  return undefined
}

function missingDatabase(json) {
  if (json) process.stdout.write(`${JSON.stringify({ ok: false, code: 'DATABASE_URL_MISSING' })}\n`)
  else process.stderr.write('genvora: DATABASE_URL_MISSING\n')
  process.exit(1)
}

async function loadDist(relativePath, label) {
  const cliPath = path.join(here, relativePath)
  if (!existsSync(cliPath)) {
    process.stderr.write(`genvora: ${label} failed: NOT_BUILT\n`)
    process.exit(1)
  }
  return import(pathToFileURL(cliPath).href)
}

const args = process.argv.slice(2)
if (args[0] === 'worker' && (args.includes('--help') || args.includes('-h'))) {
  process.stdout.write(workerHelpText())
  process.exit(0)
}
if (args.length === 0 || args.includes('--help') || args.includes('-h') || args[0] === 'help') {
  process.stdout.write(helpText())
  process.exit(0)
}

const command = args[0]
const rest = args.slice(1)
const json = wantsJson(args)

if (command === 'doctor') {
  const loaded = await loadDist('../dist/cli/doctor.js', 'doctor')
  const code = await loaded.doctorCli({
    json,
    env: process.env,
  })
  process.exit(code ?? 0)
}

if (command === 'init') {
  const loaded = await loadDist('../dist/cli/init-app.js', 'init')
  const code = loaded.initCli({
    directory: process.cwd(),
    apply: rest.includes('--apply'),
    force: rest.includes('--force'),
    json,
  })
  process.exit(code ?? 1)
}

if (command === 'migrate') {
  const status = rest.includes('status')
  const databaseUrl = databaseUrlFrom(rest)
  if (!databaseUrl) missingDatabase(json)
  const loaded = await loadDist('../dist/storage/cli.js', 'migrate')
  const code = status ? await loaded.migrateStatusCli(databaseUrl, json) : await loaded.migrateCli(databaseUrl, json)
  process.exit(code ?? 0)
}

if (command === 'manifest') {
  const loaded = await loadDist('../dist/manifest/index.js', 'manifest')
  const code = loaded.manifestCli(json)
  process.exit(code ?? 0)
}

if (command === 'features') {
  if (!rest.includes('list')) {
    process.stderr.write('Usage: genvora features list [--json]\n')
    process.exit(1)
  }
  const loaded = await loadDist('../dist/cli/features.js', 'features')
  const code = loaded.featuresListCli(json)
  process.exit(code ?? 0)
}

if (command === 'worker') {
  const loaded = await loadDist('../dist/worker/cli.js', 'worker')
  const webhookBaseUrl = process.env.WEBHOOK_BASE_URL
  const code = await loaded.workerCli({
    redisUrl: redisUrlFrom(rest),
    queueName: flagValue(rest, '--queue'),
    webhookBaseUrl: typeof webhookBaseUrl === 'string' ? webhookBaseUrl : undefined,
    json,
  })
  process.exit(code ?? 1)
}

if (command === 'mcp') {
  const loaded = await loadDist('../dist/mcp/cli.js', 'mcp')
  const code = await loaded.mcpCli({ json, env: process.env })
  process.exit(code ?? 1)
}

process.stderr.write(`genvora: unknown command ${command}\n\n`)
process.stderr.write(helpText())
process.exit(1)
