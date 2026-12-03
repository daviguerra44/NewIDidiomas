# ID Idiomas e MyID

Site institucional do ID Idiomas e plataforma acadêmica para alunos, professores e administração.

## O produto

O site institucional apresenta a escola, a metodologia, os cursos, os materiais públicos e os canais de atendimento. No MyID, a experiência varia conforme o perfil.

| Perfil | O que faz |
| --- | --- |
| Aluno | Acompanha turmas, calendário, presença, boletins, avaliações e biblioteca. |
| Professor | Consulta as turmas atribuídas, registra presença, lança notas e publica boletins e avaliações. |
| Administração | Planeja o semestre, organiza cursos e turmas, cadastra usuários, gerencia matrículas e distribui materiais. |

Um **curso** reúne o plano pedagógico e os materiais-base. Uma **turma** coloca esse plano em um calendário com professor e alunos. Matrículas ligam os alunos à turma e organizam os registros de presença e avaliação.

O MyID novo guarda seus próprios dados e sessões. A conexão opcional com o MyID original permite consultar registros da conta autorizada, com sessão separada.

## Como o sistema é organizado

| Pasta | Responsabilidade |
| --- | --- |
| `site/` e `public/` | Página institucional, interfaces do MyID, imagens e materiais públicos |
| `app/academy/` | Regras acadêmicas e acesso a turmas, matrículas, aulas e notas |
| `app/api/myid/` | API do MyID, incluindo o módulo acadêmico |
| `app/legacy/` | Integração com o MyID original |
| `db/` e `drizzle/` | Esquema e migrações do banco |
| `worker/` | Execução no Cloudflare Workers |
| `tests/` | Testes de domínio, integração e interface |

O projeto usa TypeScript e Vinext. O Worker serve a interface e a API, o D1 guarda os registros e o R2 armazena os arquivos protegidos.

## Documentação

- [Desenvolvimento e GitHub Codespaces](docs/development.md)
- [Modelo e regras acadêmicas](docs/academic-model.md)
- [Arquitetura e contratos da API](docs/myid-maintenance.md)
- [Hospedagem e migração](docs/github-cloudflare.md)
