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
- Worktree: `agent-ad58740ef28f7374a` em `git worktree list` · branch `frente/05-abertura-saves-toque` · início 2026-11-28.
- `web/assets` ligado por junção ao da pasta principal.
- Feito: leitura do TsukiRe (home/welcome/savefile/gamesave/touch) e do Mahoyo (main/ui/store/steamsave); saves do original copiados para o scratch (só leitura nos originais) e layout lido (seção "Formatos de save" abaixo).
- Plano: (1) `web-dev/tools/mahoyo/msgindex.py` → `web/assets/msgindex.json` (linha → script, comando); (2) `mahoyo/savedata.js` (arquivo do próprio port, importação de marcadores do PC `.sud` e do Switch `savedata000`, 100%, REMOVE); (3) `mahoyo/home.js` + palavras PT/JA; (4) `mahoyo/touch.js` + `mahoyo-touch.css`; (5) ligar em `mahoyo/main.js`/`index.html`/`ui.js start()`.
- (1) feito: commit 76eebdc (`msgindex.py`; `web/assets/msgindex.json` gerado: 23.807 linhas, 9 repetidas). Conferido: os 15 marcadores do PC dão o mesmo script/comando que o `save100.json` (pelo offset do `MSG`).
- (2) feito: commit a987b5d (`mahoyo/savedata.js`), testado em Node com cópias dos saves: Switch → 3 marcadores (teatime1, teatime4, teatime5a); PC → 15 marcadores + 10 automáticos; exportar → ler de volta; importar → REMOVE devolve o estado próprio.
- 2026-11-28: concluída a revisão do formato v1 e das gravações de save (commit `824a87b`). Arquivos incompatíveis são rejeitados antes da importação. Slots são atualizados em uma transação IndexedDB, e uma falha desfaz as alterações de configuração. Importações simultâneas são enfileiradas e a restauração repõe o backup anterior à primeira importação.
- O ciclo de vida consulta a guarda do módulo antes de salvar progresso ou autosave durante uma substituição de dados ou na saída da página.
- Verificação: `node --test web-dev/tests/mahoyo/savedata.test.mjs` passou 8 testes. No Edge headless, uma falha de clonagem no IndexedDB abortou todos os slots e restaurou as chaves do Web Storage. Duas importações seguidas e a restauração também passaram.
- 2026-11-28: toque ligado aos comandos do leitor. Deslizar para baixo abre a barra. Deslizar para cima fecha a barra ou abre o histórico. Segurar avança rápido enquanto o dedo está na tela. Dois dedos alternam o texto. Toque simples, mouse e teclado continuam usando os controles existentes.
- Verificação de toque: 5 testes Node passaram, incluindo cancelamento, segundo dedo e cliques de compatibilidade. No Edge headless, entrada de toque simulada confirmou toque simples, os dois deslizamentos e pressão longa sem duplicar ações.
- 2026-11-28: abertura própria do projeto integrada, com Sobre, Dados salvos, Idioma, Controles e Jogar em PT-BR/EN/JA. O botão Jogar libera o áudio no gesto do usuário. Os parâmetros de depuração continuam levando direto à execução existente. A primeira espera de leitura em dispositivo de toque exibe uma dica breve da barra de comandos.
- Dados salvos agora exporta o JSON do port e restaura o estado anterior a uma importação. A leitura de saves locais .sud e savedata000 usa a etapa `msgindex` do build. O PC permite marcar vários .sud de uma vez, e o seletor Android aceita resultados múltiplos. O save 100% preexistente continua acessível e preenche os espaços vazios.
- Verificação: 13 testes Node passaram. No Edge headless, desktop e mobile passaram pelos fluxos de idioma, PC/Switch sintéticos, importação, exportação, cancelamento, restauração, save 100%, controles e Jogar com ativação de áudio. O teste com ponte de desktop simulada confirmou o backup enviado ao aplicativo. A etapa `msgindex` passou com scripts sintéticos.
- Implementação da abertura concluída no escopo do launcher próprio. Pendem um teste do seletor no aparelho Android e a confirmação, no Switch original, dos índices que distinguem marcadores de slots automáticos.

## Formatos de save (lidos em 2026-11-28, em cópias)

### Switch (`savedata000`, Ryujinx)
- A pasta do título `010012a017f18000` é `bis/user/save/0000000000000003` (o `ExtraData0` começa com o program id em u64 LE: `00 80 f1 17 a0 12 00 01`; as pastas 1 e 5 são do Tsukihime `01001dc01486a000`). `0/` e `1/` têm o mesmo `savedata000` (cópias idênticas).
- Tamanho 0x3fb800 (4.175.872) bytes, sem compressão nem cifra. **0x0000–0x1c00: dados do sistema**; **0x1c00 + k·0x7600, k = 0…137: 138 registros** de 0x7600 bytes (0x1c00 + 138·0x7600 = 0x3fb800 exato).
- Registro (offsets relativos ao início do registro):
  - +0x36c8: a mensagem mostrada, `$NNNNNN` (o id de linha do texto, o mesmo do cabeçalho `.sud` do PC e do `MSG $NNNNNN` dos scripts), terminada em zero; o resto desse buffer é lixo de mensagens anteriores.
  - +0x6d88: a data, u16 ano + u8 mês, dia, hora, minuto, segundo.
  - Não há miniatura (0x7600 bytes não comportam 248×141×3).
  - O resto (floats 1.0 em linhas de 16 bytes de +0x64c0, tabelas `ff ff ff`, …) é o estado das camadas/variáveis; não lido.
  - No save do Ryujinx: k = 0, 1, 2 com mensagem e data (2025-10-05, 10-28, 11-01; `$024121`, `$024124`, `$024125`: teatime1, 2 e 3); k = 122 com data (2026-11-16, a da última gravação) mas mensagem vazia e lixo (`18_00_05`, `_ZZ15401();…`).
  - **Palpite**: k < 36 são os marcadores (9 páginas × 4, como a tela); os demais são o rápido/automáticos. O port só importa os que têm mensagem válida.
- Dados do sistema (0x0–0x1c00): +0x00 config em u16 (volumes 0x7f/0xff, chaves 0/1), +0x5f `BLACK.mzp\0img` (fundo do título?), +0x7c 19×u16 = 100 (volumes por personagem?), 0x3d8–0x500 e 0x5ee–0x790 e 0xb50.., 0x1190.. campos de bits/bytes (lidos, extras, flags?). **Não decifrado**: precisa do código de gravação do `main.nso` (frente 01). Por isso o port não escreve `savedata000`.

### PC (`UserData/WitchOnTheHolyNight%03d.sud`, `Witch.gdb`)
- `.sud` (um por registro; arquivos 000–019 marcadores, 130–139 automáticos no PC do Thiago): +0x00 u16 0, u16 1; +0x04 data 7×u16 (ano, mês, dia da semana, dia, hora, min, seg); +0x18 a mensagem `$NNNNNN` (0x100 bytes); +0x11c o script (`TEATIME1.chs`, 0x80 bytes); +0x19c u32 offset do `MSG` no arquivo do script; +0x1a0 u32 (0x8a no slot 000), u32 0xffffffff; +0x200 miniatura 248×141 BGR; +0x19bc8 em diante: corpo de alta entropia (comprimido ou cifrado; não é zlib).
- `Witch.gdb` (progresso global, 306.501 bytes): cifrado.
- O port lê só o cabeçalho (data, mensagem, miniatura) e não escreve nenhum dos dois.

## Conferir no original
