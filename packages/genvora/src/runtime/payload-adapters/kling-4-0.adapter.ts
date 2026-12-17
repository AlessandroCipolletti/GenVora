import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class Kling40ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'kling-4-0'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'kling-4-0' ||
      context.feature.featureId === 'kling-4-0-flash' ||
      context.modelId.includes('kling/v4/')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context

    if (modelId.includes('reference-to-video')) {
      const startImageUrl =
        typeof payload.start_image_url === 'string'
          ? payload.start_image_url
          : typeof payload.first_frame_url === 'string'
            ? payload.first_frame_url
            : typeof payload.image_url === 'string'
              ? payload.image_url
              : undefined

      const {
        image_url: _iu,
        first_frame_url: _ff,
        last_frame_url: _lf,
        firstFrameAssetId: _ffa,
        lastFrameAssetId: _lfa,
        referenceImageAssetIds: _ria,
        referenceVideoAssetIds: _rva,
        referenceVideoTotalDurationSeconds: _rvt,
        ...rest
      } = payload

      return {
        payload: {
          ...rest,
          ...(startImageUrl && { start_image_url: startImageUrl }),
        },
        meta: {
          strategy: this.id,
          mode: 'reference-to-video',
          mappedStartImage: Boolean(startImageUrl),
        },
      }
    }

    const startImageUrl =
      typeof payload.first_frame_url === 'string'
        ? payload.first_frame_url
        : typeof payload.image_url === 'string'
          ? payload.image_url
          : undefined
    const endImageUrl =
      typeof payload.last_frame_url === 'string'
        ? payload.last_frame_url
        : undefined

    if (!startImageUrl) {
      return { payload, meta: { strategy: this.id, mode: 'text-to-video' } }
    }

    const {
      image_url: _iu,
      image_urls: _ius,
      first_frame_url: _ffu,
      last_frame_url: _lfu,
      firstFrameAssetId: _ffa,
      lastFrameAssetId: _lfa,
      referenceImageAssetIds: _ria,
      referenceVideoAssetIds: _rva,
      referenceVideoTotalDurationSeconds: _rvt,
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
        mode: 'image-to-video',
        mappedStartImage: true,
        mappedEndImage: Boolean(endImageUrl),
      },
    }
  }
}
