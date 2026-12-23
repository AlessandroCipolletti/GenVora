import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrl(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

export class FluxSchnellProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'flux-schnell'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'flux-schnell' ||
      context.modelId.includes('flux/schnell') ||
      context.modelId.includes('flux-1/schnell')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      image_url,
      imageAssetId: _imageAssetId,
      imageSizePreset: _imageSizePreset,
      width: _width,
      height: _height,
      numInferenceSteps: _numInferenceSteps,
      numImages: _numImages,
      guidanceScale: _guidanceScale,
      outputFormat: _outputFormat,
      acceleration: _acceleration,
      prompt,
      guidance_scale,
      ...rest
    } = payload
    const redux = modelId.endsWith('/redux')
    if (!redux) {
      return {
        payload: {
          ...rest,
          ...(typeof prompt === 'string' ? { prompt } : {}),
          ...(typeof guidance_scale === 'number' ? { guidance_scale } : {}),
        },
        meta: { strategy: this.id, mode: 'text-to-image' },
      }
    }
    const imageUrl = stringUrl(image_url)
    return {
      payload: {
        ...rest,
        ...(imageUrl ? { image_url: imageUrl } : {}),
      },
      meta: { strategy: this.id, mode: 'redux' },
    }
  }
}
