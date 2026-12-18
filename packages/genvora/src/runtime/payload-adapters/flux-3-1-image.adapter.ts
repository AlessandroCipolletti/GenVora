import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((url): url is string => typeof url === 'string' && url.length > 0)
}

export class Flux31ImageProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'flux-3-1-image'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'flux-3-1-image' ||
      /flux-3\.1\/(?:fast\/)?(?:text-to-image|edit-image)/.test(context.modelId)
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      image_urls,
      referenceImageAssetIds: _referenceImageAssetIds,
      boundingBoxes: _boundingBoxes,
      ...rest
    } = payload
    const editing = modelId.includes('edit-image')
    const images = stringUrls(image_urls)
    return {
      payload: {
        ...rest,
        ...(editing && images.length > 0 ? { image_urls: images } : {}),
      },
      meta: { strategy: this.id, mode: editing ? 'edit-image' : 'text-to-image' },
    }
  }
}
