# Quickstart: Validação do Marketplace com Conta e Checkout

## Prerequisites

- Node.js compatível com o projeto e npm.
- Supabase CLI autenticada e projeto de teste vinculado.
- Projeto Vercel de Preview conectado ao repositório.
- Credenciais sandbox de pagamento e transporte cadastradas como secrets no Supabase.
- Dois usuários de teste: comprador A e comprador B; um administrador com MFA.

## Local Frontend

```powershell
cd apps/web
npm install
npm run build
npm run dev
```

Expected: build succeeds, the current catalog layout remains recognizable, and the app uses
only `VITE_SUPABASE_URL` plus the public/publishable key. No service role key may appear in
source, `.env` shipped to the browser, build output or network requests.

## Database and Functions

```powershell
supabase link --project-ref SEU_PROJECT_REF
supabase db push
supabase functions deploy create-order
supabase functions deploy quote-shipping
supabase functions deploy create-payment
supabase functions deploy payment-webhook --no-verify-jwt
```

`payment-webhook` is the only intentionally unauthenticated function and must validate the
provider signature internally. All user and admin functions keep JWT verification enabled.

## Functional Validation

1. Register buyer A, confirm e-mail, sign in, edit profile and save two addresses.
2. Sign in as buyer B and verify that buyer A's profile, addresses and orders are inaccessible.
3. As a visitor, calculate shipping by valid CEP; test invalid CEP and no-coverage response.
4. Add products, change quantity, let a quote expire, and verify recalculation before payment.
5. Start a sandbox payment with an idempotency key; replay the same request and verify one order
   and one provider attempt.
6. Replay the same signed webhook; verify no duplicate state transition or notification.
7. Exercise approved, pending, declined, cancelled and provider-timeout payment states.
8. Use the admin path to enable/disable a provider; verify buyer UI fallback and preservation of
   historical provider data in existing orders.
9. Provision an administrator account with the authorized invite code, then sign in as an
   administrator and as a buyer common user; verify that the admin sees only the internal
   management area and the buyer sees only the catalog, checkout and account journey.
10. Open "Minha Conta" as a buyer and verify that profile, addresses, orders, privacy and support
    sections are presented as a cohesive premium account experience rather than as a generic
    settings page.

## Privacy Transparency

- The account view explains which personal data is used for authentication, delivery, support,
  order history and legal retention.
- The orders view explains how buyers can request access, correction, portability, opposition and
  deletion through the privacy workflow.
- Provider sharing stays limited to the minimum necessary for shipping, payment and legal
  obligations; card data and provider secrets remain outside the browser.
- Retained order snapshots exist for auditability and dispute handling, while requests for
  deletion or opposition follow the approved LGPD retention policy.

## Security Validation

- Inspect every public table and verify RLS is enabled and policies deny cross-account access.
- Call each function without a JWT, with buyer A's JWT, buyer B's JWT and an admin JWT; verify
  expected `401`, `403` or success behavior.
- Confirm `service_role` and provider secrets are absent from Vercel variables, browser source,
  responses, logs and error messages.
- Submit oversized payloads, invalid JSON, unexpected fields, negative quantities and repeated
  requests; verify bounded errors and no data mutation outside the contract.
- Inspect logs for passwords, access tokens, full addresses where not needed and payment data.
- Verify account deletion/privacy request behavior against the approved retention policy.

## Vercel Console Checklist

1. Project Settings → General: Root Directory `apps/web`; confirm build command and output from
   the repository's Vite configuration.
2. Project Settings → Environment Variables: configure public Supabase values separately for
   Development, Preview and Production; do not add service or payment secrets.
3. Domains: production domain and Supabase Auth redirect URLs must match; remove stale preview
   domains and wildcard redirects.
4. Deployments: enable Preview protection for private environments and review deployment access.
5. Headers: deploy the reviewed security headers/CSP and verify no existing Supabase/payment
   resource is blocked; then move CSP from report-only to enforce after observation.
6. Logs: verify PII and secrets are absent; restrict team access and define retention procedure.

## Supabase Console Checklist

1. Authentication → Providers/URL Configuration: email confirmation on, strong password policy,
   authorized redirect URLs only, recovery flow tested, SMTP configured.
2. Authentication → Security: leaked-password protection where available, reauthentication for
   sensitive changes, MFA required for admins, rate limits reviewed.
3. Database → Advisors: resolve exposed tables, missing RLS and security-definer warnings;
   manually review every policy after migrations.
4. Edge Functions → Secrets: set provider credentials and internal secrets only here; rotate
   any key previously exposed or stored under legacy names.
5. Storage: verify product image bucket policies and limits; test anonymous read/write behavior.
6. Project Settings → Team/Access and logs: MFA for members, least privilege, active keys and
   integrations reviewed, alerts enabled.

## Exit Criteria

The feature is ready for implementation only when the functional, security and console checks
above are reproducible in a non-production environment and the approved LGPD privacy/retention
policy is available to the product team.

## Auth and environment hardening

Before enabling production, turn on email confirmation, use only approved production/preview
redirect URLs, configure a strong password policy and leaked-password protection when available.
Require reauthentication for sensitive changes and MFA for administrators. Configure separate
Development, Preview and Production Vercel environments with only `VITE_SUPABASE_URL` and the
public Supabase key; Preview protection and domain allowlists are mandatory. Provider tokens,
service-role keys and webhook secrets belong only in Supabase Edge Function secrets.

## Validation evidence

Local validation on 2026-08-22: `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run build` passed. The
frontend source and generated bundle were scanned for secret variable names; only server-side
Edge Function references were found. `supabase db lint --local` was attempted but requires the
local Docker runtime, which was unavailable in this environment (Docker daemon/config access was
not available and port 54322 was not listening). Deno is not installed in the local environment,
so the Edge Function contract suites were not executable here. Security Advisor, dependency audit,
secret scan against the deployed environment and the Supabase/Vercel Preview journey remain
required before production approval.
