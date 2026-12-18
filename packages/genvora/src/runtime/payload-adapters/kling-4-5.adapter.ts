import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function frameUrl(payload: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = payload[key]
    if (typeof value === 'string' && value.length > 0) return value
  }
  return undefined
}

export class Kling45ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'kling-4-5'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return (
      context.feature.featureId === 'kling-4-5' ||
      context.feature.featureId === 'kling-4-5-draft' ||
      context.modelId.includes('kling/v4.5-preview/')
    )
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { modelId, payload } = context

    if (modelId.includes('draft-to-video') || context.feature.featureId === 'kling-4-5-draft') {
      const draftId = typeof payload.draft_id === 'string' ? payload.draft_id : undefined
      return {
        payload: draftId ? { draft_id: draftId } : {},
        meta: { strategy: this.id, mode: 'draft-to-video' },
      }
    }

    if (modelId.includes('image-to-video')) {
      const startImageUrl = frameUrl(payload, 'start_image_url', 'first_frame_url', 'image_url')
      const endImageUrl = frameUrl(payload, 'end_image_url', 'last_frame_url')
      const {
        image_url: _imageUrl,
        image_urls: _imageUrls,
        first_frame_url: _firstFrameUrl,
        last_frame_url: _lastFrameUrl,
        start_image_url: _startImageUrl,
        end_image_url: _endImageUrl,
        firstFrameAssetId: _firstFrameAssetId,
        lastFrameAssetId: _lastFrameAssetId,
        aspect_ratio: _aspectRatio,
        ...rest
      } = payload
      const prompt = typeof rest.prompt === 'string' && rest.prompt.trim().length > 0 ? rest.prompt : undefined
      const { prompt: _prompt, ...withoutPrompt } = rest
      return {
        payload: {
          ...withoutPrompt,
          ...(prompt ? { prompt } : {}),
          ...(startImageUrl ? { start_image_url: startImageUrl } : {}),
          ...(endImageUrl ? { end_image_url: endImageUrl } : {}),
        },
        meta: {
          strategy: this.id,
          mode: 'image-to-video',
          mappedStartImage: Boolean(startImageUrl),
          mappedEndImage: Boolean(endImageUrl),
        },
      }
    }

    const {
      image_url: _imageUrl,
      image_urls: _imageUrls,
      first_frame_url: _firstFrameUrl,
      last_frame_url: _lastFrameUrl,
      firstFrameAssetId: _firstFrameAssetId,
      lastFrameAssetId: _lastFrameAssetId,
      ...rest
    } = payload
    return {
      payload: rest,
      meta: { strategy: this.id, mode: 'text-to-video' },
    }
  }
}
