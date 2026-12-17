import { describe, expect, test } from './expect.js'
import {
  SCENE_A_ROLL_SHORT_MAX_SECONDS,
  SCENE_CLASSIFICATION_LABELS,
  buildClassifySceneFixedPrompt,
  buildDescribeSceneFixedPrompt,
  normalizeClassifySceneOutput,
} from './features/scene-type-definitions.js'

describe('scene type definitions', () => {
  test('normalizes classify scene output to canonical labels', () => {
    expect(normalizeClassifySceneOutput('b-roll')).toBe(
      SCENE_CLASSIFICATION_LABELS.bRoll,
    )
    expect(normalizeClassifySceneOutput('A-ROLL.')).toBe(
      SCENE_CLASSIFICATION_LABELS.aRoll,
    )
    expect(normalizeClassifySceneOutput(' short a roll ')).toBe(
      SCENE_CLASSIFICATION_LABELS.shortARoll,
    )
    expect(normalizeClassifySceneOutput('"background and foreground"')).toBe(
      SCENE_CLASSIFICATION_LABELS.backgroundForeground,
    )
    expect(normalizeClassifySceneOutput('split-screen')).toBe(
      SCENE_CLASSIFICATION_LABELS.splitScreen,
    )
    expect(
      normalizeClassifySceneOutput('Split screen\nTOP panel: web UI'),
    ).toBe(SCENE_CLASSIFICATION_LABELS.splitScreen)
    expect(
      normalizeClassifySceneOutput('CASE D\nTOP panel: product page'),
    ).toBe(SCENE_CLASSIFICATION_LABELS.splitScreen)
    expect(
      normalizeClassifySceneOutput('Split screen: top web, bottom presenter'),
    ).toBe(SCENE_CLASSIFICATION_LABELS.splitScreen)
    expect(normalizeClassifySceneOutput('CASE E')).toBe(
      SCENE_CLASSIFICATION_LABELS.shortARoll,
    )
    expect(normalizeClassifySceneOutput('not a scene type')).toBeNull()
  })

  test('builds describe scene prompt with five case definitions', () => {
    const prompt = buildDescribeSceneFixedPrompt({
      videoDurationSeconds: SCENE_A_ROLL_SHORT_MAX_SECONDS,
    })

    expect(prompt).toContain('CASE A - B-roll')
    expect(prompt).toContain('CASE B - A-roll')
    expect(prompt).toContain('CASE C - Background + foreground')
    expect(prompt).toContain('CASE D - Split screen')
    expect(prompt).toContain('CASE E - Short A-roll')
    expect(prompt).toContain('longer than 15 seconds')
    expect(prompt).toContain('15 seconds or shorter')
    expect(prompt).toContain('Known clip duration: 15.0 seconds')
  })

  test('builds classify scene prompt with only canonical output labels', () => {
    const prompt = buildClassifySceneFixedPrompt({
      videoDurationSeconds: 15.4,
    })

    for (const label of Object.values(SCENE_CLASSIFICATION_LABELS)) {
      expect(prompt).toContain(`"${label}"`)
    }
    expect(prompt).toContain('Known clip duration: 15.4 seconds')
    expect(prompt).toContain('Return only the label text.')
    expect(prompt).toContain('Do not return CASE letters.')
  })
})
