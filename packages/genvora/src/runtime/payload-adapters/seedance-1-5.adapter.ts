import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class Seedance15ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'seedance-1-5'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'seedance-1-5' ||
      context.modelId.includes('seedance/v1.5/pro')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const startImageUrl =
      typeof payload.image_url === 'string'
        ? payload.image_url
        : typeof payload.first_frame_url === 'string'
          ? payload.first_frame_url
          : undefined
    const endImageUrl =
      typeof payload.last_frame_url === 'string'
        ? payload.last_frame_url
        : undefined
    const {
      first_frame_url: _ff,
      last_frame_url: _lf,
      firstFrameAssetId: _ffa,
      lastFrameAssetId: _lfa,
      image_urls: _ius,
      ...rest
    } = payload
    if (modelId.includes('/image-to-video') && startImageUrl) {
      return {
        payload: {
          ...rest,
          image_url: startImageUrl,
          ...(endImageUrl && { end_image_url: endImageUrl }),
        },
        meta: { strategy: this.id, mappedEndImage: Boolean(endImageUrl) },
      }
    }
    return { payload: rest, meta: { strategy: this.id } }
  }
}
