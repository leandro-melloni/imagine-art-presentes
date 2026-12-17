import { supabase } from '../lib/supabase'
import type { UserAddress, UserProfile } from '../types/marketplace'
import { AuditService } from './audit.service'

export class ProfileService {
  static async getProfile() {
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) return null
    const { data, error } = await supabase.from('profiles').select('*').eq('id', auth.user.id).maybeSingle()
    if (error) return null
    return data ? ({ ...data, email: auth.user.email } as UserProfile) : null
  }

  static async saveProfile(payload: Pick<UserProfile, 'full_name' | 'username' | 'phone'>) {
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) throw new Error('Faça login para continuar.')
    const { data, error } = await supabase.from('profiles').upsert({ id: auth.user.id, ...payload }).select().single()
    if (error) throw error
    void AuditService.record({
      action: 'profile.update',
      entityType: 'profile',
      entityId: auth.user.id,
      outcome: 'updated',
      metadata: { fields: ['full_name', 'username', 'phone'] }
    })
    return data as UserProfile
  }

  static async listAddresses() {
    const { data, error } = await supabase.from('addresses').select('*').order('is_default', { ascending: false })
    if (error) return []
    return (data ?? []) as UserAddress[]
  }

  static async saveAddress(payload: Omit<UserAddress, 'id' | 'user_id'>, id?: string) {
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) throw new Error('Faça login para continuar.')
    const { data, error } = await supabase.from('addresses').upsert({ ...(id ? { id } : {}), ...payload, user_id: auth.user.id }).select().single()
    if (error) throw error
    void AuditService.record({
      action: id ? 'address.update' : 'address.create',
      entityType: 'address',
      entityId: data.id,
      outcome: id ? 'updated' : 'created',
      metadata: { is_default: payload.is_default, country: payload.country }
    })
    return data as UserAddress
  }

  static async deleteAddress(id: string) {
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) throw new Error('Faça login para continuar.')
    const { error } = await supabase.from('addresses').delete().eq('id', id).eq('user_id', auth.user.id)
    if (error) throw error
    void AuditService.record({
      action: 'address.delete',
      entityType: 'address',
      entityId: id,
      outcome: 'deleted'
    })
  }
}
