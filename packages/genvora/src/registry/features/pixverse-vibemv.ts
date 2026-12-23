import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  PIXVERSE_VIBEMV_AUDIO_INPUT_RESTRICTIONS,
  PIXVERSE_VIBEMV_AUDIO_MAX_SECONDS,
  PIXVERSE_VIBEMV_AUDIO_MIN_SECONDS,
  PIXVERSE_VIBEMV_LYRICS_MAX_LENGTH,
} from './pixverse-vibemv-fal-limits.js'
import {
  type PixverseVibeMvResolution,
  PIXVERSE_VIBEMV_USD_PER_SECOND,
  pixverseVibeMvBillableSeconds,
  pixverseVibeMvUsdPerSecond,
} from './pixverse-vibemv-pricing.js'

export const PIXVERSE_VIBEMV_FAL_MODEL = 'pixverse/music-video/vibemv' as const
export const PIXVERSE_VIBEMV_DEFAULT_STYLE = 'Cinematic' as const
export const PIXVERSE_VIBEMV_DEFAULT_ASPECT_RATIO = '16:9' as const
export const PIXVERSE_VIBEMV_DEFAULT_RESOLUTION = '720p' as const
export const PIXVERSE_VIBEMV_DEFAULT_LIP_SYNC = false

export const PixverseVibeMvStyles = [
  'Custom',
  'Cinematic',
  'Lo-fi',
  'Dreamscape',
  'Woolen Felt',
  'Candy',
  'Golden Age',
  'Voxel',
  'Retro Game',
  'Claymation',
  'Woodland Tale',
  'Impressionism',
  'Decadence',
  'Futuristic',
  'Chromatic Clash',
  'Holiday',
] as const
export const PixverseVibeMvStyleSchema = z.enum(PixverseVibeMvStyles)

export const PixverseVibeMvMusicStyles = [
  'Pop',
  'Rock',
  'Hip Hop',
  'R&B',
  'Jazz',
  'Reggae',
  'Country',
  'Folk',
  'Electronic',
  'Classical',
  'Soul',
  'Funk',
  'Metal',
  'Ambient',
  'Others',
] as const
export const PixverseVibeMvMusicStyleSchema = z.enum(PixverseVibeMvMusicStyles)

export const PixverseVibeMvAspectRatios = ['16:9', '9:16', '1:1', '4:3', '3:4'] as const
export const PixverseVibeMvAspectRatioSchema = z.enum(PixverseVibeMvAspectRatios)

export const PixverseVibeMvResolutions = ['720p', '1080p'] as const
export const PixverseVibeMvResolutionSchema = z.enum(PixverseVibeMvResolutions)

const OptionalMusicStyle = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return value
}, PixverseVibeMvMusicStyleSchema.optional())

const OptionalLyrics = z.preprocess((value) => {
  if (value == null) return undefined
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  return trimmed.length === 0 ? undefined : trimmed
}, z.string().max(PIXVERSE_VIBEMV_LYRICS_MAX_LENGTH).optional())

const OptionalDuration = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim())
    return Number.isFinite(parsed) ? parsed : value
  }
  return value
}, z.number().finite().positive().optional())

export const PixverseVibeMvGenerationInputSchema = z
  .object({
    audioAssetId: z.string().uuid(),
    imageAssetId: z.string().uuid().optional(),
    styleImageAssetId: z.string().uuid().optional(),
    audioDurationSeconds: OptionalDuration,
    musicStyle: OptionalMusicStyle,
    style: PixverseVibeMvStyleSchema.default(PIXVERSE_VIBEMV_DEFAULT_STYLE),
    aspectRatio: PixverseVibeMvAspectRatioSchema.default(PIXVERSE_VIBEMV_DEFAULT_ASPECT_RATIO),
    resolution: PixverseVibeMvResolutionSchema.default(PIXVERSE_VIBEMV_DEFAULT_RESOLUTION),
    lyrics: OptionalLyrics,
    lipSync: z.boolean().default(PIXVERSE_VIBEMV_DEFAULT_LIP_SYNC),
  })
  .superRefine((data, ctx) => {
    if (data.styleImageAssetId && data.style !== 'Custom') {
      ctx.addIssue({
        code: 'custom',
        path: ['styleImageAssetId'],
        message: 'A style image is used only with the Custom style',
      })
    }
    const seconds = data.audioDurationSeconds
    if (seconds == null) return
    if (seconds < PIXVERSE_VIBEMV_AUDIO_MIN_SECONDS || seconds > PIXVERSE_VIBEMV_AUDIO_MAX_SECONDS) {
      ctx.addIssue({
        code: 'custom',
        path: ['audioDurationSeconds'],
        message: `Audio must be ${PIXVERSE_VIBEMV_AUDIO_MIN_SECONDS} to ${PIXVERSE_VIBEMV_AUDIO_MAX_SECONDS} seconds`,
      })
    }
  })
export type PixverseVibeMvGenerationInput = z.infer<typeof PixverseVibeMvGenerationInputSchema>

