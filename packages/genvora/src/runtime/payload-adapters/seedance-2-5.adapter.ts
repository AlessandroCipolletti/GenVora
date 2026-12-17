import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

/**
 * Seedance 2.5 image-to-video expects `end_image_url` instead of `last_frame_url`.
 * Omits `first_frame_url` / `last_frame_url` from the payload; start frame stays on `image_url`.
 */
export class Seedance25ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'seedance-2-5'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'seedance-2-5' ||
      context.feature.featureId === 'seedance-2-5-flash'
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context

    if (modelId.includes('/image-to-video')) {
      const { last_frame_url, first_frame_url: _ff, ...rest } = payload
      const next: Record<string, unknown> = { ...rest }
      if (typeof last_frame_url === 'string' && last_frame_url.length > 0) {
        next.end_image_url = last_frame_url
      }
      return { payload: next, meta: { strategy: this.id } }
    }

    const { first_frame_url: _f, last_frame_url: _l, ...rest } = payload
    return { payload: { ...rest }, meta: { strategy: this.id } }
  }
}
