# GitHub e Cloudflare Workers

O GitHub versiona o projeto e roda a verificação automática. O Worker executa a página institucional e o MyID no mesmo domínio. As rotas em `/api/` usam o D1 (`DB`) e o R2 (`BUCKET`).

## Homologação

1. Na conta Cloudflare da escola, crie um banco D1 e um bucket R2 exclusivos de homologação. Use nomes em minúsculas com hífens.
2. Rode `npm ci`, `npm run check` e `npm run build`. Autentique o Wrangler com `npx wrangler login`.
3. Defina no terminal `CF_WORKER_NAME`, `CF_D1_NAME`, `CF_D1_ID` e `CF_R2_NAME` com os identificadores do ambiente. Gere a configuração com `npm run cloudflare:config`.
4. Para um **banco vazio**, aplique o esquema e publique:

   ```sh
   npx wrangler d1 migrations apply DB --config dist/server/wrangler.deploy.json --remote
   npx wrangler deploy --config dist/server/wrangler.deploy.json
   ```

5. Cadastre os segredos pelo painel do Worker ou pelo Wrangler. Use `npx wrangler secret put ACADEMY_SESSION_KEY --config dist/server/wrangler.deploy.json` como exemplo. Defina as senhas de demonstração apenas para homologação, conforme o [guia de desenvolvimento](development.md).
6. Verifique `/api/myid/health` e teste login, logout, permissões, matrículas, presença, notas e acesso aos PDFs. Os testes de integração local usam respostas controladas para o MyID legado.

Em produção, use contas individuais já provisionadas. Preserve a chave antiga onde necessário para ler registros cifrados e manter as associações do legado. Se a ponte com o legado for utilizada, configure `MYID_ORIGIN`, `MYID_SESSION_KEY`, o transporte autorizado e a confirmação `MYID_CONNECTION_VERIFIED` após validá-lo no novo ambiente. Deixe o Google OAuth desativado até configurar os próprios segredos e o endereço de retorno para o domínio.

## Dados existentes e virada de domínio

- Obtenha exportação autorizada do D1 atual e acesso aos objetos privados do R2. São recursos do ambiente atual. A origem de terceiros do MyID possui seus próprios dados e permissões.
- Restaure em ambiente isolado, preserve chaves de objetos e identificadores, e confira contagens, vínculos e acesso aos arquivos. Uma exportação que já contém o esquema exige conferir o histórico das migrações antes de aplicar as restantes. Mantenha cópias de segurança fora do GitHub.
- Repita o teste com a configuração definitiva, programe a sincronização final das alterações e só então vincule o domínio da escola ao Worker. Mantenha a hospedagem anterior disponível durante a validação.
- Para automatizar a publicação, conecte o repositório pelo Workers Builds ou use GitHub Actions com um token Cloudflare de escopo restrito. O workflow incluído verifica o código. A implantação inicial é manual para permitir validar os recursos do ambiente antes de apontar o domínio.

Referências: [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/), [migrações D1](https://developers.cloudflare.com/d1/reference/migrations/) e [domínio do Worker](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).