export function pixverseVibeMvResolutionOf(resolution: string | undefined): PixverseVibeMvResolution {
  return PixverseVibeMvResolutions.includes(resolution as PixverseVibeMvResolution)
    ? (resolution as PixverseVibeMvResolution)
    : PIXVERSE_VIBEMV_DEFAULT_RESOLUTION
}

export function pixverseVibeMvCostInDollars(input: {
  resolution?: string
  audioDurationSeconds?: number
}): number {
  return (
    pixverseVibeMvBillableSeconds(input.audioDurationSeconds) *
    pixverseVibeMvUsdPerSecond(pixverseVibeMvResolutionOf(input.resolution))
  )
}

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'style',
    label: 'paramLabel.style',
    options: PixverseVibeMvStyles,
    defaultOption: PIXVERSE_VIBEMV_DEFAULT_STYLE,
    searchable: true,
  },
  {
    type: 'select',
    key: 'musicStyle',
    label: 'paramLabel.musicStyle',
    options: PixverseVibeMvMusicStyles,
    optional: true,
    searchable: true,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: PixverseVibeMvAspectRatios,
    defaultOption: PIXVERSE_VIBEMV_DEFAULT_ASPECT_RATIO,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: PixverseVibeMvResolutions,
    defaultOption: PIXVERSE_VIBEMV_DEFAULT_RESOLUTION,
  },
  {
    type: 'string',
    key: 'lyrics',
    label: 'paramLabel.lyrics',
    optional: true,
  },
  {
    type: 'boolean',
    key: 'lipSync',
    label: 'paramLabel.lipSync',
    booleanPresentation: 'toggle-inline',
  },
]

export function getPixverseVibeMvModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.pixverseVibeMv.audioDuration',
      labelParams: {
        minSeconds: PIXVERSE_VIBEMV_AUDIO_MIN_SECONDS,
        maxSeconds: PIXVERSE_VIBEMV_AUDIO_MAX_SECONDS,
      },
    },
    { labelKey: 'modelLimitation.pixverseVibeMv.audioFormats' },
    { labelKey: 'modelLimitation.pixverseVibeMv.styleImage' },
    {
      labelKey: 'modelLimitation.pixverseVibeMv.lyricsMaxLength',
      labelParams: { maxLength: PIXVERSE_VIBEMV_LYRICS_MAX_LENGTH },
    },
    { labelKey: 'modelLimitation.pixverseVibeMv.lipSync' },
  ]
}

export const PIXVERSE_VIBEMV_FEATURE: GenerationFeatureConfig<
  typeof PixverseVibeMvGenerationInputSchema,
  'pixverse-vibemv'
> = {
  featureId: 'pixverse-vibemv',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'pixverse-vibemv',
  displayName: 'PixVerse VibeMV',
  description: 'nodeDesc.pixverseVibeMv',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      audio: 'handleDesc.audioInput.pixverseVibeMv',
      image: 'handleDesc.characterImage.pixverseVibeMv',
      styleImage: 'handleDesc.styleImage.pixverseVibeMv',
    },
    output: 'handleDesc.outputVideo.pixverseVibeMv',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: PIXVERSE_VIBEMV_FAL_MODEL,
  },
  generationInputSchema: PixverseVibeMvGenerationInputSchema,
  providerPayloadAdapter: 'pixverse-vibemv',
  inputRestrictions: {
    audio: PIXVERSE_VIBEMV_AUDIO_INPUT_RESTRICTIONS,
  },
  getModelLimitationItems: getPixverseVibeMvModelLimitationItems,
  getFalModelId() {
    return PIXVERSE_VIBEMV_FAL_MODEL
  },
  buildFalPayload(input) {
    return {
      audioAssetId: input.audioAssetId,
      ...(input.imageAssetId ? { imageAssetId: input.imageAssetId } : {}),
      ...(input.style === 'Custom' && input.styleImageAssetId
        ? { styleImageAssetId: input.styleImageAssetId }
        : {}),
      ...(input.musicStyle ? { music_style: input.musicStyle } : {}),
      style: input.style,
      aspect_ratio: input.aspectRatio,
      resolution: input.resolution,
      ...(input.lyrics ? { lyrics: input.lyrics } : {}),
      lip_sync_switch: input.lipSync,
      enable_safety_checker: true,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return pixverseVibeMvCostInDollars(input)
  },
  getPriceScenarios() {
    return PixverseVibeMvResolutions.map((resolution) => ({
      labelKey: 'priceBreakdown.pixverseVibeMv.perSecond',
      labelParams: { resolution },
      price: PIXVERSE_VIBEMV_USD_PER_SECOND[resolution],
      priceIsPerSecondUsd: true,
    }))
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'audioAssetId',
      'imageAssetId',
      'styleImageAssetId',
      'musicStyle',
      'style',
      'aspectRatio',
      'resolution',
      'lyrics',
      'lipSync',
    ],
  },
}
