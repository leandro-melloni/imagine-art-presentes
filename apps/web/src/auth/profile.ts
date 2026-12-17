import { currency, escapeHtml } from '../shared/utils'
import { AuthService } from './auth.service'
import { CatalogService } from '../services/catalog.service'
import { OrdersService } from '../services/orders.service'
import { ProfileService } from '../services/profile.service'

type AccountSection = 'profile' | 'addresses' | 'orders'
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

function getAuthProfileDefaults(user: Awaited<ReturnType<typeof AuthService.getUser>> | null) {
  const metadata = (user?.user_metadata || {}) as Record<string, unknown>
  const email = user?.email || ''
  return {
    full_name: String(metadata.full_name || metadata.name || metadata.fullname || '').trim(),
    username: String(metadata.username || (email ? email.split('@')[0] : '')).trim(),
    phone: String(metadata.phone || '').trim(),
    email
  }
}

function isGoogleAuthUser(user: Awaited<ReturnType<typeof AuthService.getUser>> | null) {
  if (!user) return false
  const appMetadata = (user.app_metadata || {}) as Record<string, unknown>
  if (appMetadata.provider === 'google') return true
  const providers = appMetadata.providers
  return Array.isArray(providers) && providers.includes('google')
}

const sectionMeta: Record<AccountSection, { label: string; title: string; description: string }> = {
  profile: {
    label: 'Dados',
    title: 'Dados da conta',
    description: 'Nome, usuário e telefone usados na autenticação, entrega e atendimento.'
  },
  addresses: {
    label: 'Endereço',
    title: 'Locais salvos para entrega',
    description: 'Cadastre um endereço principal e outros de apoio para agilizar o checkout.'
  },
  orders: {
    label: 'Pedidos',
    title: 'Histórico da conta',
    description: 'Resumo direto dos pedidos feitos por este usuário.'
  }
}

