/** Keys stored on the submission input by prep. Schemas strip unknown fields, so these are merged back after validation. */
export const PROVIDER_VIDEO_STORAGE_PATH_KEY = 'providerVideoStoragePath'
export const PROVIDER_AUDIO_STORAGE_PATH_KEY = 'providerAudioStoragePath'
export const LIP_SYNC_NORMALIZATION_DONE_KEY = 'lipSyncNormalizationDone'
export const IMAGE_TO_LIP_SYNC_CHUNK_PREPARED_KEY = 'imageToLipSyncChunkPrepared'
export const PROVIDER_FIT_APPLIED_KEY = 'providerFitApplied'
export const SPLIT_CHUNK_MEDIA_IDS_KEY = 'splitChunkMediaIds'
export const CHUNK_AUDIO_MEDIA_IDS_KEY = 'chunkAudioMediaIds'
export const REFERENCE_IMAGE_SIZES_KEY = 'referenceImageSizes'
export const SOURCE_IMAGE_WIDTH_KEY = 'sourceImageWidth'
export const SOURCE_IMAGE_HEIGHT_KEY = 'sourceImageHeight'

const INTERNAL_INPUT_KEYS = [
  PROVIDER_VIDEO_STORAGE_PATH_KEY,
  PROVIDER_AUDIO_STORAGE_PATH_KEY,
  LIP_SYNC_NORMALIZATION_DONE_KEY,
  IMAGE_TO_LIP_SYNC_CHUNK_PREPARED_KEY,
  PROVIDER_FIT_APPLIED_KEY,
  SPLIT_CHUNK_MEDIA_IDS_KEY,
  CHUNK_AUDIO_MEDIA_IDS_KEY,
  REFERENCE_IMAGE_SIZES_KEY,
  SOURCE_IMAGE_WIDTH_KEY,
  SOURCE_IMAGE_HEIGHT_KEY,
] as const

export function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Record<string, unknown>
}

export function stringField(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

export function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
}

export function positiveNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

/** Keeps prep fields that generation schemas do not declare. */
export function mergeStoredInput(raw: unknown, parsed: Record<string, unknown>): Record<string, unknown> {
  const source = asRecord(raw)
  const next: Record<string, unknown> = { ...parsed }
  for (const key of INTERNAL_INPUT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(source, key)) next[key] = source[key]
  }
  return next
}
