import { getFeature } from './registry.js'
import {
  DEFAULT_EXTEND_FEATURE_ID,
  DEFAULT_IMAGE_FEATURE_ID,
  DEFAULT_MOTION_FEATURE_ID,
  DEFAULT_VIDEO_FEATURE_ID,
  ROUTER_DEFAULTS,
} from './router-defaults.js'
import type { GenerationFeatureConfig } from './types.js'

export {
  DEFAULT_EXTEND_FEATURE_ID,
  DEFAULT_IMAGE_FEATURE_ID,
  DEFAULT_MOTION_FEATURE_ID,
  DEFAULT_VIDEO_FEATURE_ID,
}

/**
 * Host router defaults on the day of the port.
 * image → nano-banana-3, video → seedance-2-5, motion → kling-motion-v2-6-pro.
 * lip-sync stays on its own feature id.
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
