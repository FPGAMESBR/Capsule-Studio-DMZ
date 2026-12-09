"""Capsule Studio DMZ — Smart Auto-Balancing Engine (3-Layer Composable Architecture).

Data-driven balancing engine powered by `assets/balance_engine_data.json` following
`BALANCE_ENGINE_SPEC.md`:
  - Layer 1 (`roster`): vanilla | sparking | ultra | custom
  - Layer 2 (`overhaul`): standard | revamp
  - Layer 3 (`difficulty`): challenging_fair | hardcore_tactical | balanced_power_fantasy

Core guarantees:
  1. Pure & immutable: never mutates the caller's catalog in-place.
  2. Quadratic Effective Power parity using sqrt(PassiveFactor) per combat stat.
  3. Tree monotonicity enforcement (`AvgStat(Lv+1) >= AvgStat(Lv) * 1.08`).
  4. Strict `+ Revamp` scale translation (T7+ uplifted above 19.5x, MaxMastery locked to 1.0x).
  5. Autonomy tax (`0.90`) on zero/negative-drain forms while preserving intentional
     negative Ki drain (e.g., Frost Demon `metal` / `metalcore`) with `NEGATIVE_KI_DRAIN` alert.
  6. Strict preservation of all visual, shader, animation, model, scale, and non-balance fields.
"""

from __future__ import annotations

import copy
import json
import math
import os
import re
import sys
from functools import lru_cache
from typing import Any

from dmz_form_editor_core import (
    DMZ_ULTRA_KNOWN_RACES,
    VANILLA_DMZ_CORE_RACES,
    compute_power_tier,
    format_bp_string,
    format_tp_display,
    parse_locale_float,
)

COMBAT_STAT_KEYS: tuple[str, ...] = (
    "forca_str",
    "poder_ki_pwr",
    "defesa_def",
    "golpe_skp",
)


def _resolve_balance_data_path() -> str:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        candidate = os.path.join(sys._MEIPASS, "assets", "balance_engine_data.json")
        if os.path.isfile(candidate):
            return candidate
    base_dir = os.path.dirname(os.path.realpath(__file__))
    return os.path.join(base_dir, "assets", "balance_engine_data.json")


@lru_cache(maxsize=1)
def load_balance_engine_data() -> dict[str, Any]:
    """Load the static data-driven balance configuration from `assets/balance_engine_data.json`."""
    path = _resolve_balance_data_path()
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def read_ultra_zero_hp_drain_flag(dmz_config_dir: str | None) -> bool:
    """Read-only check for `zeroDmzHealthDrain = true` in `config/dmzultra-common.toml`."""
    if not dmz_config_dir:
        return False
    cfg_root = os.path.dirname(os.path.realpath(dmz_config_dir))
    toml_path = os.path.join(cfg_root, "dmzultra-common.toml")
    if not os.path.isfile(toml_path):
        return False
    try:
        with open(toml_path, "r", encoding="utf-8", errors="ignore") as fh:
            for raw_line in fh:
                line = raw_line.split("#", 1)[0].strip()
                if not line:
                    continue
                m = re.match(r"^zeroDmzHealthDrain\s*=\s*(true|false)\b", line, re.IGNORECASE)
                if m:
                    return m.group(1).lower() == "true"
    except OSError:
        return False
    return False


def read_revamp_form_mitigation(dmz_config_dir: str | None) -> dict[str, Any] | None:
    """Read-only parser for `config/dmzrevamp/formMitigation.json`.
    Returns None cleanly when no modpack folder is connected or file is absent."""
    if not dmz_config_dir:
        return None
    cfg_root = os.path.dirname(os.path.realpath(dmz_config_dir))
    mit_path = os.path.join(cfg_root, "dmzrevamp", "formMitigation.json")
    if not os.path.isfile(mit_path):
        return None
    try:
        with open(mit_path, "r", encoding="utf-8") as fh:
            raw = json.load(fh)
        fr = raw.get("formReduction") if isinstance(raw, dict) else None
        if not isinstance(fr, dict):
            return None
        return {
            "enabled": bool(fr.get("enabled", True)),
            "formReductionCap": float(fr.get("FormReductionCap", fr.get("formReductionCap", 0.7))),
            "formDivisorMulti": float(fr.get("formDivisorMulti", 0.05)),
            "masteryInfluence": bool(fr.get("masteryInfluence", True)),
            "zeroMasteryMulti": float(fr.get("zeroMasteryMulti", 0.5)),
            "currentHealthInfluence": bool(fr.get("currentHealthInfluence", False)),
            "zeroHealthMulti": float(fr.get("zeroHealthMulti", 0.5)),
            "currentKiInfluence": bool(fr.get("currentKiInfluence", True)),
            "zeroKiMulti": float(fr.get("zeroKiMulti", 0.0)),
            "currentStaminaInfluence": bool(fr.get("currentStaminaInfluence", False)),
            "zeroStaminaInfluence": float(fr.get("zeroStaminaInfluence", 0.5)),
            "exact_formula": True,
            "source_file": mit_path,
        }
    except (OSError, ValueError, TypeError, json.JSONDecodeError):
        return None


def get_scale_tier_benchmarks(
    overhaul: str = "standard",
    catalog_max_avg4: float = 0.0,
    data: dict[str, Any] | None = None,
) -> list[float]:
    """Return the 10-step scale-aware Avg4 benchmarks (T1..T10) from `balance_engine_data.json`.
    If the catalog has custom forms significantly above T10 (> 1.15x), dynamically stretch
    the upper ceiling to `catalog_max_avg4` so T10 always represents the real pinnacle."""
    cfg = data or load_balance_engine_data()
    oh = "revamp" if str(overhaul or "").strip().lower() == "revamp" else "standard"
    preset_key = f"ultra_{oh}"
    tiers_dict = (cfg.get("presets") or {}).get(preset_key, {}).get("tiers") or {}
    ordered = sorted(
        ((int(m.group(1)), float(v)) for k, v in tiers_dict.items() if (m := re.match(r"^T(\d+)_", k))),
        key=lambda x: x[0],
    )
    if len(ordered) == 10:
        benchmarks = [v for _, v in ordered]
    elif oh == "revamp":
        benchmarks = [4.20, 5.80, 8.00, 12.80, 17.00, 19.50, 22.50, 26.00, 29.50, 34.00]
    else:
        benchmarks = [1.50, 1.90, 2.40, 3.05, 3.75, 4.30, 5.10, 6.10, 7.30, 8.80]

    if catalog_max_avg4 > benchmarks[-1] * 1.15:
        lo = benchmarks[0]
        old_span = max(0.5, benchmarks[-1] - lo)
        new_span = catalog_max_avg4 - lo
        benchmarks = [round(lo + ((v - lo) / old_span) * new_span, 3) for v in benchmarks]
    return benchmarks


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def _avg_combat_stat(mults: dict[str, Any]) -> float:
    vals = [max(0.01, parse_locale_float(mults.get(k, 1.0), 1.0)) for k in COMBAT_STAT_KEYS]
    return sum(vals) / 4.0


def compute_effective_power(
    mults: dict[str, Any],
    passive_factor: float = 1.0,
) -> float:
    """Compute quadratic Effective Power per BALANCE_ENGINE_SPEC Section 2.1:
      AvgOffense     = (STR + PWR + SKP) / 3.0
      SpeedFactor    = clamp(0.65 + 0.35 * ((Spd + AtkSpd) / 2.0), 0.70, 1.35)
      EffectivePower = AvgOffense * DEF * SpeedFactor * PassiveFactor
    """
    str_m = max(0.01, parse_locale_float(mults.get("forca_str", 1.0), 1.0))
    pwr_m = max(0.01, parse_locale_float(mults.get("poder_ki_pwr", 1.0), 1.0))
    skp_m = max(0.01, parse_locale_float(mults.get("golpe_skp", 1.0), 1.0))
    def_m = max(0.01, parse_locale_float(mults.get("defesa_def", 1.0), 1.0))
    spd_m = max(0.10, parse_locale_float(mults.get("velocidade_spd", 1.0), 1.0))
    atk_m = max(0.10, parse_locale_float(mults.get("velocidade_ataque", 1.0), 1.0))

    avg_offense = (str_m + pwr_m + skp_m) / 3.0
    speed_factor = _clamp(0.65 + 0.35 * ((spd_m + atk_m) / 2.0), 0.70, 1.35)
    pf = max(0.5, float(passive_factor))
    return round(avg_offense * def_m * speed_factor * pf, 3)


