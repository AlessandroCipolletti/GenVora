import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  NANO_BANANA_21_CONTEXT_MAX_FILE_BYTES,
  NANO_BANANA_21_NUM_IMAGES_MAX,
  NANO_BANANA_21_NUM_IMAGES_MIN,
  NANO_BANANA_21_PROMPT_MAX_LENGTH,
  NANO_BANANA_21_PROMPT_MIN_LENGTH,
  NANO_BANANA_21_REF_IMAGES_MAX,
  NANO_BANANA_21_SYSTEM_PROMPT_MAX_LENGTH,
  NANO_BANANA_21_VIDEO_INPUT_RESTRICTIONS,
  NanoBanana21Resolutions,
} from './nano-banana-2-1-fal-limits.js'
import {
  nanoBanana21CostUsd,
  nanoBanana21PriceUsdForResolution,
  nanoBanana21PriceUsdPerInputImage,
} from './nano-banana-2-1-pricing.js'

export const NANO_BANANA_21_FAL_MODEL_TEXT_TO_IMAGE = 'google/nano-banana-2.1' as const
export const NANO_BANANA_21_FAL_MODEL_EDIT = 'google/nano-banana-2.1/edit' as const
export const NANO_BANANA_21_DEFAULT_ASPECT_RATIO = 'auto' as const
export const NANO_BANANA_21_DEFAULT_RESOLUTION = '1K' as const
export const NANO_BANANA_21_DEFAULT_OUTPUT_FORMAT = 'png' as const
export const NANO_BANANA_21_DEFAULT_THINKING_LEVEL = 'medium' as const
export const NANO_BANANA_21_DEFAULT_NUM_IMAGES = 1
export const NANO_BANANA_21_SAFETY_TOLERANCE = '4' as const

export const NanoBanana21AspectRatios = [
  'auto',
  '21:9',
  '16:9',
  '3:2',
  '4:3',
  '5:4',
  '1:1',
  '4:5',
  '3:4',
  '2:3',
  '9:16',
  '4:1',
  '1:4',
  '8:1',
  '1:8',
] as const
export const NanoBanana21AspectRatioSchema = z.enum(NanoBanana21AspectRatios)
export type NanoBanana21AspectRatio = z.infer<typeof NanoBanana21AspectRatioSchema>

export const NanoBanana21ResolutionSchema = z.enum(NanoBanana21Resolutions)

export const NanoBanana21OutputFormats = ['jpeg', 'png', 'webp'] as const
export const NanoBanana21OutputFormatSchema = z.enum(NanoBanana21OutputFormats)
export type NanoBanana21OutputFormat = z.infer<typeof NanoBanana21OutputFormatSchema>

export const NanoBanana21ThinkingLevels = ['minimal', 'medium', 'high'] as const
export const NanoBanana21ThinkingLevelSchema = z.enum(NanoBanana21ThinkingLevels)
export type NanoBanana21ThinkingLevel = z.infer<typeof NanoBanana21ThinkingLevelSchema>

function safeInteger(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^-?\d+$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

const NumImagesPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return NANO_BANANA_21_DEFAULT_NUM_IMAGES
  return safeInteger(value) ?? value
}, z.number().int().min(NANO_BANANA_21_NUM_IMAGES_MIN).max(NANO_BANANA_21_NUM_IMAGES_MAX).default(NANO_BANANA_21_DEFAULT_NUM_IMAGES))

const SeedPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().optional())

const AspectPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return NANO_BANANA_21_DEFAULT_ASPECT_RATIO
  return value
}, NanoBanana21AspectRatioSchema.default(NANO_BANANA_21_DEFAULT_ASPECT_RATIO))

const ThinkingPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return NANO_BANANA_21_DEFAULT_THINKING_LEVEL
  return value
}, NanoBanana21ThinkingLevelSchema.default(NANO_BANANA_21_DEFAULT_THINKING_LEVEL))

const YOUTUBE_VIDEO_ID = /^[\w-]{11}$/

function youtubeVideoId(url: URL): string | undefined {
  const host = url.hostname.replace(/^www\./, '')
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0]
    return id && YOUTUBE_VIDEO_ID.test(id) ? id : undefined
  }
  if (host !== 'youtube.com' && host !== 'm.youtube.com' && host !== 'music.youtube.com' && host !== 'youtube-nocookie.com') {
    return undefined
  }
  const watchId = url.searchParams.get('v')
  if (watchId && YOUTUBE_VIDEO_ID.test(watchId)) return watchId
  const parts = url.pathname.split('/').filter(Boolean)
  if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v') && parts[1]) {
    return YOUTUBE_VIDEO_ID.test(parts[1]) ? parts[1] : undefined
  }
  return undefined
}

export function nanoBanana21IsYoutubeUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:') return false
    return youtubeVideoId(url) != null
  } catch {
    return false
  }
}

