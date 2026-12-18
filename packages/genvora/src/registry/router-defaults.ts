/**
 * Host router defaults on the day of this port.
 * image / image-generation → nano-banana-3
 * video / video-generation → seedance-2-5
 * motion / motion-control → kling-motion-v2-6-pro
 * extend-video → muse-video-2-extend
 */
export const DEFAULT_IMAGE_FEATURE_ID = 'nano-banana-3'
export const DEFAULT_VIDEO_FEATURE_ID = 'seedance-2-5'
export const DEFAULT_MOTION_FEATURE_ID = 'kling-motion-v2-6-pro'
export const DEFAULT_EXTEND_FEATURE_ID = 'muse-video-2-extend'

export const ROUTER_DEFAULTS = {
  image: DEFAULT_IMAGE_FEATURE_ID,
  'image-generation': DEFAULT_IMAGE_FEATURE_ID,
  video: DEFAULT_VIDEO_FEATURE_ID,
  'video-generation': DEFAULT_VIDEO_FEATURE_ID,
  motion: DEFAULT_MOTION_FEATURE_ID,
  'motion-control': DEFAULT_MOTION_FEATURE_ID,
  'extend-video': DEFAULT_EXTEND_FEATURE_ID,
} as const
