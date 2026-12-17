/**
 * Importing `genvora/server` does not open a database and does not migrate.
 * `createGenVora` stores config and ports. It does not call providers.
 */
export { PACKAGE_VERSION } from '../version.js'

export const NOT_IMPLEMENTED = 'NOT_IMPLEMENTED'

export { GenVoraConfigError, configFromEnv, resolveGenVoraConfig } from './config.js'
export type {
  ConfigIssue,
  ElevenLabsSettings,
  FalSettings,
  GenVoraConfigInput,
  GenVoraEnvConfig,
  NgrokSettings,
  QueueSettings,
  ResolvedGenVoraConfig,
  WebhookSettings,
} from './config.js'
export { createGenVora, resolveElevenLabsApiKey } from './create-genvora.js'
export { describeWebhookBaseUrl, ensureWebhookBaseUrl } from '../runtime/tunnel.js'
export type {
  AgentTunnel,
  WebhookBaseUrlReport,
  WebhookBaseUrlState,
  WebhookTunnelOptions,
} from '../runtime/tunnel.js'
export type {
  ElevenLabsCallCredentials,
  GenVora,
  GenVoraJobs,
  GenVoraRegistry,
  PrepKind,
  ProcessSubmissionResult,
  SubmissionProcessOptions,
} from './create-genvora.js'
export { GenVoraQueueError } from '../queue/errors.js'
export type { GenVoraJob, GenVoraJobContext, GenVoraJobData, GenVoraJobHandler, GenVoraJobName } from '../queue/jobs.js'
export { GenVoraStorageError } from '../storage/errors.js'
export type {
  AppliedMigration,
  CreateSucceededLogInput,
  GenerationLog,
  GenerationLogPage,
  ListGenerationLogsQuery,
  MigrationStatus,
  ProviderName,
  ProviderRequest,
  ProviderRequestError,
  ProviderRequestStatus,
  RecordAcceptedInput,
  SucceededForSubjectOptions,
} from '../storage/types.js'
export {
  MEDIA_TRANSFORM_UNAVAILABLE,
  MediaTransformUnavailableError,
  callMediaTransform,
} from './ports.js'
export type {
  BillingDebitInput,
  BillingDebitResult,
  BillingPort,
  BillingRefundInput,
  GenVoraPorts,
  IngestPort,
  MaybePromise,
  MediaByteStream,
  MediaPort,
  MediaProbe,
  MediaPurpose,
  MediaRead,
  MediaTransformOutput,
  MediaTransformPort,
  ProviderOutput,
  ProviderOutputKind,
  SubmissionContext,
  SubmissionContextPort,
  SubmissionError,
  TempMedia,
} from './ports.js'
