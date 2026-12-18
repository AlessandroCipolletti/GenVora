import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import { KLING_45_DRAFT_FEATURE, KLING_45_DRAFT_FAL_MODEL } from './kling-4-5-draft.js'
import { kling45TextPromptExceedsFalBudget } from './kling-4-5-fal-limits.js'
import { KLING_45_USD_PER_SECOND } from './kling-4-5-pricing.js'
import {
  KLING_45_DEFAULT_ASPECT_RATIO,
  KLING_45_DEFAULT_DURATION,
  KLING_45_DEFAULT_RESOLUTION,
  KLING_45_FAL_MODEL_IMAGE_TO_VIDEO,
  KLING_45_FAL_MODEL_TEXT_TO_VIDEO,
  KLING_45_FEATURE,
  Kling45GenerationInputSchema,
  kling45CostInDollars,
} from './kling-4-5.js'

const START = '00000000-0000-4000-8000-000000000001'
const END = '00000000-0000-4000-8000-000000000002'

test('kling 4.5 text to video uses preview defaults and the text endpoint', () => {
  const input = Kling45GenerationInputSchema.parse({ prompt: 'A cut' })
  expect(input.duration).toBe(KLING_45_DEFAULT_DURATION)
  expect(input.aspectRatio).toBe(KLING_45_DEFAULT_ASPECT_RATIO)
  expect(input.resolution).toBe(KLING_45_DEFAULT_RESOLUTION)
  expect(KLING_45_FEATURE.getFalModelId(input)).toBe(KLING_45_FAL_MODEL_TEXT_TO_VIDEO)
  expect(KLING_45_FEATURE.buildFalPayload(input)).toEqual({
    prompt: 'A cut',
    duration: 10,
    resolution: '1080p',
    aspect_ratio: '9:16',
  })
  expect(kling45CostInDollars(input)).toBeCloseTo(10 * KLING_45_USD_PER_SECOND['1080p'], 5)
})

test('kling 4.5 routes a start frame, an end frame, or both to image-to-video', () => {
  const endOnly = Kling45GenerationInputSchema.parse({
    lastFrameAssetId: END,
    duration: '15',
    resolution: '480p',
  })
  expect(KLING_45_FEATURE.getFalModelId(endOnly)).toBe(KLING_45_FAL_MODEL_IMAGE_TO_VIDEO)
  expect(KLING_45_FEATURE.buildFalPayload(endOnly)).toEqual({
    duration: 15,
    resolution: '480p',
    lastFrameAssetId: END,
  })
  expect(kling45CostInDollars(endOnly)).toBeCloseTo(15 * 0.049, 5)

  const both = Kling45GenerationInputSchema.parse({
    prompt: 'Push in on @image_1 toward @image_2',
    firstFrameAssetId: START,
    lastFrameAssetId: END,
    aspectRatio: '16:9',
  })
  const payload = KLING_45_FEATURE.buildFalPayload(both)
  expect(payload.aspect_ratio).toBeUndefined()
  expect(payload.firstFrameAssetId).toBe(START)
  expect(payload.lastFrameAssetId).toBe(END)
  const keys = KLING_45_FEATURE.getParamDefinitions?.({
    input: both,
    hasReferenceImages: false,
  })?.map((param) => param.key)
  expect(keys).toContain('resolution')
  expect(keys).not.toContain('aspectRatio')
})

test('kling 4.5 auto duration is null on the payload and quoted at the 30 second fallback', () => {
  const input = Kling45GenerationInputSchema.parse({
    prompt: 'Hold',
    duration: 'auto',
    resolution: '1080p',
    aspectRatio: 'auto',
  })
  expect(KLING_45_FEATURE.buildFalPayload(input).duration).toBeNull()
  expect(KLING_45_FEATURE.buildFalPayload(input).aspect_ratio).toBe('auto')
  expect(kling45CostInDollars(input)).toBeCloseTo(30 * 0.197, 5)
})

test('kling 4.5 text prompts follow the english and other-character budget', () => {
  expect(kling45TextPromptExceedsFalBudget('a'.repeat(52000))).toBe(false)
  expect(kling45TextPromptExceedsFalBudget('a'.repeat(52001))).toBe(true)
  expect(kling45TextPromptExceedsFalBudget('字'.repeat(22000))).toBe(false)
  expect(kling45TextPromptExceedsFalBudget('字'.repeat(22001))).toBe(true)
  expect(kling45TextPromptExceedsFalBudget(`${'a'.repeat(26000)}${'字'.repeat(11000)}`)).toBe(false)
  expect(kling45TextPromptExceedsFalBudget(`${'a'.repeat(26000)}${'字'.repeat(11001)}`)).toBe(true)

  expect(
    Kling45GenerationInputSchema.safeParse({ prompt: 'a'.repeat(52001) }).success,
  ).toBe(false)
  expect(
    Kling45GenerationInputSchema.safeParse({ prompt: '字'.repeat(22001) }).success,
  ).toBe(false)
  expect(Kling45GenerationInputSchema.safeParse({}).success).toBe(false)
  expect(
    Kling45GenerationInputSchema.safeParse({
      prompt: '字'.repeat(22001),
      firstFrameAssetId: START,
    }).success,
  ).toBe(true)
})

test('kling 4.5 draft finish bills the 1080p rate and sends only draft_id', () => {
  const input = KLING_45_DRAFT_FEATURE.generationInputSchema.parse({
    draftId: ' draft-1 ',
    duration: '5',
  })
  expect(KLING_45_DRAFT_FEATURE.getFalModelId(input)).toBe(KLING_45_DRAFT_FAL_MODEL)
  expect(KLING_45_DRAFT_FEATURE.buildFalPayload(input)).toEqual({ draft_id: 'draft-1' })
  expect(KLING_45_DRAFT_FEATURE.costInDollars(input)).toBeCloseTo(5 * 0.197, 5)
  expect(KLING_45_DRAFT_FEATURE.requiresPrompt).toBe(false)
  expect(
    resolveFeatureFromRouter('video-generation', { model: 'kling-4-5' })?.featureId,
  ).toBe('kling-4-5')
  expect(
    resolveFeatureFromRouter('video-generation', { model: 'kling-4-5-draft' })?.featureId,
  ).toBe('kling-4-5-draft')
})
