import { expect, test } from '../expect.js'
import {
  GROK_IMAGINE_FEATURE,
  GROK_IMAGINE_FAL_MODEL_EDIT,
  GROK_IMAGINE_FAL_MODEL_TEXT_TO_IMAGE,
  GROK_IMAGINE_QUALITY_FAL_MODEL_EDIT,
  GROK_IMAGINE_QUALITY_FAL_MODEL_TEXT_TO_IMAGE,
} from './grok-imagine-image.js'

const baseInput = {
  prompt: 'a red ball',
  aspectRatio: '1:1' as const,
}

test('getFalModelId selects standard or quality endpoints', () => {
  expect(GROK_IMAGINE_FEATURE.getFalModelId(baseInput as never)).toBe(
    GROK_IMAGINE_FAL_MODEL_TEXT_TO_IMAGE,
  )
  expect(
    GROK_IMAGINE_FEATURE.getFalModelId({
      ...baseInput,
      qualityMode: true,
    } as never),
  ).toBe(GROK_IMAGINE_QUALITY_FAL_MODEL_TEXT_TO_IMAGE)

  const refIds = [
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
  ]
  expect(
    GROK_IMAGINE_FEATURE.getFalModelId({
      ...baseInput,
      referenceImageAssetIds: refIds,
    } as never),
  ).toBe(GROK_IMAGINE_FAL_MODEL_EDIT)
  expect(
    GROK_IMAGINE_FEATURE.getFalModelId({
      ...baseInput,
      qualityMode: true,
      referenceImageAssetIds: refIds,
    } as never),
  ).toBe(GROK_IMAGINE_QUALITY_FAL_MODEL_EDIT)
})

test('buildFalPayload always sends 2k png', () => {
  const t2i = GROK_IMAGINE_FEATURE.buildFalPayload(
    baseInput as never,
  ) as Record<string, unknown>
  expect(t2i.resolution).toBe('2k')
  expect(t2i.output_format).toBe('png')
  expect(t2i.aspect_ratio).toBe('1:1')

  const edit = GROK_IMAGINE_FEATURE.buildFalPayload({
    ...baseInput,
    referenceImageAssetIds: ['33333333-3333-4333-8333-333333333333'],
  } as never) as Record<string, unknown>
  expect(edit.resolution).toBe('2k')
  expect(edit.output_format).toBe('png')
  expect(edit.aspect_ratio).toBeUndefined()
})

test('costInDollars reflects quality mode and reference count', () => {
  expect(GROK_IMAGINE_FEATURE.costInDollars(baseInput as never)).toBe(0.02)
  expect(
    GROK_IMAGINE_FEATURE.costInDollars({
      ...baseInput,
      qualityMode: true,
    } as never),
  ).toBe(0.07)

  const oneRef = ['44444444-4444-4444-8444-444444444444'] as const
  expect(
    GROK_IMAGINE_FEATURE.costInDollars({
      ...baseInput,
      referenceImageAssetIds: [...oneRef],
    } as never),
  ).toBe(0.022)
  expect(
    GROK_IMAGINE_FEATURE.costInDollars({
      ...baseInput,
      qualityMode: true,
      referenceImageAssetIds: [...oneRef],
    } as never),
  ).toBe(0.08)

  const threeRefs = [
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '77777777-7777-4777-8777-777777777777',
  ]
  expect(
    GROK_IMAGINE_FEATURE.costInDollars({
      ...baseInput,
      qualityMode: true,
      referenceImageAssetIds: threeRefs,
    } as never),
  ).toBe(0.1)
})
