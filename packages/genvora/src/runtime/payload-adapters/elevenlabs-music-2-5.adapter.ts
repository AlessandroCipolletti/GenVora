import {
  ELEVENLABS_MUSIC_25_AUDIO_WINDOW_MS_MAX,
  ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MAX,
  ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MIN,
  ELEVENLABS_MUSIC_25_DEFAULT_AUDIO_START_MS,
  ELEVENLABS_MUSIC_25_DEFAULT_OUTPUT_FORMAT,
  ELEVENLABS_MUSIC_25_LENGTH_MS_MAX,
  ELEVENLABS_MUSIC_25_LENGTH_MS_MIN,
  ELEVENLABS_MUSIC_25_SEED_MAX,
  ELEVENLABS_MUSIC_25_SEED_MIN,
  ElevenLabsMusic25ContextAdherence,
  ElevenLabsMusic25OutputFormats,
  ElevenLabsMusic25ReferenceStrengths,
} from '../../registry/features/elevenlabs-music-2-5-fal-limits.js'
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

function safeInteger(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmedValue = value.trim()
  if (!/^-?\d+$/.test(trimmedValue)) return undefined
  const parsed = Number(trimmedValue)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function enumValue<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

function styleList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim())
}

function adaptReference(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object') return undefined
  const record = value as Record<string, unknown>
  const audioUrl = stringUrl(record.audio_url)
  if (!audioUrl) return undefined
  const startMs = Math.max(0, safeInteger(record.start_ms) ?? ELEVENLABS_MUSIC_25_DEFAULT_AUDIO_START_MS)
  const rawEnd = safeInteger(record.end_ms)
  const endMs =
    rawEnd != null && rawEnd > startMs
      ? Math.min(rawEnd, startMs + ELEVENLABS_MUSIC_25_AUDIO_WINDOW_MS_MAX)
      : undefined
  const strength =
    typeof record.strength === 'string' &&
    (ElevenLabsMusic25ReferenceStrengths as readonly string[]).includes(record.strength)
      ? record.strength
      : undefined
  return {
    audio_url: audioUrl,
    start_ms: startMs,
    ...(endMs != null ? { end_ms: endMs } : {}),
    ...(strength ? { strength } : {}),
  }
}

function adaptPlan(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object') return undefined
  const chunks = (value as { chunks?: unknown }).chunks
  if (!Array.isArray(chunks)) return undefined
  return {
    chunks: chunks.flatMap((chunk) => {
      if (!chunk || typeof chunk !== 'object') return []
      const record = chunk as Record<string, unknown>
      const text = trimmed(record.text)
      const duration = safeInteger(record.duration_ms)
      const positive = styleList(record.positive_styles)
      if (!text || duration == null || !positive) return []
      const clampedDuration = clamp(
        duration,
        ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MIN,
        ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MAX,
      )
      const negative = styleList(record.negative_styles)
      const adherence =
        typeof record.context_adherence === 'string' &&
        (ElevenLabsMusic25ContextAdherence as readonly string[]).includes(record.context_adherence)
          ? record.context_adherence
          : undefined
      const reference = adaptReference(record.audio_reference)
      return [
        {
          text,
          duration_ms: clampedDuration,
          positive_styles: positive,
          ...(negative ? { negative_styles: negative } : {}),
          ...(adherence ? { context_adherence: adherence } : {}),
          ...(reference ? { audio_reference: reference } : {}),
        },
      ]
    }),
  }
}

/**
 * ElevenLabs Music 2.5 sends a prompt or a composition plan.
 * Host ids, camelCase fields, and leftover keys stay off the payload.
 * Safety checking stays on.
 */
export class ElevenLabsMusic25ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'elevenlabs-music-2-5'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'elevenlabs-music-2-5' || context.modelId.includes('elevenlabs/music/v2.5')
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { payload } = context
    const prompt = trimmed(payload.prompt)
    const plan = adaptPlan(payload.composition_plan)
    const length = safeInteger(payload.music_length_ms)
    const seed = safeInteger(payload.seed)
    return {
      payload: {
        ...(prompt ? { prompt } : {}),
        ...(plan ? { composition_plan: plan } : {}),
        ...(length != null && !plan
          ? { music_length_ms: clamp(length, ELEVENLABS_MUSIC_25_LENGTH_MS_MIN, ELEVENLABS_MUSIC_25_LENGTH_MS_MAX) }
          : {}),
        ...(!plan
          ? { force_instrumental: payload.force_instrumental === true || payload.force_instrumental === 'true' }
          : {}),
        ...(seed != null && plan
          ? { seed: clamp(seed, ELEVENLABS_MUSIC_25_SEED_MIN, ELEVENLABS_MUSIC_25_SEED_MAX) }
          : {}),
        output_format: enumValue(
          payload.output_format,
          ElevenLabsMusic25OutputFormats,
          ELEVENLABS_MUSIC_25_DEFAULT_OUTPUT_FORMAT,
        ),
        enable_safety_checker: true,
      },
      meta: { strategy: this.id, mode: plan ? 'composition-plan' : 'prompt' },
    }
  }
}
