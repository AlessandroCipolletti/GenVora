import type { z } from 'zod'

/** Param definition for the node settings panel UI */
export type ParamDefinition =
  | {
      type: 'string'
      key: string
      label: string
      hintKey?: string
      optional?: boolean
      disabled?: boolean
      disabledReasonKey?: string
      /** When true, this param can be exposed at the parent template level via the UseAsTemplate dialog. */
      exposeInTemplate?: boolean
    }
  | {
      type: 'number'
      key: string
      label: string
      min?: number
      max?: number
      step?: number
      /**
       * When the node has no value for this param yet, the settings slider uses
       * this instead of `min` (avoids showing/committing the wrong end of the range).
       */
      defaultValue?: number
      hintKey?: string
      optional?: boolean
      disabled?: boolean
      disabledReasonKey?: string
      exposeInTemplate?: boolean
      /**
       * `slider-editable` uses a slider paired with editable numeric text input.
       * `slider` keeps the default slider + read-only value behavior.
       */
      numberPresentation?: 'slider' | 'slider-editable'
    }
  | {
      type: 'select'
      key: string
      label: string
      options: readonly string[]
      /**
       * When the stored value is missing or not in `options` (e.g. after switching
       * generic Video Generation model), use this instead of `options[0]`.
       */
      defaultOption?: string
      /** When true, renders a searchable dropdown instead of native select. Use for long option lists. */
      searchable?: boolean
      hintKey?: string
      optional?: boolean
      disabled?: boolean
      /** When disabled, translation key for overlay/tooltip explaining why (e.g. Pro-only). */
      disabledReasonKey?: string
      exposeInTemplate?: boolean
    }
  | {
      type: 'boolean'
      key: string
      label: string
      /** Default: checkbox + On/Off. `toggle-inline`: label left, switch right on one row. */
      booleanPresentation?: 'checkbox' | 'toggle-inline'
      hintKey?: string
      optional?: boolean
      disabled?: boolean
      exposeInTemplate?: boolean
    }

/**
 * Centralized definition of a generation feature (e.g. nano-banana-pro).
 * Each feature must implement this interface so that all typing, cost logic,
 * and Fal.ai integration details live in one place per feature.
 *
 * TGenerationInput: the validated input object sent to the generation service.
 *   Combines node params + resolved inputs from connected nodes.
 */
/**
 * Optional descriptions for node handles. Shown as tooltips on hover.
 * - inputs: map of input handle id -> description. For dynamic handles like
 *   "referenceImages-0", "referenceImages-1", use key "referenceImages" to
 *   match all.
 * - output: description for the output handle
 */
export type HandleDescriptions = {
  inputs?: Record<string, string>
  output?: string
}

export type DynamicInputRule = {
  /**
   * Input handle id (e.g. "firstFrame", "referenceImages").
   * For array handles, use the base id without index suffix.
   */
  handleId: string
  /**
   * Optional visibility conditions for this handle.
   */
  visibleWhen?: {
    /** All these handles must already be connected. */
    allConnected?: string[]
    /** None of these handles can be connected. */
    noneConnected?: string[]
  }
  /**
   * Blocks connecting to this handle when any of these handles are connected.
   * Useful for mutual exclusivity (e.g. firstFrame vs referenceImages).
   */
  connectBlockedWhenConnected?: string[]
}

/**
 * Optional opt-in policy for deterministic feature reuse.
 * When enabled, generation can be skipped if selected output is already
 * succeeded and the listed input/param keys still match.
 */
export type FeatureReusePolicy = {
  mode: 'input-params-equality'
  comparableKeys: readonly string[]
}

/** Optional restrictions for prompt-like text inputs. */
export type PromptInputRestrictions = {
  minLength?: number
  maxLength?: number
}

/** Optional restrictions for image inputs. */
export type ImageInputRestrictions = {
  minWidth?: number
  minHeight?: number
  maxWidth?: number
  maxHeight?: number
  minFileSizeBytes?: number
  maxFileSizeBytes?: number
  /**
   * Inclusive lower bound for width/height (from pixel dimensions). Requires
   * {@link maxAspectRatioWidthOverHeight} to be set as well; otherwise bounds are ignored.
   */
  minAspectRatioWidthOverHeight?: number
  /**
   * Inclusive upper bound for width/height (from pixel dimensions). Requires
   * {@link minAspectRatioWidthOverHeight} to be set as well; otherwise bounds are ignored.
   */
  maxAspectRatioWidthOverHeight?: number
}

/** Optional restrictions for audio inputs (e.g. min/max duration in seconds). */
export type AudioInputRestrictions = {
  minDurationSeconds?: number
  maxDurationSeconds?: number
  maxFileSizeBytes?: number
}

