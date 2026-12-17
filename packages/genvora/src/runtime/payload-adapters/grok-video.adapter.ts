import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

/**
 * Grok Imagine Video image-to-video expects image_url (singular).
 * The backend resolves referenceImageAssetIds to image_urls.
 * This adapter maps image_urls[0] to image_url.
 */
export class GrokVideoProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'grok-video-image-to-video'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'grok-video' ||
      context.modelId.includes('grok-imagine-video/image-to-video')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const payload = context.payload
    const imageUrls = payload.image_urls as string[] | undefined
    const firstUrl =
      typeof payload.image_url === 'string'
        ? payload.image_url
        : Array.isArray(imageUrls) && imageUrls.length > 0
          ? (imageUrls[0] as string)
          : undefined

    if (!firstUrl) {
      return { payload }
    }

    const { image_urls: _ius, referenceImageAssetIds: _ria, ...rest } = payload

    return {
      payload: {
        ...rest,
        image_url: firstUrl,
      },
      meta: {
        strategy: this.id,
        mappedImageUrl: true,
      },
    }
  }
}
