import '../styles.css'
import { inject } from '@vercel/analytics'
import { injectSpeedInsights } from '@vercel/speed-insights'
import { CatalogService } from '../services/catalog.service'
import { AuthService } from '../auth/auth.service'
import { ProfileService } from '../services/profile.service'
import { profileView } from '../auth/profile'
import '../auth/auth.css'
import { checkoutView } from '../checkout/checkout'
import { CheckoutService } from '../checkout/checkout.service'
import { ordersView } from '../orders/orders'
import '../orders/orders.css'
import '../checkout/shipping.css'
import type { CheckoutSummary } from '../types/marketplace'
import { currency, escapeHtml, uuid, today } from '../shared/utils'
import type { CartItem, KitComponentPreview, NavButtonConfig, Order, Product, School, StoreConfig } from '../types/app'
import { buildCategoryUrl, getButtonCategory, resolveCategoryRoute } from './category-routes'
import { getLabelPersonalization, isLabelProduct, renderLabelConfigurator } from './label-configurator'

interface CatalogState {
  config: StoreConfig
  products: Product[]
  kitComponents: KitComponentPreview[]
  schools: School[]
  cart: CartItem[]
  selectedProduct: Product | null
}

const state: CatalogState = {
  config: {
    id: 1,
    loja: 'Imagine Art',
    whatsapp: '',
    mensagem: 'OlÃ¡! Gostaria de fazer este pedido:',
    moeda: 'BRL',
    banner: '',
    banner_images: [],
    delivery_lead_days: 5,
    logo_url: null,
    favicon_url: null,
    nav_buttons: []
  },
  products: [],
  kitComponents: [],
  schools: [],
  cart: [],
  selectedProduct: null
}

const app = document.querySelector<HTMLDivElement>('#app')!

let currentBannerIndex = 0
let bannerTimer: number | null = null
let detailQuantity = 1
let authSessionUserId: string | null = null
let authCreateMode = false
let authLegacyVisible = false
let checkoutDataHydratedForUser: string | null = null
let checkoutAddressSnapshot: Record<string, unknown> | null = null

const qs = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const labelProducts = () => [...state.products, ...state.kitComponents]
const kitComponent = (id: string) => state.products.find((item) => item.id === id) || state.kitComponents.find((item) => item.id === id)

function formatCatalogName(value: string) {
  return value.toLocaleLowerCase('pt-BR').replace(/\p{L}[\p{L}\p{M}]*/gu, (word) =>
    word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1))
}

function buildAuthUserDefaults(user: Awaited<ReturnType<typeof AuthService.getUser>> | null) {
  const metadata = (user?.user_metadata || {}) as Record<string, unknown>
  const email = user?.email || ''
  const fullName = String(metadata.full_name || metadata.name || metadata.fullname || '').trim()
  const username = String(metadata.username || (email ? email.split('@')[0] : '')).trim()
  const phone = String(metadata.phone || '').trim()
  return { fullName, username, phone, email }
}

function renderShell() {
  app.innerHTML = `
    <header class="top">
      <div class="brand" data-go="home">
        <div id="brandLogoCatalog"></div>
        <span style="display:none"><b id="storeNameTop">Imagine Art</b></span>
      </div>
      <nav id="headerNavButtons"></nav>
      <div class="header-actions">
        <button type="button" class="btn small" data-go="account" aria-label="Abrir minha conta">Minha conta</button>
        <button type="button" class="cart-fab hidden" id="cartFab" data-go="cart" aria-label="Abrir carrinho">
          <span class="cart-fab-icon">🛒</span>
          <span class="cart-fab-badge" id="cartFabBadge">0</span>
        </button>
        <a class="btn" id="headerWhatsappBtn" href="https://wa.me/5511911173222" target="_blank" rel="noopener">♡ Falar no WhatsApp</a>
      </div>
    </header>

    <div id="bootStatus" class="status hidden" style="max-width: 76rem; margin: 1rem auto 0; padding: 0 1rem;"></div>

    <main>
      <div id="home" class="page active">
        <section class="hero">
          <div>
            <span class="eyebrow" id="heroEyebrow">FEITO ESPECIALMENTE PARA VOCÊ</span>
            <h1 id="heroTitle">Pequenos detalhes.<br><em id="heroTitleHighlight">Grandes memórias.</em></h1>
            <p id="bannerText">Enxoval de bebê e artigos para volta às aulas personalizados, criados com cuidado para acompanhar os momentos mais especiais.</p>
            <div class="actions">
              <button class="btn" data-go="catalog">Conhecer produtos →</button>
            </div>
          </div>
          <div class="art" id="heroArtContainer">
            <div class="object obj2"><span>Helena</span></div>
            <div class="object obj1"><span>Helena ♡</span></div>
          </div>
        </section>
        <section class="section">
          <div class="section-head">
            <div>
              <span class="eyebrow" id="featuredEyebrow">OS QUERIDINHOS</span>
              <h2 id="featuredTitle">Feitos para a rotina real</h2>
            </div>
            <p>Cada peça pode receber nome e detalhes escolhidos por você.</p>
          </div>
          <div id="featured" class="grid"></div>
        </section>
        <section id="como" class="steps">
          <div>
            <span class="eyebrow">SIMPLES E ESPECIAL</span>
            <h2>Você imagina.<br>A gente cria.</h2>
          </div>
          <div>
            <div class="step">01 — Escolha seus produtos</div>
            <div class="step">02 — Personalize seu produto</div>
            <div class="step">03 — Receba tudo feito com carinho</div>
          </div>
        </section>
      </div>

      <div id="catalog" class="page">
        <section class="catalog">
          <p class="crumb"><a data-go="home">Início</a> / Todos os produtos</p>
          <div class="title">
            <h1 id="catalogTitle">Coleção <em>Completa</em></h1>
            <p id="catalogSubtitle">Escolha cada detalhe para receber o bebê com carinho.</p>
            ♡
          </div>
          <div style="display: flex; justify-content: center; margin-bottom: 20px;">
            <input class="input" id="buscaCatalogo" placeholder="Buscar produto..." style="max-width: 400px; padding: 12px 18px; border-radius: 25px; border: 1px solid var(--line);">
          </div>
          <div class="catalog-filters" role="group" aria-label="Filtrar produtos">
            <div id="filters"></div>
            <div id="collectionFilters"></div>
          </div>
          <div id="products" class="grid"></div>
        </section>
      </div>

      <div id="detail" class="page">
        <section class="detail">
          <p class="crumb" id="detailCrumb"></p>
          <div class="detail-grid">
            <div>
              <div class="photo big-photo" id="detailBigPhoto"></div>
              <div class="thumbs" id="detailThumbs"></div>
            </div>
            <div>
              <h1 id="detailTitle"></h1>
              <div class="price" id="detailPrice"></div>
              <div id="detailStock" class="stock-label hidden" style="margin-bottom: 15px;"></div>
              <p class="detail-text" id="detailDescription"></p>
              <div id="detailKitItems" class="mini hidden" style="margin-bottom:16px"></div>
              <div id="detailFormSlot">
                <div class="form" id="detailPurchaseForm">
                  <div id="detailFormInputs" style="display: flex; flex-direction: column; gap: 15px;"></div>
                  <div>
                    <label>Quantidade</label>
                    <div class="quantity">
                      <button type="button" id="btnQtyDec">−</button>
                      <b id="detail-q">1</b>
                      <button type="button" id="btnQtyInc">+</button>
                    </div>
                  </div>
                  <div class="buy">
                    <button type="button" class="btn" id="btnAddToCart">Adicionar ao carrinho</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div id="labelConfigurator" class="detail-label-configurator hidden"></div>
          <div id="detailPurchaseBelow" class="detail-purchase-below"></div>
          <section class="section" style="padding-top: 60px;">
            <h2 style="font: 32px Georgia; text-align: center; margin-bottom: 30px;">Você também pode gostar</h2>
            <div id="relatedGrid" class="grid"></div>
          </section>
        </section>
      </div>

      <div id="cart" class="page">
        <section class="catalog">
          <p class="crumb"><a data-go="home">Início</a> / Seu carrinho</p>
          <div class="title">
            <h1>Seu <em>carrinho</em></h1>
            <p>Confira os itens selecionados e finalize seu pedido com facilidade.</p>
            ♡
          </div>
          <div class="detail-grid cart-layout">
            <div class="card cart-panel">
              <h2 style="font: 24px Georgia; margin-top: 0; margin-bottom: 20px; color: var(--ink);">Itens do pedido</h2>
              <div class="table-wrap" style="border: 1px solid var(--line); border-radius: 8px;">
                <table>
                  <thead>
                    <tr>
                      <th>Produto</th>
                      <th style="width: 60px; text-align: center;">Qtd</th>
                      <th>Personalização</th>
                      <th>Subtotal</th>
                      <th style="width: 80px; text-align: center;">Ação</th>
                    </tr>
                  </thead>
                  <tbody id="resumoPedido"></tbody>
                </table>
              </div>
            </div>
            <div class="card cart-panel">
              <h2 style="font: 24px Georgia; margin-top: 0; margin-bottom: 20px; color: var(--ink);">Dados de entrega</h2>
              <div class="form" style="grid-template-columns: 1fr; gap: 15px;">
                <div><label>Nome completo *</label><input class="input" id="cNome" placeholder="Seu nome completo"></div>
                <div><label>Telefone / WhatsApp *</label><input class="input" id="cTelefone" placeholder="(00) 00000-0000"></div>
                <div><label>E-mail (opcional)</label><input class="input" id="cEmail" placeholder="seu@email.com"></div>
                <div class="shipping-quote">
                  <label for="cCep">Informe o CEP</label>
                  <div class="toolbar">
                    <input class="input" id="cCep" inputmode="numeric" maxlength="8" placeholder="00000-000">
                    <button class="btn small" type="button" id="calculateShippingBtn">Orientar envio</button>
                  </div>
                  <div id="shippingStatus" class="status" aria-live="polite">Informe seu CEP para combinarmos o envio pelo WhatsApp.</div>
                  <div id="shippingOptions"></div>
                </div>
                <div class="card" style="padding:16px; background:#fff8f6; border:1px solid var(--line); border-radius:12px;">
                  <div class="toolbar" style="justify-content:space-between; margin-bottom:8px;">
                    <span class="mini">Subtotal</span>
                    <strong id="cartSubtotalValue">R$ 0,00</strong>
                  </div>
                  <div class="toolbar" style="justify-content:space-between; padding-top:10px; border-top:1px solid var(--line);">
                    <span class="mini">Total</span>
                    <strong id="cartTotalValue">R$ 0,00</strong>
                  </div>
                </div>
                <div><label>Observações gerais</label><input class="input" id="cObs" placeholder="Ex: Prazo, detalhes de entrega, etc."></div>
                <div id="orderStatus" class="status hidden"></div>
                <button class="btn" id="saveAndSendBtn" style="width: 100%; margin-top: 15px; padding: 15px; font-weight: bold; font-size: 15px;">Salvar pedido e enviar no WhatsApp</button>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div id="account" class="page">
        <section class="catalog">
          <p class="crumb"><a data-go="home">Início</a> / Minha conta</p>
          <div class="title"><h1>Minha <em>conta</em></h1><p>Gerencie seu acesso e seus dados de entrega.</p></div>
          <div id="accountContent" class="account-content"></div>
        </section>
      </div>
    </main>

    <div class="image-zoom-modal hidden" id="imageZoomModal" role="dialog" aria-modal="true" aria-hidden="true" aria-label="Imagem ampliada do produto">
      <div class="image-zoom-backdrop" data-role="close-image-zoom"></div>
      <div class="image-zoom-content">
        <button type="button" class="image-zoom-close" data-role="close-image-zoom" aria-label="Fechar imagem ampliada">&times;</button>
        <img class="image-zoom-img" id="imageZoomImg" alt="">
        <div class="image-zoom-caption" id="imageZoomCaption"></div>
      </div>
    </div>
  `
}

