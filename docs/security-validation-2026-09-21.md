# Validação de proteção do ambiente — 2026-09-21

## Parecer

**Reprovado para produção até a correção dos itens críticos abaixo.**

Esta auditoria separa controles comprovados no código, controles consultados na
plataforma e controles que ainda dependem de evidência operacional. Após nova
autenticação, as verificações remotas foram repetidas no projeto correto e
vinculado: **Imagine Art**, ref. `xwaflarqkooltziusmbl`, região `us-west-2`,
status `ACTIVE_HEALTHY`.

## Resultado por controle

| Controle | Resultado | Evidência |
|---|---|---|
| Criptografia em repouso no Supabase hospedado | Parcial | A plataforma declara criptografia em repouso por padrão e o projeto hospedado correto foi identificado. Backups, Storage, exports e dispositivos locais ainda precisam de evidência operacional. |
| APIs HTTP Supabase | Aprovado | A API da Edge Function respondeu por HTTPS com HSTS (`max-age=31536000; includeSubDomains; preload`). A plataforma também exige SSL nas APIs HTTP. |
| Cliente web e Edge Functions | Aprovado no código | URLs do Supabase e dos provedores exigem HTTPS, exceto localhost/127.0.0.1. |
| Conexão direta PostgreSQL/Supavisor/PgBouncer | **Reprovado** | `ssl-enforcement get` retornou `database: false` no projeto Imagine Art. Conexões diretas podem ser feitas sem TLS. |
| Validação do certificado em clientes SQL | Não comprovado | Não há configuração versionada de `sslmode=verify-full` nem evidência da CA usada pelos clientes. |
| Webhook de pagamento | Corrigido no código; deploy pendente | A InfinitePay não documenta assinatura HMAC para o Checkout Integrado. O webhook agora trata o payload como não confiável e consulta `POST https://api.checkout.infinitepay.io/payment_check` com `handle`, `order_nsu`, `transaction_nsu` e `slug`. O pedido só é aprovado quando a resposta oficial confirma `success=true`, `paid=true` e o valor exato do pedido. A função implantada ainda é a versão anterior. |
| Segredos no bundle frontend | Aprovado | Build verificou 15 arquivos e não encontrou `service_role` ou chaves secretas. |
| Segredos versionados | Aprovado na varredura estática | Apenas `.env.example` está versionado; o `.gitignore` cobre `.env` e `.env.*`. |
| RLS e separação de dados | Parcial | As 25 migrations locais constam no histórico remoto, inclusive as que habilitam RLS e endurecem pedidos anônimos. Ainda falta consultar policies/grants efetivos e executar testes de isolamento contra o banco remoto. |
| Criptografia de campos pessoais | Não implementado | Nome, telefone, e-mail e endereço ficam legíveis para papéis SQL autorizados e em dumps lógicos. Isso não invalida criptografia de disco, mas não protege contra esse modelo de ameaça. |
| Backups, WAL, réplicas e exports | Não comprovado | Retenção, criptografia, teste de restauração e armazenamento seguro de exports não foram evidenciados. |
| Dependências web | Aprovado | `npm audit --omit=dev --audit-level=high`: 0 vulnerabilidades. |

## Verificações executadas

- `npm run build`: aprovado; o validador do artefato examinou 15 arquivos.
- `npm run typecheck`: aprovado.
- `npm audit --omit=dev --audit-level=high`: aprovado, 0 vulnerabilidades.
- Testes Deno da auditoria inicial: **32 aprovados e 5 reprovados**. Após a
  correção, o contrato específico do webhook passou; permanece uma falha
  preexistente de comparação textual no contrato de criação de pagamento.
- Typecheck dos testes Deno: reprovado por 4 erros de tipagem em
  `supabase/functions/tests/security.test.ts`.
- Consulta somente-leitura da plataforma: projeto Imagine Art
  (`xwaflarqkooltziusmbl`) ativo, saudável e vinculado; imposição SSL do banco
  desativada.
- Histórico remoto: as 25 migrations locais estão aplicadas.
- Edge Functions: 20 funções ativas; funções sensíveis exigem JWT. As
  exceções publicadas são `quote-shipping` e `payment-webhook`.
- Sonda HTTPS não persistente no webhook: resposta `400`, HSTS presente e
  execução alcançada sem JWT/assinatura.
- Lista de secrets: apenas nomes e hashes foram consultados; nenhum valor foi
  exibido. `PAYMENT_WEBHOOK_SECRET` e secrets dos provedores não aparecem. Há
  aliases legados `URL`, `ANON_KEY` e `SERVICE_ROLE_KEY` além das variáveis
  padrão `SUPABASE_*`; eles devem ser removidos se nenhuma função implantada
  depender deles.

As falhas iniciais estavam nos contratos de login administrativo, sanitização
do bridge de auditoria, criação de pagamento, verificação do webhook e matriz
de `verify_jwt`. O contrato do webhook foi atualizado e aprovado após a
implementação da confirmação server-to-server recomendada pela documentação
da InfinitePay.

## Bloqueios para aprovação

1. Habilitar SSL enforcement no projeto correto em janela controlada, pois a
   alteração reinicia brevemente o banco. Exigir `sslmode=verify-full` e a CA
   do projeto em todo cliente SQL externo.
2. Implantar a nova versão do webhook e executar uma compra controlada. O
   aceite exige confirmar que um payload fabricado não altera o pedido e que
   uma transação real é aprovada somente após `payment_check`. Não é necessário
   criar `PAYMENT_WEBHOOK_SECRET`, pois esse HMAC não faz parte do contrato
   oficial documentado pela InfinitePay.
3. Confirmar no banco remoto as RLS/policies e grants efetivos das funções
   `security definer`, executar testes de isolamento e revisar os advisors.
4. Registrar evidências de backup/restauração, retenção, Storage e proteção
   de dumps/CSV fora da plataforma.
5. Corrigir ou atualizar os 5 contratos reprovados e os 4 erros de tipagem dos
   testes; executar novamente sem `--no-check`.
6. Remover os aliases legados de secrets depois de comprovar que não possuem
   consumidores, reduzindo a duplicação de credenciais privilegiadas.

## Critério de aceite final

O ambiente só deve ser marcado como protegido quando todos os bloqueios acima
tiverem evidência vinculada ao project ref e ao domínio efetivamente usados em
produção. Criptografia em repouso não substitui RLS, autorização, gestão de
segredos ou assinatura de mensagens; TLS não comprova criptografia de dumps.
