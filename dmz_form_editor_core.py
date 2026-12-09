"""Core engine for reading, editing, and syncing Dragon Mine Z transformations.

Follows strict immutability (never mutates input dictionaries in-place) and
path-boundary validation against Path Traversal.
"""

from __future__ import annotations

import base64
import copy
import math
import os
import re
import secrets
import zlib
from typing import Any


class SecurityPathError(ValueError):
    """Raised when a target path escapes allowed root directories."""


import json
from pathlib import Path


def detect_environment_paths() -> dict[str, str]:
    """Dynamically discover DMZ modpack configs, instances, and JSON files.

    Checks capsule_studio_settings.json first, then scans standard launcher directories
    (CurseForge, .minecraft, PrismLauncher, Modrinth, ATLauncher, Desktop)
    without any hardcoded usernames or fixed paths.
    """
    user_home = Path.home()
    appdata_str = os.environ.get("APPDATA", "")
    appdata = Path(appdata_str) if appdata_str else None

    # 1. Check local settings file (capsule_studio_settings.json or dmz_editor_settings.json)
    app_dir = Path(__file__).resolve().parent
    for s_name in ("capsule_studio_settings.json", "dmz_editor_settings.json"):
        s_file = app_dir / s_name
        if s_file.is_file():
            try:
                with open(s_file, "r", encoding="utf-8") as fh:
                    cfg_data = json.load(fh)
                saved_dmz = cfg_data.get("dmz_config_dir") or cfg_data.get("last_dmz_config_dir") or ""
                saved_json = cfg_data.get("desktop_json_path") or cfg_data.get("last_desktop_json") or ""
                if saved_dmz and os.path.isdir(saved_dmz):
                    inst = str(Path(saved_dmz).parent.parent) if "config" in saved_dmz else str(Path(saved_dmz).parent)
                    return {
                        "instance_dir": inst if os.path.isdir(inst) else "",
                        "dmz_config_dir": str(Path(saved_dmz).resolve()),
                        "desktop_dir": str(user_home / "Desktop"),
                        "desktop_json": str(Path(saved_json).resolve()) if saved_json and os.path.isfile(saved_json) else "",
                        "instance_json": os.path.join(saved_dmz, "todas_as_transformacoes.json"),
                    }
            except Exception:
                pass

    # 2. Dynamic launcher roots
    launcher_roots = [
        user_home / "curseforge" / "minecraft" / "Instances",
        appdata / ".minecraft" if appdata else None,
        user_home / ".minecraft",
        appdata / "PrismLauncher" / "instances" if appdata else None,
        user_home / ".local" / "share" / "PrismLauncher" / "instances",
        appdata / "ModrinthApp" / "profiles" if appdata else None,
        user_home / "ATLauncher" / "instances",
        user_home / "Desktop",
    ]

    detected_configs: list[Path] = []
    for root in launcher_roots:
        if not root or not root.is_dir():
            continue
        # Direct check
        direct_cfg = root / "config" / "dragonminez"
        if direct_cfg.is_dir():
            detected_configs.append(direct_cfg)
        # Search immediate subfolders (instance folders)
        try:
            for sub in root.iterdir():
                if sub.is_dir():
                    c1 = sub / "config" / "dragonminez"
                    if c1.is_dir():
                        detected_configs.append(c1)
                    c2 = sub / ".minecraft" / "config" / "dragonminez"
                    if c2.is_dir():
                        detected_configs.append(c2)
        except Exception:
            pass

    # Sort candidates preferring "definitive" / "dragon mine z", then richer/newer configs (e.g. 0.7.0 JJK)
    chosen_cfg = ""
    chosen_inst = ""
    if detected_configs:
        def _score(p: Path) -> tuple[int, int, float]:
            name = str(p).lower()
            sc = 0
            if "definitive" in name:
                sc += 10
            if "dragon mine z" in name:
                sc += 5
            races_p = p / "races"
            forms_p = p / "forms"
            entry_count = 0
            latest_mt = 0.0
            try:
                if races_p.is_dir():
                    entry_count += sum(1 for d in races_p.iterdir() if d.is_dir())
                    latest_mt = max(latest_mt, races_p.stat().st_mtime)
                if forms_p.is_dir():
                    form_files = [f for f in forms_p.glob("*.json") if f.is_file()]
                    entry_count += len(form_files)
                    for ff in form_files:
                        latest_mt = max(latest_mt, ff.stat().st_mtime)
            except OSError:
                pass
            return (sc, entry_count, latest_mt)

        detected_configs.sort(key=_score, reverse=True)
        best = detected_configs[0]
        chosen_cfg = str(best.resolve())
        # infer instance dir
        p_parent = best.parent
        if p_parent.name.lower() == "config":
            chosen_inst = str(p_parent.parent.resolve())
        else:
            chosen_inst = str(p_parent.resolve())

    # 3. Detect desktop / transformed JSON
    desktop_dir = user_home / "Desktop"
    chosen_json = ""
    json_candidates = [
        desktop_dir / "Dragon_Mine_Z_Transformacoes.json",
        desktop_dir / "dmz_transformations_guide.json",
    ]
    for jc in json_candidates:
        if jc.is_file():
            chosen_json = str(jc.resolve())
            break

    inst_json = os.path.join(chosen_cfg, "todas_as_transformacoes.json") if chosen_cfg else ""

    return {
        "instance_dir": chosen_inst,
        "dmz_config_dir": chosen_cfg,
        "desktop_dir": str(desktop_dir) if desktop_dir.is_dir() else "",
        "desktop_json": chosen_json,
        "instance_json": inst_json if os.path.isfile(inst_json) else "",
    }


_DETECTED_PATHS = detect_environment_paths()

DEFAULT_INSTANCE_DIR = _DETECTED_PATHS["instance_dir"]
DEFAULT_DMZ_CONFIG_DIR = _DETECTED_PATHS["dmz_config_dir"]
DEFAULT_DESKTOP_DIR = _DETECTED_PATHS["desktop_dir"]
DEFAULT_DESKTOP_JSON = _DETECTED_PATHS["desktop_json"]
DEFAULT_INSTANCE_JSON = _DETECTED_PATHS["instance_json"]

RACE_FRIENDLY_NAMES: dict[str, str] = {
    "saiyan": "Saiyajin (Saiyan)",
    "human": "Humano (Human)",
    "namekian": "Namekuseijin (Namekian)",
    "frostdemon": "Demônio do Gelo (Frost Demon)",
    "bioandroid": "Bio-Androide (Bio-Android)",
    "majin": "Majin (Buu)",
    "glind": "Glind",
    "angel": "Anjo (Angel)",
    "android": "Androide (Android)",
    "fullbringer": "Fullbringer (Bleach)",
    "half_saiyan": "Meio-Saiyajin (Half-Saiyan)",
    "jjk_sorcerer": "Feiticeiro Jujutsu (JJK Sorcerer)",
    "kai": "Shin-jin / Kaioh (Kai)",
    "konatsian": "Konatsiano (Konatsian)",
    "makaijin": "Makaijin (Reino dos Demônios)",
    "seiunjin": "Seiunjin (Povo Nebulosa)",
    "sekhari": "Sekhari",
    "shadow_dragon": "Dragão Maligno (Shadow Dragon)",
    "soulreaper": "Shinigami (Soul Reaper / Bleach)",
    "shinjin": "Shinjin (Supremo Kaioh)",
    "sphinxian": "Sphinxian (Deus da Destruição)",
    "taimujin": "Taimujin (Viajante do Tempo)",
    "tapion": "Guerreiro Espadachim Konatsiano (Tapion)",
    "tuffle": "Tsufurujin (Tuffle)",
    "yardrat": "Yardratiano (Yardrat)",
    "wizard": "Mago / Feiticeiro (Wizard)",
    "alien": "Alienígena (Alien)",
}

RACE_FRIENDLY_NAMES_BILINGUAL: dict[str, dict[str, str]] = {
    "saiyan": {"pt": "Saiyajin (Saiyan)", "en": "Saiyan"},
    "human": {"pt": "Humano (Human)", "en": "Human"},
    "namekian": {"pt": "Namekuseijin (Namekian)", "en": "Namekian"},
    "frostdemon": {"pt": "Demônio do Gelo (Frost Demon)", "en": "Frost Demon"},
    "bioandroid": {"pt": "Bio-Androide (Bio-Android)", "en": "Bio-Android"},
    "majin": {"pt": "Majin (Buu)", "en": "Majin"},
    "glind": {"pt": "Glind", "en": "Glind"},
    "angel": {"pt": "Anjo (Angel)", "en": "Angel"},
    "android": {"pt": "Androide (Android)", "en": "Android"},
    "bleach_hollow": {"pt": "Hollow (Bleach)", "en": "Hollow (Bleach)"},
    "bleach_quincy": {"pt": "Quincy (Bleach)", "en": "Quincy (Bleach)"},
    "cerealian": {"pt": "Cerealiano (Cerealian)", "en": "Cerealian"},
    "demon": {"pt": "Demônio (Demon)", "en": "Demon"},
    "fullbringer": {"pt": "Fullbringer (Bleach)", "en": "Fullbringer (Bleach)"},
    "half_saiyan": {"pt": "Meio-Saiyajin (Half-Saiyan)", "en": "Half-Saiyan"},
    "heeter": {"pt": "Heeter", "en": "Heeter"},
    "jjk_sorcerer": {"pt": "Feiticeiro Jujutsu (JJK Sorcerer)", "en": "Jujutsu Sorcerer"},
    "kai": {"pt": "Shin-jin / Kaioh (Kai)", "en": "Core Person / Kai"},
    "konatsian": {"pt": "Konatsiano (Konatsian)", "en": "Konatsian"},
    "makaijin": {"pt": "Makaijin (Reino dos Demônios)", "en": "Makaijin (Demon Realm)"},
    "seiunjin": {"pt": "Seiunjin (Povo Nebulosa)", "en": "Seiunjin (Nebula People)"},
    "sekhari": {"pt": "Sekhari", "en": "Sekhari"},
    "shadow_dragon": {"pt": "Dragão Maligno (Shadow Dragon)", "en": "Shadow Dragon"},
    "shinjin": {"pt": "Shinjin (Supremo Kaioh)", "en": "Shinjin (Core Person)"},
    "soulreaper": {"pt": "Shinigami (Soul Reaper / Bleach)", "en": "Soul Reaper (Bleach)"},
    "sphinxian": {"pt": "Sphinxian (Destruidor)", "en": "Sphinxian"},
    "taimujin": {"pt": "Taimujin (Viajante do Tempo)", "en": "Taimujin (Time Traveler)"},
    "tapion": {"pt": "Guerreiro Espadachim Konatsiano (Tapion)", "en": "Konatsian Swordsman (Tapion)"},
    "tuffle": {"pt": "Tsufurujin (Tuffle)", "en": "Tuffle"},
    "yardrat": {"pt": "Yardratiano (Yardrat)", "en": "Yardrat"},
    "wizard": {"pt": "Mago / Feiticeiro (Wizard)", "en": "Wizard / Sorcerer"},
    "alien": {"pt": "Alienígena (Alien)", "en": "Alien"},
}


def resolve_race_friendly_name(race_id: str, lang: str = "pt") -> str:
    """Return bilingual friendly name for known races or format unknown races cleanly (50+ races support)."""
    r_low = str(race_id or "").strip().lower()
    if r_low in RACE_FRIENDLY_NAMES_BILINGUAL:
        entry = RACE_FRIENDLY_NAMES_BILINGUAL[r_low]
        return entry.get(lang, entry["pt"])
    if r_low in RACE_FRIENDLY_NAMES:
        return RACE_FRIENDLY_NAMES[r_low]
    # Clean auto-formatting for new races (e.g. 50+ custom races)
    return r_low.replace("_", " ").replace("-", " ").title()


VANILLA_DMZ_CORE_RACES: frozenset[str] = frozenset({
    "bioandroid",
    "frostdemon",
    "glind",
    "human",
    "majin",
    "namekian",
    "saiyan",
})

# Exact vanilla DragonMineZ 2.2.1 core trees & forms (verified directly against dragonminez-2.2.1.jar)
VANILLA_DMZ_CORE_FORMS: dict[str, dict[str, frozenset[str]]] = {
    "bioandroid": {
        "bioevolution": frozenset({"semiperfect", "perfect", "superperfect", "ultraperfect"}),
        "legendaryforms": frozenset({"xeno", "xenofp", "xenomax"}),
    },
    "frostdemon": {
        "evolutionforms": frozenset({"second", "third", "final", "fullpower", "fifth"}),
        "legendaryforms": frozenset({"mecha", "metal", "metalcore"}),
    },
    "glind": {
        "superforms": frozenset({"absorption", "buffed", "outofcontrol", "super", "trueform"}),
        "legendaryforms": frozenset({"darkking", "timepower_darkking", "timepower_realmoflight", "transcended"}),
    },
    "human": {
        "superforms": frozenset({"buffed", "fullpower", "overdrive", "solaris"}),
        "androidforms": frozenset({"androidbase", "superandroid", "fusedandroid"}),
        "legendaryforms": frozenset({"shiyoken", "shin_shiyoken", "chou_shiyoken"}),
    },
    "majin": {
        "pureforms": frozenset({"kid", "evil", "super", "ultra"}),
        "legendaryforms": frozenset({"innocencedemon", "giantinnocencedemon", "superdemon"}),
    },
    "namekian": {
        "superforms": frozenset({"giant", "fullpower", "supernamekian"}),
        "legendaryforms": frozenset({"buffednamek", "evilnamek", "evilgiantnamek"}),
    },
    "saiyan": {
        "falseform": frozenset({"falsesupersaiyan"}),
        "godritual": frozenset({"supersaiyangodritual"}),
        "legendaryforms": frozenset({"ikari", "ssjhybrid", "ssjfullpower"}),
        "oozaru": frozenset({"oozaru", "goldenoozaru", "supersaiyan4"}),
        "ssgrades": frozenset({"supersaiyan", "supersaiyangrade2", "supersaiyangrade3"}),
        "supersaiyan": frozenset({"supersaiyanmastered", "supersaiyan2", "supersaiyan3", "supersaiyan4"}),
    },
}

VANILLA_DMZ_CORE_UNIVERSAL: dict[str, frozenset[str]] = {
    "kaioken": frozenset({"x2", "x3", "x4", "x10", "x20"}),
    "ultimate": frozenset({"ultimate"}),
}

DMZ_ULTRA_KNOWN_RACES: frozenset[str] = frozenset({
    "angel",
    "bleach_hollow",
    "bleach_quincy",
    "cerealian",
    "demon",
    "fullbringer",
    "heeter",
    "jjk_sorcerer",
    "makaijin",
    "seiunjin",
    "sekhari",
    "shinjin",
    "soulreaper",
    "sphinxian",
    "taimujin",
    "tuffle",
    "yardrat",
})

DMZ_ULTRA_KNOWN_UNIVERSAL: frozenset[str] = frozenset({
    "beast",
    "friezabiodata",
    "frostgodforms",
    "godki",
    "jjk_sukuna",
    "namekgiant",
    "piccolobiodata",
    "ultraego",
    "ultrainstinct",
    "visoredmask",
})

DMZ_ULTRA_EXTRA_TREES: frozenset[str] = frozenset({
    "biogodforms",
    "cellmax",
    "coreforms",
    "geneticforms",
    "parasiteforms",
    "emperorforms",
    "glacierforms",
    "tyrantforms",
    "kishinforms",
    "fistforms",
    "gammaframeforms",
    "godclassforms",
    "sageforms",
    "thrallforms",
    "twentyoneforms",
    "chaosforms",
    "grandkaiforms",
    "maliceforms",
    "miraforms",
    "reflectionforms",
    "shapeupforms",
    "daimaoforms",
    "divineforms",
    "dragonforms",
    "elderforms",
    "giant",
    "beastforms",
    "corruptedforms",
    "evildivineforms",
    "godforms",
    "ultraforms",
    "zanpakutoforms",
    "truezanpakutoforms",
    "hogyokuforms",
    "predatorforms",
    "devourerforms",
    "angelforms",
    "severedforms",
    "hollowforms",
    "quincyforms",
    "fullbringforms",
    "sorcererforms",
    "cursedforms",
})

DMZ_ULTRA_EXTRA_FORMS_IN_CORE_TREES: dict[tuple[str, str], frozenset[str]] = {
    ("bioandroid", "bioevolution"): frozenset({"hyperperfect"}),
    ("frostdemon", "evolutionforms"): frozenset({"fifthfullpower"}),
    ("human", "androidforms"): frozenset({"superfusedandroid"}),
    ("human", "superforms"): frozenset({"supernova"}),
    ("majin", "pureforms"): frozenset({"primalmajin"}),
    ("namekian", "superforms"): frozenset({"dragonclan", "supernamekian2", "ultranamekian"}),
    ("saiyan", "legendaryforms"): frozenset({"ssjlegendary3", "ssjlegendary4"}),
    ("saiyan", "oozaru"): frozenset({"supersaiyan4fp", "supersaiyan4lb", "supersaiyan5"}),
    ("saiyan", "supersaiyan"): frozenset({"supersaiyan"}),
    ("universal", "kaioken"): frozenset({"x100"}),
}

DMZ_SPARKING_EXCLUSIVE_TREES: frozenset[str] = frozenset({
    "godkienhancement",
    "overclock",
    "mimicry",
    "kaioshinforms",
    "hellfusion",
    "majincells",
    "majuubstyle",
    "godclass",
    "shapeup",
    "supremekai",
    "dmzsparking_af",
})

DMZ_SPARKING_EXCLUSIVE_FORM_IDS: frozenset[str] = frozenset({
    "overclock",
    "mimicry",
    "consecration",
})

DMZ_SHARED_EXPANSION_FORM_IDS: frozenset[str] = frozenset({
    "supersaiyan4fp",
    "supersaiyan4lb",
    "ssjlegendary3",
    "ssjlegendary4",
})

DMZ_SHARED_EXPANSION_TREES: frozenset[str] = frozenset({
    "biogodforms",
    "cellmax",
    "divineforms",
    "beastforms",
    "evildivineforms",
    "godforms",
    "friezabiodata",
    "frostgodforms",
    "piccolobiodata",
    "ultraego",
    "ultrainstinct",
    "giant",
})

DMZ_PASSIVES_PLUS_SKILLS: frozenset[str] = frozenset({
    "rage_mode",
    "self_destruction",
    "ki_master",
    "long_reach",
    "cold_blood",
    "parasitism",
    "ki_absorption",
    "tenacity",
})

DMZ_REVAMP_SKILLS: frozenset[str] = frozenset({
    "saiyanrevamp",
    "humanrevamp",
    "namekianrevamp",
    "frostdemonrevamp",
    "bioandroidrevamp",
    "majinrevamp",
})

_LEGACY_RECLASSIFY_ORIGINS: frozenset[str] = frozenset({
    "",
    "dragon mine z (core)",
    "dmz super",
    "dmz ultra",
    "unofficial dmz addon",
    "core",
    "dragonminez",
})


def detect_addon_origin(
    file_stem: str,
    form_id: str = "",
    race_id: str = "",
    is_universal: bool = False,
) -> str:
    """Identify which DMZ addon or core mod is responsible for a transformation."""
    stem = str(file_stem or "").strip().lower()
    if stem.endswith(".json"):
        stem = stem[:-5]
    fid = str(form_id or "").strip().lower()
    rid = str(race_id or "").strip().lower()
    if is_universal:
        rid = "universal"

    # 1. Explicit DMZ Ultra races
    if rid in DMZ_ULTRA_KNOWN_RACES or rid.startswith(("bleach_", "jjk_")):
        return "DMZ Ultra"

    # 1b. Explicit DMZ Sparking exclusive trees & form IDs (must precede Ultra/shared checks)
    if stem in DMZ_SPARKING_EXCLUSIVE_TREES or fid in DMZ_SPARKING_EXCLUSIVE_FORM_IDS:
        return "DMZ Sparking"

    # 2. Universal / Stack forms
    if rid == "universal":
        if stem in VANILLA_DMZ_CORE_UNIVERSAL:
            if not fid or fid in VANILLA_DMZ_CORE_UNIVERSAL[stem]:
                return "Dragon Mine Z (Core)"
            if fid in DMZ_ULTRA_EXTRA_FORMS_IN_CORE_TREES.get(("universal", stem), ()):
                return "DMZ Ultra"
        if stem in DMZ_ULTRA_KNOWN_UNIVERSAL or stem.startswith(("jjk_", "bleach_")):
            return "DMZ Ultra"

    # 3. Core DragonMineZ 2.2.1 races — exact table check first
    if rid in VANILLA_DMZ_CORE_RACES:
        core_trees = VANILLA_DMZ_CORE_FORMS.get(rid, {})
        if stem in core_trees:
            if not fid or fid in core_trees[stem]:
                return "Dragon Mine Z (Core)"
            if fid in DMZ_ULTRA_EXTRA_FORMS_IN_CORE_TREES.get((rid, stem), ()):
                return "DMZ Ultra"
        if stem.startswith("genome") or stem in DMZ_ULTRA_EXTRA_TREES:
            return "DMZ Ultra"

    # 4. Fallback heuristics when race_id is omitted or custom
    combined = f"{rid}_{stem}_{fid}".lower()
    if "sparking" in combined:
        return "DMZ Sparking"
    if "ragnarok" in combined:
        return "DMZ Ragnarok"
    if any(k in combined for k in ("kaipath", "kai_")):
        return "DMZ Kai Path"
    if "realistic" in combined:
        return "DMZ Realistic"
    if stem in ("customforms", "custom") or any(k in stem for k in ("custom_", "created")):
        return "Custom Form"

    # Check if this matches a core vanilla form even when race_id was omitted
    if not rid:
        if stem in VANILLA_DMZ_CORE_UNIVERSAL and (not fid or fid in VANILLA_DMZ_CORE_UNIVERSAL[stem]):
            return "Dragon Mine Z (Core)"
        for c_trees in VANILLA_DMZ_CORE_FORMS.values():
            if stem in c_trees and (not fid or fid in c_trees[stem]):
                return "Dragon Mine Z (Core)"

    if (
        stem.startswith("genome")
        or stem in DMZ_ULTRA_KNOWN_UNIVERSAL
        or stem in DMZ_ULTRA_EXTRA_TREES
        or any(
            k in combined
            for k in (
                "dmzultra",
                "ultrainstinct",
                "ultraego",
                "ultraforms",
                "corrupted",
                "visored",
                "jjk",
                "sukuna",
                "bleach",
                "soulreaper",
                "fullbringer",
                "zanpakuto",
                "hogyoku",
                "hollow",
                "quincy",
                "sekhari",
                "sphinxian",
                "makaijin",
                "taimujin",
                "seiunjin",
                "tuffle",
                "yardrat",
                "shinjin",
                "cerealian",
                "heeter",
                "cellmax",
                "fistforms",
                "twentyone",
                "gammaframe",
                "thrallforms",
                "godclass",
                "sageforms",
                "frostgod",
                "friezabiodata",
                "piccolobiodata",
                "namekgiant",
                "godki",
                "evildivine",
                "divinerose",
                "beastforms",
                "supersaiyan5",
                "supersaiyan4fp",
                "supersaiyan4lb",
                "ssjlegendary3",
                "ssjlegendary4",
                "supernova",
                "superfusedandroid",
                "hyperperfect",
                "fifthfullpower",
                "primalmajin",
                "ultranamekian",
                "supernamekian2",
            )
        )
    ):
        return "DMZ Ultra"

    return "Dragon Mine Z (Core)"


def detect_addons_from_catalog(catalog: dict[str, Any] | None) -> list[dict[str, Any]]:
    """Detect which DMZ ecosystem mods/addons are represented inside a loaded catalog or JSON.

    Allows the Addons Manager and Studio filters to work even when NO modpack folder
    is connected (JSON-only mode) and helps cross-check imported packages against live modpacks.
    """
    if not isinstance(catalog, dict):
        return []

    racas = (
        catalog.get("racas")
        if isinstance(catalog.get("racas"), dict)
        else (catalog.get("races") if isinstance(catalog.get("races"), dict) else {})
    )
    univ = (
        catalog.get("formas_universais_e_stack")
        if isinstance(catalog.get("formas_universais_e_stack"), dict)
        else (
            catalog.get("universal_forms")
            if isinstance(catalog.get("universal_forms"), dict)
            else {}
        )
    )

    core_races = 0
    core_forms = 0
    ultra_races = 0
    ultra_exclusive_forms = 0
    sparking_exclusive_forms = 0
    shared_expansion_forms = 0
    revamp_signals = 0
    passives_plus_signals = 0
    layers_signals = 0

    for r_id, r_obj in racas.items():
        if not isinstance(r_obj, dict):
            continue
        r_low = str(r_id or "").strip().lower()
        is_custom = bool(r_obj.get("_custom_race"))
        if r_low in DMZ_ULTRA_KNOWN_RACES or r_low.startswith(("bleach_", "jjk_")):
            ultra_races += 1
        elif r_low in VANILLA_DMZ_CORE_RACES:
            core_races += 1

        defs = r_obj.get("defaults") if isinstance(r_obj.get("defaults"), dict) else {}
        r_skill = str(defs.get("racial_skill") or "").strip().lower()
        if r_skill in DMZ_REVAMP_SKILLS or r_skill.endswith("revamp"):
            revamp_signals += 1
        elif r_skill in DMZ_PASSIVES_PLUS_SKILLS:
            passives_plus_signals += 1

        # DMZRevamp uses single `"race"` class entry inside stats.json -> classes
        st_doc = r_obj.get("stats") if isinstance(r_obj.get("stats"), dict) else {}
        st_cls = st_doc.get("classes") if isinstance(st_doc.get("classes"), dict) else {}
        if "race" in st_cls and "warrior" not in st_cls:
            revamp_signals += 1

        trees_map = (
            r_obj.get("arvores_de_transformacao")
            if isinstance(r_obj.get("arvores_de_transformacao"), dict)
            else (r_obj.get("trees") if isinstance(r_obj.get("trees"), dict) else {})
        )
        for t_key, t_obj in trees_map.items():
            if not isinstance(t_obj, dict):
                continue
            t_stem = str(t_key or "").strip().lower()
            if t_stem.endswith(".json"):
                t_stem = t_stem[:-5]
            forms_arr = t_obj.get("formas") if isinstance(t_obj.get("formas"), list) else (t_obj.get("forms") or [])
            for fm in forms_arr:
                if not isinstance(fm, dict):
                    continue
                fid_str = str(fm.get("id") or "")
                origin = detect_addon_origin(
                    t_key, fid_str, race_id=r_low, is_universal=False
                )
                vis = fm.get("visual") if isinstance(fm.get("visual"), dict) else {}
                if origin == "DMZ Sparking":
                    sparking_exclusive_forms += 1
                elif origin == "DMZ Ultra":
                    if r_low in VANILLA_DMZ_CORE_RACES and (
                        t_stem in DMZ_SHARED_EXPANSION_TREES
                        or fid_str.strip().lower() in DMZ_SHARED_EXPANSION_FORM_IDS
                    ):
                        shared_expansion_forms += 1
                    else:
                        ultra_exclusive_forms += 1
                else:
                    core_forms += 1
                if str(vis.get("extra_form_layer") or "").lower().startswith("dmzlayers"):
                    layers_signals += 1
                custos = (
                    fm.get("custos_itens")
                    if isinstance(fm.get("custos_itens"), dict)
                    else (fm.get("item_costs") if isinstance(fm.get("item_costs"), dict) else {})
                )
                for arr in (
                    custos.get("ativacao") or custos.get("trigger") or [],
                    custos.get("duracao") or custos.get("duration") or [],
                ):
                    for it in arr:
                        iid = str((it.get("itemId") if isinstance(it, dict) else it) or "").lower()
                        if iid.startswith("dmzultra:"):
                            ultra_exclusive_forms = max(ultra_exclusive_forms, 1)
                        elif iid.startswith("dmzsparking:"):
                            sparking_exclusive_forms = max(sparking_exclusive_forms, 1)
                        elif iid.startswith("dmzrevamp:"):
                            revamp_signals += 1
                        elif iid.startswith(("dmz_passives_plus:", "dmzpassivesplus:")):
                            passives_plus_signals += 1
                        elif iid.startswith("dmzlayers:"):
                            layers_signals += 1

    for g_key, g_obj in univ.items():
        if not isinstance(g_obj, dict):
            continue
        g_stem = str(g_key or "").strip().lower()
        if g_stem.endswith(".json"):
            g_stem = g_stem[:-5]
        forms_arr = g_obj.get("formas") if isinstance(g_obj.get("formas"), list) else (g_obj.get("forms") or [])
        for fm in forms_arr:
            if not isinstance(fm, dict):
                continue
            origin = detect_addon_origin(
                g_key, str(fm.get("id") or ""), race_id="universal", is_universal=True
            )
            if origin == "DMZ Sparking":
                sparking_exclusive_forms += 1
            elif origin == "DMZ Ultra":
                if g_stem in DMZ_SHARED_EXPANSION_TREES:
                    shared_expansion_forms += 1
                else:
                    ultra_exclusive_forms += 1
            else:
                core_forms += 1

    detected: list[dict[str, Any]] = []
    if core_races > 0 or core_forms > 0 or racas or univ:
        detected.append(
            {
                "mod_id": "dragonminez",
                "display_name": "DragonMineZ (Core)",
                "version": "2.2.1",
                "authors": "Yuseix300 & ezShokkoh",
                "filename": f"Detected in JSON ({core_races} races, {core_forms} forms)",
                "size_mb": 0.0,
                "enabled": True,
                "category": "principal",
                "detected_from_catalog": True,
                "detected_summary": f"{core_races} races · {core_forms} forms",
            }
        )
    has_sparking = sparking_exclusive_forms > 0
    has_ultra = (
        ultra_races > 0
        or ultra_exclusive_forms > 0
        or (shared_expansion_forms > 0 and not has_sparking)
    )
    if has_sparking:
        spk_total = sparking_exclusive_forms + (0 if has_ultra else shared_expansion_forms)
        detected.append(
            {
                "mod_id": "dmzsparking",
                "display_name": "DMZ Sparking",
                "version": "1.5.1",
                "authors": "Yami",
                "filename": f"Detected in JSON ({spk_total} forms)",
                "size_mb": 0.0,
                "enabled": True,
                "category": "principal",
                "detected_from_catalog": True,
                "detected_summary": f"{spk_total} forms",
            }
        )
    if has_ultra:
        ultra_forms = ultra_exclusive_forms + shared_expansion_forms
        detected.append(
            {
                "mod_id": "dmzultra",
                "display_name": "DMZ Ultra",
                "version": "0.7.0",
                "authors": "DarkForest / Luigga",
                "filename": f"Detected in JSON ({ultra_races} races, {ultra_forms} forms)",
                "size_mb": 0.0,
                "enabled": True,
                "category": "principal",
                "detected_from_catalog": True,
                "detected_summary": f"{ultra_races} races · {ultra_forms} forms",
            }
        )
    if revamp_signals > 0:
        detected.append(
            {
                "mod_id": "dmzrevamp",
                "display_name": "Dragon Mine Z: Overhaul (Revamp)",
                "version": "2.2.4",
                "authors": "Lirou",
                "filename": f"Detected in JSON ({revamp_signals} revamp racial/stat configs)",
                "size_mb": 0.0,
                "enabled": True,
                "category": "principal",
                "detected_from_catalog": True,
                "detected_summary": f"{revamp_signals} revamp configs",
            }
        )
    if passives_plus_signals > 0:
        detected.append(
            {
                "mod_id": "dmz_passives_plus",
                "display_name": "DragonMine Z: Passives Plus",
                "version": "1.5.1",
                "authors": "facub8",
                "filename": f"Detected in JSON ({passives_plus_signals} passives)",
                "size_mb": 0.0,
                "enabled": True,
                "category": "principal",
                "detected_from_catalog": True,
                "detected_summary": f"{passives_plus_signals} passives",
            }
        )
    if layers_signals > 0:
        detected.append(
            {
                "mod_id": "dmzlayers",
                "display_name": "DMZ Layers+",
                "version": "2.2.1",
                "authors": "InmortalPx",
                "filename": f"Detected in JSON ({layers_signals} layer configs)",
                "size_mb": 0.0,
                "enabled": True,
                "category": "principal",
                "detected_from_catalog": True,
                "detected_summary": f"{layers_signals} layers",
            }
        )
    return detected


def build_export_mods_metadata(
    catalog_or_pkg: dict[str, Any] | None,
    installed_addons: list[dict[str, Any]] | None = None,
) -> tuple[list[dict[str, Any]], str]:
    """Build clean human-readable `required_mods_and_addons` list and one-line `mods_summary`
    strictly for the races/forms actually present in the exported JSON package."""
    detected = detect_addons_from_catalog(catalog_or_pkg)
    installed_map: dict[str, dict[str, Any]] = {}
    for item in installed_addons or []:
        if not isinstance(item, dict):
            continue
        mid = str(item.get("mod_id_normalized") or item.get("mod_id") or "").strip().lower()
        if mid:
            installed_map[mid] = item

    required_mods: list[dict[str, Any]] = []
    summary_parts: list[str] = []
    for det in detected:
        mid = str(det.get("mod_id") or "").strip().lower()
        inst = installed_map.get(mid) or {}
        name = str(inst.get("display_name") or det.get("display_name") or mid).strip()
        version = str(inst.get("version") or det.get("version") or "").strip()
        authors = str(inst.get("authors") or det.get("authors") or "").strip()
        summary_txt = str(det.get("detected_summary") or "").strip()
        role = "core" if mid == "dragonminez" else "addon"
        entry: dict[str, Any] = {
            "mod_id": mid,
            "name": name,
            "version": version,
            "role": role,
            "detected": summary_txt,
        }
        if authors:
            entry["authors"] = authors
        required_mods.append(entry)
        summary_parts.append(f"{name} v{version}" if version else name)

    if len(required_mods) == 1 and required_mods[0]["mod_id"] == "dragonminez":
        mods_summary = f"{summary_parts[0]} (Vanilla — No Addons)"
    else:
        mods_summary = " + ".join(summary_parts) if summary_parts else "DragonMineZ (Core)"
    return required_mods, mods_summary


def parse_locale_float(value: Any, default: float = 0.0) -> float:
    """Parse float safely accepting both US dot (`4.5`) and BR/EU comma (`4,5`) decimal separators.
    Always returns a pure Python float (RFC 8259 JSON-safe)."""
    if isinstance(value, bool):
        return float(default)
    if isinstance(value, (int, float)):
        return float(value)
    if value is None:
        return float(default)
    s = str(value).strip().replace(" ", "")
    if not s:
        return float(default)
    has_comma = "," in s
    has_dot = "." in s
    if has_comma and has_dot:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif has_comma:
        parts = s.split(",")
        if len(parts) == 2:
            s = f"{parts[0]}.{parts[1]}"
        else:
            s = "".join(parts)
    try:
        return float(s)
    except ValueError:
        return float(default)

