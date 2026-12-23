import { GPT_IMAGE_26_REF_IMAGES_MAX } from '../../registry/features/gpt-image-2-6-fal-limits.js'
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

export class GptImage26ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'gpt-image-2-6'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'gpt-image-2-6' || context.modelId.includes('openai/gpt-image-2.6/')
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      image_urls,
      mask_url,
      markup_image_url,
      image_url: _imageUrl,
      style_image_url: _styleImageUrl,
      video_url: _videoUrl,
      pdf_url: _pdfUrl,
      referenceImageAssetIds: _referenceImageAssetIds,
      maskAssetId: _maskAssetId,
      markupAssetId: _markupAssetId,
      imageAssetId: _imageAssetId,
      imageSizePreset: _imageSizePreset,
      width: _width,
      height: _height,
      numImages: _numImages,
      outputFormat: _outputFormat,
      outputCompression: _outputCompression,
      reasoningEffort: _reasoningEffort,
      frameCount: _frameCount,
      frameDurationMs: _frameDurationMs,
      svgModel: _svgModel,
      variant: _variant,
      ...rest
    } = payload
    const editing = modelId.endsWith('/edit')
    const {
      svg_model,
      frame_count,
      frame_duration_ms,
      sync_mode: _syncMode,
      enable_safety_checker: _safety,
      ...clean
    } = rest
    if (!editing) {
      return {
        payload: {
          ...clean,
          enable_safety_checker: true,
          ...(clean.output_format === 'svg' && typeof svg_model === 'string' ? { svg_model } : {}),
          ...(clean.output_format === 'gif' && typeof frame_count === 'number' ? { frame_count } : {}),
          ...(clean.output_format === 'gif' && typeof frame_duration_ms === 'number'
            ? { frame_duration_ms }
            : {}),
        },
        meta: { strategy: this.id, mode: 'text-to-image' },
      }
    }
    const gif = clean.output_format === 'gif'
    const images = stringUrls(image_urls).slice(0, GPT_IMAGE_26_REF_IMAGES_MAX)
    const maskUrl = stringUrl(mask_url)
    const markupUrl = maskUrl ? undefined : stringUrl(markup_image_url)
    return {
      payload: {
        ...clean,
        enable_safety_checker: true,
        ...(gif && typeof frame_count === 'number' ? { frame_count } : {}),
        ...(gif && typeof frame_duration_ms === 'number' ? { frame_duration_ms } : {}),
        ...(images.length > 0 ? { image_urls: images } : {}),
        ...(maskUrl ? { mask_url: maskUrl } : {}),
        ...(markupUrl ? { markup_image_url: markupUrl } : {}),
      },
      meta: { strategy: this.id, mode: 'edit' },
    }
  }
}
