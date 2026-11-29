# E2E Automated Verification for DMZ Form Editor Studio
import sys
import json
import urllib.request
import threading
import time
from pathlib import Path

# Add project root to path
_ROOT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(_ROOT_DIR))

from dmz_form_editor_gui import EditorController, create_http_server

def run_e2e_verification():
    print("[1/5] Initializing EditorController and HTTP Server...")
    ctrl = EditorController(dmz_config_dir="", desktop_json_path="")
    # Seed sample catalog with saiyan and 2 trees
    ctrl._catalog = {
        "versao": "2.0.0",
        "total_racas": 1,
        "total_formas": 3,
        "racas": {
            "saiyan": {
                "id": "saiyan",
                "nome_exibicao": "Saiyajin",
                "arvores_de_transformacao": {
                    "supersaiyan": {
                        "arquivo": "supersaiyan.json",
                        "formas": [
                            {
                                "id": "ssj1",
                                "nome": "Super Saiyan 1",
                                "nivel_habilidade": 1,
                                "multiplicadores_detalhados": {
                                    "forca_str": 1.5,
                                    "velocidade_spd": 1.4,
                                    "defesa_def": 1.3,
                                    "vitalidade_vit": 1.2,
                                    "poder_ki_pwr": 1.6,
                                    "energia_ene": 1.5,
                                    "golpe_skp": 1.4,
                                    "estamina_stm": 1.1,
                                    "velocidade_ataque": 1.3,
                                },
                                "visual": {
                                    "cor_aura": "#FFE600",
                                    "cor_cabelo": "#FFE600",
                                }
                            }
                        ]
                    },
                    "oozaru": {
                        "arquivo": "oozaru.json",
                        "formas": [
                            {
                                "id": "oozaru_base",
                                "nome": "Oozaru",
                                "nivel_habilidade": 1,
                                "multiplicadores_detalhados": {
                                    "forca_str": 2.0,
                                    "velocidade_spd": 0.8,
                                    "defesa_def": 1.8,
                                    "vitalidade_vit": 2.0,
                                    "poder_ki_pwr": 1.5,
                                    "energia_ene": 1.2,
                                    "golpe_skp": 1.5,
                                    "estamina_stm": 1.2,
                                    "velocidade_ataque": 0.7,
                                }
                            }
                        ]
                    }
                }
            }
        },
        "formas_universais_e_stack": {}
    }

    server, url, token = create_http_server(ctrl)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    try:
        print(f"[2/5] Fetching main page from {url}...")
        with urllib.request.urlopen(f"{url}/", timeout=5) as resp:
            assert resp.status == 200
            html = resp.read().decode("utf-8")

        print("[3/5] Verifying DOM elements, attributes, and yellow fields...")
        # Check that VIT is in base warrior attributes and SKP is NOT
        assert 'id="attrVit"' in html, "attrVit input missing in simulator"
        assert 'id="finalVitVal"' in html, "finalVitVal missing in simulator"
        assert 'id="attrSkp"' not in html, "attrSkp erroneously present in base warrior cards"

        # Check yellow combat parameters
        assert 'class="field-group field-yellow"' in html, "Yellow field classes missing"
        assert 'id="mult_skp"' in html, "mult_skp missing"
        assert 'id="mult_stm"' in html, "mult_stm missing"
        assert 'id="mult_atk_spd"' in html, "mult_atk_spd missing"

        # Check Language Toggle button
        assert 'id="btnLangToggle"' in html, "btnLangToggle missing"

        # Check Reorder Modal Tabs
        assert 'id="reorderTabStages"' in html, "reorderTabStages missing"
        assert 'id="reorderTabGroups"' in html, "reorderTabGroups missing"

        # Check Staging Dock
        assert 'id="stagingDockBar"' in html, "stagingDockBar missing"

        print("[4/5] Auditing for ZERO emojis in HTML and JS...")
        import re
        html_emojis = re.findall(r'[\U00010000-\U0010ffff]|[\u2600-\u27bf]', html)
        assert len(html_emojis) == 0, f"Found emojis in HTML: {html_emojis}"

        with open(_ROOT_DIR / "assets" / "dmz_form_editor.js", "r", encoding="utf-8") as f:
            js_content = f.read()
        js_emojis = re.findall(r'[\U00010000-\U0010ffff]|[\u2600-\u27bf]', js_content)
        assert len(js_emojis) == 0, f"Found emojis in JS: {js_emojis}"

        print("[5/5] Testing Group Reorder API Endpoint live...")
        req = urllib.request.Request(
            f"{url}/api/group/reorder",
            data=json.dumps({"race_id": "saiyan", "new_group_order": ["oozaru", "supersaiyan"]}).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-DMZ-Token": token},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            assert data["ok"] is True
            trees = list(data["catalog"]["racas"]["saiyan"]["arvores_de_transformacao"].keys())
            assert trees == ["oozaru", "supersaiyan"], f"Unexpected tree order: {trees}"

        print("ALL E2E VERIFICATIONS PASSED WITH 100% SUCCESS!")
    finally:
        server.shutdown()
        server.server_close()

if __name__ == "__main__":
    run_e2e_verification()
