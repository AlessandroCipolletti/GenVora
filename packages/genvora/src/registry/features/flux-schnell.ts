import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  FLUX_SCHNELL_GUIDANCE_DEFAULT,
  FLUX_SCHNELL_GUIDANCE_MAX,
  FLUX_SCHNELL_GUIDANCE_MIN,
  FLUX_SCHNELL_NUM_IMAGES_MAX,
  FLUX_SCHNELL_NUM_IMAGES_MIN,
  FLUX_SCHNELL_PROMPT_MIN_LENGTH,
  FLUX_SCHNELL_SIDE_MAX,
  FLUX_SCHNELL_SIDE_MIN,
  FLUX_SCHNELL_STEPS_DEFAULT,
  FLUX_SCHNELL_STEPS_MAX,
  FLUX_SCHNELL_STEPS_MIN,
  FluxSchnellSizePresets,
} from './flux-schnell-fal-limits.js'
import {
  FLUX_SCHNELL_REDUX_USD_PER_MEGAPIXEL,
  FLUX_SCHNELL_USD_PER_MEGAPIXEL,
  fluxSchnellCostUsd,
} from './flux-schnell-pricing.js'

export const FLUX_SCHNELL_FAL_TEXT_TO_IMAGE = 'fal-ai/flux/schnell' as const
export const FLUX_SCHNELL_FAL_REDUX = 'fal-ai/flux/schnell/redux' as const
export const FLUX_SCHNELL_DEFAULT_SIZE_PRESET = 'landscape_4_3' as const
export const FLUX_SCHNELL_DEFAULT_OUTPUT_FORMAT = 'jpeg' as const
export const FLUX_SCHNELL_DEFAULT_ACCELERATION = 'none' as const
export const FLUX_SCHNELL_DEFAULT_NUM_IMAGES = 1

export const FluxSchnellSizePresetSchema = z.enum(FluxSchnellSizePresets)
export const FluxSchnellOutputFormats = ['jpeg', 'png'] as const
export const FluxSchnellOutputFormatSchema = z.enum(FluxSchnellOutputFormats)
export const FluxSchnellAccelerations = ['none', 'regular', 'high'] as const
export const FluxSchnellAccelerationSchema = z.enum(FluxSchnellAccelerations)

function safeInteger(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^-?\d+$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

function finiteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : undefined
}

const IntegerPreprocess = (fallback?: number) =>
  z.preprocess((value) => {
    if (value == null || value === '') return fallback
    return safeInteger(value) ?? value
  }, fallback == null ? z.number().int().optional() : z.number().int())

const NumImagesPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return FLUX_SCHNELL_DEFAULT_NUM_IMAGES
  return safeInteger(value) ?? value
}, z.number().int().min(FLUX_SCHNELL_NUM_IMAGES_MIN).max(FLUX_SCHNELL_NUM_IMAGES_MAX).default(FLUX_SCHNELL_DEFAULT_NUM_IMAGES))

const StepsPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return FLUX_SCHNELL_STEPS_DEFAULT
  return safeInteger(value) ?? value
}, z.number().int().min(FLUX_SCHNELL_STEPS_MIN).max(FLUX_SCHNELL_STEPS_MAX).default(FLUX_SCHNELL_STEPS_DEFAULT))

const GuidancePreprocess = z.preprocess((value) => {
  if (value == null || value === '') return FLUX_SCHNELL_GUIDANCE_DEFAULT
  return finiteNumber(value) ?? value
}, z.number().min(FLUX_SCHNELL_GUIDANCE_MIN).max(FLUX_SCHNELL_GUIDANCE_MAX).default(FLUX_SCHNELL_GUIDANCE_DEFAULT))

const SidePreprocess = IntegerPreprocess()

const SizePresetPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return FLUX_SCHNELL_DEFAULT_SIZE_PRESET
  return value
}, FluxSchnellSizePresetSchema.default(FLUX_SCHNELL_DEFAULT_SIZE_PRESET))

const OutputFormatPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return FLUX_SCHNELL_DEFAULT_OUTPUT_FORMAT
  return value
}, FluxSchnellOutputFormatSchema.default(FLUX_SCHNELL_DEFAULT_OUTPUT_FORMAT))

const AccelerationPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return FLUX_SCHNELL_DEFAULT_ACCELERATION
  return value
}, FluxSchnellAccelerationSchema.default(FLUX_SCHNELL_DEFAULT_ACCELERATION))

export function fluxSchnellRedux(input: { imageAssetId?: string }): boolean {
  return Boolean(input.imageAssetId)
}

