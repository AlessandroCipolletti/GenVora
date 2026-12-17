import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'

/** HeyGen v3: fal-ai/heygen/v3/lipsync (speed / precision). */
export const VIDEO_LIP_SYNC_MODEL_HEYGEN = 'heygen-v3' as const
/** Sync 3 video-to-video ([fal-ai/sync-lipsync/v3](https://fal.ai/models/fal-ai/sync-lipsync/v3)). */
export const VIDEO_LIP_SYNC_MODEL_SYNC3 = 'sync-3' as const
/** VEED Lipsync v2 video-to-video ([veed/lipsync/v2](https://fal.ai/models/veed/lipsync/v2)). */
export const VIDEO_LIP_SYNC_MODEL_VEED_V2 = 'veed-v2' as const

export const VideoLipSyncModelSchema = z.enum([
  VIDEO_LIP_SYNC_MODEL_HEYGEN,
  VIDEO_LIP_SYNC_MODEL_SYNC3,
  VIDEO_LIP_SYNC_MODEL_VEED_V2,
])
export type VideoLipSyncModel = z.infer<typeof VideoLipSyncModelSchema>

export const VIDEO_LIP_SYNC_DEFAULT_MODEL = VIDEO_LIP_SYNC_MODEL_HEYGEN

/** Fast mode: fal-ai/heygen/v3/lipsync/speed ($0.05/s). */
export const HEYGEN_LIPSYNC_SPEED_MODEL = 'fal-ai/heygen/v3/lipsync/speed'
/** Precision mode: fal-ai/heygen/v3/lipsync/precision ($0.10/s). */
export const HEYGEN_LIPSYNC_PRECISION_MODEL =
  'fal-ai/heygen/v3/lipsync/precision'

export const VIDEO_LIP_SYNC_SYNC3_MODEL_ID = 'fal-ai/sync-lipsync/v3'
export const VIDEO_LIP_SYNC_VEED_V2_MODEL_ID = 'veed/lipsync/v2'

/**
 * VEED Lipsync v2 accepts up to 5 minutes of audio per request (VEED Lip Sync API).
 * @see https://www.veed.io/tools/lip-sync-api
 */
export const VIDEO_LIP_SYNC_VEED_V2_AUDIO_MAX_SECONDS = 300

/** Fal playground rate for VEED Lipsync v2 ($/output second). */
export const VIDEO_LIP_SYNC_VEED_V2_USD_PER_SECOND = 0.07

export const VideoLipSyncSyncModeSchema = z.enum([
  'cut_off',
  'loop',
  'bounce',
  'silence',
  'remap',
])
export type VideoLipSyncSyncMode = z.infer<typeof VideoLipSyncSyncModeSchema>

/**
 * Sync.so API rejects audio longer than 300 s for sync-lipsync/v3
 * (`generation_audio_length_exceeded`).
 */
export const VIDEO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS = 300

/**
 * Fal Sync 3 bills **$8 per minute of model processing time**, not per second of I/O media.
 * @see https://fal.ai/models/fal-ai/sync-lipsync/v3
 */
export const VIDEO_LIP_SYNC_SYNC3_FAL_USD_PER_PROCESSING_MINUTE = 8

/**
 * Empirical average: ~2.5 min of Fal processing per 1 min of input video (video lip sync).
 * Used to convert processing-time pricing into an estimate per input-video second.
 */
export const VIDEO_LIP_SYNC_SYNC3_PROCESSING_SECONDS_PER_VIDEO_SECOND = 2.5

/** Estimated internal USD per input-video second (processing rate × observed ratio). */
export const VIDEO_LIP_SYNC_SYNC3_USD_PER_SECOND =
  (VIDEO_LIP_SYNC_SYNC3_FAL_USD_PER_PROCESSING_MINUTE / 60) *
  VIDEO_LIP_SYNC_SYNC3_PROCESSING_SECONDS_PER_VIDEO_SECOND

export const VideoLipSyncParamsSchema = z.object({
  model: VideoLipSyncModelSchema.default(VIDEO_LIP_SYNC_DEFAULT_MODEL),
  fast: z.boolean().default(false),
  syncMode: VideoLipSyncSyncModeSchema.default('bounce'),
  /**
   * When true, price breakdown lists only scenarios for the selected model (quick-add / pinned).
   * When absent or false, the generic node shows all models (grouped in node settings).
   */
  singleModelPriceBreakdown: z.boolean().optional(),
})
export type VideoLipSyncParams = z.infer<typeof VideoLipSyncParamsSchema>

