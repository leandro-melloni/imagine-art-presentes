# Shipping Provider Contract

## Internal Adapter

Each carrier implements:

- `quote(destinationPostalCode, packageItems)`
- `track(providerTrackingReference)` when supported
- `mapService(service)`
- `normalizeError(error)`

The adapter returns normalized service name, price, estimated days, coverage and expiration.
It does not expose credentials or provider-specific payloads to the browser.

## Initial Provider

Configure Correios in a test environment first. Additional carriers use the same normalized
contract and may be selected by priority, region, price or availability configured by an admin.

## Operational Rules

- Normalize and validate CEP before any external call.
- Apply timeout, bounded retry and fallback; never retry a non-idempotent payment operation.
- Cache only non-sensitive short-lived quotes when useful; quote expiration is authoritative.
- Recalculate before order confirmation when the quote is expired or the cart changed.
- Return actionable errors for invalid CEP, no coverage, provider outage and rate limit.
