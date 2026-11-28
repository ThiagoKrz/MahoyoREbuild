# Frente 08: chinês simplificado e tradicional

Branch: `frente/08-chines` · Porta de teste: 8708

## Objetivo
O jogo de PC já traz os dois chineses oficiais; o TsukiRe tem cinco idiomas. Acrescentar 简体中文 e 繁體中文.

## Escopo
1. **Texto:** `data00200.hfa` → `script_text_zc.ctd` e `script_text_zt.ctd` (a etapa `text` do `build.py` já lê o `_en`;
   use o mesmo leitor) → `web/assets/zc/text.json`, `web/assets/zt/text.json`.
2. **Interface:** as folhas `*_zc` / `*_zt` do `data00000` → `web/assets/zc/ui/`, `zt/ui/` (com células no atlas, sem
   reescrever as entradas que já existem: acrescente).
3. **Imagens com texto:** os blocos 2 (zc) e 3 (zt) das 74 imagens empilhadas (`stacks.json`, `renderer.js`).
4. **Filmes:** `opening_zc.mp4`, `opening_zt.mp4` (`data02900`), convertidos como a etapa `movies` faz.
5. **Fontes:** `FONT_zc_*` / `FONT_zt_*` (combine com a frente 06; até lá, fonte do sistema).
6. **Idiomas no port:** `web/app/js/languages.js`, `lang.js` (o TsukiRe já tinha o chinês: veja o histórico do upstream
   e `build_zh.py` como referência), a lista de idiomas da Config e da página de abertura (frente 05).

## Arquivos que esta frente é dona
`web/app/js/languages.js`, `web/app/js/lang.js`, uma etapa nova `zh` no `build.py` (`web-dev/tools/mahoyo/zh.py`).

## Estado
- Ainda não iniciada.

## Conferir no original
