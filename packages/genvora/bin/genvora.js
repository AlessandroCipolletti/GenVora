#!/usr/bin/env node
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const NOT_IMPLEMENTED_COMMANDS = ['doctor', 'migrate', 'manifest', 'features', 'init', 'worker']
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
  worker     Run the generation worker

doctor, manifest, features, init, and worker are not implemented.
They exit ${NOT_IMPLEMENTED_EXIT} and print NOT_IMPLEMENTED.
They do not call the network.

migrate applies genvora_* tables when GENVORA_DATABASE_URL or --database-url is set.
Without a database URL it exits ${NOT_IMPLEMENTED_EXIT} and prints NOT_IMPLEMENTED.
It does not call the network.

Options:
  --help                 Show this help and exit 0
  --database-url <url>   Database URL for migrate (sqlite file or sqlite::memory:)
`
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
if (args.length === 0 || args.includes('--help') || args.includes('-h') || args[0] === 'help') {
  process.stdout.write(helpText())
  process.exit(0)
}

const command = args[0]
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

if (NOT_IMPLEMENTED_COMMANDS.includes(command)) {
  process.stderr.write(`genvora: NOT_IMPLEMENTED: ${command}\n`)
  process.exit(NOT_IMPLEMENTED_EXIT)
}

process.stderr.write(`genvora: unknown command ${command}\n\n`)
process.stderr.write(helpText())
process.exit(1)
