export type FalQueueAcceptedResponse = {
  request_id?: string
  status_url?: string
  response_url?: string
}

/**
 * Fal accepts jobs on full model paths (e.g. fal-ai/moondream2/visual-query) but
 * status/result polling must use the URLs returned by the queue submit response.
 * When those are missing, fall back to a shortened base path for sub-endpoint models.
 */
export function resolveFalQueuePollUrls(
  modelId: string,
  requestId: string,
  accepted: Pick<FalQueueAcceptedResponse, 'status_url' | 'response_url'>,
): { statusUrl: string; resultUrl: string } {
  const statusFromSubmit = accepted.status_url?.trim()
  const resultFromSubmit = accepted.response_url?.trim()
  const pollBasePath = resolveFalQueuePollBasePath(modelId)

  return {
    statusUrl:
      statusFromSubmit ??
      `https://queue.fal.run/${pollBasePath}/requests/${requestId}/status`,
    resultUrl:
      resultFromSubmit ??
      `https://queue.fal.run/${pollBasePath}/requests/${requestId}`,
  }
}

export function resolveFalQueuePollBasePath(modelId: string): string {
  const trimmed = modelId.trim().replace(/^\/+|\/+$/g, '')
  if (!trimmed) {
    return modelId
  }

  const segments = trimmed.split('/').filter(Boolean)
  if (segments.length <= 2) {
    return trimmed
  }

  const lastSegment = segments[segments.length - 1] ?? ''
  // Sub-endpoints such as visual-query poll on owner/model, not the full path.
  if (lastSegment.includes('-')) {
    return segments.slice(0, -1).join('/')
  }

  return trimmed
}
