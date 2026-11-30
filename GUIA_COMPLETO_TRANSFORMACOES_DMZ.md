# Guia Técnico Completo — Transformações, Passivas, Validação, Tier (T1–T10), Modelos 3D e Auras (Dragon Mine Z + DMZ Ultra 0.6.2 + DMZ Revamp + DMZPassives+ + DMZLayers)

Este documento consolida toda a arquitetura real extraída diretamente dos `.jar` e dos arquivos JSON/TOML ativos do modpack **Dragon Mine Z - Definitive Edition** (`dragonminez-2.2.1.jar`, `dmzultra-0.6.2.jar`, `dmzrevamp-2.2.4.jar`, `dmz_passives_plus-1.5.1.jar`, `dmzlayers-2.2.1.jar`) e integrada ao **Capsule Studio**.

---

## 1. Visão Geral do Modpack Atual (v2.2 / DMZUltra 0.6.2)

- **23 raças configuradas** em `config/dragonminez/races/` (incluindo as 3 novas raças do `dmzultra-0.6.2`: **`shinjin`**, **`tuffle`** e **`yardrat`**) + **grupos universais / stack** em `config/dragonminez/forms/` (`kaioken`, `ultimate`, `ultrainstinct`, `ultraego`, `visoredmask`, `beast`, etc.).
- **Cache embutido (`assets/dmz_bundled_cache/`, `schema_version: 2.2`):**
  - **171** geometrias de cabelo/partes (`hairs/`), **216** corpos `.geo.json` (`bodies/`), **1.430** skins (`skins/`, incluindo `skins/forms/*` e camadas de `tuffle`/`yardrat`/`shinjin`), **1.562** overlays (`overlays/`), **1.915 regras** em 311 tabelas de `form_parts` (`form_parts_rules.json`), **101** entradas em `sagas_catalog.json`, **27** definições em `passives_catalog.json`, estilos de aura `ultra_aura_bundle.json`, shaders `VolumeAuras` (`au3d_shell.fsh`, `au3d_ribbon.fsh`) e compatibilidade preservada com o cache `dmzsparking` (caso o mod esteja ausente nos JARs atuais).

---

## 2. O Que Torna Uma Transformação Válida (`FormConfig$FormData` & `FormValidator`)

No carregamento/validação em jogo (`com.dragonminez.common.config.FormConfig$FormData` + `com.dmzultra.utilities.FormValidator` + `FormDataRequiredDmzLevelMixin`), uma transformação válida obedece às seguintes regras:

### 2.1 Regra de Chave (`id` / `name`)
- Expressão regular obrigatória (`FormValidator.validKey`): **`^[a-z0-9_]{1,32}$`** (apenas letras minúsculas ASCII, dígitos `0-9` e `_`, no máximo 32 caracteres).
- Ao criar uma forma no Capsule Studio, `validate_form_key` sanitiza automaticamente o ID dentro desse formato.

### 2.2 Os 6 Atributos Principais vs. Parâmetros Internos
O mod **DMZ Revamp** (`assets/dmzrevamp/lang/en_us.json` — `gui.dmzrevamp.character_stats.spd: SPD`) renomeou o atributo **`SKP` (`skpMultiplier`)** da UI do DragonMineZ para **`SPD`** ("Increases your Movement and Attack Speed while also lowering dash and attacks cooldown").
Portanto:
- **Os 6 Atributos Principais exibidos no HUD/Card do jogo e usados no cálculo do Tier:**
  1. `STR` -> `strMultiplier` (`multiplicadores_detalhados.forca_str`)
  2. `SPD` (`SKP`) -> `skpMultiplier` (`multiplicadores_detalhados.golpe_skp`)
  3. `RES` (`DEF`) -> `defMultiplier` (`multiplicadores_detalhados.defesa_def`)
  4. `VIT` -> `vitMultiplier` (`multiplicadores_detalhados.vitalidade_vit`)
  5. `PWR` -> `pwrMultiplier` (`multiplicadores_detalhados.poder_ki_pwr`)
  6. `ENE` -> `eneMultiplier` (`multiplicadores_detalhados.energia_ene`)
- **Multiplicadores / Parâmetros Internos (NÃO entram nos 6 cards principais nem na soma T1–T10):**
  - `speedMultiplier` (`velocidade_spd` — velocidade de locomoção/voo, range `[0.0, 10.0]`)
  - `stmMultiplier` (`estamina_stm` — multiplicador interno de stamina, range `[0.0, 1000.0]`)
  - `attackSpeed` (`velocidade_ataque` — cadência de ataque, range `[0.0, 10.0]`)

