# Feature Specification: Marketplace com Conta e Checkout

**Feature Branch**: `001-marketplace-checkout`

**Created**: 2026-08-22

**Status**: Draft

**Input**: User description: "Evoluir a página como um marketplace profissional, mantendo a experiência atual, com login, dados de usuário, pagamento centralizado, cálculo de frete, integrações futuras de pagamento e transporte e proteção conforme a LGPD, tomando como referência marketplaces consolidados."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Criar conta e acessar a área pessoal (Priority: P1)

Como comprador, quero criar uma conta com meus dados e acessar minha área pessoal para
reutilizar informações de entrega e acompanhar minhas compras.

**Why this priority**: A conta é a base para checkout recorrente, endereço salvo e histórico
de pedidos, sem impedir compras de visitantes.

**Independent Test**: Criar uma conta, sair e entrar novamente, verificar os dados pessoais e
confirmar que uma senha inválida não concede acesso.

**Acceptance Scenarios**:

1. **Given** que o visitante informa nome completo, e-mail, usuário, telefone, senha e
   endereço completo válido, **When** confirma o cadastro, **Then** a conta é criada e o
   visitante recebe confirmação do resultado.
2. **Given** que o usuário informa e-mail ou usuário já cadastrado, **When** tenta concluir o
   cadastro, **Then** o sistema rejeita o duplicado sem expor dados da conta existente.
3. **Given** que o usuário possui uma conta, **When** informa credenciais válidas, **Then**
   acessa a área pessoal e vê seus dados e endereços salvos.
4. **Given** que o usuário informa uma senha inválida, **When** tenta entrar, **Then** o
   acesso é negado com mensagem genérica e sem revelar qual credencial falhou.

---

### User Story 2 - Comprar como visitante e calcular frete (Priority: P1)

Como visitante, quero informar meu CEP no produto ou no carrinho para conhecer opções de
entrega antes de criar uma conta.

**Why this priority**: O cálculo antecipado reduz surpresa no checkout e mantém a experiência
atual para quem ainda não deseja se cadastrar.

**Independent Test**: Informar um CEP válido sem login, consultar as opções de entrega e
verificar prazo e preço antes de iniciar o checkout.

**Acceptance Scenarios**:

1. **Given** que o visitante está em um produto ou carrinho, **When** informa um CEP válido,
   **Then** vê as opções de transporte disponíveis, prazo estimado e preço total de cada uma.
2. **Given** que o visitante informa um CEP incompleto, inválido ou inexistente, **When**
   solicita o cálculo, **Then** recebe orientação para corrigir o CEP sem perder o carrinho.
3. **Given** que nenhum método atende ao CEP ou à dimensão do pedido, **When** solicita o
   cálculo, **Then** recebe uma mensagem clara e pode alterar o endereço ou tentar novamente.
4. **Given** que o visitante solicita a cotação a partir da página de produto, carrinho ou
   checkout, **When** envia um CEP válido, **Then** a resposta de frete aparece sem erro
   bloqueante de navegação e com indicação clara de sucesso, indisponibilidade ou correção
   necessária.

---

### User Story 3 - Finalizar pedido com endereço e pagamento (Priority: P1)

Como comprador, quero confirmar endereço, frete e pagamento em um único fluxo para concluir
minha compra com segurança.

**Why this priority**: O checkout é o momento de conversão e precisa reduzir erros, abandono
e dúvidas sobre o valor final.

**Independent Test**: Com produtos no carrinho, selecionar ou informar endereço, escolher um
método de entrega, pagar e verificar a confirmação do pedido.

**Acceptance Scenarios**:

1. **Given** que o comprador está logado e possui endereço válido, **When** seleciona endereço
   e opção de entrega, **Then** vê um resumo com produtos, frete, descontos, total e prazo.
2. **Given** que o comprador não está logado, **When** inicia o checkout, **Then** pode entrar,
   criar conta ou continuar como visitante conforme a experiência atual do site.
3. **Given** que o comprador escolhe uma opção de pagamento disponível, **When** confirma o
   pagamento, **Then** o pedido só é confirmado após o retorno aprovado do provedor e o usuário
   recebe um identificador e o resumo da compra.
