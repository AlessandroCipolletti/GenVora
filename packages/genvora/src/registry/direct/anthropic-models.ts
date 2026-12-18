import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'

/** Copied from the host Anthropic chat limits. Do not invent a different cap. */
export const ANTHROPIC_PROMPT_MAX = 250_000
export const ANTHROPIC_REFERENCE_IMAGES_MAX = 10
export const ANTHROPIC_MAX_IMAGE_DIMENSION_PX = 8000
export const ANTHROPIC_MAX_IMAGE_FILE_BYTES = 3_932_160
export const ANTHROPIC_DEFAULT_MAX_OUTPUT_CHARACTERS = 100_000
export const ANTHROPIC_MIN_OUTPUT_CHARACTERS = 500
export const ANTHROPIC_CHARS_PER_TOKEN = 3
export const ANTHROPIC_MIN_OUTPUT_TOKENS = 1

export type AnthropicChatModel = {
  featureId: string
  apiModelId: string
  displayName: string
  description: string
  fixedCredits: number
  priceLabelKey: string
  reasoningPriceLabelKey: string
  maxOutputTokens: number
  contextWindowTokens: number
  supportsOutputEffort: boolean
  supportsAdaptiveThinking: boolean
}

export function anthropicModelSupportsReasoning(model: AnthropicChatModel): boolean {
  return model.supportsOutputEffort || model.supportsAdaptiveThinking
}

/** Characters become tokens with the host estimate, then clamp to the model output cap. */
export function anthropicMaxOutputTokens(maxOutputCharacters: number, maxOutputTokens: number): number {
  const estimated = Math.ceil(maxOutputCharacters / ANTHROPIC_CHARS_PER_TOKEN)
  return Math.min(Math.max(estimated, ANTHROPIC_MIN_OUTPUT_TOKENS), maxOutputTokens)
}

export function anthropicReasoningEnabled(
  input: { reasoning?: boolean },
  model: AnthropicChatModel,
): boolean {
  return input.reasoning === true && anthropicModelSupportsReasoning(model)
}

const models: readonly AnthropicChatModel[] = [
  {
    featureId: 'claude-fable-5-1',
    apiModelId: 'claude-fable-5-1',
    displayName: 'Claude Fable 5.1',
    description: 'nodeDesc.claudeFable51',
    fixedCredits: 50,
    priceLabelKey: 'priceBreakdown.claudeFable51',
    reasoningPriceLabelKey: 'priceBreakdown.claudeFable51WithReasoning',
    maxOutputTokens: 128_000,
    contextWindowTokens: 1_000_000,
    supportsOutputEffort: true,
    supportsAdaptiveThinking: true,
  },
  {
    featureId: 'claude-opus-5-5',
    apiModelId: 'claude-opus-5-5',
    displayName: 'Claude Opus 5.5',
    description: 'nodeDesc.claudeOpus55',
    fixedCredits: 20,
    priceLabelKey: 'priceBreakdown.claudeOpus55',
    reasoningPriceLabelKey: 'priceBreakdown.claudeOpus55WithReasoning',
    maxOutputTokens: 128_000,
    contextWindowTokens: 1_000_000,
    supportsOutputEffort: true,
    supportsAdaptiveThinking: true,
  },
  {
    featureId: 'claude-sonnet-5-5',
    apiModelId: 'claude-sonnet-5-5',
    displayName: 'Claude Sonnet 5.5',
    description: 'nodeDesc.claudeSonnet55',
    fixedCredits: 10,
    priceLabelKey: 'priceBreakdown.claudeSonnet55',
    reasoningPriceLabelKey: 'priceBreakdown.claudeSonnet55WithReasoning',
    maxOutputTokens: 128_000,
    contextWindowTokens: 1_000_000,
    supportsOutputEffort: true,
    supportsAdaptiveThinking: true,
  },
  {
    featureId: 'claude-haiku-5-5',
    apiModelId: 'claude-haiku-5-5',
    displayName: 'Claude Haiku 5.5',
    description: 'nodeDesc.claudeHaiku55',
    fixedCredits: 1,
    priceLabelKey: 'priceBreakdown.claudeHaiku55',
    reasoningPriceLabelKey: 'priceBreakdown.claudeHaiku55WithReasoning',
    maxOutputTokens: 128_000,
    contextWindowTokens: 1_000_000,
    supportsOutputEffort: true,
    supportsAdaptiveThinking: true,
  },
  {
    featureId: 'claude-haiku-4-5',
    apiModelId: 'claude-haiku-4-5-20251001',
    displayName: 'Claude Haiku 4.5',
    description: 'nodeDesc.claudeHaiku45',
    fixedCredits: 10,
    priceLabelKey: 'priceBreakdown.claudeHaiku45',
    reasoningPriceLabelKey: 'priceBreakdown.claudeHaiku45WithReasoning',
    maxOutputTokens: 64_000,
    contextWindowTokens: 200_000,
    supportsOutputEffort: false,
    supportsAdaptiveThinking: false,
  },
  {
    featureId: 'claude-sonnet-4-6',
    apiModelId: 'claude-sonnet-4-6',
    displayName: 'Claude Sonnet 4.6',
    description: 'nodeDesc.claudeSonnet46',
    fixedCredits: 30,
    priceLabelKey: 'priceBreakdown.claudeSonnet46',
    reasoningPriceLabelKey: 'priceBreakdown.claudeSonnet46WithReasoning',
    maxOutputTokens: 128_000,
    contextWindowTokens: 1_000_000,
    supportsOutputEffort: true,
    supportsAdaptiveThinking: true,
  },
  {
    featureId: 'claude-opus-4-8',
    apiModelId: 'claude-opus-4-8',
    displayName: 'Claude Opus 4.8',
    description: 'nodeDesc.claudeOpus48',
    fixedCredits: 30,
    priceLabelKey: 'priceBreakdown.claudeOpus48',
    reasoningPriceLabelKey: 'priceBreakdown.claudeOpus48WithReasoning',
    maxOutputTokens: 128_000,
    contextWindowTokens: 1_000_000,
    supportsOutputEffort: true,
    supportsAdaptiveThinking: true,
  },
  {
    featureId: 'claude-fable-5',
    apiModelId: 'claude-fable-5',
    displayName: 'Claude Fable 5',
    description: 'nodeDesc.claudeFable5',
    fixedCredits: 50,
    priceLabelKey: 'priceBreakdown.claudeFable5',
    reasoningPriceLabelKey: 'priceBreakdown.claudeFable5WithReasoning',
    maxOutputTokens: 128_000,
    contextWindowTokens: 1_000_000,
    supportsOutputEffort: true,
    supportsAdaptiveThinking: true,
  },
]

