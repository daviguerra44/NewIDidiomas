# Modelo acadêmico ID Idiomas

Curso → níveis ordenados → turmas → matrículas → aulas.

- Curso: programa pedagógico, por exemplo Inglês. Não contém horário nem alunos diretamente.
- Nível: etapa do programa. Ordem do Inglês: Preteens 1, Preteens 2, Teens 1, Teens 2, Elementary 1, Elementary 2, Pre-Intermediate 1, Pre-Intermediate 2, Intermediate 1, Intermediate 2, Advanced 1, Advanced 2.
- Turma: oferta de um nível, com professor, calendário, horário, sala e alunos matriculados.
- Aula: encontro datado de uma turma; pode ter material e dever de casa.
- Matrícula: vínculo aluno/turma; notas, presença e Evaluation pertencem a esse vínculo.
- Report Card: notas normalizadas para 0–10 e média ponderada dos lançamentos.
- Homework: uma atividade por aula, com uma entrega/nota por aluno. Publicar uma atividade cria pendências para os matriculados; matrícula posterior recebe atividades existentes.
- Presença: registro do professor por aluno/aula. Ausência de registro não conta como falta; aula cancelada não conta na frequência.

## Permissões

Admin: cria professores/alunos com acesso, cursos, níveis, turmas; atribui professor, matricula alunos, agenda aulas e publica materiais/atividades; pode executar os lançamentos acadêmicos.
Professor: consulta apenas as turmas atribuídas, materiais e alunos delas; lança notas, notas de homework, presença e Evaluation. Não cria curso, turma, usuário ou matrícula e não altera atribuição.
Aluno: usa o dashboard existente do MyID novo; consulta suas matrículas, materiais, notas, Evaluation e presença; salva preferências e marca entrega de suas atividades.

## Origens e migração

O conector do MyID original permanece independente. Um adaptador converte os dados acadêmicos locais para o mesmo contrato de interface usado pelo dashboard MyID. Preferências locais usam a chave academy:<userId>; sessões/cookies originais nunca são reutilizados para isso.

O nome físico academy_courses é mantido por compatibilidade com a primeira versão; representa turmas. academy_programs representa cursos. A nova coluna program_id vincula a turma ao curso. A migração é aditiva; as linhas existentes são preservadas. A associação histórica das turmas ao curso é um backfill idempotente fora da migração.

Na importação futura: mapear IDs legados, importar curso/nível, professores/alunos, turmas e matrículas antes de aulas/notas/presença. Conferir contagens, vínculos e médias antes da troca de escrita. Senhas legadas só podem ser reaproveitadas se o formato do hash for compatível; caso contrário emitir novos acessos.
