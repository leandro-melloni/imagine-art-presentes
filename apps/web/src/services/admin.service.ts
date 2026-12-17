import { adminSupabase } from '../lib/supabase'
import type { Order, PaymentMethod, Product, School, StoreConfig } from '../types/app'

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

export class AdminService {
  static async signIn(email: string, password: string) {
    const { error } = await adminSupabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }

  static async signOut() {
    const { error } = await adminSupabase.auth.signOut()
    if (error) throw error
  }

  static async getSession() {
    const { data, error } = await adminSupabase.auth.getSession()
    if (error) throw error
    return data.session
  }

  static async getDashboardData() {
    const [products, schools, paymentMethods, orders, config] = await Promise.all([
      adminSupabase.from('products').select('*').order('created_at', { ascending: false }),
      adminSupabase.from('schools').select('*').order('name', { ascending: true }),
      adminSupabase.from('payment_methods').select('*').order('name', { ascending: true }),
      adminSupabase.from('orders').select('*').order('created_at', { ascending: false }),
      adminSupabase.from('store_config').select('*').eq('id', 1).maybeSingle()
    ])

    for (const result of [products, schools, paymentMethods, orders, config]) {
      if (result.error) throw result.error
    }

    return {
      products: (products.data ?? []) as Product[],
      schools: (schools.data ?? []) as School[],
      paymentMethods: (paymentMethods.data ?? []) as PaymentMethod[],
      orders: (orders.data ?? []) as Order[],
      config: {
        id: 1,
        loja: config.data?.loja ?? 'Imagine Art',
        whatsapp: config.data?.whatsapp ?? '',
        mensagem: config.data?.mensagem ?? 'Olá! Gostaria de fazer este pedido:',
        moeda: config.data?.moeda ?? 'BRL',
        banner: config.data?.banner ?? '',
        banner_images: Array.isArray(config.data?.banner_images) ? config.data.banner_images : [],
        delivery_lead_days: Math.max(1, Number(config.data?.delivery_lead_days ?? 5)),
        logo_url: config.data?.logo_url ?? null,
        favicon_url: config.data?.favicon_url ?? null,
        nav_buttons: Array.isArray(config.data?.nav_buttons) ? config.data.nav_buttons : [
          { label: 'Enxoval do bebê', category: 'Fraldas' },
          { label: 'Volta às aulas', category: 'Toalhas' }
        ],
        hero_banner_url: config.data?.hero_banner_url ?? null,
        hero_title_eyebrow: config.data?.hero_title_eyebrow ?? 'FEITO ESPECIALMENTE PARA VOCÊ',
        hero_title_main: config.data?.hero_title_main ?? 'Pequenos detalhes.',
        hero_title_highlight: config.data?.hero_title_highlight ?? 'Grandes memórias.',
        hero_subtitle: config.data?.hero_subtitle ?? 'Enxoval de bebê e artigos para volta às aulas personalizados, criados com cuidado para acompanhar os momentos mais especiais.',
        featured_eyebrow: config.data?.featured_eyebrow ?? 'OS QUERIDINHOS',
        featured_title: config.data?.featured_title ?? 'Feitos para a rotina real'
      } as StoreConfig
    }
  }

  private static async getAccessToken() {
    const { data, error } = await adminSupabase.auth.getSession()
    if (error) throw error
    const accessToken = data.session?.access_token
    if (!accessToken) throw new Error('Sessão expirada. Faça login novamente.')
    return accessToken
  }

  static async updateOrder(id: string, payload: Partial<Order>) {
    const { error } = await adminSupabase
      .from('orders')
      .update(payload)
      .eq('id', id)

    if (error) throw error
  }

  static async invoke<T>(
    functionName: string,
    body?: unknown,
    options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' } = {}
  ): Promise<T> {
    const accessToken = await this.getAccessToken()
    const method = options.method ?? 'POST'
    const request: {
      headers: { Authorization: string }
      method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
      body?: Record<string, unknown>
    } = {
      headers: {
        Authorization: `Bearer ${accessToken}`
      },
      method
    }

    if (method !== 'GET') request.body = body as Record<string, unknown>

    const { data, error } = await adminSupabase.functions.invoke(functionName, request)

    if (error) throw new Error(await readFunctionErrorMessage(error, 'Nao foi possivel concluir a solicitacao.'))
    return data as T
  }

  static async saveProduct(payload: Partial<Product> & Pick<Product, 'id'>, existingProduct: Product | null): Promise<Product> {
    if (existingProduct && !existingProduct.is_kit && payload.is_kit === false) {
      const { id, is_kit, kit_items, ...changes } = payload
      if (changes.track_stock === existingProduct.track_stock) delete changes.track_stock
      const { data, error } = await adminSupabase.from('products').update(changes).eq('id', id).select().single()
      if (error) throw new Error(error.message)
      void this.invoke('record-audit', {
        action: 'product.save', entity_type: 'product', entity_id: id, outcome: 'success'
      }).catch(() => {})
      return data as Product
    }

    try {
      return await this.invoke<Product>('save-product', payload)
    } catch (functionError) {
      if (!(functionError instanceof Error) || functionError.message !== 'Erro interno.') throw functionError

      // Older deployed functions hide PostgREST errors behind "Erro interno.".
      // The admin session is still checked by the products RLS policy.
      const { data, error } = await adminSupabase.from('products').upsert(payload).select().single()
      if (error) throw new Error(error.message)
      void this.invoke('record-audit', {
        action: 'product.save', entity_type: 'product', entity_id: data.id, outcome: 'success'
      }).catch(() => {})
      return data as Product
    }
  }

  static async invokePublic<T>(functionName: string, body: unknown, options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' } = {}): Promise<T> {
    const method = options.method ?? 'POST'
    const request: {
      method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
      body?: Record<string, unknown>
    } = { method }

    if (method !== 'GET') request.body = body as Record<string, unknown>

    const { data, error } = await adminSupabase.functions.invoke(functionName, request)
    if (error) throw error
    return data as T
  }
}
