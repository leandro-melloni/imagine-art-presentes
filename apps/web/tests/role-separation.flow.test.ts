import { assertEquals } from 'jsr:@std/assert@1'
import { ADMIN_ENTRY_PATH, CATALOG_ENTRY_PATH, canOpenAdminPanel, isAdminPath, isCatalogPath } from '../src/shared/role-routing.ts'

Deno.test('role separation coverage keeps admin and catalog entry points distinct', () => {
  assertEquals(ADMIN_ENTRY_PATH, './admin.html')
  assertEquals(CATALOG_ENTRY_PATH, './index.html')
  assertEquals(isAdminPath('/admin.html'), true)
  assertEquals(isCatalogPath('/index.html'), true)
  assertEquals(canOpenAdminPanel('admin'), true)
  assertEquals(canOpenAdminPanel('buyer'), false)
  assertEquals(canOpenAdminPanel('visitor'), false)
})