### 2.3 Limites Numéricos Oficiais (`FormValidator.RANGES` — 33 campos)
- **Inteiros (`INTEGERS`):**
  - `unlockOnSkillLevel`: `[0, 50]` (deve ser `>= 1` em transformações normais de progressão)
  - `requiredDMZLevel`: `[0, 100000]` (`FormDataRequiredDmzLevelMixin` injeta default `1`; transformações criadas usam `>= 1`)
  - `auraLayer`, `extraAuraLayer`: `[-1, 5]`
  - `levelRequisite`: `[0, 100000]`
- **Multiplicadores principais & Stamina (`[0.0, 1000.0]`):** `strMultiplier`, `skpMultiplier`, `stmMultiplier`, `defMultiplier`, `vitMultiplier`, `pwrMultiplier`, `eneMultiplier`
- **Movimento/Ataque (`[0.0, 10.0]`):** `speedMultiplier`, `attackSpeed`, `maxCostMultiplier`
- **Intensidade de tint (`[0.0, 1.0]`):** `tintIntensity`
- **Drenos:**
  - `energyDrain`: `[-1000.0, 1000.0]`
  - `staminaDrain`: `[-1000.0, 1000.0]`
  - `healthDrain`: `[-1000.0, 1000.0]` (no `FormValidator.RANGES` estrito aceita `[-1000.0, 0.0]`, porém formas nativas do DMZ/modpack como `kaioken.json` usam valores positivos `0.033..0.33`, portanto o validador do Capsule Studio permite `[-1000.0, 1000.0]` para preservar carregamentos e edições reais)
  - `staminaDrainMultiplier`: `[0.0, 100.0]`
  - `stackDrainMultiplier`: `[0.0, 100.0]`
  - `otherworldTimeDrain`, `otherworldTimeDrainMastered`: `[0.0, 1000.0]`
- **Maestria:**
  - `maxMastery`: `[1.0, 100000.0]` (nunca `< 1.0`)
  - `masteryPerHitDealt`, `masteryPerHitReceived`, `passiveMasteryEveryFiveSeconds`: `[0.0, 1000.0]`
  - `maxStatsMultiplier`, `shareMasteryMultiplier`: `[0.0, 100.0]`
  - `unlockOnMastery`, `stackOnMastery`, `instantTransformOnMastery`, `allowFreeTransformOnMastery`: `[0.0, 100000.0]`

### 2.4 Cores (`COLOURS` — 11 campos `#RRGGBB`), Booleanos e Visual Real
- Cores aceitas em `#RRGGBB` / string vazia: `bodyColor1`, `bodyColor2`, `bodyColor3`, `extraFormColor`, `hairColor`, `eye1Color`, `eye2Color`, `auraColor`, `extraAuraColor`, `lightningColor`, `tintColor`.
- Booleanos (`BOOLEANS`): `keepBaseFormHeadBones`, `hasLightnings`, `formStackable`, `hideTail`, `furUsesHairColor`.
- Escala 3D: **`modelScaling`** no formato vetor `[x, y, z]` (default `FormData`: `[0.9375, 0.9375, 0.9375]`; exemplo real: `human/fistforms/limitbreaker` = `[1.04, 1.04, 1.04]`, `bleach_hollow/hollowevolution/gillian` = `[2.0, 2.0, 2.0]`).
- Estilo de Aura 3D: `auraType` (ex.: `"kakarot"`), `auraType3D` (ex.: `"userPreference"`, `"smooth"`, `"god"`, `"sparking"`), `aura3DStyle` (`size`, `flamePeaks`, `waveFrequency`, `waveSpeed`, `waveAmplitude`, `noiseDetail`, `upwardBias`, `coreAlpha`, `rimAlpha`, `rimPower`, `rimThreshold`, `coreColor`, `rimColor`, `noiseColor`, `bloomIntensity`, `spikeDensity`, `spikeBurstRate`, `spikeRarity`, `bandStart`, `secondBorderColor`).

