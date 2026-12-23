import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { DynamicInputRule, GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  IDEOGRAM_46_CONTEXT_BOX_SIDE_MIN,
  IDEOGRAM_46_LAYERIZE_MAX_FILE_BYTES,
  IDEOGRAM_46_LAYERIZE_PROMPT_MAX_LENGTH,
  IDEOGRAM_46_NUM_IMAGES_MAX,
  IDEOGRAM_46_NUM_IMAGES_MIN,
  IDEOGRAM_46_PRESET_DIMENSIONS,
  IDEOGRAM_46_PROMPT_MAX_LENGTH,
  IDEOGRAM_46_PROMPT_MIN_LENGTH,
  IDEOGRAM_46_REF_IMAGES_MAX,
  IDEOGRAM_46_REF_IMAGES_WITH_MASK_MAX,
  IDEOGRAM_46_SIDE_MAX,
  IDEOGRAM_46_SIDE_MIN,
  IDEOGRAM_46_SIDE_MULTIPLE,
  IDEOGRAM_46_TWO_K_PIXELS,
  Ideogram46SizePresets,
  ideogram46ConcreteSizeIssue,
  ideogram46ContextBoxIssue,
} from './ideogram-4-6-fal-limits.js'
import {
  IDEOGRAM_46_EDIT_2K_USD,
  IDEOGRAM_46_EDIT_4K_USD,
  IDEOGRAM_46_LAYERIZE_USD_CAP,
  IDEOGRAM_46_TEXT_2K_USD,
  IDEOGRAM_46_TEXT_4K_USD,
  Ideogram46Qualities,
  ideogram46UnitUsd,
  type Ideogram46Quality,
} from './ideogram-4-6-pricing.js'

export const IDEOGRAM_46_FAL_TEXT_TO_IMAGE = 'ideogram/v4.6' as const
export const IDEOGRAM_46_FAL_EDIT = 'ideogram/v4.6/edit' as const
export const IDEOGRAM_46_FAL_LAYERIZE = 'ideogram/v4.6/layerize' as const
export const IDEOGRAM_46_DEFAULT_SIZE = 'auto' as const
export const IDEOGRAM_46_DEFAULT_QUALITY = 'medium' as const
export const IDEOGRAM_46_DEFAULT_NUM_IMAGES = 1
export const IDEOGRAM_46_DEFAULT_EDIT_PRECISION = 'regular' as const
export const IDEOGRAM_46_DEFAULT_CONTEXT_WINDOW = 'none' as const
export const IDEOGRAM_46_DEFAULT_LAYERIZE_RESOLUTION = 'auto' as const
export const IDEOGRAM_46_DEFAULT_PROMPT_EXPANSION = true
export const IDEOGRAM_46_DEFAULT_EDITABLE_TEXT = false

export const Ideogram46Modes = ['generate', 'edit', 'layerize'] as const
export const Ideogram46ModeSchema = z.enum(Ideogram46Modes)
export type Ideogram46Mode = z.infer<typeof Ideogram46ModeSchema>

export const Ideogram46SizePresetSchema = z.enum(Ideogram46SizePresets)
export const Ideogram46QualitySchema = z.enum(Ideogram46Qualities)
export const Ideogram46Backgrounds = ['transparent', 'opaque'] as const
export const Ideogram46BackgroundSchema = z.enum(Ideogram46Backgrounds)
export const Ideogram46EditPrecisions = ['regular', 'high'] as const
export const Ideogram46EditPrecisionSchema = z.enum(Ideogram46EditPrecisions)
export const Ideogram46ContextWindows = ['none', 'auto'] as const
export const Ideogram46ContextWindowSchema = z.enum(Ideogram46ContextWindows)
export const Ideogram46LayerizeResolutions = ['auto', '1K', '2K'] as const
export const Ideogram46LayerizeResolutionSchema = z.enum(Ideogram46LayerizeResolutions)

