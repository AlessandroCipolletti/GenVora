import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sourceDirName = ['Boo', 'strad', '-AI'].join('')
const sourceRootExplicit = Boolean(process.env.GENVORA_SOURCE_ROOT)
const sourceRoot = sourceRootExplicit
  ? path.resolve(process.env.GENVORA_SOURCE_ROOT)
  : path.resolve(repoRoot, '..', sourceDirName)
const sourceAvailable = existsSync(sourceRoot)

const inventoryPath = path.join(repoRoot, 'docs/internal/extraction-inventory.md')
const failures = []

function fail(message) {
  failures.push(message)
}

/**
 * Feature registration is read from git HEAD of the sibling registry
 * (libs/shared/src/generation/registry.ts), not the dirty working tree.
 * The workflow id map that registry references is read from the same commit.
 * A dirty sibling checkout must not fail GenVora CI.
 * A clean clone has no sibling. That cross-check is skipped.
 * GENVORA_SOURCE_ROOT still fails when that path is missing.
 * Inventory counts stay valid against the GenVora registry either way.
 */
function readCommitted(relativePath) {
  try {
    return execFileSync('git', ['show', `HEAD:${relativePath}`], {
      cwd: sourceRoot,
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (error) {
    const stderr =
      error !== null && typeof error === 'object' && 'stderr' in error ? String(error.stderr).trim() : ''
    fail(`Could not read committed ${relativePath} from git HEAD${stderr ? `: ${stderr}` : ''}`)
    return ''
  }
}

if (sourceRootExplicit && !sourceAvailable) {
  fail(`Source repository not found at ${sourceRoot}`)
}

if (!existsSync(inventoryPath)) {
  fail(`Missing inventory at ${inventoryPath}`)
}

const inventory = existsSync(inventoryPath) ? readFileSync(inventoryPath, 'utf8') : ''

const registryHeading = '## Registry features'
const sourceHeading = '## Source files'
const registryStart = inventory.indexOf(registryHeading)
const sourceStart = inventory.indexOf(sourceHeading)
if (registryStart < 0 || sourceStart < registryStart) {
  fail('Inventory is missing the registry features table')
}

const registrySection = registryStart >= 0 ? inventory.slice(registryStart, sourceStart) : ''
const featureRows = []
for (const line of registrySection.split('\n')) {
  if (!line.startsWith('| `')) continue
  const cells = line
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim())
  if (cells.length < 9) {
    fail(`Registry row has ${cells.length} cells: ${line}`)
    continue
  }
  const unwrap = (value) => value.replace(/^`+|`+$/g, '')
  const featureId = unwrap(cells[0])
  const testCell = unwrap(cells[7])
  const testPath = testCell === '-' ? null : testCell
  featureRows.push({
    featureId,
    disposition: cells[1],
    provider: cells[2],
    output: cells[3],
    prep: cells[4],
    executionRoute: cells[5],
    source: unwrap(cells[6]),
    testPath,
    note: cells[8],
  })
}

const seen = new Map()
for (const row of featureRows) {
  if (seen.has(row.featureId)) fail(`Feature ${row.featureId} is listed more than once`)
  seen.set(row.featureId, row)
  if (!['move', 'stay', 'move-later', 'native'].includes(row.disposition)) {
    fail(`${row.featureId} has disposition ${row.disposition}`)
  }
  if (row.disposition === 'native') {
    if (!row.source.startsWith('packages/genvora/')) {
      fail(`${row.featureId} native source must live under packages/genvora/`)
    }
    const nativeSource = path.join(repoRoot, row.source)
    if (!existsSync(nativeSource) || !statSync(nativeSource).isFile()) {
      fail(`Native source missing: ${row.source}`)
    }
  }
  if (row.disposition === 'move' || row.disposition === 'move-later' || row.disposition === 'native') {
    if (!['fal', 'elevenlabs', 'openai', 'anthropic', 'gemini'].includes(row.provider)) {
      fail(`${row.featureId} provider must be fal, elevenlabs, openai, anthropic, or gemini`)
    }
    if (!['image', 'video', 'audio', 'text'].includes(row.output)) {
      fail(`${row.featureId} output must be image, video, audio, or text`)
    }
    if (!['none', 'split', 'fit', 'chunk', 'split+fit', 'normalize'].includes(row.prep)) {
      fail(`${row.featureId} prep must be none, split, fit, chunk, split+fit, or normalize`)
    }
    if (
      row.executionRoute !== 'fal-fall-through' &&
      !row.executionRoute.startsWith('named-job:')
    ) {
      fail(`${row.featureId} executionRoute must be fal-fall-through or named-job:`)
    }
    if (row.disposition === 'move-later' && (row.note === '-' || row.note.length < 20)) {
      fail(`${row.featureId} move-later row needs a reason`)
    }
  }
}

const requiredStay = [
  'text-concatenation',
  'text-split',
  'audio-concatenation',
  'video-editing-concatenation',
  'extract-frame',
  'extract-audio',
  'mute-video',
  'change-audio-speed',
  'change-video-speed',
  'cut-video',
  'cut-audio',
  'describe-video-scenes',
  'plan-video-scenes',
]

for (const featureId of requiredStay) {
  const row = seen.get(featureId)
  if (!row) fail(`Required stay feature ${featureId} is missing`)
  else if (row.disposition !== 'stay') fail(`${featureId} must stay`)
}

for (const featureId of seen.keys()) {
  if (
    featureId.startsWith('claude-') &&
    ![
      'claude-fable-5-1',
      'claude-opus-5-5',
      'claude-sonnet-5-5',
      'claude-haiku-5-5',
      'claude-haiku-4-5',
      'claude-sonnet-4-6',
      'claude-opus-4-8',
      'claude-fable-5',
    ].includes(featureId) &&
    seen.get(featureId).disposition !== 'stay'
  ) {
    fail(`${featureId} is a Claude LLM node and must stay`)
  }
  if (
    featureId.startsWith('gpt-') &&
    ![
      'gpt-image-2',
      'gpt-image-2-5-flare',
      'gpt-image-2-6',
      'gpt-5-4-mini',
      'gpt-6-astra',
      'gpt-6-1-sol',
      'gpt-6-luna',
      'gpt-5-5',
      'gpt-5-6-sol',
      'gpt-5-6-terra',
      'gpt-5-6-luna',
    ].includes(featureId) &&
    seen.get(featureId).disposition !== 'stay'
  ) {
    fail(`${featureId} is a GPT LLM node and must stay`)
  }
}

const declared = {}
for (const line of inventory.split('\n')) {
  const match = line.match(/^- registry-(move-later|move|stay|native): (\d+)$/)
  if (match) declared[match[1]] = Number(match[2])
}
const actual = { move: 0, stay: 0, 'move-later': 0, native: 0 }
for (const row of featureRows) actual[row.disposition] += 1
for (const key of ['move', 'stay', 'move-later', 'native']) {
  if (declared[key] !== actual[key]) {
    fail(`Declared registry-${key} ${declared[key] ?? 'missing'} but table has ${actual[key]}`)
  }
}
if (actual['move-later'] !== 0) {
  fail('v1 inventory must not defer a Fal or ElevenLabs feature')
}

const extractActor = seen.get('extract-actor')
if (!extractActor || extractActor.disposition !== 'move') {
  fail('extract-actor must move')
} else if (
  !extractActor.note.includes('extract-actor:from-video') ||
  !extractActor.note.includes('fal-ai/nano-banana-2/edit')
) {
  fail('extract-actor move row must record the frame-prep pipeline and the Fal model')
}

const transcribeVideo = seen.get('transcribe-video')
if (!transcribeVideo || transcribeVideo.disposition !== 'move') {
  fail('transcribe-video must move')
} else if (
  !transcribeVideo.note.includes('transcribe-video:extract-audio') ||
  !transcribeVideo.note.includes('elevenlabs:transcribe')
) {
  fail('transcribe-video move row must record extract-audio then Scribe')
}

const lipSync = seen.get('lip-sync')
if (!lipSync || lipSync.prep !== 'normalize') {
  fail('lip-sync prep is duration match, not provider-fit')
}

if (
  !inventory.includes(
    'Registry move sources are copied in step 02 to packages/genvora/src/registry/features/ with the same file name.',
  )
) {
  fail('Inventory must say where step 02 copies feature modules')
}
if (!inventory.includes('video-split:concatenate-and-process')) {
  fail('Inventory must say split chunks concatenate before a single host ingest')
}

for (const row of featureRows) {
  if (row.disposition !== 'move') continue
  if (!row.source.startsWith('libs/shared/src/generation/features/')) {
    fail(`${row.featureId} source is not a feature module`)
  }
}

const doNotCopyHeading = '## Do not copy'
const doNotCopyStart = inventory.indexOf(doNotCopyHeading)
const sourceSection = sourceStart >= 0 ? inventory.slice(sourceStart, doNotCopyStart < 0 ? undefined : doNotCopyStart) : ''
const sourceRows = []
for (const line of sourceSection.split('\n')) {
  if (!line.startsWith('| move') && !line.startsWith('| stay')) continue
  const cells = line
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim())
  if (cells.length < 5 || cells[0] === 'disposition') continue
  sourceRows.push({
    disposition: cells[0],
    step: cells[1],
    source: cells[2].replace(/^`+|`+$/g, ''),
    destination: cells[3],
    note: cells[4],
  })
}

const allowedMoveSteps = new Set(['02', '04', '06', '07', '08', '09'])
for (const row of sourceRows) {
  if (row.disposition === 'move-later') {
    fail(`${row.source} is move-later. Record the host preprocess on a move row.`)
  }
  if (row.disposition !== 'move') continue
  if (!allowedMoveSteps.has(row.step)) {
    fail(`${row.source} move row must name step 02, 04, 06, 07, 08, or 09`)
  }
  if (!row.destination.includes('packages/genvora/')) {
    fail(`${row.source} move row must name a GenVora destination`)
  }
}

function requireMove(source, step, destinationIncludes) {
  const match = sourceRows.some(
    (row) =>
      row.disposition === 'move' &&
      row.step === step &&
      row.source === source &&
      row.destination.includes(destinationIncludes),
  )
  if (!match) {
    fail(`Missing move step ${step} row for ${source} -> ${destinationIncludes}`)
  }
}

requireMove('libs/shared/src/generation/types.ts', '02', 'packages/genvora/src/registry/types.ts')
requireMove('libs/shared/src/generation/registry.ts', '02', 'packages/genvora/src/registry/registry.ts')
requireMove('libs/shared/src/generation/features/index.ts', '02', 'packages/genvora/src/registry/features/index.ts')
requireMove('libs/shared/src/generation/creditsMath.ts', '02', 'packages/genvora/src/registry/creditsMath.ts')
requireMove('libs/shared/src/generation/resolveInputRestrictions.ts', '02', 'packages/genvora/src/registry/resolveInputRestrictions.ts')
requireMove('libs/shared/src/generation/falImageSize.ts', '02', 'packages/genvora/src/registry/falImageSize.ts')
requireMove('libs/shared/src/generation/elevenlabsStemSeparation.ts', '02', 'packages/genvora/src/registry/elevenlabsStemSeparation.ts')
requireMove('libs/shared/src/generation/imageInputAspectRatio.ts', '02', 'packages/genvora/src/registry/imageInputAspectRatio.ts')
requireMove('libs/shared/src/generation/videoInputProviderFit.ts', '02', 'packages/genvora/src/registry/videoInputProviderFit.ts')
requireMove('apps/backend/src/generation/fal.service.ts', '06', 'packages/genvora/src/providers/fal/')
requireMove('apps/backend/src/generation/fal-queue-polling.ts', '06', 'packages/genvora/src/providers/fal/')
requireMove('apps/backend/src/generation/provider-payload-adapters/registry.service.ts', '06', 'packages/genvora/src/runtime/payload-adapters/')
requireMove('apps/backend/src/generation/elevenlabs-transcription.service.ts', '08', 'packages/genvora/src/providers/elevenlabs/')
requireMove('apps/backend/src/utils/elevenlabsHttpRetry.ts', '08', 'packages/genvora/src/providers/elevenlabs/')
requireMove('apps/backend/src/utils/elevenlabsErrorClassification.ts', '08', 'packages/genvora/src/providers/elevenlabs/')
requireMove('apps/backend/src/jobs/handlers/elevenlabs-transcribe.handler.ts', '08', 'packages/genvora/src/runtime/jobs/')
requireMove('apps/backend/src/jobs/handlers/text-to-speech-generate.handler.ts', '08', 'packages/genvora/src/runtime/jobs/')
requireMove('apps/backend/src/jobs/handlers/transcribe-video-extract-audio.handler.ts', '08', 'packages/genvora/src/runtime/jobs/transcribe-video-extract-audio.ts')
requireMove('apps/backend/src/jobs/handlers/extract-actor-from-video.handler.ts', '09', 'packages/genvora/src/runtime/jobs/extract-actor-from-video.ts')
requireMove('apps/backend/src/generation/generation.service.ts', '06', 'packages/genvora/src/runtime/submit-orchestrator.ts')
requireMove('apps/backend/src/generation/generation.service.ts', '09', 'packages/genvora/src/runtime/submit-orchestrator.ts')
requireMove('apps/backend/src/generation/webhook.controller.ts', '07', 'packages/genvora/src/http/')
requireMove('apps/backend/src/generation/generation-log.service.ts', '04', 'packages/genvora/src/storage/generation-logs.ts')
requireMove('apps/backend/src/generation/convert-reference-image.ts', '09', 'packages/genvora/src/runtime/reference-images/')

const doNotCopy = doNotCopyStart >= 0 ? inventory.slice(doNotCopyStart) : ''
for (const needle of ['PrismaService', 'AssetService', 'CreditsService', 'JobQueueService', 'ValidWorkflowJson']) {
  if (!doNotCopy.includes(needle)) fail(`Do-not-copy list is missing ${needle}`)
}

if (sourceAvailable) {
  const registryRelative = 'libs/shared/src/generation/registry.ts'
  const sharedRelative = 'libs/shared/src/workflow/shared.ts'
  const registry = readCommitted(registryRelative)
  const shared = readCommitted(sharedRelative)
  if (registry && shared) {
    const ids = new Map()
    const objectMatch = shared.match(/export const WorkflowNodeType = \{([\s\S]*?)\} as const/)
    if (!objectMatch) fail('Could not read workflow node ids')
    else {
      for (const match of objectMatch[1].matchAll(/(\w+):\s*'([a-z0-9-]+)'/g)) {
        ids.set(match[1], match[2])
      }
    }
    const blockMatch = registry.match(
      /export const GENERATION_FEATURES[\s\S]*?=\s*\{([\s\S]*?)\n\}/,
    )
    if (!blockMatch) fail('Could not read GENERATION_FEATURES')
    else {
      const keys = []
      for (const match of blockMatch[1].matchAll(/\[WorkflowNodeType\.(\w+)\]/g)) {
        const featureId = ids.get(match[1])
        if (!featureId) fail(`Unknown workflow id ${match[1]}`)
        else keys.push(featureId)
      }
      const unique = new Set(keys)
      if (unique.size !== keys.length) fail('GENERATION_FEATURES has duplicate keys')
      for (const featureId of unique) {
        if (!seen.has(featureId)) fail(`GENERATION_FEATURES key ${featureId} is missing from the inventory`)
      }
      for (const featureId of seen.keys()) {
        if (seen.get(featureId).disposition === 'native') continue
        if (!unique.has(featureId)) fail(`Inventory feature ${featureId} is not a GENERATION_FEATURES key`)
      }
    }
  }

  const sourcePaths = new Set()
  for (const match of inventory.matchAll(/`((?:libs|apps)\/[^`]+)`/g)) {
    sourcePaths.add(match[1])
  }
  if (sourcePaths.size === 0) fail('Inventory lists no source paths')
  for (const relativePath of sourcePaths) {
    const fullPath = path.join(sourceRoot, relativePath)
    if (!existsSync(fullPath) || !statSync(fullPath).isFile()) {
      fail(`Listed source path does not exist: ${relativePath}`)
    }
  }
}

const staySurfaces = [
  'apps/backend/src/generation/remotion-render.service.ts',
  'apps/backend/src/voices/voices.service.ts',
  'apps/backend/src/workspaces/elevenlabs-integration-crypto.module.ts',
  'apps/backend/src/workspaces/elevenlabs-api-key-crypto.service.ts',
]
for (const relativePath of staySurfaces) {
  if (!inventory.includes(`\`${relativePath}\``)) {
    fail(`Stay surface missing from inventory: ${relativePath}`)
  }
}

