/**
 * Fal OpenAPI limits for BiRefNet v2.
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=fal-ai/birefnet/v2
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=fal-ai/birefnet/v2/video
 *
 * Image-to-image requires image_url. Video-to-video requires video_url.
 * model default General Use (Light). Options: General Use (Light), General Use (Light 2K),
 * General Use (Heavy), Matting, Portrait, General Use (Dynamic).
 * operating_resolution default 1024x1024. Options: 1024x1024, 2048x2048, 2304x2304.
 * 2304x2304 is only available for General Use (Dynamic).
 * Dynamic supports 256x256 to 2304x2304.
 * Image output_format default png. Options: webp, png, gif.
 * Video output type default X264 (.mp4). Options: X264 (.mp4), VP9 (.webm), PRORES4444 (.mov), GIF (.gif).
 * video_quality default high. video_write_mode default balanced.
 * output_mask default false. refine_foreground default true. mask_only default false on the image endpoint.
 * mask_only skips foreground refinement. sync_mode stays off so webhook history remains available.
 * Accepted image types: jpg, jpeg, png, webp, gif, avif, heic, heif.
 * Fal does not publish a max file size or a max video duration.
 */

export const BirefnetV2Models = [
  'General Use (Light)',
  'General Use (Light 2K)',
  'General Use (Heavy)',
  'Matting',
  'Portrait',
  'General Use (Dynamic)',
] as const
export type BirefnetV2Model = (typeof BirefnetV2Models)[number]

export const BirefnetV2OperatingResolutions = ['1024x1024', '2048x2048', '2304x2304'] as const
export type BirefnetV2OperatingResolution = (typeof BirefnetV2OperatingResolutions)[number]

export const BirefnetV2OutputFormats = ['webp', 'png', 'gif'] as const
export type BirefnetV2OutputFormat = (typeof BirefnetV2OutputFormats)[number]

export const BirefnetV2VideoOutputTypes = ['X264 (.mp4)', 'VP9 (.webm)', 'PRORES4444 (.mov)', 'GIF (.gif)'] as const
export type BirefnetV2VideoOutputType = (typeof BirefnetV2VideoOutputTypes)[number]

export const BirefnetV2VideoQualities = ['low', 'medium', 'high', 'maximum'] as const
export type BirefnetV2VideoQuality = (typeof BirefnetV2VideoQualities)[number]

export const BirefnetV2VideoWriteModes = ['fast', 'balanced', 'small'] as const
export type BirefnetV2VideoWriteMode = (typeof BirefnetV2VideoWriteModes)[number]

export const BIREFNET_V2_DEFAULT_MODEL = 'General Use (Light)' as const
export const BIREFNET_V2_DYNAMIC_MODEL = 'General Use (Dynamic)' as const
export const BIREFNET_V2_DEFAULT_OPERATING_RESOLUTION = '1024x1024' as const
export const BIREFNET_V2_DYNAMIC_OPERATING_RESOLUTION = '2304x2304' as const
export const BIREFNET_V2_DEFAULT_OUTPUT_FORMAT = 'png' as const
export const BIREFNET_V2_DEFAULT_OUTPUT_MASK = false
export const BIREFNET_V2_DEFAULT_REFINE_FOREGROUND = true
export const BIREFNET_V2_DEFAULT_MASK_ONLY = false
export const BIREFNET_V2_DEFAULT_VIDEO_OUTPUT_TYPE = 'X264 (.mp4)' as const
export const BIREFNET_V2_DEFAULT_VIDEO_QUALITY = 'high' as const
export const BIREFNET_V2_DEFAULT_VIDEO_WRITE_MODE = 'balanced' as const
export const BIREFNET_V2_DYNAMIC_SIDE_MIN = 256
export const BIREFNET_V2_DYNAMIC_SIDE_MAX = 2304

export const BirefnetV2ImageContentTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/heic',
  'image/heif',
] as const