> **Persistência Cirúrgica (Diff-Only) no Capsule Studio:** Ao editar uma transformação já existente, `_apply_entry_to_raw_form` compara o registro atualizado contra `_raw_payload` + `_dirty_fields` e modifica **somente as chaves realmente alteradas** (jamais injetando campos inventados ou sobrescrevendo arquivos/árvores não editadas). Apenas ao **criar** uma nova forma (`_create_raw_form_scaffold`) o Capsule Studio preenche o conjunto completo de defaults válidos do `FormData`.

---

## 3. Fórmulas Exatas de Escala Racial, Barras (HP/KI/STM), Dreno e Maestria

Verificado diretamente no bytecode de `dragonminez-2.2.1.jar` (`StatsData.class` e `TickHandler.class`) + `combat.json` + `general-server.json` + `races/<raca>/stats.json`:

- **Escalas raciais + classe (Modo DMZ Revamp e Modo DragonMineZ Vanilla sem Revamp):**
  - `STR_scaling`, `SKP_scaling`, `STM_scaling`, `DEF_scaling`, `DEF_scaling_max`, `VIT_scaling`, `VIT_scaling_max`, `PWR_scaling`, `ENE_scaling`.
  - **Com `dmzrevamp-2.2.4` (`DmzClassConfigManager.merge`)**: `races/<raca>/stats.json` contém `classes.race`, e o jogo **soma** os scalings da raça aos de `config/dragonminez/classes/<classe>.json` (ex.: Saiyan `VIT 0.95` + Warrior `VIT 1.15` = `2.10`; Saiyan `ENE 1.00` + Warrior `ENE 1.15` = `2.15`; Saiyan `STM 1.10` + Warrior `STM 0.90` = `2.00`).
  - **Sem Revamp (DragonMineZ 2.2.1 Vanilla)**: `races/<raca>/stats.json` já embute as 8 classes diretamente em `classes` (`warrior`, `martialartist`, `spiritualist`, `berserker`, `cleric`, `tank`, `paladin`, `unversed`), com o scaling combinado completo pronto para uso direto — o Capsule Studio detecta automaticamente qual modo o modpack usa.
  - Curva cúbica `curveValue(x, s0, smax, knee)` (`vitCurveKnee = 100000`, `defCurveKnee = 100000`):
    - Para $x \le \text{knee}$: $s_0 \cdot x + \frac{(s_{\max} - s_0) \cdot x^3}{3 \cdot \text{knee}^2}$
    - Para $x > \text{knee}$: acumula $s_{\max} \cdot (x - \text{knee})$.
- **Maestria (`StatsData.applyMasteryStatBonus` & `getMasteryCostFactor`):**
  - `cost_factor = 1.0 + (mastery / maxMastery) * (maxCostMultiplier - 1.0)`
  - `stat_factor = 1.0 + (mastery / maxMastery) * (maxStatsMultiplier - 1.0)`
  - **Multiplicador efetivo**: `m_efetivo = m_base * stat_factor` **apenas quando `m_base > 1.0`** (se `m_base <= 1.0`, ex.: `vitMultiplier = 1.0` ou `eneMultiplier = 1.0`, a maestria **não** infla o atributo).
- **Máximos reais das barras (`StatsData.getMaxHealth` / `getMaxEnergy` / `getMaxStamina`):**
  - `maxHP  = 20 + curveValue(VIT, VIT_scaling, VIT_scaling_max, vitCurveKnee) * m_VIT`
  - `maxKI  = 20 + ENE * ENE_scaling * m_ENE`
  - `maxSTM = max(0, 20 + DEF(RES) * STM_scaling * m_STM)`
- **Dreno efetivo por segundo (`TickHandler.handleActiveFormDrains` roda a cada 20 ticks = 1x/s, com `baselineFormDrain = 80`):**
  - **Dreno ajustado (`getAdjusted*Drain`)**:
    - Positivo: `adj = max(1.0, rawDrain * stackMult * cost_factor * powerRelease * baselineFormDrain)`
    - Negativo (regeneração): `adj = min(-1.0, (rawDrain * stackMult / cost_factor) * powerRelease * baselineFormDrain)`
  - **Dreno efetivo (`getEffective*Drain`)** com `reducedOffense = (1 + STR*STR_sc) + (1 + SKP*SKP_sc + 0.25*STR*STR_sc) + (PWR*PWR_sc)`:
    - **Ki**: `effKi = adj * max(1.0, reducedOffense / max(1.0, maxKI * 5.0)) + maxKI * (energyDrain * 0.01) * 0.75 * cost_factor`
    - **Stamina**: `effSTM = adj * max(1.0, reducedOffense / max(1.0, maxSTM * 1.5)) + maxSTM * 0.005 * cost_factor`
    - **HP**: `effHP = adj * max(1.0, reducedOffense / max(1.0, maxHP * 1.5)) + maxHP * 0.005 * cost_factor`
  - **Por tick (20 TPS)**: `rate_per_tick = eff_per_sec / 20.0`; **Autonomia**: `min(maxPool / effPool)` entre recursos com dreno positivo.

