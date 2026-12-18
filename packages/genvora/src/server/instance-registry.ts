import { UnknownFeatureError } from '../registry/errors.js'
import { ROUTER_DEFAULTS } from '../registry/router-defaults.js'
import { resolveFeatureInputRestrictions } from '../registry/resolveInputRestrictions.js'
import type { GenerationFeatureConfig } from '../registry/types.js'
import type { ProviderFeature } from '../providers/module.js'

export type InstanceRegistry = {
  getFeature(featureId: string): GenerationFeatureConfig | undefined
  listFeatures(): GenerationFeatureConfig[]
  buildProviderRequest(featureId: string, input: unknown): {
    provider: 'fal' | 'elevenlabs' | 'pipeline' | 'openai' | 'anthropic' | 'gemini'
    modelId: string
    payload: Record<string, unknown>
  }
  costInCredits(featureId: string, input: unknown): number
  costInDollars(featureId: string, input: unknown): number
  validateGenerationInput(
    featureId: string,
    input: unknown,
  ): { success: true; data: unknown } | { success: false; error: UnknownFeatureError | { issues?: unknown } }
  resolveFeatureFromRouter(routerKind: string, params?: Record<string, unknown>): GenerationFeatureConfig | undefined
  resolveFeatureInputRestrictions: typeof resolveFeatureInputRestrictions
}

export function createInstanceRegistry(entries: readonly ProviderFeature[]): InstanceRegistry {
  const features = new Map<string, GenerationFeatureConfig>()
  for (const entry of entries) features.set(entry.id, entry.feature)

  function requireFeature(featureId: string): GenerationFeatureConfig {
    const feature = features.get(featureId)
    if (!feature) throw new UnknownFeatureError(featureId)
    return feature
  }

  return {
    getFeature(featureId) {
      return features.get(featureId)
    },
    listFeatures() {
      return [...features.values()]
    },
    buildProviderRequest(featureId, input) {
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
        const request = feature.buildElevenLabsRequest(input as never)
        return { provider: 'elevenlabs', modelId: request.modelId, payload: request.payload }
      }
      if (feature.providerKind === 'pipeline') {
        const step = feature.steps.find((item) => item.kind === 'elevenlabs')
        const modelId = step && step.kind === 'elevenlabs' ? step.modelId : feature.featureId
        return {
          provider: 'pipeline',
          modelId,
          payload: { steps: feature.steps, input: feature.buildFalPayload(input as never) },
        }
      }
      return {
        provider: 'fal',
        modelId: feature.getFalModelId(input as never),
        payload: feature.buildFalPayload(input as never),
      }
    },
    costInCredits(featureId, input) {
      return requireFeature(featureId).costInCredits(input as never)
    },
    costInDollars(featureId, input) {
      return requireFeature(featureId).costInDollars(input as never)
    },
    validateGenerationInput(featureId, input) {
      const feature = features.get(featureId)
      if (!feature) return { success: false, error: new UnknownFeatureError(featureId) }
      return feature.generationInputSchema.safeParse(input)
    },
    resolveFeatureFromRouter(routerKind, params) {
      if (routerKind === 'lip-sync' || routerKind === 'image-to-lip-sync') return features.get(routerKind)
      const fallback = ROUTER_DEFAULTS[routerKind as keyof typeof ROUTER_DEFAULTS]
      if (!fallback) return undefined
      const model = typeof params?.model === 'string' ? params.model : fallback
      return features.get(model) ?? features.get(fallback)
    },
    resolveFeatureInputRestrictions,
  }
}
