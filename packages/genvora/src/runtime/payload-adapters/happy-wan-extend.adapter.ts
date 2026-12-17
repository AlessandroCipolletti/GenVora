import {
  HAPPY_WAN_EXTEND_DEFAULT_RESOLUTION,
  resolveHappyWanExtendFalDuration,
} from '../../registry/features/happy-wan-extend.js'
import type { ProviderPayloadAdaptContext, ProviderPayloadAdaptResult, ProviderPayloadAdapter } from './types.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((url): url is string => typeof url === 'string' && url.length > 0)
}

/**
 * Extend-video uses video_url plus reference_video_urls.
 * The shared resolver emits video_url and video_urls.
 */
export class HappyWanExtendProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'happy-wan-extend'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'happy-wan-extend'
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { payload } = context
    const {
      video_urls,
      image_urls: _imageUrls,
      audio_urls: _audioUrls,
      referenceVideoAssetIds: _referenceVideoAssetIds,
      videoAssetId: _videoAssetId,
      videoDurationSeconds: _videoDurationSeconds,
      referenceVideoTotalDurationSeconds: _referenceVideoTotalDurationSeconds,
      ...rest
    } = payload

    const resolution =
      rest.resolution === '480p' || rest.resolution === '720p' || rest.resolution === '1080p'
        ? rest.resolution
        : HAPPY_WAN_EXTEND_DEFAULT_RESOLUTION

    const next: Record<string, unknown> = {
      ...rest,
      duration: resolveHappyWanExtendFalDuration(payload.duration),
      resolution,
      audio: payload.audio !== false,
    }

    const referenceVideoUrls = stringUrls(video_urls)
    if (referenceVideoUrls.length > 0) {
      next.reference_video_urls = referenceVideoUrls
    }

    return { payload: next, meta: { strategy: this.id } }
  }
}