function parsedSchnellInput(input: FluxSchnellGenerationInput): FluxSchnellGenerationInput {
  const parsed = FluxSchnellGenerationInputSchema.safeParse(input)
  return parsed.success ? parsed.data : input
}

export const FluxSchnellGenerationInputSchema = z
  .object({
    prompt: z.string().optional(),
    imageAssetId: z.string().uuid().optional(),
    imageSizePreset: SizePresetPreprocess,
    width: SidePreprocess,
    height: SidePreprocess,
    numInferenceSteps: StepsPreprocess,
    numImages: NumImagesPreprocess,
    guidanceScale: GuidancePreprocess,
    outputFormat: OutputFormatPreprocess,
    acceleration: AccelerationPreprocess,
    seed: IntegerPreprocess(),
  })
  .superRefine((data, ctx) => {
    if (!fluxSchnellRedux(data)) {
      const prompt = data.prompt?.trim() ?? ''
      if (prompt.length < FLUX_SCHNELL_PROMPT_MIN_LENGTH) {
        ctx.addIssue({
          code: 'custom',
          path: ['prompt'],
          message: 'Text-to-image needs a prompt',
        })
      }
    }
    const hasWidth = data.width != null
    const hasHeight = data.height != null
    if (hasWidth !== hasHeight) {
      ctx.addIssue({
        code: 'custom',
        path: ['width'],
        message: 'Exact size needs both a width and a height',
      })
      return
    }
    if (hasWidth && data.width != null && (data.width < FLUX_SCHNELL_SIDE_MIN || data.width > FLUX_SCHNELL_SIDE_MAX)) {
      ctx.addIssue({
        code: 'custom',
        path: ['width'],
        message: 'Width must be an integer from 1 to 14142',
      })
    }
    if (hasHeight && data.height != null && (data.height < FLUX_SCHNELL_SIDE_MIN || data.height > FLUX_SCHNELL_SIDE_MAX)) {
      ctx.addIssue({
        code: 'custom',
        path: ['height'],
        message: 'Height must be an integer from 1 to 14142',
      })
    }
  })
export type FluxSchnellGenerationInput = z.infer<typeof FluxSchnellGenerationInputSchema>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'imageSizePreset',
    label: 'paramLabel.imageSizePreset',
    options: FluxSchnellSizePresets,
    defaultOption: FLUX_SCHNELL_DEFAULT_SIZE_PRESET,
  },
  {
    type: 'number',
    key: 'width',
    label: 'paramLabel.width',
    min: FLUX_SCHNELL_SIDE_MIN,
    max: FLUX_SCHNELL_SIDE_MAX,
    step: 1,
    optional: true,
  },
  {
    type: 'number',
    key: 'height',
    label: 'paramLabel.height',
    min: FLUX_SCHNELL_SIDE_MIN,
    max: FLUX_SCHNELL_SIDE_MAX,
    step: 1,
    optional: true,
  },
  {
    type: 'number',
    key: 'numInferenceSteps',
    label: 'paramLabel.numInferenceSteps',
    min: FLUX_SCHNELL_STEPS_MIN,
    max: FLUX_SCHNELL_STEPS_MAX,
    step: 1,
    defaultValue: FLUX_SCHNELL_STEPS_DEFAULT,
  },
  {
    type: 'number',
    key: 'numImages',
    label: 'paramLabel.numImages',
    min: FLUX_SCHNELL_NUM_IMAGES_MIN,
    max: FLUX_SCHNELL_NUM_IMAGES_MAX,
    step: 1,
    defaultValue: FLUX_SCHNELL_DEFAULT_NUM_IMAGES,
  },
  {
    type: 'number',
    key: 'guidanceScale',
    label: 'paramLabel.guidanceScale',
    min: FLUX_SCHNELL_GUIDANCE_MIN,
    max: FLUX_SCHNELL_GUIDANCE_MAX,
    defaultValue: FLUX_SCHNELL_GUIDANCE_DEFAULT,
  },
  {
    type: 'select',
    key: 'outputFormat',
    label: 'paramLabel.outputFormat',
    options: FluxSchnellOutputFormats,
    defaultOption: FLUX_SCHNELL_DEFAULT_OUTPUT_FORMAT,
  },
  {
    type: 'select',
    key: 'acceleration',
    label: 'paramLabel.acceleration',
    options: FluxSchnellAccelerations,
    defaultOption: FLUX_SCHNELL_DEFAULT_ACCELERATION,
  },
  {
    type: 'string',
    key: 'seed',
    label: 'paramLabel.seed',
    optional: true,
  },
]

