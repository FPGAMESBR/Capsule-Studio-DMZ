# Capsule Studio — Dragon Mine Z Transformation Studio (v2.4.1)

<div align="center">
  <img src="assets/capsule_logo.png" alt="Capsule Studio Logo" width="180" style="border-radius: 24px;" />
  <h3>The Visual Transformation, Custom Race, Passive &amp; 3D Studio for Dragon Mine Z (Minecraft 1.20.1 Forge)</h3>
</div>

[![Minecraft 1.20.1](https://img.shields.io/badge/Minecraft-1.20.1_Forge-555555?style=flat&logo=minecraft)](https://files.minecraftforge.net/)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12+-blue?style=flat&logo=python)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows_x64-0078D6?style=flat&logo=windows)](https://github.com/FPGAMESBR/Capsule-Studio-DMZ/releases)

**Capsule Studio** is a standalone Windows desktop visual editor, real-time 3D GeckoLib previewer, custom race builder, and balancing suite for **Dragon Mine Z (DMZ)** and its core reference ecosystem (**DragonMineZ 2.2.1**, **DMZ Ultra 0.6.2**, **DMZ Revamp 2.2.4**, **DMZPassives+ 1.5.1**, and **DMZLayers 2.2.1**) in Minecraft 1.20.1 Forge.

---

## Bilingual Interface (English Default / Português)

Capsule Studio launches in **English by default** and supports instant one-click toggling (`EN / PT`) in the top bar. Every panel, modal, tooltip, dynamic race name, saga name, and toast switches immediately.

---

## Key Features (v2.4.1)

### 1. Real 3D GeckoLib Viewport, Categorized Model Picker & Volumetric Auras
- Renders authentic `.geo.json` bodies, multi-layer skins, hair presets, tails, modular `form_parts` (wings, masks, halos, scarves), and outline shaders.
- **Categorized 3D Character Model Picker**: Choose any in-game `.geo.json` model (`customModel`) organized by race category (with automatic recommendations for the selected race) when creating **Custom Races**, **New Forms**, or **Cloning** existing forms.
- **Pure 3D Volumetric Auras**: `DMZ Ultra 0.6.2` 3D `VolumeAuras` (`au3d_shell.fsh`) and `DragonMineZ 2.2.1` 3D Auras (`aura_god.fsh` / `aura_sparking.fsh`) plus branching 3D lightning sparks.

### 2. Custom Playable Race Creator & Form Cloning
- **+ New Race**: Generates valid `character.json`, `stats.json`, and initial `forms/*.json` on Apply so newly designed races are playable directly in-game.
- **Form Clone**: Clones any existing form with custom 3D appearance unlocked, leaving original vanilla/modpack forms untouched.

### 3. Smart Import, Linked Save JSON, Staging Dock & Visual Drag-and-Drop
- **Direct Import + Linked Save**: Importing a JSON loads it directly into the workspace and remembers its source file path so **Save JSON** updates the linked file cleanly.
- **Smart Modpack Connection**: When connecting a live modpack after editing an imported JSON, Capsule Studio diffs all forms (zero false positives) and lets you send **Only New & Different Forms**, **All Imported Forms**, or **Discard & Open Clean** to the **Staging Dock**.
- **Visual Drag-and-Drop Allocation**: Drag staged forms directly onto any race tree or target form on the left to merge, overwrite, or insert below visually — or use **Allocate All** / **Clear Dock**.

### 4. 2-Step 800-Quest Saga Selector, Item Picker, Passives & 20 TPS Combat Simulator
- **2-Step Saga & Mission Selector**: Browse all **62 sagas / 800+ real quests** (even offline without a modpack connected) by picking the Saga first, then the Mission dropdown or Quest `#`.
- **Shared Mastery & Item Costs Pickers**: Interactive **Pick Forms...** checklist for `shareMasteryWith` and searchable **Browse Items...** modal with **1,450+ real Minecraft & DMZ items/tags** for `triggerItemCosts` / `durationItemCosts`.
- **20 TPS Drain & Stack Simulator**: Live HP/KI/STM autonomy calculation with **Class Scaling** (auto-detects both DMZ Revamp and Vanilla DMZ), **Mastery** slider, and interactive **Stack Picker Modal** (test Kaioken, UI, Ultra Ego, Visored Mask, etc. live).
- **Advanced Batch Balancing Studio**: Filter by race, tier, or search query, select specific transformations, and apply 7 configurable balancing rules with instant Undo (`Ctrl+Z`).

### 5. Built-in GitHub Update Checker, Addons Manager & Safe Backups
- **Live Update Badge**: Checks GitHub Releases automatically and highlights in glowing emerald when a newer version is available, with formatted Markdown release notes.
- **Reference Addons Manager & Atomic Backups**: Toggle DMZ reference `.jar` mods, inspect diffs before applying, create automatic `.zip` restore backups, and keep `.dmzultra_hash` in sync.

---

## Project Structure

```text
Capsule-Studio-DMZ/
├── dmz_form_editor_gui.py          # Desktop WebView GUI & local HTTP API server (entry point)
├── dmz_form_editor_core.py         # Core logic, validation, stats/drain math, staging & diff engine
├── dmz_form_editor_io.py           # Modpack/JSON I/O, surgical diff-only writes, passives & backups
├── dmz_form_editor_sagas.py        # Bilingual Sagas (62 sagas / 800+ quests) & DMZ/Vanilla items catalog
├── balance_all_races.py            # Hardmode T1–T10 balancing rules
├── extract_dmz_bundled_assets.py   # Reference asset extractor for offline cache
├── assets/                         # HTML/CSS/JS frontend, Three.js 3D engine & bundled cache
├── docs/
│   └── TRANSFORMATION_GUIDE.md     # Complete technical reference (formulas, tiers, validators, passives)
├── test_dmz_form_editor.py         # Automated pytest suite
├── CapsuleStudio.spec              # PyInstaller build specification
└── README.md
```

For full technical details on formulas, `FormValidator` ranges, T1–T10 tiers, passives, and shaders, see **[docs/TRANSFORMATION_GUIDE.md](docs/TRANSFORMATION_GUIDE.md)**.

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
