import {
  MIRELO_SFX_20_NUM_SAMPLES_DEFAULT,
  MIRELO_SFX_20_NUM_SAMPLES_MAX,
  MIRELO_SFX_20_NUM_SAMPLES_MIN,
  mireloSfx20DurationBounds,
} from '../../registry/features/mirelo-sfx-2-0-fal-limits.js'
import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrl(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function trimmed(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return text.length > 0 ? text : undefined
}

function audioFormat(value: unknown): 'wav' | 'mp3' | 'aac' | 'flac' {
  return value === 'mp3' || value === 'aac' || value === 'flac' || value === 'wav' ? value : 'wav'
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function safeInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : undefined
}

function clampDuration(value: number | undefined, textMode: boolean): number {
  const bounds = mireloSfx20DurationBounds(textMode ? 'text-to-audio' : 'video-to-audio')
  if (value == null) return bounds.fallback
  return Math.min(bounds.max, Math.max(bounds.min, value))
}

function clampSamples(value: number | undefined): number {
  if (value == null) return MIRELO_SFX_20_NUM_SAMPLES_DEFAULT
  return Math.min(MIRELO_SFX_20_NUM_SAMPLES_MAX, Math.max(MIRELO_SFX_20_NUM_SAMPLES_MIN, value))
}

/**
 * Mirelo SFX 2.0 text-to-audio sends prompt fields. Video endpoints send `video_url`
 * and `text_prompt`. Host ids, billing duration, and leftover keys stay off the payload.
 */
export class MireloSfx20ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'mirelo-sfx-2-0'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'mirelo-sfx-2-0' || context.modelId.includes('mirelo-ai/sfx2.0/')
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { payload, modelId } = context
    const prompt = trimmed(payload.prompt) ?? trimmed(payload.text_prompt)
    const negativePrompt = trimmed(payload.negative_prompt) ?? trimmed(payload.negativePrompt)
    const duration = finiteNumber(payload.duration)
    const numSamples = safeInteger(payload.num_samples)
    const seed = safeInteger(payload.seed)
    const textMode = modelId.endsWith('/text-to-audio')
    const common = {
      ...(negativePrompt ? { negative_prompt: negativePrompt } : {}),
      duration: clampDuration(duration, textMode),
      num_samples: clampSamples(numSamples),
      ...(seed != null ? { seed } : {}),
    }
    if (textMode) {
      const format = audioFormat(payload.upload_audio_format)
      const bitrate = safeInteger(payload.upload_audio_bitrate_kbps)
      return {
        payload: {
          ...(prompt ? { prompt } : {}),
          ...common,
          upload_audio_format: format,
          ...(bitrate != null && (format === 'mp3' || format === 'aac')
            ? { upload_audio_bitrate_kbps: bitrate }
            : {}),
        },
        meta: { strategy: this.id, mode: 'text-to-audio' },
      }
    }
    const videoUrl = stringUrl(payload.video_url)
    const videoCommon = {
      ...(videoUrl ? { video_url: videoUrl } : {}),
      ...(prompt ? { text_prompt: prompt } : {}),
      ...common,
      preserve_speech: payload.preserve_speech !== false,
    }
    if (modelId.endsWith('/video-to-video')) {
      return {
        payload: videoCommon,
        meta: { strategy: this.id, mode: 'video-to-video' },
      }
    }
    const format = audioFormat(payload.upload_audio_format)
    const bitrate = safeInteger(payload.upload_audio_bitrate_kbps)
    return {
      payload: {
        ...videoCommon,
        upload_audio_format: format,
        ...(bitrate != null && (format === 'mp3' || format === 'aac') ? { upload_audio_bitrate_kbps: bitrate } : {}),
        return_speech: payload.return_speech === true,
      },
      meta: { strategy: this.id, mode: 'video-to-audio' },
    }
  }
}
