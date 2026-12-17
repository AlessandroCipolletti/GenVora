import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'
import {
  getKlingMotionControlModelLimitationItems,
  KLING_MOTION_CONTROL_DEFAULT_MODEL,
  KLING_MOTION_CONTROL_PROMPT_MAX_LENGTH,
  KLING_MOTION_CONTROL_PROMPT_MIN_LENGTH,
  KLING_MOTION_CONTROL_VIDEO_MAX_DURATION_SECONDS,
  KLING_MOTION_CONTROL_VIDEO_MIN_DURATION_SECONDS,
  KlingMotionControlBaseGenerationInputSchema,
  KlingMotionControlParamsSchema,
} from './kling-motion-control-common.js'

const RATE_PER_SECOND_BY_MODEL: Record<string, number> = {
  ['kling-motion-v3-pro']: 0.168,
  ['kling-motion-v3']: 0.126,
  ['kling-motion-v2-6-pro']: 0.112,
  ['kling-motion-v2-6']: 0.07,
}

const FAL_MODEL_BY_NODE_TYPE: Record<string, string> = {
  ['kling-motion-v3-pro']:
    'fal-ai/kling-video/v3/pro/motion-control',
  ['kling-motion-v3']:
    'fal-ai/kling-video/v3/standard/motion-control',
  ['kling-motion-v2-6-pro']:
    'fal-ai/kling-video/v2.6/pro/motion-control',
  ['kling-motion-v2-6']:
    'fal-ai/kling-video/v2.6/standard/motion-control',
}

export const MotionControlGenerationInputSchema =
  KlingMotionControlBaseGenerationInputSchema.merge(
    KlingMotionControlParamsSchema,
  )
export type MotionControlGenerationInput = z.infer<
  typeof MotionControlGenerationInputSchema
>

export const MOTION_CONTROL_FEATURE: GenerationFeatureConfig<
  typeof MotionControlGenerationInputSchema,
  'motion-control'
> = {
  featureId: 'motion-control',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'motion-control',
  displayName: 'Motion Control',
  description: 'nodeDesc.motionControl',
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
    textToImage: FAL_MODEL_BY_NODE_TYPE[KLING_MOTION_CONTROL_DEFAULT_MODEL],
  },
  generationInputSchema: MotionControlGenerationInputSchema,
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
  getFalModelId(input) {
    return (
      FAL_MODEL_BY_NODE_TYPE[input.model] ??
      FAL_MODEL_BY_NODE_TYPE[KLING_MOTION_CONTROL_DEFAULT_MODEL]
    )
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
    const rate =
      RATE_PER_SECOND_BY_MODEL[input.model] ??
      RATE_PER_SECOND_BY_MODEL[KLING_MOTION_CONTROL_DEFAULT_MODEL]
    return duration * rate
  },
  getModelLimitationItems: getKlingMotionControlModelLimitationItems,
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.motionControl.klingV3Pro',
        price: RATE_PER_SECOND_BY_MODEL['kling-motion-v3-pro'],
        labelParams: { unit: 'sec' },
      },
      {
        labelKey: 'priceBreakdown.motionControl.klingV3',
        price: RATE_PER_SECOND_BY_MODEL['kling-motion-v3'],
        labelParams: { unit: 'sec' },
      },
      {
        labelKey: 'priceBreakdown.motionControl.klingV26Pro',
        price: RATE_PER_SECOND_BY_MODEL['kling-motion-v2-6-pro'],
        labelParams: { unit: 'sec' },
      },
      {
        labelKey: 'priceBreakdown.motionControl.klingV26',
        price: RATE_PER_SECOND_BY_MODEL['kling-motion-v2-6'],
        labelParams: { unit: 'sec' },
      },
    ]
  },
}
