"""Saga/quest preset extraction and modpack folder resolution for DMZ Editor."""

from __future__ import annotations

import json
import os
import re
import sys
from typing import Any
import zipfile

SAGA_FRIENDLY_NAMES_EN: dict[str, str] = {
    "classic_saga": "Dragon Ball Classic",
    "dball_saga": "Dragon Ball (Pilaf / Red Ribbon)",
    "saiyan_saga": "Saiyan Saga",
    "frieza_saga": "Frieza Saga (Namek)",
    "android_saga": "Android & Cell Saga",
    "future_saga": "Future Trunks Saga",
    "movies_saga": "Movies Saga (Broly, Cooler, Janemba...)",
    "buu_saga": "Majin Buu Saga",
    "daima_saga": "Dragon Ball Daima Saga",
    "beerus_saga": "Battle of Gods Saga (Beerus)",
    "rof_saga": "Resurrection 'F' Saga",
    "u7vsu6_saga": "Universe 6 vs 7 Tournament Saga",
    "black_saga": "Goku Black & Zamasu Saga",
    "top_saga": "Tournament of Power Saga",
    "broly_saga": "DBS: Broly Saga",
    "moro_saga": "Moro Saga",
    "granolah_saga": "Granolah Saga",
    "gt_saga": "Dragon Ball GT Saga",
    "shadow_saga": "Shadow Dragons Saga",
    "godfall_saga": "Godfall Saga",
    "prestige_saga": "Prestige Saga",
    "bloodline_angel_saga": "Bloodline: Angel",
    "bloodline_makaijin_saga": "Bloodline: Makaijin (Demon Realm)",
    "bloodline_seiunjin_saga": "Bloodline: Seiunjin",
    "bloodline_sekhari_saga": "Bloodline: Sekhari",
    "bloodline_soulreaper_saga": "Bloodline: Soul Reaper",
    "bloodline_taimujin_saga": "Bloodline: Taimujin (Hit)",
    "bleach_awakening": "Bleach: Awakening",
    "bleach_lost_agent": "Bleach: Lost Agent",
    "bl_arc_substitute": "Bleach: Substitute Soul Reaper",
    "bl_arc_soul_society": "Bleach: Soul Society",
    "bl_arc_arrancar": "Bleach: Arrancar",
    "bl_arc_hueco_mundo": "Bleach: Hueco Mundo",
    "bl_arc_fake_karakura": "Bleach: Fake Karakura Town",
    "bl_arc_pendulum": "Bleach: Turn Back The Pendulum",
    "bl_arc_lost_agent": "Bleach: Lost Agent (Fullbringer)",
    "bl_arc_tybw_1": "Bleach: Thousand-Year Blood War (Part 1)",
    "bl_arc_tybw_2": "Bleach: Thousand-Year Blood War (Part 2)",
    "bl_arc_tybw_3": "Bleach: Thousand-Year Blood War (Part 3)",
    "bl_arc_tybw_4": "Bleach: Thousand-Year Blood War (Part 4)",
    "android21_saga": "Android 21 Saga",
    "bardock_saga": "Bardock Saga",
    "classic_films_saga": "Classic Movies Saga",
    "gt_black_star_saga": "DBGT: Black Star Dragon Balls Saga",
    "heroes_saga": "Super Dragon Ball Heroes Saga",
    "plan_saiyans_saga": "Plan to Eradicate the Saiyans Saga",
    "super_hero_saga": "DBS: Super Hero Saga",
    "time_patrol_saga": "Time Patrol Saga (Xenoverse)",
    "soul_reaper_trials": "Soul Reaper Trials",
    "fullbring_trials": "Fullbring Trials",
    "visored_trials": "Visored Trials",
}

