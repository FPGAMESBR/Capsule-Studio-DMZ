"""Visual Desktop GUI & Localhost API Server for Dragon Mine Z Transformations.

Serves the interactive 3-pane editor strictly on 127.0.0.1 with per-session
CSRF token protection, immutable Undo/Redo snapshots, configurable modpack path,
and native pywebview window.
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import threading
import time
from typing import Any
import webbrowser

if sys.stdout is None:
    sys.stdout = open(os.devnull, "w", encoding="utf-8")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w", encoding="utf-8")

# Ensure standalone editor directory is importable when launched directly via pythonw.exe
_PROJECT_ROOT = os.path.abspath(os.path.dirname(__file__))
if _PROJECT_ROOT not in sys.path:
    sys.path.insert(0, _PROJECT_ROOT)

from dmz_form_editor_core import (  # noqa: E402
    DEFAULT_DESKTOP_JSON,
    DEFAULT_DMZ_CONFIG_DIR,
    DEFAULT_INSTANCE_JSON,
    MASTER_FRIENDLY_NAMES,
    MAX_SHARE_CODE_JSON_DEPTH,
    SecurityPathError,
    _reject_non_finite_json_constant,
    _validate_json_structure,
    add_form,
    allocate_all_from_staging,
    allocate_from_staging,
    analyze_import_payload,
    apply_batch_balance,
    apply_batch_scale,
    apply_form_update,
    auto_scale_tree,
    classify_catalog_forms_against_modpack,
    clear_staging_dock,
    compute_drain_rates_and_autonomy,
    compute_state_diff,
    compute_stats_and_bars,
    create_race,
    decode_share_code,
    default_allowed_roots,
    delete_form,
    detect_addons_from_catalog,
    detect_environment_paths,
    duplicate_form,
    encode_share_code,
    execute_smart_import,
    export_selective_package,
    generate_form_line,
    import_to_staging,
    is_share_code,
    move_form,
    remove_batch_from_staging,
    remove_from_staging,
    reorder_forms,
    reorder_groups,
    update_race_config,
    update_race_racial_skill,
    validate_allowed_path,
    validate_integrity,
)
from dmz_balance_engine import (  # noqa: E402
    apply_smart_balance as engine_apply_smart_balance,
    auto_detect_balance_profile,
    get_scale_tier_benchmarks,
    load_balance_engine_data,
    preview_smart_balance as engine_preview_smart_balance,
    read_revamp_form_mitigation,
    read_ultra_zero_hp_drain_flag,
)
from dmz_form_editor_io import (  # noqa: E402
    apply_catalog_to_modpack,
    backup_race_files,
    find_mods_directory,
    get_backups_dir,
    get_bundled_assets_manifest,
    get_race_backup_status,
    list_backups,
    load_catalog_from_json,
    load_catalog_from_modpack,
    load_passives_config,
    read_mod_asset,
    restore_original_modpack,
    restore_race_backup,
    save_catalog_to_json,
    save_passives_config,
    scan_dmz_addons,
    scan_mod_assets,
    toggle_addon_mod,
)
import copy
from balance_all_races import balance_catalog
from dmz_form_editor_sagas import (  # noqa: E402
    extract_dmz_items_catalog,
    extract_modpack_sagas,
    load_editor_settings,
    resolve_modpack_config_dir,
    save_editor_settings,
)

_BUNDLE_DIR = getattr(sys, "_MEIPASS", _PROJECT_ROOT)
_APP_DIR = (
    os.path.dirname(os.path.abspath(sys.executable))
    if getattr(sys, "frozen", False)
    else _PROJECT_ROOT
)
ASSETS_DIR = os.path.join(_BUNDLE_DIR, "assets")
APP_VERSION = "2.5.1"
GITHUB_REPO = "FPGAMESBR/Capsule-Studio-DMZ"
DEFAULT_SETTINGS_PATH = os.path.join(
    _APP_DIR, "capsule_studio_settings.json"
)


def _parse_semver(tag: str) -> tuple[int, ...]:
    cleaned = str(tag or "").strip().lstrip("vV")
    nums: list[int] = []
    for part in cleaned.split("."):
        digits = "".join(ch for ch in part if ch.isdigit())
        if digits:
            nums.append(int(digits))
        else:
            break
    return tuple(nums) if nums else (0,)


def _detect_json_format(path_or_data: Any) -> str:
    """Return `'en'` for `capsule_studio_v2` English schema, else `'pt'`."""
    data = path_or_data
    if isinstance(path_or_data, str):
        if not path_or_data or not os.path.isfile(path_or_data):
            return "pt"
        try:
            with open(path_or_data, "r", encoding="utf-8-sig") as fh:
                data = json.load(fh)
        except Exception:
            return "pt"
    if isinstance(data, dict):
        if data.get("format") == "capsule_studio_v2" or (
            ("races" in data or "universal_forms" in data) and "racas" not in data
        ):
            return "en"
    return "pt"
LEGACY_SETTINGS_PATH = os.path.join(
    _APP_DIR, "dmz_editor_settings.json"
)
MAX_HISTORY = 30
MAX_BODY_BYTES = 16 * 1024 * 1024


def _empty_catalog() -> dict[str, Any]:
    return {
        "titulo": "Capsule Studio - Dragon Mine Z Transformations Catalog",
        "versao_modpack": "Dragon Mine Z 1.20.1",
        "caminho_modpack": "",
        "total_racas": 0,
        "total_transformacoes": 0,
        "racas": {},
        "formas_universais_e_stack": {},
        "opcoes_sagas": extract_modpack_sagas(None, {}),
        "opcoes_mestres": [
            {"id": m_id, "nome": m_name}
            for m_id, m_name in sorted(MASTER_FRIENDLY_NAMES.items(), key=lambda x: x[1])
        ],
    }


def _hidden_startupinfo() -> Any:
    if sys.platform != "win32":
        return None
    si = subprocess.STARTUPINFO()
    si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    si.wShowWindow = 0  # SW_HIDE
    return si


def _powershell_pick_folder(start_dir: str = "") -> str:
    """Native topmost Windows folder picker via isolated PowerShell process."""
    start = (
        start_dir
        if (start_dir and os.path.isdir(start_dir))
        else os.path.expanduser("~")
    )
    clean_start = start.replace("'", "''")
    script = (
        "[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null; "
        "$f = New-Object System.Windows.Forms.FolderBrowserDialog; "
        "$f.Description = 'Select Modpack or config/dragonminez Folder'; "
        f"$f.SelectedPath = '{clean_start}'; "
        "$f.ShowNewFolderButton = $false; "
        "$form = New-Object System.Windows.Forms.Form; "
        "$form.TopMost = $true; "
        "if ($f.ShowDialog($form) -eq [System.Windows.Forms.DialogResult]::OK) { "
        "    Write-Output $f.SelectedPath "
        "}"
    )
    try:
        res = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
            capture_output=True,
            text=True,
            creationflags=0x08000000,
            startupinfo=_hidden_startupinfo(),
            timeout=180,
        )
        return res.stdout.strip()
    except Exception:
        return ""


def _powershell_pick_json(start_dir: str = "") -> str:
    """Native topmost Windows OpenFileDialog via isolated PowerShell process."""
    start = (
        start_dir
        if (start_dir and os.path.isdir(start_dir))
        else os.path.expanduser("~")
    )
    clean_start = start.replace("'", "''")
    script = (
        "[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null; "
        "$f = New-Object System.Windows.Forms.OpenFileDialog; "
        "$f.Title = 'Select Transformations .json File'; "
        "$f.Filter = 'JSON Files (*.json)|*.json|All Files (*.*)|*.*'; "
        f"$f.InitialDirectory = '{clean_start}'; "
        "$form = New-Object System.Windows.Forms.Form; "
        "$form.TopMost = $true; "
        "if ($f.ShowDialog($form) -eq [System.Windows.Forms.DialogResult]::OK) { "
        "    Write-Output $f.FileName "
        "}"
    )
    try:
        res = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
            capture_output=True,
            text=True,
            creationflags=0x08000000,
            startupinfo=_hidden_startupinfo(),
            timeout=180,
        )
        return res.stdout.strip()
    except Exception:
        return ""


def _powershell_save_json(
    start_dir: str = "", default_filename: str = "capsule_studio_forms.json"
) -> tuple[str, bool]:
    """Native topmost Windows SaveFileDialog via isolated PowerShell process.

    Returns `(chosen_path, dialog_shown)` so Cancel does not fall through to a second dialog.
    """
    desktop_dir = os.path.join(os.path.expanduser("~"), "Desktop")
    start = (
        start_dir
        if (start_dir and os.path.isdir(start_dir))
        else (desktop_dir if os.path.isdir(desktop_dir) else os.path.expanduser("~"))
    )
    safe_name = os.path.basename(str(default_filename or "capsule_studio_forms.json").strip())
    safe_name = safe_name.replace("'", "").replace('"', "") or "capsule_studio_forms.json"
    if not safe_name.lower().endswith(".json"):
        safe_name = f"{safe_name}.json"

    clean_start = start.replace("'", "''")
    clean_name = safe_name.replace("'", "''")
    script = (
        "[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null; "
        "$f = New-Object System.Windows.Forms.SaveFileDialog; "
        "$f.Title = 'Export Dragon Mine Z Forms (.json)'; "
        "$f.Filter = 'JSON Files (*.json)|*.json|All Files (*.*)|*.*'; "
        "$f.DefaultExt = 'json'; "
        "$f.AddExtension = $true; "
        "$f.OverwritePrompt = $true; "
        f"$f.InitialDirectory = '{clean_start}'; "
        f"$f.FileName = '{clean_name}'; "
        "$form = New-Object System.Windows.Forms.Form; "
        "$form.TopMost = $true; "
        "if ($f.ShowDialog($form) -eq [System.Windows.Forms.DialogResult]::OK) { "
        "    Write-Output $f.FileName "
        "}"
    )
    try:
        res = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
            capture_output=True,
            text=True,
            creationflags=0x08000000,
            startupinfo=_hidden_startupinfo(),
            timeout=180,
        )
        if res.returncode == 0:
            return res.stdout.strip(), True
        return "", False
    except Exception:
        return "", False


class EditorController:
    """Thread-safe controller managing immutable catalog snapshots and persistence."""

    def __init__(
        self,
        dmz_config_dir: str = "",
        desktop_json_path: str = "",
        instance_json_path: str = "",
        allowed_roots: list[str] | None = None,
        settings_path: str | None = None,
    ) -> None:
        self._lock = threading.Lock()
        self._strict_roots = allowed_roots is not None
        self._allowed_roots = (
            list(allowed_roots)
            if allowed_roots is not None
            else default_allowed_roots()
        )
        self._settings_path = (
            settings_path
            if settings_path is not None
            else (None if self._strict_roots else DEFAULT_SETTINGS_PATH)
        )
        self._dmz_config_dir = dmz_config_dir if (dmz_config_dir and os.path.isdir(dmz_config_dir)) else ""
        self._desktop_json_path = desktop_json_path if (desktop_json_path and os.path.isfile(desktop_json_path)) else (desktop_json_path if self._strict_roots else "")
        self._instance_json_path = instance_json_path if (instance_json_path and os.path.isfile(instance_json_path)) else (instance_json_path if self._strict_roots else "")
        self._window_ref: Any = None
        self._recent_dropped_paths: list[tuple[float, str]] = []
        self._drop_event = threading.Event()
        self._native_drop_hook_active = False

        if self._settings_path:
            saved = load_editor_settings(self._settings_path)
            if not saved and os.path.isfile(LEGACY_SETTINGS_PATH):
                saved = load_editor_settings(LEGACY_SETTINGS_PATH)
            saved_dmz = saved.get("dmz_config_dir", "").strip()
            if saved_dmz and os.path.isdir(saved_dmz):
                self._dmz_config_dir = saved_dmz
                self._instance_json_path = os.path.join(
                    saved_dmz, "todas_as_transformacoes.json"
                )
                if not self._strict_roots:
                    self._authorize_modpack_root(saved_dmz)
            saved_json = saved.get("desktop_json_path", "").strip()
            if saved_json and os.path.isfile(saved_json):
                self._desktop_json_path = saved_json
                if not self._strict_roots:
                    j_dir = os.path.dirname(os.path.realpath(saved_json))
                    if j_dir and j_dir not in self._allowed_roots:
                        self._allowed_roots = [*self._allowed_roots, j_dir]

        self._undo_stack: list[dict[str, Any]] = []
        self._redo_stack: list[dict[str, Any]] = []
        self._dirty = False
        self._source = "unconfigured"
        self._language = "en"
        self._disabled_addons: set[str] = set()
        self._desktop_json_format = _detect_json_format(self._desktop_json_path)
        self._update_cache: dict[str, Any] | None = None
        if self._settings_path:
            try:
                all_saved = load_editor_settings(self._settings_path)
                saved_lang = all_saved.get("language", "en")
                if saved_lang in ("pt", "en"):
                    self._language = saved_lang
                raw_disabled = all_saved.get("disabled_addons", "")
                for tok in str(raw_disabled or "").split(","):
                    norm_tok = self._normalize_addon_id(tok)
                    if norm_tok and norm_tok != "dragonminez":
                        self._disabled_addons.add(norm_tok)
            except Exception:
                pass
        self._catalog = self._initial_load()
        self._baseline_catalog = copy.deepcopy(self._catalog)
        self._staging_dock: list[dict[str, Any]] = []

    def attach_window(self, window: Any) -> None:
        self._window_ref = window

    def set_native_drop_hook_active(self, active: bool) -> None:
        with self._lock:
            self._native_drop_hook_active = bool(active)

    def record_dropped_file_path(self, full_path: str) -> None:
        """Record a real local file path delivered by pywebview WebView2 native drop."""
        cleaned = str(full_path or "").strip()
        if not cleaned:
            return
        try:
            resolved = os.path.realpath(cleaned)
        except OSError:
            return
        if not os.path.isfile(resolved):
            return
        now = time.monotonic()
        with self._lock:
            filtered = [
                (ts, p)
                for ts, p in self._recent_dropped_paths
                if (now - ts) <= 60.0 and os.path.normcase(p) != os.path.normcase(resolved)
            ]
            filtered.append((now, resolved))
            self._recent_dropped_paths = filtered[-16:]
            self._drop_event.set()

    def _authorize_modpack_root(self, dmz_dir: str) -> None:
        real_dmz = os.path.realpath(dmz_dir)
        inst_root = os.path.dirname(os.path.dirname(real_dmz))
        for candidate in (real_dmz, inst_root):
            if candidate and candidate not in self._allowed_roots:
                self._allowed_roots = [*self._allowed_roots, candidate]

    def _initial_load(self) -> dict[str, Any]:
        # 1. Explicit user-linked working JSON takes priority if present.
        if self._desktop_json_path and os.path.isfile(self._desktop_json_path):
            try:
                loaded = load_catalog_from_json(
                    self._desktop_json_path, allowed_roots=self._allowed_roots
                )
                if loaded and loaded.get("racas"):
                    self._source = "json"
                    self._desktop_json_format = _detect_json_format(self._desktop_json_path)
                    return loaded
            except Exception:
                pass
        # 2. Live modpack directory ALWAYS takes priority over the internal
        #    `todas_as_transformacoes.json` cache so external modpack updates are never masked.
        if self._dmz_config_dir and os.path.isdir(self._dmz_config_dir):
            self._source = "modpack"
            return load_catalog_from_modpack(
                self._dmz_config_dir, allowed_roots=self._allowed_roots
            )
        # 3. Fallback to instance JSON only when modpack directory is unavailable.
        if self._instance_json_path and os.path.isfile(self._instance_json_path):
            try:
                loaded = load_catalog_from_json(
                    self._instance_json_path, allowed_roots=self._allowed_roots
                )
                if loaded and loaded.get("racas"):
                    self._source = "json"
                    return loaded
            except Exception:
                pass
        self._source = "unconfigured"
        return _empty_catalog()

    def _compute_modified_form_keys_unlocked(self) -> list[str]:
        if not self._dirty:
            return []
        try:
            diff = compute_state_diff(self._baseline_catalog, self._catalog)
            return list(diff.get("modified_keys") or [])
        except Exception:
            return []

    def _build_state_unlocked(
        self, extra: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        modpack_ok = bool(self._dmz_config_dir and os.path.isdir(self._dmz_config_dir))
        json_ok = bool(
            (self._desktop_json_path and os.path.isfile(self._desktop_json_path))
            or (self._instance_json_path and os.path.isfile(self._instance_json_path))
        )
        addons_list = self._get_addons_unlocked(force=False)
        detected_addon_ids = sorted(
            {
                str(a.get("mod_id_normalized") or "")
                for a in addons_list
                if a.get("mod_id_normalized")
            }
            | {"dragonminez"}
        )
        active_addon_ids = sorted(
            {
                str(a.get("mod_id_normalized") or "")
                for a in addons_list
                if a.get("studio_enabled") and a.get("mod_id_normalized")
            }
            | {"dragonminez"}
        )
        cfg_bal = load_balance_engine_data()
        ultra_zero_hp = bool(read_ultra_zero_hp_drain_flag(self._dmz_config_dir)) if modpack_ok else False
        revamp_mit = read_revamp_form_mitigation(self._dmz_config_dir) if modpack_ok else None
        base: dict[str, Any] = {
            "ok": True,
            "app_version": APP_VERSION,
            "catalog": self._catalog,
            "staging_dock": list(self._staging_dock),
            "source": self._source,
            "needs_setup": not modpack_ok and not json_ok and not bool((self._catalog or {}).get("racas")),
            "dirty": self._dirty,
            "modified_form_keys": self._compute_modified_form_keys_unlocked(),
            "can_undo": len(self._undo_stack) > 0,
            "can_redo": len(self._redo_stack) > 0,
            "modpack_available": modpack_ok,
            "desktop_json": self._desktop_json_path,
            "desktop_json_format": self._desktop_json_format,
            "instance_json": self._instance_json_path,
            "dmz_config_dir": self._dmz_config_dir,
            "default_dmz_config_dir": DEFAULT_DMZ_CONFIG_DIR,
            "language": self._language,
            "disabled_addons": sorted(self._disabled_addons),
            "detected_addons": detected_addon_ids,
            "active_addons": active_addon_ids,
            "ultra_zero_hp_drain": ultra_zero_hp,
            "revamp_form_mitigation": revamp_mit,
            "balance_passive_factors": cfg_bal.get("passive_factors") or {},
            "balance_human_android_trees": cfg_bal.get("human_android_trees") or ["androidforms", "hellfusion", "majincells"],
            "balance_tier_benchmarks": {
                "standard": get_scale_tier_benchmarks("standard", data=cfg_bal),
                "revamp": get_scale_tier_benchmarks("revamp", data=cfg_bal),
            },
        }
        if extra:
            return {**base, **extra}
        return base

    def get_state_payload(self) -> dict[str, Any]:
        with self._lock:
            return self._build_state_unlocked()

    def _push_undo_unlocked(self) -> None:
        self._undo_stack = [*self._undo_stack[-(MAX_HISTORY - 1) :], self._catalog]
        self._redo_stack = []

    def update_form(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("Invalid payload for form update.")
        with self._lock:
            next_catalog = apply_form_update(self._catalog, payload)
            self._push_undo_unlocked()
            self._catalog = next_catalog
            self._dirty = True
            return self._build_state_unlocked()

    def get_passives_state(self) -> dict[str, Any]:
        with self._lock:
            cfg_dir = self._dmz_config_dir
            state = load_passives_config(cfg_dir)
            # Sync racial_skills from in-memory catalog too (in case edited before Apply)
            r_skills = dict(state.get("race_skills") or {})
            for r_id, r_obj in (self._catalog.get("racas") or {}).items():
                defs = r_obj.get("defaults") or {}
                if "racial_skill" in defs:
                    r_skills[r_id] = str(defs.get("racial_skill") or "")
            state["race_skills"] = r_skills
            addons_list = self._get_addons_unlocked(force=False)
            state["disabled_addons"] = sorted(self._disabled_addons)
            state["active_addons"] = sorted(
                {str(a.get("mod_id_normalized") or "") for a in addons_list if a.get("studio_enabled")}
                | {"dragonminez"}
            )
            return state

    def get_items_catalog(self, force: bool = False) -> dict[str, Any]:
        with self._lock:
            inst_dir = (
                os.path.dirname(os.path.dirname(self._dmz_config_dir))
                if self._dmz_config_dir
                else ""
            )
            has_live_mods = bool(inst_dir and os.path.isdir(os.path.join(inst_dir, "mods")))
            cache_key = inst_dir if has_live_mods else "__offline__"
            cached = getattr(self, "_items_cache", None)
            if not force and isinstance(cached, tuple) and cached[0] == cache_key:
                items = cached[1]
            else:
                items = extract_dmz_items_catalog(inst_dir if has_live_mods else None)
                self._items_cache = (cache_key, items)
            known_dmz_addons = {"dmzultra", "dmzrevamp", "dmz_passives_plus", "dmzlayers"}
            has_loaded_context = has_live_mods or bool(
                (self._catalog or {}).get("total_transformacoes")
            )
            addons_list = self._get_addons_unlocked(force=False)
            active_set = {
                str(a.get("mod_id_normalized") or "")
                for a in addons_list
                if a.get("studio_enabled")
            } | {"dragonminez"}
            filtered_items = []
            for it in items:
                ns = self._normalize_addon_id(str((it.get("id") if isinstance(it, dict) else it) or "").split(":", 1)[0])
                if has_loaded_context and ns in known_dmz_addons and ns not in active_set:
                    continue
                if self._is_addon_disabled_unlocked(ns):
                    continue
                filtered_items.append(it)
            return {
                "ok": True,
                "items": filtered_items,
                "total": len(filtered_items),
                "modpack_filtered": has_live_mods,
            }

    def set_race_racial_skill(self, payload: dict[str, Any]) -> dict[str, Any]:
        race_id = str(payload.get("race_id") or payload.get("raca") or "").strip().lower()
        racial_skill = str(payload.get("racial_skill") or "").strip()
        if not race_id:
            raise ValueError("Target race is required.")
        with self._lock:
            next_catalog = update_race_racial_skill(self._catalog, race_id, racial_skill)
            self._push_undo_unlocked()
            self._catalog = next_catalog
            self._dirty = True
            return self._build_state_unlocked()

    def save_passives_state(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            race_skills = payload.get("race_skills")
            if isinstance(race_skills, dict):
                next_cat = self._catalog
                for r_id, r_sk in race_skills.items():
                    if r_id in (next_cat.get("racas") or {}):
                        next_cat = update_race_racial_skill(next_cat, r_id, str(r_sk or ""))
                if next_cat is not self._catalog:
                    self._push_undo_unlocked()
                    self._catalog = next_cat
                    self._dirty = True
            res = {"ok": True, "updated_files": [], "updated_count": 0}
            if self._dmz_config_dir and os.path.isdir(self._dmz_config_dir):
                res = save_passives_config(self._dmz_config_dir, payload)
            return {**res, "passives": self.get_passives_state()}

    def batch_balance(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("Invalid payload for batch balance.")
        with self._lock:
            next_catalog = apply_batch_balance(self._catalog, payload)
            self._push_undo_unlocked()
            self._catalog = next_catalog
            self._dirty = True
            return self._build_state_unlocked()

    def batch_scale(self, payload: dict[str, Any]) -> dict[str, Any]:
        return self.batch_balance(payload)

    def detect_smart_balance(self) -> dict[str, Any]:
        """Auto-detect recommended 3-layer Smart Balance preset for the loaded catalog."""
        with self._lock:
            addons = self._get_addons_unlocked(force=False)
            detected = auto_detect_balance_profile(
                self._catalog,
                installed_addons=addons,
                dmz_config_dir=self._dmz_config_dir,
            )
            cfg_data = load_balance_engine_data()
            presets_meta = {
                k: {
                    "roster": v.get("roster"),
                    "overhaul": v.get("overhaul"),
                    "label": v.get("label"),
                    "label_pt": v.get("label_pt"),
                    "max_mastery_stat_mult": v.get("max_mastery_stat_mult"),
                    "ki_drain_cap": v.get("ki_drain_cap"),
                }
                for k, v in (cfg_data.get("presets") or {}).items()
            }
            difficulties_meta = {
                k: {
                    "label": v.get("label"),
                    "label_pt": v.get("label_pt"),
                    "mult_scale": v.get("mult_scale"),
                    "drain_scale": v.get("drain_scale"),
                }
                for k, v in (cfg_data.get("difficulty_profiles") or {}).items()
            }
            return {
                "ok": True,
                "detected": detected,
                "presets": presets_meta,
                "difficulties": difficulties_meta,
            }

    def preview_smart_balance(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Simulate Smart Auto-Balance and return a non-mutating Diff Preview report."""
        if not isinstance(payload, dict):
            raise ValueError("Invalid payload for Smart Auto-Balance preview.")
        with self._lock:
            addons = self._get_addons_unlocked(force=False)
            return engine_preview_smart_balance(
                self._catalog,
                payload,
                installed_addons=addons,
                dmz_config_dir=self._dmz_config_dir,
            )

    def apply_smart_balance(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Apply Smart Auto-Balance immutably with full Undo/Redo support."""
        if not isinstance(payload, dict):
            raise ValueError("Invalid payload for Smart Auto-Balance apply.")
        with self._lock:
            addons = self._get_addons_unlocked(force=False)
            next_catalog, report = engine_apply_smart_balance(
                self._catalog,
                payload,
                installed_addons=addons,
                dmz_config_dir=self._dmz_config_dir,
            )
            self._push_undo_unlocked()
            self._catalog = next_catalog
            self._dirty = True
            return self._build_state_unlocked({"smart_balance_report": report})

    def undo(self) -> dict[str, Any]:
        with self._lock:
            if not self._undo_stack:
                return self._build_state_unlocked()
            prev = self._undo_stack[-1]
            self._undo_stack = self._undo_stack[:-1]
            self._redo_stack = [*self._redo_stack, self._catalog]
            self._catalog = prev
            self._dirty = True
            return self._build_state_unlocked()

    def redo(self) -> dict[str, Any]:
        with self._lock:
            if not self._redo_stack:
                return self._build_state_unlocked()
            nxt = self._redo_stack[-1]
            self._redo_stack = self._redo_stack[:-1]
            self._undo_stack = [*self._undo_stack, self._catalog]
            self._catalog = nxt
            self._dirty = True
            return self._build_state_unlocked()

    def add_form(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("Invalid payload for adding form.")
        with self._lock:
            next_catalog = add_form(self._catalog, payload)
            self._push_undo_unlocked()
            self._catalog = next_catalog
            self._dirty = True
            return self._build_state_unlocked()

    def delete_form(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("Invalid payload for deleting form.")
        with self._lock:
            next_catalog = delete_form(self._catalog, payload)
            self._push_undo_unlocked()
            self._catalog = next_catalog
            self._dirty = True
            return self._build_state_unlocked()

    def set_language(self, lang: str) -> dict[str, Any]:
        target = "en" if str(lang).strip().lower() == "en" else "pt"
        with self._lock:
            self._language = target
            if self._settings_path:
                try:
                    cur_settings = load_editor_settings(self._settings_path)
                    cur_settings["language"] = target
                    save_editor_settings(self._settings_path, cur_settings)
                except Exception:
                    pass
            return self._build_state_unlocked()

    @staticmethod
    def _normalize_addon_id(raw: str) -> str:
        """Normalize a DMZ addon mod_id or jar filename to its canonical studio key."""
        clean = os.path.basename(str(raw or "").strip()).lower()
        clean = re.sub(r"\.jar(\.disabled)?$", "", clean)
        clean = re.split(r"[-.]\d", clean, maxsplit=1)[0].strip("_- ")
        if clean in ("dmzpassivesplus", "dmz_passives_plus", "passivesplus", "dmzpassives"):
            return "dmz_passives_plus"
        if clean in ("dmz_ultra", "dmzultra"):
            return "dmzultra"
        if clean in ("dmz_sparking", "dmzsparking", "sparking"):
            return "dmzsparking"
        if clean in ("dmz_revamp", "dmzrevamp"):
            return "dmzrevamp"
        if clean in ("dmz_layers", "dmzlayers"):
            return "dmzlayers"
        if clean in ("dragonminez", "dmz"):
            return "dragonminez"
        return clean

    def _is_addon_disabled_unlocked(self, mod_id_or_name: str) -> bool:
        norm = self._normalize_addon_id(mod_id_or_name)
        if not norm or norm == "dragonminez":
            return False
        return norm in self._disabled_addons

    def _is_addon_active_unlocked(self, mod_id_or_name: str) -> bool:
        norm = self._normalize_addon_id(mod_id_or_name)
        if not norm or norm == "dragonminez":
            return True
        if norm in self._disabled_addons:
            return False
        addons = self._get_addons_unlocked(force=False)
        for a in addons:
            if a.get("mod_id_normalized") == norm:
                return bool(a.get("studio_enabled"))
        return False

    def _get_addons_unlocked(self, force: bool = False) -> list[dict[str, Any]]:
        inst_dir = (
            os.path.dirname(os.path.dirname(self._dmz_config_dir))
            if self._dmz_config_dir
            else ""
        )
        raw_disk_addons = scan_dmz_addons(inst_dir, force=force) if inst_dir else []
        catalog_addons = detect_addons_from_catalog(self._catalog)

        by_norm: dict[str, dict[str, Any]] = {}
        for item in raw_disk_addons:
            copy_item = dict(item)
            norm_id = self._normalize_addon_id(copy_item.get("mod_id") or copy_item.get("filename") or "")
            if not norm_id:
                continue
            is_core = norm_id == "dragonminez"
            disk_enabled = bool(copy_item.get("enabled", True))
            # If the .jar itself is .disabled on disk, default inactive unless present in catalog
            studio_enabled = True if is_core else (disk_enabled and norm_id not in self._disabled_addons)
            copy_item["mod_id_normalized"] = norm_id
            copy_item["is_core"] = is_core
            copy_item["disk_enabled"] = disk_enabled
            copy_item["studio_enabled"] = studio_enabled
            copy_item["enabled"] = studio_enabled
            copy_item["source_mode"] = "modpack"
            by_norm[norm_id] = copy_item

        # Merge addons detected from the loaded catalog/JSON (essential when no modpack is connected,
        # OR when an imported JSON brings addon forms into a vanilla modpack)
        for citem in catalog_addons:
            norm_id = self._normalize_addon_id(citem.get("mod_id") or "")
            if not norm_id:
                continue
            if norm_id in by_norm:
                by_norm[norm_id]["detected_from_catalog"] = True
                by_norm[norm_id]["detected_summary"] = citem.get("detected_summary", "")
                by_norm[norm_id]["source_mode"] = "modpack+json"
            else:
                copy_c = dict(citem)
                is_core = norm_id == "dragonminez"
                studio_enabled = True if is_core else (norm_id not in self._disabled_addons)
                copy_c["mod_id_normalized"] = norm_id
                copy_c["is_core"] = is_core
                copy_c["disk_enabled"] = True
                copy_c["studio_enabled"] = studio_enabled
                copy_c["enabled"] = studio_enabled
                copy_c["source_mode"] = "json"
                by_norm[norm_id] = copy_c

        # Stable ordering: Core first, then installed modpack addons, then JSON-detected addons
        enriched = list(by_norm.values())
        enriched.sort(
            key=lambda a: (
                0 if a.get("is_core") else 1,
                0 if a.get("source_mode", "").startswith("modpack") else 1,
                str(a.get("display_name") or "").lower(),
            )
        )
        return enriched

    def get_addons(self, force: bool = False) -> list[dict[str, Any]]:
        with self._lock:
            return self._get_addons_unlocked(force=force)

    def open_mods_folder(self) -> dict[str, Any]:
        with self._lock:
            inst_dir = (
                os.path.dirname(os.path.dirname(self._dmz_config_dir))
                if self._dmz_config_dir
                else ""
            )
            if not inst_dir:
                raise ValueError("No modpack folder configured.")
            mods_dir = os.path.join(inst_dir, "mods")
            if not os.path.isdir(mods_dir):
                raise FileNotFoundError(f"Mods folder not found: {mods_dir}")
            validate_allowed_path(mods_dir, allowed_roots=self._allowed_roots)
            try:
                os.startfile(mods_dir)
                return {"ok": True, "path": mods_dir}
            except Exception as exc:
                return {"ok": False, "error": str(exc)}

    def toggle_addon(self, filename: str, enable: bool, mod_id: str = "") -> dict[str, Any]:
        """Toggle an addon strictly inside Capsule Studio without modifying or renaming modpack .jar files."""
        with self._lock:
            norm_id = self._normalize_addon_id(mod_id or filename)
            if not norm_id:
                raise ValueError("Addon identifier is required.")
            addons = self._get_addons_unlocked(force=False)
            active_addon_ids = sorted(
                {str(a.get("mod_id_normalized") or "") for a in addons if a.get("studio_enabled")}
                | {"dragonminez"}
            )
            detected_addon_ids = sorted(
                {str(a.get("mod_id_normalized") or "") for a in addons if a.get("mod_id_normalized")}
                | {"dragonminez"}
            )
            if norm_id == "dragonminez":
                return {
                    "ok": True,
                    "is_core": True,
                    "mod_id": "dragonminez",
                    "studio_enabled": True,
                    "disabled_addons": sorted(self._disabled_addons),
                    "active_addons": active_addon_ids,
                    "detected_addons": detected_addon_ids,
                    "addons": addons,
                }
            if enable:
                self._disabled_addons.discard(norm_id)
            else:
                self._disabled_addons.add(norm_id)
            self._items_cache = None
            if self._settings_path:
                try:
                    save_editor_settings(
                        self._settings_path,
                        {"disabled_addons": ",".join(sorted(self._disabled_addons))},
                    )
                except Exception:
                    pass
            addons = self._get_addons_unlocked(force=False)
            active_addon_ids = sorted(
                {str(a.get("mod_id_normalized") or "") for a in addons if a.get("studio_enabled")}
                | {"dragonminez"}
            )
            detected_addon_ids = sorted(
                {str(a.get("mod_id_normalized") or "") for a in addons if a.get("mod_id_normalized")}
                | {"dragonminez"}
            )
            return {
                "ok": True,
                "mod_id": norm_id,
                "studio_enabled": bool(enable),
                "disabled_addons": sorted(self._disabled_addons),
                "active_addons": active_addon_ids,
                "detected_addons": detected_addon_ids,
                "addons": addons,
            }

    def preview_connect_modpack(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Inspect a target modpack folder before connecting so UI can offer
        staging options (`diff_only` vs `all` vs `discard`) if the user already has imported/edited forms."""
        raw_dmz = str(payload.get("dmz_config_dir") or "").strip()
        if not raw_dmz:
            return {"ok": True, "needs_prompt": False}
        resolved_dmz = resolve_modpack_config_dir(raw_dmz)
        with self._lock:
            if self._strict_roots:
                validate_allowed_path(resolved_dmz, allowed_roots=self._allowed_roots)
            else:
                self._authorize_modpack_root(resolved_dmz)
            mp_catalog = load_catalog_from_modpack(
                resolved_dmz, allowed_roots=self._allowed_roots
            )
            has_working = bool(
                (self._catalog or {}).get("racas")
                or (self._catalog or {}).get("formas_universais_e_stack")
            )
            is_changing_or_from_json = (
                self._source == "json"
                or self._dirty
                or (not self._dmz_config_dir and has_working)
                or (
                    bool(self._dmz_config_dir)
                    and os.path.normcase(os.path.realpath(self._dmz_config_dir))
                    != os.path.normcase(os.path.realpath(resolved_dmz))
                    and self._dirty
                )
            )
            if not has_working or not is_changing_or_from_json:
                return {
                    "ok": True,
                    "resolved_dmz": resolved_dmz,
                    "needs_prompt": False,
                    "total_imported": 0,
                    "total_diff": 0,
                    "total_new": 0,
                    "total_modified": 0,
                    "total_identical": 0,
                }
            cls = classify_catalog_forms_against_modpack(self._catalog, mp_catalog)
            return {
                "ok": True,
                "resolved_dmz": resolved_dmz,
                "needs_prompt": cls["total_imported"] > 0,
                "total_imported": cls["total_imported"],
                "total_diff": cls["total_diff"],
                "total_new": cls["total_new"],
                "total_modified": cls["total_modified"],
                "total_identical": cls["total_identical"],
            }

    def update_paths(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("Payload de configuração inválido.")

        if payload.get("clear_paths"):
            with self._lock:
                self._dmz_config_dir = ""
                self._desktop_json_path = ""
                self._desktop_json_format = "pt"
                self._instance_json_path = ""
                self._source = "unconfigured"
                self._catalog = _empty_catalog()
                self._baseline_catalog = copy.deepcopy(self._catalog)
                self._undo_stack = []
                self._redo_stack = []
                self._dirty = False
                if self._settings_path:
                    save_editor_settings(
                        self._settings_path,
                        {"dmz_config_dir": "", "desktop_json_path": ""},
                    )
                return self._build_state_unlocked()

        unlink_json = bool(payload.get("unlink_json", False))
        stage_mode = str(payload.get("stage_mode") or "none").strip().lower()
        raw_dmz = (
            DEFAULT_DMZ_CONFIG_DIR
            if payload.get("reset_default")
            else str(
                payload.get("dmz_config_dir")
                if "dmz_config_dir" in payload
                else (self._dmz_config_dir if unlink_json else "")
            ).strip()
        )
        raw_json = (
            ""
            if unlink_json
            else str(
                payload.get("desktop_json_path")
                if "desktop_json_path" in payload
                else self._desktop_json_path
            ).strip()
        )

        if unlink_json and not raw_dmz:
            with self._lock:
                self._desktop_json_path = ""
                self._desktop_json_format = "pt"
                if self._settings_path:
                    save_editor_settings(
                        self._settings_path,
                        {
                            "dmz_config_dir": self._dmz_config_dir,
                            "desktop_json_path": "",
                        },
                    )
                return self._build_state_unlocked()

        if not raw_dmz and not raw_json:
            raise ValueError(
                "Selecione a pasta config do Modpack ou o arquivo .json de transformações."
            )

        with self._lock:
            staged_from_import = 0
            if raw_dmz:
                resolved_dmz = resolve_modpack_config_dir(raw_dmz)
                if self._strict_roots:
                    validate_allowed_path(
                        resolved_dmz, allowed_roots=self._allowed_roots
                    )
                else:
                    self._authorize_modpack_root(resolved_dmz)

                new_desktop_json = raw_json
                if new_desktop_json:
                    if self._strict_roots:
                        validate_allowed_path(
                            new_desktop_json, allowed_roots=self._allowed_roots
                        )
                    else:
                        json_dir = os.path.dirname(os.path.realpath(new_desktop_json))
                        if json_dir and json_dir not in self._allowed_roots:
                            self._allowed_roots = [*self._allowed_roots, json_dir]

                # Always load the live modpack cleanly onto the main table
                fresh_catalog = load_catalog_from_modpack(
                    resolved_dmz, allowed_roots=self._allowed_roots
                )

                # Move previously imported/edited catalog forms into Staging Dock per user's choice
                if stage_mode in ("diff_only", "all") and (
                    (self._catalog or {}).get("racas")
                    or (self._catalog or {}).get("formas_universais_e_stack")
                ):
                    cls = classify_catalog_forms_against_modpack(
                        self._catalog, fresh_catalog
                    )
                    to_stage = (
                        cls["diff_forms"] if stage_mode == "diff_only" else cls["all_forms"]
                    )
                    if to_stage:
                        self._staging_dock = [*self._staging_dock, *to_stage]
                        staged_from_import = len(to_stage)

                self._push_undo_unlocked()
                self._dmz_config_dir = resolved_dmz
                self._desktop_json_path = new_desktop_json
                self._desktop_json_format = _detect_json_format(new_desktop_json) if new_desktop_json else "pt"
                self._instance_json_path = os.path.join(
                    resolved_dmz, "todas_as_transformacoes.json"
                )
                self._catalog = fresh_catalog
                self._baseline_catalog = copy.deepcopy(fresh_catalog)
                self._source = "modpack"
                self._dirty = False
            else:
                expanded_json = os.path.realpath(
                    os.path.expanduser(raw_json.strip('"'))
                )
                if not os.path.isfile(expanded_json):
                    raise ValueError(
                        f"Arquivo JSON não encontrado: {raw_json}"
                    )
                if self._strict_roots:
                    validate_allowed_path(
                        expanded_json, allowed_roots=self._allowed_roots
                    )
                else:
                    json_dir = os.path.dirname(expanded_json)
                    if json_dir and json_dir not in self._allowed_roots:
                        self._allowed_roots = [*self._allowed_roots, json_dir]

                fresh_catalog = load_catalog_from_json(
                    expanded_json, allowed_roots=self._allowed_roots
                )
                self._push_undo_unlocked()
                self._dmz_config_dir = ""
                self._instance_json_path = ""
                self._desktop_json_path = expanded_json
                self._desktop_json_format = _detect_json_format(expanded_json)
                self._catalog = fresh_catalog
                self._baseline_catalog = copy.deepcopy(fresh_catalog)
                self._source = "json"
                self._dirty = False

            if self._settings_path:
                save_editor_settings(
                    self._settings_path,
                    {
                        "dmz_config_dir": self._dmz_config_dir,
                        "desktop_json_path": self._desktop_json_path,
                    },
                )
            return self._build_state_unlocked(
                {"staged_from_import_count": staged_from_import}
            )

    def browse_folder(self) -> dict[str, Any]:
        start_dir = (
            self._dmz_config_dir
            if (self._dmz_config_dir and os.path.isdir(self._dmz_config_dir))
            else os.path.expanduser("~")
        )
        chosen = ""
        dialog_shown = False
        if self._window_ref is not None:
            try:
                import webview

                folder_dlg = getattr(
                    getattr(webview, "FileDialog", None),
                    "FOLDER",
                    getattr(webview, "FOLDER_DIALOG", 20),
                )
                res = self._window_ref.create_file_dialog(
                    folder_dlg, directory=start_dir
                )
                dialog_shown = True
                if isinstance(res, str):
                    chosen = res.strip()
                elif res and len(res) > 0:
                    chosen = str(res[0]).strip()
            except Exception:
                chosen = ""

        if not dialog_shown and not chosen and sys.platform == "win32":
            try:
                chosen = _powershell_pick_folder(start_dir)
                dialog_shown = True
            except Exception:
                chosen = ""

        if not dialog_shown and not chosen:
            try:
                import tkinter as tk
                from tkinter import filedialog

                root = tk.Tk()
                root.withdraw()
                root.attributes("-topmost", True)
                try:
                    chosen = filedialog.askdirectory(
                        initialdir=start_dir,
                        title="Select Modpack or config/dragonminez Folder",
                    )
                finally:
                    root.destroy()
            except Exception:
                chosen = ""

        return {"ok": True, "path": chosen or "", "selected_path": chosen or ""}

    def browse_json_file(self) -> dict[str, Any]:
        start_dir = (
            os.path.dirname(self._desktop_json_path)
            if (self._desktop_json_path and os.path.isdir(os.path.dirname(self._desktop_json_path)))
            else os.path.expanduser("~")
        )
        chosen = ""
        dialog_shown = False
        if self._window_ref is not None:
            try:
                import webview

                open_dlg = getattr(
                    getattr(webview, "FileDialog", None),
                    "OPEN",
                    getattr(webview, "OPEN_DIALOG", 10),
                )
                res = self._window_ref.create_file_dialog(
                    open_dlg,
                    directory=start_dir,
                    file_types=("JSON Files (*.json)", "All Files (*.*)"),
                )
                dialog_shown = True
                if isinstance(res, str):
                    chosen = res.strip()
                elif res and len(res) > 0:
                    chosen = str(res[0]).strip()
            except Exception:
                chosen = ""

        if not dialog_shown and not chosen and sys.platform == "win32":
            try:
                chosen = _powershell_pick_json(start_dir)
                dialog_shown = True
            except Exception:
                chosen = ""

        if not dialog_shown and not chosen:
            try:
                import tkinter as tk
                from tkinter import filedialog

                root = tk.Tk()
                root.withdraw()
                root.attributes("-topmost", True)
                try:
                    chosen = filedialog.askopenfilename(
                        initialdir=start_dir,
                        title="Select Transformations .json File",
                        filetypes=[("JSON Files", "*.json"), ("All Files", "*.*")],
                    )
                finally:
                    root.destroy()
            except Exception:
                chosen = ""

        return {"ok": True, "path": chosen or "", "selected_path": chosen or ""}

    def browse_save_json_file(
        self, default_filename: str = "capsule_studio_forms.json"
    ) -> dict[str, Any]:
        desktop_dir = os.path.join(os.path.expanduser("~"), "Desktop")
        start_dir = (
            os.path.dirname(self._desktop_json_path)
            if (self._desktop_json_path and os.path.isdir(os.path.dirname(self._desktop_json_path)))
            else (desktop_dir if os.path.isdir(desktop_dir) else os.path.expanduser("~"))
        )
        safe_name = os.path.basename(str(default_filename or "capsule_studio_forms.json").strip())
        safe_name = safe_name or "capsule_studio_forms.json"
        if not safe_name.lower().endswith(".json"):
            safe_name = f"{safe_name}.json"

        chosen = ""
        dialog_shown = False

        if self._window_ref is not None:
            try:
                import webview

                save_dlg = getattr(
                    getattr(webview, "FileDialog", None),
                    "SAVE",
                    getattr(webview, "SAVE_DIALOG", 30),
                )
                res = self._window_ref.create_file_dialog(
                    save_dlg,
                    directory=start_dir,
                    save_filename=safe_name,
                    file_types=("JSON Files (*.json)", "All Files (*.*)"),
                )
                dialog_shown = True
                if isinstance(res, str):
                    chosen = res.strip()
                elif isinstance(res, (list, tuple)) and len(res) > 0:
                    chosen = str(res[0]).strip()
            except Exception:
                chosen = ""

        if not dialog_shown and sys.platform == "win32":
            try:
                chosen, dialog_shown = _powershell_save_json(start_dir, safe_name)
            except Exception:
                chosen = ""

        if not dialog_shown:
            try:
                import tkinter as tk
                from tkinter import filedialog

                root = tk.Tk()
                root.withdraw()
                root.attributes("-topmost", True)
                try:
                    chosen = filedialog.asksaveasfilename(
                        initialdir=start_dir,
                        initialfile=safe_name,
                        defaultextension=".json",
                        title="Export Dragon Mine Z Forms (.json)",
                        filetypes=[("JSON Files", "*.json"), ("All Files", "*.*")],
                    )
                    dialog_shown = True
                finally:
                    root.destroy()
            except Exception:
                chosen = ""

        if chosen and not chosen.lower().endswith(".json"):
            chosen = f"{chosen}.json"

        return {
            "ok": True,
            "path": chosen or "",
            "selected_path": chosen or "",
            "cancelled": bool(dialog_shown and not chosen),
            "dialog_available": dialog_shown,
        }

    def detect_known_locations(self) -> dict[str, Any]:
        """Auto-detect existing DMZ modpack folders and JSON files on this machine dynamically."""
        user_home = Path.home()
        desktop_dir = user_home / "Desktop"
        appdata_str = os.environ.get("APPDATA", "")
        appdata = Path(appdata_str) if appdata_str else None

        launcher_roots = [
            user_home / "curseforge" / "minecraft" / "Instances",
            appdata / ".minecraft" if appdata else None,
            user_home / ".minecraft",
            appdata / "PrismLauncher" / "instances" if appdata else None,
            user_home / ".local" / "share" / "PrismLauncher" / "instances",
            appdata / "ModrinthApp" / "profiles" if appdata else None,
            appdata / "com.modrinth.theseus" / "profiles" if appdata else None,
            appdata / "gdlauncher_next" / "instances" if appdata else None,
            user_home / "MultiMC" / "instances",
            user_home / "ATLauncher" / "instances",
            Path(_PROJECT_ROOT) / "_referencia_dmz" / "config_exemplo",
            desktop_dir,
        ]

        found_modpacks: list[str] = []

        def _add_modpack(p: Path | str) -> None:
            if not p:
                return
            p_obj = Path(p)
            if p_obj.is_dir():
                real = str(p_obj.resolve())
                if real not in found_modpacks:
                    found_modpacks.append(real)

        _add_modpack(self._dmz_config_dir)
        _add_modpack(DEFAULT_DMZ_CONFIG_DIR)

        for root in launcher_roots:
            if not root or not root.is_dir():
                continue
            # Direct check
            _add_modpack(root / "config" / "dragonminez")
            _add_modpack(root / "dragonminez")
            # Subdirectories (instances)
            try:
                for sub in root.iterdir():
                    if sub.is_dir():
                        _add_modpack(sub / "config" / "dragonminez")
                        _add_modpack(sub / ".minecraft" / "config" / "dragonminez")
            except Exception:
                pass

        candidates_json = [
            desktop_dir / "Dragon_Mine_Z_Transformacoes.json",
            desktop_dir / "dmz_transformations_guide.json",
            Path(DEFAULT_DESKTOP_JSON) if DEFAULT_DESKTOP_JSON else None,
            Path(DEFAULT_INSTANCE_JSON) if DEFAULT_INSTANCE_JSON else None,
        ]

        found_jsons: list[str] = []
        for j in candidates_json:
            if j and j.is_file():
                real_j = str(j.resolve())
                if real_j not in found_jsons:
                    found_jsons.append(real_j)

        return {
            "ok": True,
            "detected_modpacks": found_modpacks,
            "detected_jsons": found_jsons,
            "modpacks": found_modpacks,
            "jsons": found_jsons,
        }

    def reload_catalog(self, source: str = "modpack") -> dict[str, Any]:
        with self._lock:
            if (
                source == "modpack"
                and self._dmz_config_dir
                and os.path.isdir(self._dmz_config_dir)
            ):
                fresh = load_catalog_from_modpack(
                    self._dmz_config_dir, allowed_roots=self._allowed_roots
                )
                self._source = "modpack"
            else:
                target = (
                    self._desktop_json_path
                    if (self._desktop_json_path and os.path.isfile(self._desktop_json_path))
                    else self._instance_json_path
                )
                if not target or not os.path.isfile(target):
                    raise ValueError(
                        "Nenhum arquivo JSON ou pasta do Modpack configurada para recarregar."
                    )
                fresh = load_catalog_from_json(
                    target, allowed_roots=self._allowed_roots
                )
                self._source = "json"
            self._push_undo_unlocked()
            self._catalog = fresh
            self._baseline_catalog = copy.deepcopy(fresh)
            self._dirty = False
            return self._build_state_unlocked()

    def _target_json_paths(self) -> list[str]:
        targets: list[str] = []
        if self._desktop_json_path and self._desktop_json_path.strip():
            targets.append(self._desktop_json_path)
        if self._instance_json_path and self._instance_json_path.strip():
            inst_parent = os.path.dirname(self._instance_json_path)
            if inst_parent and os.path.isdir(inst_parent):
                targets.append(self._instance_json_path)
        if not targets:
            desktop_path = os.path.join(
                os.path.expanduser("~"), "Desktop", "Dragon_Mine_Z_Transformacoes.json"
            )
            self._desktop_json_path = desktop_path
            d_dir = os.path.dirname(os.path.realpath(desktop_path))
            if d_dir and d_dir not in self._allowed_roots:
                self._allowed_roots = [*self._allowed_roots, d_dir]
            targets.append(desktop_path)
        return targets

    def save_json_only(self, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        opts = payload if isinstance(payload, dict) else {}
        save_dialog = bool(opts.get("save_dialog", False))
        save_as = bool(opts.get("save_as", False))
        explicit_path = str(opts.get("save_path") or "").strip()

        need_dialog = save_as or (
            save_dialog and not explicit_path and not (self._desktop_json_path and self._desktop_json_path.strip())
        )
        if need_dialog:
            dlg_res = self.browse_save_json_file(default_filename="capsule_studio_catalog.json")
            if dlg_res.get("dialog_available", False):
                if dlg_res.get("cancelled") or not dlg_res.get("path"):
                    return {"ok": True, "cancelled": True, "json_salvos": []}
                explicit_path = str(dlg_res["path"]).strip()

        with self._lock:
            if explicit_path:
                if not explicit_path.lower().endswith(".json"):
                    explicit_path = f"{explicit_path}.json"
                if not self._strict_roots:
                    d_dir = os.path.dirname(os.path.realpath(explicit_path))
                    if d_dir and d_dir not in self._allowed_roots:
                        self._allowed_roots = [*self._allowed_roots, d_dir]
                self._desktop_json_path = explicit_path
                if self._settings_path:
                    save_editor_settings(
                        self._settings_path,
                        {
                            "dmz_config_dir": self._dmz_config_dir,
                            "desktop_json_path": self._desktop_json_path,
                        },
                    )

            installed_addons = self._get_addons_unlocked(force=False)
            if self._desktop_json_path and self._desktop_json_path.strip():
                saved = save_catalog_to_json(
                    self._catalog,
                    [self._desktop_json_path],
                    allowed_roots=self._allowed_roots,
                    export_format=self._desktop_json_format,
                    installed_addons=installed_addons,
                    app_version=APP_VERSION,
                )
            else:
                saved = save_catalog_to_json(
                    self._catalog,
                    self._target_json_paths(),
                    allowed_roots=self._allowed_roots,
                    installed_addons=installed_addons,
                    app_version=APP_VERSION,
                )

            if self._source == "json" or not self._dmz_config_dir:
                self._baseline_catalog = copy.deepcopy(self._catalog)
            self._dirty = False
            return self._build_state_unlocked({"cancelled": False, "json_salvos": saved})

    def _clear_catalog_dirty_flags_unlocked(self) -> None:
        if not isinstance(self._catalog, dict):
            return
        for r_obj in (self._catalog.get("racas") or {}).values():
            r_obj.pop("_groups_reordered", None)
            for t_obj in (r_obj.get("arvores_de_transformacao") or {}).values():
                for f in (t_obj.get("formas") or []):
                    f.pop("_dirty_fields", None)
                    f.pop("_force_full_sync", None)
        for g_obj in (self._catalog.get("formas_universais_e_stack") or {}).values():
            for f in (g_obj.get("formas") or []):
                f.pop("_dirty_fields", None)
                f.pop("_force_full_sync", None)

    def _sync_raw_payloads_from_modpack_unlocked(self) -> None:
        """Refresh `_raw_payload` snapshots in memory from the freshly written modpack
        while preserving UI flags such as `origem_custom`."""
        if not (self._dmz_config_dir and os.path.isdir(self._dmz_config_dir)):
            return
        try:
            disk_cat = load_catalog_from_modpack(
                self._dmz_config_dir, allowed_roots=self._allowed_roots
            )
            disk_raw: dict[tuple[str, str, str], dict[str, Any]] = {}
            for r_id, r_obj in (disk_cat.get("racas") or {}).items():
                for t_id, t_obj in (r_obj.get("arvores_de_transformacao") or {}).items():
                    for f in (t_obj.get("formas") or []):
                        if isinstance(f.get("_raw_payload"), dict):
                            disk_raw[(r_id, t_id, str(f.get("id") or ""))] = f["_raw_payload"]
            for g_id, g_obj in (disk_cat.get("formas_universais_e_stack") or {}).items():
                for f in (g_obj.get("formas") or []):
                    if isinstance(f.get("_raw_payload"), dict):
                        disk_raw[("universal", g_id, str(f.get("id") or ""))] = f["_raw_payload"]

            for r_id, r_obj in (self._catalog.get("racas") or {}).items():
                for t_id, t_obj in (r_obj.get("arvores_de_transformacao") or {}).items():
                    for f in (t_obj.get("formas") or []):
                        key = (r_id, t_id, str(f.get("id") or ""))
                        if key in disk_raw:
                            f["_raw_payload"] = copy.deepcopy(disk_raw[key])
            for g_id, g_obj in (self._catalog.get("formas_universais_e_stack") or {}).items():
                for f in (g_obj.get("formas") or []):
                    key = ("universal", g_id, str(f.get("id") or ""))
                    if key in disk_raw:
                        f["_raw_payload"] = copy.deepcopy(disk_raw[key])
        except Exception:
            pass

    def apply_to_modpack_and_json(self) -> dict[str, Any]:
        with self._lock:
            mod_res = apply_catalog_to_modpack(
                self._catalog,
                self._dmz_config_dir,
                allowed_roots=self._allowed_roots,
                create_backup=True,
            )

            # Never auto-overwrite other detected modpack instances (`companion_dirs`).
            # Only persist configured working JSON targets if explicitly set.
            saved: list[str] = []
            if self._desktop_json_path and self._desktop_json_path.strip():
                saved.extend(
                    save_catalog_to_json(
                        self._catalog,
                        [self._desktop_json_path],
                        allowed_roots=self._allowed_roots,
                        export_format=self._desktop_json_format,
                    )
                )
            if self._instance_json_path and self._instance_json_path.strip():
                inst_parent = os.path.dirname(self._instance_json_path)
                if inst_parent and os.path.isdir(inst_parent):
                    saved.extend(
                        save_catalog_to_json(
                            self._catalog,
                            [self._instance_json_path],
                            allowed_roots=self._allowed_roots,
                        )
                    )

            self._clear_catalog_dirty_flags_unlocked()
            self._sync_raw_payloads_from_modpack_unlocked()
            self._baseline_catalog = copy.deepcopy(self._catalog)
            self._dirty = False
            return self._build_state_unlocked(
                {
                    "arquivos_atualizados": mod_res["arquivos_atualizados"],
                    "pasta_backup": mod_res["pasta_backup"],
                    "arquivo_backup": mod_res.get("arquivo_backup"),
                    "json_salvos": saved,
                }
            )

    def get_staging_dock(self) -> list[dict[str, Any]]:
        with self._lock:
            return list(self._staging_dock)

    def _extract_raw_import_data(self, payload: dict[str, Any]) -> Any:
        data = payload.get("data")
        if data is None and "raw_text" in payload:
            raw_txt = str(payload["raw_text"]).lstrip("\ufeff").strip()
            if is_share_code(raw_txt):
                data = decode_share_code(raw_txt)
            else:
                try:
                    data = json.loads(raw_txt, parse_constant=_reject_non_finite_json_constant)
                except RecursionError as exc:
                    raise ValueError(f"JSON nesting exceeds maximum safe depth ({MAX_SHARE_CODE_JSON_DEPTH}).") from exc
                except Exception as exc:
                    raise ValueError(f"Invalid JSON or CS1 Share Code format: {exc}")
                _validate_json_structure(data, max_depth=MAX_SHARE_CODE_JSON_DEPTH)
        if data is None:
            data = payload
        return data

    def analyze_import(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            data = self._extract_raw_import_data(payload)
            return analyze_import_payload(self._catalog, data)

    def browse_and_read_import_json(self) -> dict[str, Any]:
        """Open native file dialog to pick a .json file, preserving its full disk path
        so Save JSON can write back to the imported file."""
        dlg = self.browse_json_file()
        chosen = str(dlg.get("path") or "").strip()
        if not chosen:
            return {"ok": True, "cancelled": True}
        if not os.path.isfile(chosen):
            raise ValueError(f"File not found: {chosen}")
        with self._lock:
            if self._strict_roots:
                validate_allowed_path(chosen, allowed_roots=self._allowed_roots)
            else:
                jdir = os.path.dirname(os.path.realpath(chosen))
                if jdir and jdir not in self._allowed_roots:
                    self._allowed_roots = [*self._allowed_roots, jdir]
            with open(chosen, "r", encoding="utf-8-sig") as fh:
                raw_text = fh.read()
            try:
                parsed = json.loads(raw_text, parse_constant=_reject_non_finite_json_constant)
            except RecursionError as exc:
                raise ValueError(f"JSON nesting exceeds maximum safe depth ({MAX_SHARE_CODE_JSON_DEPTH}).") from exc
            _validate_json_structure(parsed, max_depth=MAX_SHARE_CODE_JSON_DEPTH)
            analysis = analyze_import_payload(self._catalog, parsed)
            fmt = _detect_json_format(parsed)
        return {
            "ok": True,
            "cancelled": False,
            "path": chosen,
            "filename": os.path.basename(chosen),
            "raw_text": raw_text,
            "format": fmt,
            "analysis": analysis,
        }

    def _candidate_drop_search_roots_unlocked(self) -> list[str]:
        """Build deduplicated candidate directories for fast SHA-256 dropped-file matching."""
        raw_roots: list[str] = []
        if self._desktop_json_path:
            raw_roots.append(os.path.dirname(os.path.realpath(self._desktop_json_path)))
        if self._dmz_config_dir and os.path.isdir(self._dmz_config_dir):
            real_dmz = os.path.realpath(self._dmz_config_dir)
            raw_roots.append(real_dmz)
            raw_roots.append(os.path.dirname(os.path.dirname(real_dmz)))
        raw_roots.extend(self._allowed_roots)

        if not self._strict_roots:
            user_home = Path.home()
            appdata_str = os.environ.get("APPDATA", "")
            appdata = Path(appdata_str) if appdata_str else None
            extra = [
                user_home / "Desktop",
                user_home / "Downloads",
                user_home / "Documents",
                user_home / "OneDrive" / "Desktop",
                user_home / "OneDrive" / "Documents",
                user_home / "OneDrive" / "Área de Trabalho",
                Path(_APP_DIR),
                user_home / "curseforge" / "minecraft" / "Instances",
                appdata / ".minecraft" if appdata else None,
                user_home / ".minecraft",
                appdata / "PrismLauncher" / "instances" if appdata else None,
                appdata / "ModrinthApp" / "profiles" if appdata else None,
                appdata / "com.modrinth.theseus" / "profiles" if appdata else None,
                user_home / "ATLauncher" / "instances",
            ]
            for item in extra:
                if item is not None:
                    raw_roots.append(str(item))

        seen: set[str] = set()
        roots: list[str] = []
        for root in raw_roots:
            if not root:
                continue
            try:
                if not os.path.isdir(root):
                    continue
                real_root = os.path.realpath(root)
            except OSError:
                continue
            norm = os.path.normcase(real_root)
            if norm not in seen:
                seen.add(norm)
                roots.append(real_root)
        return roots

    def resolve_dropped_import_path(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Resolve the real disk path of a drag-and-dropped .json file safely.

        Layer A checks exact paths captured from pywebview's native CoreWebView2File
        `FilesDropped` hook. Layer B performs a bounded, deterministic SHA-256 content
        match across user folders & launcher roots so drag-and-drop linking works
        reliably even in standard web browsers or without native drop hooks.
        """
        if not isinstance(payload, dict):
            return {"ok": True, "found": False, "path": ""}

        filename = os.path.basename(str(payload.get("filename") or "").strip())
        if not filename or not filename.lower().endswith(".json"):
            return {"ok": True, "found": False, "path": ""}

        try:
            expected_size = int(payload.get("size") or 0)
        except (TypeError, ValueError):
            expected_size = 0
        expected_sha256 = str(payload.get("sha256") or "").strip().lower()
        if expected_sha256 and not re.fullmatch(r"[0-9a-f]{64}", expected_sha256):
            expected_sha256 = ""
        raw_text = payload.get("raw_text") if isinstance(payload.get("raw_text"), str) else ""
        norm_raw_text = raw_text.lstrip("\ufeff") if raw_text else ""

        def _sha256_file(path: str) -> str:
            h = hashlib.sha256()
            with open(path, "rb") as fh:
                for chunk in iter(lambda: fh.read(65536), b""):
                    h.update(chunk)
            return h.hexdigest().lower()

        def _matches_file(candidate: str, allow_size_only: bool = False) -> bool:
            try:
                if not os.path.isfile(candidate):
                    return False
                if expected_size > 0 and os.path.getsize(candidate) != expected_size:
                    return False
                if expected_sha256:
                    return _sha256_file(candidate) == expected_sha256
                if norm_raw_text:
                    with open(candidate, "r", encoding="utf-8-sig") as fh:
                        return fh.read().lstrip("\ufeff") == norm_raw_text
                return allow_size_only
            except OSError:
                return False

        def _check_recent_native_drops() -> str:
            now = time.monotonic()
            with self._lock:
                recent = list(reversed(self._recent_dropped_paths))
            target_lower = filename.lower()
            for ts, cand in recent:
                if (now - ts) > 60.0:
                    continue
                if os.path.basename(cand).lower() != target_lower:
                    continue
                if _matches_file(cand, allow_size_only=(now - ts) <= 10.0):
                    return cand
            return ""

        # Layer A: Native pywebview WebView2 CoreWebView2File drop path
        matched_path = _check_recent_native_drops()
        if not matched_path:
            with self._lock:
                wait_for_native = self._native_drop_hook_active
            if wait_for_native:
                deadline = time.monotonic() + 0.18
                while time.monotonic() < deadline:
                    self._drop_event.wait(timeout=0.03)
                    self._drop_event.clear()
                    matched_path = _check_recent_native_drops()
                    if matched_path:
                        break

        method = "native_drop" if matched_path else ""

        # Layer B: Deterministic SHA-256 / content scan (never guesses by filename alone)
        if not matched_path and (expected_sha256 or norm_raw_text):
            with self._lock:
                search_roots = self._candidate_drop_search_roots_unlocked()
            skip_dirs = {
                ".git",
                "node_modules",
                "__pycache__",
                "saves",
                "logs",
                "crash-reports",
                "resourcepacks",
                "shaderpacks",
                "mods",
                "libraries",
                "assets",
                ".venv",
                "venv",
                "build",
                "dist",
                "$recycle.bin",
                "appdata",
            }
            target_lower = filename.lower()
            scan_deadline = time.monotonic() + 0.65
            dirs_visited = 0
            visited_real: set[str] = set()
            queue: list[tuple[str, int]] = [(r, 0) for r in search_roots]

            while queue and dirs_visited < 4000 and time.monotonic() < scan_deadline:
                cur_dir, depth = queue.pop(0)
                norm_dir = os.path.normcase(cur_dir)
                if norm_dir in visited_real:
                    continue
                visited_real.add(norm_dir)
                dirs_visited += 1
                try:
                    with os.scandir(cur_dir) as it:
                        for entry in it:
                            try:
                                if entry.is_file(follow_symlinks=False):
                                    if entry.name.lower() != target_lower:
                                        continue
                                    if expected_size > 0 and entry.stat(follow_symlinks=False).st_size != expected_size:
                                        continue
                                    if _matches_file(entry.path, allow_size_only=False):
                                        matched_path = os.path.realpath(entry.path)
                                        method = "hash_scan"
                                        break
                                elif depth < 3 and entry.is_dir(follow_symlinks=False):
                                    dname = entry.name.lower()
                                    if dname not in skip_dirs and not dname.startswith("."):
                                        queue.append((entry.path, depth + 1))
                            except OSError:
                                continue
                except OSError:
                    continue
                if matched_path:
                    break

        if not matched_path:
            return {"ok": True, "found": False, "path": ""}

        with self._lock:
            if self._strict_roots:
                try:
                    validate_allowed_path(matched_path, allowed_roots=self._allowed_roots)
                except SecurityPathError:
                    return {"ok": True, "found": False, "path": ""}
            else:
                jdir = os.path.dirname(os.path.realpath(matched_path))
                if jdir and jdir not in self._allowed_roots:
                    self._allowed_roots = [*self._allowed_roots, jdir]

        return {
            "ok": True,
            "found": True,
            "path": matched_path,
            "method": method,
        }

    def execute_smart_import(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            data = self._extract_raw_import_data(payload)
            options = payload.get("options") if isinstance(payload.get("options"), dict) else payload
            source_path = str(payload.get("source_path") or options.get("source_path") or "").strip()
            link_source_json = bool(payload.get("link_source_json", options.get("link_source_json", False)))

            new_catalog, new_dock, summary = execute_smart_import(
                self._catalog,
                self._staging_dock,
                data,
                options=options,
            )
            changed_catalog = (
                summary.get("races_created", 0)
                + summary.get("races_merged", 0)
                + summary.get("forms_added", 0)
                + summary.get("forms_merged", 0)
                + summary.get("forms_overwritten", 0)
                + summary.get("forms_renamed", 0)
            ) > 0
            if changed_catalog:
                self._push_undo_unlocked()
                self._catalog = new_catalog
                if not self._dmz_config_dir:
                    self._source = "json"
                self._dirty = True
            if not self._desktop_json_path:
                # Preserve imported schema format (`en` for capsule_studio_v2 vs `pt`) for subsequent Save JSON
                self._desktop_json_format = _detect_json_format(data)
            if source_path and link_source_json and os.path.isfile(source_path):
                if self._strict_roots:
                    validate_allowed_path(source_path, allowed_roots=self._allowed_roots)
                else:
                    jdir = os.path.dirname(os.path.realpath(source_path))
                    if jdir and jdir not in self._allowed_roots:
                        self._allowed_roots = [*self._allowed_roots, jdir]
                self._desktop_json_path = source_path
                self._desktop_json_format = _detect_json_format(data)
                if not self._dmz_config_dir:
                    self._source = "json"
                if self._settings_path:
                    save_editor_settings(
                        self._settings_path,
                        {
                            "dmz_config_dir": self._dmz_config_dir,
                            "desktop_json_path": self._desktop_json_path,
                        },
                    )
            self._staging_dock = new_dock
            return self._build_state_unlocked(
                {
                    "import_summary": summary,
                    "imported_count": summary.get("forms_staged", 0)
                    + summary.get("forms_added", 0)
                    + summary.get("forms_merged", 0)
                    + summary.get("forms_overwritten", 0)
                    + summary.get("forms_renamed", 0)
                    + summary.get("races_created", 0),
                    "staging_dock": list(self._staging_dock),
                }
            )

    def import_to_staging(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            data = self._extract_raw_import_data(payload)
            new_dock, count = import_to_staging(self._staging_dock, data)
            if count <= 0:
                raise ValueError(
                    "No forms found in JSON. Supported: Capsule Studio packages (racas/formas), DragonMineZ form files (forms:{...}), single forms, or JSON arrays."
                )
            self._staging_dock = new_dock
            return {
                "ok": True,
                "imported_count": count,
                "staging_dock": list(self._staging_dock),
            }

    def allocate_from_staging(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            staged_id = str(payload.get("staging_id") or payload.get("id") or payload.get("item_index", ""))
            race = str(payload.get("race") or payload.get("target_race", "")).strip()
            tree = str(payload.get("tree") or payload.get("target_tree", "")).strip()
            tree_filename = str(payload.get("tree_filename") or "").strip()
            new_race_name = str(payload.get("new_race_name") or "").strip()
            merge_sections = payload.get("merge_sections") if isinstance(payload.get("merge_sections"), dict) else None
            target_index = payload.get("target_index")
            if target_index is not None:
                try:
                    target_index = int(target_index)
                except (ValueError, TypeError):
                    target_index = None
            conflict_strategy = str(payload.get("conflict_strategy") or payload.get("collision_policy", "replace"))
            target_form_id = str(payload.get("target_form_id") or "").strip()
            new_catalog, new_dock, allocated = allocate_from_staging(
                self._catalog,
                self._staging_dock,
                staging_id=staged_id,
                target_race=race,
                target_tree=tree,
                target_index=target_index,
                conflict_strategy=conflict_strategy,
                merge_sections=merge_sections,
                new_race_name=new_race_name,
                tree_filename=tree_filename,
                target_form_id=target_form_id,
            )
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._staging_dock = new_dock
            self._dirty = True
            return self._build_state_unlocked({"staging_dock": list(self._staging_dock), "allocated_form": allocated})

    def allocate_all_from_staging(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            if not self._staging_dock:
                return self._build_state_unlocked({"staging_dock": [], "allocate_all_summary": {"allocated": 0}})
            new_catalog, new_dock, summary = allocate_all_from_staging(
                self._catalog,
                self._staging_dock,
                options=payload,
            )
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._staging_dock = new_dock
            self._dirty = True
            return self._build_state_unlocked(
                {"staging_dock": list(self._staging_dock), "allocate_all_summary": summary}
            )

    def clear_staging_dock(self) -> dict[str, Any]:
        with self._lock:
            cleared = len(self._staging_dock)
            self._staging_dock = clear_staging_dock()
            return {"ok": True, "cleared_count": cleared, "staging_dock": []}

    def remove_from_staging(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            raw_ids = payload.get("staging_ids")
            if isinstance(raw_ids, list) and raw_ids:
                before = len(self._staging_dock)
                self._staging_dock = remove_batch_from_staging(self._staging_dock, [str(x) for x in raw_ids])
                removed = before - len(self._staging_dock)
                return {"ok": True, "removed_count": removed, "staging_dock": list(self._staging_dock)}
            staged_id = str(payload.get("staging_id") or payload.get("id") or payload.get("item_index", ""))
            self._staging_dock = remove_from_staging(self._staging_dock, staged_id)
            return {"ok": True, "removed_count": 1, "staging_dock": list(self._staging_dock)}

    def export_selective(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            raw_sel = payload.get("selections") or payload.get("selected_items") or []
            if isinstance(raw_sel, dict):
                normalized: list[dict[str, Any]] = []
                for r_id, items in raw_sel.items():
                    if isinstance(items, list) and items:
                        for it in items:
                            if isinstance(it, dict):
                                it_copy = dict(it)
                                it_copy.setdefault("race", r_id)
                                normalized.append(it_copy)
                            else:
                                normalized.append({"race": r_id, "form_id": str(it)})
                    else:
                        normalized.append({"race": r_id})
                sel_list = normalized
            elif isinstance(raw_sel, list):
                sel_list = raw_sel
            else:
                sel_list = []

            installed_addons = self._get_addons_unlocked(force=False)
            pkg = export_selective_package(
                self._catalog,
                sel_list,
                installed_addons=installed_addons,
                app_version=APP_VERSION,
            )
            pkg_json = json.dumps(pkg, indent=2, ensure_ascii=False)
            share_code = encode_share_code(pkg)

        save_path = str(payload.get("save_path") or "").strip()
        use_save_dialog = bool(payload.get("save_dialog", False))
        default_filename = str(
            payload.get("default_filename") or "capsule_studio_forms.json"
        ).strip()

        dialog_available = True
        if use_save_dialog and not save_path:
            dlg_res = self.browse_save_json_file(default_filename=default_filename)
            dialog_available = bool(dlg_res.get("dialog_available", False))
            if not dialog_available:
                return {
                    "ok": True,
                    "cancelled": False,
                    "dialog_available": False,
                    "package": pkg,
                    "package_json": pkg_json,
                    "written_file": None,
                }
            if dlg_res.get("cancelled") or not dlg_res.get("path"):
                return {
                    "ok": True,
                    "cancelled": True,
                    "dialog_available": True,
                    "package": pkg,
                    "package_json": pkg_json,
                    "written_file": None,
                }
            save_path = str(dlg_res["path"]).strip()

        written_file = None
        if save_path:
            if not save_path.lower().endswith(".json"):
                save_path = f"{save_path}.json"
            with self._lock:
                if not self._strict_roots:
                    save_dir = os.path.dirname(os.path.realpath(save_path))
                    if save_dir and save_dir not in self._allowed_roots:
                        self._allowed_roots = [*self._allowed_roots, save_dir]
                safe_path = validate_allowed_path(
                    save_path, allowed_roots=self._allowed_roots
                )
            parent_dir = os.path.dirname(safe_path)
            if parent_dir:
                os.makedirs(parent_dir, exist_ok=True)
            tmp_path = f"{safe_path}.tmp"
            with open(tmp_path, "w", encoding="utf-8") as fh:
                fh.write(pkg_json)
                fh.flush()
                try:
                    os.fsync(fh.fileno())
                except OSError:
                    pass
            os.replace(tmp_path, safe_path)
            written_file = safe_path

        return {
            "ok": True,
            "cancelled": False,
            "dialog_available": dialog_available,
            "package": pkg,
            "package_json": pkg_json,
            "share_code": share_code,
            "share_code_length": len(share_code),
            "written_file": written_file,
        }

    def reorder_form(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            race = payload.get("race") or payload.get("race_id")
            tree = payload.get("tree") or payload.get("tree_id")
            new_order = payload.get("new_order", [])
            update_skill = bool(payload.get("update_skill_levels", True))
            chain_prev = bool(payload.get("chain_previous_forms", False))
            new_catalog = reorder_forms(
                self._catalog,
                race_id=race,
                tree_id=tree,
                new_order=new_order,
                auto_update_skill_level=update_skill,
                chain_previous_forms=chain_prev,
            )
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._dirty = True
            return self._build_state_unlocked()

    def reorder_group(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            race_id = payload.get("race_id") or payload.get("race")
            new_order = payload.get("new_group_order") or payload.get("order") or []
            new_catalog = reorder_groups(self._catalog, race_id=race_id, new_group_order=new_order)
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._dirty = True
            return self._build_state_unlocked()

    def organize_by_tier(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            from dmz_form_editor_core import organize_catalog_by_tier
            race_id = payload.get("race_id") or payload.get("race")
            tree_id = payload.get("tree_id") or payload.get("tree")
            sort_groups = bool(payload.get("sort_groups", True))
            sort_forms = bool(payload.get("sort_forms", True))
            update_levels = bool(payload.get("update_skill_levels", True))
            new_catalog = organize_catalog_by_tier(
                self._catalog,
                race_id=race_id,
                tree_id=tree_id,
                sort_groups=sort_groups,
                sort_forms=sort_forms,
                update_skill_levels=update_levels,
            )
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._dirty = True
            return self._build_state_unlocked()

    def move_form(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            src_race = payload.get("source_race") or payload.get("src_race")
            src_tree = payload.get("source_tree") or payload.get("src_tree")
            form_id = payload.get("form_id")
            tgt_race = payload.get("target_race") or payload.get("tgt_race")
            tgt_tree = payload.get("target_tree") or payload.get("tgt_tree")
            new_catalog = move_form(
                self._catalog,
                source_race=src_race,
                source_tree=src_tree,
                form_id=form_id,
                target_race=tgt_race,
                target_tree=tgt_tree,
            )
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._dirty = True
            return self._build_state_unlocked()

    def get_mod_assets_list(self, force: bool = False) -> dict[str, Any]:
        with self._lock:
            mods_dir = find_mods_directory(self._dmz_config_dir)
            if not mods_dir:
                return {"ok": True, "models": [], "textures": [], "mods_dir": "", "mods_scanned": 0, "models_count": 0, "textures_count": 0}
            assets = scan_mod_assets(mods_dir, force=force)
            if self._disabled_addons:
                models = [
                    m for m in (assets.get("models") or [])
                    if not self._is_addon_disabled_unlocked(m.get("jar") or m.get("source") or "")
                ]
                textures = [
                    t for t in (assets.get("textures") or [])
                    if not self._is_addon_disabled_unlocked(t.get("jar") or t.get("source") or "")
                ]
                assets = {
                    **assets,
                    "models": models,
                    "textures": textures,
                    "models_count": len(models),
                    "textures_count": len(textures),
                }
            return {"ok": True, "mods_dir": mods_dir, **assets}

    def get_mod_asset_model(self, jar: str, path: str) -> dict[str, Any] | None:
        with self._lock:
            mods_dir = find_mods_directory(self._dmz_config_dir)
            if not mods_dir:
                return None
            raw = read_mod_asset(mods_dir, jar, path)
            if not raw:
                return None
            try:
                return json.loads(raw.decode("utf-8", errors="ignore"))
            except Exception:
                return None

    def get_mod_asset_texture_bytes(self, jar: str, path: str) -> bytes | None:
        with self._lock:
            mods_dir = find_mods_directory(self._dmz_config_dir)
            if not mods_dir:
                return None
            return read_mod_asset(mods_dir, jar, path)

    def duplicate_form(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            race = str(payload.get("race") or payload.get("race_id") or "")
            tree = str(payload.get("tree") or payload.get("tree_id") or "")
            form_id = str(payload.get("form_id") or "")
            new_id = str(payload.get("new_id") or "")
            new_name = str(payload.get("new_name") or "")
            custom_model = str(payload.get("custom_model") or "")
            raw_level = payload.get("new_level")
            new_level = int(raw_level) if raw_level is not None and str(raw_level).strip() != "" else None
            before_ids: set[str] = set()
            is_univ = race in ("universal", "formas_universais_e_stack")
            src_container = (
                (self._catalog.get("formas_universais_e_stack") or {}).get(tree, {})
                if is_univ
                else (self._catalog.get("racas") or {}).get(race, {}).get("arvores_de_transformacao", {}).get(tree, {})
            )
            before_ids = {str(f.get("id") or "") for f in src_container.get("formas", [])}

            new_catalog = duplicate_form(
                self._catalog,
                race_id=race,
                tree_id=tree,
                form_id=form_id,
                new_id=new_id,
                new_name=new_name,
                custom_model=custom_model,
                new_level=new_level,
            )
            dst_container = (
                (new_catalog.get("formas_universais_e_stack") or {}).get(tree, {})
                if is_univ
                else (new_catalog.get("racas") or {}).get(race, {}).get("arvores_de_transformacao", {}).get(tree, {})
            )
            created_id = next(
                (str(f.get("id") or "") for f in dst_container.get("formas", []) if str(f.get("id") or "") not in before_ids),
                new_id or f"{form_id}_clone",
            )
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._dirty = True
            return self._build_state_unlocked({"created_form_id": created_id})

    def create_race(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            before_races = set((self._catalog.get("racas") or {}).keys())
            new_catalog = create_race(self._catalog, payload)
            created_id = next(
                (k for k in (new_catalog.get("racas") or {}).keys() if k not in before_races),
                str(payload.get("id") or "").strip().lower(),
            )
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._dirty = True
            return self._build_state_unlocked({"created_race_id": created_id})

    def generate_form_line(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            new_catalog, created = generate_form_line(self._catalog, payload)
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._dirty = True
            first_form = created[0] if created else {}
            return self._build_state_unlocked(
                {
                    "created_count": len(created),
                    "created_ids": [f.get("id") for f in created],
                    "first_form_id": first_form.get("id", ""),
                    "tree": first_form.get("arvore") or first_form.get("grupo") or "",
                }
            )

    def get_race_config(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            r_id = str(payload.get("race_id") or payload.get("id") or "").strip().lower()
            r_obj = (self._catalog.get("racas") or {}).get(r_id)
            if not r_obj:
                raise KeyError(f"Race not found: '{r_id}'.")
            b_status = (
                get_race_backup_status(self._dmz_config_dir, r_id)
                if self._dmz_config_dir and os.path.isdir(self._dmz_config_dir)
                else {"has_backup": False, "backup_time": "", "files": []}
            )
            return {
                "ok": True,
                "race_id": r_id,
                "nome_exibicao": r_obj.get("nome_exibicao") or r_id,
                "nome_exibicao_en": r_obj.get("nome_exibicao_en") or r_id,
                "origem_custom": bool(r_obj.get("origem_custom", False)),
                "defaults": copy.deepcopy(r_obj.get("defaults") or {}),
                "stats": copy.deepcopy(r_obj.get("stats") or {}),
                "backup_status": b_status,
                "modpack_connected": bool(self._dmz_config_dir and os.path.isdir(self._dmz_config_dir)),
            }

    def update_race_config(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            r_id = str(payload.get("race_id") or payload.get("id") or "").strip().lower()
            if self._dmz_config_dir and os.path.isdir(self._dmz_config_dir):
                race_dir = os.path.join(self._dmz_config_dir, "races", r_id)
                if os.path.isdir(race_dir):
                    try:
                        backup_race_files(
                            self._dmz_config_dir,
                            r_id,
                            allowed_roots=self._allowed_roots,
                            force=False,
                        )
                    except Exception:
                        pass
            new_catalog = update_race_config(self._catalog, payload)
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._dirty = True
            b_status = (
                get_race_backup_status(self._dmz_config_dir, r_id)
                if self._dmz_config_dir and os.path.isdir(self._dmz_config_dir)
                else {"has_backup": False, "backup_time": "", "files": []}
            )
            return self._build_state_unlocked({"updated_race_id": r_id, "backup_status": b_status})

    def backup_race_config(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            r_id = str(payload.get("race_id") or payload.get("id") or "").strip().lower()
            if not self._dmz_config_dir or not os.path.isdir(self._dmz_config_dir):
                raise ValueError("Connect a live DragonMineZ Modpack folder first to create a per-race backup.")
            res = backup_race_files(
                self._dmz_config_dir,
                r_id,
                allowed_roots=self._allowed_roots,
                force=bool(payload.get("force", True)),
            )
            return res

    def restore_race_config(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            r_id = str(payload.get("race_id") or payload.get("id") or "").strip().lower()
            if not self._dmz_config_dir or not os.path.isdir(self._dmz_config_dir):
                raise ValueError("Connect a live DragonMineZ Modpack folder first to restore a race backup.")
            res = restore_race_backup(
                self._dmz_config_dir,
                r_id,
                allowed_roots=self._allowed_roots,
            )
            new_cat = copy.deepcopy(self._catalog)
            r_obj = (new_cat.get("racas") or {}).get(r_id)
            if r_obj:
                if res.get("defaults") is not None:
                    r_obj["defaults"] = res["defaults"]
                if res.get("stats") is not None:
                    r_obj["stats"] = res["stats"]
                r_obj.pop("_character_dirty", None)
                r_obj.pop("_stats_dirty", None)
            self._push_undo_unlocked()
            self._catalog = new_cat
            if self._baseline_catalog and r_id in (self._baseline_catalog.get("racas") or {}):
                if res.get("defaults") is not None:
                    self._baseline_catalog["racas"][r_id]["defaults"] = copy.deepcopy(res["defaults"])
                if res.get("stats") is not None:
                    self._baseline_catalog["racas"][r_id]["stats"] = copy.deepcopy(res["stats"])
            return self._build_state_unlocked({"restored_race_id": r_id, "restored_files": res.get("restored_files", [])})

    def check_github_update(self, force: bool = False) -> dict[str, Any]:
        """Query GitHub latest release with a short 3s timeout; always fails silently if offline."""
        with self._lock:
            if self._update_cache is not None and not force:
                return dict(self._update_cache)

        import urllib.request

        api_url = f"https://api.github.com/repos/{GITHUB_REPO}/releases/latest"
        fallback_url = f"https://github.com/{GITHUB_REPO}/releases"
        try:
            req = urllib.request.Request(
                api_url,
                headers={
                    "Accept": "application/vnd.github+json",
                    "User-Agent": f"Capsule-Studio/{APP_VERSION}",
                },
            )
            with urllib.request.urlopen(req, timeout=3.0) as resp:
                data = json.loads(resp.read().decode("utf-8", errors="ignore"))
            latest_tag = str(data.get("tag_name") or "").strip()
            latest_ver = latest_tag.lstrip("vV")
            update_avail = bool(latest_ver) and (_parse_semver(latest_ver) > _parse_semver(APP_VERSION))
            result = {
                "ok": True,
                "offline": False,
                "current_version": APP_VERSION,
                "latest_version": latest_ver or APP_VERSION,
                "latest_tag": latest_tag or f"v{APP_VERSION}",
                "update_available": update_avail,
                "release_name": str(data.get("name") or latest_tag or ""),
                "release_notes": str(data.get("body") or "")[:1500],
                "release_url": str(data.get("html_url") or fallback_url),
                "published_at": str(data.get("published_at") or ""),
            }
        except Exception:
            result = {
                "ok": True,
                "offline": True,
                "current_version": APP_VERSION,
                "latest_version": APP_VERSION,
                "latest_tag": f"v{APP_VERSION}",
                "update_available": False,
                "release_name": "",
                "release_notes": "",
                "release_url": fallback_url,
                "published_at": "",
            }
        with self._lock:
            self._update_cache = dict(result)
        return result

    def open_release_url(self, payload: dict[str, Any]) -> dict[str, Any]:
        url = str(payload.get("url") or f"https://github.com/{GITHUB_REPO}/releases").strip()
        allowed_prefix = f"https://github.com/{GITHUB_REPO}"
        if not url.startswith(allowed_prefix):
            raise ValueError("Unauthorized external URL.")
        webbrowser.open(url)
        return {"ok": True, "opened": url}

    def auto_scale_tree(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            race = payload.get("race")
            tree = payload.get("tree")
            mult_step = float(payload.get("mult_step_pct", 15.0))
            drain_step = float(payload.get("drain_step_pct", 10.0))
            new_catalog = auto_scale_tree(
                self._catalog,
                race=race,
                tree=tree,
                mult_step_pct=mult_step,
                drain_step_pct=drain_step,
            )
            self._push_undo_unlocked()
            self._catalog = new_catalog
            self._dirty = True
            return self._build_state_unlocked()

    def get_diff(self) -> dict[str, Any]:
        with self._lock:
            diff = compute_state_diff(self._baseline_catalog, self._catalog)
            return {"ok": True, "diff": diff}

    def check_integrity(self) -> dict[str, Any]:
        with self._lock:
            res = validate_integrity(self._catalog)
            return {"ok": True, "report": res}

    def canonical_balance(self, payload: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            balanced = balance_catalog(self._catalog)
            self._push_undo_unlocked()
            self._catalog = balanced
            self._dirty = True
            return self._build_state_unlocked()

    def calculate_stats(self, payload: dict[str, Any]) -> dict[str, Any]:
        race_stats = payload.get("race_stats") or {}
        attributes = payload.get("attributes") or {}
        multipliers = payload.get("multipliers") or {}
        drains = payload.get("drains") or {}
        mastery_pct = float(payload.get("mastery_pct", 0.0))
        max_stat_mult = float(payload.get("max_stat_mult", 1.0))
        max_cost_mult = float(payload.get("max_cost_mult", 0.75))
        stack_active = bool(payload.get("stack_active", False))
        stack_drain_mult = float(payload.get("stack_drain_mult", 1.0))
        stack_multipliers = payload.get("stack_multipliers")
        engine_cfg = (self._catalog or {}).get("dmz_engine_config", {}) if isinstance(self._catalog, dict) else {}
        baseline_form_drain = float(payload.get("baseline_form_drain", engine_cfg.get("baseline_form_drain", 80.0)))
        vit_curve_knee = float(payload.get("vit_curve_knee", engine_cfg.get("vit_curve_knee", 100000.0)))
        def_curve_knee = float(payload.get("def_curve_knee", engine_cfg.get("def_curve_knee", 100000.0)))
        multiply_stack = bool(engine_cfg.get("multiply_stack_multipliers", True))
        class_id = str(payload.get("class_id") or "").strip().lower() or None
        class_stats = payload.get("class_stats")
        if not class_stats and class_id and class_id != "none":
            classes_map = (self._catalog or {}).get("classes_personagem", {}) if isinstance(self._catalog, dict) else {}
            class_stats = classes_map.get(class_id)
        stats_res = compute_stats_and_bars(
            race_stats,
            attributes,
            multipliers,
            mastery_pct=mastery_pct,
            max_stat_mult=max_stat_mult,
            stack_multipliers=stack_multipliers,
            vit_curve_knee=vit_curve_knee,
            def_curve_knee=def_curve_knee,
            multiply_stack_multipliers=multiply_stack,
            class_stats=class_stats,
            class_id=class_id,
        )
        drain_res = compute_drain_rates_and_autonomy(
            stats_res["max_hp"],
            stats_res["max_ki"],
            stats_res["max_stm"],
            drains,
            mastery_pct=mastery_pct,
            max_cost_mult=max_cost_mult,
            stack_active=stack_active,
            stack_drain_mult=stack_drain_mult,
            baseline_form_drain=baseline_form_drain,
            reduced_offense=stats_res.get("reduced_offense"),
            passive_regen=stats_res.get("regen_passiva_segundo"),
        )
        return {"ok": True, "stats": stats_res, "autonomy": drain_res}

    def open_backups_folder(self) -> dict[str, Any]:
        b_dir = get_backups_dir()
        if sys.platform == "win32":
            try:
                os.startfile(b_dir)
                return {"ok": True, "path": b_dir}
            except Exception as exc:
                return {"ok": False, "error": str(exc)}
        return {"ok": True, "path": b_dir}

    def list_backups(self) -> dict[str, Any]:
        return {"ok": True, "backups": list_backups(), "backups_dir": get_backups_dir()}

    def restore_modpack_backup(self, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        with self._lock:
            if not self._dmz_config_dir or not os.path.isdir(self._dmz_config_dir):
                raise ValueError("No modpack folder configured to restore.")
            body = payload or {}
            backup_zip = body.get("backup_zip") or body.get("filename")
            res = restore_original_modpack(
                self._dmz_config_dir,
                backup_zip=backup_zip,
                allowed_roots=self._allowed_roots,
            )
            if res.get("ok"):
                self._catalog = load_catalog_from_modpack(
                    self._dmz_config_dir,
                    allowed_roots=self._allowed_roots,
                )
                self._baseline_catalog = copy.deepcopy(self._catalog)
                self._dirty = False
            return self._build_state_unlocked({"restauracao": res})

    def get_bundled_manifest(self) -> dict[str, Any]:
        return {"ok": True, "manifest": get_bundled_assets_manifest()}


STATIC_ASSETS: dict[str, tuple[str, str]] = {
    "/assets/dmz_form_editor.css": (
        "dmz_form_editor.css",
        "text/css; charset=utf-8",
    ),
    "/assets/dmz_3d_engine.js": (
        "dmz_3d_engine.js",
        "application/javascript; charset=utf-8",
    ),
    "/assets/dmz_form_editor.js": (
        "dmz_form_editor.js",
        "application/javascript; charset=utf-8",
    ),
    "/assets/dmz_form_editor_presets.js": (
        "dmz_form_editor_presets.js",
        "application/javascript; charset=utf-8",
    ),
    "/assets/three.min.js": (
        "three.min.js",
        "application/javascript; charset=utf-8",
    ),
    "/assets/OrbitControls.js": (
        "OrbitControls.js",
        "application/javascript; charset=utf-8",
    ),
    "/assets/capsule_logo.png": (
        "capsule_logo.png",
        "image/png",
    ),
    "/assets/favicon.ico": (
        "favicon.ico",
        "image/x-icon",
    ),
}


def create_http_server(
    controller: EditorController,
) -> tuple[ThreadingHTTPServer, str, str]:
    """Create a localhost-only HTTP server bound to an ephemeral port."""
    csrf_token = secrets.token_urlsafe(24)

    class EditorRequestHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

        def _validate_local_headers(self, *, is_post: bool = False) -> bool:
            """Block DNS-rebinding (`Host`) and cross-origin browser tab CSRF (`Origin`/`Referer`)."""
            bound_port = self.server.server_address[1]
            allowed_hosts = {
                f"127.0.0.1:{bound_port}",
                f"localhost:{bound_port}",
                "127.0.0.1",
                "localhost",
            }
            host_hdr = str(self.headers.get("Host") or "").strip().lower()
            if host_hdr and host_hdr not in allowed_hosts:
                self._send_json(403, {"ok": False, "error": "Forbidden Host header."})
                return False

            allowed_origins = {
                f"http://127.0.0.1:{bound_port}",
                f"http://localhost:{bound_port}",
            }
            origin_hdr = str(self.headers.get("Origin") or "").strip().lower()
            if origin_hdr:
                if origin_hdr not in allowed_origins:
                    self._send_json(403, {"ok": False, "error": "Forbidden Origin header."})
                    return False
            elif is_post:
                referer_hdr = str(self.headers.get("Referer") or "").strip().lower()
                if referer_hdr and not any(
                    referer_hdr == orig or referer_hdr.startswith(orig + "/")
                    for orig in allowed_origins
                ):
                    self._send_json(403, {"ok": False, "error": "Forbidden Referer header."})
                    return False
            return True

        def _send_bytes(
            self, status: int, content_type: str, body: bytes
        ) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' http://127.0.0.1:*; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
            )
            self.end_headers()
            self.wfile.write(body)

        def _send_json(self, status: int, data: dict[str, Any]) -> None:
            raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self._send_bytes(status, "application/json; charset=utf-8", raw)

        def _read_json_body(self) -> dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 0 or length > MAX_BODY_BYTES:
                raise ValueError("Payload exceeds maximum allowed size.")
            if length == 0:
                return {}
            raw = self.rfile.read(length).decode("utf-8")
            try:
                parsed = json.loads(raw, parse_constant=_reject_non_finite_json_constant)
            except RecursionError as exc:
                raise ValueError(f"JSON nesting exceeds maximum safe depth ({MAX_SHARE_CODE_JSON_DEPTH}).") from exc
            if not isinstance(parsed, dict):
                raise ValueError("JSON body must be an object.")
            _validate_json_structure(
                parsed,
                max_depth=MAX_SHARE_CODE_JSON_DEPTH + 4,
                allow_long_keys=frozenset({"raw_text", "package_json"}),
            )
            return parsed

        def do_GET(self) -> None:  # noqa: N802
            if not self._validate_local_headers(is_post=False):
                return
            path = self.path.split("?", 1)[0]
            if path == "/":
                html_path = os.path.join(ASSETS_DIR, "dmz_form_editor.html")
                with open(html_path, "r", encoding="utf-8") as fh:
                    html = fh.read().replace("{{CSRF_TOKEN}}", csrf_token)
                self._send_bytes(
                    200, "text/html; charset=utf-8", html.encode("utf-8")
                )
                return

            if path in STATIC_ASSETS:
                fname, mime = STATIC_ASSETS[path]
                asset_path = os.path.join(ASSETS_DIR, fname)
                with open(asset_path, "rb") as fh:
                    self._send_bytes(200, mime, fh.read())
                return

            if path.startswith("/assets/dmz_bundled_cache/"):
                rel_sub = path[len("/assets/dmz_bundled_cache/") :]
                cache_root = os.path.realpath(os.path.join(ASSETS_DIR, "dmz_bundled_cache"))
                cand_path = os.path.realpath(os.path.join(cache_root, rel_sub))
                if cand_path.startswith(cache_root) and os.path.isfile(cand_path):
                    low_c = cand_path.lower()
                    if low_c.endswith(".json"):
                        mime_c = "application/json; charset=utf-8"
                    elif low_c.endswith(".png"):
                        mime_c = "image/png"
                    else:
                        mime_c = "text/plain; charset=utf-8"
                    with open(cand_path, "rb") as fh:
                        self._send_bytes(200, mime_c, fh.read())
                    return
                self._send_json(404, {"ok": False, "error": "Cached asset not found."})
                return

            if path == "/api/bundled-assets/manifest":
                self._send_json(200, controller.get_bundled_manifest())
                return

            if path == "/api/state":
                self._send_json(200, controller.get_state_payload())
                return

            if path == "/api/addons":
                force = "force=1" in self.path or "reload=1" in self.path
                addons_list = controller.get_addons(force=force)
                active_ids = sorted(
                    {
                        str(a.get("mod_id_normalized") or "")
                        for a in addons_list
                        if a.get("studio_enabled") and a.get("mod_id_normalized")
                    }
                    | {"dragonminez"}
                )
                detected_ids = sorted(
                    {
                        str(a.get("mod_id_normalized") or "")
                        for a in addons_list
                        if a.get("mod_id_normalized")
                    }
                    | {"dragonminez"}
                )
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "addons": addons_list,
                        "disabled_addons": sorted(controller._disabled_addons),
                        "active_addons": active_ids,
                        "detected_addons": detected_ids,
                    },
                )
                return

            if path == "/api/backups/list":
                self._send_json(200, controller.list_backups())
                return

            if path == "/api/staging/list":
                self._send_json(200, {"ok": True, "staging_dock": controller.get_staging_dock()})
                return

            if path == "/api/check-update":
                force = "force=1" in self.path
                self._send_json(200, controller.check_github_update(force=force))
                return

            if path == "/api/diff":
                self._send_json(200, controller.get_diff())
                return

            if path == "/api/integrity-check":
                self._send_json(200, controller.check_integrity())
                return

            if path == "/api/smart-balance/detect":
                self._send_json(200, controller.detect_smart_balance())
                return

            if path == "/api/passives":
                self._send_json(200, controller.get_passives_state())
                return

            if path == "/api/items":
                force = "force=1" in self.path or "reload=1" in self.path
                self._send_json(200, controller.get_items_catalog(force=force))
                return

            if path == "/api/mod-assets/list":
                force = "force=1" in self.path or "reload=1" in self.path
                self._send_json(200, controller.get_mod_assets_list(force=force))
                return

            if path == "/api/mod-assets/model":
                from urllib.parse import parse_qs, urlparse
                query = parse_qs(urlparse(self.path).query)
                jar = query.get("jar", [""])[0]
                asset_path = query.get("path", [""])[0]
                model_json = controller.get_mod_asset_model(jar, asset_path)
                if model_json is not None:
                    self._send_json(200, {"ok": True, "model": model_json})
                else:
                    self._send_json(404, {"ok": False, "error": "Model not found."})
                return

            if path == "/api/mod-assets/texture":
                from urllib.parse import parse_qs, urlparse
                query = parse_qs(urlparse(self.path).query)
                jar = query.get("jar", [""])[0]
                asset_path = query.get("path", [""])[0]
                tex_bytes = controller.get_mod_asset_texture_bytes(jar, asset_path)
                if tex_bytes is not None:
                    self._send_bytes(200, "image/png", tex_bytes)
                else:
                    self._send_json(404, {"ok": False, "error": "Texture not found."})
                return

            self._send_json(404, {"ok": False, "error": "Route not found."})

        def do_POST(self) -> None:  # noqa: N802
            if not self._validate_local_headers(is_post=True):
                return
            sent_token = self.headers.get("X-DMZ-Token", "")
            if not sent_token or not hmac.compare_digest(sent_token, csrf_token):
                self._send_json(
                    403, {"ok": False, "error": "Invalid session token (CSRF)."}
                )
                return

            path = self.path.split("?", 1)[0]
            try:
                body = self._read_json_body()
                if path == "/api/update-form":
                    self._send_json(200, controller.update_form(body))
                elif path == "/api/form/add":
                    self._send_json(200, controller.add_form(body))
                elif path == "/api/form/move":
                    self._send_json(200, controller.move_form(body))
                elif path == "/api/mod-assets/list":
                    force = bool(body.get("force", False))
                    self._send_json(200, controller.get_mod_assets_list(force=force))
                elif path == "/api/form/delete":
                    self._send_json(200, controller.delete_form(body))
                elif path == "/api/form/reorder":
                    self._send_json(200, controller.reorder_form(body))
                elif path == "/api/group/reorder":
                    self._send_json(200, controller.reorder_group(body))
                elif path == "/api/organize-tiers":
                    self._send_json(200, controller.organize_by_tier(body))
                elif path == "/api/passives/save":
                    self._send_json(200, controller.save_passives_state(body))
                elif path == "/api/race/racial-skill":
                    self._send_json(200, controller.set_race_racial_skill(body))
                elif path == "/api/race/create":
                    self._send_json(200, controller.create_race(body))
                elif path == "/api/race/get":
                    self._send_json(200, controller.get_race_config(body))
                elif path == "/api/race/update":
                    self._send_json(200, controller.update_race_config(body))
                elif path == "/api/race/backup":
                    self._send_json(200, controller.backup_race_config(body))
                elif path == "/api/race/restore":
                    self._send_json(200, controller.restore_race_config(body))
                elif path == "/api/form/generate-line":
                    self._send_json(200, controller.generate_form_line(body))
                elif path == "/api/form/duplicate":
                    self._send_json(200, controller.duplicate_form(body))
                elif path == "/api/form/auto-scale":
                    self._send_json(200, controller.auto_scale_tree(body))
                elif path == "/api/import/browse-and-read":
                    self._send_json(200, controller.browse_and_read_import_json())
                elif path == "/api/import/resolve-dropped-path":
                    self._send_json(200, controller.resolve_dropped_import_path(body))
                elif path == "/api/import/analyze":
                    self._send_json(200, controller.analyze_import(body))
                elif path == "/api/import/execute":
                    self._send_json(200, controller.execute_smart_import(body))
                elif path == "/api/staging/import":
                    self._send_json(200, controller.import_to_staging(body))
                elif path == "/api/staging/allocate":
                    self._send_json(200, controller.allocate_from_staging(body))
                elif path == "/api/staging/allocate-all":
                    self._send_json(200, controller.allocate_all_from_staging(body))
                elif path == "/api/staging/clear":
                    self._send_json(200, controller.clear_staging_dock())
                elif path == "/api/staging/remove":
                    self._send_json(200, controller.remove_from_staging(body))
                elif path == "/api/export/selective":
                    self._send_json(200, controller.export_selective(body))
                elif path == "/api/canonical-balance":
                    self._send_json(200, controller.canonical_balance(body))
                elif path == "/api/calculate-stats":
                    self._send_json(200, controller.calculate_stats(body))
                elif path == "/api/backups/open-folder":
                    self._send_json(200, controller.open_backups_folder())
                elif path == "/api/backups/restore":
                    self._send_json(200, controller.restore_modpack_backup(body))
                elif path == "/api/addons/toggle":
                    fname = str(body.get("filename", "")).strip()
                    mod_id = str(body.get("mod_id", "")).strip()
                    en = bool(body.get("enabled", True))
                    self._send_json(200, controller.toggle_addon(fname, en, mod_id=mod_id))
                elif path == "/api/addons/open-folder":
                    self._send_json(200, controller.open_mods_folder())
                elif path == "/api/language":
                    lang = str(body.get("language", "pt"))
                    self._send_json(200, controller.set_language(lang))
                elif path in ("/api/batch-scale", "/api/batch-balance"):
                    self._send_json(200, controller.batch_balance(body))
                elif path == "/api/smart-balance/preview":
                    self._send_json(200, controller.preview_smart_balance(body))
                elif path == "/api/smart-balance/apply":
                    self._send_json(200, controller.apply_smart_balance(body))
                elif path == "/api/undo":
                    self._send_json(200, controller.undo())
                elif path == "/api/redo":
                    self._send_json(200, controller.redo())
                elif path == "/api/reload":
                    src = str(body.get("source", "modpack"))
                    self._send_json(200, controller.reload_catalog(src))
                elif path == "/api/settings/preview-connect":
                    self._send_json(200, controller.preview_connect_modpack(body))
                elif path == "/api/settings":
                    self._send_json(200, controller.update_paths(body))
                elif path == "/api/detect-locations":
                    self._send_json(200, controller.detect_known_locations())
                elif path == "/api/browse-folder":
                    self._send_json(200, controller.browse_folder())
                elif path == "/api/browse-json":
                    self._send_json(200, controller.browse_json_file())
                elif path == "/api/save-json":
                    self._send_json(200, controller.save_json_only(body))
                elif path == "/api/apply-modpack":
                    self._send_json(200, controller.apply_to_modpack_and_json())
                elif path == "/api/open-url":
                    self._send_json(200, controller.open_release_url(body))
                else:
                    self._send_json(404, {"ok": False, "error": "Endpoint not found."})
            except (ValueError, KeyError, SecurityPathError, json.JSONDecodeError) as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            except OSError as exc:
                self._send_json(500, {"ok": False, "error": f"File error: {exc}"})

    server = ThreadingHTTPServer(("127.0.0.1", 0), EditorRequestHandler)
    port = server.server_address[1]
    url = f"http://127.0.0.1:{port}"
    return server, url, csrf_token


def launch_gui(headless_check: bool = False) -> int:
    """Start local API server and open native desktop window via pywebview."""
    controller = EditorController()
    server, url, _ = create_http_server(controller)
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    try:
        if headless_check:
            state = controller.get_state_payload()
            print(
                f"OK: {url} | racas={state['catalog']['total_racas']} | "
                f"formas={state['catalog']['total_transformacoes']} | "
                f"sagas={len(state['catalog'].get('opcoes_sagas', []))}"
            )
            return 0

        try:
            import webview

            win = webview.create_window(
                title="Capsule Studio",
                url=url,
                width=1480,
                height=920,
                min_size=(1120, 700),
                background_color="#0B0F19",
            )
            controller.attach_window(win)

            def _bind_native_drop_hook() -> None:
                try:
                    from webview.dom import DOMEventHandler

                    def _on_native_drop(event: dict[str, Any]) -> None:
                        dt = event.get("dataTransfer") if isinstance(event, dict) else None
                        files = dt.get("files") if isinstance(dt, dict) else None
                        if not isinstance(files, list):
                            return
                        for item in files:
                            if not isinstance(item, dict):
                                continue
                            full_path = str(item.get("pywebviewFullPath") or "").strip()
                            if full_path:
                                controller.record_dropped_file_path(full_path)

                    drop_target = win.dom.get_element("#importDropZone") or win.dom.document
                    if drop_target is not None:
                        drop_target.events.drop += DOMEventHandler(
                            _on_native_drop, prevent_default=False, stop_propagation=False
                        )
                        controller.set_native_drop_hook_active(True)
                except Exception:
                    pass

            try:
                win.events.loaded += _bind_native_drop_hook
            except Exception:
                pass

            webview.start()
            return 0
        except Exception:
            webbrowser.open(url)
            server_thread.join()
            return 0
    finally:
        server.shutdown()
        server.server_close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Capsule Studio — Dragon Mine Z Transformation Studio"
    )
    parser.add_argument(
        "--headless-check",
        action="store_true",
        help="Inicializa o servidor e valida o carregamento sem abrir janela.",
    )
    args = parser.parse_args(argv)
    return launch_gui(headless_check=args.headless_check)


if __name__ == "__main__":
    raise SystemExit(main())
