import { anthropicProvider } from '../anthropic/index.js'
import { geminiProvider } from '../gemini/index.js'
import { elevenLabsProvider } from '../elevenlabs/index.js'
import { falProvider } from '../fal/index.js'
import { openaiProvider } from '../openai/index.js'
import type { ProviderModule } from '../providers/module.js'
import { PACKAGE_VERSION } from '../version.js'

export { createGenVora } from '../server/index.js'
export type { GenVora } from '../server/index.js'
export { PACKAGE_VERSION }

/** Every shipped provider. A parent that wants the full registry imports this entry. */
export const allProviders: readonly ProviderModule[] = [
  falProvider,
  elevenLabsProvider,
  openaiProvider,
  anthropicProvider,
  geminiProvider,
]
