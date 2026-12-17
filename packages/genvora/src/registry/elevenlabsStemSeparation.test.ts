import { describe, expect, it } from './expect.js'
import { pickInstrumentalStemEntryName } from './elevenlabsStemSeparation.js'

describe('pickInstrumentalStemEntryName', () => {
  it('prefers instrumental filename', () => {
    expect(
      pickInstrumentalStemEntryName(['vocals.mp3', 'instrumental.mp3']),
    ).toBe('instrumental.mp3')
  })

  it('excludes vocal stem when two files and one is vocals', () => {
    expect(pickInstrumentalStemEntryName(['vocals.wav', 'other.wav'])).toBe(
      'other.wav',
    )
  })

  it('throws when no audio files', () => {
    expect(() => pickInstrumentalStemEntryName(['readme.txt'])).toThrow(
      /No audio stems/,
    )
  })
})
