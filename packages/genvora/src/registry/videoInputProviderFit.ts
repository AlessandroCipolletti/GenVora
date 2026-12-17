/**
 * Shared rules for backend “provider-fit” video preprocessing (resize / compress)
 * before sending a clip to external APIs. Any feature can set matching fields on
 * `VideoInputRestrictions`; backend provider-fit jobs apply them generically.
 */

/** Default first-pass cap on the longest side when shrinking for upload heuristics. */
export const PROVIDER_FIT_FIRST_PASS_LONGEST_SIDE_HEURISTIC_PX = 1920

/**
 * True when decoded frame size exceeds `maxInputLongestSidePixels` (longest side =
 * max(width, height)). Unknown width/height should be treated as “may exceed” by callers
 * that need to probe the file.
 */
export function videoInputExceedsMaxLongestSide(
  width: number | undefined,
  height: number | undefined,
  maxInputLongestSidePixels: number | undefined,
): boolean {
  if (maxInputLongestSidePixels == null || maxInputLongestSidePixels <= 0) {
    return false
  }
  if (
    width == null ||
    height == null ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return false
  }
  return Math.max(width, height) > maxInputLongestSidePixels
}

/**
 * Tightest cap on the longest side for the first encode pass: combines the legacy
 * 1920px heuristic (smaller uploads) with an optional provider `maxInputLongestSidePixels`.
 */
export function providerFitMergedLongestSideCap(params: {
  width: number
  height: number
  maxInputLongestSidePixels?: number
}): number | undefined {
  const maxDim = Math.max(params.width, params.height)
  const caps: number[] = []
  if (maxDim > PROVIDER_FIT_FIRST_PASS_LONGEST_SIDE_HEURISTIC_PX) {
    caps.push(PROVIDER_FIT_FIRST_PASS_LONGEST_SIDE_HEURISTIC_PX)
  }
  const m = params.maxInputLongestSidePixels
  if (m != null && m > 0 && maxDim > m) {
    caps.push(m)
  }
  if (caps.length === 0) return undefined
  return Math.min(...caps)
}
