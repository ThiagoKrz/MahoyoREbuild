# Frente 01: engenharia reversa do motor (main.nso no Ghidra)

Branch: `frente/01-engenharia-reversa` · Porta de teste: 8701

## Objetivo
Tirar do código do motor (o `main` do Switch, já decifrado em `D:\Tradução\MahoyoREbuild\web-dev\.cache\switch\main.nso`)
as respostas que hoje são palpite no port, do jeito que o TsukiRe fez com o executável do Tsukihime
(ver `web-dev/audit/` e `web-dev/tests/function-map.test.mjs` como modelo).

## Escopo
1. **Comandos `X…` que o port ignora** (lista `QUIET` em `web/app/js/mahoyo/vm.js`): o que cada um faz. Prioridade aos que
   marcam o que fica liberado (capítulos no Archive, CGs, músicas, tea time, WIK) e aos que mexem em tela/estado:
   `X341`, `X259`, `X340`, `X222`, `X258`, `X221`, `X138`, `X220`, `X300`, `X154`, `X25b`, `X380`, `X279`, `X112`, `X14b`,
   `X158`, `X13c`, `X381`, `X118`, `X122`, `X228`, `X120`, `X121`, `X27a`, `X391`, `X164`, `X223`, `X274`, `X111`, `X390`,
   `X392`, `X3a0`, `X3a1`, e também `CHPT`, `RDST`, `SELC`, `STCM`. Ocorrências e argumentos: `web/assets/scripts/raw/*.json`.
2. **Funções do motor `S12f`, `S130`, `S131`** (hoje valem 0): o que retornam.
3. **Tabela de layout das telas** (posições de botões e janelas do título, menu, marcadores, config, histórico, Extras), se
   existir no executável ou num arquivo de dados.
4. **Tabelas dos Extras:** lista de CGs (quais imagens / `th_img` cada entrada do CGmode mostra e a condição para liberar),
   lista de músicas do Soundmode (faixas, títulos `mu_*`, compositor), capítulos do Archive (`archive.chs`, variável 8 = 200+n).
5. **Música da tela de título** e o que muda no título depois do final (`title_bg1`, `title1st_*`, `titlecursor_a`).
6. **"System save"** do menu do sistema: o que faz no original.

Não cobre os balões `nz` (frente 03).

## Entregas
- Este arquivo com cada achado (endereço da função, o que faz, como foi confirmado).
- Tabelas em JSON em `web-dev/tools/mahoyo/re/` (ex.: `xcommands.json`, `cg_table.json`, `music_table.json`, `layout.json`),
  com um script que as gera a partir do `main.nso` quando possível.
- Se for trivial, a implementação dos comandos em `web/app/js/mahoyo/vm.js` (dona desse arquivo), com comentário de onde veio.
  O que depende de telas de outras frentes fica só documentado aqui para elas usarem.

## Arquivos que esta frente é dona
`web/app/js/mahoyo/vm.js`, `web-dev/tools/mahoyo/re/`, `web-dev/tools/mahoyo/tables.py` (só para acrescentar leitura).

## Estado
_(atualize a cada passo: data, o que foi feito, commits, próximo passo)_

- Ainda não iniciada.

## Conferir no original
_(o que só dá para confirmar jogando o PC ou o Switch no Ryujinx)_
