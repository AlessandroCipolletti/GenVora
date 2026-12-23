import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

/**
 * PixVerse VibeMV expects `audio_url`, optional `image_url`, and optional `style_image_url`.
 * Billing-only duration stays off the provider payload.
 */
export class PixverseVibeMvProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'pixverse-vibemv'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'pixverse-vibemv' || context.modelId.includes('pixverse/music-video/vibemv')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { payload } = context
    const {
      audioAssetId: _audioAssetId,
      imageAssetId: _imageAssetId,
      styleImageAssetId: _styleImageAssetId,
      audioDurationSeconds: _audioDurationSeconds,
      musicStyle: _musicStyle,
      aspectRatio: _aspectRatio,
      lipSync: _lipSync,
      first_frame_url: _firstFrameUrl,
      last_frame_url: _lastFrameUrl,
      image_urls: _imageUrls,
      ...rest
    } = payload

    const style = typeof rest.style === 'string' ? rest.style : undefined
    const styleImageUrl = typeof rest.style_image_url === 'string' ? rest.style_image_url : ''
    const next: Record<string, unknown> = { ...rest }
    if (style !== 'Custom' || styleImageUrl.length === 0) {
      delete next.style_image_url
    }

    return { payload: next, meta: { strategy: this.id, mode: 'audio-to-video' } }
  }
}
