import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { DynamicInputRule, GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  GPT_IMAGE_26_COMPRESSION_MAX,
  GPT_IMAGE_26_COMPRESSION_MIN,
  GPT_IMAGE_26_FRAME_COUNT_DEFAULT,
  GPT_IMAGE_26_FRAME_COUNT_MAX,
  GPT_IMAGE_26_FRAME_COUNT_MIN,
  GPT_IMAGE_26_FRAME_DURATION_DEFAULT,
  GPT_IMAGE_26_FRAME_DURATION_MAX,
  GPT_IMAGE_26_FRAME_DURATION_MIN,
  GPT_IMAGE_26_MAX_EDGE,
  GPT_IMAGE_26_NUM_IMAGES_MAX,
  GPT_IMAGE_26_NUM_IMAGES_MIN,
  GPT_IMAGE_26_PROMPT_MAX_LENGTH,
  GPT_IMAGE_26_PROMPT_MIN_LENGTH,
  GPT_IMAGE_26_REF_IMAGES_MAX,
  GptImage26SizePresets,
  gptImage26ConcreteSizeIssue,
} from './gpt-image-2-6-fal-limits.js'
import {
  GPT_IMAGE_26_OUTPUT_USD,
  GPT_IMAGE_26_REF_USD,
  GptImage26Qualities,
  gptImage26CostUsd,
} from './gpt-image-2-6-pricing.js'

export const GPT_IMAGE_26_FAL_FLARE_TEXT_TO_IMAGE = 'openai/gpt-image-2.6/flare/text-to-image' as const
export const GPT_IMAGE_26_FAL_FLARE_EDIT = 'openai/gpt-image-2.6/flare/edit' as const
export const GPT_IMAGE_26_FAL_SUNBURST_TEXT_TO_IMAGE = 'openai/gpt-image-2.6/sunburst/text-to-image' as const
export const GPT_IMAGE_26_FAL_SUNBURST_EDIT = 'openai/gpt-image-2.6/sunburst/edit' as const
export const GPT_IMAGE_26_DEFAULT_VARIANT = 'flare' as const
export const GPT_IMAGE_26_DEFAULT_TEXT_SIZE = 'landscape_4_3' as const
export const GPT_IMAGE_26_DEFAULT_EDIT_SIZE = 'auto' as const
export const GPT_IMAGE_26_DEFAULT_BACKGROUND = 'auto' as const
export const GPT_IMAGE_26_DEFAULT_QUALITY = 'high' as const
export const GPT_IMAGE_26_DEFAULT_REASONING = 'high' as const
export const GPT_IMAGE_26_DEFAULT_OUTPUT_FORMAT = 'png' as const
export const GPT_IMAGE_26_DEFAULT_SVG_MODEL = 'gpt-6-astra' as const
export const GPT_IMAGE_26_DEFAULT_NUM_IMAGES = 1

export const GptImage26Variants = ['flare', 'sunburst'] as const
export const GptImage26VariantSchema = z.enum(GptImage26Variants)
export const GptImage26SizePresetSchema = z.enum(GptImage26SizePresets)
export const GptImage26Backgrounds = ['auto', 'transparent', 'opaque'] as const
export const GptImage26BackgroundSchema = z.enum(GptImage26Backgrounds)
export const GptImage26QualitySchema = z.enum(GptImage26Qualities)
export const GptImage26ReasoningEfforts = ['low', 'medium', 'high'] as const
export const GptImage26ReasoningSchema = z.enum(GptImage26ReasoningEfforts)
export const GptImage26TextOutputFormats = ['jpeg', 'png', 'webp', 'gif', 'svg'] as const
export const GptImage26EditOutputFormats = ['jpeg', 'png', 'webp', 'gif'] as const
export const GptImage26OutputFormatSchema = z.enum(GptImage26TextOutputFormats)
export const GptImage26SvgModels = [
  'gpt-6-astra',
  'gpt-5.5',
  'gpt-5.4',
  'gpt-5.6-terra',
  'gpt-6-luna',
  'gpt-6-sol',
] as const
export const GptImage26SvgModelSchema = z.enum(GptImage26SvgModels)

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
  if (value == null || value === '') return GPT_IMAGE_26_DEFAULT_NUM_IMAGES
  return safeInteger(value) ?? value
}, z
  .number()
  .int()
  .min(GPT_IMAGE_26_NUM_IMAGES_MIN)
  .max(GPT_IMAGE_26_NUM_IMAGES_MAX)
  .default(GPT_IMAGE_26_DEFAULT_NUM_IMAGES))

const CompressionPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().min(GPT_IMAGE_26_COMPRESSION_MIN).max(GPT_IMAGE_26_COMPRESSION_MAX).optional())

const FrameCountPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().min(GPT_IMAGE_26_FRAME_COUNT_MIN).max(GPT_IMAGE_26_FRAME_COUNT_MAX).optional())

const FrameDurationPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().min(GPT_IMAGE_26_FRAME_DURATION_MIN).max(GPT_IMAGE_26_FRAME_DURATION_MAX).optional())

const VariantPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return GPT_IMAGE_26_DEFAULT_VARIANT
  return value
}, GptImage26VariantSchema.default(GPT_IMAGE_26_DEFAULT_VARIANT))

const SizePresetPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return value
}, GptImage26SizePresetSchema.optional())

const BackgroundPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return GPT_IMAGE_26_DEFAULT_BACKGROUND
  return value
}, GptImage26BackgroundSchema.default(GPT_IMAGE_26_DEFAULT_BACKGROUND))

const QualityPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return GPT_IMAGE_26_DEFAULT_QUALITY
  return value
}, GptImage26QualitySchema.default(GPT_IMAGE_26_DEFAULT_QUALITY))

const ReasoningPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return GPT_IMAGE_26_DEFAULT_REASONING
  return value
}, GptImage26ReasoningSchema.default(GPT_IMAGE_26_DEFAULT_REASONING))

const OutputFormatPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return GPT_IMAGE_26_DEFAULT_OUTPUT_FORMAT
  return value
}, GptImage26OutputFormatSchema.default(GPT_IMAGE_26_DEFAULT_OUTPUT_FORMAT))

const SvgModelPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return value
}, GptImage26SvgModelSchema.optional())

export function gptImage26Editing(input: { referenceImageAssetIds?: readonly string[] }): boolean {
  return (input.referenceImageAssetIds?.length ?? 0) > 0
}

export function gptImage26Variant(input: { variant?: unknown }): 'flare' | 'sunburst' {
  return input.variant === 'sunburst' ? 'sunburst' : 'flare'
}

function parsedImage26Input(input: GptImage26GenerationInput): GptImage26GenerationInput {
  const parsed = GptImage26GenerationInputSchema.safeParse(input)
  return parsed.success ? parsed.data : input
}

export const GptImage26GenerationInputSchema = z
  .object({
    prompt: z.string().trim().min(GPT_IMAGE_26_PROMPT_MIN_LENGTH).max(GPT_IMAGE_26_PROMPT_MAX_LENGTH),
    variant: VariantPreprocess,
    referenceImageAssetIds: z.array(z.string().uuid()).max(GPT_IMAGE_26_REF_IMAGES_MAX).optional(),
    maskAssetId: z.string().uuid().optional(),
    markupAssetId: z.string().uuid().optional(),
    imageSizePreset: SizePresetPreprocess,
    width: IntegerPreprocess,
    height: IntegerPreprocess,
    background: BackgroundPreprocess,
    quality: QualityPreprocess,
    reasoningEffort: ReasoningPreprocess,
    numImages: NumImagesPreprocess,
    outputFormat: OutputFormatPreprocess,
    outputCompression: CompressionPreprocess,
    frameCount: FrameCountPreprocess,
    frameDurationMs: FrameDurationPreprocess,
    svgModel: SvgModelPreprocess,
  })
  .superRefine((data, ctx) => {
    const editing = gptImage26Editing(data)
    if (data.maskAssetId && !editing) {
      ctx.addIssue({
        code: 'custom',
        path: ['maskAssetId'],
        message: 'A mask needs at least one reference image',
      })
    }
    if (data.markupAssetId && !editing) {
      ctx.addIssue({
        code: 'custom',
        path: ['markupAssetId'],
        message: 'Markup needs at least one reference image',
      })
    }
    if (data.maskAssetId && data.markupAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['markupAssetId'],
        message: 'A mask and markup cannot be sent together',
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
      const issue = gptImage26ConcreteSizeIssue(data.width, data.height)
      if (issue) {
        ctx.addIssue({
          code: 'custom',
          path: ['width'],
          message: issue,
        })
      }
    }
    if (data.outputCompression != null && data.outputFormat !== 'jpeg' && data.outputFormat !== 'webp') {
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
    if (editing && data.outputFormat === 'svg') {
      ctx.addIssue({
        code: 'custom',
        path: ['outputFormat'],
        message: 'SVG output is only available for text-to-image',
      })
    }
    if (data.outputFormat === 'svg' && (data.numImages ?? GPT_IMAGE_26_DEFAULT_NUM_IMAGES) !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['numImages'],
        message: 'SVG output needs exactly one image',
      })
    }
    if (data.outputFormat !== 'gif' && (data.frameCount != null || data.frameDurationMs != null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['frameCount'],
        message: 'Frame count and duration are only supported for gif',
      })
    }
    if (data.outputFormat !== 'svg' && data.svgModel != null) {
      ctx.addIssue({
        code: 'custom',
        path: ['svgModel'],
        message: 'svg_model is only supported for svg',
      })
    }
  })
