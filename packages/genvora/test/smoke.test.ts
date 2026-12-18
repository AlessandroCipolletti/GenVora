import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { PACKAGE_VERSION as httpVersion, handleFalWebhook } from 'genvora/http'
import { PACKAGE_VERSION as manifestVersion } from 'genvora/manifest'
import { PACKAGE_VERSION as mcpVersion } from 'genvora/mcp'
import { PACKAGE_VERSION as payvoraVersion } from 'genvora/payvora'
import {
  DEFAULT_EXTEND_FEATURE_ID,
  DEFAULT_IMAGE_FEATURE_ID,
  DEFAULT_MOTION_FEATURE_ID,
  DEFAULT_VIDEO_FEATURE_ID,
  PACKAGE_VERSION as registryVersion,
} from 'genvora/registry'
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
  assert.equal(typeof handleFalWebhook, 'function')
  assert.equal(DEFAULT_IMAGE_FEATURE_ID, 'nano-banana-3')
  assert.equal(DEFAULT_VIDEO_FEATURE_ID, 'seedance-2-5')
  assert.equal(DEFAULT_MOTION_FEATURE_ID, 'kling-motion-v2-6-pro')
  assert.equal(DEFAULT_EXTEND_FEATURE_ID, 'muse-video-2-extend')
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
  assert.doesNotMatch(result.stdout ?? '', /ffmpeg-fixture/)
})

test('data commands are implemented', () => {
  const env: NodeJS.ProcessEnv = { ...process.env, FAL_MOCK_MODE: 'true', SKIP_TUNNELS: '1' }
  delete env.GENVORA_DATABASE_URL
  delete env.REDIS_URL
  delete env.WEBHOOK_BASE_URL
  const manifest = spawnSync(process.execPath, [bin, 'manifest', '--json'], { encoding: 'utf8', env })
  assert.equal(manifest.status, 0)
  assert.equal(JSON.parse(manifest.stdout ?? '').name, 'genvora')
  const features = spawnSync(process.execPath, [bin, 'features', 'list', '--json'], { encoding: 'utf8', env })
  assert.equal(features.status, 0)
  const row = JSON.parse(features.stdout ?? '').features[0]
  assert.equal(typeof row.featureId, 'string')
  assert.equal(typeof row.providerKind, 'string')
  assert.equal(typeof row.executionRoute, 'string')
  assert.equal(row.costFunction, 'costInCredits')
  const migrate = spawnSync(process.execPath, [bin, 'migrate', '--json'], { encoding: 'utf8', env })
  assert.equal(migrate.status, 1)
  assert.equal(JSON.parse(migrate.stdout ?? '').code, 'DATABASE_URL_MISSING')
  assert.doesNotMatch(`${manifest.stderr ?? ''}${features.stderr ?? ''}`, /NOT_IMPLEMENTED/)
})

test('cli does not call the network', () => {
  const source = readFileSync(bin, 'utf8')
  for (const token of ['node:http', 'node:https', 'node:net', 'node:dns', 'undici', 'fetch(', 'XMLHttpRequest']) {
    assert.equal(source.includes(token), false, token)
  }
})
