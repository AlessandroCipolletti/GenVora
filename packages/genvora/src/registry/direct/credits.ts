/** 1 USD cent = 1 credit. Copied from the host OpenAI LLM quote. */
export const OPENAI_LLM_CREDITS_PER_USD = 100

/** Reference usage for flagship-tier GPT models. */
export const OPENAI_LLM_PRICING_REFERENCE_FLAGSHIP = {
  inputTokens: 5_000,
  outputTokens: 9_000,
} as const

/** Reference usage for balanced-tier GPT models, including GPT 5.4 mini. */
export const OPENAI_LLM_PRICING_REFERENCE_BALANCED = {
  inputTokens: 10_000,
  outputTokens: 20_000,
} as const

/** Fixed quote from the reference basket. Reasoning doubles the result at call time. */
export function computeOpenAiLlmFixedCredits(params: {
  inputUsdPerMillion: number
  outputUsdPerMillion: number
  referenceInputTokens: number
  referenceOutputTokens: number
}): number {
  const usd =
    (params.referenceInputTokens * params.inputUsdPerMillion) / 1_000_000 +
    (params.referenceOutputTokens * params.outputUsdPerMillion) / 1_000_000
  return Math.max(1, Math.round(usd * OPENAI_LLM_CREDITS_PER_USD))
}
