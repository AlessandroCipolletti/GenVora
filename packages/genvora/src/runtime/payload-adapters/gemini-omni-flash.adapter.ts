import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

/**
 * Fal Gemini Omni Flash 1.1 expects:
 * - image-to-video: image_url + optional end_image_url
 * - reference-to-video: image_urls + reference_video_urls
 * The shared resolver emits first_frame_url / last_frame_url / video_urls.
 */
export class GeminiOmniFlashProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'gemini-omni-flash'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'gemini-omni-flash' ||
      context.feature.featureId === 'gemini-omni-flash-edit' ||
      context.modelId.includes('google/gemini-omni-flash/v1.1')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const {
      first_frame_url,
      last_frame_url,
      firstFrameAssetId: _firstFrameAssetId,
      lastFrameAssetId: _lastFrameAssetId,
      referenceImageAssetIds: _referenceImageAssetIds,
      referenceVideoAssetIds: _referenceVideoAssetIds,
      video_urls,
      ...rest
    } = context.payload

    const startImageUrl =
      typeof rest.image_url === 'string'
        ? rest.image_url
        : typeof first_frame_url === 'string'
          ? first_frame_url
          : undefined
    const endImageUrl =
      typeof last_frame_url === 'string' && last_frame_url.length > 0
        ? last_frame_url
        : undefined
    const referenceVideoUrls = Array.isArray(video_urls)
      ? video_urls.filter(
          (url): url is string => typeof url === 'string' && url.length > 0,
        )
      : []

    const payload: Record<string, unknown> = { ...rest }
    if (startImageUrl) {
      payload.image_url = startImageUrl
    }
    if (endImageUrl) {
      payload.end_image_url = endImageUrl
    }
    if (referenceVideoUrls.length > 0) {
      payload.reference_video_urls = referenceVideoUrls
    }

    return {
      payload,
      meta: {
        strategy: this.id,
        mappedStartImage: Boolean(startImageUrl),
        mappedEndImage: Boolean(endImageUrl),
        mappedReferenceVideos: referenceVideoUrls.length,
      },
    }
  }
}
