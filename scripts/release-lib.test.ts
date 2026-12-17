import assert from 'node:assert/strict'
import test from 'node:test'
import {
  INTEGRATION_BASENAME,
  NPM_PACKAGE_NAME,
  REQUIRED_PACK_FILES,
  ReleaseError,
  SDK_DIR,
  VERSION_FILES,
  bumpVersion,
  distTagFor,
  resolveTargetVersion,
  rewriteChangelog,
  rewriteVersionFile,
  setPackageVersion,
  verifyPackFiles,
} from './release-lib.ts'

test('release identity is the genvora package', () => {
  assert.equal(NPM_PACKAGE_NAME, 'genvora')
  assert.equal(SDK_DIR, 'packages/genvora')
  assert.equal(INTEGRATION_BASENAME, 'genvora.integration.json')
  assert.ok(VERSION_FILES.includes(INTEGRATION_BASENAME))
  assert.ok(VERSION_FILES.includes(`${SDK_DIR}/${INTEGRATION_BASENAME}`))
  assert.ok(VERSION_FILES.includes(`${SDK_DIR}/package.json`))
})

test('bumpVersion follows semver for stable and prerelease bumps', () => {
  assert.equal(bumpVersion('0.0.0', 'patch'), '0.0.1')
  assert.equal(bumpVersion('0.1.0', 'minor'), '0.2.0')
  assert.equal(bumpVersion('0.1.0', 'rc'), '0.1.1-rc.0')
})

test('rewriteVersionFile updates version sites', () => {
  assert.equal(
    rewriteVersionFile(`${SDK_DIR}/src/version.ts`, "export const PACKAGE_VERSION = '0.0.0'\n", '0.1.0'),
    "export const PACKAGE_VERSION = '0.1.0'\n",
  )
  assert.equal(
    rewriteVersionFile(INTEGRATION_BASENAME, '{\n  "package_version": "0.0.0"\n}\n', '0.1.0-rc.1'),
    '{\n  "package_version": "0.1.0-rc.1"\n}\n',
  )
})

test('setPackageVersion changes only the version line', () => {
  const text = '{\n  "name": "genvora",\n  "version": "0.0.0",\n  "x": 1\n}\n'
  assert.equal(setPackageVersion(text, '0.0.1'), '{\n  "name": "genvora",\n  "version": "0.0.1",\n  "x": 1\n}\n')
})

test('verifyPackFiles requires the published tarball layout', () => {
  const ok = [...REQUIRED_PACK_FILES]
  assert.deepEqual(verifyPackFiles(ok), [])
  assert.ok(verifyPackFiles([...ok, 'leak.ts']).some((p) => p.includes('unexpected')))
  assert.ok(verifyPackFiles([...ok, 'dist/registry/features/nano-banana-3.test.js']).some((p) => p.includes('test file')))
  assert.ok(verifyPackFiles([...ok, 'dist/registry/features/nano-banana-3.test.d.ts']).some((p) => p.includes('test file')))
})

test('rewriteChangelog moves Unreleased entries on stable release', () => {
  const input = '## Unreleased\n\n- First feature.\n\n## 0.0.0 - 2026-01-01\n'
  const result = rewriteChangelog(input, '0.1.0', '2026-02-01')
  assert.equal(result.changed, true)
  assert.match(result.text, /## 0\.1\.0 - 2026-02-01/)
})

test('explicit versions must not go backwards', () => {
  assert.throws(() => resolveTargetVersion('0.2.0', '0.1.0'), ReleaseError)
})

test('distTagFor uses next for prereleases', () => {
  assert.equal(distTagFor('0.1.0-rc.0'), 'next')
  assert.equal(distTagFor('0.1.0'), 'latest')
})