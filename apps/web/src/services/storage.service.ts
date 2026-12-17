import { adminSupabase } from '../lib/supabase'

export class StorageService {
  static readonly PRODUCT_BUCKET = 'product-images'

  private static sanitizeExt(file: File, fallback = 'png') {
    const ext = (file.name.split('.').pop() || fallback).toLowerCase()
    return ext.replace(/[^a-z0-9]/g, '') || fallback
  }

  private static async uploadFile(path: string, file: File): Promise<string> {
    const { error } = await adminSupabase.storage
      .from(StorageService.PRODUCT_BUCKET)
      .upload(path, file, {
        upsert: true,
        contentType: file.type || 'application/octet-stream',
        cacheControl: '3600'
      })

    if (error) throw error

    const { data } = adminSupabase.storage.from(StorageService.PRODUCT_BUCKET).getPublicUrl(path)
    return data.publicUrl
  }

  static async uploadProductImage(file: File, productId: string): Promise<string> {
    const fileExt = StorageService.sanitizeExt(file, 'jpg')
    return StorageService.uploadFile(`products/${productId}/cover.${fileExt}`, file)
  }

  static async uploadProductImages(files: File[], productId: string): Promise<string[]> {
    return Promise.all(
      files.map((file, index) => {
        const fileExt = StorageService.sanitizeExt(file, 'jpg')
        return StorageService.uploadFile(`products/${productId}/img_${Date.now()}_${index}.${fileExt}`, file)
      })
    )
  }

  static async uploadLabelTheme(file: File, productId: string): Promise<string> {
    const fileExt = StorageService.sanitizeExt(file, 'png')
    return StorageService.uploadFile(`products/${productId}/themes/${crypto.randomUUID()}.${fileExt}`, file)
  }

  static async uploadStoreLogo(file: File): Promise<string> {
    const fileExt = StorageService.sanitizeExt(file, 'png')
    return StorageService.uploadFile(`branding/logo.${fileExt}`, file)
  }

  static async uploadStoreFavicon(file: File): Promise<string> {
    const fileExt = StorageService.sanitizeExt(file, 'png')
    return StorageService.uploadFile(`branding/favicon.${fileExt}`, file)
  }

  static async uploadStoreBanner(file: File, index = 0): Promise<string> {
    const fileExt = StorageService.sanitizeExt(file, 'jpg')
    return StorageService.uploadFile(`branding/banners/${Date.now()}-${index}.${fileExt}`, file)
  }

  static async uploadHeroBanner(file: File): Promise<string> {
    const fileExt = StorageService.sanitizeExt(file, 'jpg')
    return StorageService.uploadFile(`branding/hero_banner.${fileExt}`, file)
  }
}
