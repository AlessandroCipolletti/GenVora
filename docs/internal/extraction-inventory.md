# Extraction inventory

This is the step 01 map for later ports. It does not copy TypeScript.

Counts below are registry keys in `GENERATION_FEATURES` only. Each key is listed once. Surfaces that are not registry keys are in the source-file tables.

- registry-move: 100
- registry-stay: 13
- registry-move-later: 0
- registry-native: 25

## How a feature is classified

Open `libs/shared/src/generation/registry.ts` and `processGenerationSubmission` in `apps/backend/src/generation/generation.service.ts`.

Move when the runtime calls Fal (`submitWithWebhook` or a Fal model id) or ElevenLabs (`ELEVENLABS_API_KEY` or `api.elevenlabs.io/v1`).

Stay when the runtime is local FFmpeg, a local text tool, a direct Gemini, Anthropic, or OpenAI call that is not registered here, Remotion, or Twelve Labs / Video Intelligence. A registered OpenAI chat, summary, translate, or caption model is move with provider `openai`. A registered Anthropic chat model is move with provider `anthropic`. A registered Gemini multimodal or Live translate model is move with provider `gemini`. `gemini-omni-flash` stays a Fal feature.

Default is move. A host FFmpeg step that feeds Fal or ElevenLabs is a pipeline step on the move row, not a reason to defer the feature. Step 08 ports the transcribe-video pipeline (extract audio, then ElevenLabs Scribe). Step 09 ports extract-actor frame prep before Fal, plus provider-fit, video split, image-to-lip-sync chunking, and HeyGen lip-sync duration match. This inventory has no move-later registry keys.

`native` rows are Fal or ElevenLabs models added in this repository after the port. They are not keys in the host `GENERATION_FEATURES` map. Their source path is a file under `packages/genvora/`.

`executionRoute` is the first branch in `processGenerationSubmission`:

- `fal-fall-through` reaches `falService.submitWithWebhook`.
- `named-job:<name>` is the job that branch names or enqueues.
- `sync-reject` and `outside-submission` are stay-only. Text split never queues. Audio concatenation is queued on the launch path and does not enter submission.

`prep` is `none`, `split`, `fit`, `chunk`, `split+fit`, or `normalize`. `fit` is provider-fit (`video-provider-fit:compress-and-requeue`: max bytes, max longest side, or `requireProviderFitVideoReencode`). `normalize` is only lip-sync duration match (`lip-sync:normalize-media`). It is not provider-fit. Image features that omit `outputAssetType` produce an image (`outputAssetType ?? 'image'`).

Split and image-to-lip-sync chunks keep one asset id. The Fal webhook stores each chunk URL and does not ingest that chunk. When every chunk URL is present it enqueues `video-split:concatenate-and-process`. That job concatenates, then the host ingests the single result.

`test` is a source test that imports the feature module, when one exists.

## Registry features

