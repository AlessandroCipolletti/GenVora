import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import { flux3MaxMaxFrameIndex } from './flux-3-max-fal-limits.js'
import {
  FLUX_3_MAX_DEFAULT_ASPECT_RATIO,
  FLUX_3_MAX_DEFAULT_DURATION,
  FLUX_3_MAX_DEFAULT_GENERATE_AUDIO,
  FLUX_3_MAX_DEFAULT_REASONING,
  FLUX_3_MAX_DEFAULT_RESOLUTION,
  FLUX_3_MAX_FEATURE,
  Flux3MaxGenerationInputSchema,
  flux3MaxCostInDollars,
} from './flux-3-max.js'

const START = '00000000-0000-4000-8000-000000000001'
const END = '00000000-0000-4000-8000-000000000002'
const KEY = '00000000-0000-4000-8000-000000000003'

test('flux 3 max quotes text-to-video at the shared per-second rate', () => {
  const input = Flux3MaxGenerationInputSchema.parse({ prompt: 'A red panda' })
  expect(input.duration).toBe(FLUX_3_MAX_DEFAULT_DURATION)
  expect(input.resolution).toBe(FLUX_3_MAX_DEFAULT_RESOLUTION)
  expect(input.aspectRatio).toBe(FLUX_3_MAX_DEFAULT_ASPECT_RATIO)
  expect(input.reasoningLevel).toBe(FLUX_3_MAX_DEFAULT_REASONING)
  expect(input.generateAudio).toBe(FLUX_3_MAX_DEFAULT_GENERATE_AUDIO)
  expect(FLUX_3_MAX_FEATURE.getFalModelId(input)).toBe('blackforestlabs/flux-3-max/text-to-video')
  const payload = FLUX_3_MAX_FEATURE.buildFalPayload(input)
  expect(payload.duration).toBe(5)
  expect(payload.generate_audio).toBe(true)
  expect(payload.reasoning_level).toBe('high')
  expect(payload.seed).toBeUndefined()
  expect(flux3MaxCostInDollars(input)).toBeCloseTo(0.85, 5)
  expect(flux3MaxCostInDollars({ ...input, duration: 10, resolution: '720p' })).toBeCloseTo(1.7, 5)
  expect(flux3MaxCostInDollars({ ...input, resolution: '1080p' })).toBeCloseTo(1.45, 5)
  expect(flux3MaxCostInDollars({ ...input, resolution: '2K' })).toBeCloseTo(2, 5)
  expect(flux3MaxCostInDollars({ ...input, resolution: '4K' })).toBeCloseTo(4, 5)
  expect(FLUX_3_MAX_FEATURE.costInCredits(input)).toBe(85)
  expect(FLUX_3_MAX_FEATURE.paramDefinitions?.some((param) => param.key === 'seed')).toBe(true)
})

test('flux 3 max routes start frames and keyframes onto different endpoints', () => {
  const framed = Flux3MaxGenerationInputSchema.parse({
    prompt: 'Hold',
    firstFrameAssetId: START,
    lastFrameAssetId: END,
    duration: 8,
    resolution: '1080p',
    generateAudio: false,
    seed: '7',
  })
  expect(FLUX_3_MAX_FEATURE.getFalModelId(framed)).toBe('blackforestlabs/flux-3-max/image-to-video')
  const framedPayload = FLUX_3_MAX_FEATURE.buildFalPayload(framed)
  expect(framedPayload.firstFrameAssetId).toBe(START)
  expect(framedPayload.lastFrameAssetId).toBe(END)
  expect(framedPayload.duration).toBe(8)
  expect(framedPayload.generate_audio).toBe(false)
  expect(framedPayload.seed).toBe(7)

  const keyed = Flux3MaxGenerationInputSchema.parse({
    prompt: 'Between the poses',
    duration: '5',
    keyframes: [
      { imageAssetId: START, frameIndex: '0' },
      { imageAssetId: KEY, frameIndex: String(flux3MaxMaxFrameIndex(5)) },
    ],
  })
  expect(FLUX_3_MAX_FEATURE.getFalModelId(keyed)).toBe('blackforestlabs/flux-3-max/keyframes-to-video')
  expect(FLUX_3_MAX_FEATURE.buildFalPayload(keyed).keyframes).toEqual([
    { imageAssetId: START, frameIndex: 0 },
    { imageAssetId: KEY, frameIndex: 120 },
  ])
  expect(resolveFeatureFromRouter('video-generation', { model: 'flux-3-max' })?.featureId).toBe('flux-3-max')
})

test('flux 3 max rejects inputs outside the Fal limits', () => {
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: '' }).success).toBe(false)
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', duration: 4 }).success).toBe(false)
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', duration: 21 }).success).toBe(false)
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', duration: 5.5 }).success).toBe(false)
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', resolution: '1440p' }).success).toBe(false)
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', aspectRatio: '9:21' }).success).toBe(false)
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', reasoningLevel: 'medium' }).success).toBe(false)
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', seed: 1.5 }).success).toBe(false)
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', seed: Number.MAX_SAFE_INTEGER + 1 }).success).toBe(
    false,
  )
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', seed: '9007199254740993' }).success).toBe(false)
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', duration: ' 8s ' }).success).toBe(true)
  expect(
    Flux3MaxGenerationInputSchema.safeParse({
      prompt: 'Go',
      lastFrameAssetId: END,
    }).success,
  ).toBe(false)
  expect(
    Flux3MaxGenerationInputSchema.safeParse({
      prompt: 'Go',
      firstFrameAssetId: START,
      keyframes: [{ imageAssetId: KEY, frameIndex: 0 }],
    }).success,
  ).toBe(false)
  expect(
    Flux3MaxGenerationInputSchema.safeParse({
      prompt: 'Go',
      duration: '5',
      keyframes: [{ imageAssetId: KEY, frameIndex: 121 }],
    }).success,
  ).toBe(false)
  expect(
    Flux3MaxGenerationInputSchema.safeParse({
      prompt: 'Go',
      keyframes: [{ imageAssetId: KEY, frameIndex: '1.5' }],
    }).success,
  ).toBe(false)
  expect(
    Flux3MaxGenerationInputSchema.safeParse({
      prompt: 'Go',
      keyframes: [
        { imageAssetId: START, frameIndex: 0 },
        { imageAssetId: KEY, frameIndex: 0 },
      ],
    }).success,
  ).toBe(false)
  expect(
    Flux3MaxGenerationInputSchema.safeParse({
      prompt: 'Go',
      keyframes: Array.from({ length: 11 }, (_, index) => ({ imageAssetId: KEY, frameIndex: index })),
    }).success,
  ).toBe(false)
  expect(Flux3MaxGenerationInputSchema.safeParse({ prompt: 'Go', firstFrameAssetId: 'not-a-uuid' }).success).toBe(
    false,
  )
})