export type GptImage26GenerationInput = z.infer<typeof GptImage26GenerationInputSchema>

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'mask',
    visibleWhen: { allConnected: ['referenceImages'] },
    connectBlockedWhenConnected: ['markup'],
  },
  {
    handleId: 'markup',
    visibleWhen: { allConnected: ['referenceImages'] },
    connectBlockedWhenConnected: ['mask'],
  },
]

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'variant',
    label: 'paramLabel.variant',
    options: GptImage26Variants,
    defaultOption: GPT_IMAGE_26_DEFAULT_VARIANT,
  },
  {
    type: 'select',
    key: 'imageSizePreset',
    label: 'paramLabel.imageSizePreset',
    options: GptImage26SizePresets,
    defaultOption: GPT_IMAGE_26_DEFAULT_TEXT_SIZE,
  },
  {
    type: 'number',
    key: 'width',
    label: 'paramLabel.width',
    min: 16,
    max: GPT_IMAGE_26_MAX_EDGE,
    step: 16,
    optional: true,
  },
  {
    type: 'number',
    key: 'height',
    label: 'paramLabel.height',
    min: 16,
    max: GPT_IMAGE_26_MAX_EDGE,
    step: 16,
    optional: true,
  },
  {
    type: 'select',
    key: 'background',
    label: 'paramLabel.background',
    options: GptImage26Backgrounds,
    defaultOption: GPT_IMAGE_26_DEFAULT_BACKGROUND,
  },
  {
    type: 'select',
    key: 'quality',
    label: 'paramLabel.quality',
    options: GptImage26Qualities,
    defaultOption: GPT_IMAGE_26_DEFAULT_QUALITY,
  },
  {
    type: 'select',
    key: 'reasoningEffort',
    label: 'paramLabel.reasoningEffort',
    options: GptImage26ReasoningEfforts,
    defaultOption: GPT_IMAGE_26_DEFAULT_REASONING,
  },
  {
    type: 'number',
    key: 'numImages',
    label: 'paramLabel.numImages',
    min: GPT_IMAGE_26_NUM_IMAGES_MIN,
    max: GPT_IMAGE_26_NUM_IMAGES_MAX,
    step: 1,
    defaultValue: GPT_IMAGE_26_DEFAULT_NUM_IMAGES,
  },
  {
    type: 'select',
    key: 'outputFormat',
    label: 'paramLabel.outputFormat',
    options: GptImage26TextOutputFormats,
    defaultOption: GPT_IMAGE_26_DEFAULT_OUTPUT_FORMAT,
  },
  {
    type: 'number',
    key: 'outputCompression',
    label: 'paramLabel.outputCompression',
    min: GPT_IMAGE_26_COMPRESSION_MIN,
    max: GPT_IMAGE_26_COMPRESSION_MAX,
    step: 1,
    optional: true,
  },
  {
    type: 'number',
    key: 'frameCount',
    label: 'paramLabel.frameCount',
    min: GPT_IMAGE_26_FRAME_COUNT_MIN,
    max: GPT_IMAGE_26_FRAME_COUNT_MAX,
    step: 1,
    defaultValue: GPT_IMAGE_26_FRAME_COUNT_DEFAULT,
  },
  {
    type: 'number',
    key: 'frameDurationMs',
    label: 'paramLabel.frameDurationMs',
    min: GPT_IMAGE_26_FRAME_DURATION_MIN,
    max: GPT_IMAGE_26_FRAME_DURATION_MAX,
    step: 10,
    defaultValue: GPT_IMAGE_26_FRAME_DURATION_DEFAULT,
  },
  {
    type: 'select',
    key: 'svgModel',
    label: 'paramLabel.svgModel',
    options: GptImage26SvgModels,
    defaultOption: GPT_IMAGE_26_DEFAULT_SVG_MODEL,
  },
]

