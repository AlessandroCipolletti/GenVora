import assert from 'node:assert/strict'
import { describe, it, test } from 'node:test'
import type { ParamDefinition } from './types.js'

export { describe, it, test }

type Expectation = {
  toBe: (expected: unknown) => void
  toEqual: (expected: unknown) => void
  toBeNull: () => void
  toBeUndefined: () => void
  toBeDefined: () => void
  toBeTruthy: () => void
  toBeFalsy: () => void
  toBeCloseTo: (expected: number, precision?: number) => void
  toContain: (expected: unknown) => void
  toMatch: (expected: RegExp | string) => void
  toMatchObject: (expected: Record<string, unknown>) => void
  toHaveLength: (expected: number) => void
  toBeGreaterThan: (expected: number) => void
  toBeGreaterThanOrEqual: (expected: number) => void
  toBeLessThan: (expected: number) => void
  toBeLessThanOrEqual: (expected: number) => void
  toThrow: (expected?: RegExp | string) => void
}

function matches(actual: unknown, expected: unknown): boolean {
  if (Object.is(actual, expected)) return true
  if (
    typeof actual === 'number' &&
    typeof expected === 'number' &&
    Number.isNaN(actual) &&
    Number.isNaN(expected)
  ) {
    return true
  }
  if (actual && expected && typeof actual === 'object' && typeof expected === 'object') {
    try {
      assert.deepEqual(actual, expected)
      return true
    } catch {
      return false
    }
  }
  return false
}

function partialMatch(actual: unknown, expected: Record<string, unknown>): boolean {
  if (!actual || typeof actual !== 'object') return false
  const record = actual as Record<string, unknown>
  return Object.entries(expected).every(([key, value]) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return partialMatch(record[key], value as Record<string, unknown>)
    }
    return matches(record[key], value)
  })
}

function closeTo(actual: unknown, expected: number, precision = 2): boolean {
  if (typeof actual !== 'number' || Number.isNaN(actual)) return false
  return Math.abs(expected - actual) < 10 ** -precision / 2
}

function expectation(actual: unknown, invert: boolean): Expectation {
  const check = (pass: boolean, message: string) => {
    if (pass === invert) {
      assert.fail(message)
    }
  }
  return {
    toBe(expected) {
      check(Object.is(actual, expected), `expected ${String(actual)} to be ${String(expected)}`)
    },
    toEqual(expected) {
      check(matches(actual, expected), 'deep equality failed')
    },
    toBeNull() {
      check(actual === null, 'expected null')
    },
    toBeUndefined() {
      check(actual === undefined, 'expected undefined')
    },
    toBeDefined() {
      check(actual !== undefined, 'expected a defined value')
    },
    toBeTruthy() {
      check(Boolean(actual), 'expected a truthy value')
    },
    toBeFalsy() {
      check(!actual, 'expected a falsy value')
    },
    toBeCloseTo(expected, precision) {
      check(closeTo(actual, expected, precision), `expected ${String(actual)} to be close to ${expected}`)
    },
    toContain(expected) {
      const pass =
        typeof actual === 'string'
          ? actual.includes(String(expected))
          : Array.isArray(actual) && actual.some((item) => matches(item, expected))
      check(pass, 'expected value to be contained')
    },
    toMatch(expected) {
      const pattern = expected instanceof RegExp ? expected : new RegExp(expected)
      check(typeof actual === 'string' && pattern.test(actual), 'expected a matching string')
    },
    toMatchObject(expected) {
      check(partialMatch(actual, expected), 'expected a partial object match')
    },
    toHaveLength(expected) {
      const length =
        typeof actual === 'string' || Array.isArray(actual) ? actual.length : undefined
      check(length === expected, `expected length ${expected}`)
    },
    toBeGreaterThan(expected) {
      check(typeof actual === 'number' && actual > expected, 'expected a greater number')
    },
    toBeGreaterThanOrEqual(expected) {
      check(typeof actual === 'number' && actual >= expected, 'expected a greater or equal number')
    },
    toBeLessThan(expected) {
      check(typeof actual === 'number' && actual < expected, 'expected a smaller number')
    },
    toBeLessThanOrEqual(expected) {
      check(typeof actual === 'number' && actual <= expected, 'expected a smaller or equal number')
    },
    toThrow(expected) {
      let threw = false
      let message = ''
      try {
        if (typeof actual !== 'function') {
          threw = false
        } else {
          actual()
        }
      } catch (error) {
        threw = true
        message = error instanceof Error ? error.message : String(error)
      }
      const matched =
        threw &&
        (expected == null ||
          (expected instanceof RegExp ? expected.test(message) : message.includes(expected)))
      check(matched, 'expected a throw')
    },
  }
}

export function selectParam(
  definitions: readonly ParamDefinition[] | undefined,
  key: string,
) {
  const found = definitions?.find((definition) => definition.key === key)
  if (!found || found.type !== 'select') return undefined
  return found
}

export function expect(actual: unknown): Expectation & { not: Expectation } {
  return {
    ...expectation(actual, false),
    not: expectation(actual, true),
  }
}