function setAuthStatus(message: string, type: 'ok' | 'warn' | 'error' = 'ok') {
  const el = qs<HTMLDivElement>('authStatus')
  if (!el) return
  el.textContent = message
  el.className = `status ${type}`
}

function setStatus(message: string, type: 'ok' | 'warn' | 'error' = 'ok') {
  const el = qs<HTMLDivElement>('bootStatus') || qs<HTMLDivElement>('orderStatus') || qs<HTMLDivElement>('authStatus')
  if (!el) return
  el.className = `status ${type}`
  el.textContent = message
  el.classList.remove('hidden')
}

function getCartSubtotal() {
  return state.cart.reduce((sum, item) => sum + item.sale_price * item.qtd, 0)
}

function getCartTotal() {
  return getCartSubtotal()
}

function getWhatsappNumber() {
  return (state.config.whatsapp || '5511911173222').replace(/\D/g, '')
}

function getHeroBannerImages() {
  const images = [
    ...(state.config.hero_banner_url ? [state.config.hero_banner_url] : []),
    ...(Array.isArray(state.config.banner_images) ? state.config.banner_images : [])
  ].filter(Boolean)
  return [...new Set(images)]
}

function stopBannerTimer() {
  if (bannerTimer !== null) {
    window.clearInterval(bannerTimer)
    bannerTimer = null
  }
}

function startBannerTimer() {
  stopBannerTimer()
  const images = getHeroBannerImages()
  if (images.length <= 1) return
  bannerTimer = window.setInterval(() => {
    currentBannerIndex = (currentBannerIndex + 1) % images.length
    renderPromoBanner()
  }, 5000)
}

function changePromoBanner(direction: -1 | 1) {
  const images = getHeroBannerImages()
  if (!images.length) return
  currentBannerIndex = (currentBannerIndex + direction + images.length) % images.length
  renderPromoBanner()
}

function renderPromoBanner() {
  const container = qs<HTMLDivElement>('heroArtContainer')
  const bannerText = qs<HTMLParagraphElement>('bannerText')
  if (bannerText) bannerText.textContent = state.config.banner || 'Enxoval de bebê e artigos para volta às aulas personalizados, criados com cuidado para acompanhar os momentos mais especiais.'
  if (!container) return

  const images = getHeroBannerImages()
  if (!images.length) {
    container.innerHTML = `
      <div class="object obj2"><span>Helena</span></div>
      <div class="object obj1"><span>Helena ♡</span></div>
    `
    stopBannerTimer()
    return
  }

  if (currentBannerIndex >= images.length) currentBannerIndex = 0
  const activeImage = images[currentBannerIndex]
  container.innerHTML = `
    <div class="hero-banner-frame" style="position:relative; width:100%; height:100%; min-height:320px; border-radius:28px; overflow:hidden; border:1px solid var(--line); box-shadow:var(--shadow); background:#fff;">
      <img src="${escapeHtml(activeImage)}" alt="Banner principal" style="width:100%; height:100%; object-fit:cover; display:block;">
    </div>
  `
  startBannerTimer()
}

function setInputValue(input: HTMLInputElement | null, value: string, force = false) {
  if (!input) return
  if (force || !input.value.trim()) input.value = value
}

