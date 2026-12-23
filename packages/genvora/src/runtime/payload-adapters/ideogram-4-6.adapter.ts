import {
  IDEOGRAM_46_REF_IMAGES_MAX,
  IDEOGRAM_46_REF_IMAGES_WITH_MASK_MAX,
} from '../../registry/features/ideogram-4-6-fal-limits.js'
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

export class Ideogram46ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'ideogram-4-6'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'ideogram-4-6' || context.modelId.startsWith('ideogram/v4.6')
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      image_urls,
      image_url,
      mask_url,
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
      enablePromptExpansion: _enablePromptExpansion,
      editPrecision: _editPrecision,
      contextWindow: _contextWindow,
      contextXMin: _contextXMin,
      contextYMin: _contextYMin,
      contextXMax: _contextXMax,
      contextYMax: _contextYMax,
      editableText: _editableText,
      sourceImageWidth: _sourceImageWidth,
      sourceImageHeight: _sourceImageHeight,
      mode: _mode,
      sync_mode: _syncMode,
      enable_safety_checker: _safety,
      ...rest
    } = payload
    if (modelId.endsWith('/layerize')) {
      const {
        image_size: _imageSize,
        quality: _quality,
        background: _background,
        num_images: _numImagesFal,
        seed: _seed,
        enable_prompt_expansion: _expansion,
        edit_precision: _precision,
        context_window: _window,
        context_window_box: _box,
        ...layerize
      } = rest
      const imageUrl = stringUrl(image_url)
      const prompt = typeof layerize.prompt === 'string' ? layerize.prompt.trim() : ''
      const { prompt: _prompt, ...layerizeRest } = layerize
      return {
        payload: {
          ...layerizeRest,
          ...(imageUrl ? { image_url: imageUrl } : {}),
          ...(prompt.length > 0 ? { prompt } : {}),
          enable_safety_checker: true,
        },
        meta: { strategy: this.id, mode: 'layerize' },
      }
    }
    if (modelId.endsWith('/edit')) {
      const {
        enable_prompt_expansion: _expansion,
        editable_text: _editable,
        resolution: _resolution,
        ...edit
      } = rest
      const imageUrl = stringUrl(image_url)
      const maskUrl = stringUrl(mask_url)
      const cap = maskUrl ? IDEOGRAM_46_REF_IMAGES_WITH_MASK_MAX : IDEOGRAM_46_REF_IMAGES_MAX
      const refs = stringUrls(image_urls).slice(0, cap)
      return {
        payload: {
          ...edit,
          ...(imageUrl ? { image_url: imageUrl } : {}),
          ...(refs.length > 0 ? { reference_image_urls: refs } : {}),
          ...(maskUrl ? { mask_url: maskUrl } : {}),
          enable_safety_checker: true,
        },
        meta: { strategy: this.id, mode: 'edit' },
      }
    }
    const {
      edit_precision: _precision,
      context_window: _window,
      context_window_box: _box,
      editable_text: _editable,
      resolution: _resolution,
      ...generate
    } = rest
    return {
      payload: {
        ...generate,
        enable_safety_checker: true,
      },
      meta: { strategy: this.id, mode: 'text-to-image' },
    }
  }
}
