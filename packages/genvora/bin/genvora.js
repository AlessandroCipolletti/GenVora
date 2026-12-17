#!/usr/bin/env node

const NOT_IMPLEMENTED_COMMANDS = ['doctor', 'migrate', 'manifest', 'features', 'init', 'worker']
const NOT_IMPLEMENTED_EXIT = 2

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

These commands are not implemented. They exit ${NOT_IMPLEMENTED_EXIT} and print NOT_IMPLEMENTED.
They do not call the network.

Options:
  --help     Show this help and exit 0
`
}

const args = process.argv.slice(2)
if (args.length === 0 || args.includes('--help') || args.includes('-h') || args[0] === 'help') {
  process.stdout.write(helpText())
  process.exit(0)
}

const command = args[0]
if (NOT_IMPLEMENTED_COMMANDS.includes(command)) {
  process.stderr.write(`genvora: NOT_IMPLEMENTED: ${command}\n`)
  process.exit(NOT_IMPLEMENTED_EXIT)
}

process.stderr.write(`genvora: unknown command ${command}\n\n`)
process.stderr.write(helpText())
process.exit(1)
