import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class GrokImagineVideo15ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'grok-imagine-video-1-5'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'grok-imagine-video-1-5' ||
      context.modelId.includes('grok-imagine-video/v1.5')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { payload } = context
    const imageUrl =
      typeof payload.image_url === 'string'
        ? payload.image_url
        : typeof payload.first_frame_url === 'string'
          ? payload.first_frame_url
          : undefined
    const {
      first_frame_url: _ff,
      firstFrameAssetId: _ffa,
      image_urls: _ius,
      ...rest
    } = payload
    return {
      payload: {
        ...rest,
        ...(imageUrl && { image_url: imageUrl }),
      },
      meta: { strategy: this.id },
    }
  }
}
