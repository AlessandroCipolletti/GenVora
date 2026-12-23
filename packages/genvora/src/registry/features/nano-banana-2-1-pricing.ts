/**
 * Nano Banana 2.1 token rates from the Fal model pages.
 * Input $1.764 / 1M. Output text and thinking $8.823 / 1M. Output image $35.294 / 1M.
 * Canonical output image tokens: 1K 1120, 2K 1680, 4K 3780.
 * The short-prompt medium-thinking baseline matches Fal's example usage:
 * 30 input tokens, 200 output text tokens, and the resolution image tokens.
 * Each reference image is about 1,120 input tokens.
 * Video, PDF, web search, and thinking change the real token count.
 * Those extras have no published token count, so the quote stays on the baseline.
 * Fal says every 1,000 prompt or system-prompt tokens adds about $0.002.
 * Prompt tokens are estimated at 4 characters each and never fall below the 30-token baseline.
 * Each output image is its own generation, so the prompt and every input are counted once per image.
 */

import {
  NANO_BANANA_21_REF_IMAGES_MAX,
  type NanoBanana21Resolution,
} from './nano-banana-2-1-fal-limits.js'

export const NANO_BANANA_21_INPUT_USD_PER_MILLION = 1.764
export const NANO_BANANA_21_OUTPUT_TEXT_USD_PER_MILLION = 8.823
export const NANO_BANANA_21_OUTPUT_IMAGE_USD_PER_MILLION = 35.294

export const NANO_BANANA_21_OUTPUT_IMAGE_TOKENS: Record<NanoBanana21Resolution, number> = {
  '1K': 1120,
  '2K': 1680,
  '4K': 3780,
}

export const NANO_BANANA_21_BASE_INPUT_TOKENS = 30
export const NANO_BANANA_21_BASE_OUTPUT_TEXT_TOKENS = 200
export const NANO_BANANA_21_INPUT_IMAGE_TOKENS = 1120

function usdFromTokens(tokens: number, usdPerMillion: number): number {
  return (tokens * usdPerMillion) / 1_000_000
}

export function nanoBanana21PriceUsdPerInputImage(): number {
  return usdFromTokens(NANO_BANANA_21_INPUT_IMAGE_TOKENS, NANO_BANANA_21_INPUT_USD_PER_MILLION)
}

export function nanoBanana21PriceUsdForResolution(resolution: NanoBanana21Resolution): number {
  return (
    usdFromTokens(NANO_BANANA_21_OUTPUT_IMAGE_TOKENS[resolution], NANO_BANANA_21_OUTPUT_IMAGE_USD_PER_MILLION) +
    usdFromTokens(NANO_BANANA_21_BASE_OUTPUT_TEXT_TOKENS, NANO_BANANA_21_OUTPUT_TEXT_USD_PER_MILLION) +
    usdFromTokens(NANO_BANANA_21_BASE_INPUT_TOKENS, NANO_BANANA_21_INPUT_USD_PER_MILLION)
  )
}

function estimatedTextTokens(value: unknown): number {
  return typeof value === 'string' ? Math.ceil(value.length / 4) : 0
}

function billableImageCount(value: unknown): number {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    const parsed = Number(value.trim())
    if (Number.isSafeInteger(parsed)) return parsed
  }
  return 1
}

export function nanoBanana21CostUsd(input: {
  prompt?: unknown
  systemPrompt?: unknown
  resolution?: unknown
  referenceImageAssetIds?: readonly string[]
  numImages?: unknown
}): number {
  const resolution =
    input.resolution === '2K' || input.resolution === '4K' || input.resolution === '1K' ? input.resolution : '1K'
  const refCount = Math.min(NANO_BANANA_21_REF_IMAGES_MAX, input.referenceImageAssetIds?.length ?? 0)
  const images = Math.min(4, Math.max(1, billableImageCount(input.numImages)))
  const textTokens = Math.max(
    NANO_BANANA_21_BASE_INPUT_TOKENS,
    estimatedTextTokens(input.prompt) + estimatedTextTokens(input.systemPrompt),
  )
  const extraInputUsd = usdFromTokens(
    textTokens - NANO_BANANA_21_BASE_INPUT_TOKENS,
    NANO_BANANA_21_INPUT_USD_PER_MILLION,
  )
  const usd =
    images *
    (nanoBanana21PriceUsdForResolution(resolution) +
      extraInputUsd +
      refCount * nanoBanana21PriceUsdPerInputImage())
  return Math.round(usd * 10_000) / 10_000
}
