export interface UserProfile {
  id: string
  full_name: string
  username: string
  phone: string
  email?: string | null
  created_at?: string
  updated_at?: string
}

export interface UserAddress {
  id: string
  user_id: string
  label?: string | null
  recipient_name: string
  postal_code: string
  street: string
  number: string
  complement?: string | null
  district: string
  city: string
  state: string
  country: string
  is_default: boolean
}

export interface ShippingOption {
  service_code: string
  name: string
  price: number
  estimated_days: number
  expires_at: string
}

export interface ShippingQuote {
  quote_id: string
  options: ShippingOption[]
}

export type PaymentStatus = 'created' | 'pending' | 'approved' | 'declined' | 'cancelled' | 'failed'

export interface CheckoutSummary {
  order_id: string
  total_amount: number
  payment_status: PaymentStatus
  items?: Array<{ name: string; quantity: number; unit_price: number }>
  shipping_amount?: number
  discount_amount?: number
  address?: string
  delivery_method?: string
  estimated_days?: number
  checkout_url?: string
  payment_url?: string
  next_action?: string
}