def get_race_profile_key(
    race_id: str,
    tree_id: str = "",
    skill_type: str = "",
    data: dict[str, Any] | None = None,
) -> str:
    """Resolve the race profile key for PassiveFactor / ArchetypeWeight lookup.
    Covers `Human (Android)` across `androidforms`, `hellfusion`, and `majincells`."""
    cfg = data or load_balance_engine_data()
    r_low = str(race_id or "").strip().lower()
    t_low = str(tree_id or "").strip().lower()
    s_low = str(skill_type or "").strip().lower()
    android_trees = set(cfg.get("human_android_trees") or ("androidforms", "hellfusion", "majincells"))

    if r_low == "human" and (t_low in android_trees or s_low in android_trees):
        return "human_android"
    if r_low in VANILLA_DMZ_CORE_RACES:
        return r_low
    return "default_ultra"


def get_passive_factor(
    race_id: str,
    overhaul: str,
    tree_id: str = "",
    skill_type: str = "",
    data: dict[str, Any] | None = None,
) -> float:
    cfg = data or load_balance_engine_data()
    oh = "revamp" if str(overhaul).lower() == "revamp" else "standard"
    table = cfg["passive_factors"][oh]
    if str(race_id or "").strip().lower() == "universal":
        return 1.0
    prof_key = get_race_profile_key(race_id, tree_id, skill_type, cfg)
    return float(table.get(prof_key, table.get("default_ultra", 1.0)))


def get_archetype_weights(
    race_id: str,
    tree_id: str = "",
    skill_type: str = "",
    data: dict[str, Any] | None = None,
) -> dict[str, Any]:
    cfg = data or load_balance_engine_data()
    weights = cfg["archetype_weights"]
    if str(race_id or "").strip().lower() == "universal":
        return dict(weights["default"])
    prof_key = get_race_profile_key(race_id, tree_id, skill_type, cfg)
    if prof_key in weights:
        return dict(weights[prof_key])
    return dict(weights["default"])


def classify_stack_layer(
    race_id: str,
    tree_id: str,
    skill_type: str = "",
    data: dict[str, Any] | None = None,
) -> str:
    """Classify a form into `primary`, `overlay`, or `burst` per Section 2.5."""
    cfg = data or load_balance_engine_data()
    t_low = str(tree_id or "").strip().lower()
    s_low = str(skill_type or "").strip().lower()
    burst = set(cfg["stack_layers"]["burst_trees"])
    overlay = set(cfg["stack_layers"]["overlay_trees"])
    if t_low in burst or s_low in burst:
        return "burst"
    if t_low in overlay or s_low in overlay:
        return "overlay"
    return "primary"


def _iter_catalog_forms(catalog: dict[str, Any]) -> list[tuple[str, str, dict[str, Any], dict[str, Any]]]:
    """Yield `(race_id, tree_id, tree_obj, form)` tuples across races + universal."""
    out: list[tuple[str, str, dict[str, Any], dict[str, Any]]] = []
    for r_id, r_obj in (catalog.get("racas") or {}).items():
        if not isinstance(r_obj, dict):
            continue
        for t_id, t_obj in (r_obj.get("arvores_de_transformacao") or {}).items():
            if not isinstance(t_obj, dict):
                continue
            for fm in t_obj.get("formas") or []:
                if isinstance(fm, dict):
                    out.append((r_id, t_id, t_obj, fm))
    for g_id, g_obj in (catalog.get("formas_universais_e_stack") or {}).items():
        if not isinstance(g_obj, dict):
            continue
        for fm in g_obj.get("formas") or []:
            if isinstance(fm, dict):
                out.append(("universal", g_id, g_obj, fm))
    return out


def auto_detect_balance_profile(
    catalog: dict[str, Any] | None,
    installed_addons: list[dict[str, Any]] | None = None,
    dmz_config_dir: str | None = None,
) -> dict[str, Any]:
    """Auto-detect Layer 1 (`roster`) and Layer 2 (`overhaul`) from catalog metadata,
    installed addons, exclusive trees/IDs, and Revamp scaling signatures."""
    cfg = load_balance_engine_data()
    sigs = cfg["signatures"]
    spk_trees = set(sigs["sparking_exclusive_trees"])
    spk_ids = set(sigs["sparking_exclusive_form_ids"])
    ult_trees = set(sigs["ultra_exclusive_trees"])

    cat = catalog if isinstance(catalog, dict) else {}
    reasons: list[str] = []

    has_ultra = False
    has_sparking = False
    has_revamp = False
    has_unknown_custom_race = False

    # 1. Inspect v2.4.4 exported metadata (`mods_summary` & `required_mods_and_addons`)
    mods_sum = str(cat.get("mods_summary") or "").lower()
    if "ultra" in mods_sum:
        has_ultra = True
        reasons.append("mods_summary mentions DMZ Ultra")
    if "sparking" in mods_sum:
        has_sparking = True
        reasons.append("mods_summary mentions DMZ Sparking")
    if "revamp" in mods_sum or "overhaul" in mods_sum:
        has_revamp = True
        reasons.append("mods_summary mentions DMZ Revamp")

    for req in cat.get("required_mods_and_addons") or []:
        if not isinstance(req, dict):
            continue
        mid = str(req.get("mod_id") or "").strip().lower()
        if mid == "dmzultra":
            has_ultra = True
        elif mid == "dmzsparking":
            has_sparking = True
        elif mid == "dmzrevamp":
            has_revamp = True

    # 2. Inspect installed/detected addons list from controller
    for add in installed_addons or []:
        if not isinstance(add, dict):
            continue
        if add.get("studio_enabled") is False:
            continue
        mid = str(add.get("mod_id_normalized") or add.get("mod_id") or "").strip().lower()
        if mid == "dmzultra":
            has_ultra = True
            reasons.append("DMZ Ultra detected in addons")
        elif mid == "dmzsparking":
            has_sparking = True
            reasons.append("DMZ Sparking detected in addons")
        elif mid == "dmzrevamp":
            has_revamp = True
            reasons.append("DMZ Revamp detected in addons")

    # 3. Inspect races, trees, form IDs, and Revamp scaling signature
    racas = cat.get("racas") or {}
    for r_id, r_obj in racas.items():
        r_low = str(r_id or "").strip().lower()
        if r_low in DMZ_ULTRA_KNOWN_RACES or r_low.startswith(("bleach_", "jjk_")):
            has_ultra = True
        elif r_low not in VANILLA_DMZ_CORE_RACES and r_low:
            has_unknown_custom_race = True
        defs = r_obj.get("defaults") if isinstance(r_obj, dict) else {}
        if isinstance(defs, dict):
            r_skill = str(defs.get("racial_skill") or "").strip().lower()
            if r_skill.endswith("revamp"):
                has_revamp = True
        st_cls = ((r_obj.get("stats") or {}).get("classes") or {}) if isinstance(r_obj, dict) else {}
        if isinstance(st_cls, dict) and "race" in st_cls and "warrior" not in st_cls:
            has_revamp = True

    base_high_str = False
    mastery_checked = 0
    mastery_one_count = 0
    all_forms = _iter_catalog_forms(cat)

    for r_id, t_id, _t_obj, fm in all_forms:
        t_low = str(t_id or "").strip().lower()
        f_low = str(fm.get("id") or "").strip().lower()
        if t_low in spk_trees or f_low in spk_ids:
            has_sparking = True
        if t_low in ult_trees or t_low.startswith("genome"):
            has_ultra = True

        mults = fm.get("multiplicadores_detalhados") or {}
        str_val = parse_locale_float(mults.get("forca_str", 1.0), 1.0)
        # Early T1/T2 core forms have ~1.5x-2.0x in Standard vs >= 4.0x in Revamp
        if (
            (r_id == "saiyan" and f_low in ("supersaiyan", "oozaru"))
            or (r_id == "bioandroid" and f_low == "semiperfect")
            or (r_id == "frostdemon" and f_low == "second")
            or (r_id == "majin" and f_low == "evil")
        ) and str_val >= 4.0:
            base_high_str = True

        mst = fm.get("maestria") or {}
        max_m = parse_locale_float(mst.get("maestria_maxima", 100.0), 100.0)
        stat_m = parse_locale_float(mst.get("mult_status_maestria_max", 1.5), 1.5)
        if max_m > 0:
            mastery_checked += 1
            if abs(stat_m - 1.0) <= 0.02:
                mastery_one_count += 1

    if base_high_str:
        has_revamp = True
        reasons.append("Base forms have STR >= 4.0 (Revamp scaling signature)")
    elif mastery_checked >= 5 and (mastery_one_count / mastery_checked) > 0.55:
        has_revamp = True
        reasons.append(f"{mastery_one_count}/{mastery_checked} forms have max_mastery_stat_mult == 1.0 (Revamp)")

    if has_ultra and has_sparking:
        roster = "custom"
        reasons.append("Both Ultra and Sparking trees detected -> custom hybrid")
    elif has_ultra:
        roster = "ultra"
        reasons.append("DMZ Ultra roster detected")
    elif has_sparking:
        roster = "sparking"
        reasons.append("DMZ Sparking roster detected")
    elif has_unknown_custom_race:
        roster = "custom"
        reasons.append("Custom non-core races detected")
    else:
        roster = "vanilla"
        reasons.append("Pure DragonMineZ 2.2.1 Vanilla roster")

    overhaul = "revamp" if has_revamp else "standard"
    preset_key = resolve_preset_key(roster, overhaul, len(all_forms), has_ultra, has_sparking)
    ultra_zero_hp_drain = read_ultra_zero_hp_drain_flag(dmz_config_dir)

    return {
        "roster": roster,
        "overhaul": overhaul,
        "difficulty": "challenging_fair",
        "preset_key": preset_key,
        "ultra_zero_hp_drain": ultra_zero_hp_drain,
        "reasons": reasons,
    }


