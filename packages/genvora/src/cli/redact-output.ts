const SECRET_ENV = ['NGROK_AUTHTOKEN', 'FAL_KEY', 'ELEVENLABS_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'WEBHOOK_SECRET', 'REDIS_URL', 'GENVORA_DATABASE_URL'] as const

/** Values that must never appear in CLI or doctor output. */
export function secretNeedles(env: NodeJS.ProcessEnv): string[] {
  const needles: string[] = []
  for (const key of SECRET_ENV) {
    const value = env[key]
    if (typeof value === 'string' && value.trim().length >= 4) needles.push(value.trim())
  }
  const databaseUrl = env.GENVORA_DATABASE_URL
  if (typeof databaseUrl === 'string') {
    const match = /\/\/(?:[^:/?#]+):([^@/?#]+)@/.exec(databaseUrl)
    const password = match?.[1]
    if (password && password.length >= 3) {
      try {
        needles.push(decodeURIComponent(password))
      } catch {
        needles.push(password)
      }
    }
  }
  return needles
}

/** Replaces known secrets with a fixed marker. Does not print the needle. */
export function scrubSecrets(text: string, env: NodeJS.ProcessEnv): string {
  let out = text
  for (const needle of secretNeedles(env)) {
    if (needle.length < 3) continue
    out = out.split(needle).join('[redacted]')
  }
  return out
}
