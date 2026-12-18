import { createOpenAiChatFeature } from './create-direct-feature.js'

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