---

## 4. Sistema de Tiers (T1 ao T10) e Motivo da Ordenação das Transformações

### 4.1 Fórmula Exata de Tier (Soma dos 6 Atributos Principais)
O Tier `T1..T10` depende **exclusivamente** da soma dos 6 atributos principais:

$$\text{Soma}_6 = \text{strMultiplier} + \text{skpMultiplier} + \text{defMultiplier} + \text{vitMultiplier} + \text{pwrMultiplier} + \text{eneMultiplier}$$

| Tier | Faixa da Soma dos 6 Atributos | Categoria & Exemplos Reais (Balanceamento Hardmode) |
|---|---|---|
| **T1** | `< 10` | Inicial / Inato / Buffs Stackáveis (ex.: `Gillian` `9.3`, `Shikai` `9.5`, `Halo Awakening`, `Kaioken x2–x20`, `UI Sign/Mastered`, `Visored Mask`) |
| **T2** | `10 <= soma < 20` | Progressão I (ex.: `False SSJ` `15.9`, `Second Form` `15.9`, `Oozaru` `16.5`, `Adjuchas` `17.7`, `Bankai` `18.8`, `Android Base`) |
| **T3** | `20 <= soma < 30` | Progressão II (ex.: `SSJ` `24.9`, `Third Form`, `Semi-Perfect`, `Kid Majin`, `Partial Fullbring`) |
| **T4** | `30 <= soma < 40` | Super / Místico (ex.: `Ikari` `36.9`, `SSJ2` `39.4`, `Final Form`, `Perfect`, `Letzt Stil` *[non-stackable]*, `Giant Namekian Univ.`) |
| **T5** | `40 <= soma < 50` | Avançado (ex.: `Human Overdrive` `48.8`, `Frost Full Power`, `Super Namekian` *[non-stackable]*, `SSJ Grade 3`, `Xeno`, `Mecha`) |
| **T6** | `50 <= soma < 60` | Ascendente (ex.: `Fifth Form` `58.5`, `SSJ3` `59.9`, `Super Perfect`, `Super Majin`, `Fused Android`, `Shin Shiyoken`, `True Shikai`) |
| **T7** | `60 <= soma < 70` | Elite (ex.: `SSJ Hybrid` `66.5`, `Golden Oozaru` `68.4`, `Metal`, `Xeno FP`, `Complete Hollow` *[non-stackable]*, `Vollstandig` *[non-stackable]*, `Ultimate` *[0-dreno, non-stackable]*) |
| **T8** | `70 <= soma < 80` | Divino / Supremo (ex.: `Chou Shiyoken` `76.7`, `Super Fused Android` *[0-dreno]*, `SSJ4` `79.9`, `Ultra Perfect`, `Ultra Majin`, `Dark King`, `Kibito-Kai`) |
| **T9** | `80 <= soma < 90` | Lendário / Apex (ex.: `Metal-Core` `87.1`, `SSJ Full Power` `89.5`, `SSJ God Ritual` *[non-stackable]*, `SSJ4 Full Power`, `Ultra Namekian`, `Horn of Salvation`) |
| **T10** | `>= 90` | Transcendental / Endgame Hardmode (`<= 30x` por atributo; ex.: `Sklaverei` `105.3` *[non-stackable]*, `Mugetsu` `106.2` *[non-stackable]*, `Beast` `110.4` *[non-stackable]*, `SSJ5` `111.0`, `SSJ4 Ikari`, `Hyper Perfect`, `Fifth Full Power`, `Supernova`, `Primal Majin`, `Grand Radiance`, `Lawless Light`, `True Ultra Instinct`) |

