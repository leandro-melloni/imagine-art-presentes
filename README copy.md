# Imagine Art refatorado

Projeto separado em frontend TypeScript e backend com Supabase Edge Functions.

## Estrutura

- `apps/web`: frontend em Vite + TypeScript
- `supabase/migrations`: banco de dados
- `supabase/functions`: backend server-side em Edge Functions

## 1. Criar o projeto no Supabase


Crie um projeto e copie:

- Project URL
- anon key
- service_role key
- project ref

## 2. Frontend

```bash
cd apps/web
cp .env.example .env
```

Preencha o `.env` com a URL e a anon key.

Depois instale e gere o build:

```bash
npm install
npm run build
```

## 3. Supabase CLI

Na raiz do projeto:

```bash

supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase db push
```

## 4. Criar bucket de imagens

No painel do Supabase, crie um bucket público chamado:

```txt
product-images
```

## 5. Secrets das functions

```bash
# SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY
# são disponibilizadas automaticamente nas Edge Functions hospedadas.
# Configure aqui apenas os secrets adicionais exigidos pelos provedores.
```

## 6. Publicar functions

```bash
supabase functions deploy create-order
supabase functions deploy save-product
supabase functions deploy delete-product
supabase functions deploy save-school
supabase functions deploy delete-school
supabase functions deploy save-payment-method
supabase functions deploy delete-payment-method
supabase functions deploy update-order-status
supabase functions deploy save-store-config
supabase functions deploy delete-order
```


## 7. Publicar o frontend

Depois do build, publique a pasta `apps/web/dist` no host do frontend que você preferir.

## 8. Primeiro acesso no admin

- Abra `admin.html`
- faça login
- cadastre produtos, escolas e formas de pagamento

## Observações


- uploads de imagem vão para o bucket `product-images`
- pedidos do catálogo são criados pela function `create-order`
- operações sensíveis do admin passam por Edge Functions
## Marketplace operations

Consulte [Criptografia do banco de dados](docs/database-encryption.md) para a
proteção em repouso do Supabase, acesso pelo backend e verificação de backups.
O [parecer de segurança de 2026-09-21](docs/security-validation-2026-09-21.md)
registra as evidências, reprovações e bloqueios encontrados na auditoria do
ambiente.

Deploy frontend changes from `apps/web` with `npm run build`. Deploy database migrations before
functions, then deploy functions with JWT verification enabled except the signed payment webhook.
Keep separate sandbox and production provider secrets, rotate them through the Supabase secret
manager, and never expose them as `VITE_*` variables.

The customer catalog and the admin panel are separate entry points. Buyers should access
`index.html` for the storefront, account and checkout journey, while authorized staff should
use `admin.html` for provider and operational management. Do not surface admin actions inside
the buyer flow unless the current authenticated user is explicitly authorized for that role.

For rollback, stop enabling the affected provider, preserve existing order snapshots and payment
statuses, and redeploy the last known-good frontend/function versions. Do not delete historical
orders. LGPD deletion requests must anonymize data covered by legal retention and keep the request
protocol, status, responsible actor and due-date evidence. Review audit logs for secrets and PII
after every incident or provider change.
