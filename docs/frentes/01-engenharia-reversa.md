# Frente 01: engenharia reversa do motor (main.nso)

Branch: `frente/01-engenharia-reversa` · Porta de teste: 8701

## Objetivo
Tirar do código do motor (`main.nso` do Switch 1.0.2, em `D:\Tradução\MahoyoREbuild\web-dev\.cache\switch\main.nso`)
as respostas que antes eram palpite no port, gerando tabelas reproduzíveis em JSON e implementando na VM o que não
depende das telas de outras frentes.

## Ferramentas e tabelas geradas (`web-dev/tools/mahoyo/re/`)
- `nso.py` — carrega o `main.nso` em memória base `0`, aplica relocações `R_AARCH64_RELATIVE` (`.rela.dyn`) e expõe
  leitura de ponteiros/strings e desmontagem ARM64 via Capstone.
- `extract.py` — script reproduzível (`python web-dev/tools/mahoyo/re/extract.py`) que extrai diretamente do `main.nso`:
  - `xcommands.json` — os 37 comandos da lista `QUIET` + funções `S12f`, `S130`, `S131`, com endereços, ocorrências nos
    250 scripts brutos (`web/assets/scripts/raw/*.json`), comando 4-letras equivalente no Switch e efeito.
  - `cg_table.json` — 420 entradas do CGmode (21 páginas × 20; 401 não vazias, 1.314 imagens).
  - `music_table.json` — 56 faixas do Soundmode (`0x25f318..0x25f858`) + músicas do título (`0x6b2b0`).
  - `layout.json` — tabelas de layout de widgets 48 bytes (Título, Archive, abas CG/Sound, grade 5×4 CG), tabela de
    troca de sprites pós-final do título, condição de 11 `RDST` (`0x6b1d0`), estrutura do System Save (`0x8f910`) e lista
    dos 73 capítulos de `archive.json`.

## Achados no `main.nso`

### 1. Despachante de comandos de script
No executável do Switch, o motor HuneX interpreta comandos de 4 letras em ASCII (`_XXXX(...)`) em dois despachantes:
- **Principal (`0x57530`, 104 comandos)**: tabela de salto por primeira letra `'A'..'Z'` em `0x2612ea` (base `0x57598`),
  comparando os 3 bytes seguintes empacotados em `w22`.
- **Auxiliar / preload (`0x4ff1c`, 28 comandos)**: tabela `'E'..'Z'` em `0x261296` (base `0x4ff1c`) para pré-carga e
  varredura (`PLD_`, `PLDB`, `PLDS`, `EVT0`, `EVT1`, `STBG`, `STEV`, `WKST`, `WKAD`, `FCAL`, `FRET`, `FANX`, `SSLA`, `STCN`).

#### Comandos `QUIET` + `CHPT`, `RDST`, `SELC`, `STCM`
Resumo dos principais (lista completa de 37 comandos com contagens e arquivos em `xcommands.json`):

