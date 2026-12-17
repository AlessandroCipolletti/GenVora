import { z } from 'zod'
import {
  ELEVENLABS_CLASSIC_TTS_SPEED_MAX,
  ELEVENLABS_CLASSIC_TTS_SPEED_MIN,
} from '../../registry/features/text-to-speech.js'

/**
 * Internal speed step for text to speech and speech to speech.
 * Speed is a number. This schema does not accept a shell command.
 */
export const schema = z.object({
  subjectId: z.string().min(1),
  mediaId: z.string().min(1),
  speed: z.number().min(ELEVENLABS_CLASSIC_TTS_SPEED_MIN).max(ELEVENLABS_CLASSIC_TTS_SPEED_MAX),
})

export type Data = z.infer<typeof schema>
