import {
  BIREFNET_V2_DEFAULT_MASK_ONLY,
  BIREFNET_V2_DEFAULT_MODEL,
  BIREFNET_V2_DEFAULT_OPERATING_RESOLUTION,
  BIREFNET_V2_DEFAULT_OUTPUT_FORMAT,
  BIREFNET_V2_DEFAULT_OUTPUT_MASK,
  BIREFNET_V2_DEFAULT_REFINE_FOREGROUND,
  BIREFNET_V2_DEFAULT_VIDEO_OUTPUT_TYPE,
  BIREFNET_V2_DEFAULT_VIDEO_QUALITY,
  BIREFNET_V2_DEFAULT_VIDEO_WRITE_MODE,
  BIREFNET_V2_DYNAMIC_MODEL,
  BIREFNET_V2_DYNAMIC_OPERATING_RESOLUTION,
  BirefnetV2Models,
  BirefnetV2OperatingResolutions,
  BirefnetV2OutputFormats,
  BirefnetV2VideoOutputTypes,
  BirefnetV2VideoQualities,
  BirefnetV2VideoWriteModes,
} from '../../registry/features/birefnet-v2-fal-limits.js'
import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

function stringUrl(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function enumValue<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  if (value === true || value === 'true') return true
  if (value === false || value === 'false') return false
  return fallback
}

/**
 * BiRefNet v2 image requests send `image_url`. Video requests send `video_url`.
 * Host ids, billing duration, probed sides, and leftover keys stay off the payload.
 * sync_mode stays off.
 */
export class BirefnetV2ProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'birefnet-v2'

  canHandle(context: ProviderPayloadAdaptContext): boolean {
    return context.feature.featureId === 'birefnet-v2' || context.modelId.includes('fal-ai/birefnet/v2')
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    const { payload, modelId } = context
    const videoMode = modelId.endsWith('/video')
    const model = enumValue(payload.model, BirefnetV2Models, BIREFNET_V2_DEFAULT_MODEL)
    let resolution = enumValue(
      payload.operating_resolution,
      BirefnetV2OperatingResolutions,
      BIREFNET_V2_DEFAULT_OPERATING_RESOLUTION,
    )
    if (resolution === BIREFNET_V2_DYNAMIC_OPERATING_RESOLUTION && model !== BIREFNET_V2_DYNAMIC_MODEL) {
      resolution = BIREFNET_V2_DEFAULT_OPERATING_RESOLUTION
    }
    const maskOnly = !videoMode && booleanValue(payload.mask_only, BIREFNET_V2_DEFAULT_MASK_ONLY)
    const shared = {
      model,
      operating_resolution: resolution,
      output_mask: booleanValue(payload.output_mask, BIREFNET_V2_DEFAULT_OUTPUT_MASK),
      refine_foreground: maskOnly
        ? false
        : booleanValue(payload.refine_foreground, BIREFNET_V2_DEFAULT_REFINE_FOREGROUND),
    }
    if (videoMode) {
      const videoUrl = stringUrl(payload.video_url)
      return {
        payload: {
          ...shared,
          ...(videoUrl ? { video_url: videoUrl } : {}),
          video_output_type: enumValue(
            payload.video_output_type,
            BirefnetV2VideoOutputTypes,
            BIREFNET_V2_DEFAULT_VIDEO_OUTPUT_TYPE,
          ),
          video_quality: enumValue(payload.video_quality, BirefnetV2VideoQualities, BIREFNET_V2_DEFAULT_VIDEO_QUALITY),
          video_write_mode: enumValue(
            payload.video_write_mode,
            BirefnetV2VideoWriteModes,
            BIREFNET_V2_DEFAULT_VIDEO_WRITE_MODE,
          ),
        },
        meta: { strategy: this.id, mode: 'video' },
      }
    }
    const imageUrl = stringUrl(payload.image_url)
    return {
      payload: {
        ...shared,
        ...(imageUrl ? { image_url: imageUrl } : {}),
        output_format: enumValue(payload.output_format, BirefnetV2OutputFormats, BIREFNET_V2_DEFAULT_OUTPUT_FORMAT),
        mask_only: maskOnly,
      },
      meta: { strategy: this.id, mode: 'image' },
    }
  }
}
