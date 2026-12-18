import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((url): url is string => typeof url === 'string' && url.length > 0)
}

export class MuseImage2ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'muse-image-2'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'muse-image-2' || context.modelId.includes('muse-image-2')
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const { image_urls, referenceImageAssetIds: _referenceImageAssetIds, ...rest } = payload
    const editing = modelId.endsWith('/edit')
    const images = stringUrls(image_urls)
    return {
      payload: {
        ...rest,
        ...(editing && images.length > 0 ? { image_urls: images } : {}),
      },
      meta: { strategy: this.id, mode: editing ? 'edit' : 'text-to-image' },
    }
  }
}
