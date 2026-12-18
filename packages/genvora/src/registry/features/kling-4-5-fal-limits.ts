/**
 * Fal OpenAPI limits for Kling 4.5 Preview (kling/v4.5-preview/*).
 * Source: https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=kling/v4.5-preview/text-to-video
 * and the image-to-video and draft-to-video specs.
 */

import type { ImageInputRestrictions } from '../types.js'

/** Hard cap on both text-to-video and image-to-video prompts. */
export const KLING_45_FAL_PROMPT_MAX_LENGTH = 52000

/**
 * Text-to-video only: English characters / 52000 + other characters / 22000 must not exceed 1.
 * Image-to-video documents maxLength 52000 and does not publish this weighted budget.
 */
export const KLING_45_FAL_PROMPT_ENGLISH_BUDGET = 52000
export const KLING_45_FAL_PROMPT_OTHER_BUDGET = 22000

export const KLING_45_FAL_DURATION_MIN_SECONDS = 3
export const KLING_45_FAL_DURATION_MAX_SECONDS = 45
/** Fal uses 30 seconds when duration is null and the prompt names no length. */
export const KLING_45_FAL_DURATION_AUTO_FALLBACK_SECONDS = 30

export const KLING_45_FAL_IMAGE_MIN_SIZE_PX = 300
export const KLING_45_FAL_IMAGE_MAX_FILE_BYTES = 30 * 1024 * 1024
/** Inclusive width/height bounds. Fal: 2:5 through 5:2. */
export const KLING_45_FAL_IMAGE_MIN_ASPECT_RATIO = 0.4
export const KLING_45_FAL_IMAGE_MAX_ASPECT_RATIO = 2.5

/** A 480p draft_id can be finished at 1080p for this many days. */
export const KLING_45_FAL_DRAFT_FINISH_WINDOW_DAYS = 14

export const KLING_45_FAL_IMAGE_INPUT_RESTRICTIONS: ImageInputRestrictions = {
  minWidth: KLING_45_FAL_IMAGE_MIN_SIZE_PX,
  minHeight: KLING_45_FAL_IMAGE_MIN_SIZE_PX,
  maxFileSizeBytes: KLING_45_FAL_IMAGE_MAX_FILE_BYTES,
  minAspectRatioWidthOverHeight: KLING_45_FAL_IMAGE_MIN_ASPECT_RATIO,
  maxAspectRatioWidthOverHeight: KLING_45_FAL_IMAGE_MAX_ASPECT_RATIO,
}

/**
 * Text-to-video prompt budget. ASCII code points count as English characters.
 * Compared in integers so a prompt that lands exactly on the budget is accepted.
 */
export function kling45TextPromptExceedsFalBudget(prompt: string): boolean {
  let english = 0
  let other = 0
  for (const char of prompt) {
    const code = char.codePointAt(0) ?? 0
    if (code <= 127) {
      english += 1
    } else {
      other += 1
    }
  }
  return (
    english * KLING_45_FAL_PROMPT_OTHER_BUDGET +
      other * KLING_45_FAL_PROMPT_ENGLISH_BUDGET >
    KLING_45_FAL_PROMPT_ENGLISH_BUDGET * KLING_45_FAL_PROMPT_OTHER_BUDGET
  )
}
