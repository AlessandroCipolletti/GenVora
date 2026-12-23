import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
} from '../types.js'
import {
  BIREFNET_V2_DEFAULT_MASK_ONLY,
  BIREFNET_V2_DEFAULT_MODEL,
  BIREFNET_V2_DEFAULT_OPERATING_RESOLUTION,
  BIREFNET_V2_DEFAULT_OUTPUT_FORMAT,
  BIREFNET_V2_DEFAULT_OUTPUT_MASK,
  BIREFNET_V2_DEFAULT_REFINE_FOREGROUND,
  BIREFNET_V2_DEFAULT_VIDEO_OUTPUT_TYPE,
  BIREFNET_V2_DEFAULT_VIDEO_QUALITY,
  BIREFNET_V2_DEFAULT_VIDEO_WRITE_MODE,
  BIREFNET_V2_DYNAMIC_MODEL,
  BIREFNET_V2_DYNAMIC_OPERATING_RESOLUTION,
  BIREFNET_V2_DYNAMIC_SIDE_MAX,
  BIREFNET_V2_DYNAMIC_SIDE_MIN,
  BirefnetV2Models,
  BirefnetV2OperatingResolutions,
  BirefnetV2OutputFormats,
  BirefnetV2VideoOutputTypes,
  BirefnetV2VideoQualities,
  BirefnetV2VideoWriteModes,
} from './birefnet-v2-fal-limits.js'
import { BIREFNET_V2_QUOTE_USD, birefnetV2CostUsd, type BirefnetV2Mode } from './birefnet-v2-pricing.js'

export const BIREFNET_V2_FAL_IMAGE = 'fal-ai/birefnet/v2' as const
export const BIREFNET_V2_FAL_VIDEO = 'fal-ai/birefnet/v2/video' as const

export const BirefnetV2Modes = ['image', 'video'] as const
export const BirefnetV2ModeSchema = z.enum(BirefnetV2Modes)
export const BirefnetV2ModelSchema = z.enum(BirefnetV2Models)
export const BirefnetV2OperatingResolutionSchema = z.enum(BirefnetV2OperatingResolutions)
export const BirefnetV2OutputFormatSchema = z.enum(BirefnetV2OutputFormats)
export const BirefnetV2VideoOutputTypeSchema = z.enum(BirefnetV2VideoOutputTypes)
export const BirefnetV2VideoQualitySchema = z.enum(BirefnetV2VideoQualities)
export const BirefnetV2VideoWriteModeSchema = z.enum(BirefnetV2VideoWriteModes)

export const BIREFNET_V2_SOURCE_IMAGE_WIDTH_KEY = 'sourceImageWidth'
export const BIREFNET_V2_SOURCE_IMAGE_HEIGHT_KEY = 'sourceImageHeight'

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

const OptionalUuid = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return value
}, z.string().uuid().optional())

const ModePreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return value
}, BirefnetV2ModeSchema.optional())

const ModelPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return BIREFNET_V2_DEFAULT_MODEL
  return value
}, BirefnetV2ModelSchema.default(BIREFNET_V2_DEFAULT_MODEL))

const ResolutionPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return BIREFNET_V2_DEFAULT_OPERATING_RESOLUTION
  return value
}, BirefnetV2OperatingResolutionSchema.default(BIREFNET_V2_DEFAULT_OPERATING_RESOLUTION))

const OutputFormatPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return BIREFNET_V2_DEFAULT_OUTPUT_FORMAT
  return value
}, BirefnetV2OutputFormatSchema.default(BIREFNET_V2_DEFAULT_OUTPUT_FORMAT))

const VideoOutputTypePreprocess = z.preprocess((value) => {
  if (value == null || value === '') return BIREFNET_V2_DEFAULT_VIDEO_OUTPUT_TYPE
  return value
}, BirefnetV2VideoOutputTypeSchema.default(BIREFNET_V2_DEFAULT_VIDEO_OUTPUT_TYPE))

const VideoQualityPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return BIREFNET_V2_DEFAULT_VIDEO_QUALITY
  return value
}, BirefnetV2VideoQualitySchema.default(BIREFNET_V2_DEFAULT_VIDEO_QUALITY))

const VideoWriteModePreprocess = z.preprocess((value) => {
  if (value == null || value === '') return BIREFNET_V2_DEFAULT_VIDEO_WRITE_MODE
  return value
}, BirefnetV2VideoWriteModeSchema.default(BIREFNET_V2_DEFAULT_VIDEO_WRITE_MODE))

const BooleanPreprocess = (fallback: boolean) =>
  z.preprocess((value) => {
    if (value == null || value === '') return fallback
    if (value === 'true') return true
    if (value === 'false') return false
    return value
  }, z.boolean().default(fallback))

const OptionalPositive = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return finiteNumber(value) ?? value
}, z.number().finite().positive().optional())

const OptionalSide = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().positive().optional())

export const BirefnetV2GenerationInputSchema = z
  .object({
    imageAssetId: OptionalUuid,
    videoAssetId: OptionalUuid,
    mode: ModePreprocess,
    model: ModelPreprocess,
    operatingResolution: ResolutionPreprocess,
    outputMask: BooleanPreprocess(BIREFNET_V2_DEFAULT_OUTPUT_MASK),
    refineForeground: BooleanPreprocess(BIREFNET_V2_DEFAULT_REFINE_FOREGROUND),
    outputFormat: OutputFormatPreprocess,
    maskOnly: BooleanPreprocess(BIREFNET_V2_DEFAULT_MASK_ONLY),
    videoOutputType: VideoOutputTypePreprocess,
    videoQuality: VideoQualityPreprocess,
    videoWriteMode: VideoWriteModePreprocess,
    videoDurationSeconds: OptionalPositive,
    sourceImageWidth: OptionalSide,
    sourceImageHeight: OptionalSide,
  })
  .superRefine((data, ctx) => {
    const mode = birefnetV2Mode(data)
    if (data.mode && data.mode !== mode) {
      ctx.addIssue({
        code: 'custom',
        path: ['mode'],
        message: 'Mode does not match the provided inputs',
      })
    }
    if (data.imageAssetId && data.videoAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['videoAssetId'],
        message: 'BiRefNet v2 takes an image or a video, not both',
      })
    }
    if (mode === 'image' && !data.imageAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['imageAssetId'],
        message: 'An image is required',
      })
    }
    if (mode === 'video' && !data.videoAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['videoAssetId'],
        message: 'A video is required',
      })
    }
    if (
      data.operatingResolution === BIREFNET_V2_DYNAMIC_OPERATING_RESOLUTION &&
      data.model !== BIREFNET_V2_DYNAMIC_MODEL
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['operatingResolution'],
        message: '2304x2304 is only available for General Use (Dynamic)',
      })
    }
    if (mode === 'video' && data.maskOnly === true) {
      ctx.addIssue({
        code: 'custom',
        path: ['maskOnly'],
        message: 'maskOnly is only valid for an image',
      })
    }
    if (data.model === BIREFNET_V2_DYNAMIC_MODEL) {
      for (const [key, side] of [
        ['sourceImageWidth', data.sourceImageWidth],
        ['sourceImageHeight', data.sourceImageHeight],
      ] as const) {
        if (side != null && (side < BIREFNET_V2_DYNAMIC_SIDE_MIN || side > BIREFNET_V2_DYNAMIC_SIDE_MAX)) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `Dynamic input sides must be ${BIREFNET_V2_DYNAMIC_SIDE_MIN} to ${BIREFNET_V2_DYNAMIC_SIDE_MAX}`,
          })
        }
      }
    }
  })
export type BirefnetV2GenerationInput = z.infer<typeof BirefnetV2GenerationInputSchema>

