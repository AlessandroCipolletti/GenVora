import { z } from 'zod'

/** Max length for `inlineSourceText` (InputPrompt → text handle). */
export const TEXT_LINE_INLINE_MAX = 500_000

/**
 * Exactly one of a persisted text asset id or non-empty inline prompt text
 * (from an `InputPrompt` wired to the `text` handle).
 */
export function refineWorkflowTextLineSource(
  data: { textAssetId?: string; inlineSourceText?: string },
  ctx: z.RefinementCtx,
): void {
  const hasAsset =
    typeof data.textAssetId === 'string' && data.textAssetId.length > 0
  const hasInline =
    typeof data.inlineSourceText === 'string' &&
    data.inlineSourceText.trim().length > 0
  if (hasAsset === hasInline) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message:
        'Exactly one of textAssetId or non-empty inlineSourceText is required',
      path: hasAsset ? ['inlineSourceText'] : ['textAssetId'],
    })
  }
}
