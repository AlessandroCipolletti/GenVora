import {
  MUSE_VIDEO_2_EXTEND_ASPECT_AUTO,
} from '../../registry/features/muse-video-2-extend.js'
import { MUSE_VIDEO_2_RESOLUTION, resolveMuseVideo2FalDuration } from '../../registry/features/muse-video-2.js'
import type { ProviderPayloadAdaptContext, ProviderPayloadAdaptResult, ProviderPayloadAdapter } from './types.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((url): url is string => typeof url === 'string' && url.length > 0)
}

/**
 * Continue-video uses video_url plus reference_image_urls and reference_audio_urls.
 * The shared resolver emits image_urls, audio_urls, and video_url.
 */
export class MuseVideo2ExtendProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'muse-video-2-extend'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'muse-video-2-extend'
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { payload } = context
    const {
      image_urls,
      audio_urls,
      video_urls: _videoUrls,
      aspect_ratio,
      referenceImageAssetIds: _referenceImageAssetIds,
      referenceAudioAssetIds: _referenceAudioAssetIds,
      videoAssetId: _videoAssetId,
      videoDurationSeconds: _videoDurationSeconds,
      ...rest
    } = payload

    const next: Record<string, unknown> = {
      ...rest,
      duration: resolveMuseVideo2FalDuration(payload.duration),
      resolution: MUSE_VIDEO_2_RESOLUTION,
    }

    if (
      typeof aspect_ratio === 'string' &&
      aspect_ratio.length > 0 &&
      aspect_ratio !== MUSE_VIDEO_2_EXTEND_ASPECT_AUTO
    ) {
      next.aspect_ratio = aspect_ratio
    }

    const referenceImageUrls = stringUrls(image_urls)
    const referenceAudioUrls = stringUrls(audio_urls)
    if (referenceImageUrls.length > 0) {
      next.reference_image_urls = referenceImageUrls
    }
    if (referenceAudioUrls.length > 0) {
      next.reference_audio_urls = referenceAudioUrls
    }

    return { payload: next, meta: { strategy: this.id } }
  }
}
