import { GENERATION_FEATURES } from '../registry/registry.js'
import type { GenerationFeatureConfig, ProviderKind } from '../registry/types.js'
import type { ProviderFeature } from './module.js'

export function featuresFor(kind: ProviderKind): ProviderFeature[] {
  return Object.entries(GENERATION_FEATURES)
    .filter((entry): entry is [string, GenerationFeatureConfig] => entry[1].providerKind === kind)
    .map(([id, feature]) => ({ id, feature }))
}
