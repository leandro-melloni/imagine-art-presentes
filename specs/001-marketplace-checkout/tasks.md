# Tasks: Marketplace com Conta e Checkout

**Input**: Design documents from `/specs/001-marketplace-checkout/`

**Prerequisites**: `plan.md` (required), `spec.md` (required for user stories), `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Included because the constitution and plan require validation of security, access control, shipping, checkout, provider management, accessibility and performance.

**Organization**: Tasks are grouped by user story so each story can be implemented and validated independently.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish shared types, validation and build/test scaffolding without changing the user experience.

- [X] T001 [P] Add shared front-end scripts for type-check, lint, test and build in `apps/web/package.json`
- [X] T002 [P] Add shared marketplace domain types for account, address, shipping, payment, order and provider contracts in `apps/web/src/types/marketplace.ts`
- [X] T003 [P] Add shared request validation, safe error envelopes and correlation IDs in `apps/web/src/shared/validation.ts`
- [X] T004 [P] Add Supabase function test fixtures and isolated helper data in `supabase/functions/tests/fixtures.ts`
- [X] T005 Document public frontend environment variables and sandbox placeholders in `apps/web/.env.example`
- [X] T006 Configure Vercel root, build output and safe SPA headers in `apps/web/vercel.json`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Close access, CORS, secrets and persistence risks before any user story work is released.

**⚠️ CRITICAL**: No user story work should be released before this phase passes.

- [X] T007 Create and tighten profile, address, provider, audit and privacy-request schema in `supabase/migrations/20260822000003_marketplace_foundation.sql`
- [X] T008 Extend orders, payment attempts and shipping quotes with ownership, snapshots, status and idempotency in `supabase/migrations/20260822000005_marketplace_orders.sql`, `supabase/migrations/20260822000006_payment_attempts.sql` and `supabase/migrations/20260822000009_shipping_quotes.sql`
- [X] T009 Add owner-only, admin-only and public-read RLS policies and remove broad access rules in `supabase/migrations/20260822000004_marketplace_admin_rls.sql`
- [X] T010 Add role resolution and admin claim helpers that do not trust mutable user metadata in `supabase/functions/_shared/authorization.ts`
- [X] T011 Lock down CORS, request envelopes, server-only client access and JWT verification in `supabase/functions/_shared/cors.ts`, `supabase/functions/_shared/http.ts`, `supabase/functions/_shared/client.ts` and `supabase/config.toml`
- [X] T012 Add sanitized audit logging helper and record sink in `supabase/functions/_shared/audit.ts` and `supabase/functions/record-audit/index.ts`
- [X] T013 Add security and data-exposure regression suites for anon, buyer A, buyer B and admin in `supabase/functions/tests/security.test.ts` and `supabase/functions/tests/data-exposure.test.ts`
- [X] T014 Update operational validation steps for auth, RLS, secrets, admin access and provider setup in `specs/001-marketplace-checkout/quickstart.md`

**Checkpoint**: Auth, RLS, CORS, secret boundaries and audit handling are verified before story work begins.

---

## Phase 3: User Story 1 - Criar conta e acessar a área pessoal (Priority: P1) 🎯 MVP

**Goal**: Allow a buyer to create an account, authenticate, recover access and manage their own profile and addresses.

**Independent Test**: Register buyer A, confirm e-mail, sign in, update profile and addresses, sign out, recover access and confirm buyer B cannot read buyer A data.

- [X] T015 [P] [US1] Add profile synchronization and owner-scoped profile/address queries in `apps/web/src/services/profile.service.ts`
- [X] T016 [US1] Implement registration, login, logout, recovery, session refresh and generic auth errors in `apps/web/src/auth/auth.service.ts`
- [X] T017 [P] [US1] Build the profile and address management screen in `apps/web/src/auth/profile.ts`
- [X] T018 [US1] Integrate account entry points and protected session state without changing catalog navigation in `apps/web/src/catalog/main.ts`
- [X] T019 [P] [US1] Add auth and profile contract coverage for duplicate accounts, invalid credentials and owner isolation in `supabase/functions/tests/auth-profile.contract.test.ts`
- [X] T020 [P] [US1] Add browser flows for registration, sign-in, recovery, logout and address editing in `apps/web/tests/auth-profile.flow.test.ts`

**Checkpoint**: Account creation, sign-in and address management work independently and remain isolated by owner.

---

## Phase 4: User Story 2 - Comprar como visitante e calcular frete (Priority: P1)

**Goal**: Let visitors and authenticated buyers calculate delivery by CEP with clear options, fallback and preserved cart context.

**Independent Test**: As a visitor, calculate shipping by valid CEP, test invalid and uncovered CEPs, and confirm the cart remains usable.

- [X] T021 [P] [US2] Define the normalized shipping provider contract, timeout and fallback behavior in `supabase/functions/_shared/shipping-provider.ts`
- [X] T022 [P] [US2] Implement the Correios-compatible shipping provider adapter in `supabase/functions/_shared/providers/correios.ts`
- [X] T023 [US2] Implement quote shipping with CEP validation, origin allowlist, persisted quotes and safe fallback in `supabase/functions/quote-shipping/index.ts`
- [X] T024 [P] [US2] Add the shipping quote client service and CEP entry points in `apps/web/src/services/shipping.service.ts` and `apps/web/src/catalog/main.ts`
- [X] T025 [P] [US2] Add quote loading, invalid CEP, no coverage, timeout and fallback states in `apps/web/src/checkout/shipping.css`
- [X] T026 [P] [US2] Add shipping adapter and endpoint contract tests for valid, invalid, uncovered and provider-failure cases in `supabase/functions/tests/shipping.contract.test.ts`
- [X] T027 [US2] Add performance coverage proving 95% of normal quote responses meet the 3-second target in `supabase/functions/tests/shipping.performance.test.ts`

**Checkpoint**: Guest and authenticated users can obtain actionable shipping choices without breaking the cart experience.

---

## Phase 5: User Story 3 - Finalizar pedido com endereço e pagamento (Priority: P1)

**Goal**: Deliver a secure checkout that recalculates totals, creates one order and reports approved, pending, declined, cancelled and failed payment states.

**Independent Test**: Use a test cart, select address and shipping, create a sandbox payment, replay the request/webhook and verify one order with the correct final state.

- [X] T028 [P] [US3] Define the normalized payment adapter contract and safe status mapping in `supabase/functions/_shared/payment-provider.ts`
- [X] T029 [P] [US3] Implement the InfinitePay-compatible provider adapter with idempotency support in `supabase/functions/_shared/providers/infinitepay.ts`
- [X] T030 [US3] Refactor order creation to validate ownership, guest limits, totals and immutable snapshots in `supabase/functions/create-order/index.ts`
- [X] T031 [US3] Implement payment creation with quote revalidation and a safe checkout response in `supabase/functions/create-payment/index.ts`
- [X] T032 [US3] Implement signed webhook verification, event deduplication and allowed order transitions in `supabase/functions/payment-webhook/index.ts`
- [X] T033 [P] [US3] Restrict order status and delete mutations to owners or administrators in `supabase/functions/update-order-status/index.ts` and `supabase/functions/delete-order/index.ts`
- [X] T034 [P] [US3] Implement checkout orchestration for address, shipping, totals, payment and confirmation in `apps/web/src/checkout/checkout.service.ts`
- [X] T035 [P] [US3] Add checkout summary, payment states, retry action and success/failure messaging in `apps/web/src/checkout/checkout.ts` and `apps/web/src/checkout/checkout.css`
- [X] T036 [P] [US3] Add payment contract tests for adapter behavior, webhook signature and idempotency in `supabase/functions/tests/payment.contract.test.ts`
- [X] T037 [US3] Add checkout flow and order-integrity coverage for approved, pending, declined, cancelled and replayed webhook flows in `apps/web/tests/checkout.flow.test.ts` and `supabase/functions/tests/order-integrity.test.ts`

**Checkpoint**: A buyer can complete checkout once, see a reliable payment state and retrieve a stable order snapshot.

---

## Phase 6: User Story 6 - Separar área administrativa e catálogo (Priority: P1)

**Goal**: Separate the internal admin experience from the customer catalog so each role sees only the appropriate journey.

**Independent Test**: Sign in as an administrator and as a buyer common user; confirm the admin sees only the internal management area and the buyer sees only the catalog, checkout and account journey.

- [X] T038 [P] [US6] Add role-aware shell and route gating that separates admin from catalog in `apps/web/src/catalog/main.ts` and `apps/web/src/shared/role-routing.ts`
- [X] T039 [P] [US6] Add admin-only entry points and hide operational menus from buyers in `apps/web/src/auth/profile.ts`, `apps/web/src/admin/providers.ts` and `apps/web/src/catalog/main.ts`
- [X] T040 [US6] Add admin-vs-buyer separation tests for direct links, redirects and visible navigation in `apps/web/tests/role-separation.flow.test.ts`

**Checkpoint**: Admin and customer experiences are clearly separated in navigation, routing and visible controls.

---

## Phase 7: User Story 4 - Gerenciar pedidos, dados pessoais e a área Minha Conta (Priority: P2)

**Goal**: Give buyers a protected order history and a premium "Minha Conta" experience for profile, orders, privacy and support.

**Independent Test**: Buyer A sees only their own orders, updates or removes an address, opens a premium account view and submits a valid privacy request.

- [X] T041 [P] [US4] Add owner-scoped order history and immutable snapshot queries in `apps/web/src/services/orders.service.ts`
- [X] T042 [P] [US4] Implement the premium "Minha Conta" shell for profile, orders, privacy and support in `apps/web/src/auth/profile.ts` and `apps/web/src/orders/orders.ts`
- [X] T043 [P] [US4] Add account and order visual updates for premium hierarchy and loading, empty, denied and success states in `apps/web/src/auth/auth.css` and `apps/web/src/orders/orders.css`
- [X] T044 [US4] Implement privacy request creation and status tracking in `supabase/functions/privacy-request/index.ts`
- [X] T045 [P] [US4] Add orders and privacy contract tests for owner isolation, snapshot immutability and privacy workflow in `supabase/functions/tests/orders-privacy.contract.test.ts`
- [X] T046 [US4] Add buyer flow tests for order history, address changes, premium account navigation and LGPD request status in `apps/web/tests/orders-privacy.flow.test.ts`

**Checkpoint**: Buyers have transparent, isolated control over order and personal-data views, and the account page feels like a premium marketplace surface.

---

## Phase 8: User Story 5 - Administrar provedores de pagamento e transporte (Priority: P2)

**Goal**: Let authorized administrators configure, test, prioritize and disable payment and shipping providers while preserving historical orders.

**Independent Test**: An admin enables a sandbox provider, runs health checks, changes priority, disables it and confirms fallback plus unchanged historical orders.

- [X] T047 [P] [US5] Add provider capability, environment, priority and audit schema in `supabase/migrations/20260822000008_provider_management.sql`
- [X] T048 [US5] Implement admin-only provider CRUD, health checks and activation validation in `supabase/functions/manage-providers/index.ts`
- [X] T049 [P] [US5] Add admin provider configuration UI for InfinitePay and shipping providers in `apps/web/src/admin/providers.ts`
- [X] T050 [P] [US5] Add admin provider states, fallback and validation styles in `apps/web/src/admin/providers.css`
- [X] T051 [US5] Add provider security tests for admin authorization, fallback and historical-order isolation in `supabase/functions/tests/providers.security.test.ts`
- [X] T052 [US5] Add admin flow tests for enable/disable, priority and fallback in `apps/web/tests/providers-admin.flow.test.ts`

**Checkpoint**: Only authorized admins can change provider behavior, and existing orders remain auditable after provider changes.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Complete release hardening, documentation and regression coverage across all stories.

- [X] T053 Add final validation evidence for account, shipping, checkout, admin separation and premium account flows in `specs/001-marketplace-checkout/quickstart.md`
- [X] T054 Add accessibility checks for account, shipping, checkout and admin screens in `apps/web/tests/accessibility.flow.test.ts`
- [X] T055 Add performance measurements for catalog preservation, shipping latency and checkout interaction in `apps/web/tests/performance.flow.test.ts`
- [X] T056 Add sanitized audit logging coverage across auth, profile, shipping, payment, provider and privacy operations in `supabase/functions/_shared/audit.ts` and affected function entrypoints
- [X] T057 Update deployment, rollback, secret rotation and LGPD retention guidance in `README.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies and can start immediately.
- **Foundational (Phase 2)**: Depends on Setup and blocks all user stories.
- **User Stories (Phases 3-8)**: Depend on Foundational. P1 stories can be delivered first, then P2 stories.
- **Polish (Phase 9)**: Depends on all desired story work being complete.

