import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  ELEVENLABS_MUSIC_25_AUDIO_WINDOW_MS_MAX,
  ELEVENLABS_MUSIC_25_CHUNK_COUNT_MAX,
  ELEVENLABS_MUSIC_25_CHUNK_COUNT_MIN,
  ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MAX,
  ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MIN,
  ELEVENLABS_MUSIC_25_DEFAULT_AUDIO_START_MS,
  ELEVENLABS_MUSIC_25_DEFAULT_FORCE_INSTRUMENTAL,
  ELEVENLABS_MUSIC_25_DEFAULT_OUTPUT_FORMAT,
  ELEVENLABS_MUSIC_25_LENGTH_MS_MAX,
  ELEVENLABS_MUSIC_25_LENGTH_MS_MIN,
  ELEVENLABS_MUSIC_25_PROMPT_MAX_LENGTH,
  ELEVENLABS_MUSIC_25_SEED_MAX,
  ELEVENLABS_MUSIC_25_SEED_MIN,
  ElevenLabsMusic25ContextAdherence,
  ElevenLabsMusic25OutputFormats,
  ElevenLabsMusic25ReferenceStrengths,
  elevenLabsMusic25ChunkTextIssue,
} from './elevenlabs-music-2-5-fal-limits.js'
import {
  ELEVENLABS_MUSIC_25_USD_PER_MINUTE,
  elevenLabsMusic25CostUsd,
  elevenLabsMusic25PlanDurationMs,
} from './elevenlabs-music-2-5-pricing.js'

export const ELEVENLABS_MUSIC_25_FAL_MODEL = 'elevenlabs/music/v2.5' as const

export const ElevenLabsMusic25OutputFormatSchema = z.enum(ElevenLabsMusic25OutputFormats)
export const ElevenLabsMusic25ContextAdherenceSchema = z.enum(ElevenLabsMusic25ContextAdherence)
export const ElevenLabsMusic25ReferenceStrengthSchema = z.enum(ElevenLabsMusic25ReferenceStrengths)

function safeInteger(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^-?\d+$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

const OptionalPrompt = z.preprocess((value) => {
  if (value == null) return undefined
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  return trimmed.length === 0 ? undefined : trimmed
}, z.string().min(1).max(ELEVENLABS_MUSIC_25_PROMPT_MAX_LENGTH).optional())

const OptionalLengthMs = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().min(ELEVENLABS_MUSIC_25_LENGTH_MS_MIN).max(ELEVENLABS_MUSIC_25_LENGTH_MS_MAX).optional())

const OptionalSeed = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().min(ELEVENLABS_MUSIC_25_SEED_MIN).max(ELEVENLABS_MUSIC_25_SEED_MAX).optional())

const OutputFormatPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return ELEVENLABS_MUSIC_25_DEFAULT_OUTPUT_FORMAT
  return value
}, ElevenLabsMusic25OutputFormatSchema.default(ELEVENLABS_MUSIC_25_DEFAULT_OUTPUT_FORMAT))

const BooleanPreprocess = (fallback: boolean) =>
  z.preprocess((value) => {
    if (value == null || value === '') return fallback
    if (value === 'true') return true
    if (value === 'false') return false
    return value
  }, z.boolean().default(fallback))

const StyleList = z.array(z.string().trim().min(1))

const AudioReferenceSchema = z
  .object({
    audioAssetId: z.string().uuid(),
    startMs: z.preprocess((value) => {
      if (value == null || value === '') return ELEVENLABS_MUSIC_25_DEFAULT_AUDIO_START_MS
      return safeInteger(value) ?? value
    }, z.number().int().min(0).default(ELEVENLABS_MUSIC_25_DEFAULT_AUDIO_START_MS)),
    endMs: z.preprocess((value) => {
      if (value == null || value === '') return undefined
      return safeInteger(value) ?? value
    }, z.number().int().positive().optional()),
    strength: z.preprocess((value) => {
      if (value == null || value === '') return undefined
      return value
    }, ElevenLabsMusic25ReferenceStrengthSchema.optional()),
  })
  .superRefine((data, ctx) => {
    const endMs = data.endMs
    const startMs = data.startMs ?? ELEVENLABS_MUSIC_25_DEFAULT_AUDIO_START_MS
    if (endMs != null && endMs <= startMs) {
      ctx.addIssue({
        code: 'custom',
        path: ['endMs'],
        message: 'Audio reference endMs must be after startMs',
      })
    }
    if (endMs != null && endMs - startMs > ELEVENLABS_MUSIC_25_AUDIO_WINDOW_MS_MAX) {
      ctx.addIssue({
        code: 'custom',
        path: ['endMs'],
        message: `Audio reference window is at most ${ELEVENLABS_MUSIC_25_AUDIO_WINDOW_MS_MAX} ms`,
      })
    }
  })

