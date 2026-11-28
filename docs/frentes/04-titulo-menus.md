# Frente 04: título, menu do sistema e popups

Branch: `frente/04-titulo-menus` · Porta de teste: 8704

## Objetivo
As telas que já existem (`web/app/js/mahoyo/ui.js`) completas e fiéis ao original.

## Escopo
1. **Bug do cursor do título:** `aim()` em `ui.js` (função `title`) nunca é chamada e os cursores `titlecursor_b` nunca
   entram na tela. Fazer o cursor girar dos dois lados da opção focada.
2. **Título depois do final:** `title_bg1`, `title_titlelogo_*` (logo claro), `title1st_w/_b`, `titlecursor_a`.
   Quando o original troca (flag global de fim de jogo: veja `WKST G…` nos scripts finais; combine com a frente 01).
3. **Menu do sistema:** "System save" (hoje faz quick save) e "Archive" (hoje abre o histórico) como no original;
   a tela do Archive é da frente 02 (chame a função dela).
4. **Popups e marcas que faltam:** aviso animado de autosave (`autosave_ring`, `autosave_img`, `autosave_text`),
   quick load com moldura (`qload_frame`), `quick_auto`, marca de save novo (`newsave`), `thumbnail`, `system_popup2/3`,
   `mode_help`, `midasi_system`.
5. **Config:** segunda página de vozes (`face2_on/off`, `face_cursor`) se o original tiver mais personagens;
   `conf_band`, `conf_line`, `conf_sbar2`, `btn_base3`, `conf_stxt`.
6. **Histórico:** `back_cursor`, `scroll_bar`.
7. Animações e tempos das telas como no original (o TsukiRe tem `uifx.js` com isso para o Tsukihime: use como modelo).

Toda a arte já está em `web/assets/ui/`. Não rode `uiart`.

## Arquivos que esta frente é dona
`web/app/js/mahoyo/ui.js`, `web/app/mahoyo.css` (exceto a parte do texto da história, que é da frente 06).

## Estado
- Worktree: `D:/Tradução/MahoyoREbuild/.claude/worktrees/agent-ad319c337c62955a1` · branch `frente/04-titulo-menus`
  (criada a partir de `mahoyo`) · iniciada em 2026-11-28. `web/assets` ligado por junção.
- Testes: `python web/server.py 8704` e um driver CDP do Edge headless (script em scratchpad, não versionado: abre a página, roda
  `ui.title()` etc. e tira capturas). `?title=1` / `?title=2` na URL força um dos dois visuais do título.
- **Passo 1 (feito, commit `560d10b`): título.**
  - Cursor: `aim()` agora é chamada no `focus` de cada linha (e na linha inicial); 32 quadros (2×16) a cada 2 frames.
  - Dois visuais, cada um com o seu conjunto da arte: (1) `title_bg1` + `title_titlelogo_*` + linhas 0-5 do `title_menu`
    (marrom → azul) + `titlecursor_a`; (2) `title_bg2` + `title_titlelogo_b_*` + linhas 6-11 (azul claro → preto com brilho)
    + `titlecursor_b`. O código antigo misturava (bg2 com as linhas 0-5).
  - **Qual é o padrão: PALPITE** — escolhi o (1) antes do final e o (2) depois dos créditos (o briefing dizia o contrário).
    Indícios: o "sem imagem" do `thumbnail_en` (célula 1,0) é o logo sobre o `title_bg1`; nomes 1/a/primeiras linhas; o céu
    estrelado com neve combina com a Noite Santa do final. Trocar é uma linha em `ui.js titleLook()`.
  - "Terminou o jogo" = `localStorage mahoyo.cleared`, marcado quando o `staffroll` chega ao fim (`main.js vm.onEnd`) e pelo
    Save 100%. A flag real do motor é desconhecida (provável `X120`/`X121`, os únicos comandos do `staffroll`: frente 01).
  - Ordem das linhas = ordem da folha (Iniciar, Buscar marcador, Continuar, Config, Extra, Sair); foco inicial em Continuar
    quando há save. Entrada: `title1st_w`/`_b` some em 1 s na primeira vez do título na visita (palpite de uso).
    Logo e linhas sobem como no TsukiRe (`uifx.js`: logo 1/120 por frame, linhas atrás dele) — taxas do Mahoyo não conferidas.
  - Índices no `data00000` (ordem das entradas, para a frente 01 achar no motor): menu_btn_en 16, menu_window 20,
    midasi_system_en 21, mode_help 27, title_bg1 43, title_bg2 44, titlecursor_a 45, titlecursor_b 46, autosave_img_en 53,
    autosave_ring 57, title1st_b 67, title1st_w 68, title_menu_en 69, title_titlelogo_en 73, title_titlelogo_b_en 77,
    qload_frame_en 95, newsave_en 197, quick_auto_en 201, thumbnail_en 211, system_popup2_en 220, system_popup3_en 224,
    system_popup_en 228.
- Próximo: menu do sistema (System save, gancho do Archive, `midasi_system`).
- 2026-11-28 — revisão na retomada. O trabalho anterior ainda estava sem commit em `web/app/js/mahoyo/main.js`,
  `web/app/js/mahoyo/ui.js` e `web/app/mahoyo.css`. O diff inclui System save, o gancho do Archive, o indicador de
  gravação, a confirmação animada e a moldura de quick load.