| Comando | Opcode | Switch (`main.nso`) | Endereço | O que faz |
|---|---|---|---|---|
| `RDST` | `0x128` | `RDST` | `0x57b30 -> 0x6ecd0` | Marca cena `id` (`0..255`) como lida no bitmap de 256 bits do System Save (`*0x6313d8 + 0x104 + (id>>4)*2`, bit `id&15`). Leitura em `0x6ed50`. **Implementado em `vm.js`.** |
| `CHPT` | `0x10e` | `ATSV`/`CHPT` | `0x583c8` | Marca fronteira de capítulo (args `1`, `2` ou `8`; 182 usos). **Implementado em `vm.js`.** |
| `X138` | `0x138` | `ATSV` | `0x583c8` | Marca conclusão de capítulo/rota e aciona auto-save (`1..14` capítulos principais, `18..24` extras `nz1..nz6`/`sp1`, `25`=`1dot5`, `26`=`8dot5`; 35 usos). **Implementado em `vm.js`.** |
| `X13c` | `0x13c` | `TTCT` | `0x57c6c -> 0x73e50` | Tea Time (`1..13` em `teatime1..c`). Limpa skip/auto (`*0x631450`, `*0x631488`), escolhe modo 1 ou 2 pela máscara `0x1c34`, e grava bit `1<<n` em `*0x6313d8 + 0x34` para `n ∈ {1, 8, 9}` (máscara `0x302`). **Implementado em `vm.js`.** |
| `X228` | `0x228` | `STCG` | `0x5a718 -> 0x45010` | Libera explicitamente uma CG no bitmap de imagens vistas (`*0x631680`) sem desenhá-la (`img0242`, `img1333`, `img0299`). **Implementado em `vm.js`.** |
| `X120` / `X121` | `0x120`/`0x121` | `XSOF` / `XRSM` | `0x588c8` / `0x588a0` | Trava skip/auto durante créditos (`d_8`, `staffroll`, `wik_fin`) e restaura entrada normal ao final. **Implementado em `vm.js`.** |
| `X122` | `0x122` | `XSKR` | `0x57ddc` | Configura pulo dos créditos (`rdst_id`, `alvo`); `(-1, -1)` desativa. Armazena `rdst_id` em `*0x631840`. |
| `X154` | `0x154` | `WNTY` | `0x57d90 -> 0x1abc0` | Tipo de janela de texto (`0` = especial/teatime, `1` = ADV padrão; grava `[0x647478]` e `[estado+0x63e]`). **Implementado em `vm.js`.** |
| `X118` | `0x118` | `KWRS` | `0x57a74` | Zera contador de estado de palavras-chave do modo WIK (`*0x6317d0 = 0`; 8 usos em `wik_*`). |
| `X112` / `X14b` | `0x112`/`0x14b` | `VCWT` / `VCLR` | `0x583b8` / `0x589f4` | Espera voz atual terminar / limpa estado pendente de voz. |
| `SELC` / `X164` | `0x161`/`0x164` | `SELD` / `SEWI` | `0x5f320` / `0x5f398` | Configuração de layout da janela de escolhas antes de `SELS` (`X164` em `wik_select_v`/`y`). |
| `STCM` | `0x244` | `STCL` | `0x5a780 -> 0x42760` | Movimento de câmera/recorte de camada (3 usos em `8dot5`/`nz4`, pareado com `STGS`). |
| `X220`..`X223` | `0x220`..`0x223` | `SPRC`/`SPRD`/`SPFC` | `0x5a984`/`0x5a9d0`/`0x5ad50` | Cache/composição de camadas pré-renderizadas com blur/efeito e liberação do cache. |
| `X258`/`X259`/`X25b` | `0x258`/`0x259`/`0x25b` | `SHAF`/`SOXY`/`STTR` | `0x5a858`/`0x5acfc`/`0x5aeec` | Shader/afterimage de camada, deslocamento/paralaxe (7 args) e rampa de transição (4 args). |
| `X274`/`X279`/`X27a` | `0x274`/`0x279`/`0x27a` | `SHAK`/`SPMA`/`SGMA` | `0x585f0`/`0x59fb8`/`0x5a844` | Parar tremor (`nz3`), pré-carregar faixa de movimento antes de `STMA` e sincronização global (`wik_z_3`). |
| `X300`/`X340`/`X341` | `0x300`/`0x340`/`0x341` | `STSS`/`SHAK`/`CHJC` | `0x5a970`/`0x585f0`/`0x58a14` | Sincronização de efeito (`5b_14`/`15`), impacto/tremor sincronizado com `SEPL`, reset de entrada de capítulo antes de `CHPT`. |
| `X380`/`X381` | `0x380`/`0x381` | `FLOP`/`FLSP`/`FCSP` | `0x5934c`/`0x58758`/`0x5931c` | Emissor de partículas em tela cheia (pétalas/neve; `0x65c30`). |
| `X390`..`X392` | `0x390`..`0x392` | `FLNT`/`FCLN`/`FCCL` | `0x57ffc`/`0x58620`/`0x59334` | Efeito visual especial de `wik_g_a` (iniciar, avançar com 5/10, limpar). |
| `X3a0`/`X3a1` | `0x3a0`/`0x3a1` | `TOMP`/`TOMW` | `0x581c0` / `0x5ee40` | Overlay/minigame visual especial em `wik_q_a`. |
| `X111`/`X158` | `0x111`/`0x158` | `WTTM`/`ATST` | `0x58570` / `0x576bc` | Espera estendida (`nz6`: 60s/5s) e guarda de estado/auto-save no topo de scripts especiais (`archive`, `start_script`, `teatime*`). |