/** @deprecated Use {@link VideoLipSyncParamsSchema}. */
export const HeygenLipsyncParamsSchema = VideoLipSyncParamsSchema
/** @deprecated Use {@link VideoLipSyncParams}. */
export type HeygenLipsyncParams = VideoLipSyncParams

export const VideoLipSyncGenerationInputSchema = z.object({
  videoAssetId: z.string().uuid(),
  audioAssetId: z.string().uuid(),
  model: VideoLipSyncModelSchema.default(VIDEO_LIP_SYNC_DEFAULT_MODEL),
  fast: z.boolean().default(false),
  syncMode: VideoLipSyncSyncModeSchema.default('bounce'),
  /** Video duration in seconds. Used for billing when asset metadata is available. */
  videoDurationSeconds: z.number().positive().optional(),
  /** Audio duration in seconds when known from asset metadata (enriched server-side). */
  audioDurationSeconds: z.number().positive().optional(),
})
export type VideoLipSyncGenerationInput = z.infer<
  typeof VideoLipSyncGenerationInputSchema
>

/** @deprecated Use {@link VideoLipSyncGenerationInputSchema}. */
export const HeygenLipsyncGenerationInputSchema =
  VideoLipSyncGenerationInputSchema
/** @deprecated Use {@link VideoLipSyncGenerationInput}. */
export type HeygenLipsyncGenerationInput = VideoLipSyncGenerationInput

const BASE_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'model',
    label: 'paramLabel.model',
    options: [
      VIDEO_LIP_SYNC_MODEL_HEYGEN,
      VIDEO_LIP_SYNC_MODEL_SYNC3,
      VIDEO_LIP_SYNC_MODEL_VEED_V2,
    ],
  },
]

const HEYGEN_FAST_PARAM: ParamDefinition = {
  type: 'boolean',
  key: 'fast',
  label: 'paramLabel.fast',
}

const SYNC3_SYNC_MODE_PARAM: ParamDefinition = {
  type: 'select',
  key: 'syncMode',
  label: 'paramLabel.syncMode',
  options: ['cut_off', 'loop', 'bounce', 'silence', 'remap'],
}

/**
 * Video Lip Sync: HeyGen v3 (optional fast), Sync 3, and VEED Lipsync v2 video-to-video.
 * HeyGen trims mismatched video/audio via `lip-sync:normalize-media`; Sync 3 uses `syncMode`;
 * VEED v2 accepts video + audio only (no extra params).
 */
export const VIDEO_LIP_SYNC_FEATURE: GenerationFeatureConfig<
  typeof VideoLipSyncGenerationInputSchema,
  'lip-sync'
