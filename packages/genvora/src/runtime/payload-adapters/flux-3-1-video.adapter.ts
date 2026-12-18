import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'
import { flux31VideoDurationPayload } from '../../registry/features/flux-3-1-video.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((url): url is string => typeof url === 'string' && url.length > 0)
}

function durationOf(value: unknown): number | 'auto' {
  if (value === 'auto') return 'auto'
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') return flux31VideoDurationPayload(value)
  return flux31VideoDurationPayload(undefined)
}

export class Flux31VideoProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'flux-3-1-video'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'flux-3-1-video' ||
      /flux-3\.1\/(?:fast\/)?(?:text-to-video|image-to-video|reference-to-video)/.test(context.modelId)
    )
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
      ...rest
    } = payload

    const next: Record<string, unknown> = {
      ...rest,
      duration: durationOf(payload.duration),
    }

    if (modelId.includes('reference-to-video')) {
      const images = stringUrls(image_urls)
      const videos = stringUrls(video_urls)
      const audios = stringUrls(audio_urls)
      return {
        payload: {
          ...next,
          ...(images.length > 0 ? { image_urls: images } : {}),
          ...(videos.length > 0 ? { video_urls: videos } : {}),
          ...(audios.length > 0 ? { audio_urls: audios } : {}),
        },
        meta: { strategy: this.id, mode: 'reference-to-video' },
      }
    }

    if (modelId.includes('image-to-video')) {
      const imageUrl =
        typeof image_url === 'string' && image_url.length > 0
          ? image_url
          : typeof first_frame_url === 'string' && first_frame_url.length > 0
            ? first_frame_url
            : undefined
      return {
        payload: {
          ...next,
          ...(imageUrl ? { image_url: imageUrl } : {}),
        },
        meta: { strategy: this.id, mode: 'image-to-video' },
      }
    }

    return { payload: next, meta: { strategy: this.id, mode: 'text-to-video' } }
  }
}