### 2. Funções do motor `S12f`, `S130`, `S131`
- **`S12f`** (`IFLA`, `0x5789c -> 0x10010`): usada 1 vez em `wik_fin.json` para escolher entre os créditos `img7020`/`img7021` (`0`) e `img7120`/`img7121` (`!= 0`). No `main.nso`, `0x10010` lê `[config + 0x24]` (`0`=JP, `1`=EN, `2`=ZH-S, `3`=ZH-T) com fallback no idioma do sistema Switch (`0xd2424`, tabela `0x25cea6`).
- **`S130`** (`IFSC`, `0x58e18 -> 0x295a0`): usada 6 vezes no topo de `c_5`, `c_7`, `c_8`, `c_9` guardando `SEPL` de som ambiente. No `main.nso`, `0x295a0` é literalmente `mov w0, wzr; ret` (retorna `0` no fluxo normal; `1` serve para restaurar loops de ambiente ao saltar direto via Archive).
- **`S131`** (`IFP4`, `0x58ce0`): usada 39 vezes em 24 scripts (`1_1`, `1_3`, `4_1`, `4_2`, etc.) para ajustar valores visuais entre a versão Switch (`0`) e PS4 (`1`) — ex.: em `1_1.json`, `img1936` usa `alpha=192, zoom=140` para `0` e `alpha=200, zoom=160` para `1`.

### 3. Tabelas de layout das telas (`layout.json`)
Encontradas no segmento `.data` como arrays de structs de **48 bytes (`0x30`)** (`u32 id, u32 type, u32 flags, u32 pad, u16 w, u16 h, f32 x, f32 y, f32 scale, u64 desc_ptr, u64 pad`), mais a tabela de hit-rects em `0x3cc3e8` (GOT `0x6315d8`, lida por `0x28040..0x28dfc`):
- **Título (12 botões)**: `0x459500..0x459740` (tipo `10`).
- **Archive (27 widgets)**: `0x2e9238..0x2e9748` (tipo `24`), logo antes da tabela de peças `archive_parts.nxz` em `0x2e9a38`.
- **Abas CGmode / Soundmode (29 widgets)**: `0x3b2440..0x3b29b0` (tipo `21`).
- **Grade CGmode 5×4 (20 miniaturas)**: `0x3cbff8..0x3cc3b8` (tipo `20`, IDs `245..264`, `w=120, h=90` em espaço base 640×360, passo `dx=136, dy=87.5`, equivalente a `360×270` em 1920×1080).

### 4. Tabelas dos Extras
- **CGmode (`cg_table.json`)**:
  - Array de 420 ponteiros em `0x3b1720..0x3b2440` (21 páginas × 20 slots; sentinela vazia `0x3ca200`; **401 slots não vazios**).
  - Cada ponteiro aponta para uma lista terminada em `0` de registros de 56 bytes (`0x38`) em `0x3b2ad8..0x3ca1c8` (`char* mzp`, `u32 w`, `u32 h`, `f32 sx`, `f32 sy`, ..., `u8 unlocked` em `+0x34`), totalizando **1.314 imagens**.
  - **Condição de liberação (`0x57480`)**: resolve o ID base da imagem via `0x45010` e testa o bit `(id & 7)` em `(*0x631680)[id >> 3]` (máximo `0xc7f` = 3.199). Esse bitmap é preenchido automaticamente ao exibir imagens (`0x3e1d4`, `0x3e358`) e explicitamente por `STCG` (`0x5a718` / `X228`).
- **Soundmode (`music_table.json`)**:
  - Tabela em `.rodata` `0x25f318..0x25f858`, **56 faixas** (`0x38` em `0x27ff0`), registros de 24 bytes (`<6i`): `(bgm_id, page, row, duration_sec, duration_sec, composer_id)`.
  - Páginas `0` (21 faixas), `1` (21 faixas) e `2` (14 faixas); `composer_id ∈ {1, 2, 3, 4}`.
  - **Condição de liberação**: `MPLY` e a tela de título (`0x6c3ec`) chamam `0x45ac0(bgm_id)`, que liga o bit `((bgm_id + 0xc80) & 7)` no mesmo bitmap `*0x631680` (verificado em `0x574f0`).
- **Archive (`layout.json` → `archive_chapters`)**:
  - Extraído de `archive.json`: **73 capítulos** (`WKST 0 26 eq 1..73`) despachados por `$var(1, 8)` (`200..336` e `1058` para `wik_titlein`).

