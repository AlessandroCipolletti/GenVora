/**
 * Fal token rates for Seedance 2.6.
 * Tokens are (width × height × 24 × seconds) / 1024.
 * Quotes use the 16:9 frame. Other listed aspects are sized to nearly the same pixel count.
 * A reference video uses the lower per-token rate and bills input seconds plus output seconds.
 * https://fal.ai/models/bytedance/seedance-2.6/text-to-video
 * https://fal.ai/models/bytedance/seedance-2.6/reference-to-video
 */

export type Seedance26Resolution = '720p' | '1080p' | '4k'

export const SEEDANCE_26_FRAME_RATE = 24
export const SEEDANCE_26_TOKEN_DIVISOR = 1024

/** 16:9 output size for each Fal resolution. */
export const SEEDANCE_26_PIXELS_16_9: Record<Seedance26Resolution, { width: number; height: number }> = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  '4k': { width: 3840, height: 2160 },
}

/** USD per 1,000 tokens with no video input. */
export const SEEDANCE_26_USD_PER_1K_TOKENS: Record<Seedance26Resolution, number> = {
  '720p': 0.0226,
  '1080p': 0.0248,
  '4k': 0.01,
}

/** USD per 1,000 tokens when a reference video is attached. */
export const SEEDANCE_26_USD_PER_1K_TOKENS_WITH_VIDEO: Record<Seedance26Resolution, number> = {
  '720p': 0.0136,
  '1080p': 0.0148,
  '4k': 0.0062,
}

export function seedance26UsdPerSecond(resolution: Seedance26Resolution, withVideoInput: boolean): number {
  const { width, height } = SEEDANCE_26_PIXELS_16_9[resolution]
  const tokensPerSecond = (width * height * SEEDANCE_26_FRAME_RATE) / SEEDANCE_26_TOKEN_DIVISOR
  const perThousand = withVideoInput
    ? SEEDANCE_26_USD_PER_1K_TOKENS_WITH_VIDEO[resolution]
    : SEEDANCE_26_USD_PER_1K_TOKENS[resolution]
  return (tokensPerSecond * perThousand) / 1000
}
