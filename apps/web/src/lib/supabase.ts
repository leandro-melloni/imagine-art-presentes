import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL || import.meta.env.VITE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error('Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env')
}

const supabaseUrl = new URL(url)
const localSupabase = supabaseUrl.hostname === 'localhost' || supabaseUrl.hostname === '127.0.0.1'
if (supabaseUrl.protocol !== 'https:' && !(localSupabase && supabaseUrl.protocol === 'http:')) {
  throw new Error('A conexão com o Supabase deve usar HTTPS.')
}

function createNamespacedStorage(namespace: string) {
  return {
    getItem(key: string) {
      return window.sessionStorage.getItem(`${namespace}:${key}`)
    },
    setItem(key: string, value: string) {
      window.sessionStorage.setItem(`${namespace}:${key}`, value)
    },
    removeItem(key: string) {
      window.sessionStorage.removeItem(`${namespace}:${key}`)
    }
  }
}

const createScopedClient = (storageKey: string) => createClient(url, anonKey, {
  auth: {
    storage: createNamespacedStorage(storageKey),
    storageKey,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
})

export const catalogSupabase = createScopedClient('imagine-art-catalog-auth')
export const adminSupabase = createScopedClient('imagine-art-admin-auth')
export const supabase = catalogSupabase
