import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrl(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function aspectRatio(value: unknown): 'auto' | '16:9' | '9:16' {
  return value === '16:9' || value === '9:16' || value === 'auto' ? value : 'auto'
}

/**
 * LTX 2.5 audio-to-video expects `audio_url`, optional `image_url` and `prompt`,
 * and `aspect_ratio`. Billing-only duration, the host variant, and leftover keys
 * stay off the payload.
 */
export class Ltx25AudioToVideoProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'ltx-2-5-audio-to-video'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'ltx-2-5-audio-to-video' ||
      context.modelId.includes('lightricks/ltx-2.5/audio-to-video')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { payload } = context
    const audioUrl = stringUrl(payload.audio_url)
    const imageUrl = stringUrl(payload.image_url)
    const prompt = typeof payload.prompt === 'string' ? payload.prompt.trim() : ''
    return {
      payload: {
        ...(audioUrl ? { audio_url: audioUrl } : {}),
        ...(imageUrl ? { image_url: imageUrl } : {}),
        ...(prompt.length > 0 ? { prompt } : {}),
        aspect_ratio: aspectRatio(payload.aspect_ratio),
        enable_safety_checker: true,
      },
      meta: { strategy: this.id, mode: 'audio-to-video' },
    }
  }
}