| featureId | disposition | provider | output | prep | executionRoute | source | test | note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `nano-banana-pro` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/nano-banana-pro.ts` | `libs/shared/src/generation/formatWorkflowPriceScenarioEn.test.ts` | The cited test formats a host price line and stays with that formatter. No feature-module test exists. |
| `nano-banana-2` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/nano-banana-2.ts` | - | - |
| `nano-banana-2-lite` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/nano-banana-2-lite.ts` | - | - |
| `nano-banana-3` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/nano-banana-3.ts` | `libs/shared/src/generation/features/nano-banana-3.test.ts` | Fal text-to-image and edit (`google/nano-banana-3`, `google/nano-banana-3/edit`). No provider-fit, split, or chunk. |
| `grok-imagine-image` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/grok-imagine-image.ts` | `libs/shared/src/generation/features/grok-imagine-image.test.ts` | - |
| `gpt-image-2` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/gpt-image-2.ts` | - | Image model on Fal. Not an LLM node. |
| `seedream-4-5` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/seedream-4-5.ts` | - | - |
| `seedream-5-lite` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/seedream-5-lite.ts` | - | - |
| `seedream-5-pro` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/seedream-5-pro.ts` | - | - |
| `seedream-5-5` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/seedream-5-5.ts` | `libs/shared/src/generation/features/seedream-5-5.test.ts` | - |
| `minimax-h3-image` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/minimax-h3-image.ts` | `libs/shared/src/generation/features/minimax-h3-image.test.ts` | - |
| `kling-image-o3` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/kling-image-o3.ts` | - | - |
| `recraft-v41-pro` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/recraft-v41-pro.ts` | - | - |
| `flux-2-pro` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/flux-2-pro.ts` | - | - |
| `ideogram-v3` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/ideogram-v3.ts` | - | - |
| `qwen-image-2` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/qwen-image-2.ts` | - | - |
| `veo-3-1` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/veo-3-1.ts` | - | - |
| `kling-2-6` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/kling-2-6.ts` | - | - |
| `kling-3-0` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/kling-3-0.ts` | - | - |
| `kling-3-turbo` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/kling-3-turbo.ts` | - | - |
| `minimax-h3-max` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/minimax-h3-max.ts` | `libs/shared/src/generation/features/fal-model-batch.test.ts` | - |
| `minimax-h3` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/minimax-h3.ts` | `libs/shared/src/generation/features/fal-model-batch.test.ts` | - |
| `minimax-h3-max-turbo` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/minimax-h3-max-turbo.ts` | `libs/shared/src/generation/features/fal-model-batch.test.ts` | - |
| `kling-3-0-4k` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/kling-3-0-4k.ts` | `libs/shared/src/generation/features/fal-model-batch.test.ts` | - |
| `kling-4-0` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/kling-4-0.ts` | `libs/shared/src/generation/features/kling-4-0-pricing.test.ts` | - |
| `kling-4-0-flash` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/kling-4-0-flash.ts` | `libs/shared/src/generation/features/kling-4-0-flash.test.ts` | - |
| `kling-4-0-video-edit` | move | fal | video | fit | fal-fall-through | `libs/shared/src/generation/features/kling-4-0-video-edit.ts` | `libs/shared/src/generation/features/kling-4-0-pricing.test.ts` | Provider-fit when the source video exceeds byte or longest-side limits. |
| `kling-4-0-reference-to-video` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/kling-4-0.ts` | `libs/shared/src/generation/features/kling-4-0-reference-media.test.ts` | Same feature module as kling-4-0. Reference clips are validated, not split or fit. |
| `kling-4-5` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/kling-4-5.ts` | `packages/genvora/src/registry/features/kling-4-5.test.ts` | Authored in GenVora. Endpoints kling/v4.5-preview/text-to-video and image-to-video. 480p is draft mode. |
| `kling-4-5-draft` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/kling-4-5-draft.ts` | `packages/genvora/src/registry/features/kling-4-5.test.ts` | Finishes a 480p draft at 1080p via kling/v4.5-preview/draft-to-video within 14 days. |
| `pixverse-v7` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/pixverse-v7.ts` | `packages/genvora/src/registry/features/pixverse-v7.test.ts` | Authored in GenVora. Endpoints pixverse/v7/text-to-video, image-to-video, and reference-to-video. |
| `pixverse-vibemv` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/pixverse-vibemv.ts` | `packages/genvora/src/registry/features/pixverse-vibemv.test.ts` | Authored in GenVora. Endpoint pixverse/music-video/vibemv. Audio is 10 seconds to 6 minutes and billed in whole seconds. |
| `ltx-2-5-audio-to-video` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/ltx-2-5-audio-to-video.ts` | `packages/genvora/src/registry/features/ltx-2-5-audio-to-video.test.ts` | Authored in GenVora. Fal Pro and Fast audio-to-video (`lightricks/ltx-2.5/audio-to-video/pro`, `lightricks/ltx-2.5/audio-to-video/fast`). Audio is 2 to 20 seconds, and Pro stops at 10. |
| `mirelo-sfx-2-0` | native | fal | audio | none | fal-fall-through | `packages/genvora/src/registry/features/mirelo-sfx-2-0.ts` | `packages/genvora/src/registry/features/mirelo-sfx-2-0.test.ts` | Authored in GenVora. Fal text-to-audio, video-to-audio, and video-to-video (`mirelo-ai/sfx2.0/text-to-audio`, `mirelo-ai/sfx2.0/video-to-audio`, `mirelo-ai/sfx2.0/video-to-video`). |
| `birefnet-v2` | native | fal | image | none | fal-fall-through | `packages/genvora/src/registry/features/birefnet-v2.ts` | `packages/genvora/src/registry/features/birefnet-v2.test.ts` | Authored in GenVora. Fal image and video background removal (`fal-ai/birefnet/v2`, `fal-ai/birefnet/v2/video`). |
| `elevenlabs-music-2-5` | native | fal | audio | none | fal-fall-through | `packages/genvora/src/registry/features/elevenlabs-music-2-5.ts` | `packages/genvora/src/registry/features/elevenlabs-music-2-5.test.ts` | Authored in GenVora. Fal ElevenLabs Music v2.5 (`elevenlabs/music/v2.5`). Prompt or composition plan. Billed per output minute, rounded up. |
| `happy-wan-prime` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/happy-wan-prime.ts` | `packages/genvora/src/registry/features/happy-wan-prime.test.ts` | Authored in GenVora. Endpoints alibaba/happy-wan/prime/text-to-video, image-to-video, and reference-to-video. Quotes list price, not the temporary discount. |
| `happy-wan-prime-extend` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/happy-wan-prime-extend.ts` | `packages/genvora/src/registry/features/happy-wan-prime.test.ts` | Prime extend returns the new segment only and reaches 4K and 4K HDR. Source video is billed with the output. |
| `happy-wan-prime-edit` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/happy-wan-prime-edit.ts` | `packages/genvora/src/registry/features/happy-wan-prime.test.ts` | Prime edit follows the source length. Source and extra reference video are billed with the output. |
| `happy-wan` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/happy-wan.ts` | `packages/genvora/src/registry/features/happy-wan.test.ts` | Authored in GenVora. Endpoints alibaba/happy-wan/text-to-video, image-to-video, and reference-to-video. Up to 1080p. Reference video is billed at the output rate. |
| `happy-wan-edit` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/happy-wan-edit.ts` | `packages/genvora/src/registry/features/happy-wan.test.ts` | Non-Prime edit follows the source length. Output, source, and extra reference video share one per-second rate. |
| `flux-3-1-video` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/flux-3-1-video.ts` | `packages/genvora/src/registry/features/flux-3-1-video.test.ts` | Authored in GenVora. Quality and fast text, image, and reference-to-video. Quotes list price, not the temporary discount. |
| `flux-3-max` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/flux-3-max.ts` | `packages/genvora/src/registry/features/flux-3-max.test.ts` | Authored in GenVora. Text, start-and-end frame, and up to 10 keyframes. Duration 5 to 20 seconds. Quotes the shared per-second rate. |
| `flux-3-1-image` | native | fal | image | none | fal-fall-through | `packages/genvora/src/registry/features/flux-3-1-image.ts` | `packages/genvora/src/registry/features/flux-3-1-image.test.ts` | Authored in GenVora. Quality and fast text-to-image and edit, with layout boxes and up to 10 references. |
| `nano-banana-2-1` | native | fal | image | none | fal-fall-through | `packages/genvora/src/registry/features/nano-banana-2-1.ts` | `packages/genvora/src/registry/features/nano-banana-2-1.test.ts` | Authored in GenVora. Fal text-to-image and edit (`google/nano-banana-2.1`, `google/nano-banana-2.1/edit`). Edit takes up to 14 images, plus a video or PDF of at most 15 MB. |
| `flux-schnell` | native | fal | image | none | fal-fall-through | `packages/genvora/src/registry/features/flux-schnell.ts` | `packages/genvora/src/registry/features/flux-schnell.test.ts` | Authored in GenVora. Fal text-to-image and Redux (`fal-ai/flux/schnell`, `fal-ai/flux/schnell/redux`). Aliases `fal-ai/flux-1/schnell` and `fal-ai/flux-1/schnell/redux` share those schemas. |
| `gpt-image-2-5-flare` | native | fal | image | none | fal-fall-through | `packages/genvora/src/registry/features/gpt-image-2-5-flare.ts` | `packages/genvora/src/registry/features/gpt-image-2-5-flare.test.ts` | Authored in GenVora. Fal text-to-image and edit (`openai/gpt-image-2.5/flare/text-to-image`, `openai/gpt-image-2.5/flare/edit`). Edit takes up to 16 images and an optional mask. |
| `gpt-image-2-6` | native | fal | image | none | fal-fall-through | `packages/genvora/src/registry/features/gpt-image-2-6.ts` | `packages/genvora/src/registry/features/gpt-image-2-6.test.ts` | Authored in GenVora. Fal Flare and Sunburst text-to-image and edit. Edit takes up to 16 images and an optional mask or markup image. |
| `ideogram-4-6` | native | fal | image | none | fal-fall-through | `packages/genvora/src/registry/features/ideogram-4-6.ts` | `packages/genvora/src/registry/features/ideogram-4-6.test.ts` | Authored in GenVora. Fal text-to-image, edit, and layerize (`ideogram/v4.6`, `ideogram/v4.6/edit`, `ideogram/v4.6/layerize`). Edit takes a source image, up to 4 references or 3 with a mask. |
| `muse-image-2` | native | fal | image | none | fal-fall-through | `packages/genvora/src/registry/features/muse-image-2.ts` | `packages/genvora/src/registry/features/muse-image-2.test.ts` | Authored in GenVora. Generate or edit with up to 10 reference images and exact output sizes. Each generated image is $0.01. |
| `recast-pro` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/recast-pro.ts` | `packages/genvora/src/registry/features/recast.test.ts` | Authored in GenVora. Replaces one or two people from up to 10 photos. Source video is 5 to 45 seconds. |
| `h3-max-recast` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/h3-max-recast.ts` | `packages/genvora/src/registry/features/recast.test.ts` | Authored in GenVora. Replaces people from up to 4 photos. Bills output seconds plus input-video tokens. |
| `grok-imagine-video-1-5` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/grok-imagine-video-1-5.ts` | `libs/shared/src/generation/features/grok-imagine-video-1-5.test.ts` | - |
| `seedance-1-5` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/seedance-1-5.ts` | `libs/shared/src/generation/features/fal-model-batch.test.ts` | - |
| `reve-2-1` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/reve-2-1.ts` | `libs/shared/src/generation/features/fal-model-batch.test.ts` | - |
| `sora-2` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/sora-2.ts` | - | - |
| `sora-2-pro` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/sora-2-pro.ts` | - | - |
| `grok-video` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/grok-video.ts` | - | - |
| `gemini-omni-flash` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/gemini-omni-flash.ts` | `libs/shared/src/generation/features/gemini-omni-flash.test.ts` | Fal model ids, not a direct Gemini call. |
| `seedance-2-0` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/seedance-2-0.ts` | `libs/shared/src/generation/features/seedance-2-0.test.ts` | - |
| `seedance-2-0-mini` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/seedance-2-0-mini.ts` | `libs/shared/src/generation/features/seedance-2-0-mini.test.ts` | - |
| `seedance-2-5` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/seedance-2-5.ts` | `libs/shared/src/generation/features/seedance-2-5.test.ts` | - |
| `seedance-2-5-flash` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/seedance-2-5-flash.ts` | `libs/shared/src/generation/features/seedance-2-5-flash.test.ts` | - |
| `seedance-2-6` | native | fal | video | none | fal-fall-through | `packages/genvora/src/registry/features/seedance-2-6.ts` | `packages/genvora/src/registry/features/seedance-2-6.test.ts` | Authored in GenVora. Endpoints bytedance/seedance-2.6/text-to-video, image-to-video, and reference-to-video. Quotes Fal token rates. A reference video bills input plus output seconds at the lower token rate. |
| `muse-video-2` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/muse-video-2.ts` | `libs/shared/src/generation/features/muse-video-2.test.ts` | Fal text, image, reference, and video routes. Reference clip length is validated, not split or fit. |
| `muse-video-2-extend` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/muse-video-2-extend.ts` | `libs/shared/src/generation/features/muse-video-2-extend.test.ts` | Fal continue-video. Source clip must be at least 4 seconds. The provider uses at most the last 30 seconds and bills that source time. Output is the new clip only. Not split or fit. |
| `happy-horse` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/happy-horse.ts` | `libs/shared/src/generation/features/happy-horse.test.ts` | - |
| `happy-wan-extend` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/happy-wan-extend.ts` | `libs/shared/src/generation/features/happy-wan-extend.test.ts` | Fal extend-video. Output is the new segment only. Source plus reference clips are capped at 45 seconds. That cap is validation, not split or fit. |
| `wan-3-0` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/wan-3-0.ts` | `libs/shared/src/generation/features/wan-3-0.test.ts` | - |
| `wan-3-0-prime` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/wan-3-0-prime.ts` | `libs/shared/src/generation/features/wan-3-0.test.ts` | - |
| `motion-control` | move | fal | video | split | fal-fall-through | `libs/shared/src/generation/features/motion-control.ts` | - | maxDurationSecondsHandledBySplitting on the driving video. |
| `kling-motion-v3-pro` | move | fal | video | split | fal-fall-through | `libs/shared/src/generation/features/kling-motion-v3-pro.ts` | - | maxDurationSecondsHandledBySplitting on the driving video. |
| `kling-motion-v3` | move | fal | video | split | fal-fall-through | `libs/shared/src/generation/features/kling-motion-v3.ts` | - | maxDurationSecondsHandledBySplitting on the driving video. |
| `kling-motion-v2-6-pro` | move | fal | video | split | fal-fall-through | `libs/shared/src/generation/features/kling-motion-v2-6-pro.ts` | - | maxDurationSecondsHandledBySplitting on the driving video. |
| `kling-motion-v2-6` | move | fal | video | split | fal-fall-through | `libs/shared/src/generation/features/kling-motion-v2-6.ts` | - | maxDurationSecondsHandledBySplitting on the driving video. |
| `translate-video` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/video-translate.ts` | - | HeyGen translate models are Fal model ids submitted with the webhook. |
| `lip-sync` | move | fal | video | normalize | fal-fall-through | `libs/shared/src/generation/features/heygen-lipsync.ts` | `libs/shared/src/generation/resolveInputRestrictions.test.ts` | HeyGen duration match via lip-sync:normalize-media when video and audio differ by more than about one second. Sync 3 and Veed skip it. This is not provider-fit. |
| `image-to-lip-sync` | move | fal | video | chunk | fal-fall-through | `libs/shared/src/generation/features/image-to-lip-sync.ts` | `libs/shared/src/generation/resolveInputRestrictions.test.ts` | Long audio uses image-to-lipsync:prepare-chunks, which calls splitImageToLipSyncAudioAndSubmit. That submits one Fal job per audio chunk on the same asset. The webhook does not ingest a chunk. video-split:concatenate-and-process joins them, then the host ingests once. |
| `remove-video-background` | move | fal | video | split+fit | fal-fall-through | `libs/shared/src/generation/features/remove-video-background.ts` | `libs/shared/src/generation/features/remove-video-background.test.ts` | Bria matting splits over the duration cap and re-encodes for provider-fit. |
| `blur-video-background` | move | fal | video | split+fit | fal-fall-through | `libs/shared/src/generation/features/blur-video-background.ts` | `libs/shared/src/generation/features/blur-video-background.test.ts` | Same Bria matting split and provider-fit as remove-video-background. |
| `remove-background` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/rembg.ts` | - | fal-ai/imageutils/rembg. |
| `gemini-4-argon` | move | gemini | text | none | named-job:gemini:multimodal-generate | `libs/shared/src/generation/features/gemini-4-argon.ts` | `libs/shared/src/generation/gemini-3-1-pro-multimodal.test.ts` | Direct Gemini. GenVora enqueues `genvora.gemini.generate`. Text quote is 20 credits. A video uses the $0.35 quote. Argon sets a 65,536 output cap and medium thinking. |
| `gemini-3-1-pro-multimodal` | move | gemini | text | none | named-job:gemini:multimodal-generate | `libs/shared/src/generation/features/gemini-3-1-pro-multimodal.ts` | `libs/shared/src/generation/gemini-3-1-pro-multimodal.test.ts` | Direct Gemini. GenVora enqueues `genvora.gemini.generate`. Text quote is 30 credits, or 50 when a video is attached. Model id is `gemini-3.1-pro-preview`. |
| `gpt-6-astra` | move | openai | text | none | named-job:openai-llm-generate | `libs/shared/src/generation/features/gpt-6-astra.ts` | `libs/shared/src/generation/openai-llm-features.test.ts` | Direct OpenAI chat. GenVora enqueues `genvora.openai.chat`. Flagship quote is 50 credits, doubled when reasoning is on. |
| `gpt-6-1-sol` | move | openai | text | none | named-job:openai-llm-generate | `libs/shared/src/generation/features/gpt-6-1-sol.ts` | `libs/shared/src/generation/openai-llm-features.test.ts` | Direct OpenAI chat. GenVora enqueues `genvora.openai.chat`. Flagship quote is 10 credits, doubled when reasoning is on. |
| `gpt-6-luna` | move | openai | text | none | named-job:openai-llm-generate | `libs/shared/src/generation/features/gpt-6-luna.ts` | `libs/shared/src/generation/openai-llm-features.test.ts` | Direct OpenAI chat. GenVora enqueues `genvora.openai.chat`. Balanced quote is 1 credit, doubled when reasoning is on. |
| `gpt-5-5` | move | openai | text | none | named-job:openai-llm-generate | `libs/shared/src/generation/features/gpt-5-5.ts` | `libs/shared/src/generation/openai-llm-features.test.ts` | Direct OpenAI chat. GenVora enqueues `genvora.openai.chat`. Quote is 30 credits, doubled when reasoning is on. |
| `gpt-5-4-mini` | move | openai | text | none | named-job:openai-llm-generate | `libs/shared/src/generation/features/gpt-5-4-mini.ts` | `libs/shared/src/generation/openai-llm-features.test.ts` | Direct OpenAI chat. GenVora enqueues `genvora.openai.chat`. Quote is 10 credits, doubled when reasoning is on. |
| `gpt-5-6-sol` | move | openai | text | none | named-job:openai-llm-generate | `libs/shared/src/generation/features/gpt-5-6-sol.ts` | `libs/shared/src/generation/openai-llm-features.test.ts` | Direct OpenAI chat. GenVora enqueues `genvora.openai.chat`. Flagship quote is 20 credits, doubled when reasoning is on. |
| `gpt-5-6-terra` | move | openai | text | none | named-job:openai-llm-generate | `libs/shared/src/generation/features/gpt-5-6-terra.ts` | `libs/shared/src/generation/openai-llm-features.test.ts` | Direct OpenAI chat. GenVora enqueues `genvora.openai.chat`. Balanced quote is 26 credits, doubled when reasoning is on. |
| `gpt-5-6-luna` | move | openai | text | none | named-job:openai-llm-generate | `libs/shared/src/generation/features/gpt-5-6-luna.ts` | `libs/shared/src/generation/openai-llm-features.test.ts` | Direct OpenAI chat. GenVora enqueues `genvora.openai.chat`. Balanced quote is 3 credits, doubled when reasoning is on. |
| `claude-fable-5-1` | move | anthropic | text | none | named-job:anthropic-llm-generate | `libs/shared/src/generation/features/claude-fable-5-1.ts` | `libs/shared/src/generation/anthropic-llm-features.test.ts` | Direct Anthropic chat. GenVora enqueues `genvora.anthropic.messages`. Quote is 50 credits, doubled when reasoning is on. |
| `claude-opus-5-5` | move | anthropic | text | none | named-job:anthropic-llm-generate | `libs/shared/src/generation/features/claude-opus-5-5.ts` | `libs/shared/src/generation/anthropic-llm-features.test.ts` | Direct Anthropic chat. GenVora enqueues `genvora.anthropic.messages`. Quote is 20 credits, doubled when reasoning is on. |
| `claude-sonnet-5-5` | move | anthropic | text | none | named-job:anthropic-llm-generate | `libs/shared/src/generation/features/claude-sonnet-5-5.ts` | `libs/shared/src/generation/anthropic-llm-features.test.ts` | Direct Anthropic chat. GenVora enqueues `genvora.anthropic.messages`. Quote is 10 credits, doubled when reasoning is on. |
| `claude-haiku-5-5` | move | anthropic | text | none | named-job:anthropic-llm-generate | `libs/shared/src/generation/features/claude-haiku-5-5.ts` | `libs/shared/src/generation/anthropic-llm-features.test.ts` | Direct Anthropic chat. GenVora enqueues `genvora.anthropic.messages`. Quote is 1 credit, doubled when reasoning is on. |
| `claude-haiku-4-5` | move | anthropic | text | none | named-job:anthropic-llm-generate | `libs/shared/src/generation/features/claude-haiku-4-5.ts` | `libs/shared/src/generation/anthropic-llm-features.test.ts` | Direct Anthropic chat. GenVora enqueues `genvora.anthropic.messages`. Model id is `claude-haiku-4-5-20251001`. Quote is 10 credits. Reasoning does not double. Output cap is 64k tokens. |
| `claude-sonnet-4-6` | move | anthropic | text | none | named-job:anthropic-llm-generate | `libs/shared/src/generation/features/claude-sonnet-4-6.ts` | `libs/shared/src/generation/anthropic-llm-features.test.ts` | Direct Anthropic chat. GenVora enqueues `genvora.anthropic.messages`. Quote is 30 credits, doubled when reasoning is on. Output cap is 128k tokens and the context window is 1,000,000. |
| `claude-opus-4-8` | move | anthropic | text | none | named-job:anthropic-llm-generate | `libs/shared/src/generation/features/claude-opus-4-8.ts` | `libs/shared/src/generation/anthropic-llm-features.test.ts` | Direct Anthropic chat. GenVora enqueues `genvora.anthropic.messages`. Quote is 30 credits, doubled when reasoning is on. |
| `claude-fable-5` | move | anthropic | text | none | named-job:anthropic-llm-generate | `libs/shared/src/generation/features/claude-fable-5.ts` | `libs/shared/src/generation/anthropic-llm-features.test.ts` | Direct Anthropic chat. GenVora enqueues `genvora.anthropic.messages`. Quote is 50 credits, doubled when reasoning is on. |
| `text-to-speech` | move | elevenlabs | audio | none | named-job:text-to-speech:generate | `libs/shared/src/generation/features/text-to-speech.ts` | `libs/shared/src/generation/features/text-to-speech-pricing.test.ts` | Submission rejects and names text-to-speech:generate. Launch enqueues that job, which calls ElevenLabs /v1/text-to-speech. When speed is not 1, the job then enqueues audio:apply-playback-speed. Step 08 uses MediaPort applyAudioSpeed for that step. |
| `speech-to-speech` | move | elevenlabs | audio | none | named-job:speech-to-speech:generate | `libs/shared/src/generation/features/speech-to-speech.ts` | - | Submission rejects and names speech-to-speech:generate. Launch enqueues that job, which calls ElevenLabs /v1/speech-to-speech. When speed is not 1, the job then enqueues audio:apply-playback-speed. Step 08 uses MediaPort applyAudioSpeed for that step. |
| `translate-audio` | move | gemini | audio | none | named-job:gemini:translate-audio | `libs/shared/src/generation/features/translate-audio.ts` | `libs/shared/src/generation/features/translate-audio.test.ts` | Direct Gemini Live translate. GenVora enqueues `genvora.gemini.live-translate`. Credits are 12 per minute, minimum 3. Source audio is capped at 300 seconds. |
| `change-voice` | move | elevenlabs | video | none | named-job:change-voice:generate | `libs/shared/src/generation/features/change-voice.ts` | - | Submission rejects and names change-voice:generate. Pipeline: extract audio, ElevenLabs speech-to-speech, mux the result onto the video. Step 08 ports that handler. The mux is not split, fit, or chunk. |
| `text-summary` | move | openai | text | none | named-job:text-summary:generate | `libs/shared/src/generation/features/text-summary.ts` | - | Direct OpenAI. GenVora enqueues `genvora.openai.chat` with the summary preset on `gpt-5.4-mini`. Flat 10 credits. Token USD is audit on the log and does not change the debit. |
| `text-translate` | move | openai | text | none | named-job:text-translate:generate | `libs/shared/src/generation/features/text-translate.ts` | - | Direct OpenAI. GenVora enqueues `genvora.openai.chat` with the translate preset on `gpt-5.4-mini`. Target language is an input. Flat 10 credits. |
| `text-concatenation` | stay | text | text | none | named-job:text-concatenation:compose | `libs/shared/src/generation/features/text-concatenation.ts` | - | Local text tool. Submission rejects and names this job. |
| `text-split` | stay | text | text | none | sync-reject | `libs/shared/src/generation/features/text-split.ts` | `libs/shared/src/generation/textSplit.test.ts` | Local text tool. Submission rejects: text split runs synchronously in the API service. |
| `audio-concatenation` | stay | ffmpeg | audio | none | outside-submission | `libs/shared/src/generation/features/audio-concatenation.ts` | `libs/shared/src/generation/audioConcatenation.test.ts` | Local FFmpeg. Launch enqueues audio-concatenation:compose and does not enter processGenerationSubmission. |
| `video-editing-concatenation` | stay | ffmpeg | video | none | named-job:video-concatenation:compose | `libs/shared/src/generation/features/video-concatenation.ts` | `libs/shared/src/generation/videoConcatenation.test.ts` | Local FFmpeg. Submission rejects and names this job. |
| `describe-image` | move | fal | text | none | fal-fall-through | `libs/shared/src/generation/features/describe-image.ts` | `libs/shared/src/generation/features/analyze-image.test.ts` | fal-ai/moondream2/visual-query. |
| `describe-audio` | move | fal | text | none | fal-fall-through | `libs/shared/src/generation/features/describe-audio.ts` | - | fal-ai/audio-understanding. |
| `describe-video` | move | fal | text | fit | fal-fall-through | `libs/shared/src/generation/features/describe-video.ts` | `libs/shared/src/generation/features/analyze-video.test.ts` | fal-ai/video-understanding. Provider-fit on byte size and longest side. |
| `describe-scene` | move | fal | text | fit | fal-fall-through | `libs/shared/src/generation/features/describe-scene.ts` | - | fal-ai/video-understanding. Provider-fit on byte size and longest side. |
| `classify-scene` | move | fal | text | fit | fal-fall-through | `libs/shared/src/generation/features/classify-scene.ts` | - | fal-ai/video-understanding. Provider-fit on byte size and longest side. |
| `describe-video-scenes` | stay | video-intelligence | text | none | named-job:describe-video-scenes:generate | `libs/shared/src/generation/features/describe-video-scenes.ts` | `libs/shared/src/generation/features/describe-video-scenes.test.ts` | Video Intelligence, not Fal. Submission rejects and names this job. |
| `plan-video-scenes` | stay | video-intelligence | text | none | named-job:plan-video-scenes:generate | `libs/shared/src/generation/features/plan-video-scenes.ts` | - | Internal planner over Video Intelligence inputs. Submission rejects and names this job. |
| `analyze-image` | move | fal | text | none | fal-fall-through | `libs/shared/src/generation/features/analyze-image.ts` | `libs/shared/src/generation/features/analyze-image.test.ts` | fal-ai/moondream2/visual-query. |
| `analyze-video` | move | fal | text | fit | fal-fall-through | `libs/shared/src/generation/features/analyze-video.ts` | `libs/shared/src/generation/features/analyze-video.test.ts` | fal-ai/video-understanding. Provider-fit on byte size and longest side. |
| `extract-frame` | stay | ffmpeg | image | none | named-job:extract-frame:from-video | `libs/shared/src/generation/features/extract-frame.ts` | - | Local FFmpeg. Submission rejects and names this job. |
| `extract-actor` | move | fal | image | none | fal-fall-through | `libs/shared/src/generation/features/extract-actor.ts` | - | Pipeline: extract-actor:from-video grabs frames with host FFmpeg outside generation, stores tempFrameStoragePaths, then enqueues generation submit. The frame grab stays a host preprocess. The feature records framePrep host-preprocess. GenVora does not grab frames. Fal submit uses the frames the host already attached and calls fal-ai/nano-banana-2/edit. Without frames it fails closed. The frame grab is not split, fit, or chunk. |
| `replace-actor` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/replace-actor.ts` | `libs/shared/src/generation/features/replace-actor.test.ts` | fal-ai/wan/v2.2-14b/animate/replace. |
| `extract-audio` | stay | ffmpeg | audio | none | named-job:extract-audio:from-video | `libs/shared/src/generation/features/extract-audio.ts` | - | Local FFmpeg. Submission rejects and names this job. |
| `mute-video` | stay | ffmpeg | video | none | named-job:mute-video:from-video | `libs/shared/src/generation/features/mute-video.ts` | - | Local FFmpeg. Submission rejects and names this job. |
| `change-audio-speed` | stay | ffmpeg | audio | none | named-job:change-audio-speed:from-audio | `libs/shared/src/generation/features/change-audio-speed.ts` | - | Local FFmpeg. Submission rejects and names this job. |
| `change-video-speed` | stay | ffmpeg | video | none | named-job:change-video-speed:from-video | `libs/shared/src/generation/features/change-video-speed.ts` | - | Local FFmpeg. Submission rejects and names this job. |
| `cut-video` | stay | ffmpeg | video | none | named-job:cut-video:from-video | `libs/shared/src/generation/features/cut-video.ts` | - | Local FFmpeg. Submission rejects and names this job. |
| `cut-audio` | stay | ffmpeg | audio | none | named-job:cut-audio:from-audio | `libs/shared/src/generation/features/cut-audio.ts` | - | Local FFmpeg. Submission rejects and names this job. |
| `ai-video-edit` | move | fal | video | split+fit | fal-fall-through | `libs/shared/src/generation/features/ai-video-edit.ts` | `libs/shared/src/generation/features/analyze-media.test.ts` | Split is opt-in past the segment cap. Provider-fit covers bytes and longest side. |
| `kling-o3-video-edit` | move | fal | video | fit | fal-fall-through | `libs/shared/src/generation/features/kling-o3-video-edit.ts` | `libs/shared/src/generation/features/fal-model-batch.test.ts` | Provider-fit when the source video exceeds byte or longest-side limits. |
| `grok-video-edit` | move | fal | video | fit | fal-fall-through | `libs/shared/src/generation/features/grok-video-edit.ts` | - | Provider-fit when the source video exceeds the byte limit. Duration over the cap fails validation and is not split. |
| `gemini-omni-flash-edit` | move | fal | video | none | fal-fall-through | `libs/shared/src/generation/features/gemini-omni-flash-edit.ts` | `libs/shared/src/generation/features/gemini-omni-flash-edit.test.ts` | Fal edit model. Over-long input fails validation and is not split. |
| `transcribe-audio` | move | elevenlabs | text | none | named-job:elevenlabs:transcribe | `libs/shared/src/generation/features/transcribe-audio.ts` | - | Submission enqueues elevenlabs:transcribe. |
| `voice-isolation` | move | elevenlabs | audio | none | named-job:elevenlabs:voice-isolation | `libs/shared/src/generation/features/voice-isolation.ts` | - | Submission enqueues elevenlabs:voice-isolation. |
| `music-isolation` | move | elevenlabs | audio | none | named-job:elevenlabs:music-isolation | `libs/shared/src/generation/features/music-isolation.ts` | - | Submission enqueues elevenlabs:music-isolation (stem separation). |
| `ai-music` | move | elevenlabs | audio | none | named-job:elevenlabs:ai-music | `libs/shared/src/generation/features/ai-music.ts` | - | Submission enqueues elevenlabs:ai-music. |
| `sound-effects` | move | elevenlabs | audio | none | named-job:elevenlabs:sound-effects | `libs/shared/src/generation/features/sound-effects.ts` | `libs/shared/src/generation/features/sound-effects.test.ts` | Submission enqueues elevenlabs:sound-effects. |
| `transcribe-video` | move | elevenlabs | text | none | named-job:transcribe-video:extract-audio | `libs/shared/src/generation/features/transcribe-video.ts` | - | Pipeline: transcribe-video:extract-audio extracts audio with host FFmpeg, then enqueues elevenlabs:transcribe (Scribe). Step 08 ports both steps. The standalone extract-audio feature stays. This extract is not split, fit, or chunk. |
| `transcribe-captions` | move | openai | text | none | named-job:transcribe-captions:openai | `libs/shared/src/generation/features/transcribe-captions.ts` | - | Direct OpenAI. GenVora enqueues `genvora.openai.transcribe`. Flat 15 credits. Default model is `whisper-1`, overridable by `OPENAI_TRANSCRIPTION_MODEL`. |

## Source files

Feature modules for registry keys are in the table above. Registry move sources are copied in step 02 to packages/genvora/src/registry/features/ with the same file name. `kling-4-0-reference-to-video` is the same file as `kling-4-0`. When a move row's test cell is a file next to its feature module, step 02 copies that test next to the feature file. Tests outside that folder are listed in this table. Destinations are targets. They are not copied in this step.

| disposition | step | source | destination | note |
| --- | --- | --- | --- | --- |
| move | 02 | `libs/shared/src/generation/types.ts` | packages/genvora/src/registry/types.ts | Feature config types. |
| move | 02 | `libs/shared/src/generation/registry.ts` | packages/genvora/src/registry/registry.ts | Rebuild the registry with move keys only. |
| move | 02 | `libs/shared/src/generation/features/index.ts` | packages/genvora/src/registry/features/index.ts | Rebuild the barrel. Do not re-export stay features. |
| move | 02 | `libs/shared/src/generation/creditsMath.ts` | packages/genvora/src/registry/creditsMath.ts | Shared pricing math used by moved features. |
| move | 02 | `libs/shared/src/generation/resolveInputRestrictions.ts` | packages/genvora/src/registry/resolveInputRestrictions.ts | Restriction merge used before Fal submit. |
| move | 02 | `libs/shared/src/generation/resolveInputRestrictions.test.ts` | packages/genvora/src/registry/resolveInputRestrictions.test.ts | Covers lip-sync and image-to-lip-sync restriction resolution. |
| move | 02 | `libs/shared/src/generation/falImageSize.ts` | packages/genvora/src/registry/falImageSize.ts | Fal image size helper. |
| move | 02 | `libs/shared/src/generation/elevenlabsStemSeparation.ts` | packages/genvora/src/registry/elevenlabsStemSeparation.ts | Stem zip pick used by music isolation. |
| move | 02 | `libs/shared/src/generation/elevenlabsStemSeparation.test.ts` | packages/genvora/src/registry/elevenlabsStemSeparation.test.ts | Test for the stem zip pick. |
| move | 02 | `libs/shared/src/generation/imageInputAspectRatio.ts` | packages/genvora/src/registry/imageInputAspectRatio.ts | `validateImageAspectRatioPixels` is imported by kling-4-0-reference-media. Leave the display-label helper's host aspect-ratio import behind. |
| move | 02 | `libs/shared/src/generation/imageInputAspectRatio.test.ts` | packages/genvora/src/registry/imageInputAspectRatio.test.ts | Test for the aspect-ratio helper. |
| move | 02 | `libs/shared/src/generation/videoInputProviderFit.ts` | packages/genvora/src/registry/videoInputProviderFit.ts | Longest-side check. Step 02 needs it for kling-4-0-reference-media. Step 09 provider-fit calls the same helper. |
| move | 02 | `libs/shared/src/generation/reasonCodes.ts` | packages/genvora/src/registry/reasonCodes.ts | Copy provider input reason codes (video, image, and audio limits). Leave workflow-graph codes unused by the SDK. |
| move | 02 | `libs/shared/src/generation/features/fal-model-batch.test.ts` | packages/genvora/src/registry/features/fal-model-batch.test.ts | Shared feature test for several Fal models. |
| move | 02 | `libs/shared/src/generation/features/kling-motion-control-common.ts` | packages/genvora/src/registry/features/kling-motion-control-common.ts | Shared by motion-control features. |
| move | 02 | `libs/shared/src/generation/features/minimax-reference.ts` | packages/genvora/src/registry/features/minimax-reference.ts | Shared by MiniMax reference video features. |
| move | 02 | `libs/shared/src/generation/features/wan-3-0-common.ts` | packages/genvora/src/registry/features/wan-3-0-common.ts | Shared by wan-3-0 and wan-3-0-prime. |
| move | 02 | `libs/shared/src/generation/features/kling-4-0-fal-limits.ts` | packages/genvora/src/registry/features/kling-4-0-fal-limits.ts | Shared Fal limits. |
| move | 02 | `libs/shared/src/generation/features/kling-4-0-flash-limits.ts` | packages/genvora/src/registry/features/kling-4-0-flash-limits.ts | Flash reference limits. |
| move | 02 | `libs/shared/src/generation/features/kling-4-0-pricing.ts` | packages/genvora/src/registry/features/kling-4-0-pricing.ts | Shared pricing helpers. |
| move | 02 | `libs/shared/src/generation/features/kling-4-0-reference-media.ts` | packages/genvora/src/registry/features/kling-4-0-reference-media.ts | Reference-clip rules. |
| move | 02 | `libs/shared/src/generation/features/bria-video-matting-shared.ts` | packages/genvora/src/registry/features/bria-video-matting-shared.ts | Split and fit rules for both Bria video features. |
| move | 02 | `libs/shared/src/generation/features/elevenlabs-scribe-shared.ts` | packages/genvora/src/registry/features/elevenlabs-scribe-shared.ts | The host translate-audio file still imports this until that handler is retired. Leave the host copy. |
| move | 02 | `libs/shared/src/generation/features/scene-type-definitions.ts` | packages/genvora/src/registry/features/scene-type-definitions.ts | Needed by describe-scene and classify-scene. Also imported by describe-video-scenes, which stays. Leave a host copy until that import is split. |
| move | 02 | `libs/shared/src/generation/sceneTypeDefinitions.test.ts` | packages/genvora/src/registry/sceneTypeDefinitions.test.ts | Test for the scene-type helper. |
| stay | - | `libs/shared/src/generation/features/openai-llm-common.ts` | - | OpenAI LLM nodes stay. |
| stay | - | `libs/shared/src/generation/features/anthropic-llm-common.ts` | - | Host origin of the Anthropic chat limits. The registered models run on genvora/anthropic. |
| stay | - | `libs/shared/src/generation/features/anthropic-llm-models.ts` | - | Host origin of the Anthropic model rows. The registered models run on genvora/anthropic. |
| stay | - | `libs/shared/src/generation/features/media-playback-speed.ts` | - | Used by change-audio-speed and change-video-speed. |
| stay | - | `libs/shared/src/generation/features/translate-audio-languages.ts` | - | Translate-audio language list. |
| stay | - | `libs/shared/src/generation/features/text-translate-languages.ts` | - | Text-translate language list. |
| move | 06 | `apps/backend/src/generation/fal.service.ts` | packages/genvora/src/providers/fal/fal.service.ts | Fal submit and webhook client. |
| move | 06 | `apps/backend/src/generation/fal-queue-polling.ts` | packages/genvora/src/providers/fal/fal-queue-polling.ts | Queue polling used by FalService. |
| move | 06 | `apps/backend/src/generation/fal-queue-polling.test.ts` | packages/genvora/src/providers/fal/fal-queue-polling.test.ts | Polling test moves with the module. |
| move | 08 | `apps/backend/src/generation/elevenlabs-transcription.service.ts` | packages/genvora/src/providers/elevenlabs/elevenlabs-transcription.service.ts | Scribe HTTP client. |
| move | 08 | `apps/backend/src/utils/elevenlabsHttpRetry.ts` | packages/genvora/src/providers/elevenlabs/elevenlabsHttpRetry.ts | Retry helper for ElevenLabs /v1/ calls. |
| move | 08 | `apps/backend/src/utils/elevenlabsErrorClassification.ts` | packages/genvora/src/providers/elevenlabs/elevenlabsErrorClassification.ts | Error classification for ElevenLabs HTTP failures. |
| move | 08 | `apps/backend/src/jobs/handlers/elevenlabs-transcribe.handler.ts` | packages/genvora/src/runtime/jobs/elevenlabs-transcribe.ts | elevenlabs:transcribe. |
| move | 08 | `apps/backend/src/jobs/handlers/elevenlabs-voice-isolation.handler.ts` | packages/genvora/src/runtime/jobs/elevenlabs-voice-isolation.ts | elevenlabs:voice-isolation. |
| move | 08 | `apps/backend/src/jobs/handlers/elevenlabs-music-isolation.handler.ts` | packages/genvora/src/runtime/jobs/elevenlabs-music-isolation.ts | elevenlabs:music-isolation. |
| move | 08 | `apps/backend/src/jobs/handlers/elevenlabs-ai-music.handler.ts` | packages/genvora/src/runtime/jobs/elevenlabs-ai-music.ts | elevenlabs:ai-music. |
| move | 08 | `apps/backend/src/jobs/handlers/elevenlabs-sound-effects.handler.ts` | packages/genvora/src/runtime/jobs/elevenlabs-sound-effects.ts | elevenlabs:sound-effects. |
| move | 08 | `apps/backend/src/jobs/handlers/text-to-speech-generate.handler.ts` | packages/genvora/src/runtime/jobs/text-to-speech-generate.ts | text-to-speech:generate. |
| move | 08 | `apps/backend/src/jobs/schemas/text-to-speech-generate.schema.ts` | packages/genvora/src/runtime/job-schemas/text-to-speech-generate.ts | Payload contract for that job. |
| move | 08 | `apps/backend/src/jobs/handlers/speech-to-speech-generate.handler.ts` | packages/genvora/src/runtime/jobs/speech-to-speech-generate.ts | speech-to-speech:generate. |
| move | 08 | `apps/backend/src/jobs/schemas/speech-to-speech-generate.schema.ts` | packages/genvora/src/runtime/job-schemas/speech-to-speech-generate.ts | Payload contract for that job. |
| move | 08 | `apps/backend/src/jobs/handlers/change-voice-generate.handler.ts` | packages/genvora/src/runtime/jobs/change-voice-generate.ts | change-voice:generate. Pipeline: extract audio, ElevenLabs speech-to-speech, mux onto the video. |
| move | 08 | `apps/backend/src/jobs/schemas/change-voice-generate.schema.ts` | packages/genvora/src/runtime/job-schemas/change-voice-generate.ts | Payload contract for that job. |
| move | 08 | `apps/backend/src/jobs/handlers/audio-apply-playback-speed.handler.ts` | packages/genvora/src/runtime/jobs/apply-audio-speed.ts | TTS and speech-to-speech enqueue audio:apply-playback-speed when speed is not 1. Step 08 calls MediaPort applyAudioSpeed inside those jobs. change-audio-speed does not use this handler. |
| move | 08 | `apps/backend/src/jobs/schemas/audio-apply-playback-speed.schema.ts` | packages/genvora/src/runtime/job-schemas/audio-apply-playback-speed.ts | Payload contract for the speed step. |
| move | 08 | `apps/backend/src/jobs/schemas/elevenlabs-transcribe.schema.ts` | packages/genvora/src/runtime/job-schemas/elevenlabs-transcribe.ts | Payload contract for elevenlabs:transcribe. |
| move | 08 | `apps/backend/src/jobs/schemas/elevenlabs-voice-isolation.schema.ts` | packages/genvora/src/runtime/job-schemas/elevenlabs-voice-isolation.ts | Payload contract for elevenlabs:voice-isolation. |
| move | 08 | `apps/backend/src/jobs/schemas/elevenlabs-music-isolation.schema.ts` | packages/genvora/src/runtime/job-schemas/elevenlabs-music-isolation.ts | Payload contract for elevenlabs:music-isolation. |
| move | 08 | `apps/backend/src/jobs/schemas/elevenlabs-ai-music.schema.ts` | packages/genvora/src/runtime/job-schemas/elevenlabs-ai-music.ts | Payload contract for elevenlabs:ai-music. |
| move | 08 | `apps/backend/src/jobs/schemas/elevenlabs-sound-effects.schema.ts` | packages/genvora/src/runtime/job-schemas/elevenlabs-sound-effects.ts | Payload contract for elevenlabs:sound-effects. |
| move | 08 | `apps/backend/src/jobs/handlers/transcribe-video-extract-audio.handler.ts` | packages/genvora/src/runtime/jobs/transcribe-video-extract-audio.ts | Pipeline step for transcribe-video. FFmpeg extract, then enqueue elevenlabs:transcribe. The standalone extract-audio feature stays. |
| move | 08 | `apps/backend/src/jobs/schemas/transcribe-video-extract-audio.schema.ts` | packages/genvora/src/runtime/job-schemas/transcribe-video-extract-audio.ts | Payload contract for transcribe-video:extract-audio. |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/registry.service.ts` | packages/genvora/src/runtime/payload-adapters/registry.ts | Adapter registry. |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/types.ts` | packages/genvora/src/runtime/payload-adapters/types.ts | Adapter types. |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/passthrough.adapter.ts` | packages/genvora/src/runtime/payload-adapters/passthrough.adapter.ts | Default adapter. |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/seedance-2-5.adapter.ts` | packages/genvora/src/runtime/payload-adapters/seedance-2-5.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/kling-4-0.adapter.ts` | packages/genvora/src/runtime/payload-adapters/kling-4-0.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/kling-4-0-video-edit.adapter.ts` | packages/genvora/src/runtime/payload-adapters/kling-4-0-video-edit.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/kling-o3-video-edit.adapter.ts` | packages/genvora/src/runtime/payload-adapters/kling-o3-video-edit.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/seedance-1-5.adapter.ts` | packages/genvora/src/runtime/payload-adapters/seedance-1-5.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/reve-2-1.adapter.ts` | packages/genvora/src/runtime/payload-adapters/reve-2-1.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/grok-imagine-video-1-5.adapter.ts` | packages/genvora/src/runtime/payload-adapters/grok-imagine-video-1-5.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/minimax-h3-max.adapter.ts` | packages/genvora/src/runtime/payload-adapters/minimax-h3-max.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/wan-3-0.adapter.ts` | packages/genvora/src/runtime/payload-adapters/wan-3-0.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/gemini-omni-flash.adapter.ts` | packages/genvora/src/runtime/payload-adapters/gemini-omni-flash.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/seedream-5-pro.adapter.ts` | packages/genvora/src/runtime/payload-adapters/seedream-5-pro.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/seedance-2-0.adapter.ts` | packages/genvora/src/runtime/payload-adapters/seedance-2-0.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/kling-3-pro-turbo.adapter.ts` | packages/genvora/src/runtime/payload-adapters/kling-3-pro-turbo.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/happy-horse.adapter.ts` | packages/genvora/src/runtime/payload-adapters/happy-horse.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/qwen-image-2.adapter.ts` | packages/genvora/src/runtime/payload-adapters/qwen-image-2.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/ideogram-v3.adapter.ts` | packages/genvora/src/runtime/payload-adapters/ideogram-v3.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/flux-2-pro.adapter.ts` | packages/genvora/src/runtime/payload-adapters/flux-2-pro.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/recraft-v41-pro.adapter.ts` | packages/genvora/src/runtime/payload-adapters/recraft-v41-pro.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/sora-2.adapter.ts` | packages/genvora/src/runtime/payload-adapters/sora-2.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/seedream-5-lite.adapter.ts` | packages/genvora/src/runtime/payload-adapters/seedream-5-lite.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/seedream-4-5.adapter.ts` | packages/genvora/src/runtime/payload-adapters/seedream-4-5.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/kling-3-0.adapter.ts` | packages/genvora/src/runtime/payload-adapters/kling-3-0.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/kling-2-6.adapter.ts` | packages/genvora/src/runtime/payload-adapters/kling-2-6.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/grok-video.adapter.ts` | packages/genvora/src/runtime/payload-adapters/grok-video.adapter.ts | - |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/muse-video-2-extend.adapter.ts` | packages/genvora/src/runtime/payload-adapters/muse-video-2-extend.adapter.ts | Continue-video field names. |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/happy-wan-extend.adapter.ts` | packages/genvora/src/runtime/payload-adapters/happy-wan-extend.adapter.ts | Extend-video field names. |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/happy-wan-extend.adapter.test.ts` | packages/genvora/src/runtime/payload-adapters/happy-wan-extend.adapter.test.ts | Extend-video adapter test. |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/muse-video-2-extend.adapter.test.ts` | packages/genvora/src/runtime/payload-adapters/muse-video-2-extend.adapter.test.ts | Continue-video adapter test. |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/fal-model-batch.adapter.test.ts` | packages/genvora/src/runtime/payload-adapters/fal-model-batch.adapter.test.ts | Adapter batch test. |
| move | 06 | `apps/backend/src/generation/provider-payload-adapters/wan-3-0.adapter.test.ts` | packages/genvora/src/runtime/payload-adapters/wan-3-0.adapter.test.ts | Wan adapter test. |
| move | 09 | `apps/backend/src/generation/video-split-generation.service.ts` | packages/genvora/src/runtime/submit-orchestrator.ts | Split, image-to-lip-sync chunk submit, and concatenateAndProcess. Port the behavior. Do not copy the host service shell. One asset id; concatenate, then the host ingests once. |
| move | 09 | `apps/backend/src/jobs/handlers/video-split-split-and-submit.handler.ts` | packages/genvora/src/runtime/submit-orchestrator.ts | video-split:split-and-submit. |
| move | 09 | `apps/backend/src/jobs/schemas/video-split-split-and-submit.schema.ts` | packages/genvora/src/runtime/job-schemas/video-split-split-and-submit.ts | Payload contract for the split job. |
| move | 09 | `apps/backend/src/jobs/handlers/video-split-concatenate.handler.ts` | packages/genvora/src/runtime/submit-orchestrator.ts | Handler for video-split:concatenate-and-process. Joins chunk URLs on the same asset. Does not ingest each chunk. |
| move | 09 | `apps/backend/src/jobs/schemas/video-split-concatenate.schema.ts` | packages/genvora/src/runtime/job-schemas/video-split-concatenate.ts | Payload contract for the concat job. |
| move | 09 | `apps/backend/src/jobs/handlers/video-provider-fit-compress-and-requeue.handler.ts` | packages/genvora/src/runtime/submit-orchestrator.ts | video-provider-fit:compress-and-requeue. |
| move | 09 | `apps/backend/src/jobs/schemas/video-provider-fit-compress-and-requeue.schema.ts` | packages/genvora/src/runtime/job-schemas/video-provider-fit-compress-and-requeue.ts | Payload contract for provider-fit. |
| move | 09 | `apps/backend/src/jobs/handlers/lip-sync-normalize-media.handler.ts` | packages/genvora/src/runtime/submit-orchestrator.ts | lip-sync:normalize-media. Duration match, not provider-fit. |
| move | 09 | `apps/backend/src/jobs/schemas/lip-sync-normalize-media.schema.ts` | packages/genvora/src/runtime/job-schemas/lip-sync-normalize-media.ts | Payload contract for lip-sync normalize. |
| move | 09 | `apps/backend/src/jobs/handlers/image-to-lipsync-prepare-chunks.handler.ts` | packages/genvora/src/runtime/submit-orchestrator.ts | image-to-lipsync:prepare-chunks. Calls splitImageToLipSyncAudioAndSubmit. |
| move | 09 | `apps/backend/src/jobs/schemas/image-to-lipsync-prepare-chunks.schema.ts` | packages/genvora/src/runtime/job-schemas/image-to-lipsync-prepare-chunks.ts | Payload contract for lip-sync chunk prep. |
| move | 09 | `apps/backend/src/generation/convert-reference-image.ts` | packages/genvora/src/runtime/reference-images/convert-reference-image.ts | Resize reference images before Fal when the payload needs it. Worker dependency. |
| move | 09 | `apps/backend/src/generation/convert-reference-image.test.ts` | packages/genvora/src/runtime/reference-images/convert-reference-image.test.ts | Test for reference-image conversion. |
| move | 09 | `apps/backend/src/generation/local-reference-image.service.ts` | packages/genvora/src/runtime/reference-images/local-reference-image.ts | Host storage reads become MediaPort. Do not copy the Nest service shell. |
| move | 09 | `apps/backend/src/jobs/handlers/extract-actor-from-video.handler.ts` | packages/genvora/src/runtime/jobs/extract-actor-from-video.ts | Frame grab stays a host preprocess outside generation. The feature records framePrep host-preprocess. Fal submit uses tempFrameStoragePaths the host already attached. GenVora does not grab frames. |
| move | 09 | `apps/backend/src/jobs/schemas/extract-actor-from-video.schema.ts` | packages/genvora/src/runtime/job-schemas/extract-actor-from-video.ts | Payload contract for extract-actor:from-video. |
| stay | - | `apps/backend/src/generation/generation.service.ts` | - | Nest service stays in the host. Do not copy the file wholesale. |
| move | 06 | `apps/backend/src/generation/generation.service.ts` | packages/genvora/src/runtime/submit-orchestrator.ts | Fal fall-through of processGenerationSubmission: validate, prepare input, getFalModelId, buildFalPayload, resolveFalPayload, adapt, submitWithWebhook. |
| move | 09 | `apps/backend/src/generation/generation.service.ts` | packages/genvora/src/runtime/submit-orchestrator.ts | Prep branches: tryQueueProviderVideoCompression, maxDurationSecondsHandledBySplitting, tryQueueLipSyncMediaNormalization, tryQueueImageToLipSyncChunkPreparation. Step 09 also places that decision tree under packages/genvora/src/runtime/prep/. |
| move | 07 | `apps/backend/src/generation/webhook.controller.ts` | packages/genvora/src/http/fal-webhook.ts | Port Fal payload parsing only. Leave the Nest controller in the host. A chunk query stores the URL on the split state and does not ingest. When every chunk is present, enqueue video-split:concatenate-and-process. One asset id. |
| move | 04 | `apps/backend/src/generation/generation-log.service.ts` | packages/genvora/src/storage/generation-logs.ts | Port log behavior. Leave the Nest service in the host. |
| stay | - | `libs/shared/src/generation/utils.ts` | - | Workflow run planning and node readiness. Moved feature modules do not import it. |
| stay | - | `libs/shared/src/generation/generationNodeTypes.ts` | - | Workflow node-type set, including Remotion execution nodes. |
| stay | - | `libs/shared/src/generation/adminActorLibraryImageGeneration.ts` | - | Admin actor-library image helper. Not the Fal runtime. |
| stay | - | `libs/shared/src/generation/customActorPromptEnhancement.ts` | - | Admin actor prompt helper. |
| stay | - | `libs/shared/src/generation/promptVideoEditingEnrichment.ts` | - | Host prompt-video-editing enrichment. |
| stay | - | `libs/shared/src/generation/formatWorkflowPriceScenarioEn.ts` | - | Host price-line copy. The nano-banana-pro test imports it and stays here. |
| stay | - | `libs/shared/src/generation/formatWorkflowPriceScenarioEn.test.ts` | - | Host price-line test. It imports nano-banana-pro only as a fixture. |
| stay | - | `libs/shared/src/generation/nodePricingReferenceEn.ts` | - | Host LLM price reference copy. |
| stay | - | `libs/shared/src/generation/transcriptionUpToDate.ts` | - | Workflow reuse planning. |
| stay | - | `apps/backend/src/generation/remotion-render.service.ts` | - | Remotion render stays in the host. |
| stay | - | `apps/backend/src/jobs/handlers/remotion-render.handler.ts` | - | Remotion render job stays in the host. |
| stay | - | `apps/backend/src/voices/voices.service.ts` | - | ElevenLabs voice catalog stays in the host. |
| stay | - | `apps/backend/src/jobs/handlers/elevenlabs-platform-voices-sync.handler.ts` | - | Voice catalog sync stays in the host. |
| stay | - | `apps/backend/src/workspaces/elevenlabs-api-key-crypto.service.ts` | - | Workspace API-key crypto. Class name is ElevenLabsApiKeyCryptoService. |
| stay | - | `apps/backend/src/workspaces/elevenlabs-integration-crypto.module.ts` | - | ElevenLabsIntegrationCrypto module. Stays in the host. |
| stay | - | `apps/backend/src/generation/twelve-labs.service.ts` | - | Twelve Labs asset enrich stays in the host. |
| stay | - | `apps/backend/src/generation/video-intelligence.service.ts` | - | Video Intelligence client for describe-video-scenes and plan-video-scenes. |
| stay | - | `apps/backend/src/generation/gemini.service.ts` | - | Direct Gemini client. |
| stay | - | `apps/backend/src/generation/openai-llm.service.ts` | - | Direct OpenAI LLM client. |
| stay | - | `apps/backend/src/generation/anthropic-llm.service.ts` | - | Host Anthropic client. GenVora posts from genvora/anthropic. |
| stay | - | `apps/backend/src/jobs/handlers/gemini-multimodal-generate.handler.ts` | - | gemini:multimodal-generate. |
| stay | - | `apps/backend/src/jobs/handlers/gemini-translate-audio.handler.ts` | - | Host job remains until the parent calls GenVora. The registry feature runs on genvora.gemini.live-translate. |
| stay | - | `apps/backend/src/jobs/handlers/openai-llm-generate.handler.ts` | - | openai-llm-generate. |
| stay | - | `apps/backend/src/jobs/handlers/anthropic-llm-generate.handler.ts` | - | anthropic-llm-generate. |
| stay | - | `apps/backend/src/jobs/handlers/text-summary-generate.handler.ts` | - | text-summary:generate. |
| stay | - | `apps/backend/src/jobs/handlers/text-translate-generate.handler.ts` | - | text-translate:generate. |
| stay | - | `apps/backend/src/jobs/handlers/text-concatenation-compose.handler.ts` | - | text-concatenation:compose. |
| stay | - | `apps/backend/src/jobs/handlers/audio-concatenation-compose.handler.ts` | - | audio-concatenation:compose. |
| stay | - | `apps/backend/src/jobs/handlers/video-concatenation-compose.handler.ts` | - | video-concatenation:compose. |
| stay | - | `apps/backend/src/jobs/handlers/extract-frame-from-video.handler.ts` | - | extract-frame:from-video. |
| stay | - | `apps/backend/src/jobs/handlers/extract-audio-from-video.handler.ts` | - | extract-audio:from-video. |
| stay | - | `apps/backend/src/jobs/handlers/mute-video-from-video.handler.ts` | - | mute-video:from-video. |
| stay | - | `apps/backend/src/jobs/handlers/change-audio-speed-from-audio.handler.ts` | - | change-audio-speed:from-audio. |
| stay | - | `apps/backend/src/jobs/handlers/change-video-speed-from-video.handler.ts` | - | change-video-speed:from-video. |
| stay | - | `apps/backend/src/jobs/handlers/cut-video-from-video.handler.ts` | - | cut-video:from-video. |
| stay | - | `apps/backend/src/jobs/handlers/cut-audio-from-audio.handler.ts` | - | cut-audio:from-audio. |
| stay | - | `apps/backend/src/jobs/handlers/describe-video-scenes-generate.handler.ts` | - | describe-video-scenes:generate. |
| stay | - | `apps/backend/src/jobs/handlers/plan-video-scenes-generate.handler.ts` | - | plan-video-scenes:generate. |
| stay | - | `apps/backend/src/jobs/handlers/transcribe-captions-openai.handler.ts` | - | transcribe-captions:openai. |

## Do not copy

Nest decorators (`@Injectable`, `@Controller`, and module classes) stay in the host. Do not copy these types or services into the SDK:

| source | why |
| --- | --- |
| `apps/backend/src/prisma/prisma.service.ts` | PrismaService. Pass a storage port instead. |
| `apps/backend/src/asset/asset.service.ts` | AssetService. The host owns assets. |
| `apps/backend/src/billing/credits.service.ts` | CreditsService. The host owns billing. |
| `apps/backend/src/jobs/job-queue.service.ts` | JobQueueService. The host owns the queue. |
| `libs/shared/src/workflow/validWorkflow.ts` | Workflow JSON types, including ValidWorkflowJson. |
