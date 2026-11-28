# Frente 07: testes, smoketest, pacotes de som, limpeza, README

Branch: `frente/07-testes-docs` · Porta de teste: 8707

## Objetivo
A parte de verificação e organização do repositório igual à do TsukiRe.

## Escopo
1. **Testes do Mahoyo** em `web-dev/tests/mahoyo/*.test.mjs` (Node, sem pacotes), como os do TsukiRe: VM do Mahoyo
   (saltos, escolhas, `PAGE`/`WREL`, `SNX4`), composição de sprites, `stacks`, idiomas, store, regra de saves.
   Hoje `node --test web-dev/tests/*.test.mjs` dá 536 ok / 115 falhas: são testes do Tsukihime contra os assets do Mahoyo.
   Separe-os (ex.: mover para `web-dev/tests/tsukihime/` ou pular quando os assets forem do Mahoyo) para que a suíte
   padrão rode verde, sem apagar o que pode voltar a servir.
2. **Smoketest:** adaptar `web-dev/smoketest/` e `web-dev/tools/dev_server.py` para rodar os 250 scripts do Mahoyo em
   velocidade máxima listando erros (comandos desconhecidos, imagens/sons que faltam, exceções). Rode e registre aqui o
   resultado; os erros achados viram itens para a frente certa.
3. **Pacotes de som** (`web/assets/pack`, hoje 404): `web-dev/tools/build_packs.py` para as vozes e efeitos do Mahoyo,
   como o TsukiRe (README, "Sounds in packs").
4. **Limpeza:** `web/assets/movie/opening.mp4.tmp.mp4` (lixo), `gallery.json`/`flowchart.json` vazios carregados à toa,
   código só do Tsukihime que nada usa (decidir manter/mover; nada que outra frente vá reaproveitar, como `home.js`,
   `touch.js`, `gallery.js`, `unlocks.js`).
5. **README.md:** já foi reescrito para o Mahoyo na estrutura do TsukiRe; mantenha-o em dia com o que as frentes
   entregarem (seções Controls, How it plays, Under the hood, The repository). Confirme o autor e a licença de
   `web-dev/tools/mahoyo_tools` para os créditos.

## Arquivos que esta frente é dona
`web-dev/tests/`, `web-dev/smoketest/`, `web-dev/tools/dev_server.py`, `web-dev/tools/build_packs.py`, `README.md`.

## Estado
- **CONCLUÍDA** (integrada na branch `mahoyo` em 2026-11-28).
- Worktree: `agent-a7af8f73abc7d4245` (caminho em `git worktree list`) · branch `frente/07-testes-docs`
  (criada da `mahoyo`, commit base `5ed01ae`). `web/assets` ligado à pasta principal por junção.

### Passo 1 — separar os testes do Tsukihime (FEITO)

- Commit `418d33b`: `.gitattributes` com `* text=auto eol=lf`. Com `core.autocrlf=true` (Windows) os arquivos saíam com
  CRLF e ~27 testes que leem o código-fonte com regex falhavam por isso (não por causa do Mahoyo).
  Um checkout novo já aplica essa configuração.
- Commit `98614fa`: os 23 arquivos de teste com falhas foram para `web-dev/tests/tsukihime/` (caminhos relativos
  corrigidos). Ficam em `web-dev/tests/` os 19 que passam inteiros contra o Mahoyo (motor compartilhado: animation,
  colours, effects, screenfx, text-window, skipstop, uifx, packs, ...).
  - `node --test web-dev/tests/*.test.mjs` → 146 ok, 0 falhas, 13 pulados.
  - `node web-dev/tests/tsukihime/check.mjs` → 411 ok, 88 falhas, todas listadas em `known-failures.json`; o script só
    falha se aparecer uma falha **nova** (regressão no motor), e avisa quando uma conhecida passa a passar (`--write`).
  - As 88 são de coisas só do Tsukihime (fluxograma, página de abertura, apps/atualização, 5 idiomas, assets-manifest,
    tabelas do exe do Tsukihime) ou do que o Mahoyo mudou de propósito (escala 1, pivôs, PT/EN/JA).