4. **Given** que o pagamento é recusado, cancelado ou fica pendente, **When** o provedor
   retorna o resultado, **Then** o pedido exibe o status correspondente, não duplica a cobrança
   e oferece uma ação segura para tentar novamente quando aplicável.

---

### User Story 4 - Gerenciar pedidos, dados pessoais e a área Minha Conta (Priority: P2)

Como comprador, quero atualizar meus dados, endereços e consultar meus pedidos em uma área
Minha Conta clara, refinada e consistente com um marketplace de alto padrão para controlar
minhas informações e acompanhar a entrega.

**Why this priority**: Transparência e autonomia aumentam confiança e reduzem contatos de
suporte.

**Independent Test**: Alterar um endereço, consultar um pedido anterior e confirmar que o
usuário não consegue acessar dados de outra conta.

**Acceptance Scenarios**:

1. **Given** que o usuário está autenticado, **When** adiciona, edita ou remove um endereço,
   **Then** a alteração é validada e refletida no próximo checkout.
2. **Given** que o usuário possui pedidos, **When** abre seu histórico, **Then** vê somente
   seus pedidos, status, valores, forma de entrega e informações permitidas de rastreio.
3. **Given** que o usuário solicita acesso, correção ou exclusão de seus dados, **When** a
   solicitação é válida, **Then** o sistema apresenta o procedimento e registra o atendimento
   conforme a política de privacidade aplicável.
4. **Given** que o usuário abre a área Minha Conta, **When** navega entre perfil, endereços,
   pedidos, privacidade e suporte, **Then** encontra uma interface visualmente premium, com
   hierarquia clara, estados consistentes e sem confundir tarefas administrativas com ações de
   cliente.

---

### User Story 5 - Administrar provedores de pagamento e transporte (Priority: P2)

Como responsável pela operação, quero cadastrar e ativar provedores de pagamento e transporte
sem alterar a jornada do comprador.

**Why this priority**: A capacidade de trocar ou adicionar parceiros reduz dependência de um
único fornecedor e permite evolução comercial.

**Independent Test**: Ativar um provedor de pagamento ou transporte, realizar um cálculo ou
checkout de teste e desativá-lo sem afetar pedidos já registrados.

**Acceptance Scenarios**:

1. **Given** que um administrador autorizado cadastra um provedor com configuração válida,
   **When** o ativa, **Then** ele aparece somente nas jornadas compatíveis e passa por uma
   verificação de disponibilidade.
2. **Given** que um provedor está indisponível, **When** o comprador calcula frete ou paga,
   **Then** o sistema tenta outra opção ativa quando possível ou explica a indisponibilidade
   sem perder dados do carrinho.
3. **Given** que um provedor é desativado, **When** existem pedidos anteriores, **Then** os
   pedidos preservam seu histórico e status sem depender da configuração atual.
4. **Given** que um administrador abre a área administrativa, **When** consulta as seções de
   pagamento e transporte, **Then** encontra claramente as configurações do InfinitePay e dos
   serviços de frete, separadas por categoria e disponíveis apenas para quem tem permissão.

---

### User Story 6 - Separar área administrativa e catálogo (Priority: P1)

Como comprador, quero acessar apenas o catálogo e minha área de conta, enquanto um
administrador vê uma área administrativa separada, para que cada perfil encontre apenas o que
precisa sem expor controles indevidos.

**Why this priority**: Separar claramente os caminhos reduz risco de acesso indevido, evita
confusão na navegação e deixa a experiência do cliente diferente da operação interna.

**Independent Test**: Entrar como administrador e como comprador comum, verificar que cada um
vê apenas a área apropriada e que tentativas de abrir a área do outro perfil são bloqueadas ou
redirecionadas com mensagem genérica.

**Acceptance Scenarios**:

1. **Given** que um administrador está autenticado, **When** entra na área administrativa,
   **Then** vê os controles operacionais e as configurações de pagamento e transporte.
2. **Given** que um cliente comum está autenticado, **When** navega no site, **Then** vê o
   catálogo, a conta e o checkout, sem enxergar ações administrativas no fluxo normal.
3. **Given** que um usuário sem permissão tenta abrir uma tela administrativa, **When** o acesso
   é solicitado por menu ou link direto, **Then** o sistema bloqueia o acesso sem revelar
   detalhes internos.

### Edge Cases