SAGA_FRIENDLY_NAMES_PT: dict[str, str] = {
    "classic_saga": "Dragon Ball Clássico",
    "dball_saga": "Dragon Ball (Pilaf / Red Ribbon)",
    "saiyan_saga": "Saga Saiyajin",
    "frieza_saga": "Saga Freeza (Namekusei)",
    "android_saga": "Saga Androides & Cell",
    "future_saga": "Saga Trunks do Futuro",
    "movies_saga": "Saga Filmes (Broly, Cooler, Janemba...)",
    "buu_saga": "Saga Majin Buu",
    "daima_saga": "Saga Dragon Ball Daima",
    "beerus_saga": "Saga Batalha dos Deuses (Beerus)",
    "rof_saga": "Saga Renascimento de Freeza",
    "u7vsu6_saga": "Saga Torneio Universo 6 vs 7",
    "black_saga": "Saga Goku Black & Zamasu",
    "top_saga": "Saga Torneio do Poder",
    "broly_saga": "Saga DBS: Broly",
    "moro_saga": "Saga Moro",
    "granolah_saga": "Saga Granolah",
    "gt_saga": "Saga Dragon Ball GT",
    "shadow_saga": "Saga Dragões Malignos (Shadow Dragons)",
    "godfall_saga": "Saga Queda dos Deuses (Godfall)",
    "prestige_saga": "Saga Prestígio",
    "bloodline_angel_saga": "Linhagem: Anjo (Angel)",
    "bloodline_makaijin_saga": "Linhagem: Makaijin (Reino Demoníaco)",
    "bloodline_seiunjin_saga": "Linhagem: Seiunjin",
    "bloodline_sekhari_saga": "Linhagem: Sekhari",
    "bloodline_soulreaper_saga": "Linhagem: Shinigami (Soul Reaper)",
    "bloodline_taimujin_saga": "Linhagem: Taimujin (Hit)",
    "bleach_awakening": "Bleach: Despertar",
    "bleach_lost_agent": "Bleach: Agente Perdido",
    "bl_arc_substitute": "Bleach: Substituto Shinigami",
    "bl_arc_soul_society": "Bleach: Soul Society",
    "bl_arc_arrancar": "Bleach: Arrancar",
    "bl_arc_hueco_mundo": "Bleach: Hueco Mundo",
    "bl_arc_fake_karakura": "Bleach: Falsa Karakura",
    "bl_arc_pendulum": "Bleach: Pêndulo (Turn Back The Pendulum)",
    "bl_arc_lost_agent": "Bleach: Agente Perdido (Fullbringer)",
    "bl_arc_tybw_1": "Bleach: Guerra Sangrenta dos Mil Anos (Parte 1)",
    "bl_arc_tybw_2": "Bleach: Guerra Sangrenta dos Mil Anos (Parte 2)",
    "bl_arc_tybw_3": "Bleach: Guerra Sangrenta dos Mil Anos (Parte 3)",
    "bl_arc_tybw_4": "Bleach: Guerra Sangrenta dos Mil Anos (Parte 4)",
    "android21_saga": "Saga Androide 21",
    "bardock_saga": "Saga Bardock",
    "classic_films_saga": "Saga Filmes Clássicos",
    "gt_black_star_saga": "Saga DBGT: Esferas Estrela Negra",
    "heroes_saga": "Saga Super Dragon Ball Heroes",
    "plan_saiyans_saga": "Saga Plano de Erradicação dos Saiyajins",
    "super_hero_saga": "Saga DBS: Super Hero",
    "time_patrol_saga": "Saga Patrulha do Tempo (Xenoverse)",
    "soul_reaper_trials": "Provas Shinigami (Soul Reaper Trials)",
    "fullbring_trials": "Provas Fullbringer (Fullbring Trials)",
    "visored_trials": "Provas Visored (Visored Trials)",
}

SAGA_FRIENDLY_NAMES: dict[str, str] = SAGA_FRIENDLY_NAMES_EN

SAGA_ORDER: tuple[str, ...] = tuple(SAGA_FRIENDLY_NAMES_EN.keys())

