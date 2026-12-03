# MyID · Auditoria, contratos HTTP e integração de um novo integrante

Este documento registra os resultados da auditoria na versão analisada. Para os contratos em uso, consulte [Arquitetura e API do MyID](myid-maintenance.md).

2 de dezembro de 2026 · Referência técnica v89, commit `0487e75c1c3ec839c79425786b5a032a6d460dde`.

## Atualização após a correção

- O Acadêmico agora guarda um identificador de sessão revogável no servidor. Sair invalida a sessão atual. Alterar e-mail ou senha invalida as sessões da conta. A nova sessão expira em um dia para administração e sete dias para professor e aluno. O limite de tentativas cobre entrada e confirmação de credenciais.
- A trilha acadêmica registra alteração de credenciais e publicação de boletins com autor e horário, sem guardar notas, senhas ou cookies.
- A entrada carrega o painel do estudante sob demanda. A Visão geral da equipe usa `GET /api/myid/academy/data?scope=overview`, que adia as aulas-modelo até a primeira navegação interna. Salvar rascunhos de boletim e Evaluation atualiza o registro no painel.
- A imagem da metodologia caiu de 634.071 para 61.652 bytes. Criação de turma oferece atalhos de Planejamento e cadastro de professor. A edição permite mudar horários futuros, preservando aulas já realizadas ou com presença registrada. O calendário acadêmico do aluno atualiza ao abrir e ao retomar a aba.
- A confirmação de transporte e permissões no MyID original depende do ambiente autorizado do mantenedor. A API legada mantém a configuração existente. Medição em larga escala e auditoria com leitor de tela continuam como validações separadas.

## 1. Diagnóstico e ordem de trabalho

| Prioridade | Evidência | Próxima mudança e como verificar |
| --- | --- | --- |
| Alta · sessão acadêmica | O token do Acadêmico é assinado, expira em 30 dias e consulta a conta ativa no banco. O logout remove o cookie no navegador. O código de logout e de troca de credenciais não mantém revogação individual de sessão no servidor. | Adotar sessões revogáveis, prazo adequado ao perfil e encerramento das sessões após troca de credenciais ou desligamento. Validar em ambiente local que o encerramento invalida uma sessão já emitida. [Autenticação acadêmica](../app/academy/index.ts) |
| Alta · login e auditoria | O fluxo legado chama um limitador no app antes do login e da recuperação. O handler do Acadêmico não chama limitador próprio. Pode haver proteção no provedor, fora do código auditado. | Medir e limitar tentativas do login e da reautenticação acadêmica. Registrar ações administrativas sensíveis com autor, operação, horário e resultado. Usar dados fictícios nos testes e excluir credenciais e conteúdo de fichas dos registros de auditoria. |
| Alta · transporte original | O adaptador aceita um transporte HTTPS separado e tem uma opção explícita para permitir HTTP legado. O estado desse ajuste em produção não foi verificado. | Antes de delegar qualquer operação real, confirmar o transporte ponta a ponta. Manter o cadastro de testes e a integração legada de homologação isolados da produção. [Configuração da integração](../app/legacy/sync.ts) |
| Alta · carregamento administrativo | Com uma turma fictícia, `GET /api/myid/academy/data` enviou 79.638 bytes para admin. A resposta inclui catálogo, aulas-modelo, turmas, matrículas e outras coleções. A consulta principal já usa D1 em lote. | Carregar resumo e pendências primeiro. Carregar fichas, listas extensas e planos por contexto. Manter o contrato agregado durante a migração e comparar tamanho, TTFB e tempo até o primeiro controle navegável em três volumes de dados. [Carregamento acadêmico](../app/academy/index.ts) |
| Média · página pública | A imagem PNG da metodologia tem 634.071 bytes, cerca de 87 vezes o HTML comprimido da amostra. A página pública referencia scripts do painel diretamente, enquanto o painel de equipe já é carregado sob demanda. | Gerar variantes WebP ou AVIF com dimensões adequadas, conferir a imagem em celular e carregar JS exclusivo do MyID quando alguém abrir o portal. Medir antes e depois com cache frio e um perfil de rede móvel. [HTML público](../site/index.html) · [Entrada do portal](../public/integrated.js) |
| Média · interação e renderização | Alguns salvamentos de formulários chamam `load(true)`, que recarrega o estado agregado. A biblioteca usa capa em canvas gerada sob demanda e arquivos R2 com leitura por faixa quando disponível. | Atualizar apenas o registro e os painéis derivados após gravar. Reservar recargas globais a mudanças com impacto transversal. Medir presença, publicação e abertura de PDF em uma turma grande. Para a biblioteca, acompanhar bytes reais e usar miniaturas armazenadas para materiais de uso frequente se a renderização sob demanda ficar cara. |
| Média · qualidade do código | TypeScript e testes passaram. O lint terminou com 87 erros e 765 avisos no projeto. O dispatcher acadêmico reúne as ações em um único arquivo e parte da navegação está em renderizadores extensos. | Reduzir a dívida por módulo tocado. Extrair handlers por domínio conforme surgirem mudanças com teste de regressão. Preservar as URLs e o estado da sessão. |