function normalizeFieldLabel(value = '') {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function getDetailCustomizationFields(product: Product) {
  const fields: Array<{ key: string; label: string; type: 'text' | 'select'; options?: string[] }> = []
  const addedLabels = new Set<string>()
  const addField = (field: { key: string; label: string; type: 'text' | 'select'; options?: string[] }) => {
    const normalized = normalizeFieldLabel(field.label)
    if (!normalized || addedLabels.has(normalized)) return
    addedLabels.add(normalized)
    fields.push(field)
  }

  if (Array.isArray(product.custom_fields)) {
    product.custom_fields
      .map((field) => field.trim())
      .filter(Boolean)
      .forEach((field, index) => {
        const normalized = normalizeFieldLabel(field)
        if (isLabelProduct(product, labelProducts()) && ['tema', 'cor'].includes(normalized)) return
        const isSchoolField = product.requires_school && ['nome da escola', 'escola', 'nome da crianca', 'nome da criança', 'turma', 'turma sala', 'turma / sala', 'sala'].includes(normalized)
        if (isSchoolField) return
        addField({ key: `custom_${index}`, label: field, type: 'text' })
      })
  }

  if (product.has_sizes) {
    addField({ key: 'size', label: 'Tamanho', type: 'select', options: ['P', 'M', 'G'] })
  }

  if (product.requires_school) {
    addField({ key: 'school_name', label: 'Nome da escola', type: 'select', options: state.schools.filter((school) => school.active !== false).map((school) => school.name) })
    addField({ key: 'child_name', label: 'Nome da criança', type: 'text' })
    addField({ key: 'classroom', label: 'Turma / Sala', type: 'text' })
  }

  return fields
}

function renderDetailCustomizationFields(product: Product) {
  const container = qs<HTMLDivElement>('detailFormInputs')
  if (!container) return
  const fields = getDetailCustomizationFields(product)
  if (!fields.length) {
    container.innerHTML = '<div class="mini">Sem opções extras de personalização para este produto.</div>'
    return
  }

  container.innerHTML = `
    <div class="mini" style="margin-bottom: 2px;">Personalize seu produto com os campos abaixo.</div>
    ${fields.map((field) => {
      if (field.type === 'select' && field.options) {
        return `
          <label>${escapeHtml(field.label)}
            <select class="input" data-detail-field="${escapeHtml(field.key)}">
              <option value="">Selecione</option>
              ${field.options.map((option) => `<option value="${escapeHtml(option)}">${escapeHtml(option)}</option>`).join('')}
            </select>
          </label>
        `
      }
      return `
        <label>${escapeHtml(field.label)}
          <input class="input" data-detail-field="${escapeHtml(field.key)}" placeholder="${escapeHtml(field.label)}">
        </label>
      `
    }).join('')}
  `
}

function buildDetailPersonalization(product: Product) {
  const fields = getDetailCustomizationFields(product)
  const parts: string[] = []

  for (const field of fields) {
    const input = document.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-detail-field="${field.key}"]`)
    const value = input?.value.trim() || ''
    if (!value) continue
    parts.push(`${field.label}: ${value}`)
  }
  return parts.join(' | ')
}

async function hydrateCheckoutCustomerData(force = false) {
  const session = await AuthService.getSession()
  const userId = session?.user.id ?? null
  if (!userId) {
    checkoutDataHydratedForUser = null
    checkoutAddressSnapshot = null
    return
  }
  if (!force && checkoutDataHydratedForUser === userId) return

  const [profileResult, addressesResult] = await Promise.allSettled([
    ProfileService.getProfile(),
    ProfileService.listAddresses()
  ])

  const profile = profileResult.status === 'fulfilled' ? profileResult.value : null
  const addresses = addressesResult.status === 'fulfilled' ? addressesResult.value : []
  const defaultAddress = addresses.find((address) => address.is_default) || addresses[0] || null
  const authUser = await AuthService.getUser().catch(() => null)
  const defaults = buildAuthUserDefaults(authUser)
  checkoutAddressSnapshot = defaultAddress
    ? {
      label: defaultAddress.label || null,
      recipient_name: defaultAddress.recipient_name || profile?.full_name || defaults.fullName || '',
      cep: defaultAddress.postal_code || '',
      postal_code: defaultAddress.postal_code || '',
      street: defaultAddress.street || '',
      number: defaultAddress.number || '',
      complement: defaultAddress.complement || '',
      neighborhood: defaultAddress.district || '',
      district: defaultAddress.district || '',
      city: defaultAddress.city || '',
      state: defaultAddress.state || '',
      country: defaultAddress.country || 'BR'
    }
    : null

  setInputValue(qs<HTMLInputElement>('cNome'), profile?.full_name || defaults.fullName, force)
  setInputValue(qs<HTMLInputElement>('cTelefone'), profile?.phone || defaults.phone, force)
  setInputValue(qs<HTMLInputElement>('cEmail'), profile?.email || defaults.email, force)
  setInputValue(qs<HTMLInputElement>('cCep'), defaultAddress?.postal_code || '', force)

  checkoutDataHydratedForUser = userId
}

async function calculateShipping() {
  const status = qs<HTMLDivElement>('shippingStatus')
  const options = qs<HTMLDivElement>('shippingOptions')
  if (!status || !options) return
  status.textContent = 'O modo de envio será combinado com o cliente pelo WhatsApp.'
  options.innerHTML = ''
}

function updateSummary() {
  const countEl = qs('cartFabBadge')
  const fab = qs('cartFab')
  const totalQty = state.cart.reduce((sum, item) => sum + item.qtd, 0)
  if (countEl) countEl.textContent = String(totalQty)
  if (fab) fab.classList.toggle('hidden', totalQty === 0)
}

function renderCartTotals() {
  const subtotal = getCartSubtotal()
  const subtotalEl = qs<HTMLElement>('cartSubtotalValue')
  const totalEl = qs<HTMLElement>('cartTotalValue')
  if (subtotalEl) subtotalEl.textContent = currency(subtotal, state.config.moeda)
  if (totalEl) totalEl.textContent = currency(subtotal, state.config.moeda)
}

function renderAuthGuestView() {
  const container = qs<HTMLDivElement>('accountContent')
  if (!container) return
  container.innerHTML = `
    <div class="detail-grid">
      <div class="card form" style="padding:24px;grid-template-columns:1fr">
        <h2 id="authTitle">Entrar</h2>
        <button class="btn" type="button" id="authGoogle">Continuar com Google</button>
        <button class="btn small" type="button" id="authLegacyToggle" style="margin-top:8px;">Usar e-mail e senha</button>
        <div id="authLegacy" class="hidden" style="margin-top:14px;">
          <div class="mini" style="text-align:center; margin: 4px 0 8px;">ou use e-mail e senha</div>
          <form id="authForm" class="form" style="grid-template-columns:1fr">
            <label>E-mail<input class="input" id="authEmail" type="email" autocomplete="email" required></label>
            <label>Senha<input class="input" id="authPassword" type="password" autocomplete="current-password" required></label>
            <div id="authExtra" class="hidden">
              <label>Nome completo<input class="input" id="authName" autocomplete="name"></label>
              <label>Usuário<input class="input" id="authUsername" autocomplete="username"></label>
              <label>Telefone<input class="input" id="authPhone" autocomplete="tel"></label>
            </div>
            <button class="btn" type="submit" id="authSubmit">Entrar</button>
            <button class="btn small" type="button" id="authToggle">Criar conta</button>
            <button class="btn small" type="button" id="authRecovery">Esqueci minha senha</button>
          </form>
        </div>
        <div id="authStatus" class="status" aria-live="polite" style="margin-top:12px;"></div>
      </div>
      <div class="card" style="padding:24px">
        <h2>Privacidade</h2>
        <p>Seus dados são usados para autenticação, entrega e atendimento do pedido.</p>
        <p>Não informe senhas ou dados de cartão nas observações do pedido.</p>
      </div>
    </div>
  `
}

function renderAccountLoggedInView(message = 'Sessão ativa.') {
  const container = qs<HTMLDivElement>('accountContent')
  if (!container) return
  container.innerHTML = `
    <div id="profileView"></div>
  `
  const profileRoot = container.querySelector<HTMLElement>('#profileView')
  if (profileRoot) {
    profileRoot.addEventListener('account-logout-request', () => void handleLogout())
    profileView(profileRoot)
  }
  void hydrateCheckoutCustomerData(true)
}

function renderAccountContent(userId: string | null, message?: string) {
  authSessionUserId = userId
  if (userId) {
    renderAccountLoggedInView(message)
  } else {
    renderAuthGuestView()
    updateAuthForm()
    bindAuthEvents()
  }
}

function updateAuthForm() {
  const title = qs('authTitle')
  const extra = qs('authExtra')
  const submit = qs<HTMLButtonElement>('authSubmit')
  const toggle = qs<HTMLButtonElement>('authToggle')
  const legacy = qs<HTMLDivElement>('authLegacy')
  const legacyToggle = qs<HTMLButtonElement>('authLegacyToggle')
  if (!title && !extra && !submit && !toggle && !legacy && !legacyToggle) return
  if (title) title.textContent = authCreateMode ? 'Criar conta' : 'Entrar'
  legacy?.classList.toggle('hidden', !authLegacyVisible)
  if (legacyToggle) legacyToggle.textContent = authLegacyVisible ? 'Ocultar e-mail e senha' : 'Usar e-mail e senha'
  extra?.classList.toggle('hidden', !authCreateMode)
  if (submit) submit.textContent = authCreateMode ? 'Criar conta' : 'Entrar'
  if (toggle) toggle.textContent = authCreateMode ? 'Já tenho uma conta' : 'Criar conta'
}

async function submitAuthForm(event: SubmitEvent) {
  event.preventDefault()
  const email = qs<HTMLInputElement>('authEmail').value.trim()
  const password = qs<HTMLInputElement>('authPassword').value
  try {
    if (authCreateMode) {
      await AuthService.signUp(email, password, {
        full_name: qs<HTMLInputElement>('authName').value.trim(),
        username: qs<HTMLInputElement>('authUsername').value.trim(),
        phone: qs<HTMLInputElement>('authPhone').value.trim()
      })
      setAuthStatus('Conta criada. Confirme seu e-mail para entrar.', 'ok')
    } else {
      await AuthService.signIn(email, password)
      const session = await AuthService.getSession().catch(() => null)
      renderAccountContent(session?.user.id ?? null, 'Sessão ativa.')
    }
  } catch (error) {
    setAuthStatus(error instanceof Error ? error.message : 'Não foi possível concluir.', 'error')
  }
}

async function signInWithGoogle() {
  try {
    await AuthService.signInWithGoogle()
  } catch (error) {
    setAuthStatus(error instanceof Error ? error.message : 'Não foi possível iniciar o login com Google.', 'error')
  }
}

async function handleLogout() {
  try {
    await AuthService.signOut()
    authCreateMode = false
    renderAccountContent(null)
    setAuthStatus('Sessão encerrada.', 'ok')
  } catch (error) {
    setAuthStatus(error instanceof Error ? error.message : 'Não foi possível encerrar a sessão.', 'error')
  }
}

function bindAuthEvents() {
  qs<HTMLButtonElement>('authLegacyToggle')?.addEventListener('click', () => {
    authLegacyVisible = !authLegacyVisible
    updateAuthForm()
  })
  qs<HTMLFormElement>('authForm')?.addEventListener('submit', (event) => void submitAuthForm(event))
  qs<HTMLButtonElement>('authGoogle')?.addEventListener('click', () => void signInWithGoogle())
  qs<HTMLButtonElement>('authToggle')?.addEventListener('click', () => {
    authCreateMode = !authCreateMode
    updateAuthForm()
  })
  qs<HTMLButtonElement>('authRecovery')?.addEventListener('click', async () => {
    try {
      await AuthService.sendPasswordRecovery(qs<HTMLInputElement>('authEmail').value.trim())
      setAuthStatus('Se o e-mail estiver cadastrado, enviaremos as instruções.', 'ok')
    } catch (error) {
      setAuthStatus(error instanceof Error ? error.message : 'Não foi possível processar.', 'error')
    }
  })
}
function bindEvents() {
  document.addEventListener('change', (event) => {
    const target = event.target
    if (!(target instanceof HTMLSelectElement)) return
    if (target.id === 'categoryFilter') {
      setSelectedCategory(target.value)
      qs('categoryFilter')?.focus()
    }
    if (target.id === 'collectionFilter') {
      setSelectedCollection(target.value)
      qs('collectionFilter')?.focus()
    }
  })

  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement

    // Zoom
    const zoomTarget = target.closest<HTMLElement>('[data-role="zoom-image"]')
    if (zoomTarget) {
      const src = zoomTarget.dataset.src || ''
      if (src) openImageZoom(src, zoomTarget.dataset.name || '')
      return
    }
    const closeZoomTarget = target.closest<HTMLElement>('[data-role="close-image-zoom"]')
    if (closeZoomTarget) {
      closeImageZoom()
      return
    }

    // NavegaÃ§Ãµes Gerais (`data-go` e `data-go-cat` e `data-cat-link`)
    const goTarget = target.closest<HTMLElement>('[data-go]')
    if (goTarget) {
      const pageId = goTarget.dataset.go || 'home'
      const anchor = goTarget.dataset.anchor
      go(pageId, anchor)
      return
    }

    const goCatTarget = target.closest<HTMLElement>('[data-go-cat]')
  if (goCatTarget) {
      const cat = goCatTarget.dataset.goCat || ''
      setSelectedCategory(cat, false)
      updateCategoryUrl(cat, false, Number(goCatTarget.dataset.navIndex))
      go('catalog', undefined, false)
      return
    }

    const catTarget = target.closest<HTMLElement>('[data-category]')
    if (catTarget) {
      const cat = catTarget.dataset.category || ''
      setSelectedCategory(cat)
      return
    }

    const collectionTarget = target.closest<HTMLElement>('[data-collection]')
    if (collectionTarget) {
      const collection = collectionTarget.dataset.collection || ''
      setSelectedCollection(collection)
      return
    }

    const catLinkTarget = target.closest<HTMLElement>('[data-cat-link]')
  if (catLinkTarget) {
      const cat = catLinkTarget.dataset.catLink || ''
      setSelectedCategory(cat)
      go('catalog', undefined, false)
      return
    }

    // Detalhe de Produto ao clicar no card
    const detailTarget = target.closest<HTMLElement>('.view-detail-link')
    if (detailTarget) {
      const id = detailTarget.dataset.id
      if (id) showProductDetail(id)
      return
    }

    // Cliques em miniaturas de fotos do detalhe
    const thumbTarget = target.closest<HTMLElement>('[data-role="detail-thumb"]')
    if (thumbTarget) {
      document.querySelectorAll('#detailThumbs .thumb-item').forEach((item) => item.classList.remove('active'))
      thumbTarget.classList.add('active')

      const src = thumbTarget.dataset.src || ''
      const bigPhotoEl = qs<HTMLDivElement>('detailBigPhoto')
      const bigPhotoImg = document.querySelector('#detailBigPhoto img') as HTMLImageElement | null
      const thumbImg = thumbTarget.querySelector('img')

      if (bigPhotoEl && bigPhotoImg && src) {
        bigPhotoImg.src = src
        bigPhotoEl.setAttribute('data-src', src)
        if (thumbImg) {
          bigPhotoImg.style.filter = thumbImg.style.filter || 'none'
        }
      }
      return
    }

    // Banner carrossel
    const bannerControl = target.closest<HTMLElement>('[data-role="banner-prev"], [data-role="banner-next"], [data-role="banner-dot"]')
    if (bannerControl) {
      const bannerRole = bannerControl.dataset.role
      if (bannerRole === 'banner-prev') changePromoBanner(-1)
      if (bannerRole === 'banner-next') changePromoBanner(1)
      if (bannerRole === 'banner-dot') {
        currentBannerIndex = Number(bannerControl.dataset.index || 0)
        renderPromoBanner()
      }
      return
    }

    // RemoÃ§Ã£o do carrinho
    const role = target.dataset.role
    const id = target.dataset.id
    if (role === 'remove-cart' && id) {
      state.cart = state.cart.filter((item) => item.id !== id)
      renderCart()
    }
  })

  // Evento Qtd no Detalhe do Produto
  const decBtn = qs('btnQtyDec')
  const incBtn = qs('btnQtyInc')
  if (decBtn && incBtn) {
    decBtn.addEventListener('click', () => {
      detailQuantity = Math.max(1, detailQuantity - 1)
      qs('detail-q').textContent = String(detailQuantity)
    })
    incBtn.addEventListener('click', () => {
      const product = state.selectedProduct
      const alreadyInCart = product ? state.cart.filter((item) => item.productId === product.id).reduce((sum, item) => sum + Number(item.qtd || 0), 0) : 0
      const availableStock = product ? getAvailableStock(product) - alreadyInCart : 0
      detailQuantity = Math.max(1, Math.min(detailQuantity + 1, availableStock))
      qs('detail-q').textContent = String(detailQuantity)
      if (product && Number.isFinite(availableStock) && detailQuantity >= availableStock) {
        alert(`Quantidade mÃ¡xima disponÃ­vel em estoque: ${availableStock} unidade(s).`)
      }
    })
  }

  // Eventos de BotÃµes na Detalhe
  qs('btnAddToCart')?.addEventListener('click', addToCart)

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeImageZoom()
    if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLElement && event.target.matches('[data-role="zoom-image"]')) {
      event.preventDefault()
      const src = event.target.dataset.src || ''
      if (src) openImageZoom(src, event.target.dataset.name || '')
    }
  })

  const buscaInput = qs<HTMLInputElement>('buscaCatalogo')
  if (buscaInput) {
    buscaInput.addEventListener('input', () => {
      renderCatalog()
    })
  }

  qs<HTMLButtonElement>('calculateShippingBtn')?.addEventListener('click', () => void calculateShipping())
  qs<HTMLButtonElement>('saveAndSendBtn')?.addEventListener('click', () => void saveAndSend())

  window.addEventListener('popstate', () => {
    syncRouteFromLocation()
  })
}

let selectedCategory = ''
let selectedCollection = ''
let categoryFilterInitialized = false

function getBasePath() {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '')
  return base === '' ? '' : base
}

function getRelativePathname() {
  const base = getBasePath()
  let pathname = window.location.pathname || '/'
  if (base && base !== '/' && pathname.startsWith(base)) pathname = pathname.slice(base.length) || '/'
  return pathname.startsWith('/') ? pathname : `/${pathname}`
}

function getCategoryFromUrl(categories: string[]) {
  return resolveCategoryRoute(getRelativePathname(), categories, getNavButtons())?.category ?? null
}

function getDefaultCategory(categories: string[]) {
  return categories[0] || ''
}

function updateCategoryUrl(category: string, replace = false, buttonIndex?: number) {
  const url = buildCategoryUrl(category, getNavButtons(), getBasePath(), buttonIndex)
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (current === url) return
  window.history[replace ? 'replaceState' : 'pushState']({ category }, '', url)
}

function getSortedCategories() {
  return [...new Set(state.products.map((item) => item.category || 'Sem categoria'))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

function getSortedCollections() {
  const allowedCategories = (selectedCategory || '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
  const products = allowedCategories.length
    ? state.products.filter((item) => allowedCategories.includes(item.category || 'Sem categoria'))
    : state.products
  return [...new Set(products.map((item) => String(item.collection || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

function applyCategoryFromUrl(useDefault = false) {
  const categories = getSortedCategories()
  const categoryFromUrl = getCategoryFromUrl(categories)
  selectedCategory = categoryFromUrl || (useDefault ? getDefaultCategory(categories) : '')
  categoryFilterInitialized = true
  if (useDefault && selectedCategory && !categoryFromUrl) updateCategoryUrl(selectedCategory, true)
  renderHeaderNavButtons()
}

function buildCategoryFilter() {
  const list = qs<HTMLDivElement>('filters')
  if (!list) return
  const categories = getSortedCategories()
  if (!categoryFilterInitialized) applyCategoryFromUrl(false)
  // Header navigation can select several categories at once.
  const groupedCategory = selectedCategory && !categories.includes(selectedCategory)
    ? `<option value="${escapeHtml(selectedCategory)}" selected>${escapeHtml(formatCatalogName(getNavButtonLabelForCategory(selectedCategory) || selectedCategory))}</option>`
    : ''
  list.innerHTML = `
    <label for="categoryFilter">Categorias</label>
    <select id="categoryFilter">
      <option value="" ${!selectedCategory ? 'selected' : ''}>Todas as categorias</option>
      ${groupedCategory}
      ${categories.map((category) => `
        <option value="${escapeHtml(category)}" ${category === selectedCategory ? 'selected' : ''}>
          ${escapeHtml(formatCatalogName(category))}
        </option>
      `).join('')}
    </select>
  `
}

function buildCollectionFilter() {
  const list = qs<HTMLDivElement>('collectionFilters')
  if (!list) return
  const collections = getSortedCollections()
  list.hidden = !collections.length
  if (!collections.length) {
    list.innerHTML = ''
    return
  }
  list.innerHTML = `
    <label for="collectionFilter">Coleções</label>
    <select id="collectionFilter">
      <option value="" ${!selectedCollection ? 'selected' : ''}>Todas as coleções</option>
      ${collections.map((collection) => `
        <option value="${escapeHtml(collection)}" ${collection === selectedCollection ? 'selected' : ''}>
          ${escapeHtml(formatCatalogName(collection))}
        </option>
      `).join('')}
    </select>
  `
}

function getNavButtonLabelForCategory(category: string) {
  const targetCategory = category.trim()
  if (!targetCategory) return ''

  for (const button of getNavButtons()) {
    const categoryValue = getButtonCategory(button)
    if (categoryValue === targetCategory) return button.label.trim()
  }

  return ''
}

function getCatalogPresentation(category: string) {
  const cleanedCategory = category.trim()
  if (!cleanedCategory) {
    return {
      titleHtml: 'Coleção <em>Completa</em>',
      subtitle: 'Escolha cada detalhe para receber o bebê com carinho.'
    }
  }

  const navLabel = formatCatalogName(getNavButtonLabelForCategory(cleanedCategory))
  if (navLabel) {
    return {
      titleHtml: `Coleção: <em>${escapeHtml(navLabel)}</em>`,
      subtitle: `Confira todas as peças exclusivas da coleção ${navLabel} personalizadas.`
    }
  }

  const categories = cleanedCategory.split(',').map((item) => formatCatalogName(item.trim())).filter(Boolean)
  const fallbackLabel = categories.length <= 1
    ? formatCatalogName(cleanedCategory)
    : `${categories.slice(0, 2).join(' e ')}${categories.length > 2 ? ' +' : ''}`

  if (fallbackLabel.length <= 28) {
    return {
      titleHtml: `Coleção: <em>${escapeHtml(fallbackLabel)}</em>`,
      subtitle: `Confira todas as peças exclusivas de ${fallbackLabel} personalizadas.`
    }
  }

  return {
    titleHtml: 'Coleção: <em>Personalizada</em>',
    subtitle: 'Confira as peças exclusivas desta coleção personalizadas.'
  }
}

function setSelectedCategory(category: string, updateUrl = true) {
  selectedCategory = category || ''
  selectedCollection = ''
  categoryFilterInitialized = true
  if (updateUrl) updateCategoryUrl(selectedCategory)
  buildCategoryFilter()
  buildCollectionFilter()
  renderHeaderNavButtons()
  const titleEl = qs('catalogTitle')
  const subtitleEl = qs('catalogSubtitle')
  if (titleEl && subtitleEl) {
    const presentation = getCatalogPresentation(selectedCategory)
    titleEl.innerHTML = presentation.titleHtml
    subtitleEl.textContent = presentation.subtitle
  }
  renderCatalog()
}

function setSelectedCollection(collection: string) {
  selectedCollection = collection || ''
  buildCollectionFilter()
  renderCatalog()
}

function getPageFromLocation() {
  const pathname = getRelativePathname()
  if (pathname === '/' || pathname === '/home') return 'home'
  if (pathname.startsWith('/categoria/')) return 'catalog'
  if (resolveCategoryRoute(pathname, getSortedCategories(), getNavButtons())) return 'catalog'
  if (pathname === '/catalog' || pathname === '/detail' || pathname === '/cart' || pathname === '/account' || pathname === '/orders' || pathname === '/checkout') {
    return pathname.slice(1)
  }
  return 'home'
}

function activatePage(pageId: string) {
  document.querySelectorAll<HTMLDivElement>('.page').forEach((p) => p.classList.remove('active'))
  const targetPage = qs<HTMLDivElement>(pageId)
  if (targetPage) targetPage.classList.add('active')
  window.scrollTo(0, 0)
}

function syncRouteFromLocation() {
  const categories = getSortedCategories()
  const categoryFromUrl = getCategoryFromUrl(categories)
  const pageId = getPageFromLocation()
  const effectivePageId = pageId === 'detail' && !state.selectedProduct ? 'catalog' : pageId

  selectedCategory = categoryFromUrl || ''
  selectedCollection = ''
  categoryFilterInitialized = true

  buildCategoryFilter()
  buildCollectionFilter()
  renderHeaderNavButtons()
  activatePage(effectivePageId)

  if (effectivePageId === 'catalog') {
    setSelectedCategory(selectedCategory, false)
  } else if (effectivePageId === 'home') {
    renderFeatured()
  } else if (effectivePageId === 'cart') {
    renderCart()
  } else if (effectivePageId === 'account') {
    renderAccountContent(authSessionUserId)
  } else if (effectivePageId === 'orders') {
    renderAccountContent(authSessionUserId)
  } else if (effectivePageId === 'checkout') {
    checkoutView(qs<HTMLDivElement>('checkoutMount'), state.cart)
  }
}

function getFilteredProducts() {
  const searchEl = qs<HTMLInputElement>('buscaCatalogo')
  const search = searchEl ? searchEl.value.trim().toLowerCase() : ''
  const categoryFilter = (selectedCategory || '').trim()
  const collectionFilter = (selectedCollection || '').trim()
  const allowedCategories = categoryFilter ? categoryFilter.split(',').map((c) => c.trim()).filter(Boolean) : []
  return state.products.filter((product) => {
    const matchesSearch = [product.name, product.category || '', product.collection || '', product.description || ''].join(' ').toLowerCase().includes(search)
    const prodCat = product.category || 'Sem categoria'
    const matchesCategory = allowedCategories.length === 0 || allowedCategories.includes(prodCat)
    const matchesCollection = !collectionFilter || String(product.collection || '').trim() === collectionFilter
    return product.active !== false && matchesSearch && matchesCategory && matchesCollection
  })
}

function getProductCollectionLabel(product: Product) {
  return formatCatalogName(String(product.collection || '').trim() || 'Sem coleção')
}

function getProductCategoryLabel(product: Product) {
  return formatCatalogName(String(product.category || 'Sem categoria').trim() || 'Sem categoria')
}

function getProductVisualClass(product: Product): string {
  const name = (product.name || '').toLowerCase()
  const category = (product.category || '').toLowerCase()
  if (name.includes('fralda') || category.includes('fralda')) return 'cloth'
  if (name.includes('toalha') || category.includes('toalha')) return 'towel'
  if (name.includes('necessaire') || name.includes('estojo') || category.includes('necessaire') || category.includes('estojo')) return 'case'
  if (name.includes('sacola') || name.includes('bolsa') || name.includes('mochila') || category.includes('sacola') || category.includes('bolsa')) return 'bag'
  if (name.includes('trocador') || category.includes('trocador')) return 'changer'
  return 'case'
}

function getProductImages(product: Product) {
  const images = [
    ...(product.image_url ? [product.image_url] : []),
    ...(Array.isArray(product.images) ? product.images : [])
  ].filter(Boolean)
  return [...new Set(images)]
}

function getAvailableStock(product: Product): number {
  if (product.is_kit) {
    return Math.min(...(product.kit_items || []).map((item) => {
      const component = kitComponent(item.product_id)
      if (!component) return 0
      return component.track_stock ? Math.floor(Number(component.stock_quantity || 0) / item.quantity) : Number.POSITIVE_INFINITY
    }))
  }
  return product.track_stock ? Math.max(0, Number(product.stock_quantity || 0)) : Number.POSITIVE_INFINITY
}

function renderProductDetailGallery(product: Product) {
  const images = getProductImages(product)
  const bigPhotoEl = qs<HTMLDivElement>('detailBigPhoto')
  const thumbsEl = qs<HTMLDivElement>('detailThumbs')
  if (!bigPhotoEl || !thumbsEl) return

  const visualClass = getProductVisualClass(product)
  if (!images.length) {
    bigPhotoEl.className = `photo big-photo ${visualClass}`
    bigPhotoEl.removeAttribute('data-role')
    bigPhotoEl.removeAttribute('data-src')
    bigPhotoEl.removeAttribute('data-name')
    bigPhotoEl.removeAttribute('role')
    bigPhotoEl.removeAttribute('tabindex')
    bigPhotoEl.removeAttribute('aria-label')
    bigPhotoEl.innerHTML = `<div class="prod"><span>${escapeHtml(product.name.split(' ')[0] || 'iA')}</span></div>`
    thumbsEl.innerHTML = ''
    return
  }

  bigPhotoEl.className = `photo big-photo ${visualClass} product-image-wrap clickable-image`
  bigPhotoEl.setAttribute('data-role', 'zoom-image')
  bigPhotoEl.setAttribute('data-src', images[0] || '')
  bigPhotoEl.setAttribute('data-name', product.name)
  bigPhotoEl.setAttribute('role', 'button')
  bigPhotoEl.setAttribute('tabindex', '0')
  bigPhotoEl.setAttribute('aria-label', `Ampliar imagem de ${product.name}`)
  bigPhotoEl.innerHTML = `<img src="${escapeHtml(images[0])}" alt="${escapeHtml(product.name)}" class="product-image"><span class="image-zoom-hint">Clique para ampliar</span>`
  thumbsEl.innerHTML = images.length > 1
    ? images.map((src, index) => `
      <button type="button" class="thumb-item ${index === 0 ? 'active' : ''}" data-role="detail-thumb" data-src="${escapeHtml(src)}" aria-label="Imagem ${index + 1} de ${escapeHtml(product.name)}">
        <img src="${escapeHtml(src)}" alt="${escapeHtml(product.name)} - miniatura ${index + 1}" style="width:100%; height:100%; object-fit:cover; border-radius:16px;">
      </button>
    `).join('')
    : ''
}

function getRelatedProducts(product: Product, limit = 4) {
  const collection = (product.collection || '').trim().toLowerCase()
  const category = (product.category || '').trim().toLowerCase()
  const pool = state.products.filter((item) => item.active !== false && item.id !== product.id)
  const sameCollection = collection
    ? pool.filter((item) => (item.collection || '').trim().toLowerCase() === collection)
    : []
  const sameCategory = category
    ? pool.filter((item) => (item.category || '').trim().toLowerCase() === category && !sameCollection.some((related) => related.id === item.id))
    : []
  const remaining = pool.filter((item) => !sameCollection.some((related) => related.id === item.id) && !sameCategory.some((related) => related.id === item.id))
  return [...sameCollection, ...sameCategory, ...remaining].slice(0, limit)
}

function renderRelatedProducts(product: Product) {
  const container = qs<HTMLDivElement>('relatedGrid')
  if (!container) return
  const related = getRelatedProducts(product, 4)
  if (!related.length) {
    container.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--muted);">Novidades em breve! ♡</p>'
    return
  }
  container.innerHTML = related.map(card).join('')
}

function card(product: Product) {
  const visualClass = getProductVisualClass(product)
  const isPersonalizable = (product.custom_fields && product.custom_fields.length > 0) || product.requires_school || product.has_sizes
  const mainImage = getProductImages(product)[0] || ''
  const collectionLabel = product.collection ? getProductCollectionLabel(product) : ''
  return `
    <article class="card">
      <a class="view-detail-link" data-id="${product.id}" style="cursor: pointer;">
        <div class="photo ${visualClass}">
          ${mainImage
            ? `<img src="${escapeHtml(mainImage)}" alt="${escapeHtml(product.name)}" class="product-image" style="width: 100%; height: 100%; object-fit: cover;">`
            : `<div class="prod"><span>${escapeHtml(product.name.split(' ')[0] || 'iA')}</span></div>`}
        </div>
      </a>
      <div class="sale">
        <div>
          <h3 style="font-size: 16px; margin: 12px 0 5px; line-height: 1.2;">
            <a class="view-detail-link" data-id="${product.id}" style="cursor: pointer;">${escapeHtml(product.name)}</a>
          </h3>
          ${collectionLabel ? `<small>${escapeHtml(collectionLabel)}</small>` : ''}
          ${product.is_kit ? '<small>Kit</small>' : ''}
          ${isPersonalizable ? '<small>Personalizável</small>' : ''}
          <strong style="display: block; margin-top: 6px;">${currency(product.sale_price, state.config.moeda)}</strong>
        </div>
        <button class="heart" type="button" data-role="heart-toggle" data-id="${product.id}">♡</button>
      </div>
    </article>
  `
}

function renderCatalog() {
  const grid = qs<HTMLDivElement>('products')
  if (!grid) return
  buildCollectionFilter()
  const products = getFilteredProducts()
  if (!products.length) {
    grid.innerHTML = `<div class="card" style="grid-column: 1/-1;"><strong>Nenhum produto disponível.</strong><div style="margin-top:6px;color:#6b7280">Nenhum item corresponde à busca ou categoria selecionada.</div></div>`
    return
  }
  grid.innerHTML = products.map(card).join('')
}

function renderFeatured() {
  const featuredGrid = qs<HTMLDivElement>('featured')
  if (!featuredGrid) return
  const activeProducts = state.products.filter((p) => p.active !== false).slice(0, 4)
  featuredGrid.innerHTML = activeProducts.length ? activeProducts.map(card).join('') : '<p style="grid-column: 1/-1; text-align: center; color: var(--muted);">Novidades em breve! ♡</p>'
}

function formatCartPersonalization(value: string | null | undefined): string {
  if (!value) return '—'
  return value.replace(/\s*\|\s*(?:Tipo|Cor do texto|Cor do contorno|Cor do fundo|Código do par):\s*[^|;]*/gi, '')
}

function renderCart() {
  updateSummary()
  renderCartTotals()
  const tbody = qs<HTMLTableSectionElement>('resumoPedido')
  if (!tbody) return
  if (!state.cart.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 30px; color: var(--muted);">Seu carrinho está vazio. Escolha produtos e personalize-os!</td></tr>'
    renderCartTotals()
    return
  }
  tbody.innerHTML = state.cart.map((item) => `
    <tr>
      <td data-label="Produto" style="font-weight: bold; color: var(--ink);">${escapeHtml(item.nome)}</td>
      <td data-label="Qtd" style="text-align: center;">${item.qtd}</td>
      <td data-label="Personalização" style="font-size: 13px; color: var(--muted);">${escapeHtml(formatCartPersonalization(item.personalizacao))}</td>
      <td data-label="Subtotal" style="font-weight: bold;">${currency(item.sale_price * item.qtd, state.config.moeda)}</td>
      <td data-label="Ação" style="text-align: center;"><button type="button" class="btn small danger" data-role="remove-cart" data-id="${item.id}">Remover</button></td>
    </tr>
  `).join('')
}

function applyFavicon(url?: string | null) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  if (url) link.href = url
}

function applyConfig() {
  const storeFooter = qs('storeFooterDetails')
  const whatsappNum = getWhatsappNumber()
  const whatsappLink = `https://wa.me/${whatsappNum}`
  const headerWhatsapp = qs<HTMLAnchorElement>('headerWhatsappBtn')
  if (headerWhatsapp) headerWhatsapp.href = whatsappLink
  const logoContainer = qs('brandLogoCatalog')
  const footerLogoContainer = document.getElementById('brandLogoFooter')
  const logoHtml = state.config.logo_url
    ? `<img src="${escapeHtml(state.config.logo_url)}" alt="Logo" style="width:44px; height:44px; object-fit:cover; border-radius:50%">`
    : `<span class="mark">iA</span>`
  if (logoContainer) logoContainer.innerHTML = logoHtml
  if (footerLogoContainer) footerLogoContainer.innerHTML = logoHtml
  const storeName = qs('storeNameTop')
  if (storeName) storeName.textContent = state.config.loja
  if (storeFooter) storeFooter.textContent = `imagineartpresentes.com.br • ${state.config.whatsapp || '(11) 91117-3222'}`
  applyFavicon(state.config.favicon_url)
  renderHeaderNavButtons()
  renderPromoBanner()
}

const defaultNavButtons: NavButtonConfig[] = [
  { label: 'Enxoval do bebê', category: 'Fraldas' },
  { label: 'Volta às aulas', category: 'Toalhas' }
]

function getNavButtons() {
  const navButtons = Array.isArray(state.config.nav_buttons) ? state.config.nav_buttons : []
  return navButtons.length ? navButtons : defaultNavButtons
}

function renderHeaderNavButtons() {
  const nav = qs<HTMLElement>('headerNavButtons')
  if (!nav) return

  const buttons = getNavButtons()
  nav.innerHTML = `
    ${buttons.map((button, index) => {
      const categoryValue = getButtonCategory(button)
      const isActive = categoryValue && selectedCategory === categoryValue
      return `<button type="button" class="${isActive ? 'on' : ''}" data-go-cat="${escapeHtml(categoryValue)}" data-nav-index="${index}">${escapeHtml(button.label)}</button>`
    }).join('')}
    <button type="button" data-go="home" data-anchor="como">Como funciona</button>
  `
}

function go(id: string, anchor?: string, pushState = true) {
  activatePage(id)
  if (pushState) window.history.pushState({ page: id }, '', `/${id}`)
  if (anchor) {
    setTimeout(() => {
      const anchorEl = qs<HTMLElement>(anchor)
      if (anchorEl) anchorEl.scrollIntoView({ behavior: 'smooth' })
    }, 40)
  }
}

function showProductDetail(productId: string) {
  const product = state.products.find((item) => item.id === productId)
  if (!product) return
  state.selectedProduct = product
  detailQuantity = 1
  const crumbEl = qs('detailCrumb')
  if (crumbEl) crumbEl.innerHTML = `<a data-go="home">Início</a> / <a data-go="catalog" data-cat-link="${escapeHtml(product.category || '')}">${escapeHtml(formatCatalogName(product.category || 'Produtos'))}</a> / ${escapeHtml(product.name)}`
  const titleEl = qs('detailTitle')
  if (titleEl) titleEl.textContent = product.name
  const priceEl = qs('detailPrice')
  if (priceEl) priceEl.textContent = currency(product.sale_price, state.config.moeda)
  const descEl = qs('detailDescription')
  if (descEl) descEl.textContent = product.description || 'Delicada, prática e feita com amor.'
  const kitEl = qs<HTMLDivElement>('detailKitItems')
  const kitItems = product.is_kit ? (product.kit_items || []) : []
  kitEl.classList.toggle('hidden', !kitItems.length)
  kitEl.innerHTML = kitItems.length ? `<strong>Este kit contém:</strong><ul>${kitItems.map((item) => `<li>${item.quantity}× ${escapeHtml(kitComponent(item.product_id)?.name || 'Produto indisponível')}</li>`).join('')}</ul>` : ''
  renderProductDetailGallery(product)
  renderRelatedProducts(product)
  renderDetailCustomizationFields(product)
  const labelContainer = qs<HTMLDivElement>('labelConfigurator')
  const purchaseForm = qs<HTMLDivElement>('detailPurchaseForm')
  const hasLabelPreview = isLabelProduct(product, labelProducts())
  const purchaseHost = qs<HTMLDivElement>(hasLabelPreview ? 'detailPurchaseBelow' : 'detailFormSlot')
  purchaseHost.appendChild(purchaseForm)
  if (labelContainer) {
    labelContainer.classList.toggle('hidden', !hasLabelPreview)
    if (hasLabelPreview) renderLabelConfigurator(labelContainer, product, labelProducts())
    else labelContainer.innerHTML = ''
  }
  qs('detail-q').textContent = String(detailQuantity)
  go('detail')
}

function addToCart() {
  const product = state.selectedProduct
  if (!product) return
  const inCart = state.cart.filter((item) => item.productId === product.id).reduce((sum, item) => sum + Number(item.qtd || 0), 0)
  if (getAvailableStock(product) < detailQuantity + inCart) {
    alert('Quantidade indisponível em estoque para este produto ou kit.')
    return
  }
  const labelPersonalization = isLabelProduct(product, labelProducts()) ? getLabelPersonalization(qs('labelConfigurator'), product, labelProducts()) : ''
  if (labelPersonalization === null) return
  const sizeInput = document.querySelector<HTMLSelectElement>('[data-detail-field="size"]')
  const schoolNameInput = document.querySelector<HTMLInputElement>('[data-detail-field="school_name"]')
  const childNameInput = document.querySelector<HTMLInputElement>('[data-detail-field="child_name"]')
  const classroomInput = document.querySelector<HTMLInputElement>('[data-detail-field="classroom"]')
  state.cart.push({
    id: uuid(),
    productId: product.id,
    nome: product.name,
    qtd: detailQuantity,
    sale_price: product.sale_price,
    size: sizeInput?.value.trim() || null,
    personalizacao: [labelPersonalization, buildDetailPersonalization(product)].filter(Boolean).join(' | '),
    school_name: schoolNameInput?.value.trim() || '',
    child_name: childNameInput?.value.trim() || '',
    classroom: classroomInput?.value.trim() || ''
  })
  renderCart()
}

function buildWhatsAppMessage(orderId?: string) {
  const clientName = qs<HTMLInputElement>('cNome').value.trim()
  const phone = qs<HTMLInputElement>('cTelefone').value.trim()
  const email = qs<HTMLInputElement>('cEmail').value.trim()
  const cep = qs<HTMLInputElement>('cCep').value.trim()
  const notes = qs<HTMLInputElement>('cObs').value.trim()
  const lines = state.cart.map((item, index) => {
    const personalizationLine = item.personalizacao ? `\n   Personalização: ${item.personalizacao}` : ''
    return `${index + 1}. ${item.qtd}x ${item.nome} — ${currency(item.sale_price * item.qtd, state.config.moeda)}${personalizationLine}`
  }).join('\n')
  return [
    state.config.mensagem || 'Olá! Gostaria de fazer este pedido:',
    orderId ? `Pedido #${orderId}` : '',
    '',
    '*Cliente:*',
    `Nome: ${clientName}`,
    `Telefone: ${phone}`,
    email ? `E-mail: ${email}` : '',
    cep ? `CEP: ${cep}` : '',
    notes ? `Observações: ${notes}` : '',
    '',
    '*Pedido:*',
    lines,
    '',
    `*Total:* ${currency(getCartSubtotal(), state.config.moeda)}`
  ].filter(Boolean).join('\n')
}

function renderWhatsAppFallback(whatsappUrl: string, message: string, paymentUrl?: string) {
  const el = qs<HTMLDivElement>('orderStatus')
  if (!el) return
  el.classList.remove('hidden')
  el.className = 'status ok'
  el.innerHTML = `
    <strong>Pedido salvo com sucesso!</strong><br>
    ${paymentUrl
      ? '<strong>Link de pagamento gerado.</strong> Você será redirecionado para o WhatsApp para concluir o atendimento.<br>'
      : 'Você será redirecionado para o WhatsApp para concluir o atendimento.<br>'}
    O WhatsApp deve abrir automaticamente. Se não abrir, clique nos botões abaixo.
    <div class="toolbar order-followup-actions">
      <a class="btn small" style="background:#79a889" href="${whatsappUrl}" target="_blank" rel="noopener">Abrir WhatsApp</a>
      ${paymentUrl ? `<a class="btn small" style="background:var(--ink)" href="${escapeHtml(paymentUrl)}" target="_blank" rel="noopener">Abrir pagamento</a>` : ''}
      <button class="btn small" type="button" id="copyWhatsappMessageBtn" style="background:var(--ink)">Copiar mensagem</button>
    </div>
  `
  qs<HTMLButtonElement>('copyWhatsappMessageBtn')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(message)
      setStatus('Mensagem copiada para a área de transferência!', 'ok')
    } catch {
      setStatus('Não foi possível copiar automaticamente.', 'warn')
    }
  })
}

