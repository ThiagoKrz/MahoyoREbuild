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
   `web-dev/tools/mahoyo_tools` para os créditos. **Nunca** mencionar Claude/Anthropic.

## Arquivos que esta frente é dona
`web-dev/tests/`, `web-dev/smoketest/`, `web-dev/tools/dev_server.py`, `web-dev/tools/build_packs.py`, `README.md`.

## Estado
- Ainda não iniciada.

## Conferir no original
