import { createOpenAiChatFeature } from './create-direct-feature.js'
import {
  computeOpenAiLlmFixedCredits,
  OPENAI_LLM_PRICING_REFERENCE_BALANCED,
  OPENAI_LLM_PRICING_REFERENCE_FLAGSHIP,
} from './credits.js'

/** Host model id and the fixed quote from `gpt-5-4-mini` (10 credits, doubled when reasoning is on). */
export const GPT_5_4_MINI_MODEL_ID = 'gpt-5.4-mini'
export const GPT_5_4_MINI_CREDITS = 10

export const GPT_5_4_MINI_FEATURE = createOpenAiChatFeature({
  featureId: 'gpt-5-4-mini',
  displayName: 'GPT 5.4 mini',
  description: 'nodeDesc.gpt54Mini',
  modelId: GPT_5_4_MINI_MODEL_ID,
  fixedCredits: GPT_5_4_MINI_CREDITS,
  priceLabelKey: 'priceBreakdown.gpt54Mini',
  reasoningPriceLabelKey: 'priceBreakdown.gpt54MiniWithReasoning',
})

function flagshipCredits(inputUsdPerMillion: number, outputUsdPerMillion: number): number {
  return computeOpenAiLlmFixedCredits({
    inputUsdPerMillion,
    outputUsdPerMillion,
    referenceInputTokens: OPENAI_LLM_PRICING_REFERENCE_FLAGSHIP.inputTokens,
    referenceOutputTokens: OPENAI_LLM_PRICING_REFERENCE_FLAGSHIP.outputTokens,
  })
}

function balancedCredits(inputUsdPerMillion: number, outputUsdPerMillion: number): number {
  return computeOpenAiLlmFixedCredits({
    inputUsdPerMillion,
    outputUsdPerMillion,
    referenceInputTokens: OPENAI_LLM_PRICING_REFERENCE_BALANCED.inputTokens,
    referenceOutputTokens: OPENAI_LLM_PRICING_REFERENCE_BALANCED.outputTokens,
  })
}

export const GPT_6_ASTRA_MODEL_ID = 'gpt-6-astra'
export const GPT_6_ASTRA_CREDITS = flagshipCredits(10, 50)
export const GPT_6_ASTRA_FEATURE = createOpenAiChatFeature({
  featureId: 'gpt-6-astra',
  displayName: 'GPT 6 Astra',
  description: 'nodeDesc.gpt6Astra',
  modelId: GPT_6_ASTRA_MODEL_ID,
  fixedCredits: GPT_6_ASTRA_CREDITS,
  priceLabelKey: 'priceBreakdown.gpt6Astra',
  reasoningPriceLabelKey: 'priceBreakdown.gpt6AstraWithReasoning',
})

export const GPT_61_SOL_MODEL_ID = 'gpt-6.1-sol'
export const GPT_61_SOL_CREDITS = flagshipCredits(2, 10)
export const GPT_61_SOL_FEATURE = createOpenAiChatFeature({
  featureId: 'gpt-6-1-sol',
  displayName: 'GPT 6.1 Sol',
  description: 'nodeDesc.gpt61Sol',
  modelId: GPT_61_SOL_MODEL_ID,
  fixedCredits: GPT_61_SOL_CREDITS,
  priceLabelKey: 'priceBreakdown.gpt61Sol',
  reasoningPriceLabelKey: 'priceBreakdown.gpt61SolWithReasoning',
})

export const GPT_56_SOL_MODEL_ID = 'gpt-5.6-sol'
export const GPT_56_SOL_CREDITS = flagshipCredits(4, 20)
export const GPT_56_SOL_FEATURE = createOpenAiChatFeature({
  featureId: 'gpt-5-6-sol',
  displayName: 'GPT 5.6 Sol',
  description: 'nodeDesc.gpt56Sol',
  modelId: GPT_56_SOL_MODEL_ID,
  fixedCredits: GPT_56_SOL_CREDITS,
  priceLabelKey: 'priceBreakdown.gpt56Sol',
  reasoningPriceLabelKey: 'priceBreakdown.gpt56SolWithReasoning',
})

export const GPT_56_TERRA_MODEL_ID = 'gpt-5.6-terra'
export const GPT_56_TERRA_CREDITS = balancedCredits(2, 12)
export const GPT_56_TERRA_FEATURE = createOpenAiChatFeature({
  featureId: 'gpt-5-6-terra',
  displayName: 'GPT 5.6 Terra',
  description: 'nodeDesc.gpt56Terra',
  modelId: GPT_56_TERRA_MODEL_ID,
  fixedCredits: GPT_56_TERRA_CREDITS,
  priceLabelKey: 'priceBreakdown.gpt56Terra',
  reasoningPriceLabelKey: 'priceBreakdown.gpt56TerraWithReasoning',
})

export const GPT_56_LUNA_MODEL_ID = 'gpt-5.6-luna'
export const GPT_56_LUNA_CREDITS = balancedCredits(0.2, 1.2)
export const GPT_56_LUNA_FEATURE = createOpenAiChatFeature({
  featureId: 'gpt-5-6-luna',
  displayName: 'GPT 5.6 Luna',
  description: 'nodeDesc.gpt56Luna',
  modelId: GPT_56_LUNA_MODEL_ID,
  fixedCredits: GPT_56_LUNA_CREDITS,
  priceLabelKey: 'priceBreakdown.gpt56Luna',
  reasoningPriceLabelKey: 'priceBreakdown.gpt56LunaWithReasoning',
})

export const GPT_6_LUNA_MODEL_ID = 'gpt-6-luna'
export const GPT_6_LUNA_CREDITS = balancedCredits(0.1, 0.5)
export const GPT_6_LUNA_FEATURE = createOpenAiChatFeature({
  featureId: 'gpt-6-luna',
  displayName: 'GPT 6 Luna',
  description: 'nodeDesc.gpt6Luna',
  modelId: GPT_6_LUNA_MODEL_ID,
  fixedCredits: GPT_6_LUNA_CREDITS,
  priceLabelKey: 'priceBreakdown.gpt6Luna',
  reasoningPriceLabelKey: 'priceBreakdown.gpt6LunaWithReasoning',
})

export const GPT_55_MODEL_ID = 'gpt-5.5'
export const GPT_55_CREDITS = 30
export const GPT_55_FEATURE = createOpenAiChatFeature({
  featureId: 'gpt-5-5',
  displayName: 'GPT 5.5',
  description: 'nodeDesc.gpt55',
  modelId: GPT_55_MODEL_ID,
  fixedCredits: GPT_55_CREDITS,
  priceLabelKey: 'priceBreakdown.gpt55',
  reasoningPriceLabelKey: 'priceBreakdown.gpt55WithReasoning',
})

/** These two models send `reasoning_effort: low` when the host leaves reasoning off. */
export const OPENAI_CHAT_LOW_EFFORT_MODELS = new Set([GPT_6_ASTRA_MODEL_ID, GPT_61_SOL_MODEL_ID])
