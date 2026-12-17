/** Submission logs. Payload values and webhook tokens are redacted before they reach this function. */
export function logSubmissionEvent(event: string, fields: Record<string, string>): void {
  console.info(JSON.stringify({ event, ...fields }))
}
