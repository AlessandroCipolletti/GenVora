import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { PACKAGE_VERSION as httpVersion } from 'genvora/http'
import { PACKAGE_VERSION as manifestVersion } from 'genvora/manifest'
import { PACKAGE_VERSION as mcpVersion } from 'genvora/mcp'
import { PACKAGE_VERSION as payvoraVersion } from 'genvora/payvora'
import { PACKAGE_VERSION as registryVersion } from 'genvora/registry'
import { GenVoraConfigError, NOT_IMPLEMENTED, PACKAGE_VERSION, createGenVora } from 'genvora/server'
import { PACKAGE_VERSION as testingVersion } from 'genvora/testing'
import { PACKAGE_VERSION as typesVersion } from 'genvora/types'
import { PACKAGE_VERSION as workerVersion } from 'genvora/worker'

const packageRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const bin = path.join(packageRoot, 'bin/genvora.js')

test('package exports resolve and export the package version', () => {
  assert.match(PACKAGE_VERSION, /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/)
  for (const version of [
    httpVersion,
    registryVersion,
    typesVersion,
    testingVersion,
    manifestVersion,
    workerVersion,
    mcpVersion,
    payvoraVersion,
  ]) {
    assert.equal(version, PACKAGE_VERSION)
  }
})

test('createGenVora does not throw NOT_IMPLEMENTED', () => {
  assert.throws(
    () => createGenVora(undefined, {}),
    (error: unknown) => {
      assert.ok(error instanceof GenVoraConfigError)
      assert.equal(error.name, 'GenVoraConfigError')
      assert.equal(error.code, 'INVALID_CONFIG')
      assert.notEqual(error.name, NOT_IMPLEMENTED)
      assert.notEqual(error.code, NOT_IMPLEMENTED)
      return true
    },
  )
})

test('genvora --help exits 0', () => {
  const result = spawnSync(process.execPath, [bin, '--help'], { encoding: 'utf8' })
  assert.equal(result.status, 0)
  assert.match(result.stdout ?? '', /doctor/)
  assert.match(result.stdout ?? '', /worker/)
})

test('unimplemented subcommands exit 2', () => {
  for (const command of ['doctor', 'migrate', 'manifest', 'features', 'init']) {
    const result = spawnSync(process.execPath, [bin, command], { encoding: 'utf8' })
    assert.equal(result.status, 2, command)
    assert.match(result.stderr ?? '', /NOT_IMPLEMENTED/)
  }
})

test('cli does not call the network', () => {
  const source = readFileSync(bin, 'utf8')
  for (const token of ['node:http', 'node:https', 'node:net', 'node:dns', 'undici', 'fetch(', 'XMLHttpRequest']) {
    assert.equal(source.includes(token), false, token)
  }
})
