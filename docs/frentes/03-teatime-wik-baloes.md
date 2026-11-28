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
Novos: `web/app/js/mahoyo/teatime.js`, `web/app/js/mahoyo/balloons.js`, `web-dev/tools/mahoyo/balloons.py` (se gerar tabela).
Pode acrescentar a `system.json` a tabela de balões por uma etapa nova do `build.py` (registre a etapa; não reescreva as outras).

## Estado
- Ainda não iniciada.

## Conferir no original
