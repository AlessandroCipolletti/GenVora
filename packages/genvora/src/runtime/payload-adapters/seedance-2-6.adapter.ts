import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

/**
 * Seedance 2.6 image-to-video expects `end_image_url` instead of `last_frame_url`.
 * Start frame stays on `image_url`. Billing-only fields stay off the provider payload.
 */
export class Seedance26ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'seedance-2-6'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'seedance-2-6' || context.modelId.includes('bytedance/seedance-2.6/')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const {
      last_frame_url,
      first_frame_url: _firstFrameUrl,
      referenceVideoTotalDurationSeconds: _referenceVideoTotalDurationSeconds,
      ...rest
    } = payload

    if (modelId.includes('/image-to-video')) {
      const next: Record<string, unknown> = { ...rest }
      if (typeof last_frame_url === 'string' && last_frame_url.length > 0) {
        next.end_image_url = last_frame_url
      }
      return { payload: next, meta: { strategy: this.id } }
    }

    return { payload: { ...rest }, meta: { strategy: this.id } }
  }
}
