import type { GenerationFeatureConfig } from '../../registry/types.js'
import { Flux2ProProviderPayloadAdapter } from './flux-2-pro.adapter.js'
import { FluxSchnellProviderPayloadAdapter } from './flux-schnell.adapter.js'
import { GptImage25FlareProviderPayloadAdapter } from './gpt-image-2-5-flare.adapter.js'
import { GptImage26ProviderPayloadAdapter } from './gpt-image-2-6.adapter.js'
import { Flux31VideoProviderPayloadAdapter } from './flux-3-1-video.adapter.js'
import { Flux3MaxProviderPayloadAdapter } from './flux-3-max.adapter.js'
import { Flux31ImageProviderPayloadAdapter } from './flux-3-1-image.adapter.js'
import { GeminiOmniFlashProviderPayloadAdapter } from './gemini-omni-flash.adapter.js'
import { GrokImagineVideo15ProviderPayloadAdapter } from './grok-imagine-video-1-5.adapter.js'
import { GrokVideoProviderPayloadAdapter } from './grok-video.adapter.js'
import { HappyHorseProviderPayloadAdapter } from './happy-horse.adapter.js'
import { HappyWanExtendProviderPayloadAdapter } from './happy-wan-extend.adapter.js'
import { HappyWanProviderPayloadAdapter } from './happy-wan.adapter.js'
import { IdeogramV3ProviderPayloadAdapter } from './ideogram-v3.adapter.js'
import { Ideogram46ProviderPayloadAdapter } from './ideogram-4-6.adapter.js'
import { Kling26ProviderPayloadAdapter } from './kling-2-6.adapter.js'
import { Kling30ProviderPayloadAdapter } from './kling-3-0.adapter.js'
import { Kling3ProTurboProviderPayloadAdapter } from './kling-3-pro-turbo.adapter.js'
import { Kling40ProviderPayloadAdapter } from './kling-4-0.adapter.js'
import { Kling45ProviderPayloadAdapter } from './kling-4-5.adapter.js'
import { PixverseV7ProviderPayloadAdapter } from './pixverse-v7.adapter.js'
import { PixverseVibeMvProviderPayloadAdapter } from './pixverse-vibemv.adapter.js'
import { Ltx25AudioToVideoProviderPayloadAdapter } from './ltx-2-5-audio-to-video.adapter.js'
import { MireloSfx20ProviderPayloadAdapter } from './mirelo-sfx-2-0.adapter.js'
import { BirefnetV2ProviderPayloadAdapter } from './birefnet-v2.adapter.js'
import { ElevenLabsMusic25ProviderPayloadAdapter } from './elevenlabs-music-2-5.adapter.js'
import { HappyWanPrimeProviderPayloadAdapter } from './happy-wan-prime.adapter.js'
import { Kling40VideoEditProviderPayloadAdapter } from './kling-4-0-video-edit.adapter.js'
import { KlingO3VideoEditProviderPayloadAdapter } from './kling-o3-video-edit.adapter.js'
import { MinimaxH3MaxProviderPayloadAdapter } from './minimax-h3-max.adapter.js'
import { RecastProviderPayloadAdapter } from './recast.adapter.js'
import { MuseImage2ProviderPayloadAdapter } from './muse-image-2.adapter.js'
import { NanoBanana21ProviderPayloadAdapter } from './nano-banana-2-1.adapter.js'
import { MuseVideo2ProviderPayloadAdapter } from './muse-video-2.adapter.js'
import { MuseVideo2ExtendProviderPayloadAdapter } from './muse-video-2-extend.adapter.js'
import { PassthroughProviderPayloadAdapter } from './passthrough.adapter.js'
import { QwenImage2ProviderPayloadAdapter } from './qwen-image-2.adapter.js'
import { RecraftV41ProProviderPayloadAdapter } from './recraft-v41-pro.adapter.js'
import { Reve21ProviderPayloadAdapter } from './reve-2-1.adapter.js'
import { Seedance15ProviderPayloadAdapter } from './seedance-1-5.adapter.js'
import { Seedance20ProviderPayloadAdapter } from './seedance-2-0.adapter.js'
import { Seedance25ProviderPayloadAdapter } from './seedance-2-5.adapter.js'
import { Seedance26ProviderPayloadAdapter } from './seedance-2-6.adapter.js'
import { Seedream45ProviderPayloadAdapter } from './seedream-4-5.adapter.js'
import { Seedream5LiteProviderPayloadAdapter } from './seedream-5-lite.adapter.js'
import { Seedream5ProProviderPayloadAdapter } from './seedream-5-pro.adapter.js'
import { Sora2ProviderPayloadAdapter } from './sora-2.adapter.js'
import type { ProviderPayloadAdaptResult, ProviderPayloadAdapter } from './types.js'
import { Wan30ProviderPayloadAdapter } from './wan-3-0.adapter.js'