CUSTOM_FORM_NAMES: dict[str, str] = {
    "supersaiyan1": "Super Saiyan 1",
    "supersaiyan2": "Super Saiyan 2",
    "supersaiyan3": "Super Saiyan 3",
    "supersaiyan4": "Super Saiyan 4",
    "supersaiyan5": "Super Saiyan 5",
    "supersaiyan6": "Super Saiyan 6",
    "supersaiyan7": "Super Saiyan 7",
    "supersaiyan8": "Super Saiyan 8",
    "supersaiyan9": "Super Saiyan 9",
    "supersaiyan10": "Super Saiyan 10",
    "supersaiyan": "Super Saiyan",
    "supersaiyanmastered": "Super Saiyan Mastered",
    "super_saiyan_god": "Super Saiyan God",
    "super_saiyan_blue": "Super Saiyan Blue",
    "super_saiyan_rose": "Super Saiyan Rosé",
    "super_saiyan_blue_evolved": "Super Saiyan Blue Evolution",
    "super_saiyan_rose_evolved": "Super Saiyan Rosé Evolved",
    "super_saiyan_rage": "Super Saiyan Rage",
    "supersaiyan4fp": "Super Saiyan 4 Full Power",
    "supersaiyan4lb": "Super Saiyan 4 Limit Breaker",
    "falsesupersaiyan": "False Super Saiyan",
    "goldenoozaru": "Golden Oozaru",
    "oozaru": "Oozaru (Great Ape)",
    "beast": "Beast",
    "ikari": "Ikari (Wrathful)",
    "ssjhybrid": "Super Saiyan Hybrid",
    "ssjfullpower": "Super Saiyan Full Power",
    "ssjlegendary3": "Legendary Super Saiyan 3",
    "ssjlegendary4": "Legendary Super Saiyan 4",
    "ultra": "Ultra Form 1",
    "ultrassj2": "Ultra Super Saiyan 2",
    "ultrassj3": "Ultra Super Saiyan 3",
    "ultrassj4": "Ultra Super Saiyan 4",
    "sign": "Sign",
    "mastered": "Mastered",
    "true": "True",
    "buffed": "Buffed",
    "fullpower": "Full Power",
    "overdrive": "Overdrive",
    "solaris": "Solaris",
    "superfusedandroid": "Super Fused Android",
    "vessel": "Sukuna (Vessel)",
    "four_eyes": "Sukuna (Four Eyes)",
    "heian": "Sukuna (Heian Era)",
    "shiyoken": "Shiyoken (Four Witches)",
    "shin_shiyoken": "Shin Shiyoken",
    "chou_shiyoken": "Chou Shiyoken",
    "giant": "Giant Namekian",
    "supernamekian": "Super Namekian",
    "orangenamek": "Orange Namekian",
    "orange_giant": "Orange Giant Namekian",
    "cellmax": "Cell Max",
    "golden": "Golden Form",
    "black": "Black Form",
    "rage_shenron": "Rage Shenron (5-Star)",
    "nuova_shenron": "Nuova Shenron (4-Star)",
    "syn_shenron": "Syn Shenron (1-Star)",
    "omega_shenron": "Omega Shenron (7-Star)",
    "baby_parasite": "Baby Parasite",
    "super_baby_1": "Super Baby 1",
    "super_baby_2": "Super Baby 2",
    "golden_oozaru_baby": "Golden Oozaru Baby",
    "arcane_awakening": "Arcane Awakening",
    "babidi_sorcery": "Babidi's Sorcery",
    "planet_eater_moro": "Planet-Eater Moro",
    "angel_moro": "Angel Moro (Merus)",
    "ocarina_guardian": "Ocarina Guardian",
    "phantom_majin_slayer": "Phantom Majin Slayer",
    "eternal_brave_sword": "Eternal Brave Sword",
    "resolve": "Konatsian Resolve",
    "heroic_spirit": "Heroic Spirit",
    "brave_heart": "Brave Heart",
    "sword_master": "Brave Sword Master",
    "hirudegarn": "Hirudegarn Vessel",
    "partial": "Partial Fullbring",
    "fullbring": "Clad-Type Fullbring",
    "complete": "Complete Fullbring",
    "bringer_light": "Bringer Light",
    "transcendent_fullbring": "Transcendent Fullbring",
    "overclock": "Overclock",
    "neo_mutant": "Neo Bio-Mutant",
    "arcane_initiate": "Arcane Initiate",
    "dark_seal": "Dark Arcane Seal",
    "demonic_sorcery": "Daima High Sorcery",
    "haze_shenron": "Haze Shenron (2-Star)",
    "eis_shenron": "Eis Shenron (3-Star)",
    "oceanus_shenron": "Oceanus Shenron (6-Star)",
    "disciple_kai": "Core Person Disciple",
    "kaioh_awakening": "Kai Awakening",
    "supreme_kai": "Supreme Kai",
    "mystic_unlocked": "Sacred Potential Unleashed",
    "grand_supreme_kai": "Grand Supreme Kai",
}

MASTER_FRIENDLY_NAMES: dict[str, str] = {
    "kingkai": "Senhor Kaioh (King Kai)",
    "oldkai": "Kaiohshin Antigo (Old Kai)",
    "beerus": "Lord Beerus",
    "whis": "Whis",
    "merus": "Merus",
    "piccolo": "Piccolo",
    "frieza": "Freeza",
    "cell": "Cell",
    "goku": "Goku",
    "vegeta": "Vegeta",
    "gohan": "Gohan",
    "trunks": "Trunks",
    "krillin": "Kuririn",
    "roshi": "Mestre Kame (Roshi)",
    "tien": "Tenshinhan",
    "sparking_tien": "Tenshinhan (Sparking)",
    "yamcha": "Yamcha",
    "guru": "Grande Patriarca (Guru)",
    "karin": "Mestre Karin",
    "popo": "Sr. Popo",
    "dende": "Dende",
    "gero": "Dr. Gero",
    "babidi": "Babidi",
    "dabura": "Dabura",
    "towa": "Towa",
    "buu": "Majin Buu",
    "sparking_buu": "Majin Buu (Sparking)",
    "enma": "Rei Enma",
    "grandkai": "Grande Kaioh (Grand Kai)",
    "master_visored": "Mestre Visored",
    "dmzultra_visored_master": "Mestre Visored (Ultra)",
    "master_soul_society": "Mestre Soul Society",
    "dmzultra_soul_society_master": "Mestre Soul Society (Ultra)",
    "master_fullbring": "Mestre Fullbring",
    "sword_master": "Mestre da Espada Brava (Tapion)",
    "traitor_captain": "Aizen (Capitão Traidor)",
}

DEFAULT_TREE_MASTERS: dict[str, str] = {
    "corruptedforms": "babidi",
    "majinmark": "babidi",
    "majinforms": "babidi",
    "evilsaiyan": "babidi",
    "godforms": "whis",
    "godritual": "whis",
    "godx": "whis",
    "ssjgod": "whis",
    "ultrainstinct": "whis",
    "ultraego": "beerus",
    "hakaishin": "beerus",
    "kaioken": "kingkai",
    "spiritbomb": "kingkai",
    "kaioh": "kingkai",
    "mystic": "oldkai",
    "ultimate": "oldkai",
    "beast": "gohan",
    "konatsiano": "sword_master",
    "sword": "sword_master",
    "brave_sword": "sword_master",
    "shinigami": "master_soul_society",
    "soul_reaper": "master_soul_society",
    "fullbring": "master_fullbring",
    "fullbringer": "master_fullbring",
    "visored": "master_visored",
    "demon": "dabura",
    "makaijin": "dabura",
    "bio_android": "gero",
    "android": "gero",
    "gamma": "gero",
    "sparking": "roshi",
    "turtle": "roshi",
    "shadow_saga": "oldkai",
}


def infer_master_for_form(tree: str, form_id: str, form_type: str = "") -> tuple[str, str]:
    """Infer the training master from form keywords or skill tree when not explicitly bound."""
    tokens = f"{tree} {form_id} {form_type}".lower().replace("_", " ").replace("-", " ")
    for key, m_id in DEFAULT_TREE_MASTERS.items():
        if key in tokens:
            m_nome = MASTER_FRIENDLY_NAMES.get(m_id, m_id.replace("_", " ").title())
            return m_id, m_nome
    return "", ""

MASTER_FRIENDLY_NAMES_EN: dict[str, str] = {
    "kingkai": "King Kai",
    "oldkai": "Old Kai",
    "beerus": "Lord Beerus",
    "whis": "Whis",
    "merus": "Merus",
    "piccolo": "Piccolo",
    "frieza": "Frieza",
    "cell": "Cell",
    "goku": "Goku",
    "vegeta": "Vegeta",
    "gohan": "Gohan",
    "trunks": "Trunks",
    "krillin": "Krillin",
    "roshi": "Master Roshi",
    "tien": "Tien",
    "sparking_tien": "Tien (Sparking)",
    "yamcha": "Yamcha",
    "guru": "Grand Elder Guru",
    "karin": "Korin",
    "popo": "Mr. Popo",
    "dende": "Dende",
    "gero": "Dr. Gero",
    "babidi": "Babidi",
    "dabura": "Dabura",
    "towa": "Towa",
    "buu": "Majin Buu",
    "sparking_buu": "Majin Buu (Sparking)",
    "enma": "King Yemma",
    "grandkai": "Grand Kai",
    "master_visored": "Visored Master",
    "dmzultra_visored_master": "Visored Master (Ultra)",
    "master_soul_society": "Soul Society Master",
    "dmzultra_soul_society_master": "Soul Society Master (Ultra)",
    "master_fullbring": "Fullbring Master",
    "sword_master": "Brave Sword Master (Tapion)",
    "traitor_captain": "Aizen (Traitor Captain)",
}

_MASTER_PT_TO_EN_EXACT: dict[str, str] = {
    pt_val.lower(): MASTER_FRIENDLY_NAMES_EN[k]
    for k, pt_val in MASTER_FRIENDLY_NAMES.items()
    if k in MASTER_FRIENDLY_NAMES_EN
}


def resolve_master_friendly_name_en(master_id: str, fallback_name: str = "") -> str:
    """Resolve one or more `/` or `,`-separated master IDs/names into clean English."""
    raw_id = str(master_id or "").strip()
    raw_fb = str(fallback_name or "").strip()
    if raw_id:
        parts = [p.strip() for p in re.split(r"[/,]+", raw_id) if p.strip()]
        resolved = [
            MASTER_FRIENDLY_NAMES_EN.get(p.lower(), p.replace("_", " ").title())
            for p in parts
        ]
        if resolved:
            return " / ".join(resolved)
    if raw_fb:
        parts = [p.strip() for p in re.split(r"\s*/\s*", raw_fb) if p.strip()]
        resolved = [
            _MASTER_PT_TO_EN_EXACT.get(p.lower(), p)
            for p in parts
        ]
        return " / ".join(resolved)
    return ""


PRICELESS_LABEL = "Priceless / Desejo de Shenron / Quest"
PRICELESS_LABEL_EN = "Priceless / Shenron Wish / Quest"

_CLOAK_STYLE_PT_TO_EN: dict[str, str] = {
    "fervilhante": "boiling",
    "chamas": "flames",
    "eletrico": "electric",
    "elétrico": "electric",
    "energia": "energy",
    "aura": "aura",
}

_CLOAK_STYLE_EN_TO_PT: dict[str, str] = {
    "boiling": "fervilhante",
    "flames": "chamas",
    "electric": "eletrico",
}


def default_allowed_roots() -> list[str]:
    roots = [
        DEFAULT_INSTANCE_DIR,
        DEFAULT_DESKTOP_DIR,
        os.path.abspath(os.getcwd()),
        os.path.expanduser("~"),
    ]
    return [r for r in roots if r]


def validate_allowed_path(
    target_path: str, allowed_roots: list[str] | None = None
) -> str:
    """Resolve real path and ensure it resides within whitelisted roots."""
    if not target_path or not isinstance(target_path, str):
        raise SecurityPathError("Caminho inválido ou vazio.")
    real_target = os.path.realpath(target_path)
    roots = allowed_roots if allowed_roots is not None else default_allowed_roots()
    for root in roots:
        real_root = os.path.realpath(root)
        try:
            if os.path.commonpath([real_target, real_root]) == real_root:
                return real_target
        except ValueError:
            continue
    raise SecurityPathError(
        f"Acesso bloqueado fora dos diretórios permitidos: {target_path}"
    )


def format_bp_string(multipliers: dict[str, float]) -> str:
    str_m = round(float(multipliers.get("forca_str", 1.0)), 3)
    pwr_m = round(float(multipliers.get("poder_ki_pwr", 1.0)), 3)
    def_m = round(float(multipliers.get("defesa_def", 1.0)), 3)
    skp_m = round(float(multipliers.get("golpe_skp", 1.0)), 3)
    if str_m == pwr_m == def_m == skp_m:
        return f"{str_m}x"
    return f"{str_m}x (STR) / {pwr_m}x (PWR)"


MAIN_TIER_MULTIPLIER_KEYS: tuple[str, ...] = (
    "forca_str",
    "golpe_skp",
    "defesa_def",
    "vitalidade_vit",
    "poder_ki_pwr",
    "energia_ene",
)

# Regras oficiais extraídas de `com.dmzultra.utilities.FormValidator` & `FormConfig$FormData`
FORM_VALIDATOR_RANGES: dict[str, tuple[float, float]] = {
    "unlockOnSkillLevel": (0.0, 50.0),
    "requiredDMZLevel": (0.0, 100000.0),
    "auraLayer": (-1.0, 5.0),
    "extraAuraLayer": (-1.0, 5.0),
    "tintIntensity": (0.0, 1.0),
    "strMultiplier": (0.0, 1000.0),
    "skpMultiplier": (0.0, 1000.0),
    "stmMultiplier": (0.0, 1000.0),
    "defMultiplier": (0.0, 1000.0),
    "vitMultiplier": (0.0, 1000.0),
    "pwrMultiplier": (0.0, 1000.0),
    "eneMultiplier": (0.0, 1000.0),
    "speedMultiplier": (0.0, 10.0),
    "attackSpeed": (0.0, 10.0),
    "staminaDrainMultiplier": (0.0, 100.0),
    "energyDrain": (-1000.0, 1000.0),
    "staminaDrain": (-1000.0, 1000.0),
    "healthDrain": (-1000.0, 1000.0),
    "maxMastery": (1.0, 100000.0),
    "masteryPerHitDealt": (0.0, 1000.0),
    "masteryPerHitReceived": (0.0, 1000.0),
    "passiveMasteryEveryFiveSeconds": (0.0, 1000.0),
    "maxCostMultiplier": (0.0, 10.0),
    "maxStatsMultiplier": (0.0, 100.0),
    "unlockOnMastery": (0.0, 100000.0),
    "stackOnMastery": (0.0, 100000.0),
    "instantTransformOnMastery": (0.0, 100000.0),
    "allowFreeTransformOnMastery": (0.0, 100000.0),
    "stackDrainMultiplier": (0.0, 100.0),
    "shareMasteryMultiplier": (0.0, 100.0),
    "otherworldTimeDrain": (0.0, 1000.0),
    "otherworldTimeDrainMastered": (0.0, 1000.0),
    "levelRequisite": (0.0, 100000.0),
}

FORM_VALIDATOR_INTEGERS: set[str] = {
    "unlockOnSkillLevel",
    "requiredDMZLevel",
    "auraLayer",
    "extraAuraLayer",
    "levelRequisite",
}

FORM_VALIDATOR_COLOURS: set[str] = {
    "bodyColor1",
    "bodyColor2",
    "bodyColor3",
    "extraFormColor",
    "hairColor",
    "eye1Color",
    "eye2Color",
    "auraColor",
    "extraAuraColor",
    "lightningColor",
    "tintColor",
}

FORM_DATA_REQUIRED_DEFAULTS: dict[str, Any] = {
    "unlockOnSkillLevel": 1,
    "requiredDMZLevel": 1,
    "transformationAnimation": "transf.generic",
    "hairType": "base",
    "hairColor": "#FFFFFF",
    "auraType": "kakarot",
    "auraType3D": "userPreference",
    "auraLayer": 0,
    "auraColor": "#FFFFFF",
    "modelScaling": [0.9375, 0.9375, 0.9375],
    "strMultiplier": 1.0,
    "skpMultiplier": 1.0,
    "stmMultiplier": 1.0,
    "defMultiplier": 1.0,
    "vitMultiplier": 1.0,
    "pwrMultiplier": 1.0,
    "eneMultiplier": 1.0,
    "speedMultiplier": 1.0,
    "attackSpeed": 1.0,
    "staminaDrainMultiplier": 1.0,
    "energyDrain": 0.0,
    "staminaDrain": 0.0,
    "healthDrain": 0.0,
    "maxMastery": 100.0,
    "masteryPerHitDealt": 0.025,
    "masteryPerHitReceived": 0.025,
    "passiveMasteryEveryFiveSeconds": 0.01,
    "maxCostMultiplier": 0.75,
    "maxStatsMultiplier": 1.0,
    "instantTransformOnMastery": 40.0,
    "formStackable": True,
    "stackDrainMultiplier": 2.0,
    "formRequisite": "",
    "formRequisiteType": "all",
    "levelRequisite": 0,
    "sagaRequisite": "",
    "incompatibleWith": [],
}

TIER_TITLES: dict[int, str] = {
    1: "Tier 1 (< 10)",
    2: "Tier 2 (10 - 19.9)",
    3: "Tier 3 (20 - 29.9)",
    4: "Tier 4 (30 - 39.9)",
    5: "Tier 5 (40 - 49.9)",
    6: "Tier 6 (50 - 59.9)",
    7: "Tier 7 (60 - 69.9)",
    8: "Tier 8 (70 - 79.9)",
    9: "Tier 9 (80 - 89.9)",
    10: "Tier 10 (>= 90)",
}


FORBIDDEN_PROTOTYPE_KEYS: frozenset[str] = frozenset(
    {"__proto__", "constructor", "prototype"}
)
WINDOWS_RESERVED_DEVICE_NAMES: frozenset[str] = frozenset(
    {
        "con",
        "prn",
        "aux",
        "nul",
        *(f"com{i}" for i in range(1, 10)),
        *(f"lpt{i}" for i in range(1, 10)),
    }
)
MAX_SHARE_CODE_RAW_CHARS = 4 * 1024 * 1024  # 4 MiB raw Base64 cap prior to decode
MAX_SHARE_CODE_DECOMPRESSED_BYTES = 2 * 1024 * 1024  # 2 MiB anti zip-bomb guard
MAX_SHARE_CODE_JSON_DEPTH = 24
MAX_JSON_NODES = 500_000
MAX_JSON_STRING_LEN = 65_536
MAX_IMPORT_RACES = 250
MAX_IMPORT_FORMS = 5_000


def _reject_non_finite_json_constant(token: str) -> Any:
    raise ValueError(f"Non-finite JSON constant not allowed: {token}")


def _check_forbidden_identifier(raw_val: str, label: str = "identifier") -> None:
    """Reject prototype-pollution keys and Windows reserved device names fail-fast."""
    raw = str(raw_val or "").strip()
    if not raw:
        return
    low = raw.lower()
    base = os.path.basename(low.replace("\\", "/")) or low
    for cand in (low, base):
        if cand in FORBIDDEN_PROTOTYPE_KEYS:
            raise ValueError(f"Forbidden prototype key in {label}: '{raw}'")
        stem = cand[:-5] if cand.endswith(".json") else cand
        stem_base = stem.split(".", 1)[0]
        if stem in FORBIDDEN_PROTOTYPE_KEYS or stem_base in FORBIDDEN_PROTOTYPE_KEYS:
            raise ValueError(f"Forbidden prototype key in {label}: '{raw}'")
        if stem in WINDOWS_RESERVED_DEVICE_NAMES or stem_base in WINDOWS_RESERVED_DEVICE_NAMES:
            raise ValueError(f"Forbidden Windows reserved name in {label}: '{raw}'")


def _validate_json_structure(
    obj: Any,
    *,
    max_depth: int = MAX_SHARE_CODE_JSON_DEPTH,
    max_nodes: int = MAX_JSON_NODES,
    max_str_len: int = MAX_JSON_STRING_LEN,
    allow_long_keys: frozenset[str] = frozenset(),
) -> None:
    """Iteratively validate JSON tree depth, node count, string bounds, finite floats, and forbidden keys."""
    stack: list[tuple[Any, int, str]] = [(obj, 1, "")]
    nodes = 0
    while stack:
        cur, depth, parent_key = stack.pop()
        if depth > max_depth:
            raise ValueError(f"JSON nesting exceeds maximum safe depth ({max_depth}).")
        nodes += 1
        if nodes > max_nodes:
            raise ValueError(f"JSON payload exceeds maximum safe element count ({max_nodes}).")
        if isinstance(cur, dict):
            for k, v in cur.items():
                ks = str(k)
                if ks.strip().lower() in FORBIDDEN_PROTOTYPE_KEYS:
                    raise ValueError(f"Forbidden prototype key in JSON payload: '{ks}'")
                stack.append((v, depth + 1, ks))
        elif isinstance(cur, list):
            for item in cur:
                stack.append((item, depth + 1, parent_key))
        elif isinstance(cur, str):
            if parent_key not in allow_long_keys and len(cur) > max_str_len:
                raise ValueError(f"JSON string field exceeds maximum safe length ({max_str_len} chars).")
        elif isinstance(cur, float) and not math.isfinite(cur):
            raise ValueError("Non-finite floating-point value (NaN/Infinity) is not allowed.")


def _sanitize_asset_text(value: Any, *, max_len: int = 256, allow_json_path_obj: bool = False) -> str:
    """Sanitize untrusted asset/model/animation strings against traversal (`..`, `\\`), control chars, and HTML."""
    raw = str(value or "").strip()
    if not raw:
        return ""
    cleaned = re.sub(r"[\x00-\x1f\x7f]", "", raw)
    if allow_json_path_obj and cleaned.startswith("{") and cleaned.endswith("}"):
        try:
            parsed = json.loads(cleaned, parse_constant=_reject_non_finite_json_constant)
            if isinstance(parsed, dict):
                safe_obj: dict[str, Any] = {}
                for k, v in parsed.items():
                    ks = str(k)
                    if ks.strip().lower() in FORBIDDEN_PROTOTYPE_KEYS:
                        continue
                    if isinstance(v, str):
                        sv = re.sub(r"[\x00-\x1f\x7f<>]", "", v).replace("\\", "/")
                        if ".." in sv.split("/"):
                            return ""
                        safe_obj[ks] = sv[:max_len]
                    elif isinstance(v, (bool, int, float)) and (isinstance(v, bool) or math.isfinite(float(v))):
                        safe_obj[ks] = v
                return json.dumps(safe_obj, ensure_ascii=False)
        except Exception:
            return ""
    cleaned = cleaned.replace("\\", "/").replace("<", "").replace(">", "")
    if ".." in cleaned:
        cleaned = cleaned.replace("..", "")
    return cleaned[:max_len]


def validate_form_key(form_id: str) -> str:
    """Garante chave válida no formato `[a-z0-9_]{1,32}` exigido por `FormValidator`."""
    _check_forbidden_identifier(form_id, label="form ID")
    cleaned = re.sub(r"[^a-z0-9_]", "_", str(form_id or "").strip().lower()).strip("_")
    cleaned = (cleaned or "custom_form")[:32]
    _check_forbidden_identifier(cleaned, label="form ID")
    return cleaned


def clamp_validator_field(key: str, val: Any) -> Any:
    """Clampa campos numéricos conforme `FormValidator.RANGES` e tipos inteiros."""
    if key in FORM_VALIDATOR_RANGES and isinstance(val, (int, float)) and not isinstance(val, bool):
        lo, hi = FORM_VALIDATOR_RANGES[key]
        clamped = min(hi, max(lo, float(val)))
        return int(round(clamped)) if key in FORM_VALIDATOR_INTEGERS else round(clamped, 4)
    return val


_HEX_COLOR_RE = re.compile(r"^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$")


def normalize_hex_color(value: Any) -> str:
    """Normaliza hex RGB `#RRGGBB` estritamente validado (bloqueia CSS injection)."""
    raw = str(value or "").strip()
    if not raw:
        return ""
    if not raw.startswith("#") and len(raw) in (3, 6, 8):
        raw = "#" + raw
    if not _HEX_COLOR_RE.fullmatch(raw):
        return ""
    return raw.upper()


def compute_main_attributes_sum(mults: dict[str, Any]) -> float:
    """Soma exclusivamente os 6 atributos principais de combate do jogo:
    STR + SPD(SKP) + RES(DEF) + VIT + PWR + ENE.
    (`speedMultiplier` e `attackSpeed` são internos e não entram no T1..T10).
    """
    return round(
        sum(float(mults.get(k, 1.0) or 1.0) for k in MAIN_TIER_MULTIPLIER_KEYS),
        3,
    )


