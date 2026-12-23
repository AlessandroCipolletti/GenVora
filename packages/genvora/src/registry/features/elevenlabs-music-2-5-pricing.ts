/**
 * Fal list price for ElevenLabs Music v2.5.
 * $0.6 per output audio minute, rounded up to the next minute.
 * A 30-second song is billed as 1 minute. A known prompt length or composition-plan
 * total uses that duration. A prompt without music_length_ms quotes the 10-minute maximum
 * because the model chooses the length.
 */

import { roundDollars } from '../creditsMath.js'
import {
  ELEVENLABS_MUSIC_25_LENGTH_MS_MAX,
  ELEVENLABS_MUSIC_25_LENGTH_MS_MIN,
} from './elevenlabs-music-2-5-fal-limits.js'

export const ELEVENLABS_MUSIC_25_USD_PER_MINUTE = 0.6

function finitePositive(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

export function elevenLabsMusic25PlanDurationMs(compositionPlan: unknown): number | undefined {
  if (!compositionPlan || typeof compositionPlan !== 'object') return undefined
  const chunks = (compositionPlan as { chunks?: unknown }).chunks
  if (!Array.isArray(chunks) || chunks.length === 0) return undefined
  let total = 0
  for (const chunk of chunks) {
    if (!chunk || typeof chunk !== 'object') return undefined
    const duration = finitePositive((chunk as { durationMs?: unknown; duration_ms?: unknown }).durationMs)
      ?? finitePositive((chunk as { duration_ms?: unknown }).duration_ms)
    if (duration == null) return undefined
    total += duration
  }
  return total
}

export function elevenLabsMusic25BillableMs(input: {
  musicLengthMs?: unknown
  compositionPlan?: unknown
}): number {
  const planMs = elevenLabsMusic25PlanDurationMs(input.compositionPlan)
  if (planMs != null) {
    return Math.min(ELEVENLABS_MUSIC_25_LENGTH_MS_MAX, Math.max(ELEVENLABS_MUSIC_25_LENGTH_MS_MIN, planMs))
  }
  const length = finitePositive(input.musicLengthMs)
  if (length != null) {
    return Math.min(ELEVENLABS_MUSIC_25_LENGTH_MS_MAX, Math.max(ELEVENLABS_MUSIC_25_LENGTH_MS_MIN, length))
  }
  return ELEVENLABS_MUSIC_25_LENGTH_MS_MAX
}

export function elevenLabsMusic25BillableMinutes(input: {
  musicLengthMs?: unknown
  compositionPlan?: unknown
}): number {
  return Math.max(1, Math.ceil(elevenLabsMusic25BillableMs(input) / 60_000))
}

export function elevenLabsMusic25CostUsd(input: {
  musicLengthMs?: unknown
  compositionPlan?: unknown
}): number {
  return roundDollars(elevenLabsMusic25BillableMinutes(input) * ELEVENLABS_MUSIC_25_USD_PER_MINUTE)
}
