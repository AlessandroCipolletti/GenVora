import { describe, expect, selectParam, test } from '../expect.js'
import {
  Seedance20GenerationInputSchema,
  Seedance20ParamsSchema,
  SEEDANCE_20_DEFAULT_DURATION,
  SEEDANCE_20_DURATION_AUTO,
  SEEDANCE_20_FEATURE,
  coerceSeedance20FastResolution,
  getSeedance20BillableDurationSeconds,
  getSeedance20ResolutionOptions,
  normalizeSeedance20StoredParams,
  resolveSeedance20FalDuration,
} from './seedance-2-0.js'

describe('Seedance 2.0 fast resolution constraints', () => {
  test('getSeedance20ResolutionOptions excludes 1080p when fast is enabled', () => {
    expect(getSeedance20ResolutionOptions(false)).toEqual([
      '480p',
      '720p',
      '1080p',
      '4k',
    ])
    expect(getSeedance20ResolutionOptions(true)).toEqual(['480p', '720p'])
  })

  test('coerceSeedance20FastResolution downgrades 1080p and 4k to 720p when fast is on', () => {
    expect(
      coerceSeedance20FastResolution({
        fast: true,
        resolution: '1080p',
      }),
    ).toEqual({
      fast: true,
      resolution: '720p',
    })
    expect(
      coerceSeedance20FastResolution({
        fast: true,
        resolution: '4k',
      }),
    ).toEqual({
      fast: true,
      resolution: '720p',
    })
    expect(
      coerceSeedance20FastResolution({
        fast: false,
        resolution: '1080p',
      }),
    ).toEqual({
      fast: false,
      resolution: '1080p',
    })
  })

  test('normalizeSeedance20StoredParams updates stored params', () => {
    expect(
      normalizeSeedance20StoredParams({
        fast: true,
        resolution: '1080p',
        duration: '10',
      }),
    ).toEqual({
      fast: true,
      resolution: '720p',
      duration: '10',
    })
  })

  test('schemas coerce fast + 1080p to 720p', () => {
    expect(
      Seedance20ParamsSchema.parse({
        fast: true,
        resolution: '1080p',
      }),
    ).toMatchObject({
      fast: true,
      resolution: '720p',
    })
    expect(
      Seedance20ParamsSchema.parse({
        fast: true,
        resolution: '4k',
      }),
    ).toMatchObject({
      fast: true,
      resolution: '720p',
    })
    expect(
      Seedance20GenerationInputSchema.parse({
        prompt: 'test',
        fast: true,
        resolution: '1080p',
      }),
    ).toMatchObject({
      fast: true,
      resolution: '720p',
    })
  })

  test('getParamDefinitions hides 1080p and 4k when fast is enabled', () => {
    const standard = SEEDANCE_20_FEATURE.getParamDefinitions?.({
      input: null,
      hasReferenceImages: false,
      params: { fast: false },
    })
    const fast = SEEDANCE_20_FEATURE.getParamDefinitions?.({
      input: null,
      hasReferenceImages: false,
      params: { fast: true },
    })
    expect(selectParam(standard, 'resolution')?.options).toEqual([
      '480p',
      '720p',
      '1080p',
      '4k',
    ])
    expect(selectParam(fast, 'resolution')?.options).toEqual(['480p', '720p'])
  })

  test('schemas normalize 4K to 4k and buildFalPayload sends 4k to Fal', () => {
    const input = Seedance20GenerationInputSchema.parse({
      prompt: 'test',
      resolution: '4K',
      fast: false,
    })
    expect(input.resolution).toBe('4k')
    expect(SEEDANCE_20_FEATURE.buildFalPayload(input).resolution).toBe('4k')
  })

  test('duration auto is first param option, default remains 10 seconds', () => {
    const defs = SEEDANCE_20_FEATURE.getParamDefinitions?.({
      input: null,
      hasReferenceImages: false,
      params: {},
    })
    const durationDef = selectParam(defs, 'duration')
    expect(durationDef?.options?.[0]).toBe(SEEDANCE_20_DURATION_AUTO)
    expect(durationDef?.defaultOption).toBe(SEEDANCE_20_DEFAULT_DURATION)
  })

  test('schemas preserve auto duration; billing uses 10 seconds', () => {
    expect(
      Seedance20ParamsSchema.parse({
        duration: SEEDANCE_20_DURATION_AUTO,
      }),
    ).toMatchObject({ duration: SEEDANCE_20_DURATION_AUTO })

    const input = Seedance20GenerationInputSchema.parse({
      prompt: 'test',
      duration: SEEDANCE_20_DURATION_AUTO,
    })
    expect(input.duration).toBe(SEEDANCE_20_DURATION_AUTO)
    expect(getSeedance20BillableDurationSeconds(input.duration)).toBe(10)
    expect(SEEDANCE_20_FEATURE.costInCredits(input)).toBe(
      SEEDANCE_20_FEATURE.costInCredits({
        ...input,
        duration: SEEDANCE_20_DEFAULT_DURATION,
      }),
    )
  })

  test('buildFalPayload sends auto to Fal when selected', () => {
    const input = Seedance20GenerationInputSchema.parse({
      prompt: 'test',
      duration: SEEDANCE_20_DURATION_AUTO,
    })
    expect(SEEDANCE_20_FEATURE.buildFalPayload(input).duration).toBe(
      SEEDANCE_20_DURATION_AUTO,
    )
  })

  test('resolveSeedance20FalDuration preserves auto and normalizes explicit seconds', () => {
    expect(resolveSeedance20FalDuration('auto')).toBe(SEEDANCE_20_DURATION_AUTO)
    expect(resolveSeedance20FalDuration(' Auto ')).toBe(
      SEEDANCE_20_DURATION_AUTO,
    )
    expect(resolveSeedance20FalDuration('7')).toBe('7')
    expect(resolveSeedance20FalDuration('7s')).toBe('7')
    expect(resolveSeedance20FalDuration(10)).toBe('10')
  })

  test('getPriceScenarios includes auto duration rows with total credits', () => {
    const scenarios = SEEDANCE_20_FEATURE.getPriceScenarios?.() ?? []
    const autoScenario = scenarios.find(
      (s) => s.labelKey === 'priceBreakdown.seedance20.justPromptAuto1080',
    )
    expect(autoScenario).toBeDefined()
    expect(autoScenario?.priceIsPerSecondUsd).toBeUndefined()
    const autoInput = Seedance20GenerationInputSchema.parse({
      prompt: 'test',
      resolution: '1080p',
      duration: SEEDANCE_20_DURATION_AUTO,
    })
    expect(autoScenario?.price).toBe(
      SEEDANCE_20_FEATURE.costInDollars(autoInput),
    )
    expect(scenarios.filter((s) => s.labelKey.includes('Auto')).length).toBe(18)
  })
})
