import { z } from 'zod'
import type { GenerationFeatureConfig, ModelLimitationItem } from '../types.js'
import { roundDollars } from '../creditsMath.js'

const VIDEO_UNDERSTANDING_MODEL = 'fal-ai/video-understanding'

/** Fal video-understanding API input size limit (bytes). */
export const DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES = 15 * 1024 * 1024
/** Standard provider-fit cap for 1080p-class inputs (longest side). */
export const DESCRIBE_VIDEO_MAX_INPUT_LONGEST_SIDE_PX = 1920

export const DESCRIBE_VIDEO_MAX_INPUT_FILE_MB =
  DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES / (1024 * 1024)

export function getDescribeVideoModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.describeVideoMaxFile',
      labelParams: { maxMb: DESCRIBE_VIDEO_MAX_INPUT_FILE_MB },
    },
  ]
}

/** Fixed prompt; not editable in the workflow UI. */
export const DESCRIBE_VIDEO_FIXED_PROMPT = `
    What is happening in this video? no conversational text, just scene by scene description.
    If you see multiple scenes, describe each scene in detail in order, saying where each scene begins and ends, accurate to the tenth of a second.
    Tell me the aspect ratio as well, at the beginning.
    Tell me which scene has captions, but don't transcribe them.
    I want to know how all people in this video look like, and who talks when.
    Framing and scale: for each scene where a person or other main foreground subject is prominent, describe shot scale (e.g. close-up, medium, full body), roughly what fraction of the frame height they occupy, horizontal placement (left, center, right, or clearly offset), and headroom or negative space above them, so a reader could recreate a similar composition without enlarging the subject relative to the original.
    Layered shots (foreground vs background): whenever a segment clearly shows two visual layers at the same time (for example B-roll or gameplay filling the frame with a talking head, presenter, or cutout on top; picture-in-picture; a facecam or webcam overlay on main footage; graphics or lower-third that are not the same plane as the main action), cover each such segment separately. For each one, give start and end times (to the tenth of a second), then state explicitly whether a background layer is present and what it shows, and whether a foreground layer is present and what it shows (e.g. A-roll speaker vs B-roll behind). If only one continuous plane is visible for that span, say there is no separate foreground/background layering. For ordinary hard cuts between clips with no simultaneous overlay, describe them only in the scene list above; use this layered section only where true simultaneous layering exists, and repeat for every distinct time span where the layering pattern changes.
    Background motion over time: wherever you describe a background (including in layered shots), state clearly whether it behaves like continuous moving footage (camera move, parallax, walking subjects, vehicles, water, wind in foliage, particles, UI scrolling, etc.) versus a mostly static plate, still image, or held graphic. List observable motion across the segment, even if subtle; only call it effectively static if pixels truly do not change in meaningful ways. This helps downstream tools generate video rather than a single keyframe look when motion exists.
    If a person is present in more than one scene, try to detect it and label it as the same person of the other scene.
    If the people are presenting a product, try to detect it and describe it in great details.
    Max 5000 characters.
  `

export const DescribeVideoParamsSchema = z.object({})
export type DescribeVideoParams = z.infer<typeof DescribeVideoParamsSchema>

export const DescribeVideoGenerationInputSchema = z.object({
  videoAssetId: z.string().uuid(),
  videoDurationSeconds: z.number().positive().optional(),
})
export type DescribeVideoGenerationInput = z.infer<
  typeof DescribeVideoGenerationInputSchema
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

/** Product: 1 credit per second of input video (fractional seconds round up). */
export function getDescribeVideoCostInCredits(
  durationSeconds: number | undefined,
): number {
  return billableSeconds(durationSeconds)
}

/**
 * Internal USD estimate: $0.01 per 5 seconds, rounded up to whole 5-second chunks
 * (matches fal.ai video-understanding pricing).
 */
export function getDescribeVideoCostInDollars(
  durationSeconds: number | undefined,
): number {
  const seconds = billableSeconds(durationSeconds)
  const chunks = Math.ceil(seconds / 5)
  return roundDollars(chunks * 0.01)
}

export const DESCRIBE_VIDEO_FEATURE: GenerationFeatureConfig<
  typeof DescribeVideoGenerationInputSchema,
  'describe-video'
> = {
  featureId: 'describe-video',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'describe-video',
  displayName: 'Describe Video',
  description: 'nodeDesc.describeVideo',
  outputAssetType: 'text',
  handleDescriptions: {
    inputs: {
      video: 'handleDesc.videoInputDescribe',
    },
    output: 'handleDesc.outputText.describeVideo',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: VIDEO_UNDERSTANDING_MODEL,
    imageToImage: VIDEO_UNDERSTANDING_MODEL,
  },
  generationInputSchema: DescribeVideoGenerationInputSchema,
  inputRestrictions: {
    video: {
      maxFileSizeBytes: DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES,
      maxInputLongestSidePixels: DESCRIBE_VIDEO_MAX_INPUT_LONGEST_SIDE_PX,
    },
  },
  getFalModelId() {
    return VIDEO_UNDERSTANDING_MODEL
  },
  buildFalPayload(input: DescribeVideoGenerationInput) {
    return {
      videoAssetId: input.videoAssetId,
      prompt: DESCRIBE_VIDEO_FIXED_PROMPT,
      detailed_analysis: true,
    }
  },
  costInCredits(input) {
    return getDescribeVideoCostInCredits(input.videoDurationSeconds)
  },
  costInDollars(input) {
    return getDescribeVideoCostInDollars(input.videoDurationSeconds)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.describeVideo',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  getModelLimitationItems: getDescribeVideoModelLimitationItems,
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['videoAssetId'],
  },
}
