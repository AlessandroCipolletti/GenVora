import { getFeature } from './registry.js'
import type { GenerationFeatureConfig } from './types.js'

/**
 * Host router defaults on the day of this port.
 * image / image-generation → nano-banana-pro
 * video / video-generation → seedance-2-5
 * motion / motion-control → kling-motion-v2-6-pro
 * extend-video → muse-video-2-extend
 * lip-sync and image-to-lip-sync are host node types that are already feature ids.
 * These defaults must match the host routers on the day of the port.
 */
export const DEFAULT_IMAGE_FEATURE_ID = 'nano-banana-pro'
export const DEFAULT_VIDEO_FEATURE_ID = 'seedance-2-5'
export const DEFAULT_MOTION_FEATURE_ID = 'kling-motion-v2-6-pro'
export const DEFAULT_EXTEND_FEATURE_ID = 'muse-video-2-extend'

const ROUTER_DEFAULTS = {
  image: DEFAULT_IMAGE_FEATURE_ID,
  'image-generation': DEFAULT_IMAGE_FEATURE_ID,
  video: DEFAULT_VIDEO_FEATURE_ID,
  'video-generation': DEFAULT_VIDEO_FEATURE_ID,
  motion: DEFAULT_MOTION_FEATURE_ID,
  'motion-control': DEFAULT_MOTION_FEATURE_ID,
  'extend-video': DEFAULT_EXTEND_FEATURE_ID,
} as const

/**
 * Resolves a generic image, video, motion, extend, or lip-sync router to a feature.
 * An unknown model param falls back to the host default for that router.
 * Lip-sync routers do not switch feature id; the model param stays on the feature.
 */
export function resolveFeatureFromRouter(
  routerKind: string,
  params?: Record<string, unknown>,
): GenerationFeatureConfig | undefined {
  if (routerKind === 'lip-sync' || routerKind === 'image-to-lip-sync') {
    return getFeature(routerKind)
  }
  const fallback = ROUTER_DEFAULTS[routerKind as keyof typeof ROUTER_DEFAULTS]
  if (!fallback) return undefined
  const model = typeof params?.model === 'string' ? params.model : fallback
  return getFeature(model) ?? getFeature(fallback)
}
