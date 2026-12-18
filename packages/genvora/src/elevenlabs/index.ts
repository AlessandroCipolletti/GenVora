import { featuresFor } from '../providers/feature-groups.js'
import type { ProviderModule } from '../providers/module.js'
import {
  ELEVENLABS_PLATFORM_ACCOUNT_LIMIT,
  ELEVENLABS_SYSTEM_BUSY,
  ELEVENLABS_WORKSPACE_ACCOUNT_LIMIT,
  errorCodeFromElevenLabsFailure,
} from '../providers/elevenlabs/elevenlabsErrorClassification.js'
import {
  ELEVENLABS_HTTP_MAX_ATTEMPTS,
  ELEVENLABS_HTTP_RETRY_DELAY_MS,
  ElevenLabsHttpError,
} from '../providers/elevenlabs/elevenlabsHttpRetry.js'
import { registerElevenLabsJobs } from '../runtime/jobs/register.js'
import { PACKAGE_VERSION } from '../version.js'

export { PACKAGE_VERSION }
export type { ElevenLabsCredentialSource } from '../providers/elevenlabs/elevenlabsErrorClassification.js'
export {
  ELEVENLABS_HTTP_MAX_ATTEMPTS,
  ELEVENLABS_HTTP_RETRY_DELAY_MS,
  ELEVENLABS_PLATFORM_ACCOUNT_LIMIT,
  ELEVENLABS_SYSTEM_BUSY,
  ELEVENLABS_WORKSPACE_ACCOUNT_LIMIT,
  ElevenLabsHttpError,
  errorCodeFromElevenLabsFailure,
}

/**
 * ElevenLabs provider, including the change-voice and transcribe-video pipelines.
 * Does not import Fal or OpenAI.
 */
export const elevenLabsProvider: ProviderModule = {
  id: 'elevenlabs',
  features: [...featuresFor('elevenlabs'), ...featuresFor('pipeline')],
  registerJobs(ctx) {
    registerElevenLabsJobs(ctx.handlers, {
      platformKey: ctx.config.elevenLabs.apiKey,
      dialogueModelId: ctx.config.elevenLabs.dialogueModelId,
      ports: ctx.ports,
      openStorage: ctx.openStorage,
      log: ctx.log,
    })
  },
}
