import { roundDollars } from '../creditsMath.js'

/** ElevenLabs model used for batch transcription. */
export const ELEVENLABS_SCRIBE_MODEL_ID = 'scribe_v2'

/**
 * ElevenLabs Scribe batch additional usage rate (USD per hour of audio processed).
 * Used for internal `costInDollars` and debit audit logs — not shown in end-user UI.
 */
export const ELEVENLABS_SCRIBE_BATCH_USD_PER_HOUR = 0.22

/** Credits per billed minute for transcribe-audio. */
export const TRANSCRIPTION_AUDIO_CREDITS_PER_MINUTE = 10

/** Minimum credits when duration is unknown or invalid (audio). */
export const TRANSCRIPTION_AUDIO_MIN_CREDITS = 10

/** Credits per billed minute for transcribe-video. */
export const TRANSCRIPTION_VIDEO_CREDITS_PER_MINUTE = 15

/** Minimum credits when duration is unknown or invalid (video). */
export const TRANSCRIPTION_VIDEO_MIN_CREDITS = 15

/** @deprecated Use {@link TRANSCRIPTION_AUDIO_CREDITS_PER_MINUTE}. */
export const TRANSCRIPTION_CREDITS_PER_MINUTE =
  TRANSCRIPTION_AUDIO_CREDITS_PER_MINUTE

/** @deprecated Use {@link TRANSCRIPTION_AUDIO_MIN_CREDITS}. */
export const TRANSCRIPTION_MIN_CREDITS = TRANSCRIPTION_AUDIO_MIN_CREDITS

/**
 * Estimated provider cost in USD from processed audio duration (ElevenLabs batch rate).
 */
export function getElevenLabsTranscriptionProviderCostUsd(
  durationSeconds: number | undefined,
): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return 0
  }
  return (durationSeconds / 3600) * ELEVENLABS_SCRIBE_BATCH_USD_PER_HOUR
}

/**
 * Billable credits from source duration.
 * - Rounds up to whole minutes; charges `creditsPerMinute` per minute.
 * - If duration is missing or non-positive, returns `minCredits`.
 */
export function getTranscriptionCostInCreditsFromDurationSeconds(
  durationSeconds: number | undefined,
  creditsPerMinute: number,
  minCredits: number,
): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return minCredits
  }
  const minutesCeil = Math.ceil(durationSeconds / 60)
  const billedMinutes = Math.max(1, minutesCeil)
  return billedMinutes * creditsPerMinute
}

/** Stored on `generationCreditsDebit` and billing audit for transcription debits. */
export type TranscriptionDebitPricing = {
  kind: 'transcription'
  featureId: 'transcribe-audio' | 'transcribe-video'
  creditsPerMinute: number
  /** Whole minutes billed (ceil); null when duration was unknown at debit time. */
  billedMinutes: number | null
  durationSeconds?: number
  creditsCharged: number
  minCreditsFloor: number
}

/**
 * Fields merged into generation debit JSON and `credits_debited` audit payload.
 */
export function buildTranscriptionDebitLogFields(
  featureId: 'transcribe-audio' | 'transcribe-video',
  durationSeconds: number | undefined,
  creditsPerMinute: number,
  minCredits: number,
  creditsCharged: number,
): { estimatedProviderUsd: number; pricing: TranscriptionDebitPricing } {
  const rawUsd = getElevenLabsTranscriptionProviderCostUsd(durationSeconds)
  const hasDuration =
    durationSeconds != null &&
    Number.isFinite(durationSeconds) &&
    durationSeconds > 0
  const billedMinutes = hasDuration
    ? Math.max(1, Math.ceil(durationSeconds / 60))
    : null
  return {
    estimatedProviderUsd: roundDollars(rawUsd),
    pricing: {
      kind: 'transcription',
      featureId,
      creditsPerMinute,
      billedMinutes,
      durationSeconds: hasDuration ? durationSeconds : undefined,
      creditsCharged,
      minCreditsFloor: minCredits,
    },
  }
}