def compute_power_tier(
    form_dict: dict[str, Any],
    tier_benchmarks: list[float] | tuple[float, ...] | None = None,
) -> dict[str, Any]:
    """Calcula o Tier T1..T10.

    - Quando `tier_benchmarks` (10 degraus Avg4 de `balance_engine_data.json`, Standard ou Revamp)
      é fornecido, usa classificação **scale-aware** por pontos médios de `Avg4 = (STR+PWR+DEF+SKP)/4`,
      evitando saturação prematura em T10 no modo Revamp.
    - Quando `tier_benchmarks` é omitido (chamadas unitárias legadas), preserva o cálculo clássico
      por soma dos 6 atributos principais (`<10 -> T1`, ..., `>=90 -> T10`).
    """
    mults = form_dict.get("multiplicadores_detalhados", {})
    if mults:
        base_sum = compute_main_attributes_sum(mults)
    elif "poder_base_original" in form_dict and isinstance(form_dict["poder_base_original"], (int, float)):
        base_sum = float(form_dict["poder_base_original"])
    elif "multiplicador_numerico_base" in form_dict:
        base_sum = float(form_dict["multiplicador_numerico_base"]) * 6.0
    else:
        base_sum = 6.0

    base_sum = max(0.0, round(base_sum, 3))

    if tier_benchmarks and len(tier_benchmarks) >= 10:
        b = [float(x) for x in tier_benchmarks[:10]]
        if mults:
            avg4 = sum(
                max(0.0, parse_locale_float(mults.get(k, 1.0), 1.0))
                for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp")
            ) / 4.0
        else:
            avg4 = max(0.0, (base_sum - 2.0) / 4.0)
        cuts = [(b[i] + b[i + 1]) / 2.0 for i in range(9)]
        tier = 10
        for idx, cut in enumerate(cuts):
            if avg4 < cut:
                tier = idx + 1
                break
        tier_min = 0.0 if tier == 1 else cuts[tier - 2]
        tier_max = cuts[tier - 1] if tier < 10 else max(b[9] * 1.15, avg4 + 1.0)
        denom = max(0.1, tier_max - tier_min)
        intra = min(1.0, max(0.0, (avg4 - tier_min) / denom))
    else:
        tier = 1 if base_sum < 10.0 else min(10, int(base_sum // 10.0) + 1)
        tier_min = 0.0 if tier == 1 else float((tier - 1) * 10)
        tier_max = float(tier * 10) if tier < 10 else max(100.0, base_sum + 10.0)
        denom = max(0.1, tier_max - tier_min)
        intra = min(1.0, max(0.0, (base_sum - tier_min) / denom))

    tier_label = TIER_TITLES.get(tier, f"Tier {tier}")

    slot = int(form_dict.get("nivel_habilidade", 1) or 1)
    reqs = form_dict.get("requisitos", {})
    has_prior = bool(reqs.get("forma_previa"))
    prior_bonus = 0.06 if has_prior else 0.0
    slot_bonus = min(0.15, max(0.0, (slot - 1) * 0.03))

    rank_score = round(tier + (intra * 0.75) + slot_bonus + prior_bonus, 3)

    return {
        "tier": tier,
        "tier_label": tier_label,
        "base_sum": base_sum,
        "rank_score": rank_score,
    }


def format_tp_display(tp_numeric: int) -> int | str:
    if tp_numeric < 0:
        return PRICELESS_LABEL
    return int(tp_numeric)


def format_tp_display_en(tp_numeric: int) -> int | str:
    if tp_numeric < 0:
        return PRICELESS_LABEL_EN
    return int(tp_numeric)


def parse_tp_numeric(value: Any) -> int:
    if isinstance(value, bool):
        return 0
    if isinstance(value, (int, float)):
        return -1 if int(value) < 0 else int(value)
    if isinstance(value, str):
        stripped = value.strip()
        low = stripped.lower()
        if not stripped or "priceless" in low or "desejo" in low or "shenron" in low or "wish" in low or "quest" in low:
            return -1
        if "inato" in low or "gratuito" in low or "free" in low or "innate" in low:
            return 0
        try:
            clean_num = stripped.replace(" ", "")
            # Allow integer thousands separators like "10,000" or "10.000" safely
            if re.fullmatch(r"-?\d{1,3}([.,]\d{3})+", clean_num):
                clean_num = clean_num.replace(".", "").replace(",", "")
            num = int(parse_locale_float(clean_num, default=-1.0))
            return -1 if num < 0 else num
        except ValueError:
            return -1
    return -1


def _infer_model_type_from_raw(fprops: dict[str, Any], model_scaling: list[float] | None = None) -> str:
    """Infere o tipo de modelo para o editor (`player`, `slim`, `buff`, `giant`) sem alterar o raw."""
    explicit = str(fprops.get("modelType") or "").strip().lower()
    if explicit in ("player", "slim", "buff", "giant", "oozaru"):
        return explicit
    custom = str(fprops.get("customModel") or "").strip().lower()
    if custom:
        if "oozaru" in custom:
            return "giant"
        if "buff" in custom or custom == "buffed":
            return "buff"
        if "slim" in custom:
            return "slim"
        if "giant" in custom or "large" in custom:
            return "giant"
    if model_scaling and max(float(x) for x in model_scaling) >= 1.85:
        return "giant"
    return str(fprops.get("modelType") or "player")


def _extract_model_scaling_list(fprops: dict[str, Any]) -> tuple[float, list[float]]:
    """Extrai escala escalar e vetor `[x, y, z]` de `modelScaling`, `scale` ou `size`."""
    raw_ms = fprops.get("modelScaling")
    if isinstance(raw_ms, (list, tuple)) and len(raw_ms) >= 3:
        vec = [round(float(raw_ms[i]), 4) for i in range(3)]
        return vec[0], vec
    scalar = float(fprops.get("scale") or fprops.get("size") or 1.0)
    return round(scalar, 4), [round(scalar, 4), round(scalar, 4), round(scalar, 4)]


def _build_form_entry(
    *,
    form_id: str,
    display_name: str,
    group_key: str,
    form_type: str,
    level: int,
    tp_num: int,
    buy_from_master: bool,
    fprops: dict[str, Any],
    is_universal: bool = False,
    race_id: str = "",
    mestre: str = "",
    mestre_nome: str = "",
) -> dict[str, Any]:
    detected_origin = detect_addon_origin(
        group_key, form_id, race_id=race_id, is_universal=is_universal
    )
    mults = {
        "forca_str": round(float(fprops.get("strMultiplier", 1.0)), 3),
        "poder_ki_pwr": round(float(fprops.get("pwrMultiplier", 1.0)), 3),
        "defesa_def": round(float(fprops.get("defMultiplier", 1.0)), 3),
        "golpe_skp": round(float(fprops.get("skpMultiplier", 1.0)), 3),
        "estamina_stm": round(float(fprops.get("stmMultiplier", 1.0)), 3),
        "vitalidade_vit": round(float(fprops.get("vitMultiplier", 1.0)), 3),
        "energia_ene": round(float(fprops.get("eneMultiplier", 1.0)), 3),
        "velocidade_spd": round(float(fprops.get("speedMultiplier", 1.0)), 3),
        "velocidade_ataque": round(float(fprops.get("attackSpeed", 1.0)), 3),
    }
    res = {
        "id": form_id,
        "nome": display_name,
        "arvore" if not is_universal else "grupo": group_key,
        "tipo_habilidade": form_type,
        "nivel_habilidade": int(level),
        "custo_tp": format_tp_display(tp_num),
        "custo_tp_numerico": tp_num,
        "comprar_no_mestre": buy_from_master,
        "mestre": str(mestre or ""),
        "mestre_nome": str(mestre_nome or ""),
        "multiplicador_bp": format_bp_string(mults),
        "multiplicador_numerico_base": mults["forca_str"],
        "multiplicadores_detalhados": mults,
        "drenos": {
            "energia_ki": round(float(fprops.get("energyDrain", 0.0)), 4),
            "estamina": round(float(fprops.get("staminaDrain", 0.0)), 4),
            "vida": round(float(fprops.get("healthDrain", 0.0)), 4),
            "mult_estamina_golpe": round(
                float(fprops.get("staminaDrainMultiplier", 1.0)), 3
            ),
            "acumulavel": bool(fprops.get("formStackable", True)),
            "mult_dreno_stack": round(
                float(fprops.get("stackDrainMultiplier", 2.0)), 3
            ),
        },
        "maestria": {
            "maestria_maxima": round(float(fprops.get("maxMastery", 100.0)), 2),
            "ganho_golpe_dado": round(
                float(fprops.get("masteryPerHitDealt", 0.025)), 4
            ),
            "ganho_dano_recebido": round(
                float(fprops.get("masteryPerHitReceived", 0.025)), 4
            ),
            "ganho_passivo_5s": round(
                float(fprops.get("passiveMasteryEveryFiveSeconds", 0.01)), 4
            ),
            "mult_custo_maestria_max": round(
                float(fprops.get("maxCostMultiplier", 0.75)), 3
            ),
            "mult_status_maestria_max": round(
                float(fprops.get("maxStatsMultiplier", 1.0)), 3
            ),
            "maestria_transf_instantanea": round(
                float(fprops.get("instantTransformOnMastery", 40.0)), 2
            ),
            "compartilhar_com": list(fprops.get("shareMasteryWith") or []),
            "mult_compartilhamento": round(
                float(fprops.get("shareMasteryMultiplier", 1.0)), 3
            ),
        },
        "requisitos": {
            "nivel_dmz_minimo": int(fprops.get("requiredDMZLevel", 1)),
            "nivel_requisito": int(fprops.get("levelRequisite", 0)),
            "saga": fprops.get("sagaRequisite") or None,
            "forma_previa": fprops.get("formRequisite") or None,
            "tipo_requisito_forma": str(fprops.get("formRequisiteType") or "all"),
            "incompativel_com": [
                str(x).strip()
                for x in (fprops.get("incompatibleWith") or [])
                if str(x).strip()
            ],
            "maestria_desbloqueio": round(float(fprops.get("unlockOnMastery", 0.0) or 0.0), 2),
            "maestria_stack": round(float(fprops.get("stackOnMastery", 0.0) or 0.0), 2),
            "maestria_transf_gratis": round(float(fprops.get("allowFreeTransformOnMastery", 0.0) or 0.0), 2),
            "dreno_outro_mundo_maestria": round(
                float(
                    fprops.get("otherworldTimeDrainMastered", 1.0)
                    if fprops.get("otherworldTimeDrainMastered") is not None
                    else 1.0
                ),
                3,
            ),
        },
        "efeitos_passivos": [
            {
                "effectId": str(eff.get("effectId") or "").strip(),
                "amplifier": int(eff.get("amplifier", 0) or 0),
                "durationTicks": int(eff.get("durationTicks", 40) or 40),
                "ambient": bool(eff.get("ambient", True)),
                "visible": bool(eff.get("visible", False)),
                "showIcon": bool(eff.get("showIcon", True)),
            }
            for eff in (fprops.get("mobEffects") or [])
            if isinstance(eff, dict) and str(eff.get("effectId") or "").strip()
        ],
        "custos_itens": {
            "ativacao": [
                dict(it) for it in (fprops.get("triggerItemCosts") or []) if isinstance(it, dict)
            ],
            "duracao": [
                dict(it) for it in (fprops.get("durationItemCosts") or []) if isinstance(it, dict)
            ],
        },
        "visual": {
            "cor_aura": normalize_hex_color(fprops.get("auraColor")),
            "estilo_aura": str(
                fprops.get("auraStyle")
                or (
                    "dmzultra"
                    if "ultra" in detected_origin.lower()
                    else ("dmzsparking" if "sparking" in detected_origin.lower() else "dragonminez")
                )
            ),
            "tipo_aura": str(fprops.get("auraType") or "kakarot"),
            "aura_3d_type": str(fprops.get("auraType3D") or "userPreference"),
            "aura_3d_style": copy.deepcopy(fprops.get("aura3DStyle")) if isinstance(fprops.get("aura3DStyle"), dict) else None,
            "cor_cabelo": normalize_hex_color(fprops.get("hairColor")),
            "cor_cabelo_secundaria": normalize_hex_color(fprops.get("hairColor2") or fprops.get("secondaryHairColor")),
            "tipo_cabelo": str(fprops.get("hairType") or "base"),
            "tipo_modelo": _infer_model_type_from_raw(fprops, _extract_model_scaling_list(fprops)[1]),
            "modelo_custom": str(fprops.get("customModel") or ""),
            "brilho_emissivo": bool(fprops.get("emissiveGlow", fprops.get("emissive", False))),
            "cor_olho_1": normalize_hex_color(fprops.get("eye1Color") or fprops.get("eyeColor1")),
            "cor_olho_2": normalize_hex_color(fprops.get("eye2Color") or fprops.get("eyeColor2")),
            "cor_pele": normalize_hex_color(fprops.get("bodyColor1") or fprops.get("skinColor")),
            "cor_pele_2": normalize_hex_color(fprops.get("bodyColor2")),
            "cor_pele_3": normalize_hex_color(fprops.get("bodyColor3")),
            "tipo_olhos": fprops.get("eyesType"),
            "tipo_nariz": fprops.get("noseType"),
            "tipo_boca": fprops.get("mouthType"),
            "has_tail": (
                False
                if fprops.get("hideTail") is True
                else fprops.get("hasTail")
            ),
            "fur_uses_hair_color": bool(fprops.get("furUsesHairColor", False)),
            "hair_code_forcado": str(fprops.get("forcedHairCode") or ""),
            "keep_base_head_bones": bool(fprops.get("keepBaseFormHeadBones", False)),
            "animacao_transformacao": str(fprops.get("transformationAnimation") or "transf.generic"),
            "extra_form_layer": str(fprops.get("extraFormLayer") or ""),
            "extra_form_color": normalize_hex_color(fprops.get("extraFormColor")),
            "extra_aura_layer": int(fprops.get("extraAuraLayer", -1) if fprops.get("extraAuraLayer") is not None else -1),
            "extra_aura_color": normalize_hex_color(fprops.get("extraAuraColor")),
            "extra_aura_type": str(fprops.get("extraAuraType") or ""),
            "escala": _extract_model_scaling_list(fprops)[0],
            "model_scaling": _extract_model_scaling_list(fprops)[1],
            "raios": {
                "ativo": bool(fprops.get("hasLightnings", fprops.get("sparksEnabled", fprops.get("lightning", False)))),
                "cor": normalize_hex_color(fprops.get("lightningColor") or fprops.get("sparksColor")) or "#00FFFF",
                "intensidade": float(fprops.get("sparksIntensity", 1.0)),
            },
            "manto": {
                "ativo": bool(fprops.get("cloakEnabled", False)),
                "estilo": str(fprops.get("cloakStyle") or "fervilhante"),
                "cor_interna": normalize_hex_color(fprops.get("cloakColorInner")) or "#FF4500",
                "cor_borda": normalize_hex_color(fprops.get("cloakColorBorder")) or "#FFD700",
                "opacidade": float(fprops.get("cloakOpacity", 0.7)),
                "velocidade_pulsacao": float(fprops.get("cloakPulseSpeed", 1.0)),
            },
            "outline_shader": {
                "enabled": bool((fprops.get("outlineShader") or {}).get("enabled", False)),
                "primaryColor": normalize_hex_color((fprops.get("outlineShader") or {}).get("primaryColor")) or "#FFFFFF",
                "secondaryColor": normalize_hex_color((fprops.get("outlineShader") or {}).get("secondaryColor")) or "#FFFFFF",
                "outlineThickness": float((fprops.get("outlineShader") or {}).get("outlineThickness", 1.0) or 1.0),
                "fireIntensity": float((fprops.get("outlineShader") or {}).get("fireIntensity", 0.0) or 0.0),
                "colorMode": str((fprops.get("outlineShader") or {}).get("colorMode") or "pulse"),
                "bodyGlow": float((fprops.get("outlineShader") or {}).get("bodyGlow", 0.0) or 0.0),
            } if isinstance(fprops.get("outlineShader"), dict) else {
                "enabled": False,
                "primaryColor": "#FFFFFF",
                "secondaryColor": "#FFFFFF",
                "outlineThickness": 1.0,
                "fireIntensity": 0.0,
                "colorMode": "pulse",
                "bodyGlow": 0.0,
            },
        },
        "addon_origem": detected_origin,
        "_raw_payload": copy.deepcopy(fprops),
    }
    pinfo = compute_power_tier(res)
    res["poder_base_original"] = pinfo["base_sum"]
    res["categoria_poder"] = pinfo["tier"]
    res["tier"] = pinfo["tier"]
    res["tier_label"] = pinfo["tier_label"]
    res["tier_rank_score"] = pinfo["rank_score"]
    return res


def _normalize_loaded_entry(
    entry: dict[str, Any], is_universal: bool, race_id: str = ""
) -> dict[str, Any]:
    """Ensure backwards compatibility when opening older exported JSONs."""
    cloned = copy.deepcopy(entry)
    if cloned.get("id"):
        _check_forbidden_identifier(str(cloned.get("id")), label="form ID")
    raw_lvl = cloned.get("nivel_habilidade", 1)
    lvl_num = _coerce_finite_number(raw_lvl)
    cloned["nivel_habilidade"] = max(0, int(lvl_num)) if lvl_num is not None else 1

    if "custo_tp_numerico" in cloned:
        raw_tp = cloned["custo_tp_numerico"]
        if raw_tp is None:
            tp_num = None
        else:
            tp_coerced = _coerce_finite_number(raw_tp)
            tp_num = int(tp_coerced) if tp_coerced is not None else parse_tp_numeric(cloned.get("custo_tp", -1))
    else:
        tp_num = parse_tp_numeric(cloned.get("custo_tp", -1))
    cloned["custo_tp_numerico"] = tp_num
    cloned["custo_tp"] = format_tp_display(tp_num) if tp_num is not None else "0"
    cloned.setdefault("comprar_no_mestre", False)
    cloned.setdefault("mestre", "")
    cloned.setdefault("mestre_nome", "")
    if cloned.get("comprar_no_mestre") and not cloned.get("mestre_nome"):
        inf_id, inf_nome = infer_master_for_form(
            cloned.get("arvore" if not is_universal else "grupo", ""),
            cloned.get("id", ""),
            cloned.get("tipo_habilidade", ""),
        )
        if inf_id:
            cloned["mestre"] = inf_id
            cloned["mestre_nome"] = inf_nome
    cloned.setdefault(
        "tipo_habilidade",
        cloned.get("arvore" if not is_universal else "grupo", ""),
    )
    cur_origin = str(cloned.get("addon_origem") or "").strip()
    if cur_origin.lower() in _LEGACY_RECLASSIFY_ORIGINS:
        cloned["addon_origem"] = detect_addon_origin(
            cloned.get("arvore" if not is_universal else "grupo", ""),
            cloned.get("id", ""),
            race_id=race_id,
            is_universal=is_universal,
        )
    else:
        cloned["addon_origem"] = cur_origin

    mults = dict(cloned.get("multiplicadores_detalhados", {}))
    base_num = _coerce_finite_number(
        mults.get("forca_str", cloned.get("multiplicador_numerico_base", 1.0))
    )
    base_val = float(base_num) if base_num is not None else 1.0
    for k, default in (
        ("forca_str", base_val),
        ("poder_ki_pwr", base_val),
        ("defesa_def", base_val),
        ("golpe_skp", base_val),
        ("estamina_stm", 1.0),
        ("vitalidade_vit", 1.0),
        ("energia_ene", 1.0),
        ("velocidade_spd", 1.0),
        ("velocidade_ataque", 1.0),
    ):
        coerced = _coerce_finite_number(mults.get(k)) if k in mults else None
        mults[k] = float(coerced) if coerced is not None else float(default)
    cloned["multiplicadores_detalhados"] = mults
    cloned["multiplicador_numerico_base"] = mults["forca_str"]
    cloned["multiplicador_bp"] = format_bp_string(mults)

    drenos = dict(cloned.get("drenos", {}))
    for k, default in (
        ("energia_ki", 0.0),
        ("estamina", 0.0),
        ("vida", 0.0),
        ("mult_estamina_golpe", 1.0),
        ("mult_dreno_stack", 2.0),
    ):
        coerced = _coerce_finite_number(drenos.get(k)) if k in drenos else None
        drenos[k] = float(coerced) if coerced is not None else float(default)
    drenos["acumulavel"] = bool(drenos.get("acumulavel", True))
    cloned["drenos"] = drenos

    maestria = dict(cloned.get("maestria", {}))
    for k, default in (
        ("maestria_maxima", 100.0),
        ("ganho_golpe_dado", 0.025),
        ("ganho_dano_recebido", 0.025),
        ("ganho_passivo_5s", 0.01),
        ("mult_custo_maestria_max", 0.75),
        ("mult_status_maestria_max", 1.0),
        ("maestria_transf_instantanea", 40.0),
    ):
        coerced = _coerce_finite_number(maestria.get(k)) if k in maestria else None
        maestria[k] = float(coerced) if coerced is not None else float(default)
    cloned["maestria"] = maestria

    reqs = dict(cloned.get("requisitos", {}))
    for k, default in (
        ("nivel_dmz_minimo", 1),
        ("nivel_requisito", 0),
        ("saga", None),
        ("forma_previa", None),
        ("tipo_requisito_forma", "all"),
        ("incompativel_com", []),
        ("maestria_desbloqueio", 0.0),
        ("maestria_stack", 0.0),
        ("maestria_transf_gratis", 0.0),
        ("dreno_outro_mundo_maestria", 1.0),
    ):
        reqs.setdefault(k, default)
    reqs["incompativel_com"] = [
        str(x).strip()
        for x in (reqs.get("incompativel_com") or [])
        if str(x).strip()
    ]
    cloned["requisitos"] = reqs

    vis = dict(cloned.get("visual", {}))
    for k in (
        "cor_aura",
        "cor_cabelo",
        "cor_cabelo_secundaria",
        "cor_olho_1",
        "cor_olho_2",
        "cor_pele",
        "cor_pele_2",
        "cor_pele_3",
        "extra_form_color",
        "extra_aura_color",
    ):
        if k in vis or k in (
            "cor_aura",
            "cor_cabelo",
            "cor_cabelo_secundaria",
            "cor_olho_1",
            "cor_olho_2",
            "cor_pele",
            "cor_pele_2",
            "cor_pele_3",
        ):
            vis[k] = normalize_hex_color(vis.get(k))
    addon_low = str(cloned.get("addon_origem") or "").lower()
    default_aura_style = (
        "dmzultra"
        if "ultra" in addon_low
        else ("dmzsparking" if "sparking" in addon_low else "dragonminez")
    )
    vis.setdefault("estilo_aura", default_aura_style)
    vis.setdefault("tipo_aura", "default")
    vis.setdefault("tipo_cabelo", "Base")
    vis.setdefault("tipo_modelo", "Base")
    vis.setdefault("modelo_custom", "")
    vis.setdefault("brilho_emissivo", False)
    vis.setdefault("cor_pele_2", "")
    vis.setdefault("cor_pele_3", "")
    vis.setdefault("tipo_olhos", None)
    vis.setdefault("tipo_nariz", None)
    vis.setdefault("tipo_boca", None)
    vis.setdefault("has_tail", None)
    vis.setdefault("hair_code_forcado", "")
    esc_num = _coerce_finite_number(vis.get("escala"))
    vis["escala"] = float(esc_num) if esc_num is not None else 1.0

    for asset_k in (
        "modelo_custom",
        "tipo_cabelo",
        "tipo_modelo",
        "tipo_aura",
        "estilo_aura",
        "animacao_transformacao",
        "extra_form_layer",
        "extra_aura_type",
        "textura_override",
    ):
        if asset_k in vis and vis[asset_k] is not None:
            vis[asset_k] = _sanitize_asset_text(vis[asset_k], max_len=256)
    if "mod_model_override" in vis and vis["mod_model_override"] is not None:
        vis["mod_model_override"] = _sanitize_asset_text(
            vis["mod_model_override"], max_len=512, allow_json_path_obj=True
        )
    if "hair_code_forcado" in vis and vis["hair_code_forcado"] is not None:
        vis["hair_code_forcado"] = re.sub(
            r"[\x00-\x1f\x7f<>]", "", str(vis["hair_code_forcado"])
        )[:16384]

    raios = dict(vis.get("raios", {})) if isinstance(vis.get("raios"), dict) else {}
    raios.setdefault("ativo", False)
    raios["cor"] = normalize_hex_color(raios.get("cor")) or "#00FFFF"
    raios.setdefault("intensidade", 1.0)
    vis["raios"] = raios

    manto = dict(vis.get("manto", {})) if isinstance(vis.get("manto"), dict) else {}
    manto.setdefault("ativo", False)
    manto.setdefault("estilo", "fervilhante")
    manto["cor_interna"] = normalize_hex_color(manto.get("cor_interna")) or "#FF4500"
    manto["cor_borda"] = normalize_hex_color(manto.get("cor_borda")) or "#FFD700"
    manto.setdefault("opacidade", 0.7)
    manto.setdefault("velocidade_pulsacao", 1.0)
    vis["manto"] = manto

    cloned["visual"] = vis
    cloned.setdefault("_raw_payload", {})
    pinfo = compute_power_tier(cloned)
    cloned["poder_base_original"] = pinfo["base_sum"]
    cloned["categoria_poder"] = pinfo["tier"]
    cloned["tier"] = pinfo["tier"]
    cloned["tier_label"] = pinfo["tier_label"]
    cloned["tier_rank_score"] = pinfo["rank_score"]
    return cloned


def _merge_single_form_changes(
    entry: dict[str, Any], payload: dict[str, Any]
) -> dict[str, Any]:
    if isinstance(payload.get("forma"), dict):
        payload = {**payload["forma"], **payload}
    updated = copy.deepcopy(entry)
    dirty_fields: set[str] = set(str(x) for x in entry.get("_dirty_fields", []) if x)
    for client_dirty in payload.get("modified_fields", []) or []:
        if client_dirty:
            dirty_fields.add(str(client_dirty))

    def _mark(path: str, old_v: Any, new_v: Any) -> None:
        if old_v != new_v:
            dirty_fields.add(path)

    if "nome" in payload and isinstance(payload["nome"], str):
        new_nome = payload["nome"].strip() or updated["nome"]
        _mark("nome", updated.get("nome"), new_nome)
        updated["nome"] = new_nome
    if "nivel_habilidade" in payload:
        new_lvl = max(0, min(50, int(payload["nivel_habilidade"])))
        _mark("nivel_habilidade", updated.get("nivel_habilidade"), new_lvl)
        updated["nivel_habilidade"] = new_lvl
    if "custo_tp_numerico" in payload or "custo_tp" in payload:
        raw_tp = payload.get("custo_tp_numerico", payload.get("custo_tp"))
        tp_num = parse_tp_numeric(raw_tp)
        _mark("custo_tp_numerico", updated.get("custo_tp_numerico"), tp_num)
        updated["custo_tp_numerico"] = tp_num
        updated["custo_tp"] = format_tp_display(tp_num)
    if "comprar_no_mestre" in payload:
        new_buy = bool(payload["comprar_no_mestre"])
        _mark("comprar_no_mestre", updated.get("comprar_no_mestre"), new_buy)
        updated["comprar_no_mestre"] = new_buy
    if "mestre" in payload:
        new_m = str(payload["mestre"]).strip()
        _mark("mestre", updated.get("mestre"), new_m)
        updated["mestre"] = new_m
    if "mestre_nome" in payload:
        new_mn = str(payload["mestre_nome"]).strip()
        _mark("mestre_nome", updated.get("mestre_nome"), new_mn)
        updated["mestre_nome"] = new_mn
    if updated.get("comprar_no_mestre") and not updated.get("mestre_nome"):
        inf_id, inf_nome = infer_master_for_form(
            updated.get("arvore", updated.get("grupo", "")),
            updated.get("id", ""),
            updated.get("tipo_habilidade", ""),
        )
        if inf_id:
            updated["mestre"] = inf_id
            updated["mestre_nome"] = inf_nome
    if "addon_origem" in payload:
        updated["addon_origem"] = str(payload["addon_origem"]).strip()

    if "visual" in payload and isinstance(payload["visual"], dict):
        vis = dict(updated.get("visual", {}))
        for k, v in payload["visual"].items():
            if v is None:
                continue
            if isinstance(v, dict):
                sub = dict(vis.get(k, {})) if isinstance(vis.get(k), dict) else {}
                for sk, sv in v.items():
                    if sub.get(sk) != sv:
                        dirty_fields.add(f"visual.{k}.{sk}")
                        dirty_fields.add(f"visual.{k}")
                sub.update(v)
                vis[k] = sub
            elif isinstance(v, (int, float, bool)):
                if k == "escala" and vis.get("escala") != float(v):
                    old_ms = list(vis.get("model_scaling") or [float(vis.get("escala", 1.0))] * 3)
                    old_s = float(vis.get("escala") or 1.0) or 1.0
                    ratio = float(v) / old_s
                    vis["model_scaling"] = [round(float(ax) * ratio, 4) for ax in old_ms[:3]]
                    dirty_fields.add("visual.model_scaling")
                _mark(f"visual.{k}", vis.get(k), v)
                vis[k] = v
            elif isinstance(v, list):
                _mark(f"visual.{k}", vis.get(k), v)
                vis[k] = list(v)
            else:
                s_val = str(v).strip()
                if s_val and not s_val.startswith("#") and len(s_val) in (3, 6, 8) and ("cor" in k or "color" in k.lower()):
                    s_val = "#" + s_val
                _mark(f"visual.{k}", vis.get(k), s_val)
                vis[k] = s_val
        updated["visual"] = vis

    if "multiplicadores_detalhados" in payload:
        mults = dict(updated["multiplicadores_detalhados"])
        for k, v in payload["multiplicadores_detalhados"].items():
            if k in mults and v is not None:
                new_m = round(parse_locale_float(v, mults.get(k, 1.0)), 4)
                _mark(f"multiplicadores_detalhados.{k}", mults.get(k), new_m)
                mults[k] = new_m
        updated["multiplicadores_detalhados"] = mults
        updated["multiplicador_numerico_base"] = mults["forca_str"]
        updated["multiplicador_bp"] = format_bp_string(mults)

    if "drenos" in payload:
        drenos = dict(updated["drenos"])
        for k, v in payload["drenos"].items():
            if k == "acumulavel":
                new_b = bool(v)
                _mark(f"drenos.{k}", drenos.get(k), new_b)
                drenos[k] = new_b
            elif k in drenos and v is not None:
                new_d = round(parse_locale_float(v, drenos.get(k, 0.0)), 4)
                _mark(f"drenos.{k}", drenos.get(k), new_d)
                drenos[k] = new_d
        updated["drenos"] = drenos

    if "maestria" in payload:
        maestria = dict(updated["maestria"])
        for k, v in payload["maestria"].items():
            if k == "compartilhar_com" and isinstance(v, list):
                new_share = [str(x).strip() for x in v if str(x).strip()]
                _mark("maestria.compartilhar_com", maestria.get("compartilhar_com"), new_share)
                maestria["compartilhar_com"] = new_share
            elif k in maestria and v is not None:
                new_mv = round(parse_locale_float(v, maestria.get(k, 0.0)), 4)
                if k == "maestria_maxima":
                    new_mv = max(1.0, new_mv)
                _mark(f"maestria.{k}", maestria.get(k), new_mv)
                maestria[k] = new_mv
        updated["maestria"] = maestria

    if "efeitos_passivos" in payload and isinstance(payload["efeitos_passivos"], list):
        norm_effects = []
        for eff in payload["efeitos_passivos"]:
            if not isinstance(eff, dict):
                continue
            eid = str(eff.get("effectId") or "").strip()
            if not eid:
                continue
            norm_effects.append(
                {
                    "effectId": eid,
                    "amplifier": max(0, min(255, int(eff.get("amplifier", 0) or 0))),
                    "durationTicks": max(1, min(100000, int(eff.get("durationTicks", 40) or 40))),
                    "ambient": bool(eff.get("ambient", True)),
                    "visible": bool(eff.get("visible", False)),
                    "showIcon": bool(eff.get("showIcon", True)),
                }
            )
        _mark("efeitos_passivos", updated.get("efeitos_passivos"), norm_effects)
        updated["efeitos_passivos"] = norm_effects

    if "custos_itens" in payload and isinstance(payload["custos_itens"], dict):
        ci_in = payload["custos_itens"]
        new_ci = {
            "ativacao": [dict(x) for x in (ci_in.get("ativacao") or []) if isinstance(x, dict)],
            "duracao": [dict(x) for x in (ci_in.get("duracao") or []) if isinstance(x, dict)],
        }
        _mark("custos_itens", updated.get("custos_itens"), new_ci)
        updated["custos_itens"] = new_ci

    if "requisitos" in payload:
        reqs = dict(updated["requisitos"])
        r_in = payload["requisitos"]
        if "nivel_dmz_minimo" in r_in:
            new_dmz = max(1, int(r_in["nivel_dmz_minimo"] or 1))
            _mark("requisitos.nivel_dmz_minimo", reqs.get("nivel_dmz_minimo"), new_dmz)
            reqs["nivel_dmz_minimo"] = new_dmz
        if "nivel_requisito" in r_in:
            new_req = max(0, int(r_in["nivel_requisito"]))
            _mark("requisitos.nivel_requisito", reqs.get("nivel_requisito"), new_req)
            reqs["nivel_requisito"] = new_req
        if "saga" in r_in:
            s_val = str(r_in["saga"] or "").strip()
            new_saga = s_val if s_val else None
            _mark("requisitos.saga", reqs.get("saga"), new_saga)
            reqs["saga"] = new_saga
        if "forma_previa" in r_in:
            f_val = str(r_in["forma_previa"] or "").strip()
            new_fp = f_val if f_val else None
            _mark("requisitos.forma_previa", reqs.get("forma_previa"), new_fp)
            reqs["forma_previa"] = new_fp
        if "tipo_requisito_forma" in r_in:
            t_val = str(r_in["tipo_requisito_forma"] or "all").strip().lower()
            if t_val not in ("all", "any"):
                t_val = "all"
            _mark("requisitos.tipo_requisito_forma", reqs.get("tipo_requisito_forma"), t_val)
            reqs["tipo_requisito_forma"] = t_val
        for rk_num, rk_lo, rk_hi, rk_dec in (
            ("maestria_desbloqueio", 0.0, 1000.0, 2),
            ("maestria_stack", 0.0, 1000.0, 2),
            ("maestria_transf_gratis", 0.0, 1000.0, 2),
            ("dreno_outro_mundo_maestria", 0.0, 100.0, 3),
        ):
            if rk_num in r_in and r_in[rk_num] is not None and str(r_in[rk_num]).strip() != "":
                nv = round(max(rk_lo, min(rk_hi, float(r_in[rk_num]))), rk_dec)
                _mark(f"requisitos.{rk_num}", reqs.get(rk_num), nv)
                reqs[rk_num] = nv
        if "incompativel_com" in r_in:
            inc = r_in["incompativel_com"]
            if isinstance(inc, str):
                new_inc = [x.strip() for x in inc.split(",") if x.strip()]
            elif isinstance(inc, list):
                new_inc = [str(x).strip() for x in inc if str(x).strip()]
            else:
                new_inc = [str(x).strip() for x in reqs.get("incompativel_com", []) if str(x).strip()]
            _mark("requisitos.incompativel_com", reqs.get("incompativel_com"), new_inc)
            reqs["incompativel_com"] = new_inc
        updated["requisitos"] = reqs

    pinfo = compute_power_tier(updated)
    updated["poder_base_original"] = pinfo["base_sum"]
    updated["categoria_poder"] = pinfo["tier"]
    updated["tier"] = pinfo["tier"]
    updated["tier_label"] = pinfo["tier_label"]
    updated["tier_rank_score"] = pinfo["rank_score"]
    if dirty_fields:
        updated["_dirty_fields"] = sorted(dirty_fields)
    return updated


def apply_form_update(
    catalog: dict[str, Any], update_payload: dict[str, Any]
) -> dict[str, Any]:
    """Return a NEW catalog dictionary with the requested form update applied."""
    new_cat = copy.deepcopy(catalog)
    escopo = str(update_payload.get("escopo", "raca")).strip().lower()
    raw_race = str(update_payload.get("raca", "")).strip().lower()
    target_id = str(update_payload.get("id", ""))

    if escopo == "universal" or raw_race in ("universal", "formas_universais_e_stack"):
        grupo = str(update_payload.get("grupo") or update_payload.get("arvore") or "").strip()
        grp_obj = new_cat.get("formas_universais_e_stack", {}).get(grupo)
        if not grp_obj:
            raise KeyError(f"Grupo universal não encontrado: {grupo}")
        new_forms = []
        matched_entry: dict[str, Any] | None = None
        for form in grp_obj["formas"]:
            if form["id"] == target_id:
                matched_entry = _merge_single_form_changes(form, update_payload)
                new_forms.append(matched_entry)
            else:
                new_forms.append(form)
        if matched_entry is None:
            raise KeyError(f"Forma universal não encontrada: {target_id}")
        lvl = matched_entry["nivel_habilidade"]
        if lvl > 0 and (
            "custo_tp_numerico" in update_payload or "custo_tp" in update_payload
        ):
            for f in new_forms:
                if f["id"] != target_id and f["nivel_habilidade"] == lvl:
                    f["custo_tp_numerico"] = matched_entry["custo_tp_numerico"]
                    f["custo_tp"] = matched_entry["custo_tp"]
        grp_obj["formas"] = new_forms
        return new_cat

    race_key = str(update_payload.get("raca", ""))
    tree_key = str(update_payload.get("arvore", ""))
    race_obj = new_cat.get("racas", {}).get(race_key)
    if not race_obj:
        raise KeyError(f"Raça não encontrada: {race_key}")
    tree_obj = race_obj.get("arvores_de_transformacao", {}).get(tree_key)
    if not tree_obj:
        raise KeyError(f"Árvore não encontrada: {tree_key}")

    matched_race_form: dict[str, Any] | None = None
    updated_tree_forms = []
    for form in tree_obj["formas"]:
        if form["id"] == target_id:
            matched_race_form = _merge_single_form_changes(form, update_payload)
            updated_tree_forms.append(matched_race_form)
        else:
            updated_tree_forms.append(form)

    if matched_race_form is None:
        raise KeyError(f"Forma não encontrada: {target_id}")
    tree_obj["formas"] = updated_tree_forms

    skill_type = matched_race_form["tipo_habilidade"]
    skill_lvl = matched_race_form["nivel_habilidade"]
    tp_changed = "custo_tp_numerico" in update_payload or "custo_tp" in update_payload
    master_changed = "comprar_no_mestre" in update_payload

    if tp_changed or master_changed:
        for t_obj in race_obj["arvores_de_transformacao"].values():
            for f in t_obj["formas"]:
                if f["tipo_habilidade"] == skill_type:
                    if master_changed:
                        f["comprar_no_mestre"] = matched_race_form["comprar_no_mestre"]
                    if (
                        tp_changed
                        and skill_lvl > 0
                        and f["nivel_habilidade"] == skill_lvl
                    ):
                        f["custo_tp_numerico"] = matched_race_form["custo_tp_numerico"]
                        f["custo_tp"] = matched_race_form["custo_tp"]

    return new_cat


def _scale_single_entry(
    entry: dict[str, Any], field_group: str, factor: float
) -> dict[str, Any]:
    return _apply_rule_to_entry(
        entry,
        "escala_simples",
        {"campo": field_group, "fator": factor},
    )


def _is_manual_priceless_tp_locked(entry: dict[str, Any]) -> bool:
    """Single-source-of-truth priceless/locked TP guard shared with Smart Auto-Balance Engine."""
    try:
        from dmz_balance_engine import _is_priceless_tp_locked, load_balance_engine_data
        return _is_priceless_tp_locked(entry, load_balance_engine_data())
    except Exception:
        lvl = int(entry.get("nivel_habilidade", 1) or 0)
        if lvl >= 99:
            return True
        raw_tp = entry.get("custo_tp_numerico")
        if raw_tp is None:
            return True
        try:
            tp_val = int(raw_tp)
        except (TypeError, ValueError):
            return True
        return tp_val <= 0 or tp_val >= 100_000_000 or tp_val in (9_999_999, 99_999_999, 999_999_999, 2_147_483_647)


def _apply_rule_to_entry(
    entry: dict[str, Any],
    regra: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    cloned = copy.deepcopy(entry)
    mults = dict(cloned.get("multiplicadores_detalhados", {}))
    base_val = float(
        mults.get("forca_str", cloned.get("multiplicador_numerico_base", 1.0))
    )
    for k in (
        "forca_str",
        "poder_ki_pwr",
        "defesa_def",
        "golpe_skp",
        "estamina_stm",
        "vitalidade_vit",
        "energia_ene",
        "velocidade_spd",
        "velocidade_ataque",
    ):
        mults.setdefault(
            k,
            base_val
            if k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp")
            else 1.0,
        )

    drenos = dict(cloned.get("drenos", {}))
    drenos.setdefault("energia_ki", 0.0)
    drenos.setdefault("estamina", 0.0)
    drenos.setdefault("vida", 0.0)

    orig_tp_val = cloned.get("custo_tp_numerico")
    tp_locked = _is_manual_priceless_tp_locked(cloned)

    if regra in ("escala_simples", "scale"):
        campo = str(payload.get("campo", "tp")).strip().lower()
        fator = float(payload.get("fator", 1.0))
        if fator <= 0:
            raise ValueError("O fator de multiplicação deve ser maior que zero.")
        if campo == "tp":
            if not tp_locked:
                tp_num = int(orig_tp_val)
                scaled = max(1, int(round(tp_num * fator)))
                cloned["custo_tp_numerico"] = scaled
                cloned["custo_tp"] = format_tp_display(scaled)
        elif campo in ("bp", "multiplicadores"):
            for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"):
                mults[k] = round(float(mults[k]) * fator, 3)
        elif campo == "str":
            mults["forca_str"] = round(float(mults["forca_str"]) * fator, 3)
        elif campo == "pwr":
            mults["poder_ki_pwr"] = round(float(mults["poder_ki_pwr"]) * fator, 3)
        elif campo == "def":
            mults["defesa_def"] = round(float(mults["defesa_def"]) * fator, 3)
        elif campo == "spd":
            mults["golpe_skp"] = round(float(mults["golpe_skp"]) * fator, 3)
        elif campo == "ofensivo":
            for k in ("forca_str", "poder_ki_pwr", "golpe_skp"):
                mults[k] = round(float(mults[k]) * fator, 3)
        elif campo == "defensivo":
            for k in ("defesa_def", "vitalidade_vit"):
                mults[k] = round(float(mults[k]) * fator, 3)
        elif campo == "dreno_ki":
            cur_ki = float(drenos.get("energia_ki", 0.0))
            if cur_ki >= 0.0:
                drenos["energia_ki"] = round(cur_ki * fator, 4)
        elif campo == "dreno_estamina":
            cur_stm = float(drenos.get("estamina", 0.0))
            if cur_stm >= 0.0:
                drenos["estamina"] = round(cur_stm * fator, 4)
        elif campo == "velocidade":
            for k in ("velocidade_spd", "velocidade_ataque"):
                mults[k] = round(float(mults[k]) * fator, 3)

    elif regra == "risco_recompensa":
        fator_bp = float(payload.get("fator_bp", 1.30))
        fator_dreno_ki = float(payload.get("fator_dreno_ki", 1.50))
        fator_dreno_stm = float(payload.get("fator_dreno_estamina", 1.50))
        for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"):
            mults[k] = round(float(mults[k]) * fator_bp, 3)
        cur_ki = float(drenos.get("energia_ki", 0.0))
        if cur_ki > 0.0:
            drenos["energia_ki"] = round(cur_ki * fator_dreno_ki, 4)
        elif cur_ki == 0.0 and fator_dreno_ki > 1.0 and mults["forca_str"] >= 2.0:
            drenos["energia_ki"] = 0.08
        # cur_ki < 0.0 (intentional Ki regeneration like Metal/Metal-Core) is strictly preserved!
        cur_stm = float(drenos.get("estamina", 0.0))
        if cur_stm > 0.0:
            drenos["estamina"] = round(cur_stm * fator_dreno_stm, 4)

    elif regra in ("teto_hierarquico", "hierarchical_tier"):
        import math

        teto_maximo = float(payload.get("teto_maximo", payload.get("limite_maximo", 50.0)))
        piso_minimo = float(payload.get("piso_minimo", 4.0))
        curva = str(payload.get("curva", "suave"))

        if teto_maximo <= piso_minimo:
            teto_maximo = piso_minimo + 1.0

        pinfo = compute_power_tier(cloned)
        rank = pinfo["rank_score"]

        # Rank ranges from ~1.0 to ~10.5. Normalize progress x in [0.0, 1.0]
        x = min(1.0, max(0.0, (rank - 1.0) / 9.0))

        if curva == "suave":
            factor_curve = (x ** 1.15)
        elif curva == "agressiva":
            factor_curve = (x ** 1.35)
        elif curva == "logaritmica":
            factor_curve = math.log1p(x * (math.e - 1.0))
        else:  # "linear"
            factor_curve = x

        target_sum = round(piso_minimo + (teto_maximo - piso_minimo) * factor_curve, 3)

        current_sum = sum(
            float(mults[k])
            for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp")
        )
        if current_sum > 0:
            scale_ratio = target_sum / current_sum
            for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"):
                mults[k] = round(max(0.1, float(mults[k]) * scale_ratio), 3)

    elif regra == "teto_maximo":
        tipo_teto = str(payload.get("tipo_teto", "soma"))
        limite = float(payload.get("limite_maximo", 50.0))
        if tipo_teto == "hierarquico":
            pinfo = compute_power_tier(cloned)
            rank = pinfo["rank_score"]
            x = min(1.0, max(0.0, (rank - 1.0) / 9.0))
            curva = str(payload.get("curva", "suave"))
            factor_curve = (x ** 1.15) if curva == "suave" else ((x ** 1.35) if curva == "agressiva" else x)
            piso_minimo = float(payload.get("piso_minimo", 4.0))
            if limite <= piso_minimo:
                limite = piso_minimo + 1.0
            target_sum = round(piso_minimo + (limite - piso_minimo) * factor_curve, 3)
            current_sum = sum(
                float(mults[k])
                for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp")
            )
            if current_sum > 0:
                scale_ratio = target_sum / current_sum
                for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"):
                    mults[k] = round(max(0.1, float(mults[k]) * scale_ratio), 3)
        elif tipo_teto == "soma":
            soma_atual = sum(
                float(mults[k])
                for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp")
            )
            if soma_atual > limite and soma_atual > 0:
                ratio = limite / soma_atual
                for k in (
                    "forca_str",
                    "poder_ki_pwr",
                    "defesa_def",
                    "golpe_skp",
                ):
                    mults[k] = round(float(mults[k]) * ratio, 3)
        elif tipo_teto == "individual":
            for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"):
                if float(mults[k]) > limite:
                    mults[k] = round(limite, 3)

    elif regra == "recalcular_tp":
        ratio = float(payload.get("ratio_tp_por_bp", 25000.0))
        preservar = bool(payload.get("preservar_especiais", True))
        if not (preservar and tp_locked):
            soma_bp = sum(
                float(mults[k])
                for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp")
            )
            calc_tp = max(1000, int(round((soma_bp / 4.0) * ratio)))
            cloned["custo_tp_numerico"] = calc_tp
            cloned["custo_tp"] = format_tp_display(calc_tp)

    elif regra == "normalizar_drenos":
        teto = float(payload.get("teto_dreno_ki", 0.60))
        piso = float(payload.get("piso_dreno_ki", 0.05))
        preservar_zero = bool(payload.get("preservar_zero_drain", True))
        cur_ki = float(drenos.get("energia_ki", 0.0))
        # Intentional negative Ki drain (e.g., Metal / Metal-Core regen) is ALWAYS preserved!
        if cur_ki < 0.0:
            pass
        elif cur_ki > teto:
            drenos["energia_ki"] = teto
        elif cur_ki == 0.0:
            if not preservar_zero and mults["forca_str"] >= 3.0:
                drenos["energia_ki"] = piso
        elif cur_ki < piso and mults["forca_str"] >= 3.0:
            drenos["energia_ki"] = piso

    elif regra == "especializacao":
        papel = str(payload.get("papel", "berserker"))
        intens = max(0.25, min(2.0, float(payload.get("intensidade", 1.0) or 1.0)))
        _adj = lambda base_f: 1.0 + (base_f - 1.0) * intens
        if papel == "berserker":
            mults["forca_str"] = round(mults["forca_str"] * _adj(1.4), 3)
            mults["poder_ki_pwr"] = round(mults["poder_ki_pwr"] * _adj(1.2), 3)
            mults["defesa_def"] = round(mults["defesa_def"] * _adj(0.8), 3)
            mults["velocidade_spd"] = round(mults["velocidade_spd"] * _adj(0.9), 3)
        elif papel == "ki_blaster":
            mults["poder_ki_pwr"] = round(mults["poder_ki_pwr"] * _adj(1.5), 3)
            mults["golpe_skp"] = round(mults["golpe_skp"] * _adj(1.25), 3)
            mults["forca_str"] = round(mults["forca_str"] * _adj(0.8), 3)
            cur_ki = float(drenos.get("energia_ki", 0.0))
            if cur_ki >= 0.0:
                drenos["energia_ki"] = round(max(0.1, cur_ki * _adj(1.2)), 4)
        elif papel == "tanque":
            mults["defesa_def"] = round(mults["defesa_def"] * _adj(1.6), 3)
            mults["vitalidade_vit"] = round(mults["vitalidade_vit"] * _adj(1.4), 3)
            mults["velocidade_spd"] = round(mults["velocidade_spd"] * _adj(0.75), 3)
            mults["forca_str"] = round(mults["forca_str"] * _adj(0.85), 3)
        elif papel == "speedster":
            mults["velocidade_spd"] = round(mults["velocidade_spd"] * _adj(1.5), 3)
            mults["velocidade_ataque"] = round(mults["velocidade_ataque"] * _adj(1.4), 3)
            mults["defesa_def"] = round(mults["defesa_def"] * _adj(0.8), 3)
        elif papel == "equilibrado":
            avg = (mults["forca_str"] + mults["poder_ki_pwr"] + mults["defesa_def"] + mults["golpe_skp"]) / 4.0
            blend = min(1.0, 0.5 * intens)
            for k_eq in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"):
                mults[k_eq] = round(mults[k_eq] * (1.0 - blend) + avg * blend, 3)

    cloned["multiplicadores_detalhados"] = mults
    cloned["multiplicador_numerico_base"] = mults["forca_str"]
    cloned["multiplicador_bp"] = format_bp_string(mults)
    cloned["drenos"] = drenos
    pinfo = compute_power_tier(cloned)
    cloned["poder_base_original"] = pinfo["base_sum"]
    cloned["categoria_poder"] = pinfo["tier"]
    cloned["tier"] = pinfo["tier"]
    cloned["tier_label"] = pinfo["tier_label"]
    cloned["tier_rank_score"] = pinfo["rank_score"]
    dirty = set(str(x) for x in cloned.get("_dirty_fields", []) if x)
    dirty_fields_to_add = {
        *[f"multiplicadores_detalhados.{k}" for k in mults],
        "drenos.energia_ki",
        "drenos.estamina",
        "drenos.vida",
    }
    if cloned.get("custo_tp_numerico") != orig_tp_val:
        dirty_fields_to_add.add("custo_tp_numerico")
    dirty.update(dirty_fields_to_add)
    cloned["_dirty_fields"] = sorted(dirty)
    return cloned


def apply_batch_balance(
    catalog: dict[str, Any],
    payload: dict[str, Any],
) -> dict[str, Any]:
    """Immutably apply advanced batch balancing rules across a scope and optional selected form IDs."""
    if not isinstance(payload, dict):
        raise ValueError("Payload inválido para balanceamento em lote.")

    new_cat = copy.deepcopy(catalog)
    regra = str(payload.get("regra", "escala_simples"))
    target_scope = payload.get("escopo_alvo", payload.get("escopo", {"tipo": "tudo"}))
    scope_type = target_scope.get("tipo", "tudo")
    target_race = target_scope.get("raca")
    target_tree = target_scope.get("arvore")
    target_group = target_scope.get("grupo")

    selected_ids = payload.get("formas_selecionadas")
    selected_set = set(selected_ids) if selected_ids is not None else None

    # Scope shared-slot TP sync strictly per (race_key, skill_type, skill_level) and only when TP actually changed on non-priceless forms!
    tp_rule_active = regra == "recalcular_tp" or (
        regra in ("escala_simples", "scale") and str(payload.get("campo", "tp")).strip().lower() == "tp"
    )
    updated_race_tp_map: dict[tuple[str, str, int], int] = {}
    updated_univ_tp_map: dict[tuple[str, int], int] = {}

    if scope_type in ("tudo", "raca", "arvore"):
        for r_key, r_obj in new_cat.get("racas", {}).items():
            if scope_type in ("raca", "arvore") and r_key != target_race:
                continue
            for t_key, t_obj in r_obj.get("arvores_de_transformacao", {}).items():
                if scope_type == "arvore" and t_key != target_tree:
                    continue
                new_forms = []
                for f in t_obj.get("formas", []):
                    if selected_set is not None and f.get("id") not in selected_set:
                        new_forms.append(f)
                    else:
                        scaled = _apply_rule_to_entry(f, regra, payload)
                        new_forms.append(scaled)
                        if tp_rule_active and not _is_manual_priceless_tp_locked(scaled):
                            lvl = int(scaled.get("nivel_habilidade", 0) or 0)
                            st = str(scaled.get("tipo_habilidade", "") or "")
                            if 0 < lvl < 90 and st:
                                updated_race_tp_map[(r_key, st, lvl)] = int(scaled["custo_tp_numerico"])
                t_obj["formas"] = new_forms

    if scope_type in ("tudo", "universal"):
        for g_key, g_obj in new_cat.get("formas_universais_e_stack", {}).items():
            if scope_type == "universal" and target_group and g_key != target_group:
                continue
            new_forms = []
            for f in g_obj.get("formas", []):
                if selected_set is not None and f.get("id") not in selected_set:
                    new_forms.append(f)
                else:
                    scaled = _apply_rule_to_entry(f, regra, payload)
                    new_forms.append(scaled)
                    if tp_rule_active and not _is_manual_priceless_tp_locked(scaled):
                        lvl = int(scaled.get("nivel_habilidade", 0) or 0)
                        st = str(scaled.get("tipo_habilidade", "") or "")
                        if 0 < lvl < 90 and st:
                            updated_univ_tp_map[(st, lvl)] = int(scaled["custo_tp_numerico"])
            g_obj["formas"] = new_forms

    if updated_race_tp_map:
        for r_key, r_obj in new_cat.get("racas", {}).items():
            for t_obj in r_obj.get("arvores_de_transformacao", {}).values():
                for f in t_obj.get("formas", []):
                    if _is_manual_priceless_tp_locked(f):
                        continue
                    pair = (
                        r_key,
                        str(f.get("tipo_habilidade", "") or ""),
                        int(f.get("nivel_habilidade", 0) or 0),
                    )
                    if pair in updated_race_tp_map:
                        tp_val = updated_race_tp_map[pair]
                        f["custo_tp_numerico"] = tp_val
                        f["custo_tp"] = format_tp_display(tp_val)
    if updated_univ_tp_map:
        for g_obj in new_cat.get("formas_universais_e_stack", {}).values():
            for f in g_obj.get("formas", []):
                if _is_manual_priceless_tp_locked(f):
                    continue
                pair = (
                    str(f.get("tipo_habilidade", "") or ""),
                    int(f.get("nivel_habilidade", 0) or 0),
                )
                if pair in updated_univ_tp_map:
                    tp_val = updated_univ_tp_map[pair]
                    f["custo_tp_numerico"] = tp_val
                    f["custo_tp"] = format_tp_display(tp_val)

    return new_cat


def apply_batch_scale(
    catalog: dict[str, Any],
    target_scope: dict[str, Any],
    field_group: str,
    factor: float,
) -> dict[str, Any]:
    """Immutably scale TP or BP multipliers across a scope (tudo, raca, arvore, universal)."""
    return apply_batch_balance(
        catalog,
        {
            "regra": "escala_simples",
            "campo": field_group,
            "fator": factor,
            "escopo_alvo": target_scope,
        },
    )


def _extract_fprops_from_payload(payload: dict[str, Any]) -> dict[str, Any]:
    """Constrói um payload raw DMZ completo e validado contra `FormValidator` para novas formas."""
    fprops: dict[str, Any] = copy.deepcopy(FORM_DATA_REQUIRED_DEFAULTS)
    if payload.get("id"):
        fprops["name"] = validate_form_key(str(payload["id"]))
    mults = payload.get("multiplicadores_detalhados", {})
    if mults:
        fprops["strMultiplier"] = clamp_validator_field("strMultiplier", float(mults.get("forca_str", 1.0)))
        fprops["pwrMultiplier"] = clamp_validator_field("pwrMultiplier", float(mults.get("poder_ki_pwr", 1.0)))
        fprops["defMultiplier"] = clamp_validator_field("defMultiplier", float(mults.get("defesa_def", 1.0)))
        fprops["skpMultiplier"] = clamp_validator_field("skpMultiplier", float(mults.get("golpe_skp", 1.0)))
        fprops["stmMultiplier"] = clamp_validator_field("stmMultiplier", float(mults.get("estamina_stm", 1.0)))
        fprops["vitMultiplier"] = clamp_validator_field("vitMultiplier", float(mults.get("vitalidade_vit", 1.0)))
        fprops["eneMultiplier"] = clamp_validator_field("eneMultiplier", float(mults.get("energia_ene", 1.0)))
        fprops["speedMultiplier"] = clamp_validator_field("speedMultiplier", float(mults.get("velocidade_spd", 1.0)))
        fprops["attackSpeed"] = clamp_validator_field("attackSpeed", float(mults.get("velocidade_ataque", 1.0)))
    elif "multiplicador_numerico_base" in payload:
        b = clamp_validator_field("strMultiplier", float(payload["multiplicador_numerico_base"]))
        fprops["strMultiplier"] = b
        fprops["pwrMultiplier"] = b
        fprops["defMultiplier"] = b
        fprops["skpMultiplier"] = b

    drenos = payload.get("drenos", {})
    if drenos:
        fprops["energyDrain"] = clamp_validator_field("energyDrain", float(drenos.get("energia_ki", 0.0)))
        fprops["staminaDrain"] = clamp_validator_field("staminaDrain", float(drenos.get("estamina", 0.0)))
        fprops["healthDrain"] = clamp_validator_field("healthDrain", float(drenos.get("vida", 0.0)))
        fprops["staminaDrainMultiplier"] = clamp_validator_field("staminaDrainMultiplier", float(drenos.get("mult_estamina_golpe", 1.0)))
        fprops["formStackable"] = bool(drenos.get("acumulavel", True))
        fprops["stackDrainMultiplier"] = clamp_validator_field("stackDrainMultiplier", float(drenos.get("mult_dreno_stack", 2.0)))

    maestria = payload.get("maestria", {})
    if maestria:
        fprops["maxMastery"] = clamp_validator_field("maxMastery", float(maestria.get("maestria_maxima", 100.0)))
        fprops["masteryPerHitDealt"] = clamp_validator_field("masteryPerHitDealt", float(maestria.get("ganho_golpe_dado", 0.025)))
        fprops["masteryPerHitReceived"] = clamp_validator_field("masteryPerHitReceived", float(maestria.get("ganho_dano_recebido", 0.025)))
        fprops["passiveMasteryEveryFiveSeconds"] = clamp_validator_field("passiveMasteryEveryFiveSeconds", float(maestria.get("ganho_passivo_5s", 0.01)))
        fprops["maxCostMultiplier"] = clamp_validator_field("maxCostMultiplier", float(maestria.get("mult_custo_maestria_max", 0.75)))
        fprops["maxStatsMultiplier"] = clamp_validator_field("maxStatsMultiplier", float(maestria.get("mult_status_maestria_max", 1.0)))
        fprops["instantTransformOnMastery"] = clamp_validator_field("instantTransformOnMastery", float(maestria.get("maestria_transf_instantanea", 40.0)))

    reqs = payload.get("requisitos", {})
    if reqs:
        fprops["requiredDMZLevel"] = clamp_validator_field("requiredDMZLevel", max(1, int(reqs.get("nivel_dmz_minimo", 1) or 1)))
        fprops["levelRequisite"] = clamp_validator_field("levelRequisite", int(reqs.get("nivel_requisito", 0)))
        fprops["sagaRequisite"] = str(reqs.get("saga") or "")
        fprops["formRequisite"] = str(reqs.get("forma_previa") or "")
        fprops["incompatibleWith"] = list(reqs.get("incompativel_com", []))

    vis = payload.get("visual", {})
    if vis:
        if vis.get("cor_aura"):
            fprops["auraColor"] = normalize_hex_color(vis.get("cor_aura")) or "#FFFFFF"
        if vis.get("tipo_aura"):
            fprops["auraType"] = str(vis.get("tipo_aura"))
        if vis.get("estilo_aura"):
            fprops["auraStyle"] = str(vis.get("estilo_aura"))
        if vis.get("aura_3d_type"):
            fprops["auraType3D"] = str(vis.get("aura_3d_type"))
        if isinstance(vis.get("aura_3d_style"), dict):
            fprops["aura3DStyle"] = copy.deepcopy(vis["aura_3d_style"])
        if vis.get("cor_cabelo"):
            fprops["hairColor"] = normalize_hex_color(vis.get("cor_cabelo")) or "#FFFFFF"
        if vis.get("tipo_cabelo"):
            fprops["hairType"] = str(vis.get("tipo_cabelo"))
        if vis.get("modelo_custom"):
            fprops["customModel"] = str(vis.get("modelo_custom") or "").strip()
        elif vis.get("tipo_modelo") in ("buff", "slim"):
            fprops["customModel"] = "buffed" if vis.get("tipo_modelo") == "buff" else "slim"
        if vis.get("cor_olho_1"):
            fprops["eye1Color"] = normalize_hex_color(vis.get("cor_olho_1"))
        if vis.get("cor_olho_2"):
            fprops["eye2Color"] = normalize_hex_color(vis.get("cor_olho_2"))
        if vis.get("cor_pele"):
            fprops["bodyColor1"] = normalize_hex_color(vis.get("cor_pele"))
        if vis.get("cor_pele_2"):
            fprops["bodyColor2"] = normalize_hex_color(vis.get("cor_pele_2"))
        if vis.get("cor_pele_3"):
            fprops["bodyColor3"] = normalize_hex_color(vis.get("cor_pele_3"))
        if vis.get("has_tail") is not None:
            fprops["hideTail"] = not bool(vis.get("has_tail"))
        if vis.get("hair_code_forcado"):
            fprops["forcedHairCode"] = str(vis.get("hair_code_forcado") or "")
        if isinstance(vis.get("model_scaling"), (list, tuple)) and len(vis["model_scaling"]) >= 3:
            fprops["modelScaling"] = [round(float(x), 4) for x in vis["model_scaling"][:3]]
        elif "escala" in vis and vis["escala"] is not None:
            sc = round(float(vis["escala"]), 4)
            fprops["modelScaling"] = [sc, sc, sc]
        raios = vis.get("raios", {}) if isinstance(vis.get("raios"), dict) else {}
        raios_on = bool(raios.get("ativo", raios.get("ativado", False)))
        fprops["hasLightnings"] = raios_on
        if raios.get("cor"):
            fprops["lightningColor"] = normalize_hex_color(raios.get("cor"))

    fprops["unlockOnSkillLevel"] = clamp_validator_field("unlockOnSkillLevel", max(1, int(payload.get("nivel_habilidade", 1) or 1)))
    return fprops


def add_form(catalog: dict[str, Any], payload: dict[str, Any]) -> dict[str, Any]:
    """Immutably insert a new transformation into the catalog with full validation."""
    new_cat = copy.deepcopy(catalog)
    escopo = str(payload.get("escopo", "raca")).strip().lower()
    raw_race = str(payload.get("raca", "")).strip().lower()
    target_id = str(payload.get("id", "")).strip().lower()
    if not target_id:
        raise ValueError("ID da transformação não pode ser vazio.")

    clean_id = validate_form_key(target_id)
    display_name = (
        str(payload.get("nome", "")).strip()
        or clean_id.replace("_", " ").title()
    )

    if escopo == "universal" or raw_race in ("universal", "formas_universais_e_stack"):
        grupo = str(payload.get("grupo") or payload.get("arvore") or "geral").strip().lower() or "geral"
        univ_map = new_cat.setdefault("formas_universais_e_stack", {})
        if grupo not in univ_map:
            univ_map[grupo] = {
                "arquivo": f"{grupo}.json",
                "tipo": grupo,
                "formas": [],
            }
        grp_obj = univ_map[grupo]
        if any(f["id"] == clean_id for f in grp_obj["formas"]):
            raise ValueError(
                f"Forma com ID '{clean_id}' já existe no grupo universal '{grupo}'."
            )

        new_entry = _build_form_entry(
            form_id=clean_id,
            display_name=display_name,
            group_key=grupo,
            form_type=str(payload.get("tipo_habilidade", grupo)),
            level=int(payload.get("nivel_habilidade", 1)),
            tp_num=parse_tp_numeric(
                payload.get("custo_tp_numerico", payload.get("custo_tp", 0))
            ),
            buy_from_master=bool(payload.get("comprar_no_mestre", False)),
            fprops=_extract_fprops_from_payload(payload),
            is_universal=True,
            mestre=str(payload.get("mestre", "")),
            mestre_nome=str(payload.get("mestre_nome", "")),
        )
        new_entry["addon_origem"] = payload.get("addon_origem") or detect_addon_origin(
            grupo, clean_id
        )
        new_entry["origem_custom"] = True
        grp_obj["formas"].append(new_entry)
        new_cat["total_transformacoes"] = (
            new_cat.get("total_transformacoes", 0) + 1
        )
        return new_cat

    race_key = str(payload.get("raca", "")).strip().lower()
    if not race_key:
        raise ValueError("Raça alvo deve ser especificada.")
    tree_key = str(payload.get("arvore", "")).strip().lower()
    if not tree_key:
        tree_key = "custom_forms"

    racas_map = new_cat.setdefault("racas", {})
    if race_key not in racas_map:
        racas_map[race_key] = {
            "id_raca": race_key,
            "nome_exibicao": resolve_race_friendly_name(race_key),
            "total_formas": 0,
            "total_arvores": 0,
            "arvores_de_transformacao": {},
        }
        new_cat["total_racas"] = len(racas_map)

    race_obj = racas_map[race_key]
    trees = race_obj.setdefault("arvores_de_transformacao", {})
    if tree_key not in trees:
        trees[tree_key] = {
            "arquivo": f"{tree_key}.json",
            "tipo_habilidade": tree_key,
            "total_formas": 0,
            "formas": [],
        }
        race_obj["total_arvores"] = len(trees)

    tree_obj = trees[tree_key]
    if any(f["id"] == clean_id for f in tree_obj["formas"]):
        raise ValueError(
            f"Forma com ID '{clean_id}' já existe na árvore '{tree_key}' da raça '{race_key}'."
        )

    new_entry = _build_form_entry(
        form_id=clean_id,
        display_name=display_name,
        group_key=tree_key,
        form_type=str(
            payload.get(
                "tipo_habilidade", tree_obj.get("tipo_habilidade", tree_key)
            )
        ),
        level=int(payload.get("nivel_habilidade", 1)),
        tp_num=parse_tp_numeric(
            payload.get("custo_tp_numerico", payload.get("custo_tp", 0))
        ),
        buy_from_master=bool(payload.get("comprar_no_mestre", False)),
        fprops=_extract_fprops_from_payload(payload),
        is_universal=False,
        mestre=str(payload.get("mestre", "")),
        mestre_nome=str(payload.get("mestre_nome", "")),
    )
    new_entry["addon_origem"] = payload.get("addon_origem") or detect_addon_origin(
        tree_key, clean_id
    )
    new_entry["origem_custom"] = True
    tree_obj["formas"].append(new_entry)
    tree_obj["total_formas"] = len(tree_obj["formas"])
    race_obj["total_formas"] = sum(len(t["formas"]) for t in trees.values())
    new_cat["total_transformacoes"] = (
        new_cat.get("total_transformacoes", 0) + 1
    )
    return new_cat


def delete_form(catalog: dict[str, Any], payload: dict[str, Any]) -> dict[str, Any]:
    """Immutably remove a transformation from the catalog."""
    new_cat = copy.deepcopy(catalog)
    escopo = str(payload.get("escopo", "raca")).strip().lower()
    raw_race = str(payload.get("raca", "")).strip().lower()
    target_id = str(payload.get("id", "")).strip().lower()
    if not target_id:
        raise ValueError("ID da transformação a ser removida não pode ser vazio.")

    if escopo == "universal" or raw_race in ("universal", "formas_universais_e_stack"):
        grupo = str(payload.get("grupo") or payload.get("arvore") or "").strip().lower()
        univ_map = new_cat.get("formas_universais_e_stack", {})
        if grupo not in univ_map:
            raise KeyError(f"Grupo universal '{grupo}' não encontrado.")
        grp_obj = univ_map[grupo]
        orig_len = len(grp_obj["formas"])
        grp_obj["formas"] = [f for f in grp_obj["formas"] if f["id"] != target_id]
        if len(grp_obj["formas"]) == orig_len:
            raise KeyError(
                f"Forma universal '{target_id}' não encontrada no grupo '{grupo}'."
            )
        new_cat["total_transformacoes"] = max(
            0, new_cat.get("total_transformacoes", 0) - 1
        )
        return new_cat

    race_key = str(payload.get("raca", "")).strip().lower()
    tree_key = str(payload.get("arvore", "")).strip().lower()
    race_obj = new_cat.get("racas", {}).get(race_key)
    if not race_obj:
        raise KeyError(f"Raça '{race_key}' não encontrada.")
    tree_obj = race_obj.get("arvores_de_transformacao", {}).get(tree_key)
    if not tree_obj:
        raise KeyError(f"Árvore '{tree_key}' não encontrada na raça '{race_key}'.")

    orig_len = len(tree_obj["formas"])
    tree_obj["formas"] = [f for f in tree_obj["formas"] if f["id"] != target_id]
    if len(tree_obj["formas"]) == orig_len:
        raise KeyError(f"Forma '{target_id}' não encontrada na árvore '{tree_key}'.")

    tree_obj["total_formas"] = len(tree_obj["formas"])
    race_obj["total_formas"] = sum(
        len(t["formas"]) for t in race_obj["arvores_de_transformacao"].values()
    )
    new_cat["total_transformacoes"] = max(
        0, new_cat.get("total_transformacoes", 0) - 1
    )
    return new_cat


def _dmz_curve_value(
    stat_value: float,
    base_scaling: float,
    max_scaling: float,
    knee: float = 100000.0,
) -> float:
    """Exact replica of StatsData.curveValue(double, double, double, double) in dragonminez-2.2.1."""
    x = float(stat_value)
    s0 = float(base_scaling)
    smax = float(max_scaling)
    if x <= 0.0:
        return x * s0
    k = max(1.0, float(knee or 100000.0))
    u = min(x, k)
    val = s0 * u + (smax - s0) * (u * u * u) / (3.0 * k * k)
    if x > k:
        val += smax * (x - k)
    return val


def _extract_race_class_config(
    race_stats: dict[str, Any] | None,
    class_id: str | None = None,
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    """Extract (class_cfg, base_stats, stat_scaling) cleanly from stats.json.
    Supports BOTH:
      - DMZ Revamp format: classes = {"race": {...}} (combined additively with classes/*.json)
      - Vanilla DragonMineZ 2.2.1 format (no Revamp): classes = {"warrior": {...}, "martialartist": {...}, ...}
    """
    stats_cfg = race_stats if isinstance(race_stats, dict) else {}
    classes = stats_cfg.get("classes")
    race_class: dict[str, Any] = stats_cfg
    if isinstance(classes, dict) and classes:
        cid = str(class_id or "").strip().lower()
        if cid and cid != "none" and isinstance(classes.get(cid), dict):
            race_class = classes[cid]
        elif isinstance(classes.get("race"), dict):
            race_class = classes["race"]
        elif isinstance(classes.get("warrior"), dict):
            race_class = classes["warrior"]
        else:
            first_dict = next((v for v in classes.values() if isinstance(v, dict)), None)
            if first_dict is not None:
                race_class = first_dict
    base_stats = race_class.get("baseStats") if isinstance(race_class.get("baseStats"), dict) else {}
    scaling = race_class.get("statScaling") if isinstance(race_class.get("statScaling"), dict) else {}
    return race_class, base_stats, scaling


def _resolved_curve_max(base_val: float | None, max_val: float | None, ratio: float) -> float:
    """Exact replica of DmzClassConfigManager.resolvedCurveMax(base, max, ratio)."""
    if max_val is not None:
        return max(0.0, float(max_val))
    b = float(base_val or 0.0)
    return max(0.0, b * ratio)


def merge_race_and_class_stats(
    race_stats: dict[str, Any] | None,
    class_stats: dict[str, Any] | None,
) -> dict[str, Any]:
    """Exact replica of DmzClassConfigManager.merge(raceDefaultStats, classStats) in dmzrevamp-2.2.4:
    sums baseStats, statScaling (with DEF*2.0 / VIT*4.0 resolvedCurveMax fallback), and regen fields.
    """
    r_cls, r_base, r_sc = _extract_race_class_config(race_stats)
    if not isinstance(class_stats, dict) or not class_stats:
        return {"classes": {"race": dict(r_cls)}}
    c_cls, c_base, c_sc = _extract_race_class_config(class_stats)

    def _sum_num(a: Any, b: Any, default: float = 0.0) -> float:
        if a is None and b is None:
            return default
        return float(a or 0.0) + float(b or 0.0)

    merged_base = {
        k: int(round(_sum_num(r_base.get(k), c_base.get(k), 0.0)))
        for k in ("STR", "SKP", "RES", "VIT", "PWR", "ENE")
    }
    r_def = r_sc.get("DEF_scaling")
    c_def = c_sc.get("DEF_scaling")
    r_vit = r_sc.get("VIT_scaling")
    c_vit = c_sc.get("VIT_scaling")
    merged_sc = {
        "STR_scaling": round(_sum_num(r_sc.get("STR_scaling"), c_sc.get("STR_scaling"), 1.0), 6),
        "SKP_scaling": round(_sum_num(r_sc.get("SKP_scaling"), c_sc.get("SKP_scaling"), 1.0), 6),
        "STM_scaling": round(_sum_num(r_sc.get("STM_scaling"), c_sc.get("STM_scaling"), 1.0), 6),
        "DEF_scaling": round(_sum_num(r_def, c_def, 1.0), 6),
        "DEF_scaling_max": round(
            _resolved_curve_max(r_def, r_sc.get("DEF_scaling_max"), 2.0)
            + _resolved_curve_max(c_def, c_sc.get("DEF_scaling_max"), 2.0),
            6,
        ),
        "VIT_scaling": round(_sum_num(r_vit, c_vit, 1.0), 6),
        "VIT_scaling_max": round(
            _resolved_curve_max(r_vit, r_sc.get("VIT_scaling_max"), 4.0)
            + _resolved_curve_max(c_vit, c_sc.get("VIT_scaling_max"), 4.0),
            6,
        ),
        "PWR_scaling": round(_sum_num(r_sc.get("PWR_scaling"), c_sc.get("PWR_scaling"), 1.0), 6),
        "ENE_scaling": round(_sum_num(r_sc.get("ENE_scaling"), c_sc.get("ENE_scaling"), 1.0), 6),
    }

    merged_cls: dict[str, Any] = {
        "baseStats": merged_base,
        "statScaling": merged_sc,
    }
    for fld in ("baseHp5", "hp5VitScaling", "baseEp5", "ep5EneScaling", "baseSp5", "sp5StmScaling", "sp5ResScaling"):
        if r_cls.get(fld) is not None or c_cls.get(fld) is not None:
            merged_cls[fld] = round(_sum_num(r_cls.get(fld), c_cls.get(fld), 0.0), 6)
    return {"classes": {"race": merged_cls}}


def compute_stats_and_bars(
    race_stats: dict[str, Any] | None,
    attributes: dict[str, Any] | None,
    multipliers: dict[str, Any] | None,
    mastery_pct: float = 0.0,
    max_stat_mult: float = 1.0,
    stack_multipliers: dict[str, Any] | None = None,
    vit_curve_knee: float = 100000.0,
    def_curve_knee: float = 100000.0,
    multiply_stack_multipliers: bool = True,
    class_stats: dict[str, Any] | None = None,
    class_id: str | None = None,
) -> dict[str, Any]:
    """Calculate exact in-game maximums for HP, KI, and STM, scaled combat attributes,
    reduced offense, and passive regeneration verified against StatsData.class (dragonminez-2.2.1)
    and DmzClassConfigManager.merge (dmzrevamp-2.2.4).
    Automatically handles:
      - Revamp mode (stats.json has classes.race + external classes/*.json -> additive merge)
      - Vanilla DMZ mode (no Revamp: stats.json has classes.warrior/martialartist/... -> direct lookup)
    """
    raw_classes = (race_stats or {}).get("classes") if isinstance(race_stats, dict) else None
    has_revamp_race_entry = isinstance(raw_classes, dict) and isinstance(raw_classes.get("race"), dict)
    cid = str(class_id or "").strip().lower() or None

    if has_revamp_race_entry and isinstance(class_stats, dict) and class_stats:
        effective_stats = merge_race_and_class_stats(race_stats, class_stats)
        race_class, base_stats, scaling = _extract_race_class_config(effective_stats)
    elif isinstance(raw_classes, dict) and cid and cid != "none" and isinstance(raw_classes.get(cid), dict):
        race_class, base_stats, scaling = _extract_race_class_config(race_stats, class_id=cid)
    elif not has_revamp_race_entry and isinstance(class_stats, dict) and class_stats and not isinstance(raw_classes, dict):
        effective_stats = merge_race_and_class_stats(race_stats, class_stats)
        race_class, base_stats, scaling = _extract_race_class_config(effective_stats)
    else:
        race_class, base_stats, scaling = _extract_race_class_config(race_stats, class_id=cid)

    attrs = dict(attributes or {})
    str_val = float(attrs.get("STR", attrs.get("forca", base_stats.get("STR", 5) * 10)))
    def_val = float(attrs.get("DEF", attrs.get("RES", attrs.get("defesa", base_stats.get("RES", 2) * 10))))
    skp_raw = attrs.get("SKP", attrs.get("golpe", attrs.get("SPD", attrs.get("velocidade", base_stats.get("SKP", 3) * 10))))
    skp_val = float(skp_raw)
    spd_val = float(attrs.get("SPD", attrs.get("velocidade", skp_val)))
    pwr_val = float(attrs.get("PWR", attrs.get("poder", base_stats.get("PWR", 1) * 10)))
    ene_val = float(attrs.get("ENE", attrs.get("energia", base_stats.get("ENE", 1) * 10)))
    vit_val = float(attrs.get("VIT", attrs.get("vitalidade", base_stats.get("VIT", 1) * 10)))

    mastery_ratio = max(0.0, min(1.0, float(mastery_pct or 0.0) / 100.0))
    stat_factor = 1.0 + mastery_ratio * (max(0.1, float(max_stat_mult if max_stat_mult is not None else 1.0)) - 1.0)

    mults = dict(multipliers or {})
    s_mults = dict(stack_multipliers or {})

    # Exact StatsData.applyMasteryStatBonus: if base_m <= 1.0, mastery does NOT modify it;
    # otherwise formMult = base_m * stat_factor.
    def _eff_mult(key: str, default: float = 1.0) -> float:
        base_m = float(mults.get(key, default))
        scaled_m = (base_m * stat_factor) if base_m > 1.0 else base_m
        stk_m = float(s_mults.get(key, 1.0)) if s_mults else 1.0
        if multiply_stack_multipliers:
            return scaled_m * stk_m
        return 1.0 + (scaled_m - 1.0) + (stk_m - 1.0)

    m_str = _eff_mult("forca_str", 1.0)
    m_pwr = _eff_mult("poder_ki_pwr", 1.0)
    m_def = _eff_mult("defesa_def", 1.0)
    m_skp = _eff_mult("golpe_skp", 1.0)
    m_spd = _eff_mult("velocidade_spd", 1.0)
    m_vit = _eff_mult("vitalidade_vit", 1.0)
    m_ene = _eff_mult("energia_ene", 1.0)
    m_stm = _eff_mult("estamina_stm", 1.0)

    str_scaling = float(scaling.get("STR_scaling", 1.0))
    skp_scaling = float(scaling.get("SKP_scaling", 1.0))
    stm_scaling = float(scaling.get("STM_scaling", 1.0))
    def_scaling = float(scaling.get("DEF_scaling", 1.0))
    def_scaling_max = max(0.0, float(scaling.get("DEF_scaling_max", def_scaling)))
    vit_scaling = float(scaling.get("VIT_scaling", 1.0))
    vit_scaling_max = max(0.0, float(scaling.get("VIT_scaling_max", vit_scaling)))
    pwr_scaling = float(scaling.get("PWR_scaling", 1.0))
    ene_scaling = float(scaling.get("ENE_scaling", 1.0))

    curved_vit = _dmz_curve_value(vit_val, vit_scaling, vit_scaling_max, vit_curve_knee)
    curved_def = _dmz_curve_value(def_val, def_scaling, def_scaling_max, def_curve_knee)

    # Exact StatsData / DmzRevamp scaled combat attributes
    final_str = round(str_val * str_scaling * m_str, 1)
    final_def = round(curved_def * m_def, 1)
    final_skp = round(skp_val * skp_scaling * m_skp, 1)
    final_spd = round(spd_val * skp_scaling * m_skp, 1)
    final_pwr = round(pwr_val * pwr_scaling * m_pwr, 1)
    final_vit = round(curved_vit * m_vit, 1)
    final_ene = round(ene_val * ene_scaling * m_ene, 1)
    final_stm = round(def_val * stm_scaling * m_stm, 1)

    # Exact StatsData.getMaxHealth / getMaxEnergy / getMaxStamina (dragonminez-2.2.1):
    #   maxHP  = 20.0 + curveValue(VIT, VIT_scaling, VIT_scaling_max, vitCurveKnee) * totalMult("VIT")
    #   maxKI  = 20.0 + ENE * ENE_scaling * totalMult("ENE")
    #   maxSTM = max(0.0, 20.0 + RES * STM_scaling * totalMult("STM"))
    max_hp = max(1, int(round(20.0 + curved_vit * m_vit)))
    max_ki = max(1, int(round(20.0 + ene_val * ene_scaling * m_ene)))
    max_stm = max(0, int(round(20.0 + def_val * stm_scaling * m_stm)))

    # Exact StatsData.getReducedOffense() at 100% powerRelease (no form multipliers)
    melee_no_bonus = 1.0 + str_val * str_scaling
    strike_no_bonus = 1.0 + (skp_val * skp_scaling + str_val * str_scaling * 0.25)
    ki_no_bonus = pwr_val * pwr_scaling
    reduced_offense = round(melee_no_bonus + strike_no_bonus + ki_no_bonus, 4)

    # Exact passive regeneration per second (StatsData.getHealth/Energy/StaminaRegenPerSecond)
    base_hp5 = float(race_class.get("baseHp5", 1.25))
    hp5_vit_sc = float(race_class.get("hp5VitScaling", 0.04))
    base_ep5 = float(race_class.get("baseEp5", 4.75))
    ep5_ene_sc = float(race_class.get("ep5EneScaling", 0.095))
    base_sp5 = float(race_class.get("baseSp5", 11.75))
    sp5_stm_sc = float(race_class.get("sp5StmScaling", 0.11))
    sp5_res_sc = float(race_class.get("sp5ResScaling", 0.0))

    hp_regen_sec = round((base_hp5 + (vit_val * m_vit) * hp5_vit_sc) / 5.0, 2)
    ki_regen_sec = round((base_ep5 + (ene_val * m_ene) * ep5_ene_sc) / 5.0, 2)
    stm_regen_sec = round((base_sp5 + (vit_val * m_vit) * sp5_stm_sc + (def_val * m_stm) * sp5_res_sc) / 5.0, 2)

    return {
        "atributos_base": {
            "STR": str_val,
            "DEF": def_val,
            "SPD": spd_val,
            "PWR": pwr_val,
            "SKP": skp_val,
            "ENE": ene_val,
            "VIT": vit_val,
        },
        "atributos_finais": {
            "STR": final_str,
            "DEF": final_def,
            "SPD": final_spd,
            "PWR": final_pwr,
            "SKP": final_skp,
            "ENE": final_ene,
            "VIT": final_vit,
            "STM": final_stm,
        },
        "race_scaling": {
            "STR_scaling": str_scaling,
            "SKP_scaling": skp_scaling,
            "STM_scaling": stm_scaling,
            "DEF_scaling": def_scaling,
            "DEF_scaling_max": def_scaling_max,
            "VIT_scaling": vit_scaling,
            "VIT_scaling_max": vit_scaling_max,
            "PWR_scaling": pwr_scaling,
            "ENE_scaling": ene_scaling,
        },
        "multiplicadores_efetivos": {
            "forca_str": round(m_str, 4),
            "poder_ki_pwr": round(m_pwr, 4),
            "defesa_def": round(m_def, 4),
            "golpe_skp": round(m_skp, 4),
            "velocidade_spd": round(m_spd, 4),
            "vitalidade_vit": round(m_vit, 4),
            "energia_ene": round(m_ene, 4),
            "estamina_stm": round(m_stm, 4),
        },
        "stat_factor": round(stat_factor, 4),
        "reduced_offense": reduced_offense,
        "regen_passiva_segundo": {
            "hp": hp_regen_sec,
            "ki": ki_regen_sec,
            "stm": stm_regen_sec,
        },
        "max_hp": max_hp,
        "max_ki": max_ki,
        "max_stm": max_stm,
    }


def compute_drain_rates_and_autonomy(
    max_hp: int | float,
    max_ki: int | float,
    max_stm: int | float,
    drains: dict[str, Any] | None,
    mastery_pct: float = 0.0,
    max_cost_mult: float = 0.75,
    stack_active: bool = False,
    stack_drain_mult: float = 1.0,
    baseline_form_drain: float = 80.0,
    reduced_offense: float | None = None,
    passive_regen: dict[str, Any] | None = None,
    power_release_pct: float = 100.0,
) -> dict[str, Any]:
    """Calculate exact per-second and per-tick (20 TPS) form drain rates and autonomy
    verified against StatsData.getAdjusted*Drain / getEffective*Drain and TickHandler.handleActiveFormDrains
    in dragonminez-2.2.1 (with combat.json baselineFormDrain = 80).
    """
    dr = drains or {}
    ki_d = float(dr.get("energia_ki", 0.0))
    stm_d = float(dr.get("estamina", 0.0))
    hp_d = float(dr.get("vida", 0.0))

    mastery_ratio = max(0.0, min(1.0, float(mastery_pct or 0.0) / 100.0))
    c_mult = max(0.05, min(2.0, float(max_cost_mult if max_cost_mult is not None else 0.75)))
    # Exact StatsData.getMasteryCostFactor
    cost_factor = 1.0 + mastery_ratio * (c_mult - 1.0)
    stk_mult = max(0.1, float(stack_drain_mult if stack_active else 1.0))
    base_div = max(1.0, float(baseline_form_drain or 80.0))
    release = max(0.0, min(1.0, float(power_release_pct if power_release_pct is not None else 100.0) / 100.0))

    def _calc_effective_sec(raw_val: float, max_pool: float, kind: str) -> tuple[float, float]:
        if raw_val == 0.0:
            return 0.0, 1.0
        eff_raw = raw_val * stk_mult
        if eff_raw < 0.0:
            scaled = (eff_raw / cost_factor) * release * base_div
            return round(min(-1.0, scaled), 2), 1.0
        adj = max(1.0, eff_raw * cost_factor * release * base_div)
        pool = max(1.0, float(max_pool))
        if kind == "ki":
            off_ratio = (
                max(1.0, float(reduced_offense) / max(1.0, pool * 5.0))
                if reduced_offense is not None
                else 1.0
            )
            pct_floor = pool * (raw_val * 0.01) * 0.75 * cost_factor
            return round(adj * off_ratio + pct_floor, 2), round(off_ratio, 4)
        off_ratio = (
            max(1.0, float(reduced_offense) / max(1.0, pool * 1.5))
            if reduced_offense is not None
            else 1.0
        )
        pct_floor = pool * 0.005 * cost_factor
        return round(adj * off_ratio + pct_floor, 2), round(off_ratio, 4)

    ki_pts_sec, ki_off_ratio = _calc_effective_sec(ki_d, float(max_ki), "ki")
    stm_pts_sec, stm_off_ratio = _calc_effective_sec(stm_d, float(max_stm), "stm")
    hp_pts_sec, hp_off_ratio = _calc_effective_sec(hp_d, float(max_hp), "hp")

    ki_tick = round(ki_pts_sec / 20.0, 4)
    stm_tick = round(stm_pts_sec / 20.0, 4)
    hp_tick = round(hp_pts_sec / 20.0, 4)

    # TickHandler.handleActiveFormDrains runs once every 20 ticks (1s) applying Math.round(effDrain)
    ki_autonomy = round(float(max_ki) / ki_pts_sec, 1) if ki_pts_sec > 0 else None
    stm_autonomy = round(float(max_stm) / stm_pts_sec, 1) if stm_pts_sec > 0 else None
    hp_autonomy = round(float(max_hp) / hp_pts_sec, 1) if hp_pts_sec > 0 else None

    valid_autonomies = [a for a in (ki_autonomy, stm_autonomy, hp_autonomy) if a is not None]
    overall_autonomy = min(valid_autonomies) if valid_autonomies else None

    # Optional net drain accounting for passive out-of-combat regen
    preg = passive_regen if isinstance(passive_regen, dict) else {}
    ki_reg = float(preg.get("ki", 0.0))
    stm_reg = float(preg.get("stm", 0.0))
    hp_reg = float(preg.get("hp", 0.0))
    net_ki_sec = round(ki_pts_sec - ki_reg, 2) if preg else ki_pts_sec
    net_stm_sec = round(stm_pts_sec - stm_reg, 2) if preg else stm_pts_sec
    net_hp_sec = round(hp_pts_sec - hp_reg, 2) if preg else hp_pts_sec

    net_autos = []
    if net_ki_sec > 0:
        net_autos.append(round(float(max_ki) / net_ki_sec, 1))
    if net_stm_sec > 0:
        net_autos.append(round(float(max_stm) / net_stm_sec, 1))
    if net_hp_sec > 0:
        net_autos.append(round(float(max_hp) / net_hp_sec, 1))
    net_overall_autonomy = min(net_autos) if net_autos else None

    return {
        "ticks_per_second": 20,
        "baseline_form_drain": base_div,
        "cost_factor": round(cost_factor, 4),
        "stack_factor": round(stk_mult, 4),
        "offense_ratios": {
            "ki": ki_off_ratio,
            "stm": stm_off_ratio,
            "hp": hp_off_ratio,
        },
        "ki_dreno_tick": ki_tick,
        "estamina_dreno_tick": stm_tick,
        "vida_dreno_tick": hp_tick,
        "ki_dreno_segundo": ki_pts_sec,
        "estamina_dreno_segundo": stm_pts_sec,
        "vida_dreno_segundo": hp_pts_sec,
        "dreno_liquido_segundo": {
            "ki": net_ki_sec,
            "stm": net_stm_sec,
            "hp": net_hp_sec,
        },
        "ki_regenerando": ki_pts_sec < 0,
        "estamina_regenerando": stm_pts_sec < 0,
        "vida_regenerando": hp_pts_sec < 0,
        "autonomia_ki_segundos": ki_autonomy,
        "autonomia_estamina_segundos": stm_autonomy,
        "autonomia_vida_segundos": hp_autonomy,
        "autonomia_geral_segundos": overall_autonomy,
        "autonomia_com_regen_segundos": net_overall_autonomy,
    }


def reorder_forms(
    catalog: dict[str, Any],
    race_id: str,
    tree_id: str,
    new_order: list[str],
    auto_update_skill_level: bool = True,
    chain_previous_forms: bool = False,
) -> dict[str, Any]:
    """Reorder forms inside a tree, optionally updating unlockOnSkillLevel (1, 2, 3...) and chaining previous forms."""
    new_cat = copy.deepcopy(catalog)
    is_univ = race_id in ("universal", "formas_universais_e_stack")
    if is_univ:
        univ_map = new_cat.setdefault("formas_universais_e_stack", {})
        if tree_id not in univ_map:
            raise KeyError(f"Grupo universal '{tree_id}' não encontrado.")
        forms_list = univ_map[tree_id].get("formas", [])
    else:
        race_obj = new_cat.setdefault("racas", {}).get(race_id)
        if not race_obj:
            raise KeyError(f"Raça '{race_id}' não encontrada.")
        tree_obj = race_obj.setdefault("arvores_de_transformacao", {}).get(tree_id)
        if not tree_obj:
            raise KeyError(f"Árvore '{tree_id}' não encontrada na raça '{race_id}'.")
        forms_list = tree_obj.get("formas", [])

    forms_by_id = {f["id"]: f for f in forms_list}
    reordered = []
    seen = set()
    for fid in new_order:
        if fid in forms_by_id and fid not in seen:
            reordered.append(forms_by_id[fid])
            seen.add(fid)
    for f in forms_list:
        if f["id"] not in seen:
            reordered.append(f)

    if auto_update_skill_level:
        for idx, f in enumerate(reordered, start=1):
            if int(f.get("nivel_habilidade", 0)) != idx:
                dirty = set(str(x) for x in f.get("_dirty_fields", []) if x)
                dirty.add("nivel_habilidade")
                f["_dirty_fields"] = sorted(dirty)
            f["nivel_habilidade"] = idx
            if isinstance(f.get("_raw_payload"), dict):
                f["_raw_payload"]["unlockOnSkillLevel"] = idx

    if chain_previous_forms:
        for idx, f in enumerate(reordered):
            prev_id = reordered[idx - 1]["id"] if idx > 0 else None
            reqs = f.setdefault("requisitos", {})
            if reqs.get("forma_previa") != prev_id:
                dirty = set(str(x) for x in f.get("_dirty_fields", []) if x)
                dirty.add("requisitos.forma_previa")
                f["_dirty_fields"] = sorted(dirty)
            reqs["forma_previa"] = prev_id
            if isinstance(f.get("_raw_payload"), dict):
                f["_raw_payload"]["formRequisite"] = prev_id or ""

    if is_univ:
        univ_map[tree_id]["formas"] = reordered
    else:
        tree_obj["formas"] = reordered
    return new_cat


def reorder_groups(
    catalog: dict[str, Any],
    race_id: str,
    new_group_order: list[str],
) -> dict[str, Any]:
    """Reorder main transformation groups (Form Lines) within a race.
    Preserves all groups, moving any unmentioned existing groups to the end.
    """
    if not race_id:
        raise ValueError("ID da raça é obrigatório.")
    new_cat = copy.deepcopy(catalog)
    is_univ = race_id in ("universal", "formas_universais_e_stack")
    if is_univ:
        groups_map = new_cat.setdefault("formas_universais_e_stack", {})
    else:
        race_obj = new_cat.setdefault("racas", {}).get(race_id)
        if not race_obj:
            raise KeyError(f"Raça '{race_id}' não encontrada.")
        groups_map = race_obj.setdefault("arvores_de_transformacao", {})

    reordered_groups: dict[str, Any] = {}
    seen = set()
    for g_id in new_group_order:
        if g_id in groups_map and g_id not in seen:
            reordered_groups[g_id] = groups_map[g_id]
            seen.add(g_id)
    for g_id, g_val in groups_map.items():
        if g_id not in seen:
            reordered_groups[g_id] = g_val
            seen.add(g_id)

    if is_univ:
        new_cat["formas_universais_e_stack"] = reordered_groups
    else:
        race_obj["arvores_de_transformacao"] = reordered_groups
        race_obj["form_lines_order"] = list(reordered_groups.keys())
        race_obj["_groups_reordered"] = True

    return new_cat


def organize_catalog_by_tier(
    catalog: dict[str, Any],
    race_id: str | None = None,
    tree_id: str | None = None,
    sort_groups: bool = True,
    sort_forms: bool = True,
    update_skill_levels: bool = True,
) -> dict[str, Any]:
    """Organiza estágios e grupos de transformação do Tier mais baixo (T1 no topo)
    ao Tier mais alto (T10 abaixo), recalculando a soma dos 6 atributos principais."""
    new_cat = copy.deepcopy(catalog)

    def _sort_tree_forms(tree_obj: dict[str, Any]) -> tuple[int, float]:
        flist = list(tree_obj.get("formas", []))
        for f in flist:
            pinfo = compute_power_tier(f)
            f["poder_base_original"] = pinfo["base_sum"]
            f["categoria_poder"] = pinfo["tier"]
            f["tier"] = pinfo["tier"]
            f["tier_label"] = pinfo["tier_label"]
            f["tier_rank_score"] = pinfo["rank_score"]
        if sort_forms and flist:
            flist.sort(
                key=lambda f: (
                    int(f.get("categoria_poder", 1)),
                    float(f.get("poder_base_original", 6.0)),
                    int(f.get("nivel_habilidade", 1)),
                    str(f.get("id", "")),
                )
            )
            if update_skill_levels:
                for idx, f in enumerate(flist, start=1):
                    if int(f.get("nivel_habilidade", 0)) != idx:
                        f["nivel_habilidade"] = idx
                        dirty = set(str(x) for x in f.get("_dirty_fields", []) if x)
                        dirty.add("nivel_habilidade")
                        f["_dirty_fields"] = sorted(dirty)
            tree_obj["formas"] = flist
        if not flist:
            return (99, 9999.0)
        return (
            min(int(f.get("categoria_poder", 1)) for f in flist),
            round(sum(float(f.get("poder_base_original", 6.0)) for f in flist) / len(flist), 3),
        )

    if race_id in ("universal", "formas_universais_e_stack"):
        univ = new_cat.setdefault("formas_universais_e_stack", {})
        for g_key, g_obj in univ.items():
            if not tree_id or g_key == tree_id:
                _sort_tree_forms(g_obj)
        return new_cat

    racas_map = new_cat.setdefault("racas", {})
    target_races = [race_id] if (race_id and race_id in racas_map) else list(racas_map.keys())
    for rk in target_races:
        r_obj = racas_map[rk]
        trees = r_obj.get("arvores_de_transformacao", {})
        group_scores: dict[str, tuple[int, float, int, str]] = {}
        for t_key, t_obj in trees.items():
            if not tree_id or t_key == tree_id:
                min_t, avg_sum = _sort_tree_forms(t_obj)
            else:
                flist = t_obj.get("formas", [])
                min_t = min((int(f.get("categoria_poder", 1)) for f in flist), default=99)
                avg_sum = (sum(float(f.get("poder_base_original", 6.0)) for f in flist) / len(flist)) if flist else 9999.0
            ftype = str(t_obj.get("tipo_habilidade") or t_key).lower()
            is_primary = 0 if (ftype in ("superforms", "firstforms", "hollowevolution", "zanpakutoforms", "frostforms") or "super" in t_key.lower()) else 1
            group_scores[t_key] = (min_t, avg_sum, is_primary, t_key)

        if sort_groups and not tree_id and trees:
            sorted_keys = sorted(trees.keys(), key=lambda tk: group_scores[tk])
            r_obj["arvores_de_transformacao"] = {tk: trees[tk] for tk in sorted_keys}
            r_obj["form_lines_order"] = sorted_keys
            r_obj["_groups_reordered"] = True

    return new_cat


def move_form(
    catalog: dict[str, Any],
    source_race: str,
    source_tree: str,
    form_id: str,
    target_race: str,
    target_tree: str,
) -> dict[str, Any]:
    """Move a transformation form from one race/tree group to another."""
    if not source_race or not source_tree or not form_id or not target_race or not target_tree:
        raise ValueError("Todos os parâmetros de origem e destino são obrigatórios para mover a forma.")

    new_cat = copy.deepcopy(catalog)
    is_src_univ = source_race in ("universal", "formas_universais_e_stack")
    is_tgt_univ = target_race in ("universal", "formas_universais_e_stack")

    # 1. Locate and extract source form
    found_form = None
    if is_src_univ:
        src_grp = new_cat.setdefault("formas_universais_e_stack", {}).get(source_tree)
        if not src_grp:
            raise KeyError(f"Grupo universal de origem '{source_tree}' não encontrado.")
        flist = src_grp.get("formas", [])
        for idx, f in enumerate(flist):
            if f.get("id") == form_id:
                found_form = flist.pop(idx)
                break
    else:
        src_race_obj = new_cat.setdefault("racas", {}).get(source_race)
        if not src_race_obj:
            raise KeyError(f"Raça de origem '{source_race}' não encontrada.")
        src_tree_obj = src_race_obj.setdefault("arvores_de_transformacao", {}).get(source_tree)
        if not src_tree_obj:
            raise KeyError(f"Árvore de origem '{source_tree}' não encontrada na raça '{source_race}'.")
        flist = src_tree_obj.get("formas", [])
        for idx, f in enumerate(flist):
            if f.get("id") == form_id:
                found_form = flist.pop(idx)
                break
        src_tree_obj["total_formas"] = len(flist)
        src_race_obj["total_formas"] = sum(
            len(t.get("formas", [])) for t in src_race_obj.get("arvores_de_transformacao", {}).values()
        )

    if not found_form:
        raise KeyError(f"Forma '{form_id}' não encontrada em '{source_race}/{source_tree}'.")

    # Update origin hint
    found_form["origin_hint"] = {"race": target_race, "tree": target_tree}

    # 2. Insert into target race/tree
    if is_tgt_univ:
        tgt_map = new_cat.setdefault("formas_universais_e_stack", {})
        tgt_grp = tgt_map.setdefault(
            target_tree,
            {
                "arquivo": f"{target_tree}.json",
                "tipo": target_tree,
                "formas": [],
            },
        )
        if any(x.get("id") == form_id for x in tgt_grp["formas"]):
            found_form["id"] = f"{form_id}_{secrets.token_hex(2)}"
        tgt_grp["formas"].append(found_form)
    else:
        tgt_races = new_cat.setdefault("racas", {})
        tgt_race_obj = tgt_races.setdefault(
            target_race,
            {
                "id_raca": target_race,
                "nome_exibicao": RACE_FRIENDLY_NAMES.get(target_race, target_race.capitalize()),
                "total_formas": 0,
                "total_arvores": 0,
                "arvores_de_transformacao": {},
            },
        )
        tgt_trees = tgt_race_obj.setdefault("arvores_de_transformacao", {})
        tgt_tree_obj = tgt_trees.setdefault(
            target_tree,
            {
                "arquivo": f"{target_tree}.json",
                "tipo_habilidade": target_tree,
                "total_formas": 0,
                "formas": [],
            },
        )
        if any(x.get("id") == form_id for x in tgt_tree_obj["formas"]):
            found_form["id"] = f"{form_id}_{secrets.token_hex(2)}"
        tgt_tree_obj["formas"].append(found_form)
        tgt_tree_obj["total_formas"] = len(tgt_tree_obj["formas"])
        tgt_race_obj["total_formas"] = sum(
            len(t.get("formas", [])) for t in tgt_trees.values()
        )
        tgt_race_obj["total_arvores"] = len(tgt_trees)
        new_cat["total_racas"] = len(tgt_races)

    return new_cat


def duplicate_form(
    catalog: dict[str, Any],
    race_id: str,
    tree_id: str,
    form_id: str,
    new_id: str = "",
    new_name: str = "",
    custom_model: str = "",
    new_level: int | None = None,
) -> dict[str, Any]:
    """Duplicate an existing transformation stage directly in its tree."""
    new_cat = copy.deepcopy(catalog)
    is_univ = race_id in ("universal", "formas_universais_e_stack")
    if is_univ:
        target_container = new_cat.setdefault("formas_universais_e_stack", {}).get(tree_id, {})
    else:
        target_container = (
            new_cat.setdefault("racas", {})
            .get(race_id, {})
            .get("arvores_de_transformacao", {})
            .get(tree_id, {})
        )
    forms_list = target_container.get("formas", [])
    src_idx = next((i for i, f in enumerate(forms_list) if f["id"] == form_id), None)
    if src_idx is None:
        raise KeyError(f"Forma original '{form_id}' não encontrada.")

    src = forms_list[src_idx]
    clean_id = (
        re.sub(r"[^a-z0-9_]", "_", str(new_id).strip().lower())
        if new_id
        else f"{form_id}_clone"
    )
    # Ensure uniqueness
    candidate_id = clean_id
    counter = 1
    existing_ids = {f["id"] for f in forms_list}
    while candidate_id in existing_ids:
        candidate_id = f"{clean_id}_{counter}"
        counter += 1

    clone_entry = copy.deepcopy(src)
    clone_entry["id"] = candidate_id
    clone_entry["nome"] = new_name.strip() if new_name else f"{src.get('nome', form_id)} (Cópia)"
    clone_entry["origem_custom"] = True
    clone_entry["nivel_habilidade"] = (
        max(1, int(new_level))
        if new_level is not None and str(new_level).strip() != ""
        else int(src.get("nivel_habilidade", 1)) + 1
    )
    clean_cm = str(custom_model or "").strip()
    if clean_cm:
        vis = dict(clone_entry.get("visual") or {})
        vis["modelo_custom"] = clean_cm
        clone_entry["visual"] = vis
        dirty = set(str(x) for x in clone_entry.get("_dirty_fields", []) if x)
        dirty.add("visual.modelo_custom")
        clone_entry["_dirty_fields"] = sorted(dirty)
    if "_raw_payload" in clone_entry and isinstance(clone_entry["_raw_payload"], dict):
        clone_entry["_raw_payload"]["name"] = candidate_id
        clone_entry["_raw_payload"]["unlockOnSkillLevel"] = clone_entry["nivel_habilidade"]
        if clean_cm:
            clone_entry["_raw_payload"]["customModel"] = clean_cm

    forms_list.insert(src_idx + 1, clone_entry)
    target_container["formas"] = forms_list
    target_container["total_formas"] = len(forms_list)
    if not is_univ and race_id in new_cat.get("racas", {}):
        r_obj = new_cat["racas"][race_id]
        r_obj["total_formas"] = sum(
            len(t.get("formas", []))
            for t in r_obj.get("arvores_de_transformacao", {}).values()
        )
    new_cat["total_transformacoes"] = new_cat.get("total_transformacoes", 0) + 1
    return new_cat


def create_race(catalog: dict[str, Any], payload: dict[str, Any]) -> dict[str, Any]:
    """Immutably create a new custom playable race (compatible with DragonMineZ 2.2.1)."""
    new_cat = copy.deepcopy(catalog)
    raw_id = str(payload.get("id") or payload.get("race_id") or "").strip().lower()
    if not raw_id:
        raise ValueError("Race ID cannot be empty.")
    clean_id = _sanitize_race_id(raw_id)
    if not clean_id or clean_id in ("universal", "formas_universais_e_stack", "all"):
        raise ValueError(f"Invalid race ID: '{raw_id}'.")

    racas_map = new_cat.setdefault("racas", {})
    if clean_id in racas_map:
        raise ValueError(f"Race '{clean_id}' already exists in this catalog.")

    display_name = str(payload.get("display_name") or payload.get("nome") or "").strip()
    if not display_name:
        display_name = clean_id.replace("_", " ").title()

    use_vanilla_skin = bool(payload.get("use_vanilla_skin", payload.get("useVanillaSkin", False)))
    custom_model = (
        "human"
        if use_vanilla_skin
        else str(payload.get("custom_model") or payload.get("customModel") or "").strip()
    )
    has_gender = bool(payload.get("has_gender", payload.get("hasGender", True)))
    has_saiyan_tail = bool(payload.get("has_saiyan_tail", payload.get("hasSaiyanTail", False)))
    is_layered = bool(payload.get("is_layered", payload.get("isLayered", not use_vanilla_skin)))
    scale = round(max(0.4, min(4.0, float(payload.get("model_scale", 0.9375) or 0.9375))), 4)

    body_c1 = normalize_hex_color(payload.get("body_color_1") or "#FFE0BD") or "#FFE0BD"
    body_c2 = normalize_hex_color(payload.get("body_color_2") or "#D4A373") or "#D4A373"
    body_c3 = normalize_hex_color(payload.get("body_color_3") or "#C68642") or "#C68642"
    hair_c = normalize_hex_color(payload.get("hair_color") or "#1A1A2E") or "#1A1A2E"
    eye1_c = normalize_hex_color(payload.get("eye1_color") or "#00E5FF") or "#00E5FF"
    eye2_c = normalize_hex_color(payload.get("eye2_color") or eye1_c) or eye1_c
    aura_c = normalize_hex_color(payload.get("aura_color") or "#38BDF8") or "#38BDF8"
    aura_type = str(payload.get("aura_type") or "kakarot").strip() or "kakarot"
    aura_type_3d = str(payload.get("aura_type_3d") or payload.get("auraType3D") or "userPreference").strip() or "userPreference"
    raw_head_bones = payload.get("head_bones", payload.get("headBones", ["hair"]))
    if isinstance(raw_head_bones, str):
        head_bones = [b.strip() for b in raw_head_bones.split(",") if b.strip()] or ["hair"]
    elif isinstance(raw_head_bones, list):
        head_bones = [str(b).strip() for b in raw_head_bones if str(b).strip()] or ["hair"]
    else:
        head_bones = ["hair"]
    default_body_type = max(0, int(payload.get("default_body_type", payload.get("body_type", 0)) or 0))
    default_hair_type = max(0, int(payload.get("default_hair_type", payload.get("hair_type", 0)) or 0))
    default_eyes_type = max(0, int(payload.get("default_eyes_type", payload.get("eyes_type", 0)) or 0))
    default_nose_type = max(0, int(payload.get("default_nose_type", payload.get("nose_type", 0)) or 0))
    default_mouth_type = max(0, int(payload.get("default_mouth_type", payload.get("mouth_type", 0)) or 0))
    default_tattoo_type = max(0, int(payload.get("default_tattoo_type", payload.get("tattoo_type", 0)) or 0))
    aura_3d_style = copy.deepcopy(payload.get("aura_3d_style")) if isinstance(payload.get("aura_3d_style"), dict) else {}

    # Copy base race stats from a reference race if chosen, else balanced DMZ 2.2.1 defaults
    ref_race = str(payload.get("stats_preset_race") or "saiyan").strip().lower()
    ref_stats = copy.deepcopy((racas_map.get(ref_race) or {}).get("stats") or {})
    if not ref_stats:
        ref_stats = {
            "baseStats": {"STR": 5, "SKP": 3, "RES": 2, "VIT": 1, "PWR": 1, "ENE": 1},
            "statScaling": {
                "STR_scaling": 0.65,
                "SKP_scaling": 0.9,
                "STM_scaling": 1.1,
                "DEF_scaling": 0.6,
                "DEF_scaling_max": 1.2,
                "VIT_scaling": 0.95,
                "VIT_scaling_max": 3.8,
                "PWR_scaling": 0.6,
                "ENE_scaling": 1.0,
            },
            "baseHp5": 1.25,
            "hp5VitScaling": 0.04,
            "baseEp5": 4.75,
            "ep5EneScaling": 0.095,
            "baseSp5": 11.75,
            "sp5StmScaling": 0.11,
            "tpCostMultiplier": 1.0,
            "tpGainMultiplier": 1.0,
        }

    race_entry: dict[str, Any] = {
        "id_raca": clean_id,
        "nome_exibicao": display_name,
        "nome_exibicao_pt": display_name,
        "nome_exibicao_en": display_name,
        "origem_custom": True,
        "total_formas": 0,
        "total_arvores": 0,
        "arvores_de_transformacao": {},
        "stats": ref_stats,
        "defaults": {
            "custom_model": custom_model,
            "use_vanilla_skin": use_vanilla_skin,
            "has_gender": has_gender,
            "is_layered": is_layered,
            "has_saiyan_tail": has_saiyan_tail,
            "has_tail": has_saiyan_tail,
            "head_bones": head_bones,
            "aura_type": aura_type,
            "aura_type_3d": aura_type_3d,
            "aura_3d_style": aura_3d_style,
            "default_model_scaling": [scale, scale, scale],
            "body_type": default_body_type,
            "hair_type": default_hair_type,
            "eyes_type": default_eyes_type,
            "nose_type": default_nose_type,
            "mouth_type": default_mouth_type,
            "tattoo_type": default_tattoo_type,
            "default_body_type": default_body_type,
            "default_hair_type": default_hair_type,
            "default_eyes_type": default_eyes_type,
            "default_nose_type": default_nose_type,
            "default_mouth_type": default_mouth_type,
            "default_tattoo_type": default_tattoo_type,
            "cor_pele": body_c1,
            "cor_pele_2": body_c2,
            "cor_pele_3": body_c3,
            "hair_color": hair_c,
            "cor_olho_1": eye1_c,
            "cor_olho_2": eye2_c,
            "cor_aura": aura_c,
            "default_body_color": body_c1,
            "default_body_color_2": body_c2,
            "default_body_color_3": body_c3,
            "default_hair_color": hair_c,
            "default_eye_1_color": eye1_c,
            "default_eye_2_color": eye2_c,
            "default_aura_color": aura_c,
            "racial_skill": str(payload.get("racial_skill") or "").strip(),
        },
    }

    init_tree = str(payload.get("initial_tree") or "superforms").strip().lower()
    if init_tree:
        t_stem, t_file = _sanitize_tree_filename(init_tree, "superforms")
        race_entry["arvores_de_transformacao"][t_stem] = {
            "arquivo": t_file,
            "tipo_habilidade": t_stem,
            "total_formas": 0,
            "formas": [],
        }
        race_entry["total_arvores"] = 1

    racas_map[clean_id] = race_entry
    _recalculate_catalog_totals(new_cat)
    return new_cat


def auto_scale_tree(
    catalog: dict[str, Any],
    race_id: str,
    tree_id: str,
    mult_step_pct: float = 15.0,
    drain_step_pct: float = 20.0,
) -> dict[str, Any]:
    """Automatically scale multipliers (+X%) and drains (+Y%) sequentially across tree stages."""
    new_cat = copy.deepcopy(catalog)
    is_univ = race_id in ("universal", "formas_universais_e_stack")
    if is_univ:
        container = new_cat.setdefault("formas_universais_e_stack", {}).get(tree_id, {})
    else:
        container = (
            new_cat.setdefault("racas", {})
            .get(race_id, {})
            .get("arvores_de_transformacao", {})
            .get(tree_id, {})
        )
    forms = container.get("formas", [])
    if not forms:
        return new_cat

    mult_factor = 1.0 + (float(mult_step_pct) / 100.0)
    drain_factor = 1.0 + (float(drain_step_pct) / 100.0)

    for i in range(1, len(forms)):
        prev = forms[i - 1]
        curr = forms[i]
        p_mults = prev.get("multiplicadores_detalhados", {})
        c_mults = dict(curr.get("multiplicadores_detalhados", {}))
        for stat_key in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp", "velocidade_spd"):
            base_v = float(p_mults.get(stat_key, c_mults.get(stat_key, 1.0)))
            c_mults[stat_key] = round(base_v * mult_factor, 3)
        curr["multiplicadores_detalhados"] = c_mults
        curr["multiplicador_numerico_base"] = c_mults["forca_str"]
        curr["multiplicador_bp"] = format_bp_string(c_mults)

        p_dr = prev.get("drenos", {})
        c_dr = dict(curr.get("drenos", {}))
        for dr_key in ("energia_ki", "estamina", "vida"):
            base_d = float(p_dr.get(dr_key, c_dr.get(dr_key, 0.0)))
            if base_d > 0:
                c_dr[dr_key] = round(base_d * drain_factor, 4)
        curr["drenos"] = c_dr

        pinfo = compute_power_tier(curr)
        curr["poder_base_original"] = pinfo["base_sum"]
        curr["categoria_poder"] = pinfo["tier"]
        curr["tier"] = pinfo["tier"]
        curr["tier_label"] = pinfo["tier_label"]
        curr["tier_rank_score"] = pinfo["rank_score"]

    return new_cat


def _is_raw_dmz_form_dict(item: dict[str, Any]) -> bool:
    """Detect whether a dict is a raw DragonMineZ FormData JSON object (camelCase keys)."""
    raw_keys = (
        "strMultiplier",
        "pwrMultiplier",
        "defMultiplier",
        "skpMultiplier",
        "energyDrain",
        "staminaDrain",
        "unlockOnSkillLevel",
        "auraColor",
        "hairColor",
        "customModel",
    )
    return "multiplicadores_detalhados" not in item and any(k in item for k in raw_keys)


def _convert_raw_dmz_form(
    form_key: str,
    fprops: dict[str, Any],
    group_key: str = "imported",
    form_type: str = "",
) -> dict[str, Any]:
    raw_id = str(fprops.get("name") or form_key or "imported_form").strip()
    fid = validate_form_key(raw_id) or f"form_{secrets.token_hex(3)}"
    display = str(fprops.get("displayName") or fprops.get("nome") or fid.replace("_", " ").title()).strip()
    lvl = int(fprops.get("unlockOnSkillLevel") or 1)
    tp_num = int(fprops.get("tpCost") if fprops.get("tpCost") is not None else 0)
    entry = _build_form_entry(
        form_id=fid,
        display_name=display,
        group_key=group_key or "imported",
        form_type=form_type or group_key or "superforms",
        level=lvl,
        tp_num=tp_num,
        buy_from_master=bool(fprops.get("buyFromMaster", False)),
        fprops=fprops,
        is_universal=False,
    )
    entry["origin_hint"] = {"race": "", "tree": group_key or "imported"}
    return entry


DEFAULT_MERGE_SECTIONS: dict[str, bool] = {
    "stats": True,
    "progression": True,
    "drains_mastery": True,
    "visual": True,
    "passives": True,
    "requirements": True,
    "race_defaults": True,
}


def _sanitize_tree_filename(raw_name: str, default_stem: str = "customforms") -> tuple[str, str]:
    """Return `(stem, filename.json)` sanitized safely; rejects prototype keys & Windows reserved names."""
    raw = str(raw_name or "").strip()
    if raw:
        _check_forbidden_identifier(raw, label="tree filename")
    if raw.lower().endswith(".json"):
        raw = raw[:-5]
    stem = re.sub(r"[^a-z0-9_-]", "_", raw.lower()).strip("_-")
    if not stem:
        stem = default_stem
    _check_forbidden_identifier(stem, label="tree filename")
    return stem, f"{stem}.json"


def _sanitize_race_id(raw_race: str) -> str:
    raw = str(raw_race or "").strip()
    if raw:
        _check_forbidden_identifier(raw, label="race ID")
    clean = re.sub(r"[^a-z0-9_-]", "_", raw.lower()).strip("_-")
    if clean:
        _check_forbidden_identifier(clean, label="race ID")
    return clean or "custom_race"


_STAT_KEY_RE = re.compile(r"^[A-Za-z0-9_]{1,64}$")


def _coerce_finite_number(val: Any) -> int | float | None:
    if isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return val if math.isfinite(float(val)) else None
    if isinstance(val, str):
        s = val.strip().replace(",", ".")
        if not s:
            return None
        try:
            num = float(s)
        except ValueError:
            return None
        if not math.isfinite(num):
            return None
        return int(num) if num.is_integer() and "." not in s else num
    return None


def _sanitize_stat_class_block(cls_obj: Any) -> dict[str, Any]:
    if not isinstance(cls_obj, dict):
        return {}
    out: dict[str, Any] = {}
    for k, v in cls_obj.items():
        key = str(k)
        if not _STAT_KEY_RE.fullmatch(key):
            continue
        if key in ("baseStats", "statScaling") and isinstance(v, dict):
            sub: dict[str, int | float] = {}
            for sk, sv in v.items():
                skey = str(sk)
                if not _STAT_KEY_RE.fullmatch(skey):
                    continue
                num = _coerce_finite_number(sv)
                if num is not None:
                    sub[skey] = num
            out[key] = sub
        elif key == "passive" and isinstance(v, dict):
            p_out: dict[str, Any] = {}
            for pk, pv in v.items():
                pkey = str(pk)
                if not _STAT_KEY_RE.fullmatch(pkey):
                    continue
                if isinstance(pv, bool):
                    p_out[pkey] = pv
                else:
                    num = _coerce_finite_number(pv)
                    if num is not None:
                        p_out[pkey] = num
                    elif isinstance(pv, str):
                        p_out[pkey] = pv.replace("<", "").replace(">", "")[:256]
            out[key] = p_out
        elif isinstance(v, bool):
            out[key] = v
        else:
            num = _coerce_finite_number(v)
            if num is not None:
                out[key] = num
    return out


def _sanitize_imported_race_stats(raw_stats: Any) -> dict[str, Any]:
    """Sanitize untrusted race `stats` blocks (from JSON or CS1 share codes) so only finite numbers/safe structures survive."""
    if not isinstance(raw_stats, dict):
        return {}
    out: dict[str, Any] = {}
    if isinstance(raw_stats.get("classes"), dict):
        classes_clean: dict[str, Any] = {}
        for cls_name, cls_val in raw_stats["classes"].items():
            ckey = str(cls_name)
            if _STAT_KEY_RE.fullmatch(ckey) and isinstance(cls_val, dict):
                classes_clean[ckey] = _sanitize_stat_class_block(cls_val)
        out["classes"] = classes_clean
    for k, v in raw_stats.items():
        if k == "classes":
            continue
        key = str(k)
        if not _STAT_KEY_RE.fullmatch(key):
            continue
        if key in ("baseStats", "statScaling", "passive") and isinstance(v, dict):
            out[key] = _sanitize_stat_class_block({key: v}).get(key, {})
        elif isinstance(v, bool):
            out[key] = v
        else:
            num = _coerce_finite_number(v)
            if num is not None:
                out[key] = num
    return out


def _make_race_shell(race_id: str, race_meta: dict[str, Any] | None = None, custom_name: str = "") -> dict[str, Any]:
    meta = race_meta if isinstance(race_meta, dict) else {}
    pt_name = custom_name.strip() or str(meta.get("nome_exibicao_pt") or meta.get("nome_exibicao") or resolve_race_friendly_name(race_id, "pt"))
    en_name = custom_name.strip() or str(meta.get("nome_exibicao_en") or resolve_race_friendly_name(race_id, "en"))
    return {
        "id_raca": race_id,
        "nome_exibicao": pt_name,
        "nome_exibicao_pt": pt_name,
        "nome_exibicao_en": en_name,
        "total_formas": 0,
        "total_arvores": 0,
        "arvores_de_transformacao": {},
        "stats": _sanitize_imported_race_stats(meta.get("stats")),
        "defaults": copy.deepcopy(meta.get("defaults") or {}),
    }


def _recalculate_catalog_totals(cat: dict[str, Any]) -> None:
    racas = cat.get("racas") or {}
    total_forms = 0
    for r_obj in racas.values():
        trees = r_obj.get("arvores_de_transformacao") or {}
        r_count = 0
        for t_obj in trees.values():
            f_len = len(t_obj.get("formas") or [])
            t_obj["total_formas"] = f_len
            r_count += f_len
        r_obj["total_formas"] = r_count
        r_obj["total_arvores"] = len(trees)
        total_forms += r_count
    for g_obj in (cat.get("formas_universais_e_stack") or {}).values():
        total_forms += len(g_obj.get("formas") or [])
    cat["total_racas"] = len(racas)
    cat["total_transformacoes"] = total_forms


def _prepare_overwrite_form(
    existing_form: dict[str, Any],
    incoming_form: dict[str, Any],
    preserve_target_id: bool = False,
) -> dict[str, Any]:
    """Build an overwrite replacement that preserves target `_raw_payload` and marks `_force_full_sync`
    so `_apply_entry_to_raw_form` writes every modified field cleanly to the modpack on Apply."""
    replaced = copy.deepcopy(incoming_form)
    if preserve_target_id and existing_form.get("id"):
        replaced["id"] = existing_form["id"]
    if isinstance(existing_form.get("_raw_payload"), dict) and existing_form["_raw_payload"]:
        replaced["_raw_payload"] = copy.deepcopy(existing_form["_raw_payload"])
    replaced["_force_full_sync"] = True

    dirty: set[str] = {
        "nome",
        "custo_tp_numerico",
        "nivel_habilidade",
        "comprar_no_mestre",
        "mestre",
        "mestre_nome",
        "efeitos_passivos",
        "custos_itens",
    }
    for mk in (replaced.get("multiplicadores_detalhados") or {}):
        dirty.add(f"multiplicadores_detalhados.{mk}")
    for dk in (replaced.get("drenos") or {}):
        dirty.add(f"drenos.{dk}")
    for mk in (replaced.get("maestria") or {}):
        dirty.add(f"maestria.{mk}")
    for rk in (replaced.get("requisitos") or {}):
        dirty.add(f"requisitos.{rk}")
    vis = replaced.get("visual") or {}
    for vk, vv in vis.items():
        dirty.add(f"visual.{vk}")
        if isinstance(vv, dict):
            for sk in vv:
                dirty.add(f"visual.{vk}.{sk}")
    replaced["_dirty_fields"] = sorted(dirty)
    return replaced


def _merge_form_by_sections(
    existing_form: dict[str, Any],
    incoming_form: dict[str, Any],
    merge_sections: dict[str, bool] | None = None,
) -> dict[str, Any]:
    """Immutably merge only user-selected categories from incoming_form into existing_form."""
    sec = dict(DEFAULT_MERGE_SECTIONS)
    if isinstance(merge_sections, dict):
        for k, v in merge_sections.items():
            if k in sec:
                sec[k] = bool(v)

    merged = copy.deepcopy(existing_form)
    dirty = set(str(x) for x in merged.get("_dirty_fields", []) if x)

    if sec["stats"]:
        inc_m = copy.deepcopy(incoming_form.get("multiplicadores_detalhados") or {})
        if inc_m:
            cur_m = dict(merged.get("multiplicadores_detalhados") or {})
            cur_m.update(inc_m)
            merged["multiplicadores_detalhados"] = cur_m
            merged["multiplicador_numerico_base"] = float(cur_m.get("forca_str", 1.0))
            merged["multiplicador_bp"] = format_bp_string(cur_m)
            for mk in inc_m:
                dirty.add(f"multiplicadores_detalhados.{mk}")

    if sec["progression"]:
        for pk in ("custo_tp_numerico", "custo_tp", "nivel_habilidade", "comprar_no_mestre", "mestre", "mestre_nome"):
            if pk in incoming_form:
                merged[pk] = copy.deepcopy(incoming_form[pk])
                dirty.add(pk)

    if sec["drains_mastery"]:
        if isinstance(incoming_form.get("drenos"), dict):
            cur_d = dict(merged.get("drenos") or {})
            cur_d.update(copy.deepcopy(incoming_form["drenos"]))
            merged["drenos"] = cur_d
            for dk in incoming_form["drenos"]:
                dirty.add(f"drenos.{dk}")
        if isinstance(incoming_form.get("maestria"), dict):
            cur_mst = dict(merged.get("maestria") or {})
            cur_mst.update(copy.deepcopy(incoming_form["maestria"]))
            merged["maestria"] = cur_mst
            for mk in incoming_form["maestria"]:
                dirty.add(f"maestria.{mk}")

    if sec["visual"]:
        if isinstance(incoming_form.get("visual"), dict):
            merged["visual"] = copy.deepcopy(incoming_form["visual"])
            for vk, vv in incoming_form["visual"].items():
                dirty.add(f"visual.{vk}")
                if isinstance(vv, dict):
                    for sk in vv:
                        dirty.add(f"visual.{vk}.{sk}")

    if sec["passives"]:
        if "efeitos_passivos" in incoming_form:
            merged["efeitos_passivos"] = copy.deepcopy(incoming_form.get("efeitos_passivos") or [])
            dirty.add("efeitos_passivos")
        if "custos_itens" in incoming_form:
            merged["custos_itens"] = copy.deepcopy(incoming_form.get("custos_itens") or {"ativacao": [], "duracao": []})
            dirty.add("custos_itens")

    if sec["requirements"]:
        if isinstance(incoming_form.get("requisitos"), dict):
            cur_r = dict(merged.get("requisitos") or {})
            cur_r.update(copy.deepcopy(incoming_form["requisitos"]))
            cur_r["incompativel_com"] = [
                str(x).strip() for x in (cur_r.get("incompativel_com") or []) if str(x).strip()
            ]
            merged["requisitos"] = cur_r
            for rk in incoming_form["requisitos"]:
                dirty.add(f"requisitos.{rk}")

    pinfo = compute_power_tier(merged)
    merged["poder_base_original"] = pinfo["base_sum"]
    merged["categoria_poder"] = pinfo["tier"]
    merged["tier"] = pinfo["tier"]
    merged["tier_label"] = pinfo["tier_label"]
    merged["tier_rank_score"] = pinfo["rank_score"]
    if dirty:
        merged["_dirty_fields"] = sorted(dirty)
    return merged


_PT_FORM_DISPLAY_TO_EN: dict[str, str] = {
    "gigante": "Giant",
    "gigante (giant namekian)": "Giant Namekian",
    "super namekuseijin": "Super Namekian",
    "buffed (muscular)": "Buffed",
    "full power (poder total)": "Full Power",
    "shiyoken (quatro braços)": "Four Witches (Shiyoken)",
    "baby parasita (fase inicial)": "Baby Parasite",
    "super baby 2 (vingança tsufurujin)": "Super Baby 2",
}


def _sanitize_export_modpack_version(raw_ver: Any) -> str:
    val = str(raw_ver or "").strip()
    if not val or val == "Dragon Mine Z RPG 1.20.1":
        return "Dragon Mine Z 1.20.1"
    return val


def _serialize_race_defaults_for_export(defaults: dict[str, Any] | None) -> dict[str, Any]:
    if not isinstance(defaults, dict) or not defaults:
        return {}
    key_map = {
        "cor_pele": "body_color_1",
        "cor_pele_2": "body_color_2",
        "cor_pele_3": "body_color_3",
        "cor_olho_1": "eye1_color",
        "cor_olho_2": "eye2_color",
        "cor_aura": "aura_color",
    }
    out: dict[str, Any] = {}
    for k, v in defaults.items():
        out[key_map.get(k, k)] = copy.deepcopy(v)
    return out


def _deserialize_race_defaults_from_export(defaults: dict[str, Any] | None) -> dict[str, Any]:
    if not isinstance(defaults, dict) or not defaults:
        return {}
    key_map = {
        "body_color_1": "cor_pele",
        "skin_color": "cor_pele",
        "body_color_2": "cor_pele_2",
        "body_color_3": "cor_pele_3",
        "eye1_color": "cor_olho_1",
        "eye2_color": "cor_olho_2",
        "aura_color": "cor_aura",
    }
    out: dict[str, Any] = {}
    for k, v in defaults.items():
        out[key_map.get(k, k)] = copy.deepcopy(v)
    return out


def _is_english_export_form_dict(item: dict[str, Any]) -> bool:
    """Detect whether a dict uses Capsule Studio's international English export schema."""
    if not isinstance(item, dict) or "multiplicadores_detalhados" in item:
        return False
    en_markers = (
        "multipliers",
        "drains",
        "mastery",
        "requirements",
        "tp_cost",
        "tp_cost_display",
        "skill_level",
        "passive_effects",
        "item_costs",
        "raw_dmz_data",
        "source_addon",
    )
    return any(k in item for k in en_markers)


def _serialize_form_for_export(
    form_entry: dict[str, Any],
    *,
    race_id: str,
    tree_id: str,
    is_universal: bool = False,
) -> dict[str, Any]:
    """Serialize an internal form entry into clean international English JSON."""
    f = copy.deepcopy(form_entry)
    raw_name = str(f.get("nome") or f.get("name") or f.get("id") or "")
    clean_name = _PT_FORM_DISPLAY_TO_EN.get(raw_name.strip().lower(), raw_name)

    tp_num = int(f.get("custo_tp_numerico", parse_tp_numeric(f.get("custo_tp", -1))))
    mults = f.get("multiplicadores_detalhados") or {}
    dr = f.get("drenos") or {}
    mst = f.get("maestria") or {}
    req = f.get("requisitos") or {}
    ic = f.get("custos_itens") or {}
    vis = f.get("visual") or {}
    raios = vis.get("raios") if isinstance(vis.get("raios"), dict) else {}
    manto = vis.get("manto") if isinstance(vis.get("manto"), dict) else {}
    raw_cloak_style = str(manto.get("estilo") or "fervilhante").strip().lower()
    en_cloak_style = _CLOAK_STYLE_PT_TO_EN.get(raw_cloak_style, raw_cloak_style or "boiling")

    master_id = str(f.get("mestre") or "")
    master_name_en = resolve_master_friendly_name_en(master_id, str(f.get("mestre_nome") or ""))

    exported: dict[str, Any] = {
        "id": str(f.get("id") or ""),
        "name": clean_name,
        ("group" if is_universal else "tree"): tree_id,
        "skill_type": str(f.get("tipo_habilidade") or tree_id),
        "skill_level": int(f.get("nivel_habilidade", 1)),
        "tp_cost": tp_num,
        "tp_cost_display": format_tp_display_en(tp_num),
        "buy_from_master": bool(f.get("comprar_no_mestre", False)),
        "master": master_id,
        "master_name": master_name_en,
        "bp_multiplier_label": str(f.get("multiplicador_bp") or format_bp_string(mults)),
        "base_multiplier": float(f.get("multiplicador_numerico_base", mults.get("forca_str", 1.0))),
        "multipliers": {
            "str": float(mults.get("forca_str", 1.0)),
            "pwr": float(mults.get("poder_ki_pwr", 1.0)),
            "def": float(mults.get("defesa_def", 1.0)),
            "skp": float(mults.get("golpe_skp", 1.0)),
            "stm": float(mults.get("estamina_stm", 1.0)),
            "vit": float(mults.get("vitalidade_vit", 1.0)),
            "ene": float(mults.get("energia_ene", 1.0)),
            "speed": float(mults.get("velocidade_spd", 1.0)),
            "attack_speed": float(mults.get("velocidade_ataque", 1.0)),
        },
        "drains": {
            "ki": float(dr.get("energia_ki", 0.0)),
            "stamina": float(dr.get("estamina", 0.0)),
            "health": float(dr.get("vida", 0.0)),
            "stamina_per_hit_mult": float(dr.get("mult_estamina_golpe", 1.0)),
            "stackable": bool(dr.get("acumulavel", True)),
            "stack_drain_mult": float(dr.get("mult_dreno_stack", 2.0)),
        },
        "mastery": {
            "max_mastery": float(mst.get("maestria_maxima", 100.0)),
            "gain_per_hit_dealt": float(mst.get("ganho_golpe_dado", 0.025)),
            "gain_per_hit_received": float(mst.get("ganho_dano_recebido", 0.025)),
            "passive_gain_5s": float(mst.get("ganho_passivo_5s", 0.01)),
            "max_mastery_cost_mult": float(mst.get("mult_custo_maestria_max", 0.75)),
            "max_mastery_stat_mult": float(mst.get("mult_status_maestria_max", 1.0)),
            "instant_transform_mastery": float(mst.get("maestria_transf_instantanea", 40.0)),
            "share_with": list(mst.get("compartilhar_com") or []),
            "share_multiplier": float(mst.get("mult_compartilhamento", 1.0)),
        },
        "requirements": {
            "min_dmz_level": int(req.get("nivel_dmz_minimo", 1)),
            "tree_level": int(req.get("nivel_requisito", 0)),
            "saga": req.get("saga"),
            "previous_form": req.get("forma_previa"),
            "form_requisite_type": str(req.get("tipo_requisito_forma") or "all"),
            "incompatible_with": list(req.get("incompativel_com") or []),
            "unlock_on_mastery": float(req.get("maestria_desbloqueio", 0.0)),
            "stack_on_mastery": float(req.get("maestria_stack", 0.0)),
            "free_transform_on_mastery": float(req.get("maestria_transf_gratis", 0.0)),
            "otherworld_drain_mastered": float(req.get("dreno_outro_mundo_maestria", 1.0)),
        },
        "passive_effects": copy.deepcopy(f.get("efeitos_passivos") or []),
        "item_costs": {
            "trigger": copy.deepcopy(ic.get("ativacao") or []),
            "duration": copy.deepcopy(ic.get("duracao") or []),
        },
        "visual": {
            "aura_color": str(vis.get("cor_aura") or ""),
            "aura_style": str(vis.get("estilo_aura") or "dragonminez"),
            "aura_type": str(vis.get("tipo_aura") or "kakarot"),
            "aura_3d_type": str(vis.get("aura_3d_type") or "userPreference"),
            "aura_3d_style": copy.deepcopy(vis.get("aura_3d_style")),
            "hair_color": str(vis.get("cor_cabelo") or ""),
            "secondary_hair_color": str(vis.get("cor_cabelo_secundaria") or ""),
            "hair_type": str(vis.get("tipo_cabelo") or "base"),
            "model_type": str(vis.get("tipo_modelo") or "player"),
            "custom_model": str(vis.get("modelo_custom") or ""),
            "emissive": bool(vis.get("brilho_emissivo", False)),
            "eye1_color": str(vis.get("cor_olho_1") or ""),
            "eye2_color": str(vis.get("cor_olho_2") or ""),
            "body_color_1": str(vis.get("cor_pele") or ""),
            "body_color_2": str(vis.get("cor_pele_2") or ""),
            "body_color_3": str(vis.get("cor_pele_3") or ""),
            "eyes_type": vis.get("tipo_olhos"),
            "nose_type": vis.get("tipo_nariz"),
            "mouth_type": vis.get("tipo_boca"),
            "has_tail": vis.get("has_tail"),
            "fur_uses_hair_color": bool(vis.get("fur_uses_hair_color", False)),
            "forced_hair_code": str(vis.get("hair_code_forcado") or ""),
            "scale": float(vis.get("escala", 1.0)),
            "model_scaling": copy.deepcopy(vis.get("model_scaling") or [float(vis.get("escala", 1.0))] * 3),
            "lightnings": {
                "enabled": bool(raios.get("ativo", False)),
                "color": str(raios.get("cor") or "#00FFFF"),
                "intensity": float(raios.get("intensidade", 1.0)),
            },
            "cloak": {
                "enabled": bool(manto.get("ativo", False)),
                "style": en_cloak_style,
                "inner_color": str(manto.get("cor_interna") or "#FF4500"),
                "edge_color": str(manto.get("cor_borda") or "#FFD700"),
                "opacity": float(manto.get("opacidade", 0.7)),
                "pulse_speed": float(manto.get("velocidade_pulsacao", 1.0)),
            },
            "outline_shader": copy.deepcopy(vis.get("outline_shader"))
            if isinstance(vis.get("outline_shader"), dict)
            else {
                "enabled": False,
                "primaryColor": "#FFFFFF",
                "secondaryColor": "#FFFFFF",
                "outlineThickness": 1.0,
                "fireIntensity": 0.0,
                "colorMode": "pulse",
                "bodyGlow": 0.0,
            },
        },
        "source_addon": str(f.get("addon_origem") or "Dragon Mine Z (Core)"),
        "base_power_sum": float(f.get("poder_base_original", 6.0)),
        "power_tier": int(f.get("tier", f.get("categoria_poder", 1))),
        "tier_label": str(f.get("tier_label") or TIER_TITLES.get(int(f.get("tier", 1)), "Tier 1")),
        "tier_rank_score": float(f.get("tier_rank_score", 0.0)),
        "origin_hint": {"race": "universal" if is_universal else race_id, "tree": tree_id},
        "raw_dmz_data": copy.deepcopy(f.get("_raw_payload") or {}),
    }
    return exported


def _convert_english_export_form(
    item: dict[str, Any],
    *,
    is_universal: bool = False,
    race_id: str = "",
    tree_id: str = "",
) -> dict[str, Any]:
    """Convert a Capsule Studio English exported form object back into internal catalog format."""
    src = copy.deepcopy(item)
    hint = src.get("origin_hint") if isinstance(src.get("origin_hint"), dict) else {}
    resolved_tree_id = (
        str(src.get("tree") or src.get("group") or hint.get("tree") or tree_id or "customforms").strip()
        or "customforms"
    )
    tree_id = resolved_tree_id
    def _f(val: Any, default: float) -> float:
        num = _coerce_finite_number(val)
        return float(num) if num is not None else float(default)

    def _i(val: Any, default: int) -> int:
        num = _coerce_finite_number(val)
        return int(num) if num is not None else int(default)

    fid = str(src.get("id") or validate_form_key(str(src.get("name") or "imported_form"))).strip()
    _check_forbidden_identifier(fid, label="form ID")
    display_name = str(src.get("name") or src.get("nome") or fid.replace("_", " ").title()).strip()

    raw_tp = src.get("tp_cost") if "tp_cost" in src else src.get("tp_cost_display", -1)
    tp_num = parse_tp_numeric(raw_tp)

    m = src.get("multipliers") if isinstance(src.get("multipliers"), dict) else {}
    base_m = _f(src.get("base_multiplier", m.get("str", 1.0)), 1.0)
    mults = {
        "forca_str": round(_f(m.get("str"), base_m), 3),
        "poder_ki_pwr": round(_f(m.get("pwr"), base_m), 3),
        "defesa_def": round(_f(m.get("def"), base_m), 3),
        "golpe_skp": round(_f(m.get("skp"), base_m), 3),
        "estamina_stm": round(_f(m.get("stm"), 1.0), 3),
        "vitalidade_vit": round(_f(m.get("vit"), 1.0), 3),
        "energia_ene": round(_f(m.get("ene"), 1.0), 3),
        "velocidade_spd": round(_f(m.get("speed"), 1.0), 3),
        "velocidade_ataque": round(_f(m.get("attack_speed"), 1.0), 3),
    }

    dr = src.get("drains") if isinstance(src.get("drains"), dict) else {}
    drenos = {
        "energia_ki": round(_f(dr.get("ki"), 0.0), 4),
        "estamina": round(_f(dr.get("stamina"), 0.0), 4),
        "vida": round(_f(dr.get("health"), 0.0), 4),
        "mult_estamina_golpe": round(_f(dr.get("stamina_per_hit_mult"), 1.0), 3),
        "acumulavel": bool(dr.get("stackable", True)),
        "mult_dreno_stack": round(_f(dr.get("stack_drain_mult"), 2.0), 3),
    }

    mst = src.get("mastery") if isinstance(src.get("mastery"), dict) else {}
    maestria = {
        "maestria_maxima": round(_f(mst.get("max_mastery"), 100.0), 2),
        "ganho_golpe_dado": round(_f(mst.get("gain_per_hit_dealt"), 0.025), 4),
        "ganho_dano_recebido": round(_f(mst.get("gain_per_hit_received"), 0.025), 4),
        "ganho_passivo_5s": round(_f(mst.get("passive_gain_5s"), 0.01), 4),
        "mult_custo_maestria_max": round(_f(mst.get("max_mastery_cost_mult"), 0.75), 3),
        "mult_status_maestria_max": round(_f(mst.get("max_mastery_stat_mult"), 1.0), 3),
        "maestria_transf_instantanea": round(_f(mst.get("instant_transform_mastery"), 40.0), 2),
        "compartilhar_com": list(mst.get("share_with") or []),
        "mult_compartilhamento": round(_f(mst.get("share_multiplier"), 1.0), 3),
    }

    req = src.get("requirements") if isinstance(src.get("requirements"), dict) else {}
    requisitos = {
        "nivel_dmz_minimo": _i(req.get("min_dmz_level"), 1),
        "nivel_requisito": _i(req.get("tree_level"), 0),
        "saga": req.get("saga"),
        "forma_previa": req.get("previous_form"),
        "tipo_requisito_forma": str(req.get("form_requisite_type") or "all"),
        "incompativel_com": [str(x).strip() for x in (req.get("incompatible_with") or []) if str(x).strip()],
        "maestria_desbloqueio": round(_f(req.get("unlock_on_mastery"), 0.0), 2),
        "maestria_stack": round(_f(req.get("stack_on_mastery"), 0.0), 2),
        "maestria_transf_gratis": round(_f(req.get("free_transform_on_mastery"), 0.0), 2),
        "dreno_outro_mundo_maestria": round(_f(req.get("otherworld_drain_mastered"), 1.0), 3),
    }

    ic = src.get("item_costs") if isinstance(src.get("item_costs"), dict) else {}
    custos_itens = {
        "ativacao": copy.deepcopy(ic.get("trigger") or ic.get("ativacao") or []),
        "duracao": copy.deepcopy(ic.get("duration") or ic.get("duracao") or []),
    }

    vis = src.get("visual") if isinstance(src.get("visual"), dict) else {}
    lgt = vis.get("lightnings") if isinstance(vis.get("lightnings"), dict) else {}
    clk = vis.get("cloak") if isinstance(vis.get("cloak"), dict) else {}
    clk_style_raw = str(clk.get("style") or clk.get("estilo") or "boiling").strip().lower()
    clk_style_internal = _CLOAK_STYLE_EN_TO_PT.get(clk_style_raw, clk_style_raw or "fervilhante")
    scale_val = _f(vis.get("scale", vis.get("escala", 1.0)), 1.0)
    ms_val = vis.get("model_scaling")
    if not (isinstance(ms_val, list) and len(ms_val) >= 3):
        ms_val = [scale_val, scale_val, scale_val]

    visual_internal: dict[str, Any] = {
        "cor_aura": normalize_hex_color(vis.get("aura_color", vis.get("cor_aura"))),
        "estilo_aura": _sanitize_asset_text(vis.get("aura_style") or vis.get("estilo_aura") or "dragonminez"),
        "tipo_aura": _sanitize_asset_text(vis.get("aura_type") or vis.get("tipo_aura") or "kakarot"),
        "aura_3d_type": _sanitize_asset_text(vis.get("aura_3d_type") or "userPreference"),
        "aura_3d_style": copy.deepcopy(vis.get("aura_3d_style")),
        "cor_cabelo": normalize_hex_color(vis.get("hair_color", vis.get("cor_cabelo"))),
        "cor_cabelo_secundaria": normalize_hex_color(vis.get("secondary_hair_color", vis.get("cor_cabelo_secundaria"))),
        "tipo_cabelo": _sanitize_asset_text(vis.get("hair_type") or vis.get("tipo_cabelo") or "base"),
        "tipo_modelo": _sanitize_asset_text(vis.get("model_type") or vis.get("tipo_modelo") or "player"),
        "modelo_custom": _sanitize_asset_text(vis.get("custom_model") or vis.get("modelo_custom") or ""),
        "mod_model_override": _sanitize_asset_text(
            vis.get("mod_model_override") or "", max_len=512, allow_json_path_obj=True
        ),
        "brilho_emissivo": bool(vis.get("emissive", vis.get("brilho_emissivo", False))),
        "cor_olho_1": normalize_hex_color(vis.get("eye1_color", vis.get("cor_olho_1"))),
        "cor_olho_2": normalize_hex_color(vis.get("eye2_color", vis.get("cor_olho_2"))),
        "cor_pele": normalize_hex_color(vis.get("body_color_1", vis.get("skin_color", vis.get("cor_pele")))),
        "cor_pele_2": normalize_hex_color(vis.get("body_color_2", vis.get("cor_pele_2"))),
        "cor_pele_3": normalize_hex_color(vis.get("body_color_3", vis.get("cor_pele_3"))),
        "tipo_olhos": vis.get("eyes_type", vis.get("tipo_olhos")),
        "tipo_nariz": vis.get("nose_type", vis.get("tipo_nariz")),
        "tipo_boca": vis.get("mouth_type", vis.get("tipo_boca")),
        "has_tail": vis.get("has_tail"),
        "fur_uses_hair_color": bool(vis.get("fur_uses_hair_color", False)),
        "hair_code_forcado": re.sub(
            r"[\x00-\x1f\x7f<>]", "", str(vis.get("forced_hair_code") or vis.get("hair_code_forcado") or "")
        )[:16384],
        "escala": scale_val,
        "model_scaling": [_f(ms_val[i], scale_val) for i in range(3)],
        "raios": {
            "ativo": bool(lgt.get("enabled", False)),
            "cor": normalize_hex_color(lgt.get("color")) or "#00FFFF",
            "intensidade": _f(lgt.get("intensity"), 1.0),
        },
        "manto": {
            "ativo": bool(clk.get("enabled", False)),
            "estilo": clk_style_internal,
            "cor_interna": normalize_hex_color(clk.get("inner_color")) or "#FF4500",
            "cor_borda": normalize_hex_color(clk.get("edge_color")) or "#FFD700",
            "opacidade": _f(clk.get("opacity"), 0.7),
            "velocidade_pulsacao": _f(clk.get("pulse_speed"), 1.0),
        },
        "outline_shader": copy.deepcopy(vis.get("outline_shader"))
        if isinstance(vis.get("outline_shader"), dict)
        else {
            "enabled": False,
            "primaryColor": "#FFFFFF",
            "secondaryColor": "#FFFFFF",
            "outlineThickness": 1.0,
            "fireIntensity": 0.0,
            "colorMode": "pulse",
            "bodyGlow": 0.0,
        },
    }

    internal: dict[str, Any] = {
        "id": fid,
        "nome": display_name,
        ("grupo" if is_universal else "arvore"): tree_id,
        "tipo_habilidade": str(src.get("skill_type") or tree_id),
        "nivel_habilidade": max(0, _i(src.get("skill_level"), 1)),
        "custo_tp": format_tp_display(tp_num),
        "custo_tp_numerico": tp_num,
        "comprar_no_mestre": bool(src.get("buy_from_master", False)),
        "mestre": str(src.get("master") or ""),
        "mestre_nome": str(src.get("master_name") or ""),
        "multiplicador_bp": format_bp_string(mults),
        "multiplicador_numerico_base": mults["forca_str"],
        "multiplicadores_detalhados": mults,
        "drenos": drenos,
        "maestria": maestria,
        "requisitos": requisitos,
        "efeitos_passivos": copy.deepcopy(src.get("passive_effects") or []),
        "custos_itens": custos_itens,
        "visual": visual_internal,
        "addon_origem": (
            detect_addon_origin(
                tree_id,
                fid,
                race_id=race_id or str(hint.get("race") or ""),
                is_universal=is_universal,
            )
            if str(src.get("source_addon") or "").strip().lower() in _LEGACY_RECLASSIFY_ORIGINS
            else str(src.get("source_addon")).strip()
        ),
        "_raw_payload": copy.deepcopy(src.get("raw_dmz_data") or src.get("_raw_payload") or {}),
    }
    if hint:
        internal["origin_hint"] = copy.deepcopy(hint)
    if isinstance(src.get("origin_race_meta"), dict):
        internal["origin_race_meta"] = copy.deepcopy(src["origin_race_meta"])
    return internal


def _extract_import_bundle(items_or_json: Any) -> dict[str, Any]:
    """Parse any supported JSON format into `{races, forms, universal_groups}` preserving race metadata."""
    parsed = items_or_json
    if isinstance(items_or_json, str):
        clean_str = items_or_json.lstrip("\ufeff").strip()
        try:
            parsed = json.loads(clean_str, parse_constant=_reject_non_finite_json_constant)
        except RecursionError as exc:
            raise ValueError(f"JSON nesting exceeds maximum safe depth ({MAX_SHARE_CODE_JSON_DEPTH}).") from exc
        except Exception as exc:
            raise ValueError(f"Invalid JSON format for import: {exc}")
    _validate_json_structure(parsed, max_depth=MAX_SHARE_CODE_JSON_DEPTH)

    races_meta: dict[str, dict[str, Any]] = {}
    universal_groups: dict[str, dict[str, Any]] = {}
    candidates: list[dict[str, Any]] = []

    def _ingest_race_obj(r_key: str, r_obj: dict[str, Any]) -> None:
        r_id = _sanitize_race_id(r_key)
        trees_dict = (
            r_obj.get("trees")
            if isinstance(r_obj.get("trees"), dict)
            else (r_obj.get("arvores_de_transformacao") or {})
        )
        en_name = str(
            r_obj.get("display_name")
            or r_obj.get("nome_exibicao_en")
            or resolve_race_friendly_name(r_id, "en")
        )
        pt_name = str(
            r_obj.get("nome_exibicao_pt")
            or r_obj.get("nome_exibicao")
            or resolve_race_friendly_name(r_id, "pt")
        )
        if r_id not in RACE_FRIENDLY_NAMES_BILINGUAL and r_obj.get("display_name"):
            pt_name = en_name
        r_meta = {
            "id_raca": r_id,
            "nome_exibicao": pt_name,
            "nome_exibicao_pt": pt_name,
            "nome_exibicao_en": en_name,
            "defaults": _deserialize_race_defaults_from_export(r_obj.get("defaults")),
            "stats": copy.deepcopy(r_obj.get("stats") or {}),
            "trees": list(trees_dict.keys()),
        }
        races_meta[r_id] = r_meta
        for t_key, t_obj in trees_dict.items():
            if not isinstance(t_obj, dict):
                continue
            t_stem, _ = _sanitize_tree_filename(t_key, "customforms")
            t_forms = t_obj.get("forms") if isinstance(t_obj.get("forms"), list) else (t_obj.get("formas") or [])
            for f in t_forms:
                if isinstance(f, dict):
                    f_copy = copy.deepcopy(f)
                    f_copy["origin_hint"] = {"race": r_id, "tree": t_stem}
                    f_copy["origin_race_meta"] = copy.deepcopy(r_meta)
                    candidates.append(f_copy)

    def _ingest_universal_map(univ_dict: dict[str, Any]) -> None:
        for g_key, g_obj in univ_dict.items():
            if not isinstance(g_obj, dict):
                continue
            g_stem, g_file = _sanitize_tree_filename(g_key, "customforms")
            universal_groups[g_stem] = {
                "arquivo": str(g_obj.get("file") or g_obj.get("arquivo") or g_file),
                "tipo": str(g_obj.get("type") or g_obj.get("tipo") or g_stem),
            }
            u_forms = g_obj.get("forms") if isinstance(g_obj.get("forms"), list) else (g_obj.get("formas") or [])
            for f in u_forms:
                if isinstance(f, dict):
                    f_copy = copy.deepcopy(f)
                    f_copy["origin_hint"] = {"race": "universal", "tree": g_stem}
                    candidates.append(f_copy)

    if isinstance(parsed, dict):
        matched_container = False
        if isinstance(parsed.get("formas"), list):
            matched_container = True
            candidates.extend(parsed["formas"])
        if isinstance(parsed.get("racas"), dict):
            matched_container = True
            for r_key, r_obj in parsed.get("racas", {}).items():
                if isinstance(r_obj, dict):
                    _ingest_race_obj(r_key, r_obj)
        if isinstance(parsed.get("races"), dict):
            matched_container = True
            for r_key, r_obj in parsed.get("races", {}).items():
                if isinstance(r_obj, dict):
                    _ingest_race_obj(r_key, r_obj)
        if isinstance(parsed.get("formas_universais_e_stack"), dict):
            matched_container = True
            _ingest_universal_map(parsed["formas_universais_e_stack"])
        if isinstance(parsed.get("universal_forms"), dict):
            matched_container = True
            _ingest_universal_map(parsed["universal_forms"])
        # Single race JSON object (e.g. character.json or exported race block in EN or PT)
        if not matched_container and (
            "arvores_de_transformacao" in parsed
            or "trees" in parsed
            or "id_raca" in parsed
            or "race_id" in parsed
            or "racialSkill" in parsed
            or "defaultBodyColor" in parsed
        ):
            matched_container = True
            r_id = _sanitize_race_id(
                str(parsed.get("race_id") or parsed.get("id_raca") or parsed.get("raceId") or parsed.get("name") or "custom_race")
            )
            _ingest_race_obj(r_id, parsed)
        if isinstance(parsed.get("forms"), dict):
            matched_container = True
            grp_key, _ = _sanitize_tree_filename(str(parsed.get("groupName") or parsed.get("formType") or "customforms"))
            f_type = str(parsed.get("formType") or grp_key).strip()
            for fk, fv in parsed["forms"].items():
                if isinstance(fv, dict):
                    candidates.append(_convert_raw_dmz_form(str(fk), fv, group_key=grp_key, form_type=f_type))
        elif isinstance(parsed.get("forms"), list):
            matched_container = True
            grp_key, _ = _sanitize_tree_filename(str(parsed.get("groupName") or parsed.get("formType") or "customforms"))
            f_type = str(parsed.get("formType") or grp_key).strip()
            for idx, fv in enumerate(parsed["forms"]):
                if isinstance(fv, dict):
                    if _is_english_export_form_dict(fv):
                        candidates.append(fv)
                    elif _is_raw_dmz_form_dict(fv):
                        candidates.append(_convert_raw_dmz_form(str(fv.get("name") or f"form_{idx+1}"), fv, group_key=grp_key, form_type=f_type))
                    else:
                        candidates.append(fv)

        if not matched_container:
            if parsed.get("id"):
                candidates.append(parsed)
            elif parsed.get("name") or _is_raw_dmz_form_dict(parsed):
                candidates.append(_convert_raw_dmz_form(str(parsed.get("name") or "imported_form"), parsed, group_key="customforms"))
    elif isinstance(parsed, list):
        for idx, elem in enumerate(parsed):
            if isinstance(elem, dict):
                if _is_english_export_form_dict(elem):
                    candidates.append(elem)
                elif _is_raw_dmz_form_dict(elem):
                    candidates.append(_convert_raw_dmz_form(str(elem.get("name") or f"form_{idx+1}"), elem, group_key="customforms"))
                else:
                    candidates.append(elem)

    if len(races_meta) > MAX_IMPORT_RACES:
        raise ValueError(f"Import payload exceeds maximum safe race count ({MAX_IMPORT_RACES}).")
    if len(candidates) > MAX_IMPORT_FORMS:
        raise ValueError(f"Import payload exceeds maximum safe transformation count ({MAX_IMPORT_FORMS}).")

    normalized_forms: list[dict[str, Any]] = []
    for item in candidates:
        if not isinstance(item, dict):
            continue
        origin_hint = copy.deepcopy(item.get("origin_hint") or {})
        origin_race_meta = copy.deepcopy(item.get("origin_race_meta")) if isinstance(item.get("origin_race_meta"), dict) else None
        is_univ = bool(origin_hint.get("race") == "universal")
        hint_race = str(origin_hint.get("race") or origin_hint.get("race_id") or "")
        hint_tree = str(origin_hint.get("tree") or origin_hint.get("tree_id") or "")
        if _is_english_export_form_dict(item):
            item = _convert_english_export_form(
                item, is_universal=is_univ, race_id=hint_race, tree_id=hint_tree
            )
        elif _is_raw_dmz_form_dict(item):
            item = _convert_raw_dmz_form(str(item.get("name") or item.get("id") or "imported_form"), item, group_key=str(hint_tree or "customforms"))
        if not item.get("id") and item.get("name"):
            item = dict(item)
            item["id"] = validate_form_key(str(item["name"]))
        if item.get("id"):
            norm = _normalize_loaded_entry(item, is_universal=is_univ, race_id=hint_race)
            if origin_hint:
                norm["origin_hint"] = {
                    "race": str(origin_hint.get("race") or origin_hint.get("race_id") or ""),
                    "tree": str(origin_hint.get("tree") or origin_hint.get("tree_id") or "customforms"),
                }
            if origin_race_meta:
                norm["origin_race_meta"] = origin_race_meta
            normalized_forms.append(norm)

    return {
        "races": races_meta,
        "forms": normalized_forms,
        "universal_groups": universal_groups,
    }


def analyze_import_payload(catalog: dict[str, Any], items_or_json: Any) -> dict[str, Any]:
    """Inspect an import payload against the current catalog without mutating anything."""
    bundle = _extract_import_bundle(items_or_json)
    cur_races = catalog.get("racas") or {}
    cur_univ = catalog.get("formas_universais_e_stack") or {}

    races_new: list[dict[str, Any]] = []
    races_existing: list[dict[str, Any]] = []
    for r_id, r_meta in bundle["races"].items():
        r_forms_count = sum(1 for f in bundle["forms"] if (f.get("origin_hint") or {}).get("race") == r_id)
        summary_r = {
            "id_raca": r_id,
            "nome_exibicao": r_meta.get("nome_exibicao_pt") or r_meta.get("nome_exibicao") or r_id,
            "nome_exibicao_en": r_meta.get("nome_exibicao_en") or resolve_race_friendly_name(r_id, "en"),
            "total_formas": r_forms_count,
            "trees": list(r_meta.get("trees") or []),
            "racial_skill": str((r_meta.get("defaults") or {}).get("racial_skill") or ""),
        }
        if r_id in cur_races:
            races_existing.append(summary_r)
        else:
            races_new.append(summary_r)

    forms_new: list[dict[str, Any]] = []
    forms_conflicts: list[dict[str, Any]] = []
    for f in bundle["forms"]:
        hint = f.get("origin_hint") or {}
        r_id = str(hint.get("race") or "")
        t_id = str(hint.get("tree") or "customforms")
        fid = str(f.get("id") or "")
        existing_match = None
        if r_id == "universal":
            for ef in (cur_univ.get(t_id, {}).get("formas") or []):
                if ef.get("id") == fid:
                    existing_match = ef
                    break
        elif r_id and r_id in cur_races:
            for ef in (cur_races[r_id].get("arvores_de_transformacao", {}).get(t_id, {}).get("formas") or []):
                if ef.get("id") == fid:
                    existing_match = ef
                    break
        entry_info = {
            "id": fid,
            "nome": f.get("nome") or fid,
            "race": r_id,
            "tree": t_id,
            "incoming_bp": f.get("multiplicador_bp") or "",
        }
        if existing_match is not None:
            entry_info["existing_name"] = existing_match.get("nome") or fid
            entry_info["existing_bp"] = existing_match.get("multiplicador_bp") or ""
            forms_conflicts.append(entry_info)
        else:
            forms_new.append(entry_info)

    # Detect required mods & addons inside the imported package (works on both legacy & v2.4.4+ JSONs)
    if isinstance(items_or_json, dict) and (
        isinstance(items_or_json.get("races"), dict)
        or isinstance(items_or_json.get("racas"), dict)
        or isinstance(items_or_json.get("universal_forms"), dict)
        or isinstance(items_or_json.get("formas_universais_e_stack"), dict)
    ):
        req_mods, mods_summary = build_export_mods_metadata(items_or_json)
    else:
        temp_cat: dict[str, Any] = {"racas": {}, "formas_universais_e_stack": {}}
        for r_id, r_meta in bundle["races"].items():
            temp_cat["racas"][r_id] = {
                "id_raca": r_id,
                "defaults": r_meta.get("defaults") or {},
                "stats": r_meta.get("stats") or {},
                "arvores_de_transformacao": {},
            }
        for f in bundle["forms"]:
            hint = f.get("origin_hint") or {}
            r_id = str(hint.get("race") or "").strip().lower()
            t_id = str(hint.get("tree") or "customforms").strip()
            if r_id == "universal":
                temp_cat["formas_universais_e_stack"].setdefault(t_id, {"formas": []})["formas"].append(f)
            elif r_id:
                r_ent = temp_cat["racas"].setdefault(r_id, {"id_raca": r_id, "arvores_de_transformacao": {}})
                r_ent["arvores_de_transformacao"].setdefault(t_id, {"formas": []})["formas"].append(f)
        req_mods, mods_summary = build_export_mods_metadata(temp_cat)

    return {
        "ok": True,
        "total_races": len(bundle["races"]),
        "total_forms": len(bundle["forms"]),
        "races_new": races_new,
        "races_existing": races_existing,
        "forms_new": forms_new,
        "forms_conflicts": forms_conflicts,
        "universal_groups": list(bundle["universal_groups"].keys()),
        "has_races": len(bundle["races"]) > 0,
        "has_conflicts": len(forms_conflicts) > 0 or len(races_existing) > 0,
        "required_mods_and_addons": req_mods,
        "mods_summary": mods_summary,
    }


def execute_smart_import(
    catalog: dict[str, Any],
    staging_dock: list[dict[str, Any]],
    items_or_json: Any,
    options: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, Any]]:
    """Import races and/or forms with verification scope, destination (direct vs staging), and granular merge."""
    opts = options if isinstance(options, dict) else {}
    bundle = _extract_import_bundle(items_or_json)
    import_scope = str(opts.get("import_scope") or "all").strip().lower()
    if import_scope not in ("all", "forms_only", "races_only"):
        import_scope = "all"
    destination = str(opts.get("destination") or "staging").strip().lower()
    if destination not in ("staging", "direct"):
        destination = "staging"
    conflict_mode = str(opts.get("conflict_mode") or "merge").strip().lower()
    if conflict_mode == "replace":
        conflict_mode = "overwrite"
    if conflict_mode not in ("merge", "overwrite", "skip", "rename"):
        conflict_mode = "merge"
    merge_sections = opts.get("merge_sections") if isinstance(opts.get("merge_sections"), dict) else None
    create_missing_races = bool(opts.get("create_missing_races", True))
    target_race_override = str(opts.get("target_race_override") or "").strip()
    new_race_name = str(opts.get("new_race_name") or "").strip()
    default_tree_stem, default_tree_file = _sanitize_tree_filename(str(opts.get("default_tree_filename") or "customforms"))

    new_cat = copy.deepcopy(catalog)
    new_dock = list(staging_dock)
    summary = {
        "races_created": 0,
        "races_merged": 0,
        "forms_staged": 0,
        "forms_added": 0,
        "forms_merged": 0,
        "forms_overwritten": 0,
        "forms_renamed": 0,
        "forms_skipped": 0,
    }

    # 1. Process races when scope includes races
    if import_scope in ("all", "races_only") and bundle["races"]:
        racas_map = new_cat.setdefault("racas", {})
        merge_race_defs = True if merge_sections is None else bool(merge_sections.get("race_defaults", True))
        for r_id, r_meta in bundle["races"].items():
            if r_id not in racas_map:
                if create_missing_races or import_scope == "races_only":
                    racas_map[r_id] = _make_race_shell(r_id, r_meta)
                    summary["races_created"] += 1
            else:
                if conflict_mode == "overwrite":
                    old_trees = copy.deepcopy(racas_map[r_id].get("arvores_de_transformacao") or {})
                    shell = _make_race_shell(r_id, r_meta)
                    shell["arvores_de_transformacao"] = old_trees
                    racas_map[r_id] = shell
                    summary["races_merged"] += 1
                elif conflict_mode == "merge" and merge_race_defs:
                    cur_def = dict(racas_map[r_id].get("defaults") or {})
                    cur_def.update(copy.deepcopy(r_meta.get("defaults") or {}))
                    racas_map[r_id]["defaults"] = cur_def
                    if r_meta.get("stats"):
                        cur_st = dict(racas_map[r_id].get("stats") or {})
                        cur_st.update(_sanitize_imported_race_stats(r_meta["stats"]))
                        racas_map[r_id]["stats"] = cur_st
                    summary["races_merged"] += 1

    if import_scope == "races_only":
        _recalculate_catalog_totals(new_cat)
        return new_cat, new_dock, summary

    # 2. Process forms
    if destination == "staging":
        for f in bundle["forms"]:
            f_copy = copy.deepcopy(f)
            f_copy.setdefault("staging_id", f"stg_{secrets.token_hex(4)}")
            new_dock.append(f_copy)
            summary["forms_staged"] += 1
        _recalculate_catalog_totals(new_cat)
        return new_cat, new_dock, summary

    # Direct apply with conflict policy & granular merge
    racas_map = new_cat.setdefault("racas", {})
    univ_map = new_cat.setdefault("formas_universais_e_stack", {})
    fallback_race = next(iter(racas_map.keys()), "saiyan")

    for f in bundle["forms"]:
        f_copy = copy.deepcopy(f)
        hint = f_copy.get("origin_hint") or {}
        if target_race_override:
            t_race = "universal" if target_race_override == "universal" else _sanitize_race_id(target_race_override)
        else:
            raw_r = str(hint.get("race") or "").strip()
            t_race = "universal" if raw_r == "universal" else (_sanitize_race_id(raw_r) if raw_r else fallback_race)

        raw_tree = str(opts.get("default_tree_filename") or "").strip() if target_race_override else str(hint.get("tree") or default_tree_stem)
        t_stem, t_file = _sanitize_tree_filename(raw_tree, default_tree_stem)

        if t_race == "universal":
            grp = univ_map.setdefault(t_stem, {"arquivo": t_file, "tipo": t_stem, "formas": []})
            forms_list = grp["formas"]
        else:
            if t_race not in racas_map:
                if create_missing_races or target_race_override:
                    racas_map[t_race] = _make_race_shell(
                        t_race,
                        f_copy.get("origin_race_meta"),
                        custom_name=new_race_name if target_race_override else "",
                    )
                    summary["races_created"] += 1
                else:
                    t_race = fallback_race
                    racas_map.setdefault(t_race, _make_race_shell(t_race))
            trees = racas_map[t_race].setdefault("arvores_de_transformacao", {})
            t_obj = trees.setdefault(t_stem, {"arquivo": t_file, "tipo_habilidade": t_stem, "total_formas": 0, "formas": []})
            forms_list = t_obj["formas"]

        fid = str(f_copy.get("id") or "")
        ex_idx = next((i for i, ef in enumerate(forms_list) if ef.get("id") == fid), None)
        if ex_idx is not None:
            if conflict_mode == "skip":
                summary["forms_skipped"] += 1
            elif conflict_mode == "overwrite":
                forms_list[ex_idx] = _prepare_overwrite_form(forms_list[ex_idx], f_copy)
                summary["forms_overwritten"] += 1
            elif conflict_mode == "merge":
                forms_list[ex_idx] = _merge_form_by_sections(forms_list[ex_idx], f_copy, merge_sections)
                summary["forms_merged"] += 1
            elif conflict_mode == "rename":
                cand = f"{fid}_imported"
                ctr = 1
                e_ids = {ef.get("id") for ef in forms_list}
                while cand in e_ids:
                    cand = f"{fid}_imported_{ctr}"
                    ctr += 1
                f_copy["id"] = cand
                f_copy["nome"] = f"{f_copy.get('nome', fid)} (Imported)"
                forms_list.append(f_copy)
                summary["forms_renamed"] += 1
        else:
            forms_list.append(f_copy)
            summary["forms_added"] += 1

    _recalculate_catalog_totals(new_cat)
    return new_cat, new_dock, summary


def import_to_staging(
    staging_dock: list[dict[str, Any]], items_or_json: Any
) -> tuple[list[dict[str, Any]], int]:
    """Import forms (Capsule Studio packages, raw DragonMineZ form files, or single forms) into staging dock."""
    bundle = _extract_import_bundle(items_or_json)
    new_dock = list(staging_dock)
    imported_count = 0
    for item in bundle["forms"]:
        f_copy = copy.deepcopy(item)
        f_copy.setdefault("staging_id", f"stg_{secrets.token_hex(4)}")
        new_dock.append(f_copy)
        imported_count += 1
    return new_dock, imported_count


def allocate_from_staging(
    catalog: dict[str, Any],
    staging_dock: list[dict[str, Any]],
    staging_id: str,
    target_race: str,
    target_tree: str = "",
    target_index: int | None = None,
    conflict_strategy: str = "replace",  # 'replace'/'overwrite', 'merge', 'rename', 'skip'
    merge_sections: dict[str, bool] | None = None,
    new_race_name: str = "",
    tree_filename: str = "",
    target_form_id: str = "",
) -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, Any]]:
    """Allocate an item from staging dock into the active working tree (with optional new race, custom .json, targeted drop, and granular merge)."""
    new_cat = copy.deepcopy(catalog)
    new_dock = list(staging_dock)

    item_idx = next(
        (i for i, f in enumerate(new_dock) if f.get("staging_id") == staging_id or f.get("id") == staging_id),
        None,
    )
    if item_idx is None:
        raise KeyError(f"Item com ID '{staging_id}' não encontrado na gaveta de espera.")

    item = copy.deepcopy(new_dock.pop(item_idx))
    form_id = item["id"]

    t_stem, t_file = _sanitize_tree_filename(tree_filename or target_tree, "customforms")
    clean_strategy = "overwrite" if conflict_strategy == "replace" else str(conflict_strategy or "overwrite").lower()

    is_univ = target_race in ("universal", "formas_universais_e_stack")
    if is_univ:
        univ_map = new_cat.setdefault("formas_universais_e_stack", {})
        if t_stem not in univ_map:
            univ_map[t_stem] = {
                "arquivo": t_file,
                "tipo": t_stem,
                "formas": [],
            }
        forms_list = univ_map[t_stem]["formas"]
    else:
        clean_race = _sanitize_race_id(target_race)
        racas_map = new_cat.setdefault("racas", {})
        if clean_race not in racas_map:
            racas_map[clean_race] = _make_race_shell(
                clean_race,
                item.get("origin_race_meta"),
                custom_name=new_race_name,
            )
        race_obj = racas_map[clean_race]
        trees = race_obj.setdefault("arvores_de_transformacao", {})
        if t_stem not in trees:
            trees[t_stem] = {
                "arquivo": t_file,
                "tipo_habilidade": t_stem,
                "total_formas": 0,
                "formas": [],
            }
        forms_list = trees[t_stem]["formas"]

    clean_target_fid = str(target_form_id or "").strip()
    if clean_target_fid:
        existing_idx = next((i for i, f in enumerate(forms_list) if f["id"] == clean_target_fid), None)
    else:
        existing_idx = next((i for i, f in enumerate(forms_list) if f["id"] == form_id), None)

    if existing_idx is not None:
        if clean_strategy == "skip":
            pass
        elif clean_strategy == "overwrite":
            forms_list[existing_idx] = _prepare_overwrite_form(
                forms_list[existing_idx],
                item,
                preserve_target_id=bool(clean_target_fid),
            )
            item = forms_list[existing_idx]
        elif clean_strategy == "merge":
            forms_list[existing_idx] = (
                _merge_form_by_sections(forms_list[existing_idx], item, merge_sections)
                if merge_sections is not None
                else _merge_single_form_changes(forms_list[existing_idx], item)
            )
            item = forms_list[existing_idx]
        elif clean_strategy == "rename":
            candidate = f"{form_id}_custom"
            ctr = 1
            e_ids = {f["id"] for f in forms_list}
            while candidate in e_ids:
                candidate = f"{form_id}_custom_{ctr}"
                ctr += 1
            item["id"] = candidate
            item["nome"] = f"{item.get('nome', form_id)} (Custom)"
            item["origem_custom"] = True
            insert_at = (
                existing_idx + 1
                if clean_target_fid and target_index is None
                else target_index
            )
            if insert_at is not None and 0 <= insert_at <= len(forms_list):
                forms_list.insert(insert_at, item)
            else:
                forms_list.append(item)
    else:
        item.setdefault("origem_custom", True)
        if target_index is not None and 0 <= target_index <= len(forms_list):
            forms_list.insert(target_index, item)
        else:
            forms_list.append(item)

    _recalculate_catalog_totals(new_cat)
    return new_cat, new_dock, item


def allocate_all_from_staging(
    catalog: dict[str, Any],
    staging_dock: list[dict[str, Any]],
    options: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, Any]]:
    """Batch-allocate all (or a filtered subset of) staged items either to their original race/.json IDs,
    per-item overrides, or a single target (default customforms.json)."""
    opts = options if isinstance(options, dict) else {}
    target_mode = str(opts.get("target_mode") or "preserve_origin").strip().lower()
    if target_mode not in ("preserve_origin", "single_target"):
        target_mode = "preserve_origin"

    conflict_strategy = str(opts.get("conflict_strategy") or "merge").strip().lower()
    if conflict_strategy == "replace":
        conflict_strategy = "overwrite"
    if conflict_strategy not in ("overwrite", "skip", "rename", "merge"):
        conflict_strategy = "merge"

    merge_sections = opts.get("merge_sections") if isinstance(opts.get("merge_sections"), dict) else None
    create_missing_races = bool(opts.get("create_missing_races", True))
    target_race_opt = str(opts.get("target_race") or "").strip()
    new_race_name = str(opts.get("new_race_name") or "").strip()
    tree_stem_opt, tree_file_opt = _sanitize_tree_filename(str(opts.get("tree_filename") or opts.get("target_tree") or "customforms"))

    raw_subset = opts.get("staging_ids")
    subset_set: set[str] | None = None
    if isinstance(raw_subset, list) and len(raw_subset) > 0:
        subset_set = {str(x).strip() for x in raw_subset if str(x).strip()}
        if not subset_set:
            subset_set = None

    raw_overrides = opts.get("item_overrides")
    item_overrides: dict[str, dict[str, Any]] = raw_overrides if isinstance(raw_overrides, dict) else {}

    new_cat = copy.deepcopy(catalog)
    racas_map = new_cat.setdefault("racas", {})
    univ_map = new_cat.setdefault("formas_universais_e_stack", {})
    fallback_race = next(iter(racas_map.keys()), "saiyan")

    summary = {
        "allocated": 0,
        "merged": 0,
        "overwritten": 0,
        "renamed": 0,
        "skipped": 0,
        "races_created": 0,
    }

    remaining_dock: list[dict[str, Any]] = []

    for raw_item in staging_dock:
        stg_key = str(raw_item.get("staging_id") or "")
        item_fid = str(raw_item.get("id") or "")
        if subset_set is not None and stg_key not in subset_set and item_fid not in subset_set:
            remaining_dock.append(copy.deepcopy(raw_item))
            continue

        item = copy.deepcopy(raw_item)
        hint = item.get("origin_hint") or {}
        ov = item_overrides.get(stg_key) or item_overrides.get(item_fid)
        ov = ov if isinstance(ov, dict) else None

        eff_conflict = conflict_strategy
        eff_new_race_name = new_race_name if target_mode == "single_target" else ""
        if ov and str(ov.get("conflict_strategy") or "").strip():
            cand_cs = str(ov["conflict_strategy"]).strip().lower()
            if cand_cs == "replace":
                cand_cs = "overwrite"
            if cand_cs in ("overwrite", "skip", "rename", "merge"):
                eff_conflict = cand_cs

        if ov and (str(ov.get("race") or "").strip() or str(ov.get("tree_filename") or "").strip()):
            ov_r = str(ov.get("race") or hint.get("race") or fallback_race).strip()
            t_race = "universal" if ov_r == "universal" else _sanitize_race_id(ov_r or fallback_race)
            t_stem, t_file = _sanitize_tree_filename(
                str(ov.get("tree_filename") or ov.get("tree") or hint.get("tree") or ""),
                "customforms",
            )
            if str(ov.get("new_race_name") or "").strip():
                eff_new_race_name = str(ov["new_race_name"]).strip()
        elif target_mode == "single_target":
            t_race = "universal" if target_race_opt == "universal" else _sanitize_race_id(target_race_opt or fallback_race)
            t_stem, t_file = tree_stem_opt, tree_file_opt
        else:
            raw_r = str(hint.get("race") or "").strip()
            t_race = "universal" if raw_r == "universal" else (_sanitize_race_id(raw_r) if raw_r else _sanitize_race_id(target_race_opt or fallback_race))
            t_stem, t_file = _sanitize_tree_filename(str(hint.get("tree") or ""), "customforms")

        if t_race == "universal":
            grp = univ_map.setdefault(t_stem, {"arquivo": t_file, "tipo": t_stem, "formas": []})
            forms_list = grp["formas"]
        else:
            if t_race not in racas_map:
                if create_missing_races or target_mode == "single_target" or bool(eff_new_race_name):
                    racas_map[t_race] = _make_race_shell(
                        t_race,
                        item.get("origin_race_meta"),
                        custom_name=eff_new_race_name,
                    )
                    summary["races_created"] += 1
                else:
                    t_race = fallback_race
                    racas_map.setdefault(t_race, _make_race_shell(t_race))
            elif eff_conflict == "merge" and (merge_sections is None or merge_sections.get("race_defaults", True)):
                rmeta = item.get("origin_race_meta")
                if isinstance(rmeta, dict) and rmeta.get("defaults"):
                    cur_def = dict(racas_map[t_race].get("defaults") or {})
                    for dk, dv in rmeta["defaults"].items():
                        if dv not in (None, "") and not cur_def.get(dk):
                            cur_def[dk] = dv
                    racas_map[t_race]["defaults"] = cur_def
            trees = racas_map[t_race].setdefault("arvores_de_transformacao", {})
            t_obj = trees.setdefault(t_stem, {"arquivo": t_file, "tipo_habilidade": t_stem, "total_formas": 0, "formas": []})
            forms_list = t_obj["formas"]

        fid = str(item.get("id") or "")
        ex_idx = next((i for i, ef in enumerate(forms_list) if ef.get("id") == fid), None)
        if ex_idx is not None:
            if eff_conflict == "skip":
                summary["skipped"] += 1
            elif eff_conflict == "overwrite":
                forms_list[ex_idx] = _prepare_overwrite_form(forms_list[ex_idx], item)
                summary["overwritten"] += 1
            elif eff_conflict == "merge":
                forms_list[ex_idx] = _merge_form_by_sections(forms_list[ex_idx], item, merge_sections)
                summary["merged"] += 1
            elif eff_conflict == "rename":
                cand = f"{fid}_custom"
                ctr = 1
                e_ids = {ef.get("id") for ef in forms_list}
                while cand in e_ids:
                    cand = f"{fid}_custom_{ctr}"
                    ctr += 1
                item["id"] = cand
                item["nome"] = f"{item.get('nome', fid)} (Custom)"
                forms_list.append(item)
                summary["renamed"] += 1
        else:
            forms_list.append(item)
            summary["allocated"] += 1

    _recalculate_catalog_totals(new_cat)
    return new_cat, remaining_dock, summary