### Medições obtidas

Amostras individuais de GET público com compressão habilitada. TTFB é o tempo até o primeiro byte incluindo rede. O tamanho é o que o cliente reportou transferir. Esses números não representam Core Web Vitals, média ou percentis.

| Recurso | HTTP | TTFB | Bytes transferidos |
| --- | --- | ---: | ---: |
| Página inicial | 200 | 220 ms | 7.291 |
| `integrated.js?v=89` | 200 | 186 ms | 9.032 |
| `dashboard.js?v=89` | 200 | 177 ms | 24.669 |
| `academy.js?v=89` | 200 | 163 ms | 49.642 |
| Imagem da metodologia | 200 | 176 ms | 634.071 |
| `/api/myid/health` | 200 | 606 ms | 59 |

Na execução local com dados fictícios, o login dos três perfis retornou 200. `GET /api/myid/academy/data` devolveu 79.638 bytes em 101 ms para administrador, 4.110 em 26 ms para professor e 2.405 em 15 ms para aluno. O `student-state` entregou 1.783 bytes em 19 ms ao aluno e retornou 403 para os outros papéis. São observações com poucas entidades e não estimam escala de produção. Em produção, os GETs sem sessão a `/api/myid/academy/data`, `/api/myid/academy/student-state` e `/api/myid/data` retornaram 401.

## 2. Lógica de UX por perfil

| Jornada | Evidência desta rodada | Melhoria prioritária |
| --- | --- | --- |
| Visitante → entrada no MyID | O seletor apresenta “Minha conta MyID original” como opção inicial. A conta acadêmica funciona após escolher “Minha conta MyID novo”. | Usar a origem da conta ou a última escolha do próprio navegador para diminuir erros de entrada. Em caso de erro, mostrar em linguagem do usuário qual acesso está selecionado. Conservar o diagnóstico técnico apenas na operação interna. |
| Administração → semestre → turma → matrícula | Visão geral, Planejamento e Usuários abriram no navegador local. A visão geral, o planejamento e os usuários ficaram dentro da largura de 390 px na amostra. A suíte cobre geração dos 35 encontros, planejamento e matrículas. | Na criação de turma, apresentar os próximos passos quando falta planejamento ou professor. Permitir corrigir o horário sem recriar a turma, indicando quais encontros futuros serão alterados e preservando os já realizados. |
| Professor → chamada → boletim ou Evaluation | A chamada apresentou calendário, encontro selecionado, lista e salvamento explícito. O teste cobre troca de aula, persistência da seleção e salvamento concorrente com novos cliques. | Manter a sessão de trabalho em contexto e destacar o próximo passo: escolher aula, marcar, salvar. Medir a distância de rolagem e o número de ações em uma turma maior. Usar o mesmo padrão para abrir a próxima pendência de avaliação. |
| Aluno → biblioteca, calendário e boletim | A biblioteca abriu com os seletores compartilhados em 390 px. A capa de um PDF de teste renderizou sem iframe na listagem. Testes locais também cobrem calendário e boletim. | Tornar claros os estados “ainda não lançado” e “indisponível”. Atualizar calendário ao retomar o painel ou voltar à tela, mantendo mês e turma. Verificar os fluxos com celular físico, teclado e leitor de tela. |

