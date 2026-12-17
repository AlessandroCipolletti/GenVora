import { describe, expect, test } from '../expect.js'
import {
  SEEDREAM_5_5_FAL_MODEL_EDIT,
  SEEDREAM_5_5_FAL_MODEL_TEXT_TO_IMAGE,
  SEEDREAM_5_5_FEATURE,
  SEEDREAM_5_5_MAX_TOTAL_PIXELS,
  SEEDREAM_5_5_MIN_TOTAL_PIXELS,
  Seedream55AspectRatios,
  Seedream55GenerationInputSchema,
  Seedream55ParamsSchema,
  Seedream55Resolutions,
  getSeedream55ImageSize,
} from './seedream-5-5.js'

const REF_ID = '00000000-0000-4000-8000-000000000001'

describe('Seedream 5.5 routing', () => {
  test('uses text-to-image without references and edit with references', () => {
    const base = Seedream55GenerationInputSchema.parse({ prompt: 'a cat' })
    expect(SEEDREAM_5_5_FEATURE.getFalModelId?.(base)).toBe(
      SEEDREAM_5_5_FAL_MODEL_TEXT_TO_IMAGE,
    )
    expect(
      SEEDREAM_5_5_FEATURE.getFalModelId?.({
        ...base,
        referenceImageAssetIds: [REF_ID],
      }),
    ).toBe(SEEDREAM_5_5_FAL_MODEL_EDIT)
  })

  test('schema defaults to 9:16 at 2K', () => {
    expect(Seedream55ParamsSchema.parse({})).toEqual({
      aspectRatio: '9:16',
      resolution: '2K',
    })
  })

  test('payload sends png output and custom image_size', () => {
    const payload = SEEDREAM_5_5_FEATURE.buildFalPayload(
      Seedream55GenerationInputSchema.parse({
        prompt: 'a cat',
        aspectRatio: '1:1',
        resolution: '1K',
        referenceImageAssetIds: [REF_ID],
      }),
    )
    expect(payload).toMatchObject({
      prompt: 'a cat',
      num_images: 1,
      output_format: 'png',
      image_size: { width: 1024, height: 1024 },
      referenceImageAssetIds: [REF_ID],
    })
  })
})

describe('Seedream 5.5 image size', () => {
  test('every aspect ratio and resolution stays inside fal pixel bounds', () => {
    for (const aspectRatio of Seedream55AspectRatios) {
      for (const resolution of Seedream55Resolutions) {
        const { width, height } = getSeedream55ImageSize(
          aspectRatio,
          resolution,
        )
        const pixels = width * height
        expect(pixels).toBeGreaterThanOrEqual(SEEDREAM_5_5_MIN_TOTAL_PIXELS)
        expect(pixels).toBeLessThanOrEqual(SEEDREAM_5_5_MAX_TOTAL_PIXELS)
        // Fal billing tier is area-based: 2K must exceed 2.61 MP, 1K/1.5K must not.
        if (resolution === '2K') {
          expect(pixels).toBeGreaterThan(2_610_000)
        } else {
          expect(pixels).toBeLessThanOrEqual(2_610_000)
        }
      }
    }
  })
})

describe('Seedream 5.5 pricing', () => {
  const cost = (resolution: '1K' | '1.5K' | '2K', refs = 0) =>
    SEEDREAM_5_5_FEATURE.costInCredits(
      Seedream55GenerationInputSchema.parse({
        prompt: 'x',
        resolution,
        referenceImageAssetIds: Array.from({ length: refs }, () => REF_ID),
      }),
    )

  test('text-to-image: $0.03 at 1K/1.5K, $0.0405 at 2K', () => {
    expect(cost('1K')).toBe(3)
    expect(cost('1.5K')).toBe(3)
    expect(cost('2K')).toBe(4)
  })

  test('edit adds $0.012 per input image and caps at 10 inputs', () => {
    expect(cost('1.5K', 2)).toBe(5)
    expect(cost('2K', 2)).toBe(6)
    expect(cost('1K', 10)).toBe(15)
    expect(cost('1K', 12)).toBe(cost('1K', 10))
  })
})