/** Optional restrictions for video inputs (e.g. min/max duration in seconds). */
export type VideoInputRestrictions = {
  minDurationSeconds?: number
  maxDurationSeconds?: number
  /**
   * Extra seconds allowed above maxDurationSeconds for container/ffprobe drift
   * (e.g. a 10s encode reporting 10.04s). Does not change user-facing limits.
   */
  maxDurationToleranceSeconds?: number
  /** When true, videos exceeding maxDurationSeconds are split into chunks and processed in parallel. */
  maxDurationSecondsHandledBySplitting?: boolean
  /**
   * Optional node param key that must be true to enable split bypass for maxDurationSeconds.
   * When omitted, behavior is unchanged and splitting support is always active when configured.
   */
  maxDurationSplitOptInParamKey?: string
  /**
   * When splitting, each chunk must be at least this long (seconds), e.g. provider
   * minimum clip length. Used with {@link maxDurationSecondsHandledBySplitting}.
   */
  minChunkDurationSeconds?: number
  /** Max encoded file size in bytes (e.g. provider upload limit). */
  maxFileSizeBytes?: number
  /** Minimum frame width in pixels (e.g. provider minimum). */
  minWidth?: number
  /** Minimum frame height in pixels (e.g. provider minimum). */
  minHeight?: number
  /**
   * Maximum longest side in pixels (max(width, height)) for video sent to the provider.
   * When the source exceeds this, the backend provider-fit job downscales (preserving
   * aspect ratio) before submission. Reusable across features that share the same API limit.
   */
  maxInputLongestSidePixels?: number
  /** Minimum frame rate (fps) when metadata is available. */
  minFrameRate?: number
  /** Maximum frame rate (fps) when metadata is available. */
  maxFrameRate?: number
  /**
   * Inclusive width÷height bounds from pixel dimensions (same semantics as image inputs).
   */
  minAspectRatioWidthOverHeight?: number
  maxAspectRatioWidthOverHeight?: number
  /**
   * When true, always re-encode the source video to a provider-friendly H.264 MP4
   * (with faststart) before submission, even when byte/dimension limits are satisfied.
   */
  requireProviderFitVideoReencode?: boolean
}

/** Optional per-input restrictions used by backend validation/preprocessing. */
export type GenerationInputRestrictions = {
  prompt?: PromptInputRestrictions
  referenceImages?: ImageInputRestrictions
  firstFrame?: ImageInputRestrictions
  lastFrame?: ImageInputRestrictions
  video?: VideoInputRestrictions
  audio?: AudioInputRestrictions
  image?: ImageInputRestrictions
}

function resolveInputHandleBaseId(handleId: string): string {
  return handleId.includes('-') ? handleId.split('-')[0] : handleId
}

/** Whether a generation feature exposes an input handle (independent of tooltip text). */
export function hasGenerationInputHandle(
  descriptions: HandleDescriptions | undefined,
  handleId: string,
): boolean {
  const inputs = descriptions?.inputs
  if (!inputs) return false
  return resolveInputHandleBaseId(handleId) in inputs
}

/** Get input handle description. For "referenceImages-0", looks up "referenceImages". */
export function getInputHandleDescription(
  descriptions: HandleDescriptions | undefined,
  handleId: string,
): string | undefined {
  const inputs = descriptions?.inputs
  if (!inputs) return undefined
  const key =
    inputs[handleId] ??
    (handleId.includes('-')
      ? inputs[resolveInputHandleBaseId(handleId)]
      : undefined)
  if (typeof key !== 'string' || key.trim() === '') return undefined
  return key
}

export interface GenerationFeatureFields<
  TGenerationInput extends z.ZodTypeAny = z.ZodTypeAny,
  TFeatureId extends string = string,
