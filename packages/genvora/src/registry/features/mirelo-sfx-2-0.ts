import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  MIRELO_SFX_20_AAC_BITRATE_MAX,
  MIRELO_SFX_20_AAC_BITRATE_MIN,
  MIRELO_SFX_20_NEGATIVE_PROMPT_MAX_LENGTH,
  MIRELO_SFX_20_NUM_SAMPLES_DEFAULT,
  MIRELO_SFX_20_NUM_SAMPLES_MAX,
  MIRELO_SFX_20_NUM_SAMPLES_MIN,
  MIRELO_SFX_20_PROMPT_MAX_LENGTH,
  MIRELO_SFX_20_PROMPT_MIN_LENGTH,
  MIRELO_SFX_20_SEED_MAX,
  MIRELO_SFX_20_SEED_MIN,
  MIRELO_SFX_20_TEXT_DURATION_DEFAULT,
  MIRELO_SFX_20_VIDEO_DURATION_DEFAULT,
  MIRELO_SFX_20_VIDEO_INPUT_RESTRICTIONS,
  MIRELO_SFX_20_VIDEO_MAX_FILE_BYTES,
  MIRELO_SFX_20_VIDEO_MIN_SECONDS,
  MireloSfx20Mp3Bitrates,
  mireloSfx20DurationBounds,
} from './mirelo-sfx-2-0-fal-limits.js'
import {
  MIRELO_SFX_20_USD_PER_SECOND,
  mireloSfx20CostUsd,
  type MireloSfx20Mode,
} from './mirelo-sfx-2-0-pricing.js'

export const MIRELO_SFX_20_FAL_TEXT_TO_AUDIO = 'mirelo-ai/sfx2.0/text-to-audio' as const
export const MIRELO_SFX_20_FAL_VIDEO_TO_AUDIO = 'mirelo-ai/sfx2.0/video-to-audio' as const
export const MIRELO_SFX_20_FAL_VIDEO_TO_VIDEO = 'mirelo-ai/sfx2.0/video-to-video' as const
export const MIRELO_SFX_20_DEFAULT_AUDIO_FORMAT = 'wav' as const
export const MIRELO_SFX_20_DEFAULT_PRESERVE_SPEECH = true
export const MIRELO_SFX_20_DEFAULT_RETURN_SPEECH = false

export const MireloSfx20Modes = ['text-to-audio', 'video-to-audio', 'video-to-video'] as const
export const MireloSfx20ModeSchema = z.enum(MireloSfx20Modes)
export const MireloSfx20AudioFormats = ['wav', 'mp3', 'aac', 'flac'] as const
export const MireloSfx20AudioFormatSchema = z.enum(MireloSfx20AudioFormats)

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

const OptionalText = (maxLength: number, minLength = 0) =>
  z.preprocess((value) => {
    if (value == null) return undefined
    if (typeof value !== 'string') return value
    const trimmed = value.trim()
    return trimmed.length === 0 ? undefined : trimmed
  }, (minLength > 0 ? z.string().min(minLength) : z.string()).max(maxLength).optional())

const OptionalDuration = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return finiteNumber(value) ?? value
}, z.number().finite().positive().optional())

const OptionalVideoDuration = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return finiteNumber(value) ?? value
}, z.number().finite().positive().optional())

const NumSamplesPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return MIRELO_SFX_20_NUM_SAMPLES_DEFAULT
  return safeInteger(value) ?? value
}, z.number().int().min(MIRELO_SFX_20_NUM_SAMPLES_MIN).max(MIRELO_SFX_20_NUM_SAMPLES_MAX).default(MIRELO_SFX_20_NUM_SAMPLES_DEFAULT))

const SeedPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().min(MIRELO_SFX_20_SEED_MIN).max(MIRELO_SFX_20_SEED_MAX).optional())

const BitratePreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().optional())

const ModePreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return value
}, MireloSfx20ModeSchema.optional())

const AudioFormatPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return MIRELO_SFX_20_DEFAULT_AUDIO_FORMAT
  return value
}, MireloSfx20AudioFormatSchema.default(MIRELO_SFX_20_DEFAULT_AUDIO_FORMAT))

const BooleanPreprocess = (fallback: boolean) =>
  z.preprocess((value) => {
    if (value == null || value === '') return fallback
    return value
  }, z.boolean().default(fallback))

