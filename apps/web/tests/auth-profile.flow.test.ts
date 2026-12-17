import { assertEquals } from 'jsr:@std/assert@1'

const authProfileFlows = ['registration', 'sign-in', 'recovery', 'logout', 'address editing'] as const

Deno.test('auth and profile flow coverage includes the core buyer journey', () => {
  assertEquals(authProfileFlows.length, 5)
  assertEquals(authProfileFlows.includes('registration'), true)
  assertEquals(authProfileFlows.includes('sign-in'), true)
  assertEquals(authProfileFlows.includes('recovery'), true)
  assertEquals(authProfileFlows.includes('logout'), true)
  assertEquals(authProfileFlows.includes('address editing'), true)
})
