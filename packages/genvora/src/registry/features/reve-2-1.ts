import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'

export const REVE_21_PROMPT_MAX_LENGTH = 4000
export const REVE_21_REF_IMAGES_MAX = 8
export const REVE_21_DEFAULT_ASPECT_RATIO = '9:16' as const
export const REVE_21_USD_PER_IMAGE = 0.25
export const REVE_21_FAL_MODEL_TEXT = 'reve/2.1/text-to-image'
export const REVE_21_FAL_MODEL_EDIT = 'reve/2.1/edit'
export const REVE_21_FAL_MODEL_REMIX = 'reve/2.1/remix'

export const Reve21AspectRatios = [
  '4:1',
  '3:1',
  '21:9',
  '2:1',
  '17:9',
  '16:9',
  '3:2',
  '4:3',
  '5:4',
  '1:1',
  '4:5',
  '3:4',
  '2:3',
  '9:16',
  '1:2',
  '1:3',
  '1:4',
] as const
export const Reve21AspectRatioSchema = z.enum(Reve21AspectRatios)
export type Reve21AspectRatio = z.infer<typeof Reve21AspectRatioSchema>

export const Reve21ParamsSchema = z.object({
  aspectRatio: Reve21AspectRatioSchema.default(REVE_21_DEFAULT_ASPECT_RATIO),
})
export type Reve21Params = z.infer<typeof Reve21ParamsSchema>

export const Reve21GenerationInputSchema = z.object({
  prompt: z.string().min(1).max(REVE_21_PROMPT_MAX_LENGTH),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(REVE_21_REF_IMAGES_MAX)
    .optional(),
  aspectRatio: Reve21AspectRatioSchema.default(REVE_21_DEFAULT_ASPECT_RATIO),
})
export type Reve21GenerationInput = z.infer<typeof Reve21GenerationInputSchema>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Reve21AspectRatios,
  },
]

function refCount(input: { referenceImageAssetIds?: string[] }): number {
  return input.referenceImageAssetIds?.length ?? 0
}

export const REVE_21_FEATURE: GenerationFeatureConfig<
  typeof Reve21GenerationInputSchema,
  'reve-2-1'
> = {
  featureId: 'reve-2-1',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'reve-2-1',
  displayName: 'Reve 2.1',
  description: 'nodeDesc.reve21',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt',
      referenceImages: 'handleDesc.referenceImages.reve21',
    },
    output: 'handleDesc.outputImage.reve21',
  },
  paramDefinitions: PARAMS,
  falModels: {
    textToImage: REVE_21_FAL_MODEL_TEXT,
    imageToImage: REVE_21_FAL_MODEL_EDIT,
  },
  generationInputSchema: Reve21GenerationInputSchema,
  providerPayloadAdapter: 'reve-2-1',
  inputRestrictions: {
    prompt: { maxLength: REVE_21_PROMPT_MAX_LENGTH },
  },
  getFalModelId(input) {
    const count = refCount(input)
    if (count >= 2) return REVE_21_FAL_MODEL_REMIX
    if (count === 1) return REVE_21_FAL_MODEL_EDIT
    return REVE_21_FAL_MODEL_TEXT
  },
  buildFalPayload(input) {
    return {
      prompt: input.prompt,
      aspect_ratio: input.aspectRatio ?? REVE_21_DEFAULT_ASPECT_RATIO,
      num_images: 1,
      referenceImageAssetIds: input.referenceImageAssetIds,
    }
  },
  costInCredits() {
    return creditsFromUsd(REVE_21_USD_PER_IMAGE)
  },
  costInDollars() {
    return REVE_21_USD_PER_IMAGE
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.reve21.perImage',
        price: REVE_21_USD_PER_IMAGE,
      },
    ]
  },
}
