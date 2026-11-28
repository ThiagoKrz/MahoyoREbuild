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
- **CONCLUÍDA** em 2026-11-28.
- Branch `frente/02-extras`, worktree `agent-aabc88c7f25a8db6f` (com `web/assets` ligado por junção).
- Implementado:
  - `web-dev/tools/mahoyo/extras.py` -> `web/assets/extras.json` (commit `5b20497`): 20 livros / 73 entradas do Archive, 401 miniaturas de CG (`th_img0122…3642`) e 57 faixas do Soundmode (56 mapeadas para `bgm.json` + 1 sem faixa mapeada: faixa 57 "Witch Chit-Chat").
  - `web/app/js/mahoyo/unlocks.js`: regras isoladas de liberação (`ExtrasUnlocks`, `archiveUnlocked`, `archiveNew`, `bookUnlocked`, `bookHasNew`, `cgUnlocked`, `musicUnlocked`, `trackUnlocks`), persistência em `localStorage` (`mahoyo.extras.v1`) e `vm.globals.MAHOYO_EXTRAS_ALL`, e liberação total pelo Save 100%.
  - `web/app/js/mahoyo/extras.js` + `web/app/extras.css` (ligado em `web/app/index.html`):
    - **Menu Extra** (`extra_menu_en/ja` + `pt/ui/extra_menu_en`): Archive / CGmode / Soundmode / Back, mantendo Save 100% acessível.
    - **Archive** (`archive_*`): estante com 20 livros em 2 prateleiras, selo `archive_unread`, janela `archive_window` com placa do capítulo, títulos localizados (PT/EN/JA), miniatura de prévia, e disparo de `archive.chs` com `G008 = entry.value` (`200+n`).
    - **CGmode** (`cg_*`, `th_img*`): 21 páginas de 20 miniaturas, `cg_nodata` para travadas, cursor `cg_cursol`, e visualizador em tela cheia com navegação (clique / setas / Esc) e fallback automático para miniatura nas 134 CGs (`IMG3000+` e 3 imagens) ainda não extraídas em `web/assets/img/`.
    - **Soundmode** (`mu_*`): 57 faixas em grade com arte original (`mu_text1/2/3`, `mu_text0`), compositor (`mu_bartext_composer`), controles (`mu_btn`: anterior, tocar, parar, próxima, repetir), relógio e barra de progresso usando o motor de áudio do jogo.
  - Integração mínima em `web/app/js/mahoyo/main.js` (`trackUnlocks(vm)` e `vm.extras?.unlockAll()` no `complete()`) e `web/app/js/mahoyo/ui.js` (Extra no título e Archive no menu do sistema).
- Testes e verificação:
  - `web-dev/tests/mahoyo/extras.test.mjs`: 6 testes unitários passando (`node --test`).
  - `node --check` aprovado em todos os arquivos JS criados/alterados.
  - Verificação visual e funcional em Edge headless contra `python web/server.py 8702` (0 erros de console/runtime; telas Extra, Archive, janela de capítulo, CGmode, visualizador de CG, Soundmode e disparo de `archive.chs` com `G008 = 200` verificados).

## Conferir no original
- Posicionamento exato dos 20 livros na estante do Archive e qual placa (`archive_extra_*` vs outra) aparece para os livros após o capítulo 13.
- Faixa 57 do Soundmode ("Witch Chit-Chat"): sem registro na tabela do Switch (`0x25f318`); confirmar qual BGM ela toca no jogo de PC.
- Extração futura das 134 CGs de galeria (`IMG3000…3642` em `data02010.hfa`, além de `IMG1156`, `IMG1164`, `IMG1386`) e agrupamento de variantes de CG na tabela do motor (frente 01).
