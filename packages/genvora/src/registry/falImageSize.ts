/**
 * Fal `image_size` helpers: aspect-ratio → preset enum or custom { width, height }.
 * @see https://fal.ai/docs/documentation/model-apis/model-arguments
 */

export const FAL_IMAGE_SIZE_PRESETS = [
  'square_hd',
  'square',
  'portrait_4_3',
  'portrait_16_9',
  'landscape_4_3',
  'landscape_16_9',
] as const

export type FalImageSizePreset = (typeof FAL_IMAGE_SIZE_PRESETS)[number]

/** Maps UI aspect ratio strings to fal preset enums (when close enough). */
const ASPECT_RATIO_TO_FAL_PRESET: Record<string, FalImageSizePreset> = {
  '1:1': 'square_hd',
  '9:16': 'portrait_16_9',
  '16:9': 'landscape_16_9',
  '4:3': 'landscape_4_3',
  '3:4': 'portrait_4_3',
}

export function computeImageSizeFromAspectRatio(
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

/**
 * Returns a fal `image_size` preset when the ratio matches a standard enum;
 * otherwise custom dimensions with long side = maxSide.
 */
export function mapAspectRatioToFalImageSize(
  aspectRatio: string,
  maxSide: number,
): FalImageSizePreset | { width: number; height: number } {
  const preset = ASPECT_RATIO_TO_FAL_PRESET[aspectRatio]
  if (preset) return preset
  return computeImageSizeFromAspectRatio(aspectRatio, maxSide)
}

/** Total pixel count for width × height. */
export function computeTotalPixels(width: number, height: number): number {
  return Math.max(0, Math.round(width) * Math.round(height))
}

/** Megapixels rounded up (fal billing uses nearest MP). */
export function computeMegapixelsRoundedUp(
  width: number,
  height: number,
): number {
  const pixels = computeTotalPixels(width, height)
  return Math.max(1, Math.ceil(pixels / 1_000_000))
}

/**
 * FLUX.2 Pro pricing: $0.03 for the first output MP + $0.015 per additional MP
 * of input + output combined, rounded up to the nearest MP.
 * @see https://fal.ai/models/fal-ai/flux-2-pro
 */
export function computeFlux2ProCostUsd(
  outputWidth: number,
  outputHeight: number,
  inputMegapixels = 0,
): number {
  const outputMp = computeMegapixelsRoundedUp(outputWidth, outputHeight)
  const inputMp = inputMegapixels > 0 ? Math.ceil(inputMegapixels) : 0
  const totalMp = Math.max(1, outputMp + inputMp)
  const additionalMp = Math.max(0, totalMp - 1)
  return roundFluxUsd(0.03 + additionalMp * 0.015)
}

function roundFluxUsd(value: number): number {
  return Math.round(value * 1000) / 1000
}

/**
 * Clamps custom { width, height } so total pixels stay within [minPixels, maxPixels]
 * while preserving aspect ratio (longest side drives scale).
 */
export function clampImageSizeToPixelBounds(
  width: number,
  height: number,
  minPixels: number,
  maxPixels: number,
): { width: number; height: number } {
  let w = Math.max(1, Math.round(width))
  let h = Math.max(1, Math.round(height))
  let total = w * h
  if (total > maxPixels) {
    const scale = Math.sqrt(maxPixels / total)
    w = Math.max(1, Math.round(w * scale))
    h = Math.max(1, Math.round(h * scale))
    total = w * h
  }
  if (total < minPixels) {
    const scale = Math.sqrt(minPixels / Math.max(1, total))
    w = Math.max(1, Math.round(w * scale))
    h = Math.max(1, Math.round(h * scale))
  }
  return { width: w, height: h }
}

/**
 * Custom { width, height } whose total pixel count is close to `targetPixels` for the given
 * `W:H` aspect ratio. Both sides are snapped to multiples of `multiple` (default 8).
 */
export function computeImageSizeFromAspectRatioAndPixels(
  aspectRatio: string,
  targetPixels: number,
  multiple = 8,
): { width: number; height: number } {
  const [wRaw, hRaw] = aspectRatio.split(':')
  const ratioW = Number(wRaw)
  const ratioH = Number(hRaw)
  const side = Math.max(multiple, Math.round(Math.sqrt(targetPixels)))
  if (
    !Number.isFinite(ratioW) ||
    !Number.isFinite(ratioH) ||
    ratioW <= 0 ||
    ratioH <= 0
  ) {
    return { width: side, height: side }
  }
  const snap = (value: number) =>
    Math.max(multiple, Math.round(value / multiple) * multiple)
  const width = Math.sqrt((targetPixels * ratioW) / ratioH)
  const height = targetPixels / width
  return { width: snap(width), height: snap(height) }
}
