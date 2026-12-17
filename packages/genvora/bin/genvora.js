#!/usr/bin/env node
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const NOT_IMPLEMENTED_COMMANDS = ['doctor', 'migrate', 'manifest', 'features', 'init']
const NOT_IMPLEMENTED_EXIT = 2
const here = path.dirname(fileURLToPath(import.meta.url))

function helpText() {
  return `Usage: genvora <command>

Headless TypeScript SDK for Fal.ai and ElevenLabs generation. No GenVora account.

Commands:
  doctor     Check the local setup
  migrate    Run database migrations
  manifest   Print the capability manifest
  features   List or change features
  init       Scaffold host integration
  worker     Process the genvora queue until SIGTERM

doctor prints the webhook base URL state, then exits ${NOT_IMPLEMENTED_EXIT} and prints NOT_IMPLEMENTED.
It does not print NGROK_AUTHTOKEN and it does not start a tunnel.
manifest, features, and init exit ${NOT_IMPLEMENTED_EXIT} and print NOT_IMPLEMENTED.
They do not call the network.

worker connects to REDIS_URL and processes queue genvora.
Run genvora worker --help for the queue name and REDIS_URL.
It does not start a tunnel.

migrate applies genvora_* tables when GENVORA_DATABASE_URL or --database-url is set.
Without a database URL it exits ${NOT_IMPLEMENTED_EXIT} and prints NOT_IMPLEMENTED.
It does not call the network.

Options:
  --help                 Show this help and exit 0
  --database-url <url>   Database URL for migrate (sqlite file or sqlite::memory:)
`
}

function workerHelpText() {
  return `Usage: genvora worker [--queue <name>] [--redis-url <url>]

Process GenVora jobs on BullMQ until SIGTERM.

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

const args = process.argv.slice(2)
if (args[0] === 'worker' && (args.includes('--help') || args.includes('-h'))) {
  process.stdout.write(workerHelpText())
  process.exit(0)
}
if (args.length === 0 || args.includes('--help') || args.includes('-h') || args[0] === 'help') {
  process.stdout.write(helpText())
  process.exit(0)
}

async function printWebhookBaseUrl() {
  let line = 'webhook base url: missing'
  try {
    const cliPath = path.join(here, '../dist/runtime/tunnel.js')
    if (existsSync(cliPath)) {
      const loaded = await import(pathToFileURL(cliPath).href)
      const report = await loaded.describeWebhookBaseUrl({ env: process.env })
      const state = report && typeof report.state === 'string' ? report.state : 'missing'
      const allowed = state === 'public' || state === 'reused' || state === 'skipped' || state === 'missing'
      const safeState = allowed ? state : 'missing'
      const url = report && typeof report.url === 'string' ? report.url.replace(/[\r\n]/g, '') : ''
      line = url ? `webhook base url: ${safeState} ${url}` : `webhook base url: ${safeState}`
    }
  } catch {
    line = 'webhook base url: missing'
  }
  const secret = process.env.NGROK_AUTHTOKEN
  if (typeof secret === 'string' && secret.length > 0 && line.includes(secret)) {
    line = line.split(secret).join('')
  }
  process.stdout.write(`${line}\n`)
}

const command = args[0]
if (command === 'doctor') {
  await printWebhookBaseUrl()
  process.stderr.write('genvora: NOT_IMPLEMENTED: doctor\n')
  process.exit(NOT_IMPLEMENTED_EXIT)
}
if (command === 'migrate') {
  const databaseUrl = databaseUrlFrom(args.slice(1))
  if (!databaseUrl) {
    process.stderr.write('genvora: NOT_IMPLEMENTED: migrate\n')
    process.exit(NOT_IMPLEMENTED_EXIT)
  }
  const cliPath = path.join(here, '../dist/storage/cli.js')
  if (!existsSync(cliPath)) {
    process.stderr.write('genvora: migrate failed: NOT_BUILT\n')
    process.exit(1)
  }
  const loaded = await import(pathToFileURL(cliPath).href)
  const code = await loaded.migrateCli(databaseUrl)
  process.exit(code ?? 0)
}

if (command === 'worker') {
  const rest = args.slice(1)
  const cliPath = path.join(here, '../dist/worker/cli.js')
  if (!existsSync(cliPath)) {
    process.stderr.write('genvora: worker failed: NOT_BUILT\n')
    process.exit(1)
  }
  const loaded = await import(pathToFileURL(cliPath).href)
  const webhookBaseUrl = process.env.WEBHOOK_BASE_URL
  const code = await loaded.workerCli({
    redisUrl: redisUrlFrom(rest),
    queueName: flagValue(rest, '--queue'),
    webhookBaseUrl: typeof webhookBaseUrl === 'string' ? webhookBaseUrl : undefined,
  })
  process.exit(code ?? 1)
}

if (NOT_IMPLEMENTED_COMMANDS.includes(command)) {
  process.stderr.write(`genvora: NOT_IMPLEMENTED: ${command}\n`)
  process.exit(NOT_IMPLEMENTED_EXIT)
}

process.stderr.write(`genvora: unknown command ${command}\n\n`)
process.stderr.write(helpText())
process.exit(1)
