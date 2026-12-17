# Checkout Contract

## Boundary

The frontend calls the Supabase client and protected Edge Functions. It never calls payment or
shipping providers directly and never sends a service/secret key.

## Session and Profile

- Registration accepts name, e-mail, username, phone, password and address fields.
- Login returns the managed session; the UI displays only safe profile fields.
- Profile and address reads/writes are scoped to the authenticated subject.
- Unauthorized requests return a generic `401`/`403` response without account enumeration.

## Shipping Quote

Request:

```json
{
  "postal_code": "01311000",
  "items": [{ "product_id": "uuid", "quantity": 1 }]
}
```

Response:

```json
{
  "quote_id": "uuid",
  "options": [{
    "service_code": "standard",
    "name": "Entrega padrão",
    "price": 19.90,
    "estimated_days": 5,
    "expires_at": "2026-08-22T15:00:00Z"
  }]
}
```

Invalid or uncovered CEPs return `400` with a user-actionable error. Provider outages return a
safe `503`/fallback response and do not expose provider credentials or raw error payloads.

## Create Order

Request includes cart items, selected quote, delivery address or saved address ID, payment
provider selection and an idempotency key. The server re-reads prices, validates stock, quote
expiry and ownership, calculates totals, and creates one order.

Response returns `order_id`, safe order summary, `payment_status`, and next action. It never
returns secrets, full payment data or arbitrary database rows.

## Error Envelope

```json
{
  "error": {
    "code": "SAFE_ERROR_CODE",
    "message": "Mensagem orientada ao usuário.",
    "request_id": "correlation-id"
  }
}
```

Errors are stable for the UI, while detailed diagnostics stay in sanitized server logs.
