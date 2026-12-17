import {
  clampImageSizeToPixelBounds,
  computeImageSizeFromAspectRatio,
} from '../../registry/falImageSize.js'
import {
  SEEDREAM_5_PRO_MAX_SIDE_PX,
  SEEDREAM_5_PRO_MAX_TOTAL_PIXELS,
  SEEDREAM_5_PRO_MIN_TOTAL_PIXELS,
} from '../../registry/features/seedream-5-pro.js'
import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class Seedream5ProProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'seedream-5-pro-custom-image-size'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'seedream-5-pro' ||
      context.modelId.includes('seedream/v5/pro')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const aspectRatioRaw =
      typeof context.input.aspectRatio === 'string'
        ? context.input.aspectRatio
        : typeof context.input.aspect_ratio === 'string'
          ? context.input.aspect_ratio
          : undefined
    const aspectRatio =
      typeof aspectRatioRaw === 'string' && aspectRatioRaw.includes(':')
        ? aspectRatioRaw
        : '9:16'

    const rawSize = computeImageSizeFromAspectRatio(
      aspectRatio,
      SEEDREAM_5_PRO_MAX_SIDE_PX,
    )
    const imageSize = clampImageSizeToPixelBounds(
      rawSize.width,
      rawSize.height,
      SEEDREAM_5_PRO_MIN_TOTAL_PIXELS,
      SEEDREAM_5_PRO_MAX_TOTAL_PIXELS,
    )

    return {
      payload: {
        ...context.payload,
        image_size: imageSize,
      },
      meta: {
        strategy: this.id,
        aspectRatio,
        imageSize,
      },
    }
  }
}
