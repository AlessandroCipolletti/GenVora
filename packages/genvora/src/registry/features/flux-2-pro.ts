import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import {
  computeFlux2ProCostUsd,
  computeImageSizeFromAspectRatio,
  computeMegapixelsRoundedUp,
  mapAspectRatioToFalImageSize,
} from '../falImageSize.js'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'

/**
 * Fal docs: up to 9 reference images on edit (9 MP total input).
 * @see https://fal.ai/models/fal-ai/flux-2-pro/edit
 */
export const FLUX_2_PRO_REF_IMAGES_MAX = 9

const T2I_MODEL = 'fal-ai/flux-2-pro'
const EDIT_MODEL = 'fal-ai/flux-2-pro/edit'

export const Flux2ProAspectRatiosTextToImage = [
  '9:16',
  '16:9',
  '1:1',
  '4:3',
  '3:4',
  '3:2',
  '2:3',
  '21:9',
] as const

export const Flux2ProAspectRatiosImageToImage = [
  ...Flux2ProAspectRatiosTextToImage,
  'auto',
] as const

export const Flux2ProAspectRatioSchema = z.enum(
  Flux2ProAspectRatiosImageToImage,
)
export type Flux2ProAspectRatio = z.infer<typeof Flux2ProAspectRatioSchema>

/** Always sent to Fal; not user-configurable. */
export const FLUX_2_PRO_OUTPUT_FORMAT = 'png' as const

export const Flux2ProParamsSchema = z.object({
  aspectRatio: Flux2ProAspectRatioSchema.default('9:16'),
})
export type Flux2ProParams = z.infer<typeof Flux2ProParamsSchema>

export const Flux2ProGenerationInputSchema = z.object({
  prompt: z.string().min(1),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(FLUX_2_PRO_REF_IMAGES_MAX)
    .optional(),
  aspectRatio: Flux2ProAspectRatioSchema.default('9:16'),
})
export type Flux2ProGenerationInput = z.infer<
  typeof Flux2ProGenerationInputSchema
>

function flux2ProOutputDimensions(aspectRatio: Flux2ProAspectRatio): {
  width: number
  height: number
} {
  if (aspectRatio === 'auto') {
    return { width: 1024, height: 1024 }
  }
  const size = mapAspectRatioToFalImageSize(aspectRatio, 1024)
  if (typeof size === 'string') {
    return computeImageSizeFromAspectRatio('16:9', 1024)
  }
  return size
}

export const FLUX_2_PRO_FEATURE: GenerationFeatureConfig<
  typeof Flux2ProGenerationInputSchema,
  'flux-2-pro'
> = {
  featureId: 'flux-2-pro',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'flux-2-pro',
  displayName: 'FLUX.2 Pro',
  description: 'nodeDesc.flux2Pro',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit',
      referenceImages: 'handleDesc.referenceImages.flux2Pro',
    },
  },

  getParamDefinitions({ hasReferenceImages }) {
    const aspectOptions = hasReferenceImages
      ? Flux2ProAspectRatiosImageToImage
      : Flux2ProAspectRatiosTextToImage
    return [
      {
        type: 'select',
        key: 'aspectRatio',
        label: 'paramLabel.aspectRatio',
        options: aspectOptions as unknown as readonly string[],
      },
    ] satisfies ParamDefinition[]
  },

  falModels: {
    textToImage: T2I_MODEL,
    imageToImage: EDIT_MODEL,
  },

  generationInputSchema: Flux2ProGenerationInputSchema,
  providerPayloadAdapter: 'flux-2-pro-image-size',

  inputRestrictions: {
    prompt: { minLength: 1 },
  },

  getFalModelId(input) {
    const hasRef =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRef ? EDIT_MODEL : T2I_MODEL
  },

  buildFalPayload(input) {
    const hasRef =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    const aspect = input.aspectRatio ?? '9:16'

    const base: Record<string, unknown> = {
      prompt: input.prompt,
      output_format: FLUX_2_PRO_OUTPUT_FORMAT,
      enable_safety_checker: true,
      safety_tolerance: '2',
    }

    if (!hasRef) {
      const aspectRatio = aspect === 'auto' ? '9:16' : aspect
      return { ...base, aspectRatio }
    }

    return {
      ...base,
      aspectRatio: aspect,
      referenceImageAssetIds: input.referenceImageAssetIds,
    }
  },

  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },

  costInDollars(input) {
    const aspect = input.aspectRatio ?? '9:16'
    const dims = flux2ProOutputDimensions(aspect)
    const refCount = input.referenceImageAssetIds?.length ?? 0
    const outputMp = computeMegapixelsRoundedUp(dims.width, dims.height)
    const inputMp = refCount > 0 ? refCount * outputMp : 0
    return computeFlux2ProCostUsd(dims.width, dims.height, inputMp)
  },

  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.flux2Pro.perMegapixel',
        price: 0.03,
      },
    ]
  },
}
