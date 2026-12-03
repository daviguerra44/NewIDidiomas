# Feedback visual do MyID

- **Botões e links** usam a paleta do tema para hover, foco e pressionamento. O alvo, a fonte e a altura permanecem estáveis. O movimento vertical é de até 1 px para botões.
- **Cards** usam o contorno e a sombra do tema para indicar hover e foco. A área clicável mantém a posição e o tamanho. A duração e a curva são compartilhadas, incluindo a preferência de usar somente cor.
- **Menus e widgets** entram em modo de edição antes de aceitar o arraste. Arraste pela superfície para mover o elemento e veja a ordem mudar durante o gesto. Para redimensionar, puxe pelas bordas. A barra lateral usa o mesmo arraste. Os controles de teclado aparecem quando recebem foco. A ordem, o tamanho e a visibilidade são preferências locais por conta. Em largura estreita, os widgets empilham na ordem escolhida.
- **Cabeçalho do painel** usa a mesma tipografia e a mesma superfície fixa em todas as áreas. As ações existentes de cada área ficam no espaço à direita do título.
- **Prévia de PDF** renderiza apenas a primeira página ao entrar na área visível. O leitor completo fica na página do material. Se o navegador não conseguir renderizar a capa, o card mantém o ícone de PDF e o link de abertura.
- **Operações assíncronas** indicam progresso no controle que iniciou a ação. Confirmações usam o aviso neutro do tema. Falhas usam fundo vermelho e mantêm os dados digitados sempre que possível.
- **Somente cor** fica em Configurações e aplica-se neste navegador. A interface respeita também a preferência do dispositivo por movimento reduzido.
- **Tokens** de duração, curva e deslocamento ficam em `public/myid-components.css`. Ações de cadastro de listagens usam o mesmo cabeçalho fixo e o ícone de adição. Novos fluxos reutilizam a notificação de `public/myid-ui.js` e os componentes existentes do painel.
