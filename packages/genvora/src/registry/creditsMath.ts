/**
 * Pure credit / USD helpers (no workflow or registry imports).
 * Feature modules import from here to avoid circular deps: utils → registry → features → utils.
 */

/** Rounds dollars to 2 decimal places to avoid floating-point display issues. */
export function roundDollars(value: number): number {
  return Math.round(value * 100) / 100
}

/** Normalizes computed credit totals to whole numbers (no fractional credits). */
export function roundCredits(value: number): number {
  return Math.round(value)
}

/**
 * Billable credits from an internal USD estimate: **100 credits per $1**, rounded to an integer.
 * All generation and workflow-node debit amounts should derive from this (or from `costInDollars` × 100).
 */
export function creditsFromUsd(usd: number): number {
  return Math.round(roundDollars(usd) * 100)
}
