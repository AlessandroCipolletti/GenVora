import type {
  ProviderPayloadAdaptContext,
  ProviderPayloadAdaptResult,
  ProviderPayloadAdapter,
} from './types.js'

export class PassthroughProviderPayloadAdapter implements ProviderPayloadAdapter {
  readonly id = 'passthrough'

  canHandle(_context: ProviderPayloadAdaptContext): boolean {
    return true
  }

  adapt(context: ProviderPayloadAdaptContext): ProviderPayloadAdaptResult {
    return {
      payload: context.payload,
      meta: { strategy: 'passthrough' },
    }
  }
}
