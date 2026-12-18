import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((url): url is string => typeof url === 'string' && url.length > 0)
}

export class RecastProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'recast'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'recast-pro' ||
      context.feature.featureId === 'h3-max-recast' ||
      context.modelId === 'fal-ai/recast-pro' ||
      context.modelId.endsWith('/recast')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { payload } = context
    const {
      image_urls,
      video_url,
      videoAssetId: _videoAssetId,
      videoDurationSeconds: _videoDurationSeconds,
      referenceImageAssetIds: _referenceImageAssetIds,
      shotCount: _shotCount,
      prompt,
      ...rest
    } = payload
    const images = stringUrls(image_urls)
    const trimmed = typeof prompt === 'string' ? prompt.trim() : ''
    return {
      payload: {
        ...rest,
        ...(trimmed ? { prompt: trimmed } : {}),
        ...(typeof video_url === 'string' && video_url.length > 0 ? { video_url } : {}),
        ...(images.length > 0 ? { reference_image_urls: images } : {}),
      },
      meta: { strategy: this.id },
    }
  }
}
