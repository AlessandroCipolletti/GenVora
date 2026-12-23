import { z } from 'zod'
import { creditsFromUsd, roundDollars } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  LTX_25_A2V_AUDIO_INPUT_RESTRICTIONS,
  LTX_25_A2V_AUDIO_MAX_SECONDS,
  LTX_25_A2V_AUDIO_MIN_SECONDS,
  LTX_25_A2V_PROMPT_MAX_LENGTH,
  LTX_25_A2V_PROMPT_MIN_LENGTH,
  LTX_25_A2V_PRO_AUDIO_MAX_SECONDS,
  ltx25AudioToVideoMaxSeconds,
} from './ltx-2-5-audio-to-video-fal-limits.js'
import {
  LTX_25_A2V_USD_PER_SECOND,
  ltx25AudioToVideoBillableSeconds,
  ltx25AudioToVideoUsdPerSecond,
  type Ltx25AudioToVideoVariant,
} from './ltx-2-5-audio-to-video-pricing.js'

export const LTX_25_A2V_FAL_PRO = 'lightricks/ltx-2.5/audio-to-video/pro' as const
export const LTX_25_A2V_FAL_FAST = 'lightricks/ltx-2.5/audio-to-video/fast' as const
export const LTX_25_A2V_DEFAULT_VARIANT = 'pro' as const
export const LTX_25_A2V_DEFAULT_ASPECT_RATIO = 'auto' as const

export const Ltx25AudioToVideoVariants = ['pro', 'fast'] as const
export const Ltx25AudioToVideoVariantSchema = z.enum(Ltx25AudioToVideoVariants)
export const Ltx25AudioToVideoAspectRatios = ['auto', '16:9', '9:16'] as const
export const Ltx25AudioToVideoAspectRatioSchema = z.enum(Ltx25AudioToVideoAspectRatios)

const VariantPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return LTX_25_A2V_DEFAULT_VARIANT
  return value
}, Ltx25AudioToVideoVariantSchema.default(LTX_25_A2V_DEFAULT_VARIANT))

const AspectRatioPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return LTX_25_A2V_DEFAULT_ASPECT_RATIO
  return value
}, Ltx25AudioToVideoAspectRatioSchema.default(LTX_25_A2V_DEFAULT_ASPECT_RATIO))

const OptionalPrompt = z.preprocess((value) => {
  if (value == null) return undefined
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  return trimmed.length === 0 ? undefined : trimmed
}, z.string().min(LTX_25_A2V_PROMPT_MIN_LENGTH).max(LTX_25_A2V_PROMPT_MAX_LENGTH).optional())

const OptionalDuration = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim())
    return Number.isFinite(parsed) ? parsed : value
  }
  return value
}, z.number().finite().positive().optional())

export const Ltx25AudioToVideoGenerationInputSchema = z
  .object({
    audioAssetId: z.string().uuid(),
    imageAssetId: z.string().uuid().optional(),
    prompt: OptionalPrompt,
    variant: VariantPreprocess,
    aspectRatio: AspectRatioPreprocess,
    audioDurationSeconds: OptionalDuration,
  })
  .superRefine((data, ctx) => {
    const seconds = data.audioDurationSeconds
    if (seconds == null) return
    const maxSeconds = ltx25AudioToVideoMaxSeconds(data.variant ?? LTX_25_A2V_DEFAULT_VARIANT)
    if (seconds < LTX_25_A2V_AUDIO_MIN_SECONDS || seconds > maxSeconds) {
      ctx.addIssue({
        code: 'custom',
        path: ['audioDurationSeconds'],
        message: `Audio must be ${LTX_25_A2V_AUDIO_MIN_SECONDS} to ${maxSeconds} seconds`,
      })
    }
  })
export type Ltx25AudioToVideoGenerationInput = z.infer<typeof Ltx25AudioToVideoGenerationInputSchema>

export function ltx25AudioToVideoVariantOf(variant: unknown): Ltx25AudioToVideoVariant {
  return Ltx25AudioToVideoVariants.includes(variant as Ltx25AudioToVideoVariant)
    ? (variant as Ltx25AudioToVideoVariant)
    : LTX_25_A2V_DEFAULT_VARIANT
}

export function ltx25AudioToVideoCostUsd(input: {
  variant?: unknown
  audioDurationSeconds?: unknown
}): number {
  const variant = ltx25AudioToVideoVariantOf(input.variant)
  const duration =
    typeof input.audioDurationSeconds === 'number'
      ? input.audioDurationSeconds
      : typeof input.audioDurationSeconds === 'string' && input.audioDurationSeconds.trim().length > 0
        ? Number(input.audioDurationSeconds.trim())
        : undefined
  return roundDollars(
    ltx25AudioToVideoBillableSeconds(Number.isFinite(duration) ? duration : undefined) *
      ltx25AudioToVideoUsdPerSecond(variant),
  )
}

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'variant',
    label: 'paramLabel.variant',
    options: Ltx25AudioToVideoVariants,
    defaultOption: LTX_25_A2V_DEFAULT_VARIANT,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Ltx25AudioToVideoAspectRatios,
    defaultOption: LTX_25_A2V_DEFAULT_ASPECT_RATIO,
  },
]

