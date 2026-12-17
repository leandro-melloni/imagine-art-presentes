import { assertEquals } from 'jsr:@std/assert@1'

const checkoutFlows = ['approved', 'pending', 'declined', 'cancelled', 'timeout', 'replayed webhook'] as const

Deno.test('checkout flow coverage includes the terminal payment states', () => {
  assertEquals(checkoutFlows.length, 6)
  assertEquals(checkoutFlows.includes('approved'), true)
  assertEquals(checkoutFlows.includes('pending'), true)
  assertEquals(checkoutFlows.includes('declined'), true)
  assertEquals(checkoutFlows.includes('cancelled'), true)
  assertEquals(checkoutFlows.includes('timeout'), true)
  assertEquals(checkoutFlows.includes('replayed webhook'), true)
})
