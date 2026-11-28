# Frente 03: tea time, modo WIK e balões nz

Branch: `frente/03-teatime-wik-baloes` · Porta de teste: 8703

## Objetivo
Os conteúdos extras em script que hoje não têm como ser abertos ou aparecem errados.

## Escopo
1. **Tea time** (`teatime1…9, 5a, 5b, a, b, c` em `web/assets/scripts`): quando o original oferece cada um (fim de
   capítulo? menu?), a tela com os botões `teatime_archive/next/save/title` (`_b`/`_w`), e o fluxo de volta.
2. **Modo WIK** (`wik_*`: 95 scripts; `wik_select_a…z` com escolhas "Decisão A…", `WIK_ROBBY`, `wik_fin`,
   `wik_chap2start…`; arte `wik_sel00…13` e `_mono`): como se entra, o lobby, as escolhas, o fim. Descubra o que é pelo
   texto (`web/assets/text.json`, `pt/text.json`) e pelos scripts.
3. **Balões dos extras `nz1`–`nz6`** (estilos de janela 3–29 do `F1105`): hoje aparecem na janela normal. As peças estão em
   `web/assets/ui/nz*` (`nz13/19/26` × `CC/LB/LU/RB/RU`). O repositório da tradução já estudou isso:
   `D:\Tradução\mahoyo-pt-br\ferramentas\investigar_baloes.py`, `ajustar_baloes_ploys.py`, `auditar_grupos_ploys.py`,
   `painel_extras.py`, e a pasta de trabalho `20_extras_ploy`. O TsukiRe tem balões de fala (`textbox.js`, testes
   `balloon-rows.test.mjs`) para servir de base.
4. Os comandos ligados a isso que estão em `QUIET` (`web/app/js/mahoyo/vm.js`): combine com a frente 01, que é dona do vm.js.

## Arquivos que esta frente é dona
Novos: `web/app/js/mahoyo/teatime.js`, `web/app/js/mahoyo/balloons.js`, `web/app/js/mahoyo/wik.js`, `web-dev/tools/mahoyo/balloons.py`, `web-dev/tests/mahoyo/balloons-teatime-wik.test.mjs`.
Pode acrescentar a `system.json` a tabela de balões por uma etapa nova do `build.py` (registre a etapa; não reescreva as outras).

## Estado
- **CONCLUÍDA** · branch `frente/03-teatime-wik-baloes` · worktree `agent-a747ebb32b0fea34f`.
- **Balões (`nz1`–`nz6`)**:
  - `16d654e` gerou a tabela dos 96 estilos de balão (3–98) em `web/assets/system.json` via `web-dev/tools/mahoyo/balloons.py`.
  - Implementado `web/app/js/mahoyo/balloons.js` (`resolveBalloonStyle`, `balloonGeometry`, `balloonLayout`, `installBalloons`) com suporte a `F1105`, override EN/PT via `F1109`, offsets `F1106`/`F1107`, centralização vertical por `F1108` (passo de 82 px), escala `(sx, sy)` no `renderer.js` e tinta escura nos balões claros (`mahoyo.css`).
  - Integrado via hook `windowLayout` em `textbox.js`, `F1108`/`F1109` e `WREL` inicial em balão no `mahoyo/vm.js`.
- **Tea Time (`teatime1…9, 5a, 5b, a, b, c`)**:
  - Implementado `web/app/js/mahoyo/teatime.js` (`TEATIME_CHAPTERS`, `teatimeTheme`, `teatimeSheet`, `openTeaTime`) para o comando `X13c(id)` (1–13), selecionando botões `_b` (fundos claros) ou `_w` (fundos escuros) e fatiando as 4 faixas horizontais de estado das folhas `teatime_next/save/archive/title`.
  - Fluxos ligados: Next avança para o capítulo seguinte, Save abre os marcadores e volta ao Tea Time, Archive abre o Archive (ou backlog enquanto a frente 02 não é mesclada) e Title volta ao título com confirmação.
- **Modo WIK (`wik_*`, `wik_robby`, `wik_select_a…z`, `wik_fin`)**:
  - Implementado `web/app/js/mahoyo/wik.js` (`openWikSuspectSelect` com os 14 retratos `wik_sel00…13` e `_mono` para `X164` + `SELS` em `wik_select_v` e `wik_select_y`).
  - Corrigidos no `mahoyo/vm.js`: `op_SELS` não trunca mais escolhas de 3+ opções pelo argumento `mode` (`2`), trata `X164` (14 suspeitos), e `op_JPSC` salta imediatamente com `nextLabel` (como os scripts `wik_select_*` exigem).
- **Testes e verificação**:
  - `node --check` em todos os arquivos JS criados/editados sem erros.
  - `node --test web-dev/tests/mahoyo/balloons-teatime-wik.test.mjs`: 8/8 testes passando.
  - Verificação visual em Edge headless na porta `8703`: `nz1` (balão `nz26lb` com texto escuro), `teatime1` (4 botões completos sem corte), `wik_robby` e `wik_select_v` (grade de 14 suspeitos).

## Conferir no original
- Posição exata dos 4 botões do Tea Time e contraste `_b`/`_w` em todos os 13 capítulos (`teatime1`–`teatimec`).
- Layout original da seleção de suspeitos (`X164` em `wik_select_v` e `wik_select_y`) em relação à grade 2×7 implementada.
- Alinhamento fino do texto em balões de 1, 2 e 3 linhas em `nz1`–`nz6` (comparar com capturas do jogo original).
