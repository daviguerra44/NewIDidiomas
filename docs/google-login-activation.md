# Login rápido com Google

Implementado: vincular/desvincular em Meu perfil e entrar com uma conta Google previamente vinculada. Não utiliza autenticação do ChatGPT nem solicita permissões do Classroom. A identidade é associada pelo `sub` verificado, nunca apenas por coincidência de e-mail.

Ativação pendente: criar um cliente OAuth de aplicação Web no Google Cloud, configurar a tela de consentimento e os usuários de teste ou a publicação apropriada. Configurar no ambiente de produção:

- `GOOGLE_CLIENT_ID`: identificador público do cliente Web.
- `GOOGLE_CLIENT_SECRET`: segredo do cliente, marcado como secreto; nunca no Git.
- `GOOGLE_REDIRECT_URI`: `https://id-idiomas-nova-experiencia.auroramask.chatgpt.site/api/myid/google/callback`

A URI acima deve ser cadastrada exatamente como retorno autorizado no cliente OAuth. Republicar após configurar o ambiente.

O usuário entra primeiro no MyID original e vincula o Google em Meu perfil. A autorização pede somente `openid email`. O servidor valida assinatura RS256 com as chaves públicas do Google, emissor, destinatário, expiração e nonce. O fluxo usa PKCE S256 e estado cifrado de uso único, vinculado a um cookie HttpOnly do navegador. Tokens Google e senhas não são armazenados.

Ao entrar pelo Google, o backend verifica a sessão original já vinculada por uma leitura autenticada do próprio perfil. Se funcionar, cria outra sessão privada do site. Se o portal original exigir nova senha, solicita reconexão ao MyID; não inventa uma sessão nem guarda a senha para refazer login. Desvincular impede novas entradas por Google e invalida sessões derivadas desse vínculo. O login tradicional permanece disponível.

Testado com transporte controlado: validação criptográfica, estados inválidos e repetidos, vinculação ao perfil autenticado, troca de conta, login, desvinculação e isolamento por identidade. A retomada do MyID também tem testes de expiração e revogação. Não foi realizado login Google real porque as credenciais OAuth ainda não existem no ambiente.

Referências: https://developers.google.com/identity/openid-connect/openid-connect e https://developers.google.com/identity/protocols/oauth2/web-server