FALLBACK_SAGA_QUESTS: dict[str, list[tuple[int, str]]] = {
    "classic_saga": [(46, "King Piccolo / Classic Tournament")],
    "saiyan_saga": [(1, "Defeat Raditz"), (5, "Face Vegeta"), (12, "End of Saiyan Saga")],
    "frieza_saga": [
        (5, "Ginyu Force"),
        (10, "Showdown with Frieza"),
        (13, "Final Form Frieza / SSJ Awakening"),
    ],
    "android_saga": [
        (5, "Arrival of the Androids"),
        (10, "Imperfect / Semi-Perfect Cell"),
        (13, "Cell Games"),
        (15, "Defeat Super Perfect Cell"),
    ],
    "buu_saga": [
        (1, "World Martial Arts Tournament"),
        (4, "Majin Buu Awakening"),
        (35, "Defeat Kid Buu"),
    ],
    "shadow_saga": [
        (2, "Early Shadow Dragons"),
        (4, "Nuova / Eis Shenron"),
        (6, "Omega Shenron"),
    ],
    "bloodline_angel_saga": [(1, "Act 1"), (2, "Act 2"), (3, "Act 3")],
    "bloodline_makaijin_saga": [(1, "Act 1"), (2, "Act 2"), (3, "Act 3")],
    "bloodline_seiunjin_saga": [(1, "Act 1"), (2, "Act 2"), (3, "Act 3")],
    "bloodline_sekhari_saga": [(1, "Act 1"), (2, "Act 2"), (3, "Act 3")],
    "bloodline_soulreaper_saga": [(1, "The Inner Hollow")],
    "bloodline_taimujin_saga": [(1, "Act 1"), (2, "Act 2"), (3, "Act 3")],
    "soul_reaper_trials": [(5, "Trial 5"), (8, "Trial 8"), (9, "Trial 9"), (10, "Trial 10")],
    "fullbring_trials": [(3, "Trial 3"), (4, "Trial 4"), (5, "Trial 5")],
    "visored_trials": [(2, "Trial 2"), (3, "Trial 3"), (4, "Trial 4"), (5, "Trial 5")],
}

VANILLA_POPULAR_ITEMS: tuple[tuple[str, str], ...] = (
    ("minecraft:diamond", "Diamond"),
    ("minecraft:emerald", "Emerald"),
    ("minecraft:gold_ingot", "Gold Ingot"),
    ("minecraft:iron_ingot", "Iron Ingot"),
    ("minecraft:netherite_ingot", "Netherite Ingot"),
    ("minecraft:nether_star", "Nether Star"),
    ("minecraft:golden_apple", "Golden Apple"),
    ("minecraft:enchanted_golden_apple", "Enchanted Golden Apple"),
    ("minecraft:totem_of_undying", "Totem of Undying"),
    ("minecraft:ender_pearl", "Ender Pearl"),
    ("minecraft:ender_eye", "Eye of Ender"),
    ("minecraft:blaze_powder", "Blaze Powder"),
    ("minecraft:blaze_rod", "Blaze Rod"),
    ("minecraft:ghast_tear", "Ghast Tear"),
    ("minecraft:dragon_breath", "Dragon's Breath"),
    ("minecraft:amethyst_shard", "Amethyst Shard"),
    ("minecraft:echo_shard", "Echo Shard"),
    ("minecraft:redstone", "Redstone Dust"),
    ("minecraft:glowstone_dust", "Glowstone Dust"),
    ("minecraft:lapis_lazuli", "Lapis Lazuli"),
    ("minecraft:quartz", "Nether Quartz"),
    ("minecraft:obsidian", "Obsidian"),
    ("minecraft:crying_obsidian", "Crying Obsidian"),
    ("minecraft:experience_bottle", "Bottle o' Enchanting"),
    ("minecraft:heart_of_the_sea", "Heart of the Sea"),
    ("minecraft:prismarine_crystal", "Prismarine Crystals"),
    ("#forge:gems/diamond", "Tag: Any Diamond (#forge:gems/diamond)"),
    ("#forge:gems/emerald", "Tag: Any Emerald (#forge:gems/emerald)"),
    ("#forge:ingots/gold", "Tag: Any Gold Ingot (#forge:ingots/gold)"),
    ("#forge:ingots/iron", "Tag: Any Iron Ingot (#forge:ingots/iron)"),
)


