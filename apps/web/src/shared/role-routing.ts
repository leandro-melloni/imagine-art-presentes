export type MarketplaceRole = 'visitor' | 'buyer' | 'admin'

export const CATALOG_ENTRY_PATH = './index.html'
export const ADMIN_ENTRY_PATH = './admin.html'

export const isAdminPath = (pathname = window.location.pathname) => pathname.toLowerCase().endsWith('/admin.html') || pathname.toLowerCase().endsWith('admin.html')

export const isCatalogPath = (pathname = window.location.pathname) => pathname.toLowerCase().endsWith('/index.html') || pathname === '/' || pathname === ''

export async function getMarketplaceRole(): Promise<MarketplaceRole> {
  const { adminSupabase } = await import('../lib/supabase')
  const { data: sessionData } = await adminSupabase.auth.getSession()
  const userId = sessionData.session?.user.id
  if (!userId) return 'visitor'

  const { data, error } = await adminSupabase.from('user_roles').select('role').eq('user_id', userId).maybeSingle()
  if (error || !data) return 'buyer'
  return data.role === 'admin' ? 'admin' : 'buyer'
}

export const canOpenAdminPanel = (role: MarketplaceRole) => role === 'admin'

export const openCatalogEntry = (replace = false) => {
  if (replace) window.location.replace(CATALOG_ENTRY_PATH)
  else window.location.assign(CATALOG_ENTRY_PATH)
}

export const openAdminEntry = (replace = false) => {
  if (replace) window.location.replace(ADMIN_ENTRY_PATH)
  else window.location.assign(ADMIN_ENTRY_PATH)
}
