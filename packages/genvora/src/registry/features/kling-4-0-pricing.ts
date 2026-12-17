export type Kling40BillingResolution = '720p' | '1080p'

export const KLING_40_STANDARD_USD_PER_SECOND: Record<
  Kling40BillingResolution,
  number
> = {
  '720p': 0.157,
  '1080p': 0.235,
}

/** Fal rate when billing uses input + output seconds (edit, or reference with video). */
export const KLING_40_COMBINED_MEDIA_USD_PER_SECOND: Record<
  Kling40BillingResolution,
  number
> = {
  '720p': 0.094,
  '1080p': 0.141,
}

/** Fal: billed on input + output length, minimum 2× output. */
export function kling40CombinedMediaBillableSeconds(
  inputSeconds: number,
  outputSeconds: number,
): number {
  const output = Math.max(1, Math.ceil(outputSeconds))
  const input = Math.max(0, Math.ceil(inputSeconds))
  return Math.max(input + output, 2 * output)
}

/** Kling 4.0 Flash: 720p only; same rate for T2V, I2V and R2V without video references. */
export const KLING_40_FLASH_STANDARD_USD_PER_SECOND = 0.094

/** Kling 4.0 Flash R2V with video references: billed on output + max(input, output) seconds. */
export const KLING_40_FLASH_COMBINED_MEDIA_USD_PER_SECOND = 0.063
