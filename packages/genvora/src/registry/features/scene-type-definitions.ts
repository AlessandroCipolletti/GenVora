export const SCENE_A_ROLL_SHORT_MAX_SECONDS = 15

export const SCENE_CLASSIFICATION_LABELS = {
  bRoll: 'B-roll',
  aRoll: 'A-roll',
  shortARoll: 'Short A-roll',
  backgroundForeground: 'Background + foreground',
  splitScreen: 'Split screen',
} as const

export type SceneClassificationLabel =
  (typeof SCENE_CLASSIFICATION_LABELS)[keyof typeof SCENE_CLASSIFICATION_LABELS]

export const SCENE_TYPE_CASE_LETTERS: Record<SceneClassificationLabel, string> =
  {
    [SCENE_CLASSIFICATION_LABELS.bRoll]: 'CASE A',
    [SCENE_CLASSIFICATION_LABELS.aRoll]: 'CASE B',
    [SCENE_CLASSIFICATION_LABELS.shortARoll]: 'CASE E',
    [SCENE_CLASSIFICATION_LABELS.backgroundForeground]: 'CASE C',
    [SCENE_CLASSIFICATION_LABELS.splitScreen]: 'CASE D',
  }

const CLASSIFY_SCENE_LABEL_ALIASES: Record<string, SceneClassificationLabel> = {
  'b-roll': SCENE_CLASSIFICATION_LABELS.bRoll,
  broll: SCENE_CLASSIFICATION_LABELS.bRoll,
  'b roll': SCENE_CLASSIFICATION_LABELS.bRoll,
  'a-roll': SCENE_CLASSIFICATION_LABELS.aRoll,
  aroll: SCENE_CLASSIFICATION_LABELS.aRoll,
  'a roll': SCENE_CLASSIFICATION_LABELS.aRoll,
  'short a-roll': SCENE_CLASSIFICATION_LABELS.shortARoll,
  'short aroll': SCENE_CLASSIFICATION_LABELS.shortARoll,
  'short a roll': SCENE_CLASSIFICATION_LABELS.shortARoll,
  'background + foreground': SCENE_CLASSIFICATION_LABELS.backgroundForeground,
  'background foreground': SCENE_CLASSIFICATION_LABELS.backgroundForeground,
  'background and foreground': SCENE_CLASSIFICATION_LABELS.backgroundForeground,
  'foreground + background': SCENE_CLASSIFICATION_LABELS.backgroundForeground,
  'foreground background': SCENE_CLASSIFICATION_LABELS.backgroundForeground,
  'foreground and background': SCENE_CLASSIFICATION_LABELS.backgroundForeground,
  'split screen': SCENE_CLASSIFICATION_LABELS.splitScreen,
  splitscreen: SCENE_CLASSIFICATION_LABELS.splitScreen,
  'split-screen': SCENE_CLASSIFICATION_LABELS.splitScreen,
}

function knownDurationLine(videoDurationSeconds?: number): string {
  if (
    videoDurationSeconds == null ||
    !Number.isFinite(videoDurationSeconds) ||
    videoDurationSeconds <= 0
  ) {
    return ''
  }

  return `Known clip duration: ${videoDurationSeconds.toFixed(1)} seconds. Use this for the A-roll vs Short A-roll split.`
}

export function buildDescribeSceneCaseDefinitionsBlock(): string {
  return `
    CASE A - B-roll / visuals-only scene: No person visibly speaking to camera on screen. May include environmental action, product shots, UI, locations, etc. Describe all visible motion, subjects, setting, lighting, camera movement, and composition in detail. Also describe ALL audio: background music, ambience, sound effects, and any voice-over or dialogue heard off-screen or from another layer (who speaks, what they say, tone). Note whether the speaking person is NOT visible on screen.

    CASE B - A-roll / presenter scene: A person (or people) is prominently on screen, typically speaking directly to camera, without significant walking or complex multi-shot compilation behavior. Use this case only when the clip is longer than ${SCENE_A_ROLL_SHORT_MAX_SECONDS} seconds. Describe their appearance (age range, gender presentation, hair, clothing, accessories, expression, energy), exact actions and gestures, body language, framing/shot scale, placement in frame, and headroom. Transcribe or closely paraphrase what they say. If they present or handle a product, describe the product in detail.

    CASE E - Short A-roll / short presenter scene: Same content pattern as Case B - a person is prominently on screen, typically speaking directly to camera, without significant walking or complex multi-shot compilation behavior - but the clip is ${SCENE_A_ROLL_SHORT_MAX_SECONDS} seconds or shorter. Describe it with the same presenter details as Case B.

    CASE C - Background + foreground (layered / picture-in-picture / cutout overlay): Two distinct visual layers shown simultaneously - e.g. B-roll or gameplay filling the frame with a smaller cut-out talking-head overlay in a corner, or a foreground speaker composited over background footage. The speaker overlay is clearly smaller than half the frame (typical PiP / matted cutout). Treat these as TWO SEPARATE videos. First state that this is a layered composition. Then provide:
      - BACKGROUND layer: full-screen bed - what it shows, motion, setting, whether audio comes from this layer, captions if any.
      - FOREGROUND layer: overlay position (e.g. bottom-left, bottom-right, center), whether subject is cut out/matted, appearance of person or graphic, gestures, speech transcription, shot scale relative to the overlay box.
    If only one plane is actually visible, use Case A, B, or E instead. Do NOT use this case when the frame is divided into two large equal panels (top/bottom or left/right halves).

    CASE D - Split screen (top/bottom or left/right): Two distinct video panels shown at once, commonly top half + bottom half, each panel occupying roughly half the frame height or width. The presenter/A-roll panel spans the full width of its half (not a small cutout). The other panel is typically B-roll, UI, or product footage. Treat as TWO SEPARATE videos. State split orientation (top/bottom or left/right). Then describe:
      - TOP (or LEFT) panel: content, motion, audio if present, speaker if any.
      - BOTTOM (or RIGHT) panel: content, motion, audio if present, speaker if any.
    Prefer Split screen over Background + foreground when the presenter occupies an entire bottom (or side) panel rather than a small matted overlay on full-frame B-roll.`
}

