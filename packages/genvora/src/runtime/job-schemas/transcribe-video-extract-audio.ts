import { z } from 'zod'

/** Queue payload. The source video id stays on the submission. `apiKey` is not stored. */
export const schema = z.object({
  subjectId: z.string().min(1),
  apiKey: z.string().min(1).optional(),
})

export type Data = z.infer<typeof schema>