> {
  featureId: TFeatureId
  nodeType: TFeatureId
  displayName: string

  /** Optional description of the feature (for future use, not displayed yet). */
  description?: string

  /**
   * Optional descriptions for input/output handles. Shown as tooltips on hover.
   */
  handleDescriptions?: HandleDescriptions
  /** Optional dynamic input rules for visibility and connection constraints. */
  dynamicInputRules?: DynamicInputRule[]

  /**
   * Param definitions for the node settings panel.
   * Keys that are resolved from connections (e.g. prompt) should be omitted.
   */
  paramDefinitions?: ParamDefinition[]

  /**
   * When present, used instead of paramDefinitions to compute params dynamically
   * based on resolved input (e.g. hide aspect ratio when editing with reference images).
   */
  getParamDefinitions?: (context: {
    input: Record<string, unknown> | null
    hasReferenceImages: boolean
    /**
     * True when the referenceImages input has at least one edge on the canvas
     * (even if not yet resolved to asset IDs). Optional for callers without graph context.
     */
    referenceImagesHandleConnected?: boolean
    /**
     * True when the firstFrame input has an edge on the canvas (even if not yet
     * resolved to an asset id). Optional for callers without graph context.
     */
    firstFrameHandleConnected?: boolean
    /** Current workflow node params (merged), for toggling params by mode */
    params?: Record<string, unknown>
  }) => ParamDefinition[]

  /**
   * When present, normalizes stored node params after UI edits (e.g. coercing
   * incompatible combinations when a toggle changes allowed select options).
   */
  normalizeStoredParams?: (
    params: Record<string, unknown>,
  ) => Record<string, unknown>

  /** Fal.ai model IDs */
  falModels: {
    textToImage: string
    imageToImage?: string
  }

  /** Schema for the complete generation input (params + resolved inputs) */
  generationInputSchema: TGenerationInput

  /** Optional per-input restrictions enforced before the provider call. */
  inputRestrictions?: Partial<GenerationInputRestrictions>

  /**
   * Optional dynamic input restrictions from resolved generation input (e.g. per
   * lip-sync model). Merged on top of {@link inputRestrictions} by the backend
   * via {@link resolveFeatureInputRestrictions} before validation and provider URL resolution.
   */
  resolveInputRestrictions?: (
    input: z.infer<TGenerationInput>,
  ) => Partial<GenerationInputRestrictions> | undefined

  /**
   * Optional backend-only payload adapter marker.
   * This is a registry key resolved by backend worker to adapt provider payloads.
   * Keep string-based for future scalability across many models/providers.
   */
  providerPayloadAdapter?: string

  /**
   * When the model does not support aspect_ratio "auto" but we show "auto" in the UI
   * when first frame is connected, the backend must infer a concrete ratio from the
   * first frame image. Set this to the list of supported ratios (e.g. ['9:16','1:1','16:9']).
   * Only features that need this opt in.
   */
  inferAspectRatioFromFirstFrame?: { allowedRatios: readonly string[] }

  /**
   * Pick the correct Fal.ai model ID based on the input.
   * E.g. if referenceImageAssetIds are present, use the edit model.
   */
  getFalModelId: (input: z.infer<TGenerationInput>) => string

  /**
   * Build the Fal.ai API payload from our generation input.
   * Each feature maps its own schema to the provider's expected format.
   */
  buildFalPayload: (input: z.infer<TGenerationInput>) => Record<string, unknown>

  /** Cost in credits for this generation. */
  costInCredits: (input: z.infer<TGenerationInput>) => number

  /** Cost in USD for this generation. */
  costInDollars: (input: z.infer<TGenerationInput>) => number

  /** Type of asset produced by this feature (defaults to image). */
  outputAssetType?: 'image' | 'video' | 'audio' | 'text'

  /**
   * Human-readable price scenarios for the node settings panel.
   * Each scenario describes a combination of params and its cost.
   * Optional `params` (from the node) lets features filter rows (e.g. Image to Lip Sync quick-add).
   */
  getPriceScenarios?: (context?: {
    params?: Record<string, unknown>
  }) => PriceScenario[]

  /**
   * Optional limitation bullets for the node settings panel (e.g. when automatic
   * splitting affects the final output). Omit when no user-facing caveat is needed.
   */
  getModelLimitationItems?: () => ModelLimitationItem[]

  /**
   * Optional footnote shown above the price section in the node settings panel.
   * Returns a translation key (e.g. "paramFootnote.kling26LastFrameAudio") when
   * the footnote should be displayed, or undefined to hide it.
   */
  getParamFootnote?: (context: {
    input: Record<string, unknown> | null
  }) => string | undefined

  /**
   * When true, the feature does not require a prompt. Used for video-to-video
   * nodes (e.g. Translate Video) that require a video input instead.
   */
  requiresPrompt?: boolean

  /**
   * When true for the given input, the model strips audio from the output.
   * The backend extracts audio from the source before processing and merges
   * it back onto the final video.
   */
  requiresAudioRestoration?: (input: z.infer<TGenerationInput>) => boolean

  /**
   * Optional deterministic reuse strategy.
   * If omitted, the feature is always re-generable even with identical input.
   */
  reusePolicy?: FeatureReusePolicy

  /**
   * Host media step that runs outside generation.
   * `host-preprocess` means this package does not run it and submits the media the host already attached.
   */
  framePrep?: 'host-preprocess'

  /**
   * When true, the node may finish a workflow run with succeeded execution but no output asset (optional/inactive branch).
   * Downstream join resolution and propagation treat empty run output like a disabled branch for this run only.
   */
  optionalOutputBranch?: boolean
}



