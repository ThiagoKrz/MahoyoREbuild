# MahoyoREbuild — estado e continuidade

WITCH ON THE HOLY NIGHT rodando no **motor do TsukiREbuild**, em PT-BR, EN, JA, 简体中文 (`zc`) e 繁體中文 (`zt`), offline, como site local, app Windows (Electron) e APK Android.

## Como funciona

O Mahoyo e o Tsukihime remake usam o mesmo motor HuneX: os scripts compilados do Mahoyo (`.chs`) são a mesma linguagem dos scripts de texto do Tsukihime (`STCH`, `SCH2`, `FADS`, `STZ4`, `STMA`, `MSG`, `SEPL`...), com os mesmos argumentos. Então o port reaproveita o motor do TsukiRe quase inteiro:

| Peça | Origem |
|---|---|
| VM, renderizador WebGL2, caixa de texto, áudio, animações, efeitos, teclas, preload, idiomas | TsukiRe (`web/app/js/*.js`), com mudanças mínimas |
| `web/app/js/mahoyo/vm.js` | Subclasse da VM: saltos `JPLB/JPSC/JPGO`, `PAGE`, `WREL`, `STBR` de 4 args, `SNX4`, `STQK`, escolhas `SELR/SELS`, Tea Time (`X13c`), WIK (`X164`), flags e condições do `main.nso` (`RDST`, `X138`, `X228`, `X120/121`, `S12f/130/131`) |
| `web/app/js/mahoyo/main.js` | Loop de quadros, entrada (mouse/teclado/controle/toque), saves, integração de launcher, balões, Tea Time, WIK e unlocks |
| `web/app/js/mahoyo/ui.js`, `mahoyo.css` | Telas do Mahoyo com a **arte original** (`data00000` + `pt/ui` + `zc/ui` + `zt/ui`): título (2 visuais + cursores), menu do sistema, System save, marcadores (9×4 + QUICK, selos `newsave`/`quick_auto`), config (5 abas + vozes com silhuetas), histórico com barra de rolagem, painel de modos, popups animados |
| `web/app/js/mahoyo/extras.js`, `unlocks.js`, `extras.css` | Menu Extra, Archive (20 livros / 73 entradas), CGmode (401 miniaturas / 21 páginas), Soundmode (57 faixas) |
| `web/app/js/mahoyo/balloons.js`, `teatime.js`, `wik.js` | Balões de fala `nz1`–`nz6` (estilos 3–98), tela de intervalo Tea Time e seletor visual de 14 suspeitos do modo WIK |
| `web/app/js/mahoyo/launcher.js`, `savedata.js`, `touch.js`, `store.js` | Página de abertura do projeto, exportar/importar JSON + `.sud` (PC) + `savedata000` (Switch), gestos de toque e IndexedDB |

Mudanças no núcleo do TsukiRe (comentadas no código):
- `renderer.js` e `transform.js`: escala `F = 1` (o Mahoyo guarda imagens no tamanho da tela; o Tsukihime em 1280 → 1,5×).
- `renderer.js`: compõe corpo + rosto dos sprites. A imagem é desenhada no **tamanho guardado** (não no da tabela: um corpo de 1638 na tabela é guardado com 2018 e desenhado até 1924), com o pivô da tabela como ponto fixo a partir do canto superior esquerdo. O `images.json` traz `[largura guardada, altura guardada, 1, pivôX, pivôY]`.
- `transform.js`: a posição é onde fica o pivô da tabela sem zoom, e o pivô do `STPV`/trilhas é só o centro do zoom e da rotação. Confirmado estatisticamente: 89% dos fundos com zoom cobrem a tela assim, contra 63% no modelo do Tsukihime. O `sizeClass` vale sempre 1 (`_L_`/`_M_` no Mahoyo são poses).
- `languages.js`: a tabela de idiomas virou PT, EN, JA.
- `apphost.js`: o host do app desktop virou `mahoyo.desktop`.

## Dados extraídos do jogo

Tudo é feito por `web-dev/tools/mahoyo/build.py` (retomável; pula o que já existe):

```powershell
python -X utf8 web-dev/tools/mahoyo/build.py --jobs 10
```

Etapas: `switch tables scripts msgindex text font images ui uiart balloons audio voices movies zh case sizes layers clean` (pode passar só algumas).

- **Fontes originais (`build.py font`)**: `web/assets/fonts/` traz `mahoyo-en.woff2`, `mahoyo-en-italic.woff2`, `mahoyo-en-font3.woff2`, `mahoyo-ja.woff2` (vetorizados das folhas MZP do `data00100.hfa` + patch PT-BR) e `metrics.json` com as larguras exatas do `Font*.ccit` usadas na quebra de linha em `textbox.js`.
- **Pacotes de som (`web-dev/tools/build_packs.py`)**: 9.940 arquivos de voz/SE/sys empacotados em 132 pacotes (`web/assets/pack/`, 193 MB).
- **Engenharia reversa (`web-dev/tools/mahoyo/re/`)**: tabelas extraídas do `main.nso` (`xcommands.json`, `cg_table.json`, `music_table.json`, `layout.json`).

