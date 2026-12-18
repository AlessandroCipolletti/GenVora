import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  FLUX_31_IMAGE_BOXES_MAX,
  FLUX_31_IMAGE_BOX_DESCRIPTION_MAX_LENGTH,
  FLUX_31_IMAGE_BOX_LABEL_MAX_LENGTH,
  FLUX_31_IMAGE_REFERENCE_RESTRICTIONS,
  FLUX_31_IMAGE_REF_DOWNSCALE_MEGAPIXELS,
  FLUX_31_IMAGE_REF_IMAGES_MAX,
  FLUX_31_IMAGE_REF_MIN_SIDE_PX,
  FLUX_31_IMAGE_SAFETY_TOLERANCE,
} from './flux-3-1-image-fal-limits.js'
import {
  Flux31ImageLayoutBoxesSchema,
  flux31ImageLayoutPayload,
  parseFlux31ImageLayoutBoxes,
} from './flux-3-1-image-layout.js'
import {
  FLUX_31_IMAGE_USD_PER_IMAGE,
  type Flux31ImageResolution,
  type Flux31ImageTier,
  flux31ImageUsd,
} from './flux-3-1-image-pricing.js'

export const FLUX_31_IMAGE_DEFAULT_RESOLUTION = '1k' as const
export const FLUX_31_IMAGE_DEFAULT_ASPECT_RATIO = 'auto' as const
export const FLUX_31_IMAGE_DEFAULT_TIER = 'quality' as const
export const FLUX_31_IMAGE_DEFAULT_OUTPUT_FORMAT = 'jpeg' as const

export const Flux31ImageResolutions = ['1k', '2k', '4k'] as const
export const Flux31ImageResolutionSchema = z.enum(Flux31ImageResolutions)
export const Flux31ImageAspectRatios = [
  'auto',
  '21:9',
  '2:1',
  '16:9',
  '3:2',
  '7:5',
  '4:3',
  '5:4',
  '1:1',
  '4:5',
  '3:4',
  '5:7',
  '2:3',
  '9:16',
  '1:2',
] as const
export const Flux31ImageAspectRatioSchema = z.enum(Flux31ImageAspectRatios)
export const Flux31ImageTiers = ['quality', 'fast'] as const
export const Flux31ImageTierSchema = z.enum(Flux31ImageTiers)
export const Flux31ImageOutputFormats = ['jpeg', 'png'] as const
export const Flux31ImageOutputFormatSchema = z.enum(Flux31ImageOutputFormats)

const AspectPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) return FLUX_31_IMAGE_DEFAULT_ASPECT_RATIO
  if (typeof val === 'string' && Flux31ImageAspectRatios.includes(val as (typeof Flux31ImageAspectRatios)[number])) {
    return val
  }
  return FLUX_31_IMAGE_DEFAULT_ASPECT_RATIO
}, Flux31ImageAspectRatioSchema.default(FLUX_31_IMAGE_DEFAULT_ASPECT_RATIO))

const BoxesPreprocess = z.preprocess(
  parseFlux31ImageLayoutBoxes,
  Flux31ImageLayoutBoxesSchema.optional(),
)

export const Flux31ImageGenerationInputSchema = z
  .object({
    prompt: z.string().min(1),
    referenceImageAssetIds: z.array(z.string().uuid()).max(FLUX_31_IMAGE_REF_IMAGES_MAX).optional(),
    aspectRatio: AspectPreprocess,
    resolution: Flux31ImageResolutionSchema.default(FLUX_31_IMAGE_DEFAULT_RESOLUTION),
    tier: Flux31ImageTierSchema.default(FLUX_31_IMAGE_DEFAULT_TIER),
    outputFormat: Flux31ImageOutputFormatSchema.default(FLUX_31_IMAGE_DEFAULT_OUTPUT_FORMAT),
    enablePromptExpansion: z.boolean().default(false),
    boundingBoxes: BoxesPreprocess,
  })
  .superRefine((data, ctx) => {
    const editing = (data.referenceImageAssetIds?.length ?? 0) > 0
    for (const [index, item] of (data.boundingBoxes ?? []).entries()) {
      if (!editing && !item.box) {
        ctx.addIssue({
          code: 'custom',
          path: ['boundingBoxes', index, 'box'],
          message: 'A text-to-image layout box needs a box',
        })
      }
      if (item.source_box && item.source_image_index == null) {
        ctx.addIssue({
          code: 'custom',
          path: ['boundingBoxes', index, 'source_image_index'],
          message: 'A source box needs the reference image it comes from',
        })
      }
      const refCount = data.referenceImageAssetIds?.length ?? 0
      if (item.source_image_index != null && item.source_image_index >= refCount) {
        ctx.addIssue({
          code: 'custom',
          path: ['boundingBoxes', index, 'source_image_index'],
          message: 'The source image index is outside the reference list',
        })
      }
    }
  })
export type Flux31ImageGenerationInput = z.infer<typeof Flux31ImageGenerationInputSchema>

export type Flux31ImageMode = 'text-to-image' | 'edit-image'

export function flux31ImageMode(input: { referenceImageAssetIds?: string[] }): Flux31ImageMode {
  return (input.referenceImageAssetIds?.length ?? 0) > 0 ? 'edit-image' : 'text-to-image'
}

export function flux31ImageModelId(tier: Flux31ImageTier, mode: Flux31ImageMode): string {
  const speed = tier === 'fast' ? '/fast' : ''
  return `blackforestlabs/flux-3.1${speed}/${mode}`
}