export const MireloSfx20GenerationInputSchema = z
  .object({
    prompt: OptionalText(MIRELO_SFX_20_PROMPT_MAX_LENGTH),
    negativePrompt: OptionalText(MIRELO_SFX_20_NEGATIVE_PROMPT_MAX_LENGTH),
    videoAssetId: z.string().uuid().optional(),
    mode: ModePreprocess,
    duration: OptionalDuration,
    numSamples: NumSamplesPreprocess,
    seed: SeedPreprocess,
    uploadAudioFormat: AudioFormatPreprocess,
    uploadAudioBitrateKbps: BitratePreprocess,
    preserveSpeech: BooleanPreprocess(MIRELO_SFX_20_DEFAULT_PRESERVE_SPEECH),
    returnSpeech: BooleanPreprocess(MIRELO_SFX_20_DEFAULT_RETURN_SPEECH),
    videoDurationSeconds: OptionalVideoDuration,
  })
  .superRefine((data, ctx) => {
    const mode = mireloSfx20Mode(data)
    if (data.mode && data.mode !== mode) {
      ctx.addIssue({
        code: 'custom',
        path: ['mode'],
        message: 'Mode does not match the provided inputs',
      })
    }
    if (mode === 'text-to-audio') {
      if (!data.prompt || data.prompt.length < MIRELO_SFX_20_PROMPT_MIN_LENGTH) {
        ctx.addIssue({
          code: 'custom',
          path: ['prompt'],
          message: 'A prompt is required for text-to-audio',
        })
      }
      if (data.videoAssetId) {
        ctx.addIssue({
          code: 'custom',
          path: ['videoAssetId'],
          message: 'Text-to-audio does not take a video',
        })
      }
    } else if (!data.videoAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['videoAssetId'],
        message: 'A video is required for video-to-audio and video-to-video',
      })
    }
    const bounds = mireloSfx20DurationBounds(mode)
    if (data.duration != null && (data.duration < bounds.min || data.duration > bounds.max)) {
      ctx.addIssue({
        code: 'custom',
        path: ['duration'],
        message: `Duration must be ${bounds.min} to ${bounds.max} seconds`,
      })
    }
    if (data.videoDurationSeconds != null && data.videoDurationSeconds < MIRELO_SFX_20_VIDEO_MIN_SECONDS) {
      ctx.addIssue({
        code: 'custom',
        path: ['videoDurationSeconds'],
        message: 'Video must be at least 1 second',
      })
    }
    if (data.uploadAudioBitrateKbps != null) {
      if (mode === 'video-to-video' || data.uploadAudioFormat === 'wav' || data.uploadAudioFormat === 'flac') {
        ctx.addIssue({
          code: 'custom',
          path: ['uploadAudioBitrateKbps'],
          message: 'Bitrate is only valid for mp3 or aac audio output',
        })
      } else if (data.uploadAudioFormat === 'mp3') {
        if (!MireloSfx20Mp3Bitrates.includes(data.uploadAudioBitrateKbps as (typeof MireloSfx20Mp3Bitrates)[number])) {
          ctx.addIssue({
            code: 'custom',
            path: ['uploadAudioBitrateKbps'],
            message: 'MP3 bitrate must be one of the published kbps steps',
          })
        }
      } else if (
        data.uploadAudioBitrateKbps < MIRELO_SFX_20_AAC_BITRATE_MIN ||
        data.uploadAudioBitrateKbps > MIRELO_SFX_20_AAC_BITRATE_MAX
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['uploadAudioBitrateKbps'],
          message: 'AAC bitrate must be 32 to 256',
        })
      }
    }
    if (mode !== 'video-to-audio' && data.returnSpeech === true) {
      ctx.addIssue({
        code: 'custom',
        path: ['returnSpeech'],
        message: 'returnSpeech is only valid for video-to-audio',
      })
    }
  })
export type MireloSfx20GenerationInput = z.infer<typeof MireloSfx20GenerationInputSchema>

export function mireloSfx20Mode(input: {
  mode?: unknown
  videoAssetId?: unknown
}): MireloSfx20Mode {
  const videoAssetId = typeof input.videoAssetId === 'string' ? input.videoAssetId : ''
  if (input.mode === 'video-to-video') return 'video-to-video'
  if (input.mode === 'video-to-audio') return 'video-to-audio'
  if (input.mode === 'text-to-audio') return 'text-to-audio'
  return videoAssetId.length > 0 ? 'video-to-audio' : 'text-to-audio'
}

export function mireloSfx20FalModelId(mode: MireloSfx20Mode): string {
  if (mode === 'video-to-video') return MIRELO_SFX_20_FAL_VIDEO_TO_VIDEO
  if (mode === 'video-to-audio') return MIRELO_SFX_20_FAL_VIDEO_TO_AUDIO
  return MIRELO_SFX_20_FAL_TEXT_TO_AUDIO
}

