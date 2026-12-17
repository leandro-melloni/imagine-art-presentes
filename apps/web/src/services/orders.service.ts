import { supabase } from '../lib/supabase'
import type { Order } from '../types/app'

const readPendingClaims = () => {
  try {
    const value = JSON.parse(window.sessionStorage.getItem('pending-order-claims') || '[]')
    return Array.isArray(value) ? value as Array<{ orderId: string; claimToken: string }> : []
  } catch {
    return []
  }
}

export class OrdersService {
  static async listMine() {
    const { data: auth, error: authError } = await supabase.auth.getUser()
    if (authError || !auth.user) return []

    const pending = readPendingClaims()
    const remaining: typeof pending = []
    for (const claim of pending.slice(0, 10)) {
      try {
        await this.claimGuestOrder(claim.orderId, claim.claimToken)
      } catch {
        remaining.push(claim)
      }
    }
    window.sessionStorage.setItem('pending-order-claims', JSON.stringify(remaining))

    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('user_id', auth.user.id)
      .order('created_at', { ascending: false })
    if (error) return []
    return (data || []) as Order[]
  }

  static async claimGuestOrder(orderId: string, claimToken: string) {
    const { data, error } = await supabase.functions.invoke('sync-order-history', {
      body: { order_id: orderId, claim_token: claimToken }
    })
    if (error) throw new Error('Nao foi possivel vincular o pedido a esta conta.')
    return data as { synced: number }
  }

  static async cancelMine(orderId: string) {
    const { data: session } = await supabase.auth.getSession()
    const accessToken = session.session?.access_token
    if (!accessToken) throw new Error('Faça login novamente para concluir esta ação.')

    const { data, error } = await supabase.functions.invoke('cancel-order', {
      body: { id: orderId },
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    })
    if (error) throw error
    return data as Order
  }

  static async requestPrivacy(requestType: 'access' | 'correction' | 'portability' | 'opposition' | 'deletion') {
    const { data, error } = await supabase.functions.invoke('privacy-request', { body: { request_type: requestType } })
    if (error) throw new Error('Não foi possível registrar a solicitação.')
    return data
  }
}
