import { z } from 'zod'
import { creditsFromUsd, roundDollars } from '../creditsMath.js'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'

// ─── Reference images (edit mode) ───────────────────────────────────────────

/** Max reference images for Grok edit (Fal API: up to 3). */
export const GROK_IMAGINE_REF_IMAGES_MAX = 3

/** Standard Fal queue endpoints (default mode). */
export const GROK_IMAGINE_FAL_MODEL_TEXT_TO_IMAGE = 'xai/grok-imagine-image'
export const GROK_IMAGINE_FAL_MODEL_EDIT = 'xai/grok-imagine-image/edit'

/** Quality mode endpoints (higher cost, 2K-focused API). */
export const GROK_IMAGINE_QUALITY_FAL_MODEL_TEXT_TO_IMAGE =
  'xai/grok-imagine-image/quality/text-to-image'
export const GROK_IMAGINE_QUALITY_FAL_MODEL_EDIT =
  'xai/grok-imagine-image/quality/edit'

// ─── Aspect ratios (text-to-image only; edit inherits from input) ───────────

export const GrokImagineAspectRatios = [
  '9:16',
  '1:1',
  '16:9',
  '2:1',
  '20:9',
  '19.5:9',
  '4:3',
  '3:2',
  '2:3',
  '3:4',
  '9:19.5',
  '9:20',
  '1:2',
] as const
export const GrokImagineAspectRatioSchema = z.enum(GrokImagineAspectRatios)
export type GrokImagineAspectRatio = z.infer<
  typeof GrokImagineAspectRatioSchema
>

/** Fal `xai/grok-imagine-image` API: `1k` | `2k` (lowercase). */
export const GrokImagineResolutions = ['1k', '2k'] as const
export const GrokImagineResolutionSchema = z.enum(GrokImagineResolutions)
export type GrokImagineResolution = z.infer<typeof GrokImagineResolutionSchema>

const GrokImagineResolutionPreprocess = z.preprocess((val) => {
  if (typeof val !== 'string') return val
  const normalized = val.trim().toLowerCase()
  if (
    GrokImagineResolutions.includes(
      normalized as (typeof GrokImagineResolutions)[number],
    )
  ) {
    return normalized
  }
  return undefined
}, GrokImagineResolutionSchema.optional())

/** Fal `output_format` for Grok Imagine image. */
export const GrokImagineOutputFormats = ['jpeg', 'png', 'webp'] as const
export const GrokImagineOutputFormatSchema = z.enum(GrokImagineOutputFormats)
export type GrokImagineOutputFormat = z.infer<
  typeof GrokImagineOutputFormatSchema
>

// ─── Node params schema ─────────────────────────────────────────────────────

export const GrokImagineParamsSchema = z.object({
  /**
   * When true, uses Fal `xai/grok-imagine-image/quality/*` models instead of the
   * standard Grok Imagine endpoints.
   */
  qualityMode: z.boolean().default(false),
  /** Only used for text-to-image; edit mode inherits ratio from input image. */
  aspectRatio: GrokImagineAspectRatioSchema.default('9:16'),
})
export type GrokImagineParams = z.infer<typeof GrokImagineParamsSchema>

// ─── Generation input ──────────────────────────────────────────────────────

export const GrokImagineGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(8000),
  referenceImageAssetIds: z.array(z.string().uuid()).optional(),
  qualityMode: z.boolean().default(false),
  aspectRatio: GrokImagineAspectRatioSchema.default('9:16'),
  /** Text-to-image / edit; Fal API uses lowercase `1k` | `2k`. */
  resolution: GrokImagineResolutionPreprocess,
  outputFormat: GrokImagineOutputFormatSchema.optional(),
})
export type GrokImagineGenerationInput = z.infer<
  typeof GrokImagineGenerationInputSchema
>

// ─── Param definitions (static + dynamic) ───────────────────────────────────

