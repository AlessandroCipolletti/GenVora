/**
 * GPT Image 2.6 list prices from the Fal model pages.
 * Text input is $5.00 / 1M tokens. Image input is $8.00 / 1M tokens.
 * Reported text output, including reasoning, is $10.00 / 1M tokens.
 * The published tables are the estimated image-output cost of one still image.
 * They exclude prompt text, reference images, and reported text-output tokens.
 * A short prompt adds about $0.0001. Prompt tokens are estimated at 4 characters each.
 * quality auto is not a fixed-price tier, so the quote uses the max column.
 * Reasoning token counts are not published, so the quote does not add a reasoning adder.
 * Each extra still image when num_images is above 1 repeats the output price.
 * Each reference, mask, or markup image is added once at the published example adder of about $0.008.
 * GIF frame usage is not in the still-image table. Fal says frame count affects usage, so a GIF quote
 * repeats the still-image output price once per frame. That is a conservative estimate, not a published GIF rate.
 * SVG conversion tokens are not published, so an SVG quote stays on the still-image price.
 * Edit default size auto has no published pixel size, so the quote uses 1024×1024.
 * Square images use a larger token grid than rectangles with a similar pixel count, so nearest-size
 * matching keeps square, portrait, and landscape rows apart. A size that is not in the table rounds up
 * to the next published size of the same orientation so the quote does not fall onto a cheaper row.
 * Fal rounds the total up to $0.0001.
 */

import {
  GPT_IMAGE_26_FRAME_COUNT_DEFAULT,
  GPT_IMAGE_26_FRAME_COUNT_MAX,
  GPT_IMAGE_26_NUM_IMAGES_MAX,
  GPT_IMAGE_26_REF_IMAGES_MAX,
} from './gpt-image-2-6-fal-limits.js'

export const GPT_IMAGE_26_TEXT_USD_PER_MILLION = 5
export const GPT_IMAGE_26_SHORT_PROMPT_USD = 0.0001
export const GPT_IMAGE_26_REF_USD = 0.008
export const GPT_IMAGE_26_AUTO_QUOTE_SIZE = { width: 1024, height: 1024 } as const

export const GptImage26Qualities = ['auto', 'low', 'medium', 'high', 'xhigh', 'max'] as const
export type GptImage26Quality = (typeof GptImage26Qualities)[number]
export type GptImage26PricedQuality = Exclude<GptImage26Quality, 'auto'>

export const GPT_IMAGE_26_OUTPUT_USD: Record<string, Record<GptImage26PricedQuality, number>> = {
  '1024x768': { low: 0.01689, medium: 0.02979, high: 0.03612, xhigh: 0.0642, max: 0.14445 },
  '1024x1024': { low: 0.02469, medium: 0.04347, high: 0.05268, xhigh: 0.09366, max: 0.21072 },
  '1536x1536': { low: 0.03516, medium: 0.06216, high: 0.07533, xhigh: 0.13392, max: 0.30132 },
  '2048x2048': { low: 0.05001, medium: 0.08832, high: 0.10704, xhigh: 0.19029, max: 0.42816 },
  '2880x2880': { low: 0.08304, medium: 0.14682, high: 0.1779, xhigh: 0.31626, max: 0.71157 },
  '1024x1536': { low: 0.01992, medium: 0.03396, high: 0.04116, xhigh: 0.07377, max: 0.16464 },
  '1920x1072': { low: 0.01851, medium: 0.03138, high: 0.03945, xhigh: 0.07014, max: 0.1578 },
  '2560x1440': { low: 0.02583, medium: 0.04731, high: 0.05529, xhigh: 0.09828, max: 0.2211 },
  '3840x2160': { low: 0.04674, medium: 0.08565, high: 0.10008, xhigh: 0.1779, max: 0.40026 },
}

const TABLE_SIZES = [
  { width: 1024, height: 768 },
  { width: 1024, height: 1024 },
  { width: 1536, height: 1536 },
  { width: 2048, height: 2048 },
  { width: 2880, height: 2880 },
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
  return Math.min(GPT_IMAGE_26_NUM_IMAGES_MAX, Math.max(1, parsed))
}

function pricedQuality(value: unknown): GptImage26PricedQuality {
  if (value === 'low' || value === 'medium' || value === 'high' || value === 'xhigh' || value === 'max') {
    return value
  }
  if (value === 'auto') return 'max'
  return 'high'
}

function sizeKey(width: number, height: number): string {
  return `${width}x${height}`
}

