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

/**
 * MiniMax H3, H3 Max, and H3 Max Turbo.
 * Image routes use image_url / end_image_url. End frame may be sent alone.
 * Reference routes use reference_image_urls, reference_video_urls, and reference_audio_urls.
 */
export class MinimaxH3MaxProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'minimax-h3-max'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'minimax-h3' ||
      context.feature.featureId === 'minimax-h3-max' ||
      context.feature.featureId === 'minimax-h3-max-turbo' ||
      (context.modelId.includes('minimax/h3') && !context.modelId.includes('/recast'))
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      first_frame_url,
      last_frame_url,
      image_urls,
      video_urls,
      audio_urls,
      firstFrameAssetId: _ffa,
      lastFrameAssetId: _lfa,
      referenceImageAssetIds: _ria,
      referenceVideoAssetIds: _rva,
      referenceAudioAssetIds: _raa,
      ...rest
    } = payload

    if (modelId.includes('/reference-to-video')) {
      const { aspect_ratio, ...withoutAspect } = rest
      const referenceImageUrls = stringUrls(image_urls)
      const referenceVideoUrls = stringUrls(video_urls)
      const referenceAudioUrls = stringUrls(audio_urls)
      return {
        payload: {
          ...withoutAspect,
          ...(typeof aspect_ratio === 'string' && { aspect_ratio }),
          ...(referenceImageUrls.length > 0 && {
            reference_image_urls: referenceImageUrls,
          }),
          ...(referenceVideoUrls.length > 0 && {
            reference_video_urls: referenceVideoUrls,
          }),
          ...(referenceAudioUrls.length > 0 && {
            reference_audio_urls: referenceAudioUrls,
          }),
        },
        meta: { strategy: this.id, route: 'reference' },
      }
    }

    const startImageUrl =
      typeof payload.image_url === 'string'
        ? payload.image_url
        : typeof first_frame_url === 'string'
          ? first_frame_url
          : undefined
    const endImageUrl =
      typeof last_frame_url === 'string' ? last_frame_url : undefined

    if (modelId.includes('/image-to-video') && (startImageUrl || endImageUrl)) {
      const { aspect_ratio: _ar, image_url: _iu, ...withoutAspect } = rest
      return {
        payload: {
          ...withoutAspect,
          ...(startImageUrl && { image_url: startImageUrl }),
          ...(endImageUrl && { end_image_url: endImageUrl }),
        },
        meta: {
          strategy: this.id,
          mappedStartImage: Boolean(startImageUrl),
          mappedEndImage: Boolean(endImageUrl),
        },
      }
    }

    return {
      payload: rest,
      meta: { strategy: this.id },
    }
  }
}
