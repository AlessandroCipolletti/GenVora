import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class Seedream45ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'seedream-4-5-custom-image-size'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'seedream-4-5' ||
      context.modelId.includes('seedream/v4.5')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const aspectRatioRaw =
      typeof context.input.aspectRatio === 'string'
        ? context.input.aspectRatio
        : typeof context.input.aspect_ratio === 'string'
          ? context.input.aspect_ratio
          : undefined
    const aspectRatio =
      typeof aspectRatioRaw === 'string' && aspectRatioRaw.includes(':')
        ? aspectRatioRaw
        : '9:16'

    // Fal Seedream always returns 4K regardless of requested size; we pass
    // image_size with max side 4096 to match the actual output.
    const maxSide = 4096
    const imageSize = this.computeImageSizeFromAspectRatio(aspectRatio, maxSide)

    return {
      payload: {
        ...context.payload,
        image_size: imageSize,
      },
      meta: {
        strategy: this.id,
        aspectRatio,
        imageSize,
      },
    }
  }

  private computeImageSizeFromAspectRatio(
    aspectRatio: string,
    maxSide: number,
  ): { width: number; height: number } {
    const [wRaw, hRaw] = aspectRatio.split(':')
    const ratioW = Number(wRaw)
    const ratioH = Number(hRaw)
    if (
      !Number.isFinite(ratioW) ||
      !Number.isFinite(ratioH) ||
      ratioW <= 0 ||
      ratioH <= 0
    ) {
      return { width: maxSide, height: maxSide }
    }
    if (ratioW >= ratioH) {
      return {
        width: maxSide,
        height: Math.max(1, Math.round((maxSide * ratioH) / ratioW)),
      }
    }
    return {
      width: Math.max(1, Math.round((maxSide * ratioW) / ratioH)),
      height: maxSide,
    }
  }
}