export const SOURCE_IMAGE_WIDTH_KEY = 'sourceImageWidth'
export const SOURCE_IMAGE_HEIGHT_KEY = 'sourceImageHeight'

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
  if (value == null || value === '') return IDEOGRAM_46_DEFAULT_NUM_IMAGES
  return safeInteger(value) ?? value
}, z
  .number()
  .int()
  .min(IDEOGRAM_46_NUM_IMAGES_MIN)
  .max(IDEOGRAM_46_NUM_IMAGES_MAX)
  .default(IDEOGRAM_46_DEFAULT_NUM_IMAGES))

const SizePresetPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return IDEOGRAM_46_DEFAULT_SIZE
  return value
}, Ideogram46SizePresetSchema.default(IDEOGRAM_46_DEFAULT_SIZE))

const QualityPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return IDEOGRAM_46_DEFAULT_QUALITY
  return value
}, Ideogram46QualitySchema.default(IDEOGRAM_46_DEFAULT_QUALITY))

const BackgroundPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return value
}, Ideogram46BackgroundSchema.optional())

const EditPrecisionPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return IDEOGRAM_46_DEFAULT_EDIT_PRECISION
  return value
}, Ideogram46EditPrecisionSchema.default(IDEOGRAM_46_DEFAULT_EDIT_PRECISION))

const ContextWindowPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return IDEOGRAM_46_DEFAULT_CONTEXT_WINDOW
  return value
}, Ideogram46ContextWindowSchema.default(IDEOGRAM_46_DEFAULT_CONTEXT_WINDOW))

const LayerizeResolutionPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return IDEOGRAM_46_DEFAULT_LAYERIZE_RESOLUTION
  return value
}, Ideogram46LayerizeResolutionSchema.default(IDEOGRAM_46_DEFAULT_LAYERIZE_RESOLUTION))

const ModePreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return value
}, Ideogram46ModeSchema.optional())

const BooleanPreprocess = (fallback: boolean) =>
  z.preprocess((value) => {
    if (value == null || value === '') return fallback
    if (value === 'true') return true
    if (value === 'false') return false
    return value
  }, z.boolean().default(fallback))

export function ideogram46Mode(input: {
  mode?: unknown
  imageAssetId?: string
  prompt?: string
}): Ideogram46Mode {
  if (input.mode === 'generate' || input.mode === 'edit' || input.mode === 'layerize') return input.mode
  if (typeof input.imageAssetId === 'string' && input.imageAssetId.length > 0) {
    const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : ''
    return prompt.length > 0 ? 'edit' : 'layerize'
  }
  return 'generate'
}

function parsedIdeogram46Input(input: Ideogram46GenerationInput): Ideogram46GenerationInput {
  const parsed = Ideogram46GenerationInputSchema.safeParse(input)
  return parsed.success ? parsed.data : input
}

function hasContextBox(data: {
  contextXMin?: number
  contextYMin?: number
  contextXMax?: number
  contextYMax?: number
}): boolean {
  return data.contextXMin != null || data.contextYMin != null || data.contextXMax != null || data.contextYMax != null
}

function sizeLockedToAuto(data: Ideogram46GenerationInput): boolean {
  const mode = ideogram46Mode(data)
  if (mode !== 'edit') return false
  return Boolean(data.maskAssetId) || data.editPrecision === 'high' || data.contextWindow === 'auto' || hasContextBox(data)
}

function outputPixels(data: Ideogram46GenerationInput, sourcePixels?: number): number | undefined {
  if (data.width != null && data.height != null) return data.width * data.height
  const preset = data.imageSizePreset ?? IDEOGRAM_46_DEFAULT_SIZE
  if (preset !== 'auto') {
    const size = IDEOGRAM_46_PRESET_DIMENSIONS[preset]
    return size.width * size.height
  }
  return sourcePixels
}

