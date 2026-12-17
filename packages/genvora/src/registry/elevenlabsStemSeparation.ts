/**
 * Helpers for ElevenLabs `POST /v1/music/stem-separation` (two_stems_v1: vocals + instrumental).
 */

const AUDIO_EXT_RE = /\.(mp3|wav|opus|m4a|flac|ogg|aac|aiff)$/i

function baseName(entryPath: string): string {
  const parts = entryPath.split(/[/\\]/)
  return (parts[parts.length - 1] ?? entryPath).toLowerCase()
}

function isAudioStemEntry(entryPath: string): boolean {
  if (!entryPath || entryPath.endsWith('/')) return false
  return AUDIO_EXT_RE.test(entryPath)
}

function looksLikeVocalStem(name: string): boolean {
  return (
    name.includes('vocal') ||
    name.includes('voice') ||
    name.includes('speech') ||
    name.includes('dialogue') ||
    name.includes('dialog')
  )
}

function looksLikeInstrumentalStem(name: string): boolean {
  return (
    name.includes('instrumental') ||
    name.includes('accompaniment') ||
    name.includes('no_vocal') ||
    name.includes('novocal') ||
    name.includes('backing') ||
    (name.includes('music') && !looksLikeVocalStem(name)) ||
    name.includes('other')
  )
}

/**
 * Picks the instrumental / non-vocal stem path inside a two-stems ZIP archive.
 */
export function pickInstrumentalStemEntryName(entryNames: string[]): string {
  const audioEntries = entryNames.filter(isAudioStemEntry)
  if (audioEntries.length === 0) {
    throw new Error('No audio stems found in separation archive')
  }

  const preferred = audioEntries.find((n) =>
    looksLikeInstrumentalStem(baseName(n)),
  )
  if (preferred) return preferred

  const nonVocal = audioEntries.filter((n) => !looksLikeVocalStem(baseName(n)))
  if (nonVocal.length === 1) return nonVocal[0]!

  if (audioEntries.length === 2) {
    const vocalEntry = audioEntries.find((n) => looksLikeVocalStem(baseName(n)))
    if (vocalEntry) {
      const other = audioEntries.find((n) => n !== vocalEntry)
      if (other) return other
    }
  }

  throw new Error('Could not identify instrumental stem in separation archive')
}
