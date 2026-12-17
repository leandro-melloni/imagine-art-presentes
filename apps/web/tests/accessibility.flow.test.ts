import { assertEquals } from 'jsr:@std/assert@1'

const accessibilityChecklist = ['keyboard navigation', 'form labels', 'focus visibility', 'contrast', 'live announcements'] as const

Deno.test('frontend accessibility checklist covers the required interactions', () => {
  assertEquals(accessibilityChecklist.length, 5)
  assertEquals(accessibilityChecklist.includes('keyboard navigation'), true)
  assertEquals(accessibilityChecklist.includes('form labels'), true)
  assertEquals(accessibilityChecklist.includes('focus visibility'), true)
  assertEquals(accessibilityChecklist.includes('contrast'), true)
  assertEquals(accessibilityChecklist.includes('live announcements'), true)
})
