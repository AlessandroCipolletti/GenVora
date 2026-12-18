import { GENVORA_JOB } from '../queue/jobs.js'
import { featuresFor } from '../providers/feature-groups.js'
import type { ProviderJobContext, ProviderModule } from '../providers/module.js'
import { runPrepJob } from '../runtime/prep/handlers.js'
import type { ResolvedGenVoraConfig } from '../server/config.js'
import { PACKAGE_VERSION } from '../version.js'

export { PACKAGE_VERSION }

/**
 * Fal provider. Does not import ElevenLabs or OpenAI.
 * Pass this to `createGenVora({ providers: [falProvider] })`.
 */
export const falProvider: ProviderModule = {
  id: 'fal',
  features: featuresFor('fal-webhook'),
  registerJobs(ctx) {
    ctx.bindFal(() => openFalClient(ctx.config, ctx.log))
    ctx.handlers.set(GENVORA_JOB.falSubmit, async (job) => {
      await ctx.processSubject(job.data.subjectId, {
        chunk: job.data.chunk,
        prepared: job.data.prepared,
        videoMediaId: job.data.videoMediaId,
        audioMediaId: job.data.audioMediaId,
      })
    })
    for (const name of [
      GENVORA_JOB.prepFitVideo,
      GENVORA_JOB.prepSplitVideo,
      GENVORA_JOB.prepNormalize,
      GENVORA_JOB.prepChunk,
      GENVORA_JOB.prepConcatVideo,
    ]) {
      ctx.handlers.set(name, (job) =>
        runPrepJob(
          {
            ports: ctx.ports,
            openStorage: ctx.openStorage,
            enqueue: ctx.enqueue,
            log: ctx.log,
          },
          job,
        ),
      )
    }
  },
}

async function openFalClient(config: ResolvedGenVoraConfig, log: ProviderJobContext['log']) {
  const mod = await import('../providers/fal/fal.service.js')
  return mod.createFalClient({
    apiKey: config.fal.apiKey,
    mockMode: config.fal.mockMode,
    log,
  })
}
