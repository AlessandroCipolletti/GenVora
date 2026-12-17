import { describe, expect, it } from './expect.js'
import {
  IMAGE_TO_LIP_SYNC_FEATURE,
  IMAGE_TO_LIP_SYNC_MODEL_FABRIC,
  IMAGE_TO_LIP_SYNC_MODEL_OMNIHUMAN,
  IMAGE_TO_LIP_SYNC_MODEL_SYNC3,
  IMAGE_TO_LIP_SYNC_OMNIHUMAN_IMAGE_MAX_FILE_SIZE_BYTES,
  IMAGE_TO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS,
} from './features/image-to-lip-sync.js'
import {
  VIDEO_LIP_SYNC_FEATURE,
  VIDEO_LIP_SYNC_MODEL_HEYGEN,
  VIDEO_LIP_SYNC_MODEL_SYNC3,
  VIDEO_LIP_SYNC_MODEL_VEED_V2,
  VIDEO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS,
  VIDEO_LIP_SYNC_VEED_V2_AUDIO_MAX_SECONDS,
} from './features/heygen-lipsync.js'
import { resolveFeatureInputRestrictions } from './resolveInputRestrictions.js'

describe('resolveFeatureInputRestrictions', () => {
  it('merges static and dynamic image maxFileSizeBytes for OmniHuman lip sync', () => {
    const restrictions = resolveFeatureInputRestrictions(
      IMAGE_TO_LIP_SYNC_FEATURE,
      {
        model: IMAGE_TO_LIP_SYNC_MODEL_OMNIHUMAN,
        imageAssetId: '00000000-0000-4000-8000-000000000001',
        audioAssetId: '00000000-0000-4000-8000-000000000002',
      },
    )
    expect(restrictions.image?.maxFileSizeBytes).toBe(
      IMAGE_TO_LIP_SYNC_OMNIHUMAN_IMAGE_MAX_FILE_SIZE_BYTES,
    )
  })

  it('does not apply OmniHuman image size cap for Fabric lip sync', () => {
    const restrictions = resolveFeatureInputRestrictions(
      IMAGE_TO_LIP_SYNC_FEATURE,
      {
        model: IMAGE_TO_LIP_SYNC_MODEL_FABRIC,
        imageAssetId: '00000000-0000-4000-8000-000000000001',
        audioAssetId: '00000000-0000-4000-8000-000000000002',
      },
    )
    expect(restrictions.image?.maxFileSizeBytes).toBeUndefined()
  })

  it('applies Sync 3 audio max duration cap for image lip sync', () => {
    const restrictions = resolveFeatureInputRestrictions(
      IMAGE_TO_LIP_SYNC_FEATURE,
      {
        model: IMAGE_TO_LIP_SYNC_MODEL_SYNC3,
        imageAssetId: '00000000-0000-4000-8000-000000000001',
        audioAssetId: '00000000-0000-4000-8000-000000000002',
      },
    )
    expect(restrictions.audio?.maxDurationSeconds).toBe(
      IMAGE_TO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS,
    )
  })

  it('applies Sync 3 audio max duration cap for video lip sync', () => {
    const restrictions = resolveFeatureInputRestrictions(
      VIDEO_LIP_SYNC_FEATURE,
      {
        model: VIDEO_LIP_SYNC_MODEL_SYNC3,
        videoAssetId: '00000000-0000-4000-8000-000000000001',
        audioAssetId: '00000000-0000-4000-8000-000000000002',
      },
    )
    expect(restrictions.audio?.maxDurationSeconds).toBe(
      VIDEO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS,
    )
  })

  it('does not apply audio max duration cap for HeyGen video lip sync', () => {
    const restrictions = resolveFeatureInputRestrictions(
      VIDEO_LIP_SYNC_FEATURE,
      {
        model: VIDEO_LIP_SYNC_MODEL_HEYGEN,
        videoAssetId: '00000000-0000-4000-8000-000000000001',
        audioAssetId: '00000000-0000-4000-8000-000000000002',
      },
    )
    expect(restrictions.audio?.maxDurationSeconds).toBeUndefined()
  })

  it('applies VEED v2 audio max duration cap for video lip sync', () => {
    const restrictions = resolveFeatureInputRestrictions(
      VIDEO_LIP_SYNC_FEATURE,
      {
        model: VIDEO_LIP_SYNC_MODEL_VEED_V2,
        videoAssetId: '00000000-0000-4000-8000-000000000001',
        audioAssetId: '00000000-0000-4000-8000-000000000002',
      },
    )
    expect(restrictions.audio?.maxDurationSeconds).toBe(
      VIDEO_LIP_SYNC_VEED_V2_AUDIO_MAX_SECONDS,
    )
  })
})
