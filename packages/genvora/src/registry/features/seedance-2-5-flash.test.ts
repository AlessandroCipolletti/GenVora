import { describe, expect, test } from '../expect.js'
import { SEEDANCE_25_DURATION_AUTO } from './seedance-2-5.js'
import {
  SEEDANCE_25_FLASH_FEATURE,
  SEEDANCE_25_FLASH_REF_IMAGES_MAX,
  Seedance25FlashGenerationInputSchema,
  Seedance25FlashParamsSchema,
} from './seedance-2-5-flash.js'

const ID_1 = '00000000-0000-4000-8000-000000000001'
const ID_2 = '00000000-0000-4000-8000-000000000002'

const BASE = {
  prompt: 'x',
  resolution: '720p',
  duration: '10',
  aspectRatio: '16:9',
} as const

describe('Seedance 2.5 Flash params', () => {
  test('defaults to 720p and falls back from unsupported 1080p', () => {
    expect(Seedance25FlashParamsSchema.parse({})).toMatchObject({
      resolution: '720p',
      duration: '10',
      aspectRatio: '9:16',
    })
    expect(
      Seedance25FlashParamsSchema.parse({ resolution: '1080p' }).resolution,
    ).toBe('720p')
  })
})

describe('Seedance 2.5 Flash routing', () => {
  test('selects text, image and reference endpoints', () => {
    expect(SEEDANCE_25_FLASH_FEATURE.getFalModelId?.({ ...BASE })).toBe(
      'bytedance/seedance-2.5/flash/text-to-video',
    )
    expect(
      SEEDANCE_25_FLASH_FEATURE.getFalModelId?.({
        ...BASE,
        firstFrameAssetId: ID_1,
      }),
    ).toBe('bytedance/seedance-2.5/flash/image-to-video')
    expect(
      SEEDANCE_25_FLASH_FEATURE.getFalModelId?.({
        ...BASE,
        referenceImageAssetIds: [ID_1],
      }),
    ).toBe('bytedance/seedance-2.5/flash/reference-to-video')
    expect(
      SEEDANCE_25_FLASH_FEATURE.getFalModelId?.({
        ...BASE,
        referenceAudioAssetIds: [ID_1],
        referenceVideoAssetIds: [ID_2],
      }),
    ).toBe('bytedance/seedance-2.5/flash/reference-to-video')
  })

  test('image-to-video payload forces aspect_ratio auto and keeps end frame', () => {
    expect(
      SEEDANCE_25_FLASH_FEATURE.buildFalPayload?.({
        ...BASE,
        firstFrameAssetId: ID_1,
        lastFrameAssetId: ID_2,
      }),
    ).toMatchObject({
      aspect_ratio: 'auto',
      generate_audio: true,
      duration: '10',
      firstFrameAssetId: ID_1,
      lastFrameAssetId: ID_2,
    })
  })

  test('reference payload carries all reference types and the selected aspect ratio', () => {
    expect(
      SEEDANCE_25_FLASH_FEATURE.buildFalPayload?.({
        ...BASE,
        referenceImageAssetIds: [ID_1],
        referenceVideoAssetIds: [ID_2],
        referenceAudioAssetIds: [ID_1],
      }),
    ).toMatchObject({
      aspect_ratio: '16:9',
      referenceImageAssetIds: [ID_1],
      referenceVideoAssetIds: [ID_2],
      referenceAudioAssetIds: [ID_1],
    })
  })

  test('text-to-video payload keeps the selected aspect ratio', () => {
    expect(
      SEEDANCE_25_FLASH_FEATURE.buildFalPayload?.({ ...BASE }),
    ).toMatchObject({ aspect_ratio: '16:9', resolution: '720p' })
  })
})

describe('Seedance 2.5 Flash pricing', () => {
  test('720p and 480p credits per second follow the Fal rates', () => {
    expect(
      SEEDANCE_25_FLASH_FEATURE.costInCredits?.({ ...BASE, duration: '10' }),
    ).toBe(302)
    expect(
      SEEDANCE_25_FLASH_FEATURE.costInCredits?.({
        ...BASE,
        resolution: '480p',
        duration: '10',
      }),
    ).toBe(135)
  })

  test('auto duration bills as the default duration', () => {
    expect(
      SEEDANCE_25_FLASH_FEATURE.costInDollars?.({
        ...BASE,
        duration: SEEDANCE_25_DURATION_AUTO,
      }),
    ).toBe(SEEDANCE_25_FLASH_FEATURE.costInDollars?.({ ...BASE }))
  })

  test('reference videos apply the discounted rate', () => {
    const plain = SEEDANCE_25_FLASH_FEATURE.costInDollars?.({ ...BASE }) ?? 0
    const withVideo =
      SEEDANCE_25_FLASH_FEATURE.costInDollars?.({
        ...BASE,
        referenceVideoAssetIds: [ID_1],
      }) ?? 0
    expect(withVideo).toBeCloseTo(plain * 0.614, 5)
    expect(
      SEEDANCE_25_FLASH_FEATURE.costInDollars?.({
        ...BASE,
        referenceImageAssetIds: [ID_1],
      }),
    ).toBe(plain)
  })

  test('price scenarios cover 480p and 720p only', () => {
    const keys = (SEEDANCE_25_FLASH_FEATURE.getPriceScenarios?.() ?? []).map(
      (s) => s.labelKey,
    )
    expect(keys.length).toBe(12)
    expect(keys.some((k) => k.endsWith('1080'))).toBe(false)
  })
})

describe('Seedance 2.5 Flash input schema', () => {
  test('accepts references within Fal limits and rejects more', () => {
    const ids = (n: number) =>
      Array.from(
        { length: n },
        (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      )
    expect(() =>
      Seedance25FlashGenerationInputSchema.parse({
        ...BASE,
        referenceImageAssetIds: ids(SEEDANCE_25_FLASH_REF_IMAGES_MAX),
      }),
    ).not.toThrow()
    expect(() =>
      Seedance25FlashGenerationInputSchema.parse({
        ...BASE,
        referenceImageAssetIds: ids(SEEDANCE_25_FLASH_REF_IMAGES_MAX + 1),
      }),
    ).toThrow()
  })
})
