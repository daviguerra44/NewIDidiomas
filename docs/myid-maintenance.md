# Arquitetura e API do MyID

O Worker executa o site e a API. O D1 guarda registros, sessões e preferências. O R2 guarda arquivos que a aplicação entrega depois de validar o acesso.

## Origem dos dados

- `app/academy/` mantém as regras acadêmicas. Cursos definem modelos de aulas. Turmas dão datas a esses modelos. Matrículas ligam alunos às turmas e identificam os registros de presença e avaliação.
- `app/legacy/` trata a integração com o MyID original. A sessão original é mantida no backend. Os registros importados ficam vinculados à conta autenticada.
- `public/myid-ui.js` e `public/myid-components.css` reúnem componentes compartilhados. Os painéis apresentam as ações liberadas para cada perfil.

## Rotas principais

| Rota | Uso |
| --- | --- |
| `GET /api/myid/academy/auth` | Consultar a sessão acadêmica |
| `POST /api/myid/academy/auth` | Abrir a sessão acadêmica |
| `DELETE /api/myid/academy/auth` | Encerrar a sessão acadêmica |
| `GET /api/myid/academy/data` | Carregar o painel de professor ou administrador |
| `GET /api/myid/academy/student-state` | Carregar o painel do aluno |
| `/api/myid/academy/<recurso>` | Consultar e registrar dados acadêmicos conforme a permissão |
| `/api/myid/connection` | Gerenciar a sessão do portal original |
| `GET /api/myid/data` | Carregar o painel conectado ao portal original |
| `GET /api/myid/files/<id>` | Abrir um arquivo autorizado da conta conectada |
| `GET /api/myid/health` | Consultar a disponibilidade do D1 e do R2 |

O Worker encaminha as rotas antigas de forma interna para preservar método, corpo da requisição e endereços de PDFs já salvos. Use os caminhos acima em código novo.

## Alterações

Valide sessão, papel e escopo do registro no servidor. As rotas de escrita validam a origem da requisição. Use JSON para dados estruturados e multipart para uploads. Preserve os campos de resposta existentes e adicione migrações com novos arquivos SQL ordenados.

Rode `npm run check` e `npm run lint`. Teste mudanças de autenticação e arquivos em um D1/R2 isolado. As amostras da integração validam o contrato sem acessar o MyID original.
