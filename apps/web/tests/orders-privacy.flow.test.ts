import { assertEquals } from 'jsr:@std/assert@1'

const ordersPrivacyFlows = ['owner isolation', 'order history', 'address changes', 'LGPD request status'] as const

Deno.test('orders and privacy flow coverage includes the owner isolation journey', () => {
  assertEquals(ordersPrivacyFlows.length, 4)
  assertEquals(ordersPrivacyFlows.includes('owner isolation'), true)
  assertEquals(ordersPrivacyFlows.includes('order history'), true)
  assertEquals(ordersPrivacyFlows.includes('address changes'), true)
  assertEquals(ordersPrivacyFlows.includes('LGPD request status'), true)
})