export type ProviderKind = 'fal-webhook' | 'elevenlabs' | 'pipeline' | 'openai' | 'anthropic' | 'gemini'

export type ElevenLabsOperation =
  | 'tts'
  | 'sts'
  | 'transcribe'
  | 'voice-isolation'
  | 'music-isolation'
  | 'ai-music'
  | 'sound-effects'

export type ExecutionRoute =
  | 'fal_prepare_and_submit'
  | 'elevenlabs_tts'
  | 'elevenlabs_sts'
  | 'elevenlabs_transcribe'
  | 'elevenlabs_voice_isolation'
  | 'elevenlabs_music_isolation'
  | 'elevenlabs_ai_music'
  | 'elevenlabs_sound_effects'
  | 'pipeline_change_voice'
  | 'pipeline_transcribe_video'
  | 'openai_chat'
  | 'openai_transcription'
  | 'anthropic_messages'
  | 'gemini_generate_content'
  | 'gemini_live_translate'

export type PipelineStep =
  | { kind: 'extract-audio' }
  | { kind: 'elevenlabs'; operation: ElevenLabsOperation; modelId: string }
  | { kind: 'mux' }

export type ElevenLabsRequest = {
  modelId: string
  payload: Record<string, unknown>
}

type FalWebhookProvider = {
  providerKind: 'fal-webhook'
  executionRoute: 'fal_prepare_and_submit'
}

type ElevenLabsProvider<TGenerationInput extends z.ZodTypeAny> = {
  providerKind: 'elevenlabs'
  executionRoute:
    | 'elevenlabs_tts'
    | 'elevenlabs_sts'
    | 'elevenlabs_transcribe'
    | 'elevenlabs_voice_isolation'
    | 'elevenlabs_music_isolation'
    | 'elevenlabs_ai_music'
    | 'elevenlabs_sound_effects'
  elevenLabsOperation: ElevenLabsOperation
  buildElevenLabsRequest: (
    input: z.infer<TGenerationInput>,
  ) => ElevenLabsRequest
}

type PipelineProvider = {
  providerKind: 'pipeline'
  executionRoute: 'pipeline_change_voice' | 'pipeline_transcribe_video'
  steps: readonly PipelineStep[]
}

type OpenAiProvider = {
  providerKind: 'openai'
  executionRoute: 'openai_chat' | 'openai_transcription'
}

type AnthropicProvider = {
  providerKind: 'anthropic'
  executionRoute: 'anthropic_messages'
}

type GeminiProvider = {
  providerKind: 'gemini'
  executionRoute: 'gemini_generate_content' | 'gemini_live_translate'
}

export type GenerationFeatureConfig<
  TGenerationInput extends z.ZodTypeAny = z.ZodTypeAny,
  TFeatureId extends string = string,
> =
  | (GenerationFeatureFields<TGenerationInput, TFeatureId> & FalWebhookProvider)
  | (GenerationFeatureFields<TGenerationInput, TFeatureId> &
      ElevenLabsProvider<TGenerationInput>)
  | (GenerationFeatureFields<TGenerationInput, TFeatureId> & PipelineProvider)
  | (GenerationFeatureFields<TGenerationInput, TFeatureId> & OpenAiProvider)
  | (GenerationFeatureFields<TGenerationInput, TFeatureId> & AnthropicProvider)
  | (GenerationFeatureFields<TGenerationInput, TFeatureId> & GeminiProvider)

/** A single price scenario for display in the price breakdown. */
export interface PriceScenario {
  /** Translation key for the scenario description. */
  labelKey: string
  /** Optional params for interpolation in the translation. */
  labelParams?: Record<string, string | number>
  /**
   * Price in USD. By default this is the total job cost; the UI converts with
   * `creditsFromUsd`. When `priceIsPerSecondUsd` is true, this is USD per
   * billable second (same conversion → credits per second).
   */
  price: number
  /** When true, `price` is USD per second for display as credits/sec. */
  priceIsPerSecondUsd?: boolean
  /**
   * When true, the settings panel shows only the translated label (no ": N credits"
   * suffix from `price`). Use for rules stated entirely in copy (e.g. transcription).
   */
  omitCreditsSuffix?: boolean
  /**
   * Optional explicit credits display override. When present, UI should render this
   * value directly instead of converting `price` via creditsFromUsd.
   */
  displayCredits?: number
}

/**
 * Optional user-facing limitation lines for the node settings panel.
 * Only features that need to explain output-impacting behavior should implement
 * `getModelLimitationItems` (e.g. automatic splitting with visible seams).
 */
export interface ModelLimitationItem {
  /** Translation key under workflow messages (e.g. app.workflow). */
  labelKey: string
  /** Optional params for interpolation in the translation. */
  labelParams?: Record<string, string | number>
}
