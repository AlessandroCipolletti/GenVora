import { resolveWanFalDurationSeconds } from '../../registry/features/wan-3-0-common.js'
import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (url): url is string => typeof url === 'string' && url.length > 0,
  )
}

/**
 * Wan 3.0 and Wan 3.0 Prime expect route-specific media field names.
 * The shared resolver emits image_urls / video_urls / audio_urls and frame urls.
 */
export class Wan30ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'wan-3-0'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'wan-3-0' ||
      context.feature.featureId === 'wan-3-0-prime'
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const duration = resolveWanFalDurationSeconds(payload.duration)
    const enableThinking =
      payload.enable_thinking === true ||
      payload.enableAdvancedReasoning === true
    const {
      image_url,
      image_urls,
      video_urls,
      audio_urls,
      first_frame_url,
      last_frame_url,
      referenceImageAssetIds: _referenceImageAssetIds,
      referenceVideoAssetIds: _referenceVideoAssetIds,
      referenceAudioAssetIds: _referenceAudioAssetIds,
      firstFrameAssetId: _firstFrameAssetId,
      lastFrameAssetId: _lastFrameAssetId,
      file_url: _fileUrl,
      web_url: _webUrl,
      enableAdvancedReasoning: _enableAdvancedReasoning,
      ...rest
    } = payload

    const next: Record<string, unknown> = {
      ...rest,
      duration,
      audio: true,
      enable_thinking: enableThinking,
    }

    if (modelId.includes('/reference-to-video')) {
      const referenceImageUrls = stringUrls(image_urls)
      const referenceVideoUrls = stringUrls(video_urls)
      const referenceAudioUrls = stringUrls(audio_urls)
      if (referenceImageUrls.length > 0) {
        next.reference_image_urls = referenceImageUrls
      }
      if (referenceVideoUrls.length > 0) {
        next.reference_video_urls = referenceVideoUrls
      }
      if (referenceAudioUrls.length > 0) {
        next.reference_audio_urls = referenceAudioUrls
      }
      return { payload: next, meta: { strategy: this.id } }
    }

    if (modelId.includes('/image-to-video')) {
      const startImageUrl =
        typeof image_url === 'string' && image_url.length > 0
          ? image_url
          : typeof first_frame_url === 'string' && first_frame_url.length > 0
            ? first_frame_url
            : undefined
      const endImageUrl =
        typeof last_frame_url === 'string' && last_frame_url.length > 0
          ? last_frame_url
          : undefined
      if (startImageUrl) next.start_image_url = startImageUrl
      if (endImageUrl) next.end_image_url = endImageUrl
      return { payload: next, meta: { strategy: this.id } }
    }

    return { payload: next, meta: { strategy: this.id } }
  }
}
