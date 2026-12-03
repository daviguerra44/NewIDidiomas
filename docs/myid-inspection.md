# Inspeção do MyID

## Responsabilidades

| Papel | Entrega |
| --- | --- |
| Codex principal | Define o recorte, fornece o contexto, prioriza os achados e delega as correções. Integra as mudanças, valida e publica no projeto existente. Decide o que corrigir nesta rodada e o que fica registrado. |
| Inspetor · Sol médio | Entende as jornadas completas e percorre a interface com dados fictícios. Avalia a lógica do produto, a localização das ações, os padrões visuais e os estados de falha. Entrega evidências e refaz os passos após a correção. Trabalha em leitura. |
| Frontend | Corrige interface, navegação, responsividade e interação. Reutiliza componentes de busca, listas, formulários, tokens e feedback. Recebe o cenário, os arquivos relevantes e o resultado esperado. |
| Backend | Corrige regras de negócio, contratos HTTP, dados e integrações dentro do escopo. Recebe o cenário, o contrato atual e o resultado esperado. Preserva dados e compatibilidade. |

## Jornadas de referência

| Pessoa | Sequência para inspecionar |
| --- | --- |
| Administração | Preparar o período letivo, marcar feriados e folgas e configurar os padrões de dias. Conferir os 35 encontros do currículo do curso. Criar uma turma escolhendo curso, planejamento, padrão de dias, horário e professor. Cadastrar ou localizar o aluno e matriculá-lo, acrescentar outra matrícula ou transferi-lo quando necessário. Conferir calendário, vínculo do professor e reflexo na conta do aluno. Vincular materiais ao curso, com aula curricular opcional. |
| Professor | Abrir a próxima aula ou uma pendência da turma atribuída. Após o encontro, registrar a chamada e salvar. Lançar Evaluation por mês e os dois Report Cards do semestre após as respectivas provas. Conferir o resultado da publicação, o estado da pendência e a análise por turma. |
| Aluno | Entrar no painel e conferir turma, próxima aula, calendário, presença, biblioteca, boletins e avaliações. Verificar se cada informação corresponde à aula, ao curso e à matrícula corretos. |

Curso define currículo e materiais. Turma tem professor, horário, calendário e alunos. Ela herda o planejamento e pode ter ajustes próprios. O MyID original tem um fluxo de acesso e de dados separado da academia local.

## Como inspecionar

1. Percorrer a tarefa como usuário. Verificar a ordem dos pré-requisitos e se a ação aparece no contexto em que será feita. Repetir com uma turma existente e com dados por configurar.
2. Conferir salvar, cancelar, recarregar e usar voltar. Em uma ação que liga perfis, conferir o resultado na outra conta. Distinguir bloqueio legítimo de uma ação que deveria estar disponível.
3. Comparar busca, listas, seletores, botões e mensagens entre papéis. Observar tema claro e escuro, largura estreita, teclado e movimento reduzido. Conferir se o movimento comunica o estado sem mudar o alvo.
4. Registrar papel, rota, pré-condição, passos, resultado observado, resultado esperado e evidência. Separar bug confirmado, atrito de UX e hipótese ainda por verificar. Enviar bloqueios prioritários assim que forem confirmados.
5. Usar o Code Review Graph para localizar dependências e ler só os trechos que explicam o achado. O principal encaminha cada caso ao dono da camada e evita leituras duplicadas. Na revisão final, repetir o fluxo afetado e registrar o que ficou sem cobertura.

## Entrega

O Codex principal acompanha a publicação no Sites. Depois dos testes e da compilação, salva a versão vinculada ao commit e publica no projeto existente com o domínio e o público atuais. Confirma o status do deploy e verifica a versão servida pelo endereço público. Se a hospedagem falhar, investiga o erro e registra qual versão está publicada e qual ficou apenas salva.

## Achados para acompanhamento

| Jornada | Evidência | Resultado esperado |
| --- | --- | --- |
| Administração · corrigir horário | A criação aceita horário. O editor da turma omite o horário e o recálculo usa o horário antigo. Ver editor em `public/academy.js` e rota de vínculo acadêmico. | Permitir a revisão do horário com uma prévia das aulas futuras afetadas e preservar encontros já realizados. |
| Aluno · receber atualizações | O calendário pode continuar com dados carregados anteriormente após uma remarcação pela administração. Ver atualização de estado em `public/dashboard.js` e modo estudante em `public/myid-auto.js`. | Atualizar o calendário quando o aluno voltar a ele ou retomar a aba, mantendo mês e turma selecionados. |
| Administração · pré-requisitos de turma | Ao abrir Nova turma sem professor ou planejamento cadastrados, o aviso termina sem indicar o caminho para resolver o problema. | Oferecer a ação contextual de cadastrar professor ou preparar planejamento. |
| Administração · percorrer o currículo | O editor apresenta os 35 encontros em sequência. Cursos e Planejamento mostram todos os cartões sem a busca usada em Materiais e Matrículas. | Facilitar a localização de uma unidade ou encontro e reutilizar a busca onde o volume de itens a justificar. |
| Tela pequena · estado do encontro | O CSS oculta Remarcada e Realizada abaixo de 450 px nos detalhes da turma. | Preservar o estado com quebra de linha ou rótulo compacto. Validar em navegador antes de fechar o achado. |