const passthrough = new PassthroughProviderPayloadAdapter()

const adapters: readonly ProviderPayloadAdapter[] = [
  new Seedream45ProviderPayloadAdapter(),
  new RecraftV41ProProviderPayloadAdapter(),
  new Flux2ProProviderPayloadAdapter(),
  new FluxSchnellProviderPayloadAdapter(),
  new GptImage25FlareProviderPayloadAdapter(),
  new GptImage26ProviderPayloadAdapter(),
  new Flux31VideoProviderPayloadAdapter(),
  new Flux3MaxProviderPayloadAdapter(),
  new Flux31ImageProviderPayloadAdapter(),
  new IdeogramV3ProviderPayloadAdapter(),
  new Ideogram46ProviderPayloadAdapter(),
  new QwenImage2ProviderPayloadAdapter(),
  new Seedream5LiteProviderPayloadAdapter(),
  new Seedream5ProProviderPayloadAdapter(),
  new Kling26ProviderPayloadAdapter(),
  new Kling3ProTurboProviderPayloadAdapter(),
  new Kling30ProviderPayloadAdapter(),
  new Kling40ProviderPayloadAdapter(),
  new Kling45ProviderPayloadAdapter(),
  new PixverseV7ProviderPayloadAdapter(),
  new PixverseVibeMvProviderPayloadAdapter(),
  new Ltx25AudioToVideoProviderPayloadAdapter(),
  new MireloSfx20ProviderPayloadAdapter(),
  new BirefnetV2ProviderPayloadAdapter(),
  new ElevenLabsMusic25ProviderPayloadAdapter(),
  new HappyWanPrimeProviderPayloadAdapter(),
  new HappyWanProviderPayloadAdapter(),
  new Sora2ProviderPayloadAdapter(),
  new GrokVideoProviderPayloadAdapter(),
  new Seedance20ProviderPayloadAdapter(),
  new Seedance25ProviderPayloadAdapter(),
  new Seedance26ProviderPayloadAdapter(),
  new MuseImage2ProviderPayloadAdapter(),
  new NanoBanana21ProviderPayloadAdapter(),
  new MuseVideo2ProviderPayloadAdapter(),
  new MuseVideo2ExtendProviderPayloadAdapter(),
  new HappyHorseProviderPayloadAdapter(),
  new HappyWanExtendProviderPayloadAdapter(),
  new Wan30ProviderPayloadAdapter(),
  new GrokImagineVideo15ProviderPayloadAdapter(),
  new Seedance15ProviderPayloadAdapter(),
  new Reve21ProviderPayloadAdapter(),
  new KlingO3VideoEditProviderPayloadAdapter(),
  new Kling40VideoEditProviderPayloadAdapter(),
  new GeminiOmniFlashProviderPayloadAdapter(),
  new RecastProviderPayloadAdapter(),
  new MinimaxH3MaxProviderPayloadAdapter(),
  passthrough,
]

function adapterByHint(feature: GenerationFeatureConfig): ProviderPayloadAdapter | undefined {
  const hint = feature.providerPayloadAdapter
  if (!hint) return undefined
  return adapters.find((adapter) => adapter.id === hint)
}

/** Applies the feature's payload adapter. The host does not assemble Fal JSON. */
export function adaptProviderPayload(
  feature: GenerationFeatureConfig,
  modelId: string,
  input: Record<string, unknown>,
  payload: Record<string, unknown>,
): { adapterId: string; payload: Record<string, unknown>; meta?: Record<string, unknown> } {
  const context = { feature, modelId, input, payload }
  const hinted = adapterByHint(feature)
  const adapter = hinted ?? adapters.find((candidate) => candidate.canHandle(context)) ?? passthrough
  const adapted: ProviderPayloadAdaptResult = adapter.adapt(context)
  return {
    adapterId: adapter.id,
    payload: adapted.payload,
    meta: adapted.meta,
  }
}