def _is_valid_dmz_dir(path: str) -> bool:
    if not os.path.isdir(path):
        return False
    return (
        os.path.isdir(os.path.join(path, "races"))
        or os.path.isdir(os.path.join(path, "forms"))
        or os.path.isfile(os.path.join(path, "skills.json"))
    )


def resolve_modpack_config_dir(raw_path: str) -> str:
    """Resolve user-chosen instance/config/dragonminez path into config/dragonminez."""
    if not raw_path or not isinstance(raw_path, str) or not raw_path.strip():
        raise ValueError("Please provide a valid folder path.")

    expanded = os.path.realpath(os.path.expanduser(raw_path.strip().strip('"')))
    candidates = (
        expanded,
        os.path.join(expanded, "dragonminez"),
        os.path.join(expanded, "config", "dragonminez"),
        os.path.join(expanded, ".minecraft", "config", "dragonminez"),
    )
    for cand in candidates:
        if _is_valid_dmz_dir(cand):
            return os.path.realpath(cand)

    raise ValueError(
        "Invalid folder: could not find 'config/dragonminez' "
        "(with 'races'/'forms' subfolders or 'skills.json')."
    )


def _humanize_quest_filename(filename: str) -> str:
    stem = os.path.splitext(os.path.basename(filename))[0]
    cleaned = re.sub(r"^\d+[_-]?", "", stem)
    return cleaned.replace("_", " ").replace("-", " ").strip().title() or stem


def _collect_used_sagas(catalog: dict[str, Any] | None) -> set[str]:
    used: set[str] = set()
    if not catalog:
        return used
    for r_obj in catalog.get("racas", {}).values():
        for t_obj in r_obj.get("arvores_de_transformacao", {}).values():
            for f in t_obj.get("formas", []):
                saga = (f.get("requisitos") or {}).get("saga")
                if saga:
                    used.add(str(saga).strip())
    for g_obj in catalog.get("formas_universais_e_stack", {}).values():
        for f in g_obj.get("formas", []):
            saga = (f.get("requisitos") or {}).get("saga")
            if saga:
                used.add(str(saga).strip())
    return used


def _scan_jar_sagas(
    mods_dir: str,
    translations: dict[str, str],
    quests_by_saga: dict[str, dict[int, str]],
) -> None:
    try:
        jar_names = sorted(
            fn
            for fn in os.listdir(mods_dir)
            if fn.lower().endswith(".jar")
            and any(tok in fn.lower() for tok in ("dragonminez", "dmzultra", "dmzrevamp", "dmzsparking"))
        )
    except OSError:
        jar_names = []
    folder_to_saga: dict[str, str] = {
        "saga_u6": "u7vsu6_saga",
        "saga_soul_reaper": "soul_reaper_trials",
        "saga_fullbring": "fullbring_trials",
        "saga_visored": "visored_trials",
    }

    for jar_name in jar_names:
        jar_path = os.path.join(mods_dir, jar_name)
        if not os.path.isfile(jar_path):
            continue
        try:
            with zipfile.ZipFile(jar_path, "r") as zf:
                names = zf.namelist()
                # Pass 1: map questFolder -> sagaId + allies/talk sagas (dmzultra 0.6.2+)
                for member in names:
                    if "/sagas/" in member and member.endswith(".json") and "/geo/" not in member:
                        if "/talk/sagas/" in member:
                            parts = member.split("/")
                            if len(parts) >= 5:
                                sid_talk = parts[4].strip()
                                if sid_talk:
                                    quests_by_saga.setdefault(sid_talk, {}).setdefault(1, "Saga Start")
                            continue
                        try:
                            sdoc = json.loads(zf.read(member))
                        except (OSError, json.JSONDecodeError):
                            continue
                        sid = str(sdoc.get("id") or "").strip()
                        qfolder = str(sdoc.get("questFolder") or "").strip()
                        if sid and qfolder:
                            folder_to_saga[qfolder] = sid
                    elif member.startswith("data/dmzultra/allies/") and member.endswith(".json"):
                        sid_ally = os.path.splitext(os.path.basename(member))[0].strip()
                        if sid_ally:
                            quests_by_saga.setdefault(sid_ally, {}).setdefault(1, "Mission 1")

                # Pass 2: read quest JSONs inside saga_* folders
                for member in names:
                    if "/quests/saga_" not in member or not member.endswith(".json"):
                        continue
                    parts = member.split("/")
                    qfolder = next((p for p in parts if p.startswith("saga_")), "")
                    if not qfolder:
                        continue
                    saga_id = folder_to_saga.get(qfolder, f"{qfolder[5:]}_saga")
                    try:
                        qdoc = json.loads(zf.read(member))
                    except (OSError, json.JSONDecodeError):
                        continue
                    qid = qdoc.get("id")
                    if isinstance(qid, str) and qid.strip().isdigit():
                        qid = int(qid.strip())
                    if not isinstance(qid, int):
                        continue
                    raw_title = str(qdoc.get("title") or qdoc.get("name") or "").strip()
                    translated = translations.get(raw_title, "")
                    if translated:
                        clean_title = re.sub(r"§[0-9a-fk-or]", "", translated).strip()
                    elif raw_title and "." not in raw_title:
                        clean_title = raw_title
                    else:
                        clean_title = _humanize_quest_filename(member)
                    quests_by_saga.setdefault(saga_id, {})[qid] = clean_title
        except (OSError, zipfile.BadZipFile):
            continue