const registrySourcePath = path.join(repoRoot, 'packages/genvora/src/registry/registry.ts')
const featureIndexPath = path.join(repoRoot, 'packages/genvora/src/registry/features/index.ts')
const registrySource = existsSync(registrySourcePath) ? readFileSync(registrySourcePath, 'utf8') : ''
const featureIndex = existsSync(featureIndexPath) ? readFileSync(featureIndexPath, 'utf8') : ''
if (!registrySource) fail('GenVora registry source is missing')
if (!featureIndex) fail('GenVora feature index is missing')

const registryBlock = registrySource.match(/export const GENERATION_FEATURES[\s\S]*?=\s*\{([\s\S]*?)\n\}/)
const registryIds = []
if (!registryBlock) fail('Could not read GenVora GENERATION_FEATURES')
else {
  for (const match of registryBlock[1].matchAll(/^\s*'([a-z0-9-]+)':/gm)) registryIds.push(match[1])
}
if (registryIds.length === 0) fail('GenVora registry exported no feature ids')
const registryIdSet = new Set(registryIds)
for (const featureId of registryIds) {
  const row = seen.get(featureId)
  if (!row) fail(`Registry featureId ${featureId} has no inventory row`)
  else if (row.disposition === 'stay') fail(`Stayed feature ${featureId} is exported from the registry`)
}
for (const featureId of ['text-split', 'cut-video', 'cut-audio', 'mute-video']) {
  if (registryIdSet.has(featureId)) fail(`Stayed feature ${featureId} is exported from the registry`)
}
for (const row of featureRows) {
  if (row.disposition !== 'native') continue
  const registryKey = `'${row.featureId}':`
  if (!registryBlock || !registryBlock[1].includes(registryKey)) {
    fail(`Native feature ${row.featureId} is missing from the GenVora registry`)
  }
}
for (const row of featureRows) {
  if (row.disposition !== 'stay') continue
  const base = path.basename(row.source, '.ts')
  if (featureIndex.includes(`./${base}.js`)) {
    fail(`Stayed feature ${row.featureId} is exported from the registry`)
  }
}

if (failures.length > 0) {
  for (const message of failures) console.error(message)
  process.exit(1)
}

const siblingNote = sourceAvailable ? '' : ' (sibling cross-check skipped)'
console.log(
  `extraction inventory: move ${actual.move}, stay ${actual.stay}, move-later ${actual['move-later']}, native ${actual.native}${siblingNote}`,
)