def clear_staging_dock() -> list[dict[str, Any]]:
    """Return an empty staging dock list (immutably)."""
    return []


def remove_from_staging(
    staging_dock: list[dict[str, Any]], staging_id: str
) -> list[dict[str, Any]]:
    return [
        f
        for f in staging_dock
        if f.get("staging_id") != staging_id and f.get("id") != staging_id
    ]


def remove_batch_from_staging(
    staging_dock: list[dict[str, Any]], staging_ids: list[str]
) -> list[dict[str, Any]]:
    """Immutably remove multiple staged forms by staging_id or form id."""
    targets = {str(x).strip() for x in (staging_ids or []) if str(x).strip()}
    if not targets:
        return list(staging_dock)
    return [
        f
        for f in staging_dock
        if str(f.get("staging_id") or "") not in targets and str(f.get("id") or "") not in targets
    ]


def export_selective_package(
    catalog: dict[str, Any],
    selected_items: list[dict[str, Any]],
    installed_addons: list[dict[str, Any]] | None = None,
    app_version: str = "2.5.1",
) -> dict[str, Any]:
    """Generate a clean, 100% English self-contained JSON package of user-selected forms, trees, or races.
    Automatically embeds `capsule_studio_version`, `mods_summary`, and `required_mods_and_addons`
    computed strictly from the exported transformations so users without Capsule Studio can read them directly."""
    pkg: dict[str, Any] = {
        "title": "Capsule Studio - Dragon Mine Z Exported Package",
        "format": "capsule_studio_v2",
        "capsule_studio_version": str(app_version or "2.5.1"),
        "modpack_version": _sanitize_export_modpack_version(catalog.get("versao_modpack")),
        "mods_summary": "",
        "required_mods_and_addons": [],
        "races": {},
        "universal_forms": {},
        "total_races": 0,
        "total_forms": 0,
    }

    total_count = 0
    for sel in selected_items:
        r_id = str(sel.get("race") or sel.get("race_id") or "").strip()
        t_id = str(sel.get("tree") or sel.get("tree_id") or "").strip()
        f_id = str(sel.get("form_id") or sel.get("form") or "").strip()

        if r_id in ("universal", "formas_universais_e_stack", "universal_forms"):
            univ_sources = (
                [(t_id, catalog.get("formas_universais_e_stack", {}).get(t_id))]
                if t_id
                else list(catalog.get("formas_universais_e_stack", {}).items())
            )
            for curr_tid, src_grp in univ_sources:
                if not src_grp:
                    continue
                dst_grp = pkg["universal_forms"].setdefault(
                    curr_tid,
                    {
                        "file": src_grp.get("arquivo", f"{curr_tid}.json"),
                        "type": src_grp.get("tipo", curr_tid),
                        "total_forms": 0,
                        "forms": [],
                    },
                )
                for f in src_grp.get("formas", []):
                    if not f_id or f["id"] == f_id:
                        if not any(x["id"] == f["id"] for x in dst_grp["forms"]):
                            dst_grp["forms"].append(
                                _serialize_form_for_export(
                                    f,
                                    race_id="universal",
                                    tree_id=curr_tid,
                                    is_universal=True,
                                )
                            )
                            total_count += 1
                dst_grp["total_forms"] = len(dst_grp["forms"])
        else:
            src_race = catalog.get("racas", {}).get(r_id)
            if src_race:
                en_display = str(
                    src_race.get("nome_exibicao_en")
                    or resolve_race_friendly_name(r_id, "en")
                )
                race_entry_default: dict[str, Any] = {
                    "race_id": r_id,
                    "display_name": en_display,
                    "total_forms": 0,
                    "total_trees": 0,
                    "trees": {},
                }
                en_defaults = _serialize_race_defaults_for_export(src_race.get("defaults"))
                if en_defaults:
                    race_entry_default["defaults"] = en_defaults
                if isinstance(src_race.get("stats"), dict) and src_race.get("stats"):
                    race_entry_default["stats"] = copy.deepcopy(src_race["stats"])

                dst_race = pkg["races"].setdefault(r_id, race_entry_default)
                tree_sources = (
                    [(t_id, src_race.get("arvores_de_transformacao", {}).get(t_id))]
                    if t_id
                    else list(src_race.get("arvores_de_transformacao", {}).items())
                )
                for curr_tid, src_tree in tree_sources:
                    if not src_tree:
                        continue
                    dst_tree = dst_race["trees"].setdefault(
                        curr_tid,
                        {
                            "file": src_tree.get("arquivo", f"{curr_tid}.json"),
                            "skill_type": src_tree.get("tipo_habilidade", curr_tid),
                            "total_forms": 0,
                            "forms": [],
                        },
                    )
                    for f in src_tree.get("formas", []):
                        if not f_id or f["id"] == f_id:
                            if not any(x["id"] == f["id"] for x in dst_tree["forms"]):
                                dst_tree["forms"].append(
                                    _serialize_form_for_export(
                                        f,
                                        race_id=r_id,
                                        tree_id=curr_tid,
                                        is_universal=False,
                                    )
                                )
                                total_count += 1
                    dst_tree["total_forms"] = len(dst_tree["forms"])
                dst_race["total_forms"] = sum(
                    len(t["forms"]) for t in dst_race["trees"].values()
                )
                dst_race["total_trees"] = len(dst_race["trees"])

    pkg["total_races"] = len(pkg["races"])
    pkg["total_forms"] = total_count
    req_mods, mods_summary = build_export_mods_metadata(pkg, installed_addons=installed_addons)
    pkg["mods_summary"] = mods_summary
    pkg["required_mods_and_addons"] = req_mods
    return pkg