const PRESET_QUOTE_SIZE: Record<string, { width: number; height: number }> = {
  square_hd: { width: 1024, height: 1024 },
  square: { width: 1024, height: 1024 },
  portrait_4_3: { width: 1024, height: 1536 },
  portrait_16_9: { width: 1024, height: 1536 },
  landscape_4_3: { width: 1024, height: 768 },
  landscape_16_9: { width: 1920, height: 1072 },
}

function orientation(width: number, height: number): 'square' | 'portrait' | 'landscape' {
  if (width === height) return 'square'
  return width > height ? 'landscape' : 'portrait'
}

function nearestTableSize(width: number, height: number): { width: number; height: number } {
  const exact = TABLE_SIZES.find((size) => size.width === width && size.height === height)
  if (exact) return exact
  const want = orientation(width, height)
  const pool = TABLE_SIZES.filter((size) => orientation(size.width, size.height) === want)
  const candidates = pool.length > 0 ? pool : TABLE_SIZES
  const pixels = width * height
  const largerOrEqual = candidates.filter((size) => size.width * size.height >= pixels)
  const ranked = (largerOrEqual.length > 0 ? largerOrEqual : candidates).slice().sort((left, right) => {
    const leftPixels = left.width * left.height
    const rightPixels = right.width * right.height
    return largerOrEqual.length > 0 ? leftPixels - rightPixels : rightPixels - leftPixels
  })
  return ranked[0] ?? candidates[0]
}

export function gptImage26OutputDimensions(input: {
  imageSizePreset?: unknown
  width?: unknown
  height?: unknown
  referenceImageAssetIds?: readonly string[]
}): { width: number; height: number } {
  const width = safeInteger(input.width)
  const height = safeInteger(input.height)
  if (width != null && height != null) return { width, height }
  const preset = typeof input.imageSizePreset === 'string' ? input.imageSizePreset : undefined
  if (preset && PRESET_QUOTE_SIZE[preset]) return PRESET_QUOTE_SIZE[preset]
  if (preset === 'auto' || (input.referenceImageAssetIds?.length ?? 0) > 0) {
    return GPT_IMAGE_26_AUTO_QUOTE_SIZE
  }
  return PRESET_QUOTE_SIZE.landscape_4_3
}

export function gptImage26OutputUsd(width: number, height: number, quality: unknown): number {
  const size = nearestTableSize(width, height)
  return GPT_IMAGE_26_OUTPUT_USD[sizeKey(size.width, size.height)][pricedQuality(quality)]
}

function estimatedPromptUsd(prompt: unknown): number {
  if (typeof prompt !== 'string' || prompt.length === 0) return GPT_IMAGE_26_SHORT_PROMPT_USD
  const tokens = Math.ceil(prompt.length / 4)
  const usd = (tokens * GPT_IMAGE_26_TEXT_USD_PER_MILLION) / 1_000_000
  return Math.max(GPT_IMAGE_26_SHORT_PROMPT_USD, usd)
}

function roundUpTenThousandth(usd: number): number {
  return Math.ceil(usd * 10_000 - 1e-12) / 10_000
}

function billableFrameCount(outputFormat: unknown, frameCount: unknown): number {
  if (outputFormat !== 'gif') return 1
  const parsed = safeInteger(frameCount)
  if (parsed == null) return GPT_IMAGE_26_FRAME_COUNT_DEFAULT
  return Math.min(GPT_IMAGE_26_FRAME_COUNT_MAX, Math.max(1, parsed))
}

function billedAsset(value: unknown): number {
  return typeof value === 'string' && value.length > 0 ? 1 : 0
}

export function gptImage26CostUsd(input: {
  prompt?: unknown
  quality?: unknown
  imageSizePreset?: unknown
  width?: unknown
  height?: unknown
  numImages?: unknown
  outputFormat?: unknown
  frameCount?: unknown
  referenceImageAssetIds?: readonly string[]
  maskAssetId?: unknown
  markupAssetId?: unknown
}): number {
  const dims = gptImage26OutputDimensions(input)
  const images = billableImageCount(input.numImages)
  const frames = billableFrameCount(input.outputFormat, input.frameCount)
  const refs = Math.min(GPT_IMAGE_26_REF_IMAGES_MAX, input.referenceImageAssetIds?.length ?? 0)
  const extras = billedAsset(input.maskAssetId) + billedAsset(input.markupAssetId)
  const usd =
    images * frames * gptImage26OutputUsd(dims.width, dims.height, input.quality) +
    estimatedPromptUsd(input.prompt) +
    (refs + extras) * GPT_IMAGE_26_REF_USD
  return roundUpTenThousandth(usd)
}