export function getLtx25AudioToVideoModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.ltx25AudioToVideo.audioDuration',
      labelParams: {
        minSeconds: LTX_25_A2V_AUDIO_MIN_SECONDS,
        maxSeconds: LTX_25_A2V_AUDIO_MAX_SECONDS,
        proMaxSeconds: LTX_25_A2V_PRO_AUDIO_MAX_SECONDS,
      },
    },
    { labelKey: 'modelLimitation.ltx25AudioToVideo.audioFormats' },
    { labelKey: 'modelLimitation.ltx25AudioToVideo.imageFormats' },
    {
      labelKey: 'modelLimitation.ltx25AudioToVideo.promptLength',
      labelParams: {
        minLength: LTX_25_A2V_PROMPT_MIN_LENGTH,
        maxLength: LTX_25_A2V_PROMPT_MAX_LENGTH,
      },
    },
    { labelKey: 'modelLimitation.ltx25AudioToVideo.optionalPrompt' },
  ]
}

export const LTX_25_AUDIO_TO_VIDEO_FEATURE: GenerationFeatureConfig<
  typeof Ltx25AudioToVideoGenerationInputSchema,
  'ltx-2-5-audio-to-video'
> = {
  featureId: 'ltx-2-5-audio-to-video',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'ltx-2-5-audio-to-video',
  displayName: 'LTX 2.5 Audio to Video',
  description: 'nodeDesc.ltx25AudioToVideo',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      audio: 'handleDesc.audioInput.ltx25AudioToVideo',
      image: 'handleDesc.imageInput.ltx25AudioToVideo',
      prompt: 'handleDesc.prompt.ltx25AudioToVideo',
    },
    output: 'handleDesc.outputVideo.ltx25AudioToVideo',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: LTX_25_A2V_FAL_PRO,
    imageToImage: LTX_25_A2V_FAL_FAST,
  },
  generationInputSchema: Ltx25AudioToVideoGenerationInputSchema,
  providerPayloadAdapter: 'ltx-2-5-audio-to-video',
  inputRestrictions: {
    prompt: {
      minLength: 0,
      maxLength: LTX_25_A2V_PROMPT_MAX_LENGTH,
    },
    audio: LTX_25_A2V_AUDIO_INPUT_RESTRICTIONS,
  },
  resolveInputRestrictions(input) {
    const variant = ltx25AudioToVideoVariantOf(input.variant)
    return {
      prompt: {
        minLength: 0,
        maxLength: LTX_25_A2V_PROMPT_MAX_LENGTH,
      },
      audio: {
        minDurationSeconds: LTX_25_A2V_AUDIO_MIN_SECONDS,
        maxDurationSeconds: ltx25AudioToVideoMaxSeconds(variant),
      },
    }
  },
  getModelLimitationItems: getLtx25AudioToVideoModelLimitationItems,
  getFalModelId(input) {
    const parsed = Ltx25AudioToVideoGenerationInputSchema.safeParse(input)
    const variant = ltx25AudioToVideoVariantOf(parsed.success ? parsed.data.variant : input.variant)
    return variant === 'fast' ? LTX_25_A2V_FAL_FAST : LTX_25_A2V_FAL_PRO
  },
  buildFalPayload(input) {
    const parsed = Ltx25AudioToVideoGenerationInputSchema.safeParse(input)
    const data = parsed.success ? parsed.data : input
    return {
      audioAssetId: data.audioAssetId,
      ...(data.imageAssetId ? { imageAssetId: data.imageAssetId } : {}),
      ...(data.prompt ? { prompt: data.prompt } : {}),
      aspect_ratio: data.aspectRatio ?? LTX_25_A2V_DEFAULT_ASPECT_RATIO,
      enable_safety_checker: true,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const parsed = Ltx25AudioToVideoGenerationInputSchema.safeParse(input)
    const data = parsed.success ? parsed.data : input
    return ltx25AudioToVideoCostUsd(data)
  },
  getPriceScenarios() {
    return Ltx25AudioToVideoVariants.map((variant) => ({
      labelKey: 'priceBreakdown.ltx25AudioToVideo.perSecond',
      labelParams: { variant },
      price: LTX_25_A2V_USD_PER_SECOND[variant],
      priceIsPerSecondUsd: true,
    }))
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['audioAssetId', 'imageAssetId', 'prompt', 'variant', 'aspectRatio'],
  },
}
