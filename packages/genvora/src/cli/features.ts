import { allProviders } from '../all/index.js'

export type FeatureRow = {
  featureId: string
  providerKind: string
  executionRoute: string
  /** `costInCredits(featureId, input)` on `genvora/registry`. Dollars use `costInDollars`. */
  costFunction: 'costInCredits'
}

export function listFeatureRows(): FeatureRow[] {
  return allProviders.flatMap((provider) => provider.features.map((entry) => entry.feature))
    .map((feature) => ({
      featureId: feature.featureId,
      providerKind: feature.providerKind,
      executionRoute: feature.executionRoute,
      costFunction: 'costInCredits' as const,
    }))
    .sort((left, right) => left.featureId.localeCompare(right.featureId))
}

export function featuresListCli(json: boolean): number {
  const features = listFeatureRows()
  if (json) {
    process.stdout.write(`${JSON.stringify({ features })}\n`)
    return 0
  }
  const lines = features.map(
    (row) => `${row.featureId}\t${row.providerKind}\t${row.executionRoute}\t${row.costFunction}`,
  )
  process.stdout.write(`${lines.join('\n')}\n`)
  return 0
}
