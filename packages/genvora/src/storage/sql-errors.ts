export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function errorCode(error: unknown): string {
  if (!error || typeof error !== 'object' || !('code' in error)) return ''
  return String((error as { code?: unknown }).code ?? '')
}

export function isMissingTable(error: unknown): boolean {
  const message = errorText(error)
  return /no such table|does not exist|doesn't exist|ER_NO_SUCH_TABLE/i.test(message)
}

export function isUniqueViolation(error: unknown): boolean {
  const code = errorCode(error)
  const message = errorText(error)
  return (
    code === 'SQLITE_CONSTRAINT_UNIQUE' ||
    code === '23505' ||
    code === 'ER_DUP_ENTRY' ||
    /UNIQUE constraint failed|duplicate key value|Duplicate entry/i.test(message)
  )
}

export function isIgnorableDdlError(error: unknown): boolean {
  const message = errorText(error)
  return /duplicate|already exists/i.test(message)
}

export function isNativeBindingError(error: unknown): boolean {
  const code = errorCode(error)
  const message = errorText(error)
  return (
    /ERR_DLOPEN_FAILED|NODE_MODULE_VERSION/i.test(code) ||
    /could not locate the bindings file|ERR_DLOPEN_FAILED|NODE_MODULE_VERSION/i.test(message)
  )
}
