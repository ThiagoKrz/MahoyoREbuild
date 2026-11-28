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
- **CONCLUÍDA** · **Worktree:** `agent-aacf4a9b3391635d9` (localize com `git worktree list`) · **branch:** `frente/08-chines`
  (a partir de `mahoyo` em `5ed01ae`). `web/assets` ligado à pasta principal por junção.
- **Assets (`web/assets/zc/` e `web/assets/zt/`):** completos e conferidos — `text.json` (24.134 linhas cada, alinhadas com
  `_en`/`_ja`, com rubi `<base|leitura>`, `@o`, `^`), `ui/` (90 folhas `.webp` + `ui/atlas.json` com 90 entradas válidas
  cada), `movie/opening.mp4` (~225 MB cada) e `index.json` batendo 1:1 com os 93 arquivos em disco.
- **Commits na `frente/08-chines`:**
  - `4611962`: etapa `zh` do `build.py` (`web-dev/tools/mahoyo/zh.py`) para texto, folhas `*_zc`/`*_zt` e aberturas.
  - `31d77c7`: `zc` (`简体中文`) e `zt` (`繁體中文`) na tabela de idiomas (`languages.js`, `lang.js`), camadas sobre `ja`,
    detecção do dispositivo por região (`zh-CN`/`zh-Hans` → `zc`, `zh-TW`/`zh-Hant` → `zt`) e blocos 2/3 das 74 imagens
    empilhadas (`stacks.json`, `renderer.js`).
  - `c2de693`: suporte a tags de locale em URLs/preferências e carregamento resiliente do atlas em camadas (`loadLayeredJson`)
    com testes em `web-dev/tests/mahoyo/language-fallback.test.mjs`.
  - Interface e CSS (`web/app/js/mahoyo/ui.js`, `web/app/mahoyo.css`): textos do port em chinês simplificado/tradicional,
    `LANG_PLATES` com os 5 idiomas, sufixo `SUFFIX` para `ja`/`zc`/`zt`, rubi habilitado para `ORIG`, data dos marcadores
    em `zh-CN`/`zh-TW` e fallback de fontes Song/Ming do sistema (`html.zc`/`html.zt`, até a conversão das fontes originais
    na frente 06).
- **Verificações realizadas:**
  - `node --test web-dev/tests/mahoyo/language-fallback.test.mjs` (4/4 passaram), `node --check` em `languages.js`,
    `lang.js` e `mahoyo/ui.js`, e `git diff --check`.
  - Edge headless contra `python web/server.py 8708`: `?lang=zc` (`lang="zh-Hans"`, `class="ja zc"`, `STACK=2`),
    `?lang=zt` (`lang="zh-Hant"`, `class="ja zt"`, `STACK=3`), troca de idioma ao vivo via seletor (`简体中文`), folhas
    localizadas (`mode_panel_btn_zc/zt.webp`, `title_menu_zc/zt.webp`, `title_titlelogo_zc/zt.webp`), recorte de imagem
    empilhada (`IMG0000`, bloco 2 e 3, altura 508 px), sem erros de console nem falhas HTTP.
- **Pendências fora desta frente:** fontes originais `FONT_zc_*`/`FONT_zt_*` (frente 06) e integração da página de abertura
  (frente 05, que lê automaticamente a `LANGUAGE_TABLE`).

## Conferir no original
