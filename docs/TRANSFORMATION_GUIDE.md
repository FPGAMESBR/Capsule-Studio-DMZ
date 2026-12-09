# Complete Technical Guide — Dragon Mine Z Transformations, Passives, Tiers (T1–T10), 3D Models & Auras

This technical reference consolidates the real architecture extracted directly from the active modpack `.jar` bytecode and JSON/TOML configs (**DragonMineZ 2.2.1**, **DMZ: Sparking 1.5.1**, **DMZ Ultra 0.7.0**, **DMZ Revamp 2.2.4**, **DMZPassives+ 1.5.1**, and **DMZLayers 2.2.1**) and integrated into **Capsule Studio v2.5.0**.

---

## 1. Bundled Modpack Ecosystem Overview

- **Playable races** in `config/dragonminez/races/` (including core DMZ races, `DMZ Ultra 0.7.0` races such as `shinjin`, `tuffle`, `yardrat`, `glind`, `bleach_*`, and `jjk_sorcerer`, plus **custom races** created in Capsule Studio's Beta Race Creator) and **Universal / Stack groups** in `config/dragonminez/forms/` (`kaioken`, `ultimate`, `ultrainstinct`, `ultraego`, `visoredmask`, `beast`, etc.).
- **Offline Bundled Asset Cache (`assets/dmz_bundled_cache/`):**
  - Bundled GeckoLib `.geo.json` character bodies, hair/part geometries (including **Jujutsu Kaisen** & **Bleach** assets from `DMZ Ultra 0.7.0`), skins, overlays, `form_parts_rules.json`, **800+ quests across 62 sagas** (`sagas_catalog.json`), registered DMZ items (`items_catalog.json`), passive definitions (`passives_catalog.json`), `ultra_aura_bundle.json`, and 3D `VolumeAuras` shaders (`au3d_shell.fsh`, `au3d_ribbon.fsh`, `cinema_aura.fsh`, `vfx_ground.fsh`).

---

## 2. Transformation Validation Rules (`FormConfig$FormData` & `FormValidator`)

In-game loading and validation (`com.dragonminez.common.config.FormConfig$FormData`, `com.dmzultra.utilities.FormValidator`, and `FormDataRequiredDmzLevelMixin`) enforce the following rules:

### 2.1 Form Key Rule (`id` / `name`)
- Required regex (`FormValidator.validKey`): **`^[a-z0-9_]{1,32}$`** (lowercase ASCII letters, digits `0-9`, and underscores `_`, max 32 characters).
- Capsule Studio automatically sanitizes new IDs via `validate_form_key`.

### 2.2 The 6 Core Attributes vs. Internal Combat Parameters
**DMZ Revamp** (`assets/dmzrevamp/lang/en_us.json` — `gui.dmzrevamp.character_stats.spd: SPD`) renamed DragonMineZ's **`SKP` (`skpMultiplier`)** stat on the HUD to **`SPD`** (*"Increases your Movement and Attack Speed while also lowering dash and attacks cooldown"*).

- **The 6 Core Attributes (shown on the in-game stat card and used for T1–T10 Tier calculation):**
  1. `STR` → `strMultiplier`
  2. `SPD` (`SKP`) → `skpMultiplier`
  3. `RES` (`DEF`) → `defMultiplier`
  4. `VIT` → `vitMultiplier`
  5. `PWR` → `pwrMultiplier`
  6. `ENE` → `eneMultiplier`
- **Internal Combat Parameters (NOT counted in the 6-attribute Tier sum):**
  - `speedMultiplier` (movement/flight speed multiplier, range `[0.0, 10.0]`)
  - `stmMultiplier` (internal stamina multiplier, range `[0.0, 1000.0]`)
  - `attackSpeed` (attack speed multiplier, range `[0.0, 10.0]`)

### 2.3 Official Numeric Ranges (`FormValidator.RANGES` — 33 Fields)
- **Integers:**
  - `unlockOnSkillLevel`: `[0, 50]` (`>= 1` for normal progression stages)
  - `requiredDMZLevel`: `[0, 100000]` (mixin default `1`)
  - `auraLayer`, `extraAuraLayer`: `[-1, 5]`
  - `levelRequisite`: `[0, 100000]`
- **Core Multipliers & Stamina (`[0.0, 1000.0]`):** `strMultiplier`, `skpMultiplier`, `stmMultiplier`, `defMultiplier`, `vitMultiplier`, `pwrMultiplier`, `eneMultiplier`
- **Movement / Attack / Cost (`[0.0, 10.0]`):** `speedMultiplier`, `attackSpeed`, `maxCostMultiplier`
- **Tint Intensity (`[0.0, 1.0]`):** `tintIntensity`
- **Drains:**
  - `energyDrain`, `staminaDrain`, `healthDrain`: `[-1000.0, 1000.0]` (negative values act as regeneration; native forms like `kaioken.json` use positive `healthDrain` `0.033–0.33`)
  - `staminaDrainMultiplier`, `stackDrainMultiplier`: `[0.0, 100.0]`
  - `otherworldTimeDrain`, `otherworldTimeDrainMastered`: `[0.0, 1000.0]`
- **Mastery:**
  - `maxMastery`: `[1.0, 100000.0]` (never `< 1.0`)
  - `masteryPerHitDealt`, `masteryPerHitReceived`, `passiveMasteryEveryFiveSeconds`: `[0.0, 1000.0]`
  - `maxStatsMultiplier`, `shareMasteryMultiplier`: `[0.0, 100.0]`
  - `unlockOnMastery`, `stackOnMastery`, `instantTransformOnMastery`, `allowFreeTransformOnMastery`: `[0.0, 100000.0]`

### 2.4 Colors (`#RRGGBB`), Booleans & 3D Appearance
- Accepted `#RRGGBB` / empty string color fields: `bodyColor1`, `bodyColor2`, `bodyColor3`, `extraFormColor`, `hairColor`, `eye1Color`, `eye2Color`, `auraColor`, `extraAuraColor`, `lightningColor`, `tintColor`.
- Booleans: `keepBaseFormHeadBones`, `hasLightnings`, `formStackable`, `hideTail`, `furUsesHairColor`.
- 3D Scale: `modelScaling` as `[x, y, z]` (default `[0.9375, 0.9375, 0.9375]`).
- 3D Model Override: `customModel` selects any registered GeckoLib character model in-game (available when creating new races, creating new forms, or cloning existing forms).
- 3D Aura Style: `auraType`, `auraType3D` (`"userPreference"`, `"smooth"`, `"god"`, `"sparking"`), and `aura3DStyle`.

> **Surgical Diff-Only Persistence:** When editing an existing form, Capsule Studio diffs the edited entry against `_raw_payload` and `_dirty_fields`, modifying **only changed keys** without injecting unrelated defaults or touching untouched files. Full `FormData` scaffolding is generated only for brand-new forms and custom races.

---

## 3. Exact Stat Scaling, Bars (HP/KI/STM), Drain & Mastery Formulas

Verified directly from `dragonminez-2.2.1.jar` bytecode (`StatsData.class`, `TickHandler.class`), `combat.json`, `general-server.json`, and `races/<race>/stats.json`:

- **Race + Class Scaling (Auto-detects both DMZ Revamp and Vanilla DMZ):**
  - **With `dmzrevamp-2.2.4` (`DmzClassConfigManager.merge`)**: `races/<race>/stats.json` stores `classes.race`, and the game **adds** the race scaling to `config/dragonminez/classes/<class>.json`.
  - **Without Revamp (Vanilla DragonMineZ 2.2.1)**: `races/<race>/stats.json` embeds all 8 classes directly inside `classes` (`warrior`, `martialartist`, `spiritualist`, `berserker`, `cleric`, `tank`, `paladin`, `unversed`) with combined scaling ready to use.
  - Cubic curve `curveValue(x, s0, smax, knee)` (`vitCurveKnee = 100000`, `defCurveKnee = 100000`):
    - For `x <= knee`: `s0 * x + ((smax - s0) * x^3) / (3 * knee^2)`
    - For `x > knee`: continues linearly with `smax * (x - knee)`.
- **Mastery (`StatsData.applyMasteryStatBonus` & `getMasteryCostFactor`):**
  - `cost_factor = 1.0 + (mastery / maxMastery) * (maxCostMultiplier - 1.0)`
  - `stat_factor = 1.0 + (mastery / maxMastery) * (maxStatsMultiplier - 1.0)`
  - Effective multiplier: `m_eff = m_base * stat_factor` **only when `m_base > 1.0`** (if `m_base <= 1.0`, mastery does not inflate the stat).
- **Real Bar Caps (`getMaxHealth` / `getMaxEnergy` / `getMaxStamina`):**
  - `maxHP  = 20 + curveValue(VIT, VIT_scaling, VIT_scaling_max, vitCurveKnee) * m_VIT`
  - `maxKI  = 20 + ENE * ENE_scaling * m_ENE`
  - `maxSTM = max(0, 20 + DEF(RES) * STM_scaling * m_STM)`
- **Effective Drain per Second (`TickHandler.handleActiveFormDrains`, every 20 ticks = 1/s, `baselineFormDrain = 80`):**
  - Adjusted drain:
    - Positive: `adj = max(1.0, rawDrain * stackMult * cost_factor * powerRelease * baselineFormDrain)`
    - Negative (regeneration): `adj = min(-1.0, (rawDrain * stackMult / cost_factor) * powerRelease * baselineFormDrain)`
  - Effective drain with `reducedOffense = (1 + STR*STR_sc) + (1 + SKP*SKP_sc + 0.25*STR*STR_sc) + (PWR*PWR_sc)`:
    - **Ki**: `effKi = adj * max(1.0, reducedOffense / max(1.0, maxKI * 5.0)) + maxKI * (energyDrain * 0.01) * 0.75 * cost_factor`
    - **Stamina**: `effSTM = adj * max(1.0, reducedOffense / max(1.0, maxSTM * 1.5)) + maxSTM * 0.005 * cost_factor`
    - **HP**: `effHP = adj * max(1.0, reducedOffense / max(1.0, maxHP * 1.5)) + maxHP * 0.005 * cost_factor`
  - **Autonomy**: `min(maxPool / effPool)` across pools with positive drain.

---

## 4. Tier System (T1–T10) & Ordering

### 4.1 Exact Tier Formula (Sum of the 6 Core Attributes)

$$\text{Sum}_6 = \text{strMultiplier} + \text{skpMultiplier} + \text{defMultiplier} + \text{vitMultiplier} + \text{pwrMultiplier} + \text{eneMultiplier}$$

| Tier | 6-Attribute Sum Range | Progression Role & Reference Examples |
|---|---|---|
| **T1** | `< 10` | Starter / Innate / Stackable Buffs (`Gillian`, `Shikai`, `Halo Awakening`, `Kaioken x2–x20`, `UI Sign/Mastered`, `Visored Mask`) |
| **T2** | `10 <= sum < 20` | Progression I (`False SSJ`, `Second Form`, `Oozaru`, `Adjuchas`, `Bankai`, `Android Base`) |
| **T3** | `20 <= sum < 30` | Progression II (`SSJ`, `Third Form`, `Semi-Perfect`, `Kid Majin`, `Partial Fullbring`) |
| **T4** | `30 <= sum < 40` | Super / Mystic (`Ikari`, `SSJ2`, `Final Form`, `Perfect`, `Letzt Stil`, `Giant Namekian Univ.`) |
| **T5** | `40 <= sum < 50` | Advanced (`Human Overdrive`, `Frost Full Power`, `Super Namekian`, `SSJ Grade 3`, `Xeno`, `Mecha`) |
| **T6** | `50 <= sum < 60` | Ascended (`Fifth Form`, `SSJ3`, `Super Perfect`, `Super Majin`, `Fused Android`, `Shin Shiyoken`, `True Shikai`) |
| **T7** | `60 <= sum < 70` | Elite (`SSJ Hybrid`, `Golden Oozaru`, `Metal`, `Xeno FP`, `Complete Hollow`, `Vollstandig`, `Ultimate`) |
| **T8** | `70 <= sum < 80` | Divine / Supreme (`Chou Shiyoken`, `Super Fused Android`, `SSJ4`, `Ultra Perfect`, `Ultra Majin`, `Dark King`, `Kibito-Kai`) |
| **T9** | `80 <= sum < 90` | Legendary / Apex (`Metal-Core`, `SSJ Full Power`, `SSJ God Ritual`, `SSJ4 Full Power`, `Ultra Namekian`, `Horn of Salvation`) |
| **T10** | `>= 90` | Transcendent / Endgame Hardmode (`Sklaverei`, `Mugetsu`, `Beast`, `SSJ5`, `SSJ4 Ikari`, `Hyper Perfect`, `Supernova`, `Primal Majin`, `Grand Radiance`, `Lawless Light`, `True Ultra Instinct`) |

### 4.2 Tree & Stage Ordering
- Capsule Studio orders groups cleanly by `(min_tier, superforms_first, avg_sum6, skill_order)` so T1 trees always appear at the top and endgame T4–T10 trees appear below, while stages inside each tree follow ascending `unlockOnSkillLevel`.
- Use the **`T1-T10`** button or **`Order`** modal in the left sidebar to re-sort or manually arrange trees and stages at any time.

---

## 5. 3D Models, `form_parts`, and Volumetric Auras

1. **GeckoLib Character Bodies & `form_parts`:**
   - 216 bundled `.geo.json` character bodies across DragonMineZ and DMZ Ultra (`human`, `saiyan`, `namekian`, `frostdemon`, `bioandroid`, `majin`, `angel`, `makaijin`, `seiunjin`, `sekhari`, `shinjin`, `tuffle`, `yardrat`, `bleach_hollow`, `soulreaper`, `oozaru`, etc.).
   - Modular `form_parts` tables (`wings`, `masks`, `halos`, `horns`, `scarves`, `outfits`) with `"hair"` occlusion rules (`helmet`, `bald`, `fringe`) so blocky hair never clips through masks or helmets.
2. **Pure 3D Volumetric Auras (`dragonminez` & `dmzultra`):**
   - **DMZ Ultra `VolumeAuras` (`au3d_shell.fsh`, `au3d_ribbon.fsh`)**: Open flame columns (`flame`, `smooth`, `wisp`, `smoke`, `storm`), torso/face `frontClear`, procedural ground rings, and 3D branching bio-electric lightning arcs.
   - **DragonMineZ 3D Auras (`aura_god.fsh`, `aura_sparking.fsh`)**: Dual volumetric shells with droplet/sparking meshes and automatic `THREE.Box3` camera framing for standard `1.0x` fighters up to `3.8x` giant forms.

---

## 6. Passives, `mobEffects`, Shared Mastery & Item Costs

1. **Racial Passives (`character.json -> "racialSkill"`):**
   - **`DMZPassives+ 1.5.1`**: 8 configurable racial skills (`rage_mode`, `self_destruction`, `ki_master`, `long_reach`, `cold_blood`, `parasitism`, `ki_absorption`, `tenacity`) tuned in `config/DMZPassives+/dmzpassivesplus-common.toml`.
   - **`DMZRevamp 2.2.4`**: 7 revamp racial skills (`saiyanrevamp`, `humanrevamp`, `namekianrevamp`, `frostdemonrevamp`, `majinrevamp`, `bioandroidrevamp`, `glind`).
2. **Line Passives (`DMZUltra 0.6.2`):**
   - Configured in `config/dmzultra-common.toml` under `[linepassives]` (master toggle + 19 lineage passives).
3. **Per-Form Effects, Mastery Sharing & Item Costs (`FormConfig$FormData`):**
   - `mobEffects`: continuous potion/status effects active while transformed.
   - `outlineShader`: 3D glowing contour shader around the character.
   - `shareMasteryWith` / `shareMasteryMultiplier`: share mastery XP gained in this form with other forms in the same race (e.g. `0.5` = 50% shared).
   - `triggerItemCosts` / `durationItemCosts`: require or consume Minecraft / DMZ items (`dragonminez:*`, `dmzultra:*`, `minecraft:*`, `#forge:*`) when activating (`trigger`) or sustaining (`duration`) a transformation. Unchecking **Consume** makes the item act as a reusable required artifact/key.
4. **Cosmetic Layers (`DMZLayers 2.2.1`):**
   - Configured via `config/dmz_layers/*.json`.

---

## 7. Race Config Studio (`character.json` & `stats.json` — BETA), CS1 Share Codes & Non-Destructive Addons

1. **In-Game Effect of Race Config Studio Edits (verified against `dragonminez-2.2.1.jar`):**
   - **Immediate for all players after reload/restart:** `customModel`, `useVanillaSkin`, `hasGender`, `isLayered`, `headBones`, `racialSkill`, `hasSaiyanTail`, `auraType`, `auraType3D`, `aura3DStyle` (all 19 native shader fields), `defaultModelScaling`, `statScaling`, `baseHp5..sp5StmScaling`, `tpCostMultiplier`, and `tpGainMultiplier`.
   - **Character Creator initial defaults (new characters of that race):** `defaultBodyType`, `defaultHairType`, `defaultEyesType`, `defaultNoseType`, `defaultMouthType`, `defaultTattooType`, `defaultBodyColor..3`, `defaultHairColor`, `defaultEye1/2Color`, `defaultAuraColor`, and `baseStats`. Existing players retain their previously chosen appearance and starting points in player NBT until recreated or reset.
2. **Compact Share Codes (`CS1:`):**
   - Encodes selective form/race packages using zlib + URL-safe Base64 prefixed with `CS1:` (with anti-zip-bomb size guard on decode). Export via **Copy Share Code (CS1)** and import via **Paste Share Code (CS1)** or by pasting directly into the Import box.
3. **Studio-Only Addon Filtering:**
   - Toggling an addon in **DMZ Addons & Mods Manager** only hides or shows that addon's races, forms, models, items, and passive tabs inside Capsule Studio (saved in `capsule_studio_settings.json`). It never modifies or renames `.jar` files in the modpack's `mods/` directory.

---

## 8. Smart Auto-Balancing Engine, Scale-Aware `T1–T10` & Exact Revamp Mitigation (v2.5.0)

1. **3-Layer Composable Balance Engine (`dmz_balance_engine.py` + `assets/balance_engine_data.json`):**
   - Composes **Content Pack** (`vanilla`, `sparking`, `ultra`, `custom`) × **Combat Overhaul** (`standard`, `revamp`) × **Difficulty** (`challenging_fair`, `hardcore_tactical`, `balanced_power_fantasy`).
   - Enforces quadratic **Effective Power** parity (`AvgOffense × DEF × SpeedFactor × PassiveFactor`) by scaling each combat stat by `1 / sqrt(PassiveFactor)`, preserving racial archetypes and enforcing tree monotonicity (`AvgStat(Lv+1) >= AvgStat(Lv) * 1.08`).
   - Locks `maxStatsMultiplier = 1.0` in `+ Revamp` presets, compresses stackable overlays to safe multiplicative bands, preserves intentional negative Ki regeneration (`Metal` / `Metal-Core`) with a `0.90x` autonomy tax, and preserves priceless/event TP locks (`<= 0`, `None`, `SkillLv >= 99`, `>= 100M`, or sentinels `[9999999, 99999999, 999999999, 2147483647]`).
2. **Scale-Aware `T1–T10` Badges:**
   - Sidebar, Inspector, and Batch filters classify forms across `T1..T10` using the active `Standard` vs. `Revamp` `Avg4` tier midpoints from `assets/balance_engine_data.json` (with automatic dynamic ceiling expansion and standalone `.json` scale inference) so Revamp forms distribute cleanly across `T1–T10` without saturating at `T10`.
3. **Exact DMZ Revamp 2.2.4 Damage Mitigation (`StatsDataFormMitigationMixin.java`):**
   - When `config/dmzrevamp/formMitigation.json` is enabled, the 20 TPS simulator computes live damage reduction from `combinedDef = formDef * stackDef`, the average of active influences (`masteryInfluence`, `currentKiInfluence`, `currentHealthInfluence`, `currentStaminaInfluence`), `divisor = min(1 + (combinedDef - 1) * influence * formDivisorMulti, 1 / (1 - FormReductionCap))`, and `DMG Red = (1 - 1 / divisor) * 100%`.
