import { z } from 'zod'
import { creditsFromUsd, roundDollars } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'
import { OPENAI_LLM_PRICING_REFERENCE_FLAGSHIP } from './credits.js'

/** Copied from the host Gemini multimodal limits. Do not invent a different cap. */
export const GEMINI_PROMPT_MAX = 250_000
export const GEMINI_MAX_REFERENCE_IMAGES = 6
export const GEMINI_MAX_VIDEOS = 3
export const GEMINI_MAX_AUDIOS = 3
export const GEMINI_MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024
export const GEMINI_INLINE_SAFE_BYTES = 20 * 1024 * 1024
export const GEMINI_VIDEO_SAMPLING_FPS = 6
export const GEMINI_31_PRO_MODEL_ID = 'gemini-3.1-pro-preview'
export const GEMINI_4_ARGON_MODEL_ID = 'gemini-4-argon'
export const GEMINI_4_ARGON_MAX_OUTPUT_TOKENS = 65_536

export const GEMINI_31_PRO_TEXT_CREDITS = 30
export const GEMINI_31_PRO_VIDEO_CREDITS = 50
export const GEMINI_31_PRO_TEXT_DOLLARS = 0.14
export const GEMINI_31_PRO_VIDEO_DOLLARS = 0.23

const ARGON_TEXT_DOLLARS = roundDollars(
  (OPENAI_LLM_PRICING_REFERENCE_FLAGSHIP.inputTokens * 4) / 1_000_000 +
    (OPENAI_LLM_PRICING_REFERENCE_FLAGSHIP.outputTokens * 20) / 1_000_000,
)
export const GEMINI_4_ARGON_TEXT_DOLLARS = ARGON_TEXT_DOLLARS
export const GEMINI_4_ARGON_VIDEO_DOLLARS = 0.35
export const GEMINI_4_ARGON_TEXT_CREDITS = creditsFromUsd(GEMINI_4_ARGON_TEXT_DOLLARS)
export const GEMINI_4_ARGON_VIDEO_CREDITS = creditsFromUsd(GEMINI_4_ARGON_VIDEO_DOLLARS)

/** Copied from the host Gemini multimodal call. It is sent at request time and is not stored. */
export const GEMINI_RESPONSE_FORMAT_INSTRUCTION =
  'Return only the deliverable the prompt above requests. Write it as finished output, not as a chat message: omit greetings, acknowledgments, prefaces, meta commentary, and closings. Begin with the requested content and stop when it is complete.'

export const geminiMultimodalInputSchema = z.object({
  prompt: z.string().trim().min(1).max(GEMINI_PROMPT_MAX),
  referenceImageAssetIds: z.array(z.string().min(1)).max(GEMINI_MAX_REFERENCE_IMAGES).default([]),
  videoAssetIds: z.array(z.string().min(1)).max(GEMINI_MAX_VIDEOS).default([]),
  audioAssetIds: z.array(z.string().min(1)).max(GEMINI_MAX_AUDIOS).default([]),
  apiKey: z.string().optional(),
})

export type GeminiMultimodalInput = z.infer<typeof geminiMultimodalInputSchema>

export function geminiHasVideo(input: { videoAssetIds?: readonly string[] }): boolean {
  return (input.videoAssetIds?.length ?? 0) > 0
}

export type GeminiMultimodalModel = {
  featureId: string
  apiModelId: string
  displayName: string
  description: string
  textCredits: number
  videoCredits: number
  textDollars: number
  videoDollars: number
  priceLabelKey: string
  videoPriceLabelKey: string
  maxOutputTokens?: number
  thinkingLevel?: 'medium'
}

