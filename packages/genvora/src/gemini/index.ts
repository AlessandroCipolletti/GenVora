import { featuresFor } from '../providers/feature-groups.js'
import { createGoogleGeminiClient, type GeminiGenerateClient } from '../providers/gemini/client.js'
import { registerGeminiJobs } from '../providers/gemini/job.js'
import type { ProviderModule } from '../providers/module.js'
import { PACKAGE_VERSION } from '../version.js'

export { PACKAGE_VERSION }
export { GEMINI_API_KEY_MISSING } from '../providers/gemini/client.js'
export type { GeminiGenerateClient, GeminiGenerateRequest } from '../providers/gemini/client.js'

export type GeminiProviderOptions = {
  /** Test double. Production uses `@google/genai`. */
  client?: (apiKey: string) => GeminiGenerateClient
}

/**
 * Gemini provider. Multimodal text generation.
 * Does not import Fal, ElevenLabs, OpenAI, or Anthropic.
 */
export function createGeminiProvider(options: GeminiProviderOptions = {}): ProviderModule {
  const clientFor = options.client ?? createGoogleGeminiClient
  return {
    id: 'gemini',
    features: featuresFor('gemini'),
    registerJobs(ctx) {
      registerGeminiJobs(ctx, clientFor)
    },
  }
}

export const geminiProvider: ProviderModule = createGeminiProvider()