> = {
  featureId: 'lip-sync',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'lip-sync',
  displayName: 'Video Lip Sync',
  description: 'nodeDesc.lipSync',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      video: 'handleDesc.videoInputLipSync',
      audio: 'handleDesc.audioInputLipSync',
    },
    output: 'handleDesc.outputVideo.lipSync',
  },
  paramDefinitions: BASE_PARAMS,
  getParamDefinitions(context) {
    const model = context.params?.model
    if (model === VIDEO_LIP_SYNC_MODEL_SYNC3) {
      return [...BASE_PARAMS, SYNC3_SYNC_MODE_PARAM]
    }
    if (model === VIDEO_LIP_SYNC_MODEL_VEED_V2) {
      return BASE_PARAMS
    }
    if (model === VIDEO_LIP_SYNC_MODEL_HEYGEN) {
      return [...BASE_PARAMS, HEYGEN_FAST_PARAM]
    }
    return [...BASE_PARAMS, HEYGEN_FAST_PARAM]
  },
  falModels: {
    textToImage: HEYGEN_LIPSYNC_PRECISION_MODEL,
    imageToImage: HEYGEN_LIPSYNC_SPEED_MODEL,
  },
  generationInputSchema: VideoLipSyncGenerationInputSchema,
  inputRestrictions: {},
  resolveInputRestrictions(input: VideoLipSyncGenerationInput) {
    if (input.model === VIDEO_LIP_SYNC_MODEL_SYNC3) {
      return {
        audio: {
          maxDurationSeconds: VIDEO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS,
        },
      }
    }
    if (input.model === VIDEO_LIP_SYNC_MODEL_VEED_V2) {
      return {
        audio: {
          maxDurationSeconds: VIDEO_LIP_SYNC_VEED_V2_AUDIO_MAX_SECONDS,
        },
      }
    }
    return undefined
  },
  getFalModelId(input: VideoLipSyncGenerationInput) {
    if (input.model === VIDEO_LIP_SYNC_MODEL_SYNC3) {
      return VIDEO_LIP_SYNC_SYNC3_MODEL_ID
    }
    if (input.model === VIDEO_LIP_SYNC_MODEL_VEED_V2) {
      return VIDEO_LIP_SYNC_VEED_V2_MODEL_ID
    }
    return input.fast
      ? HEYGEN_LIPSYNC_SPEED_MODEL
      : HEYGEN_LIPSYNC_PRECISION_MODEL
  },
  buildFalPayload(input: VideoLipSyncGenerationInput) {
    if (input.model === VIDEO_LIP_SYNC_MODEL_SYNC3) {
      return {
        videoAssetId: input.videoAssetId,
        audioAssetId: input.audioAssetId,
        sync_mode: input.syncMode,
      }
    }
    return {
      videoAssetId: input.videoAssetId,
      audioAssetId: input.audioAssetId,
    }
  },
  costInCredits(input: VideoLipSyncGenerationInput) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input: VideoLipSyncGenerationInput) {
    if (input.model === VIDEO_LIP_SYNC_MODEL_SYNC3) {
      const duration = input.videoDurationSeconds ?? input.audioDurationSeconds
      if (duration == null || duration <= 0) return 0
      return duration * VIDEO_LIP_SYNC_SYNC3_USD_PER_SECOND
    }
    if (input.model === VIDEO_LIP_SYNC_MODEL_VEED_V2) {
      const duration = input.audioDurationSeconds ?? input.videoDurationSeconds
      if (duration == null || duration <= 0) return 0
      return duration * VIDEO_LIP_SYNC_VEED_V2_USD_PER_SECOND
    }
    const duration = input.videoDurationSeconds
    if (duration == null || duration <= 0) return 0
    const ratePerSecond = input.fast ? 0.05 : 0.1
    return duration * ratePerSecond
  },
  getPriceScenarios(context) {
    const all: Array<{
      labelKey: string
      price: number
      priceIsPerSecondUsd: boolean
      displayCredits: number
    }> = [
      {
        labelKey: 'priceBreakdown.lipSync.fastModeOff',
        price: 0.1,
        priceIsPerSecondUsd: true,
        displayCredits: 10,
      },
      {
        labelKey: 'priceBreakdown.lipSync.fastModeOn',
        price: 0.05,
        priceIsPerSecondUsd: true,
        displayCredits: 5,
      },
      {
        labelKey: 'priceBreakdown.lipSync.sync3',
        price: VIDEO_LIP_SYNC_SYNC3_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
        displayCredits: 33,
      },
      {
        labelKey: 'priceBreakdown.lipSync.veedV2',
        price: VIDEO_LIP_SYNC_VEED_V2_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
        displayCredits: 7,
      },
    ]
    const params = context?.params as
      | { singleModelPriceBreakdown?: boolean; model?: string }
      | undefined
    if (params?.singleModelPriceBreakdown === true) {
      const model = params.model ?? VIDEO_LIP_SYNC_DEFAULT_MODEL
      if (model === VIDEO_LIP_SYNC_MODEL_SYNC3) {
        return [all[2]!]
      }
      if (model === VIDEO_LIP_SYNC_MODEL_VEED_V2) {
        return [all[3]!]
      }
      return [all[0]!, all[1]!]
    }
    return all
  },
  requiresPrompt: false,
}

/** @deprecated Use {@link VIDEO_LIP_SYNC_FEATURE}. */
export const HEYGEN_LIPSYNC_FEATURE = VIDEO_LIP_SYNC_FEATURE
