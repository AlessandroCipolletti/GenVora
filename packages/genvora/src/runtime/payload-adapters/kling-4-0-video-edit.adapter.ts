import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class Kling40VideoEditProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'kling-4-0-video-edit'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'kling-4-0-video-edit' ||
      context.modelId.includes('kling/v4/video-to-video/edit')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const {
      videoAssetId: _video,
      referenceImageAssetIds: _refs,
      videoDurationSeconds: _duration,
      ...rest
    } = context.payload
    return {
      payload: rest,
      meta: { strategy: this.id },
    }
  }
}
