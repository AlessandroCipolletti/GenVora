import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'

export const KLING_O3_VIDEO_EDIT_FAL_MODEL_ID =
  'fal-ai/kling-video/o3/pro/video-to-video/edit'
export const KLING_O3_VIDEO_EDIT_PROMPT_MAX_LENGTH = 2500
export const KLING_O3_VIDEO_EDIT_REF_IMAGES_MAX = 4
export const KLING_O3_VIDEO_EDIT_MIN_SECONDS = 3
export const KLING_O3_VIDEO_EDIT_MAX_SECONDS = 15
export const KLING_O3_VIDEO_EDIT_MIN_DIMENSION_PX = 720
export const KLING_O3_VIDEO_EDIT_MAX_DIMENSION_PX = 3840
export const KLING_O3_VIDEO_EDIT_MAX_FILE_BYTES = 200 * 1024 * 1024
export const KLING_O3_VIDEO_EDIT_USD_PER_SECOND = 0.168

export const KlingO3VideoEditParamsSchema = z.object({})
export type KlingO3VideoEditParams = z.infer<
  typeof KlingO3VideoEditParamsSchema
>

export const KlingO3VideoEditGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(KLING_O3_VIDEO_EDIT_PROMPT_MAX_LENGTH),
  videoAssetId: z.string().uuid(),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(KLING_O3_VIDEO_EDIT_REF_IMAGES_MAX)
    .optional(),
  videoDurationSeconds: z.number().positive().optional(),
})
export type KlingO3VideoEditGenerationInput = z.infer<
  typeof KlingO3VideoEditGenerationInputSchema
>

function billableSeconds(durationSeconds: number | undefined): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return 1
  }
  return Math.max(1, Math.ceil(durationSeconds))
}

export const KLING_O3_VIDEO_EDIT_FEATURE: GenerationFeatureConfig<
  typeof KlingO3VideoEditGenerationInputSchema,
  'kling-o3-video-edit'
> = {
  featureId: 'kling-o3-video-edit',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-o3-video-edit',
  displayName: 'Kling O3',
  description: 'nodeDesc.klingO3VideoEdit',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      video: 'handleDesc.videoInputKlingO3VideoEdit',
      referenceImages: 'handleDesc.referenceImages.klingO3VideoEdit',
    },
    output: 'handleDesc.outputVideo.klingO3VideoEdit',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: KLING_O3_VIDEO_EDIT_FAL_MODEL_ID,
  },
  generationInputSchema: KlingO3VideoEditGenerationInputSchema,
  providerPayloadAdapter: 'kling-o3-video-edit',
  inputRestrictions: {
    prompt: { maxLength: KLING_O3_VIDEO_EDIT_PROMPT_MAX_LENGTH },
    video: {
      minDurationSeconds: KLING_O3_VIDEO_EDIT_MIN_SECONDS,
      maxDurationSeconds: KLING_O3_VIDEO_EDIT_MAX_SECONDS,
      maxFileSizeBytes: KLING_O3_VIDEO_EDIT_MAX_FILE_BYTES,
      minWidth: KLING_O3_VIDEO_EDIT_MIN_DIMENSION_PX,
      minHeight: KLING_O3_VIDEO_EDIT_MIN_DIMENSION_PX,
      maxInputLongestSidePixels: KLING_O3_VIDEO_EDIT_MAX_DIMENSION_PX,
    },
  },
  getFalModelId() {
    return KLING_O3_VIDEO_EDIT_FAL_MODEL_ID
  },
  buildFalPayload(input) {
    return {
      prompt: input.prompt,
      videoAssetId: input.videoAssetId,
      keep_audio: true,
      referenceImageAssetIds:
        input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
          ? input.referenceImageAssetIds
          : undefined,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return (
      billableSeconds(input.videoDurationSeconds) *
      KLING_O3_VIDEO_EDIT_USD_PER_SECOND
    )
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.klingO3VideoEdit.perSecond',
        price: KLING_O3_VIDEO_EDIT_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
    ]
  },
}