const QUALITY_MODE_PARAM: ParamDefinition = {
  type: 'boolean',
  key: 'qualityMode',
  label: 'paramLabel.qualityMode',
  booleanPresentation: 'toggle-inline',
}

const ASPECT_RATIO_PARAM: ParamDefinition = {
  type: 'select',
  key: 'aspectRatio',
  label: 'paramLabel.aspectRatio',
  options: GrokImagineAspectRatios,
}

const TEXT_TO_IMAGE_PARAMS: ParamDefinition[] = [
  ASPECT_RATIO_PARAM,
  QUALITY_MODE_PARAM,
]

// ─── Feature configuration ──────────────────────────────────────────────────

export const GROK_IMAGINE_FEATURE: GenerationFeatureConfig<
  typeof GrokImagineGenerationInputSchema,
  'grok-imagine-image'
> = {
  featureId: 'grok-imagine-image',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'grok-imagine-image',
  displayName: 'Grok Imagine',
  description: 'nodeDesc.grokImagine',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt',
      referenceImages: 'handleDesc.referenceImages.grokImagine',
    },
  },

  paramDefinitions: TEXT_TO_IMAGE_PARAMS,

  getParamDefinitions(context) {
    // Fal `xai/grok-imagine-image/edit` has no aspect_ratio input; output follows
    // the reference image dimensions. Hide aspect when any reference path is active.
    const referenceActive =
      context.hasReferenceImages ||
      Boolean(context.referenceImagesHandleConnected)
    if (referenceActive) {
      return [QUALITY_MODE_PARAM]
    }
    return TEXT_TO_IMAGE_PARAMS
  },

  falModels: {
    textToImage: GROK_IMAGINE_FAL_MODEL_TEXT_TO_IMAGE,
    imageToImage: GROK_IMAGINE_FAL_MODEL_EDIT,
  },

  generationInputSchema: GrokImagineGenerationInputSchema,

  inputRestrictions: {
    prompt: { maxLength: 8000 },
  },

  getFalModelId(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    if (input.qualityMode) {
      return hasRefImages
        ? GROK_IMAGINE_QUALITY_FAL_MODEL_EDIT
        : GROK_IMAGINE_QUALITY_FAL_MODEL_TEXT_TO_IMAGE
    }
    return hasRefImages
      ? GROK_IMAGINE_FAL_MODEL_EDIT
      : GROK_IMAGINE_FAL_MODEL_TEXT_TO_IMAGE
  },

  buildFalPayload(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0

    // Always request maximum resolution and PNG; no user-facing controls.
    const resolution = '2k'
    const outputFormat = 'png'

    const base = {
      prompt: input.prompt,
      num_images: 1,
      resolution,
      output_format: outputFormat,
    }

    if (hasRefImages) {
      return {
        ...base,
        referenceImageAssetIds: input.referenceImageAssetIds,
      }
    }

    return {
      ...base,
      aspect_ratio: input.aspectRatio ?? '9:16',
    }
  },

  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },

  costInDollars(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    const refCount = Math.min(
      GROK_IMAGINE_REF_IMAGES_MAX,
      input.referenceImageAssetIds?.length ?? 0,
    )

    if (input.qualityMode) {
      if (hasRefImages) {
        // Fal: $0.07 per 2K output image + $0.01 per input image (max 3 inputs).
        return roundDollars(0.07 + 0.01 * refCount)
      }
      // Fal: $0.07 per 2K image (quality text-to-image).
      return 0.07
    }

    if (hasRefImages) {
      return 0.022
    }
    return 0.02
  },

  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.grokImagine.textToImage', price: 0.02 },
      { labelKey: 'priceBreakdown.grokImagine.withRefImages', price: 0.022 },
      {
        labelKey: 'priceBreakdown.grokImagine.textToImageQuality',
        price: 0.07,
      },
      {
        labelKey: 'priceBreakdown.grokImagine.withRefImagesQuality',
        price: 0.07,
        omitCreditsSuffix: true,
      },
    ]
  },
}