Teste automatizado `npm run check` com **26 de 26**. A verificação de navegador usou contas fictícias no ambiente local. As medidas públicas foram anônimas. O portal original e o OAuth foram exercitados apenas pelas suítes de simulação e pela leitura do contrato. Não foi feito teste de carga, auditoria completa de acessibilidade, teste com alunos reais ou medição de uso em campo. A rodada entrega o diagnóstico e o roteiro. O código de produção não foi alterado.

## 3. Como a API se divide

- **Site institucional** entrega HTML, CSS e JS. As rotas do painel são selecionadas no navegador. O backend HTTP fica em `app/api/`, com Vinext no Workers.
- **Acadêmico** é o sistema de registro de turmas, matrículas, aulas, notas e presença. As tabelas `academy_*` ficam no D1. O projeto usa R2 para arquivos. Curso-modelo define currículo e materiais. Turma instancia o currículo e tem professor e calendário. Matrícula liga o aluno à turma. `student-state` projeta dados no formato da interface do aluno.
- **Original** é um adaptador HTTP. Autentica pelo formulário legítimo do legado, guarda a sessão upstream selada no servidor, identifica matrículas autorizadas no HTML e devolve JSON ou arquivos. O navegador recebe a sessão do site novo. A sincronização não transfere a autoridade sobre notas e matrículas do legado.
- **Preferências e importação** usam `myedi_state` com chaves e permissões distintas para o Acadêmico e para a conta conectada. Alguns dados legados são atualizados por GET porque o adaptador importa ou atualiza o cache do usuário durante a leitura. Operações de importação para o catálogo acadêmico exigem administrador acadêmico e conta legada conectada.

### Convenções

O Acadêmico usa cookie de sessão e resolve perfil e escopo no servidor. O legado usa outro cookie. Escritas recebem JSON, exceto uploads em multipart. Inclua `Origin` igual à origem da aplicação no cliente manual. O guard acadêmico rejeita uma origem divergente quando o cabeçalho está presente. As escritas em várias rotas legadas exigem sua presença. Prefira fuso explícito nas datas. O calendário escolar usa Brasília.

Erros JSON normalmente têm `error` e, no adaptador, podem ter `code`. Em downloads, certos erros vêm como texto. Use `401` para renovar a sessão, `403` para falta de permissão ou escopo, `404` para recurso indisponível, `409` para conflito, fase bloqueada ou revisão vencida, `413` para limites de corpo, `429` onde há limitação e `503` para configuração, armazenamento ou serviço indisponível. Fichas e preferências exigem a revisão recebida na leitura. Diante de `409`, releia antes de decidir se deve reenviar.

## 4. Inventário HTTP do Acadêmico

Os caminhos abaixo usam o prefixo `/api/myid/academy`. A fonte dos campos e regras de cada operação é o [dispatcher](../app/api/myid/academy/%5B...resource%5D/route.ts) e a [política de papéis](../app/academy/policy.ts).

