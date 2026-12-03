# MyID — funcionamento, revisão e expansão

## Mapa funcional

A landing page apresenta a escola, sua metodologia, história, cursos, conteúdos públicos e contato pelo WhatsApp. O MyID é o espaço autenticado e tem três perfis. A conta informa seu perfil no backend; escolher uma opção visual não concede permissões.

Há duas origens de dados: o conector HTTP do MyID original, que continua disponível, e o banco acadêmico local. O dashboard do aluno recebe um contrato de dados comum por meio de um adaptador. Admin e professor compartilham o shell, estilos e componentes desse mesmo produto.

O programa (curso) contém níveis ordenados. Uma turma é uma oferta de um nível com professor, dias, horário, duração e sala. A matrícula liga o aluno à turma. A aula é um encontro datado. O material pertence à turma e opcionalmente à aula. O dever tem prazo e uma entrega por aluno. A correção de homework atualiza a entrega e o critério correspondente no Report Card. A Evaluation registra competências e feedback. A presença pertence ao par aluno/aula; ausência de registro não é falta.

## Funções por perfil

| Área | Admin | Professor | Aluno |
|---|---|---|---|
| Pessoas e acessos | Cadastra professor/aluno | Consulta alunos das suas turmas | Consulta seu perfil |
| Cursos e níveis | Cadastra e organiza | Consulta | Consulta seu nível |
| Turmas e matrículas | Cria, atribui professor e inclui alunos | Consulta turmas atribuídas | Consulta suas matrículas |
| Aulas e materiais | Agenda e publica | Consulta materiais da turma | Estuda PDFs e vídeos |
| Report Card | Lança | Lança nas próprias turmas | Consulta notas e média |
| Homework | Publica atividades | Corrige e dá feedback | Consulta e marca entrega |
| Evaluation | Publica | Publica nas próprias turmas | Consulta |
| Presença | Registra | Faz a chamada nas próprias turmas | Consulta |
| Análise | Consulta escola/turma | Consulta suas turmas | Desempenho individual |

O domínio original ainda não foi migrado. Nenhuma informação deste banco local é escrita automaticamente no banco original.

## Diagnóstico confirmado no código

### Frontend

Acertos: o shell MyID e o tema já eram compartilhados; as páginas acadêmicas já tinham renderizadores e os menus respeitavam os perfis. A biblioteca e o calendário possuíam a base de dados necessária.

Problemas e correções desta revisão:

- O título acadêmico usava `<header>` e herdava posicionamento/dimensões do cabeçalho público. O componente `MyIDUI.heading` usa um contêiner próprio, sem essa colisão.
- Alguns botões só recebiam classes depois de inseridos no DOM; outros nunca recebiam. A fábrica `MyIDUI.button` cria o estado visual completo, incluindo variantes normal, principal, perigo, ícone e texto.
- Havia várias cópias de HTML para cabeçalhos, painéis, estatísticas e formulários. Esses elementos agora são funções compartilhadas, com campos definidos por objetos.
- O flex não permitia quebra suficiente, células do grid conservavam largura mínima e ações longas ultrapassavam cartões. As regras comuns definem `min-width:0`, ações com quebra, largura máxima e adaptações móveis.
- A troca da turma no modal não atualizava a lista de alunos/aulas. Um vínculo comum entre os campos recalcula as opções.
- A chamada trocava o realce, mas podia manter o status da aula anterior. O seletor agora conserva a aula escolhida e renderiza seus registros.
- O formulário não comunicava claramente o salvamento e permitia múltiplos envios. O executor de modal desabilita o submit, mostra andamento e mantém o erro dentro do formulário.

Os testes DOM verificam funcionamento e estrutura. Eles não substituem medição visual num navegador real. Sem controle visual de navegador disponível, não afirmar validação por screenshot nem ausência absoluta de overflow em todos os dispositivos.

### Backend

Acertos: sessões assinadas em cookie HttpOnly, escopo de turmas no servidor, consultas com parâmetros, arquivos protegidos por autorização, migrações aditivas e armazenamento separado para arquivos.

Mudanças desta revisão:

- Permissões passaram para `app/academic/policy.ts`: uma lista por perfil define os comandos permitidos.
- Validação de texto, identificador, número, JSON e data/hora passou para `validation.ts`. Campos vazios não viram zero. JSON deve ser um objeto. Datas sem fuso usam o horário brasileiro da escola.
- `services.ts` reúne as verificações de matrícula/aula e a publicação transacional de homework com suas pendências. Novos fluxos podem reutilizar esses serviços.
- Defaults de turma e critérios vêm de `policy.ts` e são expostos no retorno de dados como `presets`.
- O idioma da turma vem do curso cadastrado, e o horário/dias da turma são validados.
- Uma entrega já corrigida não volta ao estado de pendente/submetida por nova ação do aluno.

## Organização para editar

| Alteração | Ponto principal |
|---|---|
| Botão, cabeçalho, painel, estatística, campo ou formulário | `public/myid-ui.js` |
| Raios, espaçamentos, estados e comportamento responsivo comum | `public/myid-components.css` |
| Extensões visuais específicas das páginas acadêmicas | `public/myid-staff.css` |
| Uma página ou fluxo acadêmico | `public/academy.js` |
| Uma página do aluno | `public/dashboard.js` |
| Permissão, defaults e critérios | `app/academic/policy.ts` |
| Regra de entrada | `app/academic/validation.ts` |
| Operação de negócio reutilizável | `app/academic/services.ts` |
| Tradução do banco acadêmico para o dashboard aluno | `app/academy-student.ts` |
| Schema e nova migração | `db/schema.ts` e `drizzle/` |

Os componentes recebem slots HTML internos; texto vindo de usuário precisa passar por `escape`. Atributos dos controles têm uma lista permitida. Criar uma tela não deve depender de uma varredura posterior para torná-la apresentável.

## Melhorias que ajudam o professor

Já disponíveis: chamada por aula, correção individual de homework, critérios/pesos, feedback de Evaluation, consulta de materiais e análise da turma. Nesta revisão a seleção dependente de turma/aluno e o retorno de salvamento foram polidos.

Próximas evoluções recomendadas, ainda não implementadas: chamada em lote com revisão antes de salvar; rascunho de notas; histórico de alterações; rubricas por nível; fila de entregas pendentes; acompanhamento individual ao longo dos níveis; aviso de conflito de horário; períodos de fechamento de boletim; paginação e busca no servidor.

## Expansão ainda necessária

- As contas de demonstração continuam disponíveis; cadastrar usuários reais já usa hash de senha. Para produção institucional faltam recuperação de senha local, convites e administração de suspensão de acesso.
- Adicionar índices/constraints por turma-aluno e aula-aluno, após auditar duplicidades existentes. Não alterar migrações já aplicadas.
- Adicionar trilha de auditoria e controle de versão para notas, presença e correções concorrentes.
- Extrair progressivamente comandos restantes do roteador para serviços, sem reescrever o conector legado.
- Consolidar cálculo/cores de notas numa regra de negócio compartilhada antes de introduzir rubricas e médias diferentes por curso.
- Adotar paginação, limites por consulta e upload em streaming para vídeos maiores; hoje há limite de arquivo de 40 MB.
- Importação futura: manter IDs legados, mapear curso/nível/professor/turma/aluno, importar matrículas primeiro e conferir notas/presença depois. Executar em ambiente de homologação com relatório de reconciliação antes de trocar a origem oficial.
