# Capsule Studio — Dragon Mine Z Transformation Studio (v2.4)

<div align="center">
  <img src="assets/capsule_logo.png" alt="Capsule Studio Logo" width="180" style="border-radius: 24px;" />
  <h3>The Visual Transformation, Race, Passive &amp; 3D Studio for Dragon Mine Z (Minecraft 1.20.1 Forge)</h3>
</div>

[![Minecraft 1.20.1](https://img.shields.io/badge/Minecraft-1.20.1_Forge-555555?style=flat&logo=minecraft)](https://files.minecraftforge.net/)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12+-blue?style=flat&logo=python)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows_x64-0078D6?style=flat&logo=windows)](https://github.com/)

**Capsule Studio** is a standalone desktop visual editor, 3D previewer, and balancing suite for **Dragon Mine Z (DMZ)** and its core reference ecosystem (**DragonMineZ 2.2.1**, **DMZ Ultra 0.6.2**, **DMZ Revamp 2.2.4**, **DMZPassives+ 1.5.1**, and **DMZLayers 2.2.1**) in Minecraft 1.20.1 Forge.

---

## Bilingual Support (English Default / Português)

Capsule Studio launches in **English by default** and supports instant one-click toggling (`EN / PT`) in the top bar. Every tab, modal, button, addon status badge, and dynamic race name updates live.

---

## Key Features

### 1. Real 3D GeckoLib Viewport & Volumetric Shaders
- Renders authentic `.geo.json` bodies, multi-layer skins, hair presets, Saiyan/Arcosian/Oozaru tails, modular `form_parts` (wings, masks, halos, scarves), and outline shaders.
- **Pure 3D Volumetric Auras**: `DMZ Ultra 0.6.2` 3D `VolumeAuras` (`au3d_shell.fsh`) and `DragonMineZ 2.2.1` 3D Auras (`aura_god.fsh` / `aura_sparking.fsh`) hugging the fighter silhouette, plus branching bio-electric 3D lightning sparks.

### 2. Universal Importer, Verification Popup, Granular Merge & Staging Dock
- **Verification Popup**: Imports full packages (Races + Forms) or raw DMZ `.json` files, scanning for New Races, Existing Races, New Forms, and ID Conflicts before applying.
- **Granular Merge**: When matching Race/Form IDs exist, choose **Merge Selected Fields Only**, **Overwrite**, **Ignore / Keep Existing**, or **Rename**, with independent checkboxes for Attributes, TP & Progression, Drains & Mastery, Visual & 3D, Passives & Item Costs, Requirements & Sagas, and Race Defaults (e.g., merge stats while keeping your custom visuals).
- **Staging Dock (`Allocate All` + `Clear Dock`)**: Allocate individually into existing or `+ New Race Tab...` and custom `.json` filenames (blank defaults to `customforms.json`), or batch-allocate everything either into original Race/`.json` IDs or into a single target.

### 3. Complete Requirements, Sagas, Passives & 20 TPS Drain Simulator
- Grouped **Required Saga & Quest (`saga_id:quest_num`)** dropdown, cross-tree **Prior Form (`group.form`)** & `formRequisiteType` (`all`/`any`), **Incompatible Forms**, **Mastery Unlocks** (`unlockOnMastery`, `stackOnMastery`, `allowFreeTransformOnMastery`, `otherworldTimeDrainMastered`), and interactive `triggerItemCosts` / `durationItemCosts`.
- **Passives Studio**: Edit `character.json` `racialSkill`, `dmzpassivesplus-common.toml`, and `dmzultra-common.toml` `[linepassives]`.
- **20 TPS Combat & Drain Simulator**: Live HP/KI/STM autonomy calculation with Mastery & Kaioken/Stack scaling and negative-drain regeneration.

### 4. Auto-Detect Modpacks, Reference Addons Manager & Safe Backups
- **1-Click Instance Auto-Detect**: Automatically locates CurseForge, PrismLauncher, Modrinth, MultiMC, ATLauncher, GDLauncher, and `.minecraft` DragonMineZ configs.
- **Reference Addons Manager**: Cleanly lists and toggles (`.jar` ↔ `.jar.disabled`) the 5 supported DMZ reference mods (`dragonminez`, `dmzultra`, `dmzrevamp`, `dmz_passives_plus`, `dmzlayers`).
- **Surgical Diff-Only Writes & `.dmzultra_hash` Sync**: Atomic writes with automatic ZIP backups, clean restore points, and SHA-256 hash updates.

---

## Running & Building

### Standalone Windows Executable
1. Download **`CapsuleStudio.exe`** from Releases.
2. Double-click `CapsuleStudio.exe` and click **Folders** to auto-detect or browse your `config/dragonminez` folder.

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