export function getFluxSchnellModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.fluxSchnell.steps',
      labelParams: { min: FLUX_SCHNELL_STEPS_MIN, max: FLUX_SCHNELL_STEPS_MAX },
    },
    {
      labelKey: 'modelLimitation.fluxSchnell.numImages',
      labelParams: { min: FLUX_SCHNELL_NUM_IMAGES_MIN, max: FLUX_SCHNELL_NUM_IMAGES_MAX },
    },
    {
      labelKey: 'modelLimitation.fluxSchnell.guidance',
      labelParams: { min: FLUX_SCHNELL_GUIDANCE_MIN, max: FLUX_SCHNELL_GUIDANCE_MAX },
    },
    {
      labelKey: 'modelLimitation.fluxSchnell.side',
      labelParams: { min: FLUX_SCHNELL_SIDE_MIN, max: FLUX_SCHNELL_SIDE_MAX },
    },
    { labelKey: 'modelLimitation.fluxSchnell.reduxImage' },
  ]
}

function imageSizePayload(input: FluxSchnellGenerationInput): string | { width: number; height: number } {
  if (input.width != null && input.height != null) {
    return { width: input.width, height: input.height }
  }
  return input.imageSizePreset ?? FLUX_SCHNELL_DEFAULT_SIZE_PRESET
}

function sharedPayload(input: FluxSchnellGenerationInput): Record<string, unknown> {
  return {
    image_size: imageSizePayload(input),
    num_inference_steps: input.numInferenceSteps ?? FLUX_SCHNELL_STEPS_DEFAULT,
    num_images: input.numImages ?? FLUX_SCHNELL_DEFAULT_NUM_IMAGES,
    output_format: input.outputFormat ?? FLUX_SCHNELL_DEFAULT_OUTPUT_FORMAT,
    acceleration: input.acceleration ?? FLUX_SCHNELL_DEFAULT_ACCELERATION,
    enable_safety_checker: true,
    ...(input.seed != null ? { seed: input.seed } : {}),
  }
}

export const FLUX_SCHNELL_FEATURE: GenerationFeatureConfig<typeof FluxSchnellGenerationInputSchema, 'flux-schnell'> = {
  featureId: 'flux-schnell',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'flux-schnell',
  displayName: 'FLUX.1 schnell',
  description: 'nodeDesc.fluxSchnell',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt.fluxSchnell',
      image: 'handleDesc.imageInput.fluxSchnell',
    },
    output: 'handleDesc.outputImage.fluxSchnell',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions(context) {
    const imageAssetId = context.input?.imageAssetId ?? context.params?.imageAssetId
    if (typeof imageAssetId === 'string' && imageAssetId.length > 0) {
      return PARAMS.filter((param) => param.key !== 'guidanceScale')
    }
    return PARAMS
  },
  falModels: {
    textToImage: FLUX_SCHNELL_FAL_TEXT_TO_IMAGE,
    imageToImage: FLUX_SCHNELL_FAL_REDUX,
  },
  generationInputSchema: FluxSchnellGenerationInputSchema,
  providerPayloadAdapter: 'flux-schnell',
  inputRestrictions: {
    prompt: { minLength: FLUX_SCHNELL_PROMPT_MIN_LENGTH },
  },
  getModelLimitationItems: getFluxSchnellModelLimitationItems,
  getFalModelId(input) {
    return fluxSchnellRedux(parsedSchnellInput(input)) ? FLUX_SCHNELL_FAL_REDUX : FLUX_SCHNELL_FAL_TEXT_TO_IMAGE
  },
  buildFalPayload(input) {
    const data = parsedSchnellInput(input)
    const payload = sharedPayload(data)
    if (fluxSchnellRedux(data)) {
      return {
        ...payload,
        imageAssetId: data.imageAssetId,
      }
    }
    return {
      ...payload,
      prompt: data.prompt?.trim(),
      guidance_scale: data.guidanceScale ?? FLUX_SCHNELL_GUIDANCE_DEFAULT,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const parsed = FluxSchnellGenerationInputSchema.safeParse(input)
    return fluxSchnellCostUsd(parsed.success ? parsed.data : input)
  },
  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.fluxSchnell.perMegapixel', price: FLUX_SCHNELL_USD_PER_MEGAPIXEL },
      { labelKey: 'priceBreakdown.fluxSchnell.reduxPerMegapixel', price: FLUX_SCHNELL_REDUX_USD_PER_MEGAPIXEL },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'imageAssetId',
      'imageSizePreset',
      'width',
      'height',
      'numInferenceSteps',
      'numImages',
      'guidanceScale',
      'outputFormat',
      'acceleration',
      'seed',
    ],
  },
}
