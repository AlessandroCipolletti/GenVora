import { z } from 'zod'

/** Copied from the host OpenAI chat limits. Do not invent a different cap. */
export const OPENAI_CHAT_PROMPT_MAX = 250_000
export const OPENAI_CHAT_REFERENCE_IMAGES_MAX = 10
export const OPENAI_CHAT_REASONING_EFFORT = 'medium' as const
const OPENAI_CHAT_REASONING_EFFORTS = ['none', 'low', 'medium', 'high', 'xhigh'] as const

export const openAiChatInputSchema = z.object({
  prompt: z.string().trim().min(1).max(OPENAI_CHAT_PROMPT_MAX),
  referenceImageAssetIds: z.array(z.string().min(1)).max(OPENAI_CHAT_REFERENCE_IMAGES_MAX).optional(),
  reasoning: z.boolean().optional(),
  reasoningEffort: z.enum(OPENAI_CHAT_REASONING_EFFORTS).optional(),
  apiKey: z.string().optional(),
})

export type OpenAiChatInput = z.infer<typeof openAiChatInputSchema>

/** Reasoning is on when the host sets the flag or a legacy effort other than `none`. */
export function openAiReasoningEnabled(input: { reasoning?: boolean; reasoningEffort?: string }): boolean {
  if (input.reasoning === true) return true
  return typeof input.reasoningEffort === 'string' && input.reasoningEffort !== 'none'
}
