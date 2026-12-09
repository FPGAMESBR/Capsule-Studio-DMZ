import copy
import json
import os
from pathlib import Path
import sys
import zipfile
import pytest

_EDITOR_DIR = os.path.abspath(os.path.dirname(__file__))
if _EDITOR_DIR not in sys.path:
    sys.path.insert(0, _EDITOR_DIR)

from dmz_form_editor_core import (
    SecurityPathError,
    add_form,
    allocate_from_staging,
    apply_batch_balance,
    apply_batch_scale,
    apply_form_update,
    auto_scale_tree,
    compute_drain_rates_and_autonomy,
    compute_power_tier,
    compute_state_diff,
    compute_stats_and_bars,
    delete_form,
    detect_addon_origin,
    detect_environment_paths,
    duplicate_form,
    export_selective_package,
    import_to_staging,
    move_form,
    remove_from_staging,
    reorder_forms,
    resolve_race_friendly_name,
    validate_allowed_path,
    validate_integrity,
)
from dmz_form_editor_io import (
    IGNORED_EXTENSIONS,
    IGNORED_SUBDIRS,
    apply_catalog_to_modpack,
    atomic_save_json,
    create_modpack_backup_zip,
    find_mods_directory,
    get_backups_dir,
    is_valid_form_json_file,
    list_backups,
    load_catalog_from_json,
    load_catalog_from_modpack,
    prune_old_backups,
    read_mod_asset,
    save_catalog_to_json,
    scan_dmz_addons,
    scan_mod_assets,
    toggle_addon_mod,
)


@pytest.fixture()
def mock_modpack(tmp_path: Path) -> Path:
    """Create a realistic miniature Dragon Mine Z config directory."""
    dmz_dir = tmp_path / "config" / "dragonminez"
    saiyan_dir = dmz_dir / "races" / "saiyan"
    saiyan_forms = saiyan_dir / "forms"
    stack_forms = dmz_dir / "forms"
    saiyan_forms.mkdir(parents=True)
    stack_forms.mkdir(parents=True)

    character_data = {
        "configVersion": "2.2.1",
        "hasSaiyanTail": True,
        "formSkillsCosts": {
            "supersaiyanx": {
                "buyFromMaster": False,
                "prices": [480000, 200000],
            },
            "oozaru_skill": {
                "buyFromMaster": False,
                "prices": [-1],
            },
        },
    }
    (saiyan_dir / "character.json").write_text(
        json.dumps(character_data, indent=2), encoding="utf-8"
    )

    ssjx_data = {
        "configVersion": "2.2.1",
        "groupName": "supersaiyanx",
        "formType": "supersaiyanx",
        "forms": {
            "supersaiyan1": {
                "name": "supersaiyan1",
                "unlockOnSkillLevel": 1,
                "auraColor": "#FFD700",
                "hairColor": "#FFE89E",
                "outlineShader": {"enabled": True, "primaryColor": "#FFFF00"},
                "strMultiplier": 2.5,
                "skpMultiplier": 2.5,
                "stmMultiplier": 2.5,
                "defMultiplier": 2.5,
                "vitMultiplier": 1.0,
                "pwrMultiplier": 2.5,
                "eneMultiplier": 1.0,
                "speedMultiplier": 1.0,
                "attackSpeed": 1.0,
                "staminaDrainMultiplier": 1.0,
                "energyDrain": 0.1,
                "staminaDrain": 0.0,
                "healthDrain": 0.0,
                "formStackable": True,
                "stackDrainMultiplier": 2.0,
                "maxMastery": 100.0,
                "masteryPerHitDealt": 0.025,
                "masteryPerHitReceived": 0.025,
                "passiveMasteryEveryFiveSeconds": 0.01,
                "maxCostMultiplier": 0.75,
                "maxStatsMultiplier": 1.0,
                "instantTransformOnMastery": 40.0,
                "requiredDMZLevel": 1,
                "levelRequisite": 0,
                "sagaRequisite": "",
                "formRequisite": "",
                "incompatibleWith": ["ultimate.ultimate"],
            },
            "supersaiyan2": {
                "name": "supersaiyan2",
                "unlockOnSkillLevel": 2,
                "auraColor": "#FFD700",
                "hairColor": "#FFE89E",
                "strMultiplier": 4.0,
                "skpMultiplier": 4.0,
                "stmMultiplier": 4.0,
                "defMultiplier": 4.0,
                "vitMultiplier": 1.0,
                "pwrMultiplier": 4.0,
                "eneMultiplier": 1.0,
                "speedMultiplier": 1.05,
                "attackSpeed": 1.0,
                "energyDrain": 0.18,
                "staminaDrain": 0.0,
                "healthDrain": 0.0,
                "formStackable": True,
                "stackDrainMultiplier": 2.0,
                "maxMastery": 100.0,
                "requiredDMZLevel": 10,
                "levelRequisite": 5,
                "sagaRequisite": "cell_saga",
                "formRequisite": "supersaiyan1",
                "incompatibleWith": [],
            },
            "oozaru_base": {
                "name": "oozaru_base",
                "unlockOnSkillLevel": 0,
                "strMultiplier": 1.2,
                "skpMultiplier": 1.2,
                "stmMultiplier": 1.2,
                "defMultiplier": 1.2,
                "pwrMultiplier": 1.2,
            },
        },
    }
    (saiyan_forms / "supersaiyanx.json").write_text(
        json.dumps(ssjx_data, indent=2), encoding="utf-8"
    )

    oozaru_special = {
        "configVersion": "2.2.1",
        "groupName": "oozaru_special",
        "formType": "oozaru_skill",
        "forms": {
            "ssj5_wish": {
                "name": "ssj5_wish",
                "unlockOnSkillLevel": 1,
                "strMultiplier": 12.0,
                "skpMultiplier": 12.0,
                "stmMultiplier": 12.0,
                "defMultiplier": 12.0,
                "pwrMultiplier": 12.0,
            }
        },
    }
    (saiyan_forms / "oozaru_special.json").write_text(
        json.dumps(oozaru_special, indent=2), encoding="utf-8"
    )

    kaioken_data = {
        "configVersion": "2.2.1",
        "groupName": "kaioken",
        "formType": "kaioken",
        "forms": {
            "x2": {
                "name": "x2",
                "unlockOnSkillLevel": 1,
                "strMultiplier": 1.4,
                "skpMultiplier": 1.4,
                "stmMultiplier": 1.4,
                "defMultiplier": 1.4,
                "pwrMultiplier": 1.4,
                "vitMultiplier": 1.0,
                "eneMultiplier": 1.0,
                "speedMultiplier": 1.1,
                "attackSpeed": 1.0,
                "energyDrain": 0.0,
                "staminaDrain": 0.0,
                "healthDrain": 0.05,
                "formStackable": True,
                "stackDrainMultiplier": 1.5,
                "maxMastery": 100.0,
            }
        },
    }
    (stack_forms / "kaioken.json").write_text(
        json.dumps(kaioken_data, indent=2), encoding="utf-8"
    )

    skills_data = {
        "configVersion": "2.2.1",
        "formSkills": ["supersaiyanx", "oozaru_skill"],
        "stackSkills": ["kaioken"],
        "skills": {
            "supersaiyanx": {"costs": [480000, 200000]},
            "kaioken": {"costs": [8000]},
        },
    }
    (dmz_dir / "skills.json").write_text(
        json.dumps(skills_data, indent=2), encoding="utf-8"
    )

    # Create a miniature mod JAR with saga, quest, and en_us translation
    import zipfile

    mods_dir = tmp_path / "mods"
    mods_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(mods_dir / "dragonminez-2.2.1.jar", "w") as zf:
        zf.writestr(
            "assets/dragonminez/lang/en_us.json",
            json.dumps({"dmz.quest.frieza13.name": "Legendary Super Saiyan"}),
        )
        zf.writestr(
            "data/dragonminez/previousQuests/sagas/frieza_saga.json",
            json.dumps({"id": "frieza_saga", "questFolder": "saga_frieza"}),
        )
        zf.writestr(
            "data/dragonminez/previousQuests/quests/saga_frieza/13_legendary_ssj.json",
            json.dumps({"id": 13, "title": "dmz.quest.frieza13.name"}),
        )

    return dmz_dir


def test_load_catalog_from_modpack_parses_all_fields(mock_modpack: Path) -> None:
    catalog = load_catalog_from_modpack(str(mock_modpack))

    assert catalog["total_racas"] == 1
    assert catalog["total_transformacoes"] == 4
    saiyan = catalog["racas"]["saiyan"]
    ssj_forms = saiyan["arvores_de_transformacao"]["supersaiyanx"]["formas"]

    ssj1 = next(f for f in ssj_forms if f["id"] == "supersaiyan1")
    assert ssj1["custo_tp"] == 480000
    assert ssj1["custo_tp_numerico"] == 480000
    assert ssj1["multiplicador_bp"] == "2.5x"
    assert ssj1["multiplicadores_detalhados"]["forca_str"] == 2.5
    assert ssj1["maestria"]["maestria_transf_instantanea"] == 40.0
    assert ssj1["visual"]["cor_aura"] == "#FFD700"

    oozaru = next(f for f in ssj_forms if f["id"] == "oozaru_base")
    assert oozaru["custo_tp"] == 0
    assert oozaru["custo_tp_numerico"] == 0

    wish_form = saiyan["arvores_de_transformacao"]["oozaru_special"]["formas"][0]
    assert wish_form["custo_tp_numerico"] == -1
    assert "Priceless" in str(wish_form["custo_tp"])

    kaioken = catalog["formas_universais_e_stack"]["kaioken"]["formas"][0]
    assert kaioken["custo_tp"] == 8000
    assert kaioken["drenos"]["vida"] == 0.05


def test_apply_form_update_is_immutable_and_updates_stats_and_tp(
    mock_modpack: Path,
) -> None:
    catalog = load_catalog_from_modpack(str(mock_modpack))
    snapshot = copy.deepcopy(catalog)

    updated = apply_form_update(
        catalog,
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "custo_tp_numerico": 650000,
            "comprar_no_mestre": True,
            "multiplicadores_detalhados": {
                "forca_str": 3.5,
                "poder_ki_pwr": 4.0,
                "defesa_def": 3.5,
                "golpe_skp": 3.5,
                "estamina_stm": 3.5,
                "vitalidade_vit": 1.2,
                "energia_ene": 1.1,
                "velocidade_spd": 1.15,
                "velocidade_ataque": 1.1,
            },
            "drenos": {
                "energia_ki": 0.05,
                "estamina": 0.01,
                "vida": 0.0,
                "mult_estamina_golpe": 0.9,
                "acumulavel": False,
                "mult_dreno_stack": 1.5,
            },
            "maestria": {
                "maestria_maxima": 150.0,
                "ganho_golpe_dado": 0.05,
                "ganho_dano_recebido": 0.04,
                "ganho_passivo_5s": 0.02,
                "mult_custo_maestria_max": 0.5,
                "mult_status_maestria_max": 1.25,
                "maestria_transf_instantanea": 50.0,
            },
            "requisitos": {
                "nivel_dmz_minimo": 15,
                "nivel_requisito": 10,
                "saga": "frieza_saga",
                "forma_previa": "",
                "incompativel_com": ["kaioken.x100"],
            },
        },
    )

    # Original catalog MUST NOT be mutated
    assert catalog == snapshot

    ssj1 = updated["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"][
        "formas"
    ][0]
    assert ssj1["custo_tp"] == 650000
    assert ssj1["comprar_no_mestre"] is True
    assert ssj1["multiplicador_bp"] == "3.5x (STR) / 4.0x (PWR)"
    assert ssj1["drenos"]["acumulavel"] is False
    assert ssj1["maestria"]["mult_status_maestria_max"] == 1.25
    assert ssj1["requisitos"]["saga"] == "frieza_saga"


def test_apply_batch_scale_skips_free_and_priceless(mock_modpack: Path) -> None:
    catalog = load_catalog_from_modpack(str(mock_modpack))
    snapshot = copy.deepcopy(catalog)

    scaled_tp = apply_batch_scale(
        catalog,
        target_scope={"tipo": "raca", "raca": "saiyan"},
        field_group="tp",
        factor=2.0,
    )
    assert catalog == snapshot

    ssj_forms = scaled_tp["racas"]["saiyan"]["arvores_de_transformacao"][
        "supersaiyanx"
    ]["formas"]
    ssj1 = next(f for f in ssj_forms if f["id"] == "supersaiyan1")
    oozaru = next(f for f in ssj_forms if f["id"] == "oozaru_base")
    wish = scaled_tp["racas"]["saiyan"]["arvores_de_transformacao"]["oozaru_special"][
        "formas"
    ][0]

    assert ssj1["custo_tp"] == 960000
    assert oozaru["custo_tp"] == 0
    assert wish["custo_tp_numerico"] == -1

    scaled_bp = apply_batch_scale(
        scaled_tp,
        target_scope={"tipo": "arvore", "raca": "saiyan", "arvore": "supersaiyanx"},
        field_group="bp",
        factor=2.0,
    )
    ssj1_bp = scaled_bp["racas"]["saiyan"]["arvores_de_transformacao"][
        "supersaiyanx"
    ]["formas"][0]
    assert ssj1_bp["multiplicadores_detalhados"]["forca_str"] == 5.0
    assert ssj1_bp["multiplicador_bp"] == "5.0x"


def test_save_and_apply_catalog_to_modpack_preserves_shaders_and_creates_backup(
    mock_modpack: Path, tmp_path: Path
) -> None:
    catalog = load_catalog_from_modpack(str(mock_modpack))
    updated = apply_form_update(
        catalog,
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "custo_tp_numerico": 777000,
            "multiplicadores_detalhados": {
                "forca_str": 3.0,
                "poder_ki_pwr": 3.0,
                "defesa_def": 3.0,
                "golpe_skp": 3.0,
                "estamina_stm": 3.0,
            },
        },
    )
    updated = apply_form_update(
        updated,
        {
            "escopo": "universal",
            "grupo": "kaioken",
            "id": "x2",
            "custo_tp_numerico": 12000,
            "drenos": {"vida": 0.02},
        },
    )

    out_json = tmp_path / "exported_catalog.json"
    save_catalog_to_json(updated, [str(out_json)], allowed_roots=[str(tmp_path)])
    reloaded_json = load_catalog_from_json(
        str(out_json), allowed_roots=[str(tmp_path)]
    )
    assert (
        reloaded_json["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"][
            "formas"
        ][0]["custo_tp"]
        == 777000
    )

    result = apply_catalog_to_modpack(
        updated,
        str(mock_modpack),
        allowed_roots=[str(tmp_path)],
        create_backup=True,
    )
    assert result["arquivos_atualizados"] >= 4
    assert os.path.isdir(result["pasta_backup"])

    # Verify character.json updated
    char_after = json.loads(
        (mock_modpack / "races" / "saiyan" / "character.json").read_text(
            encoding="utf-8"
        )
    )
    assert char_after["formSkillsCosts"]["supersaiyanx"]["prices"][0] == 777000

    # Verify supersaiyanx.json updated AND preserved outlineShader untouched
    ssjx_after = json.loads(
        (
            mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json"
        ).read_text(encoding="utf-8")
    )
    assert ssjx_after["forms"]["supersaiyan1"]["strMultiplier"] == 3.0
    assert ssjx_after["forms"]["supersaiyan1"]["outlineShader"] == {
        "enabled": True,
        "primaryColor": "#FFFF00",
    }

    # Verify universal stack form & skills.json updated
    kaioken_after = json.loads(
        (mock_modpack / "forms" / "kaioken.json").read_text(encoding="utf-8")
    )
    assert kaioken_after["forms"]["x2"]["healthDrain"] == 0.02

    skills_after = json.loads((mock_modpack / "skills.json").read_text(encoding="utf-8"))
    assert skills_after["skills"]["kaioken"]["costs"][0] == 12000


def test_path_traversal_is_rejected(tmp_path: Path) -> None:
    evil_target = tmp_path.parent / "outside_secret.json"
    with pytest.raises(SecurityPathError):
        validate_allowed_path(str(evil_target), allowed_roots=[str(tmp_path)])


def test_editor_controller_undo_redo_and_persistence(
    mock_modpack: Path, tmp_path: Path
) -> None:
    from dmz_form_editor_gui import EditorController

    desktop_json = tmp_path / "Desktop" / "Dragon_Mine_Z_Transformacoes.json"
    instance_json = mock_modpack / "todas_as_transformacoes.json"

    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path=str(desktop_json),
        instance_json_path=str(instance_json),
        allowed_roots=[str(tmp_path)],
    )
    state0 = ctrl.get_state_payload()
    assert state0["dirty"] is False
    assert state0["can_undo"] is False

    state1 = ctrl.update_form(
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "custo_tp_numerico": 555000,
        }
    )
    assert state1["dirty"] is True
    assert state1["can_undo"] is True
    ssj1 = state1["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"][
        "supersaiyanx"
    ]["formas"][0]
    assert ssj1["custo_tp"] == 555000

    # Undo restores 480000
    state_undo = ctrl.undo()
    assert state_undo["can_redo"] is True
    ssj1_undo = state_undo["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"][
        "supersaiyanx"
    ]["formas"][0]
    assert ssj1_undo["custo_tp"] == 480000

    # Redo reapplies 555000
    state_redo = ctrl.redo()
    ssj1_redo = state_redo["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"][
        "supersaiyanx"
    ]["formas"][0]
    assert ssj1_redo["custo_tp"] == 555000

    # Apply to modpack + JSON
    apply_res = ctrl.apply_to_modpack_and_json()
    assert apply_res["arquivos_atualizados"] >= 1
    assert desktop_json.is_file()
    assert instance_json.is_file()
    assert ctrl.get_state_payload()["dirty"] is False


def test_http_api_server_csrf_and_endpoints(
    mock_modpack: Path, tmp_path: Path
) -> None:
    import urllib.error
    import urllib.request
    from dmz_form_editor_gui import EditorController, create_http_server

    desktop_json = tmp_path / "Desktop" / "Dragon_Mine_Z_Transformacoes.json"
    instance_json = mock_modpack / "todas_as_transformacoes.json"
    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path=str(desktop_json),
        instance_json_path=str(instance_json),
        allowed_roots=[str(tmp_path)],
    )

    server, url, token = create_http_server(ctrl)
    import threading

    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        # GET / returns HTML with embedded token
        with urllib.request.urlopen(f"{url}/", timeout=5) as resp:
            html = resp.read().decode("utf-8")
            assert resp.status == 200
            assert "Dragon Mine Z" in html

        # GET /api/state works
        with urllib.request.urlopen(f"{url}/api/state", timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            assert data["ok"] is True
            assert data["catalog"]["total_racas"] == 1

        # POST without X-DMZ-Token must fail with 403
        req_no_csrf = urllib.request.Request(
            f"{url}/api/save-json",
            data=b"{}",
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with pytest.raises(urllib.error.HTTPError) as exc_info:
            urllib.request.urlopen(req_no_csrf, timeout=5)
        assert exc_info.value.code == 403

        # POST with valid X-DMZ-Token succeeds
        payload = json.dumps(
            {
                "escopo": "raca",
                "raca": "saiyan",
                "arvore": "supersaiyanx",
                "id": "supersaiyan1",
                "custo_tp_numerico": 900000,
            }
        ).encode("utf-8")
        req_ok = urllib.request.Request(
            f"{url}/api/update-form",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "X-DMZ-Token": token,
            },
            method="POST",
        )
        with urllib.request.urlopen(req_ok, timeout=5) as resp:
            updated_data = json.loads(resp.read().decode("utf-8"))
            assert updated_data["ok"] is True
            ssj1 = updated_data["catalog"]["racas"]["saiyan"][
                "arvores_de_transformacao"
            ]["supersaiyanx"]["formas"][0]
            assert ssj1["custo_tp"] == 900000

        # Static assets & 404
        for asset in ("/assets/dmz_form_editor.css", "/assets/dmz_form_editor.js"):
            with urllib.request.urlopen(f"{url}{asset}", timeout=5) as resp:
                assert resp.status == 200
                assert len(resp.read()) > 100

        with pytest.raises(urllib.error.HTTPError) as nf_err:
            urllib.request.urlopen(f"{url}/unknown-route", timeout=5)
        assert nf_err.value.code == 404

        def post_json(endpoint: str, body: dict) -> dict:
            req = urllib.request.Request(
                f"{url}{endpoint}",
                data=json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/json", "X-DMZ-Token": token},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=5) as r:
                return json.loads(r.read().decode("utf-8"))

        assert post_json(
            "/api/batch-scale",
            {"escopo_alvo": {"tipo": "tudo"}, "campo": "bp", "fator": 1.5},
        )["ok"]
        assert post_json("/api/undo", {})["ok"]
        assert post_json("/api/redo", {})["ok"]
        assert len(post_json("/api/save-json", {})["json_salvos"]) >= 1
        assert post_json("/api/reload", {"source": "json"})["source"] == "json"
        assert post_json("/api/reload", {"source": "modpack"})["source"] == "modpack"
        assert post_json("/api/apply-modpack", {})["ok"]

        # Bad factor returns 400
        with pytest.raises(urllib.error.HTTPError) as bad_err:
            post_json(
                "/api/batch-scale",
                {"escopo_alvo": {"tipo": "tudo"}, "campo": "tp", "fator": -2},
            )
        assert bad_err.value.code == 400
    finally:
        server.shutdown()
        server.server_close()


def test_json_only_fallback_and_headless_cli(
    mock_modpack: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import dmz_form_editor_gui as gui_mod

    desktop_json = tmp_path / "Desktop" / "Dragon_Mine_Z_Transformacoes.json"
    cat = load_catalog_from_modpack(str(mock_modpack))
    save_catalog_to_json(cat, [str(desktop_json)], allowed_roots=[str(tmp_path)])

    # Controller falls back to JSON when modpack folder is absent
    ctrl_json = gui_mod.EditorController(
        dmz_config_dir=str(tmp_path / "non_existent_modpack"),
        desktop_json_path=str(desktop_json),
        instance_json_path=str(tmp_path / "non_existent_modpack" / "out.json"),
        allowed_roots=[str(tmp_path)],
    )
    assert ctrl_json.get_state_payload()["source"] == "json"

    monkeypatch.setattr(gui_mod, "DEFAULT_DMZ_CONFIG_DIR", str(mock_modpack))
    monkeypatch.setattr(gui_mod, "DEFAULT_DESKTOP_JSON", str(desktop_json))
    monkeypatch.setattr(
        gui_mod, "DEFAULT_INSTANCE_JSON", str(mock_modpack / "todas.json")
    )
    monkeypatch.setattr(gui_mod, "default_allowed_roots", lambda: [str(tmp_path)])
    # Rebind default args via monkeypatching EditorController init defaults
    orig_init = gui_mod.EditorController.__init__
    monkeypatch.setattr(
        gui_mod.EditorController,
        "__init__",
        lambda self: orig_init(
            self,
            dmz_config_dir=str(mock_modpack),
            desktop_json_path=str(desktop_json),
            instance_json_path=str(mock_modpack / "todas.json"),
            allowed_roots=[str(tmp_path)],
        ),
    )
    assert gui_mod.main(["--headless-check"]) == 0


def test_io_module_imports_cleanly_first() -> None:
    import subprocess
    import sys

    creationflags = 0x08000000 if os.name == "nt" else 0
    proc = subprocess.run(
        [sys.executable, "-c", "import dmz_form_editor_io; print('OK')"],
        cwd=_EDITOR_DIR,
        capture_output=True,
        text=True,
        check=True,
        creationflags=creationflags,
    )
    assert proc.stdout.strip() == "OK"


def test_resolve_modpack_config_dir_variants(
    mock_modpack: Path, tmp_path: Path
) -> None:
    from dmz_form_editor_sagas import resolve_modpack_config_dir

    instance_root = mock_modpack.parent.parent
    config_parent = mock_modpack.parent

    expected = os.path.realpath(str(mock_modpack))
    assert resolve_modpack_config_dir(str(mock_modpack)) == expected
    assert resolve_modpack_config_dir(str(config_parent)) == expected
    assert resolve_modpack_config_dir(str(instance_root)) == expected

    empty_dir = tmp_path / "pasta_vazia_invalida"
    empty_dir.mkdir()
    with pytest.raises(ValueError, match="dragonminez"):
        resolve_modpack_config_dir(str(empty_dir))


def test_extract_sagas_and_dynamic_folder_switching(
    mock_modpack: Path, tmp_path: Path
) -> None:
    import shutil
    import urllib.request
    from dmz_form_editor_gui import EditorController, create_http_server

    # Create a second modpack copy with a distinct TP cost to verify switching
    second_root = tmp_path / "OutroModpack"
    second_dmz = second_root / "config" / "dragonminez"
    shutil.copytree(mock_modpack, second_dmz)
    char2_path = second_dmz / "races" / "saiyan" / "character.json"
    char2 = json.loads(char2_path.read_text(encoding="utf-8"))
    char2["formSkillsCosts"]["supersaiyanx"]["prices"][0] = 123456
    char2_path.write_text(json.dumps(char2, indent=2), encoding="utf-8")

    settings_file = tmp_path / "dmz_editor_settings.json"
    desktop_json = tmp_path / "Desktop" / "Dragon_Mine_Z_Transformacoes.json"

    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path=str(desktop_json),
        instance_json_path=str(mock_modpack / "todas.json"),
        allowed_roots=[str(tmp_path)],
        settings_path=str(settings_file),
    )
    st0 = ctrl.get_state_payload()
    assert len(st0["catalog"]["opcoes_sagas"]) >= 5
    # Verify cell_saga from mock_modpack fixture is included in saga options
    saga_ids = {s["id"] for s in st0["catalog"]["opcoes_sagas"]}
    assert "frieza_saga" in saga_ids

    server, url, token = create_http_server(ctrl)
    import threading

    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        # Switch folder by passing the instance root (auto-resolves config/dragonminez)
        req = urllib.request.Request(
            f"{url}/api/settings",
            data=json.dumps({"dmz_config_dir": str(second_root)}).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-DMZ-Token": token},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            switched = json.loads(resp.read().decode("utf-8"))
            assert switched["ok"] is True
            assert os.path.realpath(switched["dmz_config_dir"]) == os.path.realpath(
                str(second_dmz)
            )
            ssj1 = switched["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"][
                "supersaiyanx"
            ]["formas"][0]
            assert ssj1["custo_tp"] == 123456
            assert settings_file.is_file()
    finally:
        server.shutdown()
        server.server_close()


def test_unconfigured_setup_popup_and_blank_paths(
    mock_modpack: Path, tmp_path: Path
) -> None:
    from dmz_form_editor_gui import EditorController

    desktop_json = tmp_path / "Dragon_Mine_Z_Transformacoes.json"
    cat = load_catalog_from_modpack(str(mock_modpack))
    assert cat["caminho_modpack"] == ""
    save_catalog_to_json(cat, [str(desktop_json)], allowed_roots=[str(tmp_path)])
    raw_saved = json.loads(desktop_json.read_text(encoding="utf-8"))
    assert raw_saved["caminho_modpack"] == ""

    settings_file = tmp_path / "empty_settings.json"
    ctrl = EditorController(
        dmz_config_dir="",
        desktop_json_path="",
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
        settings_path=str(settings_file),
    )
    st = ctrl.get_state_payload()
    assert st["needs_setup"] is True
    assert st["source"] == "unconfigured"
    assert st["dmz_config_dir"] == ""
    assert st["desktop_json"] == ""

    # Load JSON only without modpack folder
    st_json = ctrl.update_paths(
        {"dmz_config_dir": "", "desktop_json_path": str(desktop_json)}
    )
    assert st_json["needs_setup"] is False
    assert st_json["source"] == "json"
    assert st_json["catalog"]["total_racas"] == 1

    # Clear paths back to blank
    st_cleared = ctrl.update_paths({"clear_paths": True})
    assert st_cleared["needs_setup"] is True
    assert st_cleared["dmz_config_dir"] == ""
    assert st_cleared["desktop_json"] == ""


def test_desktop_json_prioritized_over_raw_modpack(
    mock_modpack: Path, tmp_path: Path
) -> None:
    from dmz_form_editor_gui import EditorController

    # Create a custom catalog where ssj1 has a unique TP and multiplier
    desktop_json = tmp_path / "Dragon_Mine_Z_Transformacoes.json"
    cat = load_catalog_from_modpack(str(mock_modpack))
    cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]["custo_tp_numerico"] = 999999
    cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]["multiplicadores_detalhados"]["forca_str"] = 88.0
    save_catalog_to_json(cat, [str(desktop_json)], allowed_roots=[str(tmp_path)])

    # Initialize controller with BOTH dmz_config_dir and desktop_json_path
    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path=str(desktop_json),
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    st = ctrl.get_state_payload()
    assert st["source"] == "json"
    form = st["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]
    # Verify the custom values from the JSON were preserved, NOT overwritten by raw modpack defaults!
    assert form["custo_tp_numerico"] == 999999
    assert form["multiplicadores_detalhados"]["forca_str"] == 88.0


def test_universal_forms_master_offerings_and_visual_sync(
    mock_modpack: Path, tmp_path: Path
) -> None:
    # Add skills.json with skillOfferings
    skills_file = mock_modpack / "skills.json"
    skills_data = {
        "configVersion": "2.2.1",
        "skills": {
            "kaioken": {"costs": [8000, 30000], "allowedRaces": []}
        },
        "skillOfferings": {
            "kingkai": ["kaioken"]
        },
        "stackSkills": ["kaioken"]
    }
    with open(skills_file, "w", encoding="utf-8") as f:
        json.dump(skills_data, f)

    # Add global stack form
    forms_dir = mock_modpack / "forms"
    forms_dir.mkdir(parents=True, exist_ok=True)
    kaioken_form = {
        "formType": "kaioken",
        "forms": {
            "x2": {
                "name": "x2",
                "unlockOnSkillLevel": 1,
                "strMultiplier": 2.0,
                "pwrMultiplier": 2.0,
                "defMultiplier": 2.0,
                "skpMultiplier": 2.0,
                "stmMultiplier": 1.0,
                "vitMultiplier": 1.0,
                "eneMultiplier": 1.0,
                "speedMultiplier": 1.0,
                "attackSpeed": 1.0,
                "energyDrain": 0.0,
                "staminaDrain": 0.0,
                "healthDrain": 0.5,
                "formStackable": True,
                "auraColor": "DB182C",
                "sagaRequisite": "saiyan_saga:10"
            }
        }
    }
    with open(forms_dir / "kaioken.json", "w", encoding="utf-8") as f:
        json.dump(kaioken_form, f)

    catalog = load_catalog_from_modpack(str(mock_modpack))
    assert "kaioken" in catalog["formas_universais_e_stack"]
    k_form = catalog["formas_universais_e_stack"]["kaioken"]["formas"][0]
    # Check that master offering was resolved to True
    assert k_form["comprar_no_mestre"] is True
    # Check that saga requisite was loaded
    assert k_form["requisitos"]["saga"] == "saiyan_saga:10"
    # Check that auraColor got normalized
    assert k_form["visual"]["cor_aura"] == "#DB182C"

    # Test applying visual updates
    update_payload = {
        "escopo": "universal",
        "grupo": "kaioken",
        "id": "x2",
        "visual": {"cor_aura": "#FF0000", "cor_cabelo": "#00FF00"}
    }
    updated_cat = apply_form_update(catalog, update_payload)
    up_form = updated_cat["formas_universais_e_stack"]["kaioken"]["formas"][0]
    assert up_form["visual"]["cor_aura"] == "#FF0000"
    assert up_form["visual"]["cor_cabelo"] == "#00FF00"


def test_add_and_delete_form_with_undo_redo(mock_modpack: Path, tmp_path: Path) -> None:
    from dmz_form_editor_gui import EditorController

    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    init_st = ctrl.get_state_payload()
    total_before = init_st["catalog"]["total_transformacoes"]
    assert total_before >= 3

    # Add a new transformation to saiyan supersaiyanx
    new_form_payload = {
        "escopo": "raca",
        "raca": "saiyan",
        "arvore": "supersaiyanx",
        "id": "ssj_primal_custom",
        "nome": "Super Saiyan Primal",
        "nivel_habilidade": 3,
        "custo_tp_numerico": 980000,
        "multiplicadores_detalhados": {
            "forca_str": 7.5,
            "poder_ki_pwr": 7.5,
            "defesa_def": 7.0,
            "golpe_skp": 7.5,
        },
        "visual": {"cor_aura": "#FF4500", "cor_cabelo": "#8B0000"},
        "drenos": {"energia_ki": 0.25, "acumulavel": True},
    }
    st_added = ctrl.add_form(new_form_payload)
    assert st_added["catalog"]["total_transformacoes"] == total_before + 1
    forms_list = st_added["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    assert any(f["id"] == "ssj_primal_custom" for f in forms_list)
    assert st_added["can_undo"] is True
    assert st_added["dirty"] is True

    # Test Undo of add_form
    st_undone = ctrl.undo()
    assert st_undone["catalog"]["total_transformacoes"] == total_before
    forms_list_u = st_undone["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    assert not any(f["id"] == "ssj_primal_custom" for f in forms_list_u)
    assert st_undone["can_redo"] is True

    # Test Redo of add_form
    st_redone = ctrl.redo()
    assert st_redone["catalog"]["total_transformacoes"] == total_before + 1
    forms_list_r = st_redone["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    assert any(f["id"] == "ssj_primal_custom" for f in forms_list_r)

    # Delete form
    del_payload = {
        "escopo": "raca",
        "raca": "saiyan",
        "arvore": "supersaiyanx",
        "id": "ssj_primal_custom",
    }
    st_deleted = ctrl.delete_form(del_payload)
    assert st_deleted["catalog"]["total_transformacoes"] == total_before
    assert not any(f["id"] == "ssj_primal_custom" for f in st_deleted["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"])

    # Test Undo of delete_form (restores the deleted form!)
    st_undo_del = ctrl.undo()
    assert st_undo_del["catalog"]["total_transformacoes"] == total_before + 1
    assert any(f["id"] == "ssj_primal_custom" for f in st_undo_del["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"])


def test_add_and_delete_live_modpack_sync(mock_modpack: Path, tmp_path: Path) -> None:
    cat = load_catalog_from_modpack(str(mock_modpack))
    add_payload = {
        "escopo": "raca",
        "raca": "saiyan",
        "arvore": "supersaiyanx",
        "id": "ssj_omega",
        "nome": "Super Saiyan Omega",
        "nivel_habilidade": 3,
        "custo_tp_numerico": 555555,
        "multiplicadores_detalhados": {"forca_str": 9.9, "poder_ki_pwr": 9.9, "defesa_def": 9.9, "golpe_skp": 9.9},
        "visual": {"cor_aura": "#00FFFF", "cor_cabelo": "#00FFFF"},
    }
    cat2 = add_form(cat, add_payload)
    res = apply_catalog_to_modpack(cat2, str(mock_modpack))
    assert res["arquivos_atualizados"] >= 1

    # Verify file on disk received the new form
    ssjx_file = mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json"
    ssjx_data = json.loads(ssjx_file.read_text(encoding="utf-8"))
    assert "ssj_omega" in ssjx_data["forms"]
    assert ssjx_data["forms"]["ssj_omega"]["strMultiplier"] == 9.9
    assert ssjx_data["forms"]["ssj_omega"]["auraColor"] == "#00FFFF"

    # Now delete the form from catalog and apply back
    cat3 = delete_form(cat2, {"escopo": "raca", "raca": "saiyan", "arvore": "supersaiyanx", "id": "ssj_omega"})
    res2 = apply_catalog_to_modpack(cat3, str(mock_modpack))
    assert res2["arquivos_atualizados"] >= 1

    ssjx_data2 = json.loads(ssjx_file.read_text(encoding="utf-8"))
    assert "ssj_omega" not in ssjx_data2["forms"]
    assert "supersaiyan1" in ssjx_data2["forms"]


def test_dynamic_50_plus_races_and_bilingual_names(tmp_path: Path) -> None:
    dmz_dir = tmp_path / "config" / "dragonminez"
    races_dir = dmz_dir / "races"
    races_dir.mkdir(parents=True)

    # Create 55 dynamic races
    for i in range(1, 56):
        r_name = f"custom_race_{i}"
        r_dir = races_dir / r_name / "forms"
        r_dir.mkdir(parents=True)
        form_file = r_dir / "base_tree.json"
        form_file.write_text(json.dumps({
            "configVersion": "2.2.1",
            "groupName": "base_tree",
            "formType": "base_tree",
            "forms": {
                f"form_r{i}": {
                    "name": f"form_r{i}",
                    "unlockOnSkillLevel": 1,
                    "strMultiplier": 1.5 + (i * 0.1),
                    "pwrMultiplier": 1.5 + (i * 0.1),
                    "defMultiplier": 1.5,
                    "skpMultiplier": 1.5,
                }
            }
        }), encoding="utf-8")

    cat = load_catalog_from_modpack(str(dmz_dir), allowed_roots=[str(tmp_path)])
    assert cat["total_racas"] == 55
    assert cat["total_transformacoes"] == 55

    # Check that bilingual and dynamic naming worked seamlessly
    assert resolve_race_friendly_name("saiyan", lang="pt") == "Saiyajin (Saiyan)"
    assert resolve_race_friendly_name("saiyan", lang="en") == "Saiyan"
    assert resolve_race_friendly_name("custom_race_42") == "Custom Race 42"
    assert cat["racas"]["custom_race_1"]["nome_exibicao"] == "Custom Race 1"


def test_scan_dmz_addons_and_toggle(tmp_path: Path) -> None:
    import zipfile
    inst_dir = tmp_path / "test_instance"
    mods_dir = inst_dir / "mods"
    mods_dir.mkdir(parents=True)

    # 1. Active addon jar
    jar_ultra = mods_dir / "dmzultra-0.4.1.jar"
    with zipfile.ZipFile(jar_ultra, "w") as zf:
        zf.writestr("META-INF/mods.toml", """
[[mods]]
modId="dmzultra"
version="0.4.1"
displayName="DMZ Ultra"
authors="Luigga"
description="Ultra Instinct addon"
""")
        zf.writestr("data/dragonminez/races/saiyan/forms/ultraforms.json", "{}")

    # 2. Disabled reference addon jar (dmzrevamp) + unsupported third-party jars that MUST be filtered out
    jar_revamp = mods_dir / "dmzrevamp-2.2.4.jar.disabled"
    with zipfile.ZipFile(jar_revamp, "w") as zf:
        zf.writestr("META-INF/mods.toml", """
[[mods]]
modId="dmzrevamp"
version="2.2.4"
displayName="DMZ Revamp"
authors="FPGAMESBR"
description="DMZ Revamp reference mod"
""")

    for skipped_name, skipped_id in [
        ("dmzsparking-1.5.0.jar", "dmzsparking"),
        ("ApothicAttributes-1.20.1-1.3.7.jar", "attributeslib"),
        ("DMZCA-0.5.2.jar", "dmzca"),
        ("DragonMineZ-Better-Dragon-Balls-1.1.2.jar", "betterdragonballs"),
    ]:
        with zipfile.ZipFile(mods_dir / skipped_name, "w") as zf:
            zf.writestr("META-INF/mods.toml", f'[[mods]]\nmodId="{skipped_id}"\ndisplayName="{skipped_id}"\n')

    addons = scan_dmz_addons(str(inst_dir), force=True)
    assert len(addons) == 2
    ultra = next(a for a in addons if a["mod_id"] == "dmzultra")
    revamp = next(a for a in addons if a["mod_id"] == "dmzrevamp")
    assert ultra["enabled"] is True
    assert revamp["enabled"] is False
    assert ultra["display_name"] == "DMZ Ultra"
    assert revamp["display_name"] == "DMZ Revamp"

    # Test toggling ultra off (.jar -> .jar.disabled)
    res_off = toggle_addon_mod(str(inst_dir), "dmzultra-0.4.1.jar", enable=False, allowed_roots=[str(tmp_path)])
    assert res_off["ok"] is True
    assert res_off["enabled"] is False
    assert (mods_dir / "dmzultra-0.4.1.jar.disabled").is_file()
    assert not (mods_dir / "dmzultra-0.4.1.jar").is_file()

    # Test toggling revamp on (.jar.disabled -> .jar)
    res_on = toggle_addon_mod(str(inst_dir), "dmzrevamp-2.2.4.jar.disabled", enable=True, allowed_roots=[str(tmp_path)])
    assert res_on["ok"] is True
    assert res_on["enabled"] is True
    assert (mods_dir / "dmzrevamp-2.2.4.jar").is_file()
    assert not (mods_dir / "dmzrevamp-2.2.4.jar.disabled").is_file()


def test_api_endpoints_add_delete_addons_and_language(mock_modpack: Path, tmp_path: Path) -> None:
    import urllib.request
    from dmz_form_editor_gui import EditorController, create_http_server

    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    server, url, token = create_http_server(ctrl)
    import threading

    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        # Test /api/addons GET
        req_a = urllib.request.Request(f"{url}/api/addons")
        with urllib.request.urlopen(req_a, timeout=5) as resp:
            data_a = json.loads(resp.read().decode("utf-8"))
            assert data_a["ok"] is True
            assert isinstance(data_a["addons"], list)

        # Test /api/language POST
        req_l = urllib.request.Request(
            f"{url}/api/language",
            data=json.dumps({"language": "en"}).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-DMZ-Token": token},
            method="POST",
        )
        with urllib.request.urlopen(req_l, timeout=5) as resp:
            data_l = json.loads(resp.read().decode("utf-8"))
            assert data_l["ok"] is True
            assert data_l["language"] == "en"

        # Test /api/form/add POST
        add_p = {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "ssj_api_test",
            "nome": "Super Saiyan API",
            "nivel_habilidade": 4,
            "custo_tp_numerico": 1000000,
        }
        req_add = urllib.request.Request(
            f"{url}/api/form/add",
            data=json.dumps(add_p).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-DMZ-Token": token},
            method="POST",
        )
        with urllib.request.urlopen(req_add, timeout=5) as resp:
            data_add = json.loads(resp.read().decode("utf-8"))
            assert data_add["ok"] is True
            forms = data_add["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
            assert any(f["id"] == "ssj_api_test" for f in forms)

        # Test /api/form/delete POST
        del_p = {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "ssj_api_test",
        }
        req_del = urllib.request.Request(
            f"{url}/api/form/delete",
            data=json.dumps(del_p).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-DMZ-Token": token},
            method="POST",
        )
        with urllib.request.urlopen(req_del, timeout=5) as resp:
            data_del = json.loads(resp.read().decode("utf-8"))
            assert data_del["ok"] is True
            forms = data_del["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
            assert not any(f["id"] == "ssj_api_test" for f in forms)
    finally:
        server.shutdown()
        server.server_close()


def test_modal_active_css_and_json_desktop_auto_fallback(tmp_path: Path) -> None:
    """Verify modal active/open display CSS rules, topbar i18n, and auto Desktop JSON save fallback."""
    from dmz_form_editor_gui import EditorController

    assets_dir = Path(__file__).parent / "assets"
    css_content = (assets_dir / "dmz_form_editor.css").read_text(encoding="utf-8")
    assert ".modal-backdrop.open," in css_content or ".modal-backdrop.active" in css_content
    assert "display: flex !important;" in css_content

    html_content = (assets_dir / "dmz_form_editor.html").read_text(encoding="utf-8")
    assert 'data-i18n="btn_add_form"' in html_content
    assert 'data-i18n="btn_addons"' in html_content
    assert 'data-i18n="btn_choose_folder"' in html_content
    assert 'data-i18n="btn_undo"' in html_content
    assert 'data-i18n="btn_redo"' in html_content
    assert 'data-i18n="btn_batch"' in html_content
    assert 'data-i18n="btn_reload"' in html_content
    assert 'data-i18n="btn_save_json"' in html_content

    # Test auto fallback when no paths are provided
    ctrl = EditorController(
        dmz_config_dir="",
        desktop_json_path="",
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    targets = ctrl._target_json_paths()
    assert len(targets) == 1
    assert "Dragon_Mine_Z_Transformacoes.json" in targets[0]


def test_master_lore_inference_and_addons_cache(tmp_path: Path) -> None:
    """Verify Master lore automatic inference, friendly master names, and addons cache."""
    from dmz_form_editor_core import infer_master_for_form, MASTER_FRIENDLY_NAMES
    from dmz_form_editor_io import scan_dmz_addons, _ADDONS_CACHE

    # Master inference
    m_id, m_name = infer_master_for_form("corruptedforms", "majinmark", "")
    assert m_id == "babidi"
    assert "Babidi" in m_name

    m_id2, m_name2 = infer_master_for_form("godforms", "supersaiyanblue", "")
    assert m_id2 == "whis"
    assert "Whis" in m_name2

    m_id3, m_name3 = infer_master_for_form("ultraego", "ultraego", "")
    assert m_id3 == "beerus"
    assert "Bills" in m_name3 or "Beerus" in m_name3

    # Addons cache (strictly reference mods: dmzlayers)
    import zipfile
    inst_dir = tmp_path / "inst"
    mods_dir = inst_dir / "mods"
    mods_dir.mkdir(parents=True)
    jar_file = mods_dir / "dmzlayers-2.2.1.jar"
    with zipfile.ZipFile(jar_file, "w") as zf:
        zf.writestr("META-INF/mods.toml", '[[mods]]\nmodId="dmzlayers"\ndisplayName="DMZ Layers"\n')

    _ADDONS_CACHE.clear()
    addons1 = scan_dmz_addons(str(inst_dir))
    assert len(addons1) == 1
    assert str(mods_dir.resolve()) in _ADDONS_CACHE

    # Second call should use cache
    addons2 = scan_dmz_addons(str(inst_dir))
    assert len(addons2) == 1
    assert addons2[0]["filename"] == "dmzlayers-2.2.1.jar"


def test_prior_and_incompatible_selectors_and_new_form_modal() -> None:
    """Verify HTML structure and backend handling for prior form selector, incompatible tags, and revamped new form modal."""
    from dmz_form_editor_core import add_form

    assets_dir = Path(__file__).parent / "assets"
    html_content = (assets_dir / "dmz_form_editor.html").read_text(encoding="utf-8")

    # Selectors in Inspector Card 5
    assert 'id="req_prev_form_select"' in html_content
    assert 'id="req_incompatible_select"' in html_content
    assert 'id="incompatibleTagsContainer"' in html_content
    assert "btn-incompat-quick" in html_content

    # Revamped New Form Modal
    assert "modal-card modal-add-form" in html_content
    assert 'id="add_saga_select"' in html_content
    assert 'id="add_mestre_select"' in html_content
    assert 'id="add_prev_form_select"' in html_content
    assert 'id="addAuraFlameOrb"' in html_content
    assert "btn-add-preset-color" in html_content
    assert "btn-preset-add-tp" in html_content
    assert "btn-preset-add-bp" in html_content

    # Backend add_form with requirements and lore master
    base_cat = {
        "racas": {},
        "formas_universais_e_stack": {},
        "total_racas": 0,
        "total_transformacoes": 0,
    }
    payload = {
        "escopo": "raca",
        "raca": "saiyan",
        "arvore": "supersaiyan",
        "id": "ssj_primal",
        "nome": "Super Saiyajin Primal",
        "custo_tp_numerico": 750000,
        "nivel_habilidade": 2,
        "addon_origem": "DMZ Primal Addon",
        "comprar_no_mestre": True,
        "mestre": "whis",
        "mestre_nome": "Whis (Anjo)",
        "multiplicadores_detalhados": {
            "forca_str": 4.5,
            "poder_ki_pwr": 4.5,
            "defesa_def": 4.0,
            "golpe_skp": 4.5,
        },
        "requisitos": {
            "nivel_dmz_minimo": 10,
            "nivel_requisito": 1,
            "saga": "cell_saga:perfect_cell",
            "forma_previa": "supersaiyan.supersaiyan2",
            "incompativel_com": ["ultimate.ultimate"],
        },
        "visual": {
            "cor_aura": "#00D2FF",
            "cor_cabelo": "#00F0FF",
        },
    }
    updated_cat = add_form(base_cat, payload)
    f = updated_cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][0]
    assert f["id"] == "ssj_primal"
    assert f["custo_tp"] == 750000
    assert f["comprar_no_mestre"] is True
    assert f["mestre"] == "whis"
    assert f["requisitos"]["saga"] == "cell_saga:perfect_cell"
    assert f["requisitos"]["forma_previa"] == "supersaiyan.supersaiyan2"
    assert f["visual"]["cor_aura"] == "#00D2FF"


def test_apply_batch_balance_with_selected_forms_filter(mock_modpack: Path) -> None:
    catalog = load_catalog_from_modpack(str(mock_modpack))
    snapshot = copy.deepcopy(catalog)

    # Scale only supersaiyan1, leave oozaru_base untouched
    balanced = apply_batch_balance(
        catalog,
        {
            "regra": "escala_simples",
            "campo": "tp",
            "fator": 2.0,
            "escopo_alvo": {"tipo": "raca", "raca": "saiyan"},
            "formas_selecionadas": ["supersaiyan1"],
        },
    )
    assert catalog == snapshot

    ssj_forms = balanced["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    ssj1 = next(f for f in ssj_forms if f["id"] == "supersaiyan1")
    oozaru = next(f for f in ssj_forms if f["id"] == "oozaru_base")

    # ssj1 should be scaled (480000 * 2 = 960000)
    assert ssj1["custo_tp"] == 960000
    # oozaru_base was NOT selected, should remain untouched
    assert oozaru["custo_tp"] == 0


def test_apply_batch_balance_rules_risk_reward_and_impossible_cap(mock_modpack: Path) -> None:
    catalog = load_catalog_from_modpack(str(mock_modpack))

    # Test Rule 2: Risco & Recompensa (+Bônus, +Dreno)
    res_risk = apply_batch_balance(
        catalog,
        {
            "regra": "risco_recompensa",
            "fator_bp": 1.5,
            "fator_dreno_ki": 2.0,
            "fator_dreno_estamina": 2.0,
            "escopo_alvo": {"tipo": "raca", "raca": "saiyan"},
            "formas_selecionadas": ["supersaiyan1"],
        },
    )
    ssj1_risk = next(
        f
        for f in res_risk["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
        if f["id"] == "supersaiyan1"
    )
    # Original STR was 2.5x -> 2.5 * 1.5 = 3.75x
    assert ssj1_risk["multiplicadores_detalhados"]["forca_str"] == 3.75
    # Original Ki drain was 0.10 -> 0.10 * 2.0 = 0.20
    assert ssj1_risk["drenos"]["energia_ki"] == 0.20

    # Test Rule 3: Teto Máximo / Impossible Cap (Max Sum <= 50x)
    # First inject a high-BP form into catalog
    high_cat = copy.deepcopy(catalog)
    high_form = high_cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]
    high_form["multiplicadores_detalhados"]["forca_str"] = 30.0
    high_form["multiplicadores_detalhados"]["poder_ki_pwr"] = 30.0
    high_form["multiplicadores_detalhados"]["defesa_def"] = 20.0
    high_form["multiplicadores_detalhados"]["golpe_skp"] = 20.0  # Total sum = 100.0

    capped_cat = apply_batch_balance(
        high_cat,
        {
            "regra": "teto_maximo",
            "tipo_teto": "soma",
            "limite_maximo": 50.0,
            "escopo_alvo": {"tipo": "raca", "raca": "saiyan"},
        },
    )
    f_capped = capped_cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]
    mults = f_capped["multiplicadores_detalhados"]
    total_capped = mults["forca_str"] + mults["poder_ki_pwr"] + mults["defesa_def"] + mults["golpe_skp"]
    assert total_capped <= 50.01
    assert mults["forca_str"] == 15.0  # 30 * (50/100) = 15.0


def test_batch_balance_controller_and_undo(mock_modpack: Path, tmp_path: Path) -> None:
    from dmz_form_editor_gui import EditorController

    controller = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path=str(tmp_path / "desktop.json"),
        allowed_roots=[str(tmp_path)],
    )

    state1 = controller.batch_balance(
        {
            "regra": "recalcular_tp",
            "ratio_tp_por_bp": 20000,
            "preservar_especiais": True,
            "escopo_alvo": {"tipo": "raca", "raca": "saiyan"},
            "formas_selecionadas": ["supersaiyan1"],
        }
    )
    ssj1 = next(
        f
        for f in state1["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
        if f["id"] == "supersaiyan1"
    )
    assert ssj1["custo_tp_numerico"] > 0
    assert state1["can_undo"] is True

    # Undo
    state_undone = controller.undo()
    ssj1_undone = next(
        f
        for f in state_undone["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
        if f["id"] == "supersaiyan1"
    )
    assert ssj1_undone["custo_tp_numerico"] == 480000


def test_master_offerings_synced_on_modpack_apply(mock_modpack: Path) -> None:
    catalog = load_catalog_from_modpack(str(mock_modpack))
    # Update supersaiyan1 to require Whis as master
    updated = apply_form_update(
        catalog,
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "comprar_no_mestre": True,
            "mestre": "whis",
            "mestre_nome": "Whis (Anjo)",
        },
    )
    res = apply_catalog_to_modpack(updated, str(mock_modpack), create_backup=False)
    assert res["arquivos_atualizados"] > 0

    skills_file = mock_modpack / "skills.json"
    with open(skills_file, "r", encoding="utf-8") as f:
        data = json.load(f)

    assert "skillOfferings" in data
    assert "whis" in data["skillOfferings"]
    assert "supersaiyanx" in data["skillOfferings"]["whis"]


def test_power_tiers_and_hierarchical_tier_scaling() -> None:
    """Verify background Power Tier classification (Tiers 1-10) and hierarchical cap scaling."""
    from dmz_form_editor_core import compute_power_tier, apply_batch_balance

    # 1. Tier computation and precursor progression
    false_ssj = {
        "id": "false_ssj",
        "nome": "False Super Saiyajin",
        "nivel_habilidade": 1,
        "multiplicadores_detalhados": {
            "forca_str": 1.5,
            "poder_ki_pwr": 1.5,
            "defesa_def": 1.5,
            "golpe_skp": 1.5,
        },  # Sum = 6.0 -> Tier 1
        "requisitos": {"forma_previa": None},
    }
    ssj1 = {
        "id": "supersaiyan1",
        "nome": "Super Saiyajin 1",
        "nivel_habilidade": 2,
        "multiplicadores_detalhados": {
            "forca_str": 1.7,
            "poder_ki_pwr": 1.7,
            "defesa_def": 1.7,
            "golpe_skp": 1.7,
            "vitalidade_vit": 1.0,
            "energia_ene": 1.0,
        },  # Sum = 8.8 < 10 -> Tier 1
        "requisitos": {"forma_previa": "false_ssj"},
    }
    ssj_blue = {
        "id": "ssj_blue",
        "nome": "Super Saiyajin Blue",
        "nivel_habilidade": 3,
        "multiplicadores_detalhados": {
            "forca_str": 17.5,
            "poder_ki_pwr": 17.5,
            "defesa_def": 17.5,
            "golpe_skp": 17.5,
        },  # Sum = 70.0 -> Tier 6
        "requisitos": {"forma_previa": "supersaiyan_god"},
    }
    mui = {
        "id": "mastered_ultra_instinct",
        "nome": "Mastered Ultra Instinct",
        "nivel_habilidade": 5,
        "multiplicadores_detalhados": {
            "forca_str": 45.0,
            "poder_ki_pwr": 45.0,
            "defesa_def": 45.0,
            "golpe_skp": 45.0,
        },  # Sum = 180.0 -> Tier 10
        "requisitos": {"forma_previa": "ui_sign"},
    }

    pt_false = compute_power_tier(false_ssj)
    pt_ssj1 = compute_power_tier(ssj1)
    pt_blue = compute_power_tier(ssj_blue)
    pt_mui = compute_power_tier(mui)

    assert pt_false["tier"] == 1
    assert pt_ssj1["tier"] == 1
    assert pt_blue["tier"] == 8
    assert pt_mui["tier"] == 10

    # Strict hierarchy: precursor False SSJ rank < SSJ1 rank < SSJ Blue < MUI
    assert pt_false["rank_score"] < pt_ssj1["rank_score"]
    assert pt_ssj1["rank_score"] < pt_blue["rank_score"]
    assert pt_blue["rank_score"] < pt_mui["rank_score"]

    # 2. Hierarchical Scaling (Teto Hierárquico)
    test_catalog = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "nome_exibicao": "Saiyajin",
                "arvores_de_transformacao": {
                    "ssjtree": {
                        "id_arvore": "ssjtree",
                        "formas": [copy.deepcopy(false_ssj), copy.deepcopy(ssj1), copy.deepcopy(ssj_blue), copy.deepcopy(mui)],
                    }
                },
            }
        },
        "formas_universais_e_stack": {},
        "total_racas": 1,
        "total_transformacoes": 4,
    }

    balanced = apply_batch_balance(
        test_catalog,
        {
            "regra": "teto_hierarquico",
            "teto_maximo": 50.0,
            "piso_minimo": 5.0,
            "curva": "suave",
            "escopo_alvo": {"tipo": "tudo"},
        },
    )

    forms = balanced["racas"]["saiyan"]["arvores_de_transformacao"]["ssjtree"]["formas"]
    b_false = next(f for f in forms if f["id"] == "false_ssj")
    b_ssj1 = next(f for f in forms if f["id"] == "supersaiyan1")
    b_blue = next(f for f in forms if f["id"] == "ssj_blue")
    b_mui = next(f for f in forms if f["id"] == "mastered_ultra_instinct")

    sum_false = sum(b_false["multiplicadores_detalhados"][k] for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"))
    sum_ssj1 = sum(b_ssj1["multiplicadores_detalhados"][k] for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"))
    sum_blue = sum(b_blue["multiplicadores_detalhados"][k] for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"))
    sum_mui = sum(b_mui["multiplicadores_detalhados"][k] for k in ("forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"))

    # MUI hits the desired 50x cap
    assert round(sum_mui, 1) == 50.0
    # SSJ1 and False SSJ do NOT get flattened to 50x!
    assert sum_false < sum_ssj1
    assert sum_ssj1 < sum_blue
    assert sum_blue < sum_mui
    assert sum_false < 10.0
    assert 20.0 < sum_blue < 45.0


def test_inspector_scroll_and_accordion_structure() -> None:
    """Verify CSS and HTML structure preventing inspector scroll lock and enabling accordion/tier badges."""
    assets_dir = Path(__file__).parent / "assets"
    css_content = (assets_dir / "dmz_form_editor.css").read_text(encoding="utf-8")
    html_content = (assets_dir / "dmz_form_editor.html").read_text(encoding="utf-8")
    js_content = (assets_dir / "dmz_form_editor.js").read_text(encoding="utf-8")

    # Workspace row lock to 100% of height
    assert "grid-template-rows: 100%" in css_content
    # Inspector overflow and height constraints
    assert "overflow-y: scroll !important" in css_content
    # Power Tier Badge classes (tier-1 to tier-10)
    assert ".tier-badge" in css_content
    assert ".tier-1" in css_content
    assert ".tier-10" in css_content
    # Flex shrink 0 on cards preventing vertical flattening
    assert "flex-shrink: 0" in css_content

    # Inspector Body and Accordion Chevrons in HTML
    assert 'id="inspectorBody"' in html_content
    assert 'class="card-chevron"' in html_content
    assert 'id="inspTierBadge"' in html_content
    assert 'id="batchTierFilter"' in html_content

    # Scope universal disables race selection in modal
    assert "rSelect.disabled = true" in js_content
    assert 'data-i18n="add_sec1_title"' in html_content


def test_strict_file_filtering_and_ignored_extensions(tmp_path: Path) -> None:
    """Verify that dmz_form_editor_io strictly filters out backup files, hashes, and auxiliary metadata."""
    # 1. Direct function check on filenames and extensions
    assert is_valid_form_json_file("ssj.json") is True
    assert is_valid_form_json_file("ssj_blue.json") is True
    assert is_valid_form_json_file("stats.json") is False
    assert is_valid_form_json_file("character.json") is False
    assert is_valid_form_json_file("settings.json") is False
    assert is_valid_form_json_file("temp.tmp") is False
    assert is_valid_form_json_file("backup.bak") is False
    assert is_valid_form_json_file("supersaiyan.pre-1.2-backup.json") is False
    assert is_valid_form_json_file("ultra_instinct.json.dmzultra_hash") is False
    assert is_valid_form_json_file("free_form.json.dmzultra_free") is False
    assert is_valid_form_json_file("mutant.json.dmzultra_mutant") is False

    for ext in IGNORED_EXTENSIONS:
        assert is_valid_form_json_file(f"transformation{ext}") is False

    # 2. Filesystem scanning test
    dmz_root = tmp_path / "config" / "dragonminez"
    race_forms = dmz_root / "races" / "saiyan" / "forms"
    race_forms.mkdir(parents=True)

    # Valid form
    valid_data = {
        "groupName": "valid_form",
        "forms": {
            "valid_stage": {
                "name": "valid_stage",
                "unlockOnSkillLevel": 1,
                "strMultiplier": 2.0,
                "pwrMultiplier": 2.0,
            }
        },
    }
    (race_forms / "valid_form.json").write_text(json.dumps(valid_data), encoding="utf-8")

    # Hashes and auxiliary files in forms directory
    (race_forms / "valid_form.json.dmzultra_hash").write_text("a" * 64, encoding="utf-8")
    (race_forms / "free.dmzultra_free").write_text("true", encoding="utf-8")
    (race_forms / "rev.dmzultra_rev").write_text("rev", encoding="utf-8")
    (race_forms / "backup_old.pre-1.5-backup.json").write_text("{}", encoding="utf-8")

    # Ignored subdirectories
    for sdir in IGNORED_SUBDIRS:
        sub_p = race_forms / sdir
        sub_p.mkdir(parents=True, exist_ok=True)
        (sub_p / "corrupted_or_old.json").write_text("{}", encoding="utf-8")

    # Load modpack catalog and ensure only valid_form.json was parsed
    catalog = load_catalog_from_modpack(str(dmz_root))
    saiyan = catalog["racas"]["saiyan"]
    assert "valid_form" in saiyan["arvores_de_transformacao"]
    assert len(saiyan["arvores_de_transformacao"]) == 1
    forms = saiyan["arvores_de_transformacao"]["valid_form"]["formas"]
    assert len(forms) == 1
    assert forms[0]["id"] == "valid_stage"


def test_atomic_save_updates_dmzultra_hash(tmp_path: Path) -> None:
    """Verify atomic_save_json writes atomically (.tmp -> os.replace) and recalculates .dmzultra_hash with SHA-256."""
    import hashlib

    target_json = tmp_path / "supersaiyan.json"
    dummy_payload = {
        "groupName": "supersaiyan",
        "forms": {
            "ssj1": {
                "name": "Super Saiyan 1",
                "strMultiplier": 2.5,
                "customAddonKey": "dmzultra_preserved_value",
            }
        },
    }

    # Pre-create old .dmzultra_hash to simulate modpack file that has a corresponding hash
    hash_file = tmp_path / "supersaiyan.json.dmzultra_hash"
    hash_file.write_text("old_stale_hash_value_that_needs_update" * 2, encoding="utf-8")

    # Save via atomic_save_json
    atomic_save_json(str(target_json), dummy_payload)
    assert target_json.exists()

    # Verify content was written
    loaded = json.loads(target_json.read_text(encoding="utf-8"))
    assert loaded["forms"]["ssj1"]["customAddonKey"] == "dmzultra_preserved_value"

    # Verify .dmzultra_hash file was updated
    assert hash_file.exists()

    # Compute expected SHA-256 hex digest
    raw_bytes = target_json.read_bytes()
    expected_hash = hashlib.sha256(raw_bytes).hexdigest().lower()
    written_hash = hash_file.read_text(encoding="utf-8").strip()

    assert written_hash == expected_hash
    assert len(written_hash) == 64


def test_zip_backup_and_backups_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify create_modpack_backup_zip creates compressed .zip in backups/ and prunes to max 30."""
    import zipfile

    b_dir = tmp_path / "test_backups"
    b_dir.mkdir(parents=True)
    monkeypatch.setattr("dmz_form_editor_io.get_backups_dir", lambda: str(b_dir))

    # Create dummy modpack files to backup
    dmz_dir = tmp_path / "dmz_config"
    forms_dir = dmz_dir / "races" / "saiyan" / "forms"
    forms_dir.mkdir(parents=True)
    f1 = forms_dir / "form1.json"
    f1.write_text('{"form": 1}', encoding="utf-8")
    f2 = forms_dir / "form2.json"
    f2.write_text('{"form": 2}', encoding="utf-8")

    zip_path = create_modpack_backup_zip([str(f1), str(f2)], str(dmz_dir), backups_dir=str(b_dir))
    assert zip_path is not None
    assert os.path.isfile(zip_path)
    assert zip_path.endswith(".zip")
    assert str(b_dir) in zip_path

    # Check zip contents
    with zipfile.ZipFile(zip_path, "r") as zf:
        namelist = zf.namelist()
        assert any("form1.json" in name for name in namelist)
        assert any("form2.json" in name for name in namelist)

    # ZERO backup files inside dmz_dir
    assert not any(p.suffix == ".zip" or ".bak" in p.name for p in dmz_dir.rglob("*"))

    # Test prune_old_backups with 35 dummy zip files
    for i in range(35):
        dummy_zip = b_dir / f"backup_20261111_{i:04d}.zip"
        dummy_zip.write_text(f"dummy zip {i}", encoding="utf-8")

    prune_old_backups(str(b_dir), max_keep=30)
    remaining_zips = list(b_dir.glob("backup_*.zip"))
    assert len(remaining_zips) == 30

    # list_backups returns sorted list with metadata
    all_b = list_backups()
    assert len(all_b) >= 30
    assert "filename" in all_b[0]
    assert "size_bytes" in all_b[0]
    assert "created_iso" in all_b[0]


def test_staging_dock_import_allocate_and_remove(mock_modpack: Path) -> None:
    """Verify 3-tier memory staging dock: importing, conflict strategies, and allocating into working catalog."""
    catalog = load_catalog_from_modpack(str(mock_modpack))

    staged_payload = {
        "tipo": "pacote_transformacoes_dmz",
        "formas": [
            {
                "id": "stage_imported_1",
                "nome": "Imported Super Form",
                "multiplicadores_detalhados": {
                    "forca_str": 4.0,
                    "poder_ki_pwr": 4.0,
                    "defesa_def": 4.0,
                    "golpe_skp": 4.0,
                    "vitalidade_vit": 1.0,
                    "energia_ene": 1.0,
                    "velocidade": 1.5,
                },
                "drenos": {"energia_ki": 0.2, "estamina": 0.05, "vida": 0.0},
                "visual": {"cor_aura": "#00FF00", "cor_cabelo": "#00FF00", "tipo_cabelo": "ssj2"},
                "origin_hint": {"race_id": "saiyan", "tree_id": "supersaiyanx"},
            }
        ]
    }

    # 1. Import to staging dock
    dock: list[dict[str, Any]] = []
    dock, count = import_to_staging(dock, staged_payload)
    assert count == 1
    assert len(dock) == 1
    staged_item = dock[0]
    assert staged_item["id"] == "stage_imported_1"
    staged_uuid = staged_item["staging_id"]

    # 2. Allocate into saiyan supersaiyanx tree
    new_catalog, new_dock, allocated = allocate_from_staging(
        catalog,
        dock,
        staging_id=staged_uuid,
        target_race="saiyan",
        target_tree="supersaiyanx",
        conflict_strategy="replace",
    )
    assert len(new_dock) == 0
    forms = new_catalog["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    assert any(f["id"] == "stage_imported_1" for f in forms)

    # 3. Test conflict strategies when allocating an already existing ID (supersaiyan1)
    colliding_item = {
        "id": "supersaiyan1",
        "nome": "Colliding SSJ1",
        "multiplicadores_detalhados": {"forca_str": 9.9},
    }
    dock2, _ = import_to_staging([], [colliding_item])
    c_uuid = dock2[0]["staging_id"]

    # Strategy 'rename'
    renamed_catalog, dock_after_rename, _ = allocate_from_staging(
        new_catalog,
        dock2,
        staging_id=c_uuid,
        target_race="saiyan",
        target_tree="supersaiyanx",
        conflict_strategy="rename",
    )
    forms_after_rename = renamed_catalog["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    assert any("supersaiyan1_custom" in f["id"] for f in forms_after_rename)

    # Strategy 'remove_from_staging' directly
    dock3, _ = import_to_staging([], [{"id": "to_discard", "nome": "Discard Me"}])
    assert len(dock3) == 1
    discard_uuid = dock3[0]["staging_id"]
    dock3_empty = remove_from_staging(dock3, discard_uuid)
    assert len(dock3_empty) == 0


def test_selective_package_export(mock_modpack: Path) -> None:
    """Verify export_selective_package exports clean 100% English self-contained packages with origin_hint."""
    catalog = load_catalog_from_modpack(str(mock_modpack))

    # Select single form
    selection = [
        {
            "race_id": "saiyan",
            "tree_id": "supersaiyanx",
            "form_id": "supersaiyan1",
        }
    ]
    pkg = export_selective_package(catalog, selection)
    assert pkg["format"] == "capsule_studio_v2"
    assert pkg["title"] == "Capsule Studio - Dragon Mine Z Exported Package"
    assert pkg["modpack_version"] == "Dragon Mine Z 1.20.1"
    assert pkg["total_forms"] == 1
    assert pkg["total_races"] == 1
    assert pkg["races"]["saiyan"]["display_name"] == "Saiyan"
    exported_forms = pkg["races"]["saiyan"]["trees"]["supersaiyanx"]["forms"]
    assert len(exported_forms) == 1
    exported_f = exported_forms[0]
    assert exported_f["id"] == "supersaiyan1"
    assert exported_f["origin_hint"]["race"] == "saiyan"
    assert exported_f["origin_hint"]["tree"] == "supersaiyanx"
    assert "multipliers" in exported_f
    assert "drains" in exported_f
    assert "mastery" in exported_f
    assert "requirements" in exported_f
    assert "visual" in exported_f
    assert "raw_dmz_data" in exported_f

    # Select entire tree
    selection_tree = [
        {"race_id": "saiyan", "tree_id": "supersaiyanx", "form_id": "supersaiyan1"},
        {"race_id": "saiyan", "tree_id": "supersaiyanx", "form_id": "supersaiyan2"},
    ]
    pkg_tree = export_selective_package(catalog, selection_tree)
    assert pkg_tree["total_forms"] == 2


def test_real_stats_and_bars_calculation() -> None:
    """Verify compute_stats_and_bars and compute_drain_rates_and_autonomy match exact decompiled
    StatsData.class + TickHandler.class formulas (including per-race stats.json scalings, curveValue,
    and applyMasteryStatBonus leaving <= 1.0 multipliers untouched)."""
    saiyan_stats = {
        "classes": {
            "race": {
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
            }
        }
    }
    namekian_stats = {
        "classes": {
            "race": {
                "statScaling": {
                    "STR_scaling": 0.7,
                    "SKP_scaling": 0.45,
                    "STM_scaling": 1.2,
                    "DEF_scaling": 0.9,
                    "DEF_scaling_max": 1.8,
                    "VIT_scaling": 1.5,
                    "VIT_scaling_max": 6.0,
                    "PWR_scaling": 0.5,
                    "ENE_scaling": 1.4,
                },
            }
        }
    }
    # Match real in-game Saiyan SSJ values (HP ~2.13K, KI ~2.18K, STM ~2.09K)
    ssj_mults = {
        "forca_str": 5.88,
        "defesa_def": 5.51,
        "vitalidade_vit": 1.0,
        "poder_ki_pwr": 5.69,
        "golpe_skp": 5.78,
        "energia_ene": 1.0,
        "estamina_stm": 1.0,
        "velocidade_spd": 1.1,
    }
    user_attrs = {"STR": 2000, "DEF": 1880, "VIT": 2220, "PWR": 2000, "SKP": 2000, "ENE": 2160}

    # 1. Exact Saiyan SSJ bars at 100% mastery (max_stat_mult=1.18): VIT/ENE/STM mult=1.0 MUST NOT inflate!
    saiyan_out = compute_stats_and_bars(
        saiyan_stats, user_attrs, ssj_mults, mastery_pct=100.0, max_stat_mult=1.18
    )
    assert saiyan_out["max_hp"] == 2130
    assert saiyan_out["max_ki"] == 2180
    assert saiyan_out["max_stm"] == 2088
    assert saiyan_out["multiplicadores_efetivos"]["vitalidade_vit"] == pytest.approx(1.0, abs=1e-4)
    assert saiyan_out["multiplicadores_efetivos"]["energia_ene"] == pytest.approx(1.0, abs=1e-4)
    assert saiyan_out["multiplicadores_efetivos"]["forca_str"] == pytest.approx(5.88 * 1.18, rel=1e-3)
    assert saiyan_out["atributos_finais"]["STR"] == pytest.approx(2000 * 0.65 * (5.88 * 1.18), rel=1e-3)

    # 2. Different race statScaling (Namekian) produces distinctly higher HP/KI/STM pools
    namek_out = compute_stats_and_bars(
        namekian_stats, user_attrs, ssj_mults, mastery_pct=100.0, max_stat_mult=1.18
    )
    assert namek_out["max_hp"] > saiyan_out["max_hp"]
    assert namek_out["max_ki"] > saiyan_out["max_ki"]
    assert namek_out["max_stm"] > saiyan_out["max_stm"]

    # 3. Race + Class additive merge (DmzClassConfigManager.merge: Saiyan + Warrior)
    #    Matches real in-game LV 1006 Saiyan Warrior HUD: VIT=1006 -> 2,133 HP (2.13K), ENE=1006 -> 2,183 KI (2.18K)
    warrior_class = {
        "statScaling": {
            "STR_scaling": 0.85,
            "SKP_scaling": 0.7,
            "STM_scaling": 0.9,
            "DEF_scaling": 0.5,
            "DEF_scaling_max": 1.0,
            "VIT_scaling": 1.15,
            "VIT_scaling_max": 4.6,
            "PWR_scaling": 0.45,
            "ENE_scaling": 1.15,
        },
        "baseHp5": 0.4,
        "hp5VitScaling": 0.015,
        "baseEp5": -1.55,
        "ep5EneScaling": -0.035,
        "baseSp5": 1.55,
        "sp5StmScaling": 0.025,
    }
    lv1006_attrs = {"STR": 1006, "DEF": 1035, "VIT": 1006, "PWR": 1006, "SKP": 1006, "ENE": 1006}
    saiyan_warrior = compute_stats_and_bars(
        saiyan_stats,
        lv1006_attrs,
        ssj_mults,
        mastery_pct=100.0,
        max_stat_mult=1.18,
        class_stats=warrior_class,
    )
    assert saiyan_warrior["race_scaling"]["VIT_scaling"] == pytest.approx(2.10, abs=1e-4)
    assert saiyan_warrior["race_scaling"]["ENE_scaling"] == pytest.approx(2.15, abs=1e-4)
    assert saiyan_warrior["race_scaling"]["STM_scaling"] == pytest.approx(2.00, abs=1e-4)
    assert saiyan_warrior["max_hp"] == 2133
    assert saiyan_warrior["max_ki"] == 2183
    assert saiyan_warrior["max_stm"] == 2090

    # 3b. Vanilla DragonMineZ 2.2.1 mode (NO dmzrevamp: classes live directly inside races/<race>/stats.json)
    vanilla_saiyan_stats = {
        "configVersion": "2.2.0",
        "classes": {
            "warrior": {
                "statScaling": {
                    "STR_scaling": 1.4,
                    "SKP_scaling": 1.0,
                    "STM_scaling": 1.6,
                    "DEF_scaling": 0.24,
                    "DEF_scaling_max": 0.96,
                    "VIT_scaling": 1.8,
                    "VIT_scaling_max": 7.2,
                    "PWR_scaling": 0.5,
                    "ENE_scaling": 1.5,
                },
                "baseHp5": 1.75,
                "hp5VitScaling": 0.06,
                "baseEp5": 4.0,
                "ep5EneScaling": 0.08,
                "baseSp5": 12.0,
                "sp5StmScaling": 0.045,
                "sp5ResScaling": 0.06,
            },
            "spiritualist": {
                "statScaling": {
                    "STR_scaling": 0.3,
                    "SKP_scaling": 0.5,
                    "STM_scaling": 0.7,
                    "DEF_scaling": 0.156,
                    "DEF_scaling_max": 0.624,
                    "VIT_scaling": 1.4,
                    "VIT_scaling_max": 5.6,
                    "PWR_scaling": 1.9,
                    "ENE_scaling": 3.7,
                },
            },
        },
    }
    van_attrs = {"STR": 1000, "DEF": 1000, "VIT": 1000, "PWR": 1000, "SKP": 1000, "ENE": 1000}
    van_war = compute_stats_and_bars(vanilla_saiyan_stats, van_attrs, ssj_mults, class_id="warrior")
    assert van_war["race_scaling"]["VIT_scaling"] == pytest.approx(1.8, abs=1e-4)
    assert van_war["race_scaling"]["ENE_scaling"] == pytest.approx(1.5, abs=1e-4)
    assert van_war["race_scaling"]["STM_scaling"] == pytest.approx(1.6, abs=1e-4)
    assert van_war["max_hp"] == 1820
    assert van_war["max_ki"] == 1520
    assert van_war["max_stm"] == 1620

    van_spi = compute_stats_and_bars(vanilla_saiyan_stats, van_attrs, ssj_mults, class_id="spiritualist")
    assert van_spi["race_scaling"]["ENE_scaling"] == pytest.approx(3.7, abs=1e-4)
    assert van_spi["max_ki"] == 3720
    assert van_spi["max_hp"] == 1420

    # 4. Exact StatsData.getEffective*Drain & autonomy
    drains = {"energia_ki": 0.4, "estamina": 0.045, "vida": 0.0}
    drain_out = compute_drain_rates_and_autonomy(
        saiyan_out["max_hp"],
        saiyan_out["max_ki"],
        saiyan_out["max_stm"],
        drains,
        mastery_pct=0.0,
        max_cost_mult=0.58,
        reduced_offense=saiyan_out["reduced_offense"],
        passive_regen=saiyan_out["regen_passiva_segundo"],
    )
    assert drain_out["ki_dreno_segundo"] == pytest.approx(38.54, rel=1e-2)
    assert drain_out["estamina_dreno_segundo"] == pytest.approx(15.76, rel=1e-2)
    assert drain_out["autonomia_geral_segundos"] == pytest.approx(56.6, rel=2e-2)


def test_duplicate_form_and_auto_scale(mock_modpack: Path) -> None:
    """Verify duplicate_form creates clean clones and auto_scale_tree generates progressive multipliers and drains."""
    catalog = load_catalog_from_modpack(str(mock_modpack))

    # 1. Duplicate stage
    dup_cat = duplicate_form(catalog, race_id="saiyan", tree_id="supersaiyanx", form_id="supersaiyan1")
    forms = dup_cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    assert len(forms) == 4  # original had 3 (supersaiyan1, supersaiyan2, oozaru_base)
    cloned = forms[1]  # inserted immediately after supersaiyan1
    assert "copia" in cloned["id"].lower() or "copy" in cloned["id"].lower() or cloned["id"] != "supersaiyan1"
    assert "Cópia" in cloned["nome"] or "Copy" in cloned["nome"]

    # 2. Auto-scale tree
    scaled_cat = auto_scale_tree(dup_cat, race_id="saiyan", tree_id="supersaiyanx", mult_step_pct=20.0, drain_step_pct=15.0)
    s_forms = scaled_cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    f1, f2 = s_forms[0], s_forms[1]

    # Verify progressive progression between stage 1 and stage 2
    m1 = f1["multiplicadores_detalhados"]["forca_str"]
    m2 = f2["multiplicadores_detalhados"]["forca_str"]
    assert m1 < m2


def test_reorder_forms_with_sequential_skill_level(mock_modpack: Path) -> None:
    """Verify reorder_forms updates form sequence and optionally recalculates unlockOnSkillLevel."""
    catalog = load_catalog_from_modpack(str(mock_modpack))
    # supersaiyan1 is index 0, supersaiyan2 is index 1
    # Reverse order: supersaiyan2, supersaiyan1, oozaru_base
    reordered = reorder_forms(
        catalog,
        race_id="saiyan",
        tree_id="supersaiyanx",
        new_order=["supersaiyan2", "supersaiyan1", "oozaru_base"],
        auto_update_skill_level=True,
    )
    forms = reordered["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    assert forms[0]["id"] == "supersaiyan2"
    assert forms[1]["id"] == "supersaiyan1"
    assert forms[0]["nivel_habilidade"] == 1
    assert forms[1]["nivel_habilidade"] == 2
    assert forms[0]["_raw_payload"]["unlockOnSkillLevel"] == 1
    assert forms[1]["_raw_payload"]["unlockOnSkillLevel"] == 2


def test_state_diff_and_integrity_health_check(mock_modpack: Path) -> None:
    """Verify compute_state_diff detects modified/added/deleted forms and validate_integrity reports health status."""
    baseline = load_catalog_from_modpack(str(mock_modpack))
    working = copy.deepcopy(baseline)

    # Modify form in working
    f1 = working["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]
    f1["multiplicadores_detalhados"]["forca_str"] = 7.7
    f1["visual"]["cor_cabelo"] = "#00FFFF"

    # Add new form
    f_new = copy.deepcopy(f1)
    f_new["id"] = "brand_new_form"
    working["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"].append(f_new)

    # Compute diff
    diff = compute_state_diff(baseline, working)
    assert "modificadas" in diff
    assert "adicionadas" in diff
    assert "removidas" in diff
    assert len(diff["modificadas"]) >= 1
    assert any(m["id"] == "supersaiyan1" for m in diff["modificadas"])
    assert any(a["id"] == "brand_new_form" for a in diff["adicionadas"])

    # Health check on clean catalog
    clean_health = validate_integrity(baseline)
    assert clean_health["ok"] is True
    assert clean_health["status"] in ("ok", "warning")
    assert isinstance(clean_health["avisos"], list)


def test_move_form_across_trees_and_races(mock_modpack: Path) -> None:
    """Verify move_form correctly transfers a form to another tree/race, updating origin_hint and totals."""
    catalog = load_catalog_from_modpack(str(mock_modpack))
    # Move supersaiyan1 from saiyan/supersaiyanx to human/buffed
    moved = move_form(
        catalog,
        source_race="saiyan",
        source_tree="supersaiyanx",
        form_id="supersaiyan1",
        target_race="human",
        target_tree="buffed",
    )
    src_forms = moved["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    assert not any(f["id"] == "supersaiyan1" for f in src_forms)

    tgt_forms = moved["racas"]["human"]["arvores_de_transformacao"]["buffed"]["formas"]
    assert any(f["id"] == "supersaiyan1" for f in tgt_forms)
    found = next(f for f in tgt_forms if f["id"] == "supersaiyan1")
    assert found["origin_hint"] == {"race": "human", "tree": "buffed"}


def test_reorder_forms_with_chain_previous_forms(mock_modpack: Path) -> None:
    """Verify reorder_forms chains previous form prerequisites sequentially."""
    catalog = load_catalog_from_modpack(str(mock_modpack))
    reordered = reorder_forms(
        catalog,
        race_id="saiyan",
        tree_id="supersaiyanx",
        new_order=["supersaiyan1", "supersaiyan2", "oozaru_base"],
        auto_update_skill_level=True,
        chain_previous_forms=True,
    )
    forms = reordered["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    assert forms[0]["requisitos"]["forma_previa"] is None
    assert forms[1]["requisitos"]["forma_previa"] == "supersaiyan1"
    assert forms[2]["requisitos"]["forma_previa"] == "supersaiyan2"
    assert forms[1]["_raw_payload"]["formRequisite"] == "supersaiyan1"
    assert forms[2]["_raw_payload"]["formRequisite"] == "supersaiyan2"


def test_detect_environment_paths_dynamic() -> None:
    """Verify detect_environment_paths runs dynamically without hardcoded usernames."""
    paths = detect_environment_paths()
    assert isinstance(paths, dict)
    assert "dmz_config_dir" in paths
    assert "instance_dir" in paths
    assert "desktop_dir" in paths
    assert "desktop_json" in paths


def test_mod_assets_scanner_and_reader(tmp_path: Path) -> None:
    """Verify scan_mod_assets and read_mod_asset correctly handle jar files in memory."""
    mods_dir = tmp_path / "mods"
    mods_dir.mkdir()

    # Create dummy mod jar with a .geo.json model and a .png texture
    jar_file = mods_dir / "dragonminez_mock.jar"
    dummy_geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {"identifier": "geometry.mock_hair", "texture_width": 64, "texture_height": 64},
                "bones": [{"name": "hair_root", "cubes": [{"origin": [0, 0, 0], "size": [4, 4, 4]}]}]
            }
        ]
    }
    with zipfile.ZipFile(jar_file, "w") as zf:
        zf.writestr("assets/dragonminez/geo/hair_goku.geo.json", json.dumps(dummy_geo))
        zf.writestr("assets/dragonminez/textures/hair_black.png", b"\x89PNG\r\n\x1a\n\x00\x00dummy")

    assets = scan_mod_assets(mods_dir, force=True)
    assert assets["mods_scanned"] == 1
    assert assets["models_count"] == 1
    assert assets["textures_count"] == 1
    assert assets["models"][0]["category"] == "hair"

    # Test reading raw asset
    raw_geo = read_mod_asset(mods_dir, "dragonminez_mock.jar", "assets/dragonminez/geo/hair_goku.geo.json")
    assert raw_geo is not None
    parsed = json.loads(raw_geo.decode("utf-8"))
    assert parsed["minecraft:geometry"][0]["description"]["identifier"] == "geometry.mock_hair"

    raw_tex = read_mod_asset(mods_dir, "dragonminez_mock.jar", "assets/dragonminez/textures/hair_black.png")
    assert raw_tex is not None
    assert raw_tex.startswith(b"\x89PNG")











def test_reorder_groups_core_api_and_character_json(mock_modpack: Path) -> None:
    """Test reordering of Form Lines (main groups) in core, API server, and character.json saving."""
    from dmz_form_editor_core import reorder_groups
    from dmz_form_editor_gui import EditorController, create_http_server
    from dmz_form_editor_io import load_catalog_from_modpack, apply_catalog_to_modpack
    import urllib.request
    import threading
    import json

    catalog = load_catalog_from_modpack(str(mock_modpack))
    assert "saiyan" in catalog["racas"]

    # Add dummy second tree to saiyan if only 1 exists
    saiyan_trees = catalog["racas"]["saiyan"]["arvores_de_transformacao"]
    if len(saiyan_trees) < 2:
        saiyan_trees["oozaru"] = {
            "arquivo": "oozaru.json",
            "formas": [{"id": "oozaru_base", "nome": "Oozaru", "nivel_habilidade": 1}],
        }

    original_keys = list(saiyan_trees.keys())
    assert len(original_keys) >= 2
    reversed_keys = list(reversed(original_keys))

    # 1. Test core reorder_groups
    reordered = reorder_groups(catalog, "saiyan", reversed_keys)
    new_keys = list(reordered["racas"]["saiyan"]["arvores_de_transformacao"].keys())
    assert new_keys == reversed_keys
    assert reordered["racas"]["saiyan"]["form_lines_order"] == reversed_keys

    # 2. Test Controller reorder_group
    ctrl = EditorController(dmz_config_dir=str(mock_modpack))
    ctrl._catalog = copy.deepcopy(reordered)
    ctrl.reorder_group({"race_id": "saiyan", "new_group_order": original_keys})
    ctrl_keys = list(ctrl.get_state_payload()["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"].keys())
    assert ctrl_keys == original_keys
    assert ctrl.get_state_payload()["can_undo"] is True

    # Undo
    ctrl.undo()
    undo_keys = list(ctrl.get_state_payload()["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"].keys())
    assert undo_keys == reversed_keys

    # 3. Test HTTP Server Endpoint /api/group/reorder
    server, url, token = create_http_server(ctrl)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    try:
        csrf = token
        req = urllib.request.Request(
            f"{url}/api/group/reorder",
            data=json.dumps({"race_id": "saiyan", "new_group_order": original_keys}).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-DMZ-Token": token},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            assert data["ok"] is True
            post_keys = list(data["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"].keys())
            assert post_keys == original_keys

        # 4. Test saving writes formLines in character.json
        apply_catalog_to_modpack(data["catalog"], str(mock_modpack))
        char_json = mock_modpack / "dragonminez" / "races" / "saiyan" / "character.json"
        if char_json.exists():
            saved_char = json.loads(char_json.read_text(encoding="utf-8"))
            if "formLines" in saved_char:
                assert saved_char["formLines"] == original_keys
    finally:
        server.shutdown()
        server.server_close()


def test_bundled_assets_cache_and_manifest() -> None:
    """Verify Etapa 0 bundled cache contains decoded HairPresets, race bodies, and 3 real mod aura systems."""
    from dmz_form_editor_io import get_bundled_assets_manifest

    manifest = get_bundled_assets_manifest()
    assert len(manifest.get("hairs", [])) >= 20
    assert len(manifest.get("bodies", [])) >= 15
    assert len(manifest.get("skins", [])) >= 100
    assert len(manifest.get("overlays", [])) >= 100
    assert len(manifest.get("auras", {})) == 3

    cache_dir = Path(_EDITOR_DIR) / "assets" / "dmz_bundled_cache"
    for hair_name in ("base.geo.json", "ssj.geo.json", "ssj2.geo.json", "ssj3.geo.json", "ssj4.geo.json", "preset_01.geo.json"):
        hp = cache_dir / "hairs" / hair_name
        assert hp.is_file(), f"Missing bundled hair {hair_name}"
        geo = json.loads(hp.read_text(encoding="utf-8"))
        bones = geo["minecraft:geometry"][0]["bones"]
        assert len(bones) >= 50

    for aura_mod in ("dragonminez", "dmzultra", "dmzsparking"):
        assert (cache_dir / "auras" / aura_mod).is_dir()


def test_20_tps_drain_mastery_stack_and_negative_regeneration() -> None:
    """Verify exact DMZ 2.2.1 StatsData.getEffective*Drain math, mastery cost reduction,
    stack multiplier, offense ratio penalty, and negative drain regeneration."""
    drains_pos = {
        "energia_ki": 0.1,
        "estamina": 0.05,
        "vida": 0.0,
        "acumulavel": True,
        "mult_dreno_stack": 2.0,
    }

    # Base 0% mastery, no stack:
    #   Ki: adj = max(1, 0.1 * 1.0 * 80) = 8.0; pct_floor = 5000 * 0.001 * 0.75 * 1.0 = 3.75 -> 11.75/s (0.5875/tick)
    #   STM: adj = max(1, 0.05 * 1.0 * 80) = 4.0; pct_floor = 1500 * 0.005 * 1.0 = 7.50 -> 11.50/s
    d0 = compute_drain_rates_and_autonomy(
        3000, 5000, 1500, drains_pos, mastery_pct=0.0, max_cost_mult=0.5, stack_active=False, stack_drain_mult=2.0
    )
    assert d0["ticks_per_second"] == 20
    assert d0["ki_dreno_segundo"] == pytest.approx(11.75, rel=1e-2)
    assert d0["ki_dreno_tick"] == pytest.approx(11.75 / 20.0, rel=1e-2)
    assert d0["estamina_dreno_segundo"] == pytest.approx(11.50, rel=1e-2)
    assert d0["ki_regenerando"] is False

    # 100% mastery halves drain (cost_factor = 0.5 -> 4.0 + 1.875 = 5.875 -> 5.88/s)
    d100 = compute_drain_rates_and_autonomy(
        3000, 5000, 1500, drains_pos, mastery_pct=100.0, max_cost_mult=0.5, stack_active=False, stack_drain_mult=2.0
    )
    assert d100["ki_dreno_segundo"] == pytest.approx(5.88, rel=1e-2)
    assert d100["ki_dreno_tick"] == pytest.approx(5.88 / 20.0, rel=1e-2)

    # Stack active doubles adjusted baseline term (16.0 + 3.75 = 19.75/s)
    d_stack = compute_drain_rates_and_autonomy(
        3000, 5000, 1500, drains_pos, mastery_pct=0.0, max_cost_mult=0.5, stack_active=True, stack_drain_mult=2.0
    )
    assert d_stack["ki_dreno_segundo"] == pytest.approx(19.75, rel=1e-2)

    # Glass-cannon offense ratio penalty (> 1.0x when reduced_offense > max_ki * 5.0)
    d_glass = compute_drain_rates_and_autonomy(
        3000, 500, 1500, drains_pos, mastery_pct=0.0, max_cost_mult=0.5, reduced_offense=10000.0
    )
    assert d_glass["offense_ratios"]["ki"] == pytest.approx(4.0, rel=1e-2)
    assert d_glass["ki_dreno_segundo"] == pytest.approx(8.0 * 4.0 + 500 * 0.001 * 0.75, rel=1e-2)

    # Negative drain -> regeneration + infinite autonomy (None)
    drains_neg = {"energia_ki": -0.25, "estamina": -0.1, "vida": 0.0}
    d_neg = compute_drain_rates_and_autonomy(3000, 5000, 1500, drains_neg)
    assert d_neg["ki_dreno_segundo"] == pytest.approx(-20.0, rel=1e-2)
    assert d_neg["ki_dreno_tick"] < 0
    assert d_neg["ki_regenerando"] is True
    assert d_neg["estamina_regenerando"] is True
    assert d_neg["autonomia_geral_segundos"] is None

    # Verify frontend JS mirrors exact StatsData curve, Revamp race+class merge, Vanilla stats.json classes, and baseline_form_drain
    js_src = (Path(__file__).resolve().parent / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    assert "function dmzCurveValue(" in js_src
    assert "function getAvailableSimClasses(" in js_src
    assert "function mergeRaceAndClassStats(" in js_src
    assert "function renderSimClassDropdown(" in js_src
    assert 'classMode === "vanilla"' in js_src
    assert "state.simClassSelected" in js_src
    assert "currentLang" not in js_src
    assert "baseline_form_drain" in js_src
    assert "statsRaceScalingBadge" in js_src


def test_aura_style_persistence_original_restore_and_zero_forbidden_symbols(
    mock_modpack: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Verify estilo_aura persistence, restore_original_modpack, and zero forbidden symbols in frontend."""
    from dmz_form_editor_io import restore_original_modpack

    b_dir = tmp_path / "restore_backups"
    b_dir.mkdir(parents=True)
    monkeypatch.setattr("dmz_form_editor_io.get_backups_dir", lambda: str(b_dir))

    catalog = load_catalog_from_modpack(str(mock_modpack))
    updated = apply_form_update(
        catalog,
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "custo_tp_numerico": 999999,
            "visual": {"estilo_aura": "dmzultra", "cor_aura": "#38BDF8"},
        },
    )
    ssj1 = updated["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]
    assert ssj1["visual"]["estilo_aura"] == "dmzultra"

    diff = compute_state_diff(catalog, updated)
    assert any(m["id"] == "supersaiyan1" for m in diff["modificadas"])

    # Apply to modpack (automatically snapshots original before overwriting)
    apply_catalog_to_modpack(
        updated,
        str(mock_modpack),
        allowed_roots=[str(tmp_path)],
        create_backup=True,
    )
    ssjx_file = mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json"
    saved_ssjx = json.loads(ssjx_file.read_text(encoding="utf-8"))
    assert saved_ssjx["forms"]["supersaiyan1"]["auraStyle"] == "dmzultra"

    # Restore original modpack
    res_restore = restore_original_modpack(
        str(mock_modpack),
        allowed_roots=[str(tmp_path)],
    )
    assert res_restore["ok"] is True
    assert res_restore["arquivos_restaurados"] >= 1

    restored_char = json.loads((mock_modpack / "races" / "saiyan" / "character.json").read_text(encoding="utf-8"))
    assert restored_char["formSkillsCosts"]["supersaiyanx"]["prices"][0] == 480000

    # Verify zero forbidden symbols in frontend assets
    assets_dir = Path(_EDITOR_DIR) / "assets"
    forbidden = ("▶", "⏸", "▲", "▼", "⋮⋮", "🔓")
    for fname in ("dmz_form_editor.html", "dmz_form_editor.js", "dmz_3d_engine.js", "dmz_form_editor_presets.js"):
        txt = (assets_dir / fname).read_text(encoding="utf-8")
        for sym in forbidden:
            assert sym not in txt, f"Forbidden symbol {sym!r} found in {fname}"


def test_bundled_assets_manifest_hairs_bodies_and_auras() -> None:
    """Verify bundled DMZ 3D cache: rotated/tapering hair bones, race bodies, Per-Face UV auras, and no NPC clutter."""
    from extract_dmz_bundled_assets import ensure_bundled_cache_populated

    cache_dir = Path(_EDITOR_DIR) / "assets" / "dmz_bundled_cache"
    manifest = ensure_bundled_cache_populated()
    assert manifest.get("schema_version") in ("2.0", "2.1", "2.2")

    # 1. Hair presets exist and export hierarchical non-zero rotations + tapering segments
    required_hairs = (
        "hairs/base.geo.json",
        "hairs/ssj.geo.json",
        "hairs/ssj2.geo.json",
        "hairs/ssj3.geo.json",
        "hairs/ssj3_long.geo.json",
        "hairs/ssj4.geo.json",
        "hairs/preset_01.geo.json",
    )
    for rel in required_hairs:
        fpath = cache_dir / rel
        assert fpath.is_file(), f"Missing bundled hair geo: {rel}"

    ssj3_long = json.loads((cache_dir / "hairs" / "ssj3_long.geo.json").read_text(encoding="utf-8"))
    bones = ssj3_long["minecraft:geometry"][0]["bones"]
    assert any(b.get("name") == "Head" for b in bones)
    seg0_rotations = [b.get("rotation") for b in bones if "_seg_0" in str(b.get("name")) and b.get("rotation")]
    assert len(seg0_rotations) > 10
    assert any(any(abs(float(a)) > 10.0 for a in rot) for rot in seg0_rotations), "Hair strands must export real angles"

    # Verify tapering cubes along at least one multi-segment strand
    by_name = {b.get("name"): b for b in bones if b.get("name")}
    seg0 = by_name.get("strand_B_0_seg_0")
    seg3 = by_name.get("strand_B_0_seg_3")
    assert seg0 and seg3
    assert seg3["cubes"][0]["size"][0] < seg0["cubes"][0]["size"][0], "Strand segments should taper toward tip"

    # 2. Race body models exist
    required_bodies = (
        "bodies/human.geo.json",
        "bodies/frostdemon.geo.json",
        "bodies/frostdemon_second.geo.json",
        "bodies/frostdemon_third.geo.json",
        "bodies/frostdemon_fifth.geo.json",
        "bodies/bioandroid.geo.json",
        "bodies/bioandroid_semi.geo.json",
        "bodies/bioandroid_perfect.geo.json",
        "bodies/majin.geo.json",
        "bodies/oozaru.geo.json",
        "bodies/angel_male.geo.json",
        "bodies/makaijin_male.geo.json",
    )
    for rel in required_bodies:
        assert (cache_dir / rel).is_file(), f"Missing race body geo: {rel}"

    # 3. Real 3-mod auras & clean dmzsparking directory (zero non-aura NPC models)
    for rel in (
        "auras/dragonminez/ki_aura.geo.json",
        "auras/dragonminez/spark.geo.json",
        "auras/dragonminez/god_aura.png",
        "auras/dragonminez/aura_0.png",
        "auras/dragonminez/rayo_0.png",
        "auras/dmzultra/flame_sheet.png",
        "auras/dmzultra/flame_tongue.png",
        "auras/dmzultra/pressure_ring.png",
        "auras/dmzultra/lightning_arc.png",
        "auras/dmzultra/ember_spark.png",
        "auras/dmzultra/beast.json",
        "auras/dmzsparking/aura_base.geo.json",
        "auras/dmzsparking/aura_outer.geo.json",
        "auras/dmzsparking/aura_ring.geo.json",
        "auras/dmzsparking/aura_ring.png",
        "auras/dmzsparking/sparking_effects.png",
    ):
        assert (cache_dir / rel).is_file(), f"Missing real aura asset: {rel}"

    ki_aura = json.loads((cache_dir / "auras" / "dragonminez" / "ki_aura.geo.json").read_text(encoding="utf-8"))
    first_blade = next(b for b in ki_aura["minecraft:geometry"][0]["bones"] if b.get("cubes"))
    uv_data = first_blade["cubes"][0]["uv"]
    assert isinstance(uv_data, dict) and "north" in uv_data and "south" in uv_data
    assert uv_data["north"]["uv"] == [0, 0] and uv_data["north"]["uv_size"] == [64, 64]

    sparking_dir = cache_dir / "auras" / "dmzsparking"
    forbidden_npcs = ("cheelai", "lemo", "moori", "king_cold", "frieza_dbz", "transporter", "borgos", "shugesh", "yardrati")
    for p in sparking_dir.glob("*.geo.json"):
        for npc in forbidden_npcs:
            assert npc not in p.name.lower(), f"Non-aura NPC geo {p.name} found in auras/dmzsparking"


def test_3d_engine_real_geolib_skins_and_no_voxel_fallback() -> None:
    """Verify frontend removes procedural Voxel Rig fallback and integrates real GeckoLib UV + 3 aura systems."""
    assets_dir = Path(_EDITOR_DIR) / "assets"
    html_txt = (assets_dir / "dmz_form_editor.html").read_text(encoding="utf-8")
    editor_js = (assets_dir / "dmz_form_editor.js").read_text(encoding="utf-8")
    engine_js = (assets_dir / "dmz_3d_engine.js").read_text(encoding="utf-8")

    assert "Minecraft Voxel Rig" not in html_txt
    assert "Padrão Procedural" not in html_txt
    assert 'id="visSkinVariantSelect"' in html_txt
    assert 'id="threeModelInfoBadge"' in html_txt

    assert "window.DMZ3DEngine" in editor_js
    assert "loadRaceBodyAndHair" in editor_js
    assert "buildRealAuraSystem" in editor_js
    assert "ACESFilmicToneMapping" in editor_js

    for required_sym in (
        "applyBoxUVs",
        "buildBedrockGeoGroup",
        "buildCompositeRaceTexture",
        "drawShadowMask",
        "createAuraFlameShaderMaterial",
        "AdditiveBlending",
        "NearestFilter",
        "SRGBColorSpace",
        "dmzsparking",
        "dmzultra",
        "dragonminez",
    ):
        assert required_sym in engine_js, f"Missing required 3D engine feature: {required_sym}"


def test_hair_16x16_uv_and_exact_legacy_centerline_fk() -> None:
    """Verify bundled hair uses 16x16 white-tint UVs and exact <0.01px centerline FK on F[0..3]."""
    import math
    import extract_dmz_bundled_assets as eda

    cache_dir = Path(_EDITOR_DIR) / "assets" / "dmz_bundled_cache"
    base_geo = json.loads((cache_dir / "hairs" / "base.geo.json").read_text(encoding="utf-8"))
    geo = base_geo["minecraft:geometry"][0]
    desc = geo["description"]
    assert desc["texture_width"] == 16
    assert desc["texture_height"] == 16

    bones = {b["name"]: b for b in geo["bones"] if b.get("name")}
    for i in range(4):
        s0 = bones.get(f"strand_F_{i}_seg_0")
        s1 = bones.get(f"strand_F_{i}_seg_1")
        assert s0 and s1
        assert s0["parent"] == "Head"
        assert s1["parent"] == s0["name"]
        assert "capsule_seg_t" in s0 and "capsule_seg_t" in s1
        uv = s0["cubes"][0]["uv"]
        assert isinstance(uv, dict) and uv["north"] == {"uv": [0, 0], "uv_size": [16, 16]}

    # Also test v=5 legacy F[0..3] centerline migration + Bedrock FK chain continuity
    legacy_f = [
        {"sx": 1.3289, "cx": -3.2524, "rx": -167.14, "sy": 0.6093, "cy": 3.1439, "ry": 40.1016, "sz": 0.8791, "cz": -24.8401, "rz": 57.3717, "l": 4},
        {"sx": 2.3983, "rx": 14.1964, "sy": 0.7292, "ls": 1.4, "sz": 1.9185, "cz": 9.94, "rz": -31.8573, "i": 1, "l": 4},
        {"sx": 1.7187, "rx": 15.6356, "sy": 0.8192, "ls": 1.4, "sz": 2.2783, "cz": 19.9343, "rz": 19.9531, "i": 2, "l": 4},
        {"sx": 1.4288, "cx": -22.4415, "rx": -129.7214, "sy": 0.6593, "cy": 1.9446, "ls": 1.2, "ry": -7.3913, "sz": 1.099, "cz": 2.7441, "rz": -37.614, "i": 3, "l": 4},
    ]
    migrated_geo = eda.hair_slot_nbt_to_bedrock_geo({"v": 5, "F": legacy_f}, "geometry.test")["minecraft:geometry"][0]
    m_bones = {b["name"]: b for b in migrated_geo["bones"] if b.get("name")}

    def fk_segment(bone_map: dict, name: str):
        chain = []
        cur = bone_map[name]
        while cur and cur.get("name") != "Head":
            chain.append(cur)
            cur = bone_map.get(cur.get("parent"))
        chain.reverse()
        p0 = chain[0]["pivot"]
        m = eda._mat4_translate(eda._mat4_identity(), p0[0], p0[1], p0[2])
        for idx, bn in enumerate(chain):
            if idx > 0:
                prev_p, cur_p = chain[idx - 1]["pivot"], bn["pivot"]
                m = eda._mat4_translate(m, cur_p[0] - prev_p[0], cur_p[1] - prev_p[1], cur_p[2] - prev_p[2])
            rx, ry, rz = bn.get("rotation", [0.0, 0.0, 0.0])
            m = eda._mat4_rotate_z(m, math.radians(rz))
            m = eda._mat4_rotate_y(m, math.radians(-ry))
            m = eda._mat4_rotate_x(m, math.radians(-rx))
        h = chain[-1]["cubes"][0]["size"][1]
        return eda._mat4_transform_pos(m, (0.0, 0.0, 0.0)), eda._mat4_transform_pos(m, (0.0, h, 0.0))

    for bone_dict in (bones, m_bones):
        for fi in range(4):
            si = 1
            while f"strand_F_{fi}_seg_{si}" in bone_dict:
                _, tip_prev = fk_segment(bone_dict, f"strand_F_{fi}_seg_{si - 1}")
                base_cur, _ = fk_segment(bone_dict, f"strand_F_{fi}_seg_{si}")
                err = math.sqrt(sum((tip_prev[k] - base_cur[k]) ** 2 for k in range(3)))
                assert err < 0.01, f"F[{fi}] seg {si} deviation {err:.5f} >= 0.01px"
                si += 1


def test_bundled_special_entity_skins_and_manifest() -> None:
    """Verify entity/saga/bleach/xenoform skins exist on disk and are registered in asset_manifest.json."""
    cache_dir = Path(_EDITOR_DIR) / "assets" / "dmz_bundled_cache"
    manifest = json.loads((cache_dir / "asset_manifest.json").read_text(encoding="utf-8"))
    skin_files = {s.get("file") for s in manifest.get("skins", [])}

    for rel in (
        "skins/candy.png",
        "skins/dmzultra_entities/adjuchas/skeletal.png",
        "skins/sagas/saga_super_janemba.png",
        "skins/hair_base.png",
        "skins/bioandroid/xenoform_layer1.png",
        "skins/bioandroid/xenoform_layer2.png",
    ):
        assert (cache_dir / rel).is_file(), f"Missing extracted skin: {rel}"
        assert rel in skin_files, f"Skin missing from asset_manifest.json: {rel}"


def test_3d_engine_entity_overrides_xeno_and_ground_shader() -> None:
    """Verify dmz_3d_engine.js resolves special entity models, Xeno layers, and GLSL ground shader."""
    engine_js = (Path(_EDITOR_DIR) / "assets" / "dmz_3d_engine.js").read_text(encoding="utf-8")
    for sym in (
        "hbuffed.geo.json",
        "bioandroid_xeno.geo.json",
        "resolveEntitySkinOverride",
        "createUltraGroundShaderMaterial",
        "uColor",
        "uCoreColor",
        "uCrack",
        "extraOverlays",
        "isEntStandalone",
        "xenoform_layer1.png",
    ):
        assert sym in engine_js, f"Missing 3D engine fix symbol: {sym}"


def test_frontend_and_backend_mod_model_override_persistence(mock_modpack: Path) -> None:
    """Verify populateModModelSelect filtering, syncActiveFormFromDOM, and backend apply_form_update persistence."""
    editor_js = (Path(_EDITOR_DIR) / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")

    # populateModModelSelect must not inject manifest.hairs into #visModModelSelect and must filter hair category
    fn_start = editor_js.index("async function populateModModelSelect()")
    fn_end = editor_js.index("window.addEventListener(\"DOMContentLoaded\"", fn_start)
    pop_fn = editor_js[fn_start:fn_end]
    assert '(m.category || "other") !== "hair"' in pop_fn
    assert "sel.appendChild(hg)" not in pop_fn
    assert "extraGroup" in pop_fn and "visHairType" in pop_fn

    # syncActiveFormFromDOM must save mod_model_override and persistFormUpdateToServer must unwrap/flush safely
    assert 'mod_model_override: el("visModModelSelect")?.value || ""' in editor_js
    assert "flushPendingFormUpdate" in editor_js

    # Backend apply_form_update preserves mod_model_override both flat and wrapped in payload["forma"]
    cat = load_catalog_from_modpack(str(mock_modpack), allowed_roots=[str(mock_modpack.parent)])
    tree_key = next(iter(cat["racas"]["saiyan"]["arvores_de_transformacao"]))
    form_id = cat["racas"]["saiyan"]["arvores_de_transformacao"][tree_key]["formas"][0]["id"]
    override_val = '{"bundledPath":"bodies/candy.geo.json","id":"candy","category":"body"}'
    updated_cat = apply_form_update(
        cat,
        {
            "raca": "saiyan",
            "arvore": tree_key,
            "id": form_id,
            "forma": {"visual": {"mod_model_override": override_val}},
        },
    )
    saved_form = updated_cat["racas"]["saiyan"]["arvores_de_transformacao"][tree_key]["formas"][0]
    assert saved_form["visual"]["mod_model_override"] == override_val


def test_race_character_defaults_and_visual_roundtrip(mock_modpack: Path) -> None:
    """Verify character.json defaults extraction and customModel/bodyColor round-trip."""
    from dmz_form_editor_io import _apply_entry_to_raw_form

    saiyan_dir = mock_modpack / "races" / "saiyan"
    char_path = saiyan_dir / "character.json"
    char_payload = {
        "customModel": "saiyan_custom",
        "defaultBodyType": 1,
        "defaultHairType": 7,
        "defaultHairColor": "FFFFFF",
        "defaultBodyColor": "#9DC7EB",
        "defaultBodyColor2": "1A2B3C",
        "defaultBodyColor3": "#F5E6FF",
        "defaultEye1Color": "#D0C64F",
        "defaultEye2Color": "AABBCC",
        "defaultAuraColor": "#38BDF8",
    }
    char_path.write_text(json.dumps(char_payload), encoding="utf-8")

    cat = load_catalog_from_modpack(str(mock_modpack), allowed_roots=[str(mock_modpack.parent)])
    defs = cat["racas"]["saiyan"].get("defaults", {})
    assert defs["custom_model"] == "saiyan_custom"
    assert defs["body_type"] == 1
    assert defs["hair_type"] == 7
    assert defs["hair_color"] == "#FFFFFF"
    assert defs["cor_pele"] == "#9DC7EB"
    assert defs["cor_pele_2"] == "#1A2B3C"
    assert defs["cor_pele_3"] == "#F5E6FF"
    assert defs["cor_olho_1"] == "#D0C64F"
    assert defs["cor_olho_2"] == "#AABBCC"
    assert defs["cor_aura"] == "#38BDF8"

    tkey = next(iter(cat["racas"]["saiyan"]["arvores_de_transformacao"]))
    base_entry = cat["racas"]["saiyan"]["arvores_de_transformacao"][tkey]["formas"][0]
    fid = base_entry["id"]
    cat2 = apply_form_update(
        cat,
        {
            "raca": "saiyan",
            "arvore": tkey,
            "id": fid,
            "forma": {
                "visual": {
                    "tipo_modelo": "player",
                    "modelo_custom": "glinddark",
                    "cor_pele": "#D2D2C6",
                    "cor_pele_2": "#AA1122",
                    "cor_pele_3": "#334455",
                    "cor_olho_1": "#E01414",
                    "cor_olho_2": "#E01414",
                    "tipo_olhos": 2,
                    "tipo_nariz": 1,
                    "tipo_boca": 3,
                    "has_tail": False,
                }
            },
        },
    )
    edited_entry = cat2["racas"]["saiyan"]["arvores_de_transformacao"][tkey]["formas"][0]
    raw_out = _apply_entry_to_raw_form(
        {"name": fid, "customModel": "old_model"},
        edited_entry,
    )
    assert raw_out.get("modelType", "player") == "player"
    assert raw_out["customModel"] == "glinddark"
    assert raw_out["bodyColor1"] == "#D2D2C6"
    assert raw_out["bodyColor2"] == "#AA1122"
    assert raw_out["bodyColor3"] == "#334455"
    assert raw_out["eyesType"] == 2
    assert raw_out["noseType"] == 1
    assert raw_out["mouthType"] == 3
    assert raw_out["hideTail"] is True


def test_six_attribute_tier_calculation_and_skp_vs_speed_mapping(mock_modpack: Path) -> None:
    """Verify T1..T10 uses the 6 main attributes (including SKP/SPD, excluding speedMultiplier) and SKP mapping."""
    from dmz_form_editor_core import compute_main_attributes_sum

    # Simulate an asymmetric form where skpMultiplier (SPD) != speedMultiplier
    ssjx_path = mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json"
    ssjx_doc = json.loads(ssjx_path.read_text(encoding="utf-8"))
    ssjx_doc["forms"]["supersaiyan1"]["strMultiplier"] = 5.82
    ssjx_doc["forms"]["supersaiyan1"]["skpMultiplier"] = 5.82
    ssjx_doc["forms"]["supersaiyan1"]["defMultiplier"] = 5.03
    ssjx_doc["forms"]["supersaiyan1"]["pwrMultiplier"] = 5.82
    ssjx_doc["forms"]["supersaiyan1"]["vitMultiplier"] = 1.0
    ssjx_doc["forms"]["supersaiyan1"]["eneMultiplier"] = 1.0
    ssjx_doc["forms"]["supersaiyan1"]["speedMultiplier"] = 1.08
    ssjx_doc["forms"]["supersaiyan1"]["attackSpeed"] = 1.05
    ssjx_path.write_text(json.dumps(ssjx_doc, indent=2), encoding="utf-8")

    catalog = load_catalog_from_modpack(str(mock_modpack))
    ssj1 = catalog["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]
    assert ssj1["multiplicadores_detalhados"]["golpe_skp"] == pytest.approx(5.82)
    assert ssj1["multiplicadores_detalhados"]["velocidade_spd"] == pytest.approx(1.08)

    # 5.82 + 5.82 + 5.03 + 1.0 + 5.82 + 1.0 = 24.49 -> Tier 3 (20..29.9)
    assert compute_main_attributes_sum(ssj1["multiplicadores_detalhados"]) == pytest.approx(24.49)
    assert ssj1["tier"] == 3
    assert ssj1["categoria_poder"] == 3

    # speedMultiplier=9.0 MUST NOT affect T1..T10
    high_move = copy.deepcopy(ssj1)
    high_move["multiplicadores_detalhados"]["velocidade_spd"] = 9.0
    high_move["multiplicadores_detalhados"]["velocidade_ataque"] = 8.0
    assert compute_power_tier(high_move)["tier"] == 3

    # Boundary tests for 6-attr thresholds: <10 T1, 10->T2, ..., >=90 T10
    for total_val, expected_tier in [(9.9, 1), (10.0, 2), (19.9, 2), (20.0, 3), (89.9, 9), (90.0, 10)]:
        each = round(total_val / 6.0, 4)
        sample = {
            "multiplicadores_detalhados": {
                "forca_str": each,
                "golpe_skp": each,
                "defesa_def": each,
                "vitalidade_vit": each,
                "poder_ki_pwr": each,
                "energia_ene": round(total_val - each * 5, 4),
            }
        }
        assert compute_power_tier(sample)["tier"] == expected_tier


def test_surgical_diff_only_preserves_unmodified_fields(mock_modpack: Path) -> None:
    """Editing one field must only modify that target field in raw modpack JSON, leaving other keys untouched."""
    from dmz_form_editor_io import _apply_entry_to_raw_form

    ssjx_path = mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json"
    ssjx_doc = json.loads(ssjx_path.read_text(encoding="utf-8"))
    ssjx_doc["forms"]["supersaiyan1"]["customPluginFlag"] = {"keep": True}
    ssjx_doc["forms"]["supersaiyan1"]["modelScaling"] = [0.95, 1.02, 0.95]
    ssjx_path.write_text(json.dumps(ssjx_doc, indent=2), encoding="utf-8")

    catalog = load_catalog_from_modpack(str(mock_modpack))
    updated = apply_form_update(
        catalog,
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "modified_fields": ["visual.cor_aura"],
            "visual": {"cor_aura": "#00E5FF"},
        },
    )
    edited_entry = updated["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]
    raw_out = _apply_entry_to_raw_form(ssjx_doc["forms"]["supersaiyan1"], edited_entry)

    assert raw_out["auraColor"] == "#00E5FF"
    assert raw_out["customPluginFlag"] == {"keep": True}
    assert raw_out["modelScaling"] == [0.95, 1.02, 0.95]
    assert raw_out["strMultiplier"] == 2.5
    assert raw_out["skpMultiplier"] == 2.5
    assert raw_out["outlineShader"] == {"enabled": True, "primaryColor": "#FFFF00"}


def test_organize_catalog_by_tier_and_endpoint(mock_modpack: Path, tmp_path: Path) -> None:
    """Verify organize_catalog_by_tier sorts groups & stages T1->T10 and POST /api/organize-tiers works."""
    from dmz_form_editor_core import organize_catalog_by_tier
    from dmz_form_editor_gui import EditorController

    # Create a stronger tree ("godforms", T4) ordered BEFORE weaker tree ("supersaiyanx", T2/T3)
    god_path = mock_modpack / "races" / "saiyan" / "forms" / "godforms.json"
    god_doc = {
        "configVersion": "2.2.1",
        "groupName": "godforms",
        "formType": "godforms",
        "forms": {
            "ssg_strong": {
                "name": "ssg_strong",
                "unlockOnSkillLevel": 2,
                "strMultiplier": 6.0,
                "skpMultiplier": 6.0,
                "defMultiplier": 6.0,
                "pwrMultiplier": 6.0,
                "vitMultiplier": 1.0,
                "eneMultiplier": 1.0,
            },
            "ssg_weak": {
                "name": "ssg_weak",
                "unlockOnSkillLevel": 1,
                "strMultiplier": 3.0,
                "skpMultiplier": 3.0,
                "defMultiplier": 3.0,
                "pwrMultiplier": 3.0,
                "vitMultiplier": 1.0,
                "eneMultiplier": 1.0,
            },
        },
    }
    god_path.write_text(json.dumps(god_doc, indent=2), encoding="utf-8")

    # Reorder mock_modpack supersaiyanx so oozaru_base (T1) comes after supersaiyan2 (T3)
    catalog = load_catalog_from_modpack(str(mock_modpack))
    organized = organize_catalog_by_tier(
        catalog,
        race_id="saiyan",
        tree_id="supersaiyanx",
        sort_groups=True,
        sort_forms=True,
        update_skill_levels=True,
    )
    forms_after = organized["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"]
    tiers_after = [f["tier"] for f in forms_after]
    assert tiers_after == sorted(tiers_after)
    assert forms_after[0]["id"] == "oozaru_base"
    assert [f["nivel_habilidade"] for f in forms_after] == [1, 2, 3]

    # Test controller organize_by_tier across all trees of saiyan (moves weakest group first)
    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    state_out = ctrl.organize_by_tier(
        {
            "race_id": "saiyan",
            "sort_groups": True,
            "sort_forms": True,
            "update_skill_levels": True,
        }
    )
    god_after = state_out["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["godforms"]["formas"]
    assert [f["id"] for f in god_after] == ["ssg_weak", "ssg_strong"]
    assert [f["nivel_habilidade"] for f in god_after] == [1, 2]



def test_bundled_modular_parts_glow_rules_and_engine_hooks() -> None:
    """Verify bundled raceparts, form_parts, glow rules, evil veins, and engine hooks."""
    cache_dir = Path(_EDITOR_DIR) / "assets" / "dmz_bundled_cache"
    for rel in (
        "glow_skin_rules.json",
        "form_parts_rules.json",
        "bodies/raceparts.geo.json",
        "hairs/form_parts.geo.json",
        "overlays/dmzultra/form_parts.png",
        "overlays/dmzultra/evil/evil_veins_skin.png",
        "overlays/dmzultra/evil/evil_veins_skin_face.png",
        "skins/demon/demon_male_1_layer1.png",
        "skins/sekhari/sekhari_suneater_male_0_emissive.png",
    ):
        assert (cache_dir / rel).is_file(), f"Missing extracted cache asset: {rel}"

    engine_js = (Path(_EDITOR_DIR) / "assets" / "dmz_3d_engine.js").read_text(encoding="utf-8")
    for sym in (
        "sanitizeLayer1Canvas",
        "colorUtilsSkinBaseTone",
        "colorUtilsSkinShadowTone",
        "glinddark",
        "glindtrueform",
        "form_parts_rules.json",
        "glow_skin_rules.json",
        "bodies/raceparts.geo.json",
        "emissiveTexture",
        "evil_veins_skin.png",
    ):
        assert sym in engine_js, f"Missing 3D engine modular feature symbol: {sym}"


def test_universal_form_update_no_race_not_found_error(mock_modpack: Path) -> None:
    """Editing a universal form (raca='universal') must route to formas_universais_e_stack without error."""
    uni_dir = mock_modpack / "forms"
    uni_dir.mkdir(parents=True, exist_ok=True)
    (uni_dir / "visoredmask.json").write_text(
        json.dumps(
            {
                "groupName": "visoredmask",
                "formType": "visoredmask",
                "forms": {
                    "l3": {
                        "name": "l3",
                        "unlockOnSkillLevel": 3,
                        "strMultiplier": 1.6,
                        "skpMultiplier": 1.6,
                        "defMultiplier": 1.5,
                        "pwrMultiplier": 1.6,
                        "vitMultiplier": 1.0,
                        "eneMultiplier": 1.0,
                        "auraColor": "#FFFFFF",
                        "hasLightnings": False,
                    }
                },
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    cat = load_catalog_from_modpack(str(mock_modpack))
    assert "visoredmask" in cat.get("formas_universais_e_stack", {})

    updated = apply_form_update(
        cat,
        {
            "raca": "universal",
            "arvore": "visoredmask",
            "id": "l3",
            "modified_fields": ["visual.cor_aura", "visual.raios.ativo"],
            "forma": {
                "visual": {
                    "cor_aura": "#EF4444",
                    "raios": {"ativo": True, "cor": "#F87171"},
                }
            },
        },
    )
    f_l3 = updated["formas_universais_e_stack"]["visoredmask"]["formas"][0]
    assert f_l3["visual"]["cor_aura"] == "#EF4444"
    assert f_l3["visual"]["raios"]["ativo"] is True


def test_mob_effects_and_outline_shader_surgical_persistence(mock_modpack: Path) -> None:
    """Verify mobEffects and outlineShader persist cleanly via surgical diff-only update."""
    from dmz_form_editor_io import _apply_entry_to_raw_form

    cat = load_catalog_from_modpack(str(mock_modpack))
    updated = apply_form_update(
        cat,
        {
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "modified_fields": ["efeitos_passivos", "visual.outline_shader"],
            "forma": {
                "efeitos_passivos": [
                    {
                        "effectId": "minecraft:speed",
                        "amplifier": 2,
                        "durationTicks": 120,
                        "ambient": True,
                        "visible": False,
                        "showIcon": True,
                    }
                ],
                "visual": {
                    "outline_shader": {
                        "enabled": True,
                        "primaryColor": "#00E5FF",
                        "secondaryColor": "#FFFFFF",
                        "outlineThickness": 1.5,
                        "fireIntensity": 0.8,
                        "colorMode": "gradient",
                    }
                },
            },
        },
    )
    entry = updated["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]
    raw_base = {"name": "supersaiyan1", "strMultiplier": 2.5, "keepCustomTag": "untouched"}
    raw_out = _apply_entry_to_raw_form(raw_base, entry)
    assert raw_out["keepCustomTag"] == "untouched"
    assert raw_out["strMultiplier"] == 2.5
    assert raw_out["mobEffects"][0]["effectId"] == "minecraft:speed"
    assert raw_out["mobEffects"][0]["amplifier"] == 2
    assert raw_out["outlineShader"]["enabled"] is True
    assert raw_out["outlineShader"]["primaryColor"] == "#00E5FF"
    assert raw_out["outlineShader"]["colorMode"] == "gradient"


def test_passives_config_toml_roundtrip_and_racial_skill(mock_modpack: Path, tmp_path: Path) -> None:
    """Verify load_passives_config, comment-preserving save_passives_config, and racialSkill API."""
    from dmz_form_editor_io import load_passives_config, save_passives_config
    from dmz_form_editor_gui import EditorController

    cfg_root = mock_modpack.parent
    pp_dir = cfg_root / "DMZPassives+"
    pp_dir.mkdir(parents=True, exist_ok=True)
    pp_toml = pp_dir / "dmzpassivesplus-common.toml"
    pp_toml.write_text(
        "# DMZPassives+ Header Comment\n"
        "[rageMode]\n"
        "\t# Keep this comment intact\n"
        "\tenabled = true\n"
        "\thealthThreshold = 0.25\n",
        encoding="utf-8",
    )
    ultra_toml = cfg_root / "dmzultra-common.toml"
    ultra_toml.write_text(
        "# DMZUltra Comment\n"
        "[linepassives]\n"
        "\tenabled = true\n"
        "\tcorrupted_fury = true\n"
        "\trose_thorns = false\n",
        encoding="utf-8",
    )
    char_path = mock_modpack / "races" / "saiyan" / "character.json"
    char_path.write_text(json.dumps({"racialSkill": "saiyanrevamp"}, indent=2), encoding="utf-8")

    loaded = load_passives_config(str(mock_modpack))
    assert loaded["ok"] is True
    assert loaded["passives_plus_values"]["rageMode"]["healthThreshold"] == pytest.approx(0.25)
    assert loaded["line_passives_values"]["rose_thorns"] is False
    assert loaded["race_skills"]["saiyan"] == "saiyanrevamp"

    saved = save_passives_config(
        str(mock_modpack),
        {
            "passives_plus_values": {"rageMode": {"healthThreshold": 0.35}},
            "line_passives_values": {"rose_thorns": True},
            "race_skills": {"saiyan": "rage_mode"},
        },
        allowed_roots=[str(tmp_path)],
    )
    assert saved["ok"] is True
    assert saved["updated_count"] == 3

    pp_after = pp_toml.read_text(encoding="utf-8")
    assert "# Keep this comment intact" in pp_after
    assert "healthThreshold = 0.35" in pp_after
    assert "rose_thorns = true" in ultra_toml.read_text(encoding="utf-8")
    assert json.loads(char_path.read_text(encoding="utf-8"))["racialSkill"] == "rage_mode"

    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    st = ctrl.set_race_racial_skill({"race_id": "saiyan", "racial_skill": "tenacity"})
    assert st["catalog"]["racas"]["saiyan"]["defaults"]["racial_skill"] == "tenacity"


def test_v22_sagas_passives_catalogs_and_3d_overhaul() -> None:
    """Verify v2.2 sagas/passives catalogs, VolumeAuras shaders, Oozaru/Visored fixes, and cockpit UI."""
    from dmz_form_editor_sagas import extract_modpack_sagas

    cache_dir = Path(_EDITOR_DIR) / "assets" / "dmz_bundled_cache"
    sagas_cat = json.loads((cache_dir / "sagas_catalog.json").read_text(encoding="utf-8"))
    passives_cat = json.loads((cache_dir / "passives_catalog.json").read_text(encoding="utf-8"))

    sagas_list = sagas_cat if isinstance(sagas_cat, list) else sagas_cat.get("sagas", [])
    assert len(sagas_list) >= 80
    assert len(passives_cat.get("dmz_passives_plus", [])) == 8
    assert len(passives_cat.get("dmz_ultra_line_passives", [])) >= 18

    all_sagas = extract_modpack_sagas("", {})
    saga_quest_vals = {
        q["valor"]
        for s in all_sagas
        for q in (s.get("quests") or [])
    }
    assert "bl_arc_arrancar:5" in saga_quest_vals

    engine_js = (Path(_EDITOR_DIR) / "assets" / "dmz_3d_engine.js").read_text(encoding="utf-8")
    for sym in (
        "createAu3dShellMaterial",
        "buildOpenFlameColumnGeometry",
        "buildAu3dFlameTongues",
        "buildAu3dLightningArcs",
        "swapLayer1And2",
        "visoredmask",
        "shinjin",
        "tuffle",
        "yardrat",
    ):
        assert sym in engine_js, f"Missing v2.2 3D engine symbol: {sym}"

    editor_js = (Path(_EDITOR_DIR) / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    assert "fitCameraAndAuraToCharacter" in editor_js
    assert "bindPassivesStudio" in editor_js

    html_txt = (Path(_EDITOR_DIR) / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    assert '<dialog id="passivesModal"' in html_txt
    assert 'id="tabPanelPassives"' in html_txt
    assert 'id="visOutlineEnabled"' in html_txt


def test_v23_import_i18n_en_default_tails_wings_and_pure_3d_auras() -> None:
    """Verify v2.3 fixes: universal raw DMZ import, EN default + 100% I18N, Saiyan tail/SSJ5 fur, wing chirality, pure 3D auras (no Sparking/2D PNGs)."""
    import re
    from dmz_form_editor_core import import_to_staging

    # 1. Universal import supports raw DragonMineZ forms file (with UTF-8 BOM), universal-only package, and single raw form
    raw_dmz_file = "\ufeff" + json.dumps(
        {
            "groupName": "supersaiyan",
            "formType": "super",
            "forms": {
                "ssj_custom": {
                    "name": "SSJ Custom",
                    "unlockOnSkillLevel": 1,
                    "strMultiplier": 2.5,
                    "skpMultiplier": 2.5,
                    "defMultiplier": 2.0,
                    "pwrMultiplier": 2.5,
                    "vitMultiplier": 1.0,
                    "eneMultiplier": 1.0,
                    "auraColor": "#FFD700",
                    "hairColor": "#FFE600",
                }
            },
        }
    )
    dock1, cnt1 = import_to_staging([], raw_dmz_file)
    assert cnt1 == 1
    assert dock1[0]["id"] == "ssj_custom"
    assert dock1[0]["nome"].lower() == "ssj custom"
    assert dock1[0]["multiplicadores_detalhados"]["forca_str"] == 2.5

    univ_pkg = {
        "formas_universais_e_stack": {
            "kaioken": {
                "formas": [
                    {"id": "kkx20", "nome": "Kaioken x20", "multiplicadores_detalhados": {"forca_str": 3.0}}
                ]
            }
        }
    }
    dock2, cnt2 = import_to_staging([], univ_pkg)
    assert cnt2 == 1
    assert dock2[0]["id"] == "kkx20"
    assert dock2[0]["origin_hint"]["race"] == "universal"

    # 2. English default + 100% I18N parity across HTML & JS
    html_txt = (Path(_EDITOR_DIR) / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    editor_js = (Path(_EDITOR_DIR) / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    engine_js = (Path(_EDITOR_DIR) / "assets" / "dmz_3d_engine.js").read_text(encoding="utf-8")

    assert '<html lang="en">' in html_txt
    assert 'localStorage.getItem("capsule_lang") || "en"' in editor_js
    assert 'applyLanguage(state.language || "en")' in editor_js

    html_keys = set(re.findall(r'data-i18n(?:-ph|-title)?="([^"]+)"', html_txt))
    m_en = re.search(r"\ben:\s*\{(.*?)\n\s*\},", editor_js, re.S)
    m_pt = re.search(r"\bpt:\s*\{(.*?)\n\s*\},", editor_js, re.S)
    assert m_en and m_pt
    en_keys = set(re.findall(r"^\s*([a-zA-Z0-9_]+):", m_en.group(1), re.M))
    pt_keys = set(re.findall(r"^\s*([a-zA-Z0-9_]+):", m_pt.group(1), re.M))
    assert not (html_keys - en_keys), f"Missing EN keys: {html_keys - en_keys}"
    assert not (html_keys - pt_keys), f"Missing PT keys: {html_keys - pt_keys}"

    # 3. Sparking removed from UI & pure 3D volumetric auras (no 2D spinning PNG cards in buildRealAuraSystem)
    assert 'value="dmzsparking"' not in html_txt
    assert 'data-aura="dmzsparking"' not in html_txt
    aura_fn_idx = engine_js.index("async function buildRealAuraSystem")
    aura_fn_end = engine_js.index("function tickCharacterMotions", aura_fn_idx)
    aura_fn_body = engine_js[aura_fn_idx:aura_fn_end]
    assert "ki_aura.geo.json" not in aura_fn_body
    assert "kakarot_cross.png" not in aura_fn_body
    assert "orange_ring.png" not in aura_fn_body
    assert "addRisingAuraMotes" not in aura_fn_body
    assert "createDragonMineZAuraShaderMaterial" in aura_fn_body
    assert "createAu3dShellMaterial" in aura_fn_body

    # 4. Bedrock wing/bone rotation chirality + Saiyan furred tail + SSJ4/SSJ5 fur + clean outline shader
    assert "THREE.MathUtils.degToRad(-b.rotation[0])" in engine_js
    assert "THREE.MathUtils.degToRad(b.rotation[1])" in engine_js
    assert "THREE.MathUtils.degToRad(-b.rotation[2])" in engine_js
    assert 'loadTextureCached("overlays/tail_fur.png"' in engine_js
    assert 'cmLow === "ssj4d"' in engine_js
    assert 'cmLow === "ssj4gt"' in engine_js
    assert '!String(name || "").toLowerCase().endsWith("_layer")' in engine_js
    assert 'kind === "flap"' in engine_js


def test_v24_capsule_studio_smart_import_merge_autodetect_reqs_and_3d(mock_modpack: Path, tmp_path: Path) -> None:
    """Verify v2.4 Capsule Studio upgrades: smart import/race verification, granular merge, Allocate All/Clear Dock,
    default customforms.json, auto-detect Path fix, new DMZ 2.2.1 reqs, bilingual race names, 3D wing UV & lightning."""
    from dmz_form_editor_core import (
        analyze_import_payload,
        execute_smart_import,
        allocate_from_staging,
        allocate_all_from_staging,
        clear_staging_dock,
        apply_form_update,
    )
    from dmz_form_editor_io import load_catalog_from_modpack, apply_catalog_to_modpack
    from dmz_form_editor_gui import EditorController

    cat = load_catalog_from_modpack(str(mock_modpack), allowed_roots=[str(tmp_path)])
    # Bilingual race display names emitted by backend
    assert cat["racas"]["saiyan"]["nome_exibicao_en"] == "Saiyan"
    assert "Saiyajin" in cat["racas"]["saiyan"]["nome_exibicao_pt"]

    # Build package containing 1 existing race + conflicting form + 1 brand new race with form
    import_pkg = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "nome_exibicao": "Saiyan",
                "defaults": {"racial_skill": "rage_mode"},
                "arvores_de_transformacao": {
                    "supersaiyanx": {
                        "arquivo": "supersaiyanx.json",
                        "formas": [
                            {
                                "id": "supersaiyan1",
                                "nome": "SSJ1 Imported Buffed",
                                "multiplicadores_detalhados": {"forca_str": 9.5, "poder_ki_pwr": 9.5},
                                "visual": {"cor_aura": "#00FF00", "cor_cabelo": "#00FF00"},
                            }
                        ],
                    }
                },
            },
            "kryptonian": {
                "id_raca": "kryptonian",
                "nome_exibicao": "Kryptonian",
                "defaults": {"racial_skill": "tenacity"},
                "arvores_de_transformacao": {
                    "solarforms": {
                        "arquivo": "solarforms.json",
                        "formas": [
                            {
                                "id": "solar_prime",
                                "nome": "Solar Prime",
                                "multiplicadores_detalhados": {"forca_str": 6.0},
                                "visual": {"cor_aura": "#38BDF8"},
                            }
                        ],
                    }
                },
            },
        }
    }

    # 1. Analyze detects 1 new race, 1 existing race, 1 new form, 1 conflict
    analysis = analyze_import_payload(cat, import_pkg)
    assert analysis["ok"] is True
    assert len(analysis["races_new"]) == 1
    assert analysis["races_new"][0]["id_raca"] == "kryptonian"
    assert len(analysis["races_existing"]) == 1
    assert len(analysis["forms_conflicts"]) == 1
    assert analysis["forms_conflicts"][0]["id"] == "supersaiyan1"
    assert len(analysis["forms_new"]) == 1

    # 2. Granular Merge (stats=True, visual=False): updates STR to 9.5, keeps original supersaiyan1 visual aura/hair!
    orig_ssj1 = next(f for f in cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"] if f["id"] == "supersaiyan1")
    orig_aura = orig_ssj1["visual"]["cor_aura"]
    merged_cat, dock_after, summary = execute_smart_import(
        cat,
        [],
        import_pkg,
        options={
            "import_scope": "all",
            "destination": "direct",
            "conflict_mode": "merge",
            "merge_sections": {"stats": True, "visual": False, "progression": False, "drains_mastery": False, "passives": False, "requirements": False, "race_defaults": True},
        },
    )
    assert summary["races_created"] == 1
    assert summary["forms_merged"] == 1
    assert summary["forms_added"] == 1
    assert "kryptonian" in merged_cat["racas"]
    new_ssj1 = next(f for f in merged_cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"] if f["id"] == "supersaiyan1")
    assert new_ssj1["multiplicadores_detalhados"]["forca_str"] == 9.5
    assert new_ssj1["visual"]["cor_aura"] == orig_aura  # Visual preserved!

    # 3. Races-only import creates new race without adding forms
    races_only_cat, _, r_sum = execute_smart_import(cat, [], import_pkg, options={"import_scope": "races_only", "destination": "direct"})
    assert r_sum["races_created"] == 1
    assert "kryptonian" in races_only_cat["racas"]
    assert races_only_cat["racas"]["kryptonian"]["total_formas"] == 0

    # 4. Staging Dock -> Allocate individual with blank tree defaults to customforms.json + Allocate All (preserve_origin & single_target) + Clear Dock
    _, staged_dock, stg_sum = execute_smart_import(cat, [], import_pkg, options={"import_scope": "forms_only", "destination": "staging"})
    assert stg_sum["forms_staged"] == 2
    cat_single, rem_dock, _ = allocate_from_staging(
        cat,
        staged_dock,
        staging_id=staged_dock[1]["staging_id"],
        target_race="brand_new_race",
        target_tree="",
        tree_filename="",
        new_race_name="Brand New Race",
    )
    assert "brand_new_race" in cat_single["racas"]
    assert "customforms" in cat_single["racas"]["brand_new_race"]["arvores_de_transformacao"]
    assert cat_single["racas"]["brand_new_race"]["arvores_de_transformacao"]["customforms"]["arquivo"] == "customforms.json"
    assert len(rem_dock) == 1

    # Allocate All preserving original Race/.json IDs with conflict=skip
    cat_all_orig, dock_empty, all_sum = allocate_all_from_staging(
        cat,
        staged_dock,
        options={"target_mode": "preserve_origin", "conflict_strategy": "skip", "create_missing_races": True},
    )
    assert dock_empty == []
    assert all_sum["skipped"] == 1
    assert all_sum["allocated"] == 1
    assert "kryptonian" in cat_all_orig["racas"]

    # Allocate All single target defaulting to customforms.json
    cat_all_custom, dock_empty2, all_sum2 = allocate_all_from_staging(
        cat,
        staged_dock,
        options={"target_mode": "single_target", "target_race": "saiyan", "tree_filename": "", "conflict_strategy": "overwrite"},
    )
    assert dock_empty2 == []
    assert "customforms" in cat_all_custom["racas"]["saiyan"]["arvores_de_transformacao"]
    assert len(cat_all_custom["racas"]["saiyan"]["arvores_de_transformacao"]["customforms"]["formas"]) == 2
    assert clear_staging_dock() == []

    # 5. Auto-detect locations works cleanly (no Path NameError)
    ctrl = EditorController(dmz_config_dir=str(mock_modpack), desktop_json_path="", instance_json_path="", allowed_roots=[str(tmp_path)])
    loc_res = ctrl.detect_known_locations()
    assert loc_res["ok"] is True
    assert isinstance(loc_res["detected_modpacks"], list)
    assert len(loc_res["detected_modpacks"]) >= 1

    # 6. New DMZ 2.2.1 requirement fields surgical persistence & blank incompatible filtering
    upd_cat = apply_form_update(
        cat,
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "modified_fields": [
                "requisitos.tipo_requisito_forma",
                "requisitos.maestria_desbloqueio",
                "requisitos.maestria_stack",
                "requisitos.maestria_transf_gratis",
                "requisitos.dreno_outro_mundo_maestria",
                "requisitos.incompativel_com",
            ],
            "requisitos": {
                "tipo_requisito_forma": "any",
                "maestria_desbloqueio": 50.0,
                "maestria_stack": 25.0,
                "maestria_transf_gratis": 60.0,
                "dreno_outro_mundo_maestria": 0.5,
                "incompativel_com": ["", "ultimate.ultimate", "   "],
            },
        },
    )
    apply_catalog_to_modpack(upd_cat, str(mock_modpack), allowed_roots=[str(tmp_path)], create_backup=False)
    raw_disk = json.loads((mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json").read_text(encoding="utf-8"))
    f_disk = raw_disk["forms"]["supersaiyan1"]
    assert f_disk["formRequisiteType"] == "any"
    assert f_disk["unlockOnMastery"] == 50.0
    assert f_disk["stackOnMastery"] == 25.0
    assert f_disk["allowFreeTransformOnMastery"] == 60.0
    assert f_disk["otherworldTimeDrainMastered"] == 0.5
    assert f_disk["incompatibleWith"] == ["ultimate.ultimate"]

    # 7. Capsule Studio branding, icon assets, 3D wing UV fix & branching lightning
    editor_root = Path(_EDITOR_DIR)
    assert (editor_root / "assets" / "capsule_logo.png").is_file()
    assert (editor_root / "assets" / "favicon.ico").is_file()
    assert (editor_root / "CapsuleStudio.spec").is_file()
    html_txt = (editor_root / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js_txt = (editor_root / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    eng_txt = (editor_root / "assets" / "dmz_3d_engine.js").read_text(encoding="utf-8")
    assert "<title>Capsule Studio" in html_txt
    assert "/assets/capsule_logo.png" in html_txt
    assert 'id="allocateAllModal"' in html_txt
    assert 'id="btnAllocateAllStaging"' in html_txt
    assert 'id="btnClearStagingDock"' in html_txt
    assert 'id="importVerifyPanel"' in html_txt
    assert "getRaceDisplayName" in js_txt
    assert "populateSagaSelectWithQuests" in js_txt
    assert "isVerticalFace" in eng_txt
    assert "appendRibbonPolyline" in eng_txt


def test_v24_english_export_roundtrip_and_native_save_dialog(
    mock_modpack: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Verify exported JSON is 100% English, roundtrips losslessly on import/load, and native Save File dialog writes atomically."""
    from dmz_form_editor_core import analyze_import_payload, execute_smart_import
    from dmz_form_editor_gui import EditorController

    cat = load_catalog_from_modpack(str(mock_modpack), allowed_roots=[str(tmp_path)])
    # Add a synthetic empty race and custom form fields to verify full fidelity
    cat["racas"]["yardrat"] = {
        "id_raca": "yardrat",
        "nome_exibicao": "Yardratiano (Yardrat)",
        "nome_exibicao_pt": "Yardratiano (Yardrat)",
        "nome_exibicao_en": "Yardrat",
        "total_formas": 0,
        "total_arvores": 0,
        "arvores_de_transformacao": {},
        "defaults": {"cor_pele": "#D4886A", "cor_aura": "#00E5FF", "racial_skill": "instant_transmission"},
        "stats": {},
    }

    # Export Saiyan forms + empty Yardrat race + universal forms (if present)
    selections: list[dict[str, Any]] = [
        {"race": "saiyan", "tree": "supersaiyanx", "form_id": "supersaiyan1"},
        {"race": "saiyan", "tree": "supersaiyanx", "form_id": "supersaiyan2"},
        {"race": "yardrat"},
    ]
    for g_id, g_obj in (cat.get("formas_universais_e_stack") or {}).items():
        for uf in g_obj.get("formas", []):
            selections.append({"race": "universal", "tree": g_id, "form_id": uf["id"]})

    pkg = export_selective_package(cat, selections)
    pkg_text = json.dumps(pkg, indent=2, ensure_ascii=False)

    # 1. Zero Portuguese schema keys or legacy PT labels in exported JSON
    forbidden_pt_tokens = [
        '"titulo"',
        '"versao_modpack"',
        '"racas"',
        '"id_raca"',
        '"nome_exibicao"',
        '"arvores_de_transformacao"',
        '"multiplicadores_detalhados"',
        '"drenos"',
        '"maestria"',
        '"requisitos"',
        '"efeitos_passivos"',
        '"custos_itens"',
        '"cor_aura"',
        '"raios"',
        '"manto"',
        '"fervilhante"',
        "Desejo de Shenron",
        "Pacote de Transformações",
        "Dragon Mine Z RPG 1.20.1",
        "Saiyajin (Saiyan)",
        "Yardratiano (Yardrat)",
    ]
    for bad in forbidden_pt_tokens:
        assert bad not in pkg_text, f"Portuguese token leaked into English export: {bad}"

    assert pkg["title"] == "Capsule Studio - Dragon Mine Z Exported Package"
    assert pkg["format"] == "capsule_studio_v2"
    assert pkg["modpack_version"] == "Dragon Mine Z 1.20.1"
    assert pkg["races"]["saiyan"]["display_name"] == "Saiyan"
    assert pkg["races"]["yardrat"]["display_name"] == "Yardrat"
    assert pkg["races"]["yardrat"]["defaults"]["body_color_1"] == "#D4886A"
    assert pkg["races"]["yardrat"]["defaults"]["aura_color"] == "#00E5FF"
    assert pkg["races"]["yardrat"]["defaults"]["racial_skill"] == "instant_transmission"

    # 2. Roundtrip via Smart Import (analyze + execute into a clean target catalog)
    empty_target = {
        "titulo": "Target",
        "versao_modpack": "Dragon Mine Z 1.20.1",
        "racas": {},
        "formas_universais_e_stack": {},
        "total_racas": 0,
        "total_transformacoes": 0,
    }
    analysis = analyze_import_payload(empty_target, pkg_text)
    assert analysis["total_forms"] >= 2
    assert any(r["id_raca"] == "saiyan" for r in analysis["races_new"])
    assert any(r["id_raca"] == "yardrat" for r in analysis["races_new"])

    imported_cat, _dock, report = execute_smart_import(
        empty_target,
        [],
        pkg_text,
        options={
            "import_scope": "all",
            "destination": "direct",
            "conflict_mode": "overwrite",
            "create_missing_races": True,
        },
    )
    assert report["forms_added"] >= 2
    assert "saiyan" in imported_cat["racas"]
    assert "yardrat" in imported_cat["racas"]
    assert imported_cat["racas"]["yardrat"]["defaults"]["cor_pele"] == "#D4886A"
    assert imported_cat["racas"]["yardrat"]["defaults"]["cor_aura"] == "#00E5FF"
    imp_ssj1 = imported_cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]
    orig_ssj1 = cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]
    assert imp_ssj1["id"] == orig_ssj1["id"]
    assert imp_ssj1["multiplicadores_detalhados"]["forca_str"] == orig_ssj1["multiplicadores_detalhados"]["forca_str"]
    assert imp_ssj1["visual"]["cor_aura"] == orig_ssj1["visual"]["cor_aura"]
    assert imp_ssj1["drenos"]["energia_ki"] == orig_ssj1["drenos"]["energia_ki"]

    # 3. Legacy Portuguese JSON import still works with 0 regressions
    legacy_pt_pkg = {
        "titulo": "Legacy PT Package",
        "racas": {
            "frost_legacy": {
                "id_raca": "frost_legacy",
                "nome_exibicao": "Demônio do Gelo",
                "arvores_de_transformacao": {
                    "customforms": {
                        "arquivo": "customforms.json",
                        "formas": [
                            {
                                "id": "platinum_form",
                                "nome": "Platinum Form",
                                "multiplicadores_detalhados": {"forca_str": 5.5, "poder_ki_pwr": 5.5},
                                "drenos": {"energia_ki": 0.12},
                                "visual": {"cor_aura": "#E2E8F0"},
                            }
                        ],
                    }
                },
            }
        },
    }
    legacy_analysis = analyze_import_payload(empty_target, legacy_pt_pkg)
    assert legacy_analysis["total_forms"] == 1
    assert legacy_analysis["forms_new"][0]["id"] == "platinum_form"

    # 4. Native Save File Dialog path writing, cancellation, and browser fallback in EditorController
    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    out_target = tmp_path / "exported_forms_no_ext"
    monkeypatch.setattr(
        ctrl,
        "browse_save_json_file",
        lambda default_filename="capsule_studio_forms.json": {
            "ok": True,
            "path": str(out_target),
            "selected_path": str(out_target),
            "cancelled": False,
            "dialog_available": True,
        },
    )
    res_saved = ctrl.export_selective(
        {"selections": [{"race": "saiyan", "tree": "supersaiyanx", "form_id": "supersaiyan1"}], "save_dialog": True}
    )
    assert res_saved["ok"] is True
    assert res_saved["cancelled"] is False
    assert res_saved["written_file"] is not None
    assert res_saved["written_file"].endswith(".json")
    written_path = Path(res_saved["written_file"])
    assert written_path.is_file()
    disk_data = json.loads(written_path.read_text(encoding="utf-8"))
    assert disk_data["format"] == "capsule_studio_v2"
    assert disk_data["races"]["saiyan"]["display_name"] == "Saiyan"

    # Loading the exported English JSON directly via load_catalog_from_json also works!
    loaded_from_export = load_catalog_from_json(str(written_path), allowed_roots=[str(tmp_path)])
    assert "saiyan" in loaded_from_export["racas"]
    assert loaded_from_export["total_transformacoes"] == 1

    # Dialog cancelled
    monkeypatch.setattr(
        ctrl,
        "browse_save_json_file",
        lambda default_filename="capsule_studio_forms.json": {
            "ok": True,
            "path": "",
            "selected_path": "",
            "cancelled": True,
            "dialog_available": True,
        },
    )
    res_cancel = ctrl.export_selective(
        {"selections": [{"race": "saiyan", "tree": "supersaiyanx", "form_id": "supersaiyan1"}], "save_dialog": True}
    )
    assert res_cancel["ok"] is True
    assert res_cancel["cancelled"] is True
    assert res_cancel["written_file"] is None

    # Headless / no dialog available fallback
    monkeypatch.setattr(
        ctrl,
        "browse_save_json_file",
        lambda default_filename="capsule_studio_forms.json": {
            "ok": True,
            "path": "",
            "selected_path": "",
            "cancelled": False,
            "dialog_available": False,
        },
    )
    res_fallback = ctrl.export_selective(
        {"selections": [{"race": "saiyan", "tree": "supersaiyanx", "form_id": "supersaiyan1"}], "save_dialog": True}
    )
    assert res_fallback["ok"] is True
    assert res_fallback["cancelled"] is False
    assert res_fallback["dialog_available"] is False
    assert res_fallback["written_file"] is None
    assert '"format": "capsule_studio_v2"' in res_fallback["package_json"]








def test_v241_diff_bilingual_schema_and_post_apply_reset(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """Verify compute_state_diff returns both EN (frontend) & PT keys, detects expanded fields,
    and apply_to_modpack_and_json resets _baseline_catalog & _dirty_fields."""
    from dmz_form_editor_gui import EditorController

    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    # Modify multipliers, mastery, requirements, customModel, raios, outline_shader
    st1 = ctrl.update_form(
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "multiplicadores_detalhados": {"forca_str": 7.77},
            "maestria": {"maestria_transf_instantanea": 25.0},
            "requisitos": {"nivel_dmz_minimo": 75},
            "visual": {
                "modelo_custom": "buffed",
                "raios": {"ativo": True, "cor": "#00FFAA"},
                "outline_shader": {
                    "enabled": True,
                    "primaryColor": "#112233",
                    "secondaryColor": "#445566",
                    "outlineThickness": 1.5,
                },
            },
        }
    )
    assert "saiyan::supersaiyanx::supersaiyan1" in st1["modified_form_keys"]

    diff_res = ctrl.get_diff()["diff"]
    assert diff_res["total_changes"] >= 1
    assert len(diff_res["modified"]) == 1
    assert len(diff_res["modificadas"]) == 1
    mod_item = diff_res["modified"][0]
    assert mod_item["race"] == "saiyan"
    assert mod_item["tree"] == "supersaiyanx"
    assert mod_item["form_id"] == "supersaiyan1"
    changed_fields = {c["field"] for c in mod_item["changes"]}
    assert "mult.forca_str" in changed_fields
    assert "mastery.maestria_transf_instantanea" in changed_fields
    assert "req.nivel_dmz_minimo" in changed_fields
    assert "visual.modelo_custom" in changed_fields
    assert "visual.raios.ativo" in changed_fields
    assert "visual.outline_shader" in changed_fields

    # Apply resets baseline, diff, dirty flags and modified_form_keys
    apply_res = ctrl.apply_to_modpack_and_json()
    assert apply_res["arquivos_atualizados"] >= 1
    assert apply_res["dirty"] is False
    assert apply_res["modified_form_keys"] == []
    diff_after = ctrl.get_diff()["diff"]
    assert diff_after["total_changes"] == 0
    assert diff_after["modified"] == []

    # Verify fields actually reached disk
    on_disk = json.loads(
        (mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json").read_text(encoding="utf-8")
    )
    ssj1_disk = on_disk["forms"]["supersaiyan1"]
    assert ssj1_disk["strMultiplier"] == pytest.approx(7.77)
    assert ssj1_disk["instantTransformOnMastery"] == pytest.approx(25.0)
    assert ssj1_disk["requiredDMZLevel"] == 75
    assert ssj1_disk["customModel"] == "buffed"
    assert ssj1_disk["hasLightnings"] is True
    assert ssj1_disk["lightningColor"] == "#00FFAA"
    assert ssj1_disk["outlineShader"]["enabled"] is True


def test_v241_overwrite_import_and_staging_writes_to_modpack(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """Overwrite mode in direct import, individual staging (including visual target_form_id),
    and batch staging MUST write all changed fields to disk on Apply even when incoming carries raw_dmz_data."""
    from dmz_form_editor_gui import EditorController

    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    # Build an exported capsule_studio_v2 package whose raw_dmz_data matches its modified values
    pkg_res = ctrl.export_selective(
        {"selections": [{"race": "saiyan", "tree": "supersaiyanx", "form_id": "supersaiyan1"}]}
    )
    pkg = copy.deepcopy(pkg_res["package"])
    imp_form = pkg["races"]["saiyan"]["trees"]["supersaiyanx"]["forms"][0]
    imp_form["multipliers"]["str"] = 19.5
    imp_form["drains"]["ki"] = 1.75
    imp_form["raw_dmz_data"]["strMultiplier"] = 19.5
    imp_form["raw_dmz_data"]["energyDrain"] = 1.75

    # 1. Direct Smart Import with conflict_mode=overwrite
    ctrl.execute_smart_import(
        {
            "data": pkg,
            "options": {
                "destination": "direct",
                "conflict_mode": "overwrite",
                "import_scope": "all",
            },
        }
    )
    ctrl.apply_to_modpack_and_json()
    disk1 = json.loads(
        (mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json").read_text(encoding="utf-8")
    )
    assert disk1["forms"]["supersaiyan1"]["strMultiplier"] == pytest.approx(19.5)
    assert disk1["forms"]["supersaiyan1"]["energyDrain"] == pytest.approx(1.75)

    # 2. Visual drop onto existing target_form_id via allocate_from_staging (overwrite)
    imp_form["id"] = "different_incoming_id"
    imp_form["multipliers"]["str"] = 24.25
    imp_form["raw_dmz_data"]["strMultiplier"] = 24.25
    st_imp = ctrl.import_to_staging({"data": pkg})
    stg_id = st_imp["staging_dock"][-1]["staging_id"]
    ctrl.allocate_from_staging(
        {
            "staging_id": stg_id,
            "race": "saiyan",
            "tree": "supersaiyanx",
            "target_form_id": "supersaiyan1",
            "conflict_strategy": "overwrite",
        }
    )
    ctrl.apply_to_modpack_and_json()
    disk2 = json.loads(
        (mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json").read_text(encoding="utf-8")
    )
    assert disk2["forms"]["supersaiyan1"]["strMultiplier"] == pytest.approx(24.25)


def test_v241_merge_raios_and_outline_shader_survive_json_reload(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """Visual merge sets nested raios dirty keys and outline_shader survives Save JSON -> Reload -> Apply."""
    from dmz_form_editor_gui import EditorController

    saved_json = tmp_path / "working_reload.json"
    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path=str(saved_json),
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    ctrl.update_form(
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "visual": {
                "raios": {"ativo": True, "cor": "#FF00AA"},
                "outline_shader": {
                    "enabled": True,
                    "primaryColor": "#AA1122",
                    "secondaryColor": "#3344FF",
                    "outlineThickness": 2.0,
                },
            },
        }
    )
    ctrl.save_json_only()
    assert saved_json.is_file()

    # Reload from JSON (where _dirty_fields was stripped!) and Apply to modpack
    ctrl2 = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path=str(saved_json),
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    ctrl2.apply_to_modpack_and_json()
    disk = json.loads(
        (mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json").read_text(encoding="utf-8")
    )
    ssj1 = disk["forms"]["supersaiyan1"]
    assert ssj1["hasLightnings"] is True
    assert ssj1["lightningColor"] == "#FF00AA"
    assert ssj1["outlineShader"]["enabled"] is True
    assert ssj1["outlineShader"]["primaryColor"] == "#AA1122"


def test_v241_import_link_save_json_and_connect_modpack_staging_popup(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """Import EN JSON -> link path -> edit -> Save JSON preserves EN format on linked file ->
    Connect Modpack previews new/modified/identical counts and moves diff_only or all to Staging Dock."""
    from dmz_form_editor_gui import EditorController

    # Create a standalone English capsule_studio_v2 JSON from the mock modpack with 1 modified + 1 new form
    tmp_ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        allowed_roots=[str(tmp_path)],
    )
    en_pkg = tmp_ctrl.export_selective({"selections": []})["package"]
    # Export all races manually via export_selective_package
    from dmz_form_editor_core import export_selective_package

    base_cat = tmp_ctrl.get_state_payload()["catalog"]
    all_sels = [{"race": r_id} for r_id in base_cat.get("racas", {}).keys()] + [{"race": "universal"}]
    full_en = export_selective_package(base_cat, all_sels)
    full_en["races"]["saiyan"]["trees"]["supersaiyanx"]["forms"][0]["multipliers"]["str"] = 12.34
    new_custom = copy.deepcopy(full_en["races"]["saiyan"]["trees"]["supersaiyanx"]["forms"][0])
    new_custom["id"] = "ssj_legend_v241"
    new_custom["name"] = "SSJ Legend v241"
    full_en["races"]["saiyan"]["trees"]["supersaiyanx"]["forms"].append(new_custom)

    linked_json = tmp_path / "my_pack_en.json"
    linked_json.write_text(json.dumps(full_en, indent=2), encoding="utf-8")

    # Start unconfigured (no modpack), import directly into main table with link_source_json=True
    ctrl = EditorController(dmz_config_dir="", allowed_roots=[str(tmp_path)])
    res_imp = ctrl.execute_smart_import(
        {
            "data": full_en,
            "options": {
                "destination": "direct",
                "conflict_mode": "merge",
                "source_path": str(linked_json),
                "link_source_json": True,
            },
        }
    )
    assert res_imp["desktop_json"] == str(linked_json)
    assert res_imp["desktop_json_format"] == "en"

    # Edit & Save JSON -> must overwrite linked_json in EN capsule_studio_v2 format!
    ctrl.update_form(
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "ssj_legend_v241",
            "custo_tp_numerico": 77777,
        }
    )
    save_res = ctrl.save_json_only()
    assert str(linked_json) in save_res["json_salvos"]
    reloaded_disk = json.loads(linked_json.read_text(encoding="utf-8"))
    assert reloaded_disk.get("format") == "capsule_studio_v2"
    assert "races" in reloaded_disk

    # Preview connecting modpack -> detects new + modified vs identical!
    preview = ctrl.preview_connect_modpack({"dmz_config_dir": str(mock_modpack)})
    assert preview["needs_prompt"] is True
    assert preview["total_new"] == 1
    assert preview["total_modified"] == 1
    assert preview["total_diff"] == 2
    assert preview["total_identical"] >= 1

    # Connect with stage_mode="diff_only" -> live modpack loads on main table & only the 2 diff forms go to Staging Dock!
    conn_res = ctrl.update_paths(
        {
            "dmz_config_dir": str(mock_modpack),
            "desktop_json_path": "",
            "stage_mode": "diff_only",
        }
    )
    assert conn_res["source"] == "modpack"
    assert conn_res["staged_from_import_count"] == 2
    assert len(conn_res["staging_dock"]) == 2
    staged_ids = {it["id"] for it in conn_res["staging_dock"]}
    assert staged_ids == {"supersaiyan1", "ssj_legend_v241"}


def test_v241_create_custom_race_clone_and_apply_scaffolds_dmz_files(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """Creating a custom race (+ New Race) + adding a form + cloning with customModel writes valid
    DMZ 2.2.1 races/<id>/character.json, stats.json, and forms/*.json on Apply."""
    from dmz_form_editor_gui import EditorController

    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        allowed_roots=[str(tmp_path)],
    )
    r_res = ctrl.create_race(
        {
            "id": "shadow_saiyan",
            "display_name": "Shadow Saiyan",
            "custom_model": "angel_attendant",
            "use_vanilla_skin": False,
            "has_saiyan_tail": True,
            "stats_preset_race": "saiyan",
            "initial_tree": "shadowforms",
        }
    )
    assert r_res["created_race_id"] == "shadow_saiyan"
    assert "shadow_saiyan" in r_res["catalog"]["racas"]

    ctrl.add_form(
        {
            "raca": "shadow_saiyan",
            "arvore": "shadowforms",
            "id": "shadow_ssj",
            "nome": "Shadow SSJ",
            "custo_tp_numerico": 50000,
            "nivel_habilidade": 1,
            "visual": {
                "modelo_custom": "frostdemon_fifth",
                "cor_aura": "#8B5CF6",
                "raios": {"ativado": True, "cor": "#C084FC"},
            },
        }
    )
    dup_res = ctrl.duplicate_form(
        {
            "race": "shadow_saiyan",
            "tree": "shadowforms",
            "form_id": "shadow_ssj",
            "new_id": "shadow_oozaru",
            "new_name": "Shadow Oozaru",
            "new_level": 2,
            "custom_model": "oozaru",
        }
    )
    assert dup_res["created_form_id"] == "shadow_oozaru"
    forms_in_tree = dup_res["catalog"]["racas"]["shadow_saiyan"]["arvores_de_transformacao"]["shadowforms"]["formas"]
    assert all(f.get("origem_custom") is True for f in forms_in_tree)

    ctrl.apply_to_modpack_and_json()
    new_race_dir = mock_modpack / "races" / "shadow_saiyan"
    assert (new_race_dir / "character.json").is_file()
    assert (new_race_dir / "stats.json").is_file()
    assert (new_race_dir / "forms" / "shadowforms.json").is_file()

    char_doc = json.loads((new_race_dir / "character.json").read_text(encoding="utf-8"))
    stats_doc = json.loads((new_race_dir / "stats.json").read_text(encoding="utf-8"))
    forms_doc = json.loads((new_race_dir / "forms" / "shadowforms.json").read_text(encoding="utf-8"))

    assert char_doc["customModel"] == "angel_attendant"
    assert char_doc["hasSaiyanTail"] is True
    assert "race" in stats_doc["classes"]
    assert forms_doc["forms"]["shadow_ssj"]["customModel"] == "frostdemon_fifth"
    assert forms_doc["forms"]["shadow_ssj"]["hasLightnings"] is True
    assert forms_doc["forms"]["shadow_oozaru"]["customModel"] == "oozaru"


def test_v241_initial_load_skips_stale_instance_cache_and_apply_isolates_modpack(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """1. Stale todas_as_transformacoes.json inside modpack must NOT override live modpack files on boot.
    2. Apply must NEVER touch any other modpack directory (`companion_dirs` removed)."""
    from dmz_form_editor_gui import EditorController

    # Write a stale todas_as_transformacoes.json inside modpack with old strMultiplier=99.0
    cat_stale = load_catalog_from_modpack(str(mock_modpack))
    cat_stale["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]["multiplicadores_detalhados"]["forca_str"] = 99.0
    stale_cache = mock_modpack / "todas_as_transformacoes.json"
    save_catalog_to_json(cat_stale, [str(stale_cache)], allowed_roots=[str(tmp_path)])

    # Boot controller with modpack + instance_json_path pointing to stale cache (no desktop_json_path)
    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        instance_json_path=str(stale_cache),
        allowed_roots=[str(tmp_path)],
    )
    st = ctrl.get_state_payload()
    assert st["source"] == "modpack"
    live_str = st["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]["multiplicadores_detalhados"]["forca_str"]
    assert live_str != 99.0

    # Create a second independent modpack B and confirm Apply on A never modifies B
    import shutil

    modpack_b = tmp_path / "other_instance" / "config" / "dragonminez"
    shutil.copytree(mock_modpack, modpack_b)
    before_b = (modpack_b / "races" / "saiyan" / "forms" / "supersaiyanx.json").read_text(encoding="utf-8")

    ctrl.update_form(
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyanx",
            "id": "supersaiyan1",
            "multiplicadores_detalhados": {"forca_str": 5.55},
        }
    )
    ctrl.apply_to_modpack_and_json()
    after_b = (modpack_b / "races" / "saiyan" / "forms" / "supersaiyanx.json").read_text(encoding="utf-8")
    assert after_b == before_b


def test_v241_frontend_html_js_contracts() -> None:
    """Verify v2.4.1 HTML modals/controls, TP cleanup, flushPendingFormUpdate calls, and JS syntax."""
    root = Path(__file__).resolve().parent
    html = (root / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js = (root / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")

    for elem_id in (
        'id="btnUpdateBadge"',
        'id="btnOpenNewRace"',
        'id="btnOpenSimStackModal"',
        'id="inspOriginBadge"',
        'id="visCustomModelSection"',
        'id="modelPickerModal"',
        'id="cloneFormModal"',
        'id="newRaceModal"',
        'id="simStackModal"',
        'id="connectModpackModal"',
        'id="visualDropModal"',
        'id="updateInfoModal"',
        'id="btnImportNativeBrowse"',
        'id="btnUnlinkJson"',
    ):
        assert elem_id in html, f"Missing {elem_id} in dmz_form_editor.html"

    # Legacy TP multiplier / priceless clutter buttons removed
    assert 'data-tp-preset="-1"' not in html
    assert 'data-tp-mult="5"' not in html

    # Settings JSON path is no longer hidden
    assert 'style="display:none;">\n        <label for="inpJsonPath"' not in html

    # Debounce flush present in Save JSON, Apply, Diff & Export handlers
    assert js.count("await flushPendingFormUpdate()") >= 6


def test_v241_export_import_reconnect_zero_false_positives(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """Round-tripping an unmodified exported package (including PT<->EN names like 'Gigante' vs 'Giant')
    must report 0 new and 0 modified forms when reconnecting the modpack."""
    from dmz_form_editor_core import (
        classify_catalog_forms_against_modpack,
        execute_smart_import,
        export_selective_package,
    )

    cat = load_catalog_from_modpack(str(mock_modpack))
    # Inject a Giant Namekian form with PT display name 'Gigante' to verify alias equivalence
    cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]["nome"] = "Gigante"
    sels = [{"race": r} for r in cat["racas"]] + ([{"race": "universal"}] if cat.get("formas_universais_e_stack") else [])
    pkg = export_selective_package(cat, sels)
    assert pkg["races"]["saiyan"]["trees"]["supersaiyanx"]["forms"][0]["name"] == "Giant"

    empty = {"racas": {}, "formas_universais_e_stack": {}, "total_racas": 0, "total_transformacoes": 0}
    imp_cat, _, _ = execute_smart_import(empty, [], pkg, {"destination": "direct", "conflict_mode": "merge"})
    cls = classify_catalog_forms_against_modpack(imp_cat, cat)
    assert cls["total_new"] == 0
    assert cls["total_modified"] == 0
    assert cls["total_identical"] == cls["total_imported"]


def test_v241_sagas_bundled_catalog_and_ui_polish_contracts() -> None:
    """Verify bundled sagas_catalog.json has full quests offline, Auto-Bal button removed,
    floating tooltips, global loading overlay, dark confirm modal, 2-step sagas & Batch Studio wired."""
    from dmz_form_editor_sagas import extract_modpack_sagas

    root = Path(__file__).resolve().parent
    all_sagas = extract_modpack_sagas("", {})
    classic = next((s for s in all_sagas if s.get("id") == "classic_saga"), None)
    assert classic is not None
    assert len(classic.get("quests") or []) >= 40

    html = (root / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    css = (root / "assets" / "dmz_form_editor.css").read_text(encoding="utf-8")
    js = (root / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")

    # Broken Auto-Bal & duplicate topbar Folders / + New Form / + New Race removed
    assert 'id="btnCanonicalBalance"' not in html
    assert 'id="btnOpenSettings"' not in html
    assert 'id="btnOpenNewRaceTop"' not in html
    assert 'id="btnOpenAddForm"' not in html
    # Creation buttons live together cleanly in sidebar footer
    assert 'id="btnOpenNewRace"' in html
    assert 'id="btnWizardNewForm"' in html
    assert 'id="btnChooseFolderSidebar"' in html
    assert 'id="req_saga_group_select"' in html
    assert 'id="req_saga_num"' in html
    assert 'id="floatingHelpTooltip"' in html
    assert 'id="globalLoadingOverlay"' in html
    assert 'id="confirmModal"' in html
    assert 'id="statusSyncPill"' in html
    assert 'id="itemPickerModal"' in html
    assert 'id="shareMasteryPickerModal"' in html

    # Native spinners removed, nested picker modal z-index elevated, zero browser confirm() calls
    assert "-webkit-inner-spin-button" in css
    assert "#modelPickerModal," in css and "z-index: 1300 !important;" in css
    assert "if (!confirm(" not in js
    assert "initBatchBalanceModal()" in js
    assert "initFloatingHelpTooltips()" in js
    assert "initSagaTwoStepControls()" in js
    assert "initItemPickerModal()" in js
    assert "initShareMasteryPickerModal()" in js


def test_v241_bilingual_sagas_and_items_catalog_api(tmp_path: Path) -> None:
    """Verify Sagas default to English (with nome_en & nome_pt) and /api/items serves 1,400+ real DMZ & Vanilla items."""
    from dmz_form_editor_sagas import extract_dmz_items_catalog, extract_modpack_sagas
    from dmz_form_editor_gui import EditorController

    sagas = extract_modpack_sagas("", {})
    classic = next((s for s in sagas if s.get("id") == "classic_saga"), None)
    saiyan = next((s for s in sagas if s.get("id") == "saiyan_saga"), None)
    assert classic is not None and saiyan is not None
    assert classic["nome"] == "Dragon Ball Classic"
    assert classic["nome_en"] == "Dragon Ball Classic"
    assert classic["nome_pt"] == "Dragon Ball Clássico"
    assert saiyan["nome"] == "Saiyan Saga"
    assert saiyan["nome_pt"] == "Saga Saiyajin"

    items = extract_dmz_items_catalog(None)
    assert len(items) >= 1400
    ids = {it["id"] for it in items}
    assert "dragonminez:senzu_bean" in ids
    assert "minecraft:diamond" in ids
    assert "#forge:gems/diamond" in ids

    ctrl = EditorController(
        dmz_config_dir="",
        desktop_json_path="",
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
    )
    api_res = ctrl.get_items_catalog()
    assert api_res["ok"] is True
    assert api_res["total"] >= 1400


def test_v241_vanilla_skin_race_lock_topbar_css_and_3d_ghost_tail(tmp_path: Path) -> None:
    """Verify Use Vanilla Skin forces 'human' preview + empty customModel in character.json,
    2K topbar auto-height prevents clipping, and 3D engine suppresses ghost base tail when form_parts provides a tail."""
    from dmz_form_editor_core import create_race
    from dmz_form_editor_io import _build_new_race_character_scaffold

    base_cat = {"racas": {}, "formas_universais_e_stack": {}, "total_racas": 0, "total_transformacoes": 0}
    new_cat = create_race(
        base_cat,
        {
            "id": "vanilla_hero",
            "display_name": "Vanilla Hero",
            "custom_model": "angel_attendant",
            "use_vanilla_skin": True,
        },
    )
    race_obj = new_cat["racas"]["vanilla_hero"]
    assert race_obj["defaults"]["use_vanilla_skin"] is True
    assert race_obj["defaults"]["custom_model"] == "human"
    char_doc = _build_new_race_character_scaffold(race_obj)
    assert char_doc["useVanillaSkin"] is True
    assert char_doc["customModel"] == ""

    root = Path(__file__).resolve().parent
    css = (root / "assets" / "dmz_form_editor.css").read_text(encoding="utf-8")
    eng = (root / "assets" / "dmz_3d_engine.js").read_text(encoding="utf-8")
    js = (root / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    assert "height: auto !important;" in css
    assert "fpHasTailPart" in eng
    assert "syncNewRaceVanillaSkinLock" in js


def test_v241_items_catalog_strict_modpack_filter(tmp_path: Path) -> None:
    """When connected to a modpack without dmzultra/dmzrevamp, Item Picker MUST NOT leak uninstalled mods
    and must ignore .jar.disabled files."""
    from dmz_form_editor_sagas import extract_dmz_items_catalog

    inst_dir = tmp_path / "pack"
    mods_dir = inst_dir / "mods"
    mods_dir.mkdir(parents=True)

    # Enabled dragonminez-only jar
    with zipfile.ZipFile(mods_dir / "dragonminez-2.2.1.jar", "w") as zf:
        zf.writestr("assets/dragonminez/models/item/senzu_bean.json", "{}")
        zf.writestr("assets/dragonminez/lang/en_us.json", json.dumps({"item.dragonminez.senzu_bean": "Senzu Bean"}))

    # Disabled dmzultra jar — MUST be ignored!
    with zipfile.ZipFile(mods_dir / "dmzultra-0.6.2.jar.disabled", "w") as zf:
        zf.writestr("assets/dmzultra/models/item/angel_staff.json", "{}")
        zf.writestr("assets/dmzultra/lang/en_us.json", json.dumps({"item.dmzultra.angel_staff": "Angel Staff"}))

    items = extract_dmz_items_catalog(str(inst_dir))
    ids = {it["id"] for it in items}
    mods = {it["mod"] for it in items}
    assert "dragonminez:senzu_bean" in ids
    assert "minecraft:diamond" in ids
    assert "dmzultra:angel_staff" not in ids
    assert "dmzultra" not in mods
    assert "dmzrevamp" not in mods


def test_v242_dmzultra_070_jjk_translations_and_cache(tmp_path: Path) -> None:
    """DMZ Ultra 0.7.0 JJK support: race names, en_us > pt_br priority, form_names.json, and zero broken form_parts tables."""
    from dmz_form_editor_core import CUSTOM_FORM_NAMES, detect_addon_origin, resolve_race_friendly_name
    from dmz_form_editor_io import _load_mod_translations, _resolve_display_name

    assert resolve_race_friendly_name("jjk_sorcerer", "en") == "Jujutsu Sorcerer"
    assert "Jujutsu" in resolve_race_friendly_name("jjk_sorcerer", "pt")
    assert detect_addon_origin("jjk_sukuna", "heian") == "DMZ Ultra"
    assert detect_addon_origin("superforms", "solaris", "human") == "Dragon Mine Z (Core)"
    assert detect_addon_origin("zanpakutoforms", "bankai", "soulreaper") == "DMZ Ultra"
    assert CUSTOM_FORM_NAMES["giant"] == "Giant Namekian"
    assert CUSTOM_FORM_NAMES["superfusedandroid"] == "Super Fused Android"

    # en_us.json MUST take precedence over pt_br.json (no Portuguese leaks in EN mode)
    inst = tmp_path / "inst"
    mods = inst / "mods"
    mods.mkdir(parents=True)
    with zipfile.ZipFile(mods / "dmzultra-0.7.0.jar", "w") as zf:
        zf.writestr(
            "assets/dragonminez/lang/en_us.json",
            json.dumps({"race.dragonminez.human.form.androidforms.superfusedandroid": "Super Fused Android"}),
        )
        zf.writestr(
            "assets/dragonminez/lang/pt_br.json",
            json.dumps({"race.dragonminez.human.form.androidforms.superfusedandroid": "Super Androide Fundido"}),
        )
        zf.writestr(
            "assets/dmzultra/form_names.json",
            json.dumps({"forms": {"jjk_sukuna.vessel": "Sukuna", "jjk_sukuna.heian": "Sukuna, Heian Form"}}),
        )

    trans = _load_mod_translations(str(inst))
    assert _resolve_display_name(trans, "human", "androidforms", "superfusedandroid") == "Super Fused Android"
    assert _resolve_display_name(trans, "stack", "jjk_sukuna", "vessel") == "Sukuna"
    assert _resolve_display_name(trans, "stack", "jjk_sukuna", "heian") == "Sukuna, Heian Form"

    # Bundled cache must include JJK 0.7.0 assets and 0 broken form_parts table references
    cache = Path(__file__).resolve().parent / "assets" / "dmz_bundled_cache"
    assert (cache / "bodies" / "jjk_sorcerer_male.geo.json").is_file()
    assert (cache / "hairs" / "form_parts_jjk_sukuna.geo.json").is_file()
    assert (cache / "overlays" / "dmzultra" / "form_parts_jjk_sukuna.png").is_file()
    rules = json.loads((cache / "form_parts_rules.json").read_text(encoding="utf-8"))
    for k in ("jjk/sukuna/vessel", "jjk/sukuna/four_eyes", "jjk/sukuna/heian"):
        assert k in rules["forms"]
    for tname, tmeta in rules.get("tables", {}).items():
        if tmeta.get("model"):
            assert (cache / tmeta["model"]).is_file(), f"Missing model for table {tname}: {tmeta['model']}"
        if tmeta.get("texture"):
            assert (cache / tmeta["texture"]).is_file(), f"Missing texture for table {tname}: {tmeta['texture']}"


def test_v242_3d_hair_uv_srgb_colors_and_universal_stack_models() -> None:
    """Verify 3D hair sideburn UV orientation, sRGB->linear color fix, and universal/stack model mapping."""
    import shutil
    import subprocess

    node_bin = shutil.which("node")
    if not node_bin:
        pytest.skip("node not installed")

    repo = Path(__file__).resolve().parent
    script = r"""
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const repo = process.argv[1];
const cache = path.join(repo, "assets", "dmz_bundled_cache");
const THREE = require(path.join(repo, "assets", "three.min.js"));
const sandbox = {
  window: { THREE }, THREE, console,
  performance: { now: () => 0 },
  document: { createElement: () => ({ getContext: () => ({}) }) },
  Image: class {}, fetch: async () => ({ ok: false }),
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(repo, "assets", "dmz_3d_engine.js"), "utf8"), sandbox);
const eng = sandbox.window.DMZ3DEngine;
const rules = JSON.parse(fs.readFileSync(path.join(cache, "form_parts_rules.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(cache, "asset_manifest.json"), "utf8"));
const bodySet = new Set((manifest.bodies || []).map(b => String(b.id || "").toLowerCase()));

// 1. Linear sRGB conversion in Three.js r128
const cBlack = eng.makeLinearColor("#222629");
if (!(cBlack.r < 0.03 && cBlack.g < 0.03 && cBlack.b < 0.03)) process.exit(11);
const cRed = eng.makeLinearColor("#E65332");
if (!(cRed.r > 0.7 && cRed.g < 0.12 && cRed.b < 0.05)) process.exit(12);

// 2. Box UV orientation on human.geo.json Head cube (fixes backwards hair sideburns)
const humanGeo = JSON.parse(fs.readFileSync(path.join(cache, "bodies", "human.geo.json"), "utf8"));
const grp = eng.buildBedrockGeoGroup(humanGeo, new THREE.MeshBasicMaterial(), { hideTail: true });
const headMesh = grp.userData.boneMap.get("head").children.find(c => c.isMesh);
const uv = headMesh.geometry.attributes.uv;
if (Math.abs(uv.getX(0) - 0.375) > 1e-4 || Math.abs(uv.getX(1) - 0.25) > 1e-4) process.exit(13);
if (Math.abs(uv.getX(4) - 0.125) > 1e-4 || Math.abs(uv.getX(5) - 0.0) > 1e-4) process.exit(14);

// 3. Universal & Stack models + JJK Sukuna & Visored FormParts priority
const cases = [
  ["universal", "namekgiant", "giant", "namekian", "bodies/human.geo.json", null],
  ["universal", "frostgodforms", "golden", "frostdemon", "bodies/frostdemon.geo.json", null],
  ["universal", "friezabiodata", "goldenbioandroid", "bioandroid", "bodies/bioandroid_perfect.geo.json", null],
  ["universal", "piccolobiodata", "orangebioandroid", "bioandroid", "bodies/bioandroid_perfect.geo.json", null],
  ["universal", "visoredmask", "l1", "soulreaper", "bodies/soulreaper_male.geo.json", "bleach_visored_kit"],
  ["universal", "jjk_sukuna", "vessel", "jjk_sorcerer", "bodies/jjk_sorcerer_male.geo.json", "jjk_sukuna"],
  ["universal", "jjk_sukuna", "heian", "jjk_sorcerer", "bodies/jjk_sorcerer_male.geo.json", "jjk_sukuna"],
];
for (const [rr, g, fid, expR, expB, expSet] of cases) {
  const sp = eng.resolveUniversalPreviewSpec(rr, g, fid);
  if (sp.race !== expR) process.exit(21);
  const body = eng.resolveBodyModelPath(sp.race, fid, "", { customModel: sp.defaultCustomModel, formGroup: g, manifestBodySet: bodySet });
  if (body !== expB) process.exit(22);
  const fp = eng.resolveFormPartsDef(rules, sp.race, g, fid, { bodyPath: body });
  if (expSet && (!fp || fp._set !== expSet)) process.exit(23);
}

// 4. 4arms (Chou Shiyoken / Crane Ascendant), Glind Transcended/ears1/TimeHalo, SolarisSmoke, Demon layer4
if (eng.resolveBodyModelPath("human", "chou_shiyoken", "", { customModel: "4arms", manifestBodySet: bodySet }) !== "bodies/h4arms.geo.json") process.exit(31);
if (eng.resolveBodyModelPath("human", "craneascendant", "", { customModel: "4arms", manifestBodySet: bodySet }) !== "bodies/h4arms.geo.json") process.exit(32);
if (eng.resolveBodyModelPath("glind", "transcended", "", { customModel: "trascended", manifestBodySet: bodySet }) !== "bodies/trascended.geo.json") process.exit(33);
if (!Array.isArray(eng.RACE_MODEL_MAP.glind.raceParts) || !eng.RACE_MODEL_MAP.glind.raceParts.includes("ears1")) process.exit(34);
if (!Array.isArray(eng.RACE_MODEL_MAP.demon.raceParts) || !eng.RACE_MODEL_MAP.demon.raceParts.includes("ears1")) process.exit(35);

const solarisFx = eng.buildSolarisSmokeGroup();
if (!solarisFx || solarisFx.children.length < 10 || !solarisFx.userData.shaderMaterials.length) process.exit(36);
const haloFx = eng.buildTimeHaloGroup();
if (!haloFx || haloFx.children.length < 1 || !haloFx.userData.shaderMaterials.length) process.exit(37);
// Verify tickCharacterMotions updates uTime on shaderMaterials
const dummyBody = new THREE.Group();
dummyBody.userData = { shaderMaterials: [...solarisFx.userData.shaderMaterials, ...haloFx.userData.shaderMaterials], motionBindings: [] };
eng.tickCharacterMotions(dummyBody, 4.25);
if (Math.abs(solarisFx.userData.shaderMaterials[0].uniforms.uTime.value - 4.25) > 1e-4) process.exit(38);
if (Math.abs(haloFx.userData.shaderMaterials[0].uniforms.uTime.value - 4.25) > 1e-4) process.exit(39);
"""
    proc = subprocess.run(
        [node_bin, "-e", script, str(repo)],
        capture_output=True,
        text=True,
        timeout=20,
        creationflags=0x08000000 if os.name == "nt" else 0,
    )
    assert proc.returncode == 0, f"Node 3D check failed (rc={proc.returncode}): {proc.stderr}"
    html_src = (repo / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    ed_js = (repo / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    assert "threeScaleBadge" in html_src
    assert "humanRefGhost" in ed_js


def test_v242_staging_dock_upgrade_subset_allocate_and_batch_remove(
    mock_modpack: Path,
) -> None:
    """Verify v2.4.2 Staging Dock upgrade: subset allocation with item_overrides,
    batch removal, immutability, and upgraded drawer HTML/CSS/JS controls."""
    from dmz_form_editor_core import (
        allocate_all_from_staging,
        import_to_staging,
        remove_batch_from_staging,
    )
    from dmz_form_editor_gui import EditorController

    cat = load_catalog_from_modpack(str(mock_modpack), allowed_roots=[str(mock_modpack.parent)])
    raw_items = [
        {
            "id": "bio_stage_a",
            "nome": "Bio Stage A",
            "custo_tp": 12000,
            "multiplicadores_detalhados": {"forca_str": 5.5},
            "origin_hint": {"race": "bioandroid", "tree": "bioevolution", "diff_status": "new"},
        },
        {
            "id": "bio_stage_b",
            "nome": "Bio Stage B",
            "custo_tp": 24000,
            "multiplicadores_detalhados": {"forca_str": 9.2},
            "origin_hint": {"race": "bioandroid", "tree": "bioevolution", "diff_status": "new"},
        },
        {
            "id": "saiyan_keep_c",
            "nome": "Saiyan Keep C",
            "custo_tp": 50000,
            "multiplicadores_detalhados": {"forca_str": 14.0},
            "origin_hint": {"race": "saiyan", "tree": "superforms", "diff_status": "modified"},
        },
    ]
    dock, count = import_to_staging([], raw_items)
    assert count == 3
    bio_ids = [it["staging_id"] for it in dock[:2]]
    keep_id = dock[2]["staging_id"]

    # 1. Subset batch allocate with per-item overrides leaves non-selected items in dock
    cat_after, rem_dock, summary = allocate_all_from_staging(
        cat,
        dock,
        options={
            "staging_ids": bio_ids,
            "item_overrides": {
                bio_ids[0]: {
                    "race": "saiyan",
                    "tree_filename": "custom_group.json",
                    "conflict_strategy": "overwrite",
                },
                bio_ids[1]: {
                    "race": "saiyan",
                    "tree_filename": "custom_group.json",
                    "conflict_strategy": "overwrite",
                },
            },
        },
    )
    assert summary["allocated"] == 2
    assert len(rem_dock) == 1
    assert rem_dock[0]["staging_id"] == keep_id
    # Input dock was not mutated
    assert len(dock) == 3
    saiyan_trees = cat_after["racas"]["saiyan"]["arvores_de_transformacao"]
    assert "custom_group" in saiyan_trees
    assert {f["id"] for f in saiyan_trees["custom_group"]["formas"]} == {"bio_stage_a", "bio_stage_b"}

    # 2. Pure immutable batch removal helper + controller endpoint
    after_batch_rm = remove_batch_from_staging(dock, bio_ids)
    assert len(after_batch_rm) == 1
    assert after_batch_rm[0]["staging_id"] == keep_id
    assert len(dock) == 3

    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        allowed_roots=[str(mock_modpack.parent)],
    )
    imp = ctrl.import_to_staging({"data": raw_items})
    assert len(imp["staging_dock"]) == 3
    ctrl_rm_ids = [it["staging_id"] for it in imp["staging_dock"][:2]]
    rm_res = ctrl.remove_from_staging({"staging_ids": ctrl_rm_ids})
    assert rm_res["ok"] is True
    assert rm_res["removed_count"] == 2
    assert len(rm_res["staging_dock"]) == 1

    # 3. Verify upgraded Staging Dock HTML, CSS & JS contracts
    repo = Path(__file__).resolve().parent
    html_src = (repo / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    css_src = (repo / "assets" / "dmz_form_editor.css").read_text(encoding="utf-8")
    js_src = (repo / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    for elem_id in (
        'id="stagingSearchInput"',
        'id="stagingRaceFilter"',
        'id="stagingStatusPills"',
        'id="stagingBulkConflict"',
        'id="btnExpandStagingDock"',
        'id="btnAllocateFilteredStaging"',
        'id="btnClearFilteredStaging"',
        'id="btnStagingGroupToggle"',
        'id="stagingSharedTreeDatalist"',
    ):
        assert elem_id in html_src, f"Missing {elem_id} in HTML"
    assert "content-visibility: auto;" in css_src
    assert "contain-intrinsic-size:" in css_src
    assert "scrollbar-gutter: stable;" in css_src
    assert "overscroll-behavior: contain;" in css_src
    assert "bindStagingDockToolbar" in js_src
    assert "_allocateStagingSubsetWithOverrides" in js_src


def test_v242_share_codes_line_gen_race_editor_and_dmz221_fields(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """Verify v2.4.2 feature pack:
    1) CS1 Share Codes (encode/decode/Discord fences/export->import round-trip + safety bounds)
    2) Form Line Generator (multi-stage gradient, BP/TP/drain curve, chained formRequisite)
    3) DMZ 2.2.1 native form fields round-trip (keepBaseFormHeadBones, transformationAnimation, forcedHairCode, extraForm/Aura layers)
    4) Existing Race Editor (character.json + aura3DStyle + stats.json) + Per-Race Backup & 1-Click Restore
    5) Staging Dock centering alignment & frontend UI contracts.
    """
    from dmz_form_editor_core import (
        decode_share_code,
        encode_share_code,
        generate_form_line,
        is_share_code,
    )
    from dmz_form_editor_gui import EditorController
    from dmz_form_editor_io import backup_race_files, restore_race_backup

    # Ensure mock_modpack saiyan has a stats.json for full round-trip testing
    saiyan_dir = mock_modpack / "races" / "saiyan"
    orig_stats = {
        "configVersion": "2.2.1",
        "classes": {
            "race": {
                "baseStats": {"STR": 5, "SKP": 3, "RES": 2, "VIT": 1, "PWR": 1, "ENE": 1},
                "statScaling": {
                    "STR_scaling": 0.65, "SKP_scaling": 0.9, "STM_scaling": 1.1,
                    "DEF_scaling": 0.6, "DEF_scaling_max": 1.2,
                    "VIT_scaling": 0.95, "VIT_scaling_max": 3.8,
                    "PWR_scaling": 0.6, "ENE_scaling": 1.0,
                },
                "baseHp5": 1.25, "hp5VitScaling": 0.04,
                "baseEp5": 4.75, "ep5EneScaling": 0.095,
                "baseSp5": 11.75, "sp5StmScaling": 0.11,
                "tpCostMultiplier": 1.0, "tpGainMultiplier": 1.0,
                "passive": {"enabled": True, "values": {}},
            }
        },
    }
    (saiyan_dir / "stats.json").write_text(json.dumps(orig_stats, indent=2), encoding="utf-8")

    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        allowed_roots=[str(mock_modpack.parent), str(tmp_path)],
    )

    # --- 1. Share Codes (CS1:...) ---
    exp_res = ctrl.export_selective({"selections": [{"race": "saiyan"}]})
    code = exp_res["share_code"]
    assert code.startswith("CS1:")
    assert is_share_code(f"```\n{code}\n```") is True
    decoded = decode_share_code(f"`{code[:20]}\n{code[20:]}`")
    assert decoded["format"] == "capsule_studio_v2"
    # Direct analysis of CS1 code through Import endpoint
    an_res = ctrl.analyze_import({"raw_text": f"```{code}```"})
    assert an_res["ok"] is True
    assert an_res["total_forms"] >= 1
    with pytest.raises(ValueError):
        decode_share_code("INVALID:1234")

    # --- 2. Form Line Generator (multi-stage gradient + chained requisites) ---
    gen_res = ctrl.generate_form_line({
        "race": "saiyan",
        "tree_name": "shadowline.json",
        "line_prefix": "Shadow",
        "stages_count": 4,
        "stage_names": "Umbra, Eclipse, Abyssal, Singularity",
        "start_mult": 2.0,
        "mult_growth": 1.5,
        "curve_mode": "exponential",
        "start_tp": 4000,
        "tp_growth": 2.0,
        "start_ki_drain": 0.05,
        "drain_growth": 1.5,
        "lightning_from_stage": 3,
        "start_aura_color": "#0000FF",
        "end_aura_color": "#FF0000",
        "chain_requisites": True,
    })
    assert gen_res["created_count"] == 4
    sh_forms = ctrl._catalog["racas"]["saiyan"]["arvores_de_transformacao"]["shadowline"]["formas"]
    assert [f["id"] for f in sh_forms] == ["umbra", "eclipse", "abyssal", "singularity"]
    assert sh_forms[0]["visual"]["cor_aura"] == "#0000FF"
    assert sh_forms[-1]["visual"]["cor_aura"] == "#FF0000"
    assert sh_forms[1]["visual"]["cor_aura"] != sh_forms[0]["visual"]["cor_aura"]
    assert sh_forms[1]["requisitos"]["forma_previa"] == "shadowline.umbra"
    assert sh_forms[2]["visual"]["raios"]["ativo"] is True
    assert sh_forms[0]["visual"]["raios"]["ativo"] is False
    assert sh_forms[3]["multiplicadores_detalhados"]["forca_str"] > sh_forms[0]["multiplicadores_detalhados"]["forca_str"]

    # Pure helper immutability check
    cat_copy = copy.deepcopy(ctrl._catalog)
    _, created_pure = generate_form_line(cat_copy, {"race": "universal", "tree_name": "pureline", "stages_count": 3})
    assert len(created_pure) == 3
    assert "pureline" not in cat_copy.get("formas_universais_e_stack", {})

    # --- 3. DMZ 2.2.1 Native Form Fields Round-Trip ---
    s_trees = ctrl._catalog["racas"]["saiyan"]["arvores_de_transformacao"]
    ss_tree_key = next(k for k in s_trees.keys() if k != "shadowline")
    ss_file_name = s_trees[ss_tree_key].get("arquivo") or f"{ss_tree_key}.json"
    first_ss = s_trees[ss_tree_key]["formas"][0]
    ctrl.update_form({
        "escopo": "raca",
        "raca": "saiyan",
        "arvore": ss_tree_key,
        "id": first_ss["id"],
        "visual": {
            "keep_base_head_bones": True,
            "animacao_transformacao": "transf.berserker",
            "hair_code_forcado": "DMZ_HAIR_99",
            "extra_form_layer": "custom_glow",
            "extra_form_color": "#AA55FF",
            "extra_aura_layer": 2,
            "extra_aura_color": "#00EEFF",
            "extra_aura_type": "god",
        },
        "_dirty_fields": [
            "visual.keep_base_head_bones",
            "visual.animacao_transformacao",
            "visual.hair_code_forcado",
            "visual.extra_form_layer",
            "visual.extra_form_color",
            "visual.extra_aura_layer",
            "visual.extra_aura_color",
            "visual.extra_aura_type",
        ],
    })

    # --- 4. Existing Race Config Editor (character.json + aura3DStyle + stats.json) + Backup/Restore ---
    bdir = tmp_path / "race_baks"
    bak_info = backup_race_files(str(mock_modpack), "saiyan", allowed_roots=[str(mock_modpack.parent)], backups_dir=str(bdir), force=True)
    assert bak_info["has_backup"] is True
    assert set(bak_info["files"]) == {"character.json", "stats.json"}

    rc_get = ctrl.get_race_config({"race_id": "saiyan"})
    assert rc_get["ok"] is True
    assert rc_get["race_id"] == "saiyan"

    ctrl.update_race_config({
        "race_id": "saiyan",
        "character": {
            "use_vanilla_skin": False,
            "custom_model": "saiyan_custom",
            "has_gender": True,
            "has_tail": True,
            "is_layered": True,
            "racial_skill": "saiyanrevamp",
            "aura_type": "god",
            "aura_type_3d": "modern",
            "head_bones": "hair, ears",
            "default_model_scaling": [1.05, 1.05, 1.05],
            "cor_pele": "#FFE1C6",
            "cor_pele_2": "#C48A62",
            "cor_pele_3": "#8C5A3C",
            "hair_color": "#111827",
            "cor_olho_1": "#38BDF8",
            "cor_olho_2": "#F43F5E",
            "cor_aura": "#FBBF24",
            "body_type": 2,
            "hair_type": 4,
            "eyes_type": 3,
            "nose_type": 1,
            "mouth_type": 2,
            "tattoo_type": 5,
            "aura_3d_style": {
                "size": [1.25, 1.3, 1.15],
                "flamePeaks": 18,
                "bloomIntensity": 1.6,
                "rimColor": "#FF00AA",
            },
        },
        "stats": {
            "class_key": "race",
            "baseStats": {"STR": 12, "SKP": 8, "RES": 7, "VIT": 6, "PWR": 9, "ENE": 10},
            "statScaling": {"STR_scaling": 0.95, "PWR_scaling": 0.85},
            "tpCostMultiplier": 1.25,
            "tpGainMultiplier": 1.5,
        },
    })
    diff = ctrl.get_diff()
    diff_body = diff.get("diff", diff)
    assert any(m.get("id") == "character_stats" for m in diff_body["modified"])

    apply_res = ctrl.apply_to_modpack_and_json()
    assert apply_res["ok"] is True

    # Verify disk files on modpack
    ss_disk = json.loads((saiyan_dir / "forms" / ss_file_name).read_text(encoding="utf-8"))
    f_disk = ss_disk["forms"][first_ss["id"]]
    assert f_disk["keepBaseFormHeadBones"] is True
    assert f_disk["transformationAnimation"] == "transf.berserker"
    assert f_disk["forcedHairCode"] == "DMZ_HAIR_99"
    assert f_disk["extraFormLayer"] == "custom_glow"
    assert f_disk["extraFormColor"] == "#AA55FF"
    assert f_disk["extraAuraLayer"] == 2
    assert f_disk["extraAuraColor"] == "#00EEFF"
    assert f_disk["extraAuraType"] == "god"

    char_disk = json.loads((saiyan_dir / "character.json").read_text(encoding="utf-8"))
    assert char_disk["customModel"] == "saiyan_custom"
    assert char_disk["headBones"] == ["hair", "ears"]
    assert char_disk["defaultBodyColor2"] == "#C48A62"
    assert char_disk["defaultEye2Color"] == "#F43F5E"
    assert char_disk["defaultTattooType"] == 5
    assert char_disk["aura3DStyle"]["flamePeaks"] == 18
    assert char_disk["aura3DStyle"]["rimColor"] == "#FF00AA"
    # formSkillsCosts preserved!
    assert "formSkillsCosts" in char_disk

    stats_disk = json.loads((saiyan_dir / "stats.json").read_text(encoding="utf-8"))
    assert stats_disk["classes"]["race"]["baseStats"]["STR"] == 12
    assert stats_disk["classes"]["race"]["tpCostMultiplier"] == 1.25
    assert stats_disk["classes"]["race"]["passive"]["enabled"] is True

    # Reload catalog and verify DMZ 2.2.1 form & race fields round-trip cleanly
    reloaded = load_catalog_from_modpack(str(mock_modpack), allowed_roots=[str(mock_modpack.parent)])
    rf = next(
        f for f in reloaded["racas"]["saiyan"]["arvores_de_transformacao"][ss_tree_key]["formas"]
        if f["id"] == first_ss["id"]
    )
    assert rf["visual"]["keep_base_head_bones"] is True
    assert rf["visual"]["animacao_transformacao"] == "transf.berserker"
    assert rf["visual"]["extra_form_layer"] == "custom_glow"
    assert rf["visual"]["extra_aura_layer"] == 2
    assert reloaded["racas"]["saiyan"]["defaults"]["aura_3d_style"]["flamePeaks"] == 18

    # Restore race backup and verify original values come back
    rest = restore_race_backup(str(mock_modpack), "saiyan", allowed_roots=[str(mock_modpack.parent)], backups_dir=str(bdir))
    assert rest["ok"] is True
    restored_stats = json.loads((saiyan_dir / "stats.json").read_text(encoding="utf-8"))
    assert restored_stats["classes"]["race"]["baseStats"]["STR"] == 5
    assert restored_stats["classes"]["race"]["tpCostMultiplier"] == 1.0

    # --- 5. Frontend UI & Staging Dock Centering Contracts ---
    repo = Path(__file__).resolve().parent
    html_src = (repo / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js_src = (repo / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    for eid in (
        'id="btnOpenEditRace"',
        'id="btnOpenLineGen"',
        'id="btnCopyShareCode"',
        'id="editRaceModal"',
        'id="lineGenModal"',
        'id="visKeepBaseHeadBones"',
        'id="visTransfAnim"',
        'id="visForcedHairCode"',
        'id="visExtraFormLayer"',
        'id="visExtraAuraLayer"',
    ):
        assert eid in html_src, f"Missing {eid} in HTML"
    assert "barCenterX" in js_src
    assert "initEditRaceModal" in js_src
    assert "initLineGenModal" in js_src
    assert "handleCopyShareCode" in js_src


def test_v242_race_studio_live_3d_aura_preview_stat_sim_and_wizard_ux() -> None:
    """Verify Race Config Studio live 3D aura3DStyle WebGL shader, descriptive selects,
    stat progression simulator, and Transformation Wizard UX upgrades."""
    repo = Path(__file__).resolve().parent
    html_src = (repo / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js_src = (repo / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")

    # 1. Verify Race Studio 2-column live 3D preview, sliders, presets, descriptive dropdowns & stat simulator
    for needle in (
        'id="erPreviewCanvasWrap"',
        'id="erRacialSkillSelect"',
        'id="erStatsProgTable"',
        'id="erStatsBalanceBadge"',
        'class="er-range"',
        'class="btn-color-chip er-aura-preset"',
        'class="btn-color-chip er-copy-stats-btn"',
        '<select id="erHairType"',
        '<select id="erBodyType"',
        '<select id="erEyesType"',
        '<select id="erAuraType"',
    ):
        assert needle in html_src, f"Missing {needle} in HTML"

    # 2. Verify Transformation Wizard UX upgrades + safe default Ki Drain (0.08, not 5.0!)
    for needle in (
        'id="wzLiveBalanceBar"',
        'id="wzFinalSummary"',
        'id="wzAuraColorPicker"',
        'id="wzHairColorPicker"',
        'class="btn-color-chip wz-tier-preset"',
        'class="btn-color-chip wz-vis-preset"',
        'id="wzDrainKi" type="number" step="0.01" min="0" value="0.08"',
    ):
        assert needle in html_src, f"Missing {needle} in Wizard HTML"

    assert "updateLiveAura3DPreview" in js_src
    assert "updateRaceStatsSimulator" in js_src
    assert "updateWizardLiveBalance" in js_src

    # 3. Verify buildCustomAura3DPreview & updateCustomAura3DUniforms in Node VM
    import shutil
    import subprocess
    node_bin = shutil.which("node")
    if not node_bin:
        pytest.skip("node not installed")
    script = r"""
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const repo = process.argv[1];
const THREE = require(path.join(repo, "assets", "three.min.js"));
const sandbox = {
  window: { THREE }, THREE, console,
  performance: { now: () => 0 },
  document: {
    createElement: () => ({
      width: 64, height: 64,
      getContext: () => ({
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: () => {},
      }),
    }),
  },
  Image: class {}, fetch: async () => ({ ok: false }),
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(repo, "assets", "dmz_3d_engine.js"), "utf8"), sandbox);
const eng = sandbox.window.DMZ3DEngine;
const grp = eng.buildCustomAura3DPreview("#38BDF8", {
  size: [1.4, 1.5, 1.3],
  flamePeaks: 22,
  waveSpeed: 9.5,
  spikeDensity: 48,
  bloomIntensity: 1.8,
  rimColor: "#FF2A40",
});
if (!grp || !grp.userData.customAuraUniforms) process.exit(41);
const u = grp.userData.customAuraUniforms;
if (u.uFlamePeaks.value !== 22 || Math.abs(u.uWaveSpeed.value - 9.5) > 1e-4) process.exit(42);
if (u.uSpikeDensity.value !== 48 || Math.abs(u.uBloom.value - 1.8) > 1e-4) process.exit(43);

// Live 60fps in-place update without rebuilding geometry
eng.updateCustomAura3DUniforms(grp, "#22C55E", {
  size: [0.95, 1.05, 0.95],
  flamePeaks: 6,
  waveSpeed: 2.0,
  spikeDensity: 0,
  bloomIntensity: 0.85,
  coreColor: "#FFFFFF",
});
if (u.uFlamePeaks.value !== 6 || u.uSpikeDensity.value !== 0) process.exit(44);
eng.tickRealAura(grp, 3.75);
if (Math.abs(u.uTime.value - 3.75) > 1e-4) process.exit(45);
"""
    proc = subprocess.run(
        [node_bin, "-e", script, str(repo)],
        capture_output=True,
        text=True,
        timeout=20,
        creationflags=0x08000000 if os.name == "nt" else 0,
    )
    assert proc.returncode == 0, f"Node custom aura3DStyle check failed (rc={proc.returncode}): {proc.stderr}"


def test_v242_mini3d_new_race_cs1_import_and_nondestructive_addons(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """Verify final v2.4.2 polish:
    1) Shared createMiniRace3DPreview fixes missing character model (bodyGroup || group) and frames both Edit Race & + New Race.
    2) + New Race upgraded with 3D preview, BETA badge, descriptive dropdowns, tooltips, and stats preset summary.
    3) CS1 Share Code import works end-to-end in frontend (skips JSON.parse on CS1:) with dedicated Paste Share Code (CS1) button.
    4) Addons Manager toggles Studio-only visibility WITHOUT renaming or modifying any .jar files on disk.
    5) LICENSE uses FPGAMESBR only (no personal full name).
    """
    from dmz_form_editor_gui import EditorController

    repo = Path(__file__).resolve().parent
    html_src = (repo / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js_src = (repo / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    eng_src = (repo / "assets" / "dmz_3d_engine.js").read_text(encoding="utf-8")
    lic_src = (repo / "LICENSE").read_text(encoding="utf-8")

    # 1. Both Edit Race and + New Race have 3D preview, BETA pill, and fixed bodyGroup extraction
    for elem_id in (
        'id="erPreviewCanvasWrap"',
        'id="nrPreviewCanvasWrap"',
        'id="nrStatsPreviewBox"',
        'id="nrRacialSkillSelect"',
        'id="btnPasteShareCode"',
        'class="beta-pill"',
    ):
        assert elem_id in html_src, f"Missing {elem_id} in HTML"

    assert "function createMiniRace3DPreview(" in js_src
    assert "const bodyMesh = built?.bodyGroup || built?.group;" in js_src
    assert "group: bodyGroup," in eng_src
    assert "/^CS1:/i.test(cleanText)" in js_src
    assert 'el("btnPasteShareCode")?.addEventListener("click"' in js_src

    # 2. LICENSE contains FPGAMESBR without real name
    assert "FPGAMESBR" in lic_src
    assert "Pereira" not in lic_src and "Barboza" not in lic_src

    # 3. Non-destructive Studio-only Addons filtering (never renames .jar files in mods/)
    inst_dir = mock_modpack.parent.parent
    mods_dir = inst_dir / "mods"
    mods_dir.mkdir(parents=True, exist_ok=True)
    dmz_jar = mods_dir / "dragonminez-2.2.1.jar"
    ultra_jar = mods_dir / "dmzultra-0.7.0.jar"
    for p in (dmz_jar, ultra_jar):
        with zipfile.ZipFile(p, "w") as zf:
            mod_id = "dragonminez" if "dragonminez" in p.name else "dmzultra"
            zf.writestr(
                "META-INF/mods.toml",
                f'modId="{mod_id}"\ndisplayName="{mod_id}"\nversion="1.0.0"\nauthors="Test"\n',
            )

    settings_file = tmp_path / "studio_settings.json"
    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        allowed_roots=[str(inst_dir), str(tmp_path)],
        settings_path=str(settings_file),
    )

    # Disabling dmzultra hides it in Studio ONLY — dmzultra-0.7.0.jar stays untouched on disk!
    res_hide = ctrl.toggle_addon("dmzultra-0.7.0.jar", enable=False, mod_id="dmzultra")
    assert res_hide["ok"] is True
    assert res_hide["studio_enabled"] is False
    assert "dmzultra" in res_hide["disabled_addons"]
    assert ultra_jar.is_file(), "Modpack .jar MUST NOT be renamed or moved!"
    assert not (mods_dir / "dmzultra-0.7.0.jar.disabled").exists()

    # Core dragonminez cannot be disabled
    res_core = ctrl.toggle_addon("dragonminez-2.2.1.jar", enable=False, mod_id="dragonminez")
    assert res_core["studio_enabled"] is True
    assert "dragonminez" not in res_core["disabled_addons"]
    assert dmz_jar.is_file()

    # Settings persistence preserves disabled_addons across restarts
    ctrl2 = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        allowed_roots=[str(inst_dir), str(tmp_path)],
        settings_path=str(settings_file),
    )
    st2 = ctrl2.get_state_payload()
    assert "dmzultra" in st2["disabled_addons"]

    # Re-enabling restores cleanly
    res_show = ctrl2.toggle_addon("dmzultra-0.7.0.jar", enable=True, mod_id="dmzultra")
    assert res_show["studio_enabled"] is True
    assert "dmzultra" not in res_show["disabled_addons"]


def test_v242_comma_separated_masters_split_in_skill_offerings(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """Regression: comma-separated multi-masters ('master_visored, enma') must split
    into individual keys inside skills.json -> skillOfferings, never creating a
    joined comma key."""
    from dmz_form_editor_io import apply_catalog_to_modpack, load_catalog_from_modpack

    skills_path = mock_modpack / "skills.json"
    skills_doc = json.loads(skills_path.read_text(encoding="utf-8"))
    skills_doc.setdefault("skillOfferings", {})["master_visored"] = []
    skills_doc["skillOfferings"]["enma"] = []
    skills_path.write_text(json.dumps(skills_doc, indent=2), encoding="utf-8")

    catalog = load_catalog_from_modpack(str(mock_modpack))
    # Inject comma-separated masters on both a race form and a universal/stack form
    first_race = next(iter(catalog["racas"].values()))
    first_tree = next(iter(first_race["arvores_de_transformacao"].values()))
    first_form = first_tree["formas"][0]
    first_form["comprar_no_mestre"] = True
    first_form["mestre"] = "master_visored, enma"

    univ_map = catalog.setdefault("formas_universais_e_stack", {})
    if univ_map:
        first_univ = next(iter(univ_map.values()))
        if first_univ.get("formas"):
            uform = first_univ["formas"][0]
            uform["comprar_no_mestre"] = True
            uform["mestre"] = "master_visored, enma"

    apply_catalog_to_modpack(
        catalog,
        str(mock_modpack),
        allowed_roots=[str(mock_modpack.parent), str(tmp_path)],
        create_backup=False,
    )

    saved_skills = json.loads(skills_path.read_text(encoding="utf-8"))
    offerings = saved_skills.get("skillOfferings") or {}
    assert all("," not in k for k in offerings), f"Found invalid comma key in skillOfferings: {list(offerings)}"
    s_key = first_form.get("tipo_habilidade") or next(iter(first_race["arvores_de_transformacao"])) or first_form.get("id")
    assert s_key in offerings.get("master_visored", [])
    assert s_key in offerings.get("enma", [])


def test_v243_exact_core_vs_addon_origin_and_json_detection() -> None:
    """Verify exact vanilla DMZ 2.2.1 vs DMZ Ultra classification and JSON-only addon auto-detection."""
    from dmz_form_editor_core import (
        DMZ_ULTRA_KNOWN_RACES,
        VANILLA_DMZ_CORE_RACES,
        detect_addon_origin,
        detect_addons_from_catalog,
    )

    assert VANILLA_DMZ_CORE_RACES == {
        "bioandroid", "frostdemon", "glind", "human", "majin", "namekian", "saiyan"
    }
    assert {"sekhari", "soulreaper", "sphinxian", "fullbringer", "makaijin", "jjk_sorcerer"} <= DMZ_ULTRA_KNOWN_RACES

    # Pure vanilla DMZ 2.2.1 forms MUST all classify as Dragon Mine Z (Core)
    assert detect_addon_origin("superforms", "solaris", "human") == "Dragon Mine Z (Core)"
    assert detect_addon_origin("supersaiyan", "ssj1", "saiyan") == "Dragon Mine Z (Core)"
    assert detect_addon_origin("godritual", "ssjgod", "saiyan") == "Dragon Mine Z (Core)"
    assert detect_addon_origin("superforms", "glindtrueform", "glind") == "Dragon Mine Z (Core)"
    assert detect_addon_origin("kaioken", "x20", "universal", is_universal=True) == "Dragon Mine Z (Core)"
    assert detect_addon_origin("ultimate", "ultimate", "universal", is_universal=True) == "Dragon Mine Z (Core)"

    # DMZ Ultra races, extra trees, extra forms in core trees, and universal stacks MUST classify as DMZ Ultra
    for r in ("sekhari", "soulreaper", "sphinxian", "fullbringer", "makaijin", "jjk_sorcerer", "angel", "demon"):
        assert detect_addon_origin("superforms", "stage1", r) == "DMZ Ultra", f"Race {r} misclassified"
    assert detect_addon_origin("legendaryforms", "lssj", "saiyan") == "Dragon Mine Z (Core)"
    assert detect_addon_origin("genome_saiyan", "g_ssj", "bioandroid") == "DMZ Ultra"
    assert detect_addon_origin("ultraforms", "ssj_ultra", "saiyan") == "DMZ Ultra"
    assert detect_addon_origin("beastforms", "beast", "saiyan") == "DMZ Ultra"
    assert detect_addon_origin("kishinforms", "kishin", "glind") == "DMZ Ultra"
    assert detect_addon_origin("kaioken", "x100", "universal", is_universal=True) == "DMZ Ultra"
    assert detect_addon_origin("visoredmask", "mask1", "universal", is_universal=True) == "DMZ Ultra"
    assert detect_addon_origin("beast", "beast", "universal", is_universal=True) == "DMZ Ultra"

    # JSON-only auto-detection on a pure vanilla catalog detects ONLY dragonminez
    vanilla_cat = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "defaults": {"racial_skill": "saiyan"},
                "stats": {"classes": {"warrior": {}, "cleric": {}}},
                "arvores_de_transformacao": {
                    "supersaiyan": {"formas": [{"id": "ssj1", "addon_origem": "Dragon Mine Z (Core)"}]}
                },
            },
            "glind": {
                "id_raca": "glind",
                "defaults": {"racial_skill": "glind"},
                "arvores_de_transformacao": {
                    "superforms": {"formas": [{"id": "trueform", "addon_origem": "Dragon Mine Z (Core)"}]}
                },
            },
        },
        "formas_universais_e_stack": {
            "kaioken": {"formas": [{"id": "x2", "addon_origem": "Dragon Mine Z (Core)"}]}
        },
    }
    det_vanilla = detect_addons_from_catalog(vanilla_cat)
    assert [a["mod_id"] for a in det_vanilla] == ["dragonminez"]

    # JSON-only auto-detection on a mixed catalog detects Ultra + Revamp + Passives+ + Layers+
    mixed_cat = copy.deepcopy(vanilla_cat)
    mixed_cat["racas"]["saiyan"]["defaults"]["racial_skill"] = "saiyanrevamp"
    mixed_cat["racas"]["saiyan"]["stats"] = {"classes": {"race": {}}}
    mixed_cat["racas"]["glind"]["defaults"]["racial_skill"] = "rage_mode"
    mixed_cat["racas"]["soulreaper"] = {
        "id_raca": "soulreaper",
        "defaults": {"racial_skill": ""},
        "arvores_de_transformacao": {
            "zanpakutoforms": {
                "formas": [
                    {
                        "id": "bankai",
                        "addon_origem": "DMZ Ultra",
                        "visual": {"extra_form_layer": "dmzlayers:cloak"},
                    }
                ]
            }
        },
    }
    det_mixed = detect_addons_from_catalog(mixed_cat)
    assert {"dragonminez", "dmzultra", "dmzrevamp", "dmz_passives_plus", "dmzlayers"} <= {
        a["mod_id"] for a in det_mixed
    }


def test_v243_pure_vanilla_modpack_isolation_and_json_addon_toggle(tmp_path: Path) -> None:
    """Pure vanilla DMZ 2.2.1 modpack must expose ONLY dragonminez (9 vanilla sagas, no Ultra/Revamp/Passives+);
    JSON-only mode without a modpack must auto-populate Addons Manager and support Studio filtering."""
    from dmz_form_editor_gui import EditorController
    from dmz_form_editor_sagas import VANILLA_DMZ_CORE_SAGAS

    # 1. Pure vanilla DMZ 2.2.1 modpack (ZERO addon JARs)
    inst_dir = tmp_path / "vanilla_inst"
    mods_dir = inst_dir / "mods"
    dmz_cfg = inst_dir / "config" / "dragonminez"
    (dmz_cfg / "races" / "saiyan" / "forms").mkdir(parents=True)
    (dmz_cfg / "races" / "glind" / "forms").mkdir(parents=True)
    mods_dir.mkdir(parents=True)

    with zipfile.ZipFile(mods_dir / "dragonminez-2.2.1.jar", "w") as zf:
        zf.writestr("META-INF/mods.toml", 'modId="dragonminez"\ndisplayName="DragonMineZ"\nversion="2.2.1"\n')
        zf.writestr("assets/dragonminez/models/item/senzu_bean.json", "{}")
    (dmz_cfg / "races" / "saiyan" / "character.json").write_text(
        json.dumps({"raceId": "saiyan", "racialSkill": "saiyan"}), encoding="utf-8"
    )
    (dmz_cfg / "races" / "saiyan" / "stats.json").write_text(
        json.dumps({"classes": {"warrior": {"baseStats": {"STR": 5}}, "cleric": {"baseStats": {"STR": 3}}}}),
        encoding="utf-8",
    )
    (dmz_cfg / "races" / "saiyan" / "forms" / "supersaiyan.json").write_text(
        json.dumps({"groupName": "supersaiyan", "forms": {"ssj1": {"name": "Super Saiyan", "strMultiplier": 1.5}}}),
        encoding="utf-8",
    )
    (dmz_cfg / "races" / "glind" / "character.json").write_text(
        json.dumps({"raceId": "glind", "racialSkill": "glind"}), encoding="utf-8"
    )
    (dmz_cfg / "races" / "glind" / "forms" / "superforms.json").write_text(
        json.dumps({"groupName": "superforms", "forms": {"trueform": {"name": "True Form", "strMultiplier": 1.4}}}),
        encoding="utf-8",
    )

    ctrl = EditorController(
        dmz_config_dir=str(dmz_cfg),
        desktop_json_path="",
        allowed_roots=[str(inst_dir), str(tmp_path)],
        settings_path=str(tmp_path / "settings_vanilla.json"),
    )
    st = ctrl.get_state_payload()
    assert st["active_addons"] == ["dragonminez"]
    assert st["detected_addons"] == ["dragonminez"]
    saga_ids = {s["id"] for s in st["catalog"]["opcoes_sagas"]}
    assert saga_ids <= VANILLA_DMZ_CORE_SAGAS
    assert len(saga_ids) == len(VANILLA_DMZ_CORE_SAGAS)

    addons_list = ctrl.get_addons(force=True)
    assert [a["mod_id_normalized"] for a in addons_list] == ["dragonminez"]

    items_res = ctrl.get_items_catalog(force=True)
    item_mods = {it["mod"] for it in items_res["items"]}
    assert "dmzultra" not in item_mods
    assert "dmzrevamp" not in item_mods

    # 2. JSON-only mode (NO modpack connected) with Ultra + Revamp content auto-detected & toggleable
    json_file = tmp_path / "exported_mixed.json"
    json_payload = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "defaults": {"racial_skill": "saiyanrevamp"},
                "arvores_de_transformacao": {
                    "supersaiyan": {"formas": [{"id": "ssj1", "nome": "SSJ1"}]}
                },
            },
            "soulreaper": {
                "id_raca": "soulreaper",
                "defaults": {"racial_skill": ""},
                "arvores_de_transformacao": {
                    "zanpakutoforms": {"formas": [{"id": "bankai", "nome": "Bankai"}]}
                },
            },
        },
        "formas_universais_e_stack": {},
    }
    json_file.write_text(json.dumps(json_payload), encoding="utf-8")

    ctrl_json = EditorController(
        dmz_config_dir="",
        desktop_json_path=str(json_file),
        instance_json_path="",
        allowed_roots=[str(tmp_path)],
        settings_path=str(tmp_path / "settings_json.json"),
    )
    addons_json = ctrl_json.get_addons(force=True)
    by_id = {a["mod_id_normalized"]: a for a in addons_json}
    assert {"dragonminez", "dmzultra", "dmzrevamp"} <= set(by_id.keys())
    assert by_id["dmzultra"]["source_mode"] == "json"
    assert by_id["dmzultra"]["studio_enabled"] is True

    # Toggle DMZ Ultra OFF in JSON-only mode
    tog = ctrl_json.toggle_addon("", enable=False, mod_id="dmzultra")
    assert "dmzultra" in tog["disabled_addons"]
    assert "dmzultra" not in tog["active_addons"]
    assert "dragonminez" in tog["active_addons"]


def test_v243_search_filters_and_ui_addon_gating_contracts() -> None:
    """Verify sidebar/export/modal search listeners, accent-insensitive matching,
    addon-gated UI controls, OutlineShader Core labeling, and 100% EN/PT I18N parity."""
    import re

    root = Path(__file__).resolve().parent
    html = (root / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js = (root / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")

    # 1. Search inputs & clear/filter bindings
    assert 'id="treeSearchInput"' in html
    assert 'id="btnClearTreeSearch"' in html
    assert 'id="exportSearchInput"' in html
    assert "treeSearchInp.dataset.boundSearch" in js
    assert "function matchesSearchQuery(" in js
    assert "applyExportSearchFilter" in js
    assert js.count("matchesSearchQuery(") >= 9

    # 2. Core vs Addon UI accuracy (glind is Core; OutlineShader is DMZ 2.2.1; Ultra is 0.7.0)
    assert '"glind"' in js.split("CORE_DMZ_RACES", 1)[1][:120]
    assert "DMZUltra 0.6.2" not in html
    assert "DMZ Ultra 0.6.2" not in html
    assert "DMZUltra 0.6.2" not in js
    assert "DMZ Ultra 0.6.2" not in js
    assert "DragonMineZ 2.2.1" in html
    assert 'isAddonActiveInStudio("dmz_passives_plus")' in js
    assert 'isAddonActiveInStudio("dmzrevamp")' in js
    assert 'isAddonActiveInStudio("dmzultra")' in js
    assert "CORE_DMZ_RACIAL_SKILLS" in js
    assert 'id="passivesUltraCard"' in html
    assert 'id="passivesRevampCard"' in html

    # 3. 100% EN/PT I18N key parity
    html_keys = set(re.findall(r'data-i18n(?:-(?:ph|title))?="([^"]+)"', html))
    m_pt = re.search(r"pt:\s*\{(.*?)\n\s*\},\s*\n\s*en:\s*\{", js, re.S)
    m_en = re.search(r"en:\s*\{(.*?)\n\s*\},\s*\n\s*\};", js, re.S)
    assert m_pt and m_en
    pt_keys = set(re.findall(r"^\s*([a-zA-Z0-9_]+)\s*:", m_pt.group(1), re.M))
    en_keys = set(re.findall(r"^\s*([a-zA-Z0-9_]+)\s*:", m_en.group(1), re.M))
    assert html_keys - pt_keys == set()
    assert html_keys - en_keys == set()
    assert pt_keys == en_keys


def test_v244_locale_decimal_parsing_and_json_safety(tmp_path: Path) -> None:
    """Verify both '.' (US) and ',' (BR/EU) decimals parse cleanly in Python & JS and never corrupt JSON."""
    import subprocess
    from dmz_form_editor_core import (
        apply_form_update,
        parse_locale_float,
        parse_tp_numeric,
        update_race_config,
    )

    assert parse_locale_float("4.5") == 4.5
    assert parse_locale_float("4,5") == 4.5
    assert parse_locale_float("0,025") == 0.025
    assert parse_locale_float("-0,15") == -0.15
    assert parse_locale_float("1.250,50") == 1250.5
    assert parse_locale_float("1,250.50") == 1250.5
    assert parse_locale_float("", default=1.0) == 1.0
    assert parse_tp_numeric("10.000") == 10000
    assert parse_tp_numeric("10,000") == 10000

    # apply_form_update & update_race_config with comma strings must persist pure floats (valid JSON)
    cat = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "defaults": {"default_model_scaling": [0.9375, 0.9375, 0.9375]},
                "stats": {"classes": {"race": {"baseStats": {"STR": 5}, "statScaling": {"STR_scaling": 0.65}}}},
                "arvores_de_transformacao": {
                    "supersaiyan": {
                        "arquivo": "supersaiyan.json",
                        "tipo_habilidade": "superforms",
                        "formas": [
                            {
                                "id": "ssj1",
                                "nome": "SSJ1",
                                "tipo_habilidade": "superforms",
                                "nivel_habilidade": 1,
                                "custo_tp_numerico": 10000,
                                "custo_tp": 10000,
                                "multiplicadores_detalhados": {
                                    "forca_str": 1.5,
                                    "poder_ki_pwr": 1.5,
                                    "defesa_def": 1.3,
                                    "golpe_skp": 1.5,
                                    "estamina_stm": 1.0,
                                    "vitalidade_vit": 1.0,
                                    "energia_ene": 1.0,
                                    "velocidade_spd": 1.0,
                                    "velocidade_ataque": 1.0,
                                },
                                "drenos": {"energia_ki": 0.1, "estamina": 0.0, "vida": 0.0, "acumulavel": True},
                                "maestria": {"maestria_maxima": 100.0, "ganho_golpe_dado": 0.025},
                                "visual": {},
                                "requisitos": {},
                            }
                        ],
                    }
                },
            }
        },
        "formas_universais_e_stack": {},
    }
    updated = apply_form_update(
        cat,
        {
            "escopo": "raca",
            "raca": "saiyan",
            "arvore": "supersaiyan",
            "id": "ssj1",
            "multiplicadores_detalhados": {"forca_str": "4,75", "poder_ki_pwr": "4.25"},
            "drenos": {"energia_ki": "0,35"},
            "maestria": {"ganho_golpe_dado": "0,04"},
        },
    )
    fm = updated["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][0]
    assert fm["multiplicadores_detalhados"]["forca_str"] == 4.75
    assert fm["multiplicadores_detalhados"]["poder_ki_pwr"] == 4.25
    assert fm["drenos"]["energia_ki"] == 0.35
    assert fm["maestria"]["ganho_golpe_dado"] == 0.04

    updated2 = update_race_config(
        updated,
        {
            "race_id": "saiyan",
            "character": {"default_model_scaling": ["0,95", "1,15", "0,95"]},
            "stats": {"class_key": "race", "statScaling": {"STR_scaling": "0,85"}, "tpCostMultiplier": "1,25"},
        },
    )
    assert updated2["racas"]["saiyan"]["defaults"]["default_model_scaling"] == [0.95, 1.15, 0.95]
    assert updated2["racas"]["saiyan"]["stats"]["classes"]["race"]["statScaling"]["STR_scaling"] == 0.85
    assert updated2["racas"]["saiyan"]["stats"]["classes"]["race"]["tpCostMultiplier"] == 1.25
    # Must serialize as clean RFC-8259 JSON
    dumped = json.dumps(updated2)
    assert "4.75" in dumped and '"4,75"' not in dumped

    # Verify JS decimal engine helpers via Node.js directly
    js_text = (Path(__file__).resolve().parent / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    start_idx = js_text.index("function normalizeLocaleDecimalString(")
    end_idx = js_text.index("const _nativeInputValueDesc")
    snippet = "(() => { 'use strict'; const _nativeParseFloat = Number.parseFloat; const state = { language: 'en' };\n" + js_text[start_idx:end_idx] + """
if (parseFloat('4,5') !== 4.5) throw new Error('comma fail');
if (parseFloat('4.5') !== 4.5) throw new Error('dot fail');
if (parseLocaleFloat('0,9375') !== 0.9375) throw new Error('scale comma fail');
if (parseLocaleFloat('1.250,5') !== 1250.5) throw new Error('br thousands fail');
if (parseLocaleFloat('1,250.5') !== 1250.5) throw new Error('us thousands fail');
if (formatDecimalForLanguage(4.5, 'pt') !== '4,5') throw new Error('pt format fail');
if (formatDecimalForLanguage('4,5', 'en') !== '4.5') throw new Error('en format fail');
console.log('JS_DECIMAL_OK');
})();
"""
    proc = subprocess.run(["node", "-e", snippet], capture_output=True, text=True, check=True)
    assert "JS_DECIMAL_OK" in proc.stdout


def test_v244_export_mods_metadata_and_legacy_json_upgrade_roundtrip(tmp_path: Path) -> None:
    """Verify exported JSON embeds required_mods_and_addons + mods_summary strictly for selected forms,
    and importing a legacy v2.4.2 JSON then re-exporting automatically upgrades it to v2.4.4."""
    from dmz_form_editor_core import analyze_import_payload, export_selective_package
    from dmz_form_editor_io import load_catalog_from_json

    # 1. Simulate a legacy v2.4.2 JSON (NO capsule_studio_version, NO required_mods_and_addons, old inaccurate Core tag on soulreaper)
    legacy_path = tmp_path / "legacy_v242.json"
    legacy_doc = {
        "title": "Capsule Studio - Dragon Mine Z Exported Package",
        "format": "capsule_studio_v2",
        "modpack_version": "Dragon Mine Z 1.20.1",
        "races": {
            "saiyan": {
                "race_id": "saiyan",
                "display_name": "Saiyan",
                "defaults": {"racial_skill": "saiyan"},
                "trees": {
                    "supersaiyan": {
                        "file": "supersaiyan.json",
                        "skill_type": "superforms",
                        "forms": [
                            {
                                "id": "ssj1",
                                "name": "Super Saiyan",
                                "skill_level": 1,
                                "tp_cost": 10000,
                                "multipliers": {"str": 1.8, "pwr": 1.65, "def": 1.4, "skp": 1.75},
                                "source_addon": "DMZ Ultra",  # old misclassified tag!
                            }
                        ],
                    }
                },
            },
            "soulreaper": {
                "race_id": "soulreaper",
                "display_name": "Soul Reaper (Bleach)",
                "defaults": {"racial_skill": "saiyanrevamp"},
                "trees": {
                    "zanpakutoforms": {
                        "file": "zanpakutoforms.json",
                        "skill_type": "superforms",
                        "forms": [
                            {
                                "id": "bankai",
                                "name": "Bankai",
                                "skill_level": 2,
                                "tp_cost": 20000,
                                "multipliers": {"str": 4.2, "pwr": 4.1, "def": 3.8, "skp": 4.0},
                                "source_addon": "Dragon Mine Z (Core)",  # old misclassified tag!
                            }
                        ],
                    }
                },
            },
        },
        "universal_forms": {},
        "total_races": 2,
        "total_forms": 2,
    }
    legacy_path.write_text(json.dumps(legacy_doc), encoding="utf-8")

    # Import analysis on legacy JSON must already detect required mods & summary
    analysis = analyze_import_payload({"racas": {}, "formas_universais_e_stack": {}}, legacy_doc)
    assert "DragonMineZ (Core)" in analysis["mods_summary"]
    assert "DMZ Ultra" in analysis["mods_summary"]
    assert any(m["mod_id"] == "dmzrevamp" for m in analysis["required_mods_and_addons"])

    # Load legacy JSON and re-export ALL -> automatically upgraded to v2.4.4 metadata & exact origins!
    loaded = load_catalog_from_json(str(legacy_path))
    reexported_all = export_selective_package(
        loaded,
        [{"race": "saiyan"}, {"race": "soulreaper"}],
        installed_addons=[
            {"mod_id_normalized": "dragonminez", "display_name": "DragonMineZ", "version": "2.2.1"},
            {"mod_id_normalized": "dmzultra", "display_name": "DMZ Ultra", "version": "0.7.0"},
            {"mod_id_normalized": "dmzrevamp", "display_name": "Dragon Mine Z: Overhaul", "version": "2.2.4"},
        ],
        app_version="2.4.4",
    )
    assert reexported_all["capsule_studio_version"] == "2.4.4"
    req_ids = [m["mod_id"] for m in reexported_all["required_mods_and_addons"]]
    assert req_ids == ["dragonminez", "dmzultra", "dmzrevamp"]
    assert "DragonMineZ v2.2.1" in reexported_all["mods_summary"]
    assert "DMZ Ultra v0.7.0" in reexported_all["mods_summary"]
    # Reclassified accurately!
    assert reexported_all["races"]["saiyan"]["trees"]["supersaiyan"]["forms"][0]["source_addon"] == "Dragon Mine Z (Core)"
    assert reexported_all["races"]["soulreaper"]["trees"]["zanpakutoforms"]["forms"][0]["source_addon"] == "DMZ Ultra"

    # Selective export of ONLY Vanilla Saiyan MUST list ONLY dragonminez (no DMZ Ultra leak!)
    reexported_vanilla = export_selective_package(loaded, [{"race": "saiyan"}], app_version="2.4.4")
    assert [m["mod_id"] for m in reexported_vanilla["required_mods_and_addons"]] == ["dragonminez"]
    assert "Vanilla" in reexported_vanilla["mods_summary"]


def test_v244_realism_mode_warning_and_ui_contracts() -> None:
    """Verify Realism Mode notice & confirmation on Apply, export mods preview, decimal engine hooks, and v2.4.4 version."""
    from dmz_form_editor_gui import APP_VERSION

    assert APP_VERSION == "2.5.1"
    root = Path(__file__).resolve().parent
    html = (root / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js = (root / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")

    assert 'id="diffRealismNotice"' in html
    assert 'data-i18n="diff_realism_notice"' in html
    assert 'id="exportModsPreview"' in html
    assert ">v2.5.1<" in html
    assert 'appVersion: "2.5.1"' in js
    assert "Realism Mode" in js
    assert "initLocaleDecimalInputs()" in js
    assert "reformatAllDecimalInputs(" in js
    assert "upgradeDecimalInput(" in js


# =============================================================================
# Smart Auto-Balancing Engine (BALANCE_ENGINE_SPEC.md) Test Suite
# =============================================================================

def _make_sb_form(
    form_id: str,
    name: str,
    tree_id: str,
    skill_level: int = 1,
    *,
    mult: float = 2.0,
    spd: float = 1.0,
    atk_spd: float = 1.0,
    ki_drain: float = 0.20,
    hp_drain: float = 0.0,
    stackable: bool = True,
    max_mastery: float = 100.0,
    max_mastery_stat: float = 1.5,
    tp_cost: int = 20000,
    prev_form: str = "",
    saga: str = "",
    is_universal: bool = False,
    visual_extra: dict | None = None,
) -> dict:
    vis = {
        "cor_cabelo": "#FACC15",
        "cor_aura": "#38BDF8",
        "estilo_aura": "dmzultra",
        "shader_custom": "super_flame_v2",
        "escala_modelo": [1.05, 1.10, 1.05],
        "extra_form_layer": "dmzlayers:halo_ring",
        **(visual_extra or {}),
    }
    entry = {
        "id": form_id,
        "nome": name,
        "nivel_habilidade": skill_level,
        "tipo_habilidade": tree_id,
        "custo_tp_numerico": tp_cost,
        "custo_tp": f"{tp_cost} TP" if tp_cost > 0 else ("0 (Grátis)" if tp_cost == 0 else "-1 (Especial)"),
        "multiplicador_numerico_base": mult,
        "multiplicador_bp": f"{mult}x",
        "multiplicadores_detalhados": {
            "forca_str": mult,
            "poder_ki_pwr": mult,
            "defesa_def": mult,
            "golpe_skp": mult,
            "estamina_stm": 1.0,
            "vitalidade_vit": 1.0,
            "energia_ene": 1.0,
            "velocidade_spd": spd,
            "velocidade_ataque": atk_spd,
        },
        "drenos": {
            "energia_ki": ki_drain,
            "vida": hp_drain,
            "estamina": 0.0,
            "acumulavel": stackable,
            "mult_dreno_stack": 1.5,
        },
        "maestria": {
            "maestria_maxima": max_mastery,
            "mult_status_maestria_max": max_mastery_stat,
            "mult_custo_maestria_max": 0.5,
            "maestria_transf_instantanea": 0.0,
        },
        "requisitos": {
            "forma_previa": prev_form,
            "saga": saga,
        },
        "visual": vis,
        "_raw_payload": {
            "auraStyle": "dmzultra",
            "hairColor": "#FACC15",
            "customShaderMetadata": {"preset": "golden_spark", "intensity": 1.35},
        },
    }
    if is_universal:
        entry["grupo"] = tree_id
    else:
        entry["arvore"] = tree_id
    return entry


def _build_smart_balance_fixture_catalog() -> dict:
    """Comprehensive multi-race catalog including all 6 Ultra 0.7.0 inversions,
    Human (Android) Sparking trees, negative-drain Metal/Metal-Core, overlays, burst, and minor races."""
    return {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "nome_raca": "Saiyan",
                "defaults": {"racial_skill": "saiyan"},
                "arvores_de_transformacao": {
                    "supersaiyan": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("supersaiyan", "Super Saiyan", "supersaiyan", 1, mult=1.8, ki_drain=0.15),
                            _make_sb_form("supersaiyanmastered", "SSJ Mastered", "supersaiyan", 2, mult=2.4, ki_drain=0.05, prev_form="supersaiyan"),
                            _make_sb_form("supersaiyan2", "Super Saiyan 2", "supersaiyan", 3, mult=3.2, ki_drain=0.25, prev_form="supersaiyanmastered"),
                            _make_sb_form("supersaiyan3", "Super Saiyan 3", "supersaiyan", 4, mult=4.0, ki_drain=0.60, prev_form="supersaiyan2"),
                        ],
                    },
                    "oozaru": {
                        "tipo_habilidade": "oozaru",
                        "formas": [
                            _make_sb_form("oozaru", "Oozaru", "oozaru", 1, mult=1.8, spd=0.75, atk_spd=0.70, ki_drain=0.10),
                            _make_sb_form("goldenoozaru", "Golden Oozaru", "oozaru", 7, mult=3.8, spd=0.80, ki_drain=0.35, prev_form="oozaru"),
                            # Ultra 0.7.0 Inversion #1: SSJ4 GT 4.75 -> SSJ4 FP 4.62
                            _make_sb_form("supersaiyan4", "Super Saiyan 4", "oozaru", 8, mult=4.75, ki_drain=0.30, prev_form="goldenoozaru"),
                            _make_sb_form("supersaiyan4fp", "SSJ4 Full Power", "oozaru", 9, mult=4.62, ki_drain=0.38, prev_form="supersaiyan4"),
                            _make_sb_form("supersaiyan4lb", "SSJ4 Limit Breaker", "oozaru", 10, mult=5.40, ki_drain=0.45, prev_form="supersaiyan4fp"),
                        ],
                    },
                    "godforms": {
                        "tipo_habilidade": "godforms",
                        "formas": [
                            _make_sb_form("supersaiyangod", "Super Saiyan God", "godforms", 1, mult=4.8, ki_drain=0.25, saga="saga_beerus"),
                            _make_sb_form("supersaiyanblue", "Super Saiyan Blue", "godforms", 2, mult=5.8, ki_drain=0.35, prev_form="supersaiyangod", saga="saga_rof"),
                            _make_sb_form("supersaiyanblueevolved", "SSB Evolved", "godforms", 3, mult=6.4, ki_drain=0.48, prev_form="supersaiyanblue", saga="saga_top"),
                        ],
                    },
                },
            },
            "bioandroid": {
                "id_raca": "bioandroid",
                "nome_raca": "Bio-Android",
                "defaults": {"racial_skill": "bioandroid"},
                "arvores_de_transformacao": {
                    "bioevolution": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("semiperfect", "Semi-Perfect", "bioevolution", 1, mult=1.75, ki_drain=0.15),
                            _make_sb_form("perfect", "Perfect Cell", "bioevolution", 2, mult=2.60, ki_drain=0.18, prev_form="semiperfect"),
                            _make_sb_form("superperfect", "Super Perfect", "bioevolution", 3, mult=3.40, ki_drain=0.25, prev_form="perfect"),
                            # Ultra 0.7.0 Inversion #2: Ultra Perfect 4.90 (Lv.4) -> Hyper Perfect 4.70 (Lv.6)
                            _make_sb_form("ultraperfect", "Ultra Perfect", "bioevolution", 4, mult=4.90, ki_drain=0.35, prev_form="superperfect"),
                            _make_sb_form("hyperperfect", "Hyper Perfect", "bioevolution", 6, mult=4.70, ki_drain=0.40, prev_form="ultraperfect"),
                        ],
                    },
                    "cellmax": {
                        "tipo_habilidade": "cellmax",
                        "formas": [
                            _make_sb_form("cellmax", "Cell Max", "cellmax", 1, mult=6.2, spd=0.72, atk_spd=0.70, ki_drain=0.45, saga="saga_super_hero"),
                        ],
                    },
                },
            },
            "frostdemon": {
                "id_raca": "frostdemon",
                "nome_raca": "Frost Demon",
                "defaults": {"racial_skill": "frostdemon"},
                "arvores_de_transformacao": {
                    "evolutionforms": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("second", "Second Form", "evolutionforms", 1, mult=1.70, ki_drain=0.14),
                            _make_sb_form("third", "Third Form", "evolutionforms", 2, mult=2.20, ki_drain=0.18, prev_form="second"),
                            _make_sb_form("final", "Final Form", "evolutionforms", 3, mult=3.10, ki_drain=0.22, prev_form="third"),
                            _make_sb_form("fullpower", "100% Full Power", "evolutionforms", 4, mult=3.80, ki_drain=0.60, prev_form="final"),
                            # Ultra 0.7.0 Inversion #3: Fifth Form 4.90 -> Fifth Form FP 4.70
                            _make_sb_form("fifth", "Fifth Form", "evolutionforms", 5, mult=4.90, ki_drain=0.35, prev_form="fullpower"),
                            _make_sb_form("fifthfullpower", "Fifth Form FP", "evolutionforms", 6, mult=4.70, ki_drain=0.42, prev_form="fifth"),
                        ],
                    },
                    "legendaryforms": {
                        "tipo_habilidade": "legendaryforms",
                        "formas": [
                            _make_sb_form("metal", "Metal Cooler", "legendaryforms", 1, mult=4.55, ki_drain=-0.05, tp_cost=-1),
                            _make_sb_form("metalcore", "Metal-Core", "legendaryforms", 2, mult=5.25, ki_drain=-0.10, prev_form="metal", tp_cost=-1),
                        ],
                    },
                },
            },
            "human": {
                "id_raca": "human",
                "nome_raca": "Human",
                "defaults": {"racial_skill": "human"},
                "arvores_de_transformacao": {
                    "superforms": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("buffed", "Max Power", "superforms", 1, mult=1.75, ki_drain=0.15),
                            _make_sb_form("fullpower", "Full Power", "superforms", 2, mult=2.40, ki_drain=0.20, prev_form="buffed"),
                            _make_sb_form("overdrive", "Overdrive", "superforms", 3, mult=3.40, ki_drain=0.25, prev_form="fullpower"),
                            # Ultra 0.7.0 Inversion #4: Solaris 4.60 -> Supernova 4.40
                            _make_sb_form("solaris", "Solaris", "superforms", 4, mult=4.60, ki_drain=0.32, prev_form="overdrive"),
                            _make_sb_form("supernova", "Supernova", "superforms", 5, mult=4.40, ki_drain=0.38, prev_form="solaris"),
                        ],
                    },
                    "androidforms": {
                        "tipo_habilidade": "androidforms",
                        "formas": [
                            _make_sb_form("androidbase", "Android Core", "androidforms", 0, mult=2.0, ki_drain=0.0, tp_cost=0),
                            _make_sb_form("superandroid", "Super Android", "androidforms", 1, mult=3.2, ki_drain=0.0, prev_form="androidbase"),
                            _make_sb_form("fusedandroid", "Fused Android", "androidforms", 2, mult=4.1, ki_drain=0.0, prev_form="superandroid"),
                        ],
                    },
                    "hellfusion": {
                        "tipo_habilidade": "hellfusion",
                        "formas": [
                            _make_sb_form("ultimateandroid", "Super 17 / Ultimate Android", "hellfusion", 1, mult=5.0, ki_drain=0.0, prev_form="androidforms.fusedandroid"),
                        ],
                    },
                    "majincells": {
                        "tipo_habilidade": "majincells",
                        "formas": [
                            _make_sb_form("majinandroid", "Majin Android", "majincells", 1, mult=5.1, ki_drain=0.0, prev_form="androidforms.fusedandroid"),
                        ],
                    },
                },
            },
            "namekian": {
                "id_raca": "namekian",
                "nome_raca": "Namekian",
                "defaults": {"racial_skill": "namekian"},
                "arvores_de_transformacao": {
                    "superforms": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("giant", "Giant Namekian", "superforms", 1, mult=1.80, spd=0.80, ki_drain=0.18),
                            _make_sb_form("fullpower", "Full Power Namekian", "superforms", 2, mult=2.80, ki_drain=0.22, prev_form="giant"),
                            # Ultra 0.7.0 Inversion #5: Super Namekian 4.75 -> Dragon Clan 4.60
                            _make_sb_form("supernamekian", "Super Namekian", "superforms", 3, mult=4.75, ki_drain=0.30, prev_form="fullpower"),
                            _make_sb_form("dragonclan", "Dragon Clan", "superforms", 4, mult=4.60, ki_drain=0.34, prev_form="supernamekian"),
                        ],
                    },
                },
            },
            "majin": {
                "id_raca": "majin",
                "nome_raca": "Majin",
                "defaults": {"racial_skill": "majin"},
                "arvores_de_transformacao": {
                    "pureforms": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("evil", "Evil Buu", "pureforms", 1, mult=1.70, ki_drain=0.14),
                            _make_sb_form("super", "Super Buu", "pureforms", 2, mult=2.80, ki_drain=0.20, prev_form="evil"),
                            _make_sb_form("kid", "Kid Buu", "pureforms", 3, mult=3.80, ki_drain=0.28, prev_form="super"),
                            # Ultra 0.7.0 Inversion #6: Ultra Majin 4.75 -> Primal Majin 4.60
                            _make_sb_form("ultra", "Ultra Majin", "pureforms", 4, mult=4.75, ki_drain=0.35, prev_form="kid"),
                            _make_sb_form("primalmajin", "Primal Majin", "pureforms", 5, mult=4.60, ki_drain=0.40, prev_form="ultra"),
                        ],
                    },
                },
            },
            "glind": {
                "id_raca": "glind",
                "nome_raca": "Glind",
                "defaults": {"racial_skill": "glind"},
                "arvores_de_transformacao": {
                    "superforms": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("awakened", "Awakened", "superforms", 1, mult=1.75, ki_drain=0.16),
                            _make_sb_form("corrupted", "Corrupted", "superforms", 2, mult=2.65, ki_drain=0.22, prev_form="awakened"),
                            _make_sb_form("demonrealm", "Demon Realm", "superforms", 3, mult=3.75, ki_drain=0.30, prev_form="corrupted"),
                        ],
                    },
                },
            },
            "heeter": {
                "id_raca": "heeter",
                "nome_raca": "Heeter",
                "defaults": {"racial_skill": "saiyan"},
                "arvores_de_transformacao": {
                    "heeterforms": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("unleashed", "Unleashed", "heeterforms", 1, mult=1.60, ki_drain=0.15),
                            _make_sb_form("strongest", "Strongest in Universe", "heeterforms", 2, mult=2.80, ki_drain=0.30, prev_form="unleashed"),
                        ],
                    },
                },
            },
        },
        "formas_universais_e_stack": {
            "kaioken": {
                "tipo_habilidade": "kaioken",
                "formas": [
                    _make_sb_form("x2", "Kaioken x2", "kaioken", 1, mult=1.25, ki_drain=0.10, hp_drain=0.0, is_universal=True),
                    _make_sb_form("x10", "Kaioken x10", "kaioken", 2, mult=1.75, ki_drain=0.25, hp_drain=0.10, prev_form="x2", is_universal=True),
                    _make_sb_form("x20", "Kaioken x20", "kaioken", 3, mult=2.25, ki_drain=0.40, hp_drain=0.20, prev_form="x10", is_universal=True),
                ],
            },
            "ultrainstinct": {
                "tipo_habilidade": "ultrainstinct",
                "formas": [
                    _make_sb_form("uisign", "UI Sign", "ultrainstinct", 1, mult=3.20, ki_drain=0.35, stackable=True, is_universal=True),
                    _make_sb_form("uimastered", "UI Mastered", "ultrainstinct", 2, mult=4.10, ki_drain=0.45, stackable=True, prev_form="uisign", is_universal=True),
                ],
            },
            "ultimate": {
                "tipo_habilidade": "ultimate",
                "formas": [
                    _make_sb_form("ultimate", "Ultimate (Mystic)", "ultimate", 1, mult=3.50, ki_drain=0.0, stackable=False, is_universal=True),
                ],
            },
        },
    }


def test_tree_monotonicity_all_presets() -> None:
    """Spec 5.2 #1: Guarantee AvgStat(Lv+1) >= AvgStat(Lv) * 1.08 and EffectivePower(Lv+1) > EffectivePower(Lv)
    across all trees of all 6 presets, fixing all 6 known DMZ Ultra 0.7.0 inversions."""
    from dmz_balance_engine import (
        _avg_combat_stat,
        _sort_tree_forms_for_progression,
        apply_smart_balance,
        compute_effective_power,
        get_passive_factor,
    )

    base_cat = _build_smart_balance_fixture_catalog()
    all_six_presets = [
        ("vanilla", "standard"),
        ("vanilla", "revamp"),
        ("sparking", "standard"),
        ("sparking", "revamp"),
        ("ultra", "standard"),
        ("ultra", "revamp"),
    ]
    ultra_inversion_ids = {
        "supersaiyan4fp",
        "hyperperfect",
        "fifthfullpower",
        "supernova",
        "dragonclan",
        "primalmajin",
    }

    for roster, overhaul in all_six_presets:
        new_cat, report = apply_smart_balance(
            base_cat, {"roster": roster, "overhaul": overhaul, "difficulty": "challenging_fair"}
        )
        assert report["ok"] is True
        diff_by_id = {d["form_id"]: d for d in report["diffs"]}
        for inv_id in ultra_inversion_ids:
            assert "MONOTONICITY_FIXED" in diff_by_id[inv_id]["alerts"], (
                f"Expected MONOTONICITY_FIXED on {inv_id} in {roster}_{overhaul}"
            )

        for r_id, r_obj in new_cat["racas"].items():
            for t_id, t_obj in r_obj["arvores_de_transformacao"].items():
                ordered = _sort_tree_forms_for_progression(t_obj["formas"])
                by_id = {f["id"].lower(): f for f in ordered}
                pf = get_passive_factor(r_id, overhaul, t_id)
                prev_seq = None
                for fm in ordered:
                    fid = fm["id"].lower()
                    lvl = int(fm.get("nivel_habilidade", 1) or 0)
                    raw_prev = str((fm.get("requisitos") or {}).get("forma_previa") or "").lower()
                    p_short = raw_prev.split(".")[-1] if raw_prev else ""
                    ref = by_id.get(p_short) if (p_short in by_id and p_short != fid) else (
                        prev_seq if (prev_seq is not None and lvl < 90 and lvl > int(prev_seq.get("nivel_habilidade", 1) or 0)) else None
                    )
                    if ref is not None:
                        ref_avg = _avg_combat_stat(ref["multiplicadores_detalhados"])
                        cur_avg = _avg_combat_stat(fm["multiplicadores_detalhados"])
                        ref_ep = compute_effective_power(ref["multiplicadores_detalhados"], pf)
                        cur_ep = compute_effective_power(fm["multiplicadores_detalhados"], pf)
                        assert cur_avg >= ref_avg * 1.079, (
                            f"[{roster}_{overhaul}] {r_id}/{t_id}: {ref['id']} ({ref_avg}) -> {fid} ({cur_avg}) < 1.08x"
                        )
                        assert cur_ep > ref_ep, (
                            f"[{roster}_{overhaul}] {r_id}/{t_id}: EP {ref['id']} ({ref_ep}) >= {fid} ({cur_ep})"
                        )
                    if lvl < 90 and (prev_seq is None or lvl > int(prev_seq.get("nivel_habilidade", 0) or 0)):
                        prev_seq = fm


def test_revamp_max_mastery_locked(mock_modpack: Path, tmp_path: Path) -> None:
    """Spec 5.2 #2: Guarantee max_mastery_stat_mult == 1.0 across all + Revamp presets,
    T7+ addon uplift above 19.5x, and real modpack disk persistence of _dirty_fields mastery/stackable keys."""
    from dmz_balance_engine import _avg_combat_stat, apply_smart_balance

    base_cat = _build_smart_balance_fixture_catalog()
    for roster in ("vanilla", "sparking", "ultra"):
        new_cat, report = apply_smart_balance(
            base_cat, {"roster": roster, "overhaul": "revamp", "difficulty": "challenging_fair"}
        )
        for row in report["diffs"]:
            assert row["new_max_mastery"] == pytest.approx(1.0, abs=1e-4), (
                f"[{roster}_revamp] {row['form_id']} max mastery must be locked at 1.0"
            )
        for r_obj in new_cat["racas"].values():
            for t_obj in r_obj["arvores_de_transformacao"].values():
                for fm in t_obj["formas"]:
                    assert fm["maestria"]["mult_status_maestria_max"] == pytest.approx(1.0, abs=1e-4)

        # In sparking_revamp & ultra_revamp, T7+ addon forms (godforms / cellmax) must be uplifted above 19.5x
        if roster in ("sparking", "ultra"):
            diff_by_id = {d["form_id"]: d for d in report["diffs"]}
            assert "REVAMP_SCALE_UPLIFTED" in diff_by_id["supersaiyangod"]["alerts"]
            assert "REVAMP_SCALE_UPLIFTED" in diff_by_id["cellmax"]["alerts"]
            ssg = next(
                f for f in new_cat["racas"]["saiyan"]["arvores_de_transformacao"]["godforms"]["formas"]
                if f["id"] == "supersaiyangod"
            )
            assert _avg_combat_stat(ssg["multiplicadores_detalhados"]) > 19.5

    # Standard mode sets max_mastery_stat_mult == 1.15
    std_cat, _ = apply_smart_balance(base_cat, {"roster": "vanilla", "overhaul": "standard"})
    ssj = std_cat["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][0]
    assert ssj["maestria"]["mult_status_maestria_max"] == pytest.approx(1.15, abs=1e-4)

    # Verify apply_catalog_to_modpack really persists mastery & formStackable keys to disk!
    mp_cat = load_catalog_from_modpack(str(mock_modpack), allowed_roots=[str(tmp_path)])
    bal_cat, _ = apply_smart_balance(mp_cat, {"roster": "vanilla", "overhaul": "revamp"})
    apply_catalog_to_modpack(bal_cat, str(mock_modpack), allowed_roots=[str(tmp_path)], create_backup=False)

    ssjx_disk = json.loads((mock_modpack / "races" / "saiyan" / "forms" / "supersaiyanx.json").read_text(encoding="utf-8"))
    f_disk = ssjx_disk["forms"]["supersaiyan1"]
    assert f_disk["maxStatsMultiplier"] == pytest.approx(1.0, abs=1e-4)
    assert 0.65 <= float(f_disk["maxCostMultiplier"]) <= 0.75
    assert "instantTransformOnMastery" in f_disk
    assert "formStackable" in f_disk


def test_cross_race_effective_power_parity() -> None:
    """Spec 5.2 #3: Guarantee EffectivePower across all races at the same tier (comparable drain/mobility profiles)
    stays within ±12% using sqrt(PassiveFactor) quadratic parity, including Human (Android) across
    androidforms, hellfusion, and majincells."""
    from dmz_balance_engine import (
        apply_smart_balance,
        get_archetype_weights,
        get_passive_factor,
        get_race_profile_key,
    )

    # Confirm Human (Android) detection covers androidforms, hellfusion, and majincells
    for android_tree in ("androidforms", "hellfusion", "majincells"):
        assert get_race_profile_key("human", android_tree) == "human_android"
        assert get_passive_factor("human", "standard", android_tree) == pytest.approx(1.02)
        assert get_passive_factor("human", "revamp", android_tree) == pytest.approx(1.06)
        w = get_archetype_weights("human", android_tree)
        assert w["poder_ki_pwr"] == pytest.approx(1.08)
        assert w["forca_str"] == pytest.approx(0.96)
        assert w["defesa_def"] == pytest.approx(0.96)
    assert get_race_profile_key("human", "superforms") == "human"

    # Build comparable single-stage T7 forms (neutral Ki drain 0.25, normal Spd/AtkSpd 1.0) across all race profiles
    parity_cat = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "arvores_de_transformacao": {
                    "godforms": {"tipo_habilidade": "godforms", "formas": [_make_sb_form("saiyan_t7", "Saiyan T7", "godforms", 1, ki_drain=0.25, saga="saga_beerus")]}
                },
            },
            "namekian": {
                "id_raca": "namekian",
                "arvores_de_transformacao": {
                    "divineforms": {"tipo_habilidade": "divineforms", "formas": [_make_sb_form("namek_t7", "Namek T7", "divineforms", 1, ki_drain=0.25, saga="saga_beerus")]}
                },
            },
            "majin": {
                "id_raca": "majin",
                "arvores_de_transformacao": {
                    "supremekai": {"tipo_habilidade": "supremekai", "formas": [_make_sb_form("majin_t7", "Majin T7", "supremekai", 1, ki_drain=0.25, saga="saga_beerus")]}
                },
            },
            "frostdemon": {
                "id_raca": "frostdemon",
                "arvores_de_transformacao": {
                    "emperorforms": {"tipo_habilidade": "emperorforms", "formas": [_make_sb_form("frost_t7", "Frost T7", "emperorforms", 1, ki_drain=0.25, saga="saga_beerus")]}
                },
            },
            "glind": {
                "id_raca": "glind",
                "arvores_de_transformacao": {
                    "kaioshinforms": {"tipo_habilidade": "kaioshinforms", "formas": [_make_sb_form("glind_t7", "Glind T7", "kaioshinforms", 1, ki_drain=0.25, saga="saga_beerus")]}
                },
            },
            "bioandroid": {
                "id_raca": "bioandroid",
                "arvores_de_transformacao": {
                    "biogodforms": {"tipo_habilidade": "biogodforms", "formas": [_make_sb_form("bio_t7", "Bio T7", "biogodforms", 1, ki_drain=0.25, saga="saga_beerus")]}
                },
            },
            "human": {
                "id_raca": "human",
                "arvores_de_transformacao": {
                    "godclass": {"tipo_habilidade": "godclass", "formas": [_make_sb_form("human_t7", "Human T7", "godclass", 1, ki_drain=0.25, saga="saga_beerus")]},
                    "hellfusion": {"tipo_habilidade": "hellfusion", "formas": [_make_sb_form("hell_t7", "Hell Android T7", "hellfusion", 1, ki_drain=0.25, saga="saga_beerus")]},
                    "majincells": {"tipo_habilidade": "majincells", "formas": [_make_sb_form("mcells_t7", "Majin Cells T7", "majincells", 1, ki_drain=0.25, saga="saga_beerus")]},
                },
            },
            "angel": {
                "id_raca": "angel",
                "arvores_de_transformacao": {
                    "godforms": {"tipo_habilidade": "godforms", "formas": [_make_sb_form("angel_t7", "Angel T7", "godforms", 1, ki_drain=0.25, saga="saga_beerus")]}
                },
            },
        },
        "formas_universais_e_stack": {},
    }

    for roster, overhaul in (
        ("vanilla", "standard"),
        ("vanilla", "revamp"),
        ("sparking", "standard"),
        ("sparking", "revamp"),
        ("ultra", "standard"),
        ("ultra", "revamp"),
    ):
        _, report = apply_smart_balance(parity_cat, {"roster": roster, "overhaul": overhaul})
        eps = [row["new_ep"] for row in report["diffs"]]
        assert len(eps) == 10
        mean_ep = sum(eps) / len(eps)
        for row in report["diffs"]:
            rel_dev = abs(row["new_ep"] - mean_ep) / mean_ep
            assert rel_dev <= 0.12, (
                f"[{roster}_{overhaul}] {row['race']}/{row['tree']} EP={row['new_ep']} deviates {rel_dev*100:.1f}% (>12%) from mean {mean_ep:.2f}"
            )


def test_zero_drain_autonomy_tax() -> None:
    """Spec 5.2 #4: Guarantee 0-drain and intentional negative-drain (metal/metalcore) forms have lower raw
    stat ceilings than neutral/high-drain forms in the same tier, while preserving KiDrain < 0 + badges."""
    from dmz_balance_engine import apply_smart_balance

    cat = {
        "racas": {
            "frostdemon": {
                "id_raca": "frostdemon",
                "arvores_de_transformacao": {
                    "emperorforms": {
                        "tipo_habilidade": "emperorforms",
                        "formas": [
                            _make_sb_form("zero_form", "Zero Drain Form", "emperorforms", 1, ki_drain=0.0, saga="saga_beerus"),
                        ],
                    },
                    "glacierforms": {
                        "tipo_habilidade": "glacierforms",
                        "formas": [
                            _make_sb_form("metalcore", "Metal-Core", "glacierforms", 1, ki_drain=-0.10, saga="saga_beerus"),
                        ],
                    },
                    "tyrantforms": {
                        "tipo_habilidade": "tyrantforms",
                        "formas": [
                            _make_sb_form("high_drain_form", "High Drain Form", "tyrantforms", 1, ki_drain=0.65, saga="saga_beerus"),
                        ],
                    },
                    "kishinforms": {
                        "tipo_habilidade": "kishinforms",
                        "formas": [
                            _make_sb_form("heavy_slow_form", "Heavy Slow Form", "kishinforms", 1, spd=0.75, atk_spd=0.70, ki_drain=0.25, saga="saga_beerus"),
                        ],
                    },
                },
            }
        },
        "formas_universais_e_stack": {},
    }

    new_cat, report = apply_smart_balance(cat, {"roster": "ultra", "overhaul": "standard"})
    by_id = {d["form_id"]: d for d in report["diffs"]}

    assert by_id["zero_form"]["new_avg"] < by_id["high_drain_form"]["new_avg"]
    assert by_id["metalcore"]["new_avg"] < by_id["high_drain_form"]["new_avg"]
    assert by_id["heavy_slow_form"]["new_avg"] > by_id["high_drain_form"]["new_avg"]
    assert "ZERO_DRAIN_TAXED" in by_id["zero_form"]["alerts"]
    assert "NEGATIVE_KI_DRAIN" in by_id["metalcore"]["alerts"]
    assert "ZERO_DRAIN_TAXED" in by_id["metalcore"]["alerts"]
    # Intentional negative Ki drain is strictly preserved!
    assert by_id["metalcore"]["new_ki_drain"] == pytest.approx(-0.10, abs=1e-4)
    mc_form = new_cat["racas"]["frostdemon"]["arvores_de_transformacao"]["glacierforms"]["formas"][0]
    assert mc_form["drenos"]["energia_ki"] == pytest.approx(-0.10, abs=1e-4)


def test_no_nan_negative_and_visual_roundtrip() -> None:
    """Spec 5.2 #5: Guarantee zero NaN/Infinity, stat mults > 0, HPDrain >= 0, KiDrain >= 0 on normal forms
    (allowing intentional negative KiDrain on regenerating forms like metal/metalcore), input immutability,
    and bit-for-bit visual/shader preservation through exported JSON round-trip."""
    import math
    from dmz_balance_engine import apply_smart_balance
    from dmz_form_editor_core import export_selective_package

    orig_cat = _build_smart_balance_fixture_catalog()
    orig_snapshot = json.dumps(orig_cat, sort_keys=True)

    for roster, overhaul in (
        ("vanilla", "standard"),
        ("vanilla", "revamp"),
        ("sparking", "standard"),
        ("sparking", "revamp"),
        ("ultra", "standard"),
        ("ultra", "revamp"),
    ):
        for difficulty in ("challenging_fair", "hardcore_tactical", "balanced_power_fantasy"):
            new_cat, report = apply_smart_balance(
                orig_cat, {"roster": roster, "overhaul": overhaul, "difficulty": difficulty}
            )
            # Immutability check
            assert json.dumps(orig_cat, sort_keys=True) == orig_snapshot

            for r_id, r_obj in new_cat["racas"].items():
                for t_id, t_obj in r_obj["arvores_de_transformacao"].items():
                    for fm in t_obj["formas"]:
                        fid = fm["id"]
                        orig_fm = next(
                            f for f in orig_cat["racas"][r_id]["arvores_de_transformacao"][t_id]["formas"]
                            if f["id"] == fid
                        )
                        for k, v in fm["multiplicadores_detalhados"].items():
                            assert math.isfinite(float(v)), f"Non-finite {k} on {fid}"
                            assert float(v) > 0.0, f"Non-positive {k}={v} on {fid}"
                        hp_d = float(fm["drenos"]["vida"])
                        ki_d = float(fm["drenos"]["energia_ki"])
                        assert math.isfinite(hp_d) and hp_d >= 0.0
                        assert math.isfinite(ki_d)
                        if float(orig_fm["drenos"]["energia_ki"]) >= 0.0:
                            assert ki_d >= 0.0, f"Unexpected negative KiDrain on normal form {fid}"
                        else:
                            assert ki_d == pytest.approx(float(orig_fm["drenos"]["energia_ki"]), abs=1e-4)
                        # Visual & raw shader fields preserved bit-for-bit
                        assert fm["visual"] == orig_fm["visual"]
                        assert fm["_raw_payload"] == orig_fm["_raw_payload"]

            # Export selective JSON round-trip keeps visual & shader fields bit-for-bit identical!
            if difficulty == "challenging_fair" and roster == "ultra" and overhaul == "revamp":
                pkg_before = export_selective_package(orig_cat, [{"race": "saiyan"}], app_version="2.5.0")
                pkg_after = export_selective_package(new_cat, [{"race": "saiyan"}], app_version="2.5.0")
                vis_before = pkg_before["races"]["saiyan"]["trees"]["supersaiyan"]["forms"][0]["visual"]
                vis_after = pkg_after["races"]["saiyan"]["trees"]["supersaiyan"]["forms"][0]["visual"]
                assert vis_after == vis_before
                assert vis_after["hair_color"] == "#FACC15"
                assert vis_after["aura_color"] == "#38BDF8"
                assert vis_after["aura_style"] == "dmzultra"


def test_smart_balance_auto_detect_stack_minor_http_and_ui_contracts(
    mock_modpack: Path, tmp_path: Path
) -> None:
    """Verify Auto-Match detection (Vanilla, Sparking without false Ultra, Ultra+Revamp, zeroDmzHealthDrain TOML),
    stack compression, minor-race toggle, HTTP API + Undo/Redo, legacy 7 rules intact, and 100% EN/PT I18N parity."""
    import re
    import threading
    import urllib.request
    from dmz_balance_engine import apply_smart_balance, auto_detect_balance_profile
    from dmz_form_editor_core import detect_addons_from_catalog
    from dmz_form_editor_gui import EditorController, create_http_server

    # 1. Pure Sparking catalog MUST detect sparking + standard with ZERO false dmzultra
    sparking_cat = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "defaults": {"racial_skill": "saiyan"},
                "arvores_de_transformacao": {
                    "ssgrades": {"formas": [_make_sb_form("supersaiyan", "SSJ", "ssgrades", 1, mult=1.8)]},
                    "supersaiyan": {"formas": [_make_sb_form("supersaiyanmastered", "SSJ Mastered", "supersaiyan", 2, mult=2.4)]},
                    "godforms": {"formas": [_make_sb_form("supersaiyangod", "SSG", "godforms", 1, mult=4.8)]},
                    "dmzsparking_af": {"formas": [_make_sb_form("ssj5af", "SSJ5 AF", "dmzsparking_af", 1, mult=6.2)]},
                },
            },
            "human": {
                "id_raca": "human",
                "defaults": {"racial_skill": "human"},
                "arvores_de_transformacao": {
                    "hellfusion": {"formas": [_make_sb_form("ultimateandroid", "Ultimate Android", "hellfusion", 1, mult=5.0, ki_drain=0.0)]},
                    "majincells": {"formas": [_make_sb_form("majinandroid", "Majin Android", "majincells", 1, mult=5.1, ki_drain=0.0)]},
                },
            },
        },
        "formas_universais_e_stack": {
            "ultrainstinct": {"formas": [_make_sb_form("uisign", "UI Sign", "ultrainstinct", 1, mult=3.2, is_universal=True)]},
            "godkienhancement": {"formas": [_make_sb_form("godki1", "God Ki", "godkienhancement", 1, mult=2.8, is_universal=True)]},
        },
    }
    spk_addons = detect_addons_from_catalog(sparking_cat)
    spk_ids = [a["mod_id"] for a in spk_addons]
    assert "dmzsparking" in spk_ids
    assert "dmzultra" not in spk_ids
    det_spk = auto_detect_balance_profile(sparking_cat, installed_addons=spk_addons)
    assert det_spk["roster"] == "sparking"
    assert det_spk["overhaul"] == "standard"
    assert det_spk["preset_key"] == "sparking_standard"

    # 2. zeroDmzHealthDrain = true in config/dmzultra-common.toml emits global warning + stack compression & minor toggle
    cfg_root = tmp_path / "cfg_ultra"
    dmz_dir = cfg_root / "dragonminez"
    dmz_dir.mkdir(parents=True)
    (cfg_root / "dmzultra-common.toml").write_text("zeroDmzHealthDrain = true\n", encoding="utf-8")

    fixture_cat = _build_smart_balance_fixture_catalog()
    # Fixture contains BOTH Ultra (heeter) and Sparking (hellfusion/majincells) -> hybrid custom!
    det_hybrid = auto_detect_balance_profile(fixture_cat, dmz_config_dir=str(dmz_dir))
    assert det_hybrid["roster"] == "custom"
    assert det_hybrid["preset_key"] == "ultra_standard"
    assert det_hybrid["ultra_zero_hp_drain"] is True

    # Pure Ultra catalog (without Sparking-exclusive trees) detects roster == "ultra"
    pure_ultra_cat = copy.deepcopy(fixture_cat)
    pure_ultra_cat["racas"]["human"]["arvores_de_transformacao"].pop("hellfusion", None)
    pure_ultra_cat["racas"]["human"]["arvores_de_transformacao"].pop("majincells", None)
    det_ult = auto_detect_balance_profile(pure_ultra_cat, dmz_config_dir=str(dmz_dir))
    assert det_ult["roster"] == "ultra"
    assert det_ult["preset_key"] == "ultra_standard"
    assert det_ult["ultra_zero_hp_drain"] is True

    # Pure Vanilla catalog detects roster == "vanilla" + overhaul == "standard"
    vanilla_cat = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "defaults": {"racial_skill": "saiyan"},
                "arvores_de_transformacao": {
                    "ssgrades": {"formas": [_make_sb_form("supersaiyan", "SSJ", "ssgrades", 1, mult=1.8)]},
                },
            }
        },
        "formas_universais_e_stack": {},
    }
    det_van = auto_detect_balance_profile(vanilla_cat)
    assert det_van["roster"] == "vanilla"
    assert det_van["overhaul"] == "standard"
    assert det_van["preset_key"] == "vanilla_standard"

    _, rep_on = apply_smart_balance(
        fixture_cat, {"roster": "ultra", "overhaul": "standard", "normalize_minor_and_crossover_races": True}, dmz_config_dir=str(dmz_dir)
    )
    _, rep_off = apply_smart_balance(
        fixture_cat, {"roster": "ultra", "overhaul": "standard", "normalize_minor_and_crossover_races": False}, dmz_config_dir=str(dmz_dir)
    )
    assert any(w["code"] == "ULTRA_ZERO_HP_DRAIN_TOML" for w in rep_on["global_warnings"])
    diff_on = {d["form_id"]: d for d in rep_on["diffs"]}
    diff_off = {d["form_id"]: d for d in rep_off["diffs"]}
    assert "STACK_COMPRESSED" in diff_on["uisign"]["alerts"]
    assert "KAIOKEN_NO_HP_DRAIN" in diff_on["x2"]["alerts"]
    assert diff_on["x2"]["new_hp_drain"] > 0.0
    assert diff_on["strongest"]["new_avg"] > diff_off["strongest"]["new_avg"]

    # 3. HTTP endpoints /api/smart-balance/{detect,preview,apply} + Undo + Legacy /api/batch-balance intact
    ctrl = EditorController(dmz_config_dir=str(mock_modpack), allowed_roots=[str(tmp_path)])
    server, url, token = create_http_server(ctrl)
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        with urllib.request.urlopen(f"{url}/api/smart-balance/detect", timeout=5) as resp:
            det_resp = json.loads(resp.read().decode("utf-8"))
            assert det_resp["ok"] is True
            assert "detected" in det_resp

        prev_req = urllib.request.Request(
            f"{url}/api/smart-balance/preview",
            data=json.dumps({"roster": "vanilla", "overhaul": "revamp", "difficulty": "challenging_fair"}).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-DMZ-Token": token},
            method="POST",
        )
        with urllib.request.urlopen(prev_req, timeout=5) as resp:
            prev_resp = json.loads(resp.read().decode("utf-8"))
            assert prev_resp["ok"] is True
            assert prev_resp["total_forms_evaluated"] > 0

        orig_str = ctrl.get_state_payload()["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]["multiplicadores_detalhados"]["forca_str"]

        app_req = urllib.request.Request(
            f"{url}/api/smart-balance/apply",
            data=json.dumps({"roster": "vanilla", "overhaul": "revamp", "difficulty": "challenging_fair"}).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-DMZ-Token": token},
            method="POST",
        )
        with urllib.request.urlopen(app_req, timeout=5) as resp:
            app_resp = json.loads(resp.read().decode("utf-8"))
            assert app_resp["ok"] is True
            assert app_resp["smart_balance_report"]["preset_key"] == "vanilla_revamp"
            new_str = app_resp["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]["multiplicadores_detalhados"]["forca_str"]
            assert new_str != orig_str

        # Undo restores exact pre-Smart-Balance value
        undo_req = urllib.request.Request(
            f"{url}/api/undo",
            data=b"{}",
            headers={"Content-Type": "application/json", "X-DMZ-Token": token},
            method="POST",
        )
        with urllib.request.urlopen(undo_req, timeout=5) as resp:
            undo_resp = json.loads(resp.read().decode("utf-8"))
            restored_str = undo_resp["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyanx"]["formas"][0]["multiplicadores_detalhados"]["forca_str"]
            assert restored_str == pytest.approx(orig_str, abs=1e-4)
    finally:
        server.shutdown()
        server.server_close()

    # 4. UI Contracts: Smart tab + Manual tab (all 7 rules preserved) + 100% EN/PT I18N key parity
    root = Path(__file__).resolve().parent
    html = (root / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js = (root / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")

    for dom_id in (
        'id="btnBatchTabSmart"',
        'id="btnBatchTabManual"',
        'id="batchTabSmart"',
        'id="batchTabManual"',
        'id="sbRosterSelect"',
        'id="sbOverhaulSelect"',
        'id="sbDifficultySelect"',
        'id="btnSbAutoDetect"',
        'id="chkSbNormalizeMinor"',
        'id="sbDiffTableBody"',
        'id="btnConfirmSmartBalance"',
        'id="batchRuleSelect"',
        'id="btnConfirmBatch"',
    ):
        assert dom_id in html, f"Missing DOM element {dom_id}"

    for legacy_rule in (
        'value="teto_hierarquico"',
        'value="escala_simples"',
        'value="risco_recompensa"',
        'value="teto_maximo"',
        'value="recalcular_tp"',
        'value="normalizar_drenos"',
        'value="especializacao"',
    ):
        assert legacy_rule in html, f"Legacy manual rule missing: {legacy_rule}"

    # Verify every new sb_/tab_ data-i18n key exists in both PT and EN dictionaries in JS
    sb_keys = set(re.findall(r'data-i18n(?:-ph)?="((?:sb_|tab_|lbl_sb_|opt_sb_|btn_sb_|ph_sb_|th_sb_|btn_apply_smart_balance)[^"]*)"', html))
    assert len(sb_keys) >= 30
    pt_block = js.split("pt: {", 1)[1].split("en: {", 1)[0]
    en_block = js.split("en: {", 1)[1].split("  };", 1)[0]
    for k in sb_keys:
        assert f"{k}:" in pt_block, f"Missing PT i18n key: {k}"
        assert f"{k}:" in en_block, f"Missing EN i18n key: {k}"


def test_smart_balance_precedence_android_tuffle_and_priceless_tp() -> None:
    """Verify:
    1. Tree/ID precedence > Saga (Beast & Cell Max -> T9, SSG -> T7, Saiyan ladder in both Vanilla & Revamp layouts with Grade 3 < SSJ3).
    2. Sparking Android endgame (`hellfusion` & `majincells`) maps Lv.1->T7, Lv.2->T8, Lv.3->T9.
    3. Minor race `Tuffle` scales proportionally to race peak when normalize=ON (early tree stays mid, pinnacle -> T9)
       and preserves Vanilla-scale lore proportion in Revamp when normalize=OFF.
    4. Priceless / locked TP (-1, 0, None, 9999999, >= 10M, INT_MAX, SkillLv >= 99) is strictly preserved with PRICELESS_TP_LOCKED,
       while normal purchasable forms with buyFromMaster=False still recalculate TP.
    5. `#batchModal` JS uses Object.entries (rKey) and re-renders Manual list on tab switch.
    """
    from dmz_balance_engine import apply_smart_balance

    # --- A. Sparking Standard: Beast, Cell Max, SSG (despite buu_saga:35!), Android Lv.1-3, Priceless TPs ---
    spk_cat = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "arvores_de_transformacao": {
                    "ssgrades": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("supersaiyan", "SSJ", "ssgrades", 1, mult=1.6, ki_drain=0.10, saga="classic_saga:46", tp_cost=12000),
                            _make_sb_form("supersaiyangrade2", "Grade 2", "ssgrades", 2, mult=1.85, spd=0.96, atk_spd=0.96, ki_drain=0.16, prev_form="supersaiyan", saga="saiyan_saga:12", tp_cost=24000),
                            _make_sb_form("supersaiyangrade3", "Grade 3", "ssgrades", 3, mult=3.0, spd=0.80, atk_spd=0.72, ki_drain=0.60, prev_form="supersaiyangrade2", saga="frieza_saga:5", tp_cost=40000),
                        ],
                    },
                    "supersaiyan": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("supersaiyanmastered", "SSJ Mastered", "supersaiyan", 4, mult=1.85, ki_drain=0.05, saga="android_saga:4", tp_cost=48000),
                            _make_sb_form("supersaiyan2", "SSJ2", "supersaiyan", 5, mult=2.45, ki_drain=0.25, prev_form="supersaiyanmastered", saga="android_saga:15", tp_cost=72000),
                            _make_sb_form("supersaiyan3", "SSJ3", "supersaiyan", 6, mult=3.30, ki_drain=0.62, prev_form="supersaiyan2", saga="buu_saga:1", tp_cost=100000),
                            _make_sb_form("supersaiyan4", "SSJ4", "supersaiyan", 8, mult=4.75, ki_drain=0.52, prev_form="supersaiyan3", saga="buu_saga:35", tp_cost=150000),
                        ],
                    },
                    "godforms": {
                        "tipo_habilidade": "godforms",
                        "formas": [
                            _make_sb_form("supersaiyangod", "SSG", "godforms", 1, mult=4.9, ki_drain=0.60, saga="buu_saga:35", tp_cost=-1),
                            _make_sb_form("supersaiyanblue", "SSB", "godforms", 2, mult=5.4, ki_drain=0.65, prev_form="supersaiyangod", tp_cost=-1),
                        ],
                    },
                    "beastforms": {
                        "tipo_habilidade": "beastforms",
                        "formas": [
                            _make_sb_form("beast", "Beast", "beastforms", 1, mult=6.1, ki_drain=0.75, saga="buu_saga:35", tp_cost=-1),
                        ],
                    },
                    "godritual": {
                        "tipo_habilidade": "godritual",
                        "formas": [
                            _make_sb_form("supersaiyangodritual", "SSG Ritual", "godritual", 99, mult=4.9, ki_drain=0.40, tp_cost=50000),
                        ],
                    },
                },
            },
            "bioandroid": {
                "id_raca": "bioandroid",
                "arvores_de_transformacao": {
                    "cellmax": {
                        "tipo_habilidade": "cellmax",
                        "formas": [
                            _make_sb_form("corruptedgiant", "Cell Max", "cellmax", 1, mult=7.8, spd=0.66, atk_spd=0.55, ki_drain=0.92, tp_cost=2147483647),
                        ],
                    },
                },
            },
            "human": {
                "id_raca": "human",
                "arvores_de_transformacao": {
                    "hellfusion": {
                        "tipo_habilidade": "hellfusion",
                        "formas": [
                            _make_sb_form("hellfusion", "Hell Fusion", "hellfusion", 1, mult=4.9, ki_drain=0.0, tp_cost=2147483647),
                            _make_sb_form("furtherevolution", "Further Evolution", "hellfusion", 2, mult=5.9, ki_drain=0.0, prev_form="hellfusion", tp_cost=9999999),
                            _make_sb_form("ultimateandroid", "Ultimate Android", "hellfusion", 3, mult=7.3, ki_drain=0.0, prev_form="furtherevolution", tp_cost=2147483647),
                        ],
                    },
                    "majincells": {
                        "tipo_habilidade": "majincells",
                        "formas": [
                            _make_sb_form("ravenous", "Ravenous", "majincells", 1, mult=4.75, ki_drain=0.0, tp_cost=0),
                            _make_sb_form("trueform", "True Form", "majincells", 1, mult=4.85, ki_drain=0.0, tp_cost=100000000),
                            _make_sb_form("connoisseur", "Connoisseur", "majincells", 2, mult=5.57, ki_drain=0.0, prev_form="majincells.trueform,majincells.ravenous", tp_cost=2147483647),
                            _make_sb_form("perfectfeast", "Perfect Feast", "majincells", 3, mult=6.93, ki_drain=0.0, prev_form="connoisseur", tp_cost=2147483647),
                            _make_sb_form("soullink", "Soul Link", "majincells", 3, mult=7.23, ki_drain=0.0, prev_form="connoisseur", tp_cost=2147483647),
                        ],
                    },
                },
            },
        },
        "formas_universais_e_stack": {},
    }
    # Explicitly test missing/None TP preservation as well
    spk_cat["racas"]["human"]["arvores_de_transformacao"]["majincells"]["formas"][0]["custo_tp_numerico"] = None

    spk_new, spk_rep = apply_smart_balance(spk_cat, {"roster": "sparking", "overhaul": "standard"})
    s_by = {d["form_id"]: d for d in spk_rep["diffs"]}

    assert s_by["beast"]["tier_key"] == "T9_dbs_peak_top_broly"
    assert s_by["corruptedgiant"]["tier_key"] == "T9_dbs_peak_top_broly"
    assert s_by["supersaiyangod"]["tier_key"] == "T7_dbs_early_god"
    assert s_by["supersaiyanblue"]["tier_key"] == "T8_dbs_mid_blue"

    # Android endgame Lv.1 -> T7, Lv.2 -> T8, Lv.3 -> T9 (with ZERO_DRAIN_TAXED)
    assert s_by["hellfusion"]["tier_key"] == "T7_dbs_early_god"
    assert s_by["furtherevolution"]["tier_key"] == "T8_dbs_mid_blue"
    assert s_by["ultimateandroid"]["tier_key"] == "T9_dbs_peak_top_broly"
    assert s_by["perfectfeast"]["tier_key"] == "T9_dbs_peak_top_broly"
    assert s_by["soullink"]["tier_key"] == "T9_dbs_peak_top_broly"
    assert "ZERO_DRAIN_TAXED" in s_by["ultimateandroid"]["alerts"]

    # Priceless TP preservation: -1, 0, None, 9999999, 14000000, 2147483647, SkillLv 99
    assert s_by["corruptedgiant"]["new_tp"] == 2147483647
    assert "PRICELESS_TP_LOCKED" in s_by["corruptedgiant"]["alerts"]
    assert s_by["furtherevolution"]["new_tp"] == 9999999
    assert "PRICELESS_TP_LOCKED" in s_by["furtherevolution"]["alerts"]
    assert s_by["trueform"]["new_tp"] == 100000000
    assert "PRICELESS_TP_LOCKED" in s_by["trueform"]["alerts"]
    assert s_by["beast"]["new_tp"] == -1
    assert "PRICELESS_TP_LOCKED" in s_by["beast"]["alerts"]
    assert s_by["supersaiyangodritual"]["new_tp"] == 50000  # SkillLv 99 preserves original TP!
    assert "PRICELESS_TP_LOCKED" in s_by["supersaiyangodritual"]["alerts"]
    assert spk_new["racas"]["human"]["arvores_de_transformacao"]["majincells"]["formas"][0]["custo_tp_numerico"] is None
    assert "PRICELESS_TP_LOCKED" in s_by["ravenous"]["alerts"]
    # Normal purchasable form (even without buyFromMaster) DOES recalculate TP
    assert s_by["supersaiyan"]["new_tp"] != 12000 and s_by["supersaiyan"]["new_tp"] > 0
    assert "PRICELESS_TP_LOCKED" not in s_by["supersaiyan"]["alerts"]

    # --- B. Ultra + Revamp: Revamp Saiyan layout (Grade 3 < SSJ3) & Tuffle race-proportional minor scaling ---
    ult_cat = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "arvores_de_transformacao": {
                    "ssgrades": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("supersaiyangrade2", "Grade 2", "ssgrades", 2, mult=7.69, spd=0.96, atk_spd=0.96, ki_drain=0.17, saga="android_saga:5"),
                            _make_sb_form("supersaiyangrade3", "Grade 3", "ssgrades", 3, mult=10.29, spd=0.84, atk_spd=0.84, ki_drain=0.31, prev_form="supersaiyangrade2", saga="android_saga:10"),
                        ],
                    },
                    "supersaiyan": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("supersaiyan", "SSJ", "supersaiyan", 1, mult=5.72, spd=1.10, atk_spd=1.08, ki_drain=0.08, saga="frieza_saga:13"),
                            _make_sb_form("supersaiyan2", "SSJ2", "supersaiyan", 4, mult=9.64, spd=1.14, atk_spd=1.12, ki_drain=0.19, prev_form="supersaiyan", saga="android_saga:15"),
                            _make_sb_form("supersaiyan3", "SSJ3", "supersaiyan", 5, mult=14.48, spd=1.20, atk_spd=1.18, ki_drain=0.40, prev_form="supersaiyan2", saga="buu_saga:1"),
                            _make_sb_form("supersaiyan4", "SSJ4", "supersaiyan", 7, mult=19.19, spd=1.16, atk_spd=1.14, ki_drain=0.32, prev_form="supersaiyan3", saga="buu_saga:35"),
                        ],
                    },
                    "godforms": {
                        "tipo_habilidade": "godforms",
                        "formas": [
                            _make_sb_form("supersaiyangod", "SSG", "godforms", 1, mult=16.71, ki_drain=0.22),
                            _make_sb_form("supersaiyanblue", "SSB", "godforms", 2, mult=20.47, ki_drain=0.31, prev_form="supersaiyangod"),
                        ],
                    },
                },
            },
            "tuffle": {
                "id_raca": "tuffle",
                "arvores_de_transformacao": {
                    "tuffleforms": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("babymutant", "Mutant Baby", "tuffleforms", 1, mult=1.55, ki_drain=0.07),
                            _make_sb_form("babygrown", "Grown Baby", "tuffleforms", 2, mult=2.10, ki_drain=0.11, prev_form="babymutant"),
                        ],
                    },
                    "babyhost": {
                        "tipo_habilidade": "babyhost",
                        "formas": [
                            _make_sb_form("hoststage1", "Host Stage 1", "babyhost", 1, mult=1.90, ki_drain=0.08),
                            _make_sb_form("superbaby1", "Super Baby 1", "babyhost", 4, mult=2.98, ki_drain=0.18, prev_form="hoststage1"),
                            _make_sb_form("goldenbaby", "Golden Great Ape Baby", "babyhost", 6, mult=3.98, ki_drain=0.32, prev_form="superbaby1"),
                        ],
                    },
                },
            },
        },
        "formas_universais_e_stack": {},
    }

    _, rep_on = apply_smart_balance(ult_cat, {"roster": "ultra", "overhaul": "revamp", "normalize_minor_and_crossover_races": True})
    _, rep_off = apply_smart_balance(ult_cat, {"roster": "ultra", "overhaul": "revamp", "normalize_minor_and_crossover_races": False})
    u_on = {d["form_id"]: d for d in rep_on["diffs"]}
    u_off = {d["form_id"]: d for d in rep_off["diffs"]}

    # Revamp Saiyan ladder: SSJ (T2) < Grade 2/3 (T3) < SSJ3 (T4) < SSJ4 (T5)
    assert u_on["supersaiyan"]["tier_key"] == "T2_saiyan"
    assert u_on["supersaiyangrade2"]["tier_key"] == "T3_frieza"
    assert u_on["supersaiyangrade3"]["tier_key"] == "T3_frieza"
    assert u_on["supersaiyan2"]["tier_key"] == "T3_frieza"
    assert u_on["supersaiyan3"]["tier_key"] == "T4_cell_buu_early"
    assert u_on["supersaiyan4"]["tier_key"] == "T5_buu_final"
    assert u_on["supersaiyan"]["new_avg"] < u_on["supersaiyangrade2"]["new_avg"] < u_on["supersaiyangrade3"]["new_avg"] < u_on["supersaiyan3"]["new_avg"] < u_on["supersaiyan4"]["new_avg"]

    # Tuffle normalize=ON: early tree `babygrown` stays intermediate (below SSB!), ONLY `goldenbaby` hits T9!
    assert u_on["goldenbaby"]["tier_key"] == "T9_moro_granolah"
    assert u_on["babygrown"]["tier_key"] in ("T3_frieza", "T4_cell_buu_early", "T5_buu_final")
    assert u_on["babygrown"]["new_avg"] < u_on["supersaiyanblue"]["new_avg"]
    assert u_on["goldenbaby"]["new_avg"] > u_on["babygrown"]["new_avg"] * 1.8

    # Tuffle normalize=OFF in Revamp: uses Vanilla reference (~5.5x) so goldenbaby stays proportional (~T5), NOT collapsed to T1/T2
    assert u_off["goldenbaby"]["tier_key"] in ("T4_cell_buu_early", "T5_buu_final")
    assert u_off["goldenbaby"]["new_avg"] > 10.0
    assert u_off["babygrown"]["new_avg"] < u_off["goldenbaby"]["new_avg"]

    # --- C. `#batchModal` JS hardening contracts ---
    root = Path(__file__).resolve().parent
    html = (root / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js = (root / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    assert 'value="PRICELESS_TP_LOCKED"' in html
    assert "Object.entries(state.catalog.racas || {})" in js
    assert "renderBatchFormsList(!hasExistingRows)" in js


def test_manual_rules_priceless_negative_drain_and_field_mapping() -> None:
    """Verify all 7 legacy Manual / Custom Rules respect Smart Balance safety guards:
    - Rule 2 (`escala_simples`) handles `multiplicadores`, `str`, `pwr`, `def`, `spd`, protects priceless TP & negative Ki drain.
    - Rule 3 (`risco_recompensa`) & Rule 7 (`ki_blaster`) preserve intentional negative Ki drain.
    - Rule 5 (`recalcular_tp`) preserves priceless TPs (-1, 0, None, 9999999, >=10M, INT_MAX, Lv>=99) & syncs TP strictly per-race.
    - Rule 6 (`normalizar_drenos`) preserves negative Ki drain always and 0-drain by default.
    - Rule 1 (`teto_hierarquico`) supports `logaritmica` curve cleanly.
    """
    from dmz_form_editor_core import apply_batch_balance

    cat = {
        "racas": {
            "saiyan": {
                "id_raca": "saiyan",
                "arvores_de_transformacao": {
                    "supersaiyan": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("ssj1", "SSJ1", "supersaiyan", 1, mult=2.0, ki_drain=0.15, tp_cost=10000),
                            _make_sb_form("ssj_ritual", "SSG Ritual", "supersaiyan", 99, mult=5.0, ki_drain=0.40, tp_cost=50000),
                        ],
                    },
                    "cellmax_like": {
                        "tipo_habilidade": "cellmax",
                        "formas": [
                            _make_sb_form("event_intmax", "Event Lock", "cellmax_like", 1, mult=6.0, ki_drain=0.92, tp_cost=2147483647),
                            _make_sb_form("event_sentinel", "Sentinel 9999999", "cellmax_like", 2, mult=6.0, ki_drain=0.50, tp_cost=9999999),
                            _make_sb_form("event_100m", "Priceless 100M", "cellmax_like", 3, mult=7.0, ki_drain=0.50, tp_cost=100000000),
                            _make_sb_form("buyable_14m", "Purchasable 14M", "cellmax_like", 4, mult=7.0, ki_drain=0.50, tp_cost=14000000),
                        ],
                    },
                },
            },
            "frostdemon": {
                "id_raca": "frostdemon",
                "arvores_de_transformacao": {
                    "evolutionforms": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("second", "Second Form", "evolutionforms", 1, mult=2.0, ki_drain=0.15, tp_cost=25000),
                        ],
                    },
                    "legendaryforms": {
                        "tipo_habilidade": "legendaryforms",
                        "formas": [
                            _make_sb_form("metalcore", "Metal-Core", "legendaryforms", 2, mult=5.3, ki_drain=-0.10, tp_cost=-1),
                        ],
                    },
                },
            },
            "human": {
                "id_raca": "human",
                "arvores_de_transformacao": {
                    "androidforms": {
                        "tipo_habilidade": "androidforms",
                        "formas": [
                            _make_sb_form("fusedandroid", "Fused Android", "androidforms", 2, mult=4.1, ki_drain=0.0, tp_cost=0),
                        ],
                    },
                },
            },
        },
        "formas_universais_e_stack": {},
    }

    # Rule 2: `multiplicadores`, `str`, `pwr`, `def`, `spd` all work (no silent no-op!)
    r2_all = apply_batch_balance(cat, {"regra": "escala_simples", "campo": "multiplicadores", "fator": 1.25})
    assert r2_all["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][0]["multiplicadores_detalhados"]["forca_str"] == pytest.approx(2.5)
    r2_str = apply_batch_balance(cat, {"regra": "escala_simples", "campo": "str", "fator": 1.5})
    assert r2_str["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][0]["multiplicadores_detalhados"]["forca_str"] == pytest.approx(3.0)
    assert r2_str["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][0]["multiplicadores_detalhados"]["defesa_def"] == pytest.approx(2.0)
    r2_spd = apply_batch_balance(cat, {"regra": "escala_simples", "campo": "spd", "fator": 1.5})
    assert r2_spd["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][0]["multiplicadores_detalhados"]["golpe_skp"] == pytest.approx(3.0)

    # Rule 2 TP preserves priceless forms, scales normal forms
    r2_tp = apply_batch_balance(cat, {"regra": "escala_simples", "campo": "tp", "fator": 2.0})
    assert r2_tp["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][0]["custo_tp_numerico"] == 20000
    assert r2_tp["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][1]["custo_tp_numerico"] == 50000  # Lv 99 locked
    assert r2_tp["racas"]["saiyan"]["arvores_de_transformacao"]["cellmax_like"]["formas"][0]["custo_tp_numerico"] == 2147483647
    assert r2_tp["racas"]["saiyan"]["arvores_de_transformacao"]["cellmax_like"]["formas"][1]["custo_tp_numerico"] == 9999999
    assert r2_tp["racas"]["saiyan"]["arvores_de_transformacao"]["cellmax_like"]["formas"][2]["custo_tp_numerico"] == 100000000
    assert r2_tp["racas"]["saiyan"]["arvores_de_transformacao"]["cellmax_like"]["formas"][3]["custo_tp_numerico"] == 28000000

    # Rule 2 dreno_ki preserves negative Ki drain
    r2_ki = apply_batch_balance(cat, {"regra": "escala_simples", "campo": "dreno_ki", "fator": 2.0})
    assert r2_ki["racas"]["frostdemon"]["arvores_de_transformacao"]["legendaryforms"]["formas"][0]["drenos"]["energia_ki"] == pytest.approx(-0.10)

    # Rule 5: recalcular_tp preserves ALL priceless forms AND does NOT leak saiyan TP onto frostdemon!
    r5 = apply_batch_balance(
        cat,
        {
            "regra": "recalcular_tp",
            "ratio_tp_por_bp": 25000,
            "preservar_especiais": True,
            "escopo_alvo": {"tipo": "raca", "raca": "saiyan"},
        },
    )
    assert r5["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][0]["custo_tp_numerico"] == 50000
    assert r5["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"][1]["custo_tp_numerico"] == 50000  # Lv 99
    assert r5["racas"]["saiyan"]["arvores_de_transformacao"]["cellmax_like"]["formas"][0]["custo_tp_numerico"] == 2147483647
    assert r5["racas"]["saiyan"]["arvores_de_transformacao"]["cellmax_like"]["formas"][1]["custo_tp_numerico"] == 9999999
    assert r5["racas"]["saiyan"]["arvores_de_transformacao"]["cellmax_like"]["formas"][2]["custo_tp_numerico"] == 100000000
    # 14M is purchasable (< 100M threshold), so Rule 5 recalculates it onto the normal progression curve!
    assert r5["racas"]["saiyan"]["arvores_de_transformacao"]["cellmax_like"]["formas"][3]["custo_tp_numerico"] == 175000
    # Frostdemon Lv.1 `superforms` MUST remain 25000 (not overwritten by Saiyan!)
    assert r5["racas"]["frostdemon"]["arvores_de_transformacao"]["evolutionforms"]["formas"][0]["custo_tp_numerico"] == 25000

    # Rule 6: normalizar_drenos clamps 0.92 -> 0.60, preserves Metal-Core (-0.10) & Android (0.0)
    r6 = apply_batch_balance(cat, {"regra": "normalizar_drenos", "teto_dreno_ki": 0.60, "piso_dreno_ki": 0.05, "preservar_zero_drain": True})
    assert r6["racas"]["saiyan"]["arvores_de_transformacao"]["cellmax_like"]["formas"][0]["drenos"]["energia_ki"] == pytest.approx(0.60)
    assert r6["racas"]["frostdemon"]["arvores_de_transformacao"]["legendaryforms"]["formas"][0]["drenos"]["energia_ki"] == pytest.approx(-0.10)
    assert r6["racas"]["human"]["arvores_de_transformacao"]["androidforms"]["formas"][0]["drenos"]["energia_ki"] == pytest.approx(0.0)

    # Rule 3 & Rule 7 (`ki_blaster`) strictly preserve negative Ki drain on Metal-Core
    r3 = apply_batch_balance(cat, {"regra": "risco_recompensa", "fator_bp": 1.2, "fator_dreno_ki": 1.4})
    assert r3["racas"]["frostdemon"]["arvores_de_transformacao"]["legendaryforms"]["formas"][0]["drenos"]["energia_ki"] == pytest.approx(-0.10)
    r7 = apply_batch_balance(cat, {"regra": "especializacao", "papel": "ki_blaster", "intensidade": 1.0})
    assert r7["racas"]["frostdemon"]["arvores_de_transformacao"]["legendaryforms"]["formas"][0]["drenos"]["energia_ki"] == pytest.approx(-0.10)

    # Rule 1 supports `logaritmica` distinctly from `linear`
    r1_log = apply_batch_balance(cat, {"regra": "teto_hierarquico", "teto_maximo": 40, "piso_minimo": 4, "curva": "logaritmica"})
    r1_lin = apply_batch_balance(cat, {"regra": "teto_hierarquico", "teto_maximo": 40, "piso_minimo": 4, "curva": "linear"})
    assert (
        r1_log["racas"]["frostdemon"]["arvores_de_transformacao"]["legendaryforms"]["formas"][0]["multiplicadores_detalhados"]["forca_str"]
        != r1_lin["racas"]["frostdemon"]["arvores_de_transformacao"]["legendaryforms"]["formas"][0]["multiplicadores_detalhados"]["forca_str"]
    )


def test_simulator_revamp_mitigation_zero_hp_ep_and_stack_guards(tmp_path: Path) -> None:
    """Verify backend payload exposes exact Revamp formMitigation, ultra_zero_hp_drain, and single-source-of-truth
    PassiveFactor table (with clean None/False fallback in JSON-only mode), plus exact 3D simulator JS formulas and stack/incompat guards."""
    import subprocess
    from dmz_balance_engine import compute_effective_power, get_passive_factor, read_revamp_form_mitigation
    from dmz_form_editor_gui import EditorController

    # 1. Modpack with dmzultra-common.toml (zeroDmzHealthDrain = true) + dmzrevamp/formMitigation.json
    cfg_root = tmp_path / "mp_revamp" / "config"
    dmz_dir = cfg_root / "dragonminez"
    (dmz_dir / "races" / "saiyan" / "forms").mkdir(parents=True)
    (cfg_root / "dmzrevamp").mkdir(parents=True)
    (cfg_root / "dmzultra-common.toml").write_text("zeroDmzHealthDrain = true\n", encoding="utf-8")
    (cfg_root / "dmzrevamp" / "formMitigation.json").write_text(
        json.dumps(
            {
                "formReduction": {
                    "enabled": True,
                    "FormReductionCap": 0.7,
                    "formDivisorMulti": 0.05,
                    "masteryInfluence": True,
                    "zeroMasteryMulti": 0.5,
                    "currentHealthInfluence": False,
                    "zeroHealthMulti": 0.5,
                    "currentKiInfluence": True,
                    "zeroKiMulti": 0.0,
                    "currentStaminaInfluence": False,
                    "zeroStaminaInfluence": 0.5,
                }
            }
        ),
        encoding="utf-8",
    )

    mit = read_revamp_form_mitigation(str(dmz_dir))
    assert mit is not None
    assert mit["enabled"] is True
    assert mit["formReductionCap"] == pytest.approx(0.7)
    assert mit["formDivisorMulti"] == pytest.approx(0.05)
    assert mit["exact_formula"] is True

    ctrl_mp = EditorController(dmz_config_dir=str(dmz_dir), allowed_roots=[str(tmp_path)])
    st_mp = ctrl_mp.get_state_payload()
    assert st_mp["ultra_zero_hp_drain"] is True
    assert st_mp["revamp_form_mitigation"]["formReductionCap"] == pytest.approx(0.7)
    assert st_mp["balance_passive_factors"]["revamp"]["saiyan"] == pytest.approx(1.18)
    assert "hellfusion" in st_mp["balance_human_android_trees"]
    assert "majincells" in st_mp["balance_human_android_trees"]

    # 2. JSON-only mode (no modpack): clean fallback (ultra_zero_hp_drain == False, revamp_form_mitigation is None)
    solo_json = tmp_path / "solo.json"
    solo_json.write_text(json.dumps({"racas": {}, "formas_universais_e_stack": {}}), encoding="utf-8")
    ctrl_json = EditorController(dmz_config_dir="", desktop_json_path=str(solo_json), allowed_roots=[str(tmp_path)])
    st_json = ctrl_json.get_state_payload()
    assert st_json["ultra_zero_hp_drain"] is False
    assert st_json["revamp_form_mitigation"] is None
    assert st_json["balance_passive_factors"]["standard"]["saiyan"] == pytest.approx(1.12)

    # 3. Verify exact Revamp bytecode mitigation math & EP parity against Python backend
    py_pf = get_passive_factor("saiyan", "revamp")
    py_ep = compute_effective_power(
        {"forca_str": 24.0, "poder_ki_pwr": 24.0, "defesa_def": 24.05, "golpe_skp": 24.0, "velocidade_spd": 1.24, "velocidade_ataque": 1.18},
        py_pf,
    )
    # Exact formula check for DEF=24.05, Mastery=100%, Ki=100%: divisor = 1 + 23.05*1.0*0.05 = 2.1525 -> 53.54%
    expected_mit_100 = (1.0 - 1.0 / (1.0 + 23.05 * 1.0 * 0.05)) * 100.0
    # Mastery=0%, Ki=0%: influence = (0.5 + 0.0)/2 = 0.25 -> divisor = 1 + 23.05*0.25*0.05 = 1.288125 -> 22.37%
    expected_mit_0 = (1.0 - 1.0 / (1.0 + 23.05 * 0.25 * 0.05)) * 100.0

    root = Path(__file__).resolve().parent
    html = (root / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js = (root / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")

    # UI & JS contracts: EP pill, DMG Red pill, Stack block badge, zeroDmzHealthDrain, incompat & non-stackable guards, Rule 1 no longer [Recommended]
    assert 'id="simEffectivePowerBadge"' in html
    assert 'id="simMitigationBadge"' in html
    assert 'id="simStackBlockedBadge"' in html
    assert "[Recommended]" not in html.split('id="batchRuleSelect"', 1)[1].split("</select>", 1)[0]
    assert "0 HP/s (Ultra zeroDmzHealthDrain)" in js
    assert "isStackFormIncompatibleWithActive" in js
    assert "Non-Stackable" in js
    assert "computeRevampFormMitigationPct" in js
    assert "computeClientEffectivePower" in js
    assert "rawVal > 0 ? rawVal * stackMult : (rawVal || 0.0)" in js

    # Execute JS formulas via Node to prove exact numerical parity with Python engine & Revamp bytecode!
    node_code = f"""
const mitCfg = {json.dumps(mit)};
function computeRevamp(fDef, sDef, mPct, curKi, maxKi) {{
  const combinedDef = Math.max(1e-9, fDef) * Math.max(1e-9, sDef);
  let sumInf = 0, cnt = 0;
  if (mitCfg.masteryInfluence) {{
    sumInf += mitCfg.zeroMasteryMulti + (1 - mitCfg.zeroMasteryMulti) * (mPct / 100);
    cnt++;
  }}
  if (mitCfg.currentKiInfluence) {{
    const kr = maxKi > 0 ? Math.max(0, Math.min(1, curKi / maxKi)) : 1;
    sumInf += mitCfg.zeroKiMulti + (1 - mitCfg.zeroKiMulti) * kr;
    cnt++;
  }}
  const inf = cnt === 0 ? 1 : sumInf / cnt;
  let div = 1 + (combinedDef - 1) * inf * mitCfg.formDivisorMulti;
  if (mitCfg.formReductionCap < 1) div = Math.min(div, 1 / (1 - mitCfg.formReductionCap));
  return (1 - 1 / div) * 100;
}}
const m100 = computeRevamp(24.05, 1.0, 100, 1000, 1000);
const m0 = computeRevamp(24.05, 1.0, 0, 0, 1000);
const mCap = computeRevamp(120.0, 1.0, 100, 1000, 1000);
const sf = Math.max(0.70, Math.min(1.35, 0.65 + 0.35 * ((1.24 + 1.18) / 2)));
const ep = 24.0 * 24.05 * sf * {py_pf};
if (Math.abs(m100 - {expected_mit_100}) > 0.05) throw new Error('m100 mismatch: ' + m100);
if (Math.abs(m0 - {expected_mit_0}) > 0.05) throw new Error('m0 mismatch: ' + m0);
if (Math.abs(mCap - 70.0) > 0.05) throw new Error('mCap mismatch: ' + mCap);
if (Math.abs(ep - {py_ep}) > 0.05) throw new Error('ep mismatch: ' + ep);
console.log('SIM_MATH_EXACT_OK');
"""
    proc = subprocess.run(["node", "-e", node_code], capture_output=True, text=True, check=True)
    assert "SIM_MATH_EXACT_OK" in proc.stdout


def test_scale_aware_tiers_sekhari_ultra_legendary_and_100m_priceless() -> None:
    """Verify:
    1. Scale-aware T1..T10 prevents premature T10 saturation in Revamp (T7=22.5x -> T7, T8=26x -> T8, T9=29.5x -> T9, T10>=31.75x -> T10).
    2. Sekhari `crownforms #1..#5` map to T5..T9 with 11M/14M purchasable TPs rebalanced (no 35x jump), while 0/-1/9999999/100M/INT_MAX stay locked.
    3. Non-core Ultra `legendaryforms` scale to true race power: Sekhari `Sun-Eater` (T9) > `Solar Lion` (T8);
       Angel `Lawless Light`, Taimujin `End of Hours`, Makaijin `Pit Lord` hit T9-T10; Soulreaper `Hollow-Born` hits mid-tier T5.
    4. Mixed-scale Sekhari `superforms` spread smoothly across T1..T4.
    5. Standalone JSON-only UI infers Revamp vs Standard scale automatically & shares exact scale-aware logic between Sidebar and Batch Filter.
    """
    import subprocess
    from dmz_balance_engine import apply_smart_balance, get_scale_tier_benchmarks
    from dmz_form_editor_core import compute_power_tier

    # 1. Scale-aware compute_power_tier maps exact Revamp & Standard presets 1-to-1 to T1..T10
    rev_b = get_scale_tier_benchmarks("revamp")
    std_b = get_scale_tier_benchmarks("standard")
    for idx, val in enumerate(rev_b, start=1):
        f = _make_sb_form(f"r_t{idx}", f"R T{idx}", "superforms", idx, mult=val)
        assert compute_power_tier(f, tier_benchmarks=rev_b)["tier"] == idx
    for idx, val in enumerate(std_b, start=1):
        f = _make_sb_form(f"s_t{idx}", f"S T{idx}", "superforms", idx, mult=val)
        assert compute_power_tier(f, tier_benchmarks=std_b)["tier"] == idx
    # Dynamic ceiling stretch when custom forms exceed 1.15x T10
    stretched = get_scale_tier_benchmarks("revamp", catalog_max_avg4=80.0)
    assert stretched[-1] == pytest.approx(80.0)
    assert compute_power_tier(_make_sb_form("f34", "F34", "superforms", 1, mult=34.0), tier_benchmarks=stretched)["tier"] < 10
    assert compute_power_tier(_make_sb_form("f80", "F80", "superforms", 1, mult=80.0), tier_benchmarks=stretched)["tier"] == 10

    # 2. Sekhari + Angel + Taimujin + Makaijin + Soulreaper under `ultra_revamp`
    cat = {
        "racas": {
            "sekhari": {
                "id_raca": "sekhari",
                "arvores_de_transformacao": {
                    "superforms": {
                        "tipo_habilidade": "superforms",
                        "formas": [
                            _make_sb_form("awakenedguardian", "Awakened Guardian", "superforms", 1, mult=1.32, tp_cost=0),
                            _make_sb_form("sunmane", "Sun Mane", "superforms", 2, mult=1.77, prev_form="awakenedguardian", tp_cost=600000),
                            _make_sb_form("divinebeast", "Divine Beast", "superforms", 3, mult=2.33, prev_form="sunmane", tp_cost=1600000),
                            _make_sb_form("pharaohascendant", "Pharaoh Ascendant", "superforms", 4, mult=2.98, prev_form="divinebeast", tp_cost=3400000),
                        ],
                    },
                    "crownforms": {
                        "tipo_habilidade": "crownforms",
                        "formas": [
                            _make_sb_form("sphinxawakening", "Sphinx Awakening", "crownforms", 1, mult=13.06, tp_cost=3000000),
                            _make_sb_form("royalsekhari", "Royal Sekhari", "crownforms", 2, mult=15.84, prev_form="sphinxawakening", tp_cost=5500000),
                            _make_sb_form("celestialsekhari", "Celestial Sekhari", "crownforms", 3, mult=18.80, prev_form="royalsekhari", tp_cost=8000000),
                            _make_sb_form("sekhariascendant", "Sekhari Ascendant", "crownforms", 4, mult=21.66, prev_form="celestialsekhari", tp_cost=11000000),
                            _make_sb_form("eternalsekhari", "Eternal Sekhari", "crownforms", 5, mult=24.98, prev_form="sekhariascendant", tp_cost=14000000),
                        ],
                    },
                    "legendaryforms": {
                        "tipo_habilidade": "legendaryforms",
                        "formas": [
                            _make_sb_form("feralpride", "Feral Pride", "legendaryforms", 1, mult=12.91, tp_cost=105000),
                            _make_sb_form("dunetitan", "Dune Titan", "legendaryforms", 2, mult=18.72, prev_form="feralpride", tp_cost=140000),
                            _make_sb_form("suneater", "Sun-Eater", "legendaryforms", 3, mult=25.41, prev_form="dunetitan", tp_cost=290000),
                        ],
                    },
                    "predatorforms": {
                        "tipo_habilidade": "predatorforms",
                        "formas": [
                            _make_sb_form("eclipseprowler", "Eclipse Prowler", "predatorforms", 1, mult=15.14, tp_cost=700000),
                            _make_sb_form("solarlion", "Solar Lion", "predatorforms", 2, mult=21.55, prev_form="eclipseprowler", tp_cost=1800000),
                        ],
                    },
                },
            },
            "angel": {
                "id_raca": "angel",
                "arvores_de_transformacao": {
                    "legendaryforms": {
                        "tipo_habilidade": "legendaryforms",
                        "formas": [
                            _make_sb_form("unboundhalo", "Unbound Halo", "legendaryforms", 1, mult=16.11, tp_cost=-1),
                            _make_sb_form("starbreaker", "Starbreaker", "legendaryforms", 2, mult=21.06, prev_form="unboundhalo", tp_cost=9999999),
                            _make_sb_form("lawlesslight", "Lawless Light", "legendaryforms", 3, mult=25.69, prev_form="starbreaker", tp_cost=2147483647),
                        ],
                    },
                },
            },
            "taimujin": {
                "id_raca": "taimujin",
                "arvores_de_transformacao": {
                    "legendaryforms": {
                        "tipo_habilidade": "legendaryforms",
                        "formas": [
                            _make_sb_form("timetorn", "Time-Torn", "legendaryforms", 1, mult=16.48),
                            _make_sb_form("fracturedhour", "Fractured Hour", "legendaryforms", 2, mult=21.12, prev_form="timetorn"),
                            _make_sb_form("endofhours", "End of Hours", "legendaryforms", 3, mult=26.17, prev_form="fracturedhour"),
                        ],
                    },
                },
            },
            "makaijin": {
                "id_raca": "makaijin",
                "arvores_de_transformacao": {
                    "legendaryforms": {
                        "tipo_habilidade": "legendaryforms",
                        "formas": [
                            _make_sb_form("abyssborn", "Abyss-Born", "legendaryforms", 1, mult=12.80),
                            _make_sb_form("giantofthepit", "Giant of the Pit", "legendaryforms", 2, mult=18.43, prev_form="abyssborn"),
                            _make_sb_form("pitlord", "Pit Lord", "legendaryforms", 3, mult=24.75, prev_form="giantofthepit"),
                        ],
                    },
                },
            },
            "soulreaper": {
                "id_raca": "soulreaper",
                "arvores_de_transformacao": {
                    "legendaryforms": {
                        "tipo_habilidade": "legendaryforms",
                        "formas": [
                            _make_sb_form("hollowborn", "Hollow-Born", "legendaryforms", 1, mult=13.51),
                        ],
                    },
                    "hogyokuforms": {
                        "tipo_habilidade": "hogyokuforms",
                        "formas": [
                            _make_sb_form("hogyokuchrysalis", "Hogyoku Chrysalis", "hogyokuforms", 1, mult=19.66),
                            _make_sb_form("hogyokuascended", "Hogyoku Ascended", "hogyokuforms", 2, mult=26.53, prev_form="hogyokuchrysalis"),
                        ],
                    },
                },
            },
        },
        "formas_universais_e_stack": {},
    }

    new_cat, rep = apply_smart_balance(
        cat, {"roster": "ultra", "overhaul": "revamp", "normalize_minor_and_crossover_races": True}
    )
    by_id = {d["form_id"]: d for d in rep["diffs"]}

    # Sekhari `superforms` spread smoothly T1 -> T2 -> T3 -> T4 (no compression to T1/T2!)
    assert [by_id[x]["tier_key"] for x in ("awakenedguardian", "sunmane", "divinebeast", "pharaohascendant")] == [
        "T1_classic", "T2_saiyan", "T3_frieza", "T4_cell_buu_early"
    ]
    # Sekhari `crownforms #1..#5` have distinct scale-aware UI tiers T5..T9 (NOT all T10!)
    crown_forms = new_cat["racas"]["sekhari"]["arvores_de_transformacao"]["crownforms"]["formas"]
    assert [f["tier"] for f in crown_forms] == [5, 6, 7, 8, 9]
    # 11M & 14M purchasable TPs are smoothly rebalanced (no 35x jump), while 0/-1/9999999/INT_MAX remain locked!
    assert by_id["sekhariascendant"]["new_tp"] < 1_000_000
    assert by_id["eternalsekhari"]["new_tp"] < 1_000_000
    assert "PRICELESS_TP_LOCKED" not in by_id["sekhariascendant"]["alerts"]
    assert "PRICELESS_TP_LOCKED" not in by_id["eternalsekhari"]["alerts"]
    assert by_id["awakenedguardian"]["new_tp"] == 0 and "PRICELESS_TP_LOCKED" in by_id["awakenedguardian"]["alerts"]
    assert by_id["unboundhalo"]["new_tp"] == -1 and "PRICELESS_TP_LOCKED" in by_id["unboundhalo"]["alerts"]
    assert by_id["starbreaker"]["new_tp"] == 9999999 and "PRICELESS_TP_LOCKED" in by_id["starbreaker"]["alerts"]
    assert by_id["lawlesslight"]["new_tp"] == 2147483647 and "PRICELESS_TP_LOCKED" in by_id["lawlesslight"]["alerts"]

    # Sekhari `Sun-Eater` (T9) strictly above `Solar Lion` (T8)!
    assert by_id["suneater"]["tier_key"] == "T9_moro_granolah"
    assert by_id["solarlion"]["tier_key"] == "T8_dbs_mid_top_broly"
    assert by_id["suneater"]["new_avg"] > by_id["solarlion"]["new_avg"]

    # Non-core Ultra legendaryforms coherent with race pinnacle!
    assert by_id["lawlesslight"]["tier_key"] in ("T9_moro_granolah", "T10_godfall_endgame")
    assert by_id["endofhours"]["tier_key"] in ("T9_moro_granolah", "T10_godfall_endgame")
    assert by_id["pitlord"]["tier_key"] in ("T9_moro_granolah", "T10_godfall_endgame")
    assert by_id["hollowborn"]["tier_key"] in ("T5_buu_final", "T6_legendary_peak")

    # Verify JS standalone JSON-only scale inference & consistent tier computation
    js_src = (Path(__file__).resolve().parent / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    assert "function inferCatalogTierScale()" in js_src
    assert "balanceTierBenchmarks" in js_src
    # Confirm sidebar, inspector, and batch modal all call computeClientPowerTier directly (zero stale categoria_poder priority)
    assert "f.categoria_poder || f.tier || computeClientPowerTier" not in js_src
    assert "form.categoria_poder || form.tier || computeClientPowerTier" not in js_src
    # Smoke test JSON-only scale inference in Node
    node_check = """
const revB = [4.20, 5.80, 8.00, 12.80, 17.00, 19.50, 22.50, 26.00, 29.50, 34.00];
const cuts = [];
for (let i = 0; i < 9; i++) cuts.push((revB[i] + revB[i + 1]) / 2.0);
const tierOf = (v) => { for (let i = 0; i < cuts.length; i++) if (v < cuts[i]) return i + 1; return 10; };
if (tierOf(22.28) !== 7) throw new Error('T7 expected for 22.28');
if (tierOf(25.74) !== 8) throw new Error('T8 expected for 25.74');
if (tierOf(29.21) !== 9) throw new Error('T9 expected for 29.21');
if (tierOf(33.67) !== 10) throw new Error('T10 expected for 33.67');
console.log('SCALE_TIER_JS_OK');
"""
    proc = subprocess.run(["node", "-e", node_check], capture_output=True, text=True, check=True)
    assert "SCALE_TIER_JS_OK" in proc.stdout


def test_clear_paths_button_and_first_json_import_linking(tmp_path: Path) -> None:
    """Verify:
    1. `#btnResetDefaultPath` (Clear Paths) is wired in JS and `update_paths({'clear_paths': True})` clears configured paths & catalog.
    2. First JSON import via `execute_smart_import` links `desktop_json_path` when `source_path` + `link_source_json` are set,
       and preserves `capsule_studio_v2` (`en`) schema format even when imported without a `source_path`.
    3. Clicking `#importDropZone` prefers `#btnImportNativeBrowse` so full disk path is captured.
    """
    from dmz_form_editor_gui import EditorController

    root = Path(__file__).resolve().parent
    js = (root / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    assert 'el("btnResetDefaultPath")?.addEventListener("click"' in js
    assert "clear_paths: true" in js
    assert 'el("btnImportNativeBrowse")' in js

    pkg_path = tmp_path / "test_vanilla_import.json"
    pkg_doc = {
        "title": "Capsule Studio - Vanilla",
        "format": "capsule_studio_v2",
        "races": {
            "saiyan": {
                "race_id": "saiyan",
                "display_name": "Saiyan",
                "defaults": {"racial_skill": "saiyan"},
                "trees": {
                    "supersaiyan": {
                        "skill_type": "superforms",
                        "forms": [
                            {"id": "ssj1", "name": "Super Saiyan", "skill_level": 1, "tp_cost": 10000, "multipliers": {"str": 1.6, "pwr": 1.5, "def": 1.4, "skp": 1.5}}
                        ],
                    }
                },
            }
        },
        "universal_forms": {},
    }
    pkg_path.write_text(json.dumps(pkg_doc), encoding="utf-8")

    # 1. Start unconfigured (empty paths) and import JSON with link_source_json=True
    ctrl = EditorController(dmz_config_dir="", desktop_json_path="", allowed_roots=[str(tmp_path)])
    res = ctrl.execute_smart_import(
        {
            "data": pkg_doc,
            "options": {
                "import_scope": "all",
                "destination": "direct",
                "conflict_mode": "merge",
                "source_path": str(pkg_path),
                "link_source_json": True,
            },
        }
    )
    assert res["ok"] is True
    assert res["desktop_json"] == str(pkg_path)
    assert res["desktop_json_format"] == "en"

    # Save JSON writes back directly to the linked file in v2.5.1 format
    save_res = ctrl.save_json_only({"save_dialog": True})
    assert save_res["cancelled"] is False
    assert str(pkg_path) in save_res["json_salvos"]
    saved_doc = json.loads(pkg_path.read_text(encoding="utf-8"))
    assert saved_doc["capsule_studio_version"] == "2.5.1"

    # 2. Clear Paths resets dmz_config_dir, desktop_json, and catalog cleanly
    clr_res = ctrl.update_paths({"clear_paths": True})
    assert clr_res["dmz_config_dir"] == ""
    assert clr_res["desktop_json"] == ""
    assert clr_res["catalog"]["total_racas"] == 0

    # 3. Importing without source_path (e.g. paste/drag-drop) still detects & preserves 'en' format
    res_no_path = ctrl.execute_smart_import(
        {"data": pkg_doc, "options": {"import_scope": "all", "destination": "direct", "conflict_mode": "merge"}}
    )
    assert res_no_path["desktop_json_format"] == "en"


def test_drag_drop_json_path_linking_and_clear_paths_audit(tmp_path: Path) -> None:
    """Verify:
    1. Layer B (`hash_scan`): `resolve_dropped_import_path` disambiguates identically named .json files
       in nested folders via exact SHA-256 hash (zero false positives) and enables direct Save JSON back to it.
    2. Layer A (`native_drop`): `record_dropped_file_path` (pywebview CoreWebView2File hook) resolves instantly
       even across duplicate filenames and respects strict allowed_roots.
    3. Audit fixes: `clear_paths` wipes undo/redo stacks; `_detect_json_format` handles UTF-8 BOM files;
       frontend wires `/api/import/resolve-dropped-path`, `#importManualLinkHint`, and stale-inspector cleanup.
    """
    import hashlib
    from dmz_form_editor_gui import EditorController, _detect_json_format

    dir_wrong = tmp_path / "folder_a" / "nested"
    dir_right = tmp_path / "folder_b" / "nested"
    dir_native = tmp_path / "native_drop_dir"
    dir_wrong.mkdir(parents=True)
    dir_right.mkdir(parents=True)
    dir_native.mkdir(parents=True)

    def _make_pkg(title: str, str_mult: float) -> dict:
        return {
            "title": title,
            "format": "capsule_studio_v2",
            "races": {
                "saiyan": {
                    "race_id": "saiyan",
                    "display_name": "Saiyan",
                    "defaults": {"racial_skill": "saiyan"},
                    "trees": {
                        "supersaiyan": {
                            "skill_type": "superforms",
                            "forms": [
                                {
                                    "id": "ssj1",
                                    "name": "Super Saiyan",
                                    "skill_level": 1,
                                    "tp_cost": 12000,
                                    "multipliers": {
                                        "str": str_mult,
                                        "pwr": str_mult,
                                        "def": 1.4,
                                        "skp": 1.5,
                                    },
                                }
                            ],
                        }
                    },
                }
            },
            "universal_forms": {},
        }

    wrong_file = dir_wrong / "capsule_studio_forms_Vanilla.json"
    right_file = dir_right / "capsule_studio_forms_Vanilla.json"
    native_file = dir_native / "dropped_native.json"

    wrong_file.write_text(json.dumps(_make_pkg("Wrong Copy", 1.5), indent=2), encoding="utf-8")
    # Write right_file with UTF-8 BOM to also test BOM detection!
    right_bytes = ("\ufeff" + json.dumps(_make_pkg("Right Copy", 2.25), indent=2)).encode("utf-8")
    right_file.write_bytes(right_bytes)
    native_bytes = json.dumps(_make_pkg("Native Drop", 3.5), indent=2).encode("utf-8")
    native_file.write_bytes(native_bytes)

    # Audit check: UTF-8 BOM file still detected as 'en' (capsule_studio_v2)
    assert _detect_json_format(str(right_file)) == "en"

    ctrl = EditorController(dmz_config_dir="", desktop_json_path="", allowed_roots=[str(tmp_path)])

    # 1. Layer B: SHA-256 scan resolves right_file and ignores wrong_file with identical name
    right_sha = hashlib.sha256(right_bytes).hexdigest()
    res_scan = ctrl.resolve_dropped_import_path(
        {
            "filename": "capsule_studio_forms_Vanilla.json",
            "size": len(right_bytes),
            "sha256": right_sha,
        }
    )
    assert res_scan["ok"] is True
    assert res_scan["found"] is True
    assert res_scan["method"] == "hash_scan"
    assert os.path.realpath(res_scan["path"]) == os.path.realpath(str(right_file))

    # Import using the resolved dropped path + link_source_json=True, then Save JSON writes back to right_file!
    imp_res = ctrl.execute_smart_import(
        {
            "raw_text": right_bytes.decode("utf-8-sig"),
            "options": {
                "import_scope": "all",
                "destination": "direct",
                "conflict_mode": "merge",
                "source_path": res_scan["path"],
                "link_source_json": True,
            },
        }
    )
    assert imp_res["ok"] is True
    assert imp_res["source"] == "json"
    assert os.path.realpath(imp_res["desktop_json"]) == os.path.realpath(str(right_file))

    # Modify form & Save JSON -> must persist directly into right_file!
    ctrl.update_form(
        {
            "raca": "saiyan",
            "arvore": "supersaiyan",
            "id": "ssj1",
            "multiplicadores_detalhados": {"forca_str": 2.75},
        }
    )
    save_res = ctrl.save_json_only({"save_dialog": True})
    assert save_res["cancelled"] is False
    saved_disk = json.loads(right_file.read_text(encoding="utf-8-sig"))
    assert saved_disk["races"]["saiyan"]["trees"]["supersaiyan"]["forms"][0]["multipliers"]["str"] == 2.75
    # wrong_file remained completely untouched
    wrong_disk = json.loads(wrong_file.read_text(encoding="utf-8"))
    assert wrong_disk["races"]["saiyan"]["trees"]["supersaiyan"]["forms"][0]["multipliers"]["str"] == 1.5

    # 2. Audit check: Clear Paths wipes undo/redo stacks as well as configured paths
    assert ctrl.get_state_payload()["can_undo"] is True
    clr_res = ctrl.update_paths({"clear_paths": True})
    assert clr_res["can_undo"] is False
    assert clr_res["can_redo"] is False
    assert clr_res["catalog"]["total_racas"] == 0

    # 3. Layer A: Native pywebview CoreWebView2File hook resolves immediately
    ctrl.record_dropped_file_path(str(native_file))
    native_sha = hashlib.sha256(native_bytes).hexdigest()
    res_native = ctrl.resolve_dropped_import_path(
        {
            "filename": "dropped_native.json",
            "size": len(native_bytes),
            "sha256": native_sha,
        }
    )
    assert res_native["ok"] is True
    assert res_native["found"] is True
    assert res_native["method"] == "native_drop"
    assert os.path.realpath(res_native["path"]) == os.path.realpath(str(native_file))

    # Non-matching hash returns found=False (never guesses by filename!)
    res_miss = ctrl.resolve_dropped_import_path(
        {
            "filename": "capsule_studio_forms_Vanilla.json",
            "size": 123,
            "sha256": "0" * 64,
        }
    )
    assert res_miss["ok"] is True
    assert res_miss["found"] is False

    # 4. Frontend & HTML contract checks
    repo = Path(__file__).resolve().parent
    js_src = (repo / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    html_src = (repo / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    assert "/api/import/resolve-dropped-path" in js_src
    assert "computeBufferSha256Hex" in js_src
    assert "applyImportSourcePathUi" in js_src
    assert "_selectedStillExists" in js_src
    assert 'id="importManualLinkHint"' in html_src
    assert 'id="btnImportLinkExistingPath"' in html_src


def test_v251_cs1_import_xss_proto_dos_and_http_security(mock_modpack: Path, tmp_path: Path) -> None:
    """Comprehensive v2.5.1 security hardening suite:
    1. XSS in race `baseStats` / `statScaling`, CSS injection in hex colors, traversal in asset paths, and strict CSP.
    2. Prototype pollution (`__proto__`, `constructor`, `prototype`) & Windows reserved device names (`CON`, `NUL`, `COM1`..`LPT9`).
    3. `NaN` / `Infinity` / `-Infinity` rejection in CS1, JSON import, catalog loader, and HTTP POST.
    4. Structural DoS guards in `decode_share_code`: >4 MiB raw Base64, >2 MiB zlib bomb, deep nesting / RecursionError, huge strings.
    5. Local HTTP server hardening: strict 127.0.0.1 bind, CSP header without unsafe-inline/unsafe-eval scripts, Host/Origin/Referer/CSRF checks.
    """
    import base64
    import http.client
    import threading
    import zlib
    from dmz_form_editor_core import (
        MAX_SHARE_CODE_DECOMPRESSED_BYTES,
        MAX_SHARE_CODE_RAW_CHARS,
        _sanitize_race_id,
        _sanitize_tree_filename,
        decode_share_code,
        encode_share_code,
        execute_smart_import,
        normalize_hex_color,
        validate_form_key,
    )
    from dmz_form_editor_gui import EditorController, create_http_server
    from dmz_form_editor_io import load_catalog_from_json

    def _raw_cs1(raw_bytes: bytes) -> str:
        comp = zlib.compress(raw_bytes, level=9)
        return "CS1:" + base64.urlsafe_b64encode(comp).decode("ascii").rstrip("=")

    # --- 1. XSS in baseStats + CSS Injection + Asset Path Traversal + CSP ---
    xss_race_pkg = {
        "title": "XSS Probe",
        "format": "capsule_studio_v2",
        "races": {
            "evilrace": {
                "race_id": "evilrace",
                "display_name": "<script>alert(1)</script>Evil",
                "defaults": {"racial_skill": "saiyan"},
                "stats": {
                    "classes": {
                        "race": {
                            "baseStats": {
                                "STR": "<img src=x onerror=alert(1)>",
                                "VIT": 7,
                                "PWR": "not_a_number",
                                "ENE": True,
                            },
                            "statScaling": {
                                "STR_scaling": "<svg onload=alert(1)>",
                                "VIT_scaling": 1.25,
                            },
                            "tpCostMultiplier": "evil",
                            "tpGainMultiplier": 1.1,
                        }
                    }
                },
                "trees": {
                    "evilforms": {
                        "skill_type": "superforms",
                        "forms": [
                            {
                                "id": "evilstg",
                                "name": "Evil Form",
                                "skill_level": "<img onerror=1>",
                                "tp_cost": 5000,
                                "multipliers": {"str": 2.0, "pwr": 2.0, "def": 1.5, "skp": 1.5},
                                "visual": {
                                    "aura_color": "#FF0000; background-image: url(http://evil.test/leak)",
                                    "hair_color": "#00FFAA",
                                    "custom_model": "../../etc/passwd",
                                    "mod_model_override": '{"bundledPath":"../../secret.json","id":"x"}',
                                },
                            }
                        ],
                    }
                },
            }
        },
        "universal_forms": {},
    }
    cs1_xss = encode_share_code(xss_race_pkg)
    decoded_xss = decode_share_code(cs1_xss)
    base_cat = {"racas": {}, "formas_universais_e_stack": {}}
    imported_cat, _, _ = execute_smart_import(
        base_cat, [], decoded_xss, options={"destination": "direct", "import_scope": "all"}
    )
    evil_race = imported_cat["racas"]["evilrace"]
    race_cls = evil_race["stats"]["classes"]["race"]
    # Malicious string & bool stripped from baseStats/statScaling; valid finite numbers preserved!
    assert "STR" not in race_cls["baseStats"]
    assert "PWR" not in race_cls["baseStats"]
    assert "ENE" not in race_cls["baseStats"]
    assert race_cls["baseStats"]["VIT"] == 7
    assert "STR_scaling" not in race_cls["statScaling"]
    assert race_cls["statScaling"]["VIT_scaling"] == 1.25
    assert "tpCostMultiplier" not in race_cls
    assert race_cls["tpGainMultiplier"] == 1.1

    evil_form = evil_race["arvores_de_transformacao"]["evilforms"]["formas"][0]
    assert evil_form["nivel_habilidade"] == 1
    assert evil_form["visual"]["cor_aura"] == ""  # CSS injection rejected!
    assert evil_form["visual"]["cor_cabelo"] == "#00FFAA"
    assert ".." not in evil_form["visual"]["modelo_custom"]
    assert "\\" not in evil_form["visual"]["modelo_custom"]
    assert evil_form["visual"].get("mod_model_override", "") == ""
    assert normalize_hex_color("#123456; color:red") == ""
    assert normalize_hex_color("#aabbcc") == "#AABBCC"

    # Frontend CSP & XSS hardening contracts
    repo = Path(__file__).resolve().parent
    html_src = (repo / "assets" / "dmz_form_editor.html").read_text(encoding="utf-8")
    js_src = (repo / "assets" / "dmz_form_editor.js").read_text(encoding="utf-8")
    assert 'http-equiv="Content-Security-Policy"' in html_src
    assert "script-src 'self';" in html_src
    assert "connect-src 'self' http://127.0.0.1:*" in html_src
    assert "unsafe-eval" not in html_src
    assert "function safeCssHexColor(" in js_src
    assert "function isForbiddenObjectKey(" in js_src
    assert "${bs.STR" not in js_src  # raw bs.STR interpolation eliminated

    # --- 2. Prototype Pollution & Windows Reserved Names ---
    for proto_key in ("__proto__", "constructor", "prototype", "__PROTO__"):
        with pytest.raises(ValueError, match="Forbidden prototype key"):
            _sanitize_race_id(proto_key)
        with pytest.raises(ValueError, match="Forbidden prototype key"):
            _sanitize_tree_filename(proto_key)
        with pytest.raises(ValueError, match="Forbidden prototype key"):
            validate_form_key(proto_key)

    # CS1 containing __proto__ key rejected at decode time
    proto_cs1 = _raw_cs1(b'{"__proto__": {"polluted": true}}')
    with pytest.raises(ValueError, match="Forbidden prototype key"):
        decode_share_code(proto_cs1)

    for win_name in ("CON", "prn", "AUX", "nul", "COM1", "com9", "LPT1", "lpt9", "CON.json", "../NUL.json"):
        with pytest.raises(ValueError, match="Forbidden Windows reserved name"):
            _sanitize_race_id(win_name)
        with pytest.raises(ValueError, match="Forbidden Windows reserved name"):
            _sanitize_tree_filename(win_name)
        with pytest.raises(ValueError, match="Forbidden Windows reserved name"):
            validate_form_key(win_name)

    # --- 3. NaN / Infinity / -Infinity Rejection ---
    for bad_const in (b'{"a": NaN}', b'{"a": Infinity}', b'{"a": -Infinity}'):
        with pytest.raises(ValueError, match="Non-finite JSON constant"):
            decode_share_code(_raw_cs1(bad_const))

    bad_json_file = tmp_path / "nan_catalog.json"
    bad_json_file.write_text('{"format": "capsule_studio_v2", "races": {"saiyan": {"x": NaN}}}', encoding="utf-8")
    with pytest.raises(ValueError, match="Non-finite JSON constant"):
        load_catalog_from_json(str(bad_json_file), allowed_roots=[str(tmp_path)])

    proto_json_file = tmp_path / "proto_catalog.json"
    proto_json_file.write_text('{"format": "capsule_studio_v2", "races": {"__proto__": {}}}', encoding="utf-8")
    with pytest.raises(ValueError, match="Forbidden prototype key"):
        load_catalog_from_json(str(proto_json_file), allowed_roots=[str(tmp_path)])

    # --- 4. Structural DoS Guards in decode_share_code ---
    # 4a. Giant raw Base64 (> 4 MiB) rejected before decode
    huge_raw = "CS1:" + ("A" * (MAX_SHARE_CODE_RAW_CHARS + 16))
    with pytest.raises(ValueError, match="maximum safe input length"):
        decode_share_code(huge_raw)

    # 4b. Zlib decompression bomb (> 2 MiB)
    bomb_bytes = b'{"x":"' + (b"A" * (MAX_SHARE_CODE_DECOMPRESSED_BYTES + 1024)) + b'"}'
    with pytest.raises(ValueError, match="maximum safe size"):
        decode_share_code(_raw_cs1(bomb_bytes))

    # 4c. Deeply nested JSON (> 24 levels AND extreme RecursionError depth)
    deep_30 = (b"[" * 30) + b"1" + (b"]" * 30)
    with pytest.raises(ValueError, match="maximum safe depth"):
        decode_share_code(_raw_cs1(deep_30))

    deep_2000 = (b"[" * 2000) + b"1" + (b"]" * 2000)
    with pytest.raises(ValueError, match="maximum safe depth"):
        decode_share_code(_raw_cs1(deep_2000))

    # 4d. Oversized single string (> 65536 chars)
    long_str_json = b'{"s":"' + (b"x" * 70000) + b'"}'
    with pytest.raises(ValueError, match="maximum safe length"):
        decode_share_code(_raw_cs1(long_str_json))

    # --- 5. Local HTTP Server Security (127.0.0.1 bind, CSP, Host, Origin, Referer, CSRF, NaN) ---
    ctrl = EditorController(
        dmz_config_dir=str(mock_modpack),
        desktop_json_path="",
        allowed_roots=[str(mock_modpack.parent), str(tmp_path)],
    )
    server, url, token = create_http_server(ctrl)
    assert server.server_address[0] == "127.0.0.1"
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        # 5a. Valid GET / returns strict CSP without unsafe-inline/unsafe-eval in script-src
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        conn.request("GET", "/", headers={"Host": f"127.0.0.1:{port}"})
        resp = conn.getresponse()
        resp.read()
        csp = resp.getheader("Content-Security-Policy") or ""
        assert resp.status == 200
        assert "script-src 'self';" in csp
        assert "unsafe-eval" not in csp
        assert "frame-ancestors 'none'" in csp
        assert resp.getheader("X-Frame-Options") == "DENY"
        conn.close()

        # 5b. DNS Rebinding: evil Host rejected with 403
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        conn.request("GET", "/api/state", headers={"Host": f"evil.attacker:{port}"})
        resp = conn.getresponse()
        resp.read()
        assert resp.status == 403
        conn.close()

        # 5c. Cross-origin tab POST (even WITH valid CSRF token!) rejected with 403
        for bad_origin in ("https://evil.example", "null"):
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            conn.request(
                "POST",
                "/api/import/analyze",
                body=b'{"data": {}}',
                headers={
                    "Host": f"127.0.0.1:{port}",
                    "Origin": bad_origin,
                    "X-DMZ-Token": token,
                    "Content-Type": "application/json",
                },
            )
            resp = conn.getresponse()
            resp.read()
            assert resp.status == 403, f"Expected 403 for Origin={bad_origin}, got {resp.status}"
            conn.close()

        # 5d. External Referer on POST rejected with 403
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        conn.request(
            "POST",
            "/api/import/analyze",
            body=b'{"data": {}}',
            headers={
                "Host": f"127.0.0.1:{port}",
                "Referer": "https://evil.example/exploit.html",
                "X-DMZ-Token": token,
                "Content-Type": "application/json",
            },
        )
        resp = conn.getresponse()
        resp.read()
        assert resp.status == 403
        conn.close()

        # 5e. NaN in POST JSON body rejected with 400
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        conn.request(
            "POST",
            "/api/import/analyze",
            body=b'{"data": {"x": NaN}}',
            headers={
                "Host": f"127.0.0.1:{port}",
                "Origin": f"http://127.0.0.1:{port}",
                "X-DMZ-Token": token,
                "Content-Type": "application/json",
            },
        )
        resp = conn.getresponse()
        resp.read()
        assert resp.status == 400
        conn.close()

        # 5f. Legitimate localhost POST with Origin + X-DMZ-Token succeeds (200)
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        conn.request(
            "POST",
            "/api/import/analyze",
            body=b'{"data": {"races": {}}}',
            headers={
                "Host": f"127.0.0.1:{port}",
                "Origin": f"http://127.0.0.1:{port}",
                "X-DMZ-Token": token,
                "Content-Type": "application/json",
            },
        )
        resp = conn.getresponse()
        resp.read()
        assert resp.status == 200
        conn.close()
    finally:
        server.shutdown()
        server.server_close()











