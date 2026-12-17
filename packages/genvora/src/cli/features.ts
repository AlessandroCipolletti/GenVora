import { listFeatures } from '../registry/registry.js'

export type FeatureRow = {
  featureId: string
  providerKind: string
  executionRoute: string
}

export function listFeatureRows(): FeatureRow[] {
  return listFeatures()
    .map((feature) => ({
      featureId: feature.featureId,
      providerKind: feature.providerKind,
      executionRoute: feature.executionRoute,
    }))
    .sort((left, right) => left.featureId.localeCompare(right.featureId))
}

export function featuresListCli(json: boolean): number {
  const features = listFeatureRows()
  if (json) {
    process.stdout.write(`${JSON.stringify({ features })}\n`)
    return 0
  }
  const lines = features.map((row) => `${row.featureId}\t${row.providerKind}\t${row.executionRoute}`)
  process.stdout.write(`${lines.join('\n')}\n`)
  return 0
}
