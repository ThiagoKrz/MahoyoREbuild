# Frente 06: fonte original e quebra de linha

Branch: `frente/06-fonte-texto` · Porta de teste: 8706

## Objetivo
O texto da história com a fonte do próprio jogo e as quebras de linha do motor, como o TsukiRe fez para o japonês
(README do TsukiRe, "Japanese and Chinese text is set as the original engine sets it"; `web-dev/tools/ja_rows/`).
Hoje o port usa Gelasio/Georgia (`web/app/mahoyo.css`, `--story-font`).

## Escopo
1. **Fontes do jogo:** `data00100.hfa` tem `FONT_en_000.mzp`, `FONT_en_italic_00`, `FONT_en_H00/01`, `FONT_en_font3_00`,
   `FONT_ja_*`, `FONT_GAIJI_00` (imagens de glifos) e `Font0x0y00.ccit` (tabela de caracteres e larguras). Leitores:
   `web-dev/tools/mahoyo_tools/mzp.py`, `ccit.py` (o README de `mahoyo_tools` mostra o formato). Decida a melhor forma de
   desenhar: gerar uma fonte web (ex.: um WOFF2 de bitmap/contorno) ou um atlas desenhado no canvas do texto. Documente.
2. **PT-BR:** o patch da tradução usa `# $ + =` no lugar de `ã õ á í` porque a fonte do jogo não tinha essas letras;
   veja se o patch PT-BR trouxe uma fonte com elas (`D:\Tradução\mahoyo-pt-br`, `patch_ptbr_assets`) e use a mesma.
3. **Quebra de linha e posições:** largura da linha, espaçamento, recuo, altura das linhas do motor (o original põe a
   página inteira na faixa). Compare com capturas do original (peça ao Thiago se precisar) e anote os números.
4. Japonês: fonte `FONT_ja_*` e furigana.

## Arquivos que esta frente é dona
`web/app/js/textbox.js` (mudanças comentadas), parte do texto da história em `web/app/mahoyo.css`,
`web/app/fonts/` (novas), uma etapa nova `font` no `build.py` (`web-dev/tools/mahoyo/font.py`).

## Estado
- **CONCLUÍDA** (2026-11-28). Worktree `D:/Tradução/MahoyoREbuild/.claude/worktrees/agent-a15f0f810438f37e7`, branch `frente/06-fonte-texto`.
- **Decisão técnica (WOFF2 + `metrics.json`):**
  - As folhas `FONT_en_*` e `FONT_ja_*` de `data00100.hfa` (e do patch PT-BR em `patch_ptbr_assets/data00100/`) guardam máscaras alfa brancas de 8 bits em células de 73×73 px (7 linhas superiores = 98 glifos normais; 7 linhas inferiores = 98 glifos de halo/sombra), quase 2× o tamanho exibido (~39–40 px em 1920×1080).
  - Escolheu-se vetorizar os contornos por *marching squares* subpixel (nível alfa 127,5) + simplificação Ramer-Douglas-Peucker para TrueType/WOFF2 (`fontTools`) com avanços `hmtx` iguais às larguras exatas do `Font0x0y00.ccit` (escaladas de 73 px para 1000 UPM), acompanhado de `web/assets/fonts/metrics.json`.
  - Motivo: ao contrário de bitmaps coloridos `CBDT/CBLC` (que fixam RGBA branco e ignoram `color` do CSS) ou de um `<canvas>` separado de texto, o WOFF2 preserva nativamente o fade-in caractere a caractere (`.ch`), furigana (`<ruby>`/`<rt>`), cores `@c1`–`@c5`, contornos `@c6`–`@c9`, `text-shadow`, posicionamento do marcador de clique (`endOfTextPos`), histórico e escolhas.
- **PT-BR:** aproveitou-se `patch_ptbr_assets/data00100/` (`Font010000.ccit`, `Font010100.ccit`, `Font010200.ccit`, `FONT_en_H00/H01`, `FONT_en_italic_00`, `FONT_en_font3_00`). Os slots `# $ + =` da folha PT-BR (`ã õ á í`) foram remapeados para os pontos Unicode reais, enquanto os caracteres ASCII `# $ + =` originais foram restaurados do `data00100.hfa` da Steam; `— ― ’ “ ” … ■` vêm de `FONT_en_000.mzp`, `‘ ☆ ♪ \u3000` de `FONT_ja_*`, e `Ã Õ ª º` são compostos a partir dos glifos da própria fonte (100% de cobertura de EN, PT-BR e JA).
- **Assets gerados (`python web-dev/tools/mahoyo/build.py font` -> `web/assets/fonts/`):**
  - `mahoyo-en.woff2` (194 glifos, 14,4 KB) — regular EN + PT-BR
  - `mahoyo-en-italic.woff2` (82 glifos, 6,6 KB) — itálico EN + PT-BR
  - `mahoyo-en-font3.woff2` (97 glifos, 7,6 KB) — fonte `nz`/ploys
  - `mahoyo-ja.woff2` (2.800 glifos, 550 KB) — japonês completo (`Font000000` + `Font000001`)
  - `metrics.json` (4,4 KB) — larguras CCIT, layout do motor (`txtwindow00_en`: `left=250, top=92, width=1420, fontSize=39, lineHeight=58`; `txtwindow00` JA: `left=300, top=92, width=1320, fontSize=40, lineHeight=60, 33 células`) e regras de kinsoku.
- **Código alterado:**
  - `web-dev/tools/mahoyo/font.py` (extrator CCIT/MZP -> WOFF2 + `metrics.json`) e etapa `font` em `web-dev/tools/mahoyo/build.py`.
  - `web/app/js/textbox.js`: `ENGINE_TEXT_LAYOUT`, `loadFontMetrics`, `setFontMetrics`, `glyphWidth`, `measureEngineText`, `breakEngineLines` (quebra por palavra em EN/PT-BR e por célula com kinsoku em JA usando `ROW` `U+E3FE` sem alterar a contagem de digitação nem o `plain()`).
  - `web/app/mahoyo.css`: `@font-face` das fontes originais e regras da caixa de texto da história (`#text`, `.logpage`, `html.ja`).
  - `web-dev/tests/mahoyo/font-textbox.test.mjs`: testes de assinatura WOFF2, métricas CCIT, diacríticos PT-BR, furigana JA, kinsoku e quebra de linha.
- **Verificação:**
  - `node --check web/app/js/textbox.js` OK.
  - `node --test web-dev/tests/fonts.test.mjs web-dev/tests/text-window.test.mjs web-dev/tests/mahoyo/font-textbox.test.mjs`: 26/26 passando.
  - Edge headless contra `python web/server.py 8706`: HTTP 200 para `metrics.json`, `mahoyo-en.woff2` e `mahoyo-ja.woff2`; capturas em PT-BR (`?script=1_1&pc=60&lang=pt`) e JA (`?script=1_1&pc=60&lang=ja`) confirmaram renderização nítida das fontes originais, diacríticos PT-BR (`é ú ã á ê`) e furigana JA (`ごうまん`, `どんよく`, `ひと`).

## Conferir no original
- Comparar lado a lado uma página cheia em 1920×1080 no jogo PC/Switch original (EN, PT-BR e JA) para ajuste fino de `top` (92 px) e `line-height` (58 px EN/PT, 60 px JA) caso haja diferença de 1–2 px por linha em páginas de 16 linhas.
- Conferir o uso da fonte `Mahoyo Font3` (`FONT_en_font3_00`) nos capítulos `nz` / balões quando integrados com a Frente 03.