export const Ideogram46GenerationInputSchema = z
  .object({
    prompt: z.string().trim().max(IDEOGRAM_46_PROMPT_MAX_LENGTH).optional(),
    mode: ModePreprocess,
    imageAssetId: z.string().uuid().optional(),
    referenceImageAssetIds: z.array(z.string().uuid()).max(IDEOGRAM_46_REF_IMAGES_MAX).optional(),
    maskAssetId: z.string().uuid().optional(),
    imageSizePreset: SizePresetPreprocess,
    width: IntegerPreprocess,
    height: IntegerPreprocess,
    quality: QualityPreprocess,
    background: BackgroundPreprocess,
    enablePromptExpansion: BooleanPreprocess(IDEOGRAM_46_DEFAULT_PROMPT_EXPANSION),
    numImages: NumImagesPreprocess,
    seed: IntegerPreprocess,
    editPrecision: EditPrecisionPreprocess,
    contextWindow: ContextWindowPreprocess,
    contextXMin: IntegerPreprocess,
    contextYMin: IntegerPreprocess,
    contextXMax: IntegerPreprocess,
    contextYMax: IntegerPreprocess,
    resolution: LayerizeResolutionPreprocess,
    editableText: BooleanPreprocess(IDEOGRAM_46_DEFAULT_EDITABLE_TEXT),
  })
  .superRefine((data, ctx) => {
    const mode = ideogram46Mode(data)
    const prompt = data.prompt?.trim() ?? ''
    if (mode === 'generate' || mode === 'edit') {
      if (prompt.length < IDEOGRAM_46_PROMPT_MIN_LENGTH) {
        ctx.addIssue({
          code: 'custom',
          path: ['prompt'],
          message: 'Generate and edit need a prompt',
        })
      }
    }
    if (mode === 'layerize') {
      if (!data.imageAssetId) {
        ctx.addIssue({
          code: 'custom',
          path: ['imageAssetId'],
          message: 'Layerize needs a source image',
        })
      }
      if (prompt.length > 0 && prompt.length < IDEOGRAM_46_PROMPT_MIN_LENGTH) {
        ctx.addIssue({
          code: 'custom',
          path: ['prompt'],
          message: 'Layerize prompt needs at least 1 character when set',
        })
      }
      if (prompt.length > IDEOGRAM_46_LAYERIZE_PROMPT_MAX_LENGTH) {
        ctx.addIssue({
          code: 'custom',
          path: ['prompt'],
          message: 'Layerize prompt cannot exceed 2048 characters',
        })
      }
      if (data.referenceImageAssetIds && data.referenceImageAssetIds.length > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['referenceImageAssetIds'],
          message: 'Layerize does not take reference images',
        })
      }
      if (data.maskAssetId) {
        ctx.addIssue({
          code: 'custom',
          path: ['maskAssetId'],
          message: 'Layerize does not take a mask',
        })
      }
    }
    if (mode === 'edit' && !data.imageAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['imageAssetId'],
        message: 'Edit needs a source image',
      })
    }
    if (mode === 'generate' && data.imageAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['imageAssetId'],
        message: 'Generate does not take a source image',
      })
    }
    if (mode !== 'edit' && data.referenceImageAssetIds && data.referenceImageAssetIds.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['referenceImageAssetIds'],
        message: 'Reference images are only supported for edit',
      })
    }
    if (mode !== 'edit' && data.maskAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['maskAssetId'],
        message: 'A mask is only supported for edit',
      })
    }
    if (mode === 'edit' && data.maskAssetId) {
      const refs = data.referenceImageAssetIds?.length ?? 0
      if (refs > IDEOGRAM_46_REF_IMAGES_WITH_MASK_MAX) {
        ctx.addIssue({
          code: 'custom',
          path: ['referenceImageAssetIds'],
          message: 'A masked edit accepts at most three reference images',
        })
      }
    }
    const hasWidth = data.width != null
    const hasHeight = data.height != null
    if (hasWidth !== hasHeight) {
      ctx.addIssue({
        code: 'custom',
        path: ['width'],
        message: 'Exact size needs both a width and a height',
      })
    }
    if (hasWidth && hasHeight && data.width != null && data.height != null) {
      const issue = ideogram46ConcreteSizeIssue(data.width, data.height)
      if (issue) {
        ctx.addIssue({
          code: 'custom',
          path: ['width'],
          message: issue,
        })
      }
      if (data.quality === 'very_low' && data.width * data.height > IDEOGRAM_46_TWO_K_PIXELS) {
        ctx.addIssue({
          code: 'custom',
          path: ['quality'],
          message: 'very_low quality rejects a size larger than 2048×2048 in area',
        })
      }
    }
    if (sizeLockedToAuto(data)) {
      const preset = data.imageSizePreset ?? IDEOGRAM_46_DEFAULT_SIZE
      if (preset !== 'auto' || hasWidth || hasHeight) {
        ctx.addIssue({
          code: 'custom',
          path: ['imageSizePreset'],
          message: 'Masked, high-precision, and context-window edits keep image size auto',
        })
      }
    }
    if (data.background && mode === 'edit' && data.editPrecision === 'high') {
      ctx.addIssue({
        code: 'custom',
        path: ['background'],
        message: 'Background is only supported for generate and regular edits',
      })
    }
    if (data.background && mode === 'layerize') {
      ctx.addIssue({
        code: 'custom',
        path: ['background'],
        message: 'Background is only supported for generate and regular edits',
      })
    }
    if (mode === 'edit' && data.contextWindow === 'auto') {
      if (data.editPrecision !== 'high') {
        ctx.addIssue({
          code: 'custom',
          path: ['contextWindow'],
          message: 'Context window auto needs high edit precision',
        })
      }
      if (!data.maskAssetId) {
        ctx.addIssue({
          code: 'custom',
          path: ['maskAssetId'],
          message: 'Context window auto needs a mask',
        })
      }
    }
    if (mode === 'edit' && hasContextBox(data)) {
      if (
        data.contextXMin == null ||
        data.contextYMin == null ||
        data.contextXMax == null ||
        data.contextYMax == null
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['contextXMin'],
          message: 'Context window box needs all four coordinates',
        })
      } else {
        const issue = ideogram46ContextBoxIssue(
          data.contextXMin,
          data.contextYMin,
          data.contextXMax,
          data.contextYMax,
        )
        if (issue) {
          ctx.addIssue({
            code: 'custom',
            path: ['contextXMin'],
            message: issue,
          })
        }
      }
      if (data.editPrecision !== 'high') {
        ctx.addIssue({
          code: 'custom',
          path: ['editPrecision'],
          message: 'Context window box needs high edit precision',
        })
      }
      if (data.contextWindow === 'auto') {
        ctx.addIssue({
          code: 'custom',
          path: ['contextWindow'],
          message: 'Context window box cannot be combined with context window auto',
        })
      }
    }
    if (mode !== 'edit' && (data.contextWindow === 'auto' || hasContextBox(data) || data.editPrecision === 'high')) {
      ctx.addIssue({
        code: 'custom',
        path: ['editPrecision'],
        message: 'Edit precision and context windows are only supported for edit',
      })
    }
  })
