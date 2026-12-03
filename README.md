# ID Idiomas / MyID

Site institucional e plataforma acadêmica em Vinext, com Cloudflare D1 para dados e R2 para arquivos. O MyID tem sessões próprias e áreas de aluno, professor e administrador. A conexão com o portal legado é opcional.

Este repositório parte da versão 91 publicada. Contém código, migrações, testes e os recursos públicos do site.

## Rodar no computador

Use a versão do Node.js indicada em `.nvmrc`. No GitHub Codespaces, execute `nvm install && nvm use` no terminal antes de instalar as dependências. No diretório do projeto:

```sh
npm ci
npm run build
npm run db:local
npm start
```

Abra http://127.0.0.1:8787. Para testar as contas acadêmicas, crie o arquivo `.dev.vars` na raiz antes de iniciar. Use valores exclusivos para desenvolvimento:

```dotenv
ACADEMY_SESSION_KEY=SUBSTITUA_POR_CHAVE_ALEATORIA_COM_32_CARACTERES_OU_MAIS
ACADEMY_ADMIN_PASSWORD=SUBSTITUA_POR_UMA_SENHA_LOCAL
ACADEMY_TEACHER_PASSWORD=SUBSTITUA_POR_OUTRA_SENHA_LOCAL
ACADEMY_STUDENT_PASSWORD=SUBSTITUA_POR_OUTRA_SENHA_LOCAL
```

Com os valores acima configurados, entre com `admin@ididiomas.demo`, `professor@ididiomas.demo` ou `aluno@ididiomas.demo` e a senha correspondente. O primeiro login dessas contas inicializa a amostra acadêmica no D1 local. Para regenerar o build após uma edição, rode `npm run build`. Use `npm run check` para tipos e testes e `npm run lint` para a análise estática.

### Origem no GitHub Codespaces

Abra a porta 8787 em uma aba própria pelo painel **Ports**. Se você usa outro endereço para abrir a prévia, adicione `MYID_CODESPACES_ORIGIN` ao arquivo `.dev.vars` com o endereço HTTPS até o fim do domínio, sem barra nem caminho. Reinicie o servidor após salvar.

## Estrutura

| Caminho | Conteúdo |
| --- | --- |
| `site/` e `public/` | Página institucional, scripts, estilos e MyID |
| `app/api/` e `app/academic/` | Rotas e regras acadêmicas |
| `app/legacy/` | Integração autorizada com o MyID original |
| `db/` e `drizzle/` | Esquema e migrações SQL |
| `tests/fixtures/` | Amostras de teste |

Consulte o [guia de hospedagem e migração](docs/github-cloudflare.md) e a [documentação técnica](docs/myid-maintenance.md).
