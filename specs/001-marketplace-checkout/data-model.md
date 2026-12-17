# Data Model: Marketplace com Conta e Checkout

## User Profile

Represents the buyer's non-authentication information.

- `id`: UUID; primary key and foreign key to `auth.users.id`; immutable.
- `full_name`: required string; normalized length and whitespace.
- `username`: required, unique, case-insensitive, non-sensitive public identifier.
- `phone`: required or conditionally required by checkout policy; normalized format.
- `email`: read from Auth or synchronized with explicit rules; never used as authorization.
- `privacy_preferences`: only consent/preferences necessary for declared purposes.
- `created_at`, `updated_at`: server-managed timestamps.

Access: owner may read/update permitted fields; admins may access only fields necessary for
support and subject to audit. No client may update roles or authorization claims.

## Address

Represents a saved delivery or billing address.

- `id`, `user_id`: UUID; owner relation with cascade policy reviewed against retention rules.
- `label`: optional friendly name.
- `recipient_name`: required.
- `postal_code`: required, normalized CEP.
- `street`, `number`, `complement`, `district`, `city`, `state`, `country`: required according
  to Brazil address rules; sensitive data shown only to its owner and authorized fulfillment.
- `is_default`: at most one default per user.
- `created_at`, `updated_at`.

Access: owner-only RLS. The order stores an immutable snapshot at confirmation so later address
edits do not change historical fulfillment data.

## Shipping Quote

Ephemeral or retained operational result for a cart and destination.

- `id`, `cart_id` or checkout correlation ID.
- `provider_id`, `service_code`, `service_name`.
- `price`, `estimated_days`, `expires_at`.
- `destination_postal_code`, normalized without exposing unnecessary address data.
- `status`: `available | unavailable | expired | failed`.
- `created_at`.

Quotes are not orders. Expired quotes must be recalculated before payment; provider credentials
and raw secret responses are never persisted in client-visible fields.

## Payment Attempt

Represents an attempt and its provider correlation.

- `id`, `order_id`, `provider_id`, `provider_reference`.
- `amount`, `currency`, `status`: `created | pending | approved | declined | cancelled | failed`.
- `idempotency_key`: unique per order/attempt boundary.
- `paid_at`, `expires_at`, `created_at`, `updated_at`.
- `failure_code`: safe internal classification, not raw provider secret/error payload.

The client receives only safe status and next action. Card data is handled by the payment
provider and is never stored in this model.

## Order

Represents a confirmed purchase.

- `id`, `user_id` nullable for guest checkout, `status`.
- Immutable item snapshot: product reference, name, SKU, quantity, unit price and custom data
  needed for fulfillment.
- Immutable totals: subtotal, shipping, discount, fees, total, currency.
- Immutable address snapshot with minimum necessary fields.
- `shipping_quote_id`, `payment_status`, `fulfillment_status`.
- `idempotency_key`, `created_at`, `updated_at`.
- Audit history for status transitions.

Allowed order transitions:

```text
draft → awaiting_payment → paid → preparing → shipped → delivered
                         ↘ failed/cancelled
paid → refunded/partially_refunded
```

Transitions are server-controlled, monotonic where applicable, and reject duplicate webhook
events or unauthorized status changes.

## Provider Configuration

Represents a payment or shipping integration configured by an administrator.

- `id`, `kind`: `payment | shipping`.
- `name`, `provider_key`, `environment`: `sandbox | production`.
- `enabled`, `priority`, `capabilities`.
- Secret values are stored only in the Supabase secret manager; the database stores no raw keys.
- `created_by`, `created_at`, `updated_at`, `last_health_check_at`.

Access: administrator role through protected functions only; no public select.

## Privacy Request and Audit Event

- `privacy_request`: requester, request type, status, due date, responsible role, resolution,
  created/updated timestamps; contains only evidence required to prove handling.
- `audit_event`: actor, action, entity type/id, outcome, request correlation, timestamp and
  sanitized metadata. Never stores password, access token, payment secret or full card data.

## Validation and Database Rules

- RLS is enabled on every public table and each policy is tested for `anon`, `authenticated`,
  owner and administrator roles.
- Monetary values use fixed precision and are recalculated server-side from trusted product
  prices; client totals are hints only.
- Unique constraints prevent duplicate username, provider reference and idempotency key.
- Check constraints reject negative quantities/amounts, invalid statuses and impossible dates.
- PII is minimized, encrypted in transit, and retained only according to documented purpose and
  legal obligation. Deletion flows anonymize retained order evidence where required.
