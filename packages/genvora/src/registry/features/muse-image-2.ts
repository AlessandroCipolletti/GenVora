import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  MUSE_IMAGE_2_MAX_ASPECT,
  MUSE_IMAGE_2_MAX_PIXELS,
  MUSE_IMAGE_2_MIN_ASPECT,
  MUSE_IMAGE_2_MIN_PIXELS,
  MUSE_IMAGE_2_NUM_IMAGES_MAX,
  MUSE_IMAGE_2_NUM_IMAGES_MIN,
  MUSE_IMAGE_2_PROMPT_MIN_LENGTH,
  MUSE_IMAGE_2_REF_IMAGES_MAX,
  MUSE_IMAGE_2_SIZE_MULTIPLE,
  MUSE_IMAGE_2_SIZE_PRESETS,
  MUSE_IMAGE_2_USD_PER_IMAGE,
} from './muse-image-2-fal-limits.js'

export const MUSE_IMAGE_2_FAL_TEXT = 'meta/muse-image-2'
export const MUSE_IMAGE_2_FAL_EDIT = 'meta/muse-image-2/edit'
export const MUSE_IMAGE_2_DEFAULT_OUTPUT_FORMAT = 'webp' as const
export const MUSE_IMAGE_2_SIZE_PRESET_NONE = 'none'

export const MuseImage2OutputFormats = ['webp', 'jpeg', 'png'] as const
export const MuseImage2OutputFormatSchema = z.enum(MuseImage2OutputFormats)
export const MuseImage2SizePresets = [MUSE_IMAGE_2_SIZE_PRESET_NONE, ...MUSE_IMAGE_2_SIZE_PRESETS] as [
  string,
  ...string[],
]
export const MuseImage2SizePresetSchema = z.enum(MuseImage2SizePresets)

export function museImage2RoundSide(value: number): number {
  return Math.ceil(value / MUSE_IMAGE_2_SIZE_MULTIPLE) * MUSE_IMAGE_2_SIZE_MULTIPLE
}

export function museImage2AspectInRange(width: number, height: number): boolean {
  if (width <= 0 || height <= 0) return false
  const ratio = width / height
  return ratio >= MUSE_IMAGE_2_MIN_ASPECT && ratio <= MUSE_IMAGE_2_MAX_ASPECT
}

export function museImage2ExactSize(width: number, height: number): { width: number; height: number } | null {
  const roundedWidth = museImage2RoundSide(width)
  const roundedHeight = museImage2RoundSide(height)
  const pixels = roundedWidth * roundedHeight
  if (pixels < MUSE_IMAGE_2_MIN_PIXELS || pixels > MUSE_IMAGE_2_MAX_PIXELS) return null
  if (!museImage2AspectInRange(roundedWidth, roundedHeight)) return null
  return { width: roundedWidth, height: roundedHeight }
}

const aspectRatioSchema = z
  .string()
  .trim()
  .optional()
  .superRefine((value, ctx) => {
    if (value == null || value === '' || value === 'auto') return
    const match = /^(\d+):(\d+)$/.exec(value)
    if (!match) {
      ctx.addIssue({ code: 'custom', message: 'Aspect ratio must look like 16:9' })
      return
    }
    if (!museImage2AspectInRange(Number(match[1]), Number(match[2]))) {
      ctx.addIssue({ code: 'custom', message: 'Aspect ratio must be between 1:4 and 4:1' })
    }
  })

export const MuseImage2GenerationInputSchema = z
  .object({
    prompt: z.string().min(MUSE_IMAGE_2_PROMPT_MIN_LENGTH),
    referenceImageAssetIds: z.array(z.string().uuid()).max(MUSE_IMAGE_2_REF_IMAGES_MAX).optional(),
    numImages: z.number().int().min(MUSE_IMAGE_2_NUM_IMAGES_MIN).max(MUSE_IMAGE_2_NUM_IMAGES_MAX).default(1),
    outputFormat: MuseImage2OutputFormatSchema.default(MUSE_IMAGE_2_DEFAULT_OUTPUT_FORMAT),
    aspectRatio: aspectRatioSchema,
    imageSizePreset: MuseImage2SizePresetSchema.default(MUSE_IMAGE_2_SIZE_PRESET_NONE),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  })
  .superRefine((data, ctx) => {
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
    if (hasWidth && hasHeight && !museImage2ExactSize(data.width as number, data.height as number)) {
      ctx.addIssue({
        code: 'custom',
        path: ['width'],
        message: 'Exact size is outside Muse Image 2 limits after rounding to 16 pixels',
      })
    }
  })
export type MuseImage2GenerationInput = z.infer<typeof MuseImage2GenerationInputSchema>

export function museImage2Editing(input: { referenceImageAssetIds?: string[] }): boolean {
  return (input.referenceImageAssetIds?.length ?? 0) > 0
}

export function museImage2CostInDollars(input: { numImages?: number }): number {
  const count = input.numImages ?? 1
  return count * MUSE_IMAGE_2_USD_PER_IMAGE
}

