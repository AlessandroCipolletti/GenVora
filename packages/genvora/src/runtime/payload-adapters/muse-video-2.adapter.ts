import {
  MUSE_VIDEO_2_DEFAULT_ASPECT_RATIO,
  MUSE_VIDEO_2_FAL_IMAGE_TO_VIDEO,
  MUSE_VIDEO_2_FAL_REFERENCE_TO_VIDEO,
  MUSE_VIDEO_2_FAL_VIDEO_TO_VIDEO,
  MUSE_VIDEO_2_RESOLUTION,
  resolveMuseVideo2FalDuration,
} from '../../registry/features/muse-video-2.js'
import type { ProviderPayloadAdaptContext, ProviderPayloadAdaptResult, ProviderPayloadAdapter } from './types.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((url): url is string => typeof url === 'string' && url.length > 0)
}

/**
 * Muse Video 2 routes use different media field names.
 * The shared resolver emits image_urls / video_urls / audio_urls and frame urls.
 */
export class MuseVideo2ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'muse-video-2'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'muse-video-2'
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      image_url,
      image_urls,
      video_urls,
      audio_urls,
      first_frame_url,
      last_frame_url: _lastFrameUrl,
      aspect_ratio,
      referenceImageAssetIds: _referenceImageAssetIds,
      referenceVideoAssetIds: _referenceVideoAssetIds,
      referenceAudioAssetIds: _referenceAudioAssetIds,
      firstFrameAssetId: _firstFrameAssetId,
      lastFrameAssetId: _lastFrameAssetId,
      referenceVideoTotalDurationSeconds: _referenceVideoTotalDurationSeconds,
      ...rest
    } = payload

    const next: Record<string, unknown> = {
      ...rest,
      duration: resolveMuseVideo2FalDuration(payload.duration),
      resolution: MUSE_VIDEO_2_RESOLUTION,
    }

    if (aspect_ratio === 'auto') {
      if (modelId !== MUSE_VIDEO_2_FAL_IMAGE_TO_VIDEO && modelId !== MUSE_VIDEO_2_FAL_VIDEO_TO_VIDEO) {
        next.aspect_ratio = MUSE_VIDEO_2_DEFAULT_ASPECT_RATIO
      }
    } else if (typeof aspect_ratio === 'string' && aspect_ratio.length > 0) {
      next.aspect_ratio = aspect_ratio
    }

    if (modelId === MUSE_VIDEO_2_FAL_IMAGE_TO_VIDEO) {
      const startImageUrl =
        typeof image_url === 'string' && image_url.length > 0
          ? image_url
          : typeof first_frame_url === 'string' && first_frame_url.length > 0
            ? first_frame_url
            : undefined
      if (startImageUrl) {
        next.image_url = startImageUrl
      }
      return { payload: next, meta: { strategy: this.id } }
    }

    if (modelId === MUSE_VIDEO_2_FAL_REFERENCE_TO_VIDEO || modelId === MUSE_VIDEO_2_FAL_VIDEO_TO_VIDEO) {
      const referenceImageUrls = stringUrls(image_urls)
      const referenceAudioUrls = stringUrls(audio_urls)
      const videoUrls = stringUrls(video_urls)
      if (referenceImageUrls.length > 0) {
        next.reference_image_urls = referenceImageUrls
      }
      if (referenceAudioUrls.length > 0) {
        next.reference_audio_urls = referenceAudioUrls
      }
      if (modelId === MUSE_VIDEO_2_FAL_VIDEO_TO_VIDEO && videoUrls.length > 0) {
        next.video_urls = videoUrls
      }
      return { payload: next, meta: { strategy: this.id } }
    }

    return { payload: next, meta: { strategy: this.id } }
  }
}