export type Ideogram46GenerationInput = z.infer<typeof Ideogram46GenerationInputSchema>

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'mask',
    visibleWhen: { allConnected: ['image'] },
  },
  {
    handleId: 'referenceImages',
    visibleWhen: { allConnected: ['image'] },
  },
]

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'mode',
    label: 'paramLabel.mode',
    options: Ideogram46Modes,
    optional: true,
  },
  {
    type: 'select',
    key: 'imageSizePreset',
    label: 'paramLabel.imageSizePreset',
    options: Ideogram46SizePresets,
    defaultOption: IDEOGRAM_46_DEFAULT_SIZE,
  },
  {
    type: 'number',
    key: 'width',
    label: 'paramLabel.width',
    min: IDEOGRAM_46_SIDE_MIN,
    max: IDEOGRAM_46_SIDE_MAX,
    step: IDEOGRAM_46_SIDE_MULTIPLE,
    optional: true,
  },
  {
    type: 'number',
    key: 'height',
    label: 'paramLabel.height',
    min: IDEOGRAM_46_SIDE_MIN,
    max: IDEOGRAM_46_SIDE_MAX,
    step: IDEOGRAM_46_SIDE_MULTIPLE,
    optional: true,
  },
  {
    type: 'select',
    key: 'quality',
    label: 'paramLabel.quality',
    options: Ideogram46Qualities,
    defaultOption: IDEOGRAM_46_DEFAULT_QUALITY,
  },
  {
    type: 'select',
    key: 'background',
    label: 'paramLabel.background',
    options: Ideogram46Backgrounds,
    optional: true,
  },
  {
    type: 'boolean',
    key: 'enablePromptExpansion',
    label: 'paramLabel.enablePromptExpansion',
  },
  {
    type: 'number',
    key: 'numImages',
    label: 'paramLabel.numImages',
    min: IDEOGRAM_46_NUM_IMAGES_MIN,
    max: IDEOGRAM_46_NUM_IMAGES_MAX,
    step: 1,
    defaultValue: IDEOGRAM_46_DEFAULT_NUM_IMAGES,
  },
  {
    type: 'string',
    key: 'seed',
    label: 'paramLabel.seed',
    optional: true,
  },
  {
    type: 'select',
    key: 'editPrecision',
    label: 'paramLabel.editPrecision',
    options: Ideogram46EditPrecisions,
    defaultOption: IDEOGRAM_46_DEFAULT_EDIT_PRECISION,
  },
  {
    type: 'select',
    key: 'contextWindow',
    label: 'paramLabel.contextWindow',
    options: Ideogram46ContextWindows,
    defaultOption: IDEOGRAM_46_DEFAULT_CONTEXT_WINDOW,
  },
  {
    type: 'number',
    key: 'contextXMin',
    label: 'paramLabel.contextXMin',
    min: 0,
    step: 1,
    optional: true,
  },
  {
    type: 'number',
    key: 'contextYMin',
    label: 'paramLabel.contextYMin',
    min: 0,
    step: 1,
    optional: true,
  },
  {
    type: 'number',
    key: 'contextXMax',
    label: 'paramLabel.contextXMax',
    min: IDEOGRAM_46_CONTEXT_BOX_SIDE_MIN,
    step: 1,
    optional: true,
  },
  {
    type: 'number',
    key: 'contextYMax',
    label: 'paramLabel.contextYMax',
    min: IDEOGRAM_46_CONTEXT_BOX_SIDE_MIN,
    step: 1,
    optional: true,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Ideogram46LayerizeResolutions,
    defaultOption: IDEOGRAM_46_DEFAULT_LAYERIZE_RESOLUTION,
  },
  {
    type: 'boolean',
    key: 'editableText',
    label: 'paramLabel.editableText',
  },
]