const ChunkSchema = z
  .object({
    text: z.preprocess((value) => (typeof value === 'string' ? value.trim() : value), z.string().min(1)),
    durationMs: z.preprocess((value) => safeInteger(value) ?? value, z.number().int().min(ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MIN).max(ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MAX)),
    positiveStyles: StyleList,
    negativeStyles: StyleList.optional(),
    contextAdherence: z.preprocess((value) => {
      if (value == null || value === '') return undefined
      return value
    }, ElevenLabsMusic25ContextAdherenceSchema.optional()),
    audioReference: AudioReferenceSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const issue = elevenLabsMusic25ChunkTextIssue(data.text)
    if (issue) {
      ctx.addIssue({ code: 'custom', path: ['text'], message: issue })
    }
  })

const CompositionPlanSchema = z
  .object({
    chunks: z.array(ChunkSchema).min(ELEVENLABS_MUSIC_25_CHUNK_COUNT_MIN).max(ELEVENLABS_MUSIC_25_CHUNK_COUNT_MAX),
  })
  .superRefine((data, ctx) => {
    const total = data.chunks.reduce((sum, chunk) => sum + chunk.durationMs, 0)
    if (total < ELEVENLABS_MUSIC_25_LENGTH_MS_MIN || total > ELEVENLABS_MUSIC_25_LENGTH_MS_MAX) {
      ctx.addIssue({
        code: 'custom',
        path: ['chunks'],
        message: `Composition plan duration must be ${ELEVENLABS_MUSIC_25_LENGTH_MS_MIN} to ${ELEVENLABS_MUSIC_25_LENGTH_MS_MAX} ms`,
      })
    }
  })

export const ElevenLabsMusic25GenerationInputSchema = z
  .object({
    prompt: OptionalPrompt,
    compositionPlan: CompositionPlanSchema.optional(),
    musicLengthMs: OptionalLengthMs,
    forceInstrumental: BooleanPreprocess(ELEVENLABS_MUSIC_25_DEFAULT_FORCE_INSTRUMENTAL),
    seed: OptionalSeed,
    outputFormat: OutputFormatPreprocess,
  })
  .superRefine((data, ctx) => {
    const hasPrompt = typeof data.prompt === 'string' && data.prompt.length > 0
    const hasPlan = data.compositionPlan != null
    if (hasPrompt === hasPlan) {
      ctx.addIssue({
        code: 'custom',
        path: hasPrompt ? ['compositionPlan'] : ['prompt'],
        message: 'ElevenLabs Music 2.5 takes a prompt or a composition plan, not both and not neither',
      })
    }
    if (hasPlan && data.musicLengthMs != null) {
      ctx.addIssue({
        code: 'custom',
        path: ['musicLengthMs'],
        message: 'musicLengthMs is only valid with a prompt',
      })
    }
    if (hasPlan && data.forceInstrumental === true) {
      ctx.addIssue({
        code: 'custom',
        path: ['forceInstrumental'],
        message: 'forceInstrumental is only valid with a prompt',
      })
    }
    if (hasPrompt && data.seed != null) {
      ctx.addIssue({
        code: 'custom',
        path: ['seed'],
        message: 'seed is only valid with a composition plan',
      })
    }
  })
export type ElevenLabsMusic25GenerationInput = z.infer<typeof ElevenLabsMusic25GenerationInputSchema>

function parsedElevenLabsMusic25Input(
  input: unknown,
): ElevenLabsMusic25GenerationInput | Record<string, unknown> {
  const parsed = ElevenLabsMusic25GenerationInputSchema.safeParse(input)
  return parsed.success ? parsed.data : ((input ?? {}) as Record<string, unknown>)
}

export function elevenLabsMusic25AudioAssetIds(input: { compositionPlan?: unknown }): string[] {
  const plan = input.compositionPlan
  if (!plan || typeof plan !== 'object') return []
  const chunks = (plan as { chunks?: unknown }).chunks
  if (!Array.isArray(chunks)) return []
  const ids: string[] = []
  for (const chunk of chunks) {
    if (!chunk || typeof chunk !== 'object') continue
    const reference = (chunk as { audioReference?: unknown; audio_reference?: unknown }).audioReference
      ?? (chunk as { audio_reference?: unknown }).audio_reference
    if (!reference || typeof reference !== 'object') continue
    const assetId = (reference as { audioAssetId?: unknown }).audioAssetId
    if (typeof assetId === 'string' && assetId.length > 0) ids.push(assetId)
  }
  return ids
}

const PARAMS: ParamDefinition[] = [
  {
    type: 'number',
    key: 'musicLengthMs',
    label: 'paramLabel.musicLengthMs',
    min: ELEVENLABS_MUSIC_25_LENGTH_MS_MIN,
    max: ELEVENLABS_MUSIC_25_LENGTH_MS_MAX,
    step: 1000,
    optional: true,
  },
  {
    type: 'boolean',
    key: 'forceInstrumental',
    label: 'paramLabel.forceInstrumental',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'number',
    key: 'seed',
    label: 'paramLabel.seed',
    min: ELEVENLABS_MUSIC_25_SEED_MIN,
    max: ELEVENLABS_MUSIC_25_SEED_MAX,
    step: 1,
    optional: true,
  },
  {
    type: 'select',
    key: 'outputFormat',
    label: 'paramLabel.outputFormat',
    options: ElevenLabsMusic25OutputFormats,
    defaultOption: ELEVENLABS_MUSIC_25_DEFAULT_OUTPUT_FORMAT,
  },
]

