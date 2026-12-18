import { UnknownFeatureError } from './errors.js'
import { getFeature } from './registry.js'
import type {
  ElevenLabsRequest,
  GenerationFeatureConfig,
  PipelineStep,
} from './types.js'

function requireFeature(featureId: string): GenerationFeatureConfig {
  const feature = getFeature(featureId)
  if (!feature) throw new UnknownFeatureError(featureId)
  return feature
}

export function costInCredits(featureId: string, input: unknown): number {
  return requireFeature(featureId).costInCredits(input as never)
}

export function costInDollars(featureId: string, input: unknown): number {
  return requireFeature(featureId).costInDollars(input as never)
}

export function validateGenerationInput(featureId: string, input: unknown) {
  const feature = getFeature(featureId)
  if (!feature) {
    return {
      success: false as const,
      error: new UnknownFeatureError(featureId),
    }
  }
  return feature.generationInputSchema.safeParse(input)
}

export type ProviderRequest = {
  provider: 'fal' | 'elevenlabs' | 'pipeline' | 'openai' | 'anthropic' | 'gemini'
  modelId: string
  payload: Record<string, unknown>
}

function pipelineModelId(steps: readonly PipelineStep[], featureId: string): string {
  const elevenLabsStep = steps.find((step) => step.kind === 'elevenlabs')
  if (elevenLabsStep && elevenLabsStep.kind === 'elevenlabs') {
    return elevenLabsStep.modelId
  }
  return featureId
}

/** Builds a provider call from registry data. Performs no I/O and reads no environment. */
export function buildProviderRequest(
  featureId: string,
  input: unknown,
): ProviderRequest {
  const feature = requireFeature(featureId)
  if (feature.providerKind === 'openai') {
    return { provider: 'openai', modelId: feature.getFalModelId(input as never), payload: {} }
  }
  if (feature.providerKind === 'anthropic') {
    return { provider: 'anthropic', modelId: feature.getFalModelId(input as never), payload: {} }
  }
  if (feature.providerKind === 'gemini') {
    return { provider: 'gemini', modelId: feature.getFalModelId(input as never), payload: {} }
  }
  if (feature.providerKind === 'elevenlabs') {
    const request: ElevenLabsRequest = feature.buildElevenLabsRequest(input as never)
    return {
      provider: 'elevenlabs',
      modelId: request.modelId,
      payload: request.payload,
    }
  }
  if (feature.providerKind === 'pipeline') {
    return {
      provider: 'pipeline',
      modelId: pipelineModelId(feature.steps, feature.featureId),
      payload: {
        steps: feature.steps,
        input: feature.buildFalPayload(input as never),
      },
    }
  }
  return {
    provider: 'fal',
    modelId: feature.getFalModelId(input as never),
    payload: feature.buildFalPayload(input as never),
  }
}
