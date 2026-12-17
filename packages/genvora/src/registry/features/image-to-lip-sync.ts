import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'

export const IMAGE_TO_LIP_SYNC_MODEL_OMNIHUMAN = 'omnihuman-1-5' as const
export const IMAGE_TO_LIP_SYNC_MODEL_FABRIC = 'fabric-1-0' as const
/** Creatify Aurora ([fal-ai/creatify/aurora](https://fal.ai/models/fal-ai/creatify/aurora)): fixed 720p, same prompt as OmniHuman; billing per output second at 720p rate. */
export const IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA =
  'creatify-aurora' as const
/** Sync 3 ([fal-ai/sync-lipsync/v3/image-to-video](https://fal.ai/models/fal-ai/sync-lipsync/v3/image-to-video)): image + audio → talking video; billing per output second. */
export const IMAGE_TO_LIP_SYNC_MODEL_SYNC3 = 'sync-3' as const

export const ImageToLipSyncModelSchema = z.enum([
  IMAGE_TO_LIP_SYNC_MODEL_OMNIHUMAN,
  IMAGE_TO_LIP_SYNC_MODEL_FABRIC,
  IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA,
  IMAGE_TO_LIP_SYNC_MODEL_SYNC3,
])
export type ImageToLipSyncModel = z.infer<typeof ImageToLipSyncModelSchema>

export const IMAGE_TO_LIP_SYNC_DEFAULT_MODEL = IMAGE_TO_LIP_SYNC_MODEL_FABRIC

export const IMAGE_TO_LIP_SYNC_OMNIHUMAN_MODEL_ID =
  'fal-ai/bytedance/omnihuman/v1.5'
export const IMAGE_TO_LIP_SYNC_FABRIC_MODEL_ID = 'veed/fabric-1.0'
export const IMAGE_TO_LIP_SYNC_FABRIC_FAST_MODEL_ID = 'veed/fabric-1.0/fast'
export const IMAGE_TO_LIP_SYNC_AURORA_MODEL_ID = 'fal-ai/creatify/aurora'
export const IMAGE_TO_LIP_SYNC_SYNC3_MODEL_ID =
  'fal-ai/sync-lipsync/v3/image-to-video'

export const IMAGE_TO_LIP_SYNC_OMNIHUMAN_RESOLUTION = '1080p' as const
export const IMAGE_TO_LIP_SYNC_FABRIC_RESOLUTION = '720p' as const
/** Aurora: 720p only (fixed; provider also supports 480p — we do not expose it). */
export const IMAGE_TO_LIP_SYNC_AURORA_RESOLUTION = '720p' as const
/** Fal OpenAPI defaults for Creatify Aurora (`guidance_scale` / `audio_guidance_scale`). */
export const IMAGE_TO_LIP_SYNC_AURORA_GUIDANCE_SCALE = 1
export const IMAGE_TO_LIP_SYNC_AURORA_AUDIO_GUIDANCE_SCALE = 2
/**
 * Provider-side hard limit on audio duration per request (seconds).
 * Used to gate the long-audio split path and to size each chunk.
 */
export const IMAGE_TO_LIP_SYNC_OMNIHUMAN_AUDIO_MAX_SECONDS = 30
/** Fabric accepts up to 45 s of audio per request. */
export const IMAGE_TO_LIP_SYNC_FABRIC_AUDIO_MAX_SECONDS = 45
/** Creatify Aurora: treat as 30 s (conservative; exact limit unconfirmed). */
export const IMAGE_TO_LIP_SYNC_AURORA_AUDIO_MAX_SECONDS = 30
/**
 * Sync 3: Sync.so API rejects audio longer than 300 s (`generation_audio_length_exceeded`).
 * @see https://sync.so/docs/developer-guides/error-handling
 */
export const IMAGE_TO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS = 300

/**
 * OmniHuman 1.5 rejects `image_url` inputs over 5 MiB (Fal `file_too_large`, ctx.max_size 5242880).
 * Applied when resolving the person image for OmniHuman and Creatify Aurora lip-sync models.
 */
export const IMAGE_TO_LIP_SYNC_OMNIHUMAN_IMAGE_MAX_FILE_SIZE_BYTES =
  5 * 1024 * 1024

/** Safety margin subtracted from the provider limit to leave room for the silence tail and encoding variance. */
const AUDIO_CHUNK_SAFETY_MARGIN_SECONDS = 2

/** Maximum content length (seconds) for a single audio chunk submitted to each model. */
export const IMAGE_TO_LIP_SYNC_OMNIHUMAN_CHUNK_MAX_SECONDS =
  IMAGE_TO_LIP_SYNC_OMNIHUMAN_AUDIO_MAX_SECONDS -
  AUDIO_CHUNK_SAFETY_MARGIN_SECONDS
export const IMAGE_TO_LIP_SYNC_FABRIC_CHUNK_MAX_SECONDS =
  IMAGE_TO_LIP_SYNC_FABRIC_AUDIO_MAX_SECONDS - AUDIO_CHUNK_SAFETY_MARGIN_SECONDS