### Passo 2 — testes próprios do Mahoyo (FEITO)

- A suíte cobre saltos e escolhas da VM, composição de sprites por tabela de expressões, imagens empilhadas, idiomas e armazenamento de saves. A verificação estática cruza também as instruções dos 250 scripts com as tabelas e os arquivos locais de imagem e áudio.
- `node --test web-dev/tests/*.test.mjs web-dev/tests/mahoyo/*.test.mjs` → 168 passaram, 13 pulados e nenhuma falha.

### Passo 3 — smoketest do runtime (FEITO)

- `python web-dev/tools/dev_server.py 8707` e `http://127.0.0.1:8707/smoketest.html?lang=en`. O teste usa a VM do Mahoyo, avança pela primeira opção de cada escolha e termina cada passagem no fim do script ou no primeiro salto para fora dele.
- Edge headless em EN e PT: 250 scripts, 301.156 instruções e 25 escolhas em cada rodada, sem opcode desconhecido, aviso, loop ou exceção. Em cada rodada, uma requisição local de script falhou antes da resposta HTTP e passou na repetição automática. As repetições ficam no relatório. O teste estático de arquivos da etapa anterior confere as referências de imagem e áudio, inclusive nas alternativas que o smoketest não percorre.

### Passo 4 — empacotador de áudio (VALIDADO COM FIXTURE)

- A verificação passou com três pacotes e quatro arquivos sintéticos. Confirmados a ordem de primeiro uso, o índice, a leitura dos tamanhos e a detecção e correção de um pacote corrompido do mesmo tamanho.
- O scan em modo leitura de `python -X utf8 web-dev/tools/build_packs.py --check` calculou 9.940 arquivos em 132 pacotes. O diretório compartilhado ainda não tem o índice nem os pacotes.

### Passo 5 — documentação e diagnóstico de limpeza (FEITO)

- O README agora traz os comandos da suíte e do smoketest e credita loicfrance. O repositório de origem não apresenta licença declarada. [mahoyo_tools](https://github.com/loicfrance/mahoyo_tools)
- A suíte Python usa arquivos sintéticos em diretório temporário. `python -B web-dev/tests/mahoyo/test_build_packs.py`.
- Identificados na junção `movie/opening.mp4.tmp.mp4` (1.572.912 bytes), `gallery.json` (9 bytes) e `flowchart.json` (13 bytes). Os dois JSON continuam sendo emitidos por `build.py`. O runtime legado do Tsukihime fica disponível às demais frentes.

### Passo 6 — requisições de inicialização (FEITO)

- A VM do Mahoyo pulou as duas requisições dos JSON vazios. A galeria vazia em memória preserva o estado dos desbloqueios. A VM legada continua carregando e instalando as tabelas, como confirma o teste com fixtures.
- Suíte Node após a mudança: 169 passaram, 13 pulados e nenhuma falha. Smoketest EN no Edge headless: 250 scripts, 301.156 instruções, 25 escolhas e nenhum aviso, erro, loop ou repetição de rede.
- Integração final na `mahoyo`:
  - `web/assets/movie/opening.mp4.tmp.mp4` removido.
  - `python -X utf8 web-dev/tools/build_packs.py` gerado em `web/assets/pack/` (9.940 arquivos em 132 pacotes, 193 MB, índice `index-99cda4d7ae.json`).
  - `node --test web-dev/tests/*.test.mjs web-dev/tests/mahoyo/*.test.mjs`: 217 passaram, 0 falhas, 12 pulados (incluindo verificação dos pacotes em disco).
  - `python -B web-dev/tests/mahoyo/test_build_packs.py`: OK.
  - Smoketest EN e PT no Edge headless: 250 scripts, 300.682 instruções, 25 escolhas, 0 erros, 0 avisos, 0 loops, 0 repetições de rede.

## Conferir no original