- O CEP pode ser válido, mas não possuir cobertura para um produto, região ou dimensão do
  pedido.
- O endereço salvo pode ter sido alterado depois da criação do pedido; o pedido deve preservar
  o endereço usado na compra.
- O preço ou prazo do frete pode mudar entre a consulta e a confirmação; o checkout deve
  recalcular e solicitar confirmação antes de cobrar valor diferente.
- O pagamento pode ser aprovado pelo provedor e a resposta pode ser perdida; o sistema não
  deve gerar cobrança ou pedido duplicado ao repetir a consulta.
- O usuário pode perder a sessão durante o checkout; o carrinho deve ser preservado quando
  possível e nenhuma credencial ou dado sensível deve aparecer na URL ou em mensagens.
- O usuário pode solicitar exclusão enquanto houver obrigação legal de retenção de registros;
  a resposta deve explicar o limite e aplicar anonimização quando cabível.
- Tentativas repetidas de login, cálculo ou pagamento podem indicar abuso e devem receber
  limitação e tratamento seguro.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O sistema MUST permitir criação de conta com nome completo, e-mail, nome de
  usuário, telefone, senha e endereço completo, validando campos obrigatórios e formatos.
- **FR-002**: O sistema MUST permitir login, logout, recuperação de acesso e atualização de
  dados, sem revelar se uma conta existe durante falhas de autenticação ou recuperação.
- **FR-003**: O sistema MUST permitir que cada usuário mantenha um ou mais endereços completos,
  selecione um endereço padrão e remova endereços que não estejam vinculados a uma obrigação
  de retenção.
- **FR-004**: O sistema MUST permitir cálculo de frete por CEP para visitantes e usuários
  logados, exibindo preço, prazo estimado, cobertura e método de transporte.
- **FR-005**: O sistema MUST calcular o frete considerando destino, produtos, quantidade e
  características necessárias do pedido, e MUST informar quando o cálculo não for possível.
- **FR-006**: O sistema MUST permitir cadastrar, configurar, ativar, desativar e priorizar
  provedores de transporte, começando por Correios ou equivalente disponível.
- **FR-007**: O sistema MUST centralizar as opções de pagamento no checkout, começando por
  InfinitePay ou provedor equivalente configurado, sem acoplar a jornada a um único parceiro.
- **FR-008**: O sistema MUST apresentar resumo final com itens, valores, descontos, frete,
  total, endereço, método de entrega, forma de pagamento e prazo antes da confirmação.
- **FR-009**: O sistema MUST registrar pedidos com status de pagamento e entrega, preservar o
  resumo da compra no momento da confirmação e impedir duplicidade de pedido ou cobrança.
- **FR-010**: O sistema MUST permitir que administradores autorizados cadastrem e gerenciem
  provedores futuros por uma configuração centralizada, com validação, teste e auditoria.
- **FR-011**: O sistema MUST aplicar controle de acesso por função e garantir que cada usuário
  veja e altere somente seus próprios dados, pedidos e endereços.
- **FR-012**: O sistema MUST proteger credenciais e dados pessoais durante coleta, transmissão,
  armazenamento, suporte e exibição, minimizando dados e restringindo acesso por necessidade.
- **FR-013**: O sistema MUST registrar eventos relevantes de segurança, autenticação, alteração
  de dados, pagamento e administração sem registrar senhas, dados completos de pagamento ou
  outros segredos.
- **FR-014**: O sistema MUST oferecer transparência sobre finalidade, uso, compartilhamento,
  retenção e direitos relacionados aos dados pessoais, em linguagem acessível e compatível
  com a LGPD.
- **FR-015**: O sistema MUST oferecer mecanismos para solicitação de acesso, correção,
  portabilidade quando aplicável, oposição e exclusão, respeitando obrigações legais de
  retenção e mantendo registro do atendimento.
- **FR-016**: O sistema MUST manter o fluxo de compra atual reconhecível, incluindo compra
  como visitante quando já suportada, e apresentar estados de carregamento, erro, vazio,
  sucesso e pagamento pendente de forma consistente.
- **FR-017**: O sistema MUST atender aos padrões de acessibilidade adotados pelo projeto em
  autenticação, endereço, cálculo de frete, checkout e gerenciamento de pedidos.
