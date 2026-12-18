import type { GenVoraJob, GenVoraJobHandler } from '../queue/jobs.js'
import type { GenerationFeatureConfig } from '../registry/types.js'
import type { ProcessSubmissionResult } from '../runtime/submit-orchestrator.js'
import type { ResolvedGenVoraConfig } from '../server/config.js'
import type { GenVoraPorts } from '../server/ports.js'
import type { GenVoraStorage } from '../storage/session.js'

export type ProviderId = 'fal' | 'elevenlabs' | 'openai' | 'anthropic' | 'gemini'

export type ProviderFeature = {
  /** Catalog key. Aliases can differ from `feature.featureId`. */
  id: string
  feature: GenerationFeatureConfig
}

/**
 * One importable provider. A parent passes the modules it wants to `createGenVora`.
 * A module must not import a sibling provider.
 */
export type ProviderModule = {
  id: ProviderId
  features: readonly ProviderFeature[]
  registerJobs(ctx: ProviderJobContext): void
}

export type ProviderJobContext = {
  handlers: Map<string, GenVoraJobHandler>
  config: ResolvedGenVoraConfig
  ports: GenVoraPorts
  openStorage: () => Promise<GenVoraStorage>
  log: (event: string, fields: Record<string, string>) => void
  enqueue: (job: GenVoraJob) => Promise<{ id: string; queueName: string }>
  processSubject: (
    subjectId: string,
    options?: { chunk?: number; prepared?: boolean; videoMediaId?: string; audioMediaId?: string },
  ) => Promise<ProcessSubmissionResult>
  /** Fal submit uses this opener. Other providers do not call it. */
  bindFal(open: () => Promise<unknown>): void
}
