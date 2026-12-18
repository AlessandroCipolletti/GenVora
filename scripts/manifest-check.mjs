import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const DESCRIPTION =
  'Headless TypeScript SDK for Fal.ai and ElevenLabs generation. Registry, webhooks, and logs. No GenVora account.'

const ENTRY_POINTS = ['server', 'http', 'registry', 'types', 'testing', 'manifest', 'worker', 'mcp', 'payvora', 'fal', 'elevenlabs', 'openai', 'anthropic', 'gemini', 'all']

const FEATURE_TESTS = {
  core: ['packages/genvora/test/smoke.test.ts'],
  registry: ['packages/genvora/src/registry/registry.test.ts'],
  'fal-generation': ['packages/genvora/test/fal-submit.test.ts', 'packages/genvora/test/fal-webhook.test.ts'],
  'elevenlabs-generation': ['packages/genvora/test/elevenlabs-runtime.test.ts'],
  'generation-logs': ['packages/genvora/test/storage.test.ts'],
  worker: ['packages/genvora/test/worker-queue.test.ts'],
  'payvora-billing': ['packages/genvora/test/payvora-billing.test.ts', 'packages/genvora/test/billing.test.ts'],
  'openai-generation': ['packages/genvora/test/openai-chat.test.ts'],
  'anthropic-generation': ['packages/genvora/test/anthropic-messages.test.ts'],
  'gemini-generation': ['packages/genvora/test/gemini-generate.test.ts', 'packages/genvora/test/gemini-live-translate.test.ts'],
}

const REQUIRED_LLMS_LINKS = [
  'docs/agents/host-integration.md',
  'docs/limitations.md',
  'docs/agents/coexistence.md',
  'skills/genvora/SKILL.md',
]

const REQUIRED_SERVICES = ['database', 'redis', 'ffmpeg']
const OPTIONAL_PROVIDERS = ['fal', 'elevenlabs', 'openai', 'anthropic', 'gemini']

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
if (canon([...featureIds].sort()) !== canon(Object.keys(FEATURE_TESTS).sort())) {
  fail(`capabilities features must be ${Object.keys(FEATURE_TESTS).join(', ')}.`)
}
for (const [featureId, files] of Object.entries(FEATURE_TESTS)) {
  const feature = capabilitiesPkg.features[featureId]
  if (!feature || feature.status !== 'present') fail(`${featureId} must be present.`)
  for (const relativePath of files) {
    if (!existsSync(path.join(root, relativePath))) fail(`${featureId} allowlisted test is missing: ${relativePath}`)
  }
  if (feature.tested !== true) {
    fail(`${featureId} must be tested. The allowlisted test file covers it. Do not mark a feature tested without that file.`)
  }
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
if (integrationRoot.generation !== undefined) {
  fail('integration generation is not a capability claim. docs/agents/capabilities.json is the source of tested features.')
}
if (canon(integrationRoot.imports) !== canon(ENTRY_POINTS.map((name) => `genvora/${name}`))) {
  fail(`integration imports must be ${ENTRY_POINTS.map((name) => `genvora/${name}`).join(', ')}.`)
}
if (integrationRoot.commands?.help_exit !== 0) fail('integration commands.help_exit must be 0.')
if (canon(Object.keys(integrationRoot.required_services ?? {})) !== canon(REQUIRED_SERVICES)) {
  fail(`integration required_services must be ${REQUIRED_SERVICES.join(', ')}.`)
}
if (canon(Object.keys(integrationRoot.optional_providers ?? {})) !== canon(OPTIONAL_PROVIDERS)) {
  fail(`integration optional_providers must be ${OPTIONAL_PROVIDERS.join(', ')}.`)
}
if (integrationRoot.optional_providers?.fal?.env !== 'FAL_KEY') {
  fail('integration optional_providers.fal.env must be FAL_KEY.')
}
if (integrationRoot.optional_providers?.elevenlabs?.env !== 'ELEVENLABS_API_KEY') {
  fail('integration optional_providers.elevenlabs.env must be ELEVENLABS_API_KEY.')
}
if (integrationRoot.optional_providers?.openai?.env !== 'OPENAI_API_KEY') {
  fail('integration optional_providers.openai.env must be OPENAI_API_KEY.')
}
if (integrationRoot.optional_providers?.anthropic?.env !== 'ANTHROPIC_API_KEY') {
  fail('integration optional_providers.anthropic.env must be ANTHROPIC_API_KEY.')
}
if (integrationRoot.optional_providers?.gemini?.env !== 'GEMINI_API_KEY') {
  fail('integration optional_providers.gemini.env must be GEMINI_API_KEY.')
}
if (canon(integrationRoot.recipes) !== canon(['examples/node-sqlite'])) {
  fail('integration recipes must list examples/node-sqlite.')
}
if (integrationRoot.verify_command !== 'pnpm run verify') {
  fail('integration verify_command must be pnpm run verify.')
}
const llms = readFileSync(path.join(root, 'llms.txt'), 'utf8')
for (const link of REQUIRED_LLMS_LINKS) {
  if (!llms.includes(link)) fail(`llms.txt must link ${link}.`)
}

const pkgJson = readJson('packages/genvora/package.json')
if (!String(pkgJson.scripts?.build ?? '').includes('llms-full.txt')) {
  fail('package build must copy llms-full.txt into the package directory.')
}
if (pkgJson.name !== 'genvora') fail('package name must be genvora.')
if (pkgJson.description !== DESCRIPTION) fail(`package description must be exactly: ${DESCRIPTION}`)
if (pkgJson.license !== 'MIT') fail('package license must be MIT.')
if (pkgJson.engines?.node !== '>=22.13') fail('package engines.node must be >=22.13.')
if (pkgJson.repository?.url !== 'PLACEHOLDER_REPOSITORY_URL') {
  fail(
    'repository.url must stay PLACEHOLDER_REPOSITORY_URL until a real remote exists. When you set the real URL, update this check and docs/NEW_SDK_CHECKLIST.md. Do not invent an owner.',
  )
}
for (const fileName of ['genvora.integration.json', 'llms.txt', 'llms-full.txt', 'capabilities.json']) {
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
