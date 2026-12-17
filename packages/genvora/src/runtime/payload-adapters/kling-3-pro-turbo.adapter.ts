import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class Kling3ProTurboProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'kling-3-turbo'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'kling-3-turbo' ||
      context.modelId.includes('kling-video/v3/turbo/')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const {
      first_frame_url: firstFrameUrl,
      last_frame_url: _lastFrameUrl,
      image_urls: _imageUrls,
      aspect_ratio: aspectRatio,
      firstFrameAssetId: _firstFrameAssetId,
      lastFrameAssetId: _lastFrameAssetId,
      referenceImageAssetIds: _referenceImageAssetIds,
      ...rest
    } = context.payload

    const imageUrl =
      typeof rest.image_url === 'string'
        ? rest.image_url
        : typeof firstFrameUrl === 'string'
          ? firstFrameUrl
          : undefined

    return {
      payload: {
        ...rest,
        ...(!imageUrl && typeof aspectRatio === 'string'
          ? { aspect_ratio: aspectRatio }
          : {}),
        ...(imageUrl && { image_url: imageUrl }),
      },
      meta: {
        strategy: this.id,
        keptImageUrl: Boolean(imageUrl),
      },
    }
  }
}
