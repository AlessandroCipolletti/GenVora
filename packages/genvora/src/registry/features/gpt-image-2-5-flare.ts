import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { DynamicInputRule, GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  GPT_IMAGE_25_FLARE_COMPRESSION_MAX,
  GPT_IMAGE_25_FLARE_COMPRESSION_MIN,
  GPT_IMAGE_25_FLARE_MAX_EDGE,
  GPT_IMAGE_25_FLARE_NUM_IMAGES_MAX,
  GPT_IMAGE_25_FLARE_NUM_IMAGES_MIN,
  GPT_IMAGE_25_FLARE_PROMPT_MAX_LENGTH,
  GPT_IMAGE_25_FLARE_PROMPT_MIN_LENGTH,
  GPT_IMAGE_25_FLARE_REF_IMAGES_MAX,
  GptImage25FlareSizePresets,
  gptImage25FlareConcreteSizeIssue,
} from './gpt-image-2-5-flare-fal-limits.js'
import {
  GPT_IMAGE_25_FLARE_LARGE_REF_USD,
  GPT_IMAGE_25_FLARE_OUTPUT_USD,
  GPT_IMAGE_25_FLARE_REF_USD,
  GptImage25FlareQualities,
  gptImage25FlareCostUsd,
} from './gpt-image-2-5-flare-pricing.js'

export const GPT_IMAGE_25_FLARE_FAL_TEXT_TO_IMAGE = 'openai/gpt-image-2.5/flare/text-to-image' as const
export const GPT_IMAGE_25_FLARE_FAL_EDIT = 'openai/gpt-image-2.5/flare/edit' as const
export const GPT_IMAGE_25_FLARE_DEFAULT_TEXT_SIZE = 'landscape_4_3' as const
export const GPT_IMAGE_25_FLARE_DEFAULT_EDIT_SIZE = 'auto' as const
export const GPT_IMAGE_25_FLARE_DEFAULT_BACKGROUND = 'auto' as const
export const GPT_IMAGE_25_FLARE_DEFAULT_QUALITY = 'high' as const
export const GPT_IMAGE_25_FLARE_DEFAULT_OUTPUT_FORMAT = 'png' as const
export const GPT_IMAGE_25_FLARE_DEFAULT_NUM_IMAGES = 1

export const GptImage25FlareSizePresetSchema = z.enum(GptImage25FlareSizePresets)
export const GptImage25FlareBackgrounds = ['auto', 'transparent', 'opaque'] as const
export const GptImage25FlareBackgroundSchema = z.enum(GptImage25FlareBackgrounds)
export const GptImage25FlareQualitySchema = z.enum(GptImage25FlareQualities)
export const GptImage25FlareOutputFormats = ['jpeg', 'png', 'webp'] as const
export const GptImage25FlareOutputFormatSchema = z.enum(GptImage25FlareOutputFormats)

function safeInteger(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^-?\d+$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

const IntegerPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().optional())

const NumImagesPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return GPT_IMAGE_25_FLARE_DEFAULT_NUM_IMAGES
  return safeInteger(value) ?? value
}, z
  .number()
  .int()
  .min(GPT_IMAGE_25_FLARE_NUM_IMAGES_MIN)
  .max(GPT_IMAGE_25_FLARE_NUM_IMAGES_MAX)
  .default(GPT_IMAGE_25_FLARE_DEFAULT_NUM_IMAGES))

const CompressionPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().min(GPT_IMAGE_25_FLARE_COMPRESSION_MIN).max(GPT_IMAGE_25_FLARE_COMPRESSION_MAX).optional())

const SizePresetPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return value
}, GptImage25FlareSizePresetSchema.optional())

const BackgroundPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return GPT_IMAGE_25_FLARE_DEFAULT_BACKGROUND
  return value
}, GptImage25FlareBackgroundSchema.default(GPT_IMAGE_25_FLARE_DEFAULT_BACKGROUND))

const QualityPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return GPT_IMAGE_25_FLARE_DEFAULT_QUALITY
  return value
}, GptImage25FlareQualitySchema.default(GPT_IMAGE_25_FLARE_DEFAULT_QUALITY))

const OutputFormatPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return GPT_IMAGE_25_FLARE_DEFAULT_OUTPUT_FORMAT
  return value
}, GptImage25FlareOutputFormatSchema.default(GPT_IMAGE_25_FLARE_DEFAULT_OUTPUT_FORMAT))

export function gptImage25FlareEditing(input: { referenceImageAssetIds?: readonly string[] }): boolean {
  return (input.referenceImageAssetIds?.length ?? 0) > 0
}

function parsedFlareInput(input: GptImage25FlareGenerationInput): GptImage25FlareGenerationInput {
  const parsed = GptImage25FlareGenerationInputSchema.safeParse(input)
  return parsed.success ? parsed.data : input
}

export const GptImage25FlareGenerationInputSchema = z
  .object({
    prompt: z
      .string()
      .trim()
      .min(GPT_IMAGE_25_FLARE_PROMPT_MIN_LENGTH)
      .max(GPT_IMAGE_25_FLARE_PROMPT_MAX_LENGTH),
    referenceImageAssetIds: z.array(z.string().uuid()).max(GPT_IMAGE_25_FLARE_REF_IMAGES_MAX).optional(),
    maskAssetId: z.string().uuid().optional(),
    imageSizePreset: SizePresetPreprocess,
    width: IntegerPreprocess,
    height: IntegerPreprocess,
    background: BackgroundPreprocess,
    quality: QualityPreprocess,
    numImages: NumImagesPreprocess,
    outputFormat: OutputFormatPreprocess,
    outputCompression: CompressionPreprocess,
  })
  .superRefine((data, ctx) => {
    const editing = gptImage25FlareEditing(data)
    if (data.maskAssetId && !editing) {
      ctx.addIssue({
        code: 'custom',
        path: ['maskAssetId'],
        message: 'A mask needs at least one reference image',
      })
    }
    const hasWidth = data.width != null
    const hasHeight = data.height != null
    if (hasWidth !== hasHeight) {
      ctx.addIssue({
        code: 'custom',
        path: ['width'],
        message: 'Exact size needs both a width and a height',
      })
      return
    }
    if (hasWidth && data.width != null && data.height != null) {
      const issue = gptImage25FlareConcreteSizeIssue(data.width, data.height)
      if (issue) {
        ctx.addIssue({
          code: 'custom',
          path: ['width'],
          message: issue,
        })
      }
    }
    if (data.outputCompression != null && data.outputFormat === 'png') {
      ctx.addIssue({
        code: 'custom',
        path: ['outputCompression'],
        message: 'Compression is only supported for jpeg or webp',
      })
    }
    if (data.background === 'transparent' && data.outputFormat === 'jpeg') {
      ctx.addIssue({
        code: 'custom',
        path: ['outputFormat'],
        message: 'A transparent background needs png or webp',
      })
    }
  })