export function nanoBanana21Editing(input: {
  referenceImageAssetIds?: readonly string[]
  videoAssetId?: string
  pdfAssetId?: string
  youtubeUrl?: string
}): boolean {
  return (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    Boolean(input.videoAssetId) ||
    Boolean(input.pdfAssetId) ||
    Boolean(input.youtubeUrl)
  )
}

export const NanoBanana21ParamsSchema = z.object({
  aspectRatio: AspectPreprocess,
  resolution: NanoBanana21ResolutionSchema.default(NANO_BANANA_21_DEFAULT_RESOLUTION),
  numImages: NumImagesPreprocess,
  outputFormat: NanoBanana21OutputFormatSchema.default(NANO_BANANA_21_DEFAULT_OUTPUT_FORMAT),
  thinkingLevel: ThinkingPreprocess,
  enableWebSearch: z.boolean().default(false),
  limitGenerations: z.boolean().default(true),
  systemPrompt: z.string().max(NANO_BANANA_21_SYSTEM_PROMPT_MAX_LENGTH).default(''),
  seed: SeedPreprocess,
})
export type NanoBanana21Params = z.infer<typeof NanoBanana21ParamsSchema>

export const NanoBanana21GenerationInputSchema = z
  .object({
    prompt: z.string().min(NANO_BANANA_21_PROMPT_MIN_LENGTH).max(NANO_BANANA_21_PROMPT_MAX_LENGTH),
    referenceImageAssetIds: z.array(z.string().uuid()).max(NANO_BANANA_21_REF_IMAGES_MAX).optional(),
    videoAssetId: z.string().uuid().optional(),
    pdfAssetId: z.string().uuid().optional(),
    youtubeUrl: z
      .string()
      .trim()
      .refine(nanoBanana21IsYoutubeUrl, 'YouTube URL must be an https link with a video id')
      .optional(),
    aspectRatio: AspectPreprocess,
    resolution: NanoBanana21ResolutionSchema.default(NANO_BANANA_21_DEFAULT_RESOLUTION),
    numImages: NumImagesPreprocess,
    outputFormat: NanoBanana21OutputFormatSchema.default(NANO_BANANA_21_DEFAULT_OUTPUT_FORMAT),
    thinkingLevel: ThinkingPreprocess,
    enableWebSearch: z.boolean().default(false),
    limitGenerations: z.boolean().default(true),
    systemPrompt: z.string().max(NANO_BANANA_21_SYSTEM_PROMPT_MAX_LENGTH).default(''),
    seed: SeedPreprocess,
  })
  .superRefine((data, ctx) => {
    if (data.videoAssetId && data.youtubeUrl) {
      ctx.addIssue({
        code: 'custom',
        path: ['youtubeUrl'],
        message: 'A video asset and a YouTube URL cannot both be sent',
      })
    }
  })
export type NanoBanana21GenerationInput = z.infer<typeof NanoBanana21GenerationInputSchema>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: NanoBanana21AspectRatios,
    defaultOption: NANO_BANANA_21_DEFAULT_ASPECT_RATIO,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: NanoBanana21Resolutions,
    defaultOption: NANO_BANANA_21_DEFAULT_RESOLUTION,
  },
  {
    type: 'number',
    key: 'numImages',
    label: 'paramLabel.numImages',
    min: NANO_BANANA_21_NUM_IMAGES_MIN,
    max: NANO_BANANA_21_NUM_IMAGES_MAX,
    step: 1,
    defaultValue: NANO_BANANA_21_DEFAULT_NUM_IMAGES,
  },
  {
    type: 'select',
    key: 'outputFormat',
    label: 'paramLabel.outputFormat',
    options: NanoBanana21OutputFormats,
    defaultOption: NANO_BANANA_21_DEFAULT_OUTPUT_FORMAT,
  },
  {
    type: 'select',
    key: 'thinkingLevel',
    label: 'paramLabel.thinkingLevel',
    options: NanoBanana21ThinkingLevels,
    defaultOption: NANO_BANANA_21_DEFAULT_THINKING_LEVEL,
  },
  {
    type: 'boolean',
    key: 'enableWebSearch',
    label: 'paramLabel.enableWebSearch',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'boolean',
    key: 'limitGenerations',
    label: 'paramLabel.limitGenerations',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'string',
    key: 'systemPrompt',
    label: 'paramLabel.systemPrompt',
    optional: true,
  },
  {
    type: 'string',
    key: 'seed',
    label: 'paramLabel.seed',
    optional: true,
  },
  {
    type: 'string',
    key: 'youtubeUrl',
    label: 'paramLabel.youtubeUrl',
    optional: true,
  },
]