export function buildDescribeSceneFixedPrompt(input?: {
  videoDurationSeconds?: number
}): string {
  const durationLine = knownDurationLine(input?.videoDurationSeconds)

  return `
    You are analyzing a short video clip that contains exactly ONE scene (a single continuous shot or edit segment). Do NOT list multiple scenes, do NOT describe scene transitions, and do NOT compare this clip to other scenes. Describe only what happens within this one scene in rich detail.

    ${durationLine}

    At the start, state: (1) the aspect ratio, (2) which scene-type case below best matches this clip (A, B, C, D, or E), and (3) whether on-screen captions/subtitles are visible (do not transcribe them unless spoken dialogue is needed to understand the scene).

    Scene-type cases - detect and follow the matching structure:
    ${buildDescribeSceneCaseDefinitionsBlock()}

    For all cases:
    - Framing and scale: for each main subject, describe shot scale (e.g. close-up, medium, full body), roughly what fraction of the frame height they occupy, horizontal placement (left, center, right, or clearly offset), and headroom or negative space above them.
    - Background motion over time: wherever you describe a background or full-frame footage, state clearly whether pixels show continuous motion (camera move, parallax, walking subjects, vehicles, water, wind, UI scrolling, etc.) versus a mostly static plate or held graphic; list observable motion even if subtle.
    - Products: if shown, describe in great detail.
    - Max 5000 characters. No conversational filler - factual, production-ready description only.
  `
}

export function buildClassifySceneFixedPrompt(input?: {
  videoDurationSeconds?: number
}): string {
  const durationLine = knownDurationLine(input?.videoDurationSeconds)
  const labels = Object.values(SCENE_CLASSIFICATION_LABELS)
    .map((label) => `"${label}"`)
    .join(', ')

  return `
    You are analyzing a short video clip that contains exactly ONE scene (a single continuous shot or edit segment). Classify it into exactly one scene type.

    ${durationLine}

    Choose the scene type from video/visual content only. Do not use audio, voice-over, narration, or background speech to decide A-roll vs B-roll.
    If the frame is fullscreen visuals with no on-camera speaker, classify it as B-roll even when narration or off-screen dialogue is audible.
    Prefer Split screen over Background + foreground when the presenter fills an entire bottom (or side) panel rather than appearing as a small cutout overlay on full-frame footage.

    Scene-type cases - use the same definitions as the Describe Scene node:
    ${buildDescribeSceneCaseDefinitionsBlock()}

    Output rules:
    - Return exactly one of these labels: ${labels}
    - Return only the label text.
    - Do not return CASE letters.
    - Do not include aspect ratio, captions, explanation, punctuation, quotes, markdown, or any extra words.
  `
}

const CLASSIFY_SCENE_CASE_LETTER_ALIASES: Record<
  string,
  SceneClassificationLabel
> = {
  'case a': SCENE_CLASSIFICATION_LABELS.bRoll,
  'case b': SCENE_CLASSIFICATION_LABELS.aRoll,
  'case c': SCENE_CLASSIFICATION_LABELS.backgroundForeground,
  'case d': SCENE_CLASSIFICATION_LABELS.splitScreen,
  'case e': SCENE_CLASSIFICATION_LABELS.shortARoll,
}

function normalizeClassifySceneToken(raw: string): string {
  return raw
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/[.!:,;]+$/g, '')
    .trim()
    .toLocaleLowerCase()
}

function matchClassifySceneLabel(
  normalized: string,
): SceneClassificationLabel | null {
  if (!normalized) return null

  const exact =
    CLASSIFY_SCENE_LABEL_ALIASES[normalized] ??
    CLASSIFY_SCENE_CASE_LETTER_ALIASES[normalized]
  if (exact) return exact

  for (const [alias, label] of Object.entries(CLASSIFY_SCENE_LABEL_ALIASES)) {
    if (normalized.startsWith(alias)) return label
  }

  for (const label of Object.values(SCENE_CLASSIFICATION_LABELS)) {
    if (normalized.startsWith(label.toLocaleLowerCase())) return label
  }

  return null
}

export function normalizeClassifySceneOutput(
  raw: string,
): SceneClassificationLabel | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  for (const line of lines) {
    const matched = matchClassifySceneLabel(normalizeClassifySceneToken(line))
    if (matched) return matched
  }

  return matchClassifySceneLabel(normalizeClassifySceneToken(trimmed))
}