export function getGptImage26ModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.gptImage26.promptLength',
      labelParams: {
        minLength: GPT_IMAGE_26_PROMPT_MIN_LENGTH,
        maxLength: GPT_IMAGE_26_PROMPT_MAX_LENGTH,
      },
    },
    {
      labelKey: 'modelLimitation.gptImage26.references',
      labelParams: { maxImages: GPT_IMAGE_26_REF_IMAGES_MAX },
    },
    {
      labelKey: 'modelLimitation.gptImage26.numImages',
      labelParams: {
        min: GPT_IMAGE_26_NUM_IMAGES_MIN,
        max: GPT_IMAGE_26_NUM_IMAGES_MAX,
      },
    },
    {
      labelKey: 'modelLimitation.gptImage26.size',
      labelParams: { maxEdge: GPT_IMAGE_26_MAX_EDGE },
    },
    { labelKey: 'modelLimitation.gptImage26.mask' },
    { labelKey: 'modelLimitation.gptImage26.markup' },
    { labelKey: 'modelLimitation.gptImage26.gif' },
    { labelKey: 'modelLimitation.gptImage26.svg' },
  ]
}

function roundGifDuration(durationMs: number): number {
  const rounded = Math.round(durationMs / 10) * 10
  return Math.min(GPT_IMAGE_26_FRAME_DURATION_MAX, Math.max(GPT_IMAGE_26_FRAME_DURATION_MIN, rounded))
}

function imageSizePayload(input: GptImage26GenerationInput): string | { width: number; height: number } {
  if (input.width != null && input.height != null) {
    return { width: input.width, height: input.height }
  }
  if (input.imageSizePreset) return input.imageSizePreset
  return gptImage26Editing(input) ? GPT_IMAGE_26_DEFAULT_EDIT_SIZE : GPT_IMAGE_26_DEFAULT_TEXT_SIZE
}

function sharedPayload(input: GptImage26GenerationInput): Record<string, unknown> {
  const outputFormat = input.outputFormat ?? GPT_IMAGE_26_DEFAULT_OUTPUT_FORMAT
  const gif = outputFormat === 'gif'
  const svg = outputFormat === 'svg'
  return {
    prompt: input.prompt,
    image_size: imageSizePayload(input),
    background: input.background ?? GPT_IMAGE_26_DEFAULT_BACKGROUND,
    quality: input.quality ?? GPT_IMAGE_26_DEFAULT_QUALITY,
    reasoning_effort: input.reasoningEffort ?? GPT_IMAGE_26_DEFAULT_REASONING,
    num_images: input.numImages ?? GPT_IMAGE_26_DEFAULT_NUM_IMAGES,
    output_format: outputFormat,
    enable_safety_checker: true,
    ...(input.outputCompression != null && (outputFormat === 'jpeg' || outputFormat === 'webp')
      ? { output_compression: input.outputCompression }
      : {}),
    ...(gif
      ? {
          frame_count: input.frameCount ?? GPT_IMAGE_26_FRAME_COUNT_DEFAULT,
          frame_duration_ms: roundGifDuration(input.frameDurationMs ?? GPT_IMAGE_26_FRAME_DURATION_DEFAULT),
        }
      : {}),
    ...(svg ? { svg_model: input.svgModel ?? GPT_IMAGE_26_DEFAULT_SVG_MODEL } : {}),
  }
}

