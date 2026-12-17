import { z } from 'zod'
import { roundDollars } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'
import {
  BRIA_VIDEO_MATTING_INPUT_RESTRICTIONS,
  BRIA_VIDEO_MATTING_MODEL,
  buildBriaVideoMattingFalPayload,
} from './bria-video-matting-shared.js'

/** Fixed background blur radius (pixels) for FFmpeg composite phase. */
export const BLUR_VIDEO_BACKGROUND_BLUR_PX = 10

export const BlurVideoBackgroundParamsSchema = z.object({})
export type BlurVideoBackgroundParams = z.infer<
  typeof BlurVideoBackgroundParamsSchema
>

export const BlurVideoBackgroundInputSchema = z.object({
  videoAssetId: z.string().uuid(),
  /** Video duration in seconds. Used for cost preview when asset metadata is available. */
  videoDurationSeconds: z.number().positive().optional(),
})
export type BlurVideoBackgroundInput = z.infer<
  typeof BlurVideoBackgroundInputSchema
>

/** Product: 2 credits per billable second. */
export const BLUR_VIDEO_BACKGROUND_CREDITS_PER_SECOND = 2

function billableInputSeconds(durationSeconds: number | undefined): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return 0
  }
  return Math.max(1, Math.ceil(durationSeconds))
}

export function getBlurVideoBackgroundCostInCredits(
  input: Pick<BlurVideoBackgroundInput, 'videoDurationSeconds'>,
): number {
  const seconds = billableInputSeconds(input.videoDurationSeconds)
  if (seconds === 0) return 0
  return seconds * BLUR_VIDEO_BACKGROUND_CREDITS_PER_SECOND
}

/** Internal accounting: 100 credits = $1. */
export function getBlurVideoBackgroundCostInDollars(
  input: Pick<BlurVideoBackgroundInput, 'videoDurationSeconds'>,
): number {
  const credits = getBlurVideoBackgroundCostInCredits(input)
  if (credits <= 0) return 0
  return roundDollars(credits / 100)
}

export const BLUR_VIDEO_BACKGROUND_FEATURE: GenerationFeatureConfig<
  typeof BlurVideoBackgroundInputSchema,
  'blur-video-background'
> = {
  featureId: 'blur-video-background',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'blur-video-background',
  displayName: 'Blur Video Background',
  description: 'nodeDesc.blurVideoBackground',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      video: 'handleDesc.videoInput',
    },
    output: 'handleDesc.outputVideo.blurVideoBackground',
  },
  paramDefinitions: [],
  getParamDefinitions() {
    return []
  },
  falModels: {
    textToImage: BRIA_VIDEO_MATTING_MODEL,
    imageToImage: BRIA_VIDEO_MATTING_MODEL,
  },
  generationInputSchema: BlurVideoBackgroundInputSchema,
  inputRestrictions: {
    video: BRIA_VIDEO_MATTING_INPUT_RESTRICTIONS,
  },
  getFalModelId() {
    return BRIA_VIDEO_MATTING_MODEL
  },
  buildFalPayload(input) {
    return buildBriaVideoMattingFalPayload(input.videoAssetId)
  },
  costInCredits(input) {
    return getBlurVideoBackgroundCostInCredits(input)
  },
  costInDollars(input) {
    return getBlurVideoBackgroundCostInDollars(input)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.blurVideoBackground.perSecond',
        price: 0.02,
        omitCreditsSuffix: true,
      },
    ]
  },
  requiresPrompt: false,
  /**
   * Split merge uses alpha-only WebM concat (no audio track). Restore from the
   * source input video after concatenation before FFmpeg blur composite.
   */
  requiresAudioRestoration() {
    return true
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['videoAssetId'],
  },
}