def resolve_preset_key(
    roster: str,
    overhaul: str,
    total_forms: int = 0,
    has_ultra: bool = False,
    has_sparking: bool = False,
) -> str:
    r = str(roster or "vanilla").strip().lower()
    oh = "revamp" if str(overhaul or "standard").strip().lower() == "revamp" else "standard"
    if r in ("vanilla", "sparking", "ultra"):
        return f"{r}_{oh}"
    # Hybrid / custom fallback to best matching tier ceiling
    if has_ultra or total_forms > 150:
        return f"ultra_{oh}"
    if has_sparking or total_forms > 80:
        return f"sparking_{oh}"
    return f"vanilla_{oh}"


def _preset_tier_table(preset: dict[str, Any]) -> list[tuple[int, str, float]]:
    """Return sorted `[(tier_num, tier_key, base_mult), ...]` for a preset."""
    rows: list[tuple[int, str, float]] = []
    for tk, val in (preset.get("tiers") or {}).items():
        m = re.match(r"^T(\d+)_", tk)
        tnum = int(m.group(1)) if m else 1
        rows.append((tnum, tk, float(val)))
    rows.sort(key=lambda x: x[0])
    return rows


def _pick_tier_entry(tier_table: list[tuple[int, str, float]], desired_num: int) -> tuple[int, str, float]:
    clamped = max(tier_table[0][0], min(tier_table[-1][0], int(desired_num)))
    for row in tier_table:
        if row[0] == clamped:
            return row
    return min(tier_table, key=lambda r: abs(r[0] - clamped))