export const ANTHROPIC_CHAT_MODELS: Readonly<Record<string, AnthropicChatModel>> = Object.fromEntries(
  models.map((model) => [model.featureId, model]),
)

function createAnthropicChatFeature(model: AnthropicChatModel): GenerationFeatureConfig {
  const maxOutputCharacters = model.maxOutputTokens * ANTHROPIC_CHARS_PER_TOKEN
  const supportsReasoning = anthropicModelSupportsReasoning(model)
  const schema = z.object({
    prompt: z.string().trim().min(1).max(ANTHROPIC_PROMPT_MAX),
    referenceImageAssetIds: z.array(z.string().min(1)).max(ANTHROPIC_REFERENCE_IMAGES_MAX).optional(),
    reasoning: z.boolean().optional(),
    maxOutputCharacters: z
      .number()
      .int()
      .min(ANTHROPIC_MIN_OUTPUT_CHARACTERS)
      .max(maxOutputCharacters)
      .default(ANTHROPIC_DEFAULT_MAX_OUTPUT_CHARACTERS),
    apiKey: z.string().optional(),
  })
  const credits = (input: { reasoning?: boolean }) =>
    anthropicReasoningEnabled(input, model) ? model.fixedCredits * 2 : model.fixedCredits
  const params = supportsReasoning
    ? [{ type: 'boolean' as const, key: 'reasoning', label: 'paramLabel.reasoning', booleanPresentation: 'toggle-inline' as const }]
    : []
  return {
    featureId: model.featureId,
    nodeType: model.featureId,
    displayName: model.displayName,
    description: model.description,
    outputAssetType: 'text',
    providerKind: 'anthropic',
    executionRoute: 'anthropic_messages',
    requiresPrompt: true,
    falModels: { textToImage: model.apiModelId, imageToImage: model.apiModelId },
    generationInputSchema: schema,
    inputRestrictions: {
      prompt: { maxLength: ANTHROPIC_PROMPT_MAX },
      referenceImages: {
        maxWidth: ANTHROPIC_MAX_IMAGE_DIMENSION_PX,
        maxHeight: ANTHROPIC_MAX_IMAGE_DIMENSION_PX,
        maxFileSizeBytes: ANTHROPIC_MAX_IMAGE_FILE_BYTES,
      },
    },
    handleDescriptions: {
      inputs: {
        prompt: 'handleDesc.prompt',
        referenceImages: 'handleDesc.referenceImages.anthropicLlm',
      },
      output: 'handleDesc.outputText.anthropicLlm',
    },
    paramDefinitions: [
      ...params,
      {
        type: 'number',
        key: 'maxOutputCharacters',
        label: 'paramLabel.maxOutputCharacters',
        min: ANTHROPIC_MIN_OUTPUT_CHARACTERS,
        max: maxOutputCharacters,
        step: 500,
        defaultValue: ANTHROPIC_DEFAULT_MAX_OUTPUT_CHARACTERS,
        numberPresentation: 'slider-editable',
      },
    ],
    getFalModelId: () => model.apiModelId,
    buildFalPayload: () => ({}),
    costInCredits: (value) => credits(value as { reasoning?: boolean }),
    costInDollars: () => 0,
    getPriceScenarios: () => {
      const scenarios = [
        {
          labelKey: model.priceLabelKey,
          price: 0,
          displayCredits: model.fixedCredits,
          omitCreditsSuffix: true,
        },
      ]
      if (supportsReasoning) {
        scenarios.push({
          labelKey: model.reasoningPriceLabelKey,
          price: 0,
          displayCredits: model.fixedCredits * 2,
          omitCreditsSuffix: true,
        })
      }
      return scenarios
    },
  }
}

export const ANTHROPIC_CHAT_FEATURES: Readonly<Record<string, GenerationFeatureConfig>> = Object.fromEntries(
  models.map((model) => [model.featureId, createAnthropicChatFeature(model)]),
)