export const GPT_IMAGE_26_FEATURE: GenerationFeatureConfig<typeof GptImage26GenerationInputSchema, 'gpt-image-2-6'> = {
  featureId: 'gpt-image-2-6',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'gpt-image-2-6',
  displayName: 'GPT Image 2.6',
  description: 'nodeDesc.gptImage26',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt.gptImage26',
      referenceImages: 'handleDesc.referenceImages.gptImage26',
      mask: 'handleDesc.mask.gptImage26',
      markup: 'handleDesc.markup.gptImage26',
    },
    output: 'handleDesc.outputImage.gptImage26',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: PARAMS,
  getParamDefinitions(context) {
    const outputFormat = context.input?.outputFormat ?? context.params?.outputFormat
    const editing =
      context.hasReferenceImages ||
      context.referenceImagesHandleConnected === true ||
      (Array.isArray(context.input?.referenceImageAssetIds) && context.input.referenceImageAssetIds.length > 0)
    return PARAMS.filter((param) => {
      if (param.key === 'outputCompression') return outputFormat === 'jpeg' || outputFormat === 'webp'
      if (param.key === 'frameCount' || param.key === 'frameDurationMs') return outputFormat === 'gif'
      if (param.key === 'svgModel') return outputFormat === 'svg' && !editing
      return true
    }).map((param) => {
      if (param.key === 'imageSizePreset' && param.type === 'select') {
        return {
          ...param,
          defaultOption: editing ? GPT_IMAGE_26_DEFAULT_EDIT_SIZE : GPT_IMAGE_26_DEFAULT_TEXT_SIZE,
        }
      }
      if (param.key === 'outputFormat' && param.type === 'select' && editing) {
        return { ...param, options: GptImage26EditOutputFormats }
      }
      if (param.key === 'numImages' && param.type === 'number' && outputFormat === 'svg') {
        return { ...param, max: 1 }
      }
      return param
    })
  },
  falModels: {
    textToImage: GPT_IMAGE_26_FAL_FLARE_TEXT_TO_IMAGE,
    imageToImage: GPT_IMAGE_26_FAL_FLARE_EDIT,
  },
  generationInputSchema: GptImage26GenerationInputSchema,
  providerPayloadAdapter: 'gpt-image-2-6',
  inputRestrictions: {
    prompt: {
      minLength: GPT_IMAGE_26_PROMPT_MIN_LENGTH,
      maxLength: GPT_IMAGE_26_PROMPT_MAX_LENGTH,
    },
  },
  getModelLimitationItems: getGptImage26ModelLimitationItems,
  getFalModelId(input) {
    const data = parsedImage26Input(input)
    const sunburst = gptImage26Variant(data) === 'sunburst'
    if (gptImage26Editing(data)) {
      return sunburst ? GPT_IMAGE_26_FAL_SUNBURST_EDIT : GPT_IMAGE_26_FAL_FLARE_EDIT
    }
    return sunburst ? GPT_IMAGE_26_FAL_SUNBURST_TEXT_TO_IMAGE : GPT_IMAGE_26_FAL_FLARE_TEXT_TO_IMAGE
  },
  buildFalPayload(input) {
    const data = parsedImage26Input(input)
    const payload = sharedPayload(data)
    if (!gptImage26Editing(data)) return payload
    return {
      ...payload,
      referenceImageAssetIds: data.referenceImageAssetIds,
      ...(data.maskAssetId ? { maskAssetId: data.maskAssetId } : {}),
      ...(data.markupAssetId ? { markupAssetId: data.markupAssetId } : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const parsed = GptImage26GenerationInputSchema.safeParse(input)
    const data = parsed.success ? parsed.data : input
    return gptImage26CostUsd(data)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.gptImage26.high1024x768',
        price: GPT_IMAGE_26_OUTPUT_USD['1024x768'].high,
      },
      {
        labelKey: 'priceBreakdown.gptImage26.high1024x1024',
        price: GPT_IMAGE_26_OUTPUT_USD['1024x1024'].high,
      },
      {
        labelKey: 'priceBreakdown.gptImage26.withRefImages',
        price: GPT_IMAGE_26_REF_USD,
        omitCreditsSuffix: true,
      },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'variant',
      'referenceImageAssetIds',
      'maskAssetId',
      'markupAssetId',
      'imageSizePreset',
      'width',
      'height',
      'background',
      'quality',
      'reasoningEffort',
      'numImages',
      'outputFormat',
      'outputCompression',
      'frameCount',
      'frameDurationMs',
      'svgModel',
    ],
  },
}
