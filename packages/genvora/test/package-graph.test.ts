import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const packageRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

const forbiddenPackages = ['filevora', 'payvora', 'authvora', '@libs/shared']

function walk(dir: string, files: string[]) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) walk(full, files)
    else if (name.endsWith('.ts') || name.endsWith('.js') || name.endsWith('.mjs')) files.push(full)
  }
}

function specifiers(source: string): string[] {
  const found: string[] = []
  const patterns = [
    /\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ]
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      if (match[1]) found.push(match[1])
    }
  }
  return found
}

function forbiddenHit(specifier: string): string | undefined {
  for (const name of forbiddenPackages) {
    if (specifier === name || specifier.startsWith(`${name}/`)) return name
  }
  return undefined
}

test('package graph does not import filevora, payvora, authvora, or @libs/shared', () => {
  for (const line of [
    "import x from 'filevora'",
    'import { y } from "payvora/server"',
    "import 'authvora'",
    "await import('@libs/shared')",
    "require('filevora/http')",
  ]) {
    const hit = specifiers(line)
      .map((specifier) => forbiddenHit(specifier))
      .find((name) => name !== undefined)
    assert.ok(hit, line)
  }
  const files: string[] = []
  walk(path.join(packageRoot, 'src'), files)
  walk(path.join(packageRoot, 'bin'), files)
  const packageJson = JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
    peerDependencies?: Record<string, string>
  }
  for (const group of [packageJson.dependencies, packageJson.devDependencies, packageJson.peerDependencies]) {
    for (const name of Object.keys(group ?? {})) {
      const hit = forbiddenHit(name)
      assert.equal(hit, undefined, name)
    }
  }
  for (const file of files) {
    for (const specifier of specifiers(readFileSync(file, 'utf8'))) {
      const hit = forbiddenHit(specifier)
      assert.equal(hit, undefined, `${file} imports ${specifier}`)
    }
  }
})

test('server construction does not import a database or network client', () => {
  const files: string[] = []
  walk(path.join(packageRoot, 'src/server'), files)
  const blocked = [
    'node:sqlite',
    'node:http',
    'node:https',
    'node:net',
    'node:child_process',
    'better-sqlite3',
    'pg',
    'mysql2',
    'ioredis',
    'bullmq',
    'undici',
  ]
  for (const file of files) {
    const source = readFileSync(file, 'utf8')
    assert.equal(source.includes('fetch('), false, file)
    assert.equal(source.includes('child_process'), false, file)
    assert.equal(source.includes('spawn('), false, file)
    for (const specifier of specifiers(source)) {
      assert.equal(blocked.includes(specifier), false, `${file} imports ${specifier}`)
    }
  }
})
