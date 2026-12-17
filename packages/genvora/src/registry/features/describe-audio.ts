import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'

const AUDIO_UNDERSTANDING_MODEL = 'fal-ai/audio-understanding'

/** Fixed provider cost per successful run (internal estimate). */
const DESCRIBE_AUDIO_FLAT_USD = 0.03

/** Fixed credits charged per run (product pricing). */
const DESCRIBE_AUDIO_FLAT_CREDITS = 10

/** Prompt sent to audio-understanding; the workflow node has no prompt field. */
export const DESCRIBE_AUDIO_FIXED_PROMPT =
  'What is being discussed in this audio? just give me the detailed analysis, with no conversational text. just text, no markdown formatting'

export const DescribeAudioParamsSchema = z.object({})
export type DescribeAudioParams = z.infer<typeof DescribeAudioParamsSchema>

export const DescribeAudioGenerationInputSchema = z.object({
  audioAssetId: z.string().uuid(),
})
export type DescribeAudioGenerationInput = z.infer<
  typeof DescribeAudioGenerationInputSchema
>

export const DESCRIBE_AUDIO_FEATURE: GenerationFeatureConfig<
  typeof DescribeAudioGenerationInputSchema,
  'describe-audio'
> = {
  featureId: 'describe-audio',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'describe-audio',
  displayName: 'Describe Audio',
  description: 'nodeDesc.describeAudio',
  outputAssetType: 'text',
  handleDescriptions: {
    inputs: {
      audio: 'handleDesc.audioInput',
    },
    output: 'handleDesc.outputText.describeAudio',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: AUDIO_UNDERSTANDING_MODEL,
    imageToImage: AUDIO_UNDERSTANDING_MODEL,
  },
  generationInputSchema: DescribeAudioGenerationInputSchema,
  inputRestrictions: {},
  getFalModelId() {
    return AUDIO_UNDERSTANDING_MODEL
  },
  buildFalPayload(input: DescribeAudioGenerationInput) {
    return {
      audioAssetId: input.audioAssetId,
      prompt: DESCRIBE_AUDIO_FIXED_PROMPT,
      detailed_analysis: true,
    }
  },
  costInCredits() {
    return DESCRIBE_AUDIO_FLAT_CREDITS
  },
  costInDollars() {
    return DESCRIBE_AUDIO_FLAT_USD
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.describeAudio',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['audioAssetId'],
  },
}