export const IMAGE_TO_LIP_SYNC_AURORA_CHUNK_MAX_SECONDS =
  IMAGE_TO_LIP_SYNC_AURORA_AUDIO_MAX_SECONDS - AUDIO_CHUNK_SAFETY_MARGIN_SECONDS
export const IMAGE_TO_LIP_SYNC_SYNC3_CHUNK_MAX_SECONDS =
  IMAGE_TO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS - AUDIO_CHUNK_SAFETY_MARGIN_SECONDS

/** Fal playground rate for Sync 3 image-to-video ($/output second). */
export const IMAGE_TO_LIP_SYNC_SYNC3_USD_PER_SECOND = 0.1333

export const IMAGE_TO_LIP_SYNC_OMNIHUMAN_PROMPT =
  'Prioritize excellent lip sync and natural, photorealistic facial performance for the person in the source image. Preserve identity, skin texture, and subtle facial micro-expressions while matching mouth movements tightly to speech. The actor must face the camera and look toward the lens for the entire duration of the video. Keep the shot completely static: do not move the camera, change the point of view, alter the field of view, or use any zoom in or out at any time. The person should move in a lifelike way: allow gentle head-and-upper-body motion and natural, conversational arm gestures—subtle and believable, not stiff and not exaggerated or theatrical.'

export const ImageToLipSyncParamsSchema = z.object({
  model: ImageToLipSyncModelSchema.default(IMAGE_TO_LIP_SYNC_DEFAULT_MODEL),
  fast: z.boolean().default(false),
  /**
   * When true, price breakdown lists only scenarios for the selected model (quick-add / pinned).
   * When absent or false, the generic node shows all models (grouped in node settings).
   */
  singleModelPriceBreakdown: z.boolean().optional(),
})
export type ImageToLipSyncParams = z.infer<typeof ImageToLipSyncParamsSchema>

export const ImageToLipSyncGenerationInputSchema = z.object({
  imageAssetId: z.string().uuid(),
  audioAssetId: z.string().uuid(),
  model: ImageToLipSyncModelSchema.default(IMAGE_TO_LIP_SYNC_DEFAULT_MODEL),
  fast: z.boolean().default(false),
  /**
   * Audio duration in seconds from asset metadata.
   * Output duration is expected to follow input audio duration.
   */
  audioDurationSeconds: z.number().positive().optional(),
})
export type ImageToLipSyncGenerationInput = z.infer<
  typeof ImageToLipSyncGenerationInputSchema
>

const BASE_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'model',
    label: 'paramLabel.model',
    options: [
      IMAGE_TO_LIP_SYNC_MODEL_FABRIC,
      IMAGE_TO_LIP_SYNC_MODEL_OMNIHUMAN,
      IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA,
      IMAGE_TO_LIP_SYNC_MODEL_SYNC3,
    ],
  },
]

const FABRIC_FAST_PARAM: ParamDefinition = {
  type: 'boolean',
  key: 'fast',
  label: 'paramLabel.fast',
}

/**
 * Image to Lip Sync: OmniHuman 1.5, Fabric (optional fast), Creatify Aurora (720p fixed), Sync 3.
 * Long audio uses the same `image-to-lipsync:prepare-chunks` path for every model.
 */
export const IMAGE_TO_LIP_SYNC_FEATURE: GenerationFeatureConfig<
  typeof ImageToLipSyncGenerationInputSchema,
  'image-to-lip-sync'