- **FR-018**: O sistema MUST mostrar cálculo de frete e atualização do total em até 3 segundos
  em pelo menos 95% das consultas em condições normais, ou informar claramente que está
  aguardando um provedor externo.
- **FR-019**: O sistema MUST permitir configurar limites, prioridades e mensagens de fallback
  para indisponibilidade de provedores sem expor detalhes técnicos ou segredos.
- **FR-020**: O sistema MUST separar a área administrativa da experiência de catálogo do cliente,
  exibindo controles administrativos apenas para usuários autorizados e mantendo o catálogo,
  a conta e o checkout como a experiência padrão do comprador.
- **FR-021**: O sistema MUST apresentar a área Minha Conta com uma experiência visual coerente
  com um marketplace de alto padrão, com navegação clara para perfil, endereços, pedidos,
  privacidade e suporte, sem misturar tarefas administrativas.

### Key Entities *(include if feature involves data)*

- **Conta de usuário**: Identidade do comprador, credenciais, dados de contato, preferências,
  consentimentos e estado de acesso.
- **Endereço**: Local de cobrança ou entrega associado a uma conta, com versão preservada no
  pedido confirmado.
- **Carrinho**: Itens selecionados, quantidades e contexto temporário de entrega.
- **Cotação de frete**: Destino, opções disponíveis, preço, prazo, validade e provedor usado.
- **Provedor**: Configuração operacional de pagamento ou transporte, estado, prioridade,
  capacidades e registros de auditoria sem segredos.
- **Pedido**: Itens, valores, endereço, frete, pagamento, status, identificador e histórico
  imutável dos dados relevantes no momento da compra.
- **Solicitação de privacidade**: Pedido do titular, tipo de direito, estado, responsável,
  prazos e evidências do atendimento.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Pelo menos 90% dos novos usuários concluem cadastro e primeiro acesso em até
  3 minutos, sem assistência.
- **SC-002**: Pelo menos 95% das consultas de frete com dados válidos exibem resultado ou
  mensagem acionável em até 3 segundos em condições normais.
- **SC-003**: Pelo menos 90% dos compradores concluem checkout sem precisar repetir endereço,
  frete ou pagamento após a primeira confirmação válida.
- **SC-004**: 100% dos pedidos confirmados exibem ao comprador um resumo consistente de itens,
  total, endereço, entrega e estado do pagamento.
- **SC-005**: 100% dos testes de autorização impedem acesso entre contas e 100% dos testes de
  exposição de segredos não encontram senhas ou dados completos de pagamento em telas, URLs,
  registros ou mensagens.
- **SC-006**: Pelo menos 95% das tentativas de pagamento apresentam ao comprador um estado
  compreensível — aprovado, recusado, pendente ou falho — sem duplicidade de pedido ou cobrança.
- **SC-007**: Pelo menos 85% dos usuários avaliadores classificam como fácil localizar conta,
  frete, pagamento e pedidos em uma pesquisa de usabilidade.
- **SC-008**: 100% das solicitações válidas de direitos do titular recebem protocolo, status e
  resposta dentro do prazo definido pela política de privacidade e pelas obrigações aplicáveis.

## Assumptions

- A experiência visual e o carrinho existentes serão preservados e evoluídos gradualmente.
- A primeira versão usará e-mail e senha; autenticação social e multifator podem ser fases
  posteriores, sem bloquear o desenho dos controles de segurança.
- InfinitePay será o primeiro provedor de pagamento configurado quando disponível; o produto
  deve suportar novos provedores sem alterar o fluxo principal.
- Correios será o primeiro método de transporte configurado quando disponível; outros métodos
  poderão ser adicionados com a mesma experiência de cotação.
- O marketplace venderá os produtos do catálogo atual; gestão de múltiplos vendedores,
  comissões, repasses e anúncios de terceiros ficam fora desta versão.
- Valores, credenciais de provedores, políticas de retenção e prazos legais serão fornecidos
  por responsáveis autorizados antes da ativação em produção.
- O cálculo de frete depende da disponibilidade e da qualidade dos dados fornecidos pelos
  provedores externos; indisponibilidade deve resultar em fallback ou mensagem acionável.
- O tratamento de dados seguirá a LGPD, a política de privacidade do negócio e orientação do
  responsável legal pela proteção de dados.
