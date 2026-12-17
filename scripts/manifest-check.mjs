import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const DESCRIPTION =
  'Headless TypeScript SDK for Fal.ai and ElevenLabs generation. Registry, webhooks, and logs. No GenVora account.'

const ENTRY_POINTS = ['server', 'http', 'registry', 'types', 'testing', 'manifest', 'worker', 'mcp', 'payvora']

const NOT_IMPLEMENTED_COMMANDS = ['doctor', 'migrate', 'manifest', 'features', 'init']

function canon(value) {
  if (Array.isArray(value)) return `[${value.map((item) => canon(item)).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canon(value[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

function readJson(relativePath) {
  return JSON.parse(readFileSync(path.join(root, relativePath), 'utf8'))
}

function fail(message) {
  console.error(message)
  process.exit(1)
}

const capabilitiesPkg = readJson('packages/genvora/capabilities.json')
const capabilitiesDocs = readJson('docs/agents/capabilities.json')
if (canon(capabilitiesPkg) !== canon(capabilitiesDocs)) {
  fail(
    'capabilities.json mismatch: packages/genvora/capabilities.json and docs/agents/capabilities.json must stay identical.',
  )
}

if (capabilitiesPkg.name !== 'genvora') fail('capabilities name must be genvora.')
if (capabilitiesPkg.hostedControlPlane !== 'unsupported') {
  fail('hostedControlPlane must stay unsupported. GenVora has no hosted control plane.')
}
const featureIds = Object.keys(capabilitiesPkg.features ?? {})
if (featureIds.length !== 1 || featureIds[0] !== 'core') {
  fail(
    'Only the core feature may be present. Update scripts/manifest-check.mjs in the same change that adds another feature.',
  )
}
if (capabilitiesPkg.features.core.status !== 'present' || capabilitiesPkg.features.core.tested !== false) {
  fail('core must be present and not tested. There is no generation behavior yet.')
}

const integrationRoot = readJson('genvora.integration.json')
const integrationPkg = readJson('packages/genvora/genvora.integration.json')
if (canon(integrationRoot) !== canon(integrationPkg)) {
  fail('genvora.integration.json mismatch: the repo root copy and packages/genvora/genvora.integration.json must stay identical.')
}
if (integrationRoot.package_name !== 'genvora') fail('integration package_name must be genvora.')
if (integrationRoot.needs_account !== false) fail('integration needs_account must be false. There is no GenVora account.')
if (integrationRoot.hosted_control_plane !== 'unsupported') {
  fail('integration hosted_control_plane must be unsupported.')
}
if (integrationRoot.generation !== 'not_implemented') {
  fail('integration generation must stay not_implemented until a later step adds it.')
}
if (canon(integrationRoot.imports) !== canon(ENTRY_POINTS.map((name) => `genvora/${name}`))) {
  fail(`integration imports must be ${ENTRY_POINTS.map((name) => `genvora/${name}`).join(', ')}.`)
}
if (canon(integrationRoot.commands?.not_implemented) !== canon(NOT_IMPLEMENTED_COMMANDS)) {
  fail(`integration not_implemented commands must be ${NOT_IMPLEMENTED_COMMANDS.join(', ')}.`)
}
if (integrationRoot.commands?.help_exit !== 0 || integrationRoot.commands?.not_implemented_exit !== 2) {
  fail('integration command exits must be help_exit 0 and not_implemented_exit 2.')
}

const pkgJson = readJson('packages/genvora/package.json')
if (pkgJson.name !== 'genvora') fail('package name must be genvora.')
if (pkgJson.description !== DESCRIPTION) fail(`package description must be exactly: ${DESCRIPTION}`)
if (pkgJson.license !== 'MIT') fail('package license must be MIT.')
if (pkgJson.engines?.node !== '>=22.13') fail('package engines.node must be >=22.13.')
if (pkgJson.repository?.url !== 'PLACEHOLDER_REPOSITORY_URL') {
  fail(
    'repository.url must stay PLACEHOLDER_REPOSITORY_URL until a real remote exists. When you set the real URL, update this check and docs/NEW_SDK_CHECKLIST.md. Do not invent an owner.',
  )
}
for (const fileName of ['genvora.integration.json', 'llms.txt', 'capabilities.json']) {
  if (!Array.isArray(pkgJson.files) || !pkgJson.files.includes(fileName)) {
    fail(`package.json files must include ${fileName}.`)
  }
}
if (pkgJson.bin?.genvora !== 'bin/genvora.js') fail('package bin.genvora must be bin/genvora.js.')

const exportNames = Object.keys(pkgJson.exports ?? {})
if (canon(exportNames) !== canon(ENTRY_POINTS.map((name) => `./${name}`))) {
  fail(`package exports must be exactly ${ENTRY_POINTS.map((name) => `./${name}`).join(', ')}.`)
}
for (const name of ENTRY_POINTS) {
  const entry = pkgJson.exports[`./${name}`]
  const js = `./dist/${name}/index.js`
  const dts = `./dist/${name}/index.d.ts`
  if (!entry || entry.types !== dts || entry.import !== js || entry.require !== js || entry.default !== js) {
    fail(`export ./${name} must resolve types to ${dts} and JavaScript to ${js}.`)
  }
}

const versionSource = readFileSync(path.join(root, 'packages/genvora/src/version.ts'), 'utf8')
const versionMatch = /export const PACKAGE_VERSION = '([^']+)'/.exec(versionSource)
if (
  versionMatch?.[1] !== pkgJson.version ||
  capabilitiesPkg.version !== pkgJson.version ||
  integrationRoot.package_version !== pkgJson.version
) {
  fail('package.json version, PACKAGE_VERSION, capabilities version, and integration package_version must match.')
}
