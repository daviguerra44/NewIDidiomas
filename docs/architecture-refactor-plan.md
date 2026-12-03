# Arquitetura e plano de consolidação

## Diagnóstico confirmado

O produto possui três superfícies: site institucional, dashboard do aluno e workspace acadêmico de professor/admin. O backend tem dois domínios independentes: o adaptador do MyID original e o acadêmico em D1/R2. O adaptador acadêmico do aluno traduz D1 para o mesmo contrato usado pelo dashboard, o que evita duplicar a experiência do aluno.

As relações centrais já são normalizadas: curso-modelo → aula-modelo/material-base; turma → professor; matrícula → turma/aluno; aula → turma; material → turma/aula; presença → aula/aluno; nota e Evaluation → turma/aluno; homework → turma/aula → entregas por aluno. Não é necessária uma migração apenas para reorganizar a interface.

Os maiores riscos técnicos são a concentração de renderização em `public/dashboard.js` e `public/academy.js`, além do roteador acadêmico extenso. A extração deve ser incremental, preservando o contrato HTTP e os testes existentes.

## Arquitetura de informação aplicada

### Aluno

- Aprendizado: visão geral, cursos e biblioteca.
- Acompanhamento: Report Card, calendário/presença e plano de estudos.
- Conta: perfil, configurações e sair no menu flutuante.

### Professor

- Principal: visão geral e turmas.
- Ensino: biblioteca, calendário/presença e homework.
- Avaliação: Report Card, Evaluation e análise.
- Conta: perfil, configurações e sair no menu flutuante.

### Administrador

- Principal: visão geral.
- Gestão: pessoas, cursos-modelo e turmas.
- Ensino: materiais, presença e homework.
- Avaliação: Report Card, Evaluation e análises.
- Conta: perfil, configurações e sair no menu flutuante.

## Design system

`public/myid-ui.js` é a fábrica de componentes de renderização. `public/myid-components.css` concentra tokens e comportamentos compartilhados. CSS específico permanece em `dashboard.css` e `myid-staff.css`. Novos botões, cabeçalhos, painéis, campos, menus e estados devem reutilizar esses contratos antes de adicionar regras locais.

## Próximas extrações seguras

1. Extrair o shell e a navegação para um módulo compartilhado.
2. Dividir renderizadores por domínio: cursos, materiais, avaliações, presença e conta.
3. Mover os comandos restantes do roteador acadêmico para serviços pequenos.
4. Criar paginação no servidor antes de aumentar substancialmente a base.
5. Adicionar trilha de auditoria para notas e presença antes da operação real.
6. Adicionar testes de acessibilidade automatizados e validação visual em navegador real.

Cada etapa deve manter as rotas atuais ou introduzir redirecionamento explícito, sem alteração destrutiva do banco.
