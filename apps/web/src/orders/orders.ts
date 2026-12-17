import { CatalogService } from '../services/catalog.service'
import { OrdersService } from '../services/orders.service'
import { currency, escapeHtml } from '../shared/utils'
import type { Order, StoreConfig } from '../types/app'

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

const formatOrderDate = (value?: string) => {
  if (!value) return 'Data indisponivel'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const parseDate = (value?: string | null) => {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const getCancellationDeadline = (order: Order) => {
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

const getOrderStatusKey = (order: Order) => {
  if (String(order.payment_status || '').toLowerCase() === 'cancelled') return 'cancelado'
  if (order.delivered_at) return 'entregue'
  const status = String(order.payment_status || '').toLowerCase()
  if (status === 'approved') return 'aprovado'
  if (status === 'pending') return 'pendente'
  if (status === 'declined') return 'negado'
  if (status === 'failed') return 'falhou'
  return 'criado'
}

const getOrderDisplayLabel = (order: Order) => {
  const status = String(order.payment_status || '').toLowerCase()
  if (status === 'approved') return 'pago'
  return getOrderStatusKey(order)
}

const getReceiptButton = (receiptUrl?: string | null) => {
  const url = typeof receiptUrl === 'string' ? receiptUrl.trim() : ''
  if (!url) return ''
  return `<a class="btn small" style="background:var(--ink);" href="${escapeHtml(url)}" target="_blank" rel="noopener">Ver comprovante</a>`
}

const canOpenPayment = (order: Order) => {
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

const getActionMode = (order: Order) => {
  if (String(order.payment_status || '').toLowerCase() === 'cancelled') return null
  if (!order.delivered_at) return 'cancel'
  const deadline = getCancellationDeadline(order)
  if (!deadline) return null
  return deadline.getTime() > Date.now() ? 'withdraw' : null
}

const getWhatsappNumber = (config: StoreConfig) => (config.whatsapp || '5511911173222').replace(/\D/g, '')

const buildWhatsAppUrl = (config: StoreConfig, message: string) => {
  const number = getWhatsappNumber(config)
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}

const buildOrderActionMessage = (order: Order, action: 'cancel' | 'withdraw', currencyCode: string) => {
  const subject = action === 'withdraw' ? 'desistencia da compra' : 'cancelamento do pedido'
  const intro = action === 'withdraw'
    ? 'Solicito a desistencia da compra, dentro do prazo legal de 7 dias apos a entrega.'
    : 'Solicito o cancelamento do pedido antes da entrega.'
  const lines = [
    'Ola!',
    intro,
    '',
    `Pedido: #${order.id}`,
    `Cliente: ${order.client_name}`,
    `Telefone: ${order.phone}`,
    order.email ? `E-mail: ${order.email}` : '',
    `Valor total: ${currency(Number(order.total_amount || 0), currencyCode)}`,
    order.delivered_at ? `Entregue em: ${formatOrderDate(order.delivered_at)}` : '',
    `Solicitacao: ${subject}`
  ].filter(Boolean)
  return lines.join('\n')
}

const orderFilters = [
  { key: 'all', label: 'Todos' },
  { key: 'criado', label: 'Criados' },
  { key: 'pendente', label: 'Pendentes' },
  { key: 'aprovado', label: 'Pagos' },
  { key: 'negado', label: 'Negados' },
  { key: 'falhou', label: 'Falharam' },
  { key: 'entregue', label: 'Entregues' },
  { key: 'cancelado', label: 'Cancelados' }
] as const

export const ordersView = (root: HTMLElement) => {
  root.innerHTML = `
    <section class="account-shell account-shell-orders" aria-labelledby="orders-title">
      <div class="account-hero account-hero-orders">
        <div class="account-hero-copy">
          <span class="account-eyebrow">Meus pedidos</span>
          <h2 id="orders-title">Seu historico, so com o que e seu</h2>
          <p>Veja apenas os pedidos vinculados a sua conta e acompanhe prazos de cancelamento e desistencia.</p>
        </div>
      </div>

      <div class="account-grid account-grid-orders">
        <div class="section-card orders-card">
          <div class="section-heading">
            <div>
              <span class="section-kicker">Pedidos</span>
              <h3>Historico da conta</h3>
            </div>
            <p>Resumo direto dos pedidos feitos por este usuario.</p>
          </div>
          <div class="filters" id="orderFilters" style="margin-bottom:14px; justify-content:flex-start;"></div>
          <div id="orders-status" class="status" role="status" aria-live="polite">Carregando pedidos...</div>
          <div id="orders-list" class="orders-list"></div>
        </div>
      </div>
    </section>`

  const list = root.querySelector<HTMLElement>('#orders-list')!
  const status = root.querySelector<HTMLElement>('#orders-status')!
  const filters = root.querySelector<HTMLElement>('#orderFilters')!
  let orders: Order[] = []
  let activeFilter: typeof orderFilters[number]['key'] = 'all'
  let config: StoreConfig = {
    id: 1,
    loja: 'Imagine Art',
    whatsapp: '',
    mensagem: 'Ola! Gostaria de fazer este pedido:',
    moeda: 'BRL',
    banner: '',
    banner_images: [],
    delivery_lead_days: 5,
    logo_url: null,
    favicon_url: null,
    nav_buttons: [],
    hero_banner_url: null
  }

  const getFilteredOrders = () => {
    if (activeFilter === 'all') return orders
    return orders.filter((order) => getOrderStatusKey(order) === activeFilter)
  }

  const renderFilters = () => {
    filters.innerHTML = orderFilters.map((filter) => {
      const count = filter.key === 'all'
        ? orders.length
        : orders.filter((order) => getOrderStatusKey(order) === filter.key).length
      return `<button type="button" class="btn small ${activeFilter === filter.key ? 'on' : ''}" data-filter="${filter.key}">${escapeHtml(filter.label)} (${count})</button>`
    }).join('')
  }

  const renderOrders = () => {
    status.className = 'status'
    const filteredOrders = getFilteredOrders()
    status.textContent = orders.length ? '' : 'Voce ainda nao possui pedidos.'

    if (!orders.length) {
      list.innerHTML = '<p class="empty-state">Quando seu primeiro pedido for aprovado, ele aparecera aqui.</p>'
      return
    }

    if (!filteredOrders.length) {
      list.innerHTML = '<p class="empty-state">Nenhum pedido encontrado para este filtro.</p>'
      return
    }

    list.innerHTML = filteredOrders.map((order) => {
      const orderState = getOrderStatusKey(order)
      const orderLabel = getOrderDisplayLabel(order)
      const total = currency(Number(order.total_amount || 0), config.moeda)
      const formattedDate = formatOrderDate(order.created_at || order.order_date)
      const deliveredAtLabel = order.delivered_at ? formatOrderDate(order.delivered_at) : ''
      const deadline = getCancellationDeadline(order)
      const actionMode = getActionMode(order)
      const actionLabel = actionMode === 'withdraw' ? 'Solicitar desistencia' : actionMode === 'cancel' ? 'Cancelar pedido' : ''
      const deadlineText = deadline ? `Desistencia disponivel ate ${formatOrderDate(deadline.toISOString())} · ${getRemainingTimeLabel(deadline)}` : ''
      const paymentUrl = typeof order.payment_url === 'string' ? order.payment_url.trim() : ''
      const receiptButton = getReceiptButton(order.receipt_url)
      const paymentButton = paymentUrl && canOpenPayment(order)
        ? `<a class="btn small" style="background:var(--ink);" href="${escapeHtml(paymentUrl)}" target="_blank" rel="noopener">Abrir pagamento</a>`
        : ''
      const buttonRow = actionMode ? `
        <div class="toolbar" style="margin-top:12px; gap:10px; flex-wrap:wrap;">
          <button type="button" class="btn small danger" data-role="order-action" data-action="${actionMode}" data-id="${escapeHtml(order.id)}">${escapeHtml(actionLabel)}</button>
          ${paymentButton}
          ${receiptButton}
          ${deadlineText ? `<span class="mini">${escapeHtml(deadlineText)}</span>` : ''}
        </div>
      ` : (paymentButton || receiptButton) ? `
        <div class="toolbar" style="margin-top:12px; gap:10px; flex-wrap:wrap;">
          ${paymentButton}
          ${receiptButton}
        </div>
      ` : (orderState === 'cancelado'
        ? '<div class="mini" style="margin-top:12px;">Pedido cancelado.</div>'
        : order.delivered_at
          ? '<div class="mini" style="margin-top:12px;">Prazo legal de desistencia expirado.</div>'
          : '')

      return `
        <article class="order-card">
          <div class="order-card-top">
            <div>
              <span class="order-label">Pedido #${escapeHtml(order.id)}</span>
              <h3>${escapeHtml(formattedDate)}</h3>
            </div>
              <span class="order-badge" data-state="${escapeHtml(orderState)}">${escapeHtml(orderLabel)}</span>
          </div>
          <div class="order-summary">
            <div><span>Valor total</span><strong>${total}</strong></div>
            <div><span>Data</span><strong>${escapeHtml(formattedDate)}</strong></div>
            ${deliveredAtLabel ? `<div><span>Entregue em</span><strong>${escapeHtml(deliveredAtLabel)}</strong></div>` : ''}
          </div>
          <p class="order-meta">Apenas este pedido aparece para a conta autenticada.</p>
          ${buttonRow}
        </article>`
    }).join('')
  }

  const handleOrderAction = async (order: Order, action: 'cancel' | 'withdraw') => {
    const confirmation = action === 'withdraw'
      ? 'Confirmar desistencia deste pedido dentro do prazo legal de 7 dias?'
      : 'Confirmar cancelamento deste pedido antes da entrega?'
    if (!window.confirm(confirmation)) return

    status.className = 'status warn'
    status.textContent = action === 'withdraw' ? 'Processando desistencia...' : 'Processando cancelamento...'
    try {
      await OrdersService.cancelMine(order.id)
      const whatsappUrl = buildWhatsAppUrl(config, buildOrderActionMessage(order, action, config.moeda))
      window.open(whatsappUrl, '_blank', 'noopener')
      status.className = 'status ok'
      status.textContent = action === 'withdraw'
        ? 'Desistencia registrada. O WhatsApp sera aberto para envio da solicitacao.'
        : 'Cancelamento registrado. O WhatsApp sera aberto para envio da solicitacao.'
      orders = await OrdersService.listMine()
      renderFilters()
      renderOrders()
    } catch (error) {
      status.className = 'status error'
      status.textContent = error instanceof Error ? error.message : 'Nao foi possivel concluir a solicitacao.'
    }
  }

  list.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-role="order-action"]')
    if (!button) return
    const order = orders.find((item) => item.id === button.dataset.id)
    const action = button.dataset.action === 'withdraw' ? 'withdraw' : 'cancel'
    if (!order) return
    void handleOrderAction(order, action)
  })

  filters.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-filter]')
    if (!button) return
    activeFilter = button.dataset.filter as typeof orderFilters[number]['key']
    renderFilters()
    renderOrders()
  })

  const refresh = async () => {
    try {
      const [loadedOrders, loadedConfig] = await Promise.all([
        OrdersService.listMine(),
        CatalogService.getStoreConfig().catch(() => config)
      ])
      orders = loadedOrders
      config = loadedConfig
      renderFilters()
      renderOrders()
    } catch {
      status.className = 'status error'
      status.textContent = 'Nao foi possivel carregar seus pedidos.'
      list.innerHTML = '<p class="empty-state">Tente novamente em instantes.</p>'
    }
  }

  void refresh()
  window.setInterval(() => {
    if (!orders.length) return
    renderOrders()
  }, 60000)
}