### 4.2 Balanceamento Hardmode, Fator `formStackable` e Drenos
O modpack **Definitive Edition** (e **Lite Definitive Edition**) utiliza uma curva unificada Hardmode de **T1 até T10** com teto máximo de **`29.8x`** por atributo individual (média endgame de **`22.6x–27.1x`** em todas as 21 raças jogáveis), garantindo paridade entre raças base do DragonMineZ e raças do DMZ Ultra / Bleach sem quebrar o desafio:

1. **Compensação `formStackable` (`Kaioken` / `Ultra Instinct` / `Visored Mask`):**
   - Formas **`formStackable: false`** (`bleach_quincy`, `Super Namekian`, `False SSJ`, `SSJ God Ritual`, `Complete Hollow`, `Mugetsu`, `Ultimate`, `Beast`, `True Ultra Instinct`, `Giant Namekian`) recebem **+14% a +20% de compensação** em atributos base e/ou eficiência energética por não poderem empilhar buffs universais.
   - Formas **`formStackable: true`** aplicam **`stackDrainMultiplier` progressivo** (`1.75x` em T1–T3 → `2.00x` em T4–T6 → `2.25x` em T7–T8 → `2.45x–2.60x` em T9–T10), transformando o empilhamento com `Kaioken` / `UI Sign/Mastered` em burst tático de alto risco e não poder infinito.
2. **Dreno & Maestria:**
   - **Dreno zero (`energyDrain: 0.0`)** reservado para identidades táticas reais: linha **Android** (reator infinito, teto em T8), formas de contenção naturais (`Second/Third/Final`, `Mecha`, `Gillian`, `Kid Majin`) e **`Ultimate`** (T7 sustentável).
   - **Dreno progressivo (`0.04` em T1 → `0.44–0.60` em T10)**, com dreno de Stamina (`0.02–0.09`) em formas berserk/velocistas/UI e dreno de HP (`0.028–0.16`) em `Kaioken` e burst extremo (`Mugetsu` `ki: 0.72, stm: 0.06, hp: 0.025`).
   - **Maestria 100%** padronizada para recompensar o treino com **`maxStatsMultiplier: 1.15–1.22`** (+15% a +22% de bônus) e **`maxCostMultiplier: 0.52–0.68`** (redução de 32% a 48% no dreno).

### 4.3 Por que Formas Mais Fortes Ficavam na Parte de Cima?
A investigação em `TransformationsHelper.getOrderedFormsForRace` + `character.json` + `_read_race_entry` revelou duas causas:
1. Em raças como `saiyan`, `human`, `frostdemon`, `namekian` e `majin`, o arquivo `character.json` lista as chaves de `formSkillsCosts` começando por **`legendaryforms`** e **`godforms`** antes de **`superforms`** — fazendo grupos `T4–T9` ficarem no topo da lista acima de `T1–T3`.
2. Em `bleach_hollow` e `soulreaper`, os arquivos se chamam `hollowevolution.json` e `zanpakutoforms.json` (com `"formType": "superforms"` dentro do JSON), mas `_read_race_entry` antes comparava só o nome do arquivo (`stem`), perdendo o match com `formSkillsCosts`, caindo para posição `9999` e jogando `resurreccionforms` / `truezanpakutoforms` para o topo!

**Correção aplicada no Capsule Studio:**
- Ao carregar uma raça sem `formLines` personalizado pelo usuário, `_read_race_entry` ordena as árvores por `(min_tier_do_grupo, grupo_super_primeiro, media_soma_6, ordem_skill_stem_ou_formType)`, garantindo que grupos **T1** fiquem sempre no topo e grupos **T4–T9** (`legendaryforms`, etc.) fiquem abaixo.
- Dentro de cada árvore, os estágios seguem `unlockOnSkillLevel` crescente (`1, 2, 3...`) desempatados por Tier crescente (`T1 -> T10`), e o botão/endpoint `/api/organize-tiers` (`organize_catalog_by_tier`) permite reordenar formas e grupos estritamente de **T1 -> T10** sob demanda.

---

## 5. Como Funcionam os Modelos 3D, `modelType` e `form_parts`

