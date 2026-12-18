import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
} from '../types.js'
import {
  KLING_45_FAL_DURATION_AUTO_FALLBACK_SECONDS,
  KLING_45_FAL_DURATION_MAX_SECONDS,
  KLING_45_FAL_DURATION_MIN_SECONDS,
  KLING_45_FAL_DRAFT_FINISH_WINDOW_DAYS,
  KLING_45_FAL_IMAGE_INPUT_RESTRICTIONS,
  KLING_45_FAL_IMAGE_MAX_ASPECT_RATIO,
  KLING_45_FAL_IMAGE_MAX_FILE_BYTES,
  KLING_45_FAL_IMAGE_MIN_ASPECT_RATIO,
  KLING_45_FAL_IMAGE_MIN_SIZE_PX,
  KLING_45_FAL_PROMPT_ENGLISH_BUDGET,
  KLING_45_FAL_PROMPT_MAX_LENGTH,
  KLING_45_FAL_PROMPT_OTHER_BUDGET,
  kling45TextPromptExceedsFalBudget,
} from './kling-4-5-fal-limits.js'
import { KLING_45_USD_PER_SECOND } from './kling-4-5-pricing.js'

export const KLING_45_PROMPT_MAX_LENGTH = KLING_45_FAL_PROMPT_MAX_LENGTH
export const KLING_45_DEFAULT_DURATION = '10' as const
/** Product default is vertical. Fal's own default is 16:9, so the payload always sends this. */
export const KLING_45_DEFAULT_ASPECT_RATIO = '9:16' as const
export const KLING_45_DEFAULT_RESOLUTION = '1080p' as const
export const KLING_45_FAL_MODEL_TEXT_TO_VIDEO = 'kling/v4.5-preview/text-to-video'
export const KLING_45_FAL_MODEL_IMAGE_TO_VIDEO = 'kling/v4.5-preview/image-to-video'
export const KLING_45_IMAGE_MAX_FILE_SIZE_BYTES = KLING_45_FAL_IMAGE_MAX_FILE_BYTES
export const KLING_45_IMAGE_MIN_SIZE_PX = KLING_45_FAL_IMAGE_MIN_SIZE_PX

const explicitDurationLabels: string[] = []
for (
  let second = KLING_45_FAL_DURATION_MIN_SECONDS;
  second <= KLING_45_FAL_DURATION_MAX_SECONDS;
  second += 1
) {
  explicitDurationLabels.push(String(second))
}

export const Kling45ExplicitDurations = explicitDurationLabels as [
  string,
  ...string[],
]
export const Kling45Durations = ['auto', ...Kling45ExplicitDurations] as [
  string,
  ...string[],
]
export const Kling45DurationSchema = z.enum(Kling45Durations)

export const Kling45Resolutions = ['480p', '1080p'] as const
export const Kling45ResolutionSchema = z.enum(Kling45Resolutions)
export type Kling45Resolution = z.infer<typeof Kling45ResolutionSchema>

export const Kling45AspectRatios = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] as const
export const Kling45AspectRatiosWithAuto = ['auto', ...Kling45AspectRatios] as const
export const Kling45AspectRatioWithAutoSchema = z.enum(Kling45AspectRatiosWithAuto)

const Kling45DurationPreprocess = z.preprocess((val) => {
  if (val === 'auto') return val
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return Kling45Durations.includes(normalized) ? normalized : KLING_45_DEFAULT_DURATION
}, Kling45DurationSchema.default(KLING_45_DEFAULT_DURATION))

const Kling45AspectRatioPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) return KLING_45_DEFAULT_ASPECT_RATIO
  if (
    typeof val === 'string' &&
    Kling45AspectRatiosWithAuto.includes(val as (typeof Kling45AspectRatiosWithAuto)[number])
  ) {
    return val
  }
  return KLING_45_DEFAULT_ASPECT_RATIO
}, Kling45AspectRatioWithAutoSchema.default(KLING_45_DEFAULT_ASPECT_RATIO))

