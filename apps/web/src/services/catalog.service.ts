import { supabase } from '../lib/supabase'
import type { KitComponentPreview, PaymentMethod, Product, School, StoreConfig } from '../types/app'

export class CatalogService {
  static async getStoreConfig(): Promise<StoreConfig> {
    const { data, error } = await supabase.from('store_config').select('*').eq('id', 1).maybeSingle()
    if (error) throw error
    return {
      id: 1,
      loja: data?.loja ?? 'Imagine Art',
      whatsapp: data?.whatsapp ?? '',
      mensagem: data?.mensagem ?? 'Olá! Gostaria de fazer este pedido:',
      moeda: data?.moeda ?? 'BRL',
      banner: data?.banner ?? 'Escolha seus produtos personalizados.',
      banner_images: Array.isArray(data?.banner_images) ? data.banner_images : [],
      delivery_lead_days: Math.max(1, Number(data?.delivery_lead_days ?? 5)),
      logo_url: data?.logo_url ?? null,
      favicon_url: data?.favicon_url ?? null,
      nav_buttons: Array.isArray(data?.nav_buttons) ? data.nav_buttons : [
        { label: 'Enxoval do bebê', category: 'Fraldas' },
        { label: 'Volta às aulas', category: 'Toalhas' }
      ],
      hero_banner_url: data?.hero_banner_url ?? null,
      hero_title_eyebrow: data?.hero_title_eyebrow ?? 'FEITO ESPECIALMENTE PARA VOCÊ',
      hero_title_main: data?.hero_title_main ?? 'Pequenos detalhes.',
      hero_title_highlight: data?.hero_title_highlight ?? 'Grandes memórias.',
      hero_subtitle: data?.hero_subtitle ?? 'Enxoval de bebê e artigos para volta às aulas personalizados, criados com cuidado para acompanhar os momentos mais especiais.',
      featured_eyebrow: data?.featured_eyebrow ?? 'OS QUERIDINHOS',
      featured_title: data?.featured_title ?? 'Feitos para a rotina real'
    }
  }

  static async getProducts(): Promise<Product[]> {
    const { data, error } = await supabase.from('products').select('*').eq('active', true).order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []).map((item) => ({ ...item, custom_fields: Array.isArray(item.custom_fields) ? item.custom_fields : [] })) as Product[]
  }

  static async getKitComponentPreviews(): Promise<KitComponentPreview[]> {
    const { data, error } = await supabase.rpc('get_active_kit_components')
    if (error) throw error
    return (data ?? []) as KitComponentPreview[]
  }

  static async getSchools(): Promise<School[]> {
    const { data, error } = await supabase.from('schools').select('*').eq('active', true).order('name', { ascending: true })
    if (error) throw error
    return (data ?? []) as School[]
  }

  static async getPaymentMethods(): Promise<PaymentMethod[]> {
    const { data, error } = await supabase.from('payment_methods').select('*').eq('active', true).order('name', { ascending: true })
    if (error) throw error
    return (data ?? []) as PaymentMethod[]
  }
}
