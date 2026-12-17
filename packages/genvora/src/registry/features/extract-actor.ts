import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import { NanoBananaProAspectRatioSchema } from './nano-banana-pro.js'

/**
 * Seconds at which reference frames are sampled from the input video.
 * The handler skips timestamps beyond the source duration (e.g. 10s only when video ≥ 10s).
 */
export const EXTRACT_ACTOR_FRAME_SECONDS = [1, 2, 3, 4, 10] as const

/** Minimum input video duration (seconds) required for actor extraction. */
export const EXTRACT_ACTOR_MIN_VIDEO_DURATION_SECONDS = 4

export const ExtractActorResolutions = ['2K', '4K'] as const
export const ExtractActorResolutionSchema = z.enum(ExtractActorResolutions)
export type ExtractActorResolution = z.infer<
  typeof ExtractActorResolutionSchema
>

export const EXTRACT_ACTOR_DEFAULT_RESOLUTION = '2K' as const

/** Product credits charged per run by output resolution. */
export const EXTRACT_ACTOR_CREDITS_BY_RESOLUTION: Record<
  ExtractActorResolution,
  number
> = {
  '2K': 15,
  '4K': 20,
}

/** Provider cost for Nano Banana 2 /edit by resolution (excludes internal FFmpeg extraction). */
export const EXTRACT_ACTOR_PROVIDER_USD_BY_RESOLUTION: Record<
  ExtractActorResolution,
  number
> = {
  '2K': 0.12,
  '4K': 0.16,
}

export const EXTRACT_ACTOR_FAL_EDIT_MODEL = 'fal-ai/nano-banana-2/edit'

/**
 * Prompt passed to Nano Banana 2 /edit with the extracted reference frames.
 * Tuned for a clean actor reference plate from multi-frame video input.
 */
export const EXTRACT_ACTOR_GENERATION_PROMPT = `Create a single clean, high-resolution portrait photograph of the person shown across the provided reference frames. Preserve their exact physical appearance, facial features, skin tone, hair, and body proportions as faithfully as possible.

Requirements:
- Crystal-clear image with no motion blur, ghosting, smearing, or frame-compositing artifacts
- Eyes open, looking directly at the camera with a natural, relaxed gaze
- Natural, genuine smile (mouth may be slightly open or closed, but must look authentic, not forced)
- Nothing obstructing the face: no hands, objects, hair strands, microphones, or props in front of the face
- Maintain the person's physique, posture, and the general context and environment suggested by the reference frames
- If they are holding objects, keep hands and held items visible in the frame, but positioned away from the face so the face remains fully unobstructed
- Use all reference frames to understand identity, lighting, clothing, and setting, then synthesize one coherent polished still image suitable as a professional actor reference plate
- When reference frames show two or more distinct scenes stacked vertically (split-screen, collage, or top/bottom layout), treat each stacked region as its own scene and identify the person who recurs across multiple reference frames; build the portrait from that shared actor and ignore people who appear in only one scene or frame
- Enhance overall image quality, color richness, and tonal balance; prioritize the face with soft, flattering light and added clarity so skin looks clean and luminous
- Do not invent or exaggerate skin texture: no added wrinkles, creases, pores, or aging detail beyond what is already present in the reference frames
- Prioritize facial likeness and clarity above stylistic changes`

export const ExtractActorParamsSchema = z.object({
  resolution: ExtractActorResolutionSchema.default(
    EXTRACT_ACTOR_DEFAULT_RESOLUTION,
  ),
})
export type ExtractActorParams = z.infer<typeof ExtractActorParamsSchema>

export const ExtractActorGenerationInputSchema = ExtractActorParamsSchema.merge(
  z.object({
    videoAssetId: z.string().uuid(),
    /** Set by the backend after frame extraction; closest supported ratio to the source video. */
    aspectRatio: NanoBananaProAspectRatioSchema.optional(),
    /** Internal temp S3 paths for extracted frames; cleaned up after terminal success/failure. */
    tempFrameStoragePaths: z.array(z.string()).optional(),
  }),
)
export type ExtractActorGenerationInput = z.infer<
  typeof ExtractActorGenerationInputSchema
>

function resolveExtractActorResolution(
  input: Pick<ExtractActorGenerationInput, 'resolution'>,
): ExtractActorResolution {
  return input.resolution === '4K' ? '4K' : '2K'
}

export function buildExtractActorTempFramePath(
  assetId: string,
  frameIndex: number,
): string {
  return `temp-processing/${assetId}_extract_actor_frame_${frameIndex}.png`
}

export const EXTRACT_ACTOR_FEATURE: GenerationFeatureConfig<
  typeof ExtractActorGenerationInputSchema,
  'extract-actor'
> = {
  featureId: 'extract-actor',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'extract-actor',
  displayName: 'Extract Actor',
  description: 'nodeDesc.extractActor',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      video: 'handleDesc.videoInputExtractActor',
    },
    output: 'handleDesc.outputImage.extractActor',
  },
  paramDefinitions: [
    {
      type: 'select',
      key: 'resolution',
      label: 'paramLabel.resolution',
      options: ExtractActorResolutions,
    },
  ],
  falModels: {
    textToImage: EXTRACT_ACTOR_FAL_EDIT_MODEL,
    imageToImage: EXTRACT_ACTOR_FAL_EDIT_MODEL,
  },
  generationInputSchema: ExtractActorGenerationInputSchema,
  /**
   * Frame grab is extract-actor:from-video on the host, outside generation.
   * Fal submit uses tempFrameStoragePaths the host already attached.
   * Missing frames fail closed. This package does not grab frames.
   */
  framePrep: 'host-preprocess',
  inputRestrictions: {
    video: {
      minDurationSeconds: EXTRACT_ACTOR_MIN_VIDEO_DURATION_SECONDS,
    },
  },
  getFalModelId() {
    return EXTRACT_ACTOR_FAL_EDIT_MODEL
  },
  buildFalPayload(input) {
    return {
      prompt: EXTRACT_ACTOR_GENERATION_PROMPT,
      num_images: 1,
      aspect_ratio: input.aspectRatio ?? '9:16',
      resolution: resolveExtractActorResolution(input),
      output_format: 'png',
    }
  },
  costInCredits(input) {
    return EXTRACT_ACTOR_CREDITS_BY_RESOLUTION[
      resolveExtractActorResolution(input)
    ]
  },
  costInDollars(input) {
    return EXTRACT_ACTOR_PROVIDER_USD_BY_RESOLUTION[
      resolveExtractActorResolution(input)
    ]
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.extractActor.2k',
        price: EXTRACT_ACTOR_PROVIDER_USD_BY_RESOLUTION['2K'],
        displayCredits: EXTRACT_ACTOR_CREDITS_BY_RESOLUTION['2K'],
      },
      {
        labelKey: 'priceBreakdown.extractActor.4k',
        price: EXTRACT_ACTOR_PROVIDER_USD_BY_RESOLUTION['4K'],
        displayCredits: EXTRACT_ACTOR_CREDITS_BY_RESOLUTION['4K'],
      },
    ]
  },
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['videoAssetId', 'resolution'],
  },
}
