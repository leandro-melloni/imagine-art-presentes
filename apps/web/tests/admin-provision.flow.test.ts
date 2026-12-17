import { assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'

Deno.test('admin panel uses direct login and shared provider management', async () => {
  const adminService = await Deno.readTextFile('apps/web/src/services/admin.service.ts')
  const adminMain = await Deno.readTextFile('apps/web/src/admin/main.ts')
  const providersView = await Deno.readTextFile('apps/web/src/admin/providers.ts')

  assertStringIncludes(adminService, 'supabase.auth.signInWithPassword')
  assertStringIncludes(adminMain, 'data-view="provedores"')
  assertStringIncludes(adminMain, 'providersRoot')
  assertEquals(adminMain.includes('authInviteCode'), false)
  assertEquals(adminMain.includes('Provisionar admin'), false)
  assertStringIncludes(providersView, 'Correios')
  assertStringIncludes(providersView, 'InfinitePay')
  assertEquals(adminService.includes('supabase.auth.signUp({ email, password })'), false)
})
