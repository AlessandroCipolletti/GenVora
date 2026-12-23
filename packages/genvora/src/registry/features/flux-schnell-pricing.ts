/**
 * FLUX.1 [schnell] list prices from the Fal model pages.
 * Text-to-image is $0.003 per megapixel. Redux is $0.025 per megapixel.
 * Fal rounds each image up to the nearest megapixel.
 * Each output image is billed separately, so cost scales with num_images.
 */

import { computeMegapixelsRoundedUp } from '../falImageSize.js'
import {
  FLUX_SCHNELL_PRESET_DIMENSIONS,
  type FluxSchnellSizePreset,
} from './flux-schnell-fal-limits.js'

export const FLUX_SCHNELL_USD_PER_MEGAPIXEL = 0.003
export const FLUX_SCHNELL_REDUX_USD_PER_MEGAPIXEL = 0.025

function safeInteger(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^-?\d+$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

function billableImageCount(value: unknown): number {
  const parsed = safeInteger(value)
  if (parsed == null) return 1
  return Math.min(4, Math.max(1, parsed))
}

export function fluxSchnellOutputDimensions(input: {
  imageSizePreset?: unknown
  width?: unknown
  height?: unknown
}): { width: number; height: number } {
  const width = safeInteger(input.width)
  const height = safeInteger(input.height)
  if (width != null && height != null) {
    return { width, height }
  }
  const preset = typeof input.imageSizePreset === 'string' && FluxSchnellSizePresetsHas(input.imageSizePreset)
    ? input.imageSizePreset
    : 'landscape_4_3'
  return FLUX_SCHNELL_PRESET_DIMENSIONS[preset]
}

function FluxSchnellSizePresetsHas(value: string): value is FluxSchnellSizePreset {
  return value in FLUX_SCHNELL_PRESET_DIMENSIONS
}

export function fluxSchnellCostUsd(input: {
  imageAssetId?: unknown
  imageSizePreset?: unknown
  width?: unknown
  height?: unknown
  numImages?: unknown
}): number {
  const dims = fluxSchnellOutputDimensions(input)
  const megapixels = computeMegapixelsRoundedUp(dims.width, dims.height)
  const images = billableImageCount(input.numImages)
  const rate =
    typeof input.imageAssetId === 'string' && input.imageAssetId.length > 0
      ? FLUX_SCHNELL_REDUX_USD_PER_MEGAPIXEL
      : FLUX_SCHNELL_USD_PER_MEGAPIXEL
  return Math.round(images * megapixels * rate * 10_000) / 10_000
}