export type GptImage25FlareGenerationInput = z.infer<typeof GptImage25FlareGenerationInputSchema>

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'mask',
    visibleWhen: { allConnected: ['referenceImages'] },
  },
]

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'imageSizePreset',
    label: 'paramLabel.imageSizePreset',
    options: GptImage25FlareSizePresets,
    defaultOption: GPT_IMAGE_25_FLARE_DEFAULT_TEXT_SIZE,
  },
  {
    type: 'number',
    key: 'width',
    label: 'paramLabel.width',
    min: 16,
    max: GPT_IMAGE_25_FLARE_MAX_EDGE,
    step: 16,
    optional: true,
  },
  {
    type: 'number',
    key: 'height',
    label: 'paramLabel.height',
    min: 16,
    max: GPT_IMAGE_25_FLARE_MAX_EDGE,
    step: 16,
    optional: true,
  },
  {
    type: 'select',
    key: 'background',
    label: 'paramLabel.background',
    options: GptImage25FlareBackgrounds,
    defaultOption: GPT_IMAGE_25_FLARE_DEFAULT_BACKGROUND,
  },
  {
    type: 'select',
    key: 'quality',
    label: 'paramLabel.quality',
    options: GptImage25FlareQualities,
    defaultOption: GPT_IMAGE_25_FLARE_DEFAULT_QUALITY,
  },
  {
    type: 'number',
    key: 'numImages',
    label: 'paramLabel.numImages',
    min: GPT_IMAGE_25_FLARE_NUM_IMAGES_MIN,
    max: GPT_IMAGE_25_FLARE_NUM_IMAGES_MAX,
    step: 1,
    defaultValue: GPT_IMAGE_25_FLARE_DEFAULT_NUM_IMAGES,
  },
  {
    type: 'select',
    key: 'outputFormat',
    label: 'paramLabel.outputFormat',
    options: GptImage25FlareOutputFormats,
    defaultOption: GPT_IMAGE_25_FLARE_DEFAULT_OUTPUT_FORMAT,
  },
  {
    type: 'number',
    key: 'outputCompression',
    label: 'paramLabel.outputCompression',
    min: GPT_IMAGE_25_FLARE_COMPRESSION_MIN,
    max: GPT_IMAGE_25_FLARE_COMPRESSION_MAX,
    step: 1,
    optional: true,
  },
]

export function getGptImage25FlareModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.gptImage25Flare.promptLength',
      labelParams: {
        minLength: GPT_IMAGE_25_FLARE_PROMPT_MIN_LENGTH,
        maxLength: GPT_IMAGE_25_FLARE_PROMPT_MAX_LENGTH,
      },
    },
    {
      labelKey: 'modelLimitation.gptImage25Flare.references',
      labelParams: { maxImages: GPT_IMAGE_25_FLARE_REF_IMAGES_MAX },
    },
    {
      labelKey: 'modelLimitation.gptImage25Flare.numImages',
      labelParams: {
        min: GPT_IMAGE_25_FLARE_NUM_IMAGES_MIN,
        max: GPT_IMAGE_25_FLARE_NUM_IMAGES_MAX,
      },
    },
    {
      labelKey: 'modelLimitation.gptImage25Flare.size',
      labelParams: { maxEdge: GPT_IMAGE_25_FLARE_MAX_EDGE },
    },
    { labelKey: 'modelLimitation.gptImage25Flare.mask' },
    { labelKey: 'modelLimitation.gptImage25Flare.compression' },
  ]
}

function imageSizePayload(
  input: GptImage25FlareGenerationInput,
): string | { width: number; height: number } {
  if (input.width != null && input.height != null) {
    return { width: input.width, height: input.height }
  }
  if (input.imageSizePreset) return input.imageSizePreset
  return gptImage25FlareEditing(input)
    ? GPT_IMAGE_25_FLARE_DEFAULT_EDIT_SIZE
    : GPT_IMAGE_25_FLARE_DEFAULT_TEXT_SIZE
}

function sharedPayload(input: GptImage25FlareGenerationInput): Record<string, unknown> {
  const outputFormat = input.outputFormat ?? GPT_IMAGE_25_FLARE_DEFAULT_OUTPUT_FORMAT
  return {
    prompt: input.prompt,
    image_size: imageSizePayload(input),
    background: input.background ?? GPT_IMAGE_25_FLARE_DEFAULT_BACKGROUND,
    quality: input.quality ?? GPT_IMAGE_25_FLARE_DEFAULT_QUALITY,
    num_images: input.numImages ?? GPT_IMAGE_25_FLARE_DEFAULT_NUM_IMAGES,
    output_format: outputFormat,
    enable_safety_checker: true,
    ...(input.outputCompression != null && outputFormat !== 'png'
      ? { output_compression: input.outputCompression }
      : {}),
  }
}

export const GPT_IMAGE_25_FLARE_FEATURE: GenerationFeatureConfig<
  typeof GptImage25FlareGenerationInputSchema,
  'gpt-image-2-5-flare'