function parsedMireloSfx20Input(input: unknown): MireloSfx20GenerationInput | Record<string, unknown> {
  const parsed = MireloSfx20GenerationInputSchema.safeParse(input)
  return parsed.success ? parsed.data : ((input ?? {}) as Record<string, unknown>)
}

function durationOf(input: { mode: MireloSfx20Mode; duration?: unknown }): number {
  const duration = finiteNumber(input.duration)
  return duration != null ? duration : mireloSfx20DurationBounds(input.mode).fallback
}

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'mode',
    label: 'paramLabel.mode',
    options: MireloSfx20Modes,
    defaultOption: 'text-to-audio',
  },
  {
    type: 'number',
    key: 'duration',
    label: 'paramLabel.duration',
    min: 0.1,
    max: 600,
    step: 0.1,
    defaultValue: MIRELO_SFX_20_TEXT_DURATION_DEFAULT,
  },
  {
    type: 'number',
    key: 'numSamples',
    label: 'paramLabel.numSamples',
    min: MIRELO_SFX_20_NUM_SAMPLES_MIN,
    max: MIRELO_SFX_20_NUM_SAMPLES_MAX,
    step: 1,
    defaultValue: MIRELO_SFX_20_NUM_SAMPLES_DEFAULT,
  },
  {
    type: 'number',
    key: 'seed',
    label: 'paramLabel.seed',
    min: MIRELO_SFX_20_SEED_MIN,
    max: MIRELO_SFX_20_SEED_MAX,
    step: 1,
    optional: true,
  },
  {
    type: 'string',
    key: 'negativePrompt',
    label: 'paramLabel.negativePrompt',
    optional: true,
  },
  {
    type: 'select',
    key: 'uploadAudioFormat',
    label: 'paramLabel.uploadAudioFormat',
    options: MireloSfx20AudioFormats,
    defaultOption: MIRELO_SFX_20_DEFAULT_AUDIO_FORMAT,
  },
  {
    type: 'number',
    key: 'uploadAudioBitrateKbps',
    label: 'paramLabel.uploadAudioBitrateKbps',
    min: 32,
    max: 320,
    step: 1,
    optional: true,
  },
  {
    type: 'boolean',
    key: 'preserveSpeech',
    label: 'paramLabel.preserveSpeech',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'boolean',
    key: 'returnSpeech',
    label: 'paramLabel.returnSpeech',
    booleanPresentation: 'toggle-inline',
  },
]

export function getMireloSfx20ModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.mireloSfx20.promptLength',
      labelParams: {
        minLength: MIRELO_SFX_20_PROMPT_MIN_LENGTH,
        maxLength: MIRELO_SFX_20_PROMPT_MAX_LENGTH,
      },
    },
    {
      labelKey: 'modelLimitation.mireloSfx20.negativePromptLength',
      labelParams: { maxLength: MIRELO_SFX_20_NEGATIVE_PROMPT_MAX_LENGTH },
    },
    {
      labelKey: 'modelLimitation.mireloSfx20.textDuration',
      labelParams: { minSeconds: 0.1, maxSeconds: 600, defaultSeconds: 30 },
    },
    {
      labelKey: 'modelLimitation.mireloSfx20.videoDuration',
      labelParams: { minSeconds: 1, maxSeconds: 600, defaultSeconds: 10 },
    },
    {
      labelKey: 'modelLimitation.mireloSfx20.videoLimits',
      labelParams: {
        minSeconds: MIRELO_SFX_20_VIDEO_MIN_SECONDS,
        maxFileSizeBytes: MIRELO_SFX_20_VIDEO_MAX_FILE_BYTES,
      },
    },
    {
      labelKey: 'modelLimitation.mireloSfx20.numSamples',
      labelParams: {
        min: MIRELO_SFX_20_NUM_SAMPLES_MIN,
        max: MIRELO_SFX_20_NUM_SAMPLES_MAX,
      },
    },
    { labelKey: 'modelLimitation.mireloSfx20.audioFormats' },
    { labelKey: 'modelLimitation.mireloSfx20.bitrate' },
  ]
}

export const MIRELO_SFX_20_FEATURE: GenerationFeatureConfig<
  typeof MireloSfx20GenerationInputSchema,
  'mirelo-sfx-2-0'
