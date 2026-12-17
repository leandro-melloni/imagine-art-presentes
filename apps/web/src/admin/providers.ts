import './providers.css'
import { escapeHtml } from '../shared/utils'
import { AdminService } from '../services/admin.service'
import { getMarketplaceRole } from '../shared/role-routing'
import { adminSupabase } from '../lib/supabase'

export interface ProviderConfigView {
  id?: string
  kind: 'payment' | 'shipping'
  name: string
  provider_key: string
  environment: 'sandbox' | 'production'
  enabled: boolean
  priority: number
  capabilities?: Record<string, unknown>
}

const capabilityGroups = {
  shipping: [
    {
      title: 'Base operacional',
      description: 'Endpoint e origem usados na cotação.',
      fields: [
        { name: 'endpoint_url', label: 'Endpoint de cotação', placeholder: 'https://api.exemplo.com/shipping' },
        { name: 'origin_postal_code', label: 'CEP de origem', placeholder: '01310-100' },
        { name: 'service_code', label: 'Código do serviço', placeholder: 'PAC' }
      ]
    },
    {
      title: 'Volume padrão',
      description: 'Dimensões e peso de referência do pacote.',
      fields: [
        { name: 'package_weight_kg', label: 'Peso padrão (kg)', placeholder: '0.5' },
        { name: 'package_length_cm', label: 'Comprimento padrão (cm)', placeholder: '20' },
        { name: 'package_width_cm', label: 'Largura padrão (cm)', placeholder: '15' },
        { name: 'package_height_cm', label: 'Altura padrão (cm)', placeholder: '8' }
      ]
    }
  ],
  payment: [
    {
      title: 'Checkout',
      description: 'Endpoint, handle e retorno usados para iniciar o pagamento.',
      fields: [
        { name: 'checkout_url', label: 'Endpoint de checkout', placeholder: 'https://api.exemplo.com/payments' },
        { name: 'handle', label: 'Handle da conta', placeholder: 'leticia-gomes-ix4' },
      ]
    },
    {
      title: 'Retorno',
      description: 'URLs usadas no sucesso ou cancelamento.',
      fields: [
        { name: 'webhook_url', label: 'URL do webhook', placeholder: 'https://sua-loja.com/functions/v1/payment-webhook' },
        { name: 'success_url', label: 'URL de sucesso', placeholder: 'https://sua-loja.com/pagamento/sucesso' },
        { name: 'cancel_url', label: 'URL de cancelamento', placeholder: 'https://sua-loja.com/pagamento/cancelado' }
      ]
    }
  ]
} as const

function renderCapabilityGroups(kind: 'shipping' | 'payment', capabilities: Record<string, unknown> = {}) {
  return capabilityGroups[kind].map((group) => `
    <div class="capability-subgroup">
      <h4>${escapeHtml(group.title)}</h4>
      <p>${escapeHtml(group.description)}</p>
      <div class="capability-grid">
        ${group.fields.map((field) => {
          const value = typeof capabilities[field.name] === 'string' ? String(capabilities[field.name]) : ''
          const inputType = 'type' in field && typeof field.type === 'string' ? field.type : 'text'
          return `<label>${escapeHtml(field.label)}<input type="${escapeHtml(inputType)}" name="cap_${escapeHtml(field.name)}" value="${escapeHtml(value)}" placeholder="${escapeHtml(field.placeholder)}"></label>`
        }).join('')}
      </div>
    </div>
  `).join('')
}

function readCapabilities(form: HTMLFormElement) {
  const entries = [...form.querySelectorAll<HTMLInputElement>('input[name^="cap_"]')]
    .map((input) => {
      const key = input.name.replace(/^cap_/, '')
      const value = input.value.trim()
      return value ? [key, value] as const : null
    })
    .filter((entry): entry is readonly [string, string] => Boolean(entry))

  return Object.fromEntries(entries)
}

function syncCapabilitySections(form: HTMLFormElement) {
  const kind = (form.elements.namedItem('kind') as HTMLSelectElement | null)?.value === 'shipping' ? 'shipping' : 'payment'
  form.querySelector<HTMLElement>('[data-capabilities="shipping"]')?.classList.toggle('hidden', kind !== 'shipping')
  form.querySelector<HTMLElement>('[data-capabilities="payment"]')?.classList.toggle('hidden', kind !== 'payment')
}