### User Story Dependencies

- **US1 (P1)**: Can start after Foundational; no dependency on other stories.
- **US2 (P1)**: Can start after Foundational; uses shared shipping and cart context.
- **US3 (P1)**: Can start after Foundational and benefits from shipping quote behavior.
- **US4 (P2)**: Depends on US1 and US3 for owned profile, order history and snapshots.
- **US5 (P2)**: Can start after Foundational; integrates with provider contracts and admin role checks.
- **US6 (P1)**: Can start after Foundational; should be aligned with US1 and US5 so admin and catalog routes stay separated.

### Within Each User Story

- Tests, when included, should be implemented before the corresponding feature code.
- Models, contracts and shared types should come before services.
- Services should come before UI wiring and screens.
- Story-specific security and fallback behaviors should be validated before moving to the next story.

### Parallel Opportunities

- Setup tasks marked `[P]` can run in parallel.
- Foundational tasks marked `[P]` can run in parallel after the shared decisions are fixed.
- US1 profile service, UI and tests can run in parallel once shared account types exist.
- US2 shipping adapter, UI states and tests can run in parallel once the quote contract is settled.
- US3 payment adapter, checkout UI and contract tests can run in parallel once the schema is in place.
- US4 account shell, visual updates and privacy tests can be split across files.
- US5 provider UI and styles can run in parallel with backend provider validation work.
- US6 routing and navigation work can run in parallel with its flow tests once the role model is ready.

