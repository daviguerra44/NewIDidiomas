# MyID — fluxos e identidade visual

## O que cada pessoa encontra

### Site público

| Área | Ação principal |
| --- | --- |
| Início, Quem somos e Metodologia | Conhecer a escola, o método e as modalidades de ensino. |
| Cursos | Comparar ofertas, abrir detalhes e falar com o ID. |
| Universo ID | Acessar ID Connector, Star Event, vídeos, e-books e blog. |
| Contato | Escolher o assunto e abrir a conversa no WhatsApp. |
| MyID e Privacidade | Entrar ou recuperar acesso e consultar preferências de privacidade. |

### Aluno

| Aba | Pode fazer |
| --- | --- |
| Visão geral | Consultar desempenho, próxima aula, frequência e atalhos. |
| Meus cursos | Abrir turmas, aulas, materiais e documentos autorizados. |
| Biblioteca | Buscar ou filtrar materiais, abrir PDF/vídeo, favoritar, registrar estudo e fazer anotações. |
| Report Card | Consultar notas e critérios. |
| Calendário e presença | Navegar por turma e mês, consultar aulas e frequência. No acadêmico, a chamada oficial é lançada pelo professor. |
| Plano de estudos | Organizar as próprias tarefas. |
| Evaluation e Deveres de casa | No acadêmico, consultar avaliações e acompanhar ou entregar deveres. |
| Menu da conta | Abrir perfil, ajustar preferências e sair. |

### Professor

| Aba | Pode fazer |
| --- | --- |
| Visão geral | Ver as próprias turmas e prazos prioritários. Entrar nos fluxos de lançamento. |
| Pendências | Abrir tarefas na turma ou aula certa e consultar as concluídas. |
| Turmas | Abrir aulas, calendário, materiais, lista de alunos e perfis. |
| Materiais | Buscar e consultar os recursos de suas turmas. |
| Presença | Selecionar turma/aula, marcar a situação de cada aluno e salvar a chamada. |
| Report Card e Evaluation | Preencher por aluno, revisar a turma e publicar. |
| Análise da turma | Consultar notas, frequência e perfis vinculados. |
| Menu da conta | Editar o próprio perfil, escolher tema e sair. |

### Administrador acadêmico

| Aba | Pode fazer |
| --- | --- |
| Visão geral | Ver as turmas da escola e acessar planejamento, usuários e análise. |
| Pendências | Atribuir Report Card e Evaluation a turmas; acompanhar a conclusão por professor. |
| Usuários | Cadastrar alunos e professores, abrir perfis, gerir múltiplas matrículas e consultar ou editar a ficha cadastral privada do aluno. |
| Cursos | Cadastrar um curso, editar seu plano de encontros e publicar materiais-base. |
| Turmas | Criar e vincular ao planejamento, matricular alunos, remarcar ou excluir aulas e arquivar a turma com confirmação. |
| Planejamento | Criar períodos, vincular cursos, editar feriados e calendários, exportar PDF/PNG. |
| Materiais | Publicar e gerir materiais por curso e encontro. |
| Presença, Report Card, Evaluation e Análise | Consultar e operar as turmas da escola e configurar critérios do boletim. |
| Menu da conta | Ajustar o próprio perfil e preferências, ou sair. |

Os acessos ligados ao sistema original dependem da sessão e das permissões daquele portal.

## Instruções de interface por tipo de tela

- **Site público:** vermelho institucional para contato e ações de marca, fotografia para apresentar a escola e texto principal com contraste suficiente. Manter MyID acessível no cabeçalho, inclusive no celular.
- **Entrada e carregamento:** mostrar um único estado de espera por tela, sem animação contínua. Mensagem de erro breve com ação de tentar novamente ou entrar, conforme o caso.
- **Painel e filtros:** Manrope para títulos, DM Sans para controles e texto. Um título por rota. O item ativo do menu precisa permanecer marcado nos detalhes. Preservar turma, aluno e aula ao recarregar.
- **Catálogo e turmas:** azul para cursos, vinho para turmas, verde-petróleo para períodos. Usar o mesmo formato de card. A lista completa vive na aba correspondente e a visão geral mostra o resumo necessário.
- **Formulários e lançamento:** rótulo visível, foco destacado, um botão principal por tarefa, confirmação junto ao fluxo. Preservar estado e posição quando o usuário troca de aluno.
- **Biblioteca:** mostrar nome, tipo e ações imediatamente. Carregar conteúdo pesado da prévia apenas quando aberta.
- **Tema claro e escuro:** usar as variáveis em `public/myid-components.css` para fundo, superfície, texto, borda e foco. Compartilhar tamanhos, fonte, espaçamento e alinhamento. Usar cor e texto juntos para indicar estado.
- **Conta e mensagens:** manter perfil, configurações e saída no menu da conta. As mensagens identificam o resultado e mostram o próximo passo quando necessário.

## Cinco passagens da revisão

1. Inventariar fluxos, permissões e entradas por aba. Preservar atalhos do resumo com destino claro e concentrar a matrícula da turma em uma ação principal.
2. Revisar a entrada no MyID. Montar a estrutura localmente e iniciar a consulta dos dados junto com a preparação do painel.
3. Revisar o custo de cada carregamento. Agrupar leituras do banco e abrir prévias sob demanda.
4. Revisar o sistema visual. Aplicar tokens compartilhados, manter o item ativo e conferir controles e estados de tema.
5. Revisar a entrega. Executar testes de navegação, sessões, escopo de dados, tarefas, planejamento e regressões da área do aluno.