1. **Corpos das Raças e `modelType` (`customModel` / `bodyType` / `modelScaling`):**
   - `dragonminez-2.2.1.jar` + `dmzultra-0.5.6.jar` fornecem 196 `.geo.json` raciais (`human`, `human_slim`, `saiyan`, `namekian`, `namekian_female`, `frostdemon` + `second/third/fifth`, `bioandroid` + `semi/perfect`, `majin`, `majin_slim`, `hbuffed`, `hbuffed_slim`, `h4arms`, `h4arms_slim`, `bleach_hollow_male`, `soulreaper_male`, `seiunjin_male`, `seiunjin_slim_male`, `sekhari_*`, `makaijin_*`, `demigra_1..3`, `oozaru`, etc.).
   - `#visModelType` alterna entre `player` (padrão), `slim` (braços 3px / `_slim.geo.json`), `buff` (musculoso / `hbuffed*.geo.json` ou variantes musculares), e `giant` (escala ampliada / Oozaru).
   - **Importante em edição:** na aba Visual, trocar a **Raça** ou o **Estágio** força a recarga do modelo 3D `.geo.json`, da textura base e do cabelo/peças da forma selecionada (sem reutilizar geometria residual da raça anterior).

2. **Tabelas `form_parts` de `dmzultra` (`sets.json` + 298 JSONs -> 991 regras):**
   - `FormParts.java` lê `assets/dmzultra/form_parts/sets.json` em ordem de prioridade (ex.: `race_sekhari*`, `race_seiunjin*`, `race_makaijin*`, `race_evil_*`, `bleach_hollow`, `bleach_visored_kit`, além de tabelas extras na pasta como `bleach_hollow_race_stages.json` e `bleach_outfits.json`) e por último `forms.json`.
   - Cada regra aponta para seu próprio `.geo.json` (ex.: `form_parts_bleach_hollow_race_stages.geo.json`), sua própria textura `.png` (`form_parts_bleach_hollow_race_stages.png`), sua lista de `parts`, sua paleta (`a`, `b`, `c`, `g`) e a regra opcional **`"hair"` (`helmet` | `fringe` | `bald`)**:
     - `"hair": "helmet"` ou `"bald"` (ou presença de peças capilares completas em `parts`, como `hair_long_black` em `soulreaper/zanpakutoforms/mugetsu`): **suprime o cabelo blocky base** para evitar blocos atravessando capacetes, máscaras Hollow ou longas cabeleiras de `form_parts`.
     - `"hair": "fringe"`: reduz/oculta os blocos traseiros/laterais deixando apenas a franja sob a máscara.

---

## 6. Como Funcionam os 3 Sistemas de Aura em Jogo (`dragonminez`, `dmzultra`, `dmzsparking`)

1. **Aura Clássica (`dragonminez-2.2.1.jar`):**
   - **Modo 2D / Spritesheet (`aura.fsh`):** amostragem animada (4 colunas em `god_aura.png`, `kakarot_aura.png`) usando paleta em degraus por limiar de luminância (`#3c245a` -> `#934fd3` -> `#f1a0ff` -> núcleo claro tingido pela `auraColor`).
   - **Modo 3D (`Aura3DRenderer` + `AuraMeshFactory` + `AuraNoiseTexture`):**
     - **Malha de Gota (`getDropletMesh(96)`):** perfil de revolução `phi = 2*t - 1`, `r = (0.8 + 0.5*(1 - t)^1.5) * sqrt(max(0, 1 - phi^2))`, renderizada com **`aura_smooth.vsh/.fsh`** (rede triangular de diamantes + `NoiseTex` 256×256 R/G + Fresnel + `INTERIOR_TINT = 0.25`) ou **`aura_god.vsh/.fsh`** (5 lobos móveis, borda `EDGE = 0.41` com transição ouro/carmesim/cor da forma).
     - **Malha Fervilhante (`getSparkingFlameMesh(72x128)` + `aura_sparking.vsh/.fsh`):** perfil `r = (0.84 + 0.42*(1 - t)^1.25) * sqrt(max(0, 1 - phi^2))` com 18×12 fileiras, `spikeDensity`, agulhas ascendentes de ki + segundo passe externo aditivo (`fringe`) e raios (`ki_spark_0..2.png`).

2. **Aura Multi-Estilos & VolumeAuras (`dmzultra-0.6.2.jar`):**
   - `auras/forms.json` mapeia `<raca>/<grupo>/<forma>`, grupos e presets de Bleach para os arquivos em `auras/styles/*.json` (`colors`, `shape`, `particles`, `ornaments`, `ground`).
   - **VolumeAuras 0.6.2 (`au3d_shell.fsh` + `au3d_ribbon.fsh`):** substitui envoltórios fechados por colunas abertas com coroa de chamas rasgadas (`gate`), 5 modos (`flame`, `smooth`, `wisp`, `smoke`, `storm`), limpeza central na frente do tronco/rosto (`frontClear`), línguas de fogo em gota (`v 0..1`) e arcos elétricos em zigue-zague (`v 2..3`). No Capsule Studio 3D Engine, isso foi portado nativamente para WebGL + auto-enquadramento de câmera via `THREE.Box3` (enquadrando tanto personagens 1.0x quanto gigantes 3.8x como Oozaru, Golden Great Ape Baby, Xeno Max, Metal-Core e Giant Innocence Demon).

