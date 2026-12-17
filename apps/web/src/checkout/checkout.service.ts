import { supabase } from '../lib/supabase'
import type { Order } from '../types/app'
import type { CheckoutSummary } from '../types/marketplace'

const readFunctionErrorMessage = async (error: unknown, fallback: string) => {
  const context = error as { context?: Response } | null
  const response = context?.context
  if (response instanceof Response) {
    try {
      const cloned = response.clone()
      const contentType = cloned.headers.get('content-type') || ''
      if (contentType.includes('application/json')) {
        const body = await cloned.json().catch(() => null) as { error?: unknown; message?: unknown } | null
        const message = typeof body?.error === 'string' && body.error.trim()
          ? body.error.trim()
          : typeof body?.message === 'string' && body.message.trim()
            ? body.message.trim()
            : ''
        if (message) return message
      }
      const text = await cloned.text().catch(() => '')
      if (text.trim()) return text.trim()
    } catch {
      return fallback
    }
  }

  if (error instanceof Error && error.message.trim()) return error.message.trim()
  return fallback
}

const readPendingClaims = () => {
  try {
    const value = JSON.parse(window.sessionStorage.getItem('pending-order-claims') || '[]')
    return Array.isArray(value) ? value as Array<{ orderId: string; claimToken: string }> : []
  } catch {
    return []
  }
}

export class CheckoutService {
  static lastInteractionLatencyMs = 0
  static async createOrder(payload: Record<string, unknown>): Promise<Order> {
    const startedAt = performance.now()
    const { data, error } = await supabase.functions.invoke<Order>('create-order', { body: payload })
    CheckoutService.lastInteractionLatencyMs = performance.now() - startedAt
    if (error) throw new Error('Não foi possível validar os dados do pedido.')
    if (data?.id && data.claim_token) {
      const pending = readPendingClaims()
      const next = pending.filter((item) => item.orderId !== data.id)
      next.push({ orderId: data.id, claimToken: data.claim_token })
      window.sessionStorage.setItem('pending-order-claims', JSON.stringify(next.slice(-10)))
    }
    return data as Order
  }

  static async createPayment(orderId: string, idempotencyKey: string, claimToken?: string): Promise<CheckoutSummary> {
    const { data, error } = await supabase.functions.invoke<CheckoutSummary>('create-payment', {
      body: { order_id: orderId, idempotency_key: idempotencyKey, ...(claimToken ? { claim_token: claimToken } : {}) }
    })
    if (error) throw new Error(await readFunctionErrorMessage(error, 'Pagamento online indisponível no momento.'))
    return data as CheckoutSummary
  }
}