const formatOrderDate = (value?: string) => {
  if (!value) return 'Data indisponível'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const parseDate = (value?: string | null) => {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const getCancellationDeadline = (order: { delivered_at: string | null }) => {
  const deliveredAt = parseDate(order.delivered_at)
  if (!deliveredAt) return null
  return new Date(deliveredAt.getTime() + SEVEN_DAYS_MS)
}

const getRemainingTimeLabel = (deadline: Date) => {
  const diff = deadline.getTime() - Date.now()
  if (diff <= 0) return 'Prazo encerrado'
  const totalMinutes = Math.ceil(diff / 60000)
  const days = Math.floor(totalMinutes / (60 * 24))
  const hours = Math.floor((totalMinutes - days * 60 * 24) / 60)
  const minutes = totalMinutes - days * 60 * 24 - hours * 60
  if (days > 0) return `${days} dia(s), ${hours}h restantes`
  if (hours > 0) return `${hours}h ${minutes}m restantes`
  return `${minutes}m restantes`
}

const getOrderStatusLabel = (status: string) => {
  const normalized = status.toLowerCase()
  if (normalized === 'approved') return 'pago'
  if (normalized === 'cancelled') return 'cancelado'
  if (normalized === 'pending') return 'pendente'
  if (normalized === 'declined') return 'negado'
  if (normalized === 'failed') return 'falhou'
  return normalized || 'criado'
}

const getReceiptButton = (receiptUrl?: string | null) => {
  const url = typeof receiptUrl === 'string' ? receiptUrl.trim() : ''
  if (!url) return ''
  return `<a class="btn small" style="background:var(--ink);" href="${escapeHtml(url)}" target="_blank" rel="noopener">Ver comprovante</a>`
}

const canOpenPayment = (order: {
  payment_status?: string
  fulfillment_status?: string
  amount_paid: number
  total_amount: number
  delivered_at: string | null
}) => {
  const paymentStatus = String(order.payment_status || '').trim().toLowerCase()
  const fulfillmentStatus = String(order.fulfillment_status || '').trim().toLowerCase()
  const terminalStatuses = new Set([
    'approved', 'paid', 'pago',
    'cancelled', 'canceled', 'cancelado',
    'completed', 'finished', 'finalized', 'fulfilled', 'delivered',
    'finalizado', 'concluido', 'concluído', 'entregue'
  ])
  const total = Number(order.total_amount || 0)
  const paidInFull = total > 0 && Number(order.amount_paid || 0) >= total
  return !order.delivered_at && !paidInFull && !terminalStatuses.has(paymentStatus) && !terminalStatuses.has(fulfillmentStatus)
}

const buildWhatsappMessage = (order: { id: string; client_name: string; phone: string; email: string | null; total_amount: number; delivered_at: string | null }, action: 'cancel' | 'withdraw', currencyCode: string) => {
  const intro = action === 'withdraw'
    ? 'Solicito a desistência da compra, dentro do prazo legal de 7 dias após a entrega.'
    : 'Solicito o cancelamento do pedido antes da entrega.'
  return [
    'Olá!',
    intro,
    '',
    `Pedido: #${order.id}`,
    `Cliente: ${order.client_name}`,
    `Telefone: ${order.phone}`,
    order.email ? `E-mail: ${order.email}` : '',
    `Valor total: ${currency(Number(order.total_amount || 0), currencyCode)}`,
    order.delivered_at ? `Entregue em: ${formatOrderDate(order.delivered_at)}` : '',
    action === 'withdraw' ? 'Solicitação: desistência da compra' : 'Solicitação: cancelamento do pedido'
  ].filter(Boolean).join('\n')
}

export const profileView = (root: HTMLElement) => {
  root.innerHTML = `
    <section class="account-shell account-shell-profile" aria-labelledby="profile-title">
      <div class="account-hero">
        <div class="account-hero-copy">
          <span class="account-eyebrow">Minha conta</span>
          <h2 id="profile-title">Tudo da sua conta em um só lugar</h2>
          <p>Use a navegação lateral para alternar entre seus dados, endereços e pedidos sem poluir a tela.</p>
        </div>
      </div>

      <div class="account-layout">
        <aside class="account-sidebar section-card" aria-label="Seções da conta">
          <span class="section-kicker">Navegação</span>
          <h3>Minha conta</h3>
          <div class="account-nav" id="account-nav">
            ${(['profile', 'addresses', 'orders'] as AccountSection[]).map((section, index) => `
              <button type="button" class="account-nav-item ${index === 0 ? 'on' : ''}" data-section="${section}">
                <strong>${escapeHtml(sectionMeta[section].label)}</strong>
                <span>${escapeHtml(sectionMeta[section].description)}</span>
              </button>
            `).join('')}
          </div>
          <button type="button" class="btn small ghost account-logout" id="authLogout">Sair</button>
          <div class="account-sidebar-footnote">
            Acompanhe e atualize seus dados sem sair da mesma tela.
          </div>
        </aside>

        <div class="account-content-panel section-card" id="account-panel" aria-live="polite"></div>
      </div>
    </section>
  `

  const panel = root.querySelector<HTMLElement>('#account-panel')!
  const nav = root.querySelector<HTMLElement>('#account-nav')!
  const logoutButton = root.querySelector<HTMLButtonElement>('#authLogout')
  let currentSection: AccountSection = 'profile'
  let currentAuthUser: Awaited<ReturnType<typeof AuthService.getUser>> | null = null
  let currentProfile = {
    full_name: '',
    username: '',
    phone: '',
    email: ''
  }

  const setStatus = (selector: string, message: string, type: 'ok' | 'warn' | 'error' = 'ok') => {
    const status = panel.querySelector<HTMLElement>(selector)
    if (!status) return
    status.className = `status ${type}`
    status.textContent = message
  }

  const renderProfileSection = () => {
    const googleFlow = isGoogleAuthUser(currentAuthUser)
    const needsPhoneOnly = googleFlow && !currentProfile.phone.trim()
    panel.innerHTML = `
      <div class="section-heading">
        <div>
          <span class="section-kicker">Dados</span>
          <h3>${escapeHtml(sectionMeta.profile.title)}</h3>
        </div>
        <p>${escapeHtml(sectionMeta.profile.description)}</p>
      </div>
      <form id="profile-form" class="auth-form">
        <label>Nome completo<input name="full_name" required minlength="2" autocomplete="name"></label>
        <label>Usuário<input name="username" required pattern="[A-Za-z0-9_.\\-]{3,32}" autocomplete="username"></label>
        <label>Telefone<input name="phone" required autocomplete="tel"></label>
        <button type="submit">Salvar perfil</button>
      </form>
      <div id="profile-status" role="status" aria-live="polite"></div>
    `

    const form = panel.querySelector<HTMLFormElement>('#profile-form')!
    const status = '#profile-status'
    const nameInput = form.elements.namedItem('full_name') as HTMLInputElement | null
    const usernameInput = form.elements.namedItem('username') as HTMLInputElement | null
    const phoneInput = form.elements.namedItem('phone') as HTMLInputElement | null
    if (nameInput) nameInput.value = currentProfile.full_name
    if (usernameInput) usernameInput.value = currentProfile.username
    if (phoneInput) phoneInput.value = currentProfile.phone
    if (googleFlow && needsPhoneOnly) {
      nameInput?.closest('label')?.classList.add('hidden')
      usernameInput?.closest('label')?.classList.add('hidden')
      const statusBanner = document.createElement('div')
      statusBanner.className = 'status warn'
      statusBanner.setAttribute('data-role', 'google-phone-note')
      statusBanner.textContent = 'Sua conta foi criada com Google. Falta apenas completar o telefone.'
      form.parentElement?.insertBefore(statusBanner, form)
      const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]')
      if (submitButton) submitButton.textContent = 'Completar cadastro'
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault()
      const data = new FormData(form)
      const payload = {
        full_name: String(data.get('full_name') || ''),
        username: String(data.get('username') || ''),
        phone: String(data.get('phone') || ''),
        email: currentProfile.email
      }
      void ProfileService.saveProfile(payload)
        .then(() => {
          currentProfile = payload
          setStatus(status, 'Perfil atualizado.', 'ok')
        })
        .catch(() => setStatus(status, 'Não foi possível salvar o perfil.', 'error'))
    })
  }

  const renderAddressesSection = async () => {
    panel.innerHTML = `
      <div class="section-heading">
        <div>
          <span class="section-kicker">Endereço</span>
          <h3>${escapeHtml(sectionMeta.addresses.title)}</h3>
        </div>
        <p>${escapeHtml(sectionMeta.addresses.description)}</p>
      </div>
      <div id="addresses">
        <div id="address-list" class="address-list" aria-live="polite"></div>
        <form id="address-form" class="auth-form address-form">
          <input type="hidden" name="id">
          <label>Apelido<input name="label" placeholder="Casa"></label>
          <label>Destinatário<input name="recipient_name" required autocomplete="name"></label>
          <label>CEP<input name="postal_code" required inputmode="numeric" pattern="[0-9]{8}" maxlength="8"></label>
          <label>Rua<input name="street" required></label>
          <label>Número<input name="number" required></label>
          <label>Complemento<input name="complement"></label>
          <label>Bairro<input name="district" required></label>
          <label>Cidade<input name="city" required></label>
          <label>Estado<input name="state" required minlength="2" maxlength="2"></label>
          <label class="check-label"><input name="is_default" type="checkbox"> Usar como endereço padrão</label>
          <button type="submit">Salvar endereço</button>
        </form>
        <div id="address-status" role="status" aria-live="polite"></div>
      </div>
    `

    const addressList = panel.querySelector<HTMLElement>('#address-list')!
    const addressForm = panel.querySelector<HTMLFormElement>('#address-form')!
    const status = '#address-status'

    const renderAddresses = async () => {
      addressList.innerHTML = '<p class="loading-state">Carregando endereços...</p>'
      try {
        const addresses = await ProfileService.listAddresses()
        if (!addresses.length) {
          addressList.innerHTML = '<p class="empty-state">Nenhum endereço salvo ainda.</p>'
          return
        }

        addressList.innerHTML = addresses.map((address) => `
          <article class="address-card">
            <div class="address-card-head">
              <strong>${escapeHtml(address.label || 'Endereço')}</strong>
              ${address.is_default ? '<span class="address-default">Padrão</span>' : ''}
            </div>
            <p>
              ${escapeHtml(address.recipient_name)}<br>
              ${escapeHtml(address.street)}, ${escapeHtml(address.number)}${address.complement ? ` - ${escapeHtml(address.complement)}` : ''}<br>
              ${escapeHtml(address.district)}, ${escapeHtml(address.city)}/${escapeHtml(address.state)} · ${escapeHtml(address.postal_code)}
            </p>
            <div class="toolbar address-card-actions">
              <button type="button" class="btn small" data-edit-address="${escapeHtml(address.id)}">Editar</button>
              <button type="button" class="btn small danger" data-delete-address="${escapeHtml(address.id)}">Remover</button>
            </div>
          </article>
        `).join('')

        addressList.querySelectorAll<HTMLElement>('[data-edit-address]').forEach((button) => {
          button.addEventListener('click', () => {
            const address = addresses.find((item) => item.id === button.dataset.editAddress)
            if (!address) return
            for (const [key, value] of Object.entries(address)) {
              const field = addressForm.elements.namedItem(key) as HTMLInputElement | null
              if (!field) continue
              if (field.type === 'checkbox') field.checked = Boolean(value)
              else field.value = String(value ?? '')
            }
            addressForm.scrollIntoView({ behavior: 'smooth', block: 'center' })
          })
        })

        addressList.querySelectorAll<HTMLElement>('[data-delete-address]').forEach((button) => {
          button.addEventListener('click', async () => {
            try {
              await ProfileService.deleteAddress(button.dataset.deleteAddress || '')
              setStatus(status, 'Endereço removido.', 'ok')
              await renderAddresses()
            } catch {
              setStatus(status, 'Não foi possível remover este endereço.', 'error')
            }
          })
        })
      } catch {
        addressList.innerHTML = '<p class="status error">Não foi possível carregar seus endereços.</p>'
      }
    }

    addressForm.addEventListener('submit', (event) => {
      event.preventDefault()
      const data = new FormData(addressForm)
      const payload = {
        label: String(data.get('label') || ''),
        recipient_name: String(data.get('recipient_name') || ''),
        postal_code: String(data.get('postal_code') || '').replace(/\D/g, ''),
        street: String(data.get('street') || ''),
        number: String(data.get('number') || ''),
        complement: String(data.get('complement') || ''),
        district: String(data.get('district') || ''),
        city: String(data.get('city') || ''),
        state: String(data.get('state') || '').toUpperCase(),
        country: 'BR',
        is_default: data.get('is_default') === 'on'
      }

      void ProfileService.saveAddress(payload, String(data.get('id') || '') || undefined)
        .then(() => {
          setStatus(status, 'Endereço salvo.', 'ok')
          addressForm.reset()
          void renderAddresses()
        })
        .catch(() => setStatus(status, 'Verifique os dados do endereço.', 'error'))
    })

    await renderAddresses()
  }

  const renderOrdersSection = async () => {
    panel.innerHTML = `
      <div class="section-heading">
        <div>
          <span class="section-kicker">Pedidos</span>
          <h3>${escapeHtml(sectionMeta.orders.title)}</h3>
        </div>
        <p>${escapeHtml(sectionMeta.orders.description)}</p>
      </div>
      <div id="orders-status" class="status" role="status" aria-live="polite">Carregando pedidos...</div>
      <div id="orders-list" class="orders-list"></div>
    `

    const status = panel.querySelector<HTMLElement>('#orders-status')!
    const list = panel.querySelector<HTMLElement>('#orders-list')!
    let currentOrders: Awaited<ReturnType<typeof OrdersService.listMine>> = []
    let configCurrency = 'BRL'
    const render = (orders: Awaited<ReturnType<typeof OrdersService.listMine>>) => {
      currentOrders = orders
      status.className = 'status'
      status.textContent = orders.length ? '' : 'Você ainda não possui pedidos.'

      if (!orders.length) {
        list.innerHTML = '<p class="empty-state">Quando seu primeiro pedido for aprovado, ele aparecerá aqui.</p>'
        return
      }

      list.innerHTML = orders.map((order) => {
        const orderStatus = String(order.payment_status || 'created').toLowerCase()
        const orderLabel = getOrderStatusLabel(orderStatus)
        const total = currency(Number(order.total_amount || 0), configCurrency)
        const formattedDate = formatOrderDate(order.created_at || order.order_date)
        const deadline = getCancellationDeadline(order)
        const canWithdraw = Boolean(order.delivered_at && deadline && deadline.getTime() > Date.now() && orderStatus !== 'cancelled')
        const canCancel = !order.delivered_at && orderStatus !== 'cancelled'
        const actionMode = canWithdraw ? 'withdraw' : canCancel ? 'cancel' : null
        const actionLabel = actionMode === 'withdraw' ? 'Solicitar desistência' : actionMode === 'cancel' ? 'Cancelar pedido' : ''
        const deadlineText = canWithdraw && deadline ? `Desistência disponível até ${formatOrderDate(deadline.toISOString())} · ${getRemainingTimeLabel(deadline)}` : ''
        const paymentUrl = typeof order.payment_url === 'string' ? order.payment_url.trim() : ''
        const receiptButton = getReceiptButton(order.receipt_url)
        const paymentButton = paymentUrl && canOpenPayment(order)
          ? `<a class="btn small" style="background:var(--ink);" href="${escapeHtml(paymentUrl)}" target="_blank" rel="noopener">Abrir pagamento</a>`
          : ''

        return `
          <article class="order-card">
            <div class="order-card-top">
              <div>
                <span class="order-label">Pedido #${escapeHtml(order.id)}</span>
                <h3>${escapeHtml(formattedDate)}</h3>
              </div>
              <span class="order-badge" data-state="${escapeHtml(orderStatus)}">${escapeHtml(orderLabel)}</span>
            </div>
            <div class="order-summary">
              <div><span>Valor total</span><strong>${total}</strong></div>
              <div><span>Data</span><strong>${escapeHtml(formattedDate)}</strong></div>
              <div><span>Status</span><strong>${escapeHtml(orderLabel)}</strong></div>
            </div>
            <p class="order-meta">Apenas este pedido aparece para a conta autenticada.</p>
            ${actionMode ? `
              <div class="toolbar" style="margin-top:12px; gap:10px; flex-wrap:wrap;">
                <button type="button" class="btn small danger" data-order-action="${actionMode}" data-order-id="${escapeHtml(order.id)}">${escapeHtml(actionLabel)}</button>
                ${paymentButton}
                ${receiptButton}
                ${deadlineText ? `<span class="mini">${escapeHtml(deadlineText)}</span>` : ''}
              </div>
            ` : (paymentButton || receiptButton) ? `
              <div class="toolbar" style="margin-top:12px; gap:10px; flex-wrap:wrap;">
                ${paymentButton}
                ${receiptButton}
              </div>
            ` : orderStatus === 'cancelled'
              ? '<div class="mini" style="margin-top:12px;">Pedido cancelado.</div>'
              : order.delivered_at
                ? '<div class="mini" style="margin-top:12px;">Prazo legal de desistência expirado.</div>'
                : ''}
          </article>
        `
      }).join('')
    }

    const openWhatsappAndRefresh = async (order: { id: string; client_name: string; phone: string; email: string | null; total_amount: number; delivered_at: string | null }, action: 'cancel' | 'withdraw') => {
      if (!window.confirm(action === 'withdraw' ? 'Confirmar desistência deste pedido dentro do prazo legal de 7 dias?' : 'Confirmar cancelamento deste pedido antes da entrega?')) return
      status.className = 'status warn'
      status.textContent = action === 'withdraw' ? 'Processando desistência...' : 'Processando cancelamento...'
      try {
        await OrdersService.cancelMine(order.id)
        const config = await CatalogService.getStoreConfig().catch(() => null)
        if (config) configCurrency = config.moeda || 'BRL'
        const message = buildWhatsappMessage(order, action, configCurrency)
        const whatsappNumber = (config?.whatsapp || '').replace(/\D/g, '') || '5511911173222'
        window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
        status.className = 'status ok'
        status.textContent = action === 'withdraw'
          ? 'Desistência registrada. O WhatsApp será aberto para envio da solicitação.'
          : 'Cancelamento registrado. O WhatsApp será aberto para envio da solicitação.'
        const refreshed = await OrdersService.listMine()
        render(refreshed)
      } catch (error) {
        status.className = 'status error'
        status.textContent = error instanceof Error ? error.message : 'Não foi possível concluir a solicitação.'
      }
    }

    list.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-order-action]')
      if (!button) return
      const orderId = button.dataset.orderId || ''
      const action = button.dataset.orderAction === 'withdraw' ? 'withdraw' : 'cancel'
      const order = currentOrders.find((item) => item.id === orderId)
      if (!order) return
      void openWhatsappAndRefresh(order, action)
    })

    try {
      const [loadedOrders, loadedConfig] = await Promise.all([
        OrdersService.listMine(),
        CatalogService.getStoreConfig().catch(() => null)
      ])
      if (loadedConfig) configCurrency = loadedConfig.moeda || 'BRL'
      render(loadedOrders)
    } catch {
      status.className = 'status error'
      status.textContent = 'Não foi possível carregar seus pedidos.'
      list.innerHTML = '<p class="empty-state">Tente novamente em instantes.</p>'
    }
  }

  const setSection = (section: AccountSection) => {
    currentSection = section
    nav.querySelectorAll<HTMLButtonElement>('[data-section]').forEach((button) => {
      button.classList.toggle('on', button.dataset.section === section)
    })

    if (section === 'profile') renderProfileSection()
    if (section === 'addresses') void renderAddressesSection()
    if (section === 'orders') void renderOrdersSection()
  }

  nav.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-section]')
    if (!button) return
    setSection(button.dataset.section as AccountSection)
  })

  logoutButton?.addEventListener('click', () => {
    const event = new CustomEvent('account-logout-request', { bubbles: true, composed: true })
    root.dispatchEvent(event)
  })

  void Promise.allSettled([
    ProfileService.getProfile(),
    AuthService.getUser().catch(() => null)
  ])
    .then(([profileResult, authUserResult]) => {
      const profile = profileResult.status === 'fulfilled' ? profileResult.value : null
      const authUser = authUserResult.status === 'fulfilled' ? authUserResult.value : null
      currentAuthUser = authUser
      if (profile) {
        currentProfile = {
          full_name: String(profile.full_name || ''),
          username: String(profile.username || ''),
          phone: String(profile.phone || ''),
          email: String(profile.email || authUser?.email || '')
        }
      } else {
        const defaults = getAuthProfileDefaults(authUser)
        currentProfile = {
          full_name: defaults.full_name,
          username: defaults.username,
          phone: defaults.phone,
          email: defaults.email
        }
      }
      setSection('profile')
    })
}