3. **Auras 100% 3D Volumétricas (Sparking! descontinuado/absorvido pelo DMZ Ultra):**
   - O antigo estilo `dmzsparking` foi removido da UI porque o **DMZ Ultra 0.6.2 (`VolumeAuras`)** absorveu suas funcionalidades. Projetos legados com `estilo_aura: "dmzsparking"` são redirecionados automaticamente para `dmzultra` 3D VolumeAuras.
   - Tanto `dmzultra` (3 cascas 3D `au3d_shell.fsh` + solo procedural `vfx_ground.fsh` + raios 3D `au3d_ribbon.fsh`) quanto `dragonminez` (2 cascas 3D `aura_god.fsh`/`aura_sparking.fsh` + solo procedural + raios 3D) renderizam **zero PNGs 2D giratórios** ao redor do boneco.

---

## 7. Como Funcionam as Passivas, `mobEffects`, `outlineShader` e `DMZLayers`

O ecossistema atual divide passivas e efeitos em **4 camadas independentes**, todas integradas ao **Capsule Studio** (aba **Passivas & Efeitos** + modal **Studio de Passivas**):

1. **Passivas Raciais (`character.json -> "racialSkill"`):**
   - **`DMZPassives+ 1.5.1`** (`dmz_passives_plus-1.5.1.jar`) ativa 8 passivas raciais quando definidas em `config/dragonminez/races/<raca>/character.json`:
     - `rage_mode`, `self_destruction`, `ki_master`, `long_reach`, `cold_blood`, `parasitism`, `ki_absorption`, `tenacity`.
   - Os parâmetros numéricos de cada passiva ficam em **`config/DMZPassives+/dmzpassivesplus-common.toml`** (seções `[rageMode]`, `[self_destruction]`, `[ki_master]`, `[long_reach]`, `[cold_blood]`, `[parasitism]`, `[ki_absorption]`, `[tenacity]`) e são editados no Capsule Studio com patch cirúrgico preservando 100% dos comentários.
   - **`DMZRevamp 2.2.4`** (`dmzrevamp-2.2.4.jar`) adiciona 7 `racialSkill` próprias (`saiyanrevamp`, `humanrevamp`, `namekianrevamp`, `frostdemonrevamp`, `majinrevamp`, `bioandroidrevamp`, `glind`) além de passivas customizadas de classe em JSON com 4 tipos (`PassiveType 1=Simple`, `2=Combo`, `3=Resource`, `4=Special`).

2. **Passivas por Linha de Transformação (`DMZUltra 0.6.2` — `[linepassives]`):**
   - Configuradas em **`config/dmzultra-common.toml`** na seção `[linepassives]` (chave mestre `enabled` + 19 passivas por linhagem: `corrupted_fury`, `rose_thorns`, `borrowed_strength`, `dread_mantle`, `frost_dominion`, `bio_siphon`, `majin_resilience`, etc.).

3. **Efeitos Passivos e Contorno Por Forma (`FormConfig$FormData`):**
   - **`mobEffects`**: lista de objetos `{ effectId, amplifier, durationTicks, ambient, visible, showIcon }` aplicados continuamente enquanto a transformação estiver ativa.
   - **`outlineShader`**: `{ enabled, primaryColor, secondaryColor, outlineThickness, fireIntensity, colorMode, bodyGlow }` — contorno luminoso 3D em jogo e pré-visualizado no viewport do Capsule Studio.
   - **`triggerItemCosts` / `durationItemCosts`**: itens exigidos para ativação ou manutenção de formas especiais.
   - **`shareMasteryWith` / `shareMasteryMultiplier`**: compartilhamento de ganho de maestria entre estágios.

4. **Camadas Visuais Extras (`DMZLayers 2.2.1`):**
   - Configuradas em `config/dmz_layers/*.json` para sobreposições cosméticas adicionais no jogador.
