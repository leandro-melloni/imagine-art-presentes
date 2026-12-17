import { supabase } from '../lib/supabase'
import { AuditService } from '../services/audit.service'

const resolveSiteUrl = () => {
  return window.location.origin
}

export class AuthService {
  static async getSession() {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    return data.session
  }

  static async getUser() {
    const { data, error } = await supabase.auth.getUser()
    if (error) throw error
    return data.user
  }

  static async signUp(email: string, password: string, metadata: { full_name: string; username: string; phone: string }) {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: metadata } })
    if (error) throw new Error('Não foi possível criar a conta com os dados informados.')
    if (data.user?.id) {
      void AuditService.record({
        action: 'auth.sign_up',
        entityType: 'auth',
        entityId: data.user.id,
        outcome: 'created',
        metadata: { has_profile_metadata: true }
      })
    }
    return data
  }

  static async signInWithGoogle() {
    const redirectTo = `${resolveSiteUrl()}${window.location.pathname}`
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: { prompt: 'select_account' }
      }
    })
    if (error) throw new Error('NÃ£o foi possÃ­vel iniciar o login com Google.')
    return data
  }

  static async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error('E-mail ou senha inválidos.')
    if (data.user?.id) {
      void AuditService.record({
        action: 'auth.sign_in',
        entityType: 'auth',
        entityId: data.user.id,
        outcome: 'success',
        metadata: { method: 'password' }
      })
    }
    return data
  }

  static async signOut() {
    const { data: session } = await supabase.auth.getSession()
    const { error } = await supabase.auth.signOut()
    if (error) throw new Error('Não foi possível encerrar a sessão.')
    if (session.session?.user.id) {
      void AuditService.record({
        action: 'auth.sign_out',
        entityType: 'auth',
        entityId: session.session.user.id,
        outcome: 'deleted',
        metadata: { method: 'password' }
      })
    }
  }

  static async sendPasswordRecovery(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${resolveSiteUrl()}/?recovery=1` })
    if (error) throw new Error('Não foi possível processar a recuperação.')
  }

  static onChange(callback: (userId: string | null) => void) {
    return supabase.auth.onAuthStateChange((_event, session) => callback(session?.user.id ?? null))
  }
}
