import { expect, test } from '../expect.js'
import {
  getKling40ReferenceMediaIssue,
  KLING_40_FLASH_REFERENCE_VIDEO_LIMITS,
} from './kling-4-0-reference-media.js'

test('Kling 4.0 reference videos enforce per-clip and total duration', () => {
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 2.9 }],
    }),
  ).toBe('clip_too_short')
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 30.1 }],
    }),
  ).toBe('clip_too_long')
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 30.04 }],
    }),
  ).toBeNull()
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 16 }, { durationSeconds: 16 }],
    }),
  ).toBe('videos_total')
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 15 }],
    }),
  ).toBeNull()
})

test('Kling 4.0 reference videos enforce Fal fps and resolution bounds', () => {
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ frameRate: 20 }],
    }),
  ).toBe('video_fps_too_low')
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ frameRate: 61 }],
    }),
  ).toBe('video_fps_too_high')
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ width: 600, height: 600 }],
    }),
  ).toBe('video_resolution_too_low')
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ width: 5000, height: 5000 }],
    }),
  ).toBe('video_resolution_too_high')
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ width: 2100, height: 700 }],
    }),
  ).toBe('video_aspect_out_of_range')
})

test('Kling 4.0 Flash reference videos are capped at 20 s per clip and in total', () => {
  expect(
    getKling40ReferenceMediaIssue(
      { referenceVideos: [{ durationSeconds: 20.1 }] },
      KLING_40_FLASH_REFERENCE_VIDEO_LIMITS,
    ),
  ).toBe('clip_too_long')
  expect(
    getKling40ReferenceMediaIssue(
      { referenceVideos: [{ durationSeconds: 20.04 }] },
      KLING_40_FLASH_REFERENCE_VIDEO_LIMITS,
    ),
  ).toBeNull()
  expect(
    getKling40ReferenceMediaIssue(
      { referenceVideos: [{ durationSeconds: 12 }, { durationSeconds: 12 }] },
      KLING_40_FLASH_REFERENCE_VIDEO_LIMITS,
    ),
  ).toBe('videos_total')
  // The same clip is still valid for the full Kling 4.0 limits (30 s total).
  expect(
    getKling40ReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 12 }, { durationSeconds: 12 }],
    }),
  ).toBeNull()
})
