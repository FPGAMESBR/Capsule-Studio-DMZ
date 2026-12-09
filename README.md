# Capsule Studio — Dragon Mine Z Transformation Studio (v2.5.1)

<div align="center">
  <img src="assets/capsule_logo.png" alt="Capsule Studio Logo" width="180" style="border-radius: 24px;" />
  <h3>The Visual Transformation, Custom Race, Passive &amp; 3D Studio for Dragon Mine Z (Minecraft 1.20.1 Forge)</h3>
</div>

[![Minecraft 1.20.1](https://img.shields.io/badge/Minecraft-1.20.1_Forge-555555?style=flat&logo=minecraft)](https://files.minecraftforge.net/)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12+-blue?style=flat&logo=python)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows_x64-0078D6?style=flat&logo=windows)](https://github.com/FPGAMESBR/Capsule-Studio-DMZ/releases)

**Capsule Studio** is a standalone Windows desktop visual editor, real-time 3D GeckoLib previewer, custom race builder, and data-driven balancing suite for **Dragon Mine Z (DMZ)** and its full ecosystem (**DragonMineZ 2.2.1**, **DMZ: Sparking 1.5.1**, **DMZ Ultra 0.7.0**, **DMZ Revamp 2.2.4**, **DMZPassives+ 1.5.1**, and **DMZLayers 2.2.1**) in Minecraft 1.20.1 Forge.

---

## Bilingual Interface (English Default / Português)

Capsule Studio launches in **English by default** and supports instant one-click toggling (`EN / PT`) in the top bar. Every panel, modal, tooltip (`?`), dynamic race name, saga name, and toast switches immediately.

---

## Key Features (v2.5.1)

> **v2.5.1 Security & Import Hardening Update:**
> - **Hardened `CS1:` Share Codes & Import Security**: Added pre-decode raw size cap (`3 MB`), bounded post-`flush()` decompression limit (`2 MiB` anti-zip-bomb), strict rejection of non-finite JSON constants (`NaN`/`Infinity`), import cardinality caps (`<= 250 races` / `<= 5,000 forms`), strict hex color validation (blocking CSS injection), backend numeric sanitization of imported `stats.json` race blocks, and DOM XSS protection in `+ New Race` preset summary & stage badges.
> - **Drag-and-Drop JSON Linking & Clear Paths Fixes**: Dragging and dropping a `.json` file onto the Import drop zone now automatically links its disk path (via native WebView2 `CoreWebView2File` + deterministic SHA-256 verification) so **Save JSON (`Ctrl+S`)** writes directly back to it; **Clear Paths** cleanly resets configured paths, Undo/Redo stacks, and stale Inspector state.

### 0. Smart Auto-Balancing Engine (3-Layer Composable Architecture) & DMZ Sparking 1.5.1 Support
- **3-Layer Composable Presets (`Content Pack × Combat Overhaul × Difficulty`)**: Automatically detects and balances **Vanilla Core (2.2.1)**, **DMZ: Sparking (1.5.1)**, **DMZ: Ultra (0.7.0)**, and hybrid packs across **Standard DMZ** or **DMZ Revamp 2.2.4** curves with 3 difficulty profiles (*Challenging & Fair*, *Hardcore Tactical*, *Balanced Power Fantasy*).
- **Quadratic Effective Power & Racial Passive Tax**: Evaluates real combat parity (`AvgOffense × DEF × SpeedFactor × PassiveFactor`) using `sqrt(PassiveFactor)` per combat stat, preserving racial archetypes (including **Human Android** across `androidforms`, `hellfusion`, and `majincells`) within `±12%` cross-race parity per tier.
- **Built-In Safety Guardrails & Diff Preview**: Interactive 7-column **Before → After Diff Preview** with clickable alert badges (`MONOTONICITY_FIXED`, `REVAMP_SCALE_UPLIFTED`, `ZERO_DRAIN_TAXED`, `STACK_COMPRESSED`, `NEGATIVE_KI_DRAIN`, `KAIOKEN_NO_HP_DRAIN`, `PRICELESS_TP_LOCKED`), strict tree monotonicity (`>= +8%` per stage), automatic preservation of intentional negative Ki regeneration (`Metal` / `Metal-Core`) and priceless/event TP locks (`-1`, `0`, `SkillLv >= 99`, sentinel values like `2147483647`), optional `Normalize Minor / Crossover Races` toggle, full `Ctrl+Z` Undo support, and **100% preservation of visual/shader metadata**.
- **Hardened Legacy Manual / Custom Rules Tab**: All 7 manual batch fine-tuning rules preserved in a secondary tab, upgraded with the same priceless TP and negative-drain safety guards.
- **Scale-Aware `T1–T10` Badges & Upgraded 20 TPS 3D Simulator**: Sidebar, Inspector, and Batch filters automatically adapt `T1–T10` tier thresholds to `Standard` vs. `Revamp` scales (including standalone `.json` files with no modpack connected). The real-time 20 TPS simulator now displays live **`Effective Power (EP)`**, exact **DMZ Revamp `formMitigation.json`** damage reduction (reacting live to Mastery and current Ki), **`zeroDmzHealthDrain = true`** handling for DMZ Ultra, and `formStackable` / `incompat` stack guards.

### 1. Real 3D GeckoLib Viewport, DMZ Ultra 0.7.0 Assets & Volumetric Auras
- Renders authentic `.geo.json` bodies, multi-layer skins, 3D hair presets (with corrected sideburn UVs and sRGB color calibration), tails, modular `form_parts` (wings, masks, halos, scarves, Jujutsu Kaisen & Bleach accessories), outline shaders, `SolarisSmoke`, and `TimeHalo`.
- **DMZ Ultra 0.7.0 Ready**: Full bundled 3D asset coverage including **Jujutsu Kaisen** (`jjk_sorcerer`, `jjk_sukuna_king`, curses, shikigami, saga NPCs, JJK flame aura frames) and **Bleach** ranks/models, plus fixed Universal & Stack preview models.
- **Perceptible 3D Scale Reference**: Automatic 1.0x reference silhouette and live scale badge so enlarged and giant transformations are immediately visible in the 3D stage.
- **Categorized 3D Character Model Picker**: Browse any in-game `.geo.json` model (`customModel`) organized by race category when creating or editing races, new forms, or clones.

### 2. Custom Race Creator (`+ New Race`) & Race Config Studio (`Edit Race`) — **BETA**
> **Beta Notice:** The **Custom Race Creator (`+ New Race`)** and **Race Config Studio (`Edit Race`)** are currently in **BETA**. Always keep automatic backups enabled and test edited or newly created races in-game after clicking **Apply**.

- **Live 3D Character & `aura3DStyle` Preview**: Interactive 3D viewport inside both **+ New Race** and **Edit Race** updates live as you adjust the 3D model, skin/hair/eye/aura colors, hair preset (`0–28`), tail, body scale, or any of the **19 native `aura3DStyle` shader sliders** (with 6 one-click Aura Presets: *Classic Kakarot*, *Divine God*, *Berserker Storm*, *Ultra Instinct*, *Destroyer Ego*, *Calm Ki*).
- **Guided Controls & `?` Tooltips**: Human-readable dropdowns for hair/body/eyes/nose/mouth/tattoo presets, smart **Racial Skill** picker with passive descriptions, and bilingual `?` help tooltips on every field.
- **Live Stat Progression & Balance Simulator (`stats.json`)**: Previews real Melee/Ki DMG, Defense, Max HP, Max Ki, HP Regen/5s, and TP Speed at **Base (Lv 1)**, **Mid (100 pts)**, and **Late (500 pts)** with a **Power Balance** indicator against your modpack average, 6 one-click **Copy Baseline** buttons, and automatic per-race backup & 1-click restore.

### 3. Guided New Transformation Wizard & Form Line Generator
- **+ New Form Wizard**: Simple 4-step creator with bilingual `?` tooltips on every field, Name → ID auto-slug, quick TP chips, 1-click Power Tier presets (`T1–T9`), safe default drains, live Tier/BP/Drain safety bar, classic Dragon Ball visual presets + Color Pickers, and a Step 4 summary card.
- **Form Line Generator**: Generate complete 2–10 stage progression lines in one flow with interpolated colors, BP multipliers, TP costs, and drains.
- **DMZ 2.2.1 Native Form Fields**: Full support for `keepBaseFormHeadBones`, `transformationAnimation`, `forcedHairCode`, `extraFormLayer/Color`, and `extraAuraLayer/Color/Type`.

### 4. Compact `CS1:` Share Codes, Smart Import & Upgraded Staging Dock
- **CS1 Share Codes (Export & Import)**: Export any selection as a compact compressed `CS1:...` code for Discord/chat (`Copy Share Code (CS1)`), and import it back with one click using **`Paste Share Code (CS1)`** inside the Import modal.
- **Smart Import + Linked Save JSON**: Import JSON packages or raw DMZ files, verify conflicts, link source files for **Save JSON**, or stage items safely.
- **Upgraded Staging Dock**: Centered, expandable drawer with live search, race filter, status pills (`All` / `NEW` / `DIFF` / `EXISTS` / `SAME`), grouped view with 1-click **Allocate Group** / **Remove Group**, bulk conflict policy, and visual drag-and-drop onto any race tree.

### 5. Exact Vanilla vs. Addon Detection, Universal Search, Passives, Sagas & 20 TPS Simulator
- **Automatic Addon Detection & Export Metadata (Modpack & JSON-Only Mode)**: Detects `DragonMineZ 2.2.1 (Core)`, `DMZ: Sparking 1.5.1`, `DMZ Ultra 0.7.0`, `DMZ Revamp`, `DMZ Passives+`, and `DMZ Layers+` both from your Minecraft `mods/` folder **and directly from imported JSON packages** (cleanly separating shared expansion trees so Sparking-only packs never trigger false Ultra detections), and automatically embeds `capsule_studio_version`, `mods_summary`, and `required_mods_and_addons` at the top of every exported `.json`.
- **Locale-Safe Decimals (`.` and `,`) & Realism Mode Warning**: Every decimal input accepts both US dot (`4.5`) and BR/EU comma (`4,5`), formats display automatically per selected UI language (`EN` = `.`, `PT` = `,`), and always writes standard RFC-8259 JSON floats. Applying edits to a modpack includes an explicit **DragonMineZ Realism Mode** notice & confirmation so users know not to let Realism Mode overwrite custom configs on first world creation.
- **Non-Destructive Studio Addon Gating**: Toggle detected addons ON/OFF **strictly inside Capsule Studio** without ever renaming or touching `.jar` files. Pure Vanilla **DragonMineZ 2.2.1** instances cleanly display only the **7 Core races** (including `Glind`), **9 Core sagas**, native `OutlineShader`, Core racial skills, and Vanilla/DMZ items with zero addon leaks.
- **Universal Accent-Insensitive Search & Filters**: Live search across the sidebar tree (`#treeSearchInput` with clear button & `Escape`), Staging Dock, Export modal, Batch Balance, Model Picker, Simulator Stack Picker, Item Picker, and Share Mastery Picker.
- **2-Step Saga Selector, Item Picker & 20 TPS Simulator**: Browse up to 62 sagas / 800+ quests (scoped to active addons) and 1,450+ Minecraft & DMZ items/tags for `triggerItemCosts` / `durationItemCosts`, plus real-time 20 TPS HP/KI/STM simulation, 7 batch balancing rules, atomic `.zip` backups, and built-in GitHub Update Checker.
- **Ready-to-Use Balancing Presets**: Download **`capsule_studio_forms_Vanilla.json`** (pure DMZ 2.2.1 Vanilla), **`capsule_studio_forms_EASY_v0.7.json`**, or **`capsule_studio_forms_HARD_v0.7.json`** (DMZ Ultra 0.7.0 + Revamp) directly from [GitHub Releases](https://github.com/FPGAMESBR/Capsule-Studio-DMZ/releases).

---

## Project Structure

```text
Capsule-Studio-DMZ/
├── dmz_form_editor_gui.py          # Desktop WebView GUI & local HTTP API server (entry point)
├── dmz_balance_engine.py           # 3-layer Smart Auto-Balancing Engine, Auto-Match & Revamp mitigation reader
├── dmz_form_editor_core.py         # Core logic, validation, CS1 share codes, stats/drain math & staging
├── dmz_form_editor_io.py           # Modpack/JSON I/O, surgical diff-only writes, passives & backups
├── dmz_form_editor_sagas.py        # Bilingual Sagas (62 sagas / 800+ quests) & DMZ/Vanilla items catalog
├── balance_all_races.py            # Hardmode T1–T10 balancing rules
├── extract_dmz_bundled_assets.py   # Reference asset extractor for offline cache
├── assets/                         # HTML/CSS/JS frontend, balance_engine_data.json, Three.js 3D engine & cache
├── docs/
│   └── TRANSFORMATION_GUIDE.md     # Complete technical reference (formulas, tiers, validators, passives)
├── test_dmz_form_editor.py         # Automated pytest suite (98 tests)
├── CapsuleStudio.spec              # PyInstaller build specification
└── README.md
```

For full technical details on formulas, `FormValidator` ranges, T1–T10 tiers, race configs, passives, and shaders, see **[docs/TRANSFORMATION_GUIDE.md](docs/TRANSFORMATION_GUIDE.md)**.

---

## Running & Building

### Standalone Windows Executable
1. Download **`CapsuleStudio.exe`** from [GitHub Releases](https://github.com/FPGAMESBR/Capsule-Studio-DMZ/releases).
2. Double-click `CapsuleStudio.exe` and click **Choose Folder** in the left panel to auto-detect or select your `config/dragonminez` folder.

### From Source
```bash
pip install pytest pywebview
python -m pytest test_dmz_form_editor.py -v
python dmz_form_editor_gui.py
```

### Build `CapsuleStudio.exe`
```bash
python -m PyInstaller CapsuleStudio.spec --noconfirm --clean
# Output: dist/CapsuleStudio.exe
```

---

## License & Author

Licensed under the **MIT License** ([LICENSE](LICENSE)).  
Developed by **FPGAMESBR** — *Dragon Mine Z: Definitive Edition Team*.
