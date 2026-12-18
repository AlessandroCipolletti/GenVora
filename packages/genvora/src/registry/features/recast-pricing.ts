/**
 * Fal list prices.
 * Recast Pro bills output seconds only: https://fal.ai/models/fal-ai/recast-pro
 * H3 Max Recast adds input-video tokens after 4,096 free: https://fal.ai/models/minimax/h3-max/recast
 * One input second is about 6,750 tokens. Each shot counts as at least 2.5 seconds.
 */

import {
  H3_MAX_RECAST_FREE_TOKENS,
  H3_MAX_RECAST_MIN_BILLED_SECONDS,
  H3_MAX_RECAST_MIN_SHOT_SECONDS,
  H3_MAX_RECAST_TOKENS_PER_SECOND,
  H3_MAX_RECAST_USD_PER_1000_TOKENS,
} from './recast-fal-limits.js'

export type RecastProResolution = '480p' | '720p' | '1080p'
export type H3MaxRecastResolution = '768P' | '1080P'

export const RECAST_PRO_USD_PER_SECOND: Record<RecastProResolution, number> = {
  '480p': 0.12,
  '720p': 0.24,
  '1080p': 0.48,
}

export const H3_MAX_RECAST_USD_PER_SECOND: Record<H3MaxRecastResolution, number> = {
  '768P': 0.085,
  '1080P': 0.17,
}

function knownSeconds(value: number | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 0
  return value
}

export function recastProCostInDollars(input: {
  resolution?: string
  videoDurationSeconds?: number
}): number {
  const seconds = knownSeconds(input.videoDurationSeconds)
  const resolution: RecastProResolution =
    input.resolution === '480p' || input.resolution === '1080p' ? input.resolution : '720p'
  return seconds * RECAST_PRO_USD_PER_SECOND[resolution]
}

export function h3MaxRecastTokenSeconds(durationSeconds: number, shotCount: number | undefined): number {
  const shots = shotCount != null && Number.isFinite(shotCount) && shotCount > 0 ? Math.floor(shotCount) : 1
  return Math.max(durationSeconds, shots * H3_MAX_RECAST_MIN_SHOT_SECONDS)
}

export function h3MaxRecastCostInDollars(input: {
  resolution?: string
  videoDurationSeconds?: number
  shotCount?: number
}): number {
  const seconds = knownSeconds(input.videoDurationSeconds)
  if (seconds === 0) return 0
  const resolution: H3MaxRecastResolution = input.resolution === '768P' ? '768P' : '1080P'
  const outputSeconds = Math.max(seconds, H3_MAX_RECAST_MIN_BILLED_SECONDS)
  const tokens = h3MaxRecastTokenSeconds(seconds, input.shotCount) * H3_MAX_RECAST_TOKENS_PER_SECOND
  const billableTokens = Math.max(0, tokens - H3_MAX_RECAST_FREE_TOKENS)
  const tokenUsd = (billableTokens / 1000) * H3_MAX_RECAST_USD_PER_1000_TOKENS
  return outputSeconds * H3_MAX_RECAST_USD_PER_SECOND[resolution] + tokenUsd
}