function aspectPayload(aspectRatio: string | undefined): string | undefined {
  if (aspectRatio == null) return undefined
  const trimmed = aspectRatio.trim()
  if (trimmed === '' || trimmed === 'auto') return undefined
  return trimmed
}

export function museImage2SizePayload(input: {
  width?: number
  height?: number
  imageSizePreset?: string
  aspectRatio?: string
}): { image_size?: { width: number; height: number } | string; aspect_ratio?: string } {
  if (input.width != null && input.height != null) {
    const exact = museImage2ExactSize(input.width, input.height)
    if (exact) return { image_size: exact }
  }
  if (input.imageSizePreset && input.imageSizePreset !== MUSE_IMAGE_2_SIZE_PRESET_NONE) {
    return { image_size: input.imageSizePreset }
  }
  const aspect = aspectPayload(input.aspectRatio)
  return aspect ? { aspect_ratio: aspect } : {}
}

const PARAMS: ParamDefinition[] = [
  {
    type: 'number',
    key: 'numImages',
    label: 'paramLabel.numImages',
    min: MUSE_IMAGE_2_NUM_IMAGES_MIN,
    max: MUSE_IMAGE_2_NUM_IMAGES_MAX,
    step: 1,
    defaultValue: 1,
  },
  {
    type: 'select',
    key: 'outputFormat',
    label: 'paramLabel.outputFormat',
    options: MuseImage2OutputFormats,
    defaultOption: MUSE_IMAGE_2_DEFAULT_OUTPUT_FORMAT,
  },
  {
    type: 'select',
    key: 'imageSizePreset',
    label: 'paramLabel.museImage2SizePreset',
    options: MuseImage2SizePresets,
    defaultOption: MUSE_IMAGE_2_SIZE_PRESET_NONE,
  },
  {
    type: 'string',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    optional: true,
    hintKey: 'paramHint.museImage2AspectRatio',
  },
  {
    type: 'number',
    key: 'width',
    label: 'paramLabel.width',
    min: MUSE_IMAGE_2_SIZE_MULTIPLE,
    step: MUSE_IMAGE_2_SIZE_MULTIPLE,
    optional: true,
    hintKey: 'paramHint.museImage2ExactSize',
  },
  {
    type: 'number',
    key: 'height',
    label: 'paramLabel.height',
    min: MUSE_IMAGE_2_SIZE_MULTIPLE,
    step: MUSE_IMAGE_2_SIZE_MULTIPLE,
    optional: true,
  },
]

export function getMuseImage2ModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.museImage2.exactSize',
      labelParams: {
        multiple: MUSE_IMAGE_2_SIZE_MULTIPLE,
        minPixels: MUSE_IMAGE_2_MIN_PIXELS,
        maxPixels: MUSE_IMAGE_2_MAX_PIXELS,
      },
    },
    {
      labelKey: 'modelLimitation.museImage2.references',
      labelParams: { maxImages: MUSE_IMAGE_2_REF_IMAGES_MAX },
    },
    {
      labelKey: 'modelLimitation.museImage2.numImages',
      labelParams: {
        min: MUSE_IMAGE_2_NUM_IMAGES_MIN,
        max: MUSE_IMAGE_2_NUM_IMAGES_MAX,
        usd: MUSE_IMAGE_2_USD_PER_IMAGE,
      },
    },
  ]
}

export const MUSE_IMAGE_2_FEATURE: GenerationFeatureConfig<
  typeof MuseImage2GenerationInputSchema,
  'muse-image-2'
> = {
  featureId: 'muse-image-2',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'muse-image-2',
  displayName: 'Muse Image 2',
  description: 'nodeDesc.museImage2',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit.museImage2',
      referenceImages: 'handleDesc.referenceImages.museImage2',
    },
    output: 'handleDesc.outputImage.museImage2',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: MUSE_IMAGE_2_FAL_TEXT,
    imageToImage: MUSE_IMAGE_2_FAL_EDIT,
  },
  generationInputSchema: MuseImage2GenerationInputSchema,
  providerPayloadAdapter: 'muse-image-2',
  inputRestrictions: {
    prompt: { minLength: MUSE_IMAGE_2_PROMPT_MIN_LENGTH },
  },
  getModelLimitationItems: getMuseImage2ModelLimitationItems,
  getFalModelId(input) {
    return museImage2Editing(input) ? MUSE_IMAGE_2_FAL_EDIT : MUSE_IMAGE_2_FAL_TEXT
  },
  buildFalPayload(input) {
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      num_images: input.numImages ?? 1,
      output_format: input.outputFormat ?? MUSE_IMAGE_2_DEFAULT_OUTPUT_FORMAT,
      ...museImage2SizePayload(input),
    }
    if (!museImage2Editing(input)) return base
    return { ...base, referenceImageAssetIds: input.referenceImageAssetIds }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return museImage2CostInDollars(input)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.museImage2.perImage',
        price: MUSE_IMAGE_2_USD_PER_IMAGE,
      },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'referenceImageAssetIds',
      'numImages',
      'outputFormat',
      'aspectRatio',
      'imageSizePreset',
      'width',
      'height',
    ],
  },
}
