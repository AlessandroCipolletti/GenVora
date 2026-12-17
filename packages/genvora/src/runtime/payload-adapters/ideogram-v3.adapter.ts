import { mapAspectRatioToFalImageSize } from '../../registry/falImageSize.js'
import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class IdeogramV3ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'ideogram-v3-payload'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'ideogram-v3' ||
      context.modelId === 'fal-ai/ideogram/v3'
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const aspectRatio =
      typeof context.input.aspectRatio === 'string'
        ? context.input.aspectRatio
        : '9:16'
    const renderingSpeed =
      typeof context.input.renderingSpeed === 'string'
        ? context.input.renderingSpeed
        : typeof context.payload.rendering_speed === 'string'
          ? context.payload.rendering_speed
          : 'BALANCED'

    const imageSize = mapAspectRatioToFalImageSize(aspectRatio, 1024)
    const {
      referenceImageAssetIds: _ria,
      aspectRatio: _ar,
      ...rest
    } = context.payload

    return {
      payload: {
        ...rest,
        image_size: imageSize,
        rendering_speed: renderingSpeed,
        expand_prompt: rest.expand_prompt ?? true,
        num_images: 1,
      },
      meta: { strategy: this.id, aspectRatio, renderingSpeed, imageSize },
    }
  }
}