export function birefnetV2Mode(input: {
  mode?: unknown
  imageAssetId?: unknown
  videoAssetId?: unknown
}): BirefnetV2Mode {
  if (input.mode === 'video') return 'video'
  if (input.mode === 'image') return 'image'
  const videoAssetId = typeof input.videoAssetId === 'string' ? input.videoAssetId : ''
  return videoAssetId.length > 0 ? 'video' : 'image'
}

export function birefnetV2FalModelId(mode: BirefnetV2Mode): string {
  return mode === 'video' ? BIREFNET_V2_FAL_VIDEO : BIREFNET_V2_FAL_IMAGE
}

function parsedBirefnetV2Input(input: unknown): BirefnetV2GenerationInput | Record<string, unknown> {
  const parsed = BirefnetV2GenerationInputSchema.safeParse(input)
  return parsed.success ? parsed.data : ((input ?? {}) as Record<string, unknown>)
}

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'image',
    connectBlockedWhenConnected: ['video'],
  },
  {
    handleId: 'video',
    connectBlockedWhenConnected: ['image'],
  },
]

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'mode',
    label: 'paramLabel.mode',
    options: BirefnetV2Modes,
    defaultOption: 'image',
  },
  {
    type: 'select',
    key: 'model',
    label: 'paramLabel.model',
    options: BirefnetV2Models,
    defaultOption: BIREFNET_V2_DEFAULT_MODEL,
  },
  {
    type: 'select',
    key: 'operatingResolution',
    label: 'paramLabel.operatingResolution',
    options: BirefnetV2OperatingResolutions,
    defaultOption: BIREFNET_V2_DEFAULT_OPERATING_RESOLUTION,
  },
  {
    type: 'boolean',
    key: 'outputMask',
    label: 'paramLabel.outputMask',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'boolean',
    key: 'refineForeground',
    label: 'paramLabel.refineForeground',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'select',
    key: 'outputFormat',
    label: 'paramLabel.outputFormat',
    options: BirefnetV2OutputFormats,
    defaultOption: BIREFNET_V2_DEFAULT_OUTPUT_FORMAT,
  },
  {
    type: 'boolean',
    key: 'maskOnly',
    label: 'paramLabel.maskOnly',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'select',
    key: 'videoOutputType',
    label: 'paramLabel.videoOutputType',
    options: BirefnetV2VideoOutputTypes,
    defaultOption: BIREFNET_V2_DEFAULT_VIDEO_OUTPUT_TYPE,
  },
  {
    type: 'select',
    key: 'videoQuality',
    label: 'paramLabel.videoQuality',
    options: BirefnetV2VideoQualities,
    defaultOption: BIREFNET_V2_DEFAULT_VIDEO_QUALITY,
  },
  {
    type: 'select',
    key: 'videoWriteMode',
    label: 'paramLabel.videoWriteMode',
    options: BirefnetV2VideoWriteModes,
    defaultOption: BIREFNET_V2_DEFAULT_VIDEO_WRITE_MODE,
  },
]

export function getBirefnetV2ModelLimitationItems(): ModelLimitationItem[] {
  return [
    { labelKey: 'modelLimitation.birefnetV2.models' },
    { labelKey: 'modelLimitation.birefnetV2.operatingResolution' },
    {
      labelKey: 'modelLimitation.birefnetV2.dynamicSides',
      labelParams: { min: BIREFNET_V2_DYNAMIC_SIDE_MIN, max: BIREFNET_V2_DYNAMIC_SIDE_MAX },
    },
    { labelKey: 'modelLimitation.birefnetV2.imageFormats' },
    { labelKey: 'modelLimitation.birefnetV2.videoOutputs' },
  ]
}

