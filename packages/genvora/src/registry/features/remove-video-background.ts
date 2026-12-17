import { z } from 'zod'
import { roundDollars } from '../creditsMath.js'
import type {
  GenerationFeatureConfig,
  ParamDefinition,
  VideoInputRestrictions,
} from '../types.js'
import {
  BRIA_VIDEO_MATTING_INPUT_RESTRICTIONS,
  BRIA_VIDEO_MATTING_MODEL,
  buildBriaVideoMattingFalPayload,
} from './bria-video-matting-shared.js'

/** Default: Fal.ai Bria VRMBG 3.0 — transparent WebM with preserved audio. */
export const REMOVE_VIDEO_BACKGROUND_MODEL = BRIA_VIDEO_MATTING_MODEL

/** Pro mode: legacy Bria VRMBG (background color + WebM). */
export const REMOVE_VIDEO_BACKGROUND_PRO_MODEL = 'bria/video/background-removal'

/** @deprecated Use BRIA_VIDEO_MATTING_MODEL_MAX_SECONDS */
export const REMOVE_VIDEO_BACKGROUND_MODEL_MAX_SECONDS = 60

/** @deprecated Use BRIA_VIDEO_MATTING_CHUNK_MAX_SECONDS */
export const REMOVE_VIDEO_BACKGROUND_CHUNK_MAX_SECONDS = 59.5

/** Pro mode provider limit per request (seconds). */
export const REMOVE_VIDEO_BACKGROUND_PRO_CHUNK_MAX_SECONDS = 29

/** @deprecated Use BRIA_VIDEO_MATTING_MAX_INPUT_LONGEST_SIDE_PX */
export const REMOVE_VIDEO_BACKGROUND_MAX_INPUT_LONGEST_SIDE_PX = 3999

/** @deprecated Use BRIA_VIDEO_MATTING_MIN_CHUNK_SECONDS */
export const REMOVE_VIDEO_BACKGROUND_MIN_CHUNK_SECONDS = 5

/** Background colors for Pro mode. */
export const BRIA_VIDEO_BG_COLORS = [
  'Transparent',
  'Black',
  'White',
  'Gray',
  'Red',
  'Green',
  'Blue',
  'Yellow',
  'Cyan',
  'Magenta',
  'Orange',
] as const

export const BriaRemoveVideoBackgroundParamsSchema = z.object({
  proMode: z.boolean().default(false),
  backgroundColor: z.enum(BRIA_VIDEO_BG_COLORS).default('Transparent'),
})
export type BriaRemoveVideoBackgroundParams = z.infer<
  typeof BriaRemoveVideoBackgroundParamsSchema
>

export const BriaRemoveVideoBackgroundInputSchema = z.object({
  videoAssetId: z.string().uuid(),
  proMode: z.boolean().default(false),
  backgroundColor: z.enum(BRIA_VIDEO_BG_COLORS).default('Transparent'),
  /** Video duration in seconds. Used for cost preview when asset metadata is available. */
  videoDurationSeconds: z.number().positive().optional(),
})
export type BriaRemoveVideoBackgroundInput = z.infer<
  typeof BriaRemoveVideoBackgroundInputSchema
>

/** Product: 1 credit per billable second (default Bria v3). */
export const REMOVE_VIDEO_BACKGROUND_CREDITS_PER_SECOND = 1

/** Product: 14 credits per billable second (pro / legacy Bria). */
export const REMOVE_VIDEO_BACKGROUND_CREDITS_PER_SECOND_PRO = 14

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

export function getRemoveVideoBackgroundCostInCredits(input: {
  proMode?: boolean
  videoDurationSeconds?: number
}): number {
  const seconds = billableInputSeconds(input.videoDurationSeconds)
  if (seconds === 0) return 0
  const perSecond = input.proMode
    ? REMOVE_VIDEO_BACKGROUND_CREDITS_PER_SECOND_PRO
    : REMOVE_VIDEO_BACKGROUND_CREDITS_PER_SECOND
  return seconds * perSecond
}

/** Internal accounting: 100 credits = $1. */
export function getRemoveVideoBackgroundCostInDollars(input: {
  proMode?: boolean
  videoDurationSeconds?: number
}): number {
  const credits = getRemoveVideoBackgroundCostInCredits(input)
  if (credits <= 0) return 0
  return roundDollars(credits / 100)
}

const PRO_MODE_VIDEO_RESTRICTIONS: VideoInputRestrictions = {
  maxDurationSeconds: REMOVE_VIDEO_BACKGROUND_PRO_CHUNK_MAX_SECONDS,
  maxDurationSecondsHandledBySplitting: true,
}

export const BRIA_REMOVE_VIDEO_BACKGROUND_FEATURE: GenerationFeatureConfig<
  typeof BriaRemoveVideoBackgroundInputSchema,
  'remove-video-background'
> = {
  featureId: 'remove-video-background',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'remove-video-background',
  displayName: 'Remove Video Background',
  description: 'nodeDesc.removeVideoBackground',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      video: 'handleDesc.videoInput',
    },
    output: 'handleDesc.outputVideo.removeVideoBackground',
  },
  paramDefinitions: [],
  getParamDefinitions(context) {
    const proMode = context.input?.proMode === true
    const defs: ParamDefinition[] = [
      {
        type: 'select',
        key: 'backgroundColor',
        label: 'paramLabel.backgroundColor',
        options: [...BRIA_VIDEO_BG_COLORS],
        disabled: !proMode,
        disabledReasonKey: 'paramDisabled.proModeOnly',
      },
      {
        type: 'boolean',
        key: 'proMode',
        label: 'paramLabel.proMode',
      },
    ]
    return defs
  },
  falModels: {
    textToImage: REMOVE_VIDEO_BACKGROUND_MODEL,
    imageToImage: REMOVE_VIDEO_BACKGROUND_PRO_MODEL,
  },
  generationInputSchema: BriaRemoveVideoBackgroundInputSchema,
  inputRestrictions: {
    video: BRIA_VIDEO_MATTING_INPUT_RESTRICTIONS,
  },
  resolveInputRestrictions(input) {
    if (input.proMode === true) {
      return { video: PRO_MODE_VIDEO_RESTRICTIONS }
    }
    return undefined
  },
  getFalModelId(input) {
    return input.proMode === true
      ? REMOVE_VIDEO_BACKGROUND_PRO_MODEL
      : REMOVE_VIDEO_BACKGROUND_MODEL
  },
  buildFalPayload(input) {
    if (input.proMode === true) {
      return {
        videoAssetId: input.videoAssetId,
        background_color: input.backgroundColor,
        output_container_and_codec: 'webm_vp9',
      }
    }
    return buildBriaVideoMattingFalPayload(input.videoAssetId)
  },
  costInCredits(input) {
    return getRemoveVideoBackgroundCostInCredits(input)
  },
  costInDollars(input) {
    return getRemoveVideoBackgroundCostInDollars(input)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.removeVideoBackground.perSecond',
        price: 0.01,
        omitCreditsSuffix: true,
      },
      {
        labelKey: 'priceBreakdown.removeVideoBackground.pro',
        price: 0.14,
        omitCreditsSuffix: true,
      },
    ]
  },
  requiresPrompt: false,
  requiresAudioRestoration() {
    return true
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['videoAssetId', 'proMode', 'backgroundColor'],
  },
}