def _canonicalize_form_display_name(raw_name: Any) -> str:
    """Normalize known PT<->EN display aliases so round-tripping an unmodified export
    does not report false-positive diffs (e.g. 'Gigante' vs 'Giant')."""
    txt = str(raw_name or "").strip()
    low = txt.lower()
    if low in _PT_FORM_DISPLAY_TO_EN:
        return _PT_FORM_DISPLAY_TO_EN[low].lower()
    return low


def _compare_two_forms(
    base_f: dict[str, Any],
    curr_f: dict[str, Any],
    ignore_display_name: bool = False,
) -> list[dict[str, Any]]:
    """Compare two normalized form dicts across all gameplay & visual fields."""
    diffs: list[dict[str, Any]] = []

    def _add(field_name: str, old_v: Any, new_v: Any) -> None:
        if isinstance(old_v, float) or isinstance(new_v, float):
            try:
                if abs(float(old_v or 0.0) - float(new_v or 0.0)) <= 1e-5:
                    return
            except (TypeError, ValueError):
                pass
        if old_v != new_v:
            diffs.append({
                "field": field_name,
                "old_value": old_v,
                "new_value": new_v,
                "campo": field_name,
                "antes": old_v,
                "depois": new_v,
            })

    if not ignore_display_name:
        if _canonicalize_form_display_name(base_f.get("nome")) != _canonicalize_form_display_name(curr_f.get("nome")):
            _add("nome", base_f.get("nome"), curr_f.get("nome"))

    for field in ("custo_tp_numerico", "nivel_habilidade", "comprar_no_mestre", "mestre"):
        _add(field, base_f.get(field), curr_f.get(field))

    b_m = base_f.get("multiplicadores_detalhados") or {}
    c_m = curr_f.get("multiplicadores_detalhados") or {}
    for m_key in (
        "forca_str",
        "poder_ki_pwr",
        "defesa_def",
        "golpe_skp",
        "velocidade_spd",
        "vitalidade_vit",
        "energia_ene",
        "estamina_stm",
        "velocidade_ataque",
    ):
        _add(f"mult.{m_key}", b_m.get(m_key), c_m.get(m_key))

    b_d = base_f.get("drenos") or {}
    c_d = curr_f.get("drenos") or {}
    for d_key in (
        "energia_ki",
        "estamina",
        "vida",
        "mult_estamina_golpe",
        "acumulavel",
        "mult_dreno_stack",
    ):
        _add(f"drain.{d_key}", b_d.get(d_key), c_d.get(d_key))

    b_mst = base_f.get("maestria") or {}
    c_mst = curr_f.get("maestria") or {}
    for mk in (
        "maestria_maxima",
        "ganho_golpe_dado",
        "ganho_dano_recebido",
        "ganho_passivo_5s",
        "mult_custo_maestria_max",
        "mult_status_maestria_max",
        "maestria_transf_instantanea",
        "compartilhar_com",
        "mult_compartilhamento",
    ):
        _add(f"mastery.{mk}", b_mst.get(mk), c_mst.get(mk))

    b_req = base_f.get("requisitos") or {}
    c_req = curr_f.get("requisitos") or {}
    for rk in (
        "nivel_dmz_minimo",
        "nivel_requisito",
        "saga",
        "forma_previa",
        "tipo_requisito_forma",
        "incompativel_com",
        "maestria_desbloqueio",
        "maestria_stack",
        "maestria_transf_gratis",
        "dreno_outro_mundo_maestria",
    ):
        _add(f"req.{rk}", b_req.get(rk), c_req.get(rk))

    if (base_f.get("efeitos_passivos") or []) != (curr_f.get("efeitos_passivos") or []):
        _add(
            "passives.mobEffects",
            len(base_f.get("efeitos_passivos") or []),
            len(curr_f.get("efeitos_passivos") or []),
        )
    if (base_f.get("custos_itens") or {}) != (curr_f.get("custos_itens") or {}):
        _add("passives.itemCosts", base_f.get("custos_itens"), curr_f.get("custos_itens"))

    b_v = base_f.get("visual") or {}
    c_v = curr_f.get("visual") or {}
    for v_key in (
        "cor_aura",
        "cor_cabelo",
        "tipo_cabelo",
        "tipo_modelo",
        "modelo_custom",
        "escala",
        "model_scaling",
        "estilo_aura",
        "cor_pele",
        "cor_pele_2",
        "cor_pele_3",
        "cor_olho_1",
        "cor_olho_2",
        "has_tail",
        "hair_code_forcado",
    ):
        _add(f"visual.{v_key}", b_v.get(v_key), c_v.get(v_key))

    b_raios = b_v.get("raios") or {}
    c_raios = c_v.get("raios") or {}
    _add("visual.raios.ativo", bool(b_raios.get("ativo", False)), bool(c_raios.get("ativo", False)))
    if bool(b_raios.get("ativo", False)) or bool(c_raios.get("ativo", False)):
        _add("visual.raios.cor", b_raios.get("cor"), c_raios.get("cor"))

    b_ol = b_v.get("outline_shader") or {}
    c_ol = c_v.get("outline_shader") or {}
    if bool(b_ol.get("enabled", False)) != bool(c_ol.get("enabled", False)) or (
        bool(c_ol.get("enabled", False)) and b_ol != c_ol
    ):
        _add("visual.outline_shader", b_ol, c_ol)

    return diffs


