# Documento de Especificação Técnica e Arquitetura — KiForge DMZ Studio

Este documento é a fonte única de verdade (Single Source of Truth) e define o funcionamento interno do ecossistema de mods **Dragon Mine Z (Minecraft Forge 1.20.1)**, o diagnóstico das falhas de implementação anteriores observadas nos testes em vídeo e nos arquivos do modpack (`Dragon Mine Z Definitive Edition`), e as regras exatas de engenharia para a construção definitiva da IDE **KiForge DMZ Studio**. Nenhuma regra descrita aqui pode ser ignorada ou simplificada.

---

## 0. Etapa Obrigatória de Inspeção Antes de Codificar (`_referencia_dmz/`)

Antes de alterar qualquer linha da interface, do motor 3D ou do cálculo de status, você DEVE usar scripts Python via terminal para inspecionar os arquivos reais fornecidos na pasta `_referencia_dmz/` (ou na instância do modpack):
1. **Inspeção dos `.jar` dos Mods Principais:**
   - Abra via `zipfile` os arquivos `dragonminez-*.jar`, `dmzultra-*.jar`, `dmzsparking-*.jar`, `dmzrevamp-*.jar` e `dmzlayers-*.jar`.
   - Liste todos os caminhos reais de geometrias `.geo.json` (`assets/*/geo/**`) e texturas `.png` (`assets/*/textures/**`) para mapear os nomes exatos dos cabelos, corpos de raças, skins, olhos, marcas e das 3 auras (`dragonminez`, `dmzultra`, `dmzsparking`).
2. **Inspeção da Matemática Real do Jogo (Classes Java + `combat.json` + `stats.json`):**
   - Inspecione as classes compiladas dos `.jar` (usando `javap -c -p` ou leitura de bytecode/constantes via Python) juntamente com `config/dragonminez/combat.json` e `config/dragonminez/races/<raça>/stats.json` para extrair a **fórmula matemática exata do dreno por Tick (20 ticks = 1 segundo)** e do cálculo de `HP`, `KI` e `STM`. Não chute fórmulas: copie a lógica real do mod.

---

## 1. Visão Geral e Filosofia do Projeto

O **KiForge DMZ Studio** é uma IDE visual standalone para jogadores e criadores de modpacks modificarem, criarem, balancearem, visualizarem em 3D e compartilharem transformações do universo Dragon Mine Z.

### Regra de Ouro do Fluxo de Entrada (Zero dependência de `.json` avulso)
- O usuário **não** deve precisar selecionar um arquivo `.json` de catálogo externo para usar o programa.
- O fluxo de entrada consiste exclusivamente em **selecionar a Pasta do Modpack** (seja a pasta raiz da instância, como `Dragon Mine Z Definitive Edition`, seja a subpasta `config` ou `config/dragonminez`).
- A partir da pasta do modpack selecionada, o programa resolve automaticamente os caminhos de `config/` e `mods/`, lê todas as raças, árvores de transformação (`Form Lines`), atributos base (`stats.json`), configurações visuais (`character.json`), parâmetros de combate (`combat.json`, `.toml`) e assets 3D/texturas dos mods principais.
- **Proibição de Caminhos Fixos (Hardcoded):** Nenhum caminho contendo nomes de usuário locais (como `C:\Users\Franklin\...`) pode existir no código-fonte (`.py`, `.js`, `.html`) ou vir pré-preenchido nos campos da interface. O programa não deve auto-carregar pastas chumbadas no boot. A detecção de instâncias no computador (`/api/detect-paths`) deve usar variáveis universais de ambiente (`Path.home()`, `%APPDATA%`, pastas padrões do CurseForge, PrismLauncher, Modrinth e ATLauncher), sem nunca travar em `"Procurando..."`, salvando a escolha do usuário apenas em um arquivo local de preferências (`kiforge_settings.json`, ignorado pelo Git).

---

## 2. Ecossistema de Mods e o Seletor de Mods Principal

### 2.1. Por que o filtro anterior de Mods falhou
Na versão anterior, o scanner da pasta `mods/` filtrou arquivos procurando substrings genéricas como `"dragon"` no nome do arquivo. Isso fez a IDE listar mods sem nenhuma relação com Dragon Ball — como `Create: Dragon Lib` (`create_dragon_lib`), `Dragon Seeker` (`dragonseeker`, do mod Ice and Fire), `SuperMartijn642's Config Lib` e `Voidscape` — além de quebrar caso algum mod do DMZ mudasse de versão no nome do `.jar`.

### 2.2. Lista Oficial de Mods do Ecossistema DMZ (Detecção Independente de Versão)
O programa deve identificar os mods abrindo cada `.jar` da pasta `mods/` via `zipfile`, lendo o arquivo interno `META-INF/mods.toml` e extraindo o campo **`modId`** (e a `version` atual dinamicamente), sem jamais depender do número de versão escrito no nome do arquivo `.jar`:

