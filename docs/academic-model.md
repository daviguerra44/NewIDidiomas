# Modelo acadêmico

## Entidades

- **Curso** é um nível do percurso de inglês. Reúne o plano pedagógico e os materiais-base.
- **Turma** é uma oferta do curso com professor, horário e calendário. Combinações como segunda e quarta e terça e quinta são configuradas no planejamento.
- **Matrícula** liga um aluno a uma turma. O mesmo aluno pode ter mais de uma matrícula.
- **Aula-modelo** pertence ao curso. **Encontro** pertence à turma e tem uma data própria. O professor registra a presença por aluno em cada encontro.
- **Material** pode pertencer ao curso ou a um encontro. O material-base continua disponível para turmas que usam o mesmo curso.
- **Report Card** e **Evaluation** pertencem a uma matrícula. Há dois boletins por semestre. A Evaluation acompanha os meses do planejamento.

## Currículo

O percurso vai de Preteens 1 a Advanced 2, passando por Teens, Elementary, Pre-Intermediate e Intermediate. Cada nível tem dois cursos. O plano padrão tem 35 encontros de 75 minutos.

Cada unidade tem Preview, quatro aulas e Review. Após as três primeiras unidades, o plano inclui Oral Test e Written Test. Após as duas últimas, inclui Star Event, Oral Test e Written Test. Os cursos terminados em 1 usam as unidades 1 a 5 e os terminados em 2 usam as unidades 6 a 10.

## Permissões e persistência

A administração configura o semestre, o catálogo, as turmas, os usuários e os vínculos acadêmicos. Professores consultam e registram dados das turmas atribuídas. Alunos consultam as próprias matrículas e personalizam suas preferências.

O schema D1 mantém as tabelas físicas históricas. O portal original usa sessão própria e registros de importação por conta. Uma migração de dados precisa preservar os vínculos entre pessoas, turmas e matrículas antes de transferir aulas, notas e presença. Confira contagens, permissões e médias antes de substituir a origem usada em produção.
