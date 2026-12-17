import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class KlingO3VideoEditProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'kling-o3-video-edit'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'kling-o3-video-edit' ||
      context.modelId.includes('kling-video/o3/pro/video-to-video/edit')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { payload } = context
    const {
      videoAssetId: _video,
      referenceImageAssetIds: _refs,
      videoDurationSeconds: _duration,
      ...rest
    } = payload
    return {
      payload: { ...rest, keep_audio: true },
      meta: { strategy: this.id },
    }
  }
}
