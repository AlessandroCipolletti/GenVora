import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function toDurationInt(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(15, Math.max(3, Math.round(raw)))
  }
  if (typeof raw === 'string') {
    const n = Number.parseInt(raw.replace(/s$/i, '').trim(), 10)
    if (Number.isFinite(n)) return Math.min(15, Math.max(3, n))
  }
  return 10
}

/**
 * Alibaba Happy Horse v1.1: text-to-video uses `aspect_ratio`; image-to-video has no
 * `aspect_ratio` and only `image_url`; reference-to-video uses `image_urls` + `aspect_ratio`.
 * Resolver may attach `first_frame_url` / `image_url` for I2V — keep `image_url` only.
 */
export class HappyHorseProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'happy-horse'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'happy-horse'
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context
    const duration = toDurationInt(payload.duration)

    if (modelId.includes('/text-to-video')) {
      const {
        image_url: _iu,
        image_urls: _ius,
        first_frame_url: _ff,
        last_frame_url: _lf,
        referenceImageAssetIds: _ria,
        firstFrameAssetId: _ffa,
        ...rest
      } = payload
      return {
        payload: {
          ...rest,
          duration,
        },
        meta: { strategy: this.id },
      }
    }

    if (modelId.includes('/image-to-video')) {
      const imageUrl =
        typeof payload.image_url === 'string'
          ? payload.image_url
          : typeof payload.first_frame_url === 'string'
            ? payload.first_frame_url
            : undefined
      const {
        image_url: _iu,
        image_urls: _ius,
        first_frame_url: _ff,
        last_frame_url: _lf,
        aspect_ratio: _ar,
        referenceImageAssetIds: _ria,
        firstFrameAssetId: _ffa,
        ...rest
      } = payload
      const next: Record<string, unknown> = { ...rest, duration }
      if (typeof imageUrl === 'string' && imageUrl.length > 0) {
        next.image_url = imageUrl
      }
      return { payload: next, meta: { strategy: this.id } }
    }

    if (modelId.includes('/reference-to-video')) {
      const {
        image_url: _iu,
        first_frame_url: _ff,
        last_frame_url: _lf,
        referenceImageAssetIds: _ria,
        firstFrameAssetId: _ffa,
        ...rest
      } = payload
      return {
        payload: {
          ...rest,
          duration,
        },
        meta: { strategy: this.id },
      }
    }

    return { payload: { ...payload, duration }, meta: { strategy: this.id } }
  }
}
