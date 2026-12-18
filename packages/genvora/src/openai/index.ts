import { featuresFor } from '../providers/feature-groups.js'
import type { ProviderModule } from '../providers/module.js'
import type { OpenAiChatRequest } from '../providers/openai/chat.js'
import { registerOpenAiJobs } from '../providers/openai/job.js'
import { PACKAGE_VERSION } from '../version.js'

export { PACKAGE_VERSION }
export { OPENAI_API_KEY_MISSING, completeOpenAiChat } from '../providers/openai/chat.js'
export type { OpenAiChatRequest, OpenAiChatResult } from '../providers/openai/chat.js'

export type OpenAiProviderOptions = {
  /** Test double. Production uses global `fetch`. */
  fetchImpl?: OpenAiChatRequest['fetchImpl']
}

/**
 * OpenAI provider. Chat, summary, translate, and caption transcription.
 * Does not import Fal or ElevenLabs.
 */
export function createOpenAiProvider(options: OpenAiProviderOptions = {}): ProviderModule {
  return {
    id: 'openai',
    features: featuresFor('openai'),
    registerJobs(ctx) {
      registerOpenAiJobs(ctx, options.fetchImpl)
    },
  }
}

export const openaiProvider: ProviderModule = createOpenAiProvider()
