import { GPT_IMAGE_25_FLARE_REF_IMAGES_MAX } from '../../registry/features/gpt-image-2-5-flare-fal-limits.js'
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

export class GptImage25FlareProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'gpt-image-2-5-flare'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'gpt-image-2-5-flare' ||
      context.modelId.includes('openai/gpt-image-2.5/flare')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      image_urls,
      mask_url,
      image_url: _imageUrl,
      style_image_url: _styleImageUrl,
      video_url: _videoUrl,
      pdf_url: _pdfUrl,
      referenceImageAssetIds: _referenceImageAssetIds,
      maskAssetId: _maskAssetId,
      imageAssetId: _imageAssetId,
      imageSizePreset: _imageSizePreset,
      width: _width,
      height: _height,
      numImages: _numImages,
      outputFormat: _outputFormat,
      outputCompression: _outputCompression,
      referenceImageSizes: _referenceImageSizes,
      ...rest
    } = payload
    const editing = modelId.endsWith('/edit')
    if (!editing) {
      return {
        payload: rest,
        meta: { strategy: this.id, mode: 'text-to-image' },
      }
    }
    const images = stringUrls(image_urls).slice(0, GPT_IMAGE_25_FLARE_REF_IMAGES_MAX)
    const maskUrl = stringUrl(mask_url)
    return {
      payload: {
        ...rest,
        ...(images.length > 0 ? { image_urls: images } : {}),
        ...(maskUrl ? { mask_url: maskUrl } : {}),
      },
      meta: { strategy: this.id, mode: 'edit' },
    }
  }
}
