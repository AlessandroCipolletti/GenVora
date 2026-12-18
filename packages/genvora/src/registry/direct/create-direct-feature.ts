import type { GenerationFeatureConfig } from '../types.js'
import {
  OPENAI_CHAT_PROMPT_MAX,
  openAiChatInputSchema,
  openAiReasoningEnabled,
  type OpenAiChatInput,
} from './types.js'

export function createOpenAiChatFeature(input: {
  featureId: string
  displayName: string
  description: string
  modelId: string
  /** Credits without reasoning. Reasoning doubles this quote. `costInDollars` stays 0. */
  fixedCredits: number
  priceLabelKey: string
  reasoningPriceLabelKey: string
}): GenerationFeatureConfig<typeof openAiChatInputSchema, string> {
  const credits = (value: OpenAiChatInput) =>
    openAiReasoningEnabled(value) ? input.fixedCredits * 2 : input.fixedCredits
  return {
    featureId: input.featureId,
    nodeType: input.featureId,
    displayName: input.displayName,
    description: input.description,
    outputAssetType: 'text',
    providerKind: 'openai',
    executionRoute: 'openai_chat',
    requiresPrompt: true,
    falModels: { textToImage: input.modelId, imageToImage: input.modelId },
    generationInputSchema: openAiChatInputSchema,
    inputRestrictions: { prompt: { maxLength: OPENAI_CHAT_PROMPT_MAX } },
    handleDescriptions: {
      inputs: {
        prompt: 'handleDesc.prompt',
        referenceImages: 'handleDesc.referenceImages.openAiLlm',
      },
      output: 'handleDesc.outputText.openAiLlm',
    },
    paramDefinitions: [
      { type: 'boolean', key: 'reasoning', label: 'paramLabel.reasoning', booleanPresentation: 'toggle-inline' },
    ],
    getFalModelId: () => input.modelId,
    buildFalPayload: () => ({}),
    costInCredits: (value) => credits(value),
    costInDollars: () => 0,
    getPriceScenarios: () => [
      {
        labelKey: input.priceLabelKey,
        price: 0,
        displayCredits: input.fixedCredits,
        omitCreditsSuffix: true,
      },
      {
        labelKey: input.reasoningPriceLabelKey,
        price: 0,
        displayCredits: input.fixedCredits * 2,
        omitCreditsSuffix: true,
      },
    ],
  }
}
