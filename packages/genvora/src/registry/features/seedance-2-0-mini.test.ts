import { describe, expect, selectParam, test } from '../expect.js'
import {
  Seedance20MiniGenerationInputSchema,
  Seedance20MiniParamsSchema,
  SEEDANCE_20_MINI_DURATION_AUTO,
  SEEDANCE_20_MINI_FEATURE,
  getSeedance20MiniBillableDurationSeconds,
  isSeedance20MiniAutoDuration,
  resolveSeedance20MiniFalDuration,
} from './seedance-2-0-mini.js'

describe('Seedance 2.0 Mini params', () => {
  test('duration param options start with auto and have no defaultOption', () => {
    const defs = SEEDANCE_20_MINI_FEATURE.getParamDefinitions?.({
      input: null,
      hasReferenceImages: false,
      params: {},
    })
    const durationDef = selectParam(defs, 'duration')
    expect(durationDef?.options?.[0]).toBe(SEEDANCE_20_MINI_DURATION_AUTO)
    expect(durationDef?.defaultOption).toBeUndefined()
  })

  test('resolution param has no defaultOption', () => {
    const defs = SEEDANCE_20_MINI_FEATURE.getParamDefinitions?.({
      input: null,
      hasReferenceImages: false,
      params: {},
    })
    const resolutionDef = selectParam(defs, 'resolution')
    expect(resolutionDef?.options).toEqual(['480p', '720p'])
    expect(resolutionDef?.defaultOption).toBeUndefined()
  })

  test('aspect ratio is disabled when start frame is connected', () => {
    const defs = SEEDANCE_20_MINI_FEATURE.getParamDefinitions?.({
      input: { firstFrameAssetId: '00000000-0000-4000-8000-000000000001' },
      hasReferenceImages: false,
      params: {},
    })
    const aspectDef = selectParam(defs, 'aspectRatio')
    expect(aspectDef?.disabled).toBe(true)
    expect(aspectDef?.options).toEqual(['auto'])
  })

  test('schemas preserve auto duration; billing uses 10 seconds', () => {
    expect(
      Seedance20MiniParamsSchema.parse({
        duration: SEEDANCE_20_MINI_DURATION_AUTO,
      }),
    ).toMatchObject({ duration: SEEDANCE_20_MINI_DURATION_AUTO })

    const input = Seedance20MiniGenerationInputSchema.parse({
      prompt: 'test',
      duration: SEEDANCE_20_MINI_DURATION_AUTO,
    })
    expect(input.duration).toBe(SEEDANCE_20_MINI_DURATION_AUTO)
    expect(getSeedance20MiniBillableDurationSeconds(input.duration)).toBe(10)
  })

  test('buildFalPayload sends auto aspect ratio with start frame', () => {
    const input = Seedance20MiniGenerationInputSchema.parse({
      prompt: 'test',
      firstFrameAssetId: '00000000-0000-4000-8000-000000000001',
    })
    expect(SEEDANCE_20_MINI_FEATURE.buildFalPayload(input).aspect_ratio).toBe(
      'auto',
    )
  })

  test('buildFalPayload routes to correct Fal endpoints', () => {
    const t2v = Seedance20MiniGenerationInputSchema.parse({ prompt: 'test' })
    expect(SEEDANCE_20_MINI_FEATURE.getFalModelId(t2v)).toBe(
      'bytedance/seedance-2.0/mini/text-to-video',
    )

    const i2v = Seedance20MiniGenerationInputSchema.parse({
      prompt: 'test',
      firstFrameAssetId: '00000000-0000-4000-8000-000000000001',
    })
    expect(SEEDANCE_20_MINI_FEATURE.getFalModelId(i2v)).toBe(
      'bytedance/seedance-2.0/mini/image-to-video',
    )

    const r2v = Seedance20MiniGenerationInputSchema.parse({
      prompt: 'test',
      referenceImageAssetIds: ['00000000-0000-4000-8000-000000000001'],
    })
    expect(SEEDANCE_20_MINI_FEATURE.getFalModelId(r2v)).toBe(
      'bytedance/seedance-2.0/mini/reference-to-video',
    )
  })

  test('resolveSeedance20MiniFalDuration preserves auto', () => {
    expect(resolveSeedance20MiniFalDuration('auto')).toBe(
      SEEDANCE_20_MINI_DURATION_AUTO,
    )
    expect(isSeedance20MiniAutoDuration(' Auto ')).toBe(true)
  })
})
