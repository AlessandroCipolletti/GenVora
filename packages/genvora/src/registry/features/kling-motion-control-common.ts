import { z } from 'zod'
import type { ModelLimitationItem } from '../types.js'
const MOTION_CONTROL_MODEL_NODE_TYPES = [
  'kling-motion-v3-pro',
  'kling-motion-v3',
  'kling-motion-v2-6-pro',
  'kling-motion-v2-6',
] as const
const MotionControlModelNodeTypeSchema = z.enum(MOTION_CONTROL_MODEL_NODE_TYPES)

/**
 * Kling motion control (Fal) — shared limits for image_url / video_url and optional prompt.
 * Same x-fal constraints on:
 * - `fal-ai/kling-video/v2.6/standard/motion-control`
 * - `fal-ai/kling-video/v2.6/pro/motion-control`
 * - `fal-ai/kling-video/v3/standard/motion-control`
 * - `fal-ai/kling-video/v3/pro/motion-control`
 * Prompt: optional string max 2500 in OpenAPI; we require non-empty text in-app.
 * Reference video: min 3s, max 30.05s (Fal x-fal); we use `character_orientation: 'video'` (30s class).
 * For `character_orientation: 'image'`, Fal allows up to 10s reference video — not used by our payload.
 */
export const KLING_MOTION_CONTROL_DEFAULT_MODEL =
  'kling-motion-v2-6-pro'
export const KLING_MOTION_CONTROL_PROMPT_MIN_LENGTH = 1
export const KLING_MOTION_CONTROL_PROMPT_MAX_LENGTH = 2500
export const KLING_MOTION_CONTROL_VIDEO_MIN_DURATION_SECONDS = 3
/** Fal x-fal `max_duration` on reference video_url (with character_orientation `video`). */
export const KLING_MOTION_CONTROL_VIDEO_MAX_DURATION_SECONDS = 30

/** Shared limitation copy for Motion Control (generic + per-model nodes). */
export const KLING_MOTION_CONTROL_MODEL_LIMITATION_ITEMS: ReadonlyArray<ModelLimitationItem> =
  [{ labelKey: 'modelLimitation.motionControl.splitVisibleCuts' }]

export function getKlingMotionControlModelLimitationItems(): ModelLimitationItem[] {
  return [...KLING_MOTION_CONTROL_MODEL_LIMITATION_ITEMS]
}

export const KlingMotionControlBaseGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(KLING_MOTION_CONTROL_PROMPT_MAX_LENGTH),
  imageAssetId: z.string().uuid(),
  videoAssetId: z.string().uuid(),
  videoDurationSeconds: z.number().positive().optional(),
})
export type KlingMotionControlBaseGenerationInput = z.infer<
  typeof KlingMotionControlBaseGenerationInputSchema
>

export const KlingMotionControlParamsSchema = z.object({
  model: MotionControlModelNodeTypeSchema.default(
    KLING_MOTION_CONTROL_DEFAULT_MODEL,
  ),
})
export type KlingMotionControlParams = z.infer<
  typeof KlingMotionControlParamsSchema
>
