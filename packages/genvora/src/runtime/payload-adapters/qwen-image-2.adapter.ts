import {
  clampImageSizeToPixelBounds,
  computeImageSizeFromAspectRatio,
} from '../../registry/falImageSize.js'
import {
  QWEN_IMAGE_2_MAX_TOTAL_PIXELS,
  QWEN_IMAGE_2_MIN_TOTAL_PIXELS,
} from '../../registry/features/qwen-image-2.js'
import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class QwenImage2ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'qwen-image-2-payload'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'qwen-image-2' ||
      context.modelId.includes('qwen-image-2')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const aspectRatio =
      typeof context.input.aspectRatio === 'string'
        ? context.input.aspectRatio
        : typeof context.payload.aspectRatio === 'string'
          ? context.payload.aspectRatio
          : '9:16'

    const rawSize = computeImageSizeFromAspectRatio(aspectRatio, 2048)
    const imageSize = clampImageSizeToPixelBounds(
      rawSize.width,
      rawSize.height,
      QWEN_IMAGE_2_MIN_TOTAL_PIXELS,
      QWEN_IMAGE_2_MAX_TOTAL_PIXELS,
    )

    const {
      referenceImageAssetIds: _ria,
      aspectRatio: _ar,
      ...rest
    } = context.payload

    return {
      payload: {
        ...rest,
        image_size: imageSize,
        enable_prompt_expansion: rest.enable_prompt_expansion ?? true,
        enable_safety_checker: rest.enable_safety_checker ?? true,
        num_images: 1,
      },
      meta: { strategy: this.id, aspectRatio, imageSize },
    }
  }
}
