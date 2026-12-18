/**
 * Fal limits for Recast Pro and H3 Max Recast.
 * Recast Pro: https://fal.ai/models/fal-ai/recast-pro/llms.txt
 * H3 Max Recast: https://fal.ai/models/minimax/h3-max/recast/llms.txt
 * Reference photos are not billed. Pixel and file-size limits are not published.
 */

import type { VideoInputRestrictions } from '../types.js'

export const RECAST_PRO_DURATION_MIN_SECONDS = 5
export const RECAST_PRO_DURATION_MAX_SECONDS = 45
export const RECAST_PRO_REF_IMAGES_MIN = 1
export const RECAST_PRO_REF_IMAGES_MAX = 10

export const H3_MAX_RECAST_DURATION_MIN_SECONDS = 5
export const H3_MAX_RECAST_DURATION_MAX_SECONDS = 30
export const H3_MAX_RECAST_SHOT_MAX_SECONDS = 15
export const H3_MAX_RECAST_REF_IMAGES_MIN = 1
export const H3_MAX_RECAST_REF_IMAGES_MAX = 4
export const H3_MAX_RECAST_MIN_BILLED_SECONDS = 5
export const H3_MAX_RECAST_MIN_SHOT_SECONDS = 2.5
export const H3_MAX_RECAST_TOKENS_PER_SECOND = 6750
export const H3_MAX_RECAST_FREE_TOKENS = 4096
export const H3_MAX_RECAST_USD_PER_1000_TOKENS = 0.022

const DURATION_TOLERANCE_SECONDS = 0.05

export const RECAST_PRO_VIDEO_RESTRICTIONS: VideoInputRestrictions = {
  minDurationSeconds: RECAST_PRO_DURATION_MIN_SECONDS,
  maxDurationSeconds: RECAST_PRO_DURATION_MAX_SECONDS,
  maxDurationToleranceSeconds: DURATION_TOLERANCE_SECONDS,
}

export const H3_MAX_RECAST_VIDEO_RESTRICTIONS: VideoInputRestrictions = {
  minDurationSeconds: H3_MAX_RECAST_DURATION_MIN_SECONDS,
  maxDurationSeconds: H3_MAX_RECAST_DURATION_MAX_SECONDS,
  maxDurationToleranceSeconds: DURATION_TOLERANCE_SECONDS,
}