| Método e caminho | Papel e contrato |
| --- | --- |
| `GET /auth` | Restaura a sessão. Retorna `{user}`, com `null` quando ausente. |
| `POST /auth` · `DELETE /auth` | Recebe `username` no formato de e-mail e `password`, devolve `user` e cookie. DELETE revoga a sessão atual no servidor e limpa o cookie. |
| `GET /data` | Sessão acadêmica. Entrega o estado usado pelo painel com projeção conforme papel. Professor e aluno têm escopo nas turmas vinculadas. A equipe pode pedir `?scope=overview` para abrir sem o catálogo detalhado de aulas-modelo. |
| `GET /student-state` · `PUT /preferences` | Aluno. O GET entrega `state`, `revision` e indicadores de sessão. O PUT recebe `state` e `revision` e grava as preferências aceitas. |
| `POST /profile` · `GET/POST /avatar` | Própria conta. Perfil recebe nome e e-mail. Os campos `password` e `currentPassword` atendem mudanças de credenciais. Avatar usa campo multipart `avatar`. |
| `POST /users` | Admin. Cadastra aluno ou professor com `email`, `name`, `role` e `password`. Aceita ficha e matrículas conforme o papel. |
| `GET/PUT /student-record/{id}` · `GET/PUT /teacher-record/{id}` | Admin. Ficha por pessoa com `details` e `revision`. A escrita é condicionada à revisão atual. |
| `GET /cep/{cep}` | Admin. Consulta externa do endereço para a ficha cadastral. |
| `POST /programs` · `POST /course-templates` | Admin. Cria curso-modelo e edita o currículo. |
| `POST /template-archive-challenge` · `POST /template-archive` | Admin. Gera confirmação e arquiva curso-modelo sob as regras de vínculo. |
| `POST /courses` · `POST /class-settings` · `POST /class-planning` · `POST /class-standardize` | Admin. Criação de turma e ajustes em professor, vínculo e calendário. |
| `POST /course-archive-challenge` · `POST /course-archive` | Admin. Confirmação e arquivamento de turma. |
| `POST /enrollments` · `POST /enrollment-manage` | Admin. Matrícula, transferência e manutenção dos vínculos. |
| `POST /terms` · `POST /lessons` · `POST /lesson-calendar` · `POST /lesson-cancel` | Admin. Períodos e calendários, cadastro, remarcação e cancelamento de encontros. |
| `POST /materials` · `POST /template-materials` · `DELETE /materials/{id}` | Admin. Publicação por upload ou link, material-base e remoção no escopo. |
| `GET /file/{id}` · `GET /template-file/{id}` | Material de turma segue a matrícula ou vínculo de docência. Material-base é exclusivo de admin. Pode devolver arquivo, PDF parcial `206` ou redirecionamento para link cadastrado. |
| `GET/POST /legacy-materials` | Admin com conta original conectada. Lista PDFs aptos e importa o item por identificador retornado pela listagem. |
| `POST /attendance` · `POST /attendance-bulk` · `POST /attendance-batch` | Admin ou professor da turma. Lançamento antes, durante ou depois do encontro. A pendência automática se torna visível após o fim da aula. Lote individualizado recebe `lessonId` e `entries` com `studentId` e `status` por linha. Presença pode concluir a pendência vinculada. |
| `POST /grades` · `POST /report-cards` · `POST /report-card-publish-class` | Admin ou professor da turma. Registro, rascunho ou boletim pronto e publicação. O envio verifica matrículas, completude e sequência das provas para turma curricular. |
| `POST /grade-settings` | Admin. Define pesos, notas máximas e critérios. |
| `POST /evaluations` | Admin ou professor da turma. Publica avaliação mensal por estudante. O mês concluído e a publicação do grupo determinam o estado da pendência automática. |
| `POST /staff-tasks` · `POST /staff-task-cancel` | Admin. Atribui tarefas por turma, categorias, prazo e `releaseAt` opcional. Cancela pendências manuais elegíveis. |
| `POST /assignments` · `POST /submissions` · `POST /homework-grades` | Cadastro de dever pelo admin, entrega pelo aluno ativo e lançamento de nota pela equipe autorizada. São rotas de backend, mesmo quando o menu do aluno não exibe deveres. |

## 5. Inventário HTTP do Original e do armazenamento pessoal

| Método e caminho | Papel e contrato |
| --- | --- |
| `GET /api/myid/connection` | Status. Antes de login devolve configuração e conexão resumidas. Consultas autenticadas incluem diagnósticos do adaptador. |
| `POST /api/myid/connection` | `connect` usa e-mail em `username` e `password`. `start`, `ensure` e `step` avançam a sincronização da conta. `disconnect` encerra a conexão. |
| `POST /api/myid/recovery` | Recebe `username` em formato de e-mail e encaminha a recuperação legítima ao portal original. Use o fluxo real apenas em conta própria e com autorização. |
| `GET /api/myid/{home,profile,enrollments}` · `GET /api/myid/profile/fields` | Página inicial, perfil, matrículas e campos do perfil da sessão. A rota de campos é de leitura. |
| `GET /api/myid/enrollments/{id}/{report-cards,evaluation,course,boletos,contract,contract-review}` | Recurso descoberto em uma matrícula vinculada à própria sessão. Dependendo do retorno upstream, responde com JSON ou PDF. |
| `GET /api/myid/enrollments/{id}/lessons/{aulaId}` · `GET /api/myid/documents/{docId}` | Aula e anexos registrados pelo adaptador. Abra o curso para obter os identificadores das aulas. |
| `GET/POST /api/myid/avatar` | Foto da conta conectada. Upload em multipart no campo `image`. |
| `GET/POST /api/myid/google` · `GET /api/myid/google/callback` | Status e OAuth opcional. Ações `login`, `link` e `unlink`. O callback finaliza o fluxo e retorna um redirecionamento. Depende de configuração. |
| `GET/PUT /api/myid/admin` · `POST /api/myid/admin/files` · `GET /api/myid/admin/files/{id}` | Catálogo administrativo local e arquivos, restritos à conta legada autorizada para administrar. |
| `GET/PUT /api/myid/admin/original` | GET entrega visão somente de leitura do catálogo observado. PUT retorna `409 ORIGINAL_WRITE_UNVERIFIED` para a conta autorizada. |
| `GET/PUT /api/myid/data` | Estado da conta conectada e preferências graváveis com controle de revisão. Notas e matrículas oficiais são controladas pelo adaptador. |
| `GET /api/myid/files/{id}` · `POST /api/myid/files` | GET entrega arquivo associado à conta, quando cadastrado. O upload genérico está desativado. |
| `GET /api/myid/health` · `GET /api/myid/demo` | Health verifica acesso básico ao esquema do D1 e presença do binding de arquivos. Demo foi desativada e devolve 410. |