export const providersView = (root: HTMLElement) => {
  root.innerHTML = `
    <section class="providers-panel" aria-labelledby="providers-title">
      <div class="providers-hero">
        <span class="section-kicker">Provedores</span>
        <h2 id="providers-title">Correios e InfinitePay</h2>
        <p>Cadastre URLs, credenciais operacionais e parâmetros de integração em blocos mais claros para o admin.</p>
      </div>

      <form id="provider-form">
        <label>Tipo
          <select name="kind">
            <option value="shipping">Transporte</option>
            <option value="payment">Pagamento</option>
          </select>
        </label>
        <label>Nome<input name="name" required></label>
        <label>Chave do provedor<input name="provider_key" required placeholder="correios ou infinitepay"></label>
        <label>Ambiente
          <select name="environment">
            <option value="sandbox">sandbox</option>
            <option value="production">production</option>
          </select>
        </label>
        <label>Prioridade<input name="priority" type="number" min="0" value="0"></label>
        <label class="check-inline"><input name="enabled" type="checkbox"> Ativo</label>

        <div class="capability-block" data-capabilities="shipping">
          <h3>Correios</h3>
          <p>Separe a base de cotação em origem, endpoint e pacote padrão.</p>
          ${renderCapabilityGroups('shipping')}
        </div>

        <div class="capability-block hidden" data-capabilities="payment">
          <h3>InfinitePay</h3>
          <p>Separe o checkout em integração principal, handle e URLs de notificação/retorno.</p>
          ${renderCapabilityGroups('payment')}
        </div>

        <button class="btn" type="submit">Salvar provedor</button>
      </form>

      <div id="provider-status" class="status" role="status"></div>
      <div id="provider-list" class="provider-list"></div>
    </section>`

  const status = root.querySelector<HTMLElement>('#provider-status')!
  const list = root.querySelector<HTMLElement>('#provider-list')!
  const form = root.querySelector<HTMLFormElement>('#provider-form')!

  const load = async () => {
    try {
      const providers = await AdminService.invoke<ProviderConfigView[]>('manage-providers', undefined, { method: 'GET' })
      list.innerHTML = providers.map((provider) => {
        const capabilities = provider.capabilities || {}
        const capabilitySummary = Object.entries(capabilities)
          .map(([key, value]) => {
            const isSecret = ['api_token', 'token', 'secret'].includes(key)
            return `<span class="provider-capability"><strong>${escapeHtml(key)}</strong>${isSecret ? '••••••' : escapeHtml(String(value))}</span>`
          })
          .join('')
        return `
          <article class="provider-card">
            <div>
              <strong>${escapeHtml(provider.name)}</strong>
              <span>${escapeHtml(provider.kind)} · ${escapeHtml(provider.environment)} · prioridade ${escapeHtml(String(provider.priority))}</span>
            </div>
            <div class="provider-capabilities">${capabilitySummary || '<span class="provider-capability muted">Sem parâmetros adicionais</span>'}</div>
            <div class="toolbar" style="gap:8px; flex-wrap:wrap;">
              <span class="provider-state">${provider.enabled ? 'Ativo' : 'Desativado'}</span>
              <button class="btn danger small" type="button" data-role="delete-provider" data-id="${escapeHtml(provider.id || '')}">Excluir</button>
            </div>
          </article>`
      }).join('') || '<p>Nenhum provedor cadastrado.</p>'
    } catch {
      status.className = 'status error'
      status.textContent = 'Não foi possível carregar os provedores.'
    }
  }

  const refresh = async () => {
    const role = await getMarketplaceRole().catch(() => 'visitor')
    if (role !== 'admin') {
      list.innerHTML = ''
      status.className = 'status'
      status.textContent = ''
      return
    }
    await load()
  }

  form.addEventListener('change', () => syncCapabilitySections(form))
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const data = new FormData(form)
    const capabilities = readCapabilities(form)
    try {
      await AdminService.invoke('manage-providers', {
        kind: data.get('kind'),
        name: data.get('name'),
        provider_key: data.get('provider_key'),
        environment: data.get('environment'),
        priority: Number(data.get('priority')),
        enabled: data.get('enabled') === 'on',
        capabilities
      })
      status.className = 'status ok'
      status.textContent = 'Provedor salvo e validado.'
      await load()
    } catch {
      status.className = 'status error'
      status.textContent = 'Configuração inválida ou sem autorização.'
    }
  })

  list.addEventListener('click', async (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-role="delete-provider"]')
    if (!button) return
    const id = button.dataset.id || ''
    if (!id) return
    if (!window.confirm('Excluir este provedor?')) return
    status.className = 'status warn'
    status.textContent = 'Excluindo provedor...'
    try {
      await AdminService.invoke('manage-providers', { id }, { method: 'DELETE' })
      status.className = 'status ok'
      status.textContent = 'Provedor excluído com sucesso.'
      await load()
    } catch {
      status.className = 'status error'
      status.textContent = 'Não foi possível excluir o provedor.'
    }
  })

  syncCapabilitySections(form)
  void refresh()
  const { data: authState } = adminSupabase.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      list.innerHTML = ''
      status.className = 'status'
      status.textContent = ''
      return
    }
    void refresh()
  })
  void authState
}
