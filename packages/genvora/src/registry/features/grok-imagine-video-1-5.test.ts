import { describe, expect, test } from '../expect.js'
import {
  GROK_IMAGINE_VIDEO_15_FAL_MODEL_IMAGE_TO_VIDEO,
  GROK_IMAGINE_VIDEO_15_FAL_MODEL_TEXT_TO_VIDEO,
  GROK_IMAGINE_VIDEO_15_FEATURE,
  GrokImagineVideo15GenerationInputSchema,
  GrokImagineVideo15ParamsSchema,
} from './grok-imagine-video-1-5.js'

const FRAME_ID = '00000000-0000-4000-8000-000000000001'

function parse(input: Record<string, unknown> = {}) {
  return GrokImagineVideo15GenerationInputSchema.parse({
    prompt: 'a cat walks',
    ...input,
  })
}

describe('Grok Imagine 1.5 routing', () => {
  test('routes to text-to-video without a start frame', () => {
    expect(GROK_IMAGINE_VIDEO_15_FEATURE.getFalModelId?.(parse())).toBe(
      GROK_IMAGINE_VIDEO_15_FAL_MODEL_TEXT_TO_VIDEO,
    )
  })

  test('routes to image-to-video when a start frame is present', () => {
    expect(
      GROK_IMAGINE_VIDEO_15_FEATURE.getFalModelId?.(
        parse({ firstFrameAssetId: FRAME_ID }),
      ),
    ).toBe(GROK_IMAGINE_VIDEO_15_FAL_MODEL_IMAGE_TO_VIDEO)
  })

  test('schema allows prompt-only generation and defaults aspect ratio', () => {
    expect(GrokImagineVideo15ParamsSchema.parse({})).toEqual({
      resolution: '720p',
      aspectRatio: '9:16',
      duration: '10',
    })
    expect(parse().firstFrameAssetId).toBeUndefined()
  })
})

describe('Grok Imagine 1.5 payload', () => {
  test('text-to-video includes aspect ratio and omits the frame', () => {
    expect(
      GROK_IMAGINE_VIDEO_15_FEATURE.buildFalPayload(
        parse({ aspectRatio: '16:9', duration: '8' }),
      ),
    ).toEqual({
      prompt: 'a cat walks',
      duration: 8,
      resolution: '720p',
      aspect_ratio: '16:9',
    })
  })

  test('image-to-video includes the frame and omits aspect ratio', () => {
    expect(
      GROK_IMAGINE_VIDEO_15_FEATURE.buildFalPayload(
        parse({ firstFrameAssetId: FRAME_ID, aspectRatio: '16:9' }),
      ),
    ).toEqual({
      prompt: 'a cat walks',
      duration: 10,
      resolution: '720p',
      firstFrameAssetId: FRAME_ID,
    })
  })

  test('getParamDefinitions locks aspect ratio when start frame is connected', () => {
    const textOnly = GROK_IMAGINE_VIDEO_15_FEATURE.getParamDefinitions?.({
      input: null,
      hasReferenceImages: false,
    })
    const withFrame = GROK_IMAGINE_VIDEO_15_FEATURE.getParamDefinitions?.({
      input: null,
      hasReferenceImages: false,
      firstFrameHandleConnected: true,
    })
    expect(textOnly?.some((p) => p.key === 'aspectRatio' && !p.disabled)).toBe(
      true,
    )
    expect(withFrame?.find((p) => p.key === 'aspectRatio')?.disabled).toBe(true)
  })
})
