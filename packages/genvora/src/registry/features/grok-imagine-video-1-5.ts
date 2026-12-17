import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'

export const GROK_IMAGINE_VIDEO_15_PROMPT_MAX_LENGTH = 4096
export const GROK_IMAGINE_VIDEO_15_DEFAULT_DURATION = '10' as const
export const GROK_IMAGINE_VIDEO_15_DEFAULT_RESOLUTION = '720p' as const
export const GROK_IMAGINE_VIDEO_15_DEFAULT_ASPECT_RATIO = '9:16' as const
export const GROK_IMAGINE_VIDEO_15_FAL_MODEL_TEXT_TO_VIDEO =
  'xai/grok-imagine-video/v1.5/text-to-video'
export const GROK_IMAGINE_VIDEO_15_FAL_MODEL_IMAGE_TO_VIDEO =
  'xai/grok-imagine-video/v1.5/image-to-video'

export const GrokImagineVideo15Resolutions = ['480p', '720p', '1080p'] as const
export const GrokImagineVideo15ResolutionSchema = z.enum(
  GrokImagineVideo15Resolutions,
)
export type GrokImagineVideo15Resolution = z.infer<
  typeof GrokImagineVideo15ResolutionSchema
>

/** Fal text-to-video aspect ratios. Image-to-video follows the start frame. */
export const GrokImagineVideo15AspectRatios = [
  '16:9',
  '4:3',
  '3:2',
  '1:1',
  '2:3',
  '3:4',
  '9:16',
  '21:9',
  '5:2',
] as const
export const GrokImagineVideo15AspectRatioSchema = z.enum(
  GrokImagineVideo15AspectRatios,
)
export type GrokImagineVideo15AspectRatio = z.infer<
  typeof GrokImagineVideo15AspectRatioSchema
>

export const GrokImagineVideo15Durations = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
  '13',
  '14',
  '15',
] as const
export const GrokImagineVideo15DurationSchema = z.enum(
  GrokImagineVideo15Durations,
)

const USD_PER_SECOND: Record<GrokImagineVideo15Resolution, number> = {
  '480p': 0.08,
  '720p': 0.14,
  '1080p': 0.25,
}

export const GrokImagineVideo15ParamsSchema = z.object({
  resolution: GrokImagineVideo15ResolutionSchema.default(
    GROK_IMAGINE_VIDEO_15_DEFAULT_RESOLUTION,
  ),
  aspectRatio: GrokImagineVideo15AspectRatioSchema.default(
    GROK_IMAGINE_VIDEO_15_DEFAULT_ASPECT_RATIO,
  ),
  duration: GrokImagineVideo15DurationSchema.default(
    GROK_IMAGINE_VIDEO_15_DEFAULT_DURATION,
  ),
})
export type GrokImagineVideo15Params = z.infer<
  typeof GrokImagineVideo15ParamsSchema
>

export const GrokImagineVideo15GenerationInputSchema = z.object({
  prompt: z.string().min(1).max(GROK_IMAGINE_VIDEO_15_PROMPT_MAX_LENGTH),
  firstFrameAssetId: z.string().uuid().optional(),
  resolution: GrokImagineVideo15ResolutionSchema.default(
    GROK_IMAGINE_VIDEO_15_DEFAULT_RESOLUTION,
  ),
  aspectRatio: GrokImagineVideo15AspectRatioSchema.default(
    GROK_IMAGINE_VIDEO_15_DEFAULT_ASPECT_RATIO,
  ),
  duration: GrokImagineVideo15DurationSchema.default(
    GROK_IMAGINE_VIDEO_15_DEFAULT_DURATION,
  ),
})
export type GrokImagineVideo15GenerationInput = z.infer<
  typeof GrokImagineVideo15GenerationInputSchema
>

