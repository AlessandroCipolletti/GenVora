import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { convertReferenceImageBuffer, referenceImageMeetsRestrictions } from './convert-reference-image.js'

const require = createRequire(import.meta.url)

test('referenceImageMeetsRestrictions checks max width, height, and file size', () => {
  assert.equal(
    referenceImageMeetsRestrictions(
      { width: 4000, height: 3000, fileSizeBytes: 1_000_000 },
      { maxWidth: 8000, maxHeight: 8000, maxFileSizeBytes: 3_932_160 },
    ),
    true,
  )
  assert.equal(
    referenceImageMeetsRestrictions(
      { width: 9000, height: 1000, fileSizeBytes: 1_000_000 },
      { maxWidth: 8000, maxHeight: 8000, maxFileSizeBytes: 3_932_160 },
    ),
    false,
  )
})

test('convertReferenceImageBuffer shrinks oversized images', async () => {
  const sharp = require('sharp') as (input?: unknown) => {
    jpeg(): { toBuffer(): Promise<Buffer> }
  }
  const inputBuffer = await sharp({
    create: {
      width: 9000,
      height: 6000,
      channels: 3,
      background: { r: 120, g: 80, b: 40 },
    },
  })
    .jpeg()
    .toBuffer()

  const converted = await convertReferenceImageBuffer(inputBuffer, {
    maxWidth: 8000,
    maxHeight: 8000,
    maxFileSizeBytes: 3_932_160,
  })
  assert.ok(converted)
  assert.ok(converted.width <= 8000)
  assert.ok(converted.height <= 8000)
  assert.ok(converted.buffer.length <= 3_932_160)
})
