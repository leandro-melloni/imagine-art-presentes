# Research: Marketplace com Conta e Checkout

**Date**: 2026-08-22

## Decision: Manter TypeScript e a estrutura existente

**Rationale**: O repositório já usa TypeScript em `apps/web/src` e em todas as Edge Functions.
Migrar para JavaScript ou criar uma nova camada aumentaria o risco sem gerar valor para o
usuário. O frontend continuará em Vite e o backend continuará em Supabase Edge Functions.

**Alternatives considered**: Migrar para outro framework; rejeitado por contrariar a
continuidade solicitada e o design implantado.

## Decision: Supabase Auth para identidade; perfil separado para dados pessoais

**Rationale**: Senhas devem permanecer no Auth gerenciado, nunca em uma tabela própria. A
tabela de perfil referencia o ID de `auth.users`, mantém apenas dados necessários e usa RLS.
E-mail confirmado, recuperação, reautenticação e MFA de administradores ficam no escopo do
Auth. A autorização não deve confiar em `user_metadata`, pois esse conteúdo pode ser alterado
pelo usuário; funções administrativas devem usar claims controladas ou uma tabela de funções.

**Alternatives considered**: Senha própria em `public`; rejeitado por duplicar responsabilidade
de autenticação e ampliar o risco de vazamento.

**Source**: [Supabase Auth](https://supabase.com/docs/guides/auth), [password security](https://supabase.com/docs/guides/auth/password-security)
 e [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Decision: RLS por proprietário e função, com service role somente no servidor

**Rationale**: O cliente usa chave publicável e o token do usuário; as policies limitam perfis,
endereços e pedidos pelo `auth.uid()`. Operações administrativas passam por funções que
validam JWT, função e payload. O service role nunca deve ser enviado ao navegador e seu uso
deve ser concentrado em operações server-side indispensáveis.

**Alternatives considered**: Permitir acesso total para `authenticated`; rejeitado porque
qualquer conta autenticada poderia ler ou alterar dados de outra conta e configurações.

**Source**: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) e
[user data management](https://supabase.com/docs/guides/auth/managing-user-data).

## Decision: Edge Functions com autenticação explícita e webhooks assinados

**Rationale**: Funções chamadas pela aplicação devem manter `verify_jwt = true` e derivar o
usuário do JWT. Webhooks de pagamento não possuem JWT do Supabase; devem ter endpoint público
somente no nível de transporte, validar assinatura do provedor, timestamp, idempotência e
estado permitido antes de atualizar o pedido. CORS deve aceitar apenas origens configuradas.

**Alternatives considered**: Uma única função pública usando service role; rejeitado por
permitir abuso, bypass de RLS e exposição de operações administrativas.

**Source**: [Securing Edge Functions](https://supabase.com/docs/guides/functions/auth) e
[Authorization headers](https://supabase.com/docs/guides/functions/auth-headers).

## Decision: Adaptadores de pagamento e transporte com contratos internos estáveis

**Rationale**: InfinitePay e Correios serão as primeiras configurações, mas o domínio deve
conhecer apenas operações de criar/consultar pagamento, receber webhook, cotar frete e rastrear
entrega. Credenciais, mapeamentos de status, timeout e fallback ficam no backend. Isso permite
troca ou adição de provedores sem alterar a jornada do comprador.

**Alternatives considered**: Chamadas diretas do frontend para cada fornecedor; rejeitado por
expor segredos, acoplar UI ao fornecedor e dificultar auditoria.

## Decision: Configuração separada por ambiente na Vercel e Supabase

**Rationale**: O frontend só recebe valores públicos com prefixo `VITE_`; secrets de funções
ficam no ambiente Supabase. Development, Preview e Production devem ter configurações distintas,
com novo deployment após mudanças. Domínios e redirects devem ser allowlists explícitas.

**Source**: [Vercel environment variables](https://vercel.com/docs/environment-variables).

## Decision: Segurança e operação como gate de lançamento

**Rationale**: O estado atual contém `verify_jwt = false`, CORS wildcard, service role em todas
as funções e policies amplas. A feature não pode ser considerada pronta sem corrigir esses
pontos, testar isolamento entre contas, não duplicação de pagamento, logs sem segredos e
solicitações LGPD.

**Alternatives considered**: Entregar primeiro a UI e corrigir segurança depois; rejeitado
porque criaria dados pessoais e financeiros em fluxos vulneráveis.

## Decision: Console changes documented as operational acceptance criteria

**Rationale**: Variáveis, Auth, RLS, secrets, Storage, MFA, domínios, redirects e proteção de
deployments são configurações fora do código. O checklist operacional fica em `quickstart.md`
para que uma implantação reproduzível seja possível e auditável.

**LGPD note**: A política de privacidade, bases legais, prazos de retenção, canal do titular,
contratos com provedores e definição de controlador/operador exigem validação jurídica antes
da produção; o plano cobre controles técnicos, não substitui essa validação.
