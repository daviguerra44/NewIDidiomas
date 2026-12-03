# Inventário técnico de privacidade e cookies

Este documento registra o comportamento observado no código. Ele é uma base técnica para revisão jurídica e não constitui, sozinho, uma política de privacidade.

## Cookies essenciais

| Identificador | Finalidade | Duração aproximada | Proteções |
| --- | --- | --- | --- |
| Sessão do MyID novo | Vincular o navegador à sessão autenticada do adaptador legado | 2 horas | `HttpOnly`, `Secure`, `SameSite=Lax` |
| Sessão acadêmica | Identificar aluno, professor ou administrador | 24 horas | `HttpOnly`, `SameSite=Lax` e `Secure` em HTTPS |
| Estado OAuth Google | Validar uma tentativa de vinculação Google | 10 minutos | `HttpOnly`, `Secure`, `SameSite=Lax` |

Esses cookies não são usados para publicidade ou mensuração. Sem eles, as áreas autenticadas ou o fluxo OAuth não funcionam.

## Armazenamento local

- `myid-theme`: preferência de tema claro, escuro ou automático.
- `myid-login-mode`: preferência transitória da aba para o tipo de acesso.

A página `#/privacidade` permite apagar essas preferências sem encerrar sessões autenticadas.

## Serviços externos

- Google Fonts: entrega das famílias tipográficas usadas pela interface.
- YouTube `i.ytimg.com`: capas de vídeos nas páginas internas.
- YouTube `youtube-nocookie.com`: reprodução incorporada iniciada por ação do usuário.
- WhatsApp: aberto somente quando o visitante escolhe iniciar uma conversa.

## Rastreamento

Não foram encontrados Google Analytics, Google Tag Manager, Meta Pixel, Hotjar, Microsoft Clarity ou scripts equivalentes. Por isso, o site não mostra um banner de consentimento sem finalidade real. Se um rastreador ou cookie opcional for adicionado, ele deverá ficar bloqueado por padrão e o produto deverá oferecer aceitar, rejeitar, personalizar e revogar o consentimento.
