export { PACKAGE_VERSION } from '../version.js'

export const NOT_IMPLEMENTED = 'NOT_IMPLEMENTED'

interface NotImplementedError extends Error {
  code: typeof NOT_IMPLEMENTED
}

/** Stub. Generation is not implemented yet. */
export function createGenVora(): never {
  const error = new Error(NOT_IMPLEMENTED) as NotImplementedError
  error.name = NOT_IMPLEMENTED
  error.code = NOT_IMPLEMENTED
  throw error
}