export const Kling45ParamsSchema = z.object({
  aspectRatio: Kling45AspectRatioPreprocess,
  resolution: Kling45ResolutionSchema.default(KLING_45_DEFAULT_RESOLUTION),
  duration: Kling45DurationPreprocess,
})
export type Kling45Params = z.infer<typeof Kling45ParamsSchema>

export function kling45HasFrameInput(input: {
  firstFrameAssetId?: string
  lastFrameAssetId?: string
}): boolean {
  return Boolean(input.firstFrameAssetId || input.lastFrameAssetId)
}

export const Kling45GenerationInputSchema = z
  .object({
    prompt: z.string().max(KLING_45_PROMPT_MAX_LENGTH).optional(),
    firstFrameAssetId: z.string().uuid().optional(),
    lastFrameAssetId: z.string().uuid().optional(),
    aspectRatio: Kling45AspectRatioPreprocess,
    resolution: Kling45ResolutionSchema.default(KLING_45_DEFAULT_RESOLUTION),
    duration: Kling45DurationPreprocess,
  })
  .superRefine((data, ctx) => {
    const prompt = data.prompt ?? ''
    const hasFrame = kling45HasFrameInput(data)
    if (!hasFrame && prompt.trim().length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['prompt'],
        message: 'Text to video requires a prompt',
      })
    }
    if (!hasFrame && prompt.length > 0 && kling45TextPromptExceedsFalBudget(prompt)) {
      ctx.addIssue({
        code: 'custom',
        path: ['prompt'],
        message: 'Prompt exceeds the Kling 4.5 text-to-video character budget',
      })
    }
  })
export type Kling45GenerationInput = z.infer<typeof Kling45GenerationInputSchema>

const TEXT_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Kling45AspectRatiosWithAuto,
    defaultOption: KLING_45_DEFAULT_ASPECT_RATIO,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Kling45Resolutions,
    defaultOption: KLING_45_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling45Durations,
    defaultOption: KLING_45_DEFAULT_DURATION,
    searchable: true,
  },
]

const IMAGE_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Kling45Resolutions,
    defaultOption: KLING_45_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling45Durations,
    defaultOption: KLING_45_DEFAULT_DURATION,
    searchable: true,
  },
]

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  { handleId: 'firstFrame' },
  { handleId: 'lastFrame' },
]

function resolutionOf(input: { resolution?: string }): Kling45Resolution {
  return Kling45Resolutions.includes(input.resolution as Kling45Resolution)
    ? (input.resolution as Kling45Resolution)
    : KLING_45_DEFAULT_RESOLUTION
}

export function kling45BillableSeconds(input: { duration?: string }): number {
  if (input.duration === 'auto') return KLING_45_FAL_DURATION_AUTO_FALLBACK_SECONDS
  const parsed = Number.parseInt(String(input.duration ?? KLING_45_DEFAULT_DURATION), 10)
  if (
    parsed >= KLING_45_FAL_DURATION_MIN_SECONDS &&
    parsed <= KLING_45_FAL_DURATION_MAX_SECONDS
  ) {
    return parsed
  }
  return Number.parseInt(KLING_45_DEFAULT_DURATION, 10)
}

function durationPayload(input: { duration?: string }): number | null {
  if (input.duration === 'auto') return null
  return kling45BillableSeconds(input)
}

export function kling45CostInDollars(input: {
  duration?: string
  resolution?: string
}): number {
  return kling45BillableSeconds(input) * KLING_45_USD_PER_SECOND[resolutionOf(input)]
}

