import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')

function staticGraph(entry: string): string[] {
  const seen = new Set<string>()
  const walk = (file: string) => {
    if (seen.has(file)) return
    seen.add(file)
    let source = ''
    try {
      source = readFileSync(file, 'utf8')
    } catch {
      return
    }
    for (const match of source.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
      const spec = match[1]
      if (!spec) continue
      const resolved = path.resolve(path.dirname(file), spec)
      walk(resolved.endsWith('.js') ? resolved : `${resolved}.js`)
    }
  }
  walk(path.join(dist, entry))
  return [...seen]
}

function includesProvider(files: readonly string[], provider: 'fal' | 'elevenlabs' | 'openai' | 'anthropic' | 'gemini'): boolean {
  return files.some((file) => file.includes(`${path.sep}providers${path.sep}${provider}${path.sep}`) || file.endsWith(`${path.sep}${provider}${path.sep}index.js`))
}

test('server and each provider entry do not import a sibling provider', () => {
  const server = staticGraph('server/index.js')
  assert.equal(includesProvider(server, 'fal'), false)
  assert.equal(includesProvider(server, 'elevenlabs'), false)
  assert.equal(includesProvider(server, 'openai'), false)
  assert.equal(includesProvider(server, 'anthropic'), false)
  assert.equal(includesProvider(server, 'gemini'), false)
  assert.equal(server.some((file) => file.includes(`${path.sep}registry${path.sep}registry.js`)), false)

  const fal = staticGraph('fal/index.js')
  assert.equal(includesProvider(fal, 'elevenlabs'), false)
  assert.equal(includesProvider(fal, 'openai'), false)
  assert.equal(includesProvider(fal, 'anthropic'), false)
  assert.equal(includesProvider(fal, 'gemini'), false)

  const eleven = staticGraph('elevenlabs/index.js')
  assert.equal(includesProvider(eleven, 'fal'), false)
  assert.equal(includesProvider(eleven, 'openai'), false)
  assert.equal(includesProvider(eleven, 'anthropic'), false)
  assert.equal(includesProvider(eleven, 'gemini'), false)

  const openai = staticGraph('openai/index.js')
  assert.equal(includesProvider(openai, 'fal'), false)
  assert.equal(includesProvider(openai, 'elevenlabs'), false)
  assert.equal(includesProvider(openai, 'anthropic'), false)
  assert.equal(includesProvider(openai, 'gemini'), false)

  const anthropic = staticGraph('anthropic/index.js')
  assert.equal(includesProvider(anthropic, 'fal'), false)
  assert.equal(includesProvider(anthropic, 'elevenlabs'), false)
  assert.equal(includesProvider(anthropic, 'openai'), false)
  assert.equal(includesProvider(anthropic, 'gemini'), false)

  const gemini = staticGraph('gemini/index.js')
  assert.equal(includesProvider(gemini, 'fal'), false)
  assert.equal(includesProvider(gemini, 'elevenlabs'), false)
  assert.equal(includesProvider(gemini, 'openai'), false)
  assert.equal(includesProvider(gemini, 'anthropic'), false)
})
