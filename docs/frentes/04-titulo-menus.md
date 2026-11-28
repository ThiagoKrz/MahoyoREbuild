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
- Ainda não iniciada.

## Conferir no original
