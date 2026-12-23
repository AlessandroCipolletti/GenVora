import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'
import {
  FLUX_3_MAX_DURATION_MAX_SECONDS,
  FLUX_3_MAX_DURATION_MIN_SECONDS,
} from '../../registry/features/flux-3-max-fal-limits.js'

function durationOf(value: unknown): unknown {
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= FLUX_3_MAX_DURATION_MIN_SECONDS &&
    value <= FLUX_3_MAX_DURATION_MAX_SECONDS
  ) {
    return value
  }
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  const raw = trimmed.endsWith('s') ? trimmed.slice(0, -1) : trimmed
  const parsed = Number(raw)
  if (
    Number.isInteger(parsed) &&
    parsed >= FLUX_3_MAX_DURATION_MIN_SECONDS &&
    parsed <= FLUX_3_MAX_DURATION_MAX_SECONDS
  ) {
    return parsed
  }
  return value
}

function resolvedKeyframes(value: unknown): unknown {
  if (!Array.isArray(value)) return value
  const frames: Array<{ image_url: string; frame_index: number }> = []
  for (const item of value) {
    if (!item || typeof item !== 'object') return value
    const record = item as Record<string, unknown>
    const imageUrl = typeof record.image_url === 'string' ? record.image_url : ''
    const frameIndex = record.frame_index
    if (imageUrl.length === 0 || typeof frameIndex !== 'number' || !Number.isInteger(frameIndex)) return value
    frames.push({ image_url: imageUrl, frame_index: frameIndex })
  }
  return frames
}

/**
 * FLUX 3 Max image-to-video expects `image_url` and optional `end_image_url`.
 * Keyframes arrive as resolved `{ image_url, frame_index }` entries.
 */
export class Flux3MaxProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'flux-3-max'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'flux-3-max' || context.modelId.includes('blackforestlabs/flux-3-max/')
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      image_url,
      first_frame_url,
      last_frame_url,
      firstFrameAssetId: _firstFrameAssetId,
      lastFrameAssetId: _lastFrameAssetId,
      keyframes,
      generateAudio: _generateAudio,
      reasoningLevel: _reasoningLevel,
      aspectRatio: _aspectRatio,
      ...rest
    } = payload

    const next: Record<string, unknown> = {
      ...rest,
      duration: durationOf(payload.duration),
    }

    if (modelId.includes('keyframes-to-video')) {
      return {
        payload: {
          ...next,
          keyframes: resolvedKeyframes(keyframes),
        },
        meta: { strategy: this.id, mode: 'keyframes-to-video' },
      }
    }

    if (modelId.includes('image-to-video')) {
      const imageUrl =
        typeof image_url === 'string' && image_url.length > 0
          ? image_url
          : typeof first_frame_url === 'string' && first_frame_url.length > 0
            ? first_frame_url
            : undefined
      const endUrl = typeof last_frame_url === 'string' && last_frame_url.length > 0 ? last_frame_url : undefined
      return {
        payload: {
          ...next,
          ...(imageUrl ? { image_url: imageUrl } : {}),
          ...(endUrl ? { end_image_url: endUrl } : {}),
        },
        meta: { strategy: this.id, mode: 'image-to-video' },
      }
    }

    const {
      image_url: _imageUrl,
      first_frame_url: _firstFrameUrl,
      last_frame_url: _lastFrameUrl,
      end_image_url: _endImageUrl,
      keyframes: _keyframes,
      ...text
    } = next
    return { payload: text, meta: { strategy: this.id, mode: 'text-to-video' } }
  }
}
