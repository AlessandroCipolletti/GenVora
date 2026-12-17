import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { resolveFalQueuePollBasePath, resolveFalQueuePollUrls } from './fal-queue-polling.js'

describe('resolveFalQueuePollBasePath', () => {
  test('shortens moondream visual-query sub-endpoint', () => {
    assert.equal(resolveFalQueuePollBasePath('fal-ai/moondream2/visual-query'), 'fal-ai/moondream2')
  })

  test('keeps two-segment model ids unchanged', () => {
    assert.equal(resolveFalQueuePollBasePath('fal-ai/video-understanding'), 'fal-ai/video-understanding')
  })

  test('keeps three-segment model names without hyphenated endpoint', () => {
    assert.equal(resolveFalQueuePollBasePath('fal-ai/flux/schnell'), 'fal-ai/flux/schnell')
  })
})

describe('resolveFalQueuePollUrls', () => {
  test('prefers queue submit status and response urls', () => {
    assert.deepEqual(
      resolveFalQueuePollUrls('fal-ai/moondream2/visual-query', 'req-1', {
        status_url: 'https://queue.fal.run/fal-ai/moondream2/requests/req-1/status',
        response_url: 'https://queue.fal.run/fal-ai/moondream2/requests/req-1',
      }),
      {
        statusUrl: 'https://queue.fal.run/fal-ai/moondream2/requests/req-1/status',
        resultUrl: 'https://queue.fal.run/fal-ai/moondream2/requests/req-1',
      },
    )
  })

  test('falls back to shortened base path when submit urls are missing', () => {
    assert.deepEqual(resolveFalQueuePollUrls('fal-ai/moondream2/visual-query', 'req-2', {}), {
      statusUrl: 'https://queue.fal.run/fal-ai/moondream2/requests/req-2/status',
      resultUrl: 'https://queue.fal.run/fal-ai/moondream2/requests/req-2',
    })
  })
})
