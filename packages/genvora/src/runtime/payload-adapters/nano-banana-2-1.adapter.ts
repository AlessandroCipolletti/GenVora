import { NANO_BANANA_21_REF_IMAGES_MAX } from '../../registry/features/nano-banana-2-1-fal-limits.js'
import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((url): url is string => typeof url === 'string' && url.length > 0)
}

function stringUrl(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

export class NanoBanana21ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'nano-banana-2-1'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'nano-banana-2-1' || context.modelId.includes('google/nano-banana-2.1')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      image_urls,
      video_url,
      pdf_url,
      referenceImageAssetIds: _referenceImageAssetIds,
      videoAssetId: _videoAssetId,
      pdfAssetId: _pdfAssetId,
      youtubeUrl: _youtubeUrl,
      ...rest
    } = payload
    const editing = modelId.endsWith('/edit')
    if (!editing) {
      return {
        payload: rest,
        meta: { strategy: this.id, mode: 'text-to-image' },
      }
    }
    const images = stringUrls(image_urls).slice(0, NANO_BANANA_21_REF_IMAGES_MAX)
    const videoUrl = stringUrl(video_url)
    const pdfUrl = stringUrl(pdf_url)
    return {
      payload: {
        ...rest,
        ...(images.length > 0 ? { image_urls: images } : {}),
        ...(videoUrl ? { video_url: videoUrl } : {}),
        ...(pdfUrl ? { pdf_url: pdfUrl } : {}),
      },
      meta: { strategy: this.id, mode: 'edit' },
    }
  }
}