def _sort_tree_forms_for_progression(forms: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Order forms within a tree following `forma_previa` chains and ascending `nivel_habilidade`."""
    if len(forms) <= 1:
        return list(forms)

    by_id = {str(f.get("id") or "").lower(): f for f in forms}
    id_set = set(by_id.keys())

    def _prev_in_tree(fm: dict[str, Any]) -> str | None:
        raw_prev = str((fm.get("requisitos") or {}).get("forma_previa") or "").strip().lower()
        if not raw_prev:
            return None
        fid_low = str(fm.get("id") or "").lower()
        for part in raw_prev.split(","):
            short = part.strip().split(".")[-1]
            if short and short in id_set and short != fid_low:
                return short
        return None

    # Compute chain depth for tie-breaking
    depths: dict[str, int] = {}

    def _depth(fid: str, seen: set[str]) -> int:
        if fid in depths:
            return depths[fid]
        if fid in seen:
            return 0
        seen.add(fid)
        p = _prev_in_tree(by_id[fid])
        d = (1 + _depth(p, seen)) if p else 0
        depths[fid] = d
        return d

    for fid in id_set:
        _depth(fid, set())

    def _sort_key(idx_fm: tuple[int, dict[str, Any]]) -> tuple[int, int, int, int]:
        idx, fm = idx_fm
        fid = str(fm.get("id") or "").lower()
        lvl = int(fm.get("nivel_habilidade", 1) or 0)
        is_ritual = 1 if lvl >= 90 and _prev_in_tree(fm) is None else 0
        return (is_ritual, lvl, depths.get(fid, 0), idx)

    return [fm for _, fm in sorted(enumerate(forms), key=_sort_key)]


def _is_priceless_tp_locked(
    form: dict[str, Any],
    cfg: dict[str, Any],
) -> bool:
    """Return True when a form cannot be bought with TP (Shenlong / Ritual / Event / Sentinel)."""
    lvl = int(form.get("nivel_habilidade", 1) or 0)
    if lvl >= 99:
        return True
    raw_tp = form.get("custo_tp_numerico")
    if raw_tp is None:
        return True
    try:
        tp_val = int(raw_tp)
    except (TypeError, ValueError):
        return True
    if tp_val <= 0:
        return True
    threshold = int(cfg.get("priceless_tp_threshold", 100_000_000))
    sentinels = {int(x) for x in (cfg.get("priceless_tp_sentinels") or (9_999_999, 99_999_999, 999_999_999, 2_147_483_647))}
    return tp_val >= threshold or tp_val in sentinels


def _infer_primary_tier_num(
    race_id: str,
    tree_id: str,
    form: dict[str, Any],
    stage_idx: int,
    stage_count: int,
    max_tier_num: int,
    cfg: dict[str, Any],
    *,
    overhaul: str = "standard",
    normalize_minor_races: bool = True,
    orig_max_avg_in_catalog: float = 6.0,
    race_max_orig_avg: float = 0.0,
    tree_max_orig_avg: float = 0.0,
) -> tuple[int, bool]:
    """Return `(tier_num, is_addon_t7_plus)` for a `primary` form.
    Precedence: Explicit Tree/ID & Saiyan/Addon rules BEFORE Saga gate."""
    r_low = str(race_id or "").strip().lower()
    t_low = str(tree_id or "").strip().lower()
    f_low = str(form.get("id") or "").strip().lower()
    lvl = int(form.get("nivel_habilidade", 1) or 0)
    saga_raw = str((form.get("requisitos") or {}).get("saga") or "").strip().lower()
    saga_base = saga_raw.split(":", 1)[0] if ":" in saga_raw else saga_raw
    saga_quest = 0
    if ":" in saga_raw:
        try:
            saga_quest = int(saga_raw.split(":", 1)[1])
        except ValueError:
            saga_quest = 0

    saga_map = cfg.get("saga_tier_map") or {}
    minor_races = set(cfg["signatures"]["minor_and_crossover_races"])
    is_minor = r_low in minor_races

    # 1. Explicit Vanilla / Core special form overrides verified from reference .txt files
    if t_low == "falseform" or f_low == "falsesupersaiyan":
        return 1, False
    if t_low == "oozaru" and f_low == "oozaru":
        return 1, False
    if t_low == "godritual" or f_low == "supersaiyangodritual":
        t_num = 7 if max_tier_num >= 7 else 6
        return t_num, t_num >= 7

    # Known Ultra / Sparking post-Vanilla extensions inside core trees (fixes inversions!)
    post_vanilla_core_ext = {
        "supersaiyan4fp": 7,
        "supersaiyan4lb": 8,
        "supersaiyan5": 9,
        "supersaiyan5daima": 9,
        "hyperperfect": 6,
        "fifthfullpower": 6,
        "supernova": 6,
        "dragonclan": 6,
        "ultranamekian": 7,
        "supernamekian2": 7,
        "primalmajin": 6,
        "superfusedandroid": 7,
        "ssjlegendary3": 7,
        "ssj3ikari": 7,
        "ssjlegendary4": 8,
        "ssj4ikari": 8,
    }
    if f_low in post_vanilla_core_ext:
        t_num = min(max_tier_num, post_vanilla_core_ext[f_low])
        return t_num, t_num >= 7

    # 2. Explicit Tree/ID Progression Rules (MUST precede Saga gate so prerequisite sagas
    # like `buu_saga:35` on Beast/SSG or `android_saga` on Grade 2/3 never distort tiers!)

    # Saiyan ladder (works identically across Vanilla & Revamp layouts:
    # SSJ (T2) < Grade 2/3 (T3) <= SSJ2 (T3) < SSJ3 (T4) < SSJ4 (T5))
    if t_low == "ssgrades":
        grade_map = {
            "supersaiyan": 2,
            "supersaiyangrade2": 3,
            "supersaiyangrade3": 3,
        }
        return grade_map.get(f_low, min(3, max(2, stage_idx + 2))), False

    if t_low == "supersaiyan":
        ssj_map = {
            "supersaiyan": 2,
            "supersaiyanmastered": 3,
            "supersaiyan2": 3,
            "supersaiyan3": 4,
            "supersaiyan4": 5,
        }
        return ssj_map.get(f_low, min(5, max(2, stage_idx + 2))), False

    if t_low == "oozaru":
        if f_low == "goldenoozaru":
            return 4, False
        if f_low == "supersaiyan4":
            return 5, False

    if t_low == "legendaryforms" and r_low in VANILLA_DMZ_CORE_RACES:
        # Core Vanilla Legendary L1..L3 -> T4..T6; Sparking/Ultra Core L4..L5 -> T7..T8
        # Non-core Ultra races (Sekhari, Seiunjin, Angel, Taimujin, Makaijin, Soulreaper)
        # intentionally skip this cap so their endgame legendaryforms scale to their true race tier!
        leg_tier = min(max_tier_num, 4 + min(4, stage_idx))
        return leg_tier, leg_tier >= 7

    if t_low == "androidforms":
        if f_low == "androidbase" or lvl == 0:
            return 2, False
        if f_low == "superandroid":
            return 4, False
        if f_low == "fusedandroid":
            return 5, False
        t_num = min(max_tier_num, 5 + max(1, stage_idx - 1))
        return t_num, t_num >= 7

    # Sparking Human (Android) Endgame Trees: Lv.1 -> T7, Lv.2 -> T8, Lv.3+ -> T9
    if t_low in ("hellfusion", "majincells"):
        t_num = min(max_tier_num, 6 + max(1, min(3, lvl if lvl > 0 else stage_idx + 1)))
        return t_num, True

    # Beast & Cell Max always sit at T9 (DBS Peak / Super Hero)
    if t_low in ("beastforms", "beast", "cellmax") or f_low in ("beast", "corruptedgiant", "cellmax"):
        t_num = min(max_tier_num, 9)
        return t_num, t_num >= 7

    # Saiyan God Forms explicit ladder: SSG -> T7, SSB -> T8, SSBP/SSBE -> T8..T9
    if r_low == "saiyan" and t_low == "godforms":
        if f_low == "supersaiyangod":
            return min(max_tier_num, 7), True
        if f_low == "supersaiyanblue":
            return min(max_tier_num, 8), True
        if f_low in ("supersaiyanblueevolved", "supersaiyanblueperfected"):
            if stage_idx >= max(2, stage_count - 1):
                return min(max_tier_num, 9), True
            return min(max_tier_num, 8), True

    # High-tier DBS / God / Ultra / Sparking addon trees (BEFORE Saga gate!)
    high_addon_trees = {
        "godforms", "biogodforms", "divineforms", "kaioshinforms",
        "godclass", "godclassforms", "supremekai", "evildivineforms",
        "ultraforms", "corruptedforms", "majuubstyle", "dmzsparking_af",
        "kishinforms", "daimaoforms", "dragonforms", "elderforms",
        "emperorforms", "glacierforms", "tyrantforms", "chaosforms",
        "maliceforms", "miraforms", "reflectionforms", "parasiteforms",
        "geneticforms", "coreforms", "jjk_sukuna", "hogyokuforms",
        "truezanpakutoforms", "ultrainstinct", "ultraego", "frostgodforms",
        "friezabiodata", "piccolobiodata", "godki", "visoredmask",
    }
    if t_low in high_addon_trees or t_low.startswith("genome"):
        if t_low in ("ultraforms", "jjk_sukuna", "dmzsparking_af", "hogyokuforms", "truezanpakutoforms"):
            base_start = min(max_tier_num, 8)
        else:
            base_start = min(max_tier_num, 7)
        if stage_count <= 1:
            return min(max_tier_num, base_start), True
        span = max(0, max_tier_num - base_start)
        step = int(round((stage_idx / max(1, stage_count - 1)) * span)) if span > 0 else 0
        return min(max_tier_num, base_start + step), True

    if t_low in ("superforms", "evolutionforms", "bioevolution", "pureforms") and r_low in VANILLA_DMZ_CORE_RACES:
        # Spread vanilla progression evenly from T1..T5, extra stages above T5 -> T6+
        if stage_count <= 1:
            return 3, False
        if stage_idx < min(stage_count, 5):
            denom = max(1, min(stage_count, 5) - 1)
            t_num = 1 + int(round((stage_idx / denom) * 4.0))
            return t_num, False
        t_num = min(max_tier_num, 6 + (stage_idx - 5))
        return t_num, t_num >= 7

    # 3. Saga-gated signal (for general/custom forms not already classified by tree rules)
    if saga_raw in saga_map:
        t_num = int(saga_map[saga_raw])
        return min(max_tier_num, t_num), t_num >= 7
    if saga_base in saga_map:
        t_num = int(saga_map[saga_base])
        if saga_base == "buu_saga" and 0 < saga_quest < 20:
            t_num = 4
        return min(max_tier_num, t_num), t_num >= 7

    # 4. Minor / Crossover races in Ultra (toggleable ceiling, race-proportional!)
    if is_minor:
        orig_avg = _avg_combat_stat(form.get("multiplicadores_detalhados") or {})
        effective_race_peak = max(race_max_orig_avg, orig_avg, 1.5)
        effective_tree_peak = max(tree_max_orig_avg, orig_avg, 1.5)
        if normalize_minor_races:
            # Mixed-scale race guard (e.g., Sekhari/Seiunjin superforms in Vanilla 1.3-3.0x while
            # crownforms/devourerforms/legendaryforms are in Revamp 13-25.8x): spread base tree T1..T4
            if t_low in ("superforms", "baseforms", "evolutionforms") and effective_tree_peak <= 6.5 and effective_race_peak >= 12.0:
                if stage_count <= 1:
                    return 2, False
                t_num = 1 + int(round((stage_idx / max(1, stage_count - 1)) * 3.0))
                return min(4, t_num), False
            # Scale proportionally against THIS race's own max peak so early trees stay early/mid
            # and only the race's true pinnacle reaches T9 (competitive endgame parity)
            top_target = min(max_tier_num, 9 if max_tier_num >= 9 else max_tier_num)
            race_ratio = _clamp((orig_avg - 1.0) / max(0.5, effective_race_peak - 1.0), 0.0, 1.0)
            t_num = 1 + int(round(race_ratio * max(1, top_target - 1)))
            return min(max_tier_num, t_num), t_num >= 7
        # Preserve original lore proportion; in Revamp, Vanilla-scale minor races (<= 6.5x)
        # use the Vanilla peak (~5.5x) as denominator so they don't collapse to T1/T2
        if overhaul == "revamp" and effective_race_peak <= 6.5:
            ref_peak = 5.5
        else:
            ref_peak = max(5.5, orig_max_avg_in_catalog)
        lore_ratio = _clamp((orig_avg - 1.0) / max(1.0, ref_peak - 1.0), 0.0, 1.0)
        t_num = 1 + int(round(lore_ratio * max(1, min(max_tier_num, 7) - 1)))
        return min(max_tier_num, t_num), t_num >= 7

    # 5. Other Ultra non-core races (Angel, Demon, Makaijin, Taimujin, Shinjin, etc.)
    if r_low not in VANILLA_DMZ_CORE_RACES and r_low != "universal":
        orig_avg = _avg_combat_stat(form.get("multiplicadores_detalhados") or {})
        effective_race_peak = max(race_max_orig_avg, orig_avg, 1.5)
        effective_tree_peak = max(tree_max_orig_avg, orig_avg, 1.5)
        if t_low in ("superforms", "angelforms", "baseforms") and effective_tree_peak <= 6.5 and effective_race_peak >= 12.0:
            if stage_count <= 1:
                return 2, False
            t_num = 1 + int(round((stage_idx / max(1, stage_count - 1)) * 3.0))
            return min(4, t_num), False
        # Scale proportionally to this race's pinnacle (major Ultra races with Revamp-scale pinnacles
        # can reach T10 on their true pinnacle like End of Hours / Lawless Light / Demon Sovereign)
        top_t = min(max_tier_num, 10 if (max_tier_num >= 10 and effective_race_peak >= 22.0) else 9)
        race_ratio = _clamp((orig_avg - 1.0) / max(0.5, effective_race_peak - 1.0), 0.0, 1.0)
        t_num = 1 + int(round(race_ratio * max(1, top_t - 1)))
        return min(max_tier_num, t_num), t_num >= 7

    # Generic fallback by stage position
    if stage_count <= 1:
        return min(max_tier_num, 3), False
    t_num = 1 + int(round((stage_idx / max(1, stage_count - 1)) * (min(max_tier_num, 6) - 1)))
    return min(max_tier_num, t_num), False


def _compute_autonomy_factor(
    orig_ki_drain: float,
    orig_hp_drain: float,
    spd_m: float,
    atk_m: float,
    layer: str,
    cfg: dict[str, Any],
) -> tuple[float, list[str]]:
    """Apply Section 2.3 Autonomy Factor + Section 4 negative/zero drain detection."""
    af = cfg["autonomy_factors"]
    alerts: list[str] = []

    if layer == "burst":
        return float(af["neutral"]), alerts

    if orig_ki_drain < 0.0:
        alerts.append("NEGATIVE_KI_DRAIN")
        alerts.append("ZERO_DRAIN_TAXED")
        return float(af["zero_drain"]), alerts

    if orig_ki_drain <= 0.0 and orig_hp_drain <= 0.0:
        alerts.append("ZERO_DRAIN_TAXED")
        return float(af["zero_drain"]), alerts

    if spd_m <= float(af["heavy_speed_threshold"]) or atk_m <= float(af["heavy_atk_speed_threshold"]):
        return float(af["heavy_slow"]), alerts

    if orig_ki_drain >= float(af["high_ki_drain_threshold"]) or orig_hp_drain > 0.0:
        return float(af["high_drain"]), alerts

    return float(af["neutral"]), alerts


def _scale_four_stats(
    base_target: float,
    arch: dict[str, Any],
    offense_def_penalty: float,
) -> dict[str, float]:
    out: dict[str, float] = {}
    is_off = bool(arch.get("is_offensive", False))
    for k in COMBAT_STAT_KEYS:
        w = float(arch.get(k, 1.0))
        if k == "defesa_def" and is_off and offense_def_penalty > 0:
            w *= max(0.5, 1.0 - offense_def_penalty)
        val = max(1.02, round(base_target * w, 3))
        out[k] = val
    return out


def _sync_shared_slot_tp(race_obj: dict[str, Any], cfg: dict[str, Any]) -> None:
    """Keep TP identical across purchasable forms sharing `(tipo_habilidade, nivel_habilidade)` within a race.
    Never overwrites priceless/locked forms (`<= 0`, `>= priceless_tp_threshold`, `lvl >= 99`)."""
    slot_tp: dict[tuple[str, int], int] = {}
    for t_obj in (race_obj.get("arvores_de_transformacao") or {}).values():
        for fm in t_obj.get("formas") or []:
            if _is_priceless_tp_locked(fm, cfg):
                continue
            lvl = int(fm.get("nivel_habilidade", 0) or 0)
            tp = int(fm.get("custo_tp_numerico", -1))
            st = str(fm.get("tipo_habilidade") or "")
            if lvl > 0 and lvl < 90 and tp > 0 and st:
                key = (st, lvl)
                slot_tp[key] = max(slot_tp.get(key, 0), tp)

    for t_obj in (race_obj.get("arvores_de_transformacao") or {}).values():
        for fm in t_obj.get("formas") or []:
            if _is_priceless_tp_locked(fm, cfg):
                continue
            lvl = int(fm.get("nivel_habilidade", 0) or 0)
            tp = int(fm.get("custo_tp_numerico", -1))
            st = str(fm.get("tipo_habilidade") or "")
            key = (st, lvl)
            if tp > 0 and key in slot_tp:
                fm["custo_tp_numerico"] = slot_tp[key]
                fm["custo_tp"] = format_tp_display(slot_tp[key])


def _enforce_tree_monotonicity(
    ordered_forms: list[dict[str, Any]],
    orig_avgs: dict[str, float],
    passive_factor: float,
    alerts_by_id: dict[str, list[str]],
    min_step_ratio: float = 1.08,
) -> None:
    """Trava 1: Enforce `AvgStat(Lv+1) >= AvgStat(Lv) * 1.08` and `EffectivePower(Lv+1) > EffectivePower(Lv)`
    along every `forma_previa` chain and ascending `nivel_habilidade` sequence in a tree."""
    if len(ordered_forms) <= 1:
        return

    by_id = {str(f.get("id") or "").lower(): f for f in ordered_forms}
    last_sequential: dict[str, Any] | None = None

    for fm in ordered_forms:
        fid = str(fm.get("id") or "").lower()
        lvl = int(fm.get("nivel_habilidade", 1) or 0)
        raw_prev = str((fm.get("requisitos") or {}).get("forma_previa") or "").strip().lower()
        prev_candidates = [
            p.strip().split(".")[-1]
            for p in raw_prev.split(",")
            if p.strip()
        ] if raw_prev else []
        prev_refs = [by_id[p] for p in prev_candidates if p in by_id and p != fid]

        ref_form: dict[str, Any] | None = None
        if prev_refs:
            # If multiple prerequisites (e.g., `majincells.trueform,majincells.ravenous`), anchor to the strongest
            ref_form = max(prev_refs, key=lambda rf: _avg_combat_stat(rf["multiplicadores_detalhados"]))
        elif last_sequential is not None:
            ref_lvl = int(last_sequential.get("nivel_habilidade", 1) or 0)
            # Only enforce sequential monotonicity for strictly increasing skill levels (skip parallel L3/L3 branches & L99 rituals)
            if lvl < 90 and ref_lvl < 90 and lvl > ref_lvl:
                ref_form = last_sequential

        if ref_form is not None:
            ref_id = str(ref_form.get("id") or "").lower()
            ref_mults = ref_form["multiplicadores_detalhados"]
            cur_mults = fm["multiplicadores_detalhados"]

            ref_avg = _avg_combat_stat(ref_mults)
            cur_avg = _avg_combat_stat(cur_mults)
            ref_ep = compute_effective_power(ref_mults, passive_factor)
            cur_ep = compute_effective_power(cur_mults, passive_factor)

            orig_inverted = orig_avgs.get(fid, cur_avg) <= orig_avgs.get(ref_id, ref_avg)
            need_avg_lift = cur_avg < (ref_avg * min_step_ratio)
            need_ep_lift = cur_ep <= (ref_ep * 1.02)

            if need_avg_lift or need_ep_lift:
                ratio_avg = (ref_avg * min_step_ratio) / max(0.01, cur_avg) if need_avg_lift else 1.0
                ratio_ep = math.sqrt((ref_ep * 1.04) / max(0.01, cur_ep)) if need_ep_lift else 1.0
                scale = max(ratio_avg, ratio_ep)
                for k in COMBAT_STAT_KEYS:
                    cur_mults[k] = round(max(0.1, float(cur_mults[k]) * scale), 3)
                if "MONOTONICITY_FIXED" not in alerts_by_id[fid]:
                    alerts_by_id[fid].append("MONOTONICITY_FIXED")
            elif orig_inverted:
                if "MONOTONICITY_FIXED" not in alerts_by_id[fid]:
                    alerts_by_id[fid].append("MONOTONICITY_FIXED")

        if lvl < 90:
            if last_sequential is None or lvl > int(last_sequential.get("nivel_habilidade", 0) or 0):
                last_sequential = fm


def _run_smart_balance_pipeline(
    catalog: dict[str, Any],
    config: dict[str, Any] | None = None,
    *,
    installed_addons: list[dict[str, Any]] | None = None,
    dmz_config_dir: str | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Core immutable pipeline shared by both `preview_smart_balance` and `apply_smart_balance`."""
    if not isinstance(catalog, dict):
        raise ValueError("Catálogo inválido para Smart Auto-Balance.")

    cfg_data = load_balance_engine_data()
    opts = config if isinstance(config, dict) else {}
    detected = auto_detect_balance_profile(
        catalog, installed_addons=installed_addons, dmz_config_dir=dmz_config_dir
    )

    roster = str(opts.get("roster") or detected["roster"]).strip().lower()
    if roster not in ("vanilla", "sparking", "ultra", "custom"):
        roster = detected["roster"]
    overhaul = str(opts.get("overhaul") or detected["overhaul"]).strip().lower()
    if overhaul not in ("standard", "revamp"):
        overhaul = detected["overhaul"]
    difficulty = str(opts.get("difficulty") or "challenging_fair").strip().lower()
    if difficulty not in cfg_data["difficulty_profiles"]:
        difficulty = "challenging_fair"

    normalize_minor = bool(opts.get("normalize_minor_and_crossover_races", True))
    selected_ids_raw = opts.get("selected_form_ids") or opts.get("formas_selecionadas")
    selected_ids: set[str] | None = (
        {str(x).strip() for x in selected_ids_raw if str(x).strip()}
        if isinstance(selected_ids_raw, list) and len(selected_ids_raw) > 0
        else None
    )
    scope_race = str(opts.get("scope_race") or "all").strip().lower()

    all_orig_forms = _iter_catalog_forms(catalog)
    orig_max_avg = max(
        (_avg_combat_stat(fm.get("multiplicadores_detalhados") or {}) for _, _, _, fm in all_orig_forms),
        default=6.0,
    )
    orig_race_max_avg: dict[str, float] = {}
    for r_id, _t_id, _t_obj, fm in all_orig_forms:
        r_low = str(r_id or "").strip().lower()
        avg_v = _avg_combat_stat(fm.get("multiplicadores_detalhados") or {})
        if avg_v > orig_race_max_avg.get(r_low, 0.0):
            orig_race_max_avg[r_low] = avg_v
    has_ultra_flag = detected["roster"] == "ultra" or roster == "ultra"
    has_sparking_flag = detected["roster"] == "sparking" or roster == "sparking"
    preset_key = str(opts.get("preset_key") or "").strip().lower()
    if preset_key not in cfg_data["presets"]:
        preset_key = resolve_preset_key(
            roster, overhaul, len(all_orig_forms), has_ultra_flag, has_sparking_flag
        )

    preset = cfg_data["presets"][preset_key]
    diff_prof = cfg_data["difficulty_profiles"][difficulty]
    diff_mult_scale = float(diff_prof["mult_scale"])
    diff_drain_scale = float(diff_prof["drain_scale"])
    offense_def_penalty = float(diff_prof.get("offense_def_penalty", 0.0))

    tier_table = _preset_tier_table(preset)
    max_tier_num = tier_table[-1][0]
    preset_max_mastery = float(preset["max_mastery_stat_mult"])
    preset_cost_mult = float(preset.get("max_mastery_cost_mult", 0.70))
    ki_drain_cap = float(preset["ki_drain_cap"])
    kaioken_lo, kaioken_hi = [float(x) for x in preset.get("kaioken_range", [1.08, 1.35])]
    overlay_lo, overlay_hi = [float(x) for x in preset.get("overlay_stack_range", [1.15, 1.32])]
    ultimate_avg = float(preset.get("ultimate_avg", 3.50 if overhaul == "standard" else 14.50))
    tp_base_unit = float(preset.get("tp_base_unit", 24000))

    ultra_zero_hp_drain = bool(opts.get("ultra_zero_hp_drain", detected["ultra_zero_hp_drain"]))

    new_cat = copy.deepcopy(catalog)
    diff_rows: list[dict[str, Any]] = []
    global_warnings: list[dict[str, str]] = []
    alert_counts: dict[str, int] = {}

    if ultra_zero_hp_drain:
        global_warnings.append(
            {
                "code": "ULTRA_ZERO_HP_DRAIN_TOML",
                "severity": "warning",
                "message_en": "dmzultra-common.toml has zeroDmzHealthDrain = true — Kaioken HP drain will be neutralized in-game unless disabled in DMZ Ultra config.",
                "message_pt": "dmzultra-common.toml está com zeroDmzHealthDrain = true — o dreno de HP do Kaioken será anulado in-game se você não desativar isso na config do DMZ Ultra.",
            }
        )

    def _should_touch_form(r_id: str, fm: dict[str, Any]) -> bool:
        if scope_race not in ("", "all"):
            if scope_race == "universal" and r_id != "universal":
                return False
            if scope_race != "universal" and r_id.lower() != scope_race:
                return False
        if selected_ids is not None:
            fid = str(fm.get("id") or "")
            if fid not in selected_ids and f"{r_id}.{fid}" not in selected_ids:
                return False
        return True

    def _process_tree(race_id: str, tree_id: str, tree_obj: dict[str, Any], is_universal: bool) -> None:
        forms = tree_obj.get("formas") or []
        if not forms:
            return

        ordered = _sort_tree_forms_for_progression(forms)
        touched_forms = [f for f in ordered if _should_touch_form(race_id, f)]
        if not touched_forms:
            return

        skill_type = str(tree_obj.get("tipo_habilidade") or tree_obj.get("tipo") or tree_id)
        layer = classify_stack_layer(race_id, tree_id, skill_type, cfg_data)
        passive_factor = get_passive_factor(race_id, overhaul, tree_id, skill_type, cfg_data)
        arch = get_archetype_weights(race_id, tree_id, skill_type, cfg_data)
        pf_stat_divisor = math.sqrt(passive_factor)

        orig_snapshot: dict[str, dict[str, Any]] = {}
        orig_avgs: dict[str, float] = {}
        alerts_by_id: dict[str, list[str]] = {}
        tier_label_by_id: dict[str, str] = {}
        tree_max_orig = max(
            (_avg_combat_stat(f.get("multiplicadores_detalhados") or {}) for f in ordered),
            default=1.5,
        )

        n_stages = len(ordered)
        for idx, fm in enumerate(ordered):
            fid = str(fm.get("id") or "").lower()
            alerts_by_id[fid] = []
            mults = dict(fm.get("multiplicadores_detalhados") or {})
            drenos = dict(fm.get("drenos") or {})
            maestria = dict(fm.get("maestria") or {})

            orig_avg = _avg_combat_stat(mults)
            orig_ep = compute_effective_power(mults, passive_factor)
            orig_ki = parse_locale_float(drenos.get("energia_ki", 0.0), 0.0)
            orig_hp = parse_locale_float(drenos.get("vida", 0.0), 0.0)
            orig_mst_stat = parse_locale_float(maestria.get("mult_status_maestria_max", 1.5), 1.5)
            raw_tp_orig = fm.get("custo_tp_numerico")
            orig_tp = int(raw_tp_orig) if raw_tp_orig is not None else -1
            priceless_locked = _is_priceless_tp_locked(fm, cfg_data)

            orig_avgs[fid] = orig_avg
            orig_snapshot[fid] = {
                "avg": round(orig_avg, 3),
                "ep": orig_ep,
                "ki_drain": round(orig_ki, 4),
                "hp_drain": round(orig_hp, 4),
                "max_mastery_stat": round(orig_mst_stat, 3),
                "tp": orig_tp,
                "raw_tp_orig": raw_tp_orig,
                "priceless_locked": priceless_locked,
                "touched": _should_touch_form(race_id, fm),
            }

            if not orig_snapshot[fid]["touched"]:
                tier_label_by_id[fid] = f"T{int(fm.get('tier', fm.get('categoria_poder', 1)) or 1)}"
                continue

            spd_m = parse_locale_float(mults.get("velocidade_spd", 1.0), 1.0)
            atk_m = parse_locale_float(mults.get("velocidade_ataque", 1.0), 1.0)
            is_stackable = bool(drenos.get("acumulavel", True))

            autonomy_factor, auto_alerts = _compute_autonomy_factor(
                orig_ki, orig_hp, spd_m, atk_m, layer, cfg_data
            )
            alerts_by_id[fid].extend(auto_alerts)

            # ---- Compute target 4 combat stats by layer ----
            frac = (idx / max(1, n_stages - 1)) if n_stages > 1 else 0.5
            is_addon_t7_plus = False

            if layer == "burst":
                raw_target = (kaioken_lo + (kaioken_hi - kaioken_lo) * frac) * diff_mult_scale
                raw_target = max(1.05, raw_target)
                def_target = round(max(1.01, 1.0 + (raw_target - 1.0) * 0.45), 3)
                new_four = {
                    "forca_str": round(raw_target, 3),
                    "poder_ki_pwr": round(raw_target, 3),
                    "golpe_skp": round(raw_target, 3),
                    "defesa_def": def_target,
                }
                tier_label_by_id[fid] = "BURST"
                # Mandatory HP drain on burst forms
                base_hp = orig_hp if orig_hp > 0 else round(0.035 + frac * 0.215, 4)
                if orig_hp <= 0:
                    alerts_by_id[fid].append("KAIOKEN_NO_HP_DRAIN")
                drenos["vida"] = round(max(0.02, base_hp * diff_drain_scale), 4)
                drenos["energia_ki"] = round(max(0.0, orig_ki * diff_drain_scale), 4)

            elif layer == "overlay" and is_stackable:
                raw_target = (overlay_lo + (overlay_hi - overlay_lo) * frac) * diff_mult_scale
                raw_target = _clamp(raw_target, 1.05, overlay_hi * 1.15)
                new_four = {
                    "forca_str": round(raw_target, 3),
                    "poder_ki_pwr": round(raw_target, 3),
                    "golpe_skp": round(raw_target, 3),
                    "defesa_def": round(max(1.02, raw_target * 0.94), 3),
                }
                if orig_avg > (overlay_hi + 0.05):
                    alerts_by_id[fid].append("STACK_COMPRESSED")
                tier_label_by_id[fid] = "OVERLAY"
                if orig_ki < 0.0:
                    drenos["energia_ki"] = round(orig_ki, 4)
                elif orig_ki > 0.0:
                    drenos["energia_ki"] = round(min(ki_drain_cap, max(0.0, orig_ki * diff_drain_scale)), 4)
                else:
                    drenos["energia_ki"] = 0.0

            elif is_universal and str(tree_id).lower() == "ultimate":
                target_avg = ultimate_avg * autonomy_factor * diff_mult_scale
                new_four = _scale_four_stats(target_avg, arch, offense_def_penalty)
                tier_label_by_id[fid] = "ULTIMATE"
                drenos["energia_ki"] = 0.0
                drenos["vida"] = 0.0

            else:
                # Primary racial form OR non-stackable universal endgame form
                t_num, is_addon_t7_plus = _infer_primary_tier_num(
                    race_id,
                    tree_id,
                    fm,
                    idx,
                    n_stages,
                    max_tier_num,
                    cfg_data,
                    overhaul=overhaul,
                    normalize_minor_races=normalize_minor,
                    orig_max_avg_in_catalog=orig_max_avg,
                    race_max_orig_avg=orig_race_max_avg.get(str(race_id or "").strip().lower(), 0.0),
                    tree_max_orig_avg=tree_max_orig,
                )
                resolved_tnum, resolved_tkey, tier_base_mult = _pick_tier_entry(tier_table, t_num)
                tier_label_by_id[fid] = resolved_tkey

                # Quadratic parity: divide each combat stat by sqrt(PassiveFactor) so AvgOff * DEF scales by 1/PassiveFactor
                per_stat_target = (tier_base_mult / pf_stat_divisor) * autonomy_factor * diff_mult_scale
                new_four = _scale_four_stats(per_stat_target, arch, offense_def_penalty)

                # Trava 2: Flag Revamp scale uplift on addon T7+ forms
                if overhaul == "revamp" and is_addon_t7_plus and orig_avg < 18.0 and per_stat_target >= 18.5:
                    alerts_by_id[fid].append("REVAMP_SCALE_UPLIFTED")

                # Ki drain normalization (preserving intentional negative Ki drain like metal/metalcore!)
                if orig_ki < 0.0:
                    drenos["energia_ki"] = round(orig_ki, 4)
                elif orig_ki == 0.0:
                    drenos["energia_ki"] = 0.0
                else:
                    drenos["energia_ki"] = round(min(ki_drain_cap, max(0.0, orig_ki * diff_drain_scale)), 4)

                if orig_hp < 0.0:
                    drenos["vida"] = 0.0
                elif orig_hp > 0.0:
                    drenos["vida"] = round(max(0.0, orig_hp * diff_drain_scale), 4)

            # Write ONLY the 4 combat multipliers; strictly preserve Spd, AtkSpd, STM, VIT, ENE
            for k in COMBAT_STAT_KEYS:
                val = new_four[k]
                if not math.isfinite(val) or val <= 0.0:
                    val = 1.05
                mults[k] = round(val, 3)

            # ---- Mastery calibration (Section 2.4) ----
            if overhaul == "revamp":
                maestria["mult_status_maestria_max"] = 1.0
            else:
                max_m = parse_locale_float(maestria.get("maestria_maxima", 100.0), 100.0)
                if max_m <= 0.0 and orig_mst_stat <= 1.0:
                    maestria["mult_status_maestria_max"] = 1.0
                else:
                    maestria["mult_status_maestria_max"] = round(min(preset_max_mastery, max(1.0, preset_max_mastery)), 3)

            cur_cost_m = parse_locale_float(maestria.get("mult_custo_maestria_max", preset_cost_mult), preset_cost_mult)
            if cur_cost_m < 0.65 or cur_cost_m > 0.75:
                maestria["mult_custo_maestria_max"] = preset_cost_mult
            cur_inst = parse_locale_float(maestria.get("maestria_transf_instantanea", 40.0), 40.0)
            if cur_inst <= 0.0 and parse_locale_float(maestria.get("maestria_maxima", 100.0), 100.0) > 0.0:
                maestria["maestria_transf_instantanea"] = 40.0

            fm["multiplicadores_detalhados"] = mults
            fm["drenos"] = drenos
            fm["maestria"] = maestria

        # ---- Trava 1: Enforce monotonicity across the tree ----
        _enforce_tree_monotonicity(
            [f for f in ordered if orig_snapshot[str(f.get("id") or "").lower()]["touched"]],
            orig_avgs,
            passive_factor,
            alerts_by_id,
            min_step_ratio=1.08,
        )

        # ---- Finalize TP, derived fields, _dirty_fields, and diff preview rows ----
        for fm in ordered:
            fid = str(fm.get("id") or "").lower()
            snap = orig_snapshot[fid]
            if not snap["touched"]:
                continue

            mults = fm["multiplicadores_detalhados"]
            drenos = fm["drenos"]
            maestria = fm["maestria"]

            # Recalculate TP only for purchasable forms (preserve priceless/locked: <= 0, None, >= threshold, sentinel, lv >= 99!)
            orig_tp = snap["tp"]
            if snap.get("priceless_locked"):
                alerts_by_id[fid].append("PRICELESS_TP_LOCKED")
            elif orig_tp > 0:
                avg_now = _avg_combat_stat(mults)
                if layer == "burst":
                    raw_tp = int(round((avg_now - 1.0) * (140000 if overhaul == "standard" else 90000) / 1000.0)) * 1000
                    new_tp = max(3000, raw_tp)
                elif layer == "overlay" and bool(drenos.get("acumulavel", True)):
                    raw_tp = int(round((avg_now - 1.0) * 180000 / 1000.0)) * 1000
                    new_tp = max(15000, raw_tp)
                else:
                    raw_tp = int(round((avg_now * tp_base_unit) / 1000.0)) * 1000
                    new_tp = max(5000, raw_tp)
                fm["custo_tp_numerico"] = new_tp
                fm["custo_tp"] = format_tp_display(new_tp)

            # Derived metadata & _dirty_fields (never touches visual/shaders!)
            fm["multiplicador_numerico_base"] = mults["forca_str"]
            fm["multiplicador_bp"] = format_bp_string(mults)
            scale_benchmarks = get_scale_tier_benchmarks(overhaul, data=cfg_data)
            pinfo = compute_power_tier(fm, tier_benchmarks=scale_benchmarks)
            fm["poder_base_original"] = pinfo["base_sum"]
            fm["categoria_poder"] = pinfo["tier"]
            fm["tier"] = pinfo["tier"]
            fm["tier_label"] = pinfo["tier_label"]
            fm["tier_rank_score"] = pinfo["rank_score"]

            dirty = set(str(x) for x in fm.get("_dirty_fields", []) if x)
            dirty.update(
                {
                    *([] if snap.get("priceless_locked") else ["custo_tp_numerico"]),
                    *(f"multiplicadores_detalhados.{k}" for k in COMBAT_STAT_KEYS),
                    "drenos.energia_ki",
                    "drenos.vida",
                    "drenos.acumulavel",
                    "maestria.mult_status_maestria_max",
                    "maestria.mult_custo_maestria_max",
                    "maestria.maestria_transf_instantanea",
                }
            )
            fm["_dirty_fields"] = sorted(dirty)

            new_avg = round(_avg_combat_stat(mults), 3)
            new_ep = compute_effective_power(mults, passive_factor)
            alerts = list(dict.fromkeys(alerts_by_id[fid]))
            for al in alerts:
                alert_counts[al] = alert_counts.get(al, 0) + 1

            diff_rows.append(
                {
                    "race": race_id,
                    "tree": tree_id,
                    "form_id": str(fm.get("id") or ""),
                    "form_name": str(fm.get("nome") or fm.get("id") or ""),
                    "skill_level": int(fm.get("nivel_habilidade", 1) or 0),
                    "layer": layer,
                    "tier_key": tier_label_by_id.get(fid, ""),
                    "passive_factor": passive_factor,
                    "old_avg": snap["avg"],
                    "new_avg": new_avg,
                    "old_ep": snap["ep"],
                    "new_ep": new_ep,
                    "old_ki_drain": snap["ki_drain"],
                    "new_ki_drain": round(float(drenos.get("energia_ki", 0.0)), 4),
                    "old_hp_drain": snap["hp_drain"],
                    "new_hp_drain": round(float(drenos.get("vida", 0.0)), 4),
                    "old_max_mastery": snap["max_mastery_stat"],
                    "new_max_mastery": round(float(maestria.get("mult_status_maestria_max", 1.0)), 3),
                    "old_tp": orig_tp,
                    "new_tp": int(fm.get("custo_tp_numerico")) if fm.get("custo_tp_numerico") is not None else orig_tp,
                    "priceless_tp_locked": bool(snap.get("priceless_locked")),
                    "alerts": alerts,
                }
            )

    for r_id, r_obj in (new_cat.get("racas") or {}).items():
        if not isinstance(r_obj, dict):
            continue
        for t_id, t_obj in (r_obj.get("arvores_de_transformacao") or {}).items():
            if isinstance(t_obj, dict):
                _process_tree(r_id, t_id, t_obj, is_universal=False)
        _sync_shared_slot_tp(r_obj, cfg_data)
        # Re-sync diff_rows TP after shared slot synchronization
        tp_lookup = {}
        for t_id, t_obj in (r_obj.get("arvores_de_transformacao") or {}).items():
            for fm in t_obj.get("formas") or []:
                raw_val = fm.get("custo_tp_numerico")
                tp_lookup[(r_id, t_id, str(fm.get("id") or ""))] = int(raw_val) if raw_val is not None else -1
        for row in diff_rows:
            k_tp = (row["race"], row["tree"], row["form_id"])
            if k_tp in tp_lookup:
                row["new_tp"] = tp_lookup[k_tp]

    for g_id, g_obj in (new_cat.get("formas_universais_e_stack") or {}).items():
        if isinstance(g_obj, dict):
            _process_tree("universal", g_id, g_obj, is_universal=True)

    # Final pass: recompute scale-aware T1..T10 badges using the actual post-balance catalog ceiling
    post_all_forms = _iter_catalog_forms(new_cat)
    post_max_avg4 = max(
        (_avg_combat_stat(fm.get("multiplicadores_detalhados") or {}) for _, _, _, fm in post_all_forms),
        default=0.0,
    )
    final_benchmarks = get_scale_tier_benchmarks(overhaul, catalog_max_avg4=post_max_avg4, data=cfg_data)
    for _, _, _, fm in post_all_forms:
        pinfo = compute_power_tier(fm, tier_benchmarks=final_benchmarks)
        fm["poder_base_original"] = pinfo["base_sum"]
        fm["categoria_poder"] = pinfo["tier"]
        fm["tier"] = pinfo["tier"]
        fm["tier_label"] = pinfo["tier_label"]
        fm["tier_rank_score"] = pinfo["rank_score"]

    report = {
        "ok": True,
        "roster": roster,
        "overhaul": overhaul,
        "difficulty": difficulty,
        "preset_key": preset_key,
        "preset_label": preset.get("label", preset_key),
        "preset_label_pt": preset.get("label_pt", preset.get("label", preset_key)),
        "normalize_minor_and_crossover_races": normalize_minor,
        "ultra_zero_hp_drain": ultra_zero_hp_drain,
        "total_forms_evaluated": len(diff_rows),
        "alert_counts": alert_counts,
        "global_warnings": global_warnings,
        "diffs": diff_rows,
    }
    return new_cat, report


def preview_smart_balance(
    catalog: dict[str, Any],
    config: dict[str, Any] | None = None,
    *,
    installed_addons: list[dict[str, Any]] | None = None,
    dmz_config_dir: str | None = None,
) -> dict[str, Any]:
    """Simulate Smart Auto-Balance without mutating the catalog and return the full diff report."""
    _, report = _run_smart_balance_pipeline(
        catalog,
        config,
        installed_addons=installed_addons,
        dmz_config_dir=dmz_config_dir,
    )
    return report


def apply_smart_balance(
    catalog: dict[str, Any],
    config: dict[str, Any] | None = None,
    *,
    installed_addons: list[dict[str, Any]] | None = None,
    dmz_config_dir: str | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Immutably apply Smart Auto-Balance and return `(new_catalog, report)`."""
    return _run_smart_balance_pipeline(
        catalog,
        config,
        installed_addons=installed_addons,
        dmz_config_dir=dmz_config_dir,
    )


__all__ = [
    "COMBAT_STAT_KEYS",
    "apply_smart_balance",
    "auto_detect_balance_profile",
    "classify_stack_layer",
    "compute_effective_power",
    "get_archetype_weights",
    "get_passive_factor",
    "get_race_profile_key",
    "get_scale_tier_benchmarks",
    "load_balance_engine_data",
    "preview_smart_balance",
    "read_revamp_form_mitigation",
    "read_ultra_zero_hp_drain_flag",
    "resolve_preset_key",
]