export function getElevenLabsMusic25ModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.elevenLabsMusic25.promptLength',
      labelParams: { maxLength: ELEVENLABS_MUSIC_25_PROMPT_MAX_LENGTH },
    },
    {
      labelKey: 'modelLimitation.elevenLabsMusic25.lengthMs',
      labelParams: { min: ELEVENLABS_MUSIC_25_LENGTH_MS_MIN, max: ELEVENLABS_MUSIC_25_LENGTH_MS_MAX },
    },
    {
      labelKey: 'modelLimitation.elevenLabsMusic25.chunks',
      labelParams: {
        min: ELEVENLABS_MUSIC_25_CHUNK_COUNT_MIN,
        max: ELEVENLABS_MUSIC_25_CHUNK_COUNT_MAX,
        minMs: ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MIN,
        maxMs: ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MAX,
      },
    },
    { labelKey: 'modelLimitation.elevenLabsMusic25.audioWindow' },
  ]
}

function falCompositionPlan(plan: ElevenLabsMusic25GenerationInput['compositionPlan']) {
  if (!plan) return undefined
  return {
    chunks: plan.chunks.map((chunk) => ({
      text: chunk.text,
      duration_ms: chunk.durationMs,
      positive_styles: chunk.positiveStyles,
      ...(chunk.negativeStyles ? { negative_styles: chunk.negativeStyles } : {}),
      ...(chunk.contextAdherence ? { context_adherence: chunk.contextAdherence } : {}),
      ...(chunk.audioReference
        ? {
            audio_reference: {
              audioAssetId: chunk.audioReference.audioAssetId,
              start_ms: chunk.audioReference.startMs ?? ELEVENLABS_MUSIC_25_DEFAULT_AUDIO_START_MS,
              ...(chunk.audioReference.endMs != null ? { end_ms: chunk.audioReference.endMs } : {}),
              ...(chunk.audioReference.strength ? { strength: chunk.audioReference.strength } : {}),
            },
          }
        : {}),
    })),
  }
}

export const ELEVENLABS_MUSIC_25_FEATURE: GenerationFeatureConfig<
  typeof ElevenLabsMusic25GenerationInputSchema,
  'elevenlabs-music-2-5'
> = {
  featureId: 'elevenlabs-music-2-5',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'elevenlabs-music-2-5',
  displayName: 'ElevenLabs Music 2.5',
  description: 'nodeDesc.elevenLabsMusic25',
  outputAssetType: 'audio',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt.elevenLabsMusic25',
      audio: 'handleDesc.audioInput.elevenLabsMusic25',
    },
    output: 'handleDesc.outputAudio.elevenLabsMusic25',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions(context) {
    const hasPlan = context.input?.compositionPlan != null || context.params?.compositionPlan != null
    return PARAMS.filter((param) => {
      if (param.key === 'musicLengthMs' || param.key === 'forceInstrumental') return !hasPlan
      if (param.key === 'seed') return hasPlan
      return true
    })
  },
  falModels: {
    textToImage: ELEVENLABS_MUSIC_25_FAL_MODEL,
    imageToImage: ELEVENLABS_MUSIC_25_FAL_MODEL,
  },
  generationInputSchema: ElevenLabsMusic25GenerationInputSchema,
  providerPayloadAdapter: 'elevenlabs-music-2-5',
  inputRestrictions: {
    prompt: {
      minLength: 0,
      maxLength: ELEVENLABS_MUSIC_25_PROMPT_MAX_LENGTH,
    },
  },
  getModelLimitationItems: getElevenLabsMusic25ModelLimitationItems,
  getFalModelId() {
    return ELEVENLABS_MUSIC_25_FAL_MODEL
  },
  buildFalPayload(input) {
    const data = parsedElevenLabsMusic25Input(input) as ElevenLabsMusic25GenerationInput
    const plan = falCompositionPlan(data.compositionPlan)
    return {
      ...(data.prompt ? { prompt: data.prompt } : {}),
      ...(plan ? { composition_plan: plan } : {}),
      ...(data.musicLengthMs != null ? { music_length_ms: data.musicLengthMs } : {}),
      ...(plan ? {} : { force_instrumental: data.forceInstrumental ?? ELEVENLABS_MUSIC_25_DEFAULT_FORCE_INSTRUMENTAL }),
      ...(data.seed != null ? { seed: data.seed } : {}),
      output_format: data.outputFormat ?? ELEVENLABS_MUSIC_25_DEFAULT_OUTPUT_FORMAT,
      enable_safety_checker: true,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const data = parsedElevenLabsMusic25Input(input)
    return elevenLabsMusic25CostUsd({
      musicLengthMs: data.musicLengthMs,
      compositionPlan: data.compositionPlan,
    })
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.elevenLabsMusic25.perMinute',
        price: ELEVENLABS_MUSIC_25_USD_PER_MINUTE,
      },
    ]
  },
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['prompt', 'compositionPlan', 'musicLengthMs', 'forceInstrumental', 'seed', 'outputFormat'],
  },
}

export { elevenLabsMusic25PlanDurationMs }
