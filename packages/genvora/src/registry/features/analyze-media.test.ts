import { expect, test } from '../expect.js'
import { AI_VIDEO_EDIT_PROMPT_MAX_LENGTH } from './ai-video-edit.js'
import { ANALYZE_VIDEO_FEATURE } from './analyze-video.js'

test('analyze video exposes prompt length restrictions for generability checks', () => {
  expect(ANALYZE_VIDEO_FEATURE.inputRestrictions?.prompt?.maxLength).toBe(
    AI_VIDEO_EDIT_PROMPT_MAX_LENGTH,
  )
})
