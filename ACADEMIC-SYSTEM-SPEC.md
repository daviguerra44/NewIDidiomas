# Modelo acadêmico do novo MyID

## Objetivo

O MyID deve representar o funcionamento da escola sem confundir conteúdo pedagógico com operação de turma.

## Vocabulário do sistema

- **Curso**: um dos 12 níveis oficiais de inglês. Define a progressão pedagógica, o plano de 35 encontros e os materiais-base. Uma alteração no curso passa a valer para todas as turmas vinculadas, preservando registros já lançados.
- **Turma**: uma oferta de um curso em dias e horário específicos, com professor e alunos. O nome é gerado pelo sistema, por exemplo `Intermediate 1 · T/Q 15:20`.
- **Aula do curso**: encontro-modelo reutilizável, numerado e associado a objetivos e materiais.
- **Aula da turma**: ocorrência no calendário gerada a partir de uma aula-modelo. Recebe presença, homework e observações daquela turma.
- **Material**: PDF, vídeo ou link vinculado ao curso inteiro ou a uma aula-modelo. As turmas herdam esses materiais.

## Cursos oficiais

Preteens 1, Preteens 2, Teens 1, Teens 2, Elementary 1, Elementary 2, Pre-Intermediate 1, Pre-Intermediate 2, Intermediate 1, Intermediate 2, Advanced 1 e Advanced 2.

O plano inicial de cada curso tem cinco unidades. Cada unidade tem Preview, quatro aulas e Review. Depois da terceira unidade entram Oral Test e Written Test. Depois da quinta unidade entram Star Event, Oral Test e Written Test. Cursos de nível 1 usam as unidades 1 a 5. Cursos de nível 2 usam as unidades 6 a 10.

## Regras de turma

- duração padrão: 75 minutos;
- combinações usuais: segunda/quarta (`S/Q`) e terça/quinta (`T/Q`);
- nome e código derivados do curso, dias, horário e ano;
- professor obrigatório;
- ao criar a turma, o calendário é gerado a partir dos 35 encontros do curso e dos dias do planejamento escolhido;
- notas, presença, Evaluation e homework pertencem à turma e ao aluno.

## Perfis

- **Administrador**: gerencia pessoas, cursos-modelo, turmas, conteúdo e relatórios;
- **Professor**: acessa apenas suas turmas e lança presença, notas, Evaluation e homework por aula;
- **Aluno**: acompanha desempenho, calendário, materiais e devolutivas.

## Direção visual

O painel usa a mesma linguagem do MyID: vermelho carmesim, superfícies claras ou escuras, cantos moderados e hierarquia tipográfica direta. Rótulos repetidos, slogans genéricos e gradientes decorativos sem função devem ser evitados.
