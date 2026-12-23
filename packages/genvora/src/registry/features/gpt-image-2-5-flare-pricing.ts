/**
 * GPT Image 2.5 Flare list prices from the Fal model pages.
 * Text input is $5.00 / 1M tokens. Image input is $8.00 / 1M tokens.
 * The published tables are the output cost of one image and exclude the prompt.
 * A short prompt adds about $0.0001. Prompt tokens are estimated at 4 characters each.
 * quality auto can reach the max column, so the quote uses that column.
 * Each extra image when num_images is above 1 repeats the output price.
 * Each reference image is added once: about $0.008 at 1024×1024 or smaller, and about $0.012 at 3840×2160.
 * A known reference larger than 1024×1024 uses the $0.012 adder. An unknown size stays at $0.008.
 * Edit default size auto has no published pixel size, so the quote uses 1024×1024.
 * Custom or preset sizes that are not in the table use the nearest published size by pixel count.
 * Fal rounds the total up to $0.0001. GenVora does not stream partial images.
 */

import {
  GPT_IMAGE_25_FLARE_NUM_IMAGES_MAX,
  GPT_IMAGE_25_FLARE_PRESET_DIMENSIONS,
  GPT_IMAGE_25_FLARE_REF_IMAGES_MAX,
  type GptImage25FlareSizePreset,
} from './gpt-image-2-5-flare-fal-limits.js'

export const GPT_IMAGE_25_FLARE_TEXT_USD_PER_MILLION = 5
export const GPT_IMAGE_25_FLARE_SHORT_PROMPT_USD = 0.0001
export const GPT_IMAGE_25_FLARE_REF_USD = 0.008
export const GPT_IMAGE_25_FLARE_LARGE_REF_USD = 0.012
export const GPT_IMAGE_25_FLARE_SMALL_REF_PIXELS = 1024 * 1024
export const GPT_IMAGE_25_FLARE_AUTO_QUOTE_SIZE = { width: 1024, height: 1024 } as const

export const GptImage25FlareQualities = ['auto', 'low', 'medium', 'high', 'xhigh', 'max'] as const
export type GptImage25FlareQuality = (typeof GptImage25FlareQualities)[number]
export type GptImage25FlarePricedQuality = Exclude<GptImage25FlareQuality, 'auto'>

export const GPT_IMAGE_25_FLARE_OUTPUT_USD: Record<
  string,
  Record<GptImage25FlarePricedQuality, number>
> = {
  '1024x768': { low: 0.00402, medium: 0.00903, high: 0.03612, xhigh: 0.0642, max: 0.14445 },
  '1024x1024': { low: 0.00588, medium: 0.01317, high: 0.05268, xhigh: 0.09366, max: 0.21072 },
  '1024x1536': { low: 0.00474, medium: 0.01029, high: 0.04116, xhigh: 0.07377, max: 0.16464 },
  '1920x1072': { low: 0.00441, medium: 0.00951, high: 0.03945, xhigh: 0.07014, max: 0.1578 },
  '2560x1440': { low: 0.00615, medium: 0.01434, high: 0.05529, xhigh: 0.09828, max: 0.2211 },
  '3840x2160': { low: 0.01113, medium: 0.02595, high: 0.10008, xhigh: 0.1779, max: 0.40026 },
}

const TABLE_SIZES = [
  { width: 1024, height: 768 },
  { width: 1024, height: 1024 },
  { width: 1024, height: 1536 },
  { width: 1920, height: 1072 },
  { width: 2560, height: 1440 },
  { width: 3840, height: 2160 },
] as const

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
  return Math.min(GPT_IMAGE_25_FLARE_NUM_IMAGES_MAX, Math.max(1, parsed))
}

function pricedQuality(value: unknown): GptImage25FlarePricedQuality {
  if (value === 'low' || value === 'medium' || value === 'high' || value === 'xhigh' || value === 'max') {
    return value
  }
  if (value === 'auto') return 'max'
  return 'high'
}

function sizeKey(width: number, height: number): string {
  return `${width}x${height}`
}

