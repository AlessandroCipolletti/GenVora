import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Allowed product names: GenVora, genvora.
// Needles are split so this file does not contain the forbidden text.
// The disallowed product name is rejected in every tracked file, including the published package.
const disallowedProduct = ['bo', 'os', 'tr', 'ad'].join('')
const placeholderNames = [['vora', '-sdk'].join(''), ['vora-library', '-boilerplate'].join('')]

const skipDirs = new Set(['node_modules', 'dist', '.git', 'coverage'])

function gitList(args) {
  const out = execFileSync('git', args, { cwd: root })
  return out.toString('utf8').split('\0').filter(Boolean)
}

function listTracked() {
  try {
    const tracked = gitList(['ls-files', '-z'])
    const untracked = gitList(['ls-files', '-z', '--others', '--exclude-standard'])
    return [...new Set([...tracked, ...untracked])]
  } catch {
    return null
  }
}

function walk(dir, rels) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue
    const full = path.join(dir, name)
    const info = statSync(full)
    if (info.isDirectory()) walk(full, rels)
    else rels.push(path.relative(root, full))
  }
}

function textOf(rel) {
  let buf
  try {
    buf = readFileSync(path.join(root, rel))
  } catch {
    return null
  }
  if (buf.includes(0)) return null
  return buf.toString('utf8').toLowerCase()
}

function reasonsFor(text, rel) {
  const reasons = []
  const productText = rel === 'docs/guides/boostrad-cutover.md' ? '' : text.replaceAll('boostrad-cutover', '')
  if (productText.includes(disallowedProduct)) reasons.push('disallowed product name')
  for (const name of placeholderNames) {
    if (text.includes(name)) reasons.push(`placeholder name ${name}`)
  }
  return reasons
}

const tracked = listTracked()
const files = tracked && tracked.length > 0 ? tracked : []
if (files.length === 0) walk(root, files)

// dist/ is gitignored, but it is what npm publishes. Scan it when a build has produced it.
const publishedDist = path.join(root, 'packages/genvora/dist')
if (existsSync(publishedDist)) {
  const distFiles = []
  walk(publishedDist, distFiles)
  for (const rel of distFiles) {
    if (!files.includes(rel)) files.push(rel)
  }
}

const found = []
for (const rel of files) {
  const text = textOf(rel)
  if (text === null) continue
  const reasons = reasonsFor(text, rel)
  if (reasons.length > 0) found.push(`${rel}: ${reasons.join(', ')}`)
}

if (found.length > 0) {
  console.error('Branding check failed:')
  for (const line of found) console.error(line)
  process.exit(1)
}