def classify_catalog_forms_against_modpack(
    imported_catalog: dict[str, Any] | None,
    modpack_catalog: dict[str, Any] | None,
) -> dict[str, Any]:
    """Classify all forms from an imported/working catalog against a target modpack catalog
    into `new`, `modified`, or `identical` so they can be staged cleanly into the Staging Dock."""
    def _index_cat(cat: dict[str, Any] | None) -> dict[tuple[str, str, str], dict[str, Any]]:
        idx: dict[tuple[str, str, str], dict[str, Any]] = {}
        if not isinstance(cat, dict):
            return idx
        for r_id, r_obj in (cat.get("racas") or {}).items():
            for t_id, t_obj in (r_obj.get("arvores_de_transformacao") or {}).items():
                for f in (t_obj.get("formas") or []):
                    idx[(r_id, t_id, str(f.get("id") or ""))] = f
        for g_id, g_obj in (cat.get("formas_universais_e_stack") or {}).items():
            for f in (g_obj.get("formas") or []):
                idx[("universal", g_id, str(f.get("id") or ""))] = f
        return idx

    mp_idx = _index_cat(modpack_catalog)
    diff_forms: list[dict[str, Any]] = []
    identical_forms: list[dict[str, Any]] = []
    all_forms: list[dict[str, Any]] = []

    if not isinstance(imported_catalog, dict):
        return {
            "diff_forms": [],
            "identical_forms": [],
            "all_forms": [],
            "total_imported": 0,
            "total_diff": 0,
            "total_new": 0,
            "total_modified": 0,
            "total_identical": 0,
        }

    total_new = 0
    total_modified = 0

    def _process_entry(
        r_id: str,
        t_id: str,
        f_obj: dict[str, Any],
        is_univ: bool,
        race_meta: dict[str, Any] | None = None,
    ) -> None:
        nonlocal total_new, total_modified
        fid = str(f_obj.get("id") or "")
        mp_match = mp_idx.get((r_id, t_id, fid))
        if mp_match is None:
            status = "new"
            total_new += 1
        else:
            changes = _compare_two_forms(mp_match, f_obj, ignore_display_name=True)
            if changes:
                status = "modified"
                total_modified += 1
            else:
                status = "identical"

        staged = copy.deepcopy(f_obj)
        staged["staging_id"] = f"stg_{secrets.token_hex(4)}"
        staged["origin_hint"] = {
            "race": "universal" if is_univ else r_id,
            "tree": t_id,
            "is_universal": is_univ,
            "diff_status": status,
        }
        if race_meta and not is_univ:
            staged["origin_race_meta"] = copy.deepcopy(race_meta)

        all_forms.append(staged)
        if status == "identical":
            identical_forms.append(staged)
        else:
            diff_forms.append(staged)

    for r_id, r_obj in (imported_catalog.get("racas") or {}).items():
        rmeta = {
            "display_name": r_obj.get("nome_exibicao_en") or r_obj.get("nome_exibicao") or r_id,
            "defaults": copy.deepcopy(r_obj.get("defaults") or {}),
            "stats": copy.deepcopy(r_obj.get("stats") or {}),
        }
        for t_id, t_obj in (r_obj.get("arvores_de_transformacao") or {}).items():
            for f in (t_obj.get("formas") or []):
                _process_entry(r_id, t_id, f, is_univ=False, race_meta=rmeta)

    for g_id, g_obj in (imported_catalog.get("formas_universais_e_stack") or {}).items():
        for f in (g_obj.get("formas") or []):
            _process_entry("universal", g_id, f, is_univ=True)

    return {
        "diff_forms": diff_forms,
        "identical_forms": identical_forms,
        "all_forms": all_forms,
        "total_imported": len(all_forms),
        "total_diff": len(diff_forms),
        "total_new": total_new,
        "total_modified": total_modified,
        "total_identical": len(identical_forms),
    }


