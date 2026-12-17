# Implementation Plan: Marketplace com Conta e Checkout

**Branch**: `001-marketplace-checkout` | **Date**: 2026-08-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-marketplace-checkout/spec.md`

## Summary

Evoluir o catálogo existente para um marketplace com conta de usuário, endereços,
cotação de frete para visitantes e usuários, checkout com pagamento centralizado,
histórico de pedidos, uma área "Minha Conta" com experiência premium e controles de
privacidade. A implementação preservará a estrutura
`apps/web` e `supabase`, o sistema visual atual e as linguagens já usadas: Vite com
TypeScript no frontend e TypeScript/Deno nas Edge Functions.

O plano prioriza uma fronteira segura: o navegador usa apenas a chave publicável do
Supabase; operações administrativas, pagamento, frete e webhooks ficam em funções
autenticadas ou assinadas; o banco aplica RLS por usuário e função; provedores são
adaptadores configuráveis, sem expor credenciais.

## Technical Context

**Language/Version**: TypeScript existente; Vite 5.x no frontend; TypeScript/Deno nas
Supabase Edge Functions; SQL/PostgreSQL 15 nas migrations.

**Primary Dependencies**: `@supabase/supabase-js` 2.x, Vite, Supabase Auth, PostgreSQL,
provedor de pagamento configurável (InfinitePay inicialmente) e provedores de transporte
configuráveis (Correios inicialmente).

**Storage**: Supabase PostgreSQL com migrations; Supabase Auth para identidade e credenciais;
Storage existente para imagens de produtos. Dados de cartão não serão armazenados pelo
projeto.

**Testing**: A suíte atual não está declarada no `package.json`; o plano introduz testes
unitários para validações e adaptadores, testes de contrato para funções e testes de
integração para RLS, Auth, checkout, webhooks e idempotência. O build atual (`npm run build`)
permanece gate obrigatório.

**Target Platform**: Navegadores modernos hospedados na Vercel; Supabase Edge Functions e
PostgreSQL gerenciado; integrações HTTPS externas.

**Project Type**: Monorepo web com frontend SPA/catalogo-admin e backend serverless com banco.

**Performance Goals**: Cotação de frete em até 3 segundos em 95% das consultas normais;
checkout responsivo com estados explícitos; nenhuma chamada de provedor externo bloqueia
indefinidamente a interface.

**Constraints**: Não migrar de Vite, não reestruturar `apps/web` ou `supabase`, não modificar
o design system implantado; não expor chaves secretas no bundle; manter compra como visitante;
LGPD, menor privilégio, RLS, autenticação e idempotência são requisitos de lançamento.

**Scale/Scope**: Catálogo atual, compradores autenticados ou visitantes, administradores
existentes, uma loja e múltiplos provedores cadastráveis. A área administrativa será
separada da experiência do comprador, com controles internos e páginas do catálogo em
jornadas distintas. Multi-vendedor, comissões, repasses e programa de marketplace ficam
fora desta versão.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|-----------|------|--------|
| Qualidade de Código | Reutilizar TypeScript, separar domínio de provedores, validar entradas e documentar exceções. | PASS |
| Testes por Padrão | Cada fluxo crítico terá testes unitários, de contrato, integração e segurança antes do merge. | PASS |
| Experiência Consistente do Usuário | Preservar componentes, linguagem, estados e navegação existentes; adicionar apenas estados necessários ao checkout. | PASS |
| Performance Mensurável | Medir cotação, checkout e carregamento; aplicar timeout, fallback e observabilidade. | PASS |
| Simplicidade e Evolução Segura | Adicionar tabelas/migrations incrementais e contratos de provedor estáveis, sem abstração especulativa. | PASS |

**Pre-existing security violations that this plan must close before release**:

- `supabase/config.toml` declara `create-order` com `verify_jwt = false`.
- `supabase/functions/_shared/cors.ts` permite qualquer origem.
- `getAdminClient()` usa `service_role` e as funções não fazem autorização por usuário/função.
- A migration inicial concede `authenticated full access` a tabelas administrativas e de pedidos.
- A policy pública permite inserir pedidos sem limitar payload, abuso ou vínculo de usuário.

Esses itens são tratados como parte desta feature, pois impedir a correção deles deixaria
pagamento, endereço e pedidos vulneráveis. A implementação deve falhar o gate de segurança
se qualquer função sensível continuar pública ou se RLS permitir acesso entre contas.

## Project Structure

### Documentation (this feature)

```text
specs/001-marketplace-checkout/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── checkout.md
│   ├── payment-provider.md
│   └── shipping-provider.md
└── tasks.md              # criado por $speckit-tasks
```

### Source Code (repository root)

```text
apps/web/
├── src/
│   ├── auth/              # sessão, cadastro, recuperação e perfil
│   ├── checkout/          # endereço, frete, pagamento e resumo
│   ├── orders/            # histórico e status do comprador
│   ├── services/          # chamadas ao Supabase e funções
│   ├── shared/            # validações, tipos e estados de UI
│   └── styles.css         # preservado; somente extensões necessárias
├── public/
└── vercel.json            # rewrites existentes + headers seguros revisados

