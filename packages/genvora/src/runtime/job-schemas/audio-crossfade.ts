import { z } from 'zod'

/**
 * Internal join for several text-to-speech clips.
 * The crossfade length is a number. This schema does not accept a shell command.
 */
export const schema = z
  .object({
    subjectId: z.string().min(1),
    mediaIds: z.array(z.string().min(1)).min(2),
    crossfadeSeconds: z.number().positive(),
  })
  .strict()

export type Data = z.infer<typeof schema>