> = {
  featureId: 'gpt-image-2-5-flare',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'gpt-image-2-5-flare',
  displayName: 'GPT Image 2.5 Flare',
  description: 'nodeDesc.gptImage25Flare',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt.gptImage25Flare',
      referenceImages: 'handleDesc.referenceImages.gptImage25Flare',
      mask: 'handleDesc.mask.gptImage25Flare',
    },
    output: 'handleDesc.outputImage.gptImage25Flare',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: PARAMS,
  getParamDefinitions(context) {
    const outputFormat = context.input?.outputFormat ?? context.params?.outputFormat
    const editing =
      context.hasReferenceImages ||
      context.referenceImagesHandleConnected === true ||
      (Array.isArray(context.input?.referenceImageAssetIds) && context.input.referenceImageAssetIds.length > 0)
    const params = PARAMS.map((param) =>
      param.key === 'imageSizePreset' && param.type === 'select'
        ? {
            ...param,
            defaultOption: editing ? GPT_IMAGE_25_FLARE_DEFAULT_EDIT_SIZE : GPT_IMAGE_25_FLARE_DEFAULT_TEXT_SIZE,
          }
        : param,
    )
    if (outputFormat === 'jpeg' || outputFormat === 'webp') return params
    return params.filter((param) => param.key !== 'outputCompression')
  },
  falModels: {
    textToImage: GPT_IMAGE_25_FLARE_FAL_TEXT_TO_IMAGE,
    imageToImage: GPT_IMAGE_25_FLARE_FAL_EDIT,
  },
  generationInputSchema: GptImage25FlareGenerationInputSchema,
  providerPayloadAdapter: 'gpt-image-2-5-flare',
  inputRestrictions: {
    prompt: {
      minLength: GPT_IMAGE_25_FLARE_PROMPT_MIN_LENGTH,
      maxLength: GPT_IMAGE_25_FLARE_PROMPT_MAX_LENGTH,
    },
  },
  getModelLimitationItems: getGptImage25FlareModelLimitationItems,
  getFalModelId(input) {
    return gptImage25FlareEditing(parsedFlareInput(input))
      ? GPT_IMAGE_25_FLARE_FAL_EDIT
      : GPT_IMAGE_25_FLARE_FAL_TEXT_TO_IMAGE
  },
  buildFalPayload(input) {
    const data = parsedFlareInput(input)
    const payload = sharedPayload(data)
    if (!gptImage25FlareEditing(data)) return payload
    return {
      ...payload,
      referenceImageAssetIds: data.referenceImageAssetIds,
      ...(data.maskAssetId ? { maskAssetId: data.maskAssetId } : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const parsed = GptImage25FlareGenerationInputSchema.safeParse(input)
    const data = parsed.success ? parsed.data : input
    const sizes =
      input && typeof input === 'object' && 'referenceImageSizes' in input
        ? (input as { referenceImageSizes?: unknown }).referenceImageSizes
        : undefined
    return gptImage25FlareCostUsd({ ...data, referenceImageSizes: sizes })
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.gptImage25Flare.high1024x768',
        price: GPT_IMAGE_25_FLARE_OUTPUT_USD['1024x768'].high,
      },
      {
        labelKey: 'priceBreakdown.gptImage25Flare.high1024x1024',
        price: GPT_IMAGE_25_FLARE_OUTPUT_USD['1024x1024'].high,
      },
      {
        labelKey: 'priceBreakdown.gptImage25Flare.withRefImages',
        price: GPT_IMAGE_25_FLARE_REF_USD,
        omitCreditsSuffix: true,
      },
      {
        labelKey: 'priceBreakdown.gptImage25Flare.withLargeRefImages',
        price: GPT_IMAGE_25_FLARE_LARGE_REF_USD,
        omitCreditsSuffix: true,
      },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'referenceImageAssetIds',
      'maskAssetId',
      'imageSizePreset',
      'width',
      'height',
      'background',
      'quality',
      'numImages',
      'outputFormat',
      'outputCompression',
    ],
  },
}
