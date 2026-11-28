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
- Ainda não iniciada.

## Conferir no original
