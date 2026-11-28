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

## Prompt para continuar (se a sessão acabar)

Copie e cole numa sessão nova do assistente de código aberta em `D:\Tradução\MahoyoREbuild`:

```
Continue o MahoyoREbuild de onde parou. Leia docs/frentes/README.md (regras comuns) e cada docs/frentes/NN-*.md.
Para cada frente que não estiver "CONCLUÍDA": veja na seção Estado o worktree, a branch e o próximo passo; se o worktree
não existir mais, recrie-o a partir da branch da frente (git worktree add ... frente/NN-nome) e religue web/assets com a
junção descrita no README. Rode um agente por frente pendente, em paralelo, cada um no seu worktree, atualizando só o
próprio arquivo de frente a cada passo. Quando todas terminarem, revise o diff de cada branch, faça o merge na branch
mahoyo (resolvendo conflitos), rode os testes do Mahoyo e o smoketest, e atualize CONTINUAR_AQUI.md e docs/frentes/README.md.
Commits só com o autor do git config, sem nenhuma menção a assistentes de IA.
```
