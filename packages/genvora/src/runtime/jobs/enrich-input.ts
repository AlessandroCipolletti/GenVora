import type { MediaPort } from '../../server/ports.js'
import { textToSpeechSourceContainsManualDialogueTags } from '../../registry/features/text-to-speech.js'
import { readMediaText } from './media-bytes.js'

const AUDIO_DURATION_FEATURES = new Set([
  'speech-to-speech',
  'transcribe-audio',
  'voice-isolation',
  'music-isolation',
])

const VIDEO_DURATION_FEATURES = new Set(['change-voice', 'transcribe-video'])

/**
 * Fields the registry price functions read.
 * Text to speech stores `billableCharacterCount` from inline text or a media text read.
 * Duration-priced audio and video store `probe().durationSeconds`.
 * Fal features use the same probe for source clips and reference video totals.
 * This does not debit.
 */
export async function enrichElevenLabsBillingInput(args: {
  featureId: string
  media: MediaPort
  subjectId: string
  input: Record<string, unknown>
}): Promise<Record<string, unknown>> {
  const next: Record<string, unknown> = { ...args.input }
  delete next.apiKey

  if (args.featureId === 'text-to-speech') {
    const text = await textForBilling(args.media, args.subjectId, next)
    next.billableCharacterCount = text.length
    next.manualDialogueTagsInSource = textToSpeechSourceContainsManualDialogueTags(text)
    next.sourceTextFingerprint = sourceTextFingerprint(text)
    return next
  }

  if (AUDIO_DURATION_FEATURES.has(args.featureId)) {
    const mediaId = stringField(next.audioAssetId)
    if (mediaId) {
      const duration = await probeDuration(args.media, args.subjectId, mediaId)
      if (duration != null) next.audioDurationSeconds = duration
    }
  }

  if (VIDEO_DURATION_FEATURES.has(args.featureId)) {
    const mediaId = stringField(next.videoAssetId)
    if (mediaId) {
      const duration = await probeDuration(args.media, args.subjectId, mediaId)
      if (duration != null) next.videoDurationSeconds = duration
    }
  }

  if (args.featureId === 'ai-music') {
    const length = next.musicLengthMs
    if (typeof length === 'number' && Number.isFinite(length) && length > 0) {
      next.billableMusicLengthMs = Math.floor(length)
    }
  }

  if (positiveNumber(next.videoDurationSeconds) == null) {
    const mediaId = stringField(next.videoAssetId)
    if (mediaId) {
      const duration = await probeDuration(args.media, args.subjectId, mediaId)
      if (duration != null) next.videoDurationSeconds = duration
    }
  }

  if (positiveNumber(next.audioDurationSeconds) == null) {
    const mediaId = stringField(next.audioAssetId)
    if (mediaId) {
      const duration = await probeDuration(args.media, args.subjectId, mediaId)
      if (duration != null) next.audioDurationSeconds = duration
    }
  }

  if (positiveNumber(next.referenceVideoTotalDurationSeconds) == null) {
    const referenceIds = stringList(next.referenceVideoAssetIds)
    let total = 0
    for (const mediaId of referenceIds) {
      const duration = await probeDuration(args.media, args.subjectId, mediaId)
      if (duration != null) total += duration
    }
    if (total > 0) next.referenceVideoTotalDurationSeconds = total
  }

  return next
}

async function textForBilling(media: MediaPort, subjectId: string, input: Record<string, unknown>): Promise<string> {
  const inline = typeof input.inlineSourceText === 'string' ? input.inlineSourceText.trim() : ''
  if (inline.length > 0) return inline
  const textAssetId = stringField(input.textAssetId)
  if (!textAssetId) return ''
  return readMediaText(media, subjectId, textAssetId)
}

async function probeDuration(media: MediaPort, subjectId: string, mediaId: string): Promise<number | undefined> {
  const probe = await media.probe({ subjectId, mediaId })
  const duration = probe.durationSeconds
  if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) return duration
  return undefined
}

function stringField(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
}

function positiveNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

/** Same djb2 fingerprint the host used so a later reuse check can see an edit. */
function sourceTextFingerprint(sourceText: string): string {
  const text = sourceText.trim()
  let hash = 5381 >>> 0
  for (let index = 0; index < text.length; index += 1) {
    hash = (((hash << 5) + hash) ^ text.charCodeAt(index)) >>> 0
  }
  return `djb2:${(hash >>> 0).toString(16)}`
}
