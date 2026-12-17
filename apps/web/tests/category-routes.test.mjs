import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildCategoryUrl, getNavRoutes, resolveCategoryRoute } from '../src/catalog/category-routes.ts'

const schoolCategories = ['Chaveiro', 'Etiquetas', 'Garrafa térmica', 'Kit nécessaire', 'Toalhas', 'Touca']
const buttons = [
  { label: 'Volta às aulas', categories: schoolCategories },
  { label: 'Enxoval do bebê', category: 'Fraldas' },
  { label: 'Todos os produtos', categories: [] }
]

test('header URLs use the admin label and retain the hosting base path', () => {
  assert.equal(buildCategoryUrl(schoolCategories.join(', '), buttons), '/volta-as-aulas')
  assert.equal(buildCategoryUrl('Fraldas', buttons, '/loja/'), '/loja/enxoval-do-bebe')
})

test('direct access and history navigation recover every category from the label', () => {
  for (const route of getNavRoutes(buttons)) {
    assert.deepEqual(resolveCategoryRoute(route.path, schoolCategories, buttons), route)
    assert.deepEqual(resolveCategoryRoute(`${route.path}/`, schoolCategories, buttons), route)
  }
})

test('all-products buttons keep their named URL with an empty filter', () => {
  assert.equal(buildCategoryUrl('', buttons, '', 2), '/todos-os-produtos')
  assert.equal(resolveCategoryRoute('/todos-os-produtos', [], buttons)?.category, '')
  assert.equal(buildCategoryUrl('', buttons), '/')
})

test('buttons sharing categories still navigate to their own labels', () => {
  const shared = [{ label: 'Presentes', category: 'Toalhas' }, { label: 'Novidades', category: 'Toalhas' }]
  assert.equal(buildCategoryUrl('Toalhas', shared, '', 1), '/novidades')
  assert.equal(resolveCategoryRoute('/novidades', [], shared)?.category, 'Toalhas')
})

test('old individual and grouped URLs still restore the filter', () => {
  assert.equal(resolveCategoryRoute('/categoria/fraldas', ['Fraldas'], buttons)?.category, 'Fraldas')
  assert.equal(resolveCategoryRoute('/categoria/chaveiro-etiquetas-garrafa-termica-kit-necessaire-toalhas-touca', schoolCategories, buttons)?.category, schoolCategories.join(', '))
  assert.equal(buildCategoryUrl('Avulsos', buttons), '/categoria/avulsos')
  assert.equal(resolveCategoryRoute('/categoria/avulsos', ['Avulsos'], buttons)?.category, 'Avulsos')
})

test('legacy comma-separated configuration works', () => {
  const legacy = [{ label: 'Volta às aulas', category: 'Toalhas, Touca' }]
  assert.equal(buildCategoryUrl('Toalhas, Touca', legacy), '/volta-as-aulas')
  assert.equal(resolveCategoryRoute('/volta-as-aulas', [], legacy)?.category, 'Toalhas, Touca')
})

test('invalid and unknown paths do not select a category', () => {
  for (const path of ['/inexistente', '/categoria/%ZZ', '/volta-as-aulas/outro']) {
    assert.equal(resolveCategoryRoute(path, schoolCategories, buttons), null)
  }
})

test('duplicate labels and reserved names produce distinct safe routes', () => {
  const routes = getNavRoutes([
    { label: 'Cart' }, { label: 'Coleção' }, { label: 'Colecao' }, { label: 'Colecao 2' }
  ])
  assert.deepEqual(routes.map((route) => route.path), ['/cart-colecao', '/colecao', '/colecao-2', '/colecao-2-2'])
})
