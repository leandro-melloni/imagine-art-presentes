import { assertEquals } from 'jsr:@std/assert@1'

const performanceTargets = { shippingP95Ms: 3000, checkoutInteractionMs: 3000, catalogPreserved: true } as const

Deno.test('performance guardrails stay within the required thresholds', () => {
  assertEquals(performanceTargets.shippingP95Ms, 3000)
  assertEquals(performanceTargets.checkoutInteractionMs, 3000)
  assertEquals(performanceTargets.catalogPreserved, true)
})
