# Headless Chrome E2E Test with Selenium
import sys
import threading
import time
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

sys.path.insert(0, str(Path(__file__).resolve().parent))
from dmz_form_editor_gui import EditorController, create_http_server

def run_headless_e2e():
    print("[1/6] Starting HTTP Server with populated mock catalog...")
    ctrl = EditorController(dmz_config_dir="", desktop_json_path="")
    ctrl._catalog = {
        "versao": "2.0.0",
        "total_racas": 2,
        "total_formas": 4,
        "racas": {
            "saiyan": {
                "id": "saiyan",
                "nome_exibicao": "Saiyajin",
                "stats": {
                    "statScaling": {
                        "VIT_scaling": 1.0,
                        "ENE_scaling": 1.0,
                        "DEF_scaling": 1.0
                    }
                },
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
                                    "vitalidade_vit": 1.5,
                                    "poder_ki_pwr": 1.6,
                                    "energia_ene": 1.5,
                                    "golpe_skp": 1.4,
                                    "estamina_stm": 1.2,
                                    "velocidade_ataque": 1.3
                                },
                                "drenos": {
                                    "energia_ki": 5.0,
                                    "estamina": 2.0,
                                    "vida": 0.0
                                },
                                "visual": {
                                    "cor_aura": "#FFE600",
                                    "cor_cabelo": "#FFE600"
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
                                    "forca_str": 2.5,
                                    "velocidade_spd": 0.7,
                                    "defesa_def": 2.0,
                                    "vitalidade_vit": 2.5,
                                    "poder_ki_pwr": 1.5,
                                    "energia_ene": 1.2,
                                    "golpe_skp": 1.8,
                                    "estamina_stm": 1.4,
                                    "velocidade_ataque": 0.6
                                },
                                "drenos": {
                                    "energia_ki": 1.0,
                                    "estamina": 1.0,
                                    "vida": 0.0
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

    options = Options()
    options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--window-size=1600,1000")
    options.set_capability("goog:loggingPrefs", {"browser": "ALL"})

    print("[2/6] Launching Selenium Chrome Headless...")
    driver = webdriver.Chrome(options=options)

    try:
        print(f"[3/6] Navigating to {url}...")
        driver.get(url)
        WebDriverWait(driver, 10).until(EC.presence_of_element_located((By.ID, "treeAccordionList")))
        time.sleep(1)

        print("[4/6] Checking console logs for errors...")
        logs = driver.get_log("browser")
        severe_errors = [l for l in logs if l.get("level") == "SEVERE" and "favicon" not in l.get("message", "")]
        for log in logs:
            print("  [Browser Log]", log.get("level"), log.get("message"))
        assert len(severe_errors) == 0, f"Found severe browser errors: {severe_errors}"

        print("[5/6] Testing UI Interactions...")
        # 1. Test 6 Warrior Attributes and Calculations
        attr_vit = driver.find_element(By.ID, "attrVit")
        final_vit = driver.find_element(By.ID, "finalVitVal")
        assert attr_vit is not None
        assert final_vit is not None
        print(f"  Initial finalVitVal text: {final_vit.text}")

        attr_vit.clear()
        attr_vit.send_keys("200")
        driver.execute_script("arguments[0].dispatchEvent(new Event('input'));", attr_vit)
        time.sleep(0.3)
        print(f"  Updated finalVitVal text: {final_vit.text}")
        assert float(final_vit.text) > 0, "finalVitVal not computed"

        # 2. Check Yellow Multiplier Fields
        yellow_fields = driver.find_elements(By.CLASS_NAME, "field-yellow")
        assert len(yellow_fields) >= 3, f"Expected at least 3 yellow fields, found {len(yellow_fields)}"
        print(f"  Verified {len(yellow_fields)} yellow combat parameter fields in DOM.")

        # 3. Test Language Toggle Button
        lang_btn = driver.find_element(By.ID, "btnLangToggle")
        assert lang_btn is not None
        initial_lang_text = lang_btn.text
        print(f"  Language Button initial text: '{initial_lang_text}'")

        lang_btn.click()
        time.sleep(0.3)
        toggled_lang_text = lang_btn.text
        print(f"  Language Button after click: '{toggled_lang_text}'")
        assert toggled_lang_text != initial_lang_text, "Language button text did not change on toggle"

        # 4. Test Reorder Modal Tabs
        reorder_btn = driver.find_element(By.ID, "btnOpenReorderModal")
        reorder_btn.click()
        time.sleep(0.5)

        tab_stages = driver.find_element(By.ID, "reorderTabStages")
        tab_groups = driver.find_element(By.ID, "reorderTabGroups")
        assert tab_stages is not None
        assert tab_groups is not None

        tab_groups.click()
        time.sleep(0.3)
        assert "active" in tab_groups.get_attribute("class")
        print("  Reorder modal Form Lines / Groups tab activated successfully.")

        # Check group items in modal
        reorder_list = driver.find_element(By.ID, "reorderList")
        group_rows = reorder_list.find_elements(By.CLASS_NAME, "reorder-item-row")
        assert len(group_rows) >= 2
        first_group = group_rows[0].get_attribute("data-group-key")
        down_btn = group_rows[0].find_element(By.CSS_SELECTOR, "[data-dir='down']")
        down_btn.click()
        time.sleep(0.3)

        # Click Apply
        apply_btn = driver.find_element(By.ID, "btnApplyReorder")
        apply_btn.click()
        time.sleep(0.5)

        # Verify catalog group order updated via /api/group/reorder
        updated_keys = list(ctrl._catalog["racas"]["saiyan"]["arvores_de_transformacao"].keys())
        assert updated_keys[0] != first_group
        print(f"  Reorder Modal applied group order successfully: {updated_keys}")

        # 5. Test Staging Dock Empty state
        staging_dock = driver.find_element(By.ID, "stagingDockBar")
        assert staging_dock is not None
        assert "empty" in staging_dock.get_attribute("class")
        print("  Staging Dock empty bar verified with .empty class.")

        # 5b. Test Staging Dock with an item and allocate without prompt
        ctrl._staging_dock.append({
            "id": "kaioken_custom",
            "nome": "Kaioken Custom",
            "multiplicador": 1.5,
            "visual": {"cor_aura": "#FF0000", "cor_cabelo": "#000000"},
            "origin_hint": {"race": "saiyan", "tree": "supersaiyan"}
        })
        driver.refresh()
        time.sleep(1)
        staging_dock = driver.find_element(By.ID, "stagingDockBar")
        assert "has-items" in staging_dock.get_attribute("class")

        # Open staging drawer
        toggle_dock = driver.find_element(By.ID, "btnToggleStagingDock")
        toggle_dock.click()
        time.sleep(0.3)

        cards = driver.find_elements(By.CLASS_NAME, "staging-item-card")
        assert len(cards) == 1
        name_el = cards[0].find_element(By.CLASS_NAME, "staging-item-name")
        assert name_el.get_attribute("textContent") == "Kaioken Custom"
        btn_alloc = cards[0].find_element(By.CSS_SELECTOR, "[data-action='allocate']")
        assert btn_alloc.get_attribute("textContent") == "Alocar"
        btn_alloc.click()
        time.sleep(0.5)
        assert len(ctrl._staging_dock) == 0
        saiyan_forms = ctrl._catalog["racas"]["saiyan"]["arvores_de_transformacao"]["supersaiyan"]["formas"]
        assert any(f["id"] == "kaioken_custom" for f in saiyan_forms)
        print("  Staging Dock allocation passed with zero prompt dialogs!")

        # 6. Test Group Reorder ▲ / ▼ buttons in Tree Accordion
        up_btns = driver.find_elements(By.CLASS_NAME, "btn-group-up")
        down_btns = driver.find_elements(By.CLASS_NAME, "btn-group-down")
        assert len(up_btns) >= 2, f"Expected at least 2 btn-group-up, found {len(up_btns)}"
        assert len(down_btns) >= 2, f"Expected at least 2 btn-group-down, found {len(down_btns)}"
        print(f"  Verified {len(up_btns)} up and {len(down_btns)} down group reorder buttons in left accordion.")

        # Click Down on first group
        down_btns[0].click()
        time.sleep(0.5)

        # Verify server state updated order
        updated_trees = list(ctrl._catalog["racas"]["saiyan"]["arvores_de_transformacao"].keys())
        print(f"  Tree order after clicking down button: {updated_trees}")
        assert updated_trees == ["supersaiyan", "oozaru"], f"Group order not swapped: {updated_trees}"

        print("[6/6] Zero severe errors and all UI behaviors verified!")
        print("SELENIUM HEADLESS CHROME E2E VERIFICATION COMPLETED WITH 100% SUCCESS!")

    finally:
        driver.quit()
        server.shutdown()
        server.server_close()

if __name__ == "__main__":
    run_headless_e2e()
