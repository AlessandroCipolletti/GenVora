import { featuresFor } from '../providers/feature-groups.js'
import { createGoogleGeminiClient, type GeminiGenerateClient } from '../providers/gemini/client.js'
import { registerGeminiJobs } from '../providers/gemini/job.js'
import { createGoogleGeminiLiveClient, type GeminiLiveTranslateClient } from '../providers/gemini/live.js'
import type { ProviderModule } from '../providers/module.js'
import { PACKAGE_VERSION } from '../version.js'

export { PACKAGE_VERSION }
export { GEMINI_API_KEY_MISSING } from '../providers/gemini/client.js'
export type { GeminiGenerateClient, GeminiGenerateRequest } from '../providers/gemini/client.js'
export type { GeminiLiveTranslateClient, GeminiLiveTranslateRequest } from '../providers/gemini/live.js'

export type GeminiProviderOptions = {
  /** Test double. Production uses `@google/genai`. */
  client?: (apiKey: string) => GeminiGenerateClient
  /** Test double for Live translate. Production opens a Gemini Live session. */
  live?: (apiKey: string) => GeminiLiveTranslateClient
}

/**
 * Gemini provider. Multimodal text generation and Live audio translation.
 * Does not import Fal, ElevenLabs, OpenAI, or Anthropic.
 */
export function createGeminiProvider(options: GeminiProviderOptions = {}): ProviderModule {
  const clientFor = options.client ?? createGoogleGeminiClient
  const liveFor = options.live ?? createGoogleGeminiLiveClient
  return {
    id: 'gemini',
    features: featuresFor('gemini'),
    registerJobs(ctx) {
      registerGeminiJobs(ctx, clientFor, liveFor)
    },
  }
}

export const geminiProvider: ProviderModule = createGeminiProvider()
