# Frentes de trabalho do MahoyoREbuild

Objetivo geral: deixar o port do WITCH ON THE HOLY NIGHT **igual ao TsukiREbuild à risca** (mesmas funções, mesma
infraestrutura, mesma documentação, tudo conferido contra o jogo original). Estado geral do port: `CONTINUAR_AQUI.md`.

Cada frente tem um arquivo próprio nesta pasta. Quem trabalha numa frente **atualiza só o seu arquivo**, na seção
"Estado", a cada passo concluído: o que foi feito, onde está (worktree, branch, commits), o que falta e o próximo passo.
Assim, se a sessão acabar no meio, dá para continuar de onde parou.

| # | Frente | Status | Arquivo |
|---|---|---|---|
| 01 | Engenharia reversa do motor (main.nso no Ghidra) | **CONCLUÍDA** | [01-engenharia-reversa.md](01-engenharia-reversa.md) |
| 02 | Extras: Archive, CGmode, Soundmode | **CONCLUÍDA** | [02-extras.md](02-extras.md) |
| 03 | Tea time, modo WIK e balões nz | **CONCLUÍDA** | [03-teatime-wik-baloes.md](03-teatime-wik-baloes.md) |
| 04 | Título, menu do sistema e popups | **CONCLUÍDA** | [04-titulo-menus.md](04-titulo-menus.md) |
| 05 | Página de abertura, importar/exportar saves, toque | **CONCLUÍDA** | [05-abertura-saves-toque.md](05-abertura-saves-toque.md) |
| 06 | Fonte original e quebra de linha | **CONCLUÍDA** | [06-fonte-texto.md](06-fonte-texto.md) |
| 07 | Testes, smoketest, pacotes de som, limpeza, README | **CONCLUÍDA** | [07-testes-docs.md](07-testes-docs.md) |
| 08 | Chinês simplificado e tradicional | **CONCLUÍDA** | [08-chines.md](08-chines.md) |
| — | Hospedagem e atualização automática dos apps | **decisão do Thiago** (ainda não iniciada) | — |

## Regras comuns a todas as frentes

- **Base:** branch `mahoyo` no GitHub `ThiagoKrz/MahoyoREbuild` (branch `main` lá), já com toda a arte de interface do `data00000` extraída em `web/assets/ui` (796 folhas, `ui/atlas.json`).
  Cada frente trabalha no **seu worktree, na sua branch** (`frente/NN-nome`), e faz commits pequenos e frequentes.
  Os merges na `mahoyo` são feitos pela sessão principal, não pelas frentes.
- **Commits:** autor é só o Thiago (o git config dele). **Nunca** `Co-Authored-By`, "Generated with", nem mencionar
  assistentes de IA ou empresas de IA em commits, arquivos ou comentários.
- **Assets:** `web/assets` (1,4 GB) não está no git. No worktree, ligue-o ao da pasta principal com uma junção:
  `cmd //c mklink /J web\\assets "D:\\Tradução\\MahoyoREbuild\\web\\assets"` (rodar na raiz do worktree).
  Arquivos novos gerados pela frente podem ir para lá (são compartilhados). **Não** rode de novo etapas que reescrevem
  arquivos compartilhados (`uiart`, `scripts`, `tables`, `images`), exceto quando a frente for dona disso (está no arquivo dela).
- **Cache do jogo:** `D:\Tradução\MahoyoREbuild\web-dev\.cache` (scripts `.chs`, `switch/main.nso` decifrado, áudio).
- **Jogo original:** `D:\SteamLibrary\steamapps\common\WITCH ON THE HOLY NIGHT` (só leitura). Repositório da tradução
  PT-BR e ferramentas: `D:\Tradução\mahoyo-pt-br` (só leitura). Ryujinx: `C:\Users\Thiago\Desktop\Ryunjinx-1.3.3`.
  Ghidra 12.0.3: configurações em `C:\Users\Thiago\AppData\Roaming\ghidra` (procure o executável `ghidraRun.bat`/
  `analyzeHeadless.bat` no disco).
- **Testar:** servidor local `python web/server.py <porta>` com uma porta só sua (frente NN usa `87NN`, ex.: 8702).
  **Não use o painel de navegador do app** (é um só para todas as frentes). Use scripts Node/Python, ou o Edge headless
  (`msedge --headless=new --screenshot=... --window-size=1920,1080 http://localhost:87NN/...`). O que só dá para
  conferir abrindo o jogo original (PC ou Ryujinx) vai para a lista "Conferir no original" do seu arquivo.
- **Estilo:** o do TsukiRe: o código explica *por que* em comentários curtos; as respostas vêm do jogo (arquivos,
  código do motor), não de palpite. Onde algo for palpite, diga isso no comentário e no seu arquivo.