async function saveOrder(): Promise<Order | null> {
  if (!state.cart.length) {
    setStatus('Adicione ao menos um item ao seu carrinho.', 'error')
    return null
  }
  await hydrateCheckoutCustomerData()
  const client_name = qs<HTMLInputElement>('cNome').value.trim()
  const phone = qs<HTMLInputElement>('cTelefone').value.trim()
  const email = qs<HTMLInputElement>('cEmail').value.trim()
  const notes = qs<HTMLInputElement>('cObs').value.trim()
  if (!client_name || !phone) {
    setStatus('Preencha seu Nome e Telefone de contato para finalizarmos.', 'error')
    return null
  }
  const payload = {
    client_name,
    phone,
    email: email || null,
    school_name: null,
    child_name: null,
    classroom: null,
    order_date: today(),
    payment_method: null,
    notes: notes || null,
    subtotal_amount: getCartSubtotal(),
    extra_fee: 0,
    total_amount: getCartTotal(),
    user_id: authSessionUserId,
    items: state.cart.map((item) => ({
      productId: item.productId,
      nome: item.nome,
      qtd: item.qtd,
      sale_price: item.sale_price,
      personalizacao: String(item.personalizacao || '').trim(),
      school_name: item.school_name,
      child_name: item.child_name,
      classroom: item.classroom
    })),
    address_snapshot: checkoutAddressSnapshot
  }
  setStatus('Processando pedido...', 'warn')
  const order = await CheckoutService.createOrder(payload)
  return order
}