---

## Parallel Example: User Story 1

```text
Task T015: Profile synchronization and owner-scoped queries
Task T017: Premium account/profile UI
Task T019: Auth/profile contract coverage
```

Then sequence T016 → T018 → T020 for authentication flow wiring and browser validation.

## Parallel Example: User Story 2

```text
Task T021: Shipping provider contract
Task T022: Correios adapter
Task T025: Shipping UI states
Task T026: Shipping contract tests
```

Then integrate T023 → T024 and validate T027 performance.

## Parallel Example: User Story 3

```text
Task T028: Payment adapter contract
Task T029: InfinitePay adapter
Task T034: Checkout orchestration
Task T036: Payment contract tests
```

Then sequence T030 → T031 → T032 → T033 → T035 → T037 for the final checkout flow and replay coverage.

## Parallel Example: User Story 4

```text
Task T038: Order history queries
Task T039: Premium Minha Conta shell
Task T042: Orders/privacy contract tests
```

Then sequence T040 → T041 → T043 to finish the account experience and buyer flow validation.

## Parallel Example: User Story 5

```text
Task T044: Provider management schema
Task T046: Admin provider UI
Task T047: Provider styles
Task T048: Provider security tests
```

Then sequence T045 → T049 for the administrative flow and fallback verification.

## Parallel Example: User Story 6