def compute_state_diff(
    baseline_catalog: dict[str, Any] | None, current_catalog: dict[str, Any] | None
) -> dict[str, Any]:
    """Compute detailed visual diff between baseline disk state and working state in RAM.
    Returns both English keys (consumed by frontend `renderDiffTable`) and Portuguese legacy keys."""
    def _flatten_catalog(cat: dict[str, Any] | None) -> dict[str, tuple[str, str, dict[str, Any]]]:
        out: dict[str, tuple[str, str, dict[str, Any]]] = {}
        if not cat:
            return out
        for r_id, r_obj in cat.get("racas", {}).items():
            for t_id, t_obj in r_obj.get("arvores_de_transformacao", {}).items():
                for f in t_obj.get("formas", []):
                    key = f"{r_id}:{t_id}:{f['id']}"
                    out[key] = (r_id, t_id, f)
        for g_id, g_obj in cat.get("formas_universais_e_stack", {}).items():
            for f in g_obj.get("formas", []):
                key = f"universal:{g_id}:{f['id']}"
                out[key] = ("universal", g_id, f)
        return out

    base_forms = _flatten_catalog(baseline_catalog)
    curr_forms = _flatten_catalog(current_catalog)

    added: list[dict[str, Any]] = []
    deleted: list[dict[str, Any]] = []
    modified: list[dict[str, Any]] = []
    modified_keys: list[str] = []

    for k, (r_id, t_id, curr_f) in curr_forms.items():
        if k not in base_forms:
            item_key_ui = f"{r_id}::{t_id}::{curr_f['id']}"
            modified_keys.append(item_key_ui)
            added.append({
                "key": k,
                "ui_key": item_key_ui,
                "race": r_id,
                "tree": t_id,
                "form_id": curr_f["id"],
                "form_name": curr_f.get("nome", curr_f["id"]),
                "id": curr_f["id"],
                "nome": curr_f.get("nome", curr_f["id"]),
                "arvore": t_id,
                "custo_tp": curr_f.get("custo_tp", 0),
                "multiplicador_bp": curr_f.get("multiplicador_bp", "1.0x"),
            })
        else:
            _, _, base_f = base_forms[k]
            diffs = _compare_two_forms(base_f, curr_f)
            if diffs:
                item_key_ui = f"{r_id}::{t_id}::{curr_f['id']}"
                modified_keys.append(item_key_ui)
                modified.append({
                    "key": k,
                    "ui_key": item_key_ui,
                    "race": r_id,
                    "tree": t_id,
                    "form_id": curr_f["id"],
                    "form_name": curr_f.get("nome", curr_f["id"]),
                    "id": curr_f["id"],
                    "nome": curr_f.get("nome", curr_f["id"]),
                    "arvore": t_id,
                    "changes": diffs,
                    "alteracoes": diffs,
                })

    for k, (r_id, t_id, base_f) in base_forms.items():
        if k not in curr_forms:
            deleted.append({
                "key": k,
                "race": r_id,
                "tree": t_id,
                "form_id": base_f["id"],
                "form_name": base_f.get("nome", base_f["id"]),
                "id": base_f["id"],
                "nome": base_f.get("nome", base_f["id"]),
                "arvore": t_id,
            })

    # Also report Race character.json / stats.json edits in Visual Diff
    base_racas = (baseline_catalog or {}).get("racas") or {}
    curr_racas = (current_catalog or {}).get("racas") or {}
    for r_id, r_obj in curr_racas.items():
        if not isinstance(r_obj, dict):
            continue
        b_obj = base_racas.get(r_id) if isinstance(base_racas.get(r_id), dict) else None
        race_diffs: list[dict[str, Any]] = []
        if r_obj.get("_character_dirty") or (
            b_obj is not None and r_obj.get("defaults") != b_obj.get("defaults")
        ):
            cur_def = r_obj.get("defaults") or {}
            old_def = (b_obj or {}).get("defaults") or {}
            for dk in (
                "custom_model", "use_vanilla_skin", "has_gender", "has_tail", "is_layered",
                "racial_skill", "aura_type", "aura_type_3d", "head_bones", "default_model_scaling",
                "cor_pele", "cor_pele_2", "cor_pele_3", "hair_color", "cor_olho_1", "cor_olho_2",
                "cor_aura", "body_type", "hair_type", "eyes_type", "nose_type", "mouth_type",
                "tattoo_type", "aura_3d_style",
            ):
                if cur_def.get(dk) != old_def.get(dk):
                    race_diffs.append({"field": f"character.{dk}", "before": old_def.get(dk), "after": cur_def.get(dk)})
        if r_obj.get("_stats_dirty") or (
            b_obj is not None and r_obj.get("stats") != b_obj.get("stats")
        ):
            race_diffs.append({"field": "stats.json", "before": "original", "after": "edited"})
        if race_diffs:
            rk = f"{r_id}:__race_config__:character_stats"
            modified.append({
                "key": rk,
                "ui_key": f"{r_id}::__race_config__::character_stats",
                "race": r_id,
                "tree": "character.json / stats.json",
                "form_id": "character_stats",
                "form_name": f"{r_obj.get('nome_exibicao_en') or r_id} (Race Config)",
                "id": "character_stats",
                "nome": f"{r_obj.get('nome_exibicao') or r_id} (Config Raça)",
                "arvore": "character.json / stats.json",
                "changes": race_diffs,
                "alteracoes": race_diffs,
            })

    total_changes = len(added) + len(deleted) + len(modified)
    return {
        # Modern EN keys (frontend renderDiffTable)
        "total_added": len(added),
        "total_deleted": len(deleted),
        "total_modified": len(modified),
        "total_changes": total_changes,
        "added": added,
        "deleted": deleted,
        "modified": modified,
        "modified_keys": modified_keys,
        # Legacy PT keys (backward compatibility)
        "total_adicionadas": len(added),
        "total_removidas": len(deleted),
        "total_modificadas": len(modified),
        "total_alteracoes": total_changes,
        "adicionadas": added,
        "removidas": deleted,
        "modificadas": modified,
    }