- **WoH.exe (PC)**: a tabela de imagens (7.731, com tamanho real e pivô) e a de expressões (3.818 rosto → corpo). O código do exe é criptografado pelo SteamStub, mas os dados não.
- **main do Switch** (update v131072, decifrado com o `prod.keys` do Ryujinx e o `nsp_switch_lib.py` do repo `mahoyo-pt-br`; o resultado fica em `web-dev/.cache/switch/main.nso`): as 8.372 trilhas de movimento do `STMA`, os 83 presets de cor do `STEC` e a curva de volume. No PC esses dados ficam no `Witch.gdb`, que é criptografado.
- **Scripts**: `mahoyo/chs.py` decompila o bytecode (máquina de pilha BGI) e `mahoyo/tsuki.py` converte para o formato do TsukiRe. Saída em `web/assets/scripts/<n>.json`, com o decompilado bruto em `scripts/raw/`.
- **Imagens**: AVIF a partir das MZP. O blur `_XX_YY` não é convertido: o renderizador do TsukiRe faz o blur na GPU.
- **Texto PT-BR**: `mahoyo-pt-br/MAHOYO REMASTERED/data00200 - Scripts/script_text_en.ctd`, com `# $ + =` convertidos para `ã õ á í`. As 157 imagens PT-BR ficam em `web/assets/pt/img/`.
- **Áudio**: Ogg Opus. O loop das músicas e de 4 efeitos vem do cabeçalho `.hw`. `MPLY n` toca a entrada `n-1` do `data03000` (1 = m01, 2 = m01s, a música da abertura, 3 = m02 … 20 = m19, 21 = m21 … 64 = x_m64).
- **Vozes por personagem** (`system.json voices`): pelo prefixo do arquivo, deduzido de qual sprite está em cena: a1 Aoko, a4 Alice, a3 Soujuro, b7 Tobimaru, b1 Kojika, b5 Housuke, b6 Kazuki, b4 Eiri, b3 Ritsuka, b2 Yuika, a2 Touko, a5 Lugh, b8 May Riddell, b9 Yurihiko; o resto, "Outros".
- **Janela de texto**: três estilos (`F1105` 0–2: `txtwindow00/01/02`), entregues ao `textbox.js` pela tabela `system.json windows`.
- **UI** (`build.py uiart`): cada folha vira WebP e o `ui/atlas.json` guarda as células detectadas (`mahoyo/atlas.py`) de cada variante (EN, JA, PT).
- **Imagens com texto em 4 idiomas**: as 74 imagens com a flag `0x2000000` guardam as versões empilhadas (japonês, inglês, chinês simplificado e tradicional, cada uma em linhas inteiras de tiles). O `stacks.json` traz a altura de cada bloco, e o `renderer.js` mostra o bloco 0 em JA e o bloco 1 em EN/PT (o patch PT-BR desenhou no bloco do inglês).
- **Trilhas de movimento**: as flags de escrita de cada trilha são derivadas dos campos que ela usa (`tables.py _flags`). Sem elas, a trilha escrevia uma cor de multiplicação preta e escurecia a cena.
- **Filmes** (`build.py movies`): o logo é copiado do original; as aberturas (EN e JA) são reconvertidas em H.264 1080p a ~9 Mbps (NVENC, ou x264 sem GPU NVIDIA).

## Save 100%

`web-dev/tools/mahoyo/steamsave.py [pasta UserData]` lê os saves da versão de PC e gera `web/assets/save100.json`. Cada slot `.sud` traz no cabeçalho a data (0x04), a mensagem (0x18), o script (0x11c) e o offset da instrução `MSG` no arquivo (0x19c), seguidos da miniatura 248×141 BGR (0x200). O resto (variáveis, histórico) é comprimido e não é lido. O port recria o slot rodando o script rápido do começo até aquela mensagem (`main.js loadJump`). O progresso geral do jogo fica no `Witch.gdb`, que é criptografado. Por isso o "100%" marca todas as linhas como lidas e liga todas as flags globais que os scripts levantam (`WKST Gnnn eq 1`).

No jogo, o botão fica em **Extra → Save 100%** (só preenche slots vazios). Também dá pela URL `?save100`.

## Rodar localmente

```powershell
python web/server.py 8765
```

Abrir `http://localhost:8765`. Para testar uma cena: `?script=1_2&pc=360` (avança rápido até o comando 360).

## Builds

- **Windows**: em `web-dev/desktop`, rodar `npx electron-builder --win zip --x64`, que gera `out/Mahoyo-win-x64.zip`.
- **Android**: `python web-dev/android/build_apk.py`, que gera `web-dev/android/out/mahoyo.apk`.

## Estado das frentes (2026-11-28)

Todas as 8 frentes em `docs/frentes/` foram concluídas e integradas na branch `mahoyo`:
- **Testes Node:** `node --test web-dev/tests/*.test.mjs web-dev/tests/mahoyo/*.test.mjs` → **217 ok, 0 falhas, 12 pulados**.
- **Teste Python (pacotes de som):** `python -B web-dev/tests/mahoyo/test_build_packs.py` → **OK**.
- **Smoketest (Edge headless, EN e PT):** 250 scripts, 300.682 instruções, 25 escolhas, **0 erros, 0 avisos, 0 loops, 0 opcodes desconhecidos**.

## Itens opcionais / a conferir no original

- Conferências visuais finas (tempos exatos de animação do título, posição pixel a pixel das telas de UI, comportamento do seletor múltiplo de saves no aparelho Android) listadas nas seções "Conferir no original" de cada frente em `docs/frentes/`.
- Hospedagem online e atualização automática dos apps (decisão do Thiago).
