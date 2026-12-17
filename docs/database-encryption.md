# Criptografia do banco de dados

## Supabase hospedado

Os projetos hospedados no Supabase já possuem criptografia em repouso por
padrão. Essa proteção é gerenciada pela plataforma e é transparente para o
PostgreSQL, o PostgREST e as Edge Functions. Não existe uma migration deste
projeto que precise ativá-la, nem uma chave de descriptografia que deva ser
enviada pelo frontend ou pelo backend.

Referência: [documentação oficial de criptografia](https://supabase.com/docs/guides/database/extensions/pgsodium).
Os backups gerenciados também têm proteção em repouso, conforme o
[adendo de processamento de dados do Supabase](https://supabase.com/downloads/docs/Supabase%2BDPA%2B231211.pdf).

Essa garantia se refere ao serviço hospedado. O PostgreSQL iniciado localmente
pelo Supabase CLI e instalações self-hosted dependem da criptografia dos discos
e do armazenamento de backups configurada pelo operador.

## Acesso do backend

As funções continuam lendo e gravando os dados normalmente pelo SDK do
Supabase. Os clientes compartilhados em `supabase/functions/_shared/client.ts`
e `supabase/functions/_shared/authorization.ts` já exigem HTTPS, permitindo HTTP
somente em localhost/127.0.0.1 para desenvolvimento.

O ambiente das Edge Functions usa `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_ANON_KEY` (ou
`SUPABASE_PUBLISHABLE_KEY` no cliente autenticado). No Supabase hospedado, as
variáveis padrão são disponibilizadas pela plataforma. A chave de serviço
permanece exclusivamente no backend; ela não é uma chave de criptografia.
O frontend recebe apenas `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

Criptografia de disco não substitui autenticação, RLS e autorização: consultas
autorizadas continuam retornando dados legíveis, inclusive no SQL Editor.
Isso não indica ausência de criptografia em repouso.

## Verificação operacional

Antes de registrar a issue #7 como validada no ambiente implantado:

1. Identifique o projeto e confirme que ele está no Supabase hospedado. Em
   instalações próprias, obtenha evidências de criptografia dos volumes de
   dados, WAL, réplicas e backups com o responsável pela infraestrutura.
2. Confira os backups disponíveis no painel do projeto e a política de
   retenção contratada. Consulte as
   [instruções oficiais de backup](https://supabase.com/docs/guides/platform/backups).
3. Trate exportações SQL, CSV e `pg_dump` como dados legíveis: a criptografia
   do disco da plataforma não acompanha automaticamente um arquivo exportado.
   Armazene essas cópias em armazenamento criptografado com acesso restrito.
4. Em homologação, verifique login, leitura/edição do próprio perfil e endereço,
   criação de pedido, consulta pelo comprador e consulta pelo administrador.
   Confirme também que outro comprador não consegue consultar esses registros.
5. Registre projeto, data, responsável e resultado, sem copiar dados pessoais
   ou segredos para a issue. A análise do código não comprova a configuração
   do ambiente remoto.

## Criptografia adicional de campos

Se o requisito for impedir a leitura de dados pessoais em dumps lógicos ou
por usuários com acesso SQL, será necessário definir um escopo adicional de
criptografia de campos. Perfis e endereços são acessados diretamente pelo
frontend, e pedidos também são consumidos por pagamentos e pelo administrador.
Essa alteração exige adaptar esses caminhos, migrar dados existentes e definir
gestão, rotação e recuperação das chaves antes de modificar o armazenamento.

Não ativar Transparent Column Encryption via `pgsodium` para resolver apenas
a criptografia em repouso: a documentação oficial informa sua depreciação
pendente. Credenciais dos provedores devem continuar nos secrets das Edge
Functions, fora das configurações públicas e do bundle do frontend.
