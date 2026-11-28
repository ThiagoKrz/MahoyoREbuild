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
- **Worktree:** `agent-aacf4a9b3391635d9` (localize com `git worktree list`) · **branch:** `frente/08-chines`
  (a partir de `mahoyo` em `5ed01ae`) · início em 2026-11-28. `web/assets` ligado à pasta principal por junção.
  O estado é registrado no próprio worktree.
- Passo 1 (em andamento): levantamento. O jogo traz `script_text_zc/zt` (24.134 linhas, alinhadas com `_en`/`_ja`, mesma
  marcação do japonês: rubi `<base|leitura>`, `@o`, `^`), 98 folhas `*_zc` e 98 `*_zt` no `data00000` (fora as de ajuda),
  `opening_zc/zt` no `data02900`, fontes `font_zc_*`/`font_zt_*` no `data00100`. Não há `txtwindow*_zc/zt`.

- Passo 2 (já versionado): `4611962` acrescentou a etapa `zh` ao build. `31d77c7` acrescentou `zc`/`zt` à tabela de idiomas,
  registrou as camadas acima do japonês e ligou os blocos 2/3 de imagens empilhadas ao renderizador.
- Passo 3 (em andamento): `web/app/js/mahoyo/ui.js` e `web/app/mahoyo.css` têm alterações locais para lista de idiomas,
  atlas por camada, furigana, data de marcador e fontes do sistema. O trabalho local foi preservado.
- Verificado em 2026-11-28 com Node e respostas HTTP simuladas: seleção do dispositivo (`zh-CN`/`zh-Hans` → `zc`,
  `zh-TW`/`zh-Hant` → `zt`), prioridade de URL ou preferência salva, ordem das camadas e fallback de arquivo para
  japonês e para a pasta comum. `node --check` no UI e `git diff --check` passaram.
- Passo 4 (feito em 2026-11-28): URLs e preferências de idioma aceitam códigos internos e tags de locale. O bootstrap
  da interface lê o atlas em camadas e mantém as entradas de baixo se uma camada opcional não responder ou não contiver
  um objeto JSON. A tabela compartilhada continua obrigatória. O WIP de traduções e CSS permanece no worktree.
- Teste: `node --test web-dev/tests/mahoyo/language-fallback.test.mjs` passou em quatro casos com dados sintéticos,
  incluindo a inicialização em host de desktop com atlas localizado inválido.
- Próximo passo: validar a troca de idioma e a disponibilidade das folhas localizadas no navegador e nos apps; conferir
  a integração com a página da frente 05. Fontes originais seguem na dependência da frente 06.

## Conferir no original
