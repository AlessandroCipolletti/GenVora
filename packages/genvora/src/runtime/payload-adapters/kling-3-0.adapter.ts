import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class Kling30ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'kling-3-0-image-to-video'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'kling-3-0' ||
      context.modelId.includes('kling-video/v3/') ||
      context.modelId.includes('kling-video/v3/standard/image-to-video') ||
      context.modelId.includes('kling-video/v3/pro/image-to-video')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const payload = context.payload
    const startImageUrl =
      typeof payload.first_frame_url === 'string'
        ? payload.first_frame_url
        : typeof payload.image_url === 'string'
          ? payload.image_url
          : Array.isArray(payload.image_urls) && payload.image_urls.length > 0
            ? (payload.image_urls[0] as string)
            : undefined
    const endImageUrl =
      typeof payload.last_frame_url === 'string'
        ? payload.last_frame_url
        : undefined

    if (!startImageUrl) {
      return { payload }
    }

    const {
      image_url: _iu,
      image_urls: _ius,
      first_frame_url: _ffu,
      last_frame_url: _lfu,
      firstFrameAssetId: _ffa,
      lastFrameAssetId: _lfa,
      referenceImageAssetIds: _ria,
      ...rest
    } = payload

    return {
      payload: {
        ...rest,
        start_image_url: startImageUrl,
        ...(endImageUrl && { end_image_url: endImageUrl }),
      },
      meta: {
        strategy: this.id,
        mappedStartImage: true,
        mappedEndImage: Boolean(endImageUrl),
      },
    }
  }
}