> = {
  featureId: 'mirelo-sfx-2-0',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'mirelo-sfx-2-0',
  displayName: 'Mirelo SFX 2.0',
  description: 'nodeDesc.mireloSfx20',
  outputAssetType: 'audio',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt.mireloSfx20',
      video: 'handleDesc.videoInput.mireloSfx20',
    },
    output: 'handleDesc.outputAudio.mireloSfx20',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions(context) {
    const mode = mireloSfx20Mode({
      mode: context.input?.mode ?? context.params?.mode,
      videoAssetId: context.input?.videoAssetId ?? context.params?.videoAssetId,
    })
    return PARAMS.filter((param) => {
      if (param.key === 'preserveSpeech') return mode !== 'text-to-audio'
      if (param.key === 'returnSpeech') return mode === 'video-to-audio'
      if (param.key === 'uploadAudioFormat' || param.key === 'uploadAudioBitrateKbps') {
        return mode !== 'video-to-video'
      }
      return true
    }).map((param) => {
      if (param.type !== 'number' || param.key !== 'duration') return param
      const bounds = mireloSfx20DurationBounds(mode)
      return { ...param, min: bounds.min, max: bounds.max, defaultValue: bounds.fallback }
    })
  },
  falModels: {
    textToImage: MIRELO_SFX_20_FAL_TEXT_TO_AUDIO,
    imageToImage: MIRELO_SFX_20_FAL_VIDEO_TO_AUDIO,
  },
  generationInputSchema: MireloSfx20GenerationInputSchema,
  providerPayloadAdapter: 'mirelo-sfx-2-0',
  inputRestrictions: {
    prompt: {
      minLength: 0,
      maxLength: MIRELO_SFX_20_PROMPT_MAX_LENGTH,
    },
    video: MIRELO_SFX_20_VIDEO_INPUT_RESTRICTIONS,
  },
  resolveInputRestrictions(input) {
    const mode = mireloSfx20Mode(input)
    return {
      prompt: {
        minLength: mode === 'text-to-audio' ? MIRELO_SFX_20_PROMPT_MIN_LENGTH : 0,
        maxLength: MIRELO_SFX_20_PROMPT_MAX_LENGTH,
      },
      video: MIRELO_SFX_20_VIDEO_INPUT_RESTRICTIONS,
    }
  },
  getModelLimitationItems: getMireloSfx20ModelLimitationItems,
  getFalModelId(input) {
    return mireloSfx20FalModelId(mireloSfx20Mode(parsedMireloSfx20Input(input)))
  },
  buildFalPayload(input) {
    const data = parsedMireloSfx20Input(input) as MireloSfx20GenerationInput
    const mode = mireloSfx20Mode(data)
    const duration = durationOf({ mode, duration: data.duration })
    const payload: Record<string, unknown> = {
      duration,
      num_samples: data.numSamples ?? MIRELO_SFX_20_NUM_SAMPLES_DEFAULT,
      ...(data.seed != null ? { seed: data.seed } : {}),
      ...(data.negativePrompt ? { negative_prompt: data.negativePrompt } : {}),
    }
    if (mode === 'text-to-audio') {
      return {
        ...payload,
        prompt: data.prompt,
        upload_audio_format: data.uploadAudioFormat ?? MIRELO_SFX_20_DEFAULT_AUDIO_FORMAT,
        ...(data.uploadAudioBitrateKbps != null ? { upload_audio_bitrate_kbps: data.uploadAudioBitrateKbps } : {}),
      }
    }
    const videoPayload: Record<string, unknown> = {
      ...payload,
      videoAssetId: data.videoAssetId,
      ...(data.prompt ? { prompt: data.prompt } : {}),
      preserve_speech: data.preserveSpeech ?? MIRELO_SFX_20_DEFAULT_PRESERVE_SPEECH,
    }
    if (mode === 'video-to-video') return videoPayload
    return {
      ...videoPayload,
      upload_audio_format: data.uploadAudioFormat ?? MIRELO_SFX_20_DEFAULT_AUDIO_FORMAT,
      ...(data.uploadAudioBitrateKbps != null ? { upload_audio_bitrate_kbps: data.uploadAudioBitrateKbps } : {}),
      return_speech: data.returnSpeech ?? MIRELO_SFX_20_DEFAULT_RETURN_SPEECH,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const data = parsedMireloSfx20Input(input)
    const mode = mireloSfx20Mode(data)
    return mireloSfx20CostUsd({
      mode,
      duration: finiteNumber(data.duration),
      videoDurationSeconds: finiteNumber(data.videoDurationSeconds),
      numSamples: data.numSamples,
    })
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.mireloSfx20.perSecond',
        price: MIRELO_SFX_20_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'negativePrompt',
      'videoAssetId',
      'mode',
      'duration',
      'numSamples',
      'seed',
      'uploadAudioFormat',
      'uploadAudioBitrateKbps',
      'preserveSpeech',
      'returnSpeech',
    ],
  },
}

export { MIRELO_SFX_20_VIDEO_DURATION_DEFAULT }