- **Arquivos compartilhados:** prefira módulos novos (`web/app/js/mahoyo/<frente>.js`, `web-dev/tools/mahoyo/<frente>.py`)
  e toque o mínimo nos arquivos de outra frente. A dona de cada arquivo está no arquivo da frente.

## Fase 2: o que falta depois da integração (2026-11-28)

As oito frentes foram juntadas na `mahoyo` e publicadas em `origin/main`. Verificação feita nessa data:
`node --test web-dev/tests/*.test.mjs web-dev/tests/mahoyo/*.test.mjs` → 229 testes, 0 falhas;
`node web-dev/tests/tsukihime/check.mjs` → só as 88 falhas conhecidas (num checkout com LF, ver item 7);
smoketest EN e PT → 250 scripts sem erro; no navegador: abertura, aviso, logo, título, menu Extra, CGmode,
Soundmode e texto da história com a fonte do jogo funcionando.

**A fazer no código (dá para continuar sem o jogo aberto):**
1. **Página de abertura com a arte do jogo.** A atual (`web/app/js/mahoyo/launcher.js`) é um painel web genérico; a do
   TsukiRe é feita da arte do próprio jogo (placas do painel de modos sobre o painel da Config). Refazer no mesmo espírito
   com a arte do Mahoyo (`web/assets/ui/`).
2. **Botão "Voltar" do CGmode e do Soundmode** é texto simples numa caixa, grande e por cima das abas de página.
   Usar a arte do jogo (ex.: `menu_btn` linha Back, `archive_return`/`archive_back`) na posição da tabela
   `web-dev/tools/mahoyo/re/layout.json`.
3. **As 134 CGs da galeria que faltam** (`IMG3000…3642` em `data02010.hfa`, `IMG1156`, `IMG1164`, `IMG1386`): extrair
   para `web/assets/img/` (hoje o visualizador cai na miniatura).
4. **Commit `ebc00a2` da branch `codex/mahoyo-infra`** (builds do desktop para macOS/Linux, `check-resources.js`,
   `build_apk.py`) não entrou na `mahoyo`: revisar e trazer com `git cherry-pick ebc00a2`. Os outros commits dessa
   branch já têm equivalentes na `mahoyo`.
5. **Música do título:** a frente 01 achou `bgm_id = 65` no motor (provável `x_m64`); ligar no título quando confirmado.
6. **Efeitos que o port ignora:** partículas `X380`/`X381` (pétalas/neve), `X390–X392` (`wik_g_a`), `X3a0`/`X3a1`
   (`wik_q_a`) — endereços em `01-engenharia-reversa.md`.
7. **Fim de linha no checkout principal:** os arquivos daqui ainda estão em CRLF (o checkout é anterior ao
   `.gitattributes` com `eol=lf`), e por isso o `check.mjs` acusa 8 falhas "novas" que não existem com LF. Para
   corrigir, com a árvore limpa: `git rm -rq --cached .` e `git reset --hard` (ou clonar de novo).

**A conferir no jogo original (precisa do Thiago jogando o PC ou o Switch no Ryujinx):** está listado na seção
"Conferir no original" de cada frente. Os mais importantes: qual visual do título vem antes/depois do final (frente 04,
hoje é palpite), a faixa 57 do Soundmode (02), nomes dos compositores (01), posições dos livros do Archive (02), botões
do Tea Time e seleção de suspeitos do WIK (03), ajuste fino da linha do texto (06).

**Decisão do Thiago:** hospedagem (site) e atualização automática dos apps.

## Prompt para continuar (se a sessão acabar)

Copie e cole numa sessão nova do assistente de código aberta em `D:\Tradução\MahoyoREbuild`:

```
Continue o MahoyoREbuild de onde parou. Leia docs/frentes/README.md (regras comuns e a seção "Fase 2") e os
docs/frentes/NN-*.md que ela cita. Faça os itens "A fazer no código" da Fase 2 que ainda estiverem abertos: os que forem
independentes podem ir em paralelo, um agente por item, cada um num worktree com branch própria (fase2/NN-nome), web/assets
ligado por junção como descrito no README, atualizando a seção Fase 2 com o estado de cada item. Ao final, revise cada
branch, faça o merge na branch mahoyo, rode `node --test web-dev/tests/*.test.mjs web-dev/tests/mahoyo/*.test.mjs`,
o check.mjs dos testes do Tsukihime e o smoketest, e atualize CONTINUAR_AQUI.md e docs/frentes/README.md.
Commits só com o autor do git config, sem nenhuma menção a assistentes de IA.
```