**Grupo A — Os 6 Mods Principais (Núcleo de Transformações, Raças, Cabelos, Corpo, Skins e Auras):**
1. **`dragonminez`** (`dragonminez-*.jar`, ex: `dragonminez-2.2.1.jar`) — Mod Base / Core do Dragon Mine Z. Contém o sistema base de status, as 6 raças originais, modelos base de corpo/cabelo, texturas das raças base e a aura padrão.
2. **`dmzultra`** (`dmzultra-*.jar`, ex: `dmzultra-0.5.6.jar`) — Expansão Principal. Adiciona dezenas de raças (`angel`, `demon`, `glind`, `heeter`, `makaijin`, `seiunjin`, `sekhari`, `sphinxian`, `taimujin`, `soulreaper`, `fullbringer`, `bleach_hollow`, `bleach_quincy`, `cerealian`, `half_saiyan`, `android`), sub-raças (`config/dmzultra/subraces/`), genomas de Bio-Android (`genome*.json`), caminhos divinos (`kaipath_kai.json`, `kaipath_hakaishin.json`), sistema de trava/hash (`.dmzultra_hash`, `.dmzultra_free`, `.dmzultra_rev`, `.dmzultra_mutant`) e auras/modelos próprios.
3. **`dmzsparking`** (`dmzsparking-*.jar`, ex: `dmzsparking-1.5.0.9.1.jar`) — Addon Visual e de Gameplay. Contém o sistema avançado de auras (`config/dmzsparking/aura-client.toml`), voo, eventos e modelos/texturas extras.
4. **`dmzrevamp`** (`dmzrevamp-*.jar`, ex: `dmzrevamp-2.2.4.jar`) — Addon de Combate e Rebalanceamento. Gerencia curvas de crescimento (`DynamicGrowthCurve.json`), mitigação de formas (`formMitigation.json`), BP customizado (`custom_BP.json`) e habilidades raciais (`config/dmzrevamp/racials/`).
5. **`dmzlayers`** / **`dmz_layers`** (`dmzlayers-*.jar`, ex: `dmzlayers-2.2.1.jar`) — Mod de Camadas Visuais. Responsável por modelos customizados de cabelos, roupas, caudas, marcas e camadas extras de personagem (`config/dmz_layers/`).
6. **`dmzpassivesplus`** / **`dmz_passives_plus`** (`dmz_passives_plus-*.jar`, ex: `dmz_passives_plus-1.5.1.jar`) — Addon de Passivas e Bônus de Formas (`config/DMZPassives+/dmzpassivesplus-common.toml`).

**Grupo B — Mods Complementares do Ecossistema DMZ:**
7. **`apothicdmz`** (`apothicdmz-*.jar`, ex: `apothicdmz-1.0.3.jar`) — Integração Apotheosis + DMZ.
8. **`dmz_spellbooks`** (`dmz_spellbooks-*.jar`, ex: `dmz_spellbooks-1.0.5.jar`) — Integração Iron's Spellbooks + DMZ.
*(Sub-addons utilitários legítimos como `dmzautotrainer`, `dmzkidrops` e `dmzlivingworld` só devem ser listados na categoria de utilitários se declararem dependência direta de `dragonminez` no `META-INF/mods.toml`).*

### 2.3. Função Real do Seletor de Mods na IDE
O **Gerenciador/Seletor de Mods** na barra superior tem uma função prática direta na edição visual:
- Ele mostra quais dos mods principais acima estão presentes no modpack e permite **Ativar / Desativar** a visualização de cada um na IDE.
- Se o usuário desmarcar um mod no seletor (por exemplo, desativar `dmzlayers` ou `dmzsparking`), os cabelos, skins, modelos de corpo ou estilos de aura que dependem daquele mod específico **são ocultados dos seletores visuais da IDE**, evitando que o usuário configure um asset de um mod que ele não pretende usar no jogo.

---

## 3. Extração Inteligente e Cache Local de Assets (`dmz_bundled_cache`)

### 3.1. O Erro da "Nave Espacial na Cabeça do Boneco"
Na versão anterior, ao abrir o seletor `Modelo de Cabelo (hairType)` e `Modelo do Corpo (modelType)`, apareceram itens como:
- `Space Pod [dragonminez:space_pod]` (Nave Espacial)
- `Namek Wood Slab [dragonminez:namek_wood_slab]` (Laje de madeira de Namekusei)
- `Kikono Armor Station [dragonminez:kikono_armor_station]` (Bloco de bancada)
- `Capsule [dragonminez:capsule]` e `Clank! [dmzsparking:clank]`

