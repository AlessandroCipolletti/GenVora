import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

/**
 * Sora 2 image-to-video expects image_url (singular).
 * The backend resolves referenceImageAssetIds to image_urls.
 * This adapter maps image_urls[0] to image_url.
 */
export class Sora2ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'sora-2-image-to-video'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'sora-2' ||
      context.feature.featureId === 'sora-2-pro' ||
      context.modelId.includes('sora-2/image-to-video')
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
