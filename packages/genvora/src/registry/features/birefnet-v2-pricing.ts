/**
 * Fal list price for BiRefNet v2.
 * The model page bills GPU-A100 compute time. Fal publishes $0.000575 per compute second.
 * Compute seconds are unknown before the run, so a quote uses a conservative $0.01 estimate.
 * A video quote scales that estimate by the known duration in whole seconds, minimum 1.
 */

import { roundDollars } from '../creditsMath.js'

export const BIREFNET_V2_USD_PER_COMPUTE_SECOND = 0.000575
export const BIREFNET_V2_QUOTE_USD = 0.01

export type BirefnetV2Mode = 'image' | 'video'

function finitePositive(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

export function birefnetV2BillableSeconds(videoDurationSeconds: unknown): number {
  const duration = finitePositive(videoDurationSeconds)
  if (duration == null) return 1
  return Math.max(1, Math.ceil(duration))
}

export function birefnetV2CostUsd(input: {
  mode: BirefnetV2Mode
  videoDurationSeconds?: unknown
}): number {
  if (input.mode !== 'video') return BIREFNET_V2_QUOTE_USD
  return roundDollars(BIREFNET_V2_QUOTE_USD * birefnetV2BillableSeconds(input.videoDurationSeconds))
}
