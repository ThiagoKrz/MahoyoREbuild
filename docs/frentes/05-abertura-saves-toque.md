# Frente 05: página de abertura, importar/exportar saves, toque

Branch: `frente/05-abertura-saves-toque` · Porta de teste: 8705

## Objetivo
A infraestrutura do TsukiRe em volta do jogo, adaptada ao Mahoyo (README do TsukiRe, seções "The opening page", "Saves",
"Touch", e os arquivos `web/app/js/home.js`, `welcome.js`, `sitewords*.js`, `savefile.js`, `gamesave.js`, `touch.js`,
`touchfx.js`, `web/app/touch.css`, `words.js`).

## Escopo
1. **Página de abertura** como a do TsukiRe, feita da arte do Mahoyo: ABOUT (o que é o projeto e como foi feito),
   SAVE DATA, LANGUAGE (PT / EN / JA, e depois os chineses da frente 08), PLAY (o clique que libera o som), e DOWNLOAD
   quando houver hospedagem (por enquanto sem). Nos apps (Electron/Android, `apphost.js`) as mesmas abas sem DOWNLOAD.
   Substitui a lista de idiomas + "Clique para começar" atual (`ui.js` `start`/`languages`/`startClick`).
2. **SAVE DATA:** exportar e importar saves. Investigue os formatos do original: os `.sud` do PC
   (`web-dev/tools/mahoyo/steamsave.py` já lê o cabeçalho; a parte comprimida não é lida) e o save do Switch
   (o Ryujinx já rodou o jogo: `C:\Users\Thiago\AppData\Roaming\Ryujinx\bis\user\save\…`; ache qual pasta é do título
   `010012a017f18000`). Escolha o que dá para ler e escrever de verdade; documente o layout aqui. Inclua o "LOAD 100% SAVE"
   (hoje `main.js complete`) e "REMOVE DATA", como no TsukiRe.
3. **Toque:** ligar `touch.js`/`touch.css`/`touchfx.js` ao Mahoyo (hoje não são usados), barra de dicas e página de
   Controles (`words.js`), em PT/EN/JA.

## Arquivos que esta frente é dona
Novos: `web/app/js/mahoyo/home.js`, `web/app/js/mahoyo/savedata.js`, `web/app/js/mahoyo/touch.js` (ou adaptar os do TsukiRe).
`web/app/js/mahoyo/main.js` (parte de entrada/início), `web/app/index.html`. Em `ui.js` (frente 04) só troque o `start()`.

## Estado
- Ainda não iniciada.

## Conferir no original