**Causa do erro:** O script Python varreu todos os arquivos `.json` e `.geo.json` dentro dos `.jar` sem distinguir **modelos de personagem** de **blocos de construção, itens de inventário e veículos/entidades de mundo**. Isso é estritamente proibido.

### 3.2. Arquitetura de Cache Local Persistente no Programa
Para que o KiForge DMZ Studio **não precise abrir e extrair arquivos `.jar` de centenas de megabytes toda vez que iniciar** (`dmzultra` tem ~170 MB, `dmzsparking` tem ~88 MB e `dragonminez` tem ~76 MB):
1. O programa deve possuir uma pasta interna chamada **`assets/dmz_bundled_cache/`**.
2. Já deixe pré-extraídos nessa pasta todos os assets de personagem dos mods de referência (e atualize automaticamente caso o usuário carregue um modpack com novos assets ou versão diferente dos `.jar`), gerando um índice estruturado `asset_manifest.json`.
3. Nas aberturas do programa, o renderizador 3D puxa **instantaneamente** os cabelos, skins, corpos, marcas e auras direto da pasta local `assets/dmz_bundled_cache/` do programa!

### 3.3. Regra Estrita de Filtragem de Assets (Whitelist vs. Blacklist)
O extrator de assets dos `.jar` (`dragonminez`, `dmzultra`, `dmzsparking`, `dmzlayers`) deve aplicar um filtro rigoroso:
- **BLOQUEAR TOTALMENTE (Blacklist):**
  - Qualquer arquivo dentro de `assets/*/models/block/`, `assets/*/models/item/`, `assets/*/textures/block/`, `assets/*/textures/item/`, `assets/*/textures/gui/`, `assets/*/textures/particle/`.
  - Entidades de mundo, veículos, projéteis e móveis: `space_pod`, `nave`, `pod`, `station`, `slab`, `stairs`, `door`, `trapdoor`, `fence`, `chest`, `block`, `brick`, `ore`, `wood`, `log`, `leaves`, `capsule`, `dragon_ball`, `shenron`, `porunga`, `ki_blast`, `ki_wave`, `ki_disc`, `cloud`, `kintoun`, `clank`, `punch_machine`.
- **EXTRAIR E CATALOGAR EM 4 CATEGORIAS SEPARADAS (Whitelist):**
  1. **Modelos e Presets de Cabelo (`hairs`):**
     - Geometrias `.geo.json` de cabelos reais dos personagens/transformações (`hair*`, `ssj*`, `ssj2*`, `ssj3*`, `ssj4*`, `beast*`, `ui*`, `ue*`, `raditz*`, `broly*`) e definições de camadas de cabelo do `dmzlayers` (`config/dmz_layers/` e `assets/dmzlayers/`).
     - Mapear cada visual 3D ao **ID exato que o JSON da transformação usa no campo `hairType`** (ex: `""` para manter o cabelo do jogador, `"base"`, `"raditz"`, `"ssj"`, `"ssj2"`, `"ssj3"`, `"ssj4"`, `"oozaru"`, `"beast"`, ou IDs customizados suportados pelo `dmzultra`/`dmzlayers`).
  2. **Modelos de Corpo das Raças e Formas (`bodies`):**
     - Geometrias `.geo.json` de anatomia do jogador/raça: corpo humanoide padrão, masculino/feminino, musculoso (`buffed` / `grade3`), esguio (`slim` / `god`), `oozaru`, `golden_oozaru`, `giant` (Namekian), `cell_max`, `bioandroid` (Imperfect / Semi-Perfect / Perfect), `frostdemon` (1ª, 2ª, 3ª, Final, Fifth Form), `majin` (Fat, Super, Kid).
  3. **Skins, Rostos, Olhos e Marcas das Raças (`skins` & `overlays`):**
     - Texturas `.png` reais das raças localizadas em `textures/entity/races/`, `textures/entity/player/`, `textures/entity/character/` e `dmzlayers` para todas as 22+ raças do modpack.
     - Camadas de sobreposição (`Majin Mark`, cauda de Saiyajin `saiyan_tail`, chifres de Frost Demon/Makaijin, auréola de Anjo `halo`, máscara Hollow/Visored `visoredmask`).
  4. **As 3 Auras Reais dos Mods (`auras`):**
     - O boneco 3D **não** deve usar uma aura inventada de geometria genérica.
     - O extrator deve copiar os modelos `.geo.json` e as texturas `.png` animadas de aura dos 3 mods:
       - **Aura Padrão (`dragonminez`):** textura e malha de aura base do Dragon Mine Z.
       - **Aura DMZ Ultra (`dmzultra`):** texturas/modelos de aura do `dmzultra` + parâmetros de `config/dmzultra-client.toml` e `config/dmzultra-forms.json`.
       - **Aura DMZ Sparking (`dmzsparking`):** texturas/modelos de aura do `dmzsparking` + parâmetros de `config/dmzsparking/aura-client.toml` (camadas de fogo de Ki, faíscas elétricas `lightning` e manto de Ki).
     - Na IDE, o shader/material do Three.js deve aplicar o `cor_aura` (`auraColor` em Hex do JSON da transformação) multiplicando a cor sobre a textura real da aura extraída do mod!

