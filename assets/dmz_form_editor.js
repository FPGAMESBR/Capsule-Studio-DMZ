(() => {
  "use strict";

  const csrfToken = document.body.dataset.csrfToken || "";

  // State Management
  const state = {
    catalog: null,
    source: "modpack",
    language: localStorage.getItem("kiforge_lang") || "pt",
    dirty: false,
    canUndo: false,
    canRedo: false,
    modpackAvailable: true,
    dmzConfigDir: "",
    desktopJson: "",
    defaultDmzConfigDir: "",
    selectedRace: "all",
    selectedTree: "all",
    selectedFormKey: null,
    activeForm: null,
    dirtyFields: new Set(),
    activeTab: "stats",
    stagingDock: [],
    stagingOpen: false,
    drainSimRunning: false,
    drainSimTimer: null,
    simCurrentKi: 6500,
    simCurrentStm: 1500,
    simCurrentHp: 3200,
    simMaxKi: 6500,
    simMaxStm: 1500,
    simMaxHp: 3200,
    baseAttributes: {
      str: 100,
      def: 100,
      spd: 100,
      pwr: 100,
      skp: 100,
      ene: 100,
    },
    addonsList: [],
    three: {
      scene: null,
      camera: null,
      renderer: null,
      controls: null,
      characterGroup: null,
      bodyMeshes: {},
      cloakMeshes: {},
      hairGroup: null,
      lightningGroup: null,
      auraGroup: null,
      autoRotate: false,
      auraVisible: true,
    },
  };
  window.state = state;

  // ==================== INTERNATIONALIZATION (I18N) ====================
  const I18N = {
    pt: {
      app_title: "DMZ Form Editor Studio",
      btn_undo: "Desfazer (Ctrl+Z)",
      btn_redo: "Refazer (Ctrl+Y)",
      btn_save_json: "Salvar JSON",
      btn_save_connect: "Salvar no Modpack",
      btn_config_folder: "Pasta Config",
      btn_reload: "Recarregar",
      btn_addons: "Addons",
      btn_backups: "Backups",
      btn_batch: "Lote",
      btn_share: "Compartilhar",
      btn_import: "Importar",
      folder_strip_label: "Modpack:",
      race_scope_label: "Raça:",
      btn_reorder: "Reorganizar",
      btn_organize_tiers: "Ordenar T1-T10",
      btn_add_form: "Nova Forma",
      stats_calc_title: "Simulador de Combate & Status Base (Guerreiro)",
      lbl_str: "Força (STR)",
      lbl_spd: "Golpe / SPD no Jogo (SKP)",
      lbl_def: "Resistência (RES / DEF)",
      lbl_vit: "Vitalidade (VIT)",
      lbl_pwr: "Poder de Ki (PWR)",
      lbl_ene: "Energia / Ki (ENE)",
      lbl_skp: "Vel. Movimento (speedMultiplier)",
      lbl_stm: "Estamina (STM)",
      lbl_atk_spd: "Velocidade de Ataque",
      hp_label: "Vida (HP)",
      ki_label: "Energia (KI)",
      stm_label: "Estamina (STM)",
      tab_stats: "Status & BP",
      tab_visual: "Aparência & 3D",
      tab_reqs: "Requisitos & Custos",
      sec_tp_title: "1. PROGRESSÃO & CUSTO EM PONTOS DE TREINO (TP)",
      sec_mult_title: "2. MULTIPLICADORES DE STATUS (BP)",
      sec_modeling_title: "1. MODELAGEM 3D & CABELOS (BLOCKBENCH / GECKOLIB)",
      sec_colors_title: "2. PALETA DE CORES & TEXTURAS PROCEDURAIS",
      sec_fx_title: "3. EFEITOS ESPECIAIS & PARTÍCULAS EM TEMPO REAL",
      sec_reqs_title: "REQUISITOS DE DESBLOQUEIO & ASCENSÃO",
      move_form_label: "Mover ou Clonar esta Forma:",
      btn_move: "Mover Forma",
      btn_clone: "Duplicar / Clonar",
      btn_delete: "Excluir Forma",
      staging_dock_title: "Gaveta de Importados (Staging Dock)",
      staging_hint: "Arraste formas ou importe JSONs para esta gaveta para alocá-las em qualquer raça sem sobrescrever dados!",
      staging_awaiting: "Formas aguardando alocação:",
      reorder_modal_title: "Reorganizar Ordem & Níveis de Habilidade",
      export_modal_title: "Exportar & Compartilhar Formas (JSON)",
      import_modal_title: "Importador Universal de Formas",
      settings_title: "Configurações de Pastas & Instâncias",
      settings_desc: "Defina os caminhos da pasta config do modpack e do arquivo JSON de catálogo.",
      lbl_modpack_path: "Caminho da Pasta Config do Modpack:",
      lbl_json_path: "Caminho do Arquivo JSON de Catálogo:",
      btn_browse_folder: "Procurar Pasta",
      btn_browse_json: "Procurar JSON",
      btn_clean_paths: "Limpar Caminhos",
      settings_detected_title: "Instâncias e Pastas Detectadas Automaticamente:",
      settings_searching: "Procurando instâncias e arquivos no sistema...",
      btn_choose_folder: "Escolher Pasta",
      btn_open_mods: "Abrir Mods",
      btn_reload_mods: "Recarregar Assets dos Mods",
      btn_open_backups_dir: "Abrir Pasta de Backups",
      btn_apply: "Aplicar",
      btn_front: "Frente",
      btn_back: "Costas",
      btn_rotate: "Girar",
      btn_aura_toggle: "Aura: ON/OFF",
      btn_reset_cam: "Resetar Câmera",
      btn_scale: "Escala:",
      inspector_empty_title: "Nenhuma Forma Selecionada",
      inspector_empty_desc: "Selecione uma transformação na árvore à esquerda para editar seus multiplicadores, drenos e visual 3D.",
      add_sec1_title: "Addons & Mods de Terceiros Detectados:",
      modal_addons_title: "Gerenciador de Addons do Dragon Mine Z",
      modal_addons_desc: "O editor escaneia dinamicamente novos arquivos e pastas criados por mods adicionais.",
      btn_canonical: "Aplicar Nomes Canônicos",
      btn_apply_batch: "Aplicar Operação em Lote",
      batch_studio_title: "Studio de Edição em Lote",
      batch_studio_desc: "Aplique modificadores de multiplicadores, custos de TP e tags em massa.",
      batch_sec1_title: "1. Escopo & Filtros da Aplicação:",
      batch_sec1_hint: "Defina em quais raças e grupos as alterações serão aplicadas:",
      lbl_batch_race: "Raça Alvo:",
      lbl_batch_search: "Filtro de Nome/ID:",
      opt_batch_scope_all: "Todas as Raças",
      opt_batch_scope_universal: "Apenas Formas Universais",
      opt_batch_scope_current: "Apenas Raça Selecionada",
      batch_sec2_title: "2. Regra de Modificação:",
      batch_sec2_rule: "Operação:",
      diff_modal_title: "Revisão de Alterações (Diff do Modpack)",
      btn_confirm_diff: "Confirmar e Salvar no Modpack",
      integrity_modal_title: "Relatório de Integridade dos Arquivos",
      unsaved_changes: "Alterações não salvas!",
      lbl_mastery_sim: "Maestria na Forma:",
      lbl_stack_sim: "Stack Ativo",
      btn_play: "Iniciar",
      btn_reset: "Resetar",
      sec_aura_style_title: "ESTILO DE AURA (3 MODS REAIS)",
      btn_restore_original: "Restaurar Modpack Original",
    },
    en: {
      app_title: "DMZ Form Editor Studio",
      btn_undo: "Undo (Ctrl+Z)",
      btn_redo: "Redo (Ctrl+Y)",
      btn_save_json: "Save JSON",
      btn_save_connect: "Save to Modpack",
      btn_config_folder: "Config Folder",
      btn_reload: "Reload",
      btn_addons: "Addons",
      btn_backups: "Backups",
      btn_batch: "Batch",
      btn_share: "Share",
      btn_import: "Import",
      folder_strip_label: "Modpack:",
      race_scope_label: "Race:",
      btn_reorder: "Reorder",
      btn_organize_tiers: "Sort T1-T10",
      btn_add_form: "New Form",
      stats_calc_title: "Combat Simulator & Base Stats (Warrior)",
      lbl_str: "Strength (STR)",
      lbl_spd: "Strike Power / SPD (SKP)",
      lbl_def: "Defense (RES / DEF)",
      lbl_vit: "Vitality (VIT)",
      lbl_pwr: "Ki Power (PWR)",
      lbl_ene: "Energy / Ki (ENE)",
      lbl_skp: "Movement Speed (speedMultiplier)",
      lbl_stm: "Stamina (STM)",
      lbl_atk_spd: "Attack Speed",
      hp_label: "Health (HP)",
      ki_label: "Energy (KI)",
      stm_label: "Stamina (STM)",
      tab_stats: "Stats & BP",
      tab_visual: "Visual & 3D",
      tab_reqs: "Requirements & Costs",
      sec_tp_title: "1. PROGRESSION & TRAINING POINTS (TP)",
      sec_mult_title: "2. STATUS MULTIPLIERS (BP)",
      sec_modeling_title: "1. 3D MODELING & HAIR (BLOCKBENCH / GECKOLIB)",
      sec_colors_title: "2. COLOR PALETTE & PROCEDURAL TEXTURES",
      sec_fx_title: "3. SPECIAL EFFECTS & REAL-TIME PARTICLES",
      sec_reqs_title: "UNLOCK & ASCENSION REQUIREMENTS",
      move_form_label: "Move or Clone this Form:",
      btn_move: "Move Form",
      btn_clone: "Duplicate / Clone",
      btn_delete: "Delete Form",
      staging_dock_title: "Staging Dock (Imported Forms)",
      staging_hint: "Drag forms or import JSONs to this dock to allocate them without overwriting data!",
      staging_awaiting: "Forms awaiting allocation:",
      reorder_modal_title: "Reorder Stages & Form Lines",
      export_modal_title: "Export & Share Forms (JSON)",
      import_modal_title: "Universal Form Importer",
      settings_title: "Folder & Instance Settings",
      settings_desc: "Set the paths to the modpack config folder and catalog JSON file.",
      lbl_modpack_path: "Modpack Config Folder Path:",
      lbl_json_path: "Catalog JSON File Path:",
      btn_browse_folder: "Browse Folder",
      btn_browse_json: "Browse JSON",
      btn_clean_paths: "Clear Paths",
      settings_detected_title: "Automatically Detected Instances & Paths:",
      settings_searching: "Scanning for instances and files...",
      btn_choose_folder: "Choose Folder",
      btn_open_mods: "Open Mods",
      btn_reload_mods: "Reload Mod Assets",
      btn_open_backups_dir: "Open Backups Folder",
      btn_apply: "Apply",
      btn_front: "Front",
      btn_back: "Back",
      btn_rotate: "Rotate",
      btn_aura_toggle: "Aura: ON/OFF",
      btn_reset_cam: "Reset Camera",
      btn_scale: "Scale:",
      inspector_empty_title: "No Form Selected",
      inspector_empty_desc: "Select a transformation from the tree on the left to edit its multipliers, drains, and 3D visual.",
      add_sec1_title: "Detected Third-Party Addons & Mods:",
      modal_addons_title: "Dragon Mine Z Addons Manager",
      modal_addons_desc: "The editor dynamically scans new files and folders created by additional mods.",
      btn_canonical: "Apply Canonical Names",
      btn_apply_batch: "Apply Batch Operation",
      batch_studio_title: "Batch Editing Studio",
      batch_studio_desc: "Apply multiplier modifiers, TP costs, and tags in bulk.",
      batch_sec1_title: "1. Application Scope & Filters:",
      batch_sec1_hint: "Choose which races and groups will receive the changes:",
      lbl_batch_race: "Target Race:",
      lbl_batch_search: "Name/ID Filter:",
      opt_batch_scope_all: "All Races",
      opt_batch_scope_universal: "Universal Forms Only",
      opt_batch_scope_current: "Current Selected Race Only",
      batch_sec2_title: "2. Modification Rule:",
      batch_sec2_rule: "Operation:",
      diff_modal_title: "Review Changes (Modpack Diff)",
      btn_confirm_diff: "Confirm and Save to Modpack",
      integrity_modal_title: "File Integrity Report",
      unsaved_changes: "Unsaved changes!",
      lbl_mastery_sim: "Form Mastery:",
      lbl_stack_sim: "Stack Active",
      btn_play: "Start",
      btn_reset: "Reset",
      sec_aura_style_title: "AURA STYLE (3 REAL MODS)",
      btn_restore_original: "Restore Original Modpack",
    },
  };

  function applyLanguage(lang) {
    state.language = lang === "en" ? "en" : "pt";
    localStorage.setItem("kiforge_lang", state.language);
    const dict = I18N[state.language] || I18N.pt;
    document.querySelectorAll("[data-i18n]").forEach((elem) => {
      const key = elem.getAttribute("data-i18n");
      if (dict[key]) {
        elem.textContent = dict[key];
      }
    });
    const langBtn = el("btnLangToggle");
    if (langBtn) {
      langBtn.textContent = state.language === "pt" ? "EN / PT (PT)" : "EN / PT (EN)";
    }
  }

  // Proxy document.getElementById to resolve alias IDs seamlessly
  const nativeGetElementById = document.getElementById.bind(document);
  document.getElementById = function (id) {
    if (!id || typeof id !== "string") return null;
    const elem = nativeGetElementById(id);
    if (elem) return elem;
    const aliasMap = {
      treeGroupsContainer: "treeAccordionList",
      chooseConfigQuickBtn: "btnChooseFolderSidebar",
      openConfigBtn: "btnOpenSettings",
      newFormBtn: "btnOpenAddForm",
      newFormBtnBottom: "btnWizardNewForm",
      reorgOrderBtn: "btnOpenReorderModal",
      reorgStageBtn: "btnOpenReorderModal",
      cloneStageBtn: "btnDuplicateStage",
      scaleGroupBtn: "btnAutoScaleStage",
      organizeTiersBtn: "btnOrganizeTiers",
      deleteFormHeadBtn: "btnDeleteForm",
      importDockBtn: "btnImportStaging",
      exportShareBtn: "btnExportSelective",
      dockHeaderToggle: "btnToggleStagingDock",
      viewport3dContainer: "threeViewportContainer",
      toggle3dAuraBtn: "btnThreeAuraToggle",
      fxCloakEnabled: "visCloakToggle",
      newFormModal: "wizardModal",
      reorgModal: "reorderModal",
      scaleModal: "batchModal",
    };
    if (aliasMap[id]) {
      const target = nativeGetElementById(aliasMap[id]);
      if (target) return target;
    }
    try {
      return document.querySelector(`[data-alias~="${id}"]`);
    } catch {
      return null;
    }
  };

  const el = (id) => document.getElementById(id);

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg, isError = false) {
    const item = document.createElement("div");
    item.className = isError ? "toast error" : "toast";
    item.textContent = msg;
    const container = el("toastContainer") || document.body;
    container.appendChild(item);
    setTimeout(() => item.remove(), 4200);
  }

  async function apiGet(path) {
    const res = await fetch(path, { headers: { Accept: "application/json" } });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || `Erro HTTP ${res.status}`);
    return data;
  }

  async function apiPost(path, bodyObj = {}) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-DMZ-Token": csrfToken },
      body: JSON.stringify(bodyObj),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || `Erro HTTP ${res.status}`);
    return data;
  }

  // ==================== POWER TIERS (T1..T10) & DIRTY TRACKING ====================

  const DIRTY_FIELD_BY_INPUT_ID = {
    inpTp: "custo_tp_numerico",
    inpSkillLvl: "nivel_habilidade",
    chkBuyMaster: "comprar_no_mestre",
    inpMasterSelect: "mestre",
    mult_str: "multiplicadores_detalhados.forca_str",
    mult_spd: "multiplicadores_detalhados.golpe_skp",
    mult_def: "multiplicadores_detalhados.defesa_def",
    mult_vit: "multiplicadores_detalhados.vitalidade_vit",
    mult_pwr: "multiplicadores_detalhados.poder_ki_pwr",
    mult_ene: "multiplicadores_detalhados.energia_ene",
    mult_skp: "multiplicadores_detalhados.velocidade_spd",
    mult_stm: "multiplicadores_detalhados.estamina_stm",
    mult_atk_spd: "multiplicadores_detalhados.velocidade_ataque",
    dr_ki: "drenos.energia_ki",
    dr_stm: "drenos.estamina",
    dr_hp: "drenos.vida",
    dr_stm_hit: "drenos.mult_estamina_golpe",
    dr_stack_mult: "drenos.mult_dreno_stack",
    chkStackable: "drenos.acumulavel",
    mst_max: "maestria.maestria_maxima",
    mst_instant: "maestria.maestria_transf_instantanea",
    mst_hit_dealt: "maestria.ganho_golpe_dado",
    mst_hit_rcv: "maestria.ganho_dano_recebido",
    mst_passive: "maestria.ganho_passivo_5s",
    mst_cost_mult: "maestria.mult_custo_maestria_max",
    mst_stat_mult: "maestria.mult_status_maestria_max",
    visAuraStyle: "visual.estilo_aura",
    visHairType: "visual.tipo_cabelo",
    visModelType: "visual.tipo_modelo",
    visCustomModel: "visual.modelo_custom",
    visSkinVariantSelect: "visual.skin_variant",
    visModModelSelect: "visual.mod_model_override",
    visModelScale: "visual.escala",
    visEmissiveToggle: "visual.brilho_emissivo",
    visAuraHex: "visual.cor_aura",
    visAuraColorPicker: "visual.cor_aura",
    visHairHex: "visual.cor_cabelo",
    visHairColorPicker: "visual.cor_cabelo",
    visSecondaryHairHex: "visual.cor_cabelo_secundaria",
    visSecondaryHairColorPicker: "visual.cor_cabelo_secundaria",
    visSkinHex: "visual.cor_pele",
    visSkinColorPicker: "visual.cor_pele",
    visEye1Hex: "visual.cor_olho_1",
    visEye1ColorPicker: "visual.cor_olho_1",
    visEye2Hex: "visual.cor_olho_2",
    visEye2ColorPicker: "visual.cor_olho_2",
    visLightningToggle: "visual.raios.ativado",
    visLightningHex: "visual.raios.cor",
    visLightningColorPicker: "visual.raios.cor",
    visCloakToggle: "visual.manto.ativado",
    visCloakHex: "visual.manto.cor",
    visCloakColorPicker: "visual.manto.cor",
    visCloakOpacity: "visual.manto.opacidade",
    req_dmz_lvl: "requisitos.nivel_dmz_minimo",
    req_lvl_req: "requisitos.nivel_requisito",
    req_saga: "requisitos.saga",
    req_saga_select: "requisitos.saga",
    req_prev_form: "requisitos.forma_previa",
    req_prev_form_select: "requisitos.forma_previa",
  };

  function markDirtyByInputId(id) {
    const fieldPath = DIRTY_FIELD_BY_INPUT_ID[id];
    if (fieldPath && state.dirtyFields) {
      state.dirtyFields.add(fieldPath);
      if (id === "visModelScale") {
        state.dirtyFields.add("visual.model_scaling");
      }
      if (id === "visModelType") {
        state.dirtyFields.add("visual.modelo_custom");
      }
    }
  }

  function computeMainAttributesSum(mults = {}) {
    const keys = ["forca_str", "golpe_skp", "defesa_def", "vitalidade_vit", "poder_ki_pwr", "energia_ene"];
    return keys.reduce((acc, k) => acc + (parseFloat(mults[k] ?? 1.0) || 0), 0);
  }

  function computeClientPowerTier(mults = {}) {
    const sum = computeMainAttributesSum(mults);
    if (sum < 10.0) return 1;
    return Math.min(10, Math.floor(sum / 10.0) + 1);
  }

  function updateTierBadgesDOM(tierNum, sum6) {
    const t = Math.min(10, Math.max(1, parseInt(tierNum || 1, 10) || 1));
    const tCls = `tier-${t}`;
    if (el("inspTierBadge")) {
      el("inspTierBadge").className = `tier-badge ${tCls}`;
      el("inspTierBadge").textContent = `TIER ${t}`;
    }
    if (el("inspTierDetail")) {
      el("inspTierDetail").className = `tier-badge ${tCls}`;
      el("inspTierDetail").textContent = `Tier ${t} (Σ6=${Number(sum6 || 0).toFixed(1)})`;
    }
    if (el("inspBpPreview")) {
      el("inspBpPreview").textContent = `${(Number(sum6 || 6) / 6.0).toFixed(2)}x`;
    }
    if (state.selectedFormKey) {
      let rowBadge = null;
      if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
        rowBadge = document.querySelector(`.tree-stage-item[data-form-key="${CSS.escape(state.selectedFormKey)}"] .tier-badge`);
      } else {
        rowBadge = Array.from(document.querySelectorAll(".tree-stage-item")).find(
          (node) => node.dataset.formKey === state.selectedFormKey
        )?.querySelector(".tier-badge");
      }
      if (rowBadge) {
        rowBadge.className = `tier-badge ${tCls}`;
        rowBadge.textContent = `T${t}`;
      }
    }
  }

  // ==================== THREE.JS REAL GECKOLIB / BEDROCK 3D ENGINE ====================

  function getMergedRaceDefaults(raceKey) {
    const rKey = (!raceKey || raceKey === "universal" || raceKey === "all")
      ? "saiyan"
      : String(raceKey).toLowerCase();
    const catDefs = state.catalog?.racas?.[rKey]?.defaults || {};
    const mapCfg = window.DMZ3DEngine?.RACE_MODEL_MAP?.[rKey] || {};
    const mapCols = mapCfg.defaultColors || {};
    return {
      customModel: catDefs.custom_model || mapCfg.customModel || "",
      bodyType: catDefs.body_type !== undefined && catDefs.body_type !== null ? catDefs.body_type : (mapCfg.defaultBodyType ?? 0),
      hairType: catDefs.hair_type !== undefined && catDefs.hair_type !== null ? catDefs.hair_type : (mapCfg.defaultHairType ?? 1),
      hairColor: catDefs.hair_color || mapCfg.defaultHairColor || "#0E1016",
      auraColor: catDefs.cor_aura || "#FFE600",
      body1: catDefs.cor_pele || mapCols.body1 || "#F2C6A0",
      body2: catDefs.cor_pele_2 || mapCols.body2 || "#D9A982",
      body3: catDefs.cor_pele_3 || mapCols.body3 || "#334155",
      eye1: catDefs.cor_olho_1 || mapCols.eye || "#111622",
      eye2: catDefs.cor_olho_2 || mapCols.eye2 || catDefs.cor_olho_1 || mapCols.eye || "#111622",
    };
  }

  function normalizeHairTypeSelectValue(rawHairType, formId = "", raceKey = "saiyan") {
    const raw = String(rawHairType || "").trim().toLowerCase();
    const fId = String(formId || "").trim().toLowerCase();
    const rKey = String(raceKey || "").trim().toLowerCase();

    if (raw === "ssj" || raw === "ssj1" || raw === "ssjfp" || raw === "ssjgrade2" || raw === "ssjgrade3") {
      return "ssj1";
    }
    if (raw === "ssj2") return "ssj2";
    if (raw === "ssj3") return "ssj3";
    if (raw === "ssj3_long" || raw === "ssj3long") return "ssj3_long";
    if (raw === "ssj4" || raw === "ssj4fp" || raw === "ssj4lb") return "ssj4";
    if (raw === "beast") return "beast";
    if (raw === "oozaru" || raw === "goldenoozaru" || fId.includes("oozaru")) return "oozaru";
    if (raw === "bald" || raw === "none" || raw === "empty" || raw === "0") return "bald";
    if (raw === "namekian") return "namekian";
    if (raw === "demon") return "demon";
    if (/^\d+$/.test(raw)) {
      const n = parseInt(raw, 10);
      return n > 0 ? "preset_" + String(n).padStart(2, "0") : "bald";
    }
    if (raw.startsWith("preset_")) return raw;

    if (!raw || raw === "base" || raw === "default") {
      if (fId.includes("ssj4") || fId.includes("supersaiyan4")) return "ssj4";
      if (fId.includes("ssj3") || fId.includes("supersaiyan3")) return "ssj3";
      if (fId.includes("ssj2") || fId.includes("supersaiyan2")) return "ssj2";
      if (fId.includes("beast")) return "beast";
      if (fId.includes("ssj") || fId.includes("supersaiyan") || fId.includes("blue") || fId.includes("rose")) {
        return "ssj1";
      }
      if (rKey === "namekian") return "namekian";
      if (rKey === "frostdemon" || rKey === "bioandroid" || rKey === "majin" || rKey === "taimujin" || rKey === "bleach_hollow") return "bald";
      return "base";
    }
    return "base";
  }

  async function populateSkinVariantSelect(raceKey, selectedSkin = "") {
    const sel = el("visSkinVariantSelect");
    if (!sel || !window.DMZ3DEngine || typeof window.DMZ3DEngine.getSkinsForRace !== "function") return;
    const cleanRace = (!raceKey || raceKey === "universal" || raceKey === "all") ? "saiyan" : raceKey.toLowerCase();

    if (sel.dataset.loadedRace === cleanRace && sel.options.length > 1) {
      sel.value = selectedSkin || "";
      return;
    }

    try {
      const skins = await window.DMZ3DEngine.getSkinsForRace(cleanRace);
      sel.innerHTML = `<option value="">(Skin Oficial da Raça + Olhos .png)</option>`;
      skins.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s.file;
        const baseName = String(s.file || s.id || "").split("/").pop().replace(".png", "");
        opt.textContent = `${baseName} (${s.race || cleanRace})`;
        sel.appendChild(opt);
      });
      sel.dataset.loadedRace = cleanRace;
      sel.value = selectedSkin || "";
      if (selectedSkin) {
        updateThreeColorsAndTexture();
      }
    } catch {
      // Ignore manifest error
    }
  }

  function initThreePreview() {
    const wrap = el("threeCanvasWrap");
    if (!wrap || typeof THREE === "undefined") return;

    wrap.innerHTML = "";
    const width = wrap.clientWidth || 400;
    const height = wrap.clientHeight || 330;

    const scene = new THREE.Scene();
    scene.background = null;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
    camera.position.set(20, 21, 52);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.domElement.id = "threeViewportCanvas";
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    if (THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if (THREE.sRGBEncoding) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }
    if (THREE.ACESFilmicToneMapping) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.94;
    }
    wrap.appendChild(renderer.domElement);

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.target.set(0, 17, 0);
    controls.maxDistance = 110;
    controls.minDistance = 14;

    // Studio Lighting calibrated for Bedrock/GeckoLib sRGB models
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.50);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xfff8f0, 0.76);
    dirLight1.position.set(22, 42, 34);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0x93c5fd, 0.32);
    dirLight2.position.set(-22, 22, -30);
    scene.add(dirLight2);

    // Root Character Group (1:1 Minecraft pixel units: feet at y=0, head at y=24..32)
    const characterGroup = new THREE.Group();
    characterGroup.name = "DMZCharacterRoot";
    scene.add(characterGroup);

    const bodyContainerGroup = new THREE.Group();
    bodyContainerGroup.name = "DMZBodyContainer";
    characterGroup.add(bodyContainerGroup);

    const hairGroup = new THREE.Group();
    hairGroup.name = "DMZHairContainer";

    const lightningGroup = new THREE.Group();
    lightningGroup.name = "DMZLightningContainer";
    characterGroup.add(lightningGroup);

    const auraGroup = new THREE.Group();
    auraGroup.name = "DMZAuraContainer";
    characterGroup.add(auraGroup);

    state.three = {
      scene,
      camera,
      renderer,
      controls,
      characterGroup,
      bodyContainerGroup,
      bodyMeshes: {},
      cloakMeshes: {},
      hairGroup,
      lightningGroup,
      auraGroup,
      activeBodyGroup: null,
      activeHairGroup: null,
      activeBodyMaterial: null,
      activeAuraRoot: null,
      skinTexture: null,
      autoRotate: false,
      auraVisible: true,
      loadSeq: 0,
      auraSeq: 0,
      lastCharacterKey: "",
      lastAuraKey: "",
    };

    // Load default Saiyan .geo.json + .png skin immediately
    updateThreeColorsAndTexture();

    // Animation Loop (20 TPS / 60 FPS)
    const clock = new THREE.Clock();

    function applyBoneIdleDelta(bone, dx, dy, dz) {
      if (!bone) return;
      if (!bone.userData._idleInit) {
        bone.userData._idleInit = {
          x: bone.rotation.x,
          y: bone.rotation.y,
          z: bone.rotation.z,
        };
      }
      bone.rotation.x = bone.userData._idleInit.x + dx;
      bone.rotation.y = bone.userData._idleInit.y + dy;
      bone.rotation.z = bone.userData._idleInit.z + dz;
    }

    function animate() {
      requestAnimationFrame(animate);
      const delta = clock.getDelta();
      const time = clock.getElapsedTime();

      if (state.three.autoRotate) {
        characterGroup.rotation.y += delta * 0.8;
      }

      // Idle fiel ao `movement.animation.json` (`base.idle` + curva S natural em caudas `tail1..9` / `tail1m..6m`)
      const activeBody = state.three.activeBodyGroup;
      if (activeBody && activeBody.userData && activeBody.userData.boneMap) {
        const boneMap = activeBody.userData.boneMap;
        const rArm = boneMap.get("right_arm") || boneMap.get("RightArm");
        const lArm = boneMap.get("left_arm") || boneMap.get("LeftArm");
        const swayZ = Math.cos(time * 2.2) * 0.03 + 0.075;
        applyBoneIdleDelta(rArm, -0.04, 0, -swayZ);
        applyBoneIdleDelta(lArm, -0.04, 0, swayZ);

        // Caudas DragonMineZ (Arcosian/FrostDemon/Bio-Android/Janemba: tail1..9; Saiyan/Oozaru: tail1m..6m)
        const pitchCurve1 = [0.16, -0.14, -0.18, -0.15, -0.12, -0.06, -0.03, 0.02, 0.04];
        for (let ti = 1; ti <= 9; ti++) {
          const tBone = boneMap.get("tail" + ti) || boneMap.get("Tail" + ti);
          if (tBone) {
            const phase = time * 2.3 - (ti - 1) * 0.52;
            const px = pitchCurve1[ti - 1] + Math.sin(phase) * 0.045;
            const py = Math.cos(phase) * (ti <= 4 ? 0.16 : 0.14);
            applyBoneIdleDelta(tBone, px, py, 0);
          }
        }
        const pitchCurveM = [0.22, 0.12, -0.18, -0.22, -0.16, -0.10];
        for (let tm = 1; tm <= 6; tm++) {
          const tmBone = boneMap.get("tail" + tm + "m");
          if (tmBone) {
            const phase = time * 2.1 - (tm - 1) * 0.55;
            const px = pitchCurveM[tm - 1] + Math.sin(phase) * 0.05;
            const py = Math.cos(phase) * 0.18;
            applyBoneIdleDelta(tmBone, px, py, 0);
          }
        }
      }

      // Ki Cloak / Emissive pulse on real .geo.json body material
      const bodyMat = state.three.activeBodyMaterial;
      if (bodyMat) {
        const isCloakActive = !!(el("fxCloakEnabled")?.checked || el("visCloakToggle")?.checked) && state.three.auraVisible;
        const isEmissive = Boolean(el("visEmissiveToggle")?.checked);
        if (isCloakActive) {
          const cloakHex = el("visCloakHex")?.value || el("visAuraHex")?.value || "#FFE600";
          bodyMat.emissive = new THREE.Color(cloakHex);
          bodyMat.emissiveIntensity = 0.25 + 0.14 * Math.sin(time * 5.0);
        } else if (isEmissive) {
          const auraHex = el("visAuraHex")?.value || "#FFE600";
          bodyMat.emissive = new THREE.Color(auraHex);
          bodyMat.emissiveIntensity = 0.16;
        } else {
          bodyMat.emissiveIntensity = 0.0;
        }
      }

      // Real 3-Mod Aura animation (UV scroll at 20 TPS, frame cycling, shader uTime)
      if (state.three.auraVisible) {
        auraGroup.visible = true;
        if (state.three.activeAuraRoot && window.DMZ3DEngine && typeof window.DMZ3DEngine.tickRealAura === "function") {
          window.DMZ3DEngine.tickRealAura(state.three.activeAuraRoot, time);
        }
      } else {
        auraGroup.visible = false;
      }

      controls.update();
      renderer.render(scene, camera);
    }
    animate();

    // ResizeObserver for dynamic container resizing
    const containerEl = el("threeViewportContainer") || el("viewport3dContainer") || wrap;
    if (containerEl && typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = entry.contentRect.width || wrap.clientWidth;
          const h = entry.contentRect.height || wrap.clientHeight;
          if (w > 0 && h > 0 && camera && renderer) {
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
          }
        }
      });
      ro.observe(containerEl);
    }

    window.addEventListener("resize", () => {
      if (!wrap || !renderer || !camera) return;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
  }

  function updateThreeHair(hairType = "base", hairHex = "#FFE600", secondaryHairHex = "") {
    if (!state.three || !window.DMZ3DEngine || typeof THREE === "undefined") return;
    const activeBody = state.three.activeBodyGroup;
    if (!activeBody || !activeBody.userData || !activeBody.userData.boneMap) return;

    const headBone = activeBody.userData.boneMap.get("head") || activeBody.userData.boneMap.get("Head");
    if (!headBone) return;

    if (state.three.activeHairGroup && state.three.activeHairGroup.parent) {
      state.three.activeHairGroup.parent.remove(state.three.activeHairGroup);
      state.three.activeHairGroup = null;
    }

    const cleanHair = String(hairType || "base").toLowerCase();
    if (cleanHair === "bald" || cleanHair === "none" || cleanHair === "oozaru") {
      return;
    }

    const reqId = (state.three.hairLoadId = (state.three.hairLoadId || 0) + 1);
    const formId = state.activeForm?.id || "";
    window.DMZ3DEngine.loadBundledHair(
      { hairType: cleanHair, formId: formId, hairColor: hairHex, secondaryColor: secondaryHairHex },
      hairHex
    )
      .then((bundledHairGroup) => {
        if (bundledHairGroup && state.three.hairLoadId === reqId) {
          if (state.three.activeHairGroup && state.three.activeHairGroup.parent) {
            state.three.activeHairGroup.parent.remove(state.three.activeHairGroup);
          }
          state.three.activeHairGroup = bundledHairGroup;
          headBone.add(bundledHairGroup);
        }
      })
      .catch(() => {});
  }

  function updateThreeColorsAndTexture() {
    if (!state.three || typeof THREE === "undefined" || !window.DMZ3DEngine) return;
    const { bodyContainerGroup, auraGroup } = state.three;
    if (!bodyContainerGroup) return;

    const rawRace = state.activeForm?.raca || state.selectedRace || "saiyan";
    const raceSlug = (rawRace === "universal" || rawRace === "all") ? "saiyan" : String(rawRace).toLowerCase();
    const formId = String(state.activeForm?.id || "").toLowerCase();
    const formGroup = String(state.activeForm?.arvore || state.selectedTree || "").toLowerCase();

    const visObj = state.activeForm?.visual || {};
    const raceDefs = getMergedRaceDefaults(raceSlug);
    const modelType = el("visModelType")?.value || visObj.tipo_modelo || "player";
    const inputCustomModel = String(el("visCustomModel")?.value ?? visObj.modelo_custom ?? "").trim();
    let customModel = inputCustomModel || String(raceDefs.customModel || "").trim();
    if (modelType === "buff" && (!customModel || customModel.toLowerCase() === "slim")) customModel = "buffed";
    if (modelType === "slim" && (!customModel || customModel.toLowerCase() === "buffed" || customModel.toLowerCase() === "buff")) customModel = "slim";
    if (modelType === "player" && ["buffed", "buff", "slim"].includes(customModel.toLowerCase())) customModel = "";
    const bodyType = modelType;

    const auraHex = el("visAuraHex")?.value || visObj.cor_aura || raceDefs.auraColor || "#FFE600";
    const defaultHairHex = (formId.includes("ssj") || formId.includes("supersaiyan")) ? "#FFE600" : raceDefs.hairColor;
    const hairHex = el("visHairHex")?.value || visObj.cor_cabelo || defaultHairHex || "#0E1016";
    const secHairHex = el("visSecondaryHairHex")?.value || visObj.cor_cabelo_secundaria || "";

    // Use the form's explicit skin/eye/body colors if set, otherwise use character.json + RACE_MODEL_MAP defaults
    const rawFormSkin = visObj.cor_pele || "";
    const skinHex = rawFormSkin || (el("visSkinHex")?.dataset?.userEdited === "1" ? el("visSkinHex")?.value : "") || raceDefs.body1;
    const body2Hex = visObj.cor_pele_2 || raceDefs.body2;
    const body3Hex = visObj.cor_pele_3 || raceDefs.body3;
    const rawFormEye1 = visObj.cor_olho_1 || "";
    const eye1Hex = rawFormEye1 || (el("visEye1Hex")?.dataset?.userEdited === "1" ? el("visEye1Hex")?.value : "") || raceDefs.eye1;
    const rawFormEye2 = visObj.cor_olho_2 || "";
    const eye2Hex = rawFormEye2 || (el("visEye2Hex")?.dataset?.userEdited === "1" ? el("visEye2Hex")?.value : "") || (rawFormEye1 ? eye1Hex : raceDefs.eye2) || eye1Hex;

    const hairType = normalizeHairTypeSelectValue(
      el("visHairType")?.value || visObj.tipo_cabelo || "base",
      formId,
      raceSlug
    );
    const modelScale = Math.max(0.5, Math.min(3.0, parseFloat(el("visModelScale")?.value || "1.0")));
    const skinVariant = el("visSkinVariantSelect")?.value || "";
    const modModelVal = el("visModModelSelect")?.value || "";

    let explicitBodyGeo = "";
    let effectiveHairType = hairType;

    if (modModelVal) {
      if (modModelVal.startsWith("bodies/")) {
        explicitBodyGeo = modModelVal;
      } else if (modModelVal.startsWith("hairs/")) {
        effectiveHairType = modModelVal;
      } else if (modModelVal.startsWith("{")) {
        try {
          const parsedSpec = JSON.parse(modModelVal);
          if (parsedSpec.bundledPath) {
            if (parsedSpec.category === "hair") {
              effectiveHairType = parsedSpec.bundledPath;
            } else {
              explicitBodyGeo = parsedSpec.bundledPath;
            }
          } else {
            const baseGeoName = String(parsedSpec.path || "").split("/").pop();
            if (parsedSpec.category === "hair" && baseGeoName) {
              effectiveHairType = "hairs/" + baseGeoName;
            } else if (baseGeoName) {
              explicitBodyGeo = "bodies/" + baseGeoName;
            }
          }
        } catch {
          // Ignore malformed JSON option
        }
      }
    }

    const resolvedHairType =
      effectiveHairType === "base" && raceDefs.hairType !== undefined && Number(raceDefs.hairType) > 0
        ? String(raceDefs.hairType)
        : effectiveHairType;

    // Scale character group respecting DMZ modelScaling [x, y, z] and giant/oozaru overrides
    const rawVec = Array.isArray(visObj.model_scaling) && visObj.model_scaling.length >= 3
      ? visObj.model_scaling.map((n) => Math.max(0.4, Math.min(3.5, parseFloat(n) || 1.0)))
      : [modelScale, modelScale, modelScale];
    const giantBoost = modelType === "giant" && modelScale < 1.8 ? 1.85 / Math.max(0.5, modelScale) : 1.0;
    const isOozaru = formId.includes("oozaru") || explicitBodyGeo.includes("oozaru") || customModel.toLowerCase().includes("oozaru") || effectiveHairType === "oozaru";
    const oozaruMult = isOozaru ? 0.52 : 1.0;
    state.three.characterGroup.scale.set(
      rawVec[0] * giantBoost * oozaruMult,
      rawVec[1] * giantBoost * oozaruMult,
      rawVec[2] * giantBoost * oozaruMult
    );

    // 1. Load Real .geo.json Race Body + UV-Mapped .png Skin + RaceParts/FormParts + .geo.json Hair
    const hasTailFlag = visObj.has_tail;
    const emissiveOn = Boolean(el("visEmissiveToggle")?.checked);
    const auraStyle = el("visAuraStyle")?.value || visObj.estilo_aura || "dragonminez";
    const charKey = [
      raceSlug,
      formGroup,
      formId,
      modelType,
      customModel,
      explicitBodyGeo,
      resolvedHairType,
      hairHex,
      secHairHex,
      skinHex,
      body2Hex,
      body3Hex,
      eye1Hex,
      eye2Hex,
      auraHex,
      auraStyle,
      modelScale.toFixed(2),
      JSON.stringify(rawVec),
      String(emissiveOn),
      String(hasTailFlag),
      skinVariant,
    ].join("::");

    if (state.three.lastCharacterKey !== charKey) {
      state.three.lastCharacterKey = charKey;
      const reqId = ++state.three.loadSeq;

      window.DMZ3DEngine.loadRaceBodyAndHair({
        race: raceSlug,
        formGroup: formGroup,
        formId: formId,
        customModel: customModel,
        bodyType: modelType,
        modelType: modelType,
        modelScale: modelScale,
        modelScaling: rawVec,
        modelGeo: explicitBodyGeo,
        hairType: resolvedHairType,
        hairColor: hairHex,
        secondaryHairColor: secHairHex,
        skinVariant: skinVariant,
        bodyColor1: skinHex,
        bodyColor2: body2Hex,
        bodyColor3: body3Hex,
        eye1Color: eye1Hex,
        eye2Color: eye2Hex,
        auraColor: auraHex,
        hasTail: hasTailFlag,
        emissive: emissiveOn,
      })
        .then((res) => {
          if (!res || !res.bodyGroup || state.three.loadSeq !== reqId) return;
          while (bodyContainerGroup.children.length > 0) {
            bodyContainerGroup.remove(bodyContainerGroup.children[0]);
          }
          bodyContainerGroup.add(res.bodyGroup);
          state.three.activeBodyGroup = res.bodyGroup;
          state.three.activeHairGroup = res.hairGroup;
          state.three.activeBodyMaterial = res.bodyMaterial;
          state.three.skinTexture = res.skinTexture;
          const badgeEl = el("threeModelInfoBadge");
          if (badgeEl && res.bodyPath) {
            const shortGeo = String(res.bodyPath).split("/").pop();
            badgeEl.textContent = `GeckoLib · ${shortGeo}`;
          }
        })
        .catch((err) => {
          console.error("Erro ao carregar modelo .geo.json da raça:", err);
        });
    }

    // 2. Load Real 3-Mod Aura System (.geo.json + .png / GLSL shaders)
    const lightningOn = Boolean(el("visLightningToggle")?.checked);
    const lightningHexVal = el("visLightningHex")?.value || "#38BDF8";
    const aura3DType = String(visObj.aura_3d_type || "userPreference");
    const aura3DStyle = visObj.aura_3d_style || null;

    if (auraGroup) {
      auraGroup.visible = state.three.auraVisible;
      const auraKey = [
        auraStyle,
        auraHex,
        secHairHex,
        lightningOn,
        lightningHexVal,
        formId,
        formGroup,
        raceSlug,
        aura3DType,
        JSON.stringify(aura3DStyle),
      ].join("::");
      if (state.three.lastAuraKey !== auraKey) {
        state.three.lastAuraKey = auraKey;
        const aReqId = ++state.three.auraSeq;

        window.DMZ3DEngine.buildRealAuraSystem({
          style: auraStyle,
          auraColor: auraHex,
          secondaryAuraColor: secHairHex,
          hasLightnings: lightningOn,
          lightningColor: lightningHexVal,
          formId: formId,
          formGroup: formGroup,
          race: raceSlug,
          aura3DType: aura3DType,
          aura3DStyle: aura3DStyle,
        })
          .then((auraRoot) => {
            if (!auraRoot || state.three.auraSeq !== aReqId) return;
            while (auraGroup.children.length > 0) {
              auraGroup.remove(auraGroup.children[0]);
            }
            auraGroup.add(auraRoot);
            state.three.activeAuraRoot = auraRoot;
          })
          .catch((err) => {
            console.error("Erro ao construir aura 3D real:", err);
          });
      }
    }
  }

  // ==================== REAL STATS & BARS CALCULATOR (20 TPS) ====================

  function recalculateStatsAndBars() {
    if (!state.activeForm || !state.catalog) return;

    const rKey = state.activeForm.raca || state.selectedRace;
    const raceObj = state.catalog.racas?.[rKey] || {};
    const raceStats = raceObj.stats || {};

    const mults = {
      forca_str: parseFloat(el("mult_str")?.value || "1.0"),
      poder_ki_pwr: parseFloat(el("mult_pwr")?.value || "1.0"),
      defesa_def: parseFloat(el("mult_def")?.value || "1.0"),
      golpe_skp: parseFloat(el("mult_spd")?.value || "1.0"),
      velocidade_spd: parseFloat(el("mult_skp")?.value || "1.0"),
      velocidade_ataque: parseFloat(el("mult_atk_spd")?.value || "1.0"),
      estamina_stm: parseFloat(el("mult_stm")?.value || "1.0"),
      vitalidade_vit: parseFloat(el("mult_vit")?.value || "1.0"),
      energia_ene: parseFloat(el("mult_ene")?.value || "1.0"),
    };

    const liveSum6 = computeMainAttributesSum(mults);
    const liveTier = computeClientPowerTier(mults);
    updateTierBadgesDOM(liveTier, liveSum6);

    const attrs = {
      str: parseInt(el("attrStr")?.value || "100", 10),
      spd: parseInt(el("attrSpd")?.value || "100", 10),
      def: parseInt(el("attrDef")?.value || "100", 10),
      vit: parseInt(el("attrVit")?.value || "100", 10),
      pwr: parseInt(el("attrPwr")?.value || "100", 10),
      ene: parseInt(el("attrEne")?.value || "100", 10),
    };

    // Mastery & Stack simulation controls
    const masteryPct = Math.max(0, Math.min(100, parseFloat(el("simMasterySlider")?.value || "0")));
    if (el("simMasteryVal")) el("simMasteryVal").textContent = `${Math.round(masteryPct)}%`;

    const costMultMax = parseFloat(el("mst_cost_mult")?.value || "0.75");
    const statMultMax = parseFloat(el("mst_stat_mult")?.value || "1.0");
    const costFactor = Math.max(0.05, 1.0 - (1.0 - costMultMax) * (masteryPct / 100.0));
    const statFactor = Math.max(0.1, 1.0 + (statMultMax - 1.0) * (masteryPct / 100.0));

    // Update final multiplied attribute values (the 6 base in-game attributes * mastery statFactor; SPD = skpMultiplier)
    if (el("finalStrVal")) el("finalStrVal").textContent = (attrs.str * mults.forca_str * statFactor).toFixed(1);
    if (el("finalSpdVal")) el("finalSpdVal").textContent = (attrs.spd * mults.golpe_skp * statFactor).toFixed(1);
    if (el("finalDefVal")) el("finalDefVal").textContent = (attrs.def * mults.defesa_def * statFactor).toFixed(1);
    if (el("finalVitVal")) el("finalVitVal").textContent = (attrs.vit * mults.vitalidade_vit * statFactor).toFixed(1);
    if (el("finalPwrVal")) el("finalPwrVal").textContent = (attrs.pwr * mults.poder_ki_pwr * statFactor).toFixed(1);
    if (el("finalEneVal")) el("finalEneVal").textContent = (attrs.ene * mults.energia_ene * statFactor).toFixed(1);

    // Compute real max HP, KI, STM using StatsData formula:
    const scaling = raceStats.statScaling || {};
    const vitScaling = parseFloat(scaling.VIT_scaling || "1.0");
    const eneScaling = parseFloat(scaling.ENE_scaling || "1.0");
    const defScaling = parseFloat(scaling.DEF_scaling || scaling.STM_scaling || "1.0");

    const maxHp = Math.max(100, Math.floor(100.0 + attrs.vit * vitScaling * mults.vitalidade_vit * statFactor * 30.0));
    const maxKi = Math.max(100, Math.floor(100.0 + attrs.ene * eneScaling * mults.energia_ene * statFactor * 50.0));
    const maxStm = Math.max(100, Math.floor(100.0 + (attrs.def * 0.5 + attrs.vit * 0.5) * defScaling * mults.defesa_def * mults.estamina_stm * statFactor * 20.0));

    state.simMaxHp = maxHp;
    state.simMaxKi = maxKi;
    state.simMaxStm = maxStm;

    if (!state.drainSimRunning) {
      state.simCurrentHp = maxHp;
      state.simCurrentKi = maxKi;
      state.simCurrentStm = maxStm;
    }

    updateBarsDOM();

    // Exact 20 TPS Drains, Stack Penalty & Negative Drain Regeneration
    const drKi = parseFloat(el("dr_ki")?.value || "0.0");
    const drStm = parseFloat(el("dr_stm")?.value || "0.0");
    const drHp = parseFloat(el("dr_hp")?.value || "0.0");
    const isStackable = Boolean(el("chkStackable")?.checked);
    const stackSimOn = Boolean(el("chkSimStackActive")?.checked);
    const stackMult = isStackable && stackSimOn ? Math.max(0.1, parseFloat(el("dr_stack_mult")?.value || "2.0")) : 1.0;

    const effKiSec = drKi * costFactor * stackMult;
    const effStmSec = drStm * costFactor * stackMult;
    const effHpSec = drHp * costFactor * stackMult;

    state.effDrainKiSec = effKiSec;
    state.effDrainStmSec = effStmSec;
    state.effDrainHpSec = effHpSec;
    state.kiTick = effKiSec / 20.0;
    state.stmTick = effStmSec / 20.0;
    state.hpTick = effHpSec / 20.0;

    const kiPart = effKiSec < 0
      ? `REGENERA +${Math.abs(effKiSec).toFixed(1)} Ki/s (+${Math.abs(state.kiTick).toFixed(2)}/tick)`
      : `-${effKiSec.toFixed(1)} Ki/s (-${state.kiTick.toFixed(2)}/tick)`;
    const stmPart = effStmSec < 0
      ? `REGENERA +${Math.abs(effStmSec).toFixed(1)} STM/s`
      : `-${effStmSec.toFixed(1)} STM/s`;

    const drainEl = el("drainRateInfo");
    if (drainEl) {
      drainEl.textContent = `${kiPart} · ${stmPart}`;
      drainEl.style.color = (effKiSec < 0 || effStmSec < 0 || effHpSec < 0) ? "#10B981" : "";
    }

    let autonomySec = Infinity;
    if (effKiSec > 0) autonomySec = Math.min(autonomySec, maxKi / effKiSec);
    if (effStmSec > 0) autonomySec = Math.min(autonomySec, maxStm / effStmSec);
    if (effHpSec > 0) autonomySec = Math.min(autonomySec, maxHp / effHpSec);

    const autoBadge = el("autonomyBadge");
    if (autoBadge) {
      if (autonomySec === Infinity) {
        const isRegen = effKiSec < 0 || effStmSec < 0 || effHpSec < 0;
        autoBadge.textContent = isRegen ? "Autonomia: Infinita (Regen)" : "Autonomia: Infinita";
      } else {
        const mins = Math.floor(autonomySec / 60);
        const secs = Math.floor(autonomySec % 60);
        autoBadge.textContent = `Autonomia: ${mins}m ${secs}s`;
      }
    }
  }
  window.recalculateStatsAndBars = recalculateStatsAndBars;

  function updateBarsDOM() {
    const hpPct = Math.max(0, Math.min(100, (state.simCurrentHp / state.simMaxHp) * 100));
    const kiPct = Math.max(0, Math.min(100, (state.simCurrentKi / state.simMaxKi) * 100));
    const stmPct = Math.max(0, Math.min(100, (state.simCurrentStm / state.simMaxStm) * 100));

    el("barHpFill").style.width = `${hpPct}%`;
    el("barKiFill").style.width = `${kiPct}%`;
    el("barStmFill").style.width = `${stmPct}%`;

    el("barHpVal").textContent = `${Math.round(state.simCurrentHp).toLocaleString("pt-BR")} / ${state.simMaxHp.toLocaleString("pt-BR")}`;
    el("barKiVal").textContent = `${Math.round(state.simCurrentKi).toLocaleString("pt-BR")} / ${state.simMaxKi.toLocaleString("pt-BR")}`;
    el("barStmVal").textContent = `${Math.round(state.simCurrentStm).toLocaleString("pt-BR")} / ${state.simMaxStm.toLocaleString("pt-BR")}`;
  }

  function toggleDrainSimulation() {
    const btn = el("btnDrainSimPlay");
    if (state.drainSimRunning) {
      // Pause
      clearInterval(state.drainSimTimer);
      state.drainSimRunning = false;
      btn.textContent = state.language === "en" ? "Start" : "Iniciar";
      btn.classList.remove("active");
    } else {
      // Start (20 TPS = 50ms tick simulation)
      recalculateStatsAndBars();
      state.drainSimRunning = true;
      btn.textContent = state.language === "en" ? "Pause" : "Pausar";
      btn.classList.add("active");

      state.drainSimTimer = setInterval(() => {
        const kiTick = state.kiTick ?? (parseFloat(el("dr_ki")?.value || "0.0") / 20.0);
        const stmTick = state.stmTick ?? (parseFloat(el("dr_stm")?.value || "0.0") / 20.0);
        const hpTick = state.hpTick ?? (parseFloat(el("dr_hp")?.value || "0.0") / 20.0);

        state.simCurrentKi = Math.max(0, Math.min(state.simMaxKi, state.simCurrentKi - kiTick));
        state.simCurrentStm = Math.max(0, Math.min(state.simMaxStm, state.simCurrentStm - stmTick));
        state.simCurrentHp = Math.max(0, Math.min(state.simMaxHp, state.simCurrentHp - hpTick));

        updateBarsDOM();

        if (kiTick > 0 && stmTick > 0 && state.simCurrentKi <= 0 && state.simCurrentStm <= 0) {
          toggleDrainSimulation(); // auto-pause when exhausted
        }
      }, 50);
    }
  }

  function resetDrainSimulation() {
    if (state.drainSimRunning) {
      toggleDrainSimulation();
    }
    state.simCurrentHp = state.simMaxHp;
    state.simCurrentKi = state.simMaxKi;
    state.simCurrentStm = state.simMaxStm;
    updateBarsDOM();
  }

  // ==================== ACCORDION TREE & FORM SELECTION ====================

  function renderRaceDropdown() {
    const sel = el("raceSelectDropdown");
    if (!sel || !state.catalog) return;

    const currentVal = sel.value || state.selectedRace;
    sel.innerHTML = "";

    const optAll = document.createElement("option");
    optAll.value = "all";
    optAll.textContent = "Todas as Raças";
    sel.appendChild(optAll);

    // 100% dynamic from catalog.racas
    const races = Object.values(state.catalog.racas || {}).sort((a, b) =>
      String(a.nome_exibicao).localeCompare(String(b.nome_exibicao))
    );

    races.forEach((r) => {
      const opt = document.createElement("option");
      opt.value = r.id_raca;
      opt.textContent = `${r.nome_exibicao} (${r.total_formas || 0})`;
      sel.appendChild(opt);
    });

    const optUniv = document.createElement("option");
    optUniv.value = "universal";
    optUniv.textContent = "Formas Universais & Stack";
    sel.appendChild(optUniv);

    if (Array.from(sel.options).some((o) => o.value === currentVal)) {
      sel.value = currentVal;
    } else {
      sel.value = "all";
      state.selectedRace = "all";
    }

    if (!sel.dataset.boundChange) {
      sel.dataset.boundChange = "true";
      sel.addEventListener("change", () => {
        state.selectedRace = sel.value;
        renderTreeAccordion();
        autoSelectFirstFormOfRace(sel.value);
      });
    }
  }

  function autoSelectFirstFormOfRace(raceKey) {
    if (!state.catalog) return;
    let targetRace = raceKey;
    let targetTree = null;
    let targetFormId = null;

    if (targetRace === "all") {
      for (const [rKey, rObj] of Object.entries(state.catalog.racas || {})) {
        for (const [tKey, tObj] of Object.entries(rObj.arvores_de_transformacao || {})) {
          if (tObj.formas && tObj.formas.length > 0) {
            targetRace = rKey;
            targetTree = tKey;
            targetFormId = tObj.formas[0].id;
            break;
          }
        }
        if (targetFormId) break;
      }
    } else if (targetRace === "universal") {
      for (const [tKey, tObj] of Object.entries(state.catalog.formas_universais_e_stack || {})) {
        if (tObj.formas && tObj.formas.length > 0) {
          targetTree = tKey;
          targetFormId = tObj.formas[0].id;
          break;
        }
      }
    } else {
      const rObj = state.catalog.racas?.[targetRace];
      if (rObj) {
        for (const [tKey, tObj] of Object.entries(rObj.arvores_de_transformacao || {})) {
          if (tObj.formas && tObj.formas.length > 0) {
            targetTree = tKey;
            targetFormId = tObj.formas[0].id;
            break;
          }
        }
      }
    }

    if (targetTree && targetFormId) {
      selectForm(targetRace, targetTree, targetFormId);
    }
  }

    async function moveGroupDirection(raceKey, treeKey, offset) {
    if (!state.catalog || !state.catalog.racas?.[raceKey]) return;
    const trees = state.catalog.racas[raceKey].arvores_de_transformacao || {};
    const groupKeys = Object.keys(trees);
    const idx = groupKeys.indexOf(treeKey);
    if (idx === -1) return;
    const targetIdx = idx + offset;
    if (targetIdx < 0 || targetIdx >= groupKeys.length) return;

    // Swap keys
    const temp = groupKeys[idx];
    groupKeys[idx] = groupKeys[targetIdx];
    groupKeys[targetIdx] = temp;

    try {
      const res = await apiPost("/api/group/reorder", {
        race_id: raceKey,
        new_group_order: groupKeys,
      });
      applyServerState(res);
      renderTreeAccordion();
      showToast(`Posição de '${treeKey}' alterada!`);
    } catch (err) {
      showToast(`Erro ao mover grupo: ${err.message}`, true);
    }
  }

function renderTreeAccordion() {
    const container = el("treeAccordionList") || el("treeGroupsContainer");
    if (!container || !state.catalog) return;

    container.innerHTML = "";
    const filterText = (el("treeSearchInput")?.value || "").trim().toLowerCase();

    const selectedRaceKey = el("raceSelectDropdown")?.value || "all";

    const groupsToRender = [];

    if (selectedRaceKey === "all" || selectedRaceKey !== "universal") {
      Object.entries(state.catalog.racas || {}).forEach(([rKey, rObj]) => {
        if (selectedRaceKey !== "all" && selectedRaceKey !== rKey) return;
        Object.entries(rObj.arvores_de_transformacao || {}).forEach(([tKey, tObj]) => {
          groupsToRender.push({
            type: "race",
            raceKey: rKey,
            raceName: rObj.nome_exibicao,
            treeKey: tKey,
            treeObj: tObj,
          });
        });
      });
    }

    if (selectedRaceKey === "all" || selectedRaceKey === "universal") {
      Object.entries(state.catalog.formas_universais_e_stack || {}).forEach(([gKey, gObj]) => {
        groupsToRender.push({
          type: "universal",
          raceKey: "universal",
          raceName: "Universal",
          treeKey: gKey,
          treeObj: gObj,
        });
      });
    }

    if (groupsToRender.length === 0) {
      container.innerHTML = `<div style="text-align:center; padding:20px; color:var(--text-muted); font-size:12px;">Nenhuma transformação encontrada neste filtro.</div>`;
      return;
    }

    groupsToRender.forEach((grp) => {
      const forms = grp.treeObj.formas || [];
      const matchingForms = forms.filter((f) => {
        if (!filterText) return true;
        const hay = `${f.id} ${f.nome} ${grp.treeKey} ${grp.raceName}`.toLowerCase();
        return hay.includes(filterText);
      });

      if (filterText && matchingForms.length === 0) return;

      const groupCard = document.createElement("div");
      groupCard.className = "tree-group";

      const header = document.createElement("div");
      header.className = "tree-group-header";
      header.innerHTML = `
        <div class="tree-group-title">
          <span class="tree-group-arrow">v</span>
          <span class="tree-group-name">${escapeHtml(grp.treeObj.arquivo || `${grp.treeKey}.json`)}</span>
          <span class="badge" style="background:#1E293B; font-size:9.5px;">${forms.length}</span>
        </div>
        <div class="tree-group-actions" style="display:flex; align-items:center; gap:4px;">
          <span class="text-xs text-muted" style="margin-right:2px;">${escapeHtml(grp.raceName)}</span>
          ${grp.type === "race" ? `
            <button type="button" class="btn-icon-xs btn-group-up" title="Mover Form Line para cima">^</button>
            <button type="button" class="btn-icon-xs btn-group-down" title="Mover Form Line para baixo">v</button>
          ` : ""}
        </div>
      `;

      const btnUp = header.querySelector(".btn-group-up");
      const btnDown = header.querySelector(".btn-group-down");
      if (btnUp) {
        btnUp.addEventListener("click", async (e) => {
          e.stopPropagation();
          await moveGroupDirection(grp.raceKey, grp.treeKey, -1);
        });
      }
      if (btnDown) {
        btnDown.addEventListener("click", async (e) => {
          e.stopPropagation();
          await moveGroupDirection(grp.raceKey, grp.treeKey, 1);
        });
      }

      header.addEventListener("click", () => {
        groupCard.classList.toggle("collapsed");
      });

      // Group header drop zone (moves dropped form into this group)
      header.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        groupCard.classList.add("drag-over-group");
      });
      header.addEventListener("dragleave", () => {
        groupCard.classList.remove("drag-over-group");
      });
      header.addEventListener("drop", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        groupCard.classList.remove("drag-over-group");
        let rawData = e.dataTransfer.getData("text/plain");
        if (!rawData) return;
        try {
          const data = JSON.parse(rawData);
          if (!data.formId) return;
          if (data.race === grp.raceKey && data.tree === grp.treeKey) return;
          const res = await apiPost("/api/form/move", {
            source_race: data.race,
            source_tree: data.tree,
            form_id: data.formId,
            target_race: grp.raceKey,
            target_tree: grp.treeKey,
          });
          applyServerState(res);
          selectForm(grp.raceKey, grp.treeKey, data.formId);
          showToast(`Forma movida para ${grp.raceName} / ${grp.treeKey}!`);
        } catch (err) {
          showToast(`Erro ao mover: ${err.message}`, true);
        }
      });

      const stageList = document.createElement("div");
      stageList.className = "tree-stage-list";

      matchingForms.forEach((f, idx) => {
        const itemKey = `${grp.raceKey}::${grp.treeKey}::${f.id}`;
        const isSelected = state.selectedFormKey === itemKey;

        const stageRow = document.createElement("div");
        stageRow.className = "tree-stage-item" + (isSelected ? " selected" : "");
        stageRow.dataset.formKey = itemKey;
        stageRow.draggable = true;

        const tier = parseInt(f.categoria_poder || f.tier || computeClientPowerTier(f.multiplicadores_detalhados || {}), 10) || 1;
        const tierClass = `tier-${Math.min(10, Math.max(1, tier))}`;

        stageRow.innerHTML = `
          <div class="stage-item-left">
            <span class="stage-item-drag" title="Arraste para reorganizar">::</span>
            <span class="badge badge-tp" style="font-size:9px; padding:1px 4px;">#${f.nivel_habilidade || idx + 1}</span>
            <span class="stage-item-name">${escapeHtml(f.nome || f.id)}</span>
          </div>
          <span class="tier-badge ${tierClass}">T${tier}</span>
        `;

        stageRow.addEventListener("click", (e) => {
          e.stopPropagation();
          selectForm(grp.raceKey, grp.treeKey, f.id);
        });

        // Stage Drag & Drop events
        stageRow.addEventListener("dragstart", (e) => {
          e.dataTransfer.setData("text/plain", JSON.stringify({
            race: grp.raceKey,
            tree: grp.treeKey,
            formId: f.id,
            index: idx,
          }));
          e.dataTransfer.effectAllowed = "move";
          stageRow.classList.add("dragging");
        });

        stageRow.addEventListener("dragend", () => {
          stageRow.classList.remove("dragging");
          document.querySelectorAll(".tree-stage-item").forEach((el) => el.classList.remove("drag-over"));
        });

        stageRow.addEventListener("dragover", (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          stageRow.classList.add("drag-over");
        });

        stageRow.addEventListener("dragleave", () => {
          stageRow.classList.remove("drag-over");
        });

        stageRow.addEventListener("drop", async (e) => {
          e.preventDefault();
          e.stopPropagation();
          stageRow.classList.remove("drag-over");
          let rawData = e.dataTransfer.getData("text/plain");
          if (!rawData) return;
          try {
            const data = JSON.parse(rawData);
            if (!data.formId) return;

            // Reorder within same group
            if (data.race === grp.raceKey && data.tree === grp.treeKey) {
              if (data.formId === f.id) return;
              const formsList = grp.treeObj.formas || [];
              const order = formsList.map((x) => x.id);
              const fromIdx = order.indexOf(data.formId);
              const toIdx = order.indexOf(f.id);
              if (fromIdx !== -1 && toIdx !== -1) {
                order.splice(fromIdx, 1);
                order.splice(toIdx, 0, data.formId);
                const res = await apiPost("/api/form/reorder", {
                  race: grp.raceKey,
                  tree: grp.treeKey,
                  new_order: order,
                  update_skill_levels: true,
                  chain_previous_forms: false,
                });
                applyServerState(res);
                selectForm(grp.raceKey, grp.treeKey, data.formId);
                showToast("Estágio reordenado!");
              }
            } else {
              // Move across groups
              const res = await apiPost("/api/form/move", {
                source_race: data.race,
                source_tree: data.tree,
                form_id: data.formId,
                target_race: grp.raceKey,
                target_tree: grp.treeKey,
              });
              applyServerState(res);
              selectForm(grp.raceKey, grp.treeKey, data.formId);
              showToast(`Forma movida para ${grp.raceName} / ${grp.treeKey}!`);
            }
          } catch (err) {
            showToast(`Erro ao reposicionar: ${err.message}`, true);
          }
        });

        stageList.appendChild(stageRow);
      });

      groupCard.appendChild(header);
      groupCard.appendChild(stageList);
      container.appendChild(groupCard);
    });
  }

  function _findCatalogForm(catalog, raceKey, treeKey, formId) {
    if (!catalog) return null;
    if (raceKey === "universal") {
      const grp = catalog.formas_universais_e_stack?.[treeKey];
      return (grp?.formas || []).find((f) => f.id === formId) || null;
    }
    const r = catalog.racas?.[raceKey];
    const t = r?.arvores_de_transformacao?.[treeKey];
    return (t?.formas || []).find((f) => f.id === formId) || null;
  }

  function selectForm(raceKey, treeKey, formId) {
    if (pendingFormUpdate) {
      flushPendingFormUpdate();
    }
    if (!state.catalog) return;

    let targetForm = null;
    let targetTreeObj = null;

    if (raceKey === "universal") {
      const grp = state.catalog.formas_universais_e_stack?.[treeKey];
      if (grp) {
        targetTreeObj = grp;
        targetForm = (grp.formas || []).find((f) => f.id === formId);
      }
    } else {
      const r = state.catalog.racas?.[raceKey];
      if (r) {
        const t = r.arvores_de_transformacao?.[treeKey];
        if (t) {
          targetTreeObj = t;
          targetForm = (t.formas || []).find((f) => f.id === formId);
        }
      }
    }

    if (!targetForm) return;

    state.selectedRace = raceKey;
    state.selectedTree = treeKey;
    state.selectedFormKey = `${raceKey}::${treeKey}::${formId}`;
    state.activeForm = targetForm;
    if (state.dirtyFields) state.dirtyFields.clear();

    // Highlight row in accordion
    document.querySelectorAll(".tree-stage-item").forEach((el) => {
      el.classList.remove("selected");
    });
    renderTreeAccordion();

    // Populate Right Inspector
    populateInspector(targetForm, raceKey, treeKey, targetTreeObj);

    // Update 3D Preview
    updateThreeColorsAndTexture();

    // Recalculate Stats & Bars
    recalculateStatsAndBars();
  }

  function populateInspector(form, raceKey, treeKey, treeObj) {
    el("inspectorEmpty").style.display = "none";
    el("inspectorContent").style.display = "flex";

    el("inspTitle").textContent = form.nome || form.id;
    el("inspSub").textContent = `${raceKey} · ${treeKey} · ${form.id}`;

    const multsForTier = form.multiplicadores_detalhados || {};
    const tier = parseInt(form.categoria_poder || form.tier || computeClientPowerTier(multsForTier), 10) || 1;
    const sum6ForTier = form.poder_base_original ?? computeMainAttributesSum(multsForTier);
    updateTierBadgesDOM(tier, sum6ForTier);

    el("inspAddonBadge").textContent = form.addon_origem || "Core";

    // Populate stage quick select
    const stageSel = el("stageQuickSelect");
    stageSel.innerHTML = "";
    (treeObj.formas || []).forEach((sf) => {
      const opt = document.createElement("option");
      opt.value = sf.id;
      opt.textContent = `Nível ${sf.nivel_habilidade || 1}: ${sf.nome || sf.id}`;
      if (sf.id === form.id) opt.selected = true;
      stageSel.appendChild(opt);
    });

    // Populate Move Form Dropdowns
    const moveRaceSel = el("inspMoveRaceSelect");
    const moveTreeSel = el("inspMoveTreeSelect");
    if (moveRaceSel && moveTreeSel && state.catalog) {
      moveRaceSel.innerHTML = "";
      Object.entries(state.catalog.racas || {}).forEach(([rId, rObj]) => {
        const opt = document.createElement("option");
        opt.value = rId;
        opt.textContent = rObj.nome_exibicao || rId;
        if (rId === raceKey) opt.selected = true;
        moveRaceSel.appendChild(opt);
      });

      function updateMoveTrees(selectedRId) {
        moveTreeSel.innerHTML = "";
        const rData = state.catalog.racas?.[selectedRId];
        if (rData) {
          Object.entries(rData.arvores_de_transformacao || {}).forEach(([tId, tData]) => {
            const opt = document.createElement("option");
            opt.value = tId;
            opt.textContent = tData.arquivo || `${tId}.json`;
            if (selectedRId === raceKey && tId === treeKey) opt.selected = true;
            moveTreeSel.appendChild(opt);
          });
        }
      }

      moveRaceSel.onchange = () => updateMoveTrees(moveRaceSel.value);
      updateMoveTrees(raceKey);
    }

    // Tab 1: Stats & Drains
    el("inpTp").value = form.custo_tp_numerico ?? 0;
    el("inpSkillLvl").value = form.nivel_habilidade ?? 1;
    el("chkBuyMaster").checked = Boolean(form.comprar_no_mestre);

    // Master dropdown
    const mSel = el("inpMasterSelect");
    mSel.innerHTML = `<option value="">— Nenhum mestre vinculado —</option>`;
    (state.catalog.opcoes_mestres || []).forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = m.nome;
      if (form.mestre && form.mestre.toLowerCase() === m.id.toLowerCase()) {
        opt.selected = true;
      }
      mSel.appendChild(opt);
    });

    const mults = form.multiplicadores_detalhados || {};
    el("mult_str").value = mults.forca_str ?? 1.0;
    el("mult_pwr").value = mults.poder_ki_pwr ?? 1.0;
    el("mult_def").value = mults.defesa_def ?? 1.0;
    el("mult_spd").value = mults.golpe_skp ?? 1.0;
    el("mult_skp").value = mults.velocidade_spd ?? 1.0;
    el("mult_atk_spd").value = mults.velocidade_ataque ?? 1.0;
    el("mult_stm").value = mults.estamina_stm ?? 1.0;
    el("mult_vit").value = mults.vitalidade_vit ?? 1.0;
    el("mult_ene").value = mults.energia_ene ?? 1.0;

    const drenos = form.drenos || {};
    el("dr_ki").value = drenos.energia_ki ?? 0.0;
    el("dr_stm").value = drenos.estamina ?? 0.0;
    el("dr_hp").value = drenos.vida ?? 0.0;
    el("dr_stm_hit").value = drenos.mult_estamina_golpe ?? 1.0;
    el("dr_stack_mult").value = drenos.mult_dreno_stack ?? 2.0;
    el("chkStackable").checked = Boolean(drenos.acumulavel);

    const mst = form.maestria || {};
    el("mst_max").value = mst.maestria_maxima ?? 100;
    el("mst_instant").value = mst.maestria_transf_instantanea ?? 40;
    el("mst_hit_dealt").value = mst.ganho_golpe_dado ?? 0.025;
    el("mst_hit_rcv").value = mst.ganho_dano_recebido ?? 0.025;
    el("mst_passive").value = mst.ganho_passivo_5s ?? 0.01;
    el("mst_cost_mult").value = mst.mult_custo_maestria_max ?? 0.75;
    el("mst_stat_mult").value = mst.mult_status_maestria_max ?? 1.0;

    // Tab 2: Visual & FX Studio
    const vis = form.visual || {};
    const raceDefs = getMergedRaceDefaults(raceKey);
    if (el("visAuraStyle")) el("visAuraStyle").value = vis.estilo_aura || "dragonminez";
    el("visHairType").value = normalizeHairTypeSelectValue(vis.tipo_cabelo, form.id, raceKey);
    const rawModelVal = String(vis.tipo_modelo || "").trim();
    const lowModelVal = rawModelVal.toLowerCase();
    const rawCustomModel = String(vis.modelo_custom || "").trim();
    const lowCustomModel = rawCustomModel.toLowerCase();
    const selModelEl = el("visModelType");
    if (selModelEl) {
      let inferredType = (!lowModelVal || lowModelVal === "base" || lowModelVal === "normal") ? "player" : lowModelVal;
      if (inferredType === "player") {
        if (lowCustomModel === "buffed" || lowCustomModel === "buff") inferredType = "buff";
        else if (lowCustomModel === "slim") inferredType = "slim";
        else if (lowCustomModel === "oozaru" || lowCustomModel.includes("giant")) inferredType = "giant";
      }
      selModelEl.value = inferredType;
      selModelEl.dataset.rawDefault = rawModelVal;
      selModelEl.dataset.userEdited = "0";
    }
    if (el("visCustomModel")) el("visCustomModel").value = rawCustomModel;
    if (el("visModModelSelect")) el("visModModelSelect").value = vis.mod_model_override || "";
    el("visModelScale").value = vis.escala ?? 1.0;
    el("visEmissiveToggle").checked = Boolean(vis.brilho_emissivo);
    populateSkinVariantSelect(raceKey, vis.skin_variant || "");

    const auraHex = vis.cor_aura || raceDefs.auraColor || "#FFE600";
    el("visAuraHex").value = auraHex;
    el("visAuraColorPicker").value = auraHex.startsWith("#") && auraHex.length === 7 ? auraHex : "#FFE600";

    const fIdLow = String(form.id || "").toLowerCase();
    const defaultHairColor = (fIdLow.includes("ssj") || fIdLow.includes("supersaiyan")) ? "#FFE600" : (raceDefs.hairColor || "#0E1016");
    const hairHex = vis.cor_cabelo || defaultHairColor;
    el("visHairHex").value = hairHex;
    el("visHairHex").dataset.userEdited = vis.cor_cabelo ? "1" : "0";
    el("visHairColorPicker").value = hairHex.startsWith("#") && hairHex.length === 7 ? hairHex : defaultHairColor;

    const secHairHex = vis.cor_cabelo_secundaria || "";
    el("visSecondaryHairHex").value = secHairHex;
    el("visSecondaryHairColorPicker").value = secHairHex.startsWith("#") && secHairHex.length === 7 ? secHairHex : "#FFF275";

    const skinHex = vis.cor_pele || raceDefs.body1 || "#FFDBAC";
    el("visSkinHex").value = skinHex;
    el("visSkinHex").dataset.userEdited = vis.cor_pele ? "1" : "0";
    el("visSkinColorPicker").value = skinHex.startsWith("#") && skinHex.length === 7 ? skinHex : "#FFDBAC";

    const eye1Hex = vis.cor_olho_1 || raceDefs.eye1 || "#00FFCC";
    el("visEye1Hex").value = eye1Hex;
    el("visEye1Hex").dataset.userEdited = vis.cor_olho_1 ? "1" : "0";
    el("visEye1ColorPicker").value = eye1Hex.startsWith("#") && eye1Hex.length === 7 ? eye1Hex : "#00FFCC";

    const eye2Hex = vis.cor_olho_2 || raceDefs.eye2 || eye1Hex || "#00FFCC";
    el("visEye2Hex").value = eye2Hex;
    el("visEye2Hex").dataset.userEdited = vis.cor_olho_2 ? "1" : "0";
    el("visEye2ColorPicker").value = eye2Hex.startsWith("#") && eye2Hex.length === 7 ? eye2Hex : "#00FFCC";

    const raios = vis.raios || {};
    el("visLightningToggle").checked = Boolean(raios.ativado);
    el("visLightningHex").value = raios.cor || "#38BDF8";
    el("visLightningColorPicker").value = (raios.cor && raios.cor.startsWith("#") && raios.cor.length === 7) ? raios.cor : "#38BDF8";

    const manto = vis.manto || {};
    el("visCloakToggle").checked = Boolean(manto.ativado);
    el("visCloakHex").value = manto.cor || auraHex;
    el("visCloakColorPicker").value = (manto.cor && manto.cor.startsWith("#") && manto.cor.length === 7) ? manto.cor : "#A78BFA";
    el("visCloakOpacity").value = manto.opacidade ?? 0.45;

    // Tab 3: Sagas & Requisitos
    const reqs = form.requisitos || {};
    el("req_dmz_lvl").value = reqs.nivel_dmz_minimo ?? 1;
    el("req_lvl_req").value = reqs.nivel_requisito ?? 0;

    // Saga select
    const sagaSel = el("req_saga_select");
    sagaSel.innerHTML = `<option value="">— Nenhuma saga exigida —</option>`;
    (state.catalog.opcoes_sagas || []).forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = `${s.categoria}: ${s.nome}`;
      if (reqs.saga && reqs.saga.toLowerCase() === s.id.toLowerCase()) {
        opt.selected = true;
      }
      sagaSel.appendChild(opt);
    });
    el("req_saga").value = reqs.saga || "";

    // Prior form select
    const prevSel = el("req_prev_form_select");
    prevSel.innerHTML = `<option value="">— Nenhuma forma prévia exigida —</option>`;
    (treeObj.formas || []).forEach((pf) => {
      if (pf.id !== form.id) {
        const opt = document.createElement("option");
        opt.value = pf.id;
        opt.textContent = pf.nome || pf.id;
        if (reqs.forma_previa === pf.id) opt.selected = true;
        prevSel.appendChild(opt);
      }
    });
    el("req_prev_form").value = reqs.forma_previa || "";

    // Incompatible tags
    renderIncompatibleTags(reqs.incompativel_com || []);
  }

  function renderIncompatibleTags(incompList) {
    const container = el("incompatibleTagsContainer");
    container.innerHTML = "";
    incompList.forEach((id) => {
      const tag = document.createElement("span");
      tag.className = "badge";
      tag.style.background = "rgba(244,63,94,0.2)";
      tag.style.border = "1px solid rgba(244,63,94,0.4)";
      tag.style.color = "#FDA4AF";
      tag.style.display = "inline-flex";
      tag.style.alignItems = "center";
      tag.style.gap = "4px";
      tag.innerHTML = `<span>${escapeHtml(id)}</span><button type="button" style="background:transparent; border:none; color:#FDA4AF; cursor:pointer; font-size:10px;">x</button>`;

      tag.querySelector("button").addEventListener("click", () => {
        const nextList = incompList.filter((x) => x !== id);
        saveFieldChange("requisitos", "incompativel_com", nextList);
        renderIncompatibleTags(nextList);
      });
      container.appendChild(tag);
    });
  }

  // ==================== TWO-WAY DATA BINDING ====================

  function bindInputEvents() {
    // Stage Quick Nav Dropdown
    el("stageQuickSelect")?.addEventListener("change", (e) => {
      selectForm(state.selectedRace, state.selectedTree, e.target.value);
    });

    // Tabs Switcher
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));

        btn.classList.add("active");
        const tab = btn.dataset.tab;
        state.activeTab = tab;
        if (tab === "stats") el("tabPanelStats")?.classList.add("active");
        if (tab === "visual") el("tabPanelVisual")?.classList.add("active");
        if (tab === "reqs") el("tabPanelReqs")?.classList.add("active");
      });
    });

    // Inputs change listeners for Tab 1 (Stats & Drains)
    const statsInputs = [
      "inpTp", "inpSkillLvl", "chkBuyMaster", "inpMasterSelect",
      "mult_str", "mult_pwr", "mult_def", "mult_skp", "mult_spd", "mult_atk_spd",
      "mult_stm", "mult_vit", "mult_ene", "dr_ki", "dr_stm", "dr_hp", "dr_stm_hit",
      "dr_stack_mult", "chkStackable", "mst_max", "mst_instant", "mst_hit_dealt",
      "mst_hit_rcv", "mst_passive", "mst_cost_mult", "mst_stat_mult",
    ];

    statsInputs.forEach((id) => {
      const inputEl = el(id);
      if (!inputEl) return;
      inputEl.addEventListener("input", () => {
        markDirtyByInputId(id);
        syncActiveFormFromDOM();
        recalculateStatsAndBars();
      });
      inputEl.addEventListener("change", () => {
        markDirtyByInputId(id);
        syncActiveFormFromDOM();
        persistFormUpdateToServer();
      });
    });

    // Base attributes & Mastery/Stack simulator inputs (Column 2)
    ["attrStr", "attrDef", "attrSpd", "attrVit", "attrPwr", "attrEne", "simMasterySlider", "chkSimStackActive"].forEach((id) => {
      el(id)?.addEventListener("input", recalculateStatsAndBars);
      el(id)?.addEventListener("change", recalculateStatsAndBars);
    });

    // Color Pickers <-> Hex Inputs 2-Way Sync
    const colorPairs = [
      ["visAuraColorPicker", "visAuraHex"],
      ["visHairColorPicker", "visHairHex"],
      ["visSecondaryHairColorPicker", "visSecondaryHairHex"],
      ["visSkinColorPicker", "visSkinHex"],
      ["visEye1ColorPicker", "visEye1Hex"],
      ["visEye2ColorPicker", "visEye2Hex"],
      ["visLightningColorPicker", "visLightningHex"],
      ["visCloakColorPicker", "visCloakHex"],
    ];

    colorPairs.forEach(([pickerId, hexId]) => {
      const picker = el(pickerId);
      const hexInput = el(hexId);
      if (!picker || !hexInput) return;

      picker.addEventListener("input", () => {
        hexInput.value = picker.value.toUpperCase();
        hexInput.dataset.userEdited = "1";
        markDirtyByInputId(hexId);
        syncActiveFormFromDOM();
        updateThreeColorsAndTexture();
      });

      picker.addEventListener("change", () => {
        markDirtyByInputId(pickerId);
        persistFormUpdateToServer();
      });

      hexInput.addEventListener("input", () => {
        let val = hexInput.value.trim();
        if (!val.startsWith("#") && /^[0-9A-Fa-f]{6}$/.test(val)) {
          val = "#" + val;
        }
        if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
          picker.value = val;
        }
        hexInput.dataset.userEdited = "1";
        markDirtyByInputId(hexId);
        syncActiveFormFromDOM();
        updateThreeColorsAndTexture();
      });

      hexInput.addEventListener("change", () => {
        markDirtyByInputId(hexId);
        persistFormUpdateToServer();
      });
    });

    // Keep #visModelType and #visCustomModel synchronized when user edits either
    const syncModelTypeWithCustomInput = (sourceId) => {
      const mSel = el("visModelType");
      const cInp = el("visCustomModel");
      if (!mSel || !cInp) return;
      if (sourceId === "visModelType") {
        const mVal = String(mSel.value || "player").toLowerCase();
        const curCustomLow = String(cInp.value || "").trim().toLowerCase();
        if (mVal === "buff") cInp.value = "buffed";
        else if (mVal === "slim") cInp.value = "slim";
        else if (mVal === "player" && ["buffed", "buff", "slim"].includes(curCustomLow)) cInp.value = "";
        mSel.dataset.userEdited = "1";
      } else if (sourceId === "visCustomModel") {
        const cLow = String(cInp.value || "").trim().toLowerCase();
        if (cLow === "buffed" || cLow === "buff") mSel.value = "buff";
        else if (cLow === "slim") mSel.value = "slim";
        else if (!cLow) mSel.value = "player";
        mSel.dataset.userEdited = "1";
      }
    };

    // Visual model selects & checkboxes
    ["visAuraStyle", "visHairType", "visModelType", "visCustomModel", "visSkinVariantSelect", "visModModelSelect", "visModelScale", "visEmissiveToggle", "visLightningToggle", "visCloakToggle", "visCloakOpacity"].forEach((id) => {
      const elem = el(id);
      if (!elem) return;
      elem.addEventListener("input", () => {
        syncModelTypeWithCustomInput(id);
        markDirtyByInputId(id);
        syncActiveFormFromDOM();
        updateThreeColorsAndTexture();
      });
      elem.addEventListener("change", () => {
        syncModelTypeWithCustomInput(id);
        markDirtyByInputId(id);
        syncActiveFormFromDOM();
        updateThreeColorsAndTexture();
        persistFormUpdateToServer();
      });
    });

    // 3-Mod Aura Preset Quick Buttons
    document.querySelectorAll(".btn-aura-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        const auraPreset = btn.dataset.auraStyle || btn.dataset.auraPreset || "dragonminez";
        if (el("visAuraStyle")) el("visAuraStyle").value = auraPreset;
        markDirtyByInputId("visAuraStyle");
        syncActiveFormFromDOM();
        updateThreeColorsAndTexture();
        persistFormUpdateToServer();
        showToast(`Estilo de aura '${auraPreset}' ativado!`);
      });
    });

    // Presets DB Buttons
    document.querySelectorAll(".btn-color-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyDragonBallPreset(btn.dataset.preset);
      });
    });

    // Sagas & Requisitos inputs
    el("req_saga_select")?.addEventListener("change", (e) => {
      el("req_saga").value = e.target.value;
      syncActiveFormFromDOM();
      persistFormUpdateToServer();
    });

    el("req_prev_form_select")?.addEventListener("change", (e) => {
      el("req_prev_form").value = e.target.value;
      syncActiveFormFromDOM();
      persistFormUpdateToServer();
    });

    // Drain simulator buttons
    el("btnDrainSimPlay")?.addEventListener("click", toggleDrainSimulation);
    el("btnDrainSimReset")?.addEventListener("click", resetDrainSimulation);

    // 3D Viewport Controls
    el("btnThreeRotate")?.addEventListener("click", () => {
      state.three.autoRotate = !state.three.autoRotate;
      el("btnThreeRotate").classList.toggle("active", state.three.autoRotate);
    });

    el("btnThreeFront")?.addEventListener("click", () => {
      state.three.camera.position.set(0, 19, 58);
      state.three.controls.target.set(0, 17, 0);
    });

    el("btnThreeBack")?.addEventListener("click", () => {
      state.three.camera.position.set(0, 19, -58);
      state.three.controls.target.set(0, 17, 0);
    });

    el("btnThreeZoomIn")?.addEventListener("click", () => {
      state.three.camera.position.multiplyScalar(0.85);
    });

    el("btnThreeZoomOut")?.addEventListener("click", () => {
      state.three.camera.position.multiplyScalar(1.15);
    });

    el("btnThreeReset")?.addEventListener("click", () => {
      state.three.camera.position.set(20, 21, 52);
      state.three.controls.target.set(0, 17, 0);
      state.three.characterGroup.rotation.set(0, 0, 0);
    });

    const toggleAura = () => {
      state.three.auraVisible = !state.three.auraVisible;
      const btns = [el("btnThreeAuraToggle"), el("toggle3dAuraBtn")].filter(Boolean);
      btns.forEach((b) => {
        b.classList.toggle("active", state.three.auraVisible);
        b.textContent = state.three.auraVisible ? "Aura: ON" : "Aura: OFF";
      });
      if (state.three.auraGroup) state.three.auraGroup.visible = state.three.auraVisible;
      updateThreeColorsAndTexture();
    };
    el("btnThreeAuraToggle")?.addEventListener("click", toggleAura);
    el("toggle3dAuraBtn")?.addEventListener("click", toggleAura);

    // Ki Cloak Checkbox Handlers
    const handleCloakChange = () => {
      updateThreeColorsAndTexture();
    };
    el("visCloakToggle")?.addEventListener("change", handleCloakChange);
    el("fxCloakEnabled")?.addEventListener("change", handleCloakChange);

    // Staging Dock Toggle
    const toggleStaging = () => {
      state.stagingOpen = !state.stagingOpen;
      el("stagingDockDrawer").style.display = state.stagingOpen ? "flex" : "none";
      el("stagingToggleIcon").textContent = state.stagingOpen ? "Fechar" : "Abrir";
    };
    el("btnToggleStagingDock")?.addEventListener("click", toggleStaging);
    el("dockHeaderToggle")?.addEventListener("click", toggleStaging);

    // Stage Cloning / Auto-Scaling / Deletion
    el("btnDuplicateStage")?.addEventListener("click", handleCloneStage);
    el("cloneStageBtn")?.addEventListener("click", handleCloneStage);
    el("btnAutoScaleStage")?.addEventListener("click", handleAutoScaleStage);
    el("scaleGroupBtn")?.addEventListener("click", () => {
      const m = el("batchModal") || el("scaleModal");
      if (m) m.style.display = "flex";
    });
    el("btnDeleteForm")?.addEventListener("click", handleDeleteForm);
    el("deleteFormHeadBtn")?.addEventListener("click", handleDeleteForm);
  }

  function applyDragonBallPreset(presetKey) {
    if (!presetKey) return;
    const presets = {
      ssj: { aura: "#FFE600", hair: "#FFE600", hairType: "ssj1", sparks: false, cloak: false },
      ssj2: { aura: "#FFE600", hair: "#FFE600", hairType: "ssj2", sparks: true, sparkColor: "#38BDF8", cloak: false },
      ssj3: { aura: "#FFE600", hair: "#FFE600", hairType: "ssj3", sparks: true, sparkColor: "#FFE600", cloak: false },
      ssj4: { aura: "#EF4444", hair: "#000000", hairType: "ssj4", sparks: false, cloak: true, cloakColor: "#DC2626" },
      god: { aura: "#F43F5E", hair: "#F43F5E", hairType: "base", sparks: false, cloak: true, cloakColor: "#FB7185" },
      blue: { aura: "#0EA5E9", hair: "#0EA5E9", hairType: "ssj1", sparks: false, cloak: true, cloakColor: "#38BDF8" },
      rose: { aura: "#EC4899", hair: "#F472B6", hairType: "ssj1", sparks: false, cloak: true, cloakColor: "#F472B6" },
      ui: { aura: "#E2E8F0", hair: "#F8FAFC", hairType: "base", sparks: false, cloak: true, cloakColor: "#E2E8F0" },
      ue: { aura: "#A855F7", hair: "#9333EA", hairType: "ssj2", sparks: true, sparkColor: "#C084FC", cloak: true, cloakColor: "#7E22CE" },
      beast: { aura: "#A855F7", hair: "#E2E8F0", hairType: "beast", sparks: true, sparkColor: "#C084FC", cloak: true, cloakColor: "#A855F7" },
      legendary: { aura: "#22C55E", hair: "#4ADE80", hairType: "ssj1", sparks: true, sparkColor: "#22C55E", cloak: true, cloakColor: "#16A34A" },
    };

    const p = presets[presetKey];
    if (!p) return;

    el("visAuraHex").value = p.aura;
    el("visAuraColorPicker").value = p.aura;
    el("visHairHex").value = p.hair;
    el("visHairColorPicker").value = p.hair;
    el("visHairType").value = p.hairType;
    el("visLightningToggle").checked = p.sparks;
    if (p.sparkColor) {
      el("visLightningHex").value = p.sparkColor;
      el("visLightningColorPicker").value = p.sparkColor;
    }
    el("visCloakToggle").checked = p.cloak;
    if (p.cloakColor) {
      el("visCloakHex").value = p.cloakColor;
      el("visCloakColorPicker").value = p.cloakColor;
    }

    if (el("visHairHex")) el("visHairHex").dataset.userEdited = "1";
    ["visAuraHex", "visHairHex", "visHairType", "visLightningToggle", "visLightningHex", "visCloakToggle", "visCloakHex"].forEach(markDirtyByInputId);
    syncActiveFormFromDOM();
    updateThreeColorsAndTexture();
    persistFormUpdateToServer();
    showToast(`Preset Dragon Ball '${presetKey.toUpperCase()}' aplicado!`);
  }

  function syncActiveFormFromDOM() {
    if (!state.activeForm) return;

    state.activeForm.custo_tp_numerico = parseInt(el("inpTp")?.value || "0", 10);
    state.activeForm.nivel_habilidade = parseInt(el("inpSkillLvl")?.value || "1", 10);
    state.activeForm.comprar_no_mestre = Boolean(el("chkBuyMaster")?.checked);
    state.activeForm.mestre = el("inpMasterSelect")?.value || "";

    state.activeForm.multiplicadores_detalhados = {
      forca_str: parseFloat(el("mult_str")?.value || "1.0"),
      poder_ki_pwr: parseFloat(el("mult_pwr")?.value || "1.0"),
      defesa_def: parseFloat(el("mult_def")?.value || "1.0"),
      golpe_skp: parseFloat(el("mult_spd")?.value || "1.0"),
      velocidade_spd: parseFloat(el("mult_skp")?.value || "1.0"),
      velocidade_ataque: parseFloat(el("mult_atk_spd")?.value || "1.0"),
      estamina_stm: parseFloat(el("mult_stm")?.value || "1.0"),
      vitalidade_vit: parseFloat(el("mult_vit")?.value || "1.0"),
      energia_ene: parseFloat(el("mult_ene")?.value || "1.0"),
    };

    const sum6 = computeMainAttributesSum(state.activeForm.multiplicadores_detalhados);
    const tierNum = computeClientPowerTier(state.activeForm.multiplicadores_detalhados);
    state.activeForm.poder_base_original = Number(sum6.toFixed(3));
    state.activeForm.categoria_poder = tierNum;
    state.activeForm.tier = tierNum;

    state.activeForm.drenos = {
      energia_ki: parseFloat(el("dr_ki")?.value || "0.0"),
      estamina: parseFloat(el("dr_stm")?.value || "0.0"),
      vida: parseFloat(el("dr_hp")?.value || "0.0"),
      mult_estamina_golpe: parseFloat(el("dr_stm_hit")?.value || "1.0"),
      acumulavel: Boolean(el("chkStackable")?.checked),
      mult_dreno_stack: parseFloat(el("dr_stack_mult")?.value || "2.0"),
    };

    state.activeForm.maestria = {
      maestria_maxima: parseFloat(el("mst_max")?.value || "100"),
      maestria_transf_instantanea: parseFloat(el("mst_instant")?.value || "40"),
      ganho_golpe_dado: parseFloat(el("mst_hit_dealt")?.value || "0.025"),
      ganho_dano_recebido: parseFloat(el("mst_hit_rcv")?.value || "0.025"),
      ganho_passivo_5s: parseFloat(el("mst_passive")?.value || "0.01"),
      mult_custo_maestria_max: parseFloat(el("mst_cost_mult")?.value || "0.75"),
      mult_status_maestria_max: parseFloat(el("mst_stat_mult")?.value || "1.0"),
    };

    const prevVis = state.activeForm.visual || {};
    const newScale = parseFloat(el("visModelScale")?.value || "1.0");
    let nextModelScaling = prevVis.model_scaling;
    if (state.dirtyFields?.has("visual.escala")) {
      const oldScale = parseFloat(prevVis.escala ?? 1.0) || 1.0;
      const ratio = newScale / oldScale;
      nextModelScaling = Array.isArray(prevVis.model_scaling) && prevVis.model_scaling.length >= 3
        ? prevVis.model_scaling.slice(0, 3).map((x) => Number(((parseFloat(x) || oldScale) * ratio).toFixed(4)))
        : [newScale, newScale, newScale];
    }
    const selModelEl = el("visModelType");
    const chosenModelType = selModelEl?.value || "player";
    const resolvedModelType = (selModelEl?.dataset?.userEdited !== "1" && chosenModelType === "player" && ["base", "normal", ""].includes(String(prevVis.tipo_modelo || "").toLowerCase()))
      ? (prevVis.tipo_modelo || "player")
      : chosenModelType;

    state.activeForm.visual = {
      ...prevVis,
      estilo_aura: el("visAuraStyle")?.value || "dragonminez",
      cor_aura: el("visAuraHex")?.value || "#FFE600",
      cor_cabelo: (el("visHairHex")?.dataset?.userEdited === "1" || prevVis.cor_cabelo) ? (el("visHairHex")?.value || "") : "",
      cor_cabelo_secundaria: el("visSecondaryHairHex")?.value || "",
      tipo_cabelo: el("visHairType")?.value || "base",
      tipo_modelo: resolvedModelType,
      modelo_custom: el("visCustomModel") ? String(el("visCustomModel").value || "").trim() : (prevVis.modelo_custom || ""),
      mod_model_override: el("visModModelSelect")?.value || "",
      skin_variant: el("visSkinVariantSelect")?.value || "",
      escala: newScale,
      model_scaling: nextModelScaling,
      brilho_emissivo: Boolean(el("visEmissiveToggle")?.checked),
      cor_pele: (el("visSkinHex")?.dataset?.userEdited === "1" || prevVis.cor_pele) ? (el("visSkinHex")?.value || "") : "",
      cor_olho_1: (el("visEye1Hex")?.dataset?.userEdited === "1" || prevVis.cor_olho_1) ? (el("visEye1Hex")?.value || "") : "",
      cor_olho_2: (el("visEye2Hex")?.dataset?.userEdited === "1" || prevVis.cor_olho_2) ? (el("visEye2Hex")?.value || "") : "",
      raios: {
        ativado: Boolean(el("visLightningToggle")?.checked),
        cor: el("visLightningHex")?.value || "#38BDF8",
      },
      manto: {
        ativado: Boolean(el("visCloakToggle")?.checked),
        cor: el("visCloakHex")?.value || "#FFE600",
        opacidade: parseFloat(el("visCloakOpacity")?.value || "0.45"),
      },
    };

    state.activeForm.requisitos = {
      ...(state.activeForm.requisitos || {}),
      nivel_dmz_minimo: parseInt(el("req_dmz_lvl")?.value || "1", 10),
      nivel_requisito: parseInt(el("req_lvl_req")?.value || "0", 10),
      saga: el("req_saga")?.value || "",
      forma_previa: el("req_prev_form")?.value || "",
    };

    state.dirty = true;
    el("statusDirtyPill").style.display = "inline-block";
  }

  let saveDebounceTimer = null;
  let pendingFormUpdate = null;

  function _buildFormUpdatePayload(snap) {
    const formObj = snap.forma || {};
    return {
      ...formObj,
      chave_forma: snap.chave_forma,
      raca: snap.raca,
      arvore: snap.arvore,
      id: snap.id,
      forma: formObj,
      modified_fields: Array.from(snap.modified_fields || []),
    };
  }

  async function _dispatchFormUpdate(snap) {
    if (!snap || !snap.forma) return;
    try {
      const payload = _buildFormUpdatePayload(snap);
      const res = await apiPost("/api/update-form", payload);
      applyServerState(res);
      if (state.selectedFormKey === snap.chave_forma && res?.catalog) {
        const refreshed = _findCatalogForm(res.catalog, snap.raca, snap.arvore, snap.id);
        if (refreshed) state.activeForm = refreshed;
      }
    } catch (err) {
      showToast(`Erro ao salvar forma: ${err.message}`, true);
    }
  }

  function flushPendingFormUpdate() {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
    const snap = pendingFormUpdate;
    pendingFormUpdate = null;
    if (snap) {
      return _dispatchFormUpdate(snap);
    }
    return Promise.resolve();
  }

  function persistFormUpdateToServer() {
    if (!state.activeForm) return;
    const prevDirty = (pendingFormUpdate && pendingFormUpdate.chave_forma === state.selectedFormKey)
      ? (pendingFormUpdate.modified_fields || [])
      : [];
    const mergedDirty = Array.from(new Set([...prevDirty, ...(state.dirtyFields || [])]));
    pendingFormUpdate = {
      chave_forma: state.selectedFormKey,
      raca: state.selectedRace,
      arvore: state.selectedTree,
      id: state.activeForm.id,
      forma: JSON.parse(JSON.stringify(state.activeForm)),
      modified_fields: mergedDirty,
    };
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(() => {
      flushPendingFormUpdate();
    }, 400);
  }

  async function handleCloneStage() {
    if (!state.activeForm) return;
    try {
      const res = await apiPost("/api/form/duplicate", {
        race: state.selectedRace,
        tree: state.selectedTree,
        form_id: state.activeForm.id,
      });
      applyServerState(res);
      showToast("Estágio clonado com sucesso!");
    } catch (err) {
      showToast(`Erro ao clonar: ${err.message}`, true);
    }
  }

  async function handleAutoScaleStage() {
    if (!state.selectedTree) return;
    if (!confirm("Deseja aplicar escala automática (+15% mult / +10% drain) em todos os estágios deste grupo?")) return;
    try {
      const res = await apiPost("/api/form/auto-scale", {
        race: state.selectedRace,
        tree: state.selectedTree,
        mult_step_pct: 15.0,
        drain_step_pct: 10.0,
      });
      applyServerState(res);
      showToast("Escala automática aplicada na árvore!");
    } catch (err) {
      showToast(`Erro na escala: ${err.message}`, true);
    }
  }

  async function handleDeleteForm() {
    if (!state.activeForm) return;
    if (!confirm(`Tem certeza que deseja excluir '${state.activeForm.nome || state.activeForm.id}'? (Você pode desfazer com Ctrl+Z)`)) return;
    try {
      const res = await apiPost("/api/form/delete", {
        chave_forma: state.selectedFormKey,
        raca: state.selectedRace,
        arvore: state.selectedTree,
        id: state.activeForm.id,
      });
      applyServerState(res);
      showToast("Forma excluída!");
    } catch (err) {
      showToast(`Erro ao excluir: ${err.message}`, true);
    }
  }

  // ==================== STAGING DOCK & IMPORT/EXPORT ====================

  function renderStagingDock() {
    const list = el("stagingDockList");
    const countBadge = el("stagingBadgeCount");
    const dockBar = el("stagingDockBar");
    if (!list || !countBadge) return;

    const items = state.stagingDock || [];
    countBadge.textContent = items.length;
    list.innerHTML = "";

    if (items.length === 0) {
      if (dockBar) {
        dockBar.classList.add("empty");
        dockBar.classList.remove("has-items");
      }
      list.innerHTML = `<div style="text-align:center; padding:4px 8px; color:var(--text-muted); font-size:11px;">A Gaveta de Importados está vazia (0 formas).</div>`;
      return;
    }

    if (dockBar) {
      dockBar.classList.remove("empty");
      dockBar.classList.add("has-items");
    }

    items.forEach((item, idx) => {
      const card = document.createElement("div");
      card.className = "staging-item-card";

      const vis = item.visual || {};
      const auraColor = vis.cor_aura || "#FFE600";
      const hairColor = vis.cor_cabelo || "#FFE600";
      const mults = item.multiplicadores_detalhados || {};
      const multVal = (mults.forca_str || item.multiplicador || 1.0).toFixed(1);
      const hint = item.origin_hint ? `[${item.origin_hint.race || "?"}/${item.origin_hint.tree || "?"}]` : "";

      card.innerHTML = `
        <div class="staging-item-header">
          <div class="staging-color-chips">
            <span class="color-chip" style="background:${escapeHtml(auraColor)};" title="Aura: ${escapeHtml(auraColor)}"></span>
            <span class="color-chip" style="background:${escapeHtml(hairColor)};" title="Cabelo: ${escapeHtml(hairColor)}"></span>
          </div>
          <span class="staging-item-name" title="${escapeHtml(item.id)}">${escapeHtml(item.nome || item.id)}</span>
          <span class="badge badge-bp">${multVal}x BP</span>
          <span class="text-xs text-muted">${escapeHtml(hint)}</span>
        </div>
        <div class="staging-item-controls">
          <select class="select-xs staging-race-select" title="Raça Alvo"></select>
          <select class="select-xs staging-tree-select" title="Grupo / Árvore Alvo"></select>
          <button type="button" class="btn btn-xs btn-cyan" data-action="allocate">Alocar</button>
          <button type="button" class="btn btn-xs btn-danger" data-action="remove" title="Remover da gaveta">x</button>
        </div>
      `;

      // Populate target race and tree selects dynamically
      const raceSel = card.querySelector(".staging-race-select");
      const treeSel = card.querySelector(".staging-tree-select");
      const defaultRace = item.origin_hint?.race || state.selectedRace || "saiyan";
      const defaultTree = item.origin_hint?.tree || state.selectedTree || "customforms";

      if (raceSel && treeSel && state.catalog) {
        Object.entries(state.catalog.racas || {}).forEach(([rKey, rObj]) => {
          const opt = document.createElement("option");
          opt.value = rKey;
          opt.textContent = rObj.nome_exibicao || rKey;
          if (rKey === defaultRace) opt.selected = true;
          raceSel.appendChild(opt);
        });

        const updateTrees = () => {
          const chosenRace = raceSel.value;
          treeSel.innerHTML = "";
          const trees = state.catalog.racas?.[chosenRace]?.arvores_de_transformacao || {};
          const treeKeys = Object.keys(trees);
          if (treeKeys.length === 0) {
            const opt = document.createElement("option");
            opt.value = "customforms";
            opt.textContent = "customforms";
            treeSel.appendChild(opt);
          } else {
            treeKeys.forEach((tKey) => {
              const opt = document.createElement("option");
              opt.value = tKey;
              opt.textContent = tKey;
              if (tKey === defaultTree) opt.selected = true;
              treeSel.appendChild(opt);
            });
          }
        };

        raceSel.addEventListener("change", updateTrees);
        updateTrees();
      }

      card.querySelector('[data-action="allocate"]').addEventListener("click", async () => {
        const rKey = card.querySelector(".staging-race-select")?.value || "saiyan";
        const tKey = card.querySelector(".staging-tree-select")?.value || "customforms";
        try {
          const res = await apiPost("/api/staging/allocate", {
            item_index: idx,
            staging_id: item.staging_id || item.id,
            id: item.id,
            race: rKey,
            tree: tKey,
            collision_policy: "rename",
          });
          applyServerState(res);
          showToast(`Forma '${item.nome || item.id}' alocada em ${rKey} / ${tKey}!`);
        } catch (err) {
          showToast(`Erro ao alocar: ${err.message}`, true);
        }
      });

      card.querySelector('[data-action="remove"]').addEventListener("click", async () => {
        try {
          const res = await apiPost("/api/staging/remove", {
            item_index: idx,
            staging_id: item.staging_id || item.id,
            id: item.id,
          });
          state.stagingDock = res.staging_dock || [];
          renderStagingDock();
          showToast("Item removido da Gaveta!");
        } catch (err) {
          showToast(`Erro: ${err.message}`, true);
        }
      });

      list.appendChild(card);
    });
  }

  async function refreshDetectedLocations() {
    const list = el("knownLocationsList");
    if (!list) return;
    try {
      const res = await apiPost("/api/detect-locations", {});
      if (!res.ok) return;
      list.innerHTML = "";
      const modpacks = res.modpacks || [];
      const jsons = res.jsons || [];
      if (modpacks.length === 0 && jsons.length === 0) {
        list.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted);">Nenhum caminho padrão detectado. Use os botões Procurar abaixo.</div>`;
        return;
      }
      modpacks.forEach((mp) => {
        const item = document.createElement("div");
        item.style.cssText = "display:flex; justify-content:space-between; align-items:center; background:#0B0F19; border:1px solid #1E293B; border-radius:4px; padding:4px 8px; margin-bottom:4px; font-size:11px; cursor:pointer;";
        item.innerHTML = `<span><b>Modpack:</b> ${escapeHtml(mp)}</span><span class="badge badge-emerald">Selecionar</span>`;
        item.addEventListener("click", () => {
          if (el("inpModpackPath")) el("inpModpackPath").value = mp;
        });
        list.appendChild(item);
      });
      jsons.forEach((js) => {
        const item = document.createElement("div");
        item.style.cssText = "display:flex; justify-content:space-between; align-items:center; background:#0B0F19; border:1px solid #1E293B; border-radius:4px; padding:4px 8px; margin-bottom:4px; font-size:11px; cursor:pointer;";
        item.innerHTML = `<span><b>JSON:</b> ${escapeHtml(js)}</span><span class="badge badge-cyan">Selecionar</span>`;
        item.addEventListener("click", () => {
          if (el("inpJsonPath")) el("inpJsonPath").value = js;
        });
        list.appendChild(item);
      });
    } catch {
      // Ignore network errors in path detection
    }
  }

  // ==================== MODAIS: WIZARD, DIFF, REORDER, EXPORT ====================

  function bindModals() {
    // Open Wizard
    const openWz = () => {
      populateWizardOptions();
      el("wizardModal").style.display = "flex";
      setWizardStep(1);
    };
    el("btnOpenAddForm")?.addEventListener("click", openWz);
    el("newFormBtn")?.addEventListener("click", openWz);
    el("btnWizardNewForm")?.addEventListener("click", openWz);
    el("newFormBtnBottom")?.addEventListener("click", openWz);

    el("btnCloseWizardHeader")?.addEventListener("click", () => (el("wizardModal").style.display = "none"));
    el("btnWizardCancel")?.addEventListener("click", () => (el("wizardModal").style.display = "none"));

    // Wizard Step Navigation
    let currentStep = 1;
    function setWizardStep(s) {
      currentStep = s;
      document.querySelectorAll(".wizard-step-node").forEach((n) => {
        const stepNum = parseInt(n.dataset.step, 10);
        n.classList.toggle("active", stepNum <= currentStep);
      });
      document.querySelectorAll(".wz-step-panel").forEach((p, idx) => {
        p.classList.toggle("active", idx + 1 === currentStep);
      });
      el("btnWizardPrev").style.visibility = currentStep > 1 ? "visible" : "hidden";
      el("btnWizardNext").style.display = currentStep < 4 ? "inline-block" : "none";
      el("btnWizardFinish").style.display = currentStep === 4 ? "inline-block" : "none";
    }

    el("btnWizardPrev")?.addEventListener("click", () => setWizardStep(currentStep - 1));
    el("btnWizardNext")?.addEventListener("click", () => setWizardStep(currentStep + 1));

    el("btnWizardFinish")?.addEventListener("click", async () => {
      const race = el("wzRaceSelect").value;
      const tree = el("wzTreeSelect").value;
      const id = el("wzFormId").value.trim().toLowerCase();
      const name = el("wzFormName").value.trim();

      if (!id || !name) {
        showToast("Preencha ID e Nome da forma!", true);
        return;
      }

      const payload = {
        raca: race,
        arvore: tree,
        id: id,
        nome: name,
        custo_tp: parseInt(el("wzTpCost").value || "0", 10),
        nivel_habilidade: parseInt(el("wzSkillSlot").value || "1", 10),
        multiplicadores_detalhados: {
          forca_str: parseFloat(el("wzStr").value || "1.0"),
          poder_ki_pwr: parseFloat(el("wzPwr").value || "1.0"),
          defesa_def: parseFloat(el("wzDef").value || "1.0"),
          golpe_skp: parseFloat(el("wzSkp").value || "1.0"),
          velocidade_spd: parseFloat(el("wzSpd").value || "1.0"),
          velocidade_ataque: parseFloat(el("wzAtkSpd").value || "1.0"),
        },
        drenos: {
          energia_ki: parseFloat(el("wzDrainKi").value || "0.0"),
          estamina: parseFloat(el("wzDrainStm").value || "0.0"),
          vida: parseFloat(el("wzDrainHp").value || "0.0"),
        },
        visual: {
          tipo_cabelo: el("wzHairType").value,
          cor_aura: el("wzAuraColor").value,
          cor_cabelo: el("wzHairColor").value,
          raios: { ativado: el("wzSparks").checked },
        },
        requisitos: {
          nivel_dmz_minimo: parseInt(el("wzDmzLvl").value || "1", 10),
          saga: el("wzSagaSelect").value,
          forma_previa: el("wzPrevSelect").value,
        },
      };

      try {
        const res = await apiPost("/api/form/add", payload);
        el("wizardModal").style.display = "none";
        applyServerState(res);
        selectForm(race, tree, id);
        showToast("Nova transformação criada com sucesso!");
      } catch (err) {
        showToast(`Erro ao criar: ${err.message}`, true);
      }
    });

    // Diff Visual Modal
    el("btnApplyModpack")?.addEventListener("click", async () => {
      try {
        const diffRes = await apiGet("/api/diff");
        renderDiffTable(diffRes.diff);
        el("diffModal").style.display = "flex";
      } catch (err) {
        showToast(`Erro ao calcular diff: ${err.message}`, true);
      }
    });

    el("btnCloseDiffHeader")?.addEventListener("click", () => (el("diffModal").style.display = "none"));
    el("btnCancelDiff")?.addEventListener("click", () => (el("diffModal").style.display = "none"));

    el("btnConfirmApplyModpack")?.addEventListener("click", async () => {
      try {
        const res = await apiPost("/api/apply-modpack", {});
        el("diffModal").style.display = "none";
        applyServerState(res);
        showToast(`Sucesso! ${res.arquivos_atualizados} arquivos gravados no Modpack com backup .zip!`);
      } catch (err) {
        showToast(`Erro ao aplicar: ${err.message}`, true);
      }
    });

    // Reorder Modal
    const openReorderModal = () => {
      state.reorderMode = "stages";
      const tabStages = el("reorderTabStages");
      const tabGroups = el("reorderTabGroups");
      if (tabStages) tabStages.classList.add("active");
      if (tabGroups) tabGroups.classList.remove("active");
      populateReorderList();
      const m = el("reorderModal") || el("reorgModal");
      if (m) m.style.display = "flex";
    };
    el("reorderTabStages")?.addEventListener("click", () => {
      state.reorderMode = "stages";
      el("reorderTabStages")?.classList.add("active");
      el("reorderTabGroups")?.classList.remove("active");
      populateReorderList();
    });
    el("reorderTabGroups")?.addEventListener("click", () => {
      state.reorderMode = "groups";
      el("reorderTabGroups")?.classList.add("active");
      el("reorderTabStages")?.classList.remove("active");
      populateGroupReorderList();
    });
    el("btnOpenReorderModal")?.addEventListener("click", openReorderModal);
    el("reorgOrderBtn")?.addEventListener("click", openReorderModal);
    el("reorgStageBtn")?.addEventListener("click", openReorderModal);
    el("btnCloseReorderHeader")?.addEventListener("click", () => {
      const m = el("reorderModal") || el("reorgModal");
      if (m) m.style.display = "none";
    });
    el("btnCancelReorder")?.addEventListener("click", () => {
      const m = el("reorderModal") || el("reorgModal");
      if (m) m.style.display = "none";
    });
    el("btnApplyReorder")?.addEventListener("click", handleApplyReorder);

    // Organize Tiers (T1..T10) Handler
    const handleOrganizeByTier = async (closeModal = false) => {
      try {
        if (pendingFormUpdate) await flushPendingFormUpdate();
        const raceFilter = state.selectedRace && state.selectedRace !== "all" ? state.selectedRace : null;
        const res = await apiPost("/api/organize-tiers", {
          race_id: raceFilter,
          sort_groups: true,
          sort_forms: true,
          update_skill_levels: true,
        });
        if (closeModal) {
          const m = el("reorderModal") || el("reorgModal");
          if (m) m.style.display = "none";
        }
        applyServerState(res);
        renderTreeAccordion();
        if (state.activeForm) {
          const rKey = state.activeForm.raca || state.selectedRace;
          const tKey = state.activeForm.arvore || state.selectedTree;
          const fId = state.activeForm.id;
          if (_findCatalogForm(state.catalog, rKey, tKey, fId)) {
            selectForm(rKey, tKey, fId);
          }
        }
        showToast(
          raceFilter
            ? `Transformações de '${raceFilter}' organizadas por Tier (T1→T10)!`
            : "Todas as raças organizadas por Tier (T1→T10)!"
        );
      } catch (err) {
        showToast(`Erro ao organizar por Tier: ${err.message}`, true);
      }
    };
    el("btnOrganizeTiers")?.addEventListener("click", () => handleOrganizeByTier(false));
    el("organizeTiersBtn")?.addEventListener("click", () => handleOrganizeByTier(false));
    el("btnReorderByTierQuick")?.addEventListener("click", () => handleOrganizeByTier(true));

    // Export Modal
    const openExportModal = () => {
      populateExportSelectionTree();
      el("exportModal").style.display = "flex";
    };
    el("btnExportSelective")?.addEventListener("click", openExportModal);
    el("exportShareBtn")?.addEventListener("click", openExportModal);
    el("btnCloseExportHeader")?.addEventListener("click", () => (el("exportModal").style.display = "none"));
    el("btnCopyExportClipboard")?.addEventListener("click", handleCopyExport);
    el("btnSaveExportJson")?.addEventListener("click", handleSaveExportFile);

    // Import Staging / Dedicated Modal
    el("btnImportStaging")?.addEventListener("click", openImportModal);
    el("importDockBtn")?.addEventListener("click", openImportModal);
    bindImportModal();

    // Move form button in inspector
    el("btnConfirmMoveForm")?.addEventListener("click", handleMoveForm);

    // Mod 3D Model select listener
    el("visModModelSelect")?.addEventListener("change", () => {
      updateThreeColorsAndTexture();
    });

    // Backups Folder & Restore Original Modpack
    el("btnOpenBackupsFolder")?.addEventListener("click", openBackupsFolder);
    el("btnOpenBackupsDirSettings")?.addEventListener("click", openBackupsFolder);
    el("btnRestoreOriginalModpack")?.addEventListener("click", async () => {
      if (!confirm("Deseja restaurar o modpack para o seu estado original (antes das edições do KiForge) e regenerar os hashes .dmzultra_hash?")) return;
      try {
        const res = await apiPost("/api/backups/restore", {});
        el("settingsModal").style.display = "none";
        applyServerState(res);
        showToast(`Modpack original restaurado (${res.arquivos_restaurados || 0} arquivos)!`);
      } catch (err) {
        showToast(`Erro ao restaurar original: ${err.message}`, true);
      }
    });

    // Settings Modal
    const openSettingsModal = async () => {
      const m = el("settingsModal");
      if (m) m.style.display = "flex";
      if (el("inpModpackPath")) el("inpModpackPath").value = state.dmzConfigDir || "";
      if (el("inpJsonPath")) el("inpJsonPath").value = state.desktopJson || "";
      await refreshDetectedLocations();
    };
    el("btnOpenSettings")?.addEventListener("click", openSettingsModal);
    el("openConfigBtn")?.addEventListener("click", openSettingsModal);
    el("btnChooseFolderSidebar")?.addEventListener("click", openSettingsModal);
    el("chooseConfigQuickBtn")?.addEventListener("click", openSettingsModal);
    el("btnHeaderCloseSettings")?.addEventListener("click", () => (el("settingsModal").style.display = "none"));
    el("btnCloseSettings")?.addEventListener("click", () => (el("settingsModal").style.display = "none"));
    el("btnBrowseFolder")?.addEventListener("click", async () => {
      const res = await apiPost("/api/browse-folder", {});
      if (res.path) el("inpModpackPath").value = res.path;
    });
    el("btnBrowseJson")?.addEventListener("click", async () => {
      const res = await apiPost("/api/browse-json", {});
      if (res.path) el("inpJsonPath").value = res.path;
    });
    el("btnSaveSettings")?.addEventListener("click", async () => {
      try {
        const res = await apiPost("/api/settings", {
          dmz_config_dir: el("inpModpackPath").value,
          desktop_json_path: el("inpJsonPath").value,
        });
        el("settingsModal").style.display = "none";
        applyServerState(res);
        showToast("Pastas atualizadas e catalog recarregado!");
      } catch (err) {
        showToast(`Erro: ${err.message}`, true);
      }
    });

    // Addons Modal
    el("btnOpenAddons")?.addEventListener("click", async () => {
      el("addonsModal").style.display = "flex";
      await reloadAddonsTable();
    });
    el("btnHeaderCloseAddons")?.addEventListener("click", () => (el("addonsModal").style.display = "none"));
    el("btnCloseAddons")?.addEventListener("click", () => (el("addonsModal").style.display = "none"));
    el("btnOpenModsFolder")?.addEventListener("click", () => apiPost("/api/addons/open-folder", {}));
    el("btnReloadAddons")?.addEventListener("click", () => reloadAddonsTable(true));

    // Batch Balancing Modal
    el("btnOpenBatch")?.addEventListener("click", () => (el("batchModal").style.display = "flex"));
    el("btnHeaderCloseBatch")?.addEventListener("click", () => (el("batchModal").style.display = "none"));
    el("btnCloseBatch")?.addEventListener("click", () => (el("batchModal").style.display = "none"));

    // Canonical Balance Button
    el("btnCanonicalBalance")?.addEventListener("click", async () => {
      if (!confirm("Deseja aplicar o balanceamento canônico em todas as raças?")) return;
      try {
        const res = await apiPost("/api/canonical-balance", {});
        applyServerState(res);
        showToast("Balanceamento canônico aplicado em todas as raças!");
      } catch (err) {
        showToast(`Erro: ${err.message}`, true);
      }
    });

    // Undo / Redo
    el("btnUndo")?.addEventListener("click", async () => {
      const res = await apiPost("/api/undo", {});
      applyServerState(res);
    });
    el("btnRedo")?.addEventListener("click", async () => {
      const res = await apiPost("/api/redo", {});
      applyServerState(res);
    });

    // Save JSON Only
    el("btnSaveJson")?.addEventListener("click", async () => {
      try {
        const res = await apiPost("/api/save-json", {});
        applyServerState(res);
        showToast("Catálogo salvo no JSON!");
      } catch (err) {
        showToast(`Erro ao salvar JSON: ${err.message}`, true);
      }
    });

    // Reload Modpack
    el("btnReloadModpack")?.addEventListener("click", async () => {
      try {
        const res = await apiPost("/api/reload", { source: "modpack" });
        applyServerState(res);
        showToast("Modpack recarregado do disco!");
      } catch (err) {
        showToast(`Erro ao recarregar: ${err.message}`, true);
      }
    });
  }

  function populateWizardOptions() {
    const rSel = el("wzRaceSelect");
    const rSelect = rSel;
    if (rSelect) {
      if (state.selectedRace === "universal") {
        rSelect.disabled = true;
      } else {
        rSelect.disabled = false;
      }
    }
    rSel.innerHTML = "";
    Object.values(state.catalog.racas || {}).forEach((r) => {
      const opt = document.createElement("option");
      opt.value = r.id_raca;
      opt.textContent = r.nome_exibicao;
      rSel.appendChild(opt);
    });

    const updateTrees = () => {
      const rKey = rSel.value;
      const tSel = el("wzTreeSelect");
      tSel.innerHTML = "";
      const rObj = state.catalog.racas?.[rKey];
      if (rObj) {
        Object.keys(rObj.arvores_de_transformacao || {}).forEach((tKey) => {
          const opt = document.createElement("option");
          opt.value = tKey;
          opt.textContent = tKey;
          tSel.appendChild(opt);
        });
      }
    };
    rSel.onchange = updateTrees;
    updateTrees();

    // Sagas dropdown
    const sSel = el("wzSagaSelect");
    sSel.innerHTML = `<option value="">— Nenhuma saga exigida —</option>`;
    (state.catalog.opcoes_sagas || []).forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = `${s.categoria}: ${s.nome}`;
      sSel.appendChild(opt);
    });
  }

  function renderDiffTable(diff) {
    const tbody = el("diffTableBody");
    tbody.innerHTML = "";

    const added = diff.added || [];
    const modified = diff.modified || [];
    const deleted = diff.deleted || [];

    const total = added.length + modified.length + deleted.length;
    el("diffStatsCount").textContent = `${total} alterações detectadas: ${added.length} novas, ${modified.length} modificadas, ${deleted.length} excluídas`;

    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:20px; color:var(--text-muted);">Nenhuma alteração detectada em relação ao modpack lido do disco.</td></tr>`;
      return;
    }

    modified.forEach((item) => {
      const row = document.createElement("tr");
      row.className = "diff-row-modified";
      const changesHtml = (item.changes || []).map((c) => {
        return `<div><b style="color:#94A3B8;">${escapeHtml(c.field)}:</b> <span style="color:#FDA4AF; text-decoration:line-through;">${escapeHtml(JSON.stringify(c.old_value))}</span> -> <span style="color:#34D399; font-weight:700;">${escapeHtml(JSON.stringify(c.new_value))}</span></div>`;
      }).join("");

      row.innerHTML = `
        <td><span class="badge" style="background:#0284C7; color:#FFF;">Modificada</span></td>
        <td><b>${escapeHtml(item.form_name || item.form_id)}</b></td>
        <td>${escapeHtml(item.race)} / ${escapeHtml(item.tree)}</td>
        <td style="font-size:11px;">${changesHtml}</td>
      `;
      tbody.appendChild(row);
    });

    added.forEach((item) => {
      const row = document.createElement("tr");
      row.className = "diff-row-added";
      row.innerHTML = `
        <td><span class="badge" style="background:#10B981; color:#FFF;">Nova Forma</span></td>
        <td><b>${escapeHtml(item.form_name || item.form_id)}</b></td>
        <td>${escapeHtml(item.race)} / ${escapeHtml(item.tree)}</td>
        <td style="color:#34D399;">Forma adicionada na sessão</td>
      `;
      tbody.appendChild(row);
    });

    deleted.forEach((item) => {
      const row = document.createElement("tr");
      row.className = "diff-row-deleted";
      row.innerHTML = `
        <td><span class="badge" style="background:#F43F5E; color:#FFF;">Excluída</span></td>
        <td><b>${escapeHtml(item.form_name || item.form_id)}</b></td>
        <td>${escapeHtml(item.race)} / ${escapeHtml(item.tree)}</td>
        <td style="color:#FDA4AF;">Forma removida na sessão</td>
      `;
      tbody.appendChild(row);
    });
  }

    function populateGroupReorderList() {
    const list = el("reorderList");
    if (!list || !state.catalog) return;
    list.innerHTML = "";

    let selectedRaceKey = state.selectedRace;
    if (selectedRaceKey === "all" || selectedRaceKey === "universal" || !state.catalog.racas?.[selectedRaceKey]) {
      selectedRaceKey = state.activeForm?.raca || Object.keys(state.catalog.racas || {})[0] || "saiyan";
    }
    const raceObj = state.catalog.racas?.[selectedRaceKey] || {};
    const trees = raceObj.arvores_de_transformacao || {};
    const groupKeys = Object.keys(trees);

    if (groupKeys.length === 0) {
      list.innerHTML = `<div style="text-align:center; padding:15px; color:var(--text-muted); font-size:12px;">Nenhum grupo encontrado nesta raça.</div>`;
      return;
    }

    groupKeys.forEach((gKey, idx) => {
      const gObj = trees[gKey] || {};
      const formsCount = (gObj.formas || []).length;
      const row = document.createElement("div");
      row.className = "reorder-item-row";
      row.dataset.groupKey = gKey;
      row.draggable = true;
      row.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="cursor:grab; color:var(--text-muted); font-size:14px;" title="Arrastar">::</span>
          <span style="font-weight:700; color:#38BDF8; font-size:12px;">#${idx + 1}</span>
          <span style="font-weight:600; color:#F8FAFC;">${escapeHtml(gObj.arquivo || `${gKey}.json`)}</span>
          <span class="badge" style="background:#1E293B; font-size:10px; color:#94A3B8;">${formsCount} formas</span>
        </div>
        <div style="display:flex; gap:4px;">
          <button type="button" class="btn btn-xs" data-dir="up" ${idx === 0 ? "disabled" : ""}>Subir</button>
          <button type="button" class="btn btn-xs" data-dir="down" ${idx === groupKeys.length - 1 ? "disabled" : ""}>Descer</button>
        </div>
      `;

      row.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", gKey);
        e.dataTransfer.effectAllowed = "move";
        row.classList.add("dragging");
      });
      row.addEventListener("dragend", () => {
        row.classList.remove("dragging");
        list.querySelectorAll(".reorder-item-row").forEach((r) => r.classList.remove("drag-over"));
      });
      row.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        row.classList.add("drag-over");
      });
      row.addEventListener("dragleave", () => {
        row.classList.remove("drag-over");
      });
      row.addEventListener("drop", (e) => {
        e.preventDefault();
        row.classList.remove("drag-over");
        const draggedKey = e.dataTransfer.getData("text/plain");
        if (!draggedKey || draggedKey === gKey) return;
        const draggedEl = list.querySelector(`.reorder-item-row[data-group-key="${draggedKey}"]`);
        if (draggedEl) {
          list.insertBefore(draggedEl, row);
        }
      });

      row.querySelector('[data-dir="up"]').addEventListener("click", () => {
        if (row.previousElementSibling) {
          list.insertBefore(row, row.previousElementSibling);
        }
      });

      row.querySelector('[data-dir="down"]').addEventListener("click", () => {
        if (row.nextElementSibling) {
          list.insertBefore(row.nextElementSibling, row);
        }
      });

      list.appendChild(row);
    });
  }

function populateReorderList() {
    const list = el("reorderList");
    list.innerHTML = "";
    if (!state.selectedTree || !state.catalog) return;

    let forms = [];
    if (state.selectedRace === "universal") {
      forms = state.catalog.formas_universais_e_stack?.[state.selectedTree]?.formas || [];
    } else {
      forms = state.catalog.racas?.[state.selectedRace]?.arvores_de_transformacao?.[state.selectedTree]?.formas || [];
    }

    forms.forEach((f, idx) => {
      const row = document.createElement("div");
      row.className = "reorder-item-row";
      row.dataset.formId = f.id;
      row.draggable = true;
      row.innerHTML = `
        <div style="display:flex; align-items:center; gap:6px;">
          <span style="cursor:grab; color:var(--text-muted); font-size:12px;">::</span>
          <span style="font-weight:700; color:#38BDF8; margin-right:4px;">#${f.nivel_habilidade || idx + 1}</span>
          <span>${escapeHtml(f.nome || f.id)}</span>
        </div>
        <div style="display:flex; gap:4px;">
          <button class="btn btn-xs" data-dir="up" ${idx === 0 ? "disabled" : ""}>Subir</button>
          <button class="btn btn-xs" data-dir="down" ${idx === forms.length - 1 ? "disabled" : ""}>Descer</button>
        </div>
      `;

      row.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", f.id);
        e.dataTransfer.effectAllowed = "move";
        row.classList.add("dragging");
      });
      row.addEventListener("dragend", () => {
        row.classList.remove("dragging");
        list.querySelectorAll(".reorder-item-row").forEach((r) => r.classList.remove("drag-over"));
      });
      row.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        row.classList.add("drag-over");
      });
      row.addEventListener("dragleave", () => {
        row.classList.remove("drag-over");
      });
      row.addEventListener("drop", (e) => {
        e.preventDefault();
        row.classList.remove("drag-over");
        const draggedId = e.dataTransfer.getData("text/plain");
        if (!draggedId || draggedId === f.id) return;
        const draggedEl = list.querySelector(`.reorder-item-row[data-form-id="${draggedId}"]`);
        if (draggedEl) {
          list.insertBefore(draggedEl, row);
        }
      });

      row.querySelector('[data-dir="up"]').addEventListener("click", () => {
        if (row.previousElementSibling) {
          list.insertBefore(row, row.previousElementSibling);
        }
      });

      row.querySelector('[data-dir="down"]').addEventListener("click", () => {
        if (row.nextElementSibling) {
          list.insertBefore(row.nextElementSibling, row);
        }
      });

      list.appendChild(row);
    });
  }

  async function handleApplyReorder() {
    const list = el("reorderList");
    if (state.reorderMode === "groups") {
      const newOrder = Array.from(list.children).map((c) => c.dataset.groupKey).filter(Boolean);
      let rKey = state.selectedRace;
      if (rKey === "all" || rKey === "universal" || !state.catalog.racas?.[rKey]) {
        rKey = state.activeForm?.raca || Object.keys(state.catalog.racas || {})[0] || "saiyan";
      }
      try {
        const res = await apiPost("/api/group/reorder", {
          race_id: rKey,
          new_group_order: newOrder,
        });
        const m = el("reorderModal") || el("reorgModal");
        if (m) m.style.display = "none";
        applyServerState(res);
        renderTreeAccordion();
        showToast("Ordem dos grupos atualizada com sucesso!");
      } catch (err) {
        showToast(`Erro ao reordenar grupos: ${err.message}`, true);
      }
      return;
    }

    const newOrder = Array.from(list.children).map((c) => c.dataset.formId).filter(Boolean);
    const updateSkills = el("chkReorderSequentialSkill")?.checked ?? true;
    const chainForms = el("chkReorderChainForms")?.checked ?? true;

    try {
      const res = await apiPost("/api/form/reorder", {
        race: state.selectedRace,
        tree: state.selectedTree,
        new_order: newOrder,
        update_skill_levels: updateSkills,
        chain_previous_forms: chainForms,
      });
      const m = el("reorderModal") || el("reorgModal");
      if (m) m.style.display = "none";
      applyServerState(res);
      showToast("Nova ordem salva com sucesso!");
    } catch (err) {
      showToast(`Erro ao reordenar: ${err.message}`, true);
    }
  }

  async function handleMoveForm() {
    if (!state.activeForm) return;
    const tgtRace = el("inspMoveRaceSelect")?.value;
    const tgtTree = el("inspMoveTreeSelect")?.value;
    if (!tgtRace || !tgtTree) {
      showToast("Selecione raça e grupo de destino!", true);
      return;
    }
    if (tgtRace === state.selectedRace && tgtTree === state.selectedTree) {
      showToast("A forma já está neste grupo!", true);
      return;
    }

    try {
      const res = await apiPost("/api/form/move", {
        source_race: state.selectedRace,
        source_tree: state.selectedTree,
        form_id: state.activeForm.id,
        target_race: tgtRace,
        target_tree: tgtTree,
      });
      applyServerState(res);
      selectForm(tgtRace, tgtTree, state.activeForm.id);
      showToast("Forma movida com sucesso!");
    } catch (err) {
      showToast(`Erro ao mover forma: ${err.message}`, true);
    }
  }

  // ==================== GRANULAR 3-TIER EXPORT MODAL ====================

  function populateExportSelectionTree() {
    const container = el("exportSelectionTree");
    if (!container || !state.catalog) return;
    container.innerHTML = "";

    const racas = state.catalog.racas || {};
    let totalFormCount = 0;

    Object.entries(racas).forEach(([rKey, rObj]) => {
      const rBox = document.createElement("div");
      rBox.className = "export-race-node";
      rBox.style.cssText = "margin-bottom:8px; border-bottom:1px solid #1E293B; padding-bottom:6px;";

      const trees = rObj.arvores_de_transformacao || {};
      const rFormCount = rObj.total_formas || 0;
      totalFormCount += rFormCount;

      const rHeader = document.createElement("div");
      rHeader.style.cssText = "display:flex; align-items:center; justify-content:space-between; gap:6px;";
      rHeader.innerHTML = `
        <label style="display:flex; align-items:center; gap:6px; font-weight:700; color:#F8FAFC; cursor:pointer;">
          <input type="checkbox" class="export-chk export-race-chk" data-race="${rKey}" checked />
          <span>${escapeHtml(rObj.nome_exibicao)}</span>
          <span class="badge" style="background:#1E293B; font-size:9.5px;">${rFormCount}</span>
        </label>
        <button type="button" class="btn btn-xs export-toggle-btn" style="padding:1px 6px;">v</button>
      `;

      const treesContainer = document.createElement("div");
      treesContainer.className = "export-trees-container";
      treesContainer.style.cssText = "margin-left:20px; margin-top:4px;";

      Object.entries(trees).forEach(([tKey, tObj]) => {
        const tBox = document.createElement("div");
        tBox.style.cssText = "margin-bottom:4px;";

        const forms = tObj.formas || [];
        const tHeader = document.createElement("div");
        tHeader.style.cssText = "display:flex; align-items:center; justify-content:space-between; gap:6px;";
        tHeader.innerHTML = `
          <label style="display:flex; align-items:center; gap:6px; font-weight:600; color:#94A3B8; font-size:11.5px; cursor:pointer;">
            <input type="checkbox" class="export-chk export-tree-chk" data-race="${rKey}" data-tree="${tKey}" checked />
            <span>${escapeHtml(tObj.arquivo || `${tKey}.json`)}</span>
            <span class="badge" style="background:#0F172A; font-size:9px;">${forms.length}</span>
          </label>
          <button type="button" class="btn btn-xs export-toggle-btn" style="padding:1px 5px; font-size:9px;">v</button>
        `;

        const formsContainer = document.createElement("div");
        formsContainer.className = "export-forms-container";
        formsContainer.style.cssText = "margin-left:22px; margin-top:2px;";

        forms.forEach((f) => {
          const fBox = document.createElement("div");
          fBox.style.cssText = "display:flex; align-items:center; gap:6px; font-size:11px; color:#CBD5E1; padding:2px 0;";
          fBox.innerHTML = `
            <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
              <input type="checkbox" class="export-chk export-form-chk" data-race="${rKey}" data-tree="${tKey}" data-form="${f.id}" checked />
              <span>${escapeHtml(f.nome || f.id)}</span>
            </label>
          `;
          formsContainer.appendChild(fBox);
        });

        tHeader.querySelector(".export-toggle-btn").addEventListener("click", (e) => {
          e.stopPropagation();
          const isHidden = formsContainer.style.display === "none";
          formsContainer.style.display = isHidden ? "block" : "none";
          e.target.textContent = isHidden ? "v" : ">";
        });

        tBox.appendChild(tHeader);
        tBox.appendChild(formsContainer);
        treesContainer.appendChild(tBox);
      });

      rHeader.querySelector(".export-toggle-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        const isHidden = treesContainer.style.display === "none";
        treesContainer.style.display = isHidden ? "block" : "none";
        e.target.textContent = isHidden ? "v" : ">";
      });

      rBox.appendChild(rHeader);
      rBox.appendChild(treesContainer);
      container.appendChild(rBox);
    });

    bindExportTreeEvents(totalFormCount);
  }

  function bindExportTreeEvents(totalPossible) {
    const container = el("exportSelectionTree");
    if (!container) return;

    function updateExportCount() {
      const checkedForms = container.querySelectorAll(".export-form-chk:checked");
      const countEl = el("exportSelectedCount");
      if (countEl) {
        countEl.textContent = `${checkedForms.length} de ${totalPossible} formas selecionadas`;
      }
    }

    container.querySelectorAll(".export-race-chk").forEach((rChk) => {
      rChk.addEventListener("change", () => {
        const race = rChk.dataset.race;
        const checked = rChk.checked;
        container.querySelectorAll(`.export-tree-chk[data-race="${race}"]`).forEach((tChk) => {
          tChk.checked = checked;
        });
        container.querySelectorAll(`.export-form-chk[data-race="${race}"]`).forEach((fChk) => {
          fChk.checked = checked;
        });
        updateExportCount();
      });
    });

    container.querySelectorAll(".export-tree-chk").forEach((tChk) => {
      tChk.addEventListener("change", () => {
        const race = tChk.dataset.race;
        const tree = tChk.dataset.tree;
        const checked = tChk.checked;
        container.querySelectorAll(`.export-form-chk[data-race="${race}"][data-tree="${tree}"]`).forEach((fChk) => {
          fChk.checked = checked;
        });
        updateExportCount();
      });
    });

    container.querySelectorAll(".export-form-chk").forEach((fChk) => {
      fChk.addEventListener("change", () => {
        updateExportCount();
      });
    });

    el("btnExportSelectAll")?.addEventListener("click", () => {
      container.querySelectorAll(".export-chk").forEach((c) => (c.checked = true));
      updateExportCount();
    });

    el("btnExportDeselectAll")?.addEventListener("click", () => {
      container.querySelectorAll(".export-chk").forEach((c) => (c.checked = false));
      updateExportCount();
    });

    el("btnExportExpandAll")?.addEventListener("click", () => {
      container.querySelectorAll(".export-trees-container, .export-forms-container").forEach((c) => (c.style.display = "block"));
      container.querySelectorAll(".export-toggle-btn").forEach((b) => (b.textContent = "v"));
    });

    el("btnExportCollapseAll")?.addEventListener("click", () => {
      container.querySelectorAll(".export-trees-container, .export-forms-container").forEach((c) => (c.style.display = "none"));
      container.querySelectorAll(".export-toggle-btn").forEach((b) => (b.textContent = ">"));
    });

    updateExportCount();
  }

  function collectExportSelections() {
    const container = el("exportSelectionTree");
    if (!container) return [];
    const selections = [];
    container.querySelectorAll(".export-form-chk:checked").forEach((chk) => {
      selections.push({
        race: chk.dataset.race,
        tree: chk.dataset.tree,
        form_id: chk.dataset.form,
      });
    });
    return selections;
  }

  async function handleCopyExport() {
    const selections = collectExportSelections();
    if (selections.length === 0) {
      showToast("Selecione ao menos 1 forma para exportar!", true);
      return;
    }

    try {
      const res = await apiPost("/api/export/selective", { selections });
      if (res.package_json) {
        await navigator.clipboard.writeText(res.package_json);
        showToast("Pacote JSON copiado para a Área de Transferência!");
        el("exportModal").style.display = "none";
      }
    } catch (err) {
      showToast(`Erro ao exportar: ${err.message}`, true);
    }
  }

  async function handleSaveExportFile() {
    const selections = collectExportSelections();
    if (selections.length === 0) {
      showToast("Selecione ao menos 1 forma para exportar!", true);
      return;
    }

    try {
      const res = await apiPost("/api/export/selective", { selections });
      const blob = new Blob([res.package_json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kiforge_export_${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Arquivo JSON exportado!");
      el("exportModal").style.display = "none";
    } catch (err) {
      showToast(`Erro ao exportar arquivo: ${err.message}`, true);
    }
  }

  // ==================== DEDICATED IMPORT MODAL (FILE / TEXT) ====================

  function openImportModal() {
    const m = el("importModal");
    if (!m) return;
    m.style.display = "flex";
    if (el("importJsonTextarea")) el("importJsonTextarea").value = "";
    if (el("importFileInput")) el("importFileInput").value = "";
    if (el("importFileNameDisplay")) {
      el("importFileNameDisplay").style.display = "none";
      el("importFileNameDisplay").textContent = "";
    }
    if (el("importSummaryBox")) {
      el("importSummaryBox").style.display = "none";
      el("importSummaryBox").innerHTML = "";
    }
    if (el("importParseStatus")) el("importParseStatus").textContent = "";
    if (el("btnConfirmImport")) el("btnConfirmImport").disabled = true;
  }

  function bindImportModal() {
    const dropZone = el("importDropZone");
    const fileInput = el("importFileInput");
    if (!dropZone || !fileInput) return;

    dropZone.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) handleImportFile(file);
    });

    dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropZone.style.borderColor = "#38BDF8";
      dropZone.style.background = "rgba(56,189,248,0.15)";
    });

    dropZone.addEventListener("dragleave", () => {
      dropZone.style.borderColor = "#38BDF8";
      dropZone.style.background = "rgba(56,189,248,0.05)";
    });

    dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropZone.style.background = "rgba(56,189,248,0.05)";
      const file = e.dataTransfer.files?.[0];
      if (file) handleImportFile(file);
    });

    el("btnParseImportJson")?.addEventListener("click", () => {
      const text = el("importJsonTextarea")?.value || "";
      parseAndPreviewImportText(text);
    });

    el("btnCloseImportHeader")?.addEventListener("click", () => {
      el("importModal").style.display = "none";
    });
    el("btnCancelImport")?.addEventListener("click", () => {
      el("importModal").style.display = "none";
    });

    el("btnConfirmImport")?.addEventListener("click", async () => {
      const rawText = el("importJsonTextarea")?.value || "";
      if (!rawText.trim()) return;
      try {
        const res = await apiPost("/api/staging/import", { raw_text: rawText });
        el("importModal").style.display = "none";
        state.stagingDock = res.staging_dock || [];
        renderStagingDock();
        state.stagingOpen = true;
        const drawer = el("stagingDockDrawer");
        if (drawer) drawer.style.display = "flex";
        showToast(`${res.imported_count || 1} forma(s) importada(s) para a Gaveta!`);
      } catch (err) {
        showToast(`Erro ao importar: ${err.message}`, true);
      }
    });
  }

  function handleImportFile(file) {
    if (!file.name.endsWith(".json")) {
      showToast("Por favor selecione um arquivo .json!", true);
      return;
    }
    const nameDisp = el("importFileNameDisplay");
    if (nameDisp) {
      nameDisp.style.display = "inline-block";
      nameDisp.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      if (el("importJsonTextarea")) el("importJsonTextarea").value = text;
      parseAndPreviewImportText(text);
    };
    reader.readAsText(file);
  }

  function parseAndPreviewImportText(rawText) {
    const summaryBox = el("importSummaryBox");
    const statusSpan = el("importParseStatus");
    const confirmBtn = el("btnConfirmImport");
    if (!rawText.trim()) {
      if (statusSpan) statusSpan.textContent = "Cole ou selecione um JSON primeiro.";
      if (confirmBtn) confirmBtn.disabled = true;
      return;
    }
    try {
      const parsed = JSON.parse(rawText);
      let detectedCount = 0;
      let detectedRaces = 0;
      let detectedGroups = 0;
      const previewItems = [];

      if (parsed.racas && typeof parsed.racas === "object") {
        detectedRaces = Object.keys(parsed.racas).length;
        Object.entries(parsed.racas).forEach(([rKey, rVal]) => {
          const trees = rVal.arvores_de_transformacao || {};
          detectedGroups += Object.keys(trees).length;
          Object.entries(trees).forEach(([tKey, tVal]) => {
            (tVal.formas || []).forEach((f) => {
              detectedCount++;
              previewItems.push(`${f.nome || f.id} (${rKey} · ${tKey})`);
            });
          });
        });
      } else if (parsed.formas && Array.isArray(parsed.formas)) {
        detectedGroups = 1;
        detectedCount = parsed.formas.length;
        parsed.formas.forEach((f) => previewItems.push(f.nome || f.id || "Forma"));
      } else if (parsed.id || parsed.nome) {
        detectedCount = 1;
        previewItems.push(parsed.nome || parsed.id);
      }

      if (detectedCount > 0) {
        if (statusSpan) statusSpan.innerHTML = `<span style="color:#10B981; font-weight:600;">${detectedCount} forma(s) detectada(s)!</span>`;
        if (summaryBox) {
          summaryBox.style.display = "block";
          summaryBox.innerHTML = `
            <div style="font-weight:700; color:#38BDF8; margin-bottom:6px;">Resumo: ${detectedCount} forma(s) em ${detectedGroups} grupo(s)</div>
            <ul style="margin:0; padding-left:18px; font-size:11px; color:#CBD5E1;">
              ${previewItems.slice(0, 15).map((it) => `<li>${escapeHtml(it)}</li>`).join("")}
              ${previewItems.length > 15 ? `<li>...e mais ${previewItems.length - 15} forma(s)</li>` : ""}
            </ul>
          `;
        }
        if (confirmBtn) confirmBtn.disabled = false;
      } else {
        if (statusSpan) statusSpan.innerHTML = `<span style="color:#F59E0B;">Nenhuma transformação reconhecida na estrutura JSON.</span>`;
        if (confirmBtn) confirmBtn.disabled = true;
      }
    } catch (err) {
      if (statusSpan) statusSpan.innerHTML = `<span style="color:#EF4444;">Erro de sintaxe JSON: ${escapeHtml(err.message)}</span>`;
      if (confirmBtn) confirmBtn.disabled = true;
    }
  }

  async function openBackupsFolder() {
    try {
      const res = await apiPost("/api/backups/open-folder", {});
      if (res.ok) {
        showToast(`Pasta de backups aberta: ${res.path}`);
      } else {
        showToast(`Pasta de backups em: ${res.path}`);
      }
    } catch (err) {
      showToast(`Erro ao abrir backups: ${err.message}`, true);
    }
  }

  async function reloadAddonsTable(force = false) {
    const tbody = el("addonsTableBody");
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:15px; color:var(--text-muted);">Escanear pasta mods...</td></tr>`;
    try {
      const res = await apiGet(`/api/addons?force=${force ? "1" : "0"}`);
      const addons = res.addons || [];
      tbody.innerHTML = "";

      if (addons.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:15px; color:var(--text-muted);">Nenhum mod DMZ encontrado na pasta mods.</td></tr>`;
        return;
      }

      addons.forEach((add) => {
        const row = document.createElement("tr");
        const statusBadge = add.enabled
          ? `<span class="badge" style="background:#10B981; color:#FFF;">Ativado</span>`
          : `<span class="badge" style="background:#64748B; color:#FFF;">Desativado (.disabled)</span>`;

        row.innerHTML = `
          <td>${statusBadge}</td>
          <td><b>${escapeHtml(add.display_name)}</b></td>
          <td>${escapeHtml(add.version)}</td>
          <td>${escapeHtml(add.authors)}</td>
          <td style="font-family:var(--font-mono); font-size:11px;">${escapeHtml(add.filename)}</td>
          <td>${add.size_mb} MB</td>
        `;

        row.style.cursor = "pointer";
        row.title = "Clique para alternar (ativar/desativar)";
        row.addEventListener("click", async () => {
          try {
            await apiPost("/api/addons/toggle", {
              filename: add.filename,
              enabled: !add.enabled,
            });
            await reloadAddonsTable(true);
            showToast(`Mod '${add.display_name}' ${!add.enabled ? "ativado" : "desativado"}!`);
          } catch (err) {
            showToast(`Erro ao alternar mod: ${err.message}`, true);
          }
        });

        tbody.appendChild(row);
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:15px; color:#F43F5E;">Erro: ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  // ==================== INITIALIZATION & STATE LOAD ====================

  function applyServerState(data) {
    if (!data) return;
    state.catalog = data.catalog || state.catalog;
    if (data.source) state.source = data.source;
    state.dirty = Boolean(data.dirty);
    state.canUndo = Boolean(data.can_undo);
    state.canRedo = Boolean(data.can_redo);
    state.stagingDock = data.staging_dock || state.stagingDock;
    state.dmzConfigDir = data.dmz_config_dir || state.dmzConfigDir;
    state.desktopJson = data.desktop_json || state.desktopJson;

    // Update Topbar
    el("statusDirtyPill").style.display = state.dirty ? "inline-block" : "none";
    el("btnUndo").disabled = !state.canUndo;
    el("btnRedo").disabled = !state.canRedo;

    const sourcePill = el("statusSourcePill");
    if (state.source === "modpack") {
      sourcePill.className = "status-pill modpack";
      sourcePill.textContent = "Modpack Conectado";
    } else {
      sourcePill.className = "status-pill json";
      sourcePill.textContent = "Arquivo JSON";
    }

    el("statusCounts").textContent = `${state.catalog.total_racas || 0} raças · ${state.catalog.total_transformacoes || 0} transformações`;
    el("statusPathInfo").textContent = state.dmzConfigDir ? state.dmzConfigDir.split(/[\\/]/).slice(-3).join("/") : "";

    // Render Components
    renderRaceDropdown();
    renderTreeAccordion();
    renderStagingDock();

    // Auto-select first form if none selected (prefer Saiyan if available)
    if (!state.selectedFormKey) {
      const firstRace = state.catalog.racas?.saiyan || Object.values(state.catalog.racas || {})[0];
      if (firstRace) {
        const firstTreeKey = Object.keys(firstRace.arvores_de_transformacao || {})[0];
        const firstTree = firstRace.arvores_de_transformacao?.[firstTreeKey];
        if (firstTree && firstTree.formas && firstTree.formas.length > 0) {
          selectForm(firstRace.id_raca, firstTreeKey, firstTree.formas[0].id);
        }
      }
    }
  }

  // ==================== REAL MOD ASSETS & GECKOLIB LOADER ====================

  async function loadModAssets() {
    try {
      const res = await apiGet("/api/mod-assets/list");
      if (res && res.ok) {
        state.modAssets = {
          models: res.models || [],
          textures: res.textures || [],
        };
      }
    } catch {
      // Mod assets might be empty or modpack not connected
    }
    populateModModelSelect();
  }

  async function populateModModelSelect() {
    const sel = el("visModModelSelect");
    const hairSel = el("visHairType");
    const curVal = (sel && sel.value) || state.activeForm?.visual?.mod_model_override || "";
    const curHairVal = (hairSel && hairSel.value) || state.activeForm?.visual?.tipo_cabelo || "";

    // Populate missing hair presets (e.g. ssj3_long, preset_10..preset_28) into #visHairType
    try {
      if (window.DMZ3DEngine) {
        const manifest = await window.DMZ3DEngine.loadBundledManifest();
        if (manifest && hairSel && Array.isArray(manifest.hairs) && manifest.hairs.length > 0) {
          const existingHairOpts = new Set(Array.from(hairSel.options).map((o) => o.value));
          const hairPresets = manifest.hairs.filter((h) =>
            /^(base|ssj\d*(_long)?|preset_\d+)$/i.test(String(h.id || ""))
          );
          const missing = hairPresets.filter((h) => !existingHairOpts.has(h.id));
          if (missing.length > 0) {
            let extraGroup = hairSel.querySelector('optgroup[data-dmz-extra="1"]');
            if (!extraGroup) {
              extraGroup = document.createElement("optgroup");
              extraGroup.label = "Presets Extraídos (DMZ)";
              extraGroup.dataset.dmzExtra = "1";
              hairSel.appendChild(extraGroup);
            }
            missing.forEach((h) => {
              const opt = document.createElement("option");
              opt.value = h.id;
              opt.textContent = h.label || h.name || h.id;
              extraGroup.appendChild(opt);
            });
          }
          if (curHairVal && Array.from(hairSel.options).some((o) => o.value === curHairVal)) {
            hairSel.value = curHairVal;
          }
        }
      }
    } catch {
      // ignore hair manifest error
    }

    if (!sel) return;
    sel.innerHTML = `<option value="">(Automático da Raça / Modelo .geo.json Real)</option>`;

    // Include all bundled .geo.json bodies/entities from manifest in #visModModelSelect
    try {
      if (window.DMZ3DEngine) {
        const manifest = await window.DMZ3DEngine.loadBundledManifest();
        if (manifest && Array.isArray(manifest.bodies) && manifest.bodies.length > 0) {
          const bg = document.createElement("optgroup");
          bg.label = "Corpos & Raças Extraídos (.geo.json)";
          const sortedBodies = [...manifest.bodies].sort((a, b) =>
            String(a.label || a.name || a.id || "").localeCompare(
              String(b.label || b.name || b.id || "")
            )
          );
          sortedBodies.forEach((b) => {
            const opt = document.createElement("option");
            const bPath = b.file || b.path || "";
            const bLabel = b.label || b.name || b.id || "";
            const bSrc = String(b.source || b.source_jar || "dmz").split("-")[0];
            opt.value = JSON.stringify({ bundledPath: bPath, id: b.id, category: "body" });
            opt.textContent = `${bLabel} (${bSrc})`;
            bg.appendChild(opt);
          });
          sel.appendChild(bg);
        }
      }
    } catch {
      // ignore manifest error
    }

    const models = (state.modAssets?.models || []).filter(
      (m) => (m.category || "other") !== "hair"
    );
    if (models.length === 0) {
      if (curVal && Array.from(sel.options).some((o) => o.value === curVal)) {
        sel.value = curVal;
      }
      return;
    }

    const cats = {
      body: "Corpos & Raças (Mods)",
      horn: "Chifres & Acessórios",
      tail: "Caudas (Mods)",
      other: "Outros Modelos",
    };
    const groups = {};
    models.forEach((m) => {
      const c = m.category || "other";
      if (!groups[c]) groups[c] = [];
      groups[c].push(m);
    });

    Object.entries(groups).forEach(([cKey, list]) => {
      const optGroup = document.createElement("optgroup");
      optGroup.label = cats[cKey] || cKey.toUpperCase();
      list.forEach((m) => {
        const opt = document.createElement("option");
        opt.value = JSON.stringify({ jar: m.jar, path: m.path, id: m.id, category: m.category });
        opt.textContent = `${m.display_name} (${m.jar.split("-")[0]})`;
        optGroup.appendChild(opt);
      });
      sel.appendChild(optGroup);
    });

    if (curVal && Array.from(sel.options).some((o) => o.value === curVal)) {
      sel.value = curVal;
    }
  }

  // Bootstrapping
  window.addEventListener("DOMContentLoaded", async () => {
    try {
      initThreePreview();
      bindInputEvents();
      bindModals();

      // Language Toggle
      el("btnLangToggle")?.addEventListener("click", () => {
        applyLanguage(state.language === "pt" ? "en" : "pt");
      });
      applyLanguage(state.language || "pt");

      // Keyboard shortcuts
      window.addEventListener("keydown", (e) => {
        if (e.ctrlKey && e.key === "z") {
          e.preventDefault();
          if (state.canUndo) el("btnUndo")?.click();
        } else if (e.ctrlKey && e.key === "y") {
          e.preventDefault();
          if (state.canRedo) el("btnRedo")?.click();
        } else if (e.ctrlKey && e.key === "s") {
          e.preventDefault();
          el("btnSaveJson")?.click();
        }
      });

      // Fetch state
      const stateData = await apiGet("/api/state");
      applyServerState(stateData);
      loadModAssets();
    } catch (err) {
      console.error("Erro na inicialização:", err);
      showToast(`Erro ao carregar estado: ${err.message}`, true);
    }
  });
})();
