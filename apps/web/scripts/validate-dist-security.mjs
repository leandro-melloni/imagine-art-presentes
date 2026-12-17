import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const distDir = path.resolve(process.cwd(), 'dist')

const forbiddenPatterns = [
  { name: 'SUPABASE_SERVICE_ROLE_KEY', pattern: /SUPABASE_SERVICE_ROLE_KEY/i },
  { name: 'service_role', pattern: /service_role/i },
  { name: 'Supabase secret key', pattern: /sb_secret_[A-Za-z0-9._-]+/i },
  { name: 'Supabase secret environment variable', pattern: /(?:import\.meta\.env\.|Deno\.env\.get\(|process\.env\.)\s*['\"]?SUPABASE_(?:SECRET|SERVICE_ROLE|PRIVATE)[A-Z0-9_]*/i }
]

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const filePath = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await filesUnder(filePath))
    else files.push(filePath)
  }
  return files
}

try {
  const files = await filesUnder(distDir)
  const findings = []

  for (const filePath of files) {
    const content = await readFile(filePath, 'utf8')
    for (const forbidden of forbiddenPatterns) {
      if (forbidden.pattern.test(content)) {
        findings.push(`${path.relative(distDir, filePath)}: ${forbidden.name}`)
      }
    }
  }

  if (findings.length > 0) {
    console.error('Publicação bloqueada: informação sensível encontrada no dist:')
    for (const finding of findings) console.error(`- ${finding}`)
    process.exit(1)
  }

  console.log(`Validação de segurança concluída: ${files.length} arquivos verificados.`)
} catch (error) {
  console.error(`Não foi possível validar o dist em ${distDir}.`, error.message)
  process.exit(1)
}
