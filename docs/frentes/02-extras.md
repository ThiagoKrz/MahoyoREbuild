# Frente 02: Extras (Archive, CGmode, Soundmode)

Branch: `frente/02-extras` · Porta de teste: 8702

## Objetivo
O menu Extra do título como o original: **Archive / CGmode / Soundmode / Back** (`ui/extra_menu_*`), com as três telas
feitas da arte do jogo. Hoje o "Extras" do título abre só a lista de idiomas e o Save 100%.

## Escopo
1. **Menu Extra** (`extra_menu_en/ja`, e a versão PT em `pt/ui/extra_menu_en`). O Save 100% e a troca de idioma precisam
   continuar acessíveis (a troca de idioma já existe na Config; o Save 100% pode virar um item a mais ou ir para a página
   de abertura da frente 05: combine pelo arquivo da frente 05).
2. **Archive**: a estante de capítulos (`archive_*`: fundo, janela, livros `archive_bookbutton01-21`, sombras, ícones,
   títulos `archive_010…130`, lido/não lido, slider). Escolher um capítulo roda `archive.chs` com a variável 8 = 200+n
   (ver `web/assets/scripts/raw/archive.json`). O botão "Archive" do **menu do sistema** durante a história deve abrir a
   mesma tela se for isso no original (hoje abre o histórico) — confirme com a frente 01/04.
3. **CGmode** (`cg_title`, `cg_page_win`, `cg_page_btn`, `cg_nodata`, `cg_cursol`, miniaturas `th_img001…401`):
   páginas de miniaturas; clicar mostra a(s) imagem(ns) em tela cheia; travadas mostram `cg_nodata`.
4. **Soundmode** (`mu_*`): lista de faixas com títulos e compositor, tocar/parar, barra.
5. **O que fica liberado**: enquanto a frente 01 não decifrar as flags do motor, use uma regra clara e isolada num módulo
   (ex.: CG liberada quando a imagem já foi mostrada; faixa quando já tocou; capítulo quando o script foi lido), igual ao
   `web/app/js/unlocks.js` do TsukiRe. Guarde o progresso em `vm.globals` / armazenamento próprio. O Save 100% libera tudo.

Toda a arte já está extraída em `web/assets/ui/` (e `ui/atlas.json`, com as células de cada folha). Não rode `uiart`.

## Arquivos que esta frente é dona
Novos: `web/app/js/mahoyo/extras.js`, `web/app/js/mahoyo/unlocks.js`, `web/app/extras.css` (ligado no `index.html`).
Em `web/app/js/mahoyo/ui.js` (dona: frente 04) mexa só no ponto de entrada do Extra no título e no item Archive do menu.

## Pronto quando
As três telas abrem do título, navegam por mouse, teclado e controle, mostram o que está liberado, tocam/mostram o
conteúdo, e há teste em `web-dev/tests/mahoyo/` para a regra de liberação.

## Estado
- **Worktree:** `D:/Tradução/MahoyoREbuild/.claude/worktrees/agent-aabc88c7f25a8db6f` · **branch** `frente/02-extras` (a partir de `mahoyo` 5ed01ae) · iniciada em 2026-11-28.
- `web/assets` ligado por junção à pasta principal.
- Este arquivo é atualizado na cópia do worktree (o ambiente do agente não deixa escrever na pasta principal); vai junto
  com os commits da branch.
- Passo atual: lendo a arte (`extra_menu`, `archive_*`, `cg_*`, `mu_*`) e o `archive.chs` para montar o plano.

## Conferir no original
