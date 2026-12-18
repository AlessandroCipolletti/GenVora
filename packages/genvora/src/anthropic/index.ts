import { featuresFor } from '../providers/feature-groups.js'
import type { ProviderModule } from '../providers/module.js'
import { registerAnthropicJobs } from '../providers/anthropic/job.js'
import type { AnthropicMessagesRequest } from '../providers/anthropic/messages.js'
import { PACKAGE_VERSION } from '../version.js'

export { PACKAGE_VERSION }
export { ANTHROPIC_API_KEY_MISSING, completeAnthropicMessages } from '../providers/anthropic/messages.js'
export type { AnthropicMessagesRequest, AnthropicMessagesResult } from '../providers/anthropic/messages.js'

export type AnthropicProviderOptions = {
  /** Test double. Production uses global `fetch`. */
  fetchImpl?: AnthropicMessagesRequest['fetchImpl']
}

/**
 * Anthropic provider. Claude chat models.
 * Does not import Fal, ElevenLabs, or OpenAI.
 */
export function createAnthropicProvider(options: AnthropicProviderOptions = {}): ProviderModule {
  return {
    id: 'anthropic',
    features: featuresFor('anthropic'),
    registerJobs(ctx) {
      registerAnthropicJobs(ctx, options.fetchImpl)
    },
  }
}

export const anthropicProvider: ProviderModule = createAnthropicProvider()
