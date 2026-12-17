import type { NavButtonConfig } from '../types/app'

export function slugifyCategory(value = '') {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export function getButtonCategory(button: NavButtonConfig) {
  const categories = Array.isArray(button.categories) && button.categories.length
    ? button.categories
    : (button.category || '').split(',')
  return categories.map((category) => category.trim()).filter(Boolean).join(', ')
}

// Keep collection names from shadowing application pages or static entry points.
const reservedSlugs = new Set(['home', 'catalog', 'detail', 'cart', 'account', 'orders', 'checkout', 'admin', 'categoria', 'assets', 'icons'])

export function getNavRoutes(buttons: NavButtonConfig[]) {
  const used = new Set<string>()
  return buttons.map((button) => {
    const labelSlug = slugifyCategory(button.label) || 'colecao'
    const base = reservedSlugs.has(labelSlug) ? `${labelSlug}-colecao` : labelSlug
    let slug = base
    let suffix = 2
    while (used.has(slug)) slug = `${base}-${suffix++}`
    used.add(slug)
    return { path: `/${slug}`, category: getButtonCategory(button) }
  })
}

export function resolveCategoryRoute(pathname: string, categories: string[], buttons: NavButtonConfig[]) {
  const path = pathname.replace(/\/+$/, '') || '/'
  const routes = getNavRoutes(buttons)
  const namedRoute = routes.find((route) => route.path === path)
  if (namedRoute) return namedRoute
  const legacyMatch = path.match(/^\/categoria\/([^/]+)$/)
  if (!legacyMatch) return null
  let slug: string
  try {
    slug = decodeURIComponent(legacyMatch[1])
  } catch {
    return null
  }
  const category = [...categories, ...routes.map((route) => route.category)]
    .find((category) => category && slugifyCategory(category) === slug)
  return category ? { path, category } : null
}

export function buildCategoryUrl(category: string, buttons: NavButtonConfig[], base = '', buttonIndex?: number) {
  const prefix = base.replace(/\/+$/, '')
  const routes = getNavRoutes(buttons)
  const route = buttonIndex === undefined
    ? category && routes.find((route) => route.category === category)
    : routes[buttonIndex]
  if (route) return `${prefix}${route.path}`
  return category ? `${prefix}/categoria/${slugifyCategory(category)}` : `${prefix}/`
}
