<!--
Sync Impact Report
- Version change: scaffold → 1.0.0
- Modified principles: none; all five principles are newly defined from the scaffold.
- Added sections: Quality Standards; Development Workflow.
- Removed sections: none.
- Follow-up TODOs: TODO(RATIFICATION_DATE): confirm the project's original adoption date.
-->

# imagine-art-presentes Constitution

## Core Principles

### I. Qualidade de Código (OBRIGATÓRIO)
Todo código MUST ser legível, coeso, modular e acompanhado de tipos, contratos ou
documentação suficiente para tornar seu comportamento verificável. Mudanças MUST evitar
duplicação, acoplamento desnecessário e complexidade sem justificativa; cada exceção MUST
registrar sua razão no código ou na revisão. O objetivo é reduzir regressões e tornar o
produto sustentável para qualquer pessoa da equipe.

### II. Testes por Padrão (OBRIGATÓRIO)
Toda mudança funcional MUST incluir testes automatizados adequados ao risco e ao nível da
alteração. Testes unitários cobrem regras isoladas; testes de integração cobrem contratos,
persistência e dependências reais; testes de fluxo cobrem jornadas críticas do usuário.
Uma alteração MUST passar pelos testes existentes e novos antes de ser integrada, e uma
falha MUST ser corrigida ou explicitamente justificada. Testes tornam a entrega repetível
e impedem que velocidade de desenvolvimento dependa de validação manual.

### III. Experiência Consistente do Usuário
Fluxos equivalentes MUST usar os mesmos padrões de navegação, nomenclatura, feedback,
estados de carregamento, erro, vazio e sucesso. Componentes visuais e interações MUST
reutilizar o design system existente; qualquer novo padrão MUST ser documentado e aplicado
consistentemente em todas as superfícies afetadas. Interfaces MUST atender teclado, leitores
de tela e contraste compatível com os padrões de acessibilidade adotados pelo projeto. A
consistência reduz esforço cognitivo, erros e custo de suporte.

### IV. Performance Mensurável
Cada funcionalidade MUST definir, quando aplicável, metas verificáveis de tempo de resposta,
tempo de carregamento, uso de memória e tamanho de recursos. Mudanças que afetem caminhos
críticos MUST ser avaliadas com medições antes e depois; regressões acima do limite acordado
MUST bloquear a integração ou incluir uma decisão documentada de aceitação. O produto MUST
permanecer responsivo em dispositivos e redes dentro do público-alvo, e otimizações MUST
preservar correção, acessibilidade e clareza do código.

### V. Simplicidade e Evolução Segura
Implementações MUST escolher a solução mais simples que satisfaça os requisitos atuais,
sem abstrações especulativas. Interfaces públicas, dados persistidos e integrações MUST
possuir contratos explícitos e mudanças incompatíveis MUST incluir migração, compatibilidade
temporária ou plano de rollout. A simplicidade reduz superfície de falha e permite evolução
segura sem sacrificar a qualidade.

## Quality Standards

O código MUST passar por lint, formatação, verificação de tipos quando disponível e suíte de
testes relevante antes do merge. Revisões MUST verificar os cinco princípios, acessibilidade,
tratamento de estados de erro e impacto de performance. Dependências novas MUST ter propósito
documentado, licença compatível e impacto aceitável em segurança, tamanho e manutenção.

## Development Workflow

Toda mudança MUST declarar seu objetivo, riscos e critérios de aceite. O desenvolvimento MUST
seguir um ciclo curto de implementação, teste, revisão e validação; mudanças de interface
MUST incluir evidência dos estados relevantes, e mudanças com impacto de performance MUST
incluir medições. O merge é permitido somente quando os gates automatizados passam, os
critérios de aceite são atendidos e eventuais exceções aos princípios estão registradas e
aprovadas por um responsável técnico.

## Governance

Esta constituição prevalece sobre práticas conflitantes do projeto. Emendas MUST ser propostas
com justificativa, impacto esperado e plano de adoção; exigem revisão de um responsável técnico
e atualização deste documento no mesmo change set que altera a prática governada. A versão segue
SemVer: MAJOR para remoção ou redefinição incompatível de princípios, MINOR para novos princípios
ou requisitos materiais, e PATCH para esclarecimentos sem mudança de obrigação.

Cada pull request MUST verificar conformidade com esta constituição, e a revisão periódica MUST
avaliar resultados de testes, métricas de performance, incidentes de experiência e exceções
registradas. Exceções MUST ter escopo, responsável, prazo de revisão e critério de encerramento;
exceções vencidas não são consideradas conformes. TODO(RATIFICATION_DATE): confirmar a data
original de adoção da constituição e substituir este marcador.

**Version**: 1.0.0 | **Ratified**: TODO(RATIFICATION_DATE) | **Last Amended**: 2026-08-22