---

## 4. Funcionamento Real dos Dados do Modpack (`config/dragonminez` e `dmzultra`)

Para que o programa nunca corrompa o modpack e saiba exatamente o que modificar, ele deve compreender a estrutura de arquivos que está dentro de `config/` do modpack:

### 4.1. Onde ficam as Transformações e Raças
1. **Raças (`config/dragonminez/races/<id_raca>/`):**
   - No modpack existem 22+ raças (`android`, `angel`, `bioandroid`, `bleach_hollow`, `bleach_quincy`, `cerealian`, `demon`, `frostdemon`, `fullbringer`, `glind`, `half_saiyan`, `heeter`, `human`, `majin`, `makaijin`, `namekian`, `saiyan`, `seiunjin`, `sekhari`, `soulreaper`, `sphinxian`, `taimujin`, `shadowdragon`, etc.).
   - Cada pasta de raça contém:
     - **`character.json`:** Define o tipo de corpo padrão da raça, escala base, tipo de cabelo padrão (`defaultHairType`), cores iniciais, se possui cauda/chifres e a ordem/vínculo das habilidades da raça.
     - **`stats.json`:** Define os status base iniciais da raça e os fatores de conversão de atributos por classe (`warrior`, `spiritualist`, `martialartist`, etc.) para Vida (`HP`), Energia (`KI`) e Estamina (`STM`).
     - **`forms/<grupo>.json`:** Cada arquivo `.json` dentro da subpasta `forms/` da raça é uma **Aba Principal (`Form Line`)** que aparece na coluna esquerda do menu `POWERS -> FORMS` dentro do jogo (ex: `oozaru.json`, `supersaiyan.json`, `ssgrades.json`, `legendaryforms.json`, `godforms.json`, `godritual.json`, `falseform.json`, `corruptedforms.json`, `evildivineforms.json`, `beastforms.json`, `ultraforms.json`).
2. **Transformações Globais (`config/dragonminez/forms/<global>.json`):**
   - Formas que não pertencem a apenas uma raça ficam em `config/dragonminez/forms/`:
     - `kaioken.json`, `ultimate.json`, `ultrainstinct.json`, `ultraego.json`, `beast.json`, `godki.json`, `kaipath_kai.json`, `kaipath_hakaishin.json`, `visoredmask.json`, `friezabiodata.json`, `piccolobiodata.json`, `frostgodforms.json`.

### 4.2. Arquivos de Controle do `dmzultra` (Muito Importante!)
Ao inspecionar a pasta `config/dragonminez/races/<raça>/forms/` e `config/dmzultra/` do modpack, o mod **`dmzultra`** cria arquivos ocultos/auxiliares ao lado dos `.json`:
- Arquivos de hash e marcadores:
  - `<arquivo>.json.dmzultra_hash` (ex: `angelforms.json.dmzultra_hash`, `character.json.dmzultra_hash`)
  - `<arquivo>.dmzultra_free` (ex: `godforms.dmzultra_free`)
  - `<arquivo>.dmzultra_rev` (ex: `severedforms.dmzultra_rev`, `corruptedforms.dmzultra_rev`)
  - `<arquivo>.dmzultra_mutant` (ex: `legendaryforms.dmzultra_mutant`)
  - `character.json.dmzultra_defaultHairType`, `.dmzultra_gender`, `.dmzultra_beast_look4`, `.dmzultra_canonsh_look2`, `.dmzultra_canonsh_model`
- Pastas e arquivos de recuperação interna do `dmzultra`:
  - `oldBackup/`, `.kaipath-recovery/`, `*.pre-metadata-recovery-backup`, `*.pre-race-visual-backup`, `*.pre-race-rose-backup`.
  - E a pasta `config/dmzultra/backups/` (ex: `dragonminez_20261112-125708_before-0.5.6/`).