### 5. Tela de título: música e condição pós-final
- **Condição pós-final (`0x6b1d0`)**: exige **todos os 11 IDs de `RDST`** marcados como lidos (`0x6ed50`):
  `65` (`7_ex`), `72` (`8_ex`), `73` (`8dot5`), `128` (`d_9`), `129..134` (`nz1..nz6`) e `206` (`wik_fin`).
- **Música do título (`0x6b2b0`, chamada em `0x6c3d4` e `0x6d4b8`)**:
  - Antes do 100% (`0x6b1d0() == 0`): **BGM `65` (`0x41`)**.
  - Depois do 100% (`0x6b1d0() == 1`): **BGM `42` (`0x2a`)**.
- **Troca visual pós-final (`0x6b280` e `0x6b3b0`)**:
  - Seleciona a tabela de peças em `0x4593f8` (padrão: índices `0, 2, 3, 5, 7..12`) vs `0x4592f0` (pós-final: índices `1, 2, 4, 6, 7..12`), trocando `0→1` (`title_bg1`→`title_bg2`), `3→4` (`title_titlelogo`→`title_titlelogo_b`) e `5→6` (`titlecursor_a`→`titlecursor_b`).

### 6. "System save" (`0x8f910` e `0x2f37c`)
- O arquivo de sistema (`*0x631670`) tem **`0x1758` bytes** (5.976 bytes):
  - `+0x004` (`0x140` bytes): configurações (`*0x631358`, incluindo idioma em `+0x24`).
  - `+0x144` (`0x294` bytes): variáveis globais e flags (`*0x6313d8`, 330 `u16`): `+0x12` índice atual de Tea Time/capítulo, `+0x34` máscara de desbloqueio do Tea Time (bits `1, 8, 9`), `+0x104..0x123` bitmap `RDST` de 256 bits.
  - Ao mesclar/gravar (`0x2f37c`), faz OR das 31 palavras persistentes listadas em `0x458300` (`11..24, 26, 130..145`) e do bitmap de CG/BGM `*0x631680` (`0x2f478`).
- A opção **"System save"** do menu do sistema simplesmente força a gravação imediata desse buffer global de sistema (configurações + progresso de leitura/CGs/músicas/desbloqueios) sem criar/sobrescrever um slot de marcador de história.

## Alterações em `web/app/js/mahoyo/vm.js` e testes
- Exportados `POST_CLEAR_RDST`, `TITLE_BGM` e `isPostClear(rdstSet)` em `web/app/js/mahoyo/vm.js`.
- Implementados de forma não invasiva (sem acoplamento de UI, via `Set`s internos + callback opcional `onUnlock`): `CHPT`, `RDST`, `X138`, `X13c`, `X228`, `X120`, `X121`, `X154` e `engineValue` (`S12f`, `S130`, `S131`).
- Adicionados testes unitários em `web-dev/tests/mahoyo-re.test.mjs` (`node --check` + `node --test`: 3/3 passando).

## Estado
- **CONCLUÍDA** (2026-11-28).
  - Worktree: `D:\Tradução\MahoyoREbuild\.claude\worktrees\agent-a1cd5f80d5500ca1f` · Branch: `frente/01-engenharia-reversa`.
  - Entregas prontas e verificadas: `web-dev/tools/mahoyo/re/{nso.py,extract.py,cg_table.json,music_table.json,layout.json,xcommands.json}`, `web/app/js/mahoyo/vm.js`, `web-dev/tests/mahoyo-re.test.mjs` e este documento.

## Conferir no original
- Confirmar no jogo original (PC ou Switch no Ryujinx) o mapeamento visual dos 4 valores de `composer_id` (`1..4`) exibidos no Soundmode (`sound_parts.nxz`) para garantir os nomes exatos dos compositores na Frente 02.
- Confirmar se `bgm_id = 65` do `main.nso` corresponde exatamente à faixa `x_m64` (key `64` em `web/assets/bgm.json`, duração 113s) na tela de título antes do final.
- Confirmar visualmente os efeitos de tela cheia `X380`/`X381` (pétalas/neve), `X390`..`X392` (`wik_g_a`) e `X3a0`/`X3a1` (`wik_q_a`) caso alguma frente futura decida renderizá-los no WebGL.
- Confirmar se `S12f` no PC Steam também segue o idioma (como `IFLA` no Switch) ou se é sempre `0` no PC.
