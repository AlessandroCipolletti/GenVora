import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'
import {
  NanoBananaProAspectRatioSchema,
  NanoBananaProAspectRatios,
} from './nano-banana-pro.js'

/** Fal edit: 1–3 reference images. @see https://fal.ai/models/fal-ai/qwen-image-2/edit/api */
export const QWEN_IMAGE_2_REF_IMAGES_MAX = 3

/** Edit prompt max (standard edit API). */
export const QWEN_IMAGE_2_EDIT_PROMPT_MAX_LENGTH = 800

/** negative_prompt max on T2I and edit. */
export const QWEN_IMAGE_2_NEGATIVE_PROMPT_MAX_LENGTH = 500

export const QWEN_IMAGE_2_REF_MIN_DIMENSION_PX = 384
export const QWEN_IMAGE_2_REF_MAX_DIMENSION_PX = 5000
export const QWEN_IMAGE_2_REF_MAX_FILE_BYTES = 10 * 1024 * 1024

/** Output pixel bounds (512²–2048² total). */
export const QWEN_IMAGE_2_MIN_TOTAL_PIXELS = 512 * 512
export const QWEN_IMAGE_2_MAX_TOTAL_PIXELS = 2048 * 2048

export const QWEN_IMAGE_2_T2I_MODEL = 'fal-ai/qwen-image-2/text-to-image'
export const QWEN_IMAGE_2_T2I_PRO_MODEL =
  'fal-ai/qwen-image-2/pro/text-to-image'
export const QWEN_IMAGE_2_EDIT_MODEL = 'fal-ai/qwen-image-2/edit'
export const QWEN_IMAGE_2_EDIT_PRO_MODEL = 'fal-ai/qwen-image-2/pro/edit'

export const QWEN_IMAGE_2_PRICE_STANDARD_USD = 0.035
export const QWEN_IMAGE_2_PRICE_PRO_USD = 0.075

/** Always sent to Fal; not user-configurable. */
export const QWEN_IMAGE_2_OUTPUT_FORMAT = 'png' as const

export const QwenImage2ParamsSchema = z.object({
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
  proMode: z.boolean().default(false),
})
export type QwenImage2Params = z.infer<typeof QwenImage2ParamsSchema>

export const QwenImage2GenerationInputSchema = z.object({
  prompt: z.string().min(1),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(QWEN_IMAGE_2_REF_IMAGES_MAX)
    .optional(),
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
  proMode: z.boolean().default(false),
})
export type QwenImage2GenerationInput = z.infer<
  typeof QwenImage2GenerationInputSchema
>

function qwenImage2PromptSchema(hasRef: boolean) {
  const maxLen = hasRef ? QWEN_IMAGE_2_EDIT_PROMPT_MAX_LENGTH : undefined
  if (maxLen != null) {
    return z.string().min(1).max(maxLen)
  }
  return z.string().min(1)
}

export const QWEN_IMAGE_2_FEATURE: GenerationFeatureConfig<
  typeof QwenImage2GenerationInputSchema,
  'qwen-image-2'
> = {
  featureId: 'qwen-image-2',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'qwen-image-2',
  displayName: 'Qwen Image 2',
  description: 'nodeDesc.qwenImage2',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit',
      referenceImages: 'handleDesc.referenceImages.qwenImage2',
    },
  },

  paramDefinitions: [
    {
      type: 'select',
      key: 'aspectRatio',
      label: 'paramLabel.aspectRatio',
      options: NanoBananaProAspectRatios,
    },
    {
      type: 'boolean',
      key: 'proMode',
      label: 'paramLabel.proMode',
      booleanPresentation: 'toggle-inline',
    },
  ] satisfies ParamDefinition[],

  falModels: {
    textToImage: QWEN_IMAGE_2_T2I_MODEL,
    imageToImage: QWEN_IMAGE_2_EDIT_MODEL,
  },

  generationInputSchema: QwenImage2GenerationInputSchema,
  providerPayloadAdapter: 'qwen-image-2-payload',

  inputRestrictions: {
    prompt: { minLength: 1 },
    referenceImages: {
      minWidth: QWEN_IMAGE_2_REF_MIN_DIMENSION_PX,
      minHeight: QWEN_IMAGE_2_REF_MIN_DIMENSION_PX,
      maxWidth: QWEN_IMAGE_2_REF_MAX_DIMENSION_PX,
      maxHeight: QWEN_IMAGE_2_REF_MAX_DIMENSION_PX,
      maxFileSizeBytes: QWEN_IMAGE_2_REF_MAX_FILE_BYTES,
    },
  },

  getFalModelId(input) {
    const hasRef =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    const pro = input.proMode === true
    if (hasRef) {
      return pro ? QWEN_IMAGE_2_EDIT_PRO_MODEL : QWEN_IMAGE_2_EDIT_MODEL
    }
    return pro ? QWEN_IMAGE_2_T2I_PRO_MODEL : QWEN_IMAGE_2_T2I_MODEL
  },

  buildFalPayload(input) {
    const hasRef = Boolean(
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0,
    )
    qwenImage2PromptSchema(hasRef).parse(input.prompt)

    return {
      prompt: input.prompt,
      negative_prompt: '',
      enable_prompt_expansion: true,
      enable_safety_checker: true,
      num_images: 1,
      output_format: QWEN_IMAGE_2_OUTPUT_FORMAT,
      aspectRatio: input.aspectRatio ?? '9:16',
      ...(hasRef && {
        referenceImageAssetIds: input.referenceImageAssetIds,
      }),
    }
  },

  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },

  costInDollars(input) {
    return input.proMode
      ? QWEN_IMAGE_2_PRICE_PRO_USD
      : QWEN_IMAGE_2_PRICE_STANDARD_USD
  },

  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.qwenImage2.standard',
        price: QWEN_IMAGE_2_PRICE_STANDARD_USD,
      },
      {
        labelKey: 'priceBreakdown.qwenImage2.pro',
        price: QWEN_IMAGE_2_PRICE_PRO_USD,
      },
    ]
  },
}