const RESOLUTION_PARAM: ParamDefinition = {
  type: 'select',
  key: 'resolution',
  label: 'paramLabel.resolution',
  options: GrokImagineVideo15Resolutions,
}
const ASPECT_PARAM: ParamDefinition = {
  type: 'select',
  key: 'aspectRatio',
  label: 'paramLabel.aspectRatio',
  options: GrokImagineVideo15AspectRatios,
}
const ASPECT_LOCKED: ParamDefinition = {
  type: 'select',
  key: 'aspectRatio',
  label: 'paramLabel.aspectRatioAutomatic',
  options: ['auto'],
  disabled: true,
}
const DURATION_PARAM: ParamDefinition = {
  type: 'select',
  key: 'duration',
  label: 'paramLabel.duration',
  options: GrokImagineVideo15Durations,
}

function durationSeconds(input: { duration?: string }): number {
  const parsed = Number.parseInt(
    String(input.duration ?? GROK_IMAGINE_VIDEO_15_DEFAULT_DURATION),
    10,
  )
  return parsed >= 1 && parsed <= 15 ? parsed : 10
}

function resolutionOf(input: {
  resolution?: string
}): GrokImagineVideo15Resolution {
  return GrokImagineVideo15Resolutions.includes(
    input.resolution as GrokImagineVideo15Resolution,
  )
    ? (input.resolution as GrokImagineVideo15Resolution)
    : GROK_IMAGINE_VIDEO_15_DEFAULT_RESOLUTION
}

function aspectRatioOf(input: {
  aspectRatio?: string
}): GrokImagineVideo15AspectRatio {
  return GrokImagineVideo15AspectRatios.includes(
    input.aspectRatio as GrokImagineVideo15AspectRatio,
  )
    ? (input.aspectRatio as GrokImagineVideo15AspectRatio)
    : GROK_IMAGINE_VIDEO_15_DEFAULT_ASPECT_RATIO
}

function hasStartFrame(input: { firstFrameAssetId?: string }): boolean {
  return Boolean(input.firstFrameAssetId)
}

export const GROK_IMAGINE_VIDEO_15_FEATURE: GenerationFeatureConfig<
  typeof GrokImagineVideo15GenerationInputSchema,
  'grok-imagine-video-1-5'
> = {
  featureId: 'grok-imagine-video-1-5',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'grok-imagine-video-1-5',
  displayName: 'Grok Imagine 1.5',
  description: 'nodeDesc.grokImagineVideo15',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      firstFrame: 'handleDesc.firstFrame.grokImagineVideo15',
    },
    output: 'handleDesc.outputVideo.grokImagineVideo15',
  },
  paramDefinitions: [RESOLUTION_PARAM, ASPECT_PARAM, DURATION_PARAM],
  getParamDefinitions(context) {
    const input = context.input as GrokImagineVideo15GenerationInput | undefined
    const lockAspect =
      context.firstFrameHandleConnected === true ||
      (input ? hasStartFrame(input) : false)
    return [
      RESOLUTION_PARAM,
      lockAspect ? ASPECT_LOCKED : ASPECT_PARAM,
      DURATION_PARAM,
    ]
  },
  falModels: {
    textToImage: GROK_IMAGINE_VIDEO_15_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: GROK_IMAGINE_VIDEO_15_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: GrokImagineVideo15GenerationInputSchema,
  providerPayloadAdapter: 'grok-imagine-video-1-5',
  inputRestrictions: {
    prompt: { maxLength: GROK_IMAGINE_VIDEO_15_PROMPT_MAX_LENGTH },
  },
  getFalModelId(input) {
    return hasStartFrame(input)
      ? GROK_IMAGINE_VIDEO_15_FAL_MODEL_IMAGE_TO_VIDEO
      : GROK_IMAGINE_VIDEO_15_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      duration: durationSeconds(input),
      resolution: resolutionOf(input),
    }
    if (hasStartFrame(input)) {
      return {
        ...base,
        firstFrameAssetId: input.firstFrameAssetId,
      }
    }
    return {
      ...base,
      aspect_ratio: aspectRatioOf(input),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return durationSeconds(input) * USD_PER_SECOND[resolutionOf(input)]
  },
  getPriceScenarios() {
    return GrokImagineVideo15Resolutions.map((resolution) => ({
      labelKey: 'priceBreakdown.grokImagineVideo15.perSecond',
      labelParams: { resolution },
      price: USD_PER_SECOND[resolution],
      priceIsPerSecondUsd: true,
    }))
  },
}
