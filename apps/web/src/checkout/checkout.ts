import { CheckoutService } from './checkout.service'
import { escapeHtml } from '../shared/utils'

export const checkoutView = (root: HTMLElement, cart: Array<{ productId: string; nome: string; qtd: number; sale_price: number }>) => {
  const subtotal = cart.reduce((sum, item) => sum + item.qtd * item.sale_price, 0)
  root.innerHTML = `<section class="checkout-panel" aria-labelledby="checkout-title"><h2 id="checkout-title">Finalizar pedido</h2><div class="checkout-summary"><h3>Resumo da compra</h3>${cart.map((item) => `<div class="checkout-line"><span>${item.qtd}x ${escapeHtml(item.nome)}</span><strong>R$ ${(item.qtd * item.sale_price).toFixed(2)}</strong></div>`).join('')}<div class="checkout-total"><span>Total</span><strong>R$ ${subtotal.toFixed(2)}</strong></div></div><form id="checkout-form" class="checkout-form"><label>Nome completo<input name="client_name" required autocomplete="name"></label><label>Telefone<input name="phone" required autocomplete="tel"></label><label>CEP<input name="postal_code" required inputmode="numeric" pattern="[0-9]{8}" maxlength="8"></label><label>Endereço de entrega<input name="address" required autocomplete="street-address"></label><input name="idempotency_key" type="hidden" value="${crypto.randomUUID()}"><button class="btn" type="submit">Confirmar e pagar</button></form><div id="checkout-status" class="status" role="status" aria-live="polite"></div></section>`
  const form = root.querySelector<HTMLFormElement>('#checkout-form')!
  const status = root.querySelector<HTMLElement>('#checkout-status')!

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const data = new FormData(form)
    const key = String(data.get('idempotency_key'))
    const payload = {
      client_name: String(data.get('client_name')),
      phone: String(data.get('phone')),
      items: cart.map((item) => ({ product_id: item.productId, quantity: item.qtd })),
      address_snapshot: {
        address: String(data.get('address')),
        postal_code: String(data.get('postal_code'))
      },
      idempotency_key: key
    }

    status.textContent = 'Validando pedido...'
    status.className = 'status warn'

    try {
      const order = await CheckoutService.createOrder(payload)
      status.textContent = 'Pedido validado. Processando pagamento...'
      status.className = 'status warn'

      try {
        const payment = await CheckoutService.createPayment(order.id, key, order.claim_token)
        const paymentUrl = payment.payment_url || payment.checkout_url
        if (paymentUrl) window.open(paymentUrl, '_blank', 'noopener')

        status.className = `status ${payment.payment_status === 'approved' ? 'ok' : 'warn'}`
        status.innerHTML = payment.payment_status === 'approved'
          ? `Pedido confirmado: ${payment.order_id}`
          : `Pedido criado. Pagamento ${payment.payment_status}. ${payment.next_action || 'Acompanhe o status.'}${paymentUrl ? `<div style="margin-top:12px;"><a class="btn small" href="${escapeHtml(paymentUrl)}" target="_blank" rel="noopener">Abrir pagamento InfinitePay</a></div>` : ''}`
      } catch (error) {
        status.textContent = error instanceof Error
          ? `Pedido criado. ${error.message}`
          : 'Pedido criado. O pagamento online está indisponível no momento.'
        status.className = 'status warn'
      }
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Não foi possível validar os dados do pedido.'
      status.className = 'status error'
    }
  })
}
