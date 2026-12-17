export const currency = (value: number, currencyCode = 'BRL') =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: currencyCode }).format(Number(value || 0))

export const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char] || char))

export const normalizeText = (value = '') =>
  value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

export const today = () => new Date().toISOString().slice(0, 10)

export const uuid = () => crypto.randomUUID()


export const formatDateBR = (value?: string | null) => {
  if (!value) return ''
  const raw = String(value).trim()
  const iso = raw.slice(0, 10)
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (match) return `${match[3]}/${match[2]}/${match[1]}`
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return raw
  return new Intl.DateTimeFormat('pt-BR').format(date)
}

export const formatDateRangeLabel = (value?: string | null, fallback = '') => {
  return value ? formatDateBR(value) : fallback
}
