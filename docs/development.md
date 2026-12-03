# Desenvolvimento

Use a versão do Node.js indicada em `.nvmrc`. Em um Codespace, rode `nvm install && nvm use` antes de instalar as dependências.

## Primeira execução

1. Copie `.dev.vars.example` para `.dev.vars`. Gere uma chave com `openssl rand -hex 32` e preencha a chave e as senhas de teste desejadas.
2. Execute na raiz do repositório:

   ```sh
   npm ci
   npm run build
   npm run db:local
   npm start
   ```

3. Abra `http://127.0.0.1:8787`. No Codespaces, abra **Ports → 8787 → Open in Browser**.

Abra o formulário **Entrar no MyID**. Os e-mails de teste são `admin@ididiomas.demo`, `professor@ididiomas.demo` e `aluno@ididiomas.demo`. Cada conta usa a senha correspondente no `.dev.vars`. O primeiro login prepara dados fictícios no banco local.

Para trocar o e-mail ou a senha da conta de administrador de teste, edite `ACADEMY_ADMIN_EMAIL` e `ACADEMY_ADMIN_PASSWORD` no `.dev.vars`, e reinicie o servidor. Sem e-mail configurado, use `admin@ididiomas.demo`. Contas individuais alteram suas credenciais em **Meu perfil**, com a senha atual.

O banco e as contas do ambiente publicado são independentes. `npm run db:local` opera sobre o D1 local. Alterações no `.dev.vars` são lidas na próxima inicialização. Alterações no código exigem um novo build antes de `npm start`.

## Verificação

- `npm run check` verifica tipos e executa os testes.
- `npm run lint` valida as regras de código.
- `GET /api/myid/health` informa se o banco e o armazenamento de arquivos estão disponíveis.

Se a prévia do Codespaces abrir por um endereço HTTPS diferente do encaminhamento padrão, configure `MYID_CODESPACES_ORIGIN` no `.dev.vars` com a origem exata aberta no navegador, sem caminho ou barra final. Reinicie o servidor após alterar o arquivo.
