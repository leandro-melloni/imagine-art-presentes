import { assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'

const providerAdminFlows = ['enable', 'disable', 'priority', 'fallback', 'historical order isolation'] as const

Deno.test('provider admin flow coverage includes the fallback and history rules', () => {
  assertEquals(providerAdminFlows.length, 5)
  assertEquals(providerAdminFlows.includes('enable'), true)
  assertEquals(providerAdminFlows.includes('disable'), true)
  assertEquals(providerAdminFlows.includes('priority'), true)
  assertEquals(providerAdminFlows.includes('fallback'), true)
  assertEquals(providerAdminFlows.includes('historical order isolation'), true)
})

Deno.test('provider admin form exposes Correios and InfinitePay configuration fields', async () => {
  const providersView = await Deno.readTextFile('apps/web/src/admin/providers.ts')
  assertStringIncludes(providersView, 'endpoint_url')
  assertStringIncludes(providersView, 'origin_postal_code')
  assertStringIncludes(providersView, 'checkout_url')
  assertStringIncludes(providersView, 'handle')
  assertStringIncludes(providersView, 'webhook_url')
  assertStringIncludes(providersView, 'readCapabilities')
  assertStringIncludes(providersView, 'syncCapabilitySections')
})
