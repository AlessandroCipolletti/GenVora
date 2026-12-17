import type { GenerationFeatureConfig } from '../../registry/types.js'

export type ProviderPayloadAdaptContext = {
  feature: GenerationFeatureConfig
  modelId: string
  input: Record<string, unknown>
  payload: Record<string, unknown>
}

export type ProviderPayloadAdaptResult = {
  payload: Record<string, unknown>
  meta?: Record<string, unknown>
}

export interface ProviderPayloadAdapter {
  readonly id: string
  canHandle(context: ProviderPayloadAdaptContext): boolean
  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult
}