async function saveAndSend() {
  const number = getWhatsappNumber()
  const button = qs<HTMLButtonElement>('saveAndSendBtn')
  if (button) {
    button.disabled = true
    button.textContent = 'Enviando pedido...'
  }
  try {
    const order = await saveOrder()
    if (!order) return
    let paymentUrl: string | undefined
    let paymentSummary: CheckoutSummary | null = null
    if (authSessionUserId) {
      try {
        paymentSummary = await CheckoutService.createPayment(order.id, order.id)
        paymentUrl = paymentSummary.payment_url || paymentSummary.checkout_url
      } catch {
        paymentSummary = null
      }
    }
    const msg = [
      buildWhatsAppMessage(order.id),
      paymentUrl ? `Pagamento online: ${paymentUrl}` : ''
    ].filter(Boolean).join('\n\n')
    const whatsappUrl = `https://wa.me/${number}?text=${encodeURIComponent(msg)}`
    state.cart = []
    renderCart()
    ;(['cNome', 'cTelefone', 'cEmail', 'cObs'] as const).forEach((id) => {
      const el = qs<HTMLInputElement>(id)
      if (el) el.value = ''
    })
    await hydrateCheckoutCustomerData(true)
    renderWhatsAppFallback(whatsappUrl, msg, paymentUrl)
    const isMobile = window.matchMedia('(max-width: 720px)').matches
    if (isMobile) window.location.assign(whatsappUrl)
    else window.open(whatsappUrl, '_blank', 'noopener')
    if (paymentSummary?.payment_url || paymentSummary?.checkout_url) {
      setStatus('Pedido salvo. Link de pagamento da InfinitePay gerado.', 'ok')
    } else if (authSessionUserId) {
      setStatus('Pedido salvo. Não foi possível gerar o link de pagamento agora.', 'warn')
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro ao salvar o pedido.'
    setStatus(message, 'error')
  } finally {
    if (button) {
      button.disabled = false
      button.textContent = 'Salvar pedido e enviar no WhatsApp'
    }
  }
}

function openImageZoom(src: string, name: string) {
  const modal = qs<HTMLDivElement>('imageZoomModal')
  const img = qs<HTMLImageElement>('imageZoomImg')
  const caption = qs<HTMLDivElement>('imageZoomCaption')
  if (!modal || !img || !caption) return
  img.src = src
  img.alt = name ? `Imagem ampliada de ${name}` : 'Imagem do produto'
  caption.textContent = name || ''
  modal.classList.remove('hidden')
  modal.setAttribute('aria-hidden', 'false')
  document.body.classList.add('modal-open')
}

function closeImageZoom() {
  const modal = document.getElementById('imageZoomModal') as HTMLDivElement | null
  const img = document.getElementById('imageZoomImg') as HTMLImageElement | null
  if (!modal) return
  modal.classList.add('hidden')
  modal.setAttribute('aria-hidden', 'true')
  document.body.classList.remove('modal-open')
  if (img) img.src = ''
}

function ensureMarketplacePages() {
  const main = app.querySelector('main')
  if (!main) return

  if (!qs('orders')) {
    const ordersPage = document.createElement('div')
    ordersPage.id = 'orders'
    ordersPage.className = 'page'
    ordersPage.innerHTML = `
      <section class="catalog">
        <p class="crumb"><a data-go="home">Início</a> / Meus pedidos</p>
        <div id="ordersMount"></div>
      </section>
    `
    main.appendChild(ordersPage)
    const ordersMount = ordersPage.querySelector<HTMLElement>('#ordersMount')
    if (ordersMount) ordersView(ordersMount)
  }

  if (!qs('checkout')) {
    const checkoutPage = document.createElement('div')
    checkoutPage.id = 'checkout'
    checkoutPage.className = 'page'
    checkoutPage.innerHTML = `
      <section class="catalog">
        <p class="crumb"><a data-go="home">Início</a> / Checkout</p>
        <div id="checkoutMount"></div>
      </section>
    `
    main.appendChild(checkoutPage)
    const checkoutMount = checkoutPage.querySelector<HTMLElement>('#checkoutMount')
    if (checkoutMount) checkoutView(checkoutMount, state.cart)
  }
}

async function init() {
  // Initialize Vercel Analytics
  inject()
  
  injectSpeedInsights()
  renderShell()
  ensureMarketplacePages()
  bindEvents()

  const [configResult, productsResult, schoolsResult] = await Promise.allSettled([
    CatalogService.getStoreConfig(),
    CatalogService.getProducts(),
    CatalogService.getSchools()
  ])

  const loadErrors: string[] = []
  if (configResult.status === 'fulfilled') state.config = configResult.value
  else loadErrors.push('configuração da loja')

  if (productsResult.status === 'fulfilled') {
    state.products = productsResult.value
    const visibleProductIds = new Set(state.products.map((product) => product.id))
    const needsKitComponents = state.products.some((product) => product.is_kit && (product.kit_items || []).some((item) => !visibleProductIds.has(item.product_id)))
    if (needsKitComponents) {
      try {
        state.kitComponents = await CatalogService.getKitComponentPreviews()
      } catch {
        loadErrors.push('temas dos produtos do kit')
      }
    }
  }
  else loadErrors.push('produtos')

  if (schoolsResult.status === 'fulfilled') state.schools = schoolsResult.value
  else loadErrors.push('escolas')

  applyConfig()
  buildCategoryFilter()
  buildCollectionFilter()
  renderFeatured()
  renderCatalog()
  renderCart()
  const session = await AuthService.getSession().catch(() => null)
  renderAccountContent(session?.user.id ?? null)
  AuthService.onChange((userId) => { renderAccountContent(userId) })

  if (loadErrors.length) {
    setStatus(`Alguns dados não puderam ser carregados agora: ${loadErrors.join(', ')}.`, 'warn')
  }

  syncRouteFromLocation()
}

void init().catch((error) => {
  renderShell()
  setStatus(error instanceof Error ? error.message : 'Erro ao iniciar o catÃ¡logo.', 'error')
})

