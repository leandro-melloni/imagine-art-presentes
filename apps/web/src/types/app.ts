export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface NavButtonConfig {
  label: string
  category?: string
  categories?: string[]
}

export interface StoreConfig {
  id: number
  loja: string
  whatsapp: string
  mensagem: string
  moeda: string
  banner: string
  banner_images?: string[] | null
  delivery_lead_days: number
  logo_url?: string | null
  favicon_url?: string | null
  nav_buttons?: NavButtonConfig[] | null
  hero_banner_url?: string | null
  hero_title_eyebrow?: string | null
  hero_title_main?: string | null
  hero_title_highlight?: string | null
  hero_subtitle?: string | null
  featured_eyebrow?: string | null
  featured_title?: string | null
  updated_at?: string | null
}

export interface LabelTextPositions {
  first: { x: number; y: number }
  second: { x: number; y: number }
}

export type KitComponentPreview = Pick<Product, 'id' | 'name' | 'label_themes' | 'track_stock' | 'stock_quantity'>

export interface Product {
  id: string
  is_kit?: boolean
  kit_items?: { product_id: string; quantity: number }[]
  name: string
  category: string | null
  collection?: string | null
  sale_price: number
  cost: number
  production_time: number | null
  sku: string | null
  active: boolean
  description: string | null
  custom_fields: string[] | null
  image_url: string | null
  images?: string[] | null
  label_themes?: { name: string; image_url: string; pair_id?: string | null; pair_slot?: 1 | 2; placement?: 'camiseta' | 'caderno'; type?: 'camiseta' | 'caderno'; text_color?: string; outline_color?: string; background_color?: string | null; second_line_background_color?: string | null; font_size?: number; text_positions?: LabelTextPositions | null; colors?: string[] }[] | null
  colors?: string[] | null
  has_school_repasse?: boolean
  requires_school?: boolean
  has_sizes?: boolean
  track_stock?: boolean
  stock_quantity?: number
  created_at?: string
}

export interface School {
  id: string
  name: string
  percentage: number
  active: boolean
  created_at?: string
}

export interface PaymentMethod {
  id: string
  name: string
  extra_fee: number
  description: string | null
  active: boolean
  created_at?: string
}

export interface OrderItem {
  productId: string
  nome: string
  qtd: number
  sale_price: number
  personalizacao: string
  school_name: string
  child_name: string
  classroom: string
  size?: string | null
}

export interface Order {
  id: string
  claim_token?: string
  client_name: string
  phone: string
  email: string | null
  school_name: string | null
  child_name: string | null
  classroom: string | null
  order_date: string
  payment_method: string | null
  capture_method?: string | null
  notes: string | null
  subtotal_amount: number
  extra_fee: number
  total_amount: number
  amount_paid: number
  delivered_at: string | null
  payment_url?: string | null
  receipt_url?: string | null
  items: OrderItem[]
  created_at?: string
  payment_status?: string
  fulfillment_status?: string
}

export interface CartItem extends OrderItem {
  id: string
}