export function getIdeogram46ModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.ideogram46.promptLength',
      labelParams: {
        minLength: IDEOGRAM_46_PROMPT_MIN_LENGTH,
        maxLength: IDEOGRAM_46_PROMPT_MAX_LENGTH,
      },
    },
    {
      labelKey: 'modelLimitation.ideogram46.numImages',
      labelParams: {
        min: IDEOGRAM_46_NUM_IMAGES_MIN,
        max: IDEOGRAM_46_NUM_IMAGES_MAX,
      },
    },
    {
      labelKey: 'modelLimitation.ideogram46.size',
      labelParams: {
        min: IDEOGRAM_46_SIDE_MIN,
        max: IDEOGRAM_46_SIDE_MAX,
        multiple: IDEOGRAM_46_SIDE_MULTIPLE,
      },
    },
    {
      labelKey: 'modelLimitation.ideogram46.references',
      labelParams: {
        maxImages: IDEOGRAM_46_REF_IMAGES_MAX,
        maxWithMask: IDEOGRAM_46_REF_IMAGES_WITH_MASK_MAX,
      },
    },
    { labelKey: 'modelLimitation.ideogram46.mask' },
    {
      labelKey: 'modelLimitation.ideogram46.layerize',
      labelParams: { maxBytes: IDEOGRAM_46_LAYERIZE_MAX_FILE_BYTES },
    },
  ]
}

function imageSizePayload(input: Ideogram46GenerationInput): string | { width: number; height: number } {
  if (sizeLockedToAuto(input)) return IDEOGRAM_46_DEFAULT_SIZE
  if (input.width != null && input.height != null) {
    return { width: input.width, height: input.height }
  }
  return input.imageSizePreset ?? IDEOGRAM_46_DEFAULT_SIZE
}

function sourcePixelsFrom(input: unknown): number | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
  const record = input as Record<string, unknown>
  const width = safeInteger(record[SOURCE_IMAGE_WIDTH_KEY])
  const height = safeInteger(record[SOURCE_IMAGE_HEIGHT_KEY])
  if (width == null || height == null || width <= 0 || height <= 0) return undefined
  return width * height
}

