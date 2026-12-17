import { describe, expect, test } from '../expect.js'
import {
  SEEDANCE_25_DEFAULT_DURATION,
  SEEDANCE_25_DURATION_AUTO,
  SEEDANCE_25_FEATURE,
  Seedance25GenerationInputSchema,
  Seedance25ParamsSchema,
  getSeedance25BillableDurationSeconds,
  isSeedance25AutoDuration,
  resolveSeedance25FalDuration,
} from './seedance-2-5.js'

describe('Seedance 2.5 duration', () => {
  test('supports 4–30 second values and auto', () => {
    expect(resolveSeedance25FalDuration('4')).toBe('4')
    expect(resolveSeedance25FalDuration('30')).toBe('30')
    expect(resolveSeedance25FalDuration('auto')).toBe('auto')
    expect(resolveSeedance25FalDuration('31')).toBe('30')
    expect(resolveSeedance25FalDuration('3')).toBe('4')
  })

  test('auto duration bills as default seconds', () => {
    expect(isSeedance25AutoDuration('auto')).toBe(true)
    expect(getSeedance25BillableDurationSeconds('auto')).toBe(10)
    expect(getSeedance25BillableDurationSeconds('15')).toBe(15)
  })

  test('schema defaults match product defaults', () => {
    expect(Seedance25ParamsSchema.parse({})).toMatchObject({
      resolution: '1080p',
      duration: SEEDANCE_25_DEFAULT_DURATION,
      aspectRatio: '9:16',
    })
  })
})

describe('Seedance 2.5 routing and pricing', () => {
  test('getFalModelId selects text, image, and reference endpoints', () => {
    expect(
      SEEDANCE_25_FEATURE.getFalModelId?.({
        prompt: 'x',
        resolution: '720p',
        duration: '10',
        aspectRatio: '16:9',
      }),
    ).toBe('bytedance/seedance-2.5/text-to-video')

    expect(
      SEEDANCE_25_FEATURE.getFalModelId?.({
        prompt: 'x',
        resolution: '720p',
        duration: '10',
        aspectRatio: '16:9',
        firstFrameAssetId: '00000000-0000-4000-8000-000000000001',
      }),
    ).toBe('bytedance/seedance-2.5/image-to-video')

    expect(
      SEEDANCE_25_FEATURE.getFalModelId?.({
        prompt: 'x',
        resolution: '720p',
        duration: '10',
        aspectRatio: '16:9',
        referenceImageAssetIds: ['00000000-0000-4000-8000-000000000001'],
      }),
    ).toBe('bytedance/seedance-2.5/reference-to-video')
  })

  test('image-to-video payload forces aspect_ratio auto', () => {
    const payload = SEEDANCE_25_FEATURE.buildFalPayload?.({
      prompt: 'motion',
      resolution: '720p',
      duration: '10',
      aspectRatio: '16:9',
      firstFrameAssetId: '00000000-0000-4000-8000-000000000001',
    })
    expect(payload).toMatchObject({
      aspect_ratio: 'auto',
      generate_audio: true,
      duration: '10',
    })
  })

  test('cost scales with duration and resolution', () => {
    const tenSeconds720 = SEEDANCE_25_FEATURE.costInDollars?.({
      prompt: 'x',
      resolution: '720p',
      duration: '10',
      aspectRatio: '16:9',
    })
    const fiveSeconds720 = SEEDANCE_25_FEATURE.costInDollars?.({
      prompt: 'x',
      resolution: '720p',
      duration: '5',
      aspectRatio: '16:9',
    })
    const autoDuration = SEEDANCE_25_FEATURE.costInDollars?.({
      prompt: 'x',
      resolution: '720p',
      duration: SEEDANCE_25_DURATION_AUTO,
      aspectRatio: '16:9',
    })
    expect(tenSeconds720).toBeGreaterThan(fiveSeconds720 ?? 0)
    expect(autoDuration).toBe(tenSeconds720)
  })
})

describe('Seedance 2.5 generation input schema', () => {
  test('accepts reference arrays within Fal limits', () => {
    const imageIds = Array.from(
      { length: 30 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    )
    expect(() =>
      Seedance25GenerationInputSchema.parse({
        prompt: 'x',
        resolution: '720p',
        duration: '10',
        aspectRatio: '9:16',
        referenceImageAssetIds: imageIds,
      }),
    ).not.toThrow()
  })
})