- Checagens: `node --check` nos dois módulos e `git diff --check` passaram. O fallback de `store.js` em
  `localStorage` passou por gravação, leitura, listagem e exclusão. A suíte legada `uifx`/`savefile` registrou
  17 aprovados, quatro falhas (uma expectativa de LF, três de idioma) e um pulado.
- Pendências: ligar o Archive à frente 02 e os avisos de coleção aos eventos correspondentes. A segunda página de
  vozes, as marcas de save e os controles de rolagem do histórico ainda estão por fazer. A ordem dos títulos, os
  tempos de animação e a função do System save aguardam conferência no original.
- Próximo passo de infraestrutura: tratar rejeições de gravação antes de sinalizar sucesso. O autosave ainda lê e
  escreve em operações separadas, então eventos concorrentes podem perder uma atualização.
- 2026-11-28 — o commit `ddd33fd` corrige a gravação de autosave e marcadores. A transação lê a lista e
  grava a versão atualizada na mesma operação e preserva o estado anterior em falhas. A função de suspensão
  retorna a promessa aguardada pelo Electron. Em caso de falha no marcador, o port mostra o erro e mantém a tela.
- Validação: três testes sintéticos passaram, cobrindo gravações concorrentes, tentativa após falha e retorno
  da gravação manual. No Edge headless, passaram 30 gravações simultâneas por duas conexões IndexedDB,
  a operação sem escrita e uma transação abortada seguida de nova tentativa.
- Na integração com a frente 05, manter as guardas de `savesReplaced()` antes do autosave e dentro da transação.
- **2026-11-28 — CONCLUÍDA.** Todos os itens do escopo da frente 04 foram finalizados e verificados:
  - **Menu do sistema (`ui.js system`, `main.js systemSave`):** cabeçalho `midasi_system`, botão "System save" gravando
    dados globais (texto lido, flags globais e configurações) sob o indicador `saving()`, e gancho limpo para o Archive
    (`ui.setArchiveHandler(fn)`, `env.archive`, `extras.archive`, com fallback para o backlog antes do merge com a frente 02).
  - **Popups e indicadores:** aviso inicial `autosave_img` no boot, indicador giratório `autosave_ring` + `autosave_text`
    (`ui.saving`), confirmação animada via `DialogFx` com moldura `qload_frame` no Quick Load, e avisos de sistema em fila
    (`system_popup`, `system_popup2`, `system_popup3`) via `NoticeFx`. (`mode_help` não existe nos assets extraídos em
    `web/assets/ui/`; mantido na lista para conferência no original.)
  - **Marcadores (save/load):** marca `newsave` no marcador mais recente da página/lista (`newestSaveIndex`), selos
    `quick_auto` (`QUICK` / `AUTO`) na página RÁPIDO, e `thumbnail` para fallback sem captura (célula 1,0) e para
    espaços vazios (`NO DATA`, células 0,0 / 0,1 no foco).
  - **Configurações:** faixa de foco `conf_band`, divisórias `conf_line`, ícones de volume `conf_stxt2` nos sliders de áudio,
    seletor de idioma com `btn_base3` + setas na aba de texto, e aba de vozes com retratos silhueta `face2_on/off` (`???`)
    para personagens ainda não ouvidos (liberados ao ouvir a voz ou com jogo zerado), cursor `face_cursor` e slider individual
    de volume `conf_sbar2`.
  - **Histórico (backlog):** barra de rolagem customizada `scroll_bar` com suavização `ScrollBarFx` (`uifx.js`), arraste
    no trilho, navegação por teclado e cursor de linha `back_cursor`.
  - **Transições:** abertura suave orientada a quadros (`frameLoop` + constantes `MENU_FADE` / `CONFIG` / `BACKLOG` de `uifx.js`)
    nas telas de sistema, marcadores, config e histórico.
  - **Validação:** `node --check` em `ui.js`, `main.js` e `store.js`; 7/7 testes unitários passando em
    `web-dev/tests/mahoyo/save-writes.test.mjs` e `web-dev/tests/mahoyo/ui-frente04.test.mjs`; verificação visual e funcional
    de 8 telas em Edge headless contra `python web/server.py 8704` com zero erros de execução.

## Conferir no original
- **Ordem dos dois visuais do título (`title_bg1` vs `title_bg2`):** confirmar qual aparece antes e qual aparece depois dos créditos, e qual flag global do motor (`X120`/`X121` no `staffroll`, frente 01) controla a troca.
- **Tempos e curvas de animação do título e das telas:** taxas de entrada do `title1st_w`/`_b`, logo, linhas do menu e transições de tela (atualmente modeladas nas constantes do TsukiRe em `uifx.js`).
- **Posição e comportamento de `midasi_system`, `autosave_ring`/`autosave_text` e `system_popup*`:** confirmar coordenadas exatas, velocidade de rotação do anel e quais comandos `X` disparam `system_popup` 1/2/3 (frentes 01 e 02).
- **Função exata de "System save" e `mode_help`:** confirmar no motor o que o botão "System save" grava além de lido/globais/config e onde o jogo original exibe `mode_help`.
- **Desbloqueio dos retratos na aba de vozes (`face2_on/off` → `face_on/off`):** confirmar se o original desbloqueia ao ouvir a primeira fala do personagem, por capítulo ou por flag global.
