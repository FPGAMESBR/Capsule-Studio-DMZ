"""Persistence and modpack I/O routines for Dragon Mine Z transformations.

Handles reading/writing exported JSON catalogs and applying edits back into
DragonMineZ config files (`character.json`, `races/<race>/forms/*.json`,
`forms/*.json`, and `skills.json`) with automatic timestamped backups.
"""

from __future__ import annotations

import copy
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
from typing import Any
import zipfile

from dmz_form_editor_core import (
    CUSTOM_FORM_NAMES,
    MASTER_FRIENDLY_NAMES,
    MAX_SHARE_CODE_JSON_DEPTH,
    RACE_FRIENDLY_NAMES,
    _build_form_entry,
    _check_forbidden_identifier,
    _convert_english_export_form,
    _deserialize_race_defaults_from_export,
    _is_english_export_form_dict,
    _normalize_loaded_entry,
    _reject_non_finite_json_constant,
    _sanitize_imported_race_stats,
    _sanitize_tree_filename,
    _validate_json_structure,
    default_allowed_roots,
    detect_addon_origin,
    infer_master_for_form,
    resolve_race_friendly_name,
    validate_allowed_path,
)
from dmz_form_editor_sagas import extract_modpack_sagas

IGNORED_SUBDIRS = {
    "oldbackup",
    ".kaipath-recovery",
    "backups",
    "old_backups",
    "dmzultra/backups",
    "backups_editor",
}

IGNORED_EXTENSIONS = (
    ".dmzultra_hash",
    ".dmzultra_free",
    ".dmzultra_rev",
    ".dmzultra_mutant",
    ".dmzultra_beast_look4",
    ".dmzultra_defaulthairtype",
    ".pre-metadata-recovery-backup",
    ".pre-race-visual-backup",
    ".pre-race-rose-backup",
    ".bak",
    ".disabled",
    ".tmp",
)


IGNORED_FILENAMES = {
    "stats.json",
    "character.json",
    "settings.json",
    "skills.json",
    "todas_as_transformacoes.json",
}


def is_valid_form_json_file(fname: str) -> bool:
    """Strictly filter auxiliary and backup mod files, matching only valid form JSONs."""
    bname = os.path.basename(fname).lower()
    if bname.startswith("."):
        return False
    if not bname.endswith(".json"):
        return False
    if bname in IGNORED_FILENAMES:
        return False
    if any(bname.endswith(ext) for ext in IGNORED_EXTENSIONS):
        return False
    if ".pre-" in bname and "-backup" in bname:
        return False
    if ".dmzultra_" in bname:
        return False
    return True


def get_backups_dir() -> str:
    """Return local studio backups directory, resolving via sys.executable when frozen."""
    if getattr(sys, "frozen", False):
        base_dir = os.path.dirname(sys.executable)
    else:
        base_dir = os.path.dirname(os.path.abspath(__file__))
    b_dir = os.path.join(base_dir, "backups")
    os.makedirs(b_dir, exist_ok=True)
    return b_dir


def _instance_slug_from_dmz_root(dmz_root: str) -> str:
    """Derive a clean slug for the instance or modpack folder."""
    p = Path(dmz_root).resolve()
    candidates = [p.parent.parent.name, p.parent.name, p.name]
    for cand in candidates:
        low = cand.lower()
        if low and low not in ("config", "dragonminez", "races", "forms"):
            slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", cand).strip("_")
            if slug:
                return slug[:48]
    return "modpack_dmz"


def ensure_original_restore_point(
    files_to_backup: list[str],
    dmz_root: str,
    backups_dir: str | None = None,
) -> str | None:
    """Mirror untouched original modpack files into `backups/ultimo_original_<instance>/`
    before the first edit of each file so 'Restaurar Original' can revert 100% cleanly.
    """
    existing_files = [f for f in files_to_backup if os.path.isfile(f)]
    if not existing_files:
        return None
    b_dir = backups_dir or get_backups_dir()
    slug = _instance_slug_from_dmz_root(dmz_root)
    mirror_dir = os.path.join(b_dir, f"ultimo_original_{slug}")
    os.makedirs(mirror_dir, exist_ok=True)
    for fpath in existing_files:
        try:
            rel = os.path.relpath(fpath, dmz_root)
        except ValueError:
            rel = os.path.basename(fpath)
        if rel.startswith(".."):
            rel = os.path.basename(fpath)
        dest = os.path.join(mirror_dir, rel)
        if not os.path.isfile(dest):
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(fpath, "rb") as src_fh, open(dest, "wb") as dst_fh:
                dst_fh.write(src_fh.read())
            hash_src = f"{fpath}.dmzultra_hash"
            if os.path.isfile(hash_src):
                with open(hash_src, "rb") as hs, open(f"{dest}.dmzultra_hash", "wb") as hd:
                    hd.write(hs.read())
    return mirror_dir


def restore_original_modpack(
    dmz_config_dir: str,
    backup_zip: str | None = None,
    allowed_roots: list[str] | None = None,
) -> dict[str, Any]:
    """Restore modpack files from `backups/ultimo_original_<instance>/` or a backup `.zip`,
    recalculating `.dmzultra_hash` SHA-256 for every restored file.
    """
    roots = (
        allowed_roots
        if allowed_roots is not None
        else [dmz_config_dir, *default_allowed_roots()]
    )
    safe_dmz = validate_allowed_path(dmz_config_dir, allowed_roots=roots)
    b_dir = get_backups_dir()
    slug = _instance_slug_from_dmz_root(safe_dmz)
    mirror_dir = os.path.join(b_dir, f"ultimo_original_{slug}")
    restored_count = 0
    source_used = ""

    if backup_zip:
        cand_zip = backup_zip if os.path.isabs(backup_zip) else os.path.join(b_dir, os.path.basename(backup_zip))
        if os.path.isfile(cand_zip):
            with zipfile.ZipFile(cand_zip, "r") as zf:
                for member in zf.namelist():
                    if ".." in member or member.startswith("/"):
                        continue
                    target = validate_allowed_path(
                        os.path.join(safe_dmz, member), allowed_roots=[safe_dmz]
                    )
                    raw_bytes = zf.read(member)
                    try:
                        parsed = json.loads(raw_bytes.decode("utf-8"))
                        atomic_save_json(target, parsed)
                    except Exception:
                        os.makedirs(os.path.dirname(target), exist_ok=True)
                        with open(target, "wb") as fh:
                            fh.write(raw_bytes)
                    restored_count += 1
            source_used = cand_zip

    if restored_count == 0 and os.path.isdir(mirror_dir):
        for root_p, _, files in os.walk(mirror_dir):
            for fn in files:
                if fn.endswith(".dmzultra_hash"):
                    continue
                src_full = os.path.join(root_p, fn)
                rel = os.path.relpath(src_full, mirror_dir)
                target = validate_allowed_path(
                    os.path.join(safe_dmz, rel), allowed_roots=[safe_dmz]
                )
                try:
                    with open(src_full, "r", encoding="utf-8") as fh:
                        parsed = json.load(fh)
                    atomic_save_json(target, parsed)
                    restored_count += 1
                except Exception:
                    continue
        source_used = mirror_dir

    if restored_count == 0:
        zips = list_backups()
        if zips:
            latest_zip = zips[0]["path"]
            with zipfile.ZipFile(latest_zip, "r") as zf:
                for member in zf.namelist():
                    if ".." in member or member.startswith("/"):
                        continue
                    target = validate_allowed_path(
                        os.path.join(safe_dmz, member), allowed_roots=[safe_dmz]
                    )
                    raw_bytes = zf.read(member)
                    try:
                        parsed = json.loads(raw_bytes.decode("utf-8"))
                        atomic_save_json(target, parsed)
                        restored_count += 1
                    except Exception:
                        continue
            source_used = latest_zip

    return {
        "ok": restored_count > 0,
        "arquivos_restaurados": restored_count,
        "origem_restauracao": source_used,
        "caminho_modpack": safe_dmz,
    }


def prune_old_backups(backups_dir: str, max_keep: int = 30) -> None:
    """Keep only the latest N .zip backup archives, removing older ones."""
    if not os.path.isdir(backups_dir):
        return
    zips = [
        os.path.join(backups_dir, f)
        for f in os.listdir(backups_dir)
        if f.lower().endswith(".zip")
    ]
    zips.sort(key=os.path.getmtime, reverse=True)
    for old_zip in zips[max_keep:]:
        try:
            os.remove(old_zip)
        except OSError:
            pass


def list_backups() -> list[dict[str, Any]]:
    """List all available local backups ordered by timestamp (newest first)."""
    b_dir = get_backups_dir()
    if not os.path.isdir(b_dir):
        return []
    items: list[dict[str, Any]] = []
    for fname in sorted(os.listdir(b_dir), reverse=True):
        if fname.lower().endswith(".zip"):
            fpath = os.path.join(b_dir, fname)
            try:
                st = os.stat(fpath)
                iso_str = datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M:%S")
                items.append({
                    "filename": fname,
                    "path": fpath,
                    "size_bytes": st.st_size,
                    "size_kb": round(st.st_size / 1024, 1),
                    "created_at": iso_str,
                    "created_iso": iso_str,
                })
            except OSError:
                continue
    return items