**Como o KiForge DMZ Studio deve tratar esses arquivos do `dmzultra`:**
1. **Na Leitura:** Ignorar todos os arquivos com extensões `.dmzultra_*`, `.pre-*-backup` e as pastas `oldBackup/`, `.kaipath-recovery/` e `config/dmzultra/backups/` para que não apareçam duplicados na árvore de transformações da IDE.
2. **Na Gravação (Quando o usuário salvar modificações no Modpack):**
   - O `dmzultra` usa os arquivos `.dmzultra_hash` (SHA-256 / hash do conteúdo) para saber se um arquivo de transformação foi gerado por uma versão antiga do mod e se deve sobrescrevê-lo no próximo boot do Minecraft!
   - Quando o usuário editar uma transformação no KiForge Studio e clicar em **Salvar no Modpack**, o backend Python deve atualizar o `.json` em `config/dragonminez/...` (e se existir espelho ativo em `config/dmzultra-forms.json`) **e recalcular/atualizar o arquivo `.dmzultra_hash` correspondente** (ou manter a flag de customização), garantindo que o `dmzultra` **não resete** as edições do jogador quando o Minecraft abrir!
   - **Preservação 100% de Chaves Desconhecidas (Round-Trip Serialization):** Qualquer chave extra presente no `.json` original da forma que não tenha um campo visual na interface deve ser mantida intacta no dicionário original ao salvar.

---

## 5. Matemática Real dos 9 Multiplicadores, 6 Atributos do Jogo e Simulador de Dreno por Tick

### 5.1. Os 6 Atributos do Personagem vs. Os 3 Parâmetros Internos (Em Amarelo)
Dentro do jogo (menu `ATTRIBUTES`), o jogador distribui seus pontos de TP em **6 Atributos Principais**:
1. **`STR`** — Força Física (`forca_str` / `strMultiplier`) — Aumenta o dano corpo a corpo (Melee).
2. **`SPD`** — Velocidade (`velocidade_spd` / `speedMultiplier`) — Aumenta a velocidade de movimento e voo.
3. **`RES` (`DEF`)** — Resistência / Defesa (`defesa_def` / `defMultiplier`) — Aumenta a defesa física/Ki e contribui para a Estamina.
4. **`VIT`** — Vitalidade (`vitalidade_vit` / `vitMultiplier`) — Determina a **Vida Máxima (`HP`)** do personagem.
5. **`PWR`** — Poder de Ki (`poder_ki_pwr` / `pwrMultiplier`) — Aumenta o dano de ataques e técnicas de Ki.
6. **`ENE`** — Energia (`energia_ene` / `eneMultiplier`) — Determina o **Ki Máximo (`KI`)** do personagem.

Já nos arquivos `.json` de transformação, existem **mais 3 multiplicadores internos de combate** (totalizando 9) que **não aparecem** na lista dos 6 atributos base do menu `ATTRIBUTES` do personagem, e por isso devem ficar separados e destacados em **Amarelo** na aba de edição:
7. **`SKP` (Golpe Especial / Strike Power — `golpe_skp`)** — Multiplicador de dano de habilidades físicas especiais (*Strike Skills*) — **DESTACADO EM AMARELO**.
8. **`STM` (Multiplicador de Estamina — `estamina_stm`)** — Multiplica o pool máximo de Estamina enquanto a forma está ativa (ex: no *Ultra Instinct Sign* é `33.0x`, no *Mastered UI* é `50.0x`, no *True UI* é `75.0x`) — **DESTACADO EM AMARELO**.
9. **`ATK SPD` (Velocidade de Ataque — `velocidade_ataque`)** — Multiplica a cadência de golpes/esquiva da forma (ex: no *Ultra Instinct* chega a `100.0`–`150.0`) — **DESTACADO EM AMARELO**.

*(Atenção: Na versão anterior foi colocado `SKP` abaixo do 3D no lugar de `VIT`, e foram colocados `VIT` e `ENE` em amarelo na direita. Corrija essa inversão!)*

### 5.2. Como o Simulador de Status e Dreno por Tick Abaixo do 3D Deve Funcionar
No painel inferior central (abaixo do modelo 3D, seguindo `esboço.png`):
1. **Os 6 Inputs do Guerreiro:** Devem ser exatamente os 6 atributos do menu do jogo: **`STR`**, **`SPD`**, **`RES (DEF)`**, **`VIT`**, **`PWR`** e **`ENE`**.
   - Cada card deve exibir o **Valor Base** digitado pelo usuário (ex: `100`) e, logo abaixo, o **Valor Multiplicado pela Transformação Ativa** (ex: `STR: 100 ➔ 5.800` quando um multiplicador de `58.0x` está ativo).
2. **Cálculo Fiel das 3 Barras (`HP`, `KI`, `STM`):**
   - O backend lê os fatores base de `races/<raça>/stats.json` e `combat.json` da instância.
   - **Vida Máxima (`HP`):** Calculada a partir do atributo `VIT` do guerreiro $\times$ fator de HP da raça/classe $\times$ multiplicador `vitalidade_vit` da forma ativa.
   - **Energia Máxima (`KI`):** Calculada a partir do atributo `ENE` do guerreiro $\times$ fator de Ki da raça/classe $\times$ multiplicador `energia_ene` da forma ativa.
   - **Estamina Máxima (`STM`):** Calculada a partir de `RES (DEF)` + `VIT` $\times$ fator de Stamina da raça/classe $\times$ multiplicador `estamina_stm` da forma ativa.