function pricedQuality(value: unknown): Ideogram46Quality {
  return Ideogram46Qualities.includes(value as Ideogram46Quality)
    ? (value as Ideogram46Quality)
    : IDEOGRAM_46_DEFAULT_QUALITY
}

function pricedNumImages(value: unknown): number {
  const parsed = safeInteger(value)
  if (parsed == null) return IDEOGRAM_46_DEFAULT_NUM_IMAGES
  if (parsed < IDEOGRAM_46_NUM_IMAGES_MIN || parsed > IDEOGRAM_46_NUM_IMAGES_MAX) {
    return IDEOGRAM_46_DEFAULT_NUM_IMAGES
  }
  return parsed
}

export function ideogram46OutputPixels(input: Ideogram46GenerationInput, raw?: unknown): number | undefined {
  return outputPixels(input, sourcePixelsFrom(raw ?? input))
}

export function ideogram46CostUsd(input: Ideogram46GenerationInput, raw?: unknown): number {
  const mode = ideogram46Mode(input)
  if (mode === 'layerize') return IDEOGRAM_46_LAYERIZE_USD_CAP
  const quality = pricedQuality(input.quality)
  const numImages = pricedNumImages(input.numImages)
  const pixels = outputPixels(input, sourcePixelsFrom(raw ?? input))
  return ideogram46UnitUsd(mode === 'edit' ? 'edit' : 'generate', quality, pixels) * numImages
}