export const BIREFNET_V2_FEATURE: GenerationFeatureConfig<typeof BirefnetV2GenerationInputSchema, 'birefnet-v2'> = {
  featureId: 'birefnet-v2',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'birefnet-v2',
  displayName: 'BiRefNet v2',
  description: 'nodeDesc.birefnetV2',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      image: 'handleDesc.imageInput.birefnetV2',
      video: 'handleDesc.videoInput.birefnetV2',
    },
    output: 'handleDesc.outputImage.birefnetV2',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: PARAMS,
  getParamDefinitions(context) {
    const mode = birefnetV2Mode({
      mode: context.input?.mode ?? context.params?.mode,
      imageAssetId: context.input?.imageAssetId ?? context.params?.imageAssetId,
      videoAssetId: context.input?.videoAssetId ?? context.params?.videoAssetId,
    })
    const model = context.input?.model ?? context.params?.model
    return PARAMS.filter((param) => {
      if (param.key === 'outputFormat' || param.key === 'maskOnly') return mode === 'image'
      if (param.key === 'videoOutputType' || param.key === 'videoQuality' || param.key === 'videoWriteMode') {
        return mode === 'video'
      }
      if (param.key === 'refineForeground') {
        const maskOnly = context.input?.maskOnly ?? context.params?.maskOnly
        return !(mode === 'image' && (maskOnly === true || maskOnly === 'true'))
      }
      return true
    }).map((param) => {
      if (param.type !== 'select' || param.key !== 'operatingResolution') return param
      if (model === BIREFNET_V2_DYNAMIC_MODEL) return param
      return {
        ...param,
        options: BirefnetV2OperatingResolutions.filter((value) => value !== BIREFNET_V2_DYNAMIC_OPERATING_RESOLUTION),
      }
    })
  },
  falModels: {
    textToImage: BIREFNET_V2_FAL_IMAGE,
    imageToImage: BIREFNET_V2_FAL_IMAGE,
  },
  generationInputSchema: BirefnetV2GenerationInputSchema,
  providerPayloadAdapter: 'birefnet-v2',
  inputRestrictions: {},
  getModelLimitationItems: getBirefnetV2ModelLimitationItems,
  getFalModelId(input) {
    return birefnetV2FalModelId(birefnetV2Mode(parsedBirefnetV2Input(input)))
  },
  buildFalPayload(input) {
    const data = parsedBirefnetV2Input(input) as BirefnetV2GenerationInput
    const mode = birefnetV2Mode(data)
    const shared = {
      model: data.model ?? BIREFNET_V2_DEFAULT_MODEL,
      operating_resolution: data.operatingResolution ?? BIREFNET_V2_DEFAULT_OPERATING_RESOLUTION,
      output_mask: data.outputMask ?? BIREFNET_V2_DEFAULT_OUTPUT_MASK,
      refine_foreground:
        mode === 'image' && data.maskOnly === true
          ? false
          : (data.refineForeground ?? BIREFNET_V2_DEFAULT_REFINE_FOREGROUND),
    }
    if (mode === 'video') {
      return {
        ...shared,
        videoAssetId: data.videoAssetId,
        video_output_type: data.videoOutputType ?? BIREFNET_V2_DEFAULT_VIDEO_OUTPUT_TYPE,
        video_quality: data.videoQuality ?? BIREFNET_V2_DEFAULT_VIDEO_QUALITY,
        video_write_mode: data.videoWriteMode ?? BIREFNET_V2_DEFAULT_VIDEO_WRITE_MODE,
      }
    }
    return {
      ...shared,
      imageAssetId: data.imageAssetId,
      output_format: data.outputFormat ?? BIREFNET_V2_DEFAULT_OUTPUT_FORMAT,
      mask_only: data.maskOnly ?? BIREFNET_V2_DEFAULT_MASK_ONLY,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const data = parsedBirefnetV2Input(input)
    return birefnetV2CostUsd({
      mode: birefnetV2Mode(data),
      videoDurationSeconds: data.videoDurationSeconds,
    })
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.birefnetV2.estimate',
        price: BIREFNET_V2_QUOTE_USD,
      },
    ]
  },
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'imageAssetId',
      'videoAssetId',
      'mode',
      'model',
      'operatingResolution',
      'outputMask',
      'refineForeground',
      'outputFormat',
      'maskOnly',
      'videoOutputType',
      'videoQuality',
      'videoWriteMode',
    ],
  },
}