3. **Motor de Dreno Real por Tick (20 Ticks = 1 Segundo):**
   - No Minecraft, o loop de jogo roda a **20 Ticks por Segundo (20 TPS)** — cada tick equivale a `50ms` (`0.05s`).
   - Nos JSONs das formas, `energia_ki` (`energyDrain`), `estamina` (`staminaDrain`) e `vida` (`healthDrain`) são coeficientes (ex: `0.08`, `0.16`, `0.34`, ou `-0.05` no Metal Frieza).
   - O simulador deve rodar a exatos **20 ticks por segundo**, aplicando a fórmula real extraída das classes do mod + `combat.json`, modulada por:
     1. **Redução por Maestria (`mult_custo_maestria_max` / `costDecreaseByMastery`):** Conforme a Maestria sobe de `0` até `maestria_maxima` (`100.0`), o dreno por tick é reduzido progressivamente até atingir o desconto configurado em `mult_custo_maestria_max`.
     2. **Multiplicador de Stack (`mult_dreno_stack` / `stackDrainMultiplier`):** Quando a forma está empilhada com Kaioken/Buffs (`acumulavel: true`), o dreno é multiplicado por `mult_dreno_stack`.
     3. **Dreno Negativo = Regeneração:** Se o valor de `energia_ki`, `estamina` ou `vida` for negativo (como `-0.05` e `-0.10` no *Metal* e *Metal Core* do Frost Demon), a barra **sobe (regenera)** a cada tick em vez de descer!
   - Ao lado do botão **Play (▶)** do simulador, inclua um controle rápido de **`Maestria Simulada (0% a 100%)`** e um toggle **`Testar com Stack (Kaioken)`**, exibindo o valor drenado **por tick** e **por segundo** (`-X/tick | -Y/s`) e o **Tempo Estimado de Sustentação da Forma (ex: `Sustentação: 42s`)**!

---

## 6. Layout Visual, Interface (Baseada no `esboço.png`) e Regras de UX

### 6.1. Proibição Total de Emojis e Responsividade
- **Zero Emojis:** Nenhum emoji Unicode (`📂`, `⚡`, `📦`, `🎨`, `📜`, `🌐`, `🧹`, `📄`, `🗑️`, `🔥`) deve existir no HTML ou no JavaScript. Todos os ícones devem ser **SVGs vetoriais inline** limpos e técnicos.
- **Botão `PT / EN` 100% Funcional:** Clicar no seletor de idioma no topo deve traduzir imediatamente todos os textos da tela (títulos, abas, botões, nomes de status, tooltips e modais) entre Português e Inglês, salvando a preferência do usuário.
- **Redimensionamento Fluido:** O layout de 3 colunas deve usar CSS Grid/Flexbox com `minmax()` e `overflow-y: auto` independente em cada coluna, permitindo redimensionar a janela para telas menores sem cortar botões nem sobrepor textos.

### 6.2. Coluna Esquerda: Raças e Reordenação de Abas Principais (`Form Lines`) e Sub-Formas
1. **Seletor de Raça + Formas Globais:** Lista todas as raças detectadas no modpack + a categoria especial `Formas Globais (Kaioken, UI, UE, Beast, Kai Path)`.
2. **Trocar a Posição das Abas Principais (`Form Lines` — ex: tirar o `Oozaru` do 1º lugar):**
   - Dentro do jogo, no menu `POWERS -> FORMS -> FORM LINES`, as abas principais aparecem em uma ordem específica (ex: no Saiyajin, `Oozaru` aparece em 1º, `Super Saiyan` em 2º, `Super Saiyan Grades` em 3º).
   - Na árvore da coluna esquerda (e no modal `Reorganizar`), o usuário deve poder **mudar a posição das Abas Principais (Grupos Pai)** usando setas `▲` / `▼` no cabeçalho do grupo ou arrastando o grupo inteiro!
   - Quando o usuário mudar a ordem das Abas Principais (ex: colocar `Super Saiyan` em 1º e `Oozaru` em último), o programa deve salvar essa ordem na estrutura da raça (`character.json` / manifesto de ordem das Form Lines).
