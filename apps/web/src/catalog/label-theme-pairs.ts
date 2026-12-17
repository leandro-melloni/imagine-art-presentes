import type { Product } from '../types/app'

export type LabelTheme = NonNullable<Product['label_themes']>[number]

export interface LabelThemePair {
  id: string
  name: string
  small: LabelTheme
  large: LabelTheme
}

export function getKitThemePairs(product: Product): LabelThemePair[] {
  if (!product.is_kit || product.kit_items?.length) return []
  const groups = new Map<string, { small?: LabelTheme; large?: LabelTheme }>()
  for (const theme of Array.isArray(product.label_themes) ? product.label_themes : []) {
    if (!theme?.pair_id || !theme.name?.trim() || !theme.image_url?.trim()) continue
    const group = groups.get(theme.pair_id) || {}
    if (theme.pair_slot === 1 || (!theme.pair_slot && theme.type === 'camiseta')) group.small = theme
    else if (theme.pair_slot === 2 || (!theme.pair_slot && theme.type === 'caderno')) group.large = theme
    groups.set(theme.pair_id, group)
  }
  return [...groups.entries()].flatMap(([id, group]) =>
    group.small && group.large && group.small.name === group.large.name
      ? [{ id, name: group.small.name, small: group.small, large: group.large }]
      : [])
}
