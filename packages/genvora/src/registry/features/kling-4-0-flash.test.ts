import { describe, expect, test } from '../expect.js'
import {
  KLING_40_FLASH_FAL_MODEL_IMAGE_TO_VIDEO,
  KLING_40_FLASH_FAL_MODEL_REFERENCE_TO_VIDEO,
  KLING_40_FLASH_FAL_MODEL_TEXT_TO_VIDEO,
  KLING_40_FLASH_FEATURE,
  Kling40FlashDurations,
  Kling40FlashGenerationInputSchema,
  Kling40FlashParamsSchema,
} from './kling-4-0-flash.js'

const ID_A = '00000000-0000-4000-8000-000000000001'
const ID_B = '00000000-0000-4000-8000-000000000002'

function parse(input: Record<string, unknown>) {
  return Kling40FlashGenerationInputSchema.parse({ prompt: 'a cat', ...input })
}

describe('Kling 4.0 Flash routing', () => {
  test('routes to T2V, I2V and R2V depending on connected inputs', () => {
    expect(KLING_40_FLASH_FEATURE.getFalModelId?.(parse({}))).toBe(
      KLING_40_FLASH_FAL_MODEL_TEXT_TO_VIDEO,
    )
    expect(
      KLING_40_FLASH_FEATURE.getFalModelId?.(
        parse({ firstFrameAssetId: ID_A }),
      ),
    ).toBe(KLING_40_FLASH_FAL_MODEL_IMAGE_TO_VIDEO)
    expect(
      KLING_40_FLASH_FEATURE.getFalModelId?.(
        parse({ referenceImageAssetIds: [ID_A] }),
      ),
    ).toBe(KLING_40_FLASH_FAL_MODEL_REFERENCE_TO_VIDEO)
    expect(
      KLING_40_FLASH_FEATURE.getFalModelId?.(
        parse({ referenceVideoAssetIds: [ID_B] }),
      ),
    ).toBe(KLING_40_FLASH_FAL_MODEL_REFERENCE_TO_VIDEO)
  })

  test('frames cannot be combined with references', () => {
    expect(
      Kling40FlashGenerationInputSchema.safeParse({
        prompt: 'x',
        firstFrameAssetId: ID_A,
        referenceImageAssetIds: [ID_B],
      }).success,
    ).toBe(false)
  })

  test('schema defaults to 9:16 and 5 seconds; durations span 3-20', () => {
    expect(Kling40FlashParamsSchema.parse({})).toEqual({
      aspectRatio: '9:16',
      duration: '5',
    })
    expect(Kling40FlashDurations[0]).toBe('3')
    expect(Kling40FlashDurations[Kling40FlashDurations.length - 1]).toBe('20')
    expect(parse({ duration: '25' }).duration).toBe('5')
    expect(parse({ duration: 12 }).duration).toBe('12')
  })
})

describe('Kling 4.0 Flash payload', () => {
  test('text-to-video sends 720p, integer duration and aspect ratio', () => {
    const payload = KLING_40_FLASH_FEATURE.buildFalPayload(
      parse({ aspectRatio: '21:9', duration: '10' }),
    )
    expect(payload).toEqual({
      prompt: 'a cat',
      duration: 10,
      resolution: '720p',
      aspect_ratio: '21:9',
    })
  })

  test('auto aspect falls back to 9:16 without references', () => {
    const payload = KLING_40_FLASH_FEATURE.buildFalPayload(
      parse({ aspectRatio: 'auto' }),
    ) as Record<string, unknown>
    expect(payload.aspect_ratio).toBe('9:16')
  })

  test('image-to-video keeps only the start frame (no aspect ratio)', () => {
    const payload = KLING_40_FLASH_FEATURE.buildFalPayload(
      parse({ firstFrameAssetId: ID_A }),
    ) as Record<string, unknown>
    expect(payload.firstFrameAssetId).toBe(ID_A)
    expect(payload.aspect_ratio).toBeUndefined()
    expect(payload.lastFrameAssetId).toBeUndefined()
  })

  test('reference-to-video forwards references and keeps auto aspect', () => {
    const payload = KLING_40_FLASH_FEATURE.buildFalPayload(
      parse({
        aspectRatio: 'auto',
        referenceImageAssetIds: [ID_A],
        referenceVideoAssetIds: [ID_B],
      }),
    ) as Record<string, unknown>
    expect(payload.aspect_ratio).toBe('auto')
    expect(payload.referenceImageAssetIds).toEqual([ID_A])
    expect(payload.referenceVideoAssetIds).toEqual([ID_B])
  })
})

describe('Kling 4.0 Flash pricing', () => {
  const credits = (input: Record<string, unknown>) =>
    KLING_40_FLASH_FEATURE.costInCredits(parse(input))

  test('bills $0.094 per output second without video references', () => {
    expect(credits({ duration: '5' })).toBe(47)
    expect(credits({ duration: '10' })).toBe(94)
    expect(credits({ duration: '10', firstFrameAssetId: ID_A })).toBe(94)
    expect(credits({ duration: '5', referenceImageAssetIds: [ID_A] })).toBe(47)
  })

  test('video references bill $0.063 on output + max(input, output) seconds', () => {
    expect(
      credits({
        duration: '5',
        referenceVideoAssetIds: [ID_B],
        referenceVideoTotalDurationSeconds: 8,
      }),
    ).toBe(82)
    // Unknown input length is billed as at least twice the output.
    expect(credits({ duration: '5', referenceVideoAssetIds: [ID_B] })).toBe(63)
  })
})

describe('Kling 4.0 Flash params', () => {
  test('aspect ratio is hidden for image-to-video and has auto for references', () => {
    const keysFor = (input: Record<string, unknown>) =>
      KLING_40_FLASH_FEATURE.getParamDefinitions?.({
        input: parse(input),
      } as never)?.map((p) => p.key)
    expect(keysFor({})).toEqual(['aspectRatio', 'duration'])
    expect(keysFor({ firstFrameAssetId: ID_A })).toEqual(['duration'])
    const ref = KLING_40_FLASH_FEATURE.getParamDefinitions?.({
      input: parse({ referenceImageAssetIds: [ID_A] }),
    } as never)?.find((p) => p.key === 'aspectRatio') as {
      options: readonly string[]
    }
    expect(ref.options).toContain('auto')
  })
})
