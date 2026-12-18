import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((url): url is string => typeof url === 'string' && url.length > 0)
}

function namedReferences(urls: string[], prefix: string, urlKey: string): Array<Record<string, string>> {
  return urls.map((url, index) => ({
    [urlKey]: url,
    ref_name: `${prefix}_${index + 1}`,
  }))
}

export class PixverseV7ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'pixverse-v7'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'pixverse-v7' || context.modelId.includes('pixverse/v7/')
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      image_url,
      image_urls,
      video_urls,
      audio_urls,
      first_frame_url,
      last_frame_url: _lastFrameUrl,
      firstFrameAssetId: _firstFrameAssetId,
      referenceImageAssetIds: _referenceImageAssetIds,
      referenceVideoAssetIds: _referenceVideoAssetIds,
      referenceAudioAssetIds: _referenceAudioAssetIds,
      referenceVideoTotalDurationSeconds: _referenceVideoTotalDurationSeconds,
      prompt,
      ...rest
    } = payload

    const trimmedPrompt = typeof prompt === 'string' && prompt.trim().length > 0 ? prompt : undefined
    const next: Record<string, unknown> = {
      ...rest,
      ...(trimmedPrompt ? { prompt: trimmedPrompt } : {}),
    }

    if (modelId.includes('image-to-video')) {
      const startImageUrl =
        typeof image_url === 'string' && image_url.length > 0
          ? image_url
          : typeof first_frame_url === 'string' && first_frame_url.length > 0
            ? first_frame_url
            : undefined
      delete next.aspect_ratio
      return {
        payload: {
          ...next,
          ...(startImageUrl ? { image_url: startImageUrl } : {}),
        },
        meta: { strategy: this.id, mode: 'image-to-video' },
      }
    }

    if (modelId.includes('reference-to-video')) {
      const images = namedReferences(stringUrls(image_urls), 'image', 'image_url')
      const videos = namedReferences(stringUrls(video_urls), 'video', 'video_url')
      const audios = namedReferences(stringUrls(audio_urls), 'audio', 'audio_url')
      return {
        payload: {
          ...next,
          ...(images.length > 0 ? { image_references: images } : {}),
          ...(videos.length > 0 ? { video_references: videos } : {}),
          ...(audios.length > 0 ? { audio_references: audios } : {}),
        },
        meta: { strategy: this.id, mode: 'reference-to-video' },
      }
    }

    if (next.aspect_ratio === 'auto') next.aspect_ratio = '9:16'
    return { payload: next, meta: { strategy: this.id, mode: 'text-to-video' } }
  }
}