> = {
  featureId: 'image-to-lip-sync',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'image-to-lip-sync',
  displayName: 'Image to Lip Sync',
  description: 'nodeDesc.imageToLipSync',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      image: 'handleDesc.imageInputImageToLipSync',
      audio: 'handleDesc.audioInputImageToLipSync',
    },
    output: 'handleDesc.outputVideo.imageToLipSync',
  },
  paramDefinitions: BASE_PARAMS,
  getParamDefinitions(context) {
    const model = context.params?.model
    if (model === IMAGE_TO_LIP_SYNC_MODEL_FABRIC) {
      return [...BASE_PARAMS, FABRIC_FAST_PARAM]
    }
    return BASE_PARAMS
  },
  falModels: {
    textToImage: IMAGE_TO_LIP_SYNC_OMNIHUMAN_MODEL_ID,
    imageToImage: IMAGE_TO_LIP_SYNC_FABRIC_MODEL_ID,
  },
  generationInputSchema: ImageToLipSyncGenerationInputSchema,
  inputRestrictions: {},
  resolveInputRestrictions(input: ImageToLipSyncGenerationInput) {
    if (
      input.model === IMAGE_TO_LIP_SYNC_MODEL_OMNIHUMAN ||
      input.model === IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA
    ) {
      return {
        image: {
          maxFileSizeBytes:
            IMAGE_TO_LIP_SYNC_OMNIHUMAN_IMAGE_MAX_FILE_SIZE_BYTES,
        },
      }
    }
    if (input.model === IMAGE_TO_LIP_SYNC_MODEL_SYNC3) {
      return {
        audio: {
          maxDurationSeconds: IMAGE_TO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS,
        },
      }
    }
    return undefined
  },
  getFalModelId(input: ImageToLipSyncGenerationInput) {
    if (input.model === IMAGE_TO_LIP_SYNC_MODEL_FABRIC) {
      return input.fast
        ? IMAGE_TO_LIP_SYNC_FABRIC_FAST_MODEL_ID
        : IMAGE_TO_LIP_SYNC_FABRIC_MODEL_ID
    }
    if (input.model === IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA) {
      return IMAGE_TO_LIP_SYNC_AURORA_MODEL_ID
    }
    if (input.model === IMAGE_TO_LIP_SYNC_MODEL_SYNC3) {
      return IMAGE_TO_LIP_SYNC_SYNC3_MODEL_ID
    }
    return IMAGE_TO_LIP_SYNC_OMNIHUMAN_MODEL_ID
  },
  buildFalPayload(input: ImageToLipSyncGenerationInput) {
    if (input.model === IMAGE_TO_LIP_SYNC_MODEL_SYNC3) {
      return {
        imageAssetId: input.imageAssetId,
        audioAssetId: input.audioAssetId,
      }
    }
    if (input.model === IMAGE_TO_LIP_SYNC_MODEL_FABRIC) {
      return {
        imageAssetId: input.imageAssetId,
        audioAssetId: input.audioAssetId,
        resolution: IMAGE_TO_LIP_SYNC_FABRIC_RESOLUTION,
      }
    }
    if (input.model === IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA) {
      return {
        imageAssetId: input.imageAssetId,
        audioAssetId: input.audioAssetId,
        resolution: IMAGE_TO_LIP_SYNC_AURORA_RESOLUTION,
        prompt: IMAGE_TO_LIP_SYNC_OMNIHUMAN_PROMPT,
        guidance_scale: IMAGE_TO_LIP_SYNC_AURORA_GUIDANCE_SCALE,
        audio_guidance_scale: IMAGE_TO_LIP_SYNC_AURORA_AUDIO_GUIDANCE_SCALE,
      }
    }
    return {
      imageAssetId: input.imageAssetId,
      audioAssetId: input.audioAssetId,
      resolution: IMAGE_TO_LIP_SYNC_OMNIHUMAN_RESOLUTION,
      turbo_mode: false,
      prompt: IMAGE_TO_LIP_SYNC_OMNIHUMAN_PROMPT,
    }
  },
  costInCredits(input: ImageToLipSyncGenerationInput) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input: ImageToLipSyncGenerationInput) {
    const seconds = input.audioDurationSeconds
    if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) {
      return 0
    }
    if (input.model === IMAGE_TO_LIP_SYNC_MODEL_FABRIC) {
      const ratePerSecond = input.fast ? 0.2 : 0.15
      return seconds * ratePerSecond
    }
    if (input.model === IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA) {
      return seconds * 0.14
    }
    if (input.model === IMAGE_TO_LIP_SYNC_MODEL_SYNC3) {
      return seconds * IMAGE_TO_LIP_SYNC_SYNC3_USD_PER_SECOND
    }
    return seconds * 0.16
  },
  getPriceScenarios(context) {
    const all: Array<{
      labelKey: string
      price: number
      priceIsPerSecondUsd: boolean
      displayCredits: number
    }> = [
      {
        labelKey: 'priceBreakdown.imageToLipSync.omnihuman',
        price: 0.16,
        priceIsPerSecondUsd: true,
        displayCredits: 16,
      },
      {
        labelKey: 'priceBreakdown.imageToLipSync.fabricFastOff',
        price: 0.15,
        priceIsPerSecondUsd: true,
        displayCredits: 15,
      },
      {
        labelKey: 'priceBreakdown.imageToLipSync.fabricFastOn',
        price: 0.2,
        priceIsPerSecondUsd: true,
        displayCredits: 20,
      },
      {
        labelKey: 'priceBreakdown.imageToLipSync.creatifyAurora720',
        price: 0.14,
        priceIsPerSecondUsd: true,
        displayCredits: 14,
      },
      {
        labelKey: 'priceBreakdown.imageToLipSync.sync3',
        price: IMAGE_TO_LIP_SYNC_SYNC3_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
        displayCredits: 13,
      },
    ]
    const params = context?.params as
      | { singleModelPriceBreakdown?: boolean; model?: string }
      | undefined
    if (params?.singleModelPriceBreakdown === true) {
      const model = params.model ?? IMAGE_TO_LIP_SYNC_DEFAULT_MODEL
      if (model === IMAGE_TO_LIP_SYNC_MODEL_OMNIHUMAN) {
        return [all[0]!]
      }
      if (model === IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA) {
        return [all[3]!]
      }
      if (model === IMAGE_TO_LIP_SYNC_MODEL_FABRIC) {
        return [all[1]!, all[2]!]
      }
      if (model === IMAGE_TO_LIP_SYNC_MODEL_SYNC3) {
        return [all[4]!]
      }
    }
    return all
  },
  requiresPrompt: false,
}
