import type { GenerationInputRestrictions } from './types.js'

function mergeRestrictionPart<T extends object>(
  base: T | undefined,
  override: Partial<T> | undefined,
): T | undefined {
  if (!base && !override) {
    return undefined
  }
  return { ...base, ...override } as T
}

/**
 * Merges static inputRestrictions with an optional dynamic override.
 */
export function mergeGenerationInputRestrictions(
  base: GenerationInputRestrictions | undefined,
  override: Partial<GenerationInputRestrictions> | undefined,
): GenerationInputRestrictions {
  const b = base ?? {}
  const o = override ?? {}
  return {
    prompt: mergeRestrictionPart(b.prompt, o.prompt),
    referenceImages: mergeRestrictionPart(b.referenceImages, o.referenceImages),
    firstFrame: mergeRestrictionPart(b.firstFrame, o.firstFrame),
    lastFrame: mergeRestrictionPart(b.lastFrame, o.lastFrame),
    video: mergeRestrictionPart(b.video, o.video),
    audio: mergeRestrictionPart(b.audio, o.audio),
    image: mergeRestrictionPart(b.image, o.image),
  }
}

type FeatureWithInputRestrictions = {
  inputRestrictions?: Partial<GenerationInputRestrictions>
  resolveInputRestrictions?: (
    input: never,
  ) => Partial<GenerationInputRestrictions> | undefined
}

/**
 * Resolves effective input restrictions for a generation job: static feature
 * config plus optional per-input overrides (e.g. lip-sync model-specific limits).
 */
export function resolveFeatureInputRestrictions(
  feature: FeatureWithInputRestrictions,
  input: Record<string, unknown>,
): GenerationInputRestrictions {
  const dynamic = feature.resolveInputRestrictions?.(input as never) as
    | Partial<GenerationInputRestrictions>
    | undefined
  return mergeGenerationInputRestrictions(feature.inputRestrictions, dynamic)
}