3. **Trocar a Posição e Local das Sub-Formas (Estágios Filhos):**
   - Dentro de cada grupo pai, o usuário pode arrastar (`Drag & Drop` real pelo ícone `⋮⋮`) ou usar setas `▲` / `▼` para mudar a ordem dos estágios (ex: `SSJ 1 -> SSJ 2 -> SSJ 3`), recalculando automaticamente o `nivel_habilidade` (`1, 2, 3...`) e o encadeamento `forma_previa` (`arvore.id_anterior`).
   - Também é possível mover qualquer sub-forma de um grupo/raça para outro grupo/raça.

### 6.3. Coluna Central: Botões `Import`/`Export`, A Nova `Gaveta` e o Viewport 3D Real
Seguindo exatamente a geometria do arquivo **`esboço.png`**:
1. **Topo Central (`Import` e `Export` + `Gaveta`):**
   - Dois botões superiores centralizados: **`Importar`** e **`Exportar / Compartilhar`**.
   - **Modal `Importar`:** Permite escolher um arquivo `.json` do computador (via diálogo de arquivo ou arrastar e soltar) ou colar o código JSON de uma transformação/pacote compartilhado por outro jogador. Proibido usar `window.prompt()`.
   - **Modal `Exportar / Compartilhar`:** Exibe uma árvore expansível de **3 níveis com checkboxes sincronizados (`Raça ➔ Aba Principal / Grupo ➔ Sub-Forma Individual`)** e contador funcional (`X formas selecionadas`). O usuário pode desmarcar tudo e marcar apenas **1 transformação específica** (ex: apenas o `Super Saiyan 4 Limit Breaker`), apenas 1 grupo, ou várias raças para exportar em arquivo `.json` ou copiar para a área de transferência.
   - **A `Gaveta` (Bandeja de Importados Redesenhada):**
     - Deve ser fiel ao `esboço.png`: uma gaveta visual elegante logo abaixo dos botões `Import` e `Export`.
     - Se estiver vazia (`0` formas na gaveta), fica compacta/recolhida em uma linha fina discreta para dar espaço máximo ao modelo 3D.
     - Quando o usuário importa transformações (ou envia uma forma para a Gaveta para comparar/guardar), ela se expande mostrando **Cards Visuais de Transformação** (com badge colorido da aura/cabelo, nome da forma, multiplicador `STR/PWR`, seletores de `Raça Destino` e `Grupo Destino`, botão de pré-visualizar no boneco 3D e botão `Encaixar na Árvore`).
2. **Centro: Viewport 3D Realista (Alimentado pelo Cache de Assets dos Mods):**
   - Renderiza o modelo `.geo.json` real da raça/forma selecionada com a **Skin real da raça** (incluindo seletor para testar outras skins daquela raça ou fazer upload da skin `.png` do jogador), o **Modelo 3D real do Cabelo** (com os espinhos e mechas anguladas do Blockbench/GeckoLib pintados pela cor `cor_cabelo`), olhos, `Majin Mark` / cauda / chifres e a **Aura Real** (`Base DMZ`, `DMZ Ultra` ou `DMZ Sparking`) animada na cor `cor_aura`.
3. **Base Central: Status (`STR`, `SPD`, `RES`, `VIT`, `PWR`, `ENE`), Barras (`HP`, `KI`, `STM`) e Botão Circular Verde Play:**
   - Exatamente como no `esboço.png`: os 6 status acima das 3 barras coloridas (`HP` vermelho, `KI` azul, `STM` amarelo/laranja) com o botão redondo verde de Play à direita para ligar/desligar a simulação de transformação e dreno por tick em tempo real.

### 6.4. Coluna Direita: Painel de Edição Completo e Organizado
- **Cabeçalho da Forma:** Nome editável, ID técnico, badges de origem (`DMZ Core`, `DMZ Ultra`, `DMZ Sparking`), botões de `Clonar`, `Escalar Grupo`, `Mover de Grupo/Raça` e `Excluir`.
- **Aba 1 — `Multiplicadores & Dreno`:**
  - Seção 1: Custo de TP (`custo_tp`, atalhos `Gratuito (0)`, `Shenron/Priceless (-1)`), Slot de Nível (`nivel_habilidade`), Compra em Mestre (`comprar_no_mestre` e seletor `mestre`).
  - Seção 2: Os **6 Multiplicadores Principais do Jogo** (`STR`, `SPD`, `RES/DEF`, `VIT`, `PWR`, `ENE`) em estilo padrão + sub-bloco destacado em **Amarelo** com os **3 Parâmetros Internos de Combate do Jogo** (`SKP - Golpe Especial`, `STM - Mult. Estamina`, `ATK SPD - Velocidade de Ataque`).
  - Seção 3: Drenos (`energia_ki`, `estamina`, `vida` — aceitando valores positivos de dreno e negativos de regeneração), `mult_estamina_golpe`, `acumulavel` (Stack com Kaioken) e `mult_dreno_stack`.
  - Seção 4: Maestria da Forma (`maestria_maxima`, `maestria_transf_instantanea`, `ganho_golpe_dado`, `ganho_dano_recebido`, `ganho_passivo_5s`, `mult_custo_maestria_max`, `mult_status_maestria_max`).
