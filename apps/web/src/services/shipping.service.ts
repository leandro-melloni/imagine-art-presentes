import { supabase } from '../lib/supabase'
import { isValidCep, normalizeCep } from '../shared/validation'
import type { ShippingQuote } from '../types/marketplace'

export class ShippingService {
  static lastQuoteLatencyMs = 0
  static async quote(postalCode: string, items: Array<{ product_id: string; quantity: number }>) {
    if (!isValidCep(postalCode)) throw new Error('Informe um CEP válido com 8 números.')
    const startedAt = performance.now()
    const { data, error } = await supabase.functions.invoke<ShippingQuote>('quote-shipping', {
      body: { postal_code: normalizeCep(postalCode), items }
    })
    ShippingService.lastQuoteLatencyMs = performance.now() - startedAt
    if (error) throw new Error('Não foi possível calcular o frete agora.')
    return data
  }
}
