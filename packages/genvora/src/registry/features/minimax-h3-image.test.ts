import { describe, expect, test } from '../expect.js'
import {
  MINIMAX_H3_IMAGE_FAL_MODEL_EDIT,
  MINIMAX_H3_IMAGE_FAL_MODEL_TEXT_TO_IMAGE,
  MINIMAX_H3_IMAGE_FEATURE,
  MINIMAX_H3_IMAGE_MAX_TOTAL_PIXELS,
  MINIMAX_H3_IMAGE_MIN_TOTAL_PIXELS,
  MINIMAX_H3_IMAGE_REF_IMAGES_MAX,
  MinimaxH3ImageAspectRatiosEdit,
  MinimaxH3ImageAspectRatiosTextToImage,
  MinimaxH3ImageGenerationInputSchema,
  MinimaxH3ImageParamsSchema,
  MinimaxH3ImageResolutions,
  getMinimaxH3ImageSize,
} from './minimax-h3-image.js'

const REF_ID = '00000000-0000-4000-8000-000000000001'

function parse(input: Record<string, unknown>) {
  return MinimaxH3ImageGenerationInputSchema.parse({
    prompt: 'a cat',
    ...input,
  })
}

describe('MiniMax H3 Image routing', () => {
  test('uses text-to-image without references and edit with references', () => {
    expect(MINIMAX_H3_IMAGE_FEATURE.getFalModelId?.(parse({}))).toBe(
      MINIMAX_H3_IMAGE_FAL_MODEL_TEXT_TO_IMAGE,
    )
    expect(
      MINIMAX_H3_IMAGE_FEATURE.getFalModelId?.(
        parse({ referenceImageAssetIds: [REF_ID] }),
      ),
    ).toBe(MINIMAX_H3_IMAGE_FAL_MODEL_EDIT)
  })

  test('schema defaults to 9:16 at 2K and caps references at 16', () => {
    expect(MinimaxH3ImageParamsSchema.parse({})).toEqual({
      aspectRatio: '9:16',
      resolution: '2K',
    })
    expect(() =>
      parse({
        referenceImageAssetIds: Array.from(
          { length: MINIMAX_H3_IMAGE_REF_IMAGES_MAX + 1 },
          () => REF_ID,
        ),
      }),
    ).toThrow()
  })
})

describe('MiniMax H3 Image payload', () => {
  test('text-to-image sends png and a custom image_size', () => {
    const payload = MINIMAX_H3_IMAGE_FEATURE.buildFalPayload(
      parse({ aspectRatio: '16:9', resolution: '2K' }),
    ) as Record<string, unknown>
    expect(payload.output_format).toBe('png')
    expect(payload.num_images).toBe(1)
    expect(payload.image_size).toEqual({ width: 2720, height: 1536 })
    expect(payload.referenceImageAssetIds).toBeUndefined()
  })

  test('auto aspect on edit uses fal auto size; on text-to-image falls back to 9:16', () => {
    const edit = MINIMAX_H3_IMAGE_FEATURE.buildFalPayload(
      parse({ aspectRatio: 'auto', referenceImageAssetIds: [REF_ID] }),
    ) as Record<string, unknown>
    expect(edit.image_size).toBe('auto')
    expect(edit.referenceImageAssetIds).toEqual([REF_ID])

    const t2i = MINIMAX_H3_IMAGE_FEATURE.buildFalPayload(
      parse({ aspectRatio: 'auto', resolution: '1K' }),
    ) as Record<string, unknown>
    expect(t2i.image_size).toEqual(getMinimaxH3ImageSize('9:16', '1K'))
  })

  test('every aspect ratio and resolution stays inside fal size bounds', () => {
    for (const aspect of MinimaxH3ImageAspectRatiosTextToImage) {
      for (const resolution of MinimaxH3ImageResolutions) {
        const { width, height } = getMinimaxH3ImageSize(aspect, resolution)
        const area = width * height
        expect(area).toBeGreaterThanOrEqual(MINIMAX_H3_IMAGE_MIN_TOTAL_PIXELS)
        expect(area).toBeLessThanOrEqual(MINIMAX_H3_IMAGE_MAX_TOTAL_PIXELS)
        expect(
          Math.max(width, height) / Math.min(width, height),
        ).toBeLessThanOrEqual(3)
        expect(width % 32).toBe(0)
        expect(height % 32).toBe(0)
      }
    }
  })
})

describe('MiniMax H3 Image params and pricing', () => {
  test('auto aspect is offered only when reference images are active', () => {
    const optionsFor = (hasReferenceImages: boolean) =>
      MINIMAX_H3_IMAGE_FEATURE.getParamDefinitions?.({
        hasReferenceImages,
        referenceImagesHandleConnected: false,
      } as never)?.find((p) => p.key === 'aspectRatio')
    expect(MinimaxH3ImageAspectRatiosTextToImage).not.toContain('auto')
    expect(MinimaxH3ImageAspectRatiosEdit).toContain('auto')
    expect(
      (optionsFor(false) as { options: readonly string[] }).options,
    ).not.toContain('auto')
    expect(
      (optionsFor(true) as { options: readonly string[] }).options,
    ).toContain('auto')
  })

  test('credits: 3 up to 2K, 7 at 4K, refs add about 1 credit each', () => {
    const credits = (input: Record<string, unknown>) =>
      MINIMAX_H3_IMAGE_FEATURE.costInCredits(parse(input))
    expect(credits({ resolution: '1K' })).toBe(3)
    expect(credits({ resolution: '2K' })).toBe(3)
    expect(credits({ resolution: '4K' })).toBe(7)
    expect(
      credits({ resolution: '2K', referenceImageAssetIds: [REF_ID, REF_ID] }),
    ).toBe(4)
    expect(
      credits({
        resolution: '4K',
        aspectRatio: 'auto',
        referenceImageAssetIds: [REF_ID],
      }),
    ).toBe(3)
  })
})
