export class ValidationError extends Error {
  readonly code = 'VALIDATION_ERROR'
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export const normalizeCep = (value: string) => value.replace(/\D/g, '').slice(0, 8)

export const isValidCep = (value: string) => /^\d{8}$/.test(normalizeCep(value))

export const required = (value: unknown, field: string): string => {
  if (typeof value !== 'string' || !value.trim()) throw new ValidationError(`${field} é obrigatório.`)
  return value.trim()
}

export const safeErrorMessage = (error: unknown, fallback = 'Não foi possível concluir a operação.') => {
  if (error instanceof ValidationError) return error.message
  return fallback
}
