import type { ImageInputRestrictions } from './types.js'

/**
 * True when both aspect bounds are set to finite positive numbers with min ≤ max.
 */
export function imageAspectRatioBoundsConfigured(
  rules: ImageInputRestrictions | undefined,
): rules is ImageInputRestrictions & {
  minAspectRatioWidthOverHeight: number
  maxAspectRatioWidthOverHeight: number
} {
  if (!rules) return false
  const min = rules.minAspectRatioWidthOverHeight
  const max = rules.maxAspectRatioWidthOverHeight
  if (
    min == null ||
    max == null ||
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min <= 0 ||
    max <= 0 ||
    min > max
  ) {
    return false
  }
  return true
}

/**
 * Validates width÷height against inclusive [minWOverH, maxWOverH] using pixel dimensions.
 */
export function validateImageAspectRatioPixels(
  width: number,
  height: number,
  minWOverH: number,
  maxWOverH: number,
): boolean {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    !Number.isFinite(minWOverH) ||
    !Number.isFinite(maxWOverH)
  ) {
    return false
  }
  const r = width / height
  return r >= minWOverH && r <= maxWOverH
}

const IN_PROGRESS_ASSET_STATUSES = new Set([
  'pending',
  'queued',
  'running',
  'fileProcessing',
])

/**
 * When asset status is known and still processing, defer image dimension/aspect checks.
 * Unknown status (asset not hydrated in client state) must not defer — treat as blocking.
 */
export function shouldDeferImageAssetMetadataCheck(
  assetStatusById: Record<string, string> | undefined,
  assetId: string,
): boolean {
  if (!assetStatusById) return false
  const status = assetStatusById[assetId]
  if (status == null) return false
  return IN_PROGRESS_ASSET_STATUSES.has(status)
}
