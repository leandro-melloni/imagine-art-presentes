# Payment Provider Contract

## Internal Adapter

Each provider implements the same domain operations:

- `createPayment(order, amount, returnContext, idempotencyKey)`
- `getPaymentStatus(providerReference)`
- `cancelPayment(providerReference)` when supported
- `verifyWebhook(rawBody, headers)`
- `mapStatus(providerStatus)`

The adapter receives only the minimum order data required by the provider. Credentials are read
from Supabase secrets and never returned to the frontend.

## Initial Provider

Configure InfinitePay in sandbox/test mode first. The provider name is configuration, not a
frontend branch. A future provider must pass the same contract and test suite.

## Webhook Rules

- Endpoint is not authenticated with a user JWT; it validates provider signature, timestamp and
  event schema before processing.
- Event identity is unique and idempotent; repeated delivery produces the same final state.
- The order is updated only when the event belongs to the stored provider reference and the
  transition is allowed.
- Raw bodies and headers are retained only when necessary for audit and must be sanitized.
- A webhook never trusts a client-supplied amount or user ID.

## Safe Results

The checkout receives only `approved`, `pending`, `declined`, `cancelled` or `failed` plus a
safe next action. Provider card data, tokens and credentials are not persisted or logged.