- **Aba 2 — `Visual, Cabelo, Skin & Aura`:**
  - Seletor de **ID/Modelo de Cabelo (`hairType`)** populado apenas com cabelos válidos dos mods ativos + preview imediato no 3D.
  - Seletor de **Modelo de Corpo (`modelType`)** e **Skin da Raça / Camadas (`dmzlayers`)** + Escala do Modelo.
  - Seletor de **Estilo de Aura na Pré-visualização (`Padrão DMZ`, `DMZ Ultra`, `DMZ Sparking`)**.
  - Seletores de Cores com Color Picker + Hex + Paleta Rápida DBZ: `Cor da Aura (cor_aura)`, `Cor do Cabelo Primário (cor_cabelo)`, `Cabelo Secundário / Mechas`, `Cor da Pele / Corpo`, `Cor dos Olhos`, `Cor dos Raios (Sparks)` e `Manto de Ki`.
- **Aba 3 — `Sagas, Mestres & Requisitos`:**
  - Seletor inteligente de Saga (`saga`, ex: `classic_saga:46`, `saiyan_saga:12`, `frieza_saga:10`, `android_saga:13`, `buu_saga:35`, `movies_saga:106`, `shadow_saga:2`, `moro_saga:15`, `gt_saga:17`, `bloodline_angel_saga:1`) lendo as missões reais do modpack.
  - Seletor de `Forma Prévia (forma_previa)` com auto-encadeamento e lista de `Formas Incompatíveis (incompativel_com)`.

---

## 7. Política de Backup Automático e Restauração Fácil

1. **Zero Poluição na Pasta do Modpack:** O KiForge DMZ Studio jamais deve criar arquivos `.bak` ou pastas de backup misturadas dentro de `config/dragonminez/` do usuário.
2. **Backup Automático Antes de Qualquer Escrita:**
   - Toda vez que o usuário clicar em **Salvar / Aplicar no Modpack**, antes de modificar qualquer arquivo da pasta `config/dragonminez/`, o programa cria automaticamente na sua própria pasta `backups/` (dentro do diretório do KiForge Studio):
     1. Um **Ponto de Restauração Espelhado** (`backups/ultimo_original_<nome_instancia>/config/dragonminez/...`) contendo os arquivos exatos do modpack antes da modificação — pronto para o usuário simplesmente **copiar e colar de volta na pasta do modpack** se quiser resetar manualmente no futuro, ou clicar no botão **"Restaurar Original"** dentro do próprio programa.
     2. Um arquivo compactado histórico (`backups/backup_<instancia>_YYYYMMDD_HHMMSS.zip`) para histórico de versões.

---

## 8. Organização Modular dos Arquivos do Projeto

Para manter o código limpo e escalável, o projeto deve organizar o backend Python e separar o frontend (`assets/`) em módulos claros:
- **Backend Python:**
  - `dmz_form_editor_core.py`: Modelo de dados das formas, cálculo real de status/dreno por tick (`stats.json` + `combat.json` + maestria), reordenação de Form Lines e sub-formas, e serialização Round-Trip + atualização de `.dmzultra_hash`.
  - `dmz_form_editor_io.py`: Detecção dinâmica de modpack (sem caminhos hardcoded e sem exigir JSON externo), leitor de `META-INF/mods.toml` para os 8 mods DMZ, extrator seletivo de assets (cabelos, corpos, skins e as 3 auras) para o cache local `assets/dmz_bundled_cache/`, e sistema de Backup Espelhado + ZIP.
  - `dmz_form_editor_sagas.py`: Catálogo de sagas, missões e mestres do modpack.
  - `dmz_form_editor_gui.py`: Servidor local HTTP API + janela Desktop `pywebview`.
- **Frontend Modular (`assets/`):**
  - `assets/dmz_form_editor.html` e `assets/dmz_form_editor.css`: Estrutura das 3 colunas baseada no `esboço.png`, zero emojis (100% ícones SVG) e responsividade.
  - `assets/dmz_3d_engine.js`: Parser dedicado de `.geo.json` (GeckoLib/Blockbench) + aplicador de Skins `.png` das raças + renderizador das 3 Auras reais (`DMZ Base`, `DMZ Ultra`, `DMZ Sparking`).
  - `assets/dmz_form_editor.js`: Controle de estado, i18n (`PT/EN`), Gaveta de Importados, Modais de Import/Export em 3 níveis, Drag & Drop de Form Lines e Simulador de Dreno por tick em tempo real.