function nearestTableSize(width: number, height: number): { width: number; height: number } {
  const exact = TABLE_SIZES.find((size) => size.width === width && size.height === height)
  if (exact) return exact
  const pixels = width * height
  let best: { width: number; height: number } = TABLE_SIZES[0]
  let bestDiff = Number.POSITIVE_INFINITY
  for (const size of TABLE_SIZES) {
    const diff = Math.abs(size.width * size.height - pixels)
    if (diff < bestDiff) {
      best = size
      bestDiff = diff
    }
  }
  return best
}

function presetHasDimensions(
  value: string,
): value is Exclude<GptImage25FlareSizePreset, 'auto'> {
  return value in GPT_IMAGE_25_FLARE_PRESET_DIMENSIONS
}

export function gptImage25FlareOutputDimensions(input: {
  imageSizePreset?: unknown
  width?: unknown
  height?: unknown
  referenceImageAssetIds?: readonly string[]
}): { width: number; height: number } {
  const width = safeInteger(input.width)
  const height = safeInteger(input.height)
  if (width != null && height != null) return { width, height }
  const preset = typeof input.imageSizePreset === 'string' ? input.imageSizePreset : undefined
  if (preset && presetHasDimensions(preset)) return GPT_IMAGE_25_FLARE_PRESET_DIMENSIONS[preset]
  if (preset === 'auto' || (input.referenceImageAssetIds?.length ?? 0) > 0) {
    return GPT_IMAGE_25_FLARE_AUTO_QUOTE_SIZE
  }
  return GPT_IMAGE_25_FLARE_PRESET_DIMENSIONS.landscape_4_3
}

export function gptImage25FlareOutputUsd(
  width: number,
  height: number,
  quality: unknown,
): number {
  const size = nearestTableSize(width, height)
  return GPT_IMAGE_25_FLARE_OUTPUT_USD[sizeKey(size.width, size.height)][pricedQuality(quality)]
}

function estimatedPromptUsd(prompt: unknown): number {
  if (typeof prompt !== 'string' || prompt.length === 0) return GPT_IMAGE_25_FLARE_SHORT_PROMPT_USD
  const tokens = Math.ceil(prompt.length / 4)
  const usd = (tokens * GPT_IMAGE_25_FLARE_TEXT_USD_PER_MILLION) / 1_000_000
  return Math.max(GPT_IMAGE_25_FLARE_SHORT_PROMPT_USD, usd)
}

function roundUpTenThousandth(usd: number): number {
  return Math.ceil(usd * 10_000 - 1e-12) / 10_000
}

export type GptImage25FlareReferenceSize = {
  width?: number
  height?: number
}

export function gptImage25FlareReferenceUsd(size?: GptImage25FlareReferenceSize): number {
  const width = size?.width
  const height = size?.height
  if (
    typeof width === 'number' &&
    typeof height === 'number' &&
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0 &&
    width * height > GPT_IMAGE_25_FLARE_SMALL_REF_PIXELS
  ) {
    return GPT_IMAGE_25_FLARE_LARGE_REF_USD
  }
  return GPT_IMAGE_25_FLARE_REF_USD
}

function referenceUsdTotal(
  refCount: number,
  sizes: unknown,
): number {
  const known = Array.isArray(sizes) ? sizes : []
  let total = 0
  for (let index = 0; index < refCount; index += 1) {
    const size = known[index]
    total += gptImage25FlareReferenceUsd(
      size && typeof size === 'object' ? (size as GptImage25FlareReferenceSize) : undefined,
    )
  }
  return total
}

export function gptImage25FlareCostUsd(input: {
  prompt?: unknown
  quality?: unknown
  imageSizePreset?: unknown
  width?: unknown
  height?: unknown
  numImages?: unknown
  referenceImageAssetIds?: readonly string[]
  referenceImageSizes?: unknown
}): number {
  const dims = gptImage25FlareOutputDimensions(input)
  const images = billableImageCount(input.numImages)
  const refs = Math.min(GPT_IMAGE_25_FLARE_REF_IMAGES_MAX, input.referenceImageAssetIds?.length ?? 0)
  const usd =
    images * gptImage25FlareOutputUsd(dims.width, dims.height, input.quality) +
    estimatedPromptUsd(input.prompt) +
    referenceUsdTotal(refs, input.referenceImageSizes)
  return roundUpTenThousandth(usd)
}