## 6. Entrada do novo integrante e uso manual

**Minha recomendação é começar com acesso individual ao repositório privado e um ambiente separado, com dados fictícios e credenciais próprias por papel.** A pessoa versiona suas mudanças em uma branch e usa PR para revisão. O projeto de homologação deve ter D1, R2, sessões e credenciais separados. Use as migrações do repositório e dados sintéticos representando uma turma, dois alunos e um professor. Deixe a conexão legada desligada até uma revisão específica.

1. **Primeiro dia:** ler este relatório e o [guia de manutenção](myid-maintenance.md), instalar com `npm ci`, rodar `npm run check` e preparar o banco local com as migrações na ordem. Obter um usuário fictício individual já provisionado no ambiente e abrir o portal para conferir o papel. O cadastro normal do Acadêmico cria professor e aluno. A conta administrativa do ambiente de teste é provisionada separadamente.
2. **Primeira revisão manual:** usar curl, PowerShell ou um cliente HTTP local com cookie jar. Começar com login, leitura e uma escrita reversível em dados fictícios. Conferir método, path, status e efeito no estado. Guardar a sessão só no cliente local. Se a equipe usar uma coleção de requisições, versionar apenas exemplos e variáveis vazias.
3. **Primeiro PR:** escolher um trabalho delimitado, como contratos e testes de sessão acadêmica ou medição do carregamento por papel. Revisar a alteração com outra pessoa. Acesso de publicação, banco de produção, segredos e contas reais só entram quando houver uma responsabilidade operacional definida e aprovação específica. Testes manuais complementam as verificações automatizadas e as permissões da API.

### Exemplo manual no PowerShell

O exemplo usa uma instância local já inicializada com um aluno fictício ativo. Ajuste a porta para a informada pelo servidor. Use uma sessão diferente para cada papel.

```powershell
$myIdBase = 'http://127.0.0.1:5194'
$testUser = Get-Credential -Message 'Conta fictícia do ambiente local MyID'
$testBody = @{
  username = $testUser.UserName
  password = $testUser.GetNetworkCredential().Password
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri "$myIdBase/api/myid/academy/auth" `
  -ContentType 'application/json' -Headers @{ Origin = $myIdBase } `
  -Body $testBody -SessionVariable myIdSession | Out-Null
Remove-Variable testBody, testUser

(Invoke-RestMethod "$myIdBase/api/myid/academy/auth" -WebSession $myIdSession).user.role
(Invoke-RestMethod "$myIdBase/api/myid/academy/student-state" -WebSession $myIdSession).revision

Invoke-RestMethod -Method Delete -Uri "$myIdBase/api/myid/academy/auth" `
  -Headers @{ Origin = $myIdBase } -WebSession $myIdSession | Out-Null
Remove-Variable myIdSession
```

Para validar uma alteração manual em homologação, compare o GET antes e depois e use uma conta diferente para verificar que o resultado respeita o escopo. Não compartilhe cookies, credenciais, arquivos HAR brutos ou dados pessoais em chat, issue, PR ou cliente de API sincronizado na nuvem. Produção fica reservada a verificações autorizadas e operações reais com identidade própria.