def validate_integrity(
    catalog: dict[str, Any], config_dir: str | None = None
) -> dict[str, Any]:
    """Perform health-check verifying form references, requirements, and sagas."""
    errors: list[str] = []
    warnings: list[str] = []

    all_form_ids: set[str] = set()
    for r_id, r_obj in catalog.get("racas", {}).items():
        for t_id, t_obj in r_obj.get("arvores_de_transformacao", {}).items():
            for f in t_obj.get("formas", []):
                all_form_ids.add(f["id"])
                all_form_ids.add(f"{t_id}.{f['id']}")
                all_form_ids.add(f"{r_id}.{t_id}.{f['id']}")
    for g_id, g_obj in catalog.get("formas_universais_e_stack", {}).items():
        for f in g_obj.get("formas", []):
            all_form_ids.add(f["id"])
            all_form_ids.add(f"{g_id}.{f['id']}")

    saga_options = {s.get("id", "") for s in catalog.get("opcoes_sagas", []) if s.get("id")}

    for r_id, r_obj in catalog.get("racas", {}).items():
        for t_id, t_obj in r_obj.get("arvores_de_transformacao", {}).items():
            for f in t_obj.get("formas", []):
                reqs = f.get("requisitos", {})
                prev = reqs.get("forma_previa")
                if prev and prev not in all_form_ids:
                    warnings.append(
                        f"[{r_id}/{t_id}/{f['id']}] Forma prévia '{prev}' não foi encontrada no modpack."
                    )
                saga = reqs.get("saga")
                if saga and saga_options and saga not in saga_options:
                    warnings.append(
                        f"[{r_id}/{t_id}/{f['id']}] Saga requerida '{saga}' não consta na lista conhecida de sagas."
                    )
                for incomp in reqs.get("incompativel_com", []):
                    if incomp and incomp not in all_form_ids:
                        warnings.append(
                            f"[{r_id}/{t_id}/{f['id']}] Forma incompatível '{incomp}' não foi encontrada."
                        )

    return {
        "status": "ok" if len(errors) == 0 else "error",
        "ok": len(errors) == 0,
        "erros": errors,
        "avisos": warnings,
        "total_erros": len(errors),
        "total_avisos": len(warnings),
    }


def update_race_racial_skill(
    catalog: dict[str, Any], race_id: str, racial_skill: str
) -> dict[str, Any]:
    """Return a NEW catalog with the race's character.json racialSkill updated."""
    new_cat = copy.deepcopy(catalog)
    r_key = str(race_id or "").strip().lower()
    race_obj = new_cat.get("racas", {}).get(r_key)
    if not race_obj:
        raise KeyError(f"Raça não encontrada: {r_key}")
    defaults = dict(race_obj.get("defaults") or {})
    clean_skill = str(racial_skill or "").strip()
    if defaults.get("racial_skill") != clean_skill:
        defaults["racial_skill"] = clean_skill
        defaults["_racial_skill_dirty"] = True
        race_obj["defaults"] = defaults
    return new_cat


# ==================== SHARE CODES (CS1:...) ====================

SHARE_CODE_PREFIX = "CS1:"


def _strip_share_code_wrapper(raw_text: str) -> str:
    txt = str(raw_text or "").lstrip("\ufeff").strip()
    if txt.startswith("```") and txt.endswith("```"):
        lines = txt.splitlines()
        if len(lines) >= 2:
            txt = "\n".join(lines[1:-1]).strip()
    txt = txt.strip("`").strip()
    return txt


def is_share_code(raw_text: str) -> bool:
    """Return True if raw_text looks like a Capsule Studio CS1 share code."""
    cleaned = _strip_share_code_wrapper(raw_text)
    return cleaned.upper().startswith(SHARE_CODE_PREFIX)


def encode_share_code(payload: Any) -> str:
    """Serialize any JSON-compatible Capsule Studio export package into a compact `CS1:...` share code."""
    raw_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode("utf-8")
    compressed = zlib.compress(raw_bytes, level=9)
    b64 = base64.urlsafe_b64encode(compressed).decode("ascii").rstrip("=")
    return f"{SHARE_CODE_PREFIX}{b64}"


def decode_share_code(raw_code: str) -> Any:
    """Decode and validate a `CS1:...` Capsule Studio share code with strict decompression & schema bounds."""
    if not isinstance(raw_code, str):
        raise ValueError("Invalid share code input.")
    if len(raw_code) > MAX_SHARE_CODE_RAW_CHARS:
        raise ValueError("Share code exceeds maximum safe input length (4 MB).")
    cleaned = _strip_share_code_wrapper(raw_code)
    if not cleaned.upper().startswith(SHARE_CODE_PREFIX):
        raise ValueError(f"Invalid share code: expected '{SHARE_CODE_PREFIX}' prefix.")
    b64_part = re.sub(r"\s+", "", cleaned[len(SHARE_CODE_PREFIX):])
    if not b64_part:
        raise ValueError("Share code payload is empty.")
    pad_len = (-len(b64_part)) % 4
    try:
        compressed = base64.urlsafe_b64decode((b64_part + ("=" * pad_len)).encode("ascii"))
    except Exception as exc:
        raise ValueError(f"Corrupted share code (base64): {exc}") from exc
    try:
        decomp = zlib.decompressobj()
        decompressed = decomp.decompress(compressed, MAX_SHARE_CODE_DECOMPRESSED_BYTES + 1)
        if len(decompressed) > MAX_SHARE_CODE_DECOMPRESSED_BYTES or decomp.unconsumed_tail:
            raise ValueError("Share code exceeds maximum safe size (2 MB).")
        remaining = max(1, (MAX_SHARE_CODE_DECOMPRESSED_BYTES + 1) - len(decompressed))
        flushed = decomp.flush(remaining)
        decompressed += flushed
        if len(decompressed) > MAX_SHARE_CODE_DECOMPRESSED_BYTES or decomp.unconsumed_tail:
            raise ValueError("Share code exceeds maximum safe size (2 MB).")
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"Corrupted share code (compression): {exc}") from exc
    try:
        parsed = json.loads(
            decompressed.decode("utf-8"),
            parse_constant=_reject_non_finite_json_constant,
        )
    except RecursionError as exc:
        raise ValueError(
            f"Share code JSON nesting exceeds maximum safe depth ({MAX_SHARE_CODE_JSON_DEPTH})."
        ) from exc
    except ValueError as exc:
        raise ValueError(f"Corrupted share code (JSON): {exc}") from exc
    except Exception as exc:
        raise ValueError(f"Corrupted share code (JSON): {exc}") from exc
    if not isinstance(parsed, (dict, list)):
        raise ValueError("Share code did not decode to a valid JSON object or array.")
    _validate_json_structure(parsed, max_depth=MAX_SHARE_CODE_JSON_DEPTH)
    return parsed


# ==================== FORM LINE GENERATOR ====================

_ROMAN_NUMERALS = ("I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X")


def _parse_hex_rgb(hex_str: str, fallback: tuple[int, int, int] = (255, 215, 0)) -> tuple[int, int, int]:
    h = normalize_hex_color(hex_str)
    if len(h) == 7 and h.startswith("#"):
        try:
            return int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)
        except ValueError:
            pass
    return fallback


def _lerp_hex_color(start_hex: str, end_hex: str, t: float) -> str:
    tt = max(0.0, min(1.0, float(t)))
    r1, g1, b1 = _parse_hex_rgb(start_hex)
    r2, g2, b2 = _parse_hex_rgb(end_hex, (r1, g1, b1))
    r = int(round(r1 + (r2 - r1) * tt))
    g = int(round(g1 + (g2 - g1) * tt))
    b = int(round(b1 + (b2 - b1) * tt))
    return f"#{r:02X}{g:02X}{b:02X}"


def generate_form_line(
    catalog: dict[str, Any], payload: dict[str, Any]
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Immutably generate a multi-stage transformation line (2–10 stages) with interpolated
    multipliers, TP costs, drains, and start->end color gradients."""
    new_cat = copy.deepcopy(catalog)
    race = str(payload.get("race") or payload.get("raca") or "saiyan").strip().lower()
    raw_tree = str(payload.get("tree_name") or payload.get("tree") or "customline").strip()
    t_stem, t_file = _sanitize_tree_filename(raw_tree, "customline")

    stages_count = max(2, min(10, int(payload.get("stages_count", 4) or 4)))
    raw_prefix = str(payload.get("line_prefix") or payload.get("prefix") or t_stem.replace("_", " ").title()).strip() or "Stage"
    base_id_prefix = re.sub(r"[^a-z0-9_]", "", str(payload.get("id_prefix") or raw_prefix.lower().replace(" ", "_"))) or "stage"

    raw_names = payload.get("stage_names")
    custom_names: list[str] = []
    if isinstance(raw_names, list):
        custom_names = [str(x).strip() for x in raw_names if str(x).strip()]
    elif isinstance(raw_names, str) and raw_names.strip():
        custom_names = [x.strip() for x in re.split(r"[\n,;]+", raw_names) if x.strip()]

    start_mult = max(0.2, min(500.0, float(payload.get("start_mult", 1.8) or 1.8)))
    mult_growth = max(1.0, min(5.0, float(payload.get("mult_growth", 1.45) or 1.45)))
    curve_mode = str(payload.get("curve_mode") or "exponential").strip().lower()
    if curve_mode not in ("exponential", "linear"):
        curve_mode = "exponential"
    def_ratio = max(0.2, min(2.0, float(payload.get("def_ratio", 0.85) or 0.85)))
    spd_start = max(0.5, min(5.0, float(payload.get("spd_start", 1.05) or 1.05)))
    spd_step = max(0.0, min(1.0, float(payload.get("spd_step", 0.05) or 0.05)))

    start_tp = max(0, int(payload.get("start_tp", 3500) if payload.get("start_tp") is not None else 3500))
    tp_growth = max(1.0, min(10.0, float(payload.get("tp_growth", 2.0) or 2.0)))
    start_skill_level = max(1, min(20, int(payload.get("start_skill_level", 1) or 1)))
    buy_from_master = bool(payload.get("buy_from_master", False))

    start_ki_drain = max(0.0, min(10.0, float(payload.get("start_ki_drain", 0.05) if payload.get("start_ki_drain") is not None else 0.05)))
    drain_growth = max(1.0, min(4.0, float(payload.get("drain_growth", 1.35) or 1.35)))

    start_aura = normalize_hex_color(payload.get("start_aura_color") or "#FFE600") or "#FFE600"
    end_aura = normalize_hex_color(payload.get("end_aura_color") or "#FF3B30") or "#FF3B30"
    start_hair = normalize_hex_color(payload.get("start_hair_color") or start_aura) or start_aura
    end_hair = normalize_hex_color(payload.get("end_hair_color") or end_aura) or end_aura
    lightning_from = max(0, min(stages_count + 1, int(payload.get("lightning_from_stage", 2) or 0)))
    start_light = normalize_hex_color(payload.get("start_lightning_color") or "#38BDF8") or "#38BDF8"
    end_light = normalize_hex_color(payload.get("end_lightning_color") or "#F472B6") or "#F472B6"

    hair_type = str(payload.get("hair_type") or "ssj1").strip() or "ssj1"
    aura_type = str(payload.get("aura_type") or "kakarot").strip() or "kakarot"
    custom_model = str(payload.get("custom_model") or "").strip()
    transf_anim = str(payload.get("transformation_animation") or "transf.generic").strip() or "transf.generic"
    chain_reqs = bool(payload.get("chain_requisites", True))
    scale_start = max(0.4, min(4.0, float(payload.get("scale_start", 0.9375) or 0.9375)))
    scale_end = max(0.4, min(4.0, float(payload.get("scale_end", scale_start) or scale_start)))
    replace_tree = bool(payload.get("replace_existing_tree", False))

    is_univ = race in ("universal", "formas_universais_e_stack")
    if is_univ:
        univ_map = new_cat.setdefault("formas_universais_e_stack", {})
        if replace_tree or t_stem not in univ_map:
            univ_map[t_stem] = {"arquivo": t_file, "tipo": t_stem, "formas": []}
        forms_list = univ_map[t_stem]["formas"]
    else:
        racas_map = new_cat.get("racas") or {}
        if race not in racas_map:
            raise KeyError(f"Race not found: '{race}'.")
        trees = racas_map[race].setdefault("arvores_de_transformacao", {})
        if replace_tree or t_stem not in trees:
            trees[t_stem] = {
                "arquivo": t_file,
                "tipo_habilidade": t_stem,
                "total_formas": 0,
                "formas": [],
            }
        forms_list = trees[t_stem]["formas"]

    existing_ids = {str(f.get("id") or "") for f in forms_list}
    created: list[dict[str, Any]] = []
    prev_form_id = ""

    for i in range(stages_count):
        t = (i / float(stages_count - 1)) if stages_count > 1 else 0.0
        stage_num = i + 1
        roman = _ROMAN_NUMERALS[i] if i < len(_ROMAN_NUMERALS) else str(stage_num)
        disp_name = custom_names[i] if i < len(custom_names) else f"{raw_prefix} {roman}"

        raw_slug = (
            re.sub(r"[^a-z0-9_]", "", custom_names[i].lower().replace(" ", "_").replace("-", "_"))
            if i < len(custom_names)
            else f"{base_id_prefix}_{stage_num}"
        ) or f"{base_id_prefix}_{stage_num}"
        fid = validate_form_key(raw_slug)
        if fid in existing_ids:
            ctr = 2
            while f"{fid}_{ctr}" in existing_ids:
                ctr += 1
            fid = f"{fid}_{ctr}"
        existing_ids.add(fid)

        if curve_mode == "linear":
            step_delta = max(0.1, start_mult * (mult_growth - 1.0))
            str_m = round(start_mult + step_delta * i, 3)
        else:
            str_m = round(start_mult * (mult_growth ** i), 3)
        def_m = round(max(1.0, str_m * def_ratio), 3)
        spd_m = round(min(4.0, spd_start + spd_step * i), 3)

        if start_tp > 0:
            raw_tp = start_tp * (tp_growth ** i)
            tp_num = max(50, int(round(raw_tp / 50.0) * 50))
        else:
            tp_num = 0
        ki_drain = round(start_ki_drain * (drain_growth ** i), 4)
        sc = round(scale_start + (scale_end - scale_start) * t, 4)

        aura_col = _lerp_hex_color(start_aura, end_aura, t)
        hair_col = _lerp_hex_color(start_hair, end_hair, t)
        has_light = lightning_from > 0 and stage_num >= lightning_from
        light_col = _lerp_hex_color(start_light, end_light, t) if has_light else ""

        fprops: dict[str, Any] = {
            "name": fid,
            "unlockOnSkillLevel": start_skill_level + i,
            "customModel": custom_model,
            "keepBaseFormHeadBones": False,
            "transformationAnimation": transf_anim,
            "hairType": hair_type,
            "hairColor": hair_col,
            "auraType": aura_type,
            "auraColor": aura_col,
            "hasLightnings": has_light,
            "lightningColor": light_col,
            "modelScaling": [sc, sc, sc],
            "strMultiplier": str_m,
            "skpMultiplier": str_m,
            "pwrMultiplier": str_m,
            "defMultiplier": def_m,
            "stmMultiplier": 1.0,
            "vitMultiplier": 1.0,
            "eneMultiplier": 1.0,
            "speedMultiplier": spd_m,
            "attackSpeed": round(min(2.5, 1.0 + 0.04 * i), 3),
            "energyDrain": ki_drain,
            "staminaDrain": 0.0,
            "healthDrain": 0.0,
            "staminaDrainMultiplier": 1.0,
            "formStackable": True,
            "stackDrainMultiplier": 2.0,
            "maxMastery": 100.0,
            "masteryPerHitDealt": 0.04,
            "masteryPerHitReceived": 0.04,
            "passiveMasteryEveryFiveSeconds": 0.006,
            "maxCostMultiplier": 0.75,
            "maxStatsMultiplier": 1.5,
            "instantTransformOnMastery": 40.0,
            "formRequisite": f"{t_stem}.{prev_form_id}" if (chain_reqs and prev_form_id) else "",
            "formRequisiteType": "all",
        }

        entry = _build_form_entry(
            form_id=fid,
            display_name=disp_name,
            group_key=t_stem,
            form_type=t_stem,
            level=start_skill_level + i,
            tp_num=tp_num,
            buy_from_master=buy_from_master,
            fprops=fprops,
            is_universal=is_univ,
        )
        entry["origem_custom"] = True
        entry["_force_full_sync"] = True
        forms_list.append(entry)
        created.append(entry)
        prev_form_id = fid

    _recalculate_catalog_totals(new_cat)
    return new_cat, created


# ==================== EXISTING RACE CONFIG EDITOR (character.json + stats.json) ====================


def update_race_config(
    catalog: dict[str, Any], payload: dict[str, Any]
) -> dict[str, Any]:
    """Immutably update an existing race's character.json defaults (including aura3DStyle)
    and/or stats.json base stats, scalings, regen, and TP multipliers."""
    new_cat = copy.deepcopy(catalog)
    r_key = str(payload.get("race_id") or payload.get("id") or "").strip().lower()
    race_obj = (new_cat.get("racas") or {}).get(r_key)
    if not race_obj:
        raise KeyError(f"Race not found: '{r_key}'.")

    char_in = payload.get("character") if isinstance(payload.get("character"), dict) else None
    if char_in is not None:
        defs = copy.deepcopy(race_obj.get("defaults") or {})
        use_vanilla = bool(char_in.get("use_vanilla_skin", defs.get("use_vanilla_skin", False)))
        defs["use_vanilla_skin"] = use_vanilla
        if "custom_model" in char_in:
            defs["custom_model"] = "" if use_vanilla else str(char_in.get("custom_model") or "").strip()
        elif use_vanilla:
            defs["custom_model"] = ""
        if "has_gender" in char_in:
            defs["has_gender"] = bool(char_in["has_gender"])
        if "has_tail" in char_in or "has_saiyan_tail" in char_in:
            ht = bool(char_in.get("has_tail", char_in.get("has_saiyan_tail", False)))
            defs["has_tail"] = ht
            defs["has_saiyan_tail"] = ht
        if "is_layered" in char_in:
            defs["is_layered"] = bool(char_in["is_layered"])
        if "racial_skill" in char_in:
            defs["racial_skill"] = str(char_in["racial_skill"] or "").strip()
            defs["_racial_skill_dirty"] = True
        if "aura_type" in char_in:
            defs["aura_type"] = str(char_in["aura_type"] or "kakarot").strip() or "kakarot"
        if "aura_type_3d" in char_in:
            defs["aura_type_3d"] = str(char_in["aura_type_3d"] or "userPreference").strip() or "userPreference"
        if "head_bones" in char_in:
            raw_hb = char_in["head_bones"]
            if isinstance(raw_hb, str):
                defs["head_bones"] = [b.strip() for b in raw_hb.split(",") if b.strip()]
            elif isinstance(raw_hb, list):
                defs["head_bones"] = [str(b).strip() for b in raw_hb if str(b).strip()]
        if "default_model_scaling" in char_in:
            raw_ms = char_in["default_model_scaling"]
            if isinstance(raw_ms, (list, tuple)) and len(raw_ms) >= 3:
                defs["default_model_scaling"] = [
                    round(max(0.25, min(5.0, parse_locale_float(raw_ms[i], 0.9375))), 4) for i in range(3)
                ]
        for k_norm, k_alt in (
            ("body_type", "default_body_type"),
            ("hair_type", "default_hair_type"),
            ("eyes_type", "default_eyes_type"),
            ("nose_type", "default_nose_type"),
            ("mouth_type", "default_mouth_type"),
            ("tattoo_type", "default_tattoo_type"),
        ):
            if k_norm in char_in or k_alt in char_in:
                iv = max(0, int(char_in.get(k_norm, char_in.get(k_alt, 0)) or 0))
                defs[k_norm] = iv
                defs[k_alt] = iv
        for k_norm, k_alt in (
            ("cor_pele", "default_body_color"),
            ("cor_pele_2", "default_body_color_2"),
            ("cor_pele_3", "default_body_color_3"),
            ("hair_color", "default_hair_color"),
            ("cor_olho_1", "default_eye_1_color"),
            ("cor_olho_2", "default_eye_2_color"),
            ("cor_aura", "default_aura_color"),
        ):
            if k_norm in char_in or k_alt in char_in:
                cv = normalize_hex_color(char_in.get(k_norm, char_in.get(k_alt, "")))
                defs[k_norm] = cv
                defs[k_alt] = cv
        if isinstance(char_in.get("aura_3d_style"), dict):
            cur_a3d = copy.deepcopy(defs.get("aura_3d_style") if isinstance(defs.get("aura_3d_style"), dict) else {})
            for ak, av in char_in["aura_3d_style"].items():
                if ak == "size" and isinstance(av, (list, tuple)) and len(av) >= 3:
                    cur_a3d["size"] = [round(max(0.1, min(10.0, parse_locale_float(av[i], 1.0))), 3) for i in range(3)]
                elif ak in ("coreColor", "rimColor", "noiseColor", "secondBorderColor"):
                    cur_a3d[ak] = normalize_hex_color(av) if str(av or "").strip() else ""
                elif ak in ("flamePeaks", "spikeDensity"):
                    cur_a3d[ak] = max(0, min(256, int(parse_locale_float(av, 0.0))))
                elif av is not None and str(av).strip() != "":
                    cur_a3d[ak] = round(parse_locale_float(av, 0.0), 4)
            defs["aura_3d_style"] = cur_a3d
        race_obj["defaults"] = defs
        race_obj["_character_dirty"] = True

    stats_in = payload.get("stats") if isinstance(payload.get("stats"), dict) else None
    if stats_in is not None:
        cur_stats = copy.deepcopy(race_obj.get("stats") if isinstance(race_obj.get("stats"), dict) else {})
        if not isinstance(cur_stats.get("classes"), dict):
            cur_stats = {"configVersion": cur_stats.get("configVersion", "2.2.1"), "classes": {"race": cur_stats if cur_stats else {}}}
        cls_key = str(stats_in.get("class_key") or next(iter(cur_stats["classes"].keys()), "race")).strip() or "race"
        cls_doc = copy.deepcopy(cur_stats["classes"].get(cls_key) if isinstance(cur_stats["classes"].get(cls_key), dict) else {})

        if isinstance(stats_in.get("baseStats"), dict):
            bs = dict(cls_doc.get("baseStats") or {})
            for sk in ("STR", "SKP", "RES", "VIT", "PWR", "ENE"):
                if sk in stats_in["baseStats"] and stats_in["baseStats"][sk] is not None:
                    bs[sk] = max(1, min(100000, int(stats_in["baseStats"][sk])))
            cls_doc["baseStats"] = bs

        if isinstance(stats_in.get("statScaling"), dict):
            sc = dict(cls_doc.get("statScaling") or {})
            for sk in (
                "STR_scaling", "SKP_scaling", "STM_scaling",
                "DEF_scaling", "DEF_scaling_max",
                "VIT_scaling", "VIT_scaling_max",
                "PWR_scaling", "ENE_scaling",
            ):
                if sk in stats_in["statScaling"] and stats_in["statScaling"][sk] is not None:
                    sc[sk] = round(max(0.0, min(100.0, parse_locale_float(stats_in["statScaling"][sk], 0.0))), 4)
            cls_doc["statScaling"] = sc

        for rk in (
            "baseHp5", "hp5VitScaling",
            "baseEp5", "ep5EneScaling",
            "baseSp5", "sp5StmScaling",
            "tpCostMultiplier", "tpGainMultiplier",
        ):
            if rk in stats_in and stats_in[rk] is not None and str(stats_in[rk]).strip() != "":
                cls_doc[rk] = round(max(0.0, min(1000.0, parse_locale_float(stats_in[rk], 0.0))), 4)

        cur_stats["classes"][cls_key] = cls_doc
        race_obj["stats"] = cur_stats
        race_obj["_stats_dirty"] = True

    return new_cat


__all__ = [
    "CUSTOM_FORM_NAMES",
    "DEFAULT_DESKTOP_DIR",
    "DEFAULT_DESKTOP_JSON",
    "DEFAULT_DMZ_CONFIG_DIR",
    "DEFAULT_INSTANCE_DIR",
    "DEFAULT_INSTANCE_JSON",
    "FORM_DATA_REQUIRED_DEFAULTS",
    "FORM_VALIDATOR_RANGES",
    "MAIN_TIER_MULTIPLIER_KEYS",
    "PRICELESS_LABEL",
    "RACE_FRIENDLY_NAMES",
    "RACE_FRIENDLY_NAMES_BILINGUAL",
    "FORBIDDEN_PROTOTYPE_KEYS",
    "MAX_IMPORT_FORMS",
    "MAX_IMPORT_RACES",
    "MAX_SHARE_CODE_DECOMPRESSED_BYTES",
    "MAX_SHARE_CODE_JSON_DEPTH",
    "MAX_SHARE_CODE_RAW_CHARS",
    "SHARE_CODE_PREFIX",
    "SecurityPathError",
    "WINDOWS_RESERVED_DEVICE_NAMES",
    "_check_forbidden_identifier",
    "_reject_non_finite_json_constant",
    "_sanitize_imported_race_stats",
    "_sanitize_race_id",
    "_sanitize_tree_filename",
    "_validate_json_structure",
    "add_form",
    "allocate_all_from_staging",
    "allocate_from_staging",
    "apply_batch_balance",
    "apply_batch_scale",
    "apply_form_update",
    "auto_scale_tree",
    "build_export_mods_metadata",
    "clamp_validator_field",
    "compute_drain_rates_and_autonomy",
    "compute_main_attributes_sum",
    "compute_state_diff",
    "compute_stats_and_bars",
    "create_race",
    "decode_share_code",
    "default_allowed_roots",
    "DMZ_PASSIVES_PLUS_SKILLS",
    "DMZ_REVAMP_SKILLS",
    "DMZ_ULTRA_KNOWN_RACES",
    "DMZ_ULTRA_KNOWN_UNIVERSAL",
    "VANILLA_DMZ_CORE_FORMS",
    "VANILLA_DMZ_CORE_RACES",
    "VANILLA_DMZ_CORE_UNIVERSAL",
    "delete_form",
    "detect_addon_origin",
    "detect_addons_from_catalog",
    "detect_environment_paths",
    "duplicate_form",
    "encode_share_code",
    "export_selective_package",
    "format_bp_string",
    "format_tp_display",
    "generate_form_line",
    "import_to_staging",
    "is_share_code",
    "move_form",
    "normalize_hex_color",
    "organize_catalog_by_tier",
    "parse_locale_float",
    "parse_tp_numeric",
    "remove_batch_from_staging",
    "remove_from_staging",
    "reorder_forms",
    "reorder_groups",
    "resolve_race_friendly_name",
    "update_race_config",
    "update_race_racial_skill",
    "validate_allowed_path",
    "validate_form_key",
    "validate_integrity",
]
