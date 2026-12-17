import { mapAspectRatioToFalImageSize } from '../../registry/falImageSize.js'
import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class Flux2ProProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'flux-2-pro-image-size'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'flux-2-pro' ||
      context.modelId.includes('flux-2-pro')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const aspectRatioRaw =
      typeof context.input.aspectRatio === 'string'
        ? context.input.aspectRatio
        : typeof context.payload.aspectRatio === 'string'
          ? context.payload.aspectRatio
          : '9:16'

    const hasRefs =
      Array.isArray(context.payload.image_urls) &&
      context.payload.image_urls.length > 0

    let imageSize: string | { width: number; height: number }
    if (aspectRatioRaw === 'auto' && hasRefs) {
      imageSize = 'auto'
    } else if (aspectRatioRaw === 'auto') {
      imageSize = mapAspectRatioToFalImageSize('9:16', 1024)
    } else {
      imageSize = mapAspectRatioToFalImageSize(aspectRatioRaw, 1024)
    }

    const {
      aspectRatio: _ar,
      referenceImageAssetIds: _ria,
      ...rest
    } = context.payload

    return {
      payload: {
        ...rest,
        image_size: imageSize,
      },
      meta: { strategy: this.id, aspectRatio: aspectRatioRaw, imageSize },
    }
  }
}
