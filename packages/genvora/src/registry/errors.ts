/** Raised when a caller names a feature id that is not in the registry. */
export class UnknownFeatureError extends Error {
  readonly code = 'UNKNOWN_FEATURE' as const
  readonly featureId: string

  constructor(featureId: string) {
    super(`Unknown feature: ${featureId}`)
    this.name = 'UnknownFeatureError'
    this.featureId = featureId
  }
}
