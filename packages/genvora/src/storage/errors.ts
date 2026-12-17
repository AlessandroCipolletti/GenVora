export class GenVoraStorageError extends Error {
  readonly code: string

  constructor(code: string, message?: string) {
    super(message ?? code)
    this.name = 'GenVoraStorageError'
    this.code = code
  }
}

export function isGenVoraStorageError(error: unknown): error is GenVoraStorageError {
  return error instanceof GenVoraStorageError
}
