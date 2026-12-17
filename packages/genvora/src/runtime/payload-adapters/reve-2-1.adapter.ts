import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (url): url is string => typeof url === 'string' && url.length > 0,
  )
}

export class Reve21ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'reve-2-1'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'reve-2-1' ||
      context.modelId.includes('reve/2.1/')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const imageUrls = stringUrls(payload.image_urls)
    const { image_urls: _ius, referenceImageAssetIds: _ria, ...rest } = payload
    if (modelId.endsWith('/edit') && imageUrls[0]) {
      return {
        payload: { ...rest, image_url: imageUrls[0] },
        meta: { strategy: this.id, route: 'edit' },
      }
    }
    if (modelId.endsWith('/remix')) {
      return {
        payload: { ...rest, image_urls: imageUrls },
        meta: { strategy: this.id, route: 'remix' },
      }
    }
    return { payload: rest, meta: { strategy: this.id, route: 'text' } }
  }
}
