import { defineConfig } from 'vite'

const repo = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? ''
const isUserPages = repo.toLowerCase() === 'lelegp11.github.io'

export default defineConfig({
  base: repo ? (isUserPages ? '/' : `/${repo}/`) : '/',
  build: {
    rollupOptions: {
      input: {
        catalog: 'index.html',
        admin: 'admin.html'
      }
    }
  }
})
