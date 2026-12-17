import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class Kling26ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'kling-2-6-image-to-video'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'kling-2-6' ||
      context.modelId.includes('kling-video/v2.6/pro/image-to-video')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const startImageUrl =
      typeof context.payload.first_frame_url === 'string'
        ? context.payload.first_frame_url
        : typeof context.payload.image_url === 'string'
          ? context.payload.image_url
          : undefined
    const endImageUrl =
      typeof context.payload.last_frame_url === 'string'
        ? context.payload.last_frame_url
        : undefined

    if (!startImageUrl) {
      return { payload: context.payload }
    }

    const {
      image_url: _iu,
      first_frame_url: _ffu,
      last_frame_url: _lfu,
      firstFrameAssetId: _ffa,
      lastFrameAssetId: _lfa,
      referenceImageAssetIds: _ria,
      ...rest
    } = context.payload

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