export function getNanoBanana21ModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.nanoBanana21.promptLength',
      labelParams: {
        minLength: NANO_BANANA_21_PROMPT_MIN_LENGTH,
        maxLength: NANO_BANANA_21_PROMPT_MAX_LENGTH,
      },
    },
    {
      labelKey: 'modelLimitation.nanoBanana21.references',
      labelParams: { maxImages: NANO_BANANA_21_REF_IMAGES_MAX },
    },
    {
      labelKey: 'modelLimitation.nanoBanana21.numImages',
      labelParams: {
        min: NANO_BANANA_21_NUM_IMAGES_MIN,
        max: NANO_BANANA_21_NUM_IMAGES_MAX,
      },
    },
    {
      labelKey: 'modelLimitation.nanoBanana21.contextFileSize',
      labelParams: { maxBytes: NANO_BANANA_21_CONTEXT_MAX_FILE_BYTES },
    },
    { labelKey: 'modelLimitation.nanoBanana21.resolutions' },
    { labelKey: 'modelLimitation.nanoBanana21.editContext' },
  ]
}

function sharedPayload(input: NanoBanana21GenerationInput): Record<string, unknown> {
  const systemPrompt = input.systemPrompt?.trim() ?? ''
  return {
    prompt: input.prompt,
    num_images: input.numImages ?? NANO_BANANA_21_DEFAULT_NUM_IMAGES,
    aspect_ratio: input.aspectRatio ?? NANO_BANANA_21_DEFAULT_ASPECT_RATIO,
    resolution: input.resolution ?? NANO_BANANA_21_DEFAULT_RESOLUTION,
    output_format: input.outputFormat ?? NANO_BANANA_21_DEFAULT_OUTPUT_FORMAT,
    thinking_level: input.thinkingLevel ?? NANO_BANANA_21_DEFAULT_THINKING_LEVEL,
    enable_web_search: input.enableWebSearch ?? false,
    limit_generations: input.limitGenerations ?? true,
    safety_tolerance: NANO_BANANA_21_SAFETY_TOLERANCE,
    ...(systemPrompt.length > 0 ? { system_prompt: systemPrompt } : {}),
    ...(input.seed != null ? { seed: input.seed } : {}),
  }
}

export const NANO_BANANA_21_FEATURE: GenerationFeatureConfig<
  typeof NanoBanana21GenerationInputSchema,
  'nano-banana-2-1'
> = {
  featureId: 'nano-banana-2-1',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'nano-banana-2-1',
  displayName: 'Nano Banana 2.1',
  description: 'nodeDesc.nanoBanana21',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit.nanoBanana21',
      referenceImages: 'handleDesc.referenceImages.nanoBanana21',
      video: 'handleDesc.videoInput.nanoBanana21',
      pdf: 'handleDesc.pdfInput.nanoBanana21',
    },
    output: 'handleDesc.outputImage.nanoBanana21',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: NANO_BANANA_21_FAL_MODEL_TEXT_TO_IMAGE,
    imageToImage: NANO_BANANA_21_FAL_MODEL_EDIT,
  },
  generationInputSchema: NanoBanana21GenerationInputSchema,
  providerPayloadAdapter: 'nano-banana-2-1',
  inputRestrictions: {
    prompt: {
      minLength: NANO_BANANA_21_PROMPT_MIN_LENGTH,
      maxLength: NANO_BANANA_21_PROMPT_MAX_LENGTH,
    },
    video: NANO_BANANA_21_VIDEO_INPUT_RESTRICTIONS,
  },
  getModelLimitationItems: getNanoBanana21ModelLimitationItems,
  getFalModelId(input) {
    return nanoBanana21Editing(input) ? NANO_BANANA_21_FAL_MODEL_EDIT : NANO_BANANA_21_FAL_MODEL_TEXT_TO_IMAGE
  },
  buildFalPayload(input) {
    const payload = sharedPayload(input)
    if (!nanoBanana21Editing(input)) return payload
    return {
      ...payload,
      ...(input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
        ? { referenceImageAssetIds: input.referenceImageAssetIds }
        : {}),
      ...(input.videoAssetId ? { videoAssetId: input.videoAssetId } : {}),
      ...(input.pdfAssetId ? { pdfAssetId: input.pdfAssetId } : {}),
      ...(input.youtubeUrl ? { youtubeUrl: input.youtubeUrl } : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const parsed = NanoBanana21GenerationInputSchema.safeParse(input)
    return nanoBanana21CostUsd(parsed.success ? parsed.data : input)
  },
  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.nanoBanana21.1k', price: nanoBanana21PriceUsdForResolution('1K') },
      { labelKey: 'priceBreakdown.nanoBanana21.2k', price: nanoBanana21PriceUsdForResolution('2K') },
      { labelKey: 'priceBreakdown.nanoBanana21.4k', price: nanoBanana21PriceUsdForResolution('4K') },
      {
        labelKey: 'priceBreakdown.nanoBanana21.withRefImages',
        price: nanoBanana21PriceUsdPerInputImage(),
        omitCreditsSuffix: true,
      },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'referenceImageAssetIds',
      'videoAssetId',
      'pdfAssetId',
      'youtubeUrl',
      'aspectRatio',
      'resolution',
      'numImages',
      'outputFormat',
      'thinkingLevel',
      'enableWebSearch',
      'limitGenerations',
      'systemPrompt',
      'seed',
    ],
  },
}
