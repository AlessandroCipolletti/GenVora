import { computeImageSizeFromAspectRatio } from '../../registry/falImageSize.js'
import { RECRAFT_V41_PRO_MAX_SIDE_PX } from '../../registry/features/recraft-v41-pro.js'
import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class RecraftV41ProProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'recraft-v41-pro-image-size'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'recraft-v41-pro' ||
      context.modelId.includes('recraft/v4.1/pro/text-to-image')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const aspectRatio =
      typeof context.input.aspectRatio === 'string'
        ? context.input.aspectRatio
        : '9:16'
    const imageSize = computeImageSizeFromAspectRatio(
      aspectRatio,
      RECRAFT_V41_PRO_MAX_SIDE_PX,
    )

    return {
      payload: {
        ...context.payload,
        image_size: imageSize,
        enable_safety_checker: true,
      },
      meta: { strategy: this.id, aspectRatio, imageSize },
    }
  }
}
