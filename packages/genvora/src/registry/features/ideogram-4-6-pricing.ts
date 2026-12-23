/**
 * Ideogram 4.6 list prices from the Fal model pages.
 * Text-to-image, per output image:
 *   2K or below: very_low $0.008, low $0.03, medium $0.06, high $0.10
 *   above 2K: low $0.06, medium $0.12, high $0.20; very_low is limited to 2K
 * Edit, per output image:
 *   2K or below: very_low $0.008, low $0.03, medium $0.06, high $0.22
 *   above 2K: low $0.06, medium $0.20, high $0.60; very_low is limited to 2K
 * The 2K tier covers up to 4,194,304 pixels.
 * Reference images, masks, transparency, and high precision are free.
 * auto is about 2K and quotes the 2K tier unless a known custom or probed size exceeds that area.
 * Named presets use standard fal dimensions and stay in the 2K tier.
 * Layerize is $0.04 per input image plus $0.03 per foreground layer, capped at $0.94.
 * Foreground count is unknown before the result, so a layerize quote uses the published cap.
 */

import { IDEOGRAM_46_TWO_K_PIXELS } from './ideogram-4-6-fal-limits.js'

export const Ideogram46Qualities = ['very_low', 'low', 'medium', 'high'] as const
export type Ideogram46Quality = (typeof Ideogram46Qualities)[number]

export const IDEOGRAM_46_TEXT_2K_USD: Record<Ideogram46Quality, number> = {
  very_low: 0.008,
  low: 0.03,
  medium: 0.06,
  high: 0.1,
}

export const IDEOGRAM_46_TEXT_4K_USD: Record<Exclude<Ideogram46Quality, 'very_low'>, number> = {
  low: 0.06,
  medium: 0.12,
  high: 0.2,
}

export const IDEOGRAM_46_EDIT_2K_USD: Record<Ideogram46Quality, number> = {
  very_low: 0.008,
  low: 0.03,
  medium: 0.06,
  high: 0.22,
}

export const IDEOGRAM_46_EDIT_4K_USD: Record<Exclude<Ideogram46Quality, 'very_low'>, number> = {
  low: 0.06,
  medium: 0.2,
  high: 0.6,
}

export const IDEOGRAM_46_LAYERIZE_USD_CAP = 0.94

export function ideogram46BillsFourK(quality: Ideogram46Quality, pixels: number | undefined): boolean {
  if (quality === 'very_low') return false
  return typeof pixels === 'number' && Number.isFinite(pixels) && pixels > IDEOGRAM_46_TWO_K_PIXELS
}

export function ideogram46UnitUsd(
  mode: 'generate' | 'edit',
  quality: Ideogram46Quality,
  pixels: number | undefined,
): number {
  const fourK = ideogram46BillsFourK(quality, pixels)
  if (mode === 'edit') {
    if (fourK && quality !== 'very_low') return IDEOGRAM_46_EDIT_4K_USD[quality]
    return IDEOGRAM_46_EDIT_2K_USD[quality]
  }
  if (fourK && quality !== 'very_low') return IDEOGRAM_46_TEXT_4K_USD[quality]
  return IDEOGRAM_46_TEXT_2K_USD[quality]
}
