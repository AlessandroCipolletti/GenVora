import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'
import { happyWanPrimeDurationPayload } from '../../registry/features/happy-wan-prime.js'

function stringUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((url): url is string => typeof url === 'string' && url.length > 0)
}

export class HappyWanPrimeProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'happy-wan-prime'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'happy-wan-prime' ||
      context.feature.featureId === 'happy-wan-prime-extend' ||
      context.feature.featureId === 'happy-wan-prime-edit' ||
      context.modelId.includes('happy-wan/prime/')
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
      last_frame_url,
      video_url,
      firstFrameAssetId: _firstFrameAssetId,
      lastFrameAssetId: _lastFrameAssetId,
      referenceImageAssetIds: _referenceImageAssetIds,
      referenceVideoAssetIds: _referenceVideoAssetIds,
      referenceAudioAssetIds: _referenceAudioAssetIds,
      referenceVideoTotalDurationSeconds: _referenceVideoTotalDurationSeconds,
      videoAssetId: _videoAssetId,
      videoDurationSeconds: _videoDurationSeconds,
      ...rest
    } = payload

    const next: Record<string, unknown> = {
      ...rest,
      duration:
        payload.duration === null
          ? null
          : happyWanPrimeDurationPayload(
              typeof payload.duration === 'number' || typeof payload.duration === 'string'
                ? String(payload.duration)
                : undefined,
            ),
    }
    if (payload.hdr === true) next.resolution = '4k'
    next.hdr = payload.hdr === true && next.resolution === '4k'

    if (modelId.includes('edit-video') || context.feature.featureId === 'happy-wan-prime-edit') {
      const images = stringUrls(image_urls)
      const videos = stringUrls(video_urls)
      const audios = stringUrls(audio_urls)
      const { duration: _duration, ...withoutDuration } = next
      return {
        payload: {
          ...withoutDuration,
          ...(typeof video_url === 'string' ? { video_url } : {}),
          ...(images.length > 0 ? { reference_image_urls: images } : {}),
          ...(videos.length > 0 ? { reference_video_urls: videos } : {}),
          ...(audios.length > 0 ? { reference_audio_urls: audios } : {}),
        },
        meta: { strategy: this.id, mode: 'edit-video' },
      }
    }

    if (modelId.includes('extend-video') || context.feature.featureId === 'happy-wan-prime-extend') {
      const referenceVideoUrls = stringUrls(video_urls)
      return {
        payload: {
          ...next,
          ...(typeof video_url === 'string' ? { video_url } : {}),
          ...(referenceVideoUrls.length > 0 ? { reference_video_urls: referenceVideoUrls } : {}),
        },
        meta: { strategy: this.id, mode: 'extend-video' },
      }
    }

    if (modelId.includes('reference-to-video')) {
      const images = stringUrls(image_urls)
      const videos = stringUrls(video_urls)
      const audios = stringUrls(audio_urls)
      return {
        payload: {
          ...next,
          ...(images.length > 0 ? { reference_image_urls: images } : {}),
          ...(videos.length > 0 ? { reference_video_urls: videos } : {}),
          ...(audios.length > 0 ? { reference_audio_urls: audios } : {}),
        },
        meta: { strategy: this.id, mode: 'reference-to-video' },
      }
    }

    if (modelId.includes('image-to-video')) {
      const startImageUrl =
        typeof image_url === 'string' && image_url.length > 0
          ? image_url
          : typeof first_frame_url === 'string' && first_frame_url.length > 0
            ? first_frame_url
            : undefined
      const endImageUrl = typeof last_frame_url === 'string' && last_frame_url.length > 0 ? last_frame_url : undefined
      return {
        payload: {
          ...next,
          ...(startImageUrl ? { start_image_url: startImageUrl } : {}),
          ...(endImageUrl ? { end_image_url: endImageUrl } : {}),
        },
        meta: { strategy: this.id, mode: 'image-to-video', mappedEndImage: Boolean(endImageUrl) },
      }
    }

    return { payload: next, meta: { strategy: this.id, mode: 'text-to-video' } }
  }
}