const models: readonly GeminiMultimodalModel[] = [
  {
    featureId: 'gemini-3-1-pro-multimodal',
    apiModelId: GEMINI_31_PRO_MODEL_ID,
    displayName: 'Gemini 3.1 Pro',
    description: 'nodeDesc.gemini31ProMultimodal',
    textCredits: GEMINI_31_PRO_TEXT_CREDITS,
    videoCredits: GEMINI_31_PRO_VIDEO_CREDITS,
    textDollars: GEMINI_31_PRO_TEXT_DOLLARS,
    videoDollars: GEMINI_31_PRO_VIDEO_DOLLARS,
    priceLabelKey: 'priceBreakdown.gemini31ProMultimodal',
    videoPriceLabelKey: 'priceBreakdown.gemini31ProMultimodalWithVideo',
  },
  {
    featureId: 'gemini-4-argon',
    apiModelId: GEMINI_4_ARGON_MODEL_ID,
    displayName: 'Gemini 4 Argon',
    description: 'nodeDesc.gemini4Argon',
    textCredits: GEMINI_4_ARGON_TEXT_CREDITS,
    videoCredits: GEMINI_4_ARGON_VIDEO_CREDITS,
    textDollars: GEMINI_4_ARGON_TEXT_DOLLARS,
    videoDollars: GEMINI_4_ARGON_VIDEO_DOLLARS,
    priceLabelKey: 'priceBreakdown.gemini4Argon',
    videoPriceLabelKey: 'priceBreakdown.gemini4ArgonWithVideo',
    maxOutputTokens: GEMINI_4_ARGON_MAX_OUTPUT_TOKENS,
    thinkingLevel: 'medium',
  },
]

export const GEMINI_MULTIMODAL_MODELS: Readonly<Record<string, GeminiMultimodalModel>> = Object.fromEntries(
  models.map((model) => [model.featureId, model]),
)

function createGeminiFeature(model: GeminiMultimodalModel): GenerationFeatureConfig {
  const credits = (input: { videoAssetIds?: readonly string[] }) =>
    geminiHasVideo(input) ? model.videoCredits : model.textCredits
  const dollars = (input: { videoAssetIds?: readonly string[] }) =>
    geminiHasVideo(input) ? model.videoDollars : model.textDollars
  return {
    featureId: model.featureId,
    nodeType: model.featureId,
    displayName: model.displayName,
    description: model.description,
    outputAssetType: 'text',
    providerKind: 'gemini',
    executionRoute: 'gemini_generate_content',
    requiresPrompt: true,
    falModels: { textToImage: model.apiModelId, imageToImage: model.apiModelId },
    generationInputSchema: geminiMultimodalInputSchema,
    inputRestrictions: {
      prompt: { maxLength: GEMINI_PROMPT_MAX },
      referenceImages: { maxFileSizeBytes: GEMINI_MAX_FILE_BYTES },
      video: { maxFileSizeBytes: GEMINI_MAX_FILE_BYTES },
      audio: { maxFileSizeBytes: GEMINI_MAX_FILE_BYTES },
    },
    handleDescriptions: {
      inputs: {
        prompt: 'handleDesc.prompt',
        referenceImages: 'handleDesc.referenceImages.gemini31ProMultimodal',
        video: 'handleDesc.videoInputGemini31ProMultimodal',
        audio: 'handleDesc.audioInputGemini31ProMultimodal',
      },
      output: 'handleDesc.outputText.gemini31ProMultimodal',
    },
    paramDefinitions: [],
    getFalModelId: () => model.apiModelId,
    buildFalPayload: () => ({}),
    costInCredits: (value) => credits(value as { videoAssetIds?: string[] }),
    costInDollars: (value) => dollars(value as { videoAssetIds?: string[] }),
    getPriceScenarios: () => [
      {
        labelKey: model.priceLabelKey,
        price: 0,
        displayCredits: model.textCredits,
        omitCreditsSuffix: true,
      },
      {
        labelKey: model.videoPriceLabelKey,
        price: 0,
        displayCredits: model.videoCredits,
        omitCreditsSuffix: true,
      },
    ],
  }
}

export const GEMINI_MULTIMODAL_FEATURES: Readonly<Record<string, GenerationFeatureConfig>> = Object.fromEntries(
  models.map((model) => [model.featureId, createGeminiFeature(model)]),
)