export function getKling45ModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.kling45.durationRange',
      labelParams: {
        minSeconds: KLING_45_FAL_DURATION_MIN_SECONDS,
        maxSeconds: KLING_45_FAL_DURATION_MAX_SECONDS,
        autoFallbackSeconds: KLING_45_FAL_DURATION_AUTO_FALLBACK_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.kling45.draftMode',
      labelParams: { days: KLING_45_FAL_DRAFT_FINISH_WINDOW_DAYS },
    },
    {
      labelKey: 'modelLimitation.kling45.promptBudget',
      labelParams: {
        englishBudget: KLING_45_FAL_PROMPT_ENGLISH_BUDGET,
        otherBudget: KLING_45_FAL_PROMPT_OTHER_BUDGET,
        maxLength: KLING_45_PROMPT_MAX_LENGTH,
      },
    },
    { labelKey: 'modelLimitation.kling45.frames' },
    { labelKey: 'modelLimitation.kling45.framePromptNames' },
    {
      labelKey: 'modelLimitation.kling45.imageLimits',
      labelParams: {
        minPx: KLING_45_FAL_IMAGE_MIN_SIZE_PX,
        maxMb: KLING_45_FAL_IMAGE_MAX_FILE_BYTES / (1024 * 1024),
        minAspect: KLING_45_FAL_IMAGE_MIN_ASPECT_RATIO,
        maxAspect: KLING_45_FAL_IMAGE_MAX_ASPECT_RATIO,
      },
    },
    { labelKey: 'modelLimitation.kling45.noReferences' },
  ]
}

export const KLING_45_FEATURE: GenerationFeatureConfig<
  typeof Kling45GenerationInputSchema,
  'kling-4-5'
> = {
  featureId: 'kling-4-5',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-4-5',
  displayName: 'Kling 4.5 Preview',
  description: 'nodeDesc.kling45',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo.kling45',
      firstFrame: 'handleDesc.firstFrame.kling45',
      lastFrame: 'handleDesc.lastFrame.kling45',
    },
    output: 'handleDesc.outputVideo.kling45',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: TEXT_TO_VIDEO_PARAMS,
  getParamDefinitions(context) {
    const input = context.input as Kling45GenerationInput | undefined
    const hasFrame =
      kling45HasFrameInput(input ?? {}) || context.firstFrameHandleConnected === true
    return hasFrame ? IMAGE_TO_VIDEO_PARAMS : TEXT_TO_VIDEO_PARAMS
  },
  falModels: {
    textToImage: KLING_45_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: KLING_45_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: Kling45GenerationInputSchema,
  providerPayloadAdapter: 'kling-4-5',
  inputRestrictions: {
    prompt: { maxLength: KLING_45_PROMPT_MAX_LENGTH },
    firstFrame: KLING_45_FAL_IMAGE_INPUT_RESTRICTIONS,
    lastFrame: KLING_45_FAL_IMAGE_INPUT_RESTRICTIONS,
  },
  getModelLimitationItems: getKling45ModelLimitationItems,
  getFalModelId(input) {
    return kling45HasFrameInput(input)
      ? KLING_45_FAL_MODEL_IMAGE_TO_VIDEO
      : KLING_45_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const duration = durationPayload(input)
    const resolution = resolutionOf(input)
    const prompt = input.prompt?.trim() ? input.prompt : undefined
    if (kling45HasFrameInput(input)) {
      return {
        ...(prompt ? { prompt } : {}),
        duration,
        resolution,
        ...(input.firstFrameAssetId ? { firstFrameAssetId: input.firstFrameAssetId } : {}),
        ...(input.lastFrameAssetId ? { lastFrameAssetId: input.lastFrameAssetId } : {}),
      }
    }
    const aspectRatio = input.aspectRatio ?? KLING_45_DEFAULT_ASPECT_RATIO
    return {
      prompt: input.prompt,
      duration,
      resolution,
      aspect_ratio: aspectRatio,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return kling45CostInDollars(input)
  },
  getPriceScenarios() {
    return Kling45Resolutions.map((resolution) => ({
      labelKey: 'priceBreakdown.kling45.perSecond',
      labelParams: { resolution },
      price: KLING_45_USD_PER_SECOND[resolution],
      priceIsPerSecondUsd: true,
    }))
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'firstFrameAssetId',
      'lastFrameAssetId',
      'aspectRatio',
      'duration',
      'resolution',
    ],
  },
}