VANILLA_DMZ_CORE_SAGAS: frozenset[str] = frozenset({
    "classic_saga",
    "saiyan_saga",
    "frieza_saga",
    "android_saga",
    "future_saga",
    "movies_saga",
    "buu_saga",
    "daima_saga",
    "gt_saga",
})


def extract_modpack_sagas(
    instance_dir: str | None,
    translations: dict[str, str],
    catalog: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Build structured list of sagas and quest milestones for GUI dropdowns."""
    mods_dir = os.path.join(instance_dir, "mods") if instance_dir else ""
    has_live_mods = bool(mods_dir and os.path.isdir(mods_dir))
    has_ultra_jar = False
    if has_live_mods:
        try:
            jar_lows = [fn.lower() for fn in os.listdir(mods_dir) if fn.lower().endswith(".jar")]
            has_ultra_jar = any("dmzultra" in fn for fn in jar_lows)
        except OSError:
            has_ultra_jar = False

    include_ultra_sagas = (not has_live_mods) or has_ultra_jar

    quests_by_saga: dict[str, dict[int, str]] = {
        sid: {num: title for num, title in items}
        for sid, items in FALLBACK_SAGA_QUESTS.items()
        if include_ultra_sagas or sid in VANILLA_DMZ_CORE_SAGAS
    }

    if has_live_mods:
        _scan_jar_sagas(mods_dir, translations, quests_by_saga)

    # Também carrega sagas embutidas extraídas dos JARs (sagas_catalog.json)
    base_res_dir = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    bundled_sagas_path = os.path.join(
        base_res_dir,
        "assets",
        "dmz_bundled_cache",
        "sagas_catalog.json",
    )
    if os.path.isfile(bundled_sagas_path):
        try:
            with open(bundled_sagas_path, "r", encoding="utf-8") as fh:
                bundled_list = json.load(fh)
            if isinstance(bundled_list, list):
                for item in bundled_list:
                    if not isinstance(item, dict):
                        continue
                    sid_raw = str(item.get("id") or "").strip()
                    if not sid_raw:
                        continue
                    sid_base = sid_raw.split(":", 1)[0]
                    if not include_ultra_sagas and sid_base not in VANILLA_DMZ_CORE_SAGAS:
                        continue
                    bundled_quests = item.get("quests")
                    if isinstance(bundled_quests, list) and bundled_quests:
                        qbucket = quests_by_saga.setdefault(sid_raw, {})
                        for bq in bundled_quests:
                            if not isinstance(bq, dict):
                                continue
                            bnum = bq.get("numero")
                            if isinstance(bnum, str) and bnum.isdigit():
                                bnum = int(bnum)
                            if isinstance(bnum, int):
                                btitle = str(bq.get("titulo") or f"Mission {bnum}").strip()
                                qbucket.setdefault(bnum, btitle)
                    elif ":" in sid_raw:
                        s_base, qpart = sid_raw.split(":", 1)
                        if qpart.isdigit():
                            lbl = str(item.get("label") or f"Mission {qpart}").strip()
                            quests_by_saga.setdefault(s_base, {}).setdefault(int(qpart), lbl)
                    else:
                        quests_by_saga.setdefault(sid_raw, {}).setdefault(1, "Mission 1")
        except (OSError, json.JSONDecodeError):
            pass

    used_values = _collect_used_sagas(catalog)
    custom_bare_sagas: list[str] = []

    for used in sorted(used_values):
        if ":" in used:
            sid, qpart = used.split(":", 1)
            if qpart.isdigit():
                qnum = int(qpart)
                quests_by_saga.setdefault(sid, {}).setdefault(
                    qnum, f"Mission {qnum}"
                )
            else:
                custom_bare_sagas.append(used)
        else:
            custom_bare_sagas.append(used)

    order_index = {sid: idx for idx, sid in enumerate(SAGA_ORDER)}
    sorted_saga_ids = sorted(
        quests_by_saga.keys(),
        key=lambda s: (order_index.get(s, 999), s),
    )

    result: list[dict[str, Any]] = []
    for sid in sorted_saga_ids:
        qmap = quests_by_saga[sid]
        quests_list = [
            {
                "valor": f"{sid}:{qnum}",
                "numero": qnum,
                "titulo": qmap[qnum],
                "usado": f"{sid}:{qnum}" in used_values,
            }
            for qnum in sorted(qmap.keys())
        ]
        if quests_list:
            fallback_name = sid.replace("_", " ").title()
            name_en = SAGA_FRIENDLY_NAMES_EN.get(sid, fallback_name)
            name_pt = SAGA_FRIENDLY_NAMES_PT.get(sid, name_en)
            result.append(
                {
                    "id": sid,
                    "nome": name_en,
                    "nome_en": name_en,
                    "nome_pt": name_pt,
                    "addon_source": "dragonminez" if sid in VANILLA_DMZ_CORE_SAGAS else "dmzultra",
                    "quests": quests_list,
                }
            )

    for bare in custom_bare_sagas:
        name_en = SAGA_FRIENDLY_NAMES_EN.get(bare, f"Custom: {bare}")
        name_pt = SAGA_FRIENDLY_NAMES_PT.get(bare, f"Personalizada: {bare}")
        result.append(
            {
                "id": bare,
                "nome": name_en,
                "nome_en": name_en,
                "nome_pt": name_pt,
                "addon_source": "dragonminez" if bare in VANILLA_DMZ_CORE_SAGAS else "dmzultra",
                "quests": [
                    {
                        "valor": bare,
                        "numero": 0,
                        "titulo": bare,
                        "usado": True,
                    }
                ],
            }
        )

    return result


def scan_items_from_mods_dir(mods_dir: str) -> dict[str, dict[str, str]]:
    """Scan mod JARs in a mods directory for registered Minecraft/DMZ item IDs."""
    items: dict[str, dict[str, str]] = {}
    if not mods_dir or not os.path.isdir(mods_dir):
        return items
    try:
        jar_names = sorted(fn for fn in os.listdir(mods_dir) if fn.lower().endswith(".jar"))
    except OSError:
        return items
    for jar_name in jar_names:
        jar_path = os.path.join(mods_dir, jar_name)
        if not os.path.isfile(jar_path):
            continue
        try:
            with zipfile.ZipFile(jar_path, "r") as zf:
                names = zf.namelist()
                lang_map: dict[str, str] = {}
                for member in names:
                    if member.startswith("assets/") and member.endswith("/lang/en_us.json"):
                        try:
                            raw_lang = json.loads(zf.read(member).decode("utf-8", errors="replace"))
                            if isinstance(raw_lang, dict):
                                for k, v in raw_lang.items():
                                    if isinstance(v, str):
                                        lang_map[k] = v
                        except (OSError, json.JSONDecodeError):
                            pass
                for member in names:
                    if not (member.startswith("assets/") and "/models/item/" in member and member.endswith(".json")):
                        continue
                    parts = member.split("/")
                    if len(parts) != 5 or parts[2] != "models" or parts[3] != "item":
                        continue
                    ns = parts[1].strip()
                    item_slug = parts[4][:-5].strip()
                    if not ns or not item_slug or ns == "minecraft":
                        continue
                    full_id = f"{ns}:{item_slug}"
                    raw_label = (
                        lang_map.get(f"item.{ns}.{item_slug}")
                        or lang_map.get(f"block.{ns}.{item_slug}")
                        or item_slug.replace("_", " ").title()
                    )
                    clean_label = re.sub(r"§[0-9a-fk-or]", "", str(raw_label)).strip() or full_id
                    items[full_id] = {"id": full_id, "name": clean_label, "mod": ns}
        except (OSError, zipfile.BadZipFile):
            continue
    return items


def extract_dmz_items_catalog(instance_dir: str | None = None) -> list[dict[str, str]]:
    """Build searchable catalog of items strictly filtered to installed mods when a modpack is connected.

    - If `instance_dir` has a `mods/` folder: ONLY scans enabled `.jar` files actually installed in that
      modpack (+ Vanilla Minecraft staples & Forge tags). Uninstalled bundled mods (e.g. DMZ Ultra or
      DMZ Revamp when absent) are never shown.
    - If offline / JSON-only (no `mods/` directory): falls back to the bundled DMZ reference items + Vanilla.
    """
    items_map: dict[str, dict[str, str]] = {}

    # 1. Curated vanilla Minecraft items & Forge tags (always available in Minecraft 1.20.1 Forge)
    for vid, vname in VANILLA_POPULAR_ITEMS:
        mod_ns = "tag" if vid.startswith("#") else "minecraft"
        items_map[vid] = {"id": vid, "name": vname, "mod": mod_ns}

    # 2. Live modpack mods/*.jar scan (strict mode when modpack is connected)
    mods_dir = os.path.join(instance_dir, "mods") if instance_dir else ""
    has_live_mods = bool(mods_dir and os.path.isdir(mods_dir))
    if has_live_mods:
        live_items = scan_items_from_mods_dir(mods_dir)
        items_map.update(live_items)
    else:
        # Offline / JSON-only mode: use bundled DMZ reference catalog
        base_res_dir = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
        bundled_items_path = os.path.join(
            base_res_dir, "assets", "dmz_bundled_cache", "items_catalog.json"
        )
        if os.path.isfile(bundled_items_path):
            try:
                with open(bundled_items_path, "r", encoding="utf-8") as fh:
                    bundled = json.load(fh)
                if isinstance(bundled, list):
                    for entry in bundled:
                        if isinstance(entry, dict) and entry.get("id"):
                            iid = str(entry["id"]).strip()
                            items_map[iid] = {
                                "id": iid,
                                "name": str(entry.get("name") or iid),
                                "mod": str(entry.get("mod") or iid.split(":")[0]),
                            }
            except (OSError, json.JSONDecodeError):
                pass

    mod_priority = {"dragonminez": 0, "dmzultra": 1, "dmzrevamp": 2, "minecraft": 3, "tag": 4}
    return sorted(
        items_map.values(),
        key=lambda x: (mod_priority.get(x["mod"], 5), x["mod"], x["name"].lower(), x["id"]),
    )


def load_editor_settings(settings_path: str) -> dict[str, str]:
    if not settings_path or not os.path.isfile(settings_path):
        return {}
    try:
        with open(settings_path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict):
            return {str(k): str(v) for k, v in data.items() if isinstance(v, str)}
    except (OSError, json.JSONDecodeError):
        return {}
    return {}


def save_editor_settings(settings_path: str, settings: dict[str, str]) -> None:
    if not settings_path:
        return
    merged = load_editor_settings(settings_path)
    for k, v in (settings or {}).items():
        if isinstance(v, str):
            merged[str(k)] = v
    os.makedirs(os.path.dirname(os.path.abspath(settings_path)), exist_ok=True)
    with open(settings_path, "w", encoding="utf-8") as fh:
        json.dump(merged, fh, indent=2, ensure_ascii=False)