export function flux31ImageCostInDollars(input: { resolution?: string; tier?: string }): number {
  const tier: Flux31ImageTier = input.tier === 'fast' ? 'fast' : 'quality'
  const resolution = Flux31ImageResolutions.includes(input.resolution as Flux31ImageResolution)
    ? (input.resolution as Flux31ImageResolution)
    : FLUX_31_IMAGE_DEFAULT_RESOLUTION
  return flux31ImageUsd(tier, resolution)
}

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'tier',
    label: 'paramLabel.flux31ImageTier',
    options: Flux31ImageTiers,
    defaultOption: FLUX_31_IMAGE_DEFAULT_TIER,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Flux31ImageResolutions,
    defaultOption: FLUX_31_IMAGE_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Flux31ImageAspectRatios,
    defaultOption: FLUX_31_IMAGE_DEFAULT_ASPECT_RATIO,
    searchable: true,
  },
  {
    type: 'select',
    key: 'outputFormat',
    label: 'paramLabel.outputFormat',
    options: Flux31ImageOutputFormats,
    defaultOption: FLUX_31_IMAGE_DEFAULT_OUTPUT_FORMAT,
  },
  {
    type: 'boolean',
    key: 'enablePromptExpansion',
    label: 'paramLabel.flux31ImagePromptExpansion',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'string',
    key: 'boundingBoxes',
    label: 'paramLabel.flux31ImageBoundingBoxes',
    optional: true,
    hintKey: 'paramHint.flux31ImageBoundingBoxes',
  },
]

export function getFlux31ImageModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.flux31Image.references',
      labelParams: {
        maxImages: FLUX_31_IMAGE_REF_IMAGES_MAX,
        minSide: FLUX_31_IMAGE_REF_MIN_SIDE_PX,
        downscaleMegapixels: FLUX_31_IMAGE_REF_DOWNSCALE_MEGAPIXELS,
      },
    },
    {
      labelKey: 'modelLimitation.flux31Image.layout',
      labelParams: {
        maxBoxes: FLUX_31_IMAGE_BOXES_MAX,
        descriptionMaxLength: FLUX_31_IMAGE_BOX_DESCRIPTION_MAX_LENGTH,
        labelMaxLength: FLUX_31_IMAGE_BOX_LABEL_MAX_LENGTH,
      },
    },
    { labelKey: 'modelLimitation.flux31Image.autoAspect' },
    {
      labelKey: 'modelLimitation.flux31Image.safetyFixed',
      labelParams: { tolerance: FLUX_31_IMAGE_SAFETY_TOLERANCE },
    },
  ]
}

export const FLUX_31_IMAGE_FEATURE: GenerationFeatureConfig<
  typeof Flux31ImageGenerationInputSchema,
  'flux-3-1-image'
> = {
  featureId: 'flux-3-1-image',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'flux-3-1-image',
  displayName: 'FLUX 3.1 Image',
  description: 'nodeDesc.flux31Image',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit.flux31Image',
      referenceImages: 'handleDesc.referenceImages.flux31Image',
    },
    output: 'handleDesc.outputImage.flux31Image',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: flux31ImageModelId('quality', 'text-to-image'),
    imageToImage: flux31ImageModelId('quality', 'edit-image'),
  },
  generationInputSchema: Flux31ImageGenerationInputSchema,
  providerPayloadAdapter: 'flux-3-1-image',
  inputRestrictions: {
    prompt: { minLength: 1 },
    referenceImages: FLUX_31_IMAGE_REFERENCE_RESTRICTIONS,
  },
  getModelLimitationItems: getFlux31ImageModelLimitationItems,
  getFalModelId(input) {
    const tier: Flux31ImageTier = input.tier === 'fast' ? 'fast' : 'quality'
    return flux31ImageModelId(tier, flux31ImageMode(input))
  },
  buildFalPayload(input) {
    const editing = flux31ImageMode(input) === 'edit-image'
    const boxes = flux31ImageLayoutPayload(input.boundingBoxes, editing)
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      resolution: input.resolution ?? FLUX_31_IMAGE_DEFAULT_RESOLUTION,
      aspect_ratio: input.aspectRatio ?? FLUX_31_IMAGE_DEFAULT_ASPECT_RATIO,
      output_format: input.outputFormat ?? FLUX_31_IMAGE_DEFAULT_OUTPUT_FORMAT,
      enable_prompt_expansion: input.enablePromptExpansion === true,
      safety_tolerance: FLUX_31_IMAGE_SAFETY_TOLERANCE,
      ...(boxes ? { bounding_boxes: boxes } : {}),
    }
    if (!editing) return base
    return { ...base, referenceImageAssetIds: input.referenceImageAssetIds }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return flux31ImageCostInDollars(input)
  },
  getPriceScenarios() {
    const rows = []
    for (const tier of Flux31ImageTiers) {
      for (const resolution of Flux31ImageResolutions) {
        rows.push({
          labelKey: 'priceBreakdown.flux31Image.perImage',
          labelParams: { tier, resolution },
          price: FLUX_31_IMAGE_USD_PER_IMAGE[tier][resolution],
        })
      }
    }
    return rows
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'referenceImageAssetIds',
      'aspectRatio',
      'resolution',
      'tier',
      'outputFormat',
      'enablePromptExpansion',
      'boundingBoxes',
    ],
  },
}