def create_modpack_backup_zip(
    files_to_backup: list[str],
    dmz_root: str,
    backups_dir: str | None = None,
) -> str | None:
    """Create a compressed .zip archive of files before modifying modpack."""
    existing_files = [f for f in files_to_backup if os.path.isfile(f)]
    if not existing_files:
        return None
    b_dir = backups_dir or get_backups_dir()
    os.makedirs(b_dir, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    zip_path = os.path.join(b_dir, f"backup_{stamp}.zip")

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for fpath in existing_files:
            rel = os.path.relpath(fpath, dmz_root)
            zf.write(fpath, arcname=rel)

    prune_old_backups(b_dir, max_keep=30)
    return zip_path


def atomic_save_json(target_path: str, data: Any, indent: int = 2) -> None:
    """Safely write JSON to a .tmp file first, flush, fsync, and atomic os.replace.
    Also synchronizes .dmzultra_hash SHA-256 for dmzultra compatibility.
    """
    tmp_path = f"{target_path}.tmp"
    parent = os.path.dirname(target_path)
    if parent:
        os.makedirs(parent, exist_ok=True)
    with open(tmp_path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=indent, ensure_ascii=False)
        fh.flush()
        try:
            os.fsync(fh.fileno())
        except OSError:
            pass
    os.replace(tmp_path, target_path)

    # If target has a corresponding .dmzultra_hash or is dmzultra-related, update hash!
    hash_file = f"{target_path}.dmzultra_hash"
    if os.path.isfile(hash_file) or "dmzultra" in target_path.lower():
        with open(target_path, "rb") as fh:
            h = hashlib.sha256(fh.read()).hexdigest().lower()
        hash_tmp = f"{hash_file}.tmp"
        with open(hash_tmp, "w", encoding="utf-8") as fh:
            fh.write(h)
            fh.flush()
            try:
                os.fsync(fh.fileno())
            except OSError:
                pass
        os.replace(hash_tmp, hash_file)


def _load_mod_translations(instance_dir: str | None) -> dict[str, str]:
    if not instance_dir or not os.path.isdir(instance_dir):
        return {}
    en_merged: dict[str, str] = {}
    pt_fallback: dict[str, str] = {}
    ultra_form_names: dict[str, str] = {}
    mods_dir = os.path.join(instance_dir, "mods")
    if not os.path.isdir(mods_dir):
        return {}

    for fname in sorted(os.listdir(mods_dir)):
        if not fname.lower().endswith(".jar"):
            continue
        jar_path = os.path.join(mods_dir, fname)
        try:
            with zipfile.ZipFile(jar_path, "r") as zf:
                for member in zf.namelist():
                    if member.endswith("en_us.json"):
                        try:
                            data = json.loads(zf.read(member))
                            if isinstance(data, dict):
                                en_merged.update(data)
                        except (json.JSONDecodeError, UnicodeDecodeError):
                            continue
                    elif member.endswith("pt_br.json"):
                        try:
                            data = json.loads(zf.read(member))
                            if isinstance(data, dict):
                                pt_fallback.update(data)
                        except (json.JSONDecodeError, UnicodeDecodeError):
                            continue
                    elif member == "assets/dmzultra/form_names.json":
                        try:
                            fn_doc = json.loads(zf.read(member))
                            if isinstance(fn_doc, dict) and isinstance(fn_doc.get("forms"), dict):
                                for fk, fv in fn_doc["forms"].items():
                                    if isinstance(fv, str) and fv.strip():
                                        ultra_form_names[f"__dmzultra_form__.{str(fk).lower()}"] = fv.strip()
                        except (json.JSONDecodeError, UnicodeDecodeError):
                            continue
        except (OSError, zipfile.BadZipFile):
            continue

    # Canonical English takes priority over pt_br fallback so EN mode never leaks PT names
    merged: dict[str, str] = dict(pt_fallback)
    merged.update(en_merged)
    merged.update(ultra_form_names)
    return merged


def _resolve_display_name(
    translations: dict[str, str], race: str, group: str, form_id: str
) -> str:
    keys = (
        f"race.dragonminez.{race}.form.{group}.{form_id}",
        f"race.dragonminez.{race}.form.{form_id}",
        f"race.dragonminez.stack.form.{group}.{form_id}",
        f"race.dragonminez.stack.form.{form_id}",
        f"form.dragonminez.{form_id}",
        f"skill.dragonminez.{form_id}",
        f"__dmzultra_form__.{group.lower()}.{form_id.lower()}",
        f"__dmzultra_form__.{form_id.lower()}",
    )
    for key in keys:
        if key in translations:
            return re.sub(r"§[0-9a-fk-or]", "", str(translations[key])).strip()
    if form_id in CUSTOM_FORM_NAMES:
        return CUSTOM_FORM_NAMES[form_id]
    return form_id.replace("_", " ").replace("-", " ").title()


def _resolve_tp_and_master(
    char_costs: dict[str, Any],
    global_skills: dict[str, Any],
    form_type: str,
    stem: str,
    form_id: str,
    level: int,
    skill_offerings: dict[str, list[str]] | None = None,
) -> tuple[int, bool, str, str]:
    found_masters: list[str] = []
    if skill_offerings:
        keys_to_check = {k for k in (form_type, stem, form_id) if k}
        for m_id, m_skills in skill_offerings.items():
            if keys_to_check.intersection(m_skills):
                found_masters.append(m_id)

    buy_from_master = len(found_masters) > 0
    mestre_id = ", ".join(found_masters)
    mestre_nomes = [MASTER_FRIENDLY_NAMES.get(m, m.title()) for m in found_masters]
    mestre_nome = " / ".join(mestre_nomes)

    for key in (form_type, stem, form_id):
        if key and key in char_costs:
            entry = char_costs[key]
            if isinstance(entry, dict):
                if "buyFromMaster" in entry:
                    buy_from_master = bool(entry.get("buyFromMaster", False))
                prices = entry.get("prices", [])
            else:
                prices = entry if isinstance(entry, list) else []
            if level == 0:
                return 0, buy_from_master, mestre_id, mestre_nome
            if 0 < level <= len(prices):
                val = int(prices[level - 1])
                if buy_from_master and not mestre_nome:
                    inf_id, inf_nome = infer_master_for_form(stem, form_id, form_type)
                    if inf_id:
                        mestre_id, mestre_nome = inf_id, inf_nome
                return (-1 if val < 0 else val), buy_from_master, mestre_id, mestre_nome

    if level == 0:
        return 0, buy_from_master, mestre_id, mestre_nome

    for key in (form_type, stem, form_id):
        if key and key in global_skills:
            costs = global_skills[key].get("costs", [])
            if 0 < level <= len(costs):
                val = int(costs[level - 1])
                if buy_from_master and not mestre_nome:
                    inf_id, inf_nome = infer_master_for_form(stem, form_id, form_type)
                    if inf_id:
                        mestre_id, mestre_nome = inf_id, inf_nome
                return (-1 if val < 0 else val), buy_from_master, mestre_id, mestre_nome

    if buy_from_master and not mestre_nome:
        inf_id, inf_nome = infer_master_for_form(stem, form_id, form_type)
        if inf_id:
            mestre_id, mestre_nome = inf_id, inf_nome

    return -1, buy_from_master, mestre_id, mestre_nome


def _normalize_hex_str(raw: Any) -> str:
    """Normalize a hex color string without mutating empty values."""
    val = str(raw or "").strip()
    if val and not val.startswith("#") and len(val) in (3, 6, 8):
        return "#" + val
    return val


def _normalize_race_defaults(cdoc: dict[str, Any]) -> dict[str, Any]:
    """Extract normalized visual and body defaults from character.json (full DMZ 2.2.1 coverage)."""
    if not isinstance(cdoc, dict):
        cdoc = {}
    raw_ms = cdoc.get("defaultModelScaling")
    if isinstance(raw_ms, (list, tuple)) and len(raw_ms) >= 3:
        ms_vec = [round(float(raw_ms[i]), 4) for i in range(3)]
    else:
        ms_vec = [0.9375, 0.9375, 0.9375]
    raw_hb = cdoc.get("headBones")
    head_bones = [str(x).strip() for x in raw_hb if str(x).strip()] if isinstance(raw_hb, list) else ["hair"]
    aura_3d = copy.deepcopy(cdoc.get("aura3DStyle")) if isinstance(cdoc.get("aura3DStyle"), dict) else {}
    return {
        "custom_model": str(cdoc.get("customModel") or ""),
        "body_type": int(cdoc.get("defaultBodyType") or 0),
        "hair_type": int(cdoc.get("defaultHairType") or 0),
        "hair_color": _normalize_hex_str(cdoc.get("defaultHairColor")),
        "eyes_type": int(cdoc.get("defaultEyesType") or 0),
        "nose_type": int(cdoc.get("defaultNoseType") or 0),
        "mouth_type": int(cdoc.get("defaultMouthType") or 0),
        "tattoo_type": int(cdoc.get("defaultTattooType") or 0),
        "cor_pele": _normalize_hex_str(cdoc.get("defaultBodyColor")),
        "cor_pele_2": _normalize_hex_str(cdoc.get("defaultBodyColor2")),
        "cor_pele_3": _normalize_hex_str(cdoc.get("defaultBodyColor3")),
        "cor_olho_1": _normalize_hex_str(cdoc.get("defaultEye1Color")),
        "cor_olho_2": _normalize_hex_str(cdoc.get("defaultEye2Color")),
        "cor_aura": _normalize_hex_str(cdoc.get("defaultAuraColor")),
        "has_gender": bool(cdoc.get("hasGender", True)),
        "has_tail": bool(cdoc.get("hasSaiyanTail", False)),
        "is_layered": bool(cdoc.get("isLayered", True)),
        "use_vanilla_skin": bool(cdoc.get("useVanillaSkin", False)),
        "head_bones": head_bones,
        "default_model_scaling": ms_vec,
        "racial_skill": str(cdoc.get("racialSkill") or ""),
        "aura_type": str(cdoc.get("auraType") or "kakarot"),
        "aura_type_3d": str(cdoc.get("auraType3D") or "userPreference"),
        "aura_3d_style": aura_3d,
        "slim_body_types": list(cdoc.get("slimBodyTypes")) if isinstance(cdoc.get("slimBodyTypes"), list) else [],
    }


def _read_race_entry(
    races_dir: str,
    race: str,
    global_skills: dict[str, Any],
    translations: dict[str, str],
    skill_offerings: dict[str, list[str]] | None = None,
) -> tuple[dict[str, Any], int]:
    char_path = os.path.join(races_dir, race, "character.json")
    char_costs: dict[str, Any] = {}
    explicit_form_lines: list[str] = []
    preferred_order: list[str] = []
    race_defaults: dict[str, Any] = _normalize_race_defaults({})
    if os.path.isfile(char_path):
        try:
            with open(char_path, "r", encoding="utf-8") as fh:
                cdoc = json.load(fh)
                char_costs = cdoc.get("formSkillsCosts", {})
                raw_lines = cdoc.get("formLines")
                explicit_form_lines = list(raw_lines) if isinstance(raw_lines, list) else []
                preferred_order = explicit_form_lines or list(char_costs.keys())
                race_defaults = _normalize_race_defaults(cdoc)
        except Exception:
            char_costs = {}

    r_forms_dir = os.path.join(races_dir, race, "forms")
    trees: dict[str, Any] = {}
    race_count = 0

    stats_path = os.path.join(races_dir, race, "stats.json")
    race_stats: dict[str, Any] = {}
    if os.path.isfile(stats_path):
        try:
            with open(stats_path, "r", encoding="utf-8") as fh:
                race_stats = json.load(fh)
        except Exception:
            race_stats = {}

    if os.path.isdir(r_forms_dir):
        raw_fnames = [fn for fn in os.listdir(r_forms_dir) if is_valid_form_json_file(fn)]
        file_meta: dict[str, tuple[dict[str, Any], str, int, float]] = {}
        for fn in raw_fnames:
            stem = fn[:-5]
            fpath = os.path.join(r_forms_dir, fn)
            try:
                with open(fpath, "r", encoding="utf-8") as fh:
                    fdata = json.load(fh)
            except (OSError, json.JSONDecodeError):
                continue
            ftype = str(fdata.get("formType") or stem)
            forms_dict = fdata.get("forms", {})
            if not isinstance(forms_dict, dict):
                continue
            tier_vals: list[int] = []
            sum_vals: list[float] = []
            for fp in forms_dict.values():
                if not isinstance(fp, dict):
                    continue
                s6 = (
                    float(fp.get("strMultiplier", 1.0))
                    + float(fp.get("skpMultiplier", 1.0))
                    + float(fp.get("defMultiplier", 1.0))
                    + float(fp.get("vitMultiplier", 1.0))
                    + float(fp.get("pwrMultiplier", 1.0))
                    + float(fp.get("eneMultiplier", 1.0))
                )
                t_val = 1 if s6 < 10.0 else min(10, int(s6 // 10.0) + 1)
                tier_vals.append(t_val)
                sum_vals.append(s6)
            min_tier = min(tier_vals) if tier_vals else 99
            avg_sum = (sum(sum_vals) / len(sum_vals)) if sum_vals else 9999.0
            file_meta[fn] = (fdata, ftype, min_tier, avg_sum)

        def _sort_fnames(fn: str) -> tuple[int, int, int, float, int, str]:
            stem = fn[:-5]
            _, ftype, min_tier, avg_sum = file_meta[fn]
            explicit_idx = (
                explicit_form_lines.index(stem)
                if explicit_form_lines and stem in explicit_form_lines
                else (
                    explicit_form_lines.index(ftype)
                    if explicit_form_lines and ftype in explicit_form_lines
                    else 9999
                )
            )
            pref_idx = 9999
            if preferred_order:
                if stem in preferred_order:
                    pref_idx = preferred_order.index(stem)
                elif ftype in preferred_order:
                    pref_idx = preferred_order.index(ftype)
            is_primary = 0 if (ftype == "superforms" or "super" in stem.lower() or "evolution" in stem.lower()) else 1
            return (explicit_idx, min_tier, is_primary, avg_sum, pref_idx, stem)

        for fname in sorted(file_meta.keys(), key=_sort_fnames):
            stem = fname[:-5]
            fdata, ftype, _, _ = file_meta[fname]
            forms_dict = fdata.get("forms", {})

            tree_forms: list[dict[str, Any]] = []
            for form_id, fprops in forms_dict.items():
                lvl = int(fprops.get("unlockOnSkillLevel", 1))
                tp_num, buy_master, m_id, m_nome = _resolve_tp_and_master(
                    char_costs,
                    global_skills,
                    ftype,
                    stem,
                    form_id,
                    lvl,
                    skill_offerings=skill_offerings,
                )
                disp = _resolve_display_name(translations, race, stem, form_id)
                tree_forms.append(
                    _build_form_entry(
                        form_id=form_id,
                        display_name=disp,
                        group_key=stem,
                        form_type=ftype,
                        level=lvl,
                        tp_num=tp_num,
                        buy_from_master=buy_master,
                        fprops=fprops,
                        is_universal=False,
                        race_id=race,
                        mestre=m_id,
                        mestre_nome=m_nome,
                    )
                )
                race_count += 1

            if tree_forms:
                # Ordena estágios pela progressão in-game (lv1..N) e desempata por Tier T1..T10
                tree_forms.sort(
                    key=lambda f: (
                        int(f.get("nivel_habilidade", 1)) if int(f.get("nivel_habilidade", 0)) > 0 else 9999,
                        int(f.get("categoria_poder", 1)),
                        float(f.get("poder_base_original", 6.0)),
                        str(f.get("id", "")),
                    )
                )
                trees[stem] = {
                    "arquivo": fname,
                    "tipo_habilidade": ftype,
                    "total_formas": len(tree_forms),
                    "formas": tree_forms,
                }

    race_payload = {
        "id_raca": race,
        "nome_exibicao": resolve_race_friendly_name(race, "pt"),
        "nome_exibicao_pt": resolve_race_friendly_name(race, "pt"),
        "nome_exibicao_en": resolve_race_friendly_name(race, "en"),
        "total_formas": race_count,
        "total_arvores": len(trees),
        "arvores_de_transformacao": trees,
        "stats": race_stats,
        "defaults": race_defaults,
    }
    return race_payload, race_count


def load_catalog_from_modpack(
    dmz_config_dir: str,
    instance_dir: str | None = None,
    allowed_roots: list[str] | None = None,
) -> dict[str, Any]:
    """Read live DragonMineZ config files and return a rich catalog dict."""
    roots = (
        allowed_roots
        if allowed_roots is not None
        else [dmz_config_dir, *default_allowed_roots()]
    )
    safe_dmz = validate_allowed_path(dmz_config_dir, allowed_roots=roots)
    inferred_instance = instance_dir or os.path.dirname(os.path.dirname(safe_dmz))
    translations = _load_mod_translations(inferred_instance)

    skills_path = os.path.join(safe_dmz, "skills.json")
    global_skills: dict[str, Any] = {}
    skill_offerings: dict[str, list[str]] = {}
    if os.path.isfile(skills_path):
        with open(skills_path, "r", encoding="utf-8") as fh:
            raw_s = json.load(fh)
            global_skills = raw_s.get("skills", {})
            skill_offerings = raw_s.get("skillOfferings", {})

    races_dir = os.path.join(safe_dmz, "races")
    races = (
        sorted(
            d
            for d in os.listdir(races_dir)
            if os.path.isdir(os.path.join(races_dir, d)) and d.lower() not in IGNORED_SUBDIRS
        )
        if os.path.isdir(races_dir)
        else []
    )

    racas_map: dict[str, Any] = {}
    total_forms = 0
    for race in races:
        race_payload, count = _read_race_entry(
            races_dir, race, global_skills, translations, skill_offerings=skill_offerings
        )
        racas_map[race] = race_payload
        total_forms += count

    global_forms_dir = os.path.join(safe_dmz, "forms")
    universal_map: dict[str, Any] = {}
    if os.path.isdir(global_forms_dir):
        for fname in sorted(os.listdir(global_forms_dir)):
            if not is_valid_form_json_file(fname):
                continue
            stem = fname[:-5]
            fpath = os.path.join(global_forms_dir, fname)
            try:
                with open(fpath, "r", encoding="utf-8") as fh:
                    fdata = json.load(fh)
            except (OSError, json.JSONDecodeError):
                continue

            ftype = str(fdata.get("formType") or stem)
            forms_dict = fdata.get("forms", {})
            if not isinstance(forms_dict, dict):
                continue

            u_forms: list[dict[str, Any]] = []
            for form_id, fprops in forms_dict.items():
                lvl = int(fprops.get("unlockOnSkillLevel", 1))
                tp_num, buy_master, m_id, m_nome = _resolve_tp_and_master(
                    {},
                    global_skills,
                    ftype,
                    stem,
                    form_id,
                    lvl,
                    skill_offerings=skill_offerings,
                )
                disp = _resolve_display_name(translations, "stack", stem, form_id)
                u_forms.append(
                    _build_form_entry(
                        form_id=form_id,
                        display_name=disp,
                        group_key=stem,
                        form_type=ftype,
                        level=lvl,
                        tp_num=tp_num,
                        buy_from_master=buy_master,
                        fprops=fprops,
                        is_universal=True,
                        race_id="universal",
                        mestre=m_id,
                        mestre_nome=m_nome,
                    )
                )

            if u_forms:
                u_forms.sort(
                    key=lambda f: (
                        int(f.get("nivel_habilidade", 1)) if int(f.get("nivel_habilidade", 1)) >= 0 else 9999,
                        int(f.get("categoria_poder", 1)),
                        float(f.get("poder_base_original", 6.0)),
                        str(f.get("id", "")),
                    )
                )
                universal_map[stem] = {
                    "arquivo": fname,
                    "tipo": ftype,
                    "formas": u_forms,
                }

    dmz_engine_config: dict[str, Any] = {
        "baseline_form_drain": 80.0,
        "vit_curve_knee": 100000.0,
        "def_curve_knee": 100000.0,
        "multiply_stack_multipliers": True,
    }
    combat_path = os.path.join(safe_dmz, "combat.json")
    if os.path.isfile(combat_path):
        try:
            with open(combat_path, "r", encoding="utf-8") as fh:
                combat_raw = json.load(fh)
            if isinstance(combat_raw, dict) and combat_raw.get("baselineFormDrain") is not None:
                dmz_engine_config["baseline_form_drain"] = max(1.0, float(combat_raw["baselineFormDrain"]))
        except (OSError, json.JSONDecodeError, TypeError, ValueError):
            pass
    server_cfg_path = os.path.join(safe_dmz, "general-server.json")
    if os.path.isfile(server_cfg_path):
        try:
            with open(server_cfg_path, "r", encoding="utf-8") as fh:
                srv_raw = json.load(fh)
            gp = srv_raw.get("gameplay", {}) if isinstance(srv_raw, dict) else {}
            if isinstance(gp, dict):
                if gp.get("vitCurveKnee") is not None:
                    dmz_engine_config["vit_curve_knee"] = max(1.0, float(gp["vitCurveKnee"]))
                if gp.get("defCurveKnee") is not None:
                    dmz_engine_config["def_curve_knee"] = max(1.0, float(gp["defCurveKnee"]))
                if gp.get("multiplicationInsteadOfAdditionForMultipliers") is not None:
                    dmz_engine_config["multiply_stack_multipliers"] = bool(
                        gp["multiplicationInsteadOfAdditionForMultipliers"]
                    )
        except (OSError, json.JSONDecodeError, TypeError, ValueError):
            pass

    classes_personagem: dict[str, Any] = {}
    classes_dir = os.path.join(safe_dmz, "classes")
    if os.path.isdir(classes_dir):
        for cname in sorted(os.listdir(classes_dir)):
            if not cname.lower().endswith(".json") or cname.startswith("."):
                continue
            c_id = cname[:-5].strip().lower()
            c_path = os.path.join(classes_dir, cname)
            try:
                with open(c_path, "r", encoding="utf-8") as fh:
                    c_raw = json.load(fh)
                if isinstance(c_raw, dict) and isinstance(c_raw.get("statScaling"), dict):
                    classes_personagem[c_id] = {
                        "id": c_id,
                        "displayName": str(c_raw.get("displayName") or c_id.title()),
                        "displayColor": str(c_raw.get("displayColor") or "#E2E8F0"),
                        "exclusiveRaces": [
                            str(x).strip().lower()
                            for x in (c_raw.get("exclusiveRaces") or [])
                            if str(x).strip()
                        ],
                        "baseStats": c_raw.get("baseStats") if isinstance(c_raw.get("baseStats"), dict) else {},
                        "statScaling": c_raw.get("statScaling"),
                        "baseHp5": c_raw.get("baseHp5"),
                        "hp5VitScaling": c_raw.get("hp5VitScaling"),
                        "baseEp5": c_raw.get("baseEp5"),
                        "ep5EneScaling": c_raw.get("ep5EneScaling"),
                        "baseSp5": c_raw.get("baseSp5"),
                        "sp5StmScaling": c_raw.get("sp5StmScaling"),
                        "sp5ResScaling": c_raw.get("sp5ResScaling"),
                    }
            except (OSError, json.JSONDecodeError, TypeError, ValueError):
                continue

    catalog: dict[str, Any] = {
        "titulo": "Capsule Studio - Dragon Mine Z Transformations Catalog",
        "versao_modpack": "Dragon Mine Z 1.20.1",
        "caminho_modpack": "",
        "total_racas": len(races),
        "total_transformacoes": total_forms,
        "racas": racas_map,
        "formas_universais_e_stack": universal_map,
        "classes_personagem": classes_personagem,
        "dmz_engine_config": dmz_engine_config,
    }
    catalog["opcoes_sagas"] = extract_modpack_sagas(
        inferred_instance, translations, catalog
    )
    def _master_addon_source(mid: str) -> str:
        low = str(mid or "").strip().lower()
        if low.startswith("sparking_"):
            return "dmzsparking"
        if low.startswith("dmzultra_") or low == "master_visored":
            return "dmzultra"
        return "dragonminez"

    catalog["opcoes_mestres"] = [
        {"id": m_id, "nome": m_name, "addon_source": _master_addon_source(m_id)}
        for m_id, m_name in sorted(MASTER_FRIENDLY_NAMES.items(), key=lambda x: x[1])
    ]
    return catalog


def load_catalog_from_json(
    json_path: str, allowed_roots: list[str] | None = None
) -> dict[str, Any]:
    """Load an exported transformation catalog JSON (English or legacy PT) and normalize missing fields."""
    safe_path = validate_allowed_path(json_path, allowed_roots=allowed_roots)
    with open(safe_path, "r", encoding="utf-8-sig") as fh:
        try:
            raw = json.load(fh, parse_constant=_reject_non_finite_json_constant)
        except RecursionError as exc:
            raise ValueError(f"JSON nesting exceeds maximum safe depth ({MAX_SHARE_CODE_JSON_DEPTH}).") from exc
    _validate_json_structure(raw, max_depth=MAX_SHARE_CODE_JSON_DEPTH)

    if isinstance(raw, dict) and ("races" in raw or "universal_forms" in raw) and "racas" not in raw:
        racas_map: dict[str, Any] = {}
        total_forms = 0
        for race_id, r_obj in (raw.get("races") or {}).items():
            if not isinstance(r_obj, dict):
                continue
            _check_forbidden_identifier(str(race_id), label="race ID")
            trees_out: dict[str, Any] = {}
            race_count = 0
            for t_id, t_obj in (r_obj.get("trees") or {}).items():
                if not isinstance(t_obj, dict):
                    continue
                _check_forbidden_identifier(str(t_id), label="tree ID")
                raw_file = str(t_obj.get("file") or t_obj.get("arquivo") or f"{t_id}.json")
                _, safe_tree_file = _sanitize_tree_filename(raw_file, default_stem=str(t_id))
                t_forms_raw = t_obj.get("forms") if isinstance(t_obj.get("forms"), list) else (t_obj.get("formas") or [])
                norm_forms = []
                for f in t_forms_raw:
                    if not isinstance(f, dict):
                        continue
                    conv = _convert_english_export_form(f, is_universal=False, race_id=race_id, tree_id=t_id) if _is_english_export_form_dict(f) else f
                    norm_forms.append(_normalize_loaded_entry(conv, is_universal=False, race_id=race_id))
                trees_out[t_id] = {
                    "arquivo": safe_tree_file,
                    "tipo_habilidade": str(t_obj.get("skill_type") or t_obj.get("tipo_habilidade") or t_id),
                    "total_formas": len(norm_forms),
                    "formas": norm_forms,
                }
                race_count += len(norm_forms)
            en_name = str(r_obj.get("display_name") or resolve_race_friendly_name(race_id, "en"))
            pt_name = resolve_race_friendly_name(race_id, "pt") if race_id in RACE_FRIENDLY_NAMES else en_name
            racas_map[race_id] = {
                "id_raca": race_id,
                "nome_exibicao": pt_name,
                "nome_exibicao_pt": pt_name,
                "nome_exibicao_en": en_name,
                "total_formas": race_count,
                "total_arvores": len(trees_out),
                "arvores_de_transformacao": trees_out,
                "stats": _sanitize_imported_race_stats(r_obj.get("stats")),
                "defaults": _deserialize_race_defaults_from_export(r_obj.get("defaults")),
            }
            total_forms += race_count

        univ_map: dict[str, Any] = {}
        for g_id, g_obj in (raw.get("universal_forms") or {}).items():
            if not isinstance(g_obj, dict):
                continue
            _check_forbidden_identifier(str(g_id), label="universal group ID")
            raw_ufile = str(g_obj.get("file") or g_obj.get("arquivo") or f"{g_id}.json")
            _, safe_ufile = _sanitize_tree_filename(raw_ufile, default_stem=str(g_id))
            g_forms_raw = g_obj.get("forms") if isinstance(g_obj.get("forms"), list) else (g_obj.get("formas") or [])
            norm_u = []
            for f in g_forms_raw:
                if not isinstance(f, dict):
                    continue
                conv = _convert_english_export_form(f, is_universal=True, race_id="universal", tree_id=g_id) if _is_english_export_form_dict(f) else f
                norm_u.append(_normalize_loaded_entry(conv, is_universal=True, race_id="universal"))
            univ_map[g_id] = {
                "arquivo": safe_ufile,
                "tipo": str(g_obj.get("type") or g_obj.get("tipo") or g_id),
                "formas": norm_u,
            }
            total_forms += len(norm_u)

        result = {
            "titulo": str(raw.get("title") or "Capsule Studio - Dragon Mine Z Transformations Catalog"),
            "versao_modpack": str(raw.get("modpack_version") or "Dragon Mine Z 1.20.1"),
            "caminho_modpack": "",
            "total_racas": len(racas_map),
            "total_transformacoes": total_forms,
            "racas": racas_map,
            "formas_universais_e_stack": univ_map,
        }
    else:
        result = copy.deepcopy(raw)
        result["caminho_modpack"] = ""
        for race_id, race_obj in result.get("racas", {}).items():
            _check_forbidden_identifier(str(race_id), label="race ID")
            race_obj.setdefault("nome_exibicao_pt", race_obj.get("nome_exibicao") or resolve_race_friendly_name(race_id, "pt"))
            race_obj.setdefault("nome_exibicao_en", resolve_race_friendly_name(race_id, "en"))
            if "stats" in race_obj:
                race_obj["stats"] = _sanitize_imported_race_stats(race_obj.get("stats"))
            for t_key, tree_obj in race_obj.get("arvores_de_transformacao", {}).items():
                _check_forbidden_identifier(str(t_key), label="tree ID")
                if tree_obj.get("arquivo"):
                    _, tree_obj["arquivo"] = _sanitize_tree_filename(str(tree_obj["arquivo"]), default_stem=str(t_key))
                tree_obj["formas"] = [
                    _normalize_loaded_entry(f, is_universal=False, race_id=race_id)
                    for f in tree_obj.get("formas", [])
                ]
        for g_key, grp_obj in result.get("formas_universais_e_stack", {}).items():
            _check_forbidden_identifier(str(g_key), label="universal group ID")
            if grp_obj.get("arquivo"):
                _, grp_obj["arquivo"] = _sanitize_tree_filename(str(grp_obj["arquivo"]), default_stem=str(g_key))
            grp_obj["formas"] = [
                _normalize_loaded_entry(f, is_universal=True, race_id="universal")
                for f in grp_obj.get("formas", [])
            ]
    if not result.get("opcoes_sagas"):
        result["opcoes_sagas"] = extract_modpack_sagas(None, {}, result)
    result["opcoes_mestres"] = [
        {
            "id": m_id,
            "nome": m_name,
            "addon_source": (
                "dmzsparking"
                if m_id.startswith("sparking_")
                else ("dmzultra" if (m_id.startswith("dmzultra_") or m_id == "master_visored") else "dragonminez")
            ),
        }
        for m_id, m_name in sorted(MASTER_FRIENDLY_NAMES.items(), key=lambda x: x[1])
    ]
    return result


def _strip_internal_catalog_fields(catalog: dict[str, Any]) -> dict[str, Any]:
    """Remove metadados internos de rastreamento de diff (`_dirty_fields`, `_groups_reordered`, `_force_full_sync`) antes de exportar."""
    cleaned = copy.deepcopy(catalog)
    cleaned["caminho_modpack"] = ""
    for r_obj in cleaned.get("racas", {}).values():
        r_obj.pop("_groups_reordered", None)
        r_obj.pop("_character_dirty", None)
        r_obj.pop("_stats_dirty", None)
        if isinstance(r_obj.get("defaults"), dict):
            r_obj["defaults"].pop("_racial_skill_dirty", None)
        for t_obj in r_obj.get("arvores_de_transformacao", {}).values():
            for f in t_obj.get("formas", []):
                f.pop("_dirty_fields", None)
                f.pop("_force_full_sync", None)
    for g_obj in cleaned.get("formas_universais_e_stack", {}).values():
        for f in g_obj.get("formas", []):
            f.pop("_dirty_fields", None)
            f.pop("_force_full_sync", None)
    return cleaned


def save_catalog_to_json(
    catalog: dict[str, Any],
    json_paths: list[str],
    allowed_roots: list[str] | None = None,
    export_format: str = "pt",
    installed_addons: list[dict[str, Any]] | None = None,
    app_version: str = "2.5.1",
) -> list[str]:
    """Persist catalog JSON to one or more whitelisted file paths.
    When `export_format` is `'en'` or `'capsule_studio_v2'`, serializes using the English `capsule_studio_v2` schema."""
    from dmz_form_editor_core import build_export_mods_metadata, export_selective_package

    fmt = str(export_format or "pt").strip().lower()
    if fmt in ("en", "capsule_studio_v2"):
        all_items: list[dict[str, Any]] = [
            {"race": r_id} for r_id in (catalog.get("racas") or {}).keys()
        ]
        if catalog.get("formas_universais_e_stack"):
            all_items.append({"race": "universal"})
        payload_to_write: Any = export_selective_package(
            catalog,
            all_items,
            installed_addons=installed_addons,
            app_version=app_version,
        )
    else:
        cleaned = _strip_internal_catalog_fields(catalog)
        req_mods, mods_summary = build_export_mods_metadata(
            cleaned, installed_addons=installed_addons
        )
        payload_to_write = {
            "capsule_studio_version": str(app_version or "2.4.4"),
            "mods_summary": mods_summary,
            "required_mods_and_addons": req_mods,
            **cleaned,
        }
    written: list[str] = []
    for path in json_paths:
        if not path or not str(path).strip():
            continue
        safe_path = validate_allowed_path(path, allowed_roots=allowed_roots)
        atomic_save_json(safe_path, payload_to_write)
        written.append(safe_path)
    return written


def _clamp_raw_num(raw_key: str, val: float) -> float | int:
    from dmz_form_editor_core import clamp_validator_field
    return clamp_validator_field(raw_key, val)


def _baseline_visual_and_stats(base_raw: dict[str, Any]) -> dict[str, Any]:
    """Extrai snapshot dos valores originais equivalentes a `base_raw` para detectar alterações cirúrgicas."""
    raw_ms = base_raw.get("modelScaling")
    if isinstance(raw_ms, (list, tuple)) and len(raw_ms) >= 3:
        ms_vec = [round(float(raw_ms[i]), 4) for i in range(3)]
        ms_scalar = ms_vec[0]
    else:
        ms_scalar = round(float(base_raw.get("scale") or base_raw.get("size") or 1.0), 4)
        ms_vec = [ms_scalar, ms_scalar, ms_scalar]

    custom_m = str(base_raw.get("customModel") or "").strip()
    inferred_mt = str(base_raw.get("modelType") or "").strip().lower()
    if not inferred_mt:
        cm_low = custom_m.lower()
        if "oozaru" in cm_low or max(ms_vec) >= 1.85:
            inferred_mt = "giant"
        elif "buff" in cm_low:
            inferred_mt = "buff"
        elif "slim" in cm_low:
            inferred_mt = "slim"
        else:
            inferred_mt = "player"

    return {
        "unlockOnSkillLevel": int(base_raw.get("unlockOnSkillLevel", 1)),
        "strMultiplier": round(float(base_raw.get("strMultiplier", 1.0)), 4),
        "pwrMultiplier": round(float(base_raw.get("pwrMultiplier", 1.0)), 4),
        "defMultiplier": round(float(base_raw.get("defMultiplier", 1.0)), 4),
        "skpMultiplier": round(float(base_raw.get("skpMultiplier", 1.0)), 4),
        "stmMultiplier": round(float(base_raw.get("stmMultiplier", 1.0)), 4),
        "vitMultiplier": round(float(base_raw.get("vitMultiplier", 1.0)), 4),
        "eneMultiplier": round(float(base_raw.get("eneMultiplier", 1.0)), 4),
        "speedMultiplier": round(float(base_raw.get("speedMultiplier", 1.0)), 4),
        "attackSpeed": round(float(base_raw.get("attackSpeed", 1.0)), 4),
        "energyDrain": round(float(base_raw.get("energyDrain", 0.0)), 4),
        "staminaDrain": round(float(base_raw.get("staminaDrain", 0.0)), 4),
        "healthDrain": round(float(base_raw.get("healthDrain", 0.0)), 4),
        "staminaDrainMultiplier": round(float(base_raw.get("staminaDrainMultiplier", 1.0)), 4),
        "formStackable": bool(base_raw.get("formStackable", True)),
        "stackDrainMultiplier": round(float(base_raw.get("stackDrainMultiplier", 2.0)), 4),
        "maxMastery": round(float(base_raw.get("maxMastery", 100.0)), 4),
        "masteryPerHitDealt": round(float(base_raw.get("masteryPerHitDealt", 0.025)), 4),
        "masteryPerHitReceived": round(float(base_raw.get("masteryPerHitReceived", 0.025)), 4),
        "passiveMasteryEveryFiveSeconds": round(float(base_raw.get("passiveMasteryEveryFiveSeconds", 0.01)), 4),
        "maxCostMultiplier": round(float(base_raw.get("maxCostMultiplier", 0.75)), 4),
        "maxStatsMultiplier": round(float(base_raw.get("maxStatsMultiplier", 1.0)), 4),
        "instantTransformOnMastery": round(float(base_raw.get("instantTransformOnMastery", 40.0)), 4),
        "requiredDMZLevel": int(base_raw.get("requiredDMZLevel", 1)),
        "levelRequisite": int(base_raw.get("levelRequisite", 0)),
        "sagaRequisite": str(base_raw.get("sagaRequisite") or ""),
        "formRequisite": str(base_raw.get("formRequisite") or ""),
        "incompatibleWith": list(base_raw.get("incompatibleWith", [])),
        "auraColor": _normalize_hex_str(base_raw.get("auraColor")),
        "auraType": str(base_raw.get("auraType") or "kakarot"),
        "auraType3D": str(base_raw.get("auraType3D") or "userPreference"),
        "auraStyle": str(base_raw.get("auraStyle") or ""),
        "hairColor": _normalize_hex_str(base_raw.get("hairColor")),
        "hairType": str(base_raw.get("hairType") or "base"),
        "forcedHairCode": str(base_raw.get("forcedHairCode") or ""),
        "keepBaseFormHeadBones": bool(base_raw.get("keepBaseFormHeadBones", False)),
        "transformationAnimation": str(base_raw.get("transformationAnimation") or "transf.generic"),
        "extraFormLayer": str(base_raw.get("extraFormLayer") or ""),
        "extraFormColor": _normalize_hex_str(base_raw.get("extraFormColor")),
        "extraAuraLayer": int(base_raw.get("extraAuraLayer", -1) if base_raw.get("extraAuraLayer") is not None else -1),
        "extraAuraColor": _normalize_hex_str(base_raw.get("extraAuraColor")),
        "extraAuraType": str(base_raw.get("extraAuraType") or ""),
        "customModel": custom_m,
        "modelType": inferred_mt,
        "eye1Color": _normalize_hex_str(base_raw.get("eye1Color") or base_raw.get("eyeColor1")),
        "eye2Color": _normalize_hex_str(base_raw.get("eye2Color") or base_raw.get("eyeColor2")),
        "bodyColor1": _normalize_hex_str(base_raw.get("bodyColor1") or base_raw.get("skinColor")),
        "bodyColor2": _normalize_hex_str(base_raw.get("bodyColor2")),
        "bodyColor3": _normalize_hex_str(base_raw.get("bodyColor3")),
        "hasTail": (False if base_raw.get("hideTail") is True else base_raw.get("hasTail")),
        "escala": ms_scalar,
        "modelScaling": ms_vec,
        "hasLightnings": bool(base_raw.get("hasLightnings", base_raw.get("sparksEnabled", base_raw.get("lightning", False)))),
        "lightningColor": _normalize_hex_str(base_raw.get("lightningColor") or base_raw.get("sparksColor")) or "#00FFFF",
    }


def _apply_entry_to_raw_form(
    raw_form: dict[str, Any], entry: dict[str, Any]
) -> dict[str, Any]:
    """Atualização cirúrgica (diff-only): altera EXCLUSIVAMENTE os campos que realmente mudaram,
    preservando integralmente todas as propriedades originais da transformação no modpack."""
    out = copy.deepcopy(raw_form)
    force_sync = bool(entry.get("_force_full_sync", False))
    base_raw = (
        raw_form
        if force_sync
        else (
            entry.get("_raw_payload")
            if isinstance(entry.get("_raw_payload"), dict) and entry.get("_raw_payload")
            else raw_form
        )
    )
    base = _baseline_visual_and_stats(base_raw)
    dirty = set(str(x) for x in entry.get("_dirty_fields", []) if x)

    # 1. Nível na habilidade
    new_lvl = int(_clamp_raw_num("unlockOnSkillLevel", int(entry.get("nivel_habilidade", 1))))
    if new_lvl != base["unlockOnSkillLevel"] or "nivel_habilidade" in dirty or "unlockOnSkillLevel" not in out:
        out["unlockOnSkillLevel"] = new_lvl

    # 2. Multiplicadores
    mults = entry.get("multiplicadores_detalhados", {})
    mult_map = (
        ("forca_str", "strMultiplier"),
        ("poder_ki_pwr", "pwrMultiplier"),
        ("defesa_def", "defMultiplier"),
        ("golpe_skp", "skpMultiplier"),
        ("estamina_stm", "stmMultiplier"),
        ("vitalidade_vit", "vitMultiplier"),
        ("energia_ene", "eneMultiplier"),
        ("velocidade_spd", "speedMultiplier"),
        ("velocidade_ataque", "attackSpeed"),
    )
    for k_entry, k_raw in mult_map:
        if k_entry not in mults:
            continue
        new_v = round(float(mults[k_entry]), 4)
        if abs(new_v - float(base[k_raw])) > 1e-6 or f"multiplicadores_detalhados.{k_entry}" in dirty or k_raw not in out:
            out[k_raw] = float(_clamp_raw_num(k_raw, new_v))

    # 3. Drenos
    drenos = entry.get("drenos", {})
    drain_num_map = (
        ("energia_ki", "energyDrain"),
        ("estamina", "staminaDrain"),
        ("vida", "healthDrain"),
        ("mult_estamina_golpe", "staminaDrainMultiplier"),
        ("mult_dreno_stack", "stackDrainMultiplier"),
    )
    for k_entry, k_raw in drain_num_map:
        if k_entry not in drenos:
            continue
        new_v = round(float(drenos[k_entry]), 4)
        if abs(new_v - float(base[k_raw])) > 1e-6 or f"drenos.{k_entry}" in dirty:
            # Preserva valores positivos pré-existentes de healthDrain somente se não editado; se editado, aplica clamp válido
            if k_raw == "healthDrain" and abs(new_v - float(base[k_raw])) <= 1e-6:
                continue
            out[k_raw] = float(_clamp_raw_num(k_raw, new_v))
    if "acumulavel" in drenos:
        new_stk = bool(drenos["acumulavel"])
        if new_stk != base["formStackable"] or "drenos.acumulavel" in dirty:
            out["formStackable"] = new_stk
            if (
                new_stk != base["formStackable"]
                and "stackOnMastery" in out
                and "requisitos.maestria_stack" not in dirty
            ):
                out["stackOnMastery"] = 0.0 if new_stk else 100.0

    # 4. Maestria
    maestria = entry.get("maestria", {})
    mast_map = (
        ("maestria_maxima", "maxMastery"),
        ("ganho_golpe_dado", "masteryPerHitDealt"),
        ("ganho_dano_recebido", "masteryPerHitReceived"),
        ("ganho_passivo_5s", "passiveMasteryEveryFiveSeconds"),
        ("mult_custo_maestria_max", "maxCostMultiplier"),
        ("mult_status_maestria_max", "maxStatsMultiplier"),
        ("maestria_transf_instantanea", "instantTransformOnMastery"),
    )
    for k_entry, k_raw in mast_map:
        if k_entry not in maestria:
            continue
        new_v = round(float(maestria[k_entry]), 4)
        if abs(new_v - float(base[k_raw])) > 1e-6 or f"maestria.{k_entry}" in dirty:
            out[k_raw] = float(_clamp_raw_num(k_raw, new_v))

    # 5. Requisitos
    reqs = entry.get("requisitos", {})
    if "nivel_dmz_minimo" in reqs:
        new_dmz = max(1, int(_clamp_raw_num("requiredDMZLevel", int(reqs["nivel_dmz_minimo"] or 1))))
        if new_dmz != base["requiredDMZLevel"] or "requisitos.nivel_dmz_minimo" in dirty:
            out["requiredDMZLevel"] = new_dmz
    if "nivel_requisito" in reqs:
        new_lr = int(_clamp_raw_num("levelRequisite", int(reqs["nivel_requisito"] or 0)))
        if new_lr != base["levelRequisite"] or "requisitos.nivel_requisito" in dirty:
            out["levelRequisite"] = new_lr
    if "saga" in reqs:
        new_sg = str(reqs["saga"] or "")
        if new_sg != base["sagaRequisite"] or "requisitos.saga" in dirty:
            out["sagaRequisite"] = new_sg
    if "forma_previa" in reqs:
        new_fp = str(reqs["forma_previa"] or "")
        if new_fp != base["formRequisite"] or "requisitos.forma_previa" in dirty:
            out["formRequisite"] = new_fp
    if "incompativel_com" in reqs:
        new_inc = [str(x).strip() for x in (reqs["incompativel_com"] or []) if str(x).strip()]
        if new_inc != base["incompatibleWith"] or "requisitos.incompativel_com" in dirty:
            out["incompatibleWith"] = new_inc
    if "tipo_requisito_forma" in reqs:
        new_frt = str(reqs["tipo_requisito_forma"] or "all").strip().lower()
        if new_frt != str(base_raw.get("formRequisiteType") or "all").lower() or "requisitos.tipo_requisito_forma" in dirty:
            out["formRequisiteType"] = new_frt
    for r_entry_k, r_raw_k, r_def in (
        ("maestria_desbloqueio", "unlockOnMastery", 0.0),
        ("maestria_stack", "stackOnMastery", 0.0),
        ("maestria_transf_gratis", "allowFreeTransformOnMastery", 0.0),
        ("dreno_outro_mundo_maestria", "otherworldTimeDrainMastered", 1.0),
    ):
        if r_entry_k in reqs and reqs[r_entry_k] is not None:
            new_rv = round(float(reqs[r_entry_k]), 3)
            old_rv = float(base_raw.get(r_raw_k, r_def) if base_raw.get(r_raw_k) is not None else r_def)
            if abs(new_rv - old_rv) > 1e-6 or f"requisitos.{r_entry_k}" in dirty:
                out[r_raw_k] = new_rv

    if "compartilhar_com" in maestria:
        new_sw = list(maestria["compartilhar_com"] or [])
        if new_sw != list(base_raw.get("shareMasteryWith") or []) or "maestria.compartilhar_com" in dirty:
            out["shareMasteryWith"] = new_sw
    if "mult_compartilhamento" in maestria:
        new_sm = round(float(maestria["mult_compartilhamento"]), 4)
        if abs(new_sm - float(base_raw.get("shareMasteryMultiplier", 1.0))) > 1e-6 or "maestria.mult_compartilhamento" in dirty:
            out["shareMasteryMultiplier"] = float(_clamp_raw_num("shareMasteryMultiplier", new_sm))

    # 5b. Efeitos Passivos (mobEffects) e Custos de Itens (triggerItemCosts / durationItemCosts)
    if "efeitos_passivos" in entry and isinstance(entry["efeitos_passivos"], list):
        new_effs = [
            {
                "effectId": str(e.get("effectId") or "").strip(),
                "amplifier": int(e.get("amplifier", 0) or 0),
                "durationTicks": int(e.get("durationTicks", 40) or 40),
                "ambient": bool(e.get("ambient", True)),
                "visible": bool(e.get("visible", False)),
                "showIcon": bool(e.get("showIcon", True)),
            }
            for e in entry["efeitos_passivos"]
            if isinstance(e, dict) and str(e.get("effectId") or "").strip()
        ]
        old_effs = list(base_raw.get("mobEffects") or [])
        if new_effs != old_effs or "efeitos_passivos" in dirty:
            out["mobEffects"] = new_effs

    if "custos_itens" in entry and isinstance(entry["custos_itens"], dict):
        ci = entry["custos_itens"]
        new_trig = list(ci.get("ativacao") or [])
        new_dur = list(ci.get("duracao") or [])
        if new_trig != list(base_raw.get("triggerItemCosts") or []) or "custos_itens" in dirty:
            out["triggerItemCosts"] = new_trig
        if new_dur != list(base_raw.get("durationItemCosts") or []) or "custos_itens" in dirty:
            out["durationItemCosts"] = new_dur

    # 6. Visual (somente chaves realmente modificadas; escreve em campos oficiais FormData)
    vis = entry.get("visual", {})
    if vis:
        new_aura_col = _normalize_hex_str(vis.get("cor_aura"))
        if new_aura_col != base["auraColor"] or "visual.cor_aura" in dirty:
            out["auraColor"] = new_aura_col
        if "tipo_aura" in vis and str(vis["tipo_aura"] or "") != base["auraType"]:
            out["auraType"] = str(vis["tipo_aura"]).strip()
        if "aura_3d_type" in vis and str(vis["aura_3d_type"] or "") != base["auraType3D"]:
            out["auraType3D"] = str(vis["aura_3d_type"]).strip()
        if "estilo_aura" in vis and ("visual.estilo_aura" in dirty or (base["auraStyle"] and str(vis["estilo_aura"]) != base["auraStyle"])):
            st_val = str(vis["estilo_aura"] or "").strip()
            if "auraStyle" in out or st_val != "dragonminez" or "visual.estilo_aura" in dirty:
                out["auraStyle"] = st_val

        new_hc = _normalize_hex_str(vis.get("cor_cabelo"))
        if new_hc != base["hairColor"] or "visual.cor_cabelo" in dirty:
            out["hairColor"] = new_hc
        if "tipo_cabelo" in vis:
            new_ht = str(vis["tipo_cabelo"] or "base").strip()
            if new_ht.lower() != base["hairType"].lower() or "visual.tipo_cabelo" in dirty:
                out["hairType"] = new_ht.lower() if new_ht.lower() in ("base", "ssj", "ssj2", "ssj3", "ssj4", "oozaru", "empty") else new_ht
        if "hair_code_forcado" in vis:
            new_fhc = str(vis["hair_code_forcado"] or "").strip()
            if new_fhc != base["forcedHairCode"] or "visual.hair_code_forcado" in dirty:
                out["forcedHairCode"] = new_fhc
        if "keep_base_head_bones" in vis:
            new_kbh = bool(vis["keep_base_head_bones"])
            if new_kbh != base["keepBaseFormHeadBones"] or "visual.keep_base_head_bones" in dirty:
                out["keepBaseFormHeadBones"] = new_kbh
        if "animacao_transformacao" in vis:
            new_anim = str(vis["animacao_transformacao"] or "").strip()
            if new_anim != base["transformationAnimation"] or "visual.animacao_transformacao" in dirty:
                out["transformationAnimation"] = new_anim or "transf.generic"
        if "extra_form_layer" in vis:
            new_efl = str(vis["extra_form_layer"] or "").strip()
            if new_efl != base["extraFormLayer"] or "visual.extra_form_layer" in dirty:
                out["extraFormLayer"] = new_efl
        if "extra_form_color" in vis:
            new_efc = _normalize_hex_str(vis["extra_form_color"])
            if new_efc != base["extraFormColor"] or "visual.extra_form_color" in dirty:
                out["extraFormColor"] = new_efc
        if "extra_aura_layer" in vis and vis["extra_aura_layer"] is not None:
            new_eal = int(vis["extra_aura_layer"])
            if new_eal != base["extraAuraLayer"] or "visual.extra_aura_layer" in dirty:
                out["extraAuraLayer"] = new_eal
        if "extra_aura_color" in vis:
            new_eac = _normalize_hex_str(vis["extra_aura_color"])
            if new_eac != base["extraAuraColor"] or "visual.extra_aura_color" in dirty:
                out["extraAuraColor"] = new_eac
        if "extra_aura_type" in vis:
            new_eat = str(vis["extra_aura_type"] or "").strip()
            if new_eat != base["extraAuraType"] or "visual.extra_aura_type" in dirty:
                out["extraAuraType"] = new_eat

        new_cm = str(vis.get("modelo_custom") or "").strip()
        new_mt = str(vis.get("tipo_modelo") or "player").strip().lower()
        if new_cm != base["customModel"] or "visual.modelo_custom" in dirty:
            out["customModel"] = new_cm
        elif new_mt != base["modelType"] or "visual.tipo_modelo" in dirty:
            if new_mt == "buff":
                out["customModel"] = "buffed"
            elif new_mt == "slim":
                out["customModel"] = "slim"
            elif new_mt == "giant":
                out["modelScaling"] = [2.0, 2.0, 2.0]
            elif new_mt == "player" and base["customModel"].lower() in ("buffed", "buff", "slim"):
                out["customModel"] = ""

        for e_key, raw_key, leg_key in (
            ("cor_olho_1", "eye1Color", "eyeColor1"),
            ("cor_olho_2", "eye2Color", "eyeColor2"),
            ("cor_pele", "bodyColor1", "skinColor"),
        ):
            new_col = _normalize_hex_str(vis.get(e_key))
            if new_col != base[raw_key] or f"visual.{e_key}" in dirty:
                out[raw_key] = new_col
                if leg_key in out:
                    out[leg_key] = new_col

        for e_key, raw_key in (("cor_pele_2", "bodyColor2"), ("cor_pele_3", "bodyColor3")):
            new_col = _normalize_hex_str(vis.get(e_key))
            if new_col != base[raw_key] or f"visual.{e_key}" in dirty:
                out[raw_key] = new_col

        for e_key, raw_key in (("tipo_olhos", "eyesType"), ("tipo_nariz", "noseType"), ("tipo_boca", "mouthType")):
            if vis.get(e_key) is not None and (vis.get(e_key) != base_raw.get(raw_key) or f"visual.{e_key}" in dirty):
                out[raw_key] = int(vis[e_key])

        if "has_tail" in vis and vis["has_tail"] is not None:
            new_tail = bool(vis["has_tail"])
            if new_tail != base["hasTail"] or "visual.has_tail" in dirty:
                out["hideTail"] = not new_tail
                if "hasTail" in out:
                    out["hasTail"] = new_tail

        new_ms = vis.get("model_scaling")
        new_escala = round(float(vis.get("escala", base["escala"])), 4)
        if isinstance(new_ms, (list, tuple)) and len(new_ms) >= 3:
            vec_ms = [round(float(x), 4) for x in new_ms[:3]]
            if vec_ms != base["modelScaling"] or "visual.model_scaling" in dirty:
                out["modelScaling"] = vec_ms
        elif abs(new_escala - float(base["escala"])) > 1e-4 or "visual.escala" in dirty:
            out["modelScaling"] = [new_escala, new_escala, new_escala]

        raios = vis.get("raios")
        if isinstance(raios, dict):
            new_r_on = bool(raios.get("ativo", False))
            new_r_col = _normalize_hex_str(raios.get("cor")) or "#00FFFF"
            if new_r_on != base["hasLightnings"] or "visual.raios.ativo" in dirty:
                out["hasLightnings"] = new_r_on
            if (new_r_on and new_r_col != base["lightningColor"]) or "visual.raios.cor" in dirty:
                out["lightningColor"] = new_r_col

        outline = vis.get("outline_shader")
        if isinstance(outline, dict):
            base_ol = base_raw.get("outlineShader") if isinstance(base_raw.get("outlineShader"), dict) else {}
            new_ol_enabled = bool(outline.get("enabled", False))
            old_ol_enabled = bool(base_ol.get("enabled", False))
            new_ol_p = _normalize_hex_str(outline.get("primaryColor")) or "#FFFFFF"
            old_ol_p = _normalize_hex_str(base_ol.get("primaryColor")) or "#FFFFFF"
            new_ol_s = _normalize_hex_str(outline.get("secondaryColor")) or "#FFFFFF"
            old_ol_s = _normalize_hex_str(base_ol.get("secondaryColor")) or "#FFFFFF"
            new_ol_t = round(float(outline.get("outlineThickness", 1.0) or 1.0), 3)
            old_ol_t = round(float(base_ol.get("outlineThickness", 1.0) or 1.0), 3)
            ol_changed = (
                force_sync
                or "visual.outline_shader" in dirty
                or any(d.startswith("visual.outline_shader.") for d in dirty)
                or new_ol_enabled != old_ol_enabled
                or (
                    new_ol_enabled
                    and (new_ol_p != old_ol_p or new_ol_s != old_ol_s or abs(new_ol_t - old_ol_t) > 1e-4)
                )
            )
            if ol_changed:
                cur_ol = dict(out.get("outlineShader") or {})
                cur_ol["enabled"] = new_ol_enabled
                cur_ol["primaryColor"] = new_ol_p
                cur_ol["secondaryColor"] = new_ol_s
                cur_ol["outlineThickness"] = new_ol_t
                if "fireIntensity" in outline:
                    cur_ol["fireIntensity"] = round(float(outline.get("fireIntensity", 0.0) or 0.0), 3)
                if "colorMode" in outline:
                    cur_ol["colorMode"] = str(outline.get("colorMode") or "pulse")
                if "bodyGlow" in outline:
                    cur_ol["bodyGlow"] = round(float(outline.get("bodyGlow", 0.0) or 0.0), 3)
                out["outlineShader"] = cur_ol

        if isinstance(vis.get("aura_3d_style"), dict) and (
            "visual.aura_3d_style" in dirty
            or any(d.startswith("visual.aura_3d_style.") for d in dirty)
        ):
            out["aura3DStyle"] = copy.deepcopy(vis["aura_3d_style"])

    # Auto-preenche apenas se houve edição real (diff cirúrgico) e algum campo mínimo estava inválido
    has_changes = (out != raw_form) or bool(dirty)
    if has_changes:
        if not out.get("name") and entry.get("id"):
            from dmz_form_editor_core import validate_form_key
            out["name"] = validate_form_key(entry["id"])
        if "requiredDMZLevel" not in out:
            out["requiredDMZLevel"] = max(1, int(reqs.get("nivel_dmz_minimo", 1) or 1))
        elif int(out["requiredDMZLevel"]) < 1:
            out["requiredDMZLevel"] = 1
        if "maxMastery" in out and float(out["maxMastery"]) < 1.0:
            out["maxMastery"] = 100.0

    return out


def _create_raw_form_scaffold(entry: dict[str, Any]) -> dict[str, Any]:
    """Gera estrutura raw completa e 100% compatível com `FormValidator` e `FormConfig$FormData` para novas formas."""
    from dmz_form_editor_core import FORM_DATA_REQUIRED_DEFAULTS, validate_form_key

    vis = entry.get("visual", {})
    mults = entry.get("multiplicadores_detalhados", {})
    drenos = entry.get("drenos", {})
    maestria = entry.get("maestria", {})
    reqs = entry.get("requisitos", {})

    raw_ms = vis.get("model_scaling")
    if isinstance(raw_ms, (list, tuple)) and len(raw_ms) >= 3:
        model_scaling = [round(float(x), 4) for x in raw_ms[:3]]
    elif vis.get("escala") is not None:
        sc = round(float(vis["escala"]), 4)
        model_scaling = [sc, sc, sc]
    else:
        model_scaling = list(FORM_DATA_REQUIRED_DEFAULTS["modelScaling"])

    raios = vis.get("raios", {}) if isinstance(vis.get("raios"), dict) else {}
    raw_ht = str(vis.get("tipo_cabelo") or "base").strip().lower()
    raw_cm = str(vis.get("modelo_custom") or "").strip()
    if not raw_cm and vis.get("tipo_modelo") == "buff":
        raw_cm = "buffed"
    elif not raw_cm and vis.get("tipo_modelo") == "slim":
        raw_cm = "slim"

    out = {
        "name": validate_form_key(entry.get("id", "custom_form")),
        "unlockOnSkillLevel": int(_clamp_raw_num("unlockOnSkillLevel", max(1, int(entry.get("nivel_habilidade", 1) or 1)))),
        "formCombo": "",
        "customModel": raw_cm,
        "keepBaseFormHeadBones": bool(vis.get("keep_base_head_bones", False)),
        "hideTail": False if vis.get("has_tail") is not False else True,
        "transformationAnimation": str(vis.get("animacao_transformacao") or "transf.generic").strip() or "transf.generic",
        "bodyColor1": _normalize_hex_str(vis.get("cor_pele")),
        "bodyColor2": _normalize_hex_str(vis.get("cor_pele_2")),
        "bodyColor3": _normalize_hex_str(vis.get("cor_pele_3")),
        "extraFormLayer": str(vis.get("extra_form_layer") or "").strip(),
        "extraFormColor": _normalize_hex_str(vis.get("extra_form_color")),
        "hairType": raw_ht,
        "forcedHairCode": str(vis.get("hair_code_forcado") or ""),
        "hairColor": _normalize_hex_str(vis.get("cor_cabelo")) or "#FFFFFF",
        "eye1Color": _normalize_hex_str(vis.get("cor_olho_1")),
        "eye2Color": _normalize_hex_str(vis.get("cor_olho_2")),
        "auraType": str(vis.get("tipo_aura") or "kakarot"),
        "auraType3D": str(vis.get("aura_3d_type") or "userPreference"),
        "auraLayer": 0,
        "auraColor": _normalize_hex_str(vis.get("cor_aura")) or "#FFFFFF",
        "extraAuraLayer": int(vis.get("extra_aura_layer", -1) if vis.get("extra_aura_layer") is not None else -1),
        "extraAuraColor": _normalize_hex_str(vis.get("extra_aura_color")),
        "extraAuraType": str(vis.get("extra_aura_type") or "").strip(),
        "hasLightnings": bool(raios.get("ativo", False)),
        "lightningColor": _normalize_hex_str(raios.get("cor")) if raios.get("ativo") else "",
        "modelScaling": model_scaling,
        "outlineShader": {"enabled": False, "primaryColor": "#FFFFFF"},
        "strMultiplier": float(_clamp_raw_num("strMultiplier", float(mults.get("forca_str", 1.0)))),
        "pwrMultiplier": float(_clamp_raw_num("pwrMultiplier", float(mults.get("poder_ki_pwr", 1.0)))),
        "defMultiplier": float(_clamp_raw_num("defMultiplier", float(mults.get("defesa_def", 1.0)))),
        "skpMultiplier": float(_clamp_raw_num("skpMultiplier", float(mults.get("golpe_skp", 1.0)))),
        "stmMultiplier": float(_clamp_raw_num("stmMultiplier", float(mults.get("estamina_stm", 1.0)))),
        "vitMultiplier": float(_clamp_raw_num("vitMultiplier", float(mults.get("vitalidade_vit", 1.0)))),
        "eneMultiplier": float(_clamp_raw_num("eneMultiplier", float(mults.get("energia_ene", 1.0)))),
        "speedMultiplier": float(_clamp_raw_num("speedMultiplier", float(mults.get("velocidade_spd", 1.0)))),
        "attackSpeed": float(_clamp_raw_num("attackSpeed", float(mults.get("velocidade_ataque", 1.0)))),
        "staminaDrainMultiplier": float(_clamp_raw_num("staminaDrainMultiplier", float(drenos.get("mult_estamina_golpe", 1.0)))),
        "energyDrain": float(_clamp_raw_num("energyDrain", float(drenos.get("energia_ki", 0.0)))),
        "staminaDrain": float(_clamp_raw_num("staminaDrain", float(drenos.get("estamina", 0.0)))),
        "healthDrain": float(_clamp_raw_num("healthDrain", float(drenos.get("vida", 0.0)))),
        "formStackable": bool(drenos.get("acumulavel", True)),
        "stackDrainMultiplier": float(_clamp_raw_num("stackDrainMultiplier", float(drenos.get("mult_dreno_stack", 2.0)))),
        "maxMastery": float(_clamp_raw_num("maxMastery", float(maestria.get("maestria_maxima", 100.0)))),
        "masteryPerHitDealt": float(_clamp_raw_num("masteryPerHitDealt", float(maestria.get("ganho_golpe_dado", 0.025)))),
        "masteryPerHitReceived": float(_clamp_raw_num("masteryPerHitReceived", float(maestria.get("ganho_dano_recebido", 0.025)))),
        "passiveMasteryEveryFiveSeconds": float(_clamp_raw_num("passiveMasteryEveryFiveSeconds", float(maestria.get("ganho_passivo_5s", 0.01)))),
        "maxCostMultiplier": float(_clamp_raw_num("maxCostMultiplier", float(maestria.get("mult_custo_maestria_max", 0.75)))),
        "maxStatsMultiplier": float(_clamp_raw_num("maxStatsMultiplier", float(maestria.get("mult_status_maestria_max", 1.0)))),
        "instantTransformOnMastery": float(_clamp_raw_num("instantTransformOnMastery", float(maestria.get("maestria_transf_instantanea", 40.0)))),
        "requiredDMZLevel": max(1, int(_clamp_raw_num("requiredDMZLevel", int(reqs.get("nivel_dmz_minimo", 1) or 1)))),
        "levelRequisite": int(_clamp_raw_num("levelRequisite", int(reqs.get("nivel_requisito", 0)))),
        "sagaRequisite": str(reqs.get("saga") or ""),
        "formRequisite": str(reqs.get("forma_previa") or ""),
        "formRequisiteType": str(reqs.get("tipo_requisito_forma") or "all"),
        "incompatibleWith": list(reqs.get("incompativel_com", [])),
        "shareMasteryWith": list(maestria.get("compartilhar_com") or []),
        "shareMasteryMultiplier": float(_clamp_raw_num("shareMasteryMultiplier", float(maestria.get("mult_compartilhamento", 1.0)))),
        "mobEffects": list(entry.get("efeitos_passivos") or []),
        "triggerItemCosts": list((entry.get("custos_itens") or {}).get("ativacao") or []),
        "durationItemCosts": list((entry.get("custos_itens") or {}).get("duracao") or []),
    }
    if isinstance(vis.get("outline_shader"), dict) and vis["outline_shader"].get("enabled"):
        out["outlineShader"] = {
            "enabled": True,
            "primaryColor": _normalize_hex_str(vis["outline_shader"].get("primaryColor")) or "#FFFFFF",
            "secondaryColor": _normalize_hex_str(vis["outline_shader"].get("secondaryColor")) or "#FFFFFF",
            "outlineThickness": round(float(vis["outline_shader"].get("outlineThickness", 1.0) or 1.0), 3),
        }
    return out


def _build_new_race_character_scaffold(r_obj: dict[str, Any]) -> dict[str, Any]:
    """Create a DragonMineZ 2.2.1-compatible `character.json` scaffold for a brand-new custom race."""
    defs = r_obj.get("defaults") if isinstance(r_obj.get("defaults"), dict) else {}
    ms = defs.get("default_model_scaling")
    if not (isinstance(ms, (list, tuple)) and len(ms) >= 3):
        ms = [0.9375, 0.9375, 0.9375]
    raw_hb = defs.get("head_bones")
    head_bones = [str(x).strip() for x in raw_hb if str(x).strip()] if isinstance(raw_hb, list) and raw_hb else ["hair"]
    use_vanilla = bool(defs.get("use_vanilla_skin", False))
    out: dict[str, Any] = {
        "configVersion": "2.2.1",
        "hasGender": bool(defs.get("has_gender", True)),
        "useVanillaSkin": use_vanilla,
        "customModel": "" if use_vanilla else str(defs.get("custom_model") or "").strip(),
        "isLayered": bool(defs.get("is_layered", not use_vanilla)),
        "headBones": head_bones,
        "racialSkill": str(defs.get("racial_skill") or "").strip(),
        "hasSaiyanTail": bool(defs.get("has_tail", defs.get("has_saiyan_tail", False))),
        "auraType": str(defs.get("aura_type") or "kakarot").strip() or "kakarot",
        "auraType3D": str(defs.get("aura_type_3d") or "userPreference").strip() or "userPreference",
        "defaultModelScaling": [round(float(ms[i]), 4) for i in range(3)],
        "defaultBodyType": int(defs.get("body_type", defs.get("default_body_type", 0)) or 0),
        "defaultHairType": int(defs.get("hair_type", defs.get("default_hair_type", 0)) or 0),
        "defaultEyesType": int(defs.get("eyes_type", defs.get("default_eyes_type", 0)) or 0),
        "defaultNoseType": int(defs.get("nose_type", defs.get("default_nose_type", 0)) or 0),
        "defaultMouthType": int(defs.get("mouth_type", defs.get("default_mouth_type", 0)) or 0),
        "defaultTattooType": int(defs.get("tattoo_type", defs.get("default_tattoo_type", 0)) or 0),
        "defaultBodyColor": _normalize_hex_str(defs.get("cor_pele") or defs.get("default_body_color")) or "#FFE0BD",
        "defaultBodyColor2": _normalize_hex_str(defs.get("cor_pele_2") or defs.get("default_body_color_2")) or "#D4A373",
        "defaultBodyColor3": _normalize_hex_str(defs.get("cor_pele_3") or defs.get("default_body_color_3")) or "#C68642",
        "defaultHairColor": _normalize_hex_str(defs.get("hair_color") or defs.get("default_hair_color")) or "#1A1A2E",
        "defaultEye1Color": _normalize_hex_str(defs.get("cor_olho_1") or defs.get("default_eye_1_color")) or "#00E5FF",
        "defaultEye2Color": _normalize_hex_str(defs.get("cor_olho_2") or defs.get("default_eye_2_color")) or "#00E5FF",
        "defaultAuraColor": _normalize_hex_str(defs.get("cor_aura") or defs.get("default_aura_color")) or "#38BDF8",
        "formSkillsCosts": {},
    }
    if isinstance(defs.get("aura_3d_style"), dict) and defs["aura_3d_style"]:
        out["aura3DStyle"] = copy.deepcopy(defs["aura_3d_style"])
    return out


def _merge_race_defaults_into_character_doc(
    char_doc: dict[str, Any], defs: dict[str, Any]
) -> tuple[dict[str, Any], bool]:
    """Surgically merge edited `defaults` onto an existing character.json without touching unknown keys or formSkillsCosts."""
    out = copy.deepcopy(char_doc)
    changed = False

    def _set(key: str, val: Any) -> None:
        nonlocal changed
        if out.get(key) != val:
            out[key] = val
            changed = True

    use_vanilla = bool(defs.get("use_vanilla_skin", out.get("useVanillaSkin", False)))
    _set("useVanillaSkin", use_vanilla)
    _set("hasGender", bool(defs.get("has_gender", out.get("hasGender", True))))
    _set("customModel", "" if use_vanilla else str(defs.get("custom_model") or "").strip())
    _set("isLayered", bool(defs.get("is_layered", out.get("isLayered", True))))
    _set("hasSaiyanTail", bool(defs.get("has_tail", defs.get("has_saiyan_tail", out.get("hasSaiyanTail", False)))))
    if "racial_skill" in defs:
        _set("racialSkill", str(defs.get("racial_skill") or "").strip())
    if "aura_type" in defs:
        _set("auraType", str(defs.get("aura_type") or "kakarot").strip() or "kakarot")
    if "aura_type_3d" in defs:
        _set("auraType3D", str(defs.get("aura_type_3d") or "userPreference").strip() or "userPreference")
    if isinstance(defs.get("head_bones"), list):
        _set("headBones", [str(x).strip() for x in defs["head_bones"] if str(x).strip()])
    if isinstance(defs.get("default_model_scaling"), (list, tuple)) and len(defs["default_model_scaling"]) >= 3:
        _set("defaultModelScaling", [round(float(defs["default_model_scaling"][i]), 4) for i in range(3)])

    for d_k, alt_k, j_k in (
        ("body_type", "default_body_type", "defaultBodyType"),
        ("hair_type", "default_hair_type", "defaultHairType"),
        ("eyes_type", "default_eyes_type", "defaultEyesType"),
        ("nose_type", "default_nose_type", "defaultNoseType"),
        ("mouth_type", "default_mouth_type", "defaultMouthType"),
        ("tattoo_type", "default_tattoo_type", "defaultTattooType"),
    ):
        if d_k in defs or alt_k in defs:
            _set(j_k, max(0, int(defs.get(d_k, defs.get(alt_k, 0)) or 0)))

    for d_k, alt_k, j_k in (
        ("cor_pele", "default_body_color", "defaultBodyColor"),
        ("cor_pele_2", "default_body_color_2", "defaultBodyColor2"),
        ("cor_pele_3", "default_body_color_3", "defaultBodyColor3"),
        ("hair_color", "default_hair_color", "defaultHairColor"),
        ("cor_olho_1", "default_eye_1_color", "defaultEye1Color"),
        ("cor_olho_2", "default_eye_2_color", "defaultEye2Color"),
        ("cor_aura", "default_aura_color", "defaultAuraColor"),
    ):
        if d_k in defs or alt_k in defs:
            cv = _normalize_hex_str(defs.get(d_k) or defs.get(alt_k))
            if cv:
                _set(j_k, cv)

    if isinstance(defs.get("aura_3d_style"), dict) and defs["aura_3d_style"]:
        cur_a3d = copy.deepcopy(out.get("aura3DStyle") if isinstance(out.get("aura3DStyle"), dict) else {})
        cur_a3d.update(copy.deepcopy(defs["aura_3d_style"]))
        _set("aura3DStyle", cur_a3d)

    return out, changed


def _merge_race_stats_into_doc(
    existing_doc: dict[str, Any], incoming_stats: dict[str, Any]
) -> tuple[dict[str, Any], bool]:
    """Surgically merge edited `stats.json` classes/baseStats/statScaling/regen without losing passives or unknown keys."""
    out = copy.deepcopy(existing_doc) if isinstance(existing_doc, dict) else {"configVersion": "2.2.1", "classes": {}}
    if not isinstance(out.get("classes"), dict):
        out["classes"] = {}
    inc_classes = incoming_stats.get("classes") if isinstance(incoming_stats.get("classes"), dict) else {"race": incoming_stats}
    changed = False
    for cls_k, cls_v in inc_classes.items():
        if not isinstance(cls_v, dict):
            continue
        target_cls = copy.deepcopy(out["classes"].get(cls_k) if isinstance(out["classes"].get(cls_k), dict) else {})
        for section_k in ("baseStats", "statScaling"):
            if isinstance(cls_v.get(section_k), dict):
                cur_sec = dict(target_cls.get(section_k) or {})
                cur_sec.update(cls_v[section_k])
                if target_cls.get(section_k) != cur_sec:
                    target_cls[section_k] = cur_sec
                    changed = True
        for scalar_k in (
            "baseHp5", "hp5VitScaling",
            "baseEp5", "ep5EneScaling",
            "baseSp5", "sp5StmScaling",
            "tpCostMultiplier", "tpGainMultiplier",
        ):
            if scalar_k in cls_v and target_cls.get(scalar_k) != cls_v[scalar_k]:
                target_cls[scalar_k] = cls_v[scalar_k]
                changed = True
        if out["classes"].get(cls_k) != target_cls:
            out["classes"][cls_k] = target_cls
            changed = True
    return out, changed


def _build_new_race_stats_scaffold(r_obj: dict[str, Any]) -> dict[str, Any]:
    """Create a DragonMineZ 2.2.1-compatible `stats.json` scaffold for a brand-new custom race."""
    st = r_obj.get("stats") if isinstance(r_obj.get("stats"), dict) else {}
    race_cls = st.get("classes", {}).get("race") if isinstance(st.get("classes"), dict) else st
    if not isinstance(race_cls, dict):
        race_cls = {}
    base_stats = race_cls.get("baseStats") if isinstance(race_cls.get("baseStats"), dict) else {
        "STR": 5, "SKP": 3, "RES": 2, "VIT": 1, "PWR": 1, "ENE": 1,
    }
    stat_scaling = race_cls.get("statScaling") if isinstance(race_cls.get("statScaling"), dict) else {
        "STR_scaling": 0.65,
        "SKP_scaling": 0.9,
        "STM_scaling": 1.1,
        "DEF_scaling": 0.6,
        "DEF_scaling_max": 1.2,
        "VIT_scaling": 0.95,
        "VIT_scaling_max": 3.8,
        "PWR_scaling": 0.6,
        "ENE_scaling": 1.0,
    }
    return {
        "configVersion": "2.2.1",
        "classes": {
            "race": {
                "baseStats": copy.deepcopy(base_stats),
                "statScaling": copy.deepcopy(stat_scaling),
                "baseHp5": float(race_cls.get("baseHp5", 1.25)),
                "hp5VitScaling": float(race_cls.get("hp5VitScaling", 0.04)),
                "baseEp5": float(race_cls.get("baseEp5", 4.75)),
                "ep5EneScaling": float(race_cls.get("ep5EneScaling", 0.095)),
                "baseSp5": float(race_cls.get("baseSp5", 11.75)),
                "sp5StmScaling": float(race_cls.get("sp5StmScaling", 0.11)),
                "tpCostMultiplier": float(race_cls.get("tpCostMultiplier", 1.0)),
                "tpGainMultiplier": float(race_cls.get("tpGainMultiplier", 1.0)),
                "passive": copy.deepcopy(race_cls.get("passive")) if isinstance(race_cls.get("passive"), dict) else {
                    "enabled": True,
                    "values": {},
                },
            }
        },
    }


def _sync_race_files(
    safe_dmz: str,
    r_key: str,
    r_obj: dict[str, Any],
) -> int:
    race_dir = validate_allowed_path(
        os.path.join(safe_dmz, "races", r_key), allowed_roots=[safe_dmz]
    )
    updated = 0
    is_new_race_dir = not os.path.isdir(race_dir)
    if is_new_race_dir:
        os.makedirs(os.path.join(race_dir, "forms"), exist_ok=True)

    char_path = os.path.join(race_dir, "character.json")
    stats_path = os.path.join(race_dir, "stats.json")
    char_doc: dict[str, Any] | None = None
    char_modified = False
    if os.path.isfile(char_path):
        with open(char_path, "r", encoding="utf-8") as fh:
            char_doc = json.load(fh)
    else:
        char_doc = _build_new_race_character_scaffold(r_obj)
        char_modified = True

    if not os.path.isfile(stats_path):
        atomic_save_json(stats_path, _build_new_race_stats_scaffold(r_obj))
        updated += 1
    elif r_obj.get("_stats_dirty") and isinstance(r_obj.get("stats"), dict):
        try:
            with open(stats_path, "r", encoding="utf-8") as fh:
                cur_stats_doc = json.load(fh)
        except Exception:
            cur_stats_doc = _build_new_race_stats_scaffold(r_obj)
        merged_stats, stats_changed = _merge_race_stats_into_doc(cur_stats_doc, r_obj["stats"])
        if stats_changed:
            atomic_save_json(stats_path, merged_stats)
            updated += 1

    for t_key, t_obj in r_obj.get("arvores_de_transformacao", {}).items():
        fname = t_obj.get("arquivo") or f"{t_key}.json"
        fpath = validate_allowed_path(
            os.path.join(race_dir, "forms", fname), allowed_roots=[safe_dmz]
        )
        raw_tree: dict[str, Any] = {}
        if os.path.isfile(fpath):
            with open(fpath, "r", encoding="utf-8") as fh:
                raw_tree = json.load(fh)
        else:
            os.makedirs(os.path.dirname(fpath), exist_ok=True)
            raw_tree = {
                "configVersion": "2.2.1",
                "groupName": t_key,
                "formType": t_obj.get("tipo_habilidade", t_key),
                "forms": {},
            }
        raw_forms = dict(raw_tree.get("forms", {}))
        tree_changed = False
        current_catalog_ids = set()
        for entry in t_obj.get("formas", []):
            fid = entry["id"]
            current_catalog_ids.add(fid)
            if fid in raw_forms:
                new_raw = _apply_entry_to_raw_form(raw_forms[fid], entry)
                if new_raw != raw_forms[fid]:
                    raw_forms[fid] = new_raw
                    tree_changed = True
            else:
                raw_forms[fid] = _create_raw_form_scaffold(entry)
                tree_changed = True

        for existing_fid in list(raw_forms.keys()):
            if existing_fid not in current_catalog_ids:
                del raw_forms[existing_fid]
                tree_changed = True

        if tree_changed or not os.path.isfile(fpath):
            atomic_save_json(fpath, {**raw_tree, "forms": raw_forms})
            updated += 1

        if char_doc is not None:
            fsc = dict(char_doc.get("formSkillsCosts", {}))
            for entry in t_obj.get("formas", []):
                lvl = int(entry["nivel_habilidade"])
                if lvl <= 0:
                    continue
                tp_num = int(entry["custo_tp_numerico"])
                buy_master = bool(entry.get("comprar_no_mestre", False))
                skill_key = next(
                    (
                        k
                        for k in (entry["tipo_habilidade"], t_key, entry["id"])
                        if k and k in fsc
                    ),
                    entry["tipo_habilidade"] or t_key,
                )
                if skill_key not in fsc and tp_num < 0 and not buy_master:
                    continue
                cur_item = fsc.get(
                    skill_key, {"buyFromMaster": buy_master, "prices": []}
                )
                if isinstance(cur_item, list):
                    prices = list(cur_item)
                    new_item: Any = {"buyFromMaster": buy_master, "prices": prices}
                else:
                    prices = list(cur_item.get("prices", []))
                    new_item = {
                        **cur_item,
                        "buyFromMaster": buy_master,
                        "prices": prices,
                    }
                while len(prices) < lvl:
                    prices.append(-1)
                if prices[lvl - 1] != tp_num or cur_item != new_item:
                    prices[lvl - 1] = tp_num
                    fsc[skill_key] = new_item
                    char_modified = True
            if char_modified:
                char_doc = {**char_doc, "formSkillsCosts": fsc}

    if char_doc is not None and r_obj.get("_groups_reordered"):
        tree_keys = list(r_obj.get("arvores_de_transformacao", {}).keys())
        cur_fsc = dict(char_doc.get("formSkillsCosts", {}))
        reordered_fsc: dict[str, Any] = {}
        for tk in tree_keys:
            if tk in cur_fsc:
                reordered_fsc[tk] = cur_fsc[tk]
        for k, v in cur_fsc.items():
            if k not in reordered_fsc:
                reordered_fsc[k] = v
        if reordered_fsc != cur_fsc:
            char_doc["formSkillsCosts"] = reordered_fsc
            char_modified = True
        if char_doc.get("formLines") != tree_keys:
            char_doc["formLines"] = tree_keys
            char_modified = True

    if char_doc is not None and r_obj.get("_character_dirty") and isinstance(r_obj.get("defaults"), dict):
        char_doc, cd_changed = _merge_race_defaults_into_character_doc(char_doc, r_obj["defaults"])
        if cd_changed:
            char_modified = True

    if char_doc is not None and isinstance(r_obj.get("defaults"), dict) and r_obj["defaults"].get("_racial_skill_dirty"):
        new_rs = str(r_obj["defaults"].get("racial_skill") or "")
        if char_doc.get("racialSkill") != new_rs:
            char_doc["racialSkill"] = new_rs
            char_modified = True

    if char_doc is not None and char_modified:
        atomic_save_json(char_path, char_doc)
        updated += 1

    return updated


# ==================== PER-RACE BACKUP & 1-CLICK RESTORE ====================


def get_race_backup_dir(
    dmz_config_dir: str, race_id: str, backups_dir: str | None = None
) -> str:
    """Return isolated studio backup folder for a specific race (`character.json` + `stats.json`)."""
    clean_race = re.sub(r"[^a-z0-9_-]", "", str(race_id or "").strip().lower())
    if not clean_race:
        raise ValueError("Invalid race ID for backup.")
    b_root = backups_dir or get_backups_dir()
    dmz_norm = os.path.realpath(dmz_config_dir).lower() if dmz_config_dir else "default"
    inst_hash = hashlib.sha256(dmz_norm.encode("utf-8")).hexdigest()[:10]
    return os.path.join(b_root, "race_backups", inst_hash, clean_race)


def get_race_backup_status(
    dmz_config_dir: str, race_id: str, backups_dir: str | None = None
) -> dict[str, Any]:
    """Inspect whether a per-race backup exists and return its timestamp & backed-up filenames."""
    if not dmz_config_dir:
        return {"has_backup": False, "backup_time": "", "files": []}
    try:
        r_bdir = get_race_backup_dir(dmz_config_dir, race_id, backups_dir=backups_dir)
    except ValueError:
        return {"has_backup": False, "backup_time": "", "files": []}
    if not os.path.isdir(r_bdir):
        return {"has_backup": False, "backup_time": "", "files": []}
    files = [fn for fn in ("character.json", "stats.json") if os.path.isfile(os.path.join(r_bdir, fn))]
    if not files:
        return {"has_backup": False, "backup_time": "", "files": []}
    mtime = max(os.path.getmtime(os.path.join(r_bdir, fn)) for fn in files)
    ts = datetime.fromtimestamp(mtime).strftime("%Y-%m-%d %H:%M:%S")
    return {"has_backup": True, "backup_time": ts, "files": files, "backup_dir": r_bdir}


def backup_race_files(
    dmz_config_dir: str,
    race_id: str,
    allowed_roots: list[str] | None = None,
    backups_dir: str | None = None,
    force: bool = False,
) -> dict[str, Any]:
    """Snapshot a race's `character.json` and `stats.json` into the studio backups directory.
    When `force=False`, keeps the pristine first backup intact so Restore returns to original modpack defaults."""
    roots = allowed_roots if allowed_roots is not None else [dmz_config_dir, *default_allowed_roots()]
    safe_dmz = validate_allowed_path(dmz_config_dir, allowed_roots=roots)
    clean_race = re.sub(r"[^a-z0-9_-]", "", str(race_id or "").strip().lower())
    if not clean_race:
        raise ValueError("Invalid race ID.")
    race_dir = validate_allowed_path(os.path.join(safe_dmz, "races", clean_race), allowed_roots=[safe_dmz])
    r_bdir = get_race_backup_dir(safe_dmz, clean_race, backups_dir=backups_dir)
    os.makedirs(r_bdir, exist_ok=True)

    backed_up: list[str] = []
    for fn in ("character.json", "stats.json"):
        src = os.path.join(race_dir, fn)
        dst = os.path.join(r_bdir, fn)
        if os.path.isfile(src) and (force or not os.path.isfile(dst)):
            shutil.copy2(src, dst)
            backed_up.append(fn)

    status = get_race_backup_status(safe_dmz, clean_race, backups_dir=backups_dir)
    return {"ok": True, "copied_files": backed_up, **status}


def restore_race_backup(
    dmz_config_dir: str,
    race_id: str,
    allowed_roots: list[str] | None = None,
    backups_dir: str | None = None,
) -> dict[str, Any]:
    """Restore a race's backed-up `character.json` and `stats.json` atomically back to the modpack
    and return the freshly loaded normalized defaults & stats."""
    roots = allowed_roots if allowed_roots is not None else [dmz_config_dir, *default_allowed_roots()]
    safe_dmz = validate_allowed_path(dmz_config_dir, allowed_roots=roots)
    clean_race = re.sub(r"[^a-z0-9_-]", "", str(race_id or "").strip().lower())
    if not clean_race:
        raise ValueError("Invalid race ID.")
    race_dir = validate_allowed_path(os.path.join(safe_dmz, "races", clean_race), allowed_roots=[safe_dmz])
    r_bdir = get_race_backup_dir(safe_dmz, clean_race, backups_dir=backups_dir)
    if not os.path.isdir(r_bdir):
        raise FileNotFoundError(f"No backup found for race '{clean_race}'.")

    restored_files: list[str] = []
    restored_defaults: dict[str, Any] | None = None
    restored_stats: dict[str, Any] | None = None

    char_bak = os.path.join(r_bdir, "character.json")
    if os.path.isfile(char_bak):
        with open(char_bak, "r", encoding="utf-8") as fh:
            cdoc = json.load(fh)
        atomic_save_json(os.path.join(race_dir, "character.json"), cdoc)
        restored_defaults = _normalize_race_defaults(cdoc)
        restored_files.append("character.json")

    stats_bak = os.path.join(r_bdir, "stats.json")
    if os.path.isfile(stats_bak):
        with open(stats_bak, "r", encoding="utf-8") as fh:
            sdoc = json.load(fh)
        atomic_save_json(os.path.join(race_dir, "stats.json"), sdoc)
        restored_stats = sdoc
        restored_files.append("stats.json")

    if not restored_files:
        raise FileNotFoundError(f"Backup folder for race '{clean_race}' has no JSON files.")

    return {
        "ok": True,
        "race_id": clean_race,
        "restored_files": restored_files,
        "defaults": restored_defaults,
        "stats": restored_stats,
    }


def apply_catalog_to_modpack(
    catalog: dict[str, Any],
    dmz_config_dir: str,
    allowed_roots: list[str] | None = None,
    create_backup: bool = True,
) -> dict[str, Any]:
    """Write all catalog edits directly into DragonMineZ config files safely.
    Backups are created as a compressed .zip inside studio backups directory,
    leaving ZERO backup artifacts inside the modpack directory.
    """
    roots = (
        allowed_roots
        if allowed_roots is not None
        else [dmz_config_dir, *default_allowed_roots()]
    )
    safe_dmz = validate_allowed_path(dmz_config_dir, allowed_roots=roots)

    # Collect files that could be changed for .zip backup
    files_to_backup: list[str] = []
    for r_key, r_obj in catalog.get("racas", {}).items():
        race_dir = os.path.join(safe_dmz, "races", r_key)
        cp = os.path.join(race_dir, "character.json")
        if os.path.isfile(cp):
            files_to_backup.append(cp)
        stp = os.path.join(race_dir, "stats.json")
        if os.path.isfile(stp):
            files_to_backup.append(stp)
        if create_backup and (r_obj.get("_character_dirty") or r_obj.get("_stats_dirty")):
            if os.path.isdir(race_dir):
                try:
                    backup_race_files(safe_dmz, r_key, allowed_roots=[safe_dmz], force=False)
                except Exception:
                    pass
        for t_key, t_obj in r_obj.get("arvores_de_transformacao", {}).items():
            fname = t_obj.get("arquivo") or f"{t_key}.json"
            fp = os.path.join(race_dir, "forms", fname)
            if os.path.isfile(fp):
                files_to_backup.append(fp)
    for g_key, g_obj in catalog.get("formas_universais_e_stack", {}).items():
        fname = g_obj.get("arquivo") or f"{g_key}.json"
        fp = os.path.join(safe_dmz, "forms", fname)
        if os.path.isfile(fp):
            files_to_backup.append(fp)
    sp = os.path.join(safe_dmz, "skills.json")
    if os.path.isfile(sp):
        files_to_backup.append(sp)

    backup_dir = get_backups_dir()
    backup_file: str | None = None
    mirror_dir: str | None = None
    if create_backup and files_to_backup:
        mirror_dir = ensure_original_restore_point(
            files_to_backup, dmz_root=safe_dmz, backups_dir=backup_dir
        )
        backup_file = create_modpack_backup_zip(
            files_to_backup, dmz_root=safe_dmz, backups_dir=backup_dir
        )

    updated_files = 0
    for r_key, r_obj in catalog.get("racas", {}).items():
        updated_files += _sync_race_files(safe_dmz, r_key, r_obj)

    skills_path = os.path.join(safe_dmz, "skills.json")
    skills_doc: dict[str, Any] | None = None
    if os.path.isfile(skills_path):
        with open(skills_path, "r", encoding="utf-8") as fh:
            skills_doc = json.load(fh)
    skills_modified = False

    for g_key, g_obj in catalog.get("formas_universais_e_stack", {}).items():
        fname = g_obj.get("arquivo") or f"{g_key}.json"
        fpath = validate_allowed_path(
            os.path.join(safe_dmz, "forms", fname), allowed_roots=[safe_dmz]
        )
        raw_grp: dict[str, Any] = {}
        if os.path.isfile(fpath):
            with open(fpath, "r", encoding="utf-8") as fh:
                raw_grp = json.load(fh)
        else:
            os.makedirs(os.path.dirname(fpath), exist_ok=True)
            raw_grp = {
                "configVersion": "2.2.1",
                "groupName": g_key,
                "formType": g_obj.get("tipo", g_key),
                "forms": {},
            }
        raw_forms = dict(raw_grp.get("forms", {}))
        grp_changed = False
        current_u_ids = set()
        for entry in g_obj.get("formas", []):
            fid = entry["id"]
            current_u_ids.add(fid)
            if fid in raw_forms:
                new_raw = _apply_entry_to_raw_form(raw_forms[fid], entry)
                if new_raw != raw_forms[fid]:
                    raw_forms[fid] = new_raw
                    grp_changed = True
            else:
                raw_forms[fid] = _create_raw_form_scaffold(entry)
                grp_changed = True

        for existing_fid in list(raw_forms.keys()):
            if existing_fid not in current_u_ids:
                del raw_forms[existing_fid]
                grp_changed = True

        if grp_changed or not os.path.isfile(fpath):
            atomic_save_json(fpath, {**raw_grp, "forms": raw_forms})
            updated_files += 1

        if skills_doc is not None:
            skills_map = dict(skills_doc.get("skills", {}))
            for entry in g_obj.get("formas", []):
                lvl = int(entry["nivel_habilidade"])
                tp_num = int(entry["custo_tp_numerico"])
                if lvl <= 0 or tp_num < 0:
                    continue
                s_key = next(
                    (
                        k
                        for k in (g_key, entry["tipo_habilidade"], entry["id"])
                        if k and k in skills_map
                    ),
                    g_key or entry["tipo_habilidade"],
                )
                if s_key:
                    s_entry = dict(
                        skills_map.get(s_key, {"costs": [], "allowedRaces": []})
                    )
                    costs = list(s_entry.get("costs", []))
                    while len(costs) < lvl:
                        costs.append(-1)
                    if costs[lvl - 1] != tp_num or s_key not in skills_map:
                        costs[lvl - 1] = tp_num
                        s_entry["costs"] = costs
                        skills_map[s_key] = s_entry
                        skills_modified = True
            if skills_modified:
                skills_doc = {**skills_doc, "skills": skills_map}

    if skills_doc is not None:
        skill_offerings = dict(skills_doc.get("skillOfferings", {}))
        offerings_changed = False

        # Ensure masters offer the skills in-game when buyFromMaster is enabled
        for r_obj in catalog.get("racas", {}).values():
            for t_key, t_obj in r_obj.get("arvores_de_transformacao", {}).items():
                for entry in t_obj.get("formas", []):
                    raw_m = str(entry.get("mestre") or "").strip().lower()
                    if entry.get("comprar_no_mestre") and raw_m:
                        s_key = entry.get("tipo_habilidade") or t_key or entry.get("id")
                        for m_id in [m.strip() for m in raw_m.split(",") if m.strip()]:
                            if m_id in skill_offerings:
                                cur_offs = list(skill_offerings[m_id])
                                if s_key not in cur_offs:
                                    cur_offs.append(s_key)
                                    skill_offerings[m_id] = cur_offs
                                    offerings_changed = True
                            else:
                                skill_offerings[m_id] = [s_key]
                                offerings_changed = True

        for g_key, g_obj in catalog.get("formas_universais_e_stack", {}).items():
            for entry in g_obj.get("formas", []):
                raw_m = str(entry.get("mestre") or "").strip().lower()
                if entry.get("comprar_no_mestre") and raw_m:
                    s_key = entry.get("tipo_habilidade") or g_key or entry.get("id")
                    for m_id in [m.strip() for m in raw_m.split(",") if m.strip()]:
                        if m_id in skill_offerings:
                            cur_offs = list(skill_offerings[m_id])
                            if s_key not in cur_offs:
                                cur_offs.append(s_key)
                                skill_offerings[m_id] = cur_offs
                                offerings_changed = True
                        else:
                            skill_offerings[m_id] = [s_key]
                            offerings_changed = True

        if offerings_changed:
            skills_doc["skillOfferings"] = skill_offerings
            skills_modified = True

    if skills_doc is not None and skills_modified:
        atomic_save_json(skills_path, skills_doc)
        updated_files += 1

    return {
        "arquivos_atualizados": updated_files,
        "pasta_backup": backup_dir if updated_files > 0 else None,
        "arquivo_backup": backup_file,
        "caminho_modpack": safe_dmz,
    }


_ADDONS_CACHE: dict[str, tuple[float, list[dict[str, Any]]]] = {}

ECOSYSTEM_MODS_INFO: dict[str, dict[str, Any]] = {
    "dragonminez": {
        "display_name": "DragonMineZ (Core)",
        "category": "principal",
        "config_folder": "config/dragonminez/",
        "aura_style": "dragonminez",
    },
    "dmzultra": {
        "display_name": "DMZ Ultra",
        "category": "principal",
        "config_folder": "config/dmzultra/",
        "aura_style": "dmzultra",
    },
    "dmzsparking": {
        "display_name": "DMZ Sparking! ZERO",
        "category": "principal",
        "config_folder": "config/dmzsparking/",
        "aura_style": "dmzsparking",
    },
    "dmzrevamp": {
        "display_name": "DMZ Revamp",
        "category": "principal",
        "config_folder": "config/dmzrevamp/",
        "aura_style": None,
    },
    "dmzlayers": {
        "display_name": "DMZ Layers",
        "category": "principal",
        "config_folder": "config/dmz_layers/",
        "aura_style": None,
    },
    "dmz_passives_plus": {
        "display_name": "DMZ Passives Plus",
        "category": "principal",
        "config_folder": "config/dmz_passives_plus/",
        "aura_style": None,
    },
    "apothicdmz": {
        "display_name": "Apothic DMZ",
        "category": "complementar",
        "config_folder": "",
        "aura_style": None,
    },
    "dmz_spellbooks": {
        "display_name": "DMZ Spellbooks",
        "category": "complementar",
        "config_folder": "",
        "aura_style": None,
    },
}


def _iter_mods_jar_files(mods_dir: str) -> list[tuple[str, str]]:
    """Return sorted `(filename, full_path)` for `.jar` and `.jar.disabled` in `mods/` and `mods/principais/`."""
    found: list[tuple[str, str]] = []
    search_dirs = [mods_dir]
    sub_principais = os.path.join(mods_dir, "principais")
    if os.path.isdir(sub_principais):
        search_dirs.append(sub_principais)
    seen_names: set[str] = set()
    for sdir in search_dirs:
        if not os.path.isdir(sdir):
            continue
        for fname in sorted(os.listdir(sdir)):
            low = fname.lower()
            if not (low.endswith(".jar") or low.endswith(".jar.disabled")):
                continue
            if fname in seen_names:
                continue
            seen_names.add(fname)
            found.append((fname, os.path.join(sdir, fname)))
    return found


def scan_dmz_addons(instance_dir: str | None, force: bool = False) -> list[dict[str, Any]]:
    """Scan mods directory (and `mods/principais/`) for DMZ ecosystem mods & addons."""
    if not instance_dir or not os.path.isdir(instance_dir):
        return []
    mods_dir = os.path.join(instance_dir, "mods")
    if not os.path.isdir(mods_dir):
        return []

    resolved_mods_key = str(Path(mods_dir).resolve())
    try:
        mtime = os.path.getmtime(mods_dir)
    except OSError:
        mtime = 0.0

    if not force and resolved_mods_key in _ADDONS_CACHE:
        cached_mtime, cached_list = _ADDONS_CACHE[resolved_mods_key]
        if cached_mtime == mtime:
            return copy.deepcopy(cached_list)

    addons: list[dict[str, Any]] = []
    # Estritamente os 5 mods oficiais de referência do Capsule Studio (_referencia_dmz/)
    reference_mod_ids = {
        "dragonminez",
        "dmzultra",
        "dmzrevamp",
        "dmz_passives_plus",
        "dmzpassivesplus",
        "dmzlayers",
    }
    reference_file_re = re.compile(
        r"^(dragonminez|dmzultra|dmzrevamp|dmz_passives_plus|dmzpassivesplus|dmzlayers)(?:[-_]\d|\.)"
    )

    for fname, fpath in _iter_mods_jar_files(mods_dir):
        low = fname.lower()
        is_jar = low.endswith(".jar")
        try:
            size_mb = round(os.path.getsize(fpath) / (1024 * 1024), 2)
        except OSError:
            size_mb = 0.0

        enabled = is_jar
        mod_id = fname.split("-")[0].replace(".jar", "").replace(".disabled", "")
        parsed_from_toml = False
        display_name = mod_id.replace("_", " ").title()
        version = ""
        authors = ""
        description = ""
        contributed_forms: list[str] = []

        # Pré-filtro rápido pelo nome do arquivo ou inspeção de mods.toml apenas para potenciais mods de referência
        is_ref_file = bool(reference_file_re.match(low))
        if not is_ref_file and not any(tok in low for tok in ("dragonminez", "dmz", "passive", "revamp", "layer")):
            continue

        try:
            with zipfile.ZipFile(fpath, "r") as zf:
                namelist = zf.namelist()
                for n in namelist:
                    if n.endswith("mods.toml"):
                        toml_content = zf.read(n).decode(
                            "utf-8", errors="ignore"
                        )
                        m_id = re.search(
                            r'modId\s*=\s*["\']([^"\']+)["\']', toml_content
                        )
                        if m_id:
                            mod_id = m_id.group(1)
                            parsed_from_toml = True
                        m_name = re.search(
                            r'displayName\s*=\s*["\']([^"\']+)["\']',
                            toml_content,
                        )
                        if m_name:
                            display_name = m_name.group(1)
                        m_ver = re.search(
                            r'version\s*=\s*["\']([^"\']+)["\']', toml_content
                        )
                        if m_ver:
                            version = m_ver.group(1)
                        m_auth = re.search(
                            r'authors\s*=\s*["\']([^"\']+)["\']', toml_content
                        )
                        if m_auth:
                            authors = m_auth.group(1)
                        m_desc = re.search(
                            r'description\s*=\s*[\'"]{3}([\s\S]*?)[\'"]{3}',
                            toml_content,
                        ) or re.search(
                            r'description\s*=\s*["\']([^"\']+)["\']',
                            toml_content,
                        )
                        if m_desc:
                            description = m_desc.group(1).strip()
                    if "forms/" in n and n.endswith(".json"):
                        contributed_forms.append(os.path.basename(n)[:-5])
        except (OSError, zipfile.BadZipFile):
            pass

        mod_id_low = mod_id.lower().strip()
        is_supported_ref = (
            (mod_id_low in reference_mod_ids)
            if parsed_from_toml
            else ((mod_id_low in reference_mod_ids) and is_ref_file)
        )
        eco_info = ECOSYSTEM_MODS_INFO.get(mod_id_low)

        if is_supported_ref:
            addons.append(
                {
                    "mod_id": mod_id,
                    "display_name": display_name,
                    "filename": fname,
                    "version": version or "1.0.0",
                    "authors": authors or "Community",
                    "description": (
                        description[:160] + "..."
                        if len(description) > 160
                        else description
                    ),
                    "enabled": enabled,
                    "size_mb": size_mb,
                    "category": eco_info["category"] if eco_info else "addon",
                    "config_folder": eco_info["config_folder"] if eco_info else "",
                    "aura_style": eco_info["aura_style"] if eco_info else None,
                    "contributed_forms": sorted(set(contributed_forms)),
                }
            )

    _ADDONS_CACHE[resolved_mods_key] = (mtime, copy.deepcopy(addons))
    return addons


def toggle_addon_mod(
    instance_dir: str,
    filename: str,
    enable: bool,
    allowed_roots: list[str] | None = None,
) -> dict[str, Any]:
    """Safely enable or disable a mod by renaming between .jar and .jar.disabled."""
    safe_inst = validate_allowed_path(instance_dir, allowed_roots=allowed_roots)
    mods_dir = os.path.join(safe_inst, "mods")
    _ADDONS_CACHE.pop(str(Path(mods_dir).resolve()), None)
    _ADDONS_CACHE.pop(mods_dir, None)
    if not os.path.isdir(mods_dir):
        raise FileNotFoundError(f"Pasta de mods não encontrada: {mods_dir}")

    clean_fname = os.path.basename(filename)
    cur_path = os.path.join(mods_dir, clean_fname)
    target_dir = mods_dir
    if not os.path.isfile(cur_path):
        sub_path = os.path.join(mods_dir, "principais", clean_fname)
        if os.path.isfile(sub_path):
            cur_path = sub_path
            target_dir = os.path.join(mods_dir, "principais")
        else:
            raise FileNotFoundError(
                f"Arquivo do mod não encontrado: {clean_fname}"
            )

    if enable:
        if clean_fname.endswith(".jar.disabled"):
            new_fname = clean_fname[:-9]
            new_path = os.path.join(target_dir, new_fname)
            os.rename(cur_path, new_path)
            return {"ok": True, "filename": new_fname, "enabled": True}
        return {"ok": True, "filename": clean_fname, "enabled": True}
    else:
        if clean_fname.endswith(".jar"):
            new_fname = clean_fname + ".disabled"
            new_path = os.path.join(target_dir, new_fname)
            os.rename(cur_path, new_path)
            return {"ok": True, "filename": new_fname, "enabled": False}
        return {"ok": True, "filename": clean_fname, "enabled": False}


_MOD_ASSETS_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}

ASSET_BLACKLIST_TOKENS = (
    "/item/",
    "/items/",
    "/block/",
    "/blocks/",
    "/gui/",
    "/armor/",
    "/armors/",
    "/models/item",
    "/structures/",
    "/projectiles/",
    "/weapons/",
    "/icons/",
    "/hud/",
    "/environment/",
)


def find_mods_directory(config_or_instance_dir: str | Path | None) -> str | None:
    """Locate the mods folder related to a DMZ config or instance directory."""
    if not config_or_instance_dir:
        return None
    p = Path(config_or_instance_dir)
    candidates = [
        p.parent.parent / "mods",  # config/dragonminez -> instance/mods
        p.parent / "mods",         # config -> instance/mods
        p / "mods",                # instance -> instance/mods
        p / "../mods",
    ]
    for c in candidates:
        try:
            resolved = c.resolve()
            if resolved.is_dir():
                return str(resolved)
        except Exception:
            pass
    return None


def scan_mod_assets(
    mods_dir: str | Path,
    force: bool = False,
    allowed_roots: list[str] | None = None,
) -> dict[str, Any]:
    """Scan .jar files in mods folder in memory and extract character GeckoLib models (.geo.json) and textures (.png)."""
    if not mods_dir or not os.path.isdir(str(mods_dir)):
        return {"models": [], "textures": [], "mods_scanned": 0, "models_count": 0, "textures_count": 0}

    safe_mods_dir = os.path.realpath(str(mods_dir))
    mtime = os.path.getmtime(safe_mods_dir)
    if not force and safe_mods_dir in _MOD_ASSETS_CACHE:
        cached_mtime, cached_val = _MOD_ASSETS_CACHE[safe_mods_dir]
        if cached_mtime == mtime:
            return copy.deepcopy(cached_val)

    models: list[dict[str, Any]] = []
    textures: list[dict[str, Any]] = []
    mods_scanned = 0

    for jname, jpath_str in _iter_mods_jar_files(safe_mods_dir):
        if not jname.lower().endswith(".jar"):
            continue
        mods_scanned += 1
        try:
            with zipfile.ZipFile(jpath_str, "r") as z:
                namelist = z.namelist()
                for n in namelist:
                    nl = n.lower()
                    if any(blk in nl for blk in ASSET_BLACKLIST_TOKENS):
                        continue
                    if n.endswith(".geo.json"):
                        cat = "other"
                        if any(k in nl for k in ("hair", "pelo", "cabelo", "form_parts")):
                            cat = "hair"
                        elif any(k in nl for k in ("tail", "cola")):
                            cat = "tail"
                        elif any(k in nl for k in ("horn", "antenna", "oreja", "cuerno")):
                            cat = "horn"
                        elif any(k in nl for k in ("race", "frostdemon", "bioandroid", "majin", "glind", "body", "human", "oozaru")):
                            cat = "body"
                        elif "aura" in nl or "spark" in nl:
                            cat = "aura"
                        elif "sagas" in nl:
                            cat = "sagas"

                        ident = Path(n).stem
                        bnames: list[str] = []
                        tex_w, tex_h = 64, 64
                        try:
                            raw_data = json.loads(z.read(n).decode("utf-8", errors="ignore"))
                            geos = raw_data.get("minecraft:geometry", [])
                            if geos:
                                g0 = geos[0]
                                ident = g0.get("description", {}).get("identifier", ident)
                                tex_w = g0.get("description", {}).get("texture_width", 64)
                                tex_h = g0.get("description", {}).get("texture_height", 64)
                                bnames = [b.get("name", "") for b in g0.get("bones", []) if b.get("name")]
                        except Exception:
                            pass

                        display = Path(n).name.replace(".geo.json", "").replace("_", " ").title()
                        models.append({
                            "id": ident,
                            "display_name": display,
                            "jar": jname,
                            "path": n,
                            "category": cat,
                            "bones": bnames[:25],
                            "texture_size": [tex_w, tex_h],
                        })

                    elif n.endswith(".png") and "textures" in n:
                        if any(k in nl for k in ("race", "aura", "hair", "skin", "eye", "body", "effect", "particle", "entity", "form_parts")):
                            cat = "other"
                            if "aura" in nl or "/ki/" in nl:
                                cat = "aura"
                            elif "hair" in nl:
                                cat = "hair"
                            elif "eye" in nl or "face" in nl:
                                cat = "eyes"
                            elif any(k in nl for k in ("race", "skin", "body", "entity")):
                                cat = "skin"

                            display = Path(n).name.replace(".png", "").replace("_", " ").title()
                            textures.append({
                                "id": n,
                                "display_name": display,
                                "jar": jname,
                                "path": n,
                                "category": cat,
                            })
        except Exception:
            pass

    result = {
        "models": models,
        "textures": textures,
        "mods_scanned": mods_scanned,
        "models_count": len(models),
        "textures_count": len(textures),
    }
    _MOD_ASSETS_CACHE[safe_mods_dir] = (mtime, copy.deepcopy(result))
    return result


def read_mod_asset(
    mods_dir: str | Path,
    jar_name: str,
    internal_path: str,
    allowed_roots: list[str] | None = None,
) -> bytes | None:
    """Read binary bytes of a GeckoLib model or PNG texture from a mod .jar archive."""
    if not mods_dir or not jar_name or not internal_path:
        return None
    safe_mods_dir = os.path.realpath(str(mods_dir))
    clean_jar = os.path.basename(jar_name)
    jar_path = os.path.join(safe_mods_dir, clean_jar)
    if not os.path.isfile(jar_path):
        alt_path = os.path.join(safe_mods_dir, "principais", clean_jar)
        if os.path.isfile(alt_path):
            jar_path = alt_path
        else:
            return None

    norm_internal = internal_path.replace("\\", "/").lstrip("/")
    if ".." in norm_internal:
        return None

    try:
        with zipfile.ZipFile(jar_path, "r") as z:
            if norm_internal in z.namelist():
                return z.read(norm_internal)
    except Exception:
        return None
    return None


def get_bundled_assets_manifest() -> dict[str, Any]:
    """Return the bundled 3D character assets manifest from `assets/dmz_bundled_cache/asset_manifest.json`."""
    base_dir = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    manifest_file = base_dir / "assets" / "dmz_bundled_cache" / "asset_manifest.json"
    if manifest_file.is_file():
        try:
            return json.loads(manifest_file.read_text(encoding="utf-8"))
        except Exception:
            pass
    try:
        from extract_dmz_bundled_assets import ensure_bundled_cache_populated

        return ensure_bundled_cache_populated()
    except Exception:
        return {"hairs": [], "bodies": [], "skins": [], "overlays": [], "auras": {}}


def _parse_simple_toml_sections(text: str) -> dict[str, dict[str, Any]]:
    """Lightweight comment-safe TOML section reader for Forge common.toml configs."""
    sections: dict[str, dict[str, Any]] = {}
    cur_sec = ""
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("[") and line.endswith("]"):
            cur_sec = line[1:-1].strip()
            sections.setdefault(cur_sec, {})
            continue
        if "=" in line and cur_sec:
            key, val_str = [p.strip() for p in line.split("=", 1)]
            if val_str.lower() in ("true", "false"):
                parsed: Any = val_str.lower() == "true"
            elif val_str.startswith('"') and val_str.endswith('"'):
                parsed = val_str[1:-1]
            elif val_str.startswith("[") and val_str.endswith("]"):
                try:
                    parsed = json.loads(val_str)
                except Exception:
                    parsed = val_str
            else:
                try:
                    parsed = float(val_str) if ("." in val_str or "e" in val_str.lower()) else int(val_str)
                except ValueError:
                    parsed = val_str
            sections[cur_sec][key] = parsed
    return sections


def _patch_toml_section_values(text: str, section_updates: dict[str, dict[str, Any]]) -> tuple[str, int]:
    """Surgically update only modified keys inside target TOML sections while preserving all comments/layout."""
    lines = text.splitlines(keepends=True)
    cur_sec = ""
    changed = 0
    out_lines: list[str] = []
    for raw_line in lines:
        stripped = raw_line.strip()
        if stripped.startswith("[") and stripped.endswith("]"):
            cur_sec = stripped[1:-1].strip()
            out_lines.append(raw_line)
            continue
        if cur_sec in section_updates and stripped and not stripped.startswith("#") and "=" in stripped:
            m_kv = re.match(r"^(\s*)([A-Za-z0-9_.-]+)(\s*=\s*)(.*?)(\r?\n?)$", raw_line)
            if m_kv:
                indent, key, eq, old_val, nl = m_kv.groups()
                if key in section_updates[cur_sec]:
                    new_v = section_updates[cur_sec][key]
                    if isinstance(new_v, bool):
                        fmt_v = "true" if new_v else "false"
                    elif isinstance(new_v, (int, float)):
                        fmt_v = str(new_v)
                    elif isinstance(new_v, list):
                        fmt_v = json.dumps(new_v, ensure_ascii=False)
                    else:
                        fmt_v = json.dumps(str(new_v), ensure_ascii=False)
                    if fmt_v != old_val.strip():
                        out_lines.append(f"{indent}{key}{eq}{fmt_v}{nl or os.linesep}")
                        changed += 1
                        continue
        out_lines.append(raw_line)
    return "".join(out_lines), changed


def load_passives_config(dmz_config_dir: str | None = None) -> dict[str, Any]:
    """Load bundled passives catalog + live values from DMZPassives+ TOML, DMZUltra [linepassives], and race character.json."""
    base_dir = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    cat_path = base_dir / "assets" / "dmz_bundled_cache" / "passives_catalog.json"
    catalog_data: dict[str, Any] = {}
    if cat_path.is_file():
        try:
            catalog_data = json.loads(cat_path.read_text(encoding="utf-8"))
        except Exception:
            catalog_data = {}

    passives_plus_values: dict[str, dict[str, Any]] = {}
    line_passives_values: dict[str, Any] = {}
    race_skills: dict[str, str] = {}
    files_detected: dict[str, str] = {}

    if dmz_config_dir and os.path.isdir(dmz_config_dir):
        cfg_root = os.path.dirname(os.path.realpath(dmz_config_dir))
        pp_toml = os.path.join(cfg_root, "DMZPassives+", "dmzpassivesplus-common.toml")
        if os.path.isfile(pp_toml):
            files_detected["dmz_passives_plus"] = pp_toml
            try:
                passives_plus_values = _parse_simple_toml_sections(
                    Path(pp_toml).read_text(encoding="utf-8", errors="replace")
                )
            except OSError:
                pass

        ultra_toml = os.path.join(cfg_root, "dmzultra-common.toml")
        if os.path.isfile(ultra_toml):
            files_detected["dmz_ultra_toml"] = ultra_toml
            try:
                sec_all = _parse_simple_toml_sections(
                    Path(ultra_toml).read_text(encoding="utf-8", errors="replace")
                )
                line_passives_values = dict(sec_all.get("linepassives") or {})
            except OSError:
                pass

        races_dir = os.path.join(dmz_config_dir, "races")
        if os.path.isdir(races_dir):
            for rname in sorted(os.listdir(races_dir)):
                cpath = os.path.join(races_dir, rname, "character.json")
                if os.path.isfile(cpath):
                    try:
                        cdoc = json.loads(Path(cpath).read_text(encoding="utf-8-sig"))
                        race_skills[rname] = str(cdoc.get("racialSkill") or "")
                    except Exception:
                        pass

    return {
        "ok": True,
        "catalog": catalog_data,
        "passives_plus_values": passives_plus_values,
        "line_passives_values": line_passives_values,
        "race_skills": race_skills,
        "files_detected": files_detected,
    }


def save_passives_config(
    dmz_config_dir: str,
    payload: dict[str, Any],
    allowed_roots: list[str] | None = None,
) -> dict[str, Any]:
    """Surgically persist DMZPassives+ TOML, DMZUltra [linepassives] TOML, and race character.json racialSkill."""
    if not dmz_config_dir or not os.path.isdir(dmz_config_dir):
        raise ValueError("Pasta do modpack não configurada para salvar passivas.")
    roots = allowed_roots if allowed_roots is not None else [dmz_config_dir, os.path.dirname(os.path.realpath(dmz_config_dir)), *default_allowed_roots()]
    safe_dmz = validate_allowed_path(dmz_config_dir, allowed_roots=roots)
    cfg_root = validate_allowed_path(os.path.dirname(safe_dmz), allowed_roots=roots)

    updated_files: list[str] = []

    pp_updates = payload.get("passives_plus_values")
    if isinstance(pp_updates, dict) and pp_updates:
        pp_toml = os.path.join(cfg_root, "DMZPassives+", "dmzpassivesplus-common.toml")
        if os.path.isfile(pp_toml):
            old_txt = Path(pp_toml).read_text(encoding="utf-8", errors="replace")
            new_txt, count = _patch_toml_section_values(old_txt, pp_updates)
            if count > 0:
                Path(pp_toml).write_text(new_txt, encoding="utf-8")
                updated_files.append(pp_toml)

    lp_updates = payload.get("line_passives_values")
    if isinstance(lp_updates, dict) and lp_updates:
        ultra_toml = os.path.join(cfg_root, "dmzultra-common.toml")
        if os.path.isfile(ultra_toml):
            old_txt = Path(ultra_toml).read_text(encoding="utf-8", errors="replace")
            new_txt, count = _patch_toml_section_values(old_txt, {"linepassives": lp_updates})
            if count > 0:
                Path(ultra_toml).write_text(new_txt, encoding="utf-8")
                updated_files.append(ultra_toml)

    race_skills = payload.get("race_skills")
    if isinstance(race_skills, dict):
        races_dir = os.path.join(safe_dmz, "races")
        for rname, rskill in race_skills.items():
            cpath = os.path.join(races_dir, str(rname), "character.json")
            if os.path.isfile(cpath):
                try:
                    cdoc = json.loads(Path(cpath).read_text(encoding="utf-8-sig"))
                    clean_s = str(rskill or "").strip()
                    if cdoc.get("racialSkill") != clean_s:
                        cdoc["racialSkill"] = clean_s
                        atomic_save_json(cpath, cdoc)
                        updated_files.append(cpath)
                except Exception:
                    continue

    return {
        "ok": True,
        "updated_files": updated_files,
        "updated_count": len(updated_files),
    }
