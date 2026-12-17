import test from 'node:test'
import assert from 'node:assert/strict'
import { getKitThemePairs } from '../src/catalog/label-theme-pairs.ts'

const theme = (pairId, type, name = 'Dragão') => ({
  pair_id: pairId,
  type,
  name,
  image_url: `https://example.test/${pairId}-${type}.png`
})

test('pares com o mesmo nome permanecem opções distintas', () => {
  const product = {
    is_kit: true,
    kit_items: [],
    label_themes: [
      theme('par-a', 'camiseta'), theme('par-a', 'caderno'),
      theme('par-b', 'camiseta'), theme('par-b', 'caderno')
    ]
  }
  const pairs = getKitThemePairs(product)
  assert.deepEqual(pairs.map((pair) => [pair.id, pair.name]), [['par-a', 'Dragão'], ['par-b', 'Dragão']])
  assert.equal(pairs[1].small.image_url, 'https://example.test/par-b-camiseta.png')
  assert.equal(pairs[1].large.image_url, 'https://example.test/par-b-caderno.png')
})

test('um par incompleto não aparece como opção e kits antigos seguem separados', () => {
  const themes = [theme('incompleto', 'camiseta')]
  assert.deepEqual(getKitThemePairs({ is_kit: true, kit_items: [], label_themes: themes }), [])
  assert.deepEqual(getKitThemePairs({ is_kit: true, kit_items: [{ product_id: 'produto', quantity: 1 }], label_themes: themes }), [])
})