export const IDEOGRAM_46_FEATURE: GenerationFeatureConfig<typeof Ideogram46GenerationInputSchema, 'ideogram-4-6'> = {
  featureId: 'ideogram-4-6',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'ideogram-4-6',
  displayName: 'Ideogram 4.6',
  description: 'nodeDesc.ideogram46',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt.ideogram46',
      image: 'handleDesc.imageInput.ideogram46',
      referenceImages: 'handleDesc.referenceImages.ideogram46',
      mask: 'handleDesc.mask.ideogram46',
    },
    output: 'handleDesc.outputImage.ideogram46',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: PARAMS,
  getParamDefinitions(context) {
    const mode = ideogram46Mode({
      mode: context.input?.mode ?? context.params?.mode,
      imageAssetId:
        typeof (context.input?.imageAssetId ?? context.params?.imageAssetId) === 'string'
          ? String(context.input?.imageAssetId ?? context.params?.imageAssetId)
          : undefined,
      prompt: typeof (context.input?.prompt ?? context.params?.prompt) === 'string'
        ? String(context.input?.prompt ?? context.params?.prompt)
        : undefined,
    })
    return PARAMS.filter((param) => {
      if (param.key === 'enablePromptExpansion') return mode === 'generate'
      if (param.key === 'editPrecision' || param.key === 'contextWindow') return mode === 'edit'
      if (param.key.startsWith('context')) return mode === 'edit'
      if (param.key === 'resolution' || param.key === 'editableText') return mode === 'layerize'
      if (param.key === 'imageSizePreset' || param.key === 'width' || param.key === 'height') {
        return mode !== 'layerize'
      }
      if (param.key === 'quality' || param.key === 'numImages' || param.key === 'seed' || param.key === 'background') {
        return mode !== 'layerize'
      }
      return true
    })
  },
  falModels: {
    textToImage: IDEOGRAM_46_FAL_TEXT_TO_IMAGE,
    imageToImage: IDEOGRAM_46_FAL_EDIT,
  },
  generationInputSchema: Ideogram46GenerationInputSchema,
  providerPayloadAdapter: 'ideogram-4-6',
  inputRestrictions: {
    prompt: {
      minLength: IDEOGRAM_46_PROMPT_MIN_LENGTH,
      maxLength: IDEOGRAM_46_PROMPT_MAX_LENGTH,
    },
  },
  resolveInputRestrictions(input) {
    if (ideogram46Mode(input) !== 'layerize') return undefined
    return {
      prompt: { minLength: 0, maxLength: IDEOGRAM_46_LAYERIZE_PROMPT_MAX_LENGTH },
      image: { maxFileSizeBytes: IDEOGRAM_46_LAYERIZE_MAX_FILE_BYTES },
    }
  },
  getModelLimitationItems: getIdeogram46ModelLimitationItems,
  getFalModelId(input) {
    const mode = ideogram46Mode(parsedIdeogram46Input(input))
    if (mode === 'layerize') return IDEOGRAM_46_FAL_LAYERIZE
    if (mode === 'edit') return IDEOGRAM_46_FAL_EDIT
    return IDEOGRAM_46_FAL_TEXT_TO_IMAGE
  },
  buildFalPayload(input) {
    const data = parsedIdeogram46Input(input)
    const mode = ideogram46Mode(data)
    if (mode === 'layerize') {
      return {
        imageAssetId: data.imageAssetId,
        ...(data.prompt ? { prompt: data.prompt } : {}),
        editable_text: data.editableText ?? IDEOGRAM_46_DEFAULT_EDITABLE_TEXT,
        resolution: data.resolution ?? IDEOGRAM_46_DEFAULT_LAYERIZE_RESOLUTION,
        enable_safety_checker: true,
      }
    }
    const payload: Record<string, unknown> = {
      prompt: data.prompt,
      image_size: imageSizePayload(data),
      quality: data.quality ?? IDEOGRAM_46_DEFAULT_QUALITY,
      num_images: data.numImages ?? IDEOGRAM_46_DEFAULT_NUM_IMAGES,
      enable_safety_checker: true,
      ...(data.background ? { background: data.background } : {}),
      ...(data.seed != null ? { seed: data.seed } : {}),
    }
    if (mode === 'generate') {
      return {
        ...payload,
        enable_prompt_expansion: data.enablePromptExpansion ?? IDEOGRAM_46_DEFAULT_PROMPT_EXPANSION,
      }
    }
    return {
      ...payload,
      imageAssetId: data.imageAssetId,
      ...(data.referenceImageAssetIds && data.referenceImageAssetIds.length > 0
        ? { referenceImageAssetIds: data.referenceImageAssetIds }
        : {}),
      ...(data.maskAssetId ? { maskAssetId: data.maskAssetId } : {}),
      edit_precision: data.editPrecision ?? IDEOGRAM_46_DEFAULT_EDIT_PRECISION,
      context_window: data.contextWindow ?? IDEOGRAM_46_DEFAULT_CONTEXT_WINDOW,
      ...(data.contextXMin != null &&
      data.contextYMin != null &&
      data.contextXMax != null &&
      data.contextYMax != null
        ? {
            context_window_box: {
              x_min: data.contextXMin,
              y_min: data.contextYMin,
              x_max: data.contextXMax,
              y_max: data.contextYMax,
            },
          }
        : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const parsed = Ideogram46GenerationInputSchema.safeParse(input)
    const data = parsed.success ? parsed.data : input
    return ideogram46CostUsd(data, input)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.ideogram46.medium2k',
        price: IDEOGRAM_46_TEXT_2K_USD.medium,
      },
      {
        labelKey: 'priceBreakdown.ideogram46.high4k',
        price: IDEOGRAM_46_TEXT_4K_USD.high,
      },
      {
        labelKey: 'priceBreakdown.ideogram46.editHigh2k',
        price: IDEOGRAM_46_EDIT_2K_USD.high,
      },
      {
        labelKey: 'priceBreakdown.ideogram46.editHigh4k',
        price: IDEOGRAM_46_EDIT_4K_USD.high,
      },
      {
        labelKey: 'priceBreakdown.ideogram46.layerizeCap',
        price: IDEOGRAM_46_LAYERIZE_USD_CAP,
      },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'mode',
      'imageAssetId',
      'referenceImageAssetIds',
      'maskAssetId',
      'imageSizePreset',
      'width',
      'height',
      'quality',
      'background',
      'enablePromptExpansion',
      'numImages',
      'seed',
      'editPrecision',
      'contextWindow',
      'contextXMin',
      'contextYMin',
      'contextXMax',
      'contextYMax',
      'resolution',
      'editableText',
    ],
  },
}