supabase/
├── migrations/            # perfil, endereços, cotações, pagamentos e RLS
├── functions/
│   ├── _shared/            # auth, CORS, validação, erros e idempotência
│   ├── create-order/       # usuário/visitante conforme contrato
│   ├── quote-shipping/     # cotação pública limitada por CEP
│   ├── create-payment/     # inicia pagamento sem receber segredo no cliente
│   ├── payment-webhook/    # assinatura, idempotência e atualização de status
│   └── ...existentes/      # autorização de admin adicionada sem renomear funções
└── config.toml             # verify_jwt explícito por função
```

**Structure Decision**: manter os dois limites atuais. O frontend permanece em `apps/web`
e o backend/banco permanece em `supabase`; novos módulos são agrupados por jornada e
responsabilidade, sem criar outro app, pacote ou framework.

## Phase 0: Research

As decisões e fontes estão consolidadas em [research.md](./research.md). O resultado resolve
as dúvidas de autenticação, RLS, Edge Functions, Vercel, provedores e operação segura.

## Phase 1: Design

- [data-model.md](./data-model.md) define entidades, relações, estados, validações e limites
  de retenção.
- [contracts/checkout.md](./contracts/checkout.md), [contracts/payment-provider.md](./contracts/payment-provider.md)
  e [contracts/shipping-provider.md](./contracts/shipping-provider.md) definem contratos
  estáveis para frontend, funções e integrações externas.
- A área administrativa, a experiência "Minha Conta" e o fluxo de frete por CEP usam os
  mesmos contratos de acesso, validação e estado para evitar divergência entre a jornada
  do catálogo e a jornada interna.
- [quickstart.md](./quickstart.md) define a validação local, no Supabase e na Vercel,
  incluindo os ajustes de console necessários.

## Console Changes Required Before Production

### Vercel

1. Definir Root Directory como `apps/web`, instalar dependências nesse diretório, usar `npm run build`
   e publicar `apps/web/dist`.
2. Cadastrar separadamente em Development, Preview e Production apenas `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_ANON_KEY`/chave publicável. Nunca cadastrar `service_role`, secret keys,
   credenciais de pagamento ou frete como variáveis `VITE_*`.
3. Após alterar variáveis, criar novo deployment; variáveis não alteram deployments anteriores.
4. Restringir domínios de produção, ativar proteção de deployments Preview e limitar acesso à
   equipe necessária; revisar logs para que não contenham PII ou segredos.
5. Revisar `vercel.json` para headers de segurança compatíveis com o SPA, CSP inicialmente
   report-only e depois enforce, HSTS somente após HTTPS validado, `frame-ancestors`,
   `X-Content-Type-Options` e `Referrer-Policy`. A CSP deve permitir somente os domínios
   efetivamente usados pelo Supabase e provedores.

### Supabase Dashboard

1. Em Authentication, habilitar confirmação de e-mail, definir URLs de redirect apenas para
   produção e previews autorizados, configurar SMTP transacional e revisar limites de login,
   recuperação e OTP.
2. Aplicar política forte de senha, proteção contra senhas vazadas quando disponível no plano,
   reautenticação para trocar senha e MFA para administradores.
3. Em Database, executar Security Advisor, confirmar RLS em todas as tabelas públicas, remover
   policies amplas e testar anon/authenticated/admin em cada tabela.
4. Em Edge Functions, cadastrar secrets somente no ambiente Supabase; manter service/secret keys
   fora do frontend; deixar `verify_jwt` ativo para funções de usuário e usar assinatura própria
   para webhooks externos.
5. Em Storage, trocar bucket público de imagens por acesso público somente se cada imagem puder
   ser pública; bloquear upload/remoção para anon e restringir policies por função, MIME, tamanho
   e prefixo. Não armazenar documentos pessoais nesse bucket.
6. Cadastrar credenciais de InfinitePay, Correios e futuros provedores como secrets separados,
   com menor escopo, rotação documentada e ambiente de teste antes de produção.
7. Configurar alertas, retenção de logs e acesso ao projeto com MFA; revisar membros, tokens,
   integrações e chaves periodicamente.

## Post-Design Constitution Check

| Gate | Result |
|------|--------|
| Código permanece TypeScript e estrutura original | PASS |
| Testes e gates de segurança estão definidos antes da implementação | PASS |
| Design atual não é substituído | PASS |
| Metas de performance e fallback estão mensuráveis | PASS |
| RLS, secrets, autorização e webhooks têm responsabilidades explícitas | PASS |

No constitutional violation requires a complexity exception.