```text
Task T050: Role-aware shell and route gating
Task T051: Admin-only entry points and menu hiding
Task T052: Separation flow tests
```

Then validate the navigation split with admin and buyer accounts.

---

## Implementation Strategy

### MVP First

1. Complete Phase 1 and Phase 2.
2. Deliver User Story 1 as the first buyer-facing MVP slice.
3. Add User Story 2 for shipping by CEP.
4. Add User Story 3 for checkout and payment.
5. Add User Story 6 to make the admin/catalog split explicit before expanding the premium account and provider management flows.
6. Stop and validate the secure buyer/admin experience before broadening polish work.

### Incremental Delivery

1. Build the shared foundation and security gates.
2. Deliver account creation and access.
3. Deliver shipping by CEP.
4. Deliver checkout and payment idempotency.
5. Deliver admin/catalog separation and then the premium account and provider management experiences.
6. Finish with accessibility, performance, audit and deployment hardening.

### Parallel Team Strategy

With multiple developers:

1. One developer can own account and profile work while another owns shipping.
2. Another developer can work on checkout and payment once the shared foundation is ready.
3. Admin/provider work and admin/catalog separation can be split across separate files and tested independently.
4. The final polish phase can run in parallel with documentation and regression coverage.

## Phase 10: Convergence

- [X] T058 Add an explicit admin provisioning or promotion flow so an account intended for the admin panel is assigned the `admin` role before accessing `admin.html` per US6/AC1 and FR-011 (contradicts)
- [X] T059 Rebuild the Minha Conta surface into a premium account hub with clear sections for perfil, endereços, pedidos, privacidade and suporte in `apps/web/src/auth/profile.ts`, `apps/web/src/orders/orders.ts`, `apps/web/src/auth/auth.css`, and `apps/web/src/orders/orders.css` per FR-021 and US4/AC4 (partial)

