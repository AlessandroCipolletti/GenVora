import type { GenerationFeatureConfig } from '../types.js'
import { creditsFromUsd } from '../creditsMath.js'
import {
  getKlingMotionControlModelLimitationItems,
  KLING_MOTION_CONTROL_PROMPT_MAX_LENGTH,
  KLING_MOTION_CONTROL_PROMPT_MIN_LENGTH,
  KLING_MOTION_CONTROL_VIDEO_MAX_DURATION_SECONDS,
  KLING_MOTION_CONTROL_VIDEO_MIN_DURATION_SECONDS,
  KlingMotionControlBaseGenerationInputSchema,
} from './kling-motion-control-common.js'

const KLING_MOTION_V2_6_PRO_MODEL_ID =
  'fal-ai/kling-video/v2.6/pro/motion-control'
const KLING_MOTION_V2_6_PRO_RATE_PER_SECOND = 0.112

export const KLING_MOTION_V2_6_PRO_FEATURE: GenerationFeatureConfig<
  typeof KlingMotionControlBaseGenerationInputSchema,
  'kling-motion-v2-6-pro'
> = {
  featureId: 'kling-motion-v2-6-pro',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-motion-v2-6-pro',
  displayName: 'Kling 2.6 Pro Motion Control',
  description: 'nodeDesc.motionControlKlingV26Pro',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      image: 'handleDesc.imageInput',
      video: 'handleDesc.videoInput',
    },
    output: 'handleDesc.outputVideo.motionControl',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: KLING_MOTION_V2_6_PRO_MODEL_ID,
  },
  generationInputSchema: KlingMotionControlBaseGenerationInputSchema,
  inputRestrictions: {
    prompt: {
      minLength: KLING_MOTION_CONTROL_PROMPT_MIN_LENGTH,
      maxLength: KLING_MOTION_CONTROL_PROMPT_MAX_LENGTH,
    },
    image: {
      minWidth: 340,
      minHeight: 340,
      maxWidth: 3850,
      maxHeight: 3850,
      maxFileSizeBytes: 10 * 1024 * 1024,
    },
    video: {
      minDurationSeconds: KLING_MOTION_CONTROL_VIDEO_MIN_DURATION_SECONDS,
      maxDurationSeconds: KLING_MOTION_CONTROL_VIDEO_MAX_DURATION_SECONDS,
      maxDurationSecondsHandledBySplitting: true,
    },
  },
  getFalModelId() {
    return KLING_MOTION_V2_6_PRO_MODEL_ID
  },
  buildFalPayload(input) {
    return {
      prompt: input.prompt,
      imageAssetId: input.imageAssetId,
      videoAssetId: input.videoAssetId,
      keep_original_sound: true,
      character_orientation: 'video',
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const duration = input.videoDurationSeconds
    if (duration == null || duration <= 0) return 0
    return duration * KLING_MOTION_V2_6_PRO_RATE_PER_SECOND
  },
  getModelLimitationItems: getKlingMotionControlModelLimitationItems,
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.motionControl.klingV26Pro',
        price: KLING_MOTION_V2_6_PRO_RATE_PER_SECOND,
        labelParams: { unit: 'sec' },
      },
    ]
  },
}
