import type { VideoInputRestrictions } from '../types.js'

/** Fal.ai Bria VRMBG 3.0 — transparent WebM output with preserved audio. */
export const BRIA_VIDEO_MATTING_MODEL = 'bria/video/background-removal/v3'

/** Provider hard limit per request (seconds). */
export const BRIA_VIDEO_MATTING_MODEL_MAX_SECONDS = 60

/** Chunk size for split flow (slightly under provider limit). */
export const BRIA_VIDEO_MATTING_CHUNK_MAX_SECONDS = 59.5

/** Bria VRMBG 3.0 max input longest side (pixels). */
export const BRIA_VIDEO_MATTING_MAX_INPUT_LONGEST_SIDE_PX = 3999

/** Minimum per-chunk duration when splitting (avoids tiny tail segments Bria rejects). */
export const BRIA_VIDEO_MATTING_MIN_CHUNK_SECONDS = 5

/** Shared video input restrictions for Bria matting features (split + provider-fit). */
export const BRIA_VIDEO_MATTING_INPUT_RESTRICTIONS: VideoInputRestrictions = {
  maxDurationSeconds: BRIA_VIDEO_MATTING_CHUNK_MAX_SECONDS,
  maxDurationSecondsHandledBySplitting: true,
  minChunkDurationSeconds: BRIA_VIDEO_MATTING_MIN_CHUNK_SECONDS,
  maxInputLongestSidePixels: BRIA_VIDEO_MATTING_MAX_INPUT_LONGEST_SIDE_PX,
  requireProviderFitVideoReencode: true,
}

export type BriaVideoMattingFalPayload = {
  videoAssetId: string
  background_color: 'Transparent'
  preserve_audio: true
  output_container_and_codec: 'webm_vp9'
}

export function buildBriaVideoMattingFalPayload(
  videoAssetId: string,
): BriaVideoMattingFalPayload {
  return {
    videoAssetId,
    background_color: 'Transparent',
    preserve_audio: true,
    output_container_and_codec: 'webm_vp9',
  }
}

/** Node types that use Bria alpha matting with WebM split/concat. */
export const BRIA_ALPHA_MATTING_NODE_TYPES = [
  'remove-video-background',
  'blur-video-background',
] as const

export type BriaAlphaMattingNodeType =
  (typeof BRIA_ALPHA_MATTING_NODE_TYPES)[number]

export function usesBriaAlphaMattingFlow(
  aiModel: string | null | undefined,
): aiModel is BriaAlphaMattingNodeType {
  return (
    aiModel != null &&
    (BRIA_ALPHA_MATTING_NODE_TYPES as readonly string[]).includes(aiModel)
  )
}
