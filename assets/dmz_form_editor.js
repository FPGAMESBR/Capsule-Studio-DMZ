(() => {
  "use strict";

  const csrfToken = document.body.dataset.csrfToken || "";

  // ==================== UNIVERSAL DECIMAL LOCALE ENGINE ('.' & ',' SAFE FOR EN & PT) ====================
  const _nativeParseFloat = Number.parseFloat;

  function normalizeLocaleDecimalString(raw) {
    if (typeof raw === "number") return Number.isFinite(raw) ? String(raw) : "";
    let s = String(raw ?? "").trim().replace(/\s+/g, "");
    if (!s) return "";
    const hasComma = s.includes(",");
    const hasDot = s.includes(".");
    if (hasComma && hasDot) {
      if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
        s = s.replace(/\./g, "").replace(",", ".");
      } else {
        s = s.replace(/,/g, "");
      }
    } else if (hasComma) {
      const parts = s.split(",");
      if (parts.length === 2) {
        s = `${parts[0]}.${parts[1]}`;
      } else {
        s = parts.join("");
      }
    }
    return s;
  }

  function parseLocaleFloat(raw) {
    if (typeof raw === "number") return raw;
    return _nativeParseFloat(normalizeLocaleDecimalString(raw));
  }

  // Shadow global parseFloat inside IIFE so every numeric read accepts both '.' and ',' seamlessly
  // while always producing pure IEEE-754 JS numbers (RFC 8259 JSON-safe with '.'!)
  function parseFloat(raw) {
    return parseLocaleFloat(raw);
  }

  function formatDecimalForLanguage(rawVal, lang = state?.language || "en") {
    if (rawVal === null || rawVal === undefined) return "";
    const rawStr = String(rawVal).trim();
    if (!rawStr) return "";
    const norm = normalizeLocaleDecimalString(rawStr);
    const num = _nativeParseFloat(norm);
    if (!Number.isFinite(num)) return rawStr;
    // Keep clean canonical decimal representation without scientific notation for normal ranges
    const canonical = String(num);
    return lang === "pt" ? canonical.replace(".", ",") : canonical;
  }

  const _nativeInputValueDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

  function upgradeDecimalInput(inp) {
    if (!inp || inp.nodeName !== "INPUT" || inp.dataset.decimalInput === "1") return;
    if (inp.type !== "number") return;
    const stepAttr = String(inp.getAttribute("step") || "").trim().toLowerCase();
    if (!stepAttr || (!stepAttr.includes(".") && stepAttr !== "any")) return;

    const minAttr = inp.getAttribute("min");
    const maxAttr = inp.getAttribute("max");
    const initVal = inp.value;

    inp.dataset.decimalInput = "1";
    inp.dataset.decStep = stepAttr;
    if (minAttr !== null) inp.dataset.decMin = minAttr;
    if (maxAttr !== null) inp.dataset.decMax = maxAttr;

    inp.type = "text";
    inp.setAttribute("inputmode", "decimal");
    inp.setAttribute("autocomplete", "off");
    inp.setAttribute("spellcheck", "false");

    if (_nativeInputValueDesc && _nativeInputValueDesc.get && _nativeInputValueDesc.set) {
      Object.defineProperty(inp, "value", {
        configurable: true,
        enumerable: true,
        get() {
          return _nativeInputValueDesc.get.call(this);
        },
        set(v) {
          const formatted = document.activeElement === this
            ? String(v ?? "")
            : formatDecimalForLanguage(v, state?.language || "en");
          _nativeInputValueDesc.set.call(this, formatted);
        },
      });
    }

    if (initVal !== "") {
      inp.value = initVal;
    }

    // Format visual separator cleanly on blur without changing numeric value
    inp.addEventListener("blur", () => {
      const raw = _nativeInputValueDesc ? _nativeInputValueDesc.get.call(inp) : inp.value;
      const trimmed = String(raw ?? "").trim();
      if (!trimmed) return;
      const num = parseLocaleFloat(trimmed);
      if (Number.isFinite(num) && _nativeInputValueDesc?.set) {
        _nativeInputValueDesc.set.call(inp, formatDecimalForLanguage(num, state?.language || "en"));
      }
    });

    // Preserve ArrowUp / ArrowDown step ergonomics like native number inputs
    inp.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const rawStep = inp.dataset.decStep === "any" ? 0.1 : parseLocaleFloat(inp.dataset.decStep || "0.1");
      const step = Number.isFinite(rawStep) && rawStep > 0 ? rawStep : 0.1;
      const stepDecimals = String(step).includes(".") ? String(step).split(".")[1].length : 0;
      const cur = parseLocaleFloat(inp.value);
      const base = Number.isFinite(cur) ? cur : 0;
      let next = base + (e.key === "ArrowUp" ? step : -step);
      if (inp.dataset.decMin !== undefined && inp.dataset.decMin !== "") {
        const minV = parseLocaleFloat(inp.dataset.decMin);
        if (Number.isFinite(minV)) next = Math.max(minV, next);
      }
      if (inp.dataset.decMax !== undefined && inp.dataset.decMax !== "") {
        const maxV = parseLocaleFloat(inp.dataset.decMax);
        if (Number.isFinite(maxV)) next = Math.min(maxV, next);
      }
      const rounded = Number(next.toFixed(Math.min(6, Math.max(stepDecimals, 4))));
      if (_nativeInputValueDesc?.set) {
        _nativeInputValueDesc.set.call(inp, formatDecimalForLanguage(rounded, state?.language || "en"));
      } else {
        inp.value = formatDecimalForLanguage(rounded, state?.language || "en");
      }
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  function reformatAllDecimalInputs(lang = state?.language || "en") {
    document.querySelectorAll('input[data-decimal-input="1"]').forEach((inp) => {
      if (document.activeElement === inp) return;
      const raw = _nativeInputValueDesc ? _nativeInputValueDesc.get.call(inp) : inp.value;
      if (String(raw ?? "").trim() === "") return;
      const num = parseLocaleFloat(raw);
      if (Number.isFinite(num) && _nativeInputValueDesc?.set) {
        _nativeInputValueDesc.set.call(inp, formatDecimalForLanguage(num, lang));
      }
    });
  }

  function initLocaleDecimalInputs() {
    document.querySelectorAll('input[type="number"]').forEach(upgradeDecimalInput);
    if (typeof MutationObserver === "function" && document.body) {
      const obs = new MutationObserver((mutations) => {
        for (const m of mutations) {
          m.addedNodes.forEach((node) => {
            if (!node || node.nodeType !== 1) return;
            if (node.nodeName === "INPUT" && node.type === "number") {
              upgradeDecimalInput(node);
            } else if (typeof node.querySelectorAll === "function") {
              node.querySelectorAll('input[type="number"]').forEach(upgradeDecimalInput);
            }
          });
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  const FORBIDDEN_OBJ_KEYS = new Set(["__proto__", "constructor", "prototype"]);
  const WINDOWS_RESERVED_NAMES = new Set([
    "con", "prn", "aux", "nul",
    "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9",
    "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
  ]);

  function isForbiddenObjectKey(key) {
    const low = String(key ?? "").trim().toLowerCase();
    if (!low) return false;
    if (FORBIDDEN_OBJ_KEYS.has(low)) return true;
    const stem = (low.endsWith(".json") ? low.slice(0, -5) : low).split(".")[0];
    return FORBIDDEN_OBJ_KEYS.has(stem) || WINDOWS_RESERVED_NAMES.has(stem);
  }

  function safeCssHexColor(value, fallback = "#38BDF8") {
    const s = String(value ?? "").trim();
    return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s) ? s : fallback;
  }

  // State Management
  const state = {
    appVersion: "2.5.1",
    catalog: null,
    source: "modpack",
    language: localStorage.getItem("capsule_lang") || "en",
    dirty: false,
    modifiedFormKeys: new Set(),
    canUndo: false,
    canRedo: false,
    modpackAvailable: true,
    dmzConfigDir: "",
    desktopJson: "",
    desktopJsonFormat: "pt",
    defaultDmzConfigDir: "",
    selectedRace: "all",
    selectedTree: "all",
    selectedFormKey: null,
    activeForm: null,
    dirtyFields: new Set(),
    activeTab: "stats",
    stagingDock: [],
    stagingOpen: false,
    stagingExpanded: false,
    stagingSearch: "",
    stagingRaceFilter: "all",
    stagingStatusFilter: "all",
    stagingGrouped: true,
    stagingCollapsedGroups: new Set(),
    stagingOverrides: {},
    stagingAllocSubsetIds: null,
    selectedSimStack: null,
    updateInfo: null,
    importSourcePath: "",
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
    disabledAddons: new Set(),
    activeAddons: new Set(["dragonminez"]),
    detectedAddons: new Set(["dragonminez"]),
    ultraZeroHpDrain: false,
    revampFormMitigation: null,
    balancePassiveFactors: {},
    balanceHumanAndroidTrees: new Set(["androidforms", "hellfusion", "majincells"]),
    balanceTierBenchmarks: {
      standard: [1.50, 1.90, 2.40, 3.05, 3.75, 4.30, 5.10, 6.10, 7.30, 8.80],
      revamp: [4.20, 5.80, 8.00, 12.80, 17.00, 19.50, 22.50, 26.00, 29.50, 34.00],
    },
    _tierScaleCache: null,
    simLastDefMult: 1.0,
    simLastStackDefMult: 1.0,
    simLastMasteryPct: 0,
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

  // ==================== STUDIO-ONLY ADDON VISIBILITY & UNIVERSAL SEARCH HELPERS ====================
  const CORE_DMZ_RACES = new Set(["saiyan", "human", "namekian", "frostdemon", "bioandroid", "majin", "glind"]);
  const DMZ_ULTRA_KNOWN_RACES = new Set([
    "angel", "bleach_hollow", "bleach_quincy", "cerealian", "demon", "fullbringer",
    "heeter", "jjk_sorcerer", "makaijin", "seiunjin", "sekhari", "shinjin",
    "soulreaper", "sphinxian", "taimujin", "tuffle", "yardrat", "shadowdragon",
  ]);
  const MANAGED_STUDIO_ADDONS = new Set(["dmzultra", "dmzsparking", "dmzrevamp", "dmz_passives_plus", "dmzlayers"]);
  const SHARED_EXPANSION_TREES = new Set([
    "biogodforms", "cellmax", "divineforms", "beastforms", "evildivineforms", "godforms",
    "friezabiodata", "frostgodforms", "piccolobiodata", "ultraego", "ultrainstinct", "giant",
  ]);
  const SHARED_EXPANSION_FORM_IDS = new Set([
    "supersaiyan4fp", "supersaiyan4lb", "ssjlegendary3", "ssjlegendary4",
  ]);

  function normalizeSearchText(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function matchesSearchQuery(haystack, query) {
    const cleanQ = normalizeSearchText(query).trim();
    if (!cleanQ) return true;
    const normHay = normalizeSearchText(haystack);
    const tokens = cleanQ.split(/\s+/).filter(Boolean);
    return tokens.every((tok) => normHay.includes(tok));
  }

  function normalizeStudioAddonId(raw) {
    let s = String(raw || "").trim().toLowerCase();
    s = s.replace(/^.*[\\/]/, "").replace(/\.jar(\.disabled)?$/, "");
    s = s.split(/[-.]\d/)[0].replace(/^[_-\s]+|[_-\s]+$/g, "");
    if (s.includes("passives")) return "dmz_passives_plus";
    if (s.includes("sparking")) return "dmzsparking";
    if (s.includes("ultra")) return "dmzultra";
    if (s.includes("revamp")) return "dmzrevamp";
    if (s.includes("layer")) return "dmzlayers";
    if (s === "dragonminez" || s === "dmz" || s.includes("core") || s === "custom form" || s === "custom") return "dragonminez";
    return s;
  }

  function isAddonActiveInStudio(modIdOrSource) {
    const norm = normalizeStudioAddonId(modIdOrSource);
    if (!norm || norm === "dragonminez") return true;
    if (state.disabledAddons instanceof Set && state.disabledAddons.has(norm)) return false;
    if (MANAGED_STUDIO_ADDONS.has(norm)) {
      return state.activeAddons instanceof Set && state.activeAddons.has(norm);
    }
    return true;
  }

  function isAddonDisabledInStudio(modIdOrSource) {
    return !isAddonActiveInStudio(modIdOrSource);
  }

  function isRaceHiddenByDisabledAddons(raceId, raceObj = null) {
    const rid = String(raceId || "").toLowerCase();
    if (!rid || CORE_DMZ_RACES.has(rid)) return false;
    if (raceObj && raceObj._custom_race) return false;
    if (DMZ_ULTRA_KNOWN_RACES.has(rid) || rid.startsWith("bleach_") || rid.startsWith("jjk_")) {
      return !isAddonActiveInStudio("dmzultra");
    }
    return false;
  }

  function isFormHiddenByDisabledAddons(formObj) {
    if (!formObj) return false;
    const origin = String(formObj.addon_origem || formObj.source_addon || "").trim();
    if (!origin) return false;
    const norm = normalizeStudioAddonId(origin);
    if (norm === "dragonminez") return false;
    if (isAddonActiveInStudio(norm)) return false;
    // Trees & forms shared by DMZ Sparking and DMZ Ultra remain visible when Sparking is active
    if (norm === "dmzultra" && isAddonActiveInStudio("dmzsparking")) {
      const tree = String(formObj.arvore || formObj.grupo || "").replace(/\.json$/i, "").toLowerCase();
      const fid = String(formObj.id || "").toLowerCase();
      if (SHARED_EXPANSION_TREES.has(tree) || SHARED_EXPANSION_FORM_IDS.has(fid)) {
        return false;
      }
    }
    return true;
  }

  function applyStudioAddonVisibility() {
    const ultraActive = isAddonActiveInStudio("dmzultra");
    const revampActive = isAddonActiveInStudio("dmzrevamp");
    const plusActive = isAddonActiveInStudio("dmz_passives_plus");

    // 1. Visual & 3D Tab: DMZ Ultra VolumeAuras option & quick preset button
    const auraSel = el("visAuraStyle");
    if (auraSel) {
      const ultraOpt = auraSel.querySelector('option[value="dmzultra"]');
      if (ultraOpt) {
        ultraOpt.hidden = !ultraActive;
        ultraOpt.disabled = !ultraActive;
      }
      if (!ultraActive && auraSel.value === "dmzultra") {
        auraSel.value = "dragonminez";
      }
    }
    document.querySelectorAll('.btn-aura-preset[data-aura-style="dmzultra"]').forEach((btn) => {
      btn.style.display = ultraActive ? "" : "none";
    });

    // 2. Stats & BP Tab: SKP vs DMZRevamp SPD label
    const lblSkp = el("lblMultSkp");
    if (lblSkp) {
      lblSkp.textContent = revampActive
        ? tr("Strike Power / SPD (SKP)", "Poder de Golpe / SPD (SKP)")
        : tr("Strike Power (SKP)", "Poder de Golpe (SKP)");
    }

    // 3. Passives & FX Tab: header + dynamic racialSkill dropdown
    const rTitle = el("inspRacialPassiveTitle");
    if (rTitle) {
      const parts = ["DragonMineZ 2.2.1"];
      if (plusActive) parts.push("DMZPassives+");
      if (revampActive) parts.push("DMZRevamp");
      rTitle.textContent = tr(
        `1. RACIAL PASSIVE (${parts.join(" · ")})`,
        `1. PASSIVA RACIAL (${parts.join(" · ")})`
      );
    }
    if (typeof populateInspectorRacialSkill === "function" && state.selectedRace) {
      populateInspectorRacialSkill(state.selectedRace);
    }

    // 4. Passives Studio Modal tabs, title & cards
    const dialog = el("passivesModal");
    if (dialog) {
      const pTitle = el("passivesModalTitle");
      if (pTitle) {
        const parts = ["DragonMineZ 2.2.1"];
        if (plusActive) parts.push("DMZPassives+");
        if (ultraActive) parts.push("DMZUltra");
        if (revampActive) parts.push("DMZRevamp");
        pTitle.textContent = tr(
          `Passives Studio (${parts.join(" · ")})`,
          `Studio de Passivas (${parts.join(" · ")})`
        );
      }
      const plusBtn = dialog.querySelector('.passives-tab-btn[data-ptab="passivesplus"]');
      const ultraBtn = dialog.querySelector('.passives-tab-btn[data-ptab="linepassives"]');
      const ultraCard = el("passivesUltraCard");
      const revampCard = el("passivesRevampCard");
      if (plusBtn) plusBtn.style.display = plusActive ? "" : "none";
      if (ultraCard) ultraCard.style.display = ultraActive ? "" : "none";
      if (revampCard) revampCard.style.display = revampActive ? "" : "none";
      if (ultraBtn) ultraBtn.style.display = (ultraActive || revampActive) ? "" : "none";
      if (!plusActive && el("passivesTabPlus")?.classList.contains("active")) {
        dialog.querySelector('.passives-tab-btn[data-ptab="races"]')?.click();
      }
      if (!ultraActive && !revampActive && el("passivesTabUltra")?.classList.contains("active")) {
        dialog.querySelector('.passives-tab-btn[data-ptab="races"]')?.click();
      }
    }
  }

  // ==================== INTERNATIONALIZATION (I18N) ====================
  function tr(enText, ptText) {
    return state.language === "pt" ? ptText : enText;
  }

  const I18N = {
    pt: {
      app_title: "Capsule Studio",
      btn_undo: "Desfazer",
      btn_redo: "Refazer",
      btn_save_json: "Salvar JSON",
      btn_save_connect: "Salvar e Conectar",
      btn_config_folder: "Pastas",
      btn_reload: "Recarregar",
      btn_addons: "Addons",
      btn_backups: "Backups",
      btn_batch: "Balancear em Lote",
      btn_share: "Exportar",
      btn_import: "Importar",
      btn_passives: "Passivas",
      folder_strip_label: "Modpack:",
      race_scope_label: "Raça:",
      btn_reorder: "Ordem",
      btn_organize_tiers: "T1-T10",
      btn_add_form: "+ Nova Forma",
      stats_calc_title: "STATUS",
      lbl_str: "Força (STR)",
      lbl_spd: "Golpe / SPD no Jogo (SKP)",
      lbl_def: "Resistência (RES / DEF)",
      lbl_vit: "Vitalidade (VIT)",
      lbl_pwr: "Poder de Ki (PWR)",
      lbl_ene: "Energia / Ki (ENE)",
      lbl_skp: "Vel. Movimento (speedMultiplier)",
      lbl_stm: "Estamina (STM)",
      lbl_atk_spd: "Velocidade de Ataque",
      hp_label: "HP",
      ki_label: "KI",
      stm_label: "STM",
      tab_stats: "Status & BP",
      tab_visual: "Aparência & 3D",
      tab_passives: "Passivas & Efeitos",
      tab_reqs: "Requisitos & Sagas",
      sec_tp_title: "1. PROGRESSÃO & CUSTO EM PONTOS DE TREINO (TP)",
      sec_mult_title: "2. MULTIPLICADORES DE STATUS (BP)",
      sec_internal_combat: "PARÂMETROS INTERNOS DE COMBATE (AVANÇADO)",
      sec_drains_title: "3. DRENOS (/S) & EMPILHAMENTO (STACK)",
      sec_mastery_title: "4. MAESTRIA DA FORMA",
      sec_modeling_title: "1. MODELAGEM 3D & CABELOS (BLOCKBENCH / GECKOLIB)",
      sec_colors_title: "2. PALETA DE CORES & TEXTURAS",
      sec_fx_title: "3. EFEITOS ESPECIAIS & PARTÍCULAS EM TEMPO REAL",
      sec_racial_passive: "1. PASSIVA RACIAL (DragonMineZ 2.2.1)",
      sec_mob_effects: "2. EFEITOS PASSIVOS DA FORMA (mobEffects — DMZ 2.2.1)",
      sec_shared_mastery: "3. MAESTRIA COMPARTILHADA & CUSTOS DE ITENS (DMZ 2.2.1)",
      sec_reqs_title: "REQUISITOS DE DESBLOQUEIO & ASCENSÃO",
      move_form_label: "Mover ou Clonar esta Forma:",
      lbl_stage_quick: "Estágio:",
      btn_move: "Mover Forma",
      btn_clone: "Duplicar / Clonar",
      btn_delete: "Excluir Forma",
      staging_dock_title: "Gaveta de Importados",
      staging_hint: "Filtre, ajuste Raça / .json ou aloque grupos inteiros em 1 clique (vazio = customforms.json)",
      staging_awaiting: "Formas aguardando alocação:",
      btn_allocate_all: "Alocar Tudo",
      btn_clear_dock: "Limpar Gaveta",
      btn_staging_expand: "Expandir",
      btn_staging_compact: "Compactar",
      btn_staging_grouped: "Agrupado",
      ph_staging_search: "Buscar forma, ID, raça ou .json...",
      staging_status_all: "Todas",
      staging_bulk_conflict_ph: "Conflito (visíveis)...",
      opt_staging_conflict_merge: "Todas: Mesclar",
      opt_staging_conflict_overwrite: "Todas: Substituir",
      opt_staging_conflict_rename: "Todas: Renomear",
      opt_staging_conflict_skip: "Todas: Ignorar",
      staging_footer_tip: "Dica: Arraste qualquer forma para uma árvore à esquerda, aloque um grupo .json inteiro ou pressione Esc para fechar.",
      btn_edit_race: "Editar Raça",
      btn_line_gen: "Gerar Linha",
      btn_copy_share_code: "Copiar Código (CS1)",
      sec_dmz221_layers: "4. Camadas Nativas DMZ 2.2.1, Cabelo Forçado & Animação",
      lbl_transf_anim: "Animação de Transformação",
      lbl_dmz_aura_type: "Tipo de Aura DMZ (auraType)",
      lbl_forced_hair_code: "Código de Cabelo Forçado (forcedHairCode)",
      lbl_keep_head_bones: "Manter Ossos da Cabeça Base",
      lbl_extra_form_layer: "Camada Extra da Forma (extraFormLayer)",
      lbl_extra_form_color: "Cor da Camada Extra",
      lbl_extra_aura_layer: "Camada Extra de Aura (-1=off)",
      lbl_extra_aura_type: "Tipo da Aura Extra",
      lbl_extra_aura_color: "Cor da Aura Extra",
      nr_adv_summary: "Padrões Avançados de character.json (Cores 2/3, Olhos, Tipos, Head Bones)",
      edit_race_title: "Estúdio de Raça (character.json & stats.json)",
      edit_race_desc: "Edite visual padrão, estilo da aura 3D, status base, scalings e multiplicadores de TP de qualquer raça (com backup e restauração em 1 clique).",
      rtab_char: "Visual & Identidade (character.json)",
      rtab_aura3d: "Estilo Aura 3D (aura3DStyle)",
      rtab_stats: "Status Base & Scaling (stats.json)",
      btn_backup_race: "Backup Raça",
      btn_restore_race: "Restaurar Backup",
      btn_save_race_cfg: "Salvar Config da Raça",
      line_gen_title: "Gerador de Linha de Transformações (2–10 Estágios)",
      line_gen_desc: "Gere uma árvore completa em 1 clique com multiplicadores, TP, drenos e degradê de cores interpolados.",
      line_gen_preview_title: "Prévia da Progressão ao Vivo",
      btn_generate_line: "Gerar Linha de Formas",
      er_lbl_balance_status: "Equilíbrio de Poder:",
      wz_power_presets: "Tier Rápido:",
      wz_visual_presets: "Visual Rápido:",
      reorder_modal_title: "Reorganizar Ordem & Níveis de Habilidade",
      reorder_modal_desc: "Arraste ou use as setas para reposicionar itens e ajustar a progressão.",
      export_modal_title: "Exportar & Compartilhar Formas (JSON)",
      export_modal_desc: "Selecione exatamente quais raças, árvores ou estágios deseja empacotar em JSON.",
      import_modal_title: "Importador Universal de Formas & Raças",
      import_modal_desc: "Carregue um arquivo .json (pacote Capsule Studio ou forma nativa DragonMineZ), ou cole JSON / um Código CS1:... abaixo para verificar IDs e importar.",
      settings_title: "Selecionar Pasta do Modpack ou Arquivo JSON",
      settings_desc: "Defina a pasta config/dragonminez do seu Modpack ou o arquivo JSON de catálogo.",
      lbl_modpack_path: "Pasta do Modpack / Config DragonMineZ",
      lbl_json_path: "Arquivo .JSON de Transformações",
      ph_modpack_path: "Em branco — clique em Procurar Pasta...",
      ph_json_path: "Em branco — clique em Procurar JSON...",
      btn_browse_folder: "Procurar Pasta...",
      btn_browse_json: "Procurar JSON...",
      btn_clean_paths: "Limpar Caminhos",
      settings_detected_title: "Pastas & Arquivos Detectados no PC (1 Clique para Selecionar)",
      settings_searching: "Procurando instâncias e arquivos...",
      btn_choose_folder: "Escolher Pasta",
      btn_open_mods: "Abrir Pasta Mods",
      btn_reload_mods: "Recarregar Mods",
      btn_open_backups_dir: "Abrir Pasta de Backups (.zip)",
      btn_apply: "Aplicar",
      btn_front: "Frente",
      btn_back: "Costas",
      btn_rotate: "Girar",
      btn_aura_toggle: "Aura: ON",
      btn_reset_cam: "Reset",
      btn_scale: "Escalar",
      inspector_empty_title: "Nenhuma Forma Selecionada",
      inspector_empty_desc: "Selecione uma transformação na árvore à esquerda para editar seus multiplicadores, drenos e visual 3D.",
      modal_addons_title: "Gerenciador de Addons & Mods DMZ",
      modal_addons_desc: "Escolha quais addons DMZ detectados ficam ativos dentro do Capsule Studio. Nunca modifica ou renomeia arquivos .jar no seu modpack.",
      btn_canonical: "Auto-Bal.",
      btn_apply_batch: "Aplicar Operação em Lote",
      btn_apply_smart_balance: "Aplicar Smart Auto-Balance",
      batch_studio_title: "Smart Auto-Balance & Estúdio em Lote",
      batch_studio_desc: "Recalibre multiplicadores, drenos, maestria e TP com o motor em 3 camadas ou aplique regras manuais.",
      tab_smart_balance: "Smart Auto-Balance",
      tab_manual_rules: "Regras Manuais / Custom (7)",
      sb_sec_layers: "Perfil Componível em 3 Camadas",
      btn_sb_autodetect: "Auto-Detectar Recomendado",
      lbl_sb_roster: "1. Pack de Conteúdo / Roster",
      opt_sb_roster_vanilla: "Vanilla Core (DMZ 2.2.1)",
      opt_sb_roster_sparking: "DMZ: Sparking (v1.5.1)",
      opt_sb_roster_ultra: "DMZ: Ultra (v0.7.0)",
      opt_sb_roster_custom: "Híbrido / Pack Custom",
      lbl_sb_overhaul: "2. Overhaul de Combate",
      opt_sb_overhaul_standard: "Curva Padrão DMZ (MaxMastery 1,15x)",
      opt_sb_overhaul_revamp: "DMZ Revamp 2.2.4 (MaxMastery 1,00x)",
      lbl_sb_difficulty: "3. Perfil de Dificuldade",
      opt_sb_diff_challenging: "Desafiador & Justo (Recomendado)",
      opt_sb_diff_hardcore: "Hardcore Tático (-10% Status, +20% Dreno)",
      opt_sb_diff_fantasy: "Power Fantasy Equilibrado (+15% Status, -20% Dreno)",
      lbl_sb_minor_races: "Normalizar Raças Menores / Crossover (Paridade Endgame)",
      lbl_sb_scope: "Escopo:",
      opt_sb_scope_all: "Todas as Formas Visíveis",
      opt_sb_scope_current: "Raça Selecionada Atual",
      opt_sb_scope_universal: "Apenas Universais & Stack",
      opt_sb_scope_manual_checked: "Formas Marcadas (Aba Manual)",
      btn_sb_refresh_preview: "Atualizar Preview",
      sb_sec_preview: "Preview de Diff (Antes → Depois)",
      ph_sb_preview_search: "Filtrar formas no preview...",
      opt_sb_alert_all: "Todas as Formas",
      opt_sb_alert_any: "Apenas com Alertas",
      th_sb_race_form: "Raça / Forma",
      th_sb_tier: "Tier",
      th_sb_avg_mult: "Mult Médio (Antes → Depois)",
      th_sb_eff_power: "Poder Efetivo (Antes → Depois)",
      th_sb_ki_drain: "Dreno Ki",
      th_sb_mastery: "MaxMastery",
      th_sb_tp: "Custo TP",
      batch_sec1_title: "1. Filtro de Raça & Seleção de Transformações",
      batch_sec1_hint: "Desmarque as formas que não deseja alterar",
      lbl_batch_race: "Raça / Escopo",
      lbl_batch_search: "Filtrar na Lista de Formas",
      lbl_batch_rule: "Tipo de Regra",
      ph_batch_search: "Buscar por nome ou ID...",
      opt_batch_scope_all: "Todas as Raças + Universais",
      opt_batch_scope_universal: "Apenas Formas Universais & Stack",
      opt_batch_scope_current: "Escopo Atual Selecionado na Lateral",
      opt_tier_all: "Todos os Tiers",
      opt_tier_early: "Tiers 1-3 (Iniciais)",
      opt_tier_mid: "Tiers 4-6 (Místicos/God)",
      opt_tier_high: "Tiers 7-8 (Divinos Avançados)",
      opt_tier_endgame: "Tiers 9-10 (Endgame)",
      opt_rule_hier: "1. Teto Hierárquico por Tiers (Legado / Ajuste Fino)",
      opt_rule_simple: "2. Escala Multiplicativa Direta (Simple Scale)",
      opt_rule_risk: "3. Risco & Recompensa (+Bônus de Status, +Dreno de Ki/Stamina)",
      opt_rule_cap: "4. Teto Rígido Individual ou de Soma (Impossible Cap)",
      opt_rule_tp: "5. Recalcular Custo de TP por Poder (Progression Economy)",
      opt_rule_drain: "6. Normalização de Drenos de Ki (Sustainable Combat)",
      opt_rule_spec: "7. Especialização de Classe (Berserker, Ki Master, Tanque, Speedster)",
      batch_sec2_title: "2. Escolha da Regra de Balanceamento",
      diff_modal_title: "Revisar Alterações (Diff Visual)",
      diff_modal_desc: "Compare as edições da sessão com o estado original do Modpack antes de gravar no disco.",
      diff_atomic_note: "Gravação atômica via .tmp com backup ZIP em backups/ e atualização do .dmzultra_hash.",
      btn_confirm_diff: "Confirmar e Gravar no Modpack",
      btn_back_no_save: "Voltar sem Salvar",
      integrity_modal_title: "Diagnóstico de Integridade do Modpack",
      integrity_modal_desc: "Verificação automática de referências órfãs, sagas ausentes e colisões de ID.",
      unsaved_changes: "Não salvo",
      lbl_sim_mastery: "Maestria:",
      lbl_sim_stack: "Stack",
      btn_sim_reset: "R",
      btn_restore_original: "Restaurar Original",
      search_placeholder: "Filtrar grupos e estágios...",
      lbl_tp_cost: "Custo de TP (-1 = Shenron/Priceless, 0 = Inato)",
      lbl_skill_lvl: "Nível na Habilidade (Slot)",
      btn_free_0: "Grátis (0)",
      lbl_buy_master: "Exigir Compra em Mestre (buyFromMaster)",
      lbl_master_teaches: "Mestre que Ensina:",
      opt_no_master: "— Nenhum mestre vinculado —",
      lbl_dr_ki: "Dreno Ki (/s)",
      lbl_dr_stm: "Dreno Estamina (/s)",
      lbl_dr_hp: "Dreno Vida (/s)",
      lbl_dr_stm_hit: "Mult. Estamina por Golpe",
      lbl_dr_stack_mult: "Mult. Dreno ao Empilhar",
      lbl_stackable: "Permitir Empilhar com Kaioken/Buffs (formStackable)",
      lbl_mst_max: "Maestria Máxima",
      lbl_mst_instant: "Maestria p/ Transf. Instantânea",
      lbl_mst_dealt: "Ganho por Golpe Dado",
      lbl_mst_rcv: "Ganho por Dano Recebido",
      lbl_mst_passive: "Ganho Passivo (a cada 5s)",
      lbl_mst_cost_mult: "Mult. Custo na Maestria Máx.",
      lbl_mst_stat_mult: "Mult. Status na Maestria Máx.",
      lbl_hair_type: "Modelo de Cabelo (hairType / HairPresets)",
      lbl_model_type: "Modelo de Corpo (modelType)",
      opt_model_player: "Padrão Steve / Player (64x64)",
      opt_model_slim: "Esbelto / Alex (Braços 3px)",
      opt_model_giant: "Gigante (Escala 1.8x - 2.5x)",
      opt_model_buff: "Musculoso / Buff (Grau 3)",
      lbl_aura_style: "Estilo de Aura 3D (Shaders Volumétricos Reais)",
      opt_aura_ultra: "3D VolumeAuras (DMZ Ultra 0.7.0)",
      opt_aura_dmz: "3D Aura (DragonMineZ 2.2.1)",
      btn_aura_ultra: "Ultra 3D",
      btn_aura_dmz: "DMZ 3D",
      lbl_model_scale: "Escala do Modelo",
      lbl_emissive: "Brilho Emissivo (emissive)",
      lbl_mod_geo: "Modelo 3D Real dos Mods (.geo.json GeckoLib)",
      opt_auto_geo: "(Automático da Raça / Modelo .geo.json Real)",
      lbl_skin_variant: "Skin / Textura da Raça (.png Real)",
      opt_auto_skin: "(Skin Oficial da Raça + Olhos .png)",
      lbl_quick_palette: "Paleta Rápida DB:",
      chip_legendary: "Lendário",
      lbl_aura_color: "Cor da Aura",
      lbl_hair_primary: "Cabelo Primário",
      lbl_hair_secondary: "Cabelo Secundário (Mechas)",
      lbl_skin_color: "Cor da Pele",
      lbl_eye_left: "Olho Esquerdo",
      lbl_eye_right: "Olho Direito",
      lbl_sparks_fx: "Ativar Raios Elétricos (Sparks FX)",
      lbl_sparks_color: "Cor dos Raios",
      lbl_sparks_density: "Densidade de Raios",
      opt_spark_low: "Baixa (SSJ2 Sutil)",
      opt_spark_med: "Média (Padrão SSJ2/SSJ3)",
      opt_spark_high: "Alta (Tempestade / Beast)",
      lbl_cloak_fx: "Ativar Manto de Ki (Ki Cloak / Ultra Instinct)",
      lbl_cloak_color: "Cor do Manto",
      lbl_cloak_opacity: "Opacidade do Manto",
      lbl_outline_fx: "Ativar Contorno Shader 3D (OutlineShader — DragonMineZ 2.2.1)",
      lbl_outline_mode: "Modo de Cor do Outline",
      lbl_outline_thick: "Espessura (thickness)",
      lbl_outline_primary: "Cor Primária Outline",
      lbl_outline_secondary: "Cor Secundária Outline",
      lbl_outline_fire: "Fogo Animado no Contorno (fireEffect)",
      btn_passives_studio: "Abrir Studio de Passivas (TOML)",
      lbl_racial_skill: "racialSkill da Raça Atual (character.json)",
      hint_select_race_passive: "Selecione uma raça para editar sua passiva racial.",
      lbl_add_effect: "Adicionar Efeito de Poção / Passiva",
      ph_custom_effect: "ou ID custom (ex: dmzrevamp:...)",
      lbl_amplifier: "Amplifier (0=Nv1)",
      btn_add_effect: "+ Adicionar Efeito",
      lbl_share_with: "Compartilha Maestria Com (shareMasteryWith)",
      lbl_share_mult: "Multiplicador (shareMasteryMultiplier)",
      btn_pick_forms: "Escolher...",
      btn_browse_items: "Buscar Itens...",
      modal_item_picker_title: "Seletor de Itens — Minecraft & DragonMineZ",
      modal_item_picker_sub: "Pesquise e selecione qualquer item registrado ou tag Forge para custos de Ativação / Manutenção.",
      ph_item_picker_search: "Pesquisar por nome ou ID (ex.: senzu, dragon_ball, diamond)...",
      lbl_dmz_vanilla_only: "Só DMZ & Vanilla",
      modal_share_mastery_title: "Escolher Formas para Maestria Compartilhada",
      modal_share_mastery_sub: "Selecione as formas desta raça que também ganharão maestria ao treinar a forma ativa.",
      ph_filter_forms: "Filtrar formas...",
      hint_no_item_costs: "Nenhum custo de item configurado nesta forma.",
      lbl_req_dmz_lvl: "Nível Mínimo DMZ",
      lbl_req_tree_lvl: "Nível na Árvore (Tree Level)",
      lbl_req_saga: "Saga Obrigatória",
      ph_req_saga: "ex: frieza_saga",
      lbl_req_prev: "Forma Prévia Obrigatória",
      ph_req_prev: "ex: supersaiyan",
      lbl_req_incompat: "Formas Incompatíveis (Não podem coexistir)",
      opt_add_incompat: "+ Adicionar forma incompatível...",
      add_sec1_title: "Assistente de Nova Transformação",
      wizard_title: "Assistente de Nova Transformação",
      wizard_desc: "Crie uma nova transformação passo a passo: identidade, balanceamento, visual e requisitos.",
      wz_step1: "1. Identidade",
      wz_step2: "2. Status & Drenos",
      wz_step3: "3. Visual & FX",
      wz_step4: "4. Requisitos",
      lbl_wz_race: "Raça Alvo",
      lbl_wz_tree: "Árvore / Grupo",
      lbl_wz_form_id: "ID Técnico da Forma (slug minúsculo único)",
      ph_wz_form_id: "ex: super_kaioken_grade2",
      lbl_wz_form_name: "Nome Visível no Jogo",
      ph_wz_form_name: "ex: Super Kaioken Grau 2",
      lbl_wz_tp: "Custo de TP",
      lbl_wz_hair_type: "Tipo de Cabelo",
      lbl_wz_aura_hex: "Cor da Aura (Hex)",
      lbl_wz_hair_hex: "Cor do Cabelo (Hex)",
      opt_no_saga: "— Nenhuma saga exigida —",
      opt_no_prev: "— Nenhuma forma prévia exigida —",
      btn_back_step: "Voltar",
      btn_cancel: "Cancelar",
      btn_next: "Próximo",
      btn_wz_finish: "Criar e Abrir no Editor",
      btn_close: "Fechar",
      th_status: "Status",
      th_form: "Transformação",
      th_race_tree: "Raça / Árvore",
      th_changes: "Alterações Detectadas (Antes -> Depois)",
      th_mod_name: "Nome do Mod",
      th_version: "Versão",
      th_author: "Autor",
      th_file: "Arquivo",
      th_size: "Tamanho",
      import_file_badge: "ARQUIVO JSON",
      import_click_select: "Clique para selecionar um arquivo .json",
      import_drag_drop: "ou arraste e solte o arquivo .json aqui",
      import_or_paste: "OU COLE JSON OU CÓDIGO CS1",
      lbl_json_code: "JSON ou Código de Compartilhamento (CS1:...):",
      ph_import_json: "Cole aqui o JSON de transformações, arquivo nativo do DMZ ou um código curto CS1:... do Discord...",
      btn_paste_share_code: "Colar Código (CS1)",
      btn_parse_import: "Analisar e Pré-visualizar Formas",
      new_race_desc: "Gera character.json, stats.json e forms/ ao Aplicar para a nova raça funcionar no jogo. O preview 3D atualiza ao vivo.",
      nr_lbl_stats_base: "Base de Status:",
      nr_sec_identity: "1. Identidade da Raça & Modelo Base",
      nr_sec_colors: "2. Cores Padrão da Raça (Preview 3D ao Vivo)",
      nr_sec_appearance: "3. Passiva Racial & Aparência Padrão (Criador de Personagem)",
      nr_footer_hint: "Depois de criar, você pode ajustar a Aura 3D e os Status detalhados em Editar Raça.",
      btn_create_race_confirm: "Criar Raça",
      lbl_import_dest: "Destino das formas importadas:",
      opt_import_staging: "Gaveta de Importados (Staging Dock) — recomendado (permite inspecionar e alocar uma a uma)",
      btn_confirm_import: "Confirmar Importação",
      btn_select_all: "Selecionar Tudo",
      btn_deselect_all: "Desmarcar Tudo",
      btn_expand_all: "Expandir Tudo",
      btn_collapse_all: "Recolher Tudo",
      btn_invert: "Inverter",
      btn_copy_clip: "Copiar Código (Clipboard)",
      btn_export_file: "Exportar Arquivo (.json)",
      tab_reorg_stages: "Estágios do Grupo",
      tab_reorg_groups: "Grupos Principais (Linhas de Forma)",
      btn_auto_tier: "Auto-Ordenar T1-T10",
      lbl_reorg_seq: "Atualizar unlockOnSkillLevel sequencialmente (1, 2, 3...)",
      lbl_reorg_chain: "Encadear forma anterior sequencialmente (formRequisite)",
      btn_save_order: "Salvar Nova Ordem",
      passives_modal_title: "Studio de Passivas do Modpack (DMZPassives+ · DMZUltra · DMZRevamp)",
      passives_modal_desc: "Edite racialSkill por raça (character.json), parâmetros de dmzpassivesplus-common.toml e [linepassives] em dmzultra-common.toml.",
      ptab_races: "1. Passivas Raciais (character.json)",
      ptab_plus: "2. DMZPassives+ (TOML)",
      ptab_ultra: "3. DMZUltra [linepassives] & Revamp",
      revamp_ref_title: "DMZRevamp 2.2.4 — Referência de Passivas de Classe Customizadas",
      btn_save_passives: "Salvar Config de Passivas",
      btn_rescan: "Reescanear",
      lbl_item_cost_type: "Tipo de Custo",
      opt_cost_trigger: "Ativação (triggerItemCosts)",
      opt_cost_duration: "Manutenção (durationItemCosts)",
      lbl_item_cost_id: "ID / Tag do Item",
      ph_item_cost_id: "ex: dragonminez:senzu_bean",
      lbl_item_consume: "Consumir",
      btn_add_item_cost: "+ Adicionar Item",
      opt_req_type_all: "Exigir Todas (all)",
      opt_req_type_any: "Qualquer Uma (any)",
      sec_reqs_mastery_title: "Desbloqueios por Maestria & Outro Mundo (DMZ 2.2.1)",
      lbl_req_unlock_mastery: "Desbloquear na Maestria (unlockOnMastery)",
      lbl_req_stack_mastery: "Empilhar na Maestria (stackOnMastery)",
      lbl_req_otherworld_drain: "Dreno Outro Mundo c/ Maestria",
      lbl_req_free_mastery: "Transf. Grátis na Maestria",
      lbl_import_scope: "O que Importar",
      opt_scope_all: "Tudo (Raças + Transformações)",
      opt_scope_forms: "Apenas Transformações",
      opt_scope_races: "Apenas Raças (Criar / Atualizar Raças)",
      opt_import_direct: "Aplicar / Dar Merge Diretamente no Catálogo",
      lbl_conflict_policy: "Quando Já Existir o Mesmo ID / .json",
      opt_conflict_merge: "Dar Merge Apenas nas Categorias Marcadas",
      opt_conflict_overwrite: "Sobrescrever Existente",
      opt_conflict_skip: "Ignorar / Manter Existente",
      opt_conflict_rename: "Manter Ambos (Renomear Importado)",
      lbl_target_json_name: "Nome do Arquivo .json Alvo",
      ph_customforms_json: "customforms.json",
      lbl_import_race_override: "Raça de Destino (Opcional)",
      opt_keep_origin_race: "— Manter IDs Originais das Raças do Arquivo —",
      lbl_new_race_name: "ID / Nome da Nova Raça",
      ph_new_race_name: "ex: demon_clan",
      lbl_create_missing_races: "Criar abas de novas raças automaticamente se não existirem",
      lbl_merge_sections: "Merge Granular — Escolha o que Importar/Mesclar:",
      btn_preset_all: "Tudo",
      btn_preset_stats_only: "Só Atributos (Manter Visual)",
      btn_preset_visual_only: "Só Visual",
      msec_stats: "Atributos & Multiplicadores (BP)",
      msec_progression: "Custo TP & Nível de Skill",
      msec_drains: "Drenos & Maestria",
      msec_visual: "Visual & 3D (Cabelo/Aura/Cores)",
      msec_passives: "Passivas & Custos de Itens",
      msec_reqs: "Requisitos & Sagas",
      msec_race_defs: "Defaults & Passiva da Raça",
      alloc_all_title: "Alocar Todas as Formas da Gaveta",
      alloc_all_desc: "Escolha entre alocar nos IDs originais de Raça/.json ou agrupar tudo em uma Raça alvo / customforms.json, com controle de conflitos e Merge.",
      lbl_alloc_mode: "1. Destino da Alocação em Massa",
      opt_alloc_preserve: "Preservar IDs Originais de Raça & .json (cada forma vai para sua Raça/árvore original)",
      opt_alloc_single: "Alocar Tudo em uma Raça & .json Único (padrão: customforms.json)",
      lbl_target_race: "Raça de Destino",
      btn_confirm_alloc_all: "Alocar Tudo Agora",
      btn_new_race: "+ Raça",
      lbl_sim_stack_short: "Stack",
      lbl_tp_cost_clean: "Custo de TP",
      sec_custom_model_title: "Modelo 3D Customizado (customModel no Jogo)",
      btn_browse_models: "Escolher Modelo 3D...",
      sec_reqs_level_saga: "1. Nível & Saga da História",
      sec_reqs_forms_title: "2. Forma Prévia & Incompatibilidades",
      lbl_wz_custom_model: "Modelo 3D do Personagem (Opcional — customModel)",
      btn_choose_model: "Escolher Modelo 3D...",
      hint_wz_custom_model: "Abre modelos por categoria filtrados pela raça escolhida, com liberdade para escolher qualquer outro.",
      btn_import_browse_link: "Escolher Arquivo .JSON (Vincular p/ Salvar)",
      lbl_link_import_json: "Vincular este .json para que Salvar JSON (Ctrl+S) salve direto nele",
      hint_import_manual_link: "Caminho do arquivo arrastado não foi detectado automaticamente. Vincule para salvar com Ctrl+S:",
      btn_import_link_path: "Vincular Caminho...",
      model_picker_title: "Seletor de Modelo 3D (customModel DMZ)",
      btn_select_model: "Selecionar Modelo",
      clone_modal_title: "Clonar Transformação",
      new_race_title: "Criar Nova Raça Customizada (DragonMineZ 2.2.1)",
      sim_stack_modal_title: "Escolher Forma Stack para Simulação",
      syncing_state: "Sincronizando...",
      btn_new_form_clear: "+ Nova Forma",
      btn_new_race_clear: "+ Nova Raça",
      btn_batch_clear: "Balancear em Lote",
      opt_no_mission: "— Missão —",
      diff_realism_notice: "Aviso — Realism Mode (DragonMineZ): Se você ativar o Realism Mode (\"Inimigos mais fortes, menos TP\") ao criar um mundo novo, o DragonMineZ sobrescreve automaticamente os arquivos de transformações na primeira inicialização do mundo. Desative o Realism Mode ao criar o mundo ou re-aplique pelo Capsule Studio após o mundo abrir.",
    },
    en: {
      app_title: "Capsule Studio",
      btn_undo: "Undo",
      btn_redo: "Redo",
      btn_save_json: "Save JSON",
      btn_save_connect: "Save & Connect",
      btn_config_folder: "Folders",
      btn_reload: "Reload",
      btn_addons: "Addons",
      btn_backups: "Backups",
      btn_batch: "Batch Balance",
      btn_share: "Export",
      btn_import: "Import",
      btn_passives: "Passives",
      folder_strip_label: "Modpack:",
      race_scope_label: "Race:",
      btn_reorder: "Order",
      btn_organize_tiers: "T1-T10",
      btn_add_form: "+ New Form",
      stats_calc_title: "STATUS",
      lbl_str: "Strength (STR)",
      lbl_spd: "Strike Power / SPD (SKP)",
      lbl_def: "Defense (RES / DEF)",
      lbl_vit: "Vitality (VIT)",
      lbl_pwr: "Ki Power (PWR)",
      lbl_ene: "Energy / Ki (ENE)",
      lbl_skp: "Movement Speed (speedMultiplier)",
      lbl_stm: "Stamina (STM)",
      lbl_atk_spd: "Attack Speed",
      hp_label: "HP",
      ki_label: "KI",
      stm_label: "STM",
      tab_stats: "Stats & BP",
      tab_visual: "Visual & 3D",
      tab_passives: "Passives & FX",
      tab_reqs: "Reqs & Sagas",
      sec_tp_title: "1. PROGRESSION & TRAINING POINTS (TP)",
      sec_mult_title: "2. STATUS MULTIPLIERS (BP)",
      sec_internal_combat: "INTERNAL COMBAT PARAMETERS (ADVANCED)",
      sec_drains_title: "3. DRAINS (/S) & STACKING",
      sec_mastery_title: "4. FORM MASTERY",
      sec_modeling_title: "1. 3D MODELING & HAIR (BLOCKBENCH / GECKOLIB)",
      sec_colors_title: "2. COLOR PALETTE & TEXTURES",
      sec_fx_title: "3. SPECIAL EFFECTS & REAL-TIME PARTICLES",
      sec_racial_passive: "1. RACIAL PASSIVE (DragonMineZ 2.2.1)",
      sec_mob_effects: "2. FORM PASSIVE EFFECTS (mobEffects — DMZ 2.2.1)",
      sec_shared_mastery: "3. SHARED MASTERY & ITEM COSTS (DMZ 2.2.1)",
      sec_reqs_title: "UNLOCK & ASCENSION REQUIREMENTS",
      move_form_label: "Move or Clone this Form:",
      lbl_stage_quick: "Stage:",
      btn_move: "Move Form",
      btn_clone: "Duplicate / Clone",
      btn_delete: "Delete Form",
      staging_dock_title: "Staging Dock",
      staging_hint: "Filter, adjust Race / .json or allocate whole .json groups in 1 click (blank = customforms.json)",
      staging_awaiting: "Forms awaiting allocation:",
      btn_allocate_all: "Allocate All",
      btn_clear_dock: "Clear Dock",
      btn_staging_expand: "Expand",
      btn_staging_compact: "Compact",
      btn_staging_grouped: "Grouped",
      ph_staging_search: "Search form, ID, race or .json...",
      staging_status_all: "All",
      staging_bulk_conflict_ph: "Conflict (visible)...",
      opt_staging_conflict_merge: "Set all: Merge",
      opt_staging_conflict_overwrite: "Set all: Overwrite",
      opt_staging_conflict_rename: "Set all: Rename",
      opt_staging_conflict_skip: "Set all: Skip",
      staging_footer_tip: "Tip: Drag any form onto a Race tree on the left, allocate an entire .json group, or press Esc to close.",
      btn_edit_race: "Edit Race",
      btn_line_gen: "Line Gen",
      btn_copy_share_code: "Copy Share Code (CS1)",
      sec_dmz221_layers: "4. DMZ 2.2.1 Native Layers, Forced Hair & Animation",
      lbl_transf_anim: "Transformation Animation",
      lbl_dmz_aura_type: "DMZ Aura Type (auraType)",
      lbl_forced_hair_code: "Forced Hair Code (forcedHairCode)",
      lbl_keep_head_bones: "Keep Base Head Bones",
      lbl_extra_form_layer: "Extra Form Layer (extraFormLayer)",
      lbl_extra_form_color: "Extra Form Color",
      lbl_extra_aura_layer: "Extra Aura Layer (-1=off)",
      lbl_extra_aura_type: "Extra Aura Type",
      lbl_extra_aura_color: "Extra Aura Color",
      nr_adv_summary: "Advanced character.json Defaults (Colors 2/3, Eyes, Look Types, Head Bones)",
      edit_race_title: "Race Config Studio (character.json & stats.json)",
      edit_race_desc: "Edit any existing or custom race's visual defaults, 3D aura style, base stats, scalings & TP multipliers with automatic per-race backup.",
      rtab_char: "Visual & Identity (character.json)",
      rtab_aura3d: "3D Aura Style (aura3DStyle)",
      rtab_stats: "Base Stats & Scaling (stats.json)",
      btn_backup_race: "Backup Race",
      btn_restore_race: "Restore Backup",
      btn_save_race_cfg: "Save Race Config",
      line_gen_title: "Form Line Generator (2–10 Stages)",
      line_gen_desc: "Generate an entire transformation tree in 1 click with interpolated multipliers, TP costs, drains & color gradients.",
      line_gen_preview_title: "Live Progression Preview",
      btn_generate_line: "Generate Form Line",
      er_lbl_balance_status: "Power Balance:",
      wz_power_presets: "Quick Power Tier:",
      wz_visual_presets: "Quick Style:",
      reorder_modal_title: "Reorder Stages & Form Lines",
      reorder_modal_desc: "Drag or use arrows to reposition items and adjust progression.",
      export_modal_title: "Export & Share Forms (JSON)",
      export_modal_desc: "Select exactly which races, trees, or stages to package into self-contained JSON.",
      import_modal_title: "Universal Form & Race Importer",
      import_modal_desc: "Load a .json file (Capsule Studio package or raw DragonMineZ form file), or paste JSON / a CS1:... Share Code below to inspect, verify IDs, and import or merge.",
      settings_title: "Select Modpack Folder or JSON File",
      settings_desc: "Select your modpack config/dragonminez folder or transformation catalog .json file.",
      lbl_modpack_path: "Modpack / DragonMineZ Config Folder",
      lbl_json_path: "Transformations .JSON File",
      ph_modpack_path: "Blank — click Browse Folder...",
      ph_json_path: "Blank — click Browse JSON...",
      btn_browse_folder: "Browse Folder...",
      btn_browse_json: "Browse JSON...",
      btn_clean_paths: "Clear Paths",
      settings_detected_title: "Automatically Detected Folders & Files (1-Click Select)",
      settings_searching: "Scanning for instances and files...",
      btn_choose_folder: "Choose Folder",
      btn_open_mods: "Open Mods Folder",
      btn_reload_mods: "Reload Mods",
      btn_open_backups_dir: "Open Backups Folder (.zip)",
      btn_apply: "Apply",
      btn_front: "Front",
      btn_back: "Back",
      btn_rotate: "Rotate",
      btn_aura_toggle: "Aura: ON",
      btn_reset_cam: "Reset",
      btn_scale: "Scale",
      inspector_empty_title: "No Form Selected",
      inspector_empty_desc: "Select a transformation from the tree on the left to edit its multipliers, drains, and 3D visual.",
      modal_addons_title: "DMZ Addons & Mods Manager",
      modal_addons_desc: "Choose which detected DMZ addons are active inside Capsule Studio. Never modifies or renames .jar files in your modpack.",
      btn_canonical: "Auto-Bal.",
      btn_apply_batch: "Apply Batch Operation",
      btn_apply_smart_balance: "Apply Smart Balance",
      batch_studio_title: "Smart Auto-Balance & Batch Studio",
      batch_studio_desc: "Recalibrate multipliers, drains, mastery, and TP with the 3-layer Smart Engine or apply manual batch rules.",
      tab_smart_balance: "Smart Auto-Balance",
      tab_manual_rules: "Manual / Custom Rules (7)",
      sb_sec_layers: "3-Layer Composable Balance Profile",
      btn_sb_autodetect: "Auto-Detect Recommended",
      lbl_sb_roster: "1. Content Pack / Roster",
      opt_sb_roster_vanilla: "Vanilla Core (DMZ 2.2.1)",
      opt_sb_roster_sparking: "DMZ: Sparking (v1.5.1)",
      opt_sb_roster_ultra: "DMZ: Ultra (v0.7.0)",
      opt_sb_roster_custom: "Hybrid / Custom Pack",
      lbl_sb_overhaul: "2. Combat Overhaul",
      opt_sb_overhaul_standard: "Standard DMZ (MaxMastery 1.15x)",
      opt_sb_overhaul_revamp: "DMZ Revamp 2.2.4 (MaxMastery 1.00x)",
      lbl_sb_difficulty: "3. Difficulty Profile",
      opt_sb_diff_challenging: "Challenging & Fair (Recommended)",
      opt_sb_diff_hardcore: "Hardcore Tactical (-10% Stats, +20% Drain)",
      opt_sb_diff_fantasy: "Balanced Power Fantasy (+15% Stats, -20% Drain)",
      lbl_sb_minor_races: "Normalize Minor / Crossover Races (Endgame Parity)",
      lbl_sb_scope: "Scope:",
      opt_sb_scope_all: "All Visible Forms",
      opt_sb_scope_current: "Current Selected Race",
      opt_sb_scope_universal: "Universal & Stack Only",
      opt_sb_scope_manual_checked: "Checked Forms (Manual Tab)",
      btn_sb_refresh_preview: "Preview Diff",
      sb_sec_preview: "Diff Preview (Before → After)",
      ph_sb_preview_search: "Filter preview forms...",
      opt_sb_alert_all: "All Forms",
      opt_sb_alert_any: "With Any Alert",
      th_sb_race_form: "Race / Form",
      th_sb_tier: "Tier",
      th_sb_avg_mult: "Avg Mult (Old → New)",
      th_sb_eff_power: "Effective Power (Old → New)",
      th_sb_ki_drain: "Ki Drain",
      th_sb_mastery: "MaxMastery",
      th_sb_tp: "TP Cost",
      batch_sec1_title: "1. Race Filter & Form Selection",
      batch_sec1_hint: "Uncheck forms you do not want to modify",
      lbl_batch_race: "Race / Scope",
      lbl_batch_search: "Filter Forms List",
      lbl_batch_rule: "Rule Type",
      ph_batch_search: "Search by name or ID...",
      opt_batch_scope_all: "All Races + Universal",
      opt_batch_scope_universal: "Universal & Stack Forms Only",
      opt_batch_scope_current: "Current Selected Scope",
      opt_tier_all: "All Tiers",
      opt_tier_early: "Tiers 1-3 (Early)",
      opt_tier_mid: "Tiers 4-6 (Mystic/God)",
      opt_tier_high: "Tiers 7-8 (High Divine)",
      opt_tier_endgame: "Tiers 9-10 (Endgame)",
      opt_rule_hier: "1. Hierarchical Tier Cap (Legacy Fine-Tune)",
      opt_rule_simple: "2. Direct Multiplicative Scale (Simple Scale)",
      opt_rule_risk: "3. Risk & Reward (+Stat Bonus, +Ki/Stamina Drain)",
      opt_rule_cap: "4. Hard Individual or Sum Cap (Impossible Cap)",
      opt_rule_tp: "5. Recalculate TP Cost by Power (Progression Economy)",
      opt_rule_drain: "6. Normalize Ki Drains (Sustainable Combat)",
      opt_rule_spec: "7. Class Specialization (Berserker, Ki Master, Tank, Speedster)",
      batch_sec2_title: "2. Balancing Rule",
      diff_modal_title: "Review Changes (Visual Diff)",
      diff_modal_desc: "Compare session edits against the original Modpack state before writing to disk.",
      diff_atomic_note: "Atomic write via .tmp with ZIP backup in backups/ and .dmzultra_hash update.",
      btn_confirm_diff: "Confirm & Write to Modpack",
      btn_back_no_save: "Back without Saving",
      integrity_modal_title: "Modpack Integrity Diagnostics",
      integrity_modal_desc: "Automatic check for orphan references, missing sagas, and ID collisions.",
      unsaved_changes: "Unsaved",
      lbl_sim_mastery: "Mastery:",
      lbl_sim_stack: "Stack",
      btn_sim_reset: "R",
      btn_restore_original: "Restore Original",
      search_placeholder: "Filter groups and stages...",
      lbl_tp_cost: "TP Cost (-1 = Shenron/Priceless, 0 = Innate)",
      lbl_skill_lvl: "Skill Level (Slot)",
      btn_free_0: "Free (0)",
      lbl_buy_master: "Require Master Purchase (buyFromMaster)",
      lbl_master_teaches: "Teaching Master:",
      opt_no_master: "— No master linked —",
      lbl_dr_ki: "Ki Drain (/s)",
      lbl_dr_stm: "Stamina Drain (/s)",
      lbl_dr_hp: "Health Drain (/s)",
      lbl_dr_stm_hit: "Stamina Mult. per Hit",
      lbl_dr_stack_mult: "Stack Drain Multiplier",
      lbl_stackable: "Allow Stacking with Kaioken/Buffs (formStackable)",
      lbl_mst_max: "Max Mastery",
      lbl_mst_instant: "Instant Transform Mastery",
      lbl_mst_dealt: "Gain per Hit Dealt",
      lbl_mst_rcv: "Gain per Damage Taken",
      lbl_mst_passive: "Passive Gain (every 5s)",
      lbl_mst_cost_mult: "Cost Mult. at Max Mastery",
      lbl_mst_stat_mult: "Stat Mult. at Max Mastery",
      lbl_hair_type: "Hair Model (hairType / HairPresets)",
      lbl_model_type: "Body Model (modelType)",
      opt_model_player: "Default Steve / Player (64x64)",
      opt_model_slim: "Slim / Alex (3px Arms)",
      opt_model_giant: "Giant (Scale 1.8x - 2.5x)",
      opt_model_buff: "Buff / Muscular (Grade 3)",
      lbl_aura_style: "3D Aura Style (Real Volumetric Shaders)",
      opt_aura_ultra: "3D VolumeAuras (DMZ Ultra 0.7.0)",
      opt_aura_dmz: "3D Aura (DragonMineZ 2.2.1)",
      btn_aura_ultra: "Ultra 3D",
      btn_aura_dmz: "DMZ 3D",
      lbl_model_scale: "Model Scale",
      lbl_emissive: "Emissive Glow (emissive)",
      lbl_mod_geo: "Real Mod 3D Model (.geo.json GeckoLib)",
      opt_auto_geo: "(Auto by Race / Real .geo.json Model)",
      lbl_skin_variant: "Race Skin / Texture (.png)",
      opt_auto_skin: "(Official Race Skin + Eyes .png)",
      lbl_quick_palette: "Quick DB Palette:",
      chip_legendary: "Legendary",
      lbl_aura_color: "Aura Color",
      lbl_hair_primary: "Primary Hair",
      lbl_hair_secondary: "Secondary Hair (Highlights)",
      lbl_skin_color: "Skin Color",
      lbl_eye_left: "Left Eye",
      lbl_eye_right: "Right Eye",
      lbl_sparks_fx: "Enable Electric Sparks FX",
      lbl_sparks_color: "Sparks Color",
      lbl_sparks_density: "Sparks Density",
      opt_spark_low: "Low (Subtle SSJ2)",
      opt_spark_med: "Medium (Standard SSJ2/SSJ3)",
      opt_spark_high: "High (Storm / Beast)",
      lbl_cloak_fx: "Enable Ki Cloak (Ultra Instinct / Aura Mantle)",
      lbl_cloak_color: "Cloak Color",
      lbl_cloak_opacity: "Cloak Opacity",
      lbl_outline_fx: "Enable 3D Outline Shader (OutlineShader — DragonMineZ 2.2.1)",
      lbl_outline_mode: "Outline Color Mode",
      lbl_outline_thick: "Thickness",
      lbl_outline_primary: "Primary Outline Color",
      lbl_outline_secondary: "Secondary Outline Color",
      lbl_outline_fire: "Animated Fire Outline (fireEffect)",
      btn_passives_studio: "Open Passives Studio (TOML)",
      lbl_racial_skill: "Current Race racialSkill (character.json)",
      hint_select_race_passive: "Select a race to edit its racial passive.",
      lbl_add_effect: "Add Potion / Passive Effect",
      ph_custom_effect: "or custom ID (e.g. dmzrevamp:...)",
      lbl_amplifier: "Amplifier (0=Lv1)",
      btn_add_effect: "+ Add Effect",
      lbl_share_with: "Share Mastery With (shareMasteryWith)",
      lbl_share_mult: "Share Multiplier (shareMasteryMultiplier)",
      btn_pick_forms: "Pick Forms...",
      btn_browse_items: "Browse Items...",
      modal_item_picker_title: "Item Picker — Minecraft & DragonMineZ",
      modal_item_picker_sub: "Search and select any registered item or Forge tag for Trigger / Duration item costs.",
      ph_item_picker_search: "Search by item name or ID (e.g. senzu, dragon_ball, diamond)...",
      lbl_dmz_vanilla_only: "DMZ & Vanilla Only",
      modal_share_mastery_title: "Pick Forms for Shared Mastery",
      modal_share_mastery_sub: "Select forms in this race that will also gain mastery XP when training the active form.",
      ph_filter_forms: "Filter forms...",
      hint_no_item_costs: "No item costs configured for this form.",
      lbl_req_dmz_lvl: "Min DMZ Level",
      lbl_req_tree_lvl: "Tree Level",
      lbl_req_saga: "Required Saga",
      ph_req_saga: "e.g. frieza_saga",
      lbl_req_prev: "Required Previous Form",
      ph_req_prev: "e.g. supersaiyan",
      lbl_req_incompat: "Incompatible Forms (Cannot coexist)",
      opt_add_incompat: "+ Add incompatible form...",
      add_sec1_title: "New Transformation Wizard",
      wizard_title: "New Transformation Wizard",
      wizard_desc: "Create a new transformation step by step: identity, balance, visuals, and requirements.",
      wz_step1: "1. Identity",
      wz_step2: "2. Stats & Drains",
      wz_step3: "3. Visual & FX",
      wz_step4: "4. Requirements",
      lbl_wz_race: "Target Race",
      lbl_wz_tree: "Tree / Group",
      lbl_wz_form_id: "Technical Form ID (unique lowercase slug)",
      ph_wz_form_id: "e.g. super_kaioken_grade2",
      lbl_wz_form_name: "Display Name In-Game",
      ph_wz_form_name: "e.g. Super Kaioken Grade 2",
      lbl_wz_tp: "TP Cost",
      lbl_wz_hair_type: "Hair Type",
      lbl_wz_aura_hex: "Aura Color (Hex)",
      lbl_wz_hair_hex: "Hair Color (Hex)",
      opt_no_saga: "— No saga required —",
      opt_no_prev: "— No previous form required —",
      btn_back_step: "Back",
      btn_cancel: "Cancel",
      btn_next: "Next",
      btn_wz_finish: "Create & Open in Editor",
      btn_close: "Close",
      th_status: "Status",
      th_form: "Transformation",
      th_race_tree: "Race / Tree",
      th_changes: "Detected Changes (Before -> After)",
      th_mod_name: "Mod Name",
      th_version: "Version",
      th_author: "Author",
      th_file: "File",
      th_size: "Size",
      import_file_badge: "JSON FILE",
      import_click_select: "Click to select a .json file",
      import_drag_drop: "or drag and drop the .json file here",
      import_or_paste: "OR PASTE JSON OR CS1 SHARE CODE",
      lbl_json_code: "JSON or Share Code (CS1:...):",
      ph_import_json: "Paste transformation JSON, raw DMZ forms file, exported package, or a compact CS1:... Discord share code...",
      btn_paste_share_code: "Paste Share Code (CS1)",
      btn_parse_import: "Analyze & Preview Forms",
      new_race_desc: "Generates character.json, stats.json and forms/ on Apply so the new race is playable in-game. Live 3D preview updates as you configure it.",
      nr_lbl_stats_base: "Base Stats Template:",
      nr_sec_identity: "1. Race Identity & Starting Template",
      nr_sec_colors: "2. Default Race Colors (Live 3D Preview)",
      nr_sec_appearance: "3. Racial Passive & Default Appearance (Character Creator)",
      nr_footer_hint: "After creating, you can customize 3D Aura Style and detailed Stats in Edit Race.",
      btn_create_race_confirm: "Create Race",
      lbl_import_dest: "Destination for imported forms:",
      opt_import_staging: "Staging Dock — recommended (inspect and allocate forms one by one)",
      btn_confirm_import: "Confirm Import",
      btn_select_all: "Select All",
      btn_deselect_all: "Deselect All",
      btn_expand_all: "Expand All",
      btn_collapse_all: "Collapse All",
      btn_invert: "Invert",
      btn_copy_clip: "Copy Code (Clipboard)",
      btn_export_file: "Export File (.json)",
      tab_reorg_stages: "Group Stages",
      tab_reorg_groups: "Main Groups (Form Lines)",
      btn_auto_tier: "Auto-Sort T1-T10",
      lbl_reorg_seq: "Update unlockOnSkillLevel sequentially (1, 2, 3...)",
      lbl_reorg_chain: "Chain prior form sequentially (formRequisite)",
      btn_save_order: "Save New Order",
      passives_modal_title: "Modpack Passives Studio (DMZPassives+ · DMZUltra · DMZRevamp)",
      passives_modal_desc: "Edit racialSkill per race (character.json), dmzpassivesplus-common.toml parameters, and [linepassives] in dmzultra-common.toml.",
      ptab_races: "1. Racial Passives (character.json)",
      ptab_plus: "2. DMZPassives+ (TOML)",
      ptab_ultra: "3. DMZUltra [linepassives] & Revamp",
      revamp_ref_title: "DMZRevamp 2.2.4 — Custom Class Passives Reference",
      btn_save_passives: "Save Passives Config",
      btn_rescan: "Rescan",
      lbl_item_cost_type: "Cost Type",
      opt_cost_trigger: "Trigger (activation)",
      opt_cost_duration: "Duration (upkeep)",
      lbl_item_cost_id: "Item ID / Tag",
      ph_item_cost_id: "e.g. dragonminez:senzu_bean",
      lbl_item_consume: "Consume",
      btn_add_item_cost: "+ Add Item",
      opt_req_type_all: "Match All (all)",
      opt_req_type_any: "Match Any (any)",
      sec_reqs_mastery_title: "Mastery Unlocks & Otherworld (DMZ 2.2.1)",
      lbl_req_unlock_mastery: "Unlock on Mastery (unlockOnMastery)",
      lbl_req_stack_mastery: "Stack on Mastery (stackOnMastery)",
      lbl_req_otherworld_drain: "Otherworld Drain Mastered",
      lbl_req_free_mastery: "Free Transform on Mastery",
      lbl_import_scope: "What to Import",
      opt_scope_all: "Everything (Races + Forms)",
      opt_scope_forms: "Forms Only",
      opt_scope_races: "Races Only (Create / Update Race Entries)",
      opt_import_direct: "Apply / Merge Directly into Catalog",
      lbl_conflict_policy: "When Same Race / Form ID Exists",
      opt_conflict_merge: "Merge Selected Fields Only",
      opt_conflict_overwrite: "Overwrite Existing",
      opt_conflict_skip: "Ignore / Keep Existing",
      opt_conflict_rename: "Keep Both (Rename Imported)",
      lbl_target_json_name: "Target .json File Name",
      ph_customforms_json: "customforms.json",
      lbl_import_race_override: "Target Race (Optional Override)",
      opt_keep_origin_race: "— Keep Original Race IDs from File —",
      lbl_new_race_name: "New Race ID / Name",
      ph_new_race_name: "e.g. demon_clan",
      lbl_create_missing_races: "Automatically create new race tabs if missing",
      lbl_merge_sections: "Granular Merge — Choose What to Import/Merge:",
      btn_preset_all: "All",
      btn_preset_stats_only: "Stats Only (Keep Visuals)",
      btn_preset_visual_only: "Visuals Only",
      msec_stats: "Attributes & Multipliers (BP)",
      msec_progression: "TP Cost & Skill Level",
      msec_drains: "Drains & Mastery",
      msec_visual: "Visual & 3D (Hair/Aura/Colors)",
      msec_passives: "Passives & Item Costs",
      msec_reqs: "Requirements & Sagas",
      msec_race_defs: "Race Defaults & Racial Passive",
      alloc_all_title: "Allocate All Staged Forms",
      alloc_all_desc: "Choose whether to allocate into each item's original Race & .json IDs or group everything into a target Race / customforms.json, plus conflict and merge rules.",
      lbl_alloc_mode: "1. Allocation Destination Mode",
      opt_alloc_preserve: "Preserve Original Race & .json IDs (each form goes to its original Race/tree)",
      opt_alloc_single: "Allocate All into One Target Race & .json File (default: customforms.json)",
      lbl_target_race: "Target Race",
      btn_confirm_alloc_all: "Allocate All Now",
      btn_new_race: "+ Race",
      lbl_sim_stack_short: "Stack",
      lbl_tp_cost_clean: "TP Cost",
      sec_custom_model_title: "Custom 3D Character Model (In-Game customModel)",
      btn_browse_models: "Browse 3D Models...",
      sec_reqs_level_saga: "1. Level & Story Saga Gate",
      sec_reqs_forms_title: "2. Prior Form & Mutual Locks",
      lbl_wz_custom_model: "3D Character Model (Optional — customModel)",
      btn_choose_model: "Choose 3D Model...",
      hint_wz_custom_model: "Opens categorized models filtered automatically for the target race, with freedom to pick any other model.",
      btn_import_browse_link: "Choose .JSON File (Link for Save JSON)",
      lbl_link_import_json: "Link this .json file so Save JSON (Ctrl+S) saves directly back to it",
      hint_import_manual_link: "Dragged file path could not be auto-detected. Link it to save back with Ctrl+S:",
      btn_import_link_path: "Link File Path...",
      model_picker_title: "3D Character Model Picker (DMZ customModel)",
      btn_select_model: "Select Model",
      clone_modal_title: "Clone Transformation",
      new_race_title: "Create Custom Race (DragonMineZ 2.2.1)",
      sim_stack_modal_title: "Select Stack Form for Simulation",
      syncing_state: "Syncing...",
      btn_new_form_clear: "+ New Form",
      btn_new_race_clear: "+ New Race",
      btn_batch_clear: "Batch Balance",
      opt_no_mission: "— Mission —",
      diff_realism_notice: "Notice — Realism Mode (DragonMineZ): If you activate Realism Mode (\"Tougher foes, less TP\") when creating a new world, DragonMineZ automatically overwrites transformation files on the first world load. Disable Realism Mode during world creation, or re-apply via Capsule Studio after the world loads.",
    },
  };

  const RACE_NAMES_BILINGUAL_CLIENT = {
    saiyan: { pt: "Saiyajin (Saiyan)", en: "Saiyan" },
    human: { pt: "Humano (Human)", en: "Human" },
    namekian: { pt: "Namekuseijin (Namekian)", en: "Namekian" },
    frostdemon: { pt: "Demônio do Gelo (Frost Demon)", en: "Frost Demon" },
    bioandroid: { pt: "Bio-Androide (Bio-Android)", en: "Bio-Android" },
    majin: { pt: "Majin (Buu)", en: "Majin" },
    glind: { pt: "Glind", en: "Glind" },
    angel: { pt: "Anjo (Angel)", en: "Angel" },
    android: { pt: "Androide (Android)", en: "Android" },
    bleach_hollow: { pt: "Hollow (Bleach)", en: "Hollow (Bleach)" },
    bleach_quincy: { pt: "Quincy (Bleach)", en: "Quincy (Bleach)" },
    cerealian: { pt: "Cerealiano (Cerealian)", en: "Cerealian" },
    demon: { pt: "Demônio (Demon)", en: "Demon" },
    fullbringer: { pt: "Fullbringer (Bleach)", en: "Fullbringer (Bleach)" },
    half_saiyan: { pt: "Meio-Saiyajin (Half-Saiyan)", en: "Half-Saiyan" },
    heeter: { pt: "Heeter", en: "Heeter" },
    jjk_sorcerer: { pt: "Feiticeiro Jujutsu (JJK Sorcerer)", en: "Jujutsu Sorcerer" },
    kai: { pt: "Shin-jin / Kaioh (Kai)", en: "Core Person / Kai" },
    konatsian: { pt: "Konatsiano (Konatsian)", en: "Konatsian" },
    makaijin: { pt: "Makaijin (Reino dos Demônios)", en: "Makaijin (Demon Realm)" },
    seiunjin: { pt: "Seiunjin (Povo Nebulosa)", en: "Seiunjin (Nebula People)" },
    sekhari: { pt: "Sekhari", en: "Sekhari" },
    shadow_dragon: { pt: "Dragão Maligno (Shadow Dragon)", en: "Shadow Dragon" },
    shinjin: { pt: "Shinjin (Supremo Kaioh)", en: "Shinjin (Core Person)" },
    soulreaper: { pt: "Shinigami (Soul Reaper / Bleach)", en: "Soul Reaper (Bleach)" },
    sphinxian: { pt: "Sphinxian (Destruidor)", en: "Sphinxian" },
    taimujin: { pt: "Taimujin (Viajante do Tempo)", en: "Taimujin (Time Traveler)" },
    tapion: { pt: "Guerreiro Espadachim Konatsiano (Tapion)", en: "Konatsian Swordsman (Tapion)" },
    tuffle: { pt: "Tsufurujin (Tuffle)", en: "Tuffle" },
    yardrat: { pt: "Yardratiano (Yardrat)", en: "Yardrat" },
    wizard: { pt: "Mago / Feiticeiro (Wizard)", en: "Wizard" },
    alien: { pt: "Alienígena (Alien)", en: "Alien" },
  };

  function getRaceDisplayName(raceObj, fallbackKey = "") {
    const key = String(raceObj?.id_raca || fallbackKey || "").trim().toLowerCase();
    if (key === "universal") return tr("Universal & Stack Forms", "Formas Universais & Stack");
    const mapped = RACE_NAMES_BILINGUAL_CLIENT[key];
    if (state.language === "pt") {
      return raceObj?.nome_exibicao_pt || raceObj?.nome_exibicao || mapped?.pt || key || fallbackKey;
    }
    return raceObj?.nome_exibicao_en || mapped?.en || raceObj?.nome_exibicao || key || fallbackKey;
  }

  function updateTopbarStatusI18n() {
    const sourcePill = el("statusSourcePill");
    if (sourcePill && state.catalog) {
      if (state.source === "modpack") {
        sourcePill.className = "status-pill modpack";
        sourcePill.textContent = tr("Modpack Connected", "Modpack Conectado");
      } else {
        sourcePill.className = "status-pill json";
        sourcePill.textContent = tr("JSON File", "Arquivo JSON");
      }
    }
    const countsEl = el("statusCounts");
    if (countsEl && state.catalog) {
      let visibleRaces = 0;
      let visibleForms = 0;
      let totalForms = 0;
      Object.entries(state.catalog.racas || {}).forEach(([rKey, rObj]) => {
        const raceHidden = isRaceHiddenByDisabledAddons(rKey, rObj);
        let raceVisForms = 0;
        Object.values(rObj?.arvores_de_transformacao || {}).forEach((tObj) => {
          (tObj?.formas || []).forEach((f) => {
            totalForms += 1;
            if (!raceHidden && !isFormHiddenByDisabledAddons(f)) {
              raceVisForms += 1;
              visibleForms += 1;
            }
          });
        });
        if (!raceHidden) visibleRaces += 1;
      });
      Object.values(state.catalog.formas_universais_e_stack || {}).forEach((gObj) => {
        (gObj?.formas || []).forEach((f) => {
          totalForms += 1;
          if (!isFormHiddenByDisabledAddons(f)) visibleForms += 1;
        });
      });
      const hiddenForms = Math.max(0, totalForms - visibleForms);
      const hiddenSuffix = hiddenForms > 0
        ? ` (${hiddenForms} ${tr("hidden", "ocultas")})`
        : "";
      countsEl.textContent = `${visibleRaces} ${tr("races", "raças")} · ${visibleForms} ${tr("forms", "formas")}${hiddenSuffix}`;
    }
  }

  function applyLanguage(lang) {
    state.language = lang === "pt" ? "pt" : "en";
    localStorage.setItem("capsule_lang", state.language);
    document.documentElement.lang = state.language === "pt" ? "pt-BR" : "en";
    document.title = state.language === "pt" ? "Capsule Studio — Dragon Mine Z" : "Capsule Studio — Dragon Mine Z";
    const dict = I18N[state.language] || I18N.en;
    document.querySelectorAll("[data-i18n]").forEach((elem) => {
      const key = elem.getAttribute("data-i18n");
      if (dict[key] !== undefined) {
        elem.textContent = dict[key];
      }
    });
    document.querySelectorAll("[data-i18n-ph]").forEach((elem) => {
      const key = elem.getAttribute("data-i18n-ph");
      if (dict[key] !== undefined) {
        elem.setAttribute("placeholder", dict[key]);
      }
    });
    document.querySelectorAll("[data-i18n-title]").forEach((elem) => {
      const key = elem.getAttribute("data-i18n-title");
      if (dict[key] !== undefined) {
        elem.setAttribute("title", dict[key]);
      }
    });
    const langBtn = el("btnLangToggle");
    if (langBtn) {
      langBtn.textContent = state.language === "pt" ? "EN / PT (PT)" : "EN / PT (EN)";
    }
    const auraBtn = el("btnThreeAuraToggle");
    if (auraBtn) {
      auraBtn.textContent = state.three.auraVisible ? "Aura: ON" : "Aura: OFF";
    }
    // Re-render dynamic runtime UI strings so toggling translates 100% immediately
    reformatAllDecimalInputs(state.language);
    applyStudioAddonVisibility();
    if (state.catalog) {
      updateTopbarStatusI18n();
      renderRaceDropdown();
      renderSimClassDropdown();
      renderTreeAccordion();
      renderStagingDock();
      recalculateStatsAndBars();
      if (state.activeForm) {
        const stageSel = el("stageQuickSelect");
        if (stageSel) {
          Array.from(stageSel.options).forEach((opt) => {
            opt.textContent = opt.textContent
              .replace(/^Nível (\d+):/, `${tr("Stage", "Nível")} $1:`)
              .replace(/^Stage (\d+):/, `${tr("Stage", "Nível")} $1:`);
          });
        }
        const mSel = el("inpMasterSelect");
        if (mSel && mSel.options[0] && mSel.options[0].value === "") {
          mSel.options[0].textContent = tr("— No master linked —", "— Nenhum mestre vinculado —");
        }
        const geoSel = el("visModModelSelect");
        if (geoSel && geoSel.options[0] && geoSel.options[0].value === "") {
          geoSel.options[0].textContent = tr("(Auto by Race / Real .geo.json Model)", "(Automático da Raça / Modelo .geo.json Real)");
        }
        const skinSel = el("visSkinVariantSelect");
        if (skinSel && skinSel.options[0] && skinSel.options[0].value === "") {
          skinSel.options[0].textContent = tr("(Official Race Skin + Eyes .png)", "(Skin Oficial da Raça + Olhos .png)");
        }
        const moveRaceSel = el("inspMoveRaceSelect");
        if (moveRaceSel) {
          Array.from(moveRaceSel.options).forEach((o) => {
            o.textContent = getRaceDisplayName(state.catalog.racas?.[o.value], o.value);
          });
        }
        populateSagaTwoStepUI(el("req_saga")?.value || "");
        const prevSel = el("req_prev_form_select");
        if (prevSel && prevSel.options[0] && prevSel.options[0].value === "") {
          prevSel.options[0].textContent = tr("— No prior form required —", "— Nenhuma forma prévia exigida —");
        }
        const incSel = el("req_incompatible_select");
        if (incSel && incSel.options[0] && incSel.options[0].value === "") {
          incSel.options[0].textContent = tr("+ Add incompatible form...", "+ Adicionar forma incompatível...");
        }
        renderMobEffectsList(state.activeForm.efeitos_passivos || []);
        renderItemCostsSummary(state.activeForm.custos_itens || {});
        populateInspectorRacialSkill(state.selectedRace);
      }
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
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP Error ${res.status}`);
    return data;
  }

  async function apiPost(path, bodyObj = {}) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-DMZ-Token": csrfToken },
      body: JSON.stringify(bodyObj),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP Error ${res.status}`);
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
    visLightningToggle: "visual.raios.ativo",
    visLightningHex: "visual.raios.cor",
    visLightningColorPicker: "visual.raios.cor",
    visCloakToggle: "visual.manto.ativado",
    visCloakHex: "visual.manto.cor",
    visCloakColorPicker: "visual.manto.cor",
    visCloakOpacity: "visual.manto.opacidade",
    visOutlineEnabled: "visual.outline_shader",
    visOutlinePrimaryHex: "visual.outline_shader",
    visOutlinePrimaryPicker: "visual.outline_shader",
    visOutlineSecondaryHex: "visual.outline_shader",
    visOutlineSecondaryPicker: "visual.outline_shader",
    visOutlineThickness: "visual.outline_shader",
    visOutlineFireIntensity: "visual.outline_shader",
    visOutlineColorMode: "visual.outline_shader",
    visTransfAnim: "visual.animacao_transformacao",
    visAuraType: "visual.tipo_aura",
    visForcedHairCode: "visual.hair_code_forcado",
    visKeepBaseHeadBones: "visual.keep_base_head_bones",
    visExtraFormLayer: "visual.extra_form_layer",
    visExtraFormColorHex: "visual.extra_form_color",
    visExtraFormColorPicker: "visual.extra_form_color",
    visExtraAuraLayer: "visual.extra_aura_layer",
    visExtraAuraType: "visual.extra_aura_type",
    visExtraAuraColorHex: "visual.extra_aura_color",
    visExtraAuraColorPicker: "visual.extra_aura_color",
    mst_share_with: "maestria.compartilhar_com",
    mst_share_mult: "maestria.mult_compartilhamento",
    req_dmz_lvl: "requisitos.nivel_dmz_minimo",
    req_lvl_req: "requisitos.nivel_requisito",
    req_saga: "requisitos.saga",
    req_saga_select: "requisitos.saga",
    req_prev_form: "requisitos.forma_previa",
    req_prev_form_select: "requisitos.forma_previa",
    req_form_req_type: "requisitos.tipo_requisito_forma",
    req_unlock_mastery: "requisitos.maestria_desbloqueio",
    req_stack_mastery: "requisitos.maestria_stack",
    req_free_mastery: "requisitos.maestria_transf_gratis",
    req_otherworld_drain: "requisitos.dreno_outro_mundo_maestria",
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

  function computeCombatAvg4(mults = {}) {
    const keys = ["forca_str", "poder_ki_pwr", "defesa_def", "golpe_skp"];
    return keys.reduce((acc, k) => acc + Math.max(0, parseFloat(mults[k] ?? 1.0) || 0), 0) / 4.0;
  }

  function inferCatalogTierScale() {
    const cat = state.catalog;
    const activeSig = Array.from(state.activeAddons || []).sort().join(",");
    const mitOn = Boolean(state.revampFormMitigation?.enabled);
    const cache = state._tierScaleCache;
    if (cache && cache.catRef === cat && cache.activeSig === activeSig && cache.mitOn === mitOn && cache.dirty === state.dirty) {
      return cache;
    }

    let isRevamp = mitOn || isAddonActiveInStudio("dmzrevamp");
    let maxAvg4 = 0.0;
    let mstChecked = 0;
    let mstOneCount = 0;

    if (cat && typeof cat === "object") {
      Object.entries(cat.racas || {}).forEach(([rKey, rObj]) => {
        if (!rObj || typeof rObj !== "object") return;
        const rSkill = String(rObj.defaults?.racial_skill || "").toLowerCase();
        if (rSkill.endsWith("revamp")) isRevamp = true;
        const cls = rObj.stats?.classes || {};
        if (cls.race && !cls.warrior) isRevamp = true;
        Object.values(rObj.arvores_de_transformacao || {}).forEach((tObj) => {
          (tObj?.formas || []).forEach((fm) => {
            if (!fm || isFormHiddenByDisabledAddons(fm)) return;
            const m = fm.multiplicadores_detalhados || {};
            const avg4 = computeCombatAvg4(m);
            if (avg4 > maxAvg4) maxAvg4 = avg4;
            const fid = String(fm.id || "").toLowerCase();
            const strV = parseFloat(m.forca_str ?? 1.0) || 1.0;
            if (
              ((rKey === "saiyan" && (fid === "supersaiyan" || fid === "oozaru"))
                || (rKey === "bioandroid" && fid === "semiperfect")
                || (rKey === "frostdemon" && fid === "second")
                || (rKey === "majin" && fid === "evil"))
              && strV >= 4.0
            ) {
              isRevamp = true;
            }
            const mst = fm.maestria || {};
            const maxM = parseFloat(mst.maestria_maxima ?? 100.0);
            const statM = parseFloat(mst.mult_status_maestria_max ?? 1.5);
            if (maxM > 0) {
              mstChecked += 1;
              if (Math.abs(statM - 1.0) <= 0.02) mstOneCount += 1;
            }
          });
        });
      });
      Object.values(cat.formas_universais_e_stack || {}).forEach((gObj) => {
        (gObj?.formas || []).forEach((fm) => {
          if (!fm || isFormHiddenByDisabledAddons(fm)) return;
          const avg4 = computeCombatAvg4(fm.multiplicadores_detalhados || {});
          if (avg4 > maxAvg4) maxAvg4 = avg4;
        });
      });
      // Standalone JSON-only fallback inference: Revamp scale has high endgame mults (>= 12x) or majority 1.0x mastery
      if (!isRevamp && (maxAvg4 >= 12.0 || (mstChecked >= 5 && (mstOneCount / mstChecked) > 0.55))) {
        isRevamp = true;
      }
    }

    const mode = isRevamp ? "revamp" : "standard";
    const baseB = (state.balanceTierBenchmarks && Array.isArray(state.balanceTierBenchmarks[mode]) && state.balanceTierBenchmarks[mode].length >= 10)
      ? state.balanceTierBenchmarks[mode].slice(0, 10).map((x) => Number(x))
      : (mode === "revamp"
        ? [4.20, 5.80, 8.00, 12.80, 17.00, 19.50, 22.50, 26.00, 29.50, 34.00]
        : [1.50, 1.90, 2.40, 3.05, 3.75, 4.30, 5.10, 6.10, 7.30, 8.80]);

    let benchmarks = baseB;
    if (maxAvg4 > baseB[9] * 1.15) {
      const lo = baseB[0];
      const oldSpan = Math.max(0.5, baseB[9] - lo);
      const newSpan = maxAvg4 - lo;
      benchmarks = baseB.map((v) => lo + ((v - lo) / oldSpan) * newSpan);
    }
    const cuts = [];
    for (let i = 0; i < 9; i += 1) {
      cuts.push((benchmarks[i] + benchmarks[i + 1]) / 2.0);
    }
    const res = { catRef: cat, activeSig, mitOn, dirty: state.dirty, mode, benchmarks, cuts, maxAvg4 };
    state._tierScaleCache = res;
    return res;
  }

  function computeClientPowerTier(mults = {}) {
    const scale = inferCatalogTierScale();
    const avg4 = computeCombatAvg4(mults);
    for (let i = 0; i < scale.cuts.length; i += 1) {
      if (avg4 < scale.cuts[i]) return i + 1;
    }
    return 10;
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

  function resolveEffectivePreviewSpec(raceKey, formGroup = "", formId = "") {
    if (window.DMZ3DEngine && typeof window.DMZ3DEngine.resolveUniversalPreviewSpec === "function") {
      return window.DMZ3DEngine.resolveUniversalPreviewSpec(raceKey, formGroup, formId);
    }
    const r = String(raceKey || "").trim().toLowerCase();
    if (!r || r === "universal" || r === "all" || r === "formas_universais_e_stack") {
      const g = String(formGroup || "").trim().toLowerCase().split("/").pop().replace(/\.json$/i, "");
      if (g === "namekgiant") return { race: "namekian", defaultCustomModel: "", defaultHairType: "bald" };
      if (g === "frostgodforms") return { race: "frostdemon", defaultCustomModel: "", defaultHairType: "bald" };
      if (g === "friezabiodata" || g === "piccolobiodata") {
        return { race: "bioandroid", defaultCustomModel: "bioandroid_perfect", defaultHairType: "bald" };
      }
      if (g === "visoredmask") return { race: "soulreaper", defaultCustomModel: "soulreaper", defaultHairType: "" };
      if (g === "jjk_sukuna") return { race: "jjk_sorcerer", defaultCustomModel: "jjk_sorcerer", defaultHairType: "" };
      return { race: "saiyan", defaultCustomModel: "", defaultHairType: "" };
    }
    return { race: r, defaultCustomModel: "", defaultHairType: "" };
  }

  function getMergedRaceDefaults(raceKey, formGroup = "", formId = "") {
    const spec = resolveEffectivePreviewSpec(raceKey, formGroup, formId);
    const rKey = spec.race || "saiyan";
    const catDefs = state.catalog?.racas?.[rKey]?.defaults || {};
    const mapCfg = window.DMZ3DEngine?.RACE_MODEL_MAP?.[rKey] || {};
    const mapCols = mapCfg.defaultColors || {};
    return {
      customModel: spec.defaultCustomModel || catDefs.custom_model || mapCfg.customModel || "",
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

  async function populateSkinVariantSelect(raceKey, selectedSkin = "", formGroup = "", formId = "") {
    const sel = el("visSkinVariantSelect");
    if (!sel || !window.DMZ3DEngine || typeof window.DMZ3DEngine.getSkinsForRace !== "function") return;
    const cleanRace = resolveEffectivePreviewSpec(raceKey, formGroup, formId).race || "saiyan";

    if (sel.dataset.loadedRace === cleanRace && sel.options.length > 1) {
      sel.value = selectedSkin || "";
      return;
    }

    try {
      const skins = await window.DMZ3DEngine.getSkinsForRace(cleanRace);
      sel.innerHTML = `<option value="">${tr("(Official Race Skin + Eyes .png)", "(Skin Oficial da Raça + Olhos .png)")}</option>`;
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

    // Palco fixo em escala real 1.0x (1 bloco Minecraft = 16 px; silhueta humana 1.0x = 32 px de altura)
    // Nunca escala com `characterGroup`, tornando transformações Grandes/Gigantes imediatamente perceptíveis!
    const scaleRefGroup = new THREE.Group();
    scaleRefGroup.name = "DMZScaleReferenceStage";
    const worldGrid = new THREE.GridHelper(192, 12, 0x2e4b6b, 0x162538);
    worldGrid.position.y = -0.08;
    if (Array.isArray(worldGrid.material)) {
      worldGrid.material.forEach((m) => { m.transparent = true; m.opacity = 0.28; });
    } else if (worldGrid.material) {
      worldGrid.material.transparent = true;
      worldGrid.material.opacity = 0.28;
    }
    scaleRefGroup.add(worldGrid);

    const baseFootRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const baseFootRing = new THREE.Mesh(new THREE.RingGeometry(9.4, 10.2, 48), baseFootRingMat);
    baseFootRing.rotation.x = -Math.PI / 2;
    baseFootRing.position.y = 0.04;
    scaleRefGroup.add(baseFootRing);

    // Silhueta humana 1.0x (32 px = 1.8m) exibida automaticamente ao lado de formas ampliadas/gigantes ou reduzidas
    const humanRefGhost = new THREE.Group();
    humanRefGhost.name = "DMZHumanScaleGhost";
    const ghostFillMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const ghostEdgeMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const ghostParts = [
      [8, 8, 8, 0, 28, 0],
      [8, 12, 4, 0, 18, 0],
      [4, 12, 4, -6, 18, 0],
      [4, 12, 4, 6, 18, 0],
      [4, 12, 4, -2, 6, 0],
      [4, 12, 4, 2, 6, 0],
    ];
    ghostParts.forEach(([pw, ph, pd, px, py, pz]) => {
      const gBox = new THREE.BoxGeometry(pw, ph, pd);
      const mFill = new THREE.Mesh(gBox, ghostFillMat);
      mFill.position.set(px, py, pz);
      humanRefGhost.add(mFill);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(gBox), ghostEdgeMat);
      edges.position.set(px, py, pz);
      humanRefGhost.add(edges);
    });
    const ghostBaseRing = new THREE.Mesh(
      new THREE.RingGeometry(5.5, 6.2, 32),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })
    );
    ghostBaseRing.rotation.x = -Math.PI / 2;
    ghostBaseRing.position.y = 0.06;
    humanRefGhost.add(ghostBaseRing);
    humanRefGhost.position.set(-22, 0, -6);
    humanRefGhost.visible = false;
    scaleRefGroup.add(humanRefGhost);
    scene.add(scaleRefGroup);

    state.three = {
      scene,
      camera,
      renderer,
      controls,
      characterGroup,
      bodyContainerGroup,
      scaleRefGroup,
      humanRefGhost,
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
      needsCameraFit: true,
      lastWorldH: 0,
      lastWorldW: 0,
      fittedView: { dist: 56, targetY: 17 },
      fitCameraAndAura: null,
    };

    function fitCameraAndAuraToCharacter(forceCamera = false) {
      if (!bodyContainerGroup || !state.three.activeBodyGroup) return;

      const prevRotY = characterGroup.rotation.y;
      const prevScale = characterGroup.scale.clone();

      // 1. Mede o bounding box local (em unidades GeckoLib / Minecraft px) sem rotação nem escala global
      characterGroup.rotation.set(0, 0, 0);
      characterGroup.scale.set(1, 1, 1);
      bodyContainerGroup.position.set(0, 0, 0);
      characterGroup.updateMatrixWorld(true);

      const localBox = new THREE.Box3().setFromObject(bodyContainerGroup);
      if (localBox.isEmpty()) {
        characterGroup.scale.copy(prevScale);
        characterGroup.rotation.y = prevRotY;
        characterGroup.updateMatrixWorld(true);
        return;
      }

      const localSize = localBox.getSize(new THREE.Vector3());
      const localH = Math.max(16, localSize.y);
      const localW = Math.max(10, Math.max(localSize.x, localSize.z));

      // 2. Calcula coreBox apenas dos ossos principais do corpo (ignora asas, cauda, fumaça Solaris e Time Halo)
      const coreBox = new THREE.Box3();
      bodyContainerGroup.traverse((obj) => {
        if (!obj.isMesh) return;
        let p = obj;
        let isAccessory = false;
        while (p && p !== bodyContainerGroup) {
          const nm = String(p.name || "").toLowerCase();
          if (
            nm.startsWith("tail") ||
            nm.startsWith("part.") ||
            nm.startsWith("seg.") ||
            nm === "angel_ring" ||
            nm === "solaris_smoke_fx" ||
            nm === "time_halo_fx" ||
            nm.startsWith("geometry.dmz.hair.")
          ) {
            isAccessory = true;
            break;
          }
          p = p.parent;
        }
        if (!isAccessory) coreBox.expandByObject(obj);
      });
      const coreSize = !coreBox.isEmpty() ? coreBox.getSize(new THREE.Vector3()) : localSize;
      const coreMinY = !coreBox.isEmpty() && Number.isFinite(coreBox.min.y) ? coreBox.min.y : localBox.min.y;

      // Assenta os pés exatamente em y = 0 no espaço local
      if (Number.isFinite(coreMinY)) {
        bodyContainerGroup.position.y = -coreMinY;
      }

      // 3. Ajusta a aura no espaço local abraçando o corpo principal
      if (auraGroup) {
        const coreW = Math.max(10, Math.min(localW, Math.max(coreSize.x, coreSize.z)));
        const coreH = Math.max(18, Math.min(localH, coreSize.y));
        const auraScaleY = Math.max(0.76, Math.min(3.2, coreH / 32.0));
        const auraScaleXZ = Math.max(0.74, Math.min(3.0, coreW / 16.0));
        auraGroup.scale.set(auraScaleXZ, auraScaleY, auraScaleXZ);
        auraGroup.position.set(0, 0, 0);
      }

      // 4. Restaura escala global do personagem (modelScaling [x, y, z] + giantBoost)
      characterGroup.scale.copy(prevScale);
      characterGroup.rotation.y = prevRotY;
      characterGroup.updateMatrixWorld(true);

      // 5. Referência visual de escala (silhueta 1.0x ao lado + badge de escala + câmera com crescimento perceptível)
      const coreHWorld = Math.max(18, coreSize.y * Math.abs(prevScale.y || 1));
      const relScaleY = coreHWorld / 32.0;
      const worldH = Math.max(24, Math.max(coreHWorld, localH * Math.abs(prevScale.y || 1)));
      const worldW = Math.max(14, localW * Math.max(Math.abs(prevScale.x || 1), Math.abs(prevScale.z || 1)));

      const showScaleGhost = relScaleY >= 1.18 || relScaleY <= 0.82;
      if (state.three.humanRefGhost) {
        state.three.humanRefGhost.visible = showScaleGhost;
        if (showScaleGhost) {
          const ghostOffsetX = -(Math.max(16, coreSize.x * Math.abs(prevScale.x || 1)) * 0.65 + 11.5);
          state.three.humanRefGhost.position.set(ghostOffsetX, 0, -5);
        }
      }
      const scaleBadgeEl = el("threeScaleBadge");
      if (scaleBadgeEl) {
        const scaleTxt = `${relScaleY.toFixed(2)}×`;
        let tierTag = "";
        let badgeColor = "";
        if (relScaleY >= 2.35) {
          tierTag = " · COLOSSAL";
          badgeColor = "#F43F5E";
        } else if (relScaleY >= 1.65) {
          tierTag = " · GIANT";
          badgeColor = "#F59E0B";
        } else if (relScaleY >= 1.2) {
          tierTag = " · LARGE";
          badgeColor = "#38BDF8";
        } else if (relScaleY <= 0.82) {
          tierTag = " · SMALL";
          badgeColor = "#A78BFA";
        }
        scaleBadgeEl.textContent = `Scale ${scaleTxt}${tierTag}`;
        scaleBadgeEl.style.color = badgeColor || "";
        scaleBadgeEl.style.borderColor = badgeColor ? `${badgeColor}66` : "";
      }

      const targetY = worldH * 0.50;
      const vFovRad = THREE.MathUtils.degToRad(camera.fov || 40);
      const aspect = Math.max(0.5, camera.aspect || 1.25);
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
      const fitH = (worldH * 1.26) / (2 * Math.tan(vFovRad / 2));
      const totalSpanW = showScaleGhost ? worldW + 26 : worldW;
      const fitW = (totalSpanW * 1.65) / (2 * Math.tan(hFovRad / 2));
      // Baseline de estúdio (72) deixa formas 1.0x com folga superior, fazendo 1.2x..1.55x crescerem VISIVELMENTE na tela
      const baselineStudioDist = 72;
      const dist = Math.max(baselineStudioDist, Math.min(540, Math.max(fitH, fitW)));

      state.three.fittedView = { dist, targetY };
      controls.maxDistance = Math.max(140, dist * 2.5);
      controls.minDistance = Math.max(12, dist * 0.22);
      const neededFar = Math.max(1000, dist * 8);
      if (camera.far < neededFar) {
        camera.far = neededFar;
        camera.updateProjectionMatrix();
      }

      const prevH = state.three.lastWorldH || 0;
      const prevW = state.three.lastWorldW || 0;
      const sizeDelta = prevH > 0
        ? Math.max(Math.abs(worldH - prevH) / prevH, Math.abs(worldW - prevW) / Math.max(1, prevW))
        : 1.0;

      if (forceCamera || state.three.needsCameraFit || sizeDelta > 0.12) {
        // Ângulo 3/4 de estúdio proporcional à distância calculada
        camera.position.set(dist * 0.34, targetY + dist * 0.08, dist * 0.935);
        controls.target.set(0, targetY, 0);
        controls.update();
        state.three.needsCameraFit = false;
        state.three.lastWorldH = worldH;
        state.three.lastWorldW = worldW;
      }
    }
    state.three.fitCameraAndAura = fitCameraAndAuraToCharacter;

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

        // Caudas DragonMineZ (Saiyan tail1..5: curva em S clássica erguida e arqueada; Arcosian/Bio-Android tail1..9; Oozaru tail1m..6m)
        const pitchCurve1 = [-0.26, -0.28, 0.14, 0.34, 0.28, -0.06, -0.03, 0.02, 0.04];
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
        if (window.DMZ3DEngine && typeof window.DMZ3DEngine.tickCharacterMotions === "function") {
          window.DMZ3DEngine.tickCharacterMotions(activeBody, time);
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
    const formId = String(state.activeForm?.id || "").toLowerCase();
    const formGroup = String(state.activeForm?.arvore || state.selectedTree || "").toLowerCase();
    const previewSpec = resolveEffectivePreviewSpec(rawRace, formGroup, formId);
    const raceSlug = previewSpec.race || "saiyan";

    const visObj = state.activeForm?.visual || {};
    const raceDefs = getMergedRaceDefaults(rawRace, formGroup, formId);
    const modelType = el("visModelType")?.value || visObj.tipo_modelo || "player";
    const inputCustomModel = String(el("visCustomModel")?.value ?? visObj.modelo_custom ?? "").trim();
    let customModel = inputCustomModel || String(previewSpec.defaultCustomModel || raceDefs.customModel || "").trim();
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

    // Scale character group respecting DMZ modelScaling [x, y, z] and giant overrides
    const rawVec = Array.isArray(visObj.model_scaling) && visObj.model_scaling.length >= 3
      ? visObj.model_scaling.map((n) => Math.max(0.4, Math.min(4.5, parseFloat(n) || 1.0)))
      : [modelScale, modelScale, modelScale];
    const giantBoost = modelType === "giant" && Math.max(rawVec[0], rawVec[1], rawVec[2]) < 1.8 ? 1.85 / Math.max(0.5, modelScale) : 1.0;
    state.three.characterGroup.scale.set(
      rawVec[0] * giantBoost,
      rawVec[1] * giantBoost,
      rawVec[2] * giantBoost
    );

    // 1. Load Real .geo.json Race Body + UV-Mapped .png Skin + RaceParts/FormParts + .geo.json Hair
    const hasTailFlag = visObj.has_tail;
    const furUsesHairColor = Boolean(visObj.fur_uses_hair_color);
    const emissiveOn = Boolean(el("visEmissiveToggle")?.checked);
    const rawAuraStyle = el("visAuraStyle")?.value || visObj.estilo_aura || "dragonminez";
    const auraStyle = (!isAddonActiveInStudio("dmzultra") && rawAuraStyle === "dmzultra")
      ? "dragonminez"
      : rawAuraStyle;
    const outlineShaderCfg = visObj.outline_shader || null;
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
      String(furUsesHairColor),
      skinVariant,
      JSON.stringify(outlineShaderCfg),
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
        furUsesHairColor: furUsesHairColor,
        emissive: emissiveOn,
        outlineShader: outlineShaderCfg,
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
          if (typeof state.three.fitCameraAndAura === "function") {
            state.three.fitCameraAndAura(false);
          }
        })
        .catch((err) => {
          console.error("Erro ao carregar modelo .geo.json da raça:", err);
        });
    } else if (typeof state.three.fitCameraAndAura === "function") {
      state.three.fitCameraAndAura(false);
    }

    // 2. Load Real 3-Mod Aura System (.geo.json + .png / GLSL shaders)
    const lightningOn = Boolean(el("visLightningToggle")?.checked);
    const lightningHexVal = el("visLightningHex")?.value || "#38BDF8";
    const lightningDensity = el("visLightningDensity")?.value || "medium";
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
        lightningDensity,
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
          lightningDensity: lightningDensity,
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
            if (typeof state.three.fitCameraAndAura === "function") {
              state.three.fitCameraAndAura(false);
            }
          })
          .catch((err) => {
            console.error("Erro ao construir aura 3D real:", err);
          });
      }
    }
  }

  // ==================== REAL STATS & BARS CALCULATOR (20 TPS) ====================

  function dmzCurveValue(statVal, baseScaling, maxScaling, knee = 100000.0) {
    const x = Number(statVal) || 0;
    const s0 = Number(baseScaling) || 0;
    const smax = Number.isFinite(Number(maxScaling)) ? Number(maxScaling) : s0;
    if (x <= 0) return x * s0;
    const k = Math.max(1.0, Number(knee) || 100000.0);
    const u = Math.min(x, k);
    let val = s0 * u + ((smax - s0) * u * u * u) / (3.0 * k * k);
    if (x > k) {
      val += smax * (x - k);
    }
    return val;
  }

  function resolveActiveRaceStats(rKey) {
    const racas = state.catalog?.racas || {};
    const direct = racas[rKey];
    if (direct && direct.stats && Object.keys(direct.stats).length > 0) {
      return { raceId: rKey, raceObj: direct, raceStats: direct.stats };
    }
    const selKey = state.selectedRace && state.selectedRace !== "all" ? state.selectedRace : "saiyan";
    const fallback = racas[selKey] || racas.saiyan || Object.values(racas)[0] || {};
    return {
      raceId: fallback.id_raca || selKey || "saiyan",
      raceObj: fallback,
      raceStats: fallback.stats || {},
    };
  }

  function formatClassLabel(classId) {
    const known = {
      warrior: "Warrior",
      martialartist: "Martial Artist",
      spiritualist: "Spiritualist",
      berserker: "Berserker",
      cleric: "Cleric",
      duelist: "Duelist",
      kiassassin: "Ki Assassin",
      paladin: "Paladin",
      potentialist: "Potentialist",
      speedster: "Speedster",
      tank: "Tank",
      unversed: "Unversed",
    };
    const low = String(classId || "").trim().toLowerCase();
    if (known[low]) return known[low];
    return low.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function getAvailableSimClasses(raceStats) {
    const extClasses = state.catalog?.classes_personagem || {};
    const raceClasses = (raceStats && raceStats.classes) || {};
    const hasRevampRaceEntry = Boolean(raceClasses && raceClasses.race && typeof raceClasses.race === "object");
    const hasExternalClasses = Object.keys(extClasses).length > 0;

    // Mode A (DMZ Revamp): races/<race>/stats.json has classes.race + config/dragonminez/classes/*.json
    if (hasRevampRaceEntry && hasExternalClasses) {
      const list = Object.values(extClasses)
        .map((c) => ({ id: c.id, displayName: c.displayName || formatClassLabel(c.id), mode: "revamp", data: c }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      return { mode: "revamp", allowNone: true, list };
    }

    // Mode B (Vanilla DragonMineZ without Revamp): classes live directly inside races/<race>/stats.json["classes"]
    const embeddedKeys = Object.keys(raceClasses).filter(
      (k) => k && k.toLowerCase() !== "race" && raceClasses[k] && typeof raceClasses[k] === "object"
    );
    if (embeddedKeys.length > 0) {
      const list = embeddedKeys
        .map((k) => ({
          id: k.toLowerCase(),
          rawKey: k,
          displayName: formatClassLabel(k),
          mode: "vanilla",
          data: raceClasses[k],
        }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      return { mode: "vanilla", allowNone: false, list };
    }

    // Fallback: external classes without classes.race, or race-only without classes
    if (hasExternalClasses) {
      const list = Object.values(extClasses)
        .map((c) => ({ id: c.id, displayName: c.displayName || formatClassLabel(c.id), mode: "revamp", data: c }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      return { mode: "revamp", allowNone: true, list };
    }
    return { mode: "race_only", allowNone: true, list: [] };
  }

  function renderSimClassDropdown(forceRaceStats = null) {
    const sel = el("simClassSelect");
    if (!sel) return;
    const rKey = state.activeForm?.raca || state.selectedRace || "saiyan";
    const raceStats = forceRaceStats || resolveActiveRaceStats(rKey).raceStats;
    const { mode, allowNone, list } = getAvailableSimClasses(raceStats);

    const sig = `${mode}:${allowNone}:${list.map((x) => x.id).join(",")}:${state.language || "en"}`;
    if (sel.dataset.classSig === sig && sel.options.length > 0) {
      return;
    }
    sel.dataset.classSig = sig;
    sel.innerHTML = "";

    if (allowNone) {
      const optNone = document.createElement("option");
      optNone.value = "none";
      optNone.textContent = tr("Race Only", "Só Raça");
      sel.appendChild(optNone);
    }

    list.forEach((cls) => {
      const opt = document.createElement("option");
      opt.value = cls.id;
      opt.textContent = cls.displayName;
      sel.appendChild(opt);
    });

    const validIds = new Set(list.map((x) => x.id));
    const userChoice = state.simClassSelected || null;
    if (userChoice && ((userChoice === "none" && allowNone) || validIds.has(userChoice))) {
      sel.value = userChoice;
    } else if (validIds.has("warrior")) {
      sel.value = "warrior";
    } else if (list.length > 0) {
      sel.value = list[0].id;
    } else {
      sel.value = "none";
    }
  }

  function mergeRaceAndClassStats(raceClass, classObj) {
    const rSc = raceClass?.statScaling || {};
    if (!classObj || !classObj.statScaling) {
      return {
        statScaling: { ...rSc },
        baseHp5: raceClass?.baseHp5,
        hp5VitScaling: raceClass?.hp5VitScaling,
        baseEp5: raceClass?.baseEp5,
        ep5EneScaling: raceClass?.ep5EneScaling,
        baseSp5: raceClass?.baseSp5,
        sp5StmScaling: raceClass?.sp5StmScaling,
        sp5ResScaling: raceClass?.sp5ResScaling,
      };
    }
    const cSc = classObj.statScaling || {};
    const sumOpt = (a, b, defVal) => {
      if (a == null && b == null) return defVal;
      return (Number(a) || 0) + (Number(b) || 0);
    };
    const resCurveMax = (baseVal, maxVal, ratio) => {
      if (maxVal != null && Number.isFinite(Number(maxVal))) return Math.max(0, Number(maxVal));
      return Math.max(0, (Number(baseVal) || 0) * ratio);
    };
    return {
      statScaling: {
        STR_scaling: sumOpt(rSc.STR_scaling, cSc.STR_scaling, 1.0),
        SKP_scaling: sumOpt(rSc.SKP_scaling, cSc.SKP_scaling, 1.0),
        STM_scaling: sumOpt(rSc.STM_scaling, cSc.STM_scaling, 1.0),
        DEF_scaling: sumOpt(rSc.DEF_scaling, cSc.DEF_scaling, 1.0),
        DEF_scaling_max:
          resCurveMax(rSc.DEF_scaling, rSc.DEF_scaling_max, 2.0) +
          resCurveMax(cSc.DEF_scaling, cSc.DEF_scaling_max, 2.0),
        VIT_scaling: sumOpt(rSc.VIT_scaling, cSc.VIT_scaling, 1.0),
        VIT_scaling_max:
          resCurveMax(rSc.VIT_scaling, rSc.VIT_scaling_max, 4.0) +
          resCurveMax(cSc.VIT_scaling, cSc.VIT_scaling_max, 4.0),
        PWR_scaling: sumOpt(rSc.PWR_scaling, cSc.PWR_scaling, 1.0),
        ENE_scaling: sumOpt(rSc.ENE_scaling, cSc.ENE_scaling, 1.0),
      },
      baseHp5: sumOpt(raceClass?.baseHp5, classObj?.baseHp5, 1.25),
      hp5VitScaling: sumOpt(raceClass?.hp5VitScaling, classObj?.hp5VitScaling, 0.04),
      baseEp5: sumOpt(raceClass?.baseEp5, classObj?.baseEp5, 4.75),
      ep5EneScaling: sumOpt(raceClass?.ep5EneScaling, classObj?.ep5EneScaling, 0.095),
      baseSp5: sumOpt(raceClass?.baseSp5, classObj?.baseSp5, 11.75),
      sp5StmScaling: sumOpt(raceClass?.sp5StmScaling, classObj?.sp5StmScaling, 0.11),
      sp5ResScaling: sumOpt(raceClass?.sp5ResScaling, classObj?.sp5ResScaling, 0.0),
    };
  }

  function getActiveFormIncompatSet() {
    const raw = state.activeForm?.requisitos?.incompativel_com;
    const set = new Set();
    if (!Array.isArray(raw)) return set;
    raw.forEach((item) => {
      const s = String(item || "").trim().toLowerCase();
      if (!s) return;
      set.add(s);
      if (s.includes(".")) {
        set.add(s.split(".").pop());
      }
    });
    return set;
  }

  function isStackFormIncompatibleWithActive(groupKey, formId) {
    const incomp = getActiveFormIncompatSet();
    if (incomp.size === 0) return false;
    const gk = String(groupKey || "").replace(/\.json$/i, "").trim().toLowerCase();
    const fid = String(formId || "").trim().toLowerCase();
    return incomp.has(`${gk}.${fid}`) || incomp.has(fid) || incomp.has(gk);
  }

  function resolveClientPassiveFactor(raceId, treeId, overhaulMode) {
    const rLow = String(raceId || "").trim().toLowerCase();
    if (!rLow || rLow === "universal") return 1.0;
    const tLow = String(treeId || "").replace(/\.json$/i, "").trim().toLowerCase();
    const oh = overhaulMode === "revamp" ? "revamp" : "standard";
    const table = (state.balancePassiveFactors && state.balancePassiveFactors[oh]) || {};
    const androidTrees = state.balanceHumanAndroidTrees instanceof Set
      ? state.balanceHumanAndroidTrees
      : new Set(["androidforms", "hellfusion", "majincells"]);
    let profKey = "default_ultra";
    if (rLow === "human" && androidTrees.has(tLow)) {
      profKey = "human_android";
    } else if (CORE_DMZ_RACES.has(rLow)) {
      profKey = rLow;
    }
    const pf = Number(table[profKey] ?? table.default_ultra ?? 1.0);
    return Number.isFinite(pf) && pf > 0 ? pf : 1.0;
  }

  function computeClientEffectivePower(mStr, mPwr, mDef, mSkp, spdM, atkSpdM, passiveFactor) {
    const avgOff = (Math.max(0.01, mStr) + Math.max(0.01, mPwr) + Math.max(0.01, mSkp)) / 3.0;
    const speedFactor = Math.max(0.70, Math.min(1.35, 0.65 + 0.35 * ((Math.max(0.1, spdM) + Math.max(0.1, atkSpdM)) / 2.0)));
    const pf = Math.max(0.5, Number(passiveFactor) || 1.0);
    return {
      ep: avgOff * Math.max(0.01, mDef) * speedFactor * pf,
      avgOff,
      speedFactor,
      pf,
    };
  }

  function computeRevampFormMitigationPct(formDefMult, stackDefMult, masteryPct) {
    // Exact DMZ Revamp 2.2.4 bytecode formula (StatsDataFormMitigationMixin.java)
    const cfg = state.revampFormMitigation;
    if (!cfg || !cfg.enabled) return null;
    const fDef = Math.max(1e-9, Number(formDefMult) || 1.0);
    const sDef = Math.max(1e-9, Number(stackDefMult) || 1.0);
    if (Math.abs(fDef - 1.0) <= 1e-9 && Math.abs(sDef - 1.0) <= 1e-9) {
      return { pct: 0.0, divisor: 1.0, influence: 1.0, capPct: (cfg.formReductionCap ?? 0.7) * 100.0 };
    }
    const combinedDef = fDef * sDef;
    const resRatio = (cur, maxV, zeroMulti) => {
      const r = maxV > 0 ? Math.max(0.0, Math.min(1.0, cur / maxV)) : 1.0;
      return zeroMulti + (1.0 - zeroMulti) * r;
    };

    let sumInf = 0.0;
    let cntInf = 0;
    if (cfg.masteryInfluence) {
      const mRatio = Math.max(0.0, Math.min(100.0, Number(masteryPct) || 0.0)) / 100.0;
      const zm = Number(cfg.zeroMasteryMulti ?? 0.5);
      sumInf += zm + (1.0 - zm) * mRatio;
      cntInf += 1;
    }
    if (cfg.currentHealthInfluence) {
      sumInf += resRatio(state.simCurrentHp, state.simMaxHp, Number(cfg.zeroHealthMulti ?? 0.5));
      cntInf += 1;
    }
    if (cfg.currentKiInfluence) {
      sumInf += resRatio(state.simCurrentKi, state.simMaxKi, Number(cfg.zeroKiMulti ?? 0.0));
      cntInf += 1;
    }
    if (cfg.currentStaminaInfluence) {
      sumInf += resRatio(state.simCurrentStm, state.simMaxStm, Number(cfg.zeroStaminaInfluence ?? 0.5));
      cntInf += 1;
    }
    const influence = cntInf === 0 ? 1.0 : sumInf / cntInf;
    const divMulti = Number(cfg.formDivisorMulti ?? 0.05);
    const cap = Number(cfg.formReductionCap ?? 0.7);
    let divisor = 1.0 + (combinedDef - 1.0) * influence * divMulti;
    if (cap < 1.0) {
      divisor = Math.min(divisor, 1.0 / (1.0 - cap));
    }
    if (!Number.isFinite(divisor) || divisor <= 1.0) {
      return { pct: 0.0, divisor: 1.0, influence, capPct: cap * 100.0 };
    }
    return {
      pct: (1.0 - 1.0 / divisor) * 100.0,
      divisor,
      influence,
      capPct: cap * 100.0,
    };
  }

  function refreshRevampMitigationBadge() {
    const mitBadge = el("simMitigationBadge");
    if (!mitBadge) return;
    const mit = computeRevampFormMitigationPct(state.simLastDefMult, state.simLastStackDefMult, state.simLastMasteryPct);
    if (!mit) {
      mitBadge.style.display = "none";
      return;
    }
    mitBadge.style.display = "inline-flex";
    mitBadge.textContent = `${tr("DMG Red", "Red. Dano")}: ${formatDecimalForLanguage(mit.pct.toFixed(1))}%`;
    const kiPct = state.simMaxKi > 0 ? Math.round((state.simCurrentKi / state.simMaxKi) * 100) : 100;
    mitBadge.title =
      `DMZ Revamp formMitigation.json (StatsDataFormMitigationMixin exact formula)\n` +
      `DEF=${(state.simLastDefMult * state.simLastStackDefMult).toFixed(2)}x · Divisor=${mit.divisor.toFixed(2)}x · Cap=${mit.capPct.toFixed(0)}%\n` +
      `Mastery=${Math.round(state.simLastMasteryPct)}% · Current Ki=${kiPct}% · Influence=${(mit.influence * 100).toFixed(0)}%`;
  }

  function recalculateStatsAndBars() {
    if (!state.activeForm || !state.catalog) return;

    const rKey = state.activeForm.raca || state.selectedRace;
    const { raceId, raceObj, raceStats } = resolveActiveRaceStats(rKey);
    renderSimClassDropdown(raceStats);

    const { mode: classMode, list: availClasses } = getAvailableSimClasses(raceStats);
    const selectedClassId = el("simClassSelect")?.value || "none";
    const matchedClass = availClasses.find((c) => c.id === selectedClassId) || null;
    const rawClasses = (raceStats && raceStats.classes) || {};

    let raceClass;
    let classObj = null;
    let badgeSourceLabel = "stats.json";
    if (classMode === "vanilla") {
      // Vanilla DragonMineZ (no Revamp): stats.json already contains full Race+Class scaling per class
      const chosen = matchedClass || availClasses.find((c) => c.id === "warrior") || availClasses[0] || null;
      raceClass = (chosen && chosen.data) || rawClasses.warrior || raceStats || {};
      classObj = chosen ? { id: chosen.id, displayName: chosen.displayName } : null;
      badgeSourceLabel = `stats.json [${chosen ? chosen.id : "vanilla"}]`;
    } else {
      // DMZ Revamp: additive merge of races/<race>/stats.json (classes.race) + classes/<class>.json
      const rawRaceClass = rawClasses.race || rawClasses.warrior || raceStats || {};
      classObj = selectedClassId !== "none" && matchedClass ? matchedClass.data : null;
      raceClass = mergeRaceAndClassStats(rawRaceClass, classObj);
      badgeSourceLabel = classObj ? `stats.json + classes/${classObj.id}.json` : "stats.json (race)";
    }
    const scaling = raceClass.statScaling || {};
    const engineCfg = state.catalog.dmz_engine_config || {};
    const baselineFormDrain = Math.max(1.0, parseFloat(engineCfg.baseline_form_drain ?? "80.0") || 80.0);
    const vitCurveKnee = Math.max(1.0, parseFloat(engineCfg.vit_curve_knee ?? "100000.0") || 100000.0);
    const defCurveKnee = Math.max(1.0, parseFloat(engineCfg.def_curve_knee ?? "100000.0") || 100000.0);

    const strScaling = parseFloat(scaling.STR_scaling ?? "1.0");
    const skpScaling = parseFloat(scaling.SKP_scaling ?? "1.0");
    const stmScaling = parseFloat(scaling.STM_scaling ?? "1.0");
    const defScaling = parseFloat(scaling.DEF_scaling ?? "1.0");
    const defScalingMax = Math.max(0.0, parseFloat(scaling.DEF_scaling_max ?? defScaling));
    const vitScaling = parseFloat(scaling.VIT_scaling ?? "1.0");
    const vitScalingMax = Math.max(0.0, parseFloat(scaling.VIT_scaling_max ?? vitScaling));
    const pwrScaling = parseFloat(scaling.PWR_scaling ?? "1.0");
    const eneScaling = parseFloat(scaling.ENE_scaling ?? "1.0");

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
      str: Math.max(0, parseInt(el("attrStr")?.value || "100", 10) || 0),
      spd: Math.max(0, parseInt(el("attrSpd")?.value || "100", 10) || 0),
      def: Math.max(0, parseInt(el("attrDef")?.value || "100", 10) || 0),
      vit: Math.max(0, parseInt(el("attrVit")?.value || "100", 10) || 0),
      pwr: Math.max(0, parseInt(el("attrPwr")?.value || "100", 10) || 0),
      ene: Math.max(0, parseInt(el("attrEne")?.value || "100", 10) || 0),
    };

    // Mastery & Stack simulation controls (exact StatsData.applyMasteryStatBonus & getMasteryCostFactor)
    const masteryPct = Math.max(0, Math.min(100, parseFloat(el("simMasterySlider")?.value || "0")));
    if (el("simMasteryVal")) el("simMasteryVal").textContent = `${Math.round(masteryPct)}%`;
    if (el("simMasteryPctVal")) el("simMasteryPctVal").textContent = `${Math.round(masteryPct)}%`;

    const masteryRatio = masteryPct / 100.0;
    const costMultMax = Math.max(0.05, Math.min(2.0, parseFloat(el("mst_cost_mult")?.value || "0.75")));
    const statMultMax = Math.max(0.1, parseFloat(el("mst_stat_mult")?.value || "1.0"));
    const costFactor = 1.0 + masteryRatio * (costMultMax - 1.0);
    const statFactor = 1.0 + masteryRatio * (statMultMax - 1.0);

    // Exact StatsData.applyMasteryStatBonus: if mult <= 1.0, mastery does NOT inflate it!
    const effMult = (raw) => (raw > 1.0 ? raw * statFactor : raw);
    const isStackable = Boolean(el("chkStackable")?.checked);
    const stackSimOn = Boolean(el("chkSimStackActive")?.checked);
    const candidateStackObj = stackSimOn ? getEffectiveSimStackForm() : null;
    let activeStackObj = null;
    let stackBlockReason = "";
    if (stackSimOn) {
      if (!isStackable) {
        stackBlockReason = tr("Stack blocked (formStackable=false)", "Stack bloqueado (formStackable=false)");
      } else if (candidateStackObj && candidateStackObj.stackable === false) {
        stackBlockReason = tr("Stack blocked (Non-Stackable)", "Stack bloqueado (Não acumulável)");
      } else if (candidateStackObj && isStackFormIncompatibleWithActive(candidateStackObj.groupKey, candidateStackObj.formId)) {
        stackBlockReason = tr("Stack blocked (Incompatible)", "Stack bloqueado (Incompatível)");
      } else {
        activeStackObj = candidateStackObj;
      }
    }
    const stackBlockedBadge = el("simStackBlockedBadge");
    if (stackBlockedBadge) {
      if (stackBlockReason) {
        stackBlockedBadge.textContent = stackBlockReason;
        stackBlockedBadge.style.display = "inline-flex";
      } else {
        stackBlockedBadge.style.display = "none";
      }
    }
    const effectiveStackActive = Boolean(activeStackObj);
    const multiplyStackMode = (state.catalog?.dmz_engine_config?.multiply_stack_multipliers ?? true) !== false;
    const combineWithStack = (baseM, stackKey) => {
      if (!activeStackObj || !activeStackObj.mults) return baseM;
      const sm = parseFloat(activeStackObj.mults[stackKey] ?? "1.0");
      if (!Number.isFinite(sm) || sm === 1.0) return baseM;
      return multiplyStackMode ? baseM * sm : Math.max(0.1, baseM + sm - 1.0);
    };
    const mStr = combineWithStack(effMult(mults.forca_str), "forca_str");
    const mSkp = combineWithStack(effMult(mults.golpe_skp), "golpe_skp");
    const mDef = combineWithStack(effMult(mults.defesa_def), "defesa_def");
    const mStm = combineWithStack(effMult(mults.estamina_stm), "estamina_stm");
    const mVit = combineWithStack(effMult(mults.vitalidade_vit), "vitalidade_vit");
    const mPwr = combineWithStack(effMult(mults.poder_ki_pwr), "poder_ki_pwr");
    const mEne = combineWithStack(effMult(mults.energia_ene), "energia_ene");

    // Live Effective Power (single-source-of-truth PassiveFactor from backend balance_engine_data.json)
    const activeTreeKey = state.activeForm?.arvore || state.activeForm?.grupo || state.selectedTree || "";
    const activeOverhaulMode = (classMode === "revamp" || Boolean(state.revampFormMitigation?.enabled) || isAddonActiveInStudio("dmzrevamp"))
      ? "revamp"
      : "standard";
    const activePassiveFactor = resolveClientPassiveFactor(
      state.activeForm?.raca || raceId,
      activeTreeKey,
      activeOverhaulMode
    );
    const epInfo = computeClientEffectivePower(
      mStr,
      mPwr,
      mDef,
      mSkp,
      mults.velocidade_spd,
      mults.velocidade_ataque,
      activePassiveFactor
    );
    const epBadge = el("simEffectivePowerBadge");
    if (epBadge) {
      epBadge.textContent = `EP: ${formatDecimalForLanguage(epInfo.ep.toFixed(2))}`;
      epBadge.title =
        `Effective Power = AvgOffense (${epInfo.avgOff.toFixed(2)}) x DEF (${mDef.toFixed(2)}) x SpeedFactor (${epInfo.speedFactor.toFixed(2)}) x PassiveFactor (${epInfo.pf.toFixed(2)})\n` +
        `Mode: ${activeOverhaulMode === "revamp" ? "DMZ Revamp" : "Standard DMZ"} · Race: ${raceId}`;
    }

    // Track exact DEF multipliers for live DMZ Revamp formMitigation calculation (updates on 20 TPS Ki ticks too)
    state.simLastDefMult = effMult(mults.defesa_def);
    state.simLastStackDefMult = activeStackObj && activeStackObj.mults
      ? Math.max(1e-9, parseFloat(activeStackObj.mults.defesa_def ?? "1.0"))
      : 1.0;
    state.simLastMasteryPct = masteryPct;

    const stackBtn = el("btnOpenSimStackModal");
    const stackLbl = el("simStackSelectedLabel");
    if (stackBtn) stackBtn.classList.toggle("active", Boolean(stackSimOn));
    if (stackLbl) {
      if (state.selectedSimStack && state.selectedSimStack.name) {
        stackLbl.textContent = state.selectedSimStack.name;
      } else if (activeStackObj && activeStackObj.name) {
        stackLbl.textContent = activeStackObj.name;
      } else {
        stackLbl.textContent = tr("Choose Stack", "Escolher Stack");
      }
    }

    const curvedVit = dmzCurveValue(attrs.vit, vitScaling, vitScalingMax, vitCurveKnee);
    const curvedDef = dmzCurveValue(attrs.def, defScaling, defScalingMax, defCurveKnee);

    // Real in-game race-scaled combat attributes (StatsData.class + DmzRevampHelper)
    const finalStr = attrs.str * strScaling * mStr;
    const finalSpd = attrs.spd * skpScaling * mSkp;
    const finalDef = curvedDef * mDef;
    const finalVit = curvedVit * mVit;
    const finalPwr = attrs.pwr * pwrScaling * mPwr;
    const finalEne = attrs.ene * eneScaling * mEne;

    if (el("finalStrVal")) {
      el("finalStrVal").textContent = finalStr.toFixed(1);
      el("finalStrVal").title = `${attrs.str} x ${strScaling} (${raceId} STR) x ${mStr.toFixed(2)}x`;
    }
    if (el("finalSpdVal")) {
      el("finalSpdVal").textContent = finalSpd.toFixed(1);
      el("finalSpdVal").title = `${attrs.spd} x ${skpScaling} (${raceId} SKP) x ${mSkp.toFixed(2)}x`;
    }
    if (el("finalDefVal")) {
      el("finalDefVal").textContent = finalDef.toFixed(1);
      el("finalDefVal").title = `curve(${attrs.def}, ${defScaling}..${defScalingMax}) x ${mDef.toFixed(2)}x`;
    }
    if (el("finalVitVal")) {
      el("finalVitVal").textContent = finalVit.toFixed(1);
      el("finalVitVal").title = `curve(${attrs.vit}, ${vitScaling}..${vitScalingMax}) x ${mVit.toFixed(2)}x`;
    }
    if (el("finalPwrVal")) {
      el("finalPwrVal").textContent = finalPwr.toFixed(1);
      el("finalPwrVal").title = `${attrs.pwr} x ${pwrScaling} (${raceId} PWR) x ${mPwr.toFixed(2)}x`;
    }
    if (el("finalEneVal")) {
      el("finalEneVal").textContent = finalEne.toFixed(1);
      el("finalEneVal").title = `${attrs.ene} x ${eneScaling} (${raceId} ENE) x ${mEne.toFixed(2)}x`;
    }

    // Update race + class scaling badge with real stats.json (+ classes/*.json in Revamp mode)
    const scalingBadge = el("statsRaceScalingBadge");
    if (scalingBadge) {
      const rName = getRaceDisplayName(raceObj, raceId);
      const comboLabel = classObj ? `${rName} + ${classObj.displayName || classObj.id}` : rName;
      const modeTag = activeOverhaulMode === "revamp" ? "Revamp" : "Vanilla";
      scalingBadge.textContent = `${comboLabel} [${modeTag}] · VITx${vitScaling.toFixed(2)} ENEx${eneScaling.toFixed(2)} STMx${stmScaling.toFixed(2)}`;
      scalingBadge.title =
        `${comboLabel} (${badgeSourceLabel} · ${modeTag} · PassiveFactor ${activePassiveFactor.toFixed(2)}x)\n` +
        `STRx${strScaling.toFixed(2)} | SKPx${skpScaling.toFixed(2)} | PWRx${pwrScaling.toFixed(2)}\n` +
        `DEFx${defScaling.toFixed(2)} (max ${defScalingMax.toFixed(2)}) | VITx${vitScaling.toFixed(2)} (max ${vitScalingMax.toFixed(2)})\n` +
        `ENEx${eneScaling.toFixed(2)} | STMx${stmScaling.toFixed(2)} | baselineFormDrain=${baselineFormDrain}`;
    }

    // Exact StatsData.getMaxHealth / getMaxEnergy / getMaxStamina (dragonminez-2.2.1):
    //   maxHP  = 20 + curveValue(VIT) * mVit
    //   maxKI  = 20 + ENE * ENE_scaling * mEne
    //   maxSTM = max(0, 20 + DEF(RES) * STM_scaling * mStm)
    const maxHp = Math.max(1, Math.round(20.0 + curvedVit * mVit));
    const maxKi = Math.max(1, Math.round(20.0 + attrs.ene * eneScaling * mEne));
    const maxStm = Math.max(0, Math.round(20.0 + attrs.def * stmScaling * mStm));

    state.simMaxHp = maxHp;
    state.simMaxKi = maxKi;
    state.simMaxStm = maxStm;

    if (!state.drainSimRunning) {
      state.simCurrentHp = maxHp;
      state.simCurrentKi = maxKi;
      state.simCurrentStm = maxStm;
    }

    updateBarsDOM();

    // Exact StatsData.getReducedOffense() (no form multipliers, 100% power release)
    const reducedOffense =
      (1.0 + attrs.str * strScaling) +
      (1.0 + attrs.spd * skpScaling + attrs.str * strScaling * 0.25) +
      (attrs.pwr * pwrScaling);

    // Exact StatsData.getAdjusted*Drain + getEffective*Drain (TickHandler.handleActiveFormDrains runs 1x/sec)
    const drKi = parseFloat(el("dr_ki")?.value || "0.0");
    const drStm = parseFloat(el("dr_stm")?.value || "0.0");
    const drHp = parseFloat(el("dr_hp")?.value || "0.0");
    const stackMult = effectiveStackActive ? Math.max(0.1, parseFloat(el("dr_stack_mult")?.value || "2.0")) : 1.0;
    const stackOwnKi = activeStackObj ? parseFloat(activeStackObj.drains?.energia_ki || "0.0") : 0.0;
    const stackOwnStm = activeStackObj ? parseFloat(activeStackObj.drains?.estamina || "0.0") : 0.0;
    const stackOwnHp = activeStackObj ? parseFloat(activeStackObj.drains?.vida || "0.0") : 0.0;

    function calcEffectiveDrainSec(rawVal, maxPool, kind, stackExtraRaw = 0.0) {
      // Never amplify negative regen (rawVal < 0) with stackMult!
      const mainEffRaw = rawVal > 0 ? rawVal * stackMult : (rawVal || 0.0);
      const effRaw = mainEffRaw + (effectiveStackActive ? stackExtraRaw : 0.0);
      if (!effRaw || effRaw === 0) return { rate: 0.0, offRatio: 1.0 };
      if (effRaw < 0) {
        const scaled = (effRaw / costFactor) * baselineFormDrain;
        return { rate: Math.min(-1.0, scaled), offRatio: 1.0 };
      }
      const adj = Math.max(1.0, effRaw * costFactor * baselineFormDrain);
      const pool = Math.max(1.0, maxPool);
      if (kind === "ki") {
        const offRatio = Math.max(1.0, reducedOffense / Math.max(1.0, pool * 5.0));
        const pctFloor = pool * (effRaw * 0.01) * 0.75 * costFactor;
        return { rate: adj * offRatio + pctFloor, offRatio };
      }
      const offRatio = Math.max(1.0, reducedOffense / Math.max(1.0, pool * 1.5));
      const pctFloor = pool * 0.005 * costFactor;
      return { rate: adj * offRatio + pctFloor, offRatio };
    }

    const kiCalc = calcEffectiveDrainSec(drKi, maxKi, "ki", stackOwnKi);
    const stmCalc = calcEffectiveDrainSec(drStm, maxStm, "stm", stackOwnStm);
    const rawHpCalc = calcEffectiveDrainSec(drHp, maxHp, "hp", stackOwnHp);
    const hpZeroedByUltra = Boolean(state.ultraZeroHpDrain) && rawHpCalc.rate > 0;
    const hpCalc = hpZeroedByUltra ? { rate: 0.0, offRatio: rawHpCalc.offRatio } : rawHpCalc;

    const effKiSec = kiCalc.rate;
    const effStmSec = stmCalc.rate;
    const effHpSec = hpCalc.rate;

    // Passive out-of-combat regen (for tooltip diagnostics)
    const baseHp5 = parseFloat(raceClass.baseHp5 ?? "1.25");
    const hp5VitSc = parseFloat(raceClass.hp5VitScaling ?? "0.04");
    const baseEp5 = parseFloat(raceClass.baseEp5 ?? "4.75");
    const ep5EneSc = parseFloat(raceClass.ep5EneScaling ?? "0.095");
    const baseSp5 = parseFloat(raceClass.baseSp5 ?? "11.75");
    const sp5StmSc = parseFloat(raceClass.sp5StmScaling ?? "0.11");
    const sp5ResSc = parseFloat(raceClass.sp5ResScaling ?? "0.0");
    const passiveHpRegen = (baseHp5 + attrs.vit * mVit * hp5VitSc) / 5.0;
    const passiveKiRegen = (baseEp5 + attrs.ene * mEne * ep5EneSc) / 5.0;
    const passiveStmRegen = (baseSp5 + attrs.vit * mVit * sp5StmSc + attrs.def * mStm * sp5ResSc) / 5.0;

    state.effDrainKiSec = effKiSec;
    state.effDrainStmSec = effStmSec;
    state.effDrainHpSec = effHpSec;
    state.kiTick = effKiSec / 20.0;
    state.stmTick = effStmSec / 20.0;
    state.hpTick = effHpSec / 20.0;

    const fmtRate = (v) => (Math.abs(v) > 0 && Math.abs(v) < 0.1 ? Math.abs(v).toFixed(2) : Math.abs(v).toFixed(1));
    const kiPart = effKiSec < 0
      ? `${tr("REGEN", "REGENERA")} +${fmtRate(effKiSec)} Ki/s (+${Math.abs(state.kiTick).toFixed(2)}/tick)`
      : `-${fmtRate(effKiSec)} Ki/s (-${Math.abs(state.kiTick).toFixed(2)}/tick)`;
    const stmPart = effStmSec < 0
      ? `${tr("REGEN", "REGENERA")} +${fmtRate(effStmSec)} STM/s`
      : `-${fmtRate(effStmSec)} STM/s`;
    let hpPart = "";
    if (hpZeroedByUltra) {
      hpPart = ` · 0 HP/s (Ultra zeroDmzHealthDrain)`;
    } else if (effHpSec !== 0) {
      hpPart = effHpSec < 0
        ? ` · ${tr("REGEN", "REGENERA")} +${fmtRate(effHpSec)} HP/s`
        : ` · -${fmtRate(effHpSec)} HP/s`;
    }

    const drainEl = el("drainRateInfo");
    if (drainEl) {
      drainEl.textContent = `${kiPart} · ${stmPart}${hpPart}`;
      drainEl.style.color = (effKiSec < 0 || effStmSec < 0 || effHpSec < 0) ? "#10B981" : (hpZeroedByUltra ? "#FBBF24" : "");
      const ultraHpNote = hpZeroedByUltra
        ? `\nUltra zeroDmzHealthDrain = true -> raw JSON HP drain (-${fmtRate(rawHpCalc.rate)} HP/s | raw=${(drHp + (effectiveStackActive ? stackOwnHp : 0)).toFixed(3)}) neutralized in-game.`
        : "";
      drainEl.title =
        `DMZ StatsData Effective Drain (baseline=${baselineFormDrain}, costFactor=${costFactor.toFixed(2)}x, stack=${stackMult.toFixed(2)}x)\n` +
        `Offense Ratio -> Ki: ${kiCalc.offRatio.toFixed(2)}x | STM: ${stmCalc.offRatio.toFixed(2)}x | HP: ${rawHpCalc.offRatio.toFixed(2)}x\n` +
        `Passive Idle Regen -> Ki: +${passiveKiRegen.toFixed(1)}/s | STM: +${passiveStmRegen.toFixed(1)}/s | HP: +${passiveHpRegen.toFixed(1)}/s` +
        ultraHpNote;
    }

    let autonomySec = Infinity;
    if (effKiSec > 0) autonomySec = Math.min(autonomySec, maxKi / effKiSec);
    if (effStmSec > 0 && maxStm > 0) autonomySec = Math.min(autonomySec, maxStm / effStmSec);
    if (effHpSec > 0) autonomySec = Math.min(autonomySec, maxHp / effHpSec);

    const netKi = effKiSec - passiveKiRegen;
    const netStm = effStmSec - passiveStmRegen;
    const netHp = effHpSec - passiveHpRegen;
    let netAutonomySec = Infinity;
    if (netKi > 0) netAutonomySec = Math.min(netAutonomySec, maxKi / netKi);
    if (netStm > 0 && maxStm > 0) netAutonomySec = Math.min(netAutonomySec, maxStm / netStm);
    if (netHp > 0) netAutonomySec = Math.min(netAutonomySec, maxHp / netHp);

    const fmtDuration = (sec) => {
      if (!Number.isFinite(sec)) return tr("Infinite", "Infinita");
      const totalSec = Math.max(0, Math.floor(sec));
      const hrs = Math.floor(totalSec / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
      return `${mins}m ${secs}s`;
    };

    const autoBadge = el("autonomyBadge");
    if (autoBadge) {
      if (autonomySec === Infinity) {
        const isRegen = effKiSec < 0 || effStmSec < 0 || effHpSec < 0;
        autoBadge.textContent = isRegen
          ? tr("Autonomy: Infinite (Regen)", "Autonomia: Infinita (Regen)")
          : tr("Autonomy: Infinite", "Autonomia: Infinita");
      } else {
        autoBadge.textContent = `${tr("Autonomy", "Autonomia")}: ${fmtDuration(autonomySec)}`;
      }
      autoBadge.title =
        `${tr("Combat Form Drain Autonomy", "Autonomia sob Dreno da Forma")}: ${fmtDuration(autonomySec)}\n` +
        `${tr("Idle With Passive Regen", "Parado com Regen Passiva")}: ${fmtDuration(netAutonomySec)}`;
    }
  }
  window.recalculateStatsAndBars = recalculateStatsAndBars;

  function updateBarsDOM() {
    const hpPct = state.simMaxHp > 0 ? Math.max(0, Math.min(100, (state.simCurrentHp / state.simMaxHp) * 100)) : 0;
    const kiPct = state.simMaxKi > 0 ? Math.max(0, Math.min(100, (state.simCurrentKi / state.simMaxKi) * 100)) : 0;
    const stmPct = state.simMaxStm > 0 ? Math.max(0, Math.min(100, (state.simCurrentStm / state.simMaxStm) * 100)) : 0;

    el("barHpFill").style.width = `${hpPct}%`;
    el("barKiFill").style.width = `${kiPct}%`;
    el("barStmFill").style.width = `${stmPct}%`;

    el("barHpVal").textContent = `${Math.round(state.simCurrentHp).toLocaleString("pt-BR")} / ${state.simMaxHp.toLocaleString("pt-BR")}`;
    el("barKiVal").textContent = `${Math.round(state.simCurrentKi).toLocaleString("pt-BR")} / ${state.simMaxKi.toLocaleString("pt-BR")}`;
    el("barStmVal").textContent = `${Math.round(state.simCurrentStm).toLocaleString("pt-BR")} / ${state.simMaxStm.toLocaleString("pt-BR")}`;
    refreshRevampMitigationBadge();
  }

  function toggleDrainSimulation() {
    const btn = el("btnDrainSimPlay");
    if (state.drainSimRunning) {
      // Pause
      clearInterval(state.drainSimTimer);
      state.drainSimRunning = false;
      btn.innerHTML = "&#9654;";
      btn.classList.remove("active");
    } else {
      // Start (20 TPS = 50ms tick simulation)
      recalculateStatsAndBars();
      state.drainSimRunning = true;
      btn.innerHTML = "&#10074;&#10074;";
      btn.classList.add("active");

      state.drainSimTimer = setInterval(() => {
        const kiTick = state.kiTick ?? 0;
        const stmTick = state.stmTick ?? 0;
        const hpTick = state.hpTick ?? 0;

        state.simCurrentKi = Math.max(0, Math.min(state.simMaxKi, state.simCurrentKi - kiTick));
        state.simCurrentStm = Math.max(0, Math.min(state.simMaxStm, state.simCurrentStm - stmTick));
        state.simCurrentHp = Math.max(0, Math.min(state.simMaxHp, state.simCurrentHp - hpTick));

        updateBarsDOM();

        const exhausted =
          (kiTick > 0 && state.simCurrentKi <= 0) ||
          (stmTick > 0 && state.simCurrentStm <= 0) ||
          (hpTick > 0 && state.simCurrentHp <= 0);
        if (exhausted) {
          toggleDrainSimulation(); // auto-pause when any draining pool runs out (matching TickHandler revert)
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
    optAll.textContent = tr("All Races", "Todas as Raças");
    sel.appendChild(optAll);

    // 100% dynamic from catalog.racas (bilingual display name, respecting Studio-disabled addons)
    const races = Object.values(state.catalog.racas || {})
      .filter((r) => !isRaceHiddenByDisabledAddons(r.id_raca, r))
      .sort((a, b) =>
        String(getRaceDisplayName(a, a.id_raca)).localeCompare(String(getRaceDisplayName(b, b.id_raca)))
      );

    races.forEach((r) => {
      let visibleCount = 0;
      Object.values(r.arvores_de_transformacao || {}).forEach((tObj) => {
        (tObj?.formas || []).forEach((f) => {
          if (!isFormHiddenByDisabledAddons(f)) visibleCount += 1;
        });
      });
      const opt = document.createElement("option");
      opt.value = r.id_raca;
      opt.textContent = `${getRaceDisplayName(r, r.id_raca)} (${visibleCount})`;
      sel.appendChild(opt);
    });

    const optUniv = document.createElement("option");
    optUniv.value = "universal";
    optUniv.textContent = tr("Universal & Stack Forms", "Formas Universais & Stack");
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

    // Bind sidebar tree search input + clear button (once)
    const treeSearchInp = el("treeSearchInput");
    const treeClearBtn = el("btnClearTreeSearch");
    if (treeSearchInp && !treeSearchInp.dataset.boundSearch) {
      treeSearchInp.dataset.boundSearch = "true";
      let treeSearchTimer = null;
      const syncClearBtn = () => {
        if (treeClearBtn) treeClearBtn.style.display = treeSearchInp.value ? "inline-flex" : "none";
      };
      treeSearchInp.addEventListener("input", () => {
        syncClearBtn();
        clearTimeout(treeSearchTimer);
        treeSearchTimer = setTimeout(() => renderTreeAccordion(), 80);
      });
      treeSearchInp.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && treeSearchInp.value) {
          treeSearchInp.value = "";
          syncClearBtn();
          renderTreeAccordion();
        }
      });
      treeClearBtn?.addEventListener("click", () => {
        treeSearchInp.value = "";
        syncClearBtn();
        renderTreeAccordion();
        treeSearchInp.focus();
      });
      syncClearBtn();
    }
  }

  function autoSelectFirstFormOfRace(raceKey) {
    if (!state.catalog) return;
    let targetRace = raceKey;
    let targetTree = null;
    let targetFormId = null;

    if (targetRace === "all") {
      for (const [rKey, rObj] of Object.entries(state.catalog.racas || {})) {
        if (isRaceHiddenByDisabledAddons(rKey, rObj)) continue;
        for (const [tKey, tObj] of Object.entries(rObj.arvores_de_transformacao || {})) {
          const visForms = (tObj.formas || []).filter((f) => !isFormHiddenByDisabledAddons(f));
          if (visForms.length > 0) {
            targetRace = rKey;
            targetTree = tKey;
            targetFormId = visForms[0].id;
            break;
          }
        }
        if (targetFormId) break;
      }
    } else if (targetRace === "universal") {
      for (const [tKey, tObj] of Object.entries(state.catalog.formas_universais_e_stack || {})) {
        const visForms = (tObj.formas || []).filter((f) => !isFormHiddenByDisabledAddons(f));
        if (visForms.length > 0) {
          targetTree = tKey;
          targetFormId = visForms[0].id;
          break;
        }
      }
    } else {
      const rObj = state.catalog.racas?.[targetRace];
      if (rObj && !isRaceHiddenByDisabledAddons(targetRace, rObj)) {
        for (const [tKey, tObj] of Object.entries(rObj.arvores_de_transformacao || {})) {
          const visForms = (tObj.formas || []).filter((f) => !isFormHiddenByDisabledAddons(f));
          if (visForms.length > 0) {
            targetTree = tKey;
            targetFormId = visForms[0].id;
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
      showToast(tr(`Updated position of '${treeKey}'!`, `Posição de '${treeKey}' alterada!`));
    } catch (err) {
      showToast(tr(`Failed to move group: ${err.message}`, `Erro ao mover grupo: ${err.message}`), true);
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
        if (isRaceHiddenByDisabledAddons(rKey, rObj)) return;
        if (selectedRaceKey !== "all" && selectedRaceKey !== rKey) return;
        Object.entries(rObj.arvores_de_transformacao || {}).forEach(([tKey, tObj]) => {
          groupsToRender.push({
            type: "race",
            raceKey: rKey,
            raceName: getRaceDisplayName(rObj, rKey),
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
      container.innerHTML = `<div style="text-align:center; padding:20px; color:var(--text-muted); font-size:12px;">${tr("No transformations matched this filter.", "Nenhuma transformação encontrada neste filtro.")}</div>`;
      return;
    }

    let renderedGroups = 0;

    groupsToRender.forEach((grp) => {
      const forms = (grp.treeObj.formas || []).filter((f) => !isFormHiddenByDisabledAddons(f));
      if (forms.length === 0) return;
      const matchingForms = forms.filter((f) => {
        if (!filterText) return true;
        const fTier = computeClientPowerTier(f.multiplicadores_detalhados || {});
        const hay = `${f.id || ""} ${f.nome || ""} ${grp.treeKey || ""} ${grp.treeObj.arquivo || ""} ${grp.raceName || ""} ${grp.raceKey || ""} ${f.addon_origem || ""} t${fTier} tier${fTier}`;
        return matchesSearchQuery(hay, filterText);
      });

      if (filterText && matchingForms.length === 0) return;
      renderedGroups += 1;

      const groupCard = document.createElement("div");
      groupCard.className = "tree-group";

      const header = document.createElement("div");
      header.className = "tree-group-header";
      const countLabel = filterText ? `${matchingForms.length}/${forms.length}` : `${forms.length}`;
      header.innerHTML = `
        <div class="tree-group-title">
          <span class="tree-group-arrow">v</span>
          <span class="tree-group-name">${escapeHtml(grp.treeObj.arquivo || `${grp.treeKey}.json`)}</span>
          <span class="badge" style="background:#1E293B; font-size:9.5px;">${countLabel}</span>
        </div>
        <div class="tree-group-actions" style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
          ${selectedRaceKey === "all" ? `<span class="text-xs text-muted" style="margin-right:2px; white-space:nowrap;">${escapeHtml(grp.raceName)}</span>` : ""}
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

      // Group header drop zone (moves dropped form or allocates staging card into this group)
      header.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        groupCard.classList.add("drag-over-group");
        if (window._draggingStagingItem) header.classList.add("staging-drop-hover");
      });
      header.addEventListener("dragleave", () => {
        groupCard.classList.remove("drag-over-group");
        header.classList.remove("staging-drop-hover");
      });
      header.addEventListener("drop", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        groupCard.classList.remove("drag-over-group");
        header.classList.remove("staging-drop-hover");
        let rawData = e.dataTransfer.getData("text/plain");
        if (!rawData) return;
        try {
          const data = JSON.parse(rawData);
          if (data.source === "staging" && data.stagingId) {
            const res = await apiPost("/api/staging/allocate", {
              staging_id: data.stagingId,
              id: data.formId || data.stagingId,
              race: grp.raceKey,
              tree: grp.treeKey,
              tree_filename: grp.treeObj?.arquivo || `${grp.treeKey}.json`,
              conflict_strategy: "merge",
            });
            applyServerState(res);
            if (res.allocated_form?.id) {
              selectForm(grp.raceKey, grp.treeKey, res.allocated_form.id);
            }
            showToast(tr(`Allocated '${data.formName || data.formId}' into ${grp.raceName} / ${grp.treeKey}!`, `'${data.formName || data.formId}' alocada em ${grp.raceName} / ${grp.treeKey}!`));
            return;
          }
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
          showToast(tr(`Form moved to ${grp.raceName} / ${grp.treeKey}!`, `Forma movida para ${grp.raceName} / ${grp.treeKey}!`));
        } catch (err) {
          showToast(tr(`Move failed: ${err.message}`, `Erro ao mover: ${err.message}`), true);
        }
      });

      const stageList = document.createElement("div");
      stageList.className = "tree-stage-list";

      const grpRaceDefs = getMergedRaceDefaults(grp.raceKey, grp.treeKey);
      matchingForms.forEach((f, idx) => {
        const itemKey = `${grp.raceKey}::${grp.treeKey}::${f.id}`;
        const isSelected = state.selectedFormKey === itemKey;
        const isEdited = state.modifiedFormKeys && state.modifiedFormKeys.has(itemKey);

        const stageRow = document.createElement("div");
        stageRow.className = "tree-stage-item" + (isSelected ? " selected" : "");
        stageRow.dataset.formKey = itemKey;
        stageRow.draggable = true;

        const fVis = f.visual || {};
        const stageAuraColor = safeCssHexColor(fVis.cor_aura, safeCssHexColor(grpRaceDefs?.auraColor, "#38BDF8"));
        const stageHairColor = safeCssHexColor(fVis.cor_cabelo, stageAuraColor);
        const safeStageNum = Number.isFinite(Number(f.nivel_habilidade)) && Number(f.nivel_habilidade) > 0
          ? Math.trunc(Number(f.nivel_habilidade))
          : idx + 1;
        stageRow.style.setProperty("--stage-aura-color", stageAuraColor);

        const tier = computeClientPowerTier(f.multiplicadores_detalhados || {});
        const tierClass = `tier-${Math.min(10, Math.max(1, tier))}`;
        const editedDotHtml = isEdited
          ? `<span class="stage-edited-dot" title="${tr("Modified in this session", "Editada nesta sessão")}"></span>`
          : "";

        stageRow.innerHTML = `
          <div class="stage-item-left">
            <span class="stage-color-swatch" style="background:${escapeHtml(stageAuraColor)}; box-shadow: 0 0 0 1px ${escapeHtml(stageHairColor)}55;" title="Aura: ${escapeHtml(stageAuraColor)}"></span>
            <span class="badge badge-tp" style="font-size:9px; padding:1px 4px;">#${safeStageNum}</span>
            <span class="stage-item-name">${escapeHtml(f.nome || f.id)}</span>
            ${editedDotHtml}
          </div>
          <div class="stage-item-right">
            <span class="tier-badge ${tierClass}">T${tier}</span>
            <span class="stage-item-drag" title="Arraste para reorganizar">:::</span>
          </div>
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
          document.querySelectorAll(".tree-stage-item").forEach((el) => el.classList.remove("drag-over", "staging-drop-hover"));
        });

        stageRow.addEventListener("dragover", (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          stageRow.classList.add("drag-over");
          if (window._draggingStagingItem) stageRow.classList.add("staging-drop-hover");
        });

        stageRow.addEventListener("dragleave", () => {
          stageRow.classList.remove("drag-over", "staging-drop-hover");
        });

        stageRow.addEventListener("drop", async (e) => {
          e.preventDefault();
          e.stopPropagation();
          stageRow.classList.remove("drag-over", "staging-drop-hover");
          let rawData = e.dataTransfer.getData("text/plain");
          if (!rawData) return;
          try {
            const data = JSON.parse(rawData);
            // Visual drop from Staging Dock directly onto an existing transformation
            if (data.source === "staging" && data.stagingId) {
              openVisualDropModal(data, grp.raceKey, grp.treeKey, grp.treeObj?.arquivo || `${grp.treeKey}.json`, f);
              return;
            }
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
                showToast(tr("Stage reordered!", "Estágio reordenado!"));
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
              showToast(tr(`Form moved to ${grp.raceName} / ${grp.treeKey}!`, `Forma movida para ${grp.raceName} / ${grp.treeKey}!`));
            }
          } catch (err) {
            showToast(tr(`Reposition failed: ${err.message}`, `Erro ao reposicionar: ${err.message}`), true);
          }
        });

        stageList.appendChild(stageRow);
      });

      groupCard.appendChild(header);
      groupCard.appendChild(stageList);
      container.appendChild(groupCard);
    });

    if (renderedGroups === 0) {
      container.innerHTML = `
        <div style="text-align:center; padding:22px 12px; color:var(--text-muted); font-size:12px;">
          <div>${tr("No transformations matched this filter.", "Nenhuma transformação encontrada neste filtro.")}</div>
          ${filterText ? `<button id="btnResetTreeFilterEmpty" type="button" class="btn btn-xs btn-cyan" style="margin-top:8px;">${tr("Clear Search", "Limpar Busca")}</button>` : ""}
        </div>`;
      el("btnResetTreeFilterEmpty")?.addEventListener("click", () => {
        if (el("treeSearchInput")) el("treeSearchInput").value = "";
        if (el("btnClearTreeSearch")) el("btnClearTreeSearch").style.display = "none";
        renderTreeAccordion();
      });
    }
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
    if (state.three) state.three.needsCameraFit = true;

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
    const tier = computeClientPowerTier(multsForTier);
    const sum6ForTier = computeMainAttributesSum(multsForTier);
    updateTierBadgesDOM(tier, sum6ForTier);

    el("inspAddonBadge").textContent = form.addon_origem || "Core";

    // Populate stage quick select
    const stageSel = el("stageQuickSelect");
    stageSel.innerHTML = "";
    (treeObj.formas || []).forEach((sf) => {
      const opt = document.createElement("option");
      opt.value = sf.id;
      opt.textContent = `${tr("Stage", "Nível")} ${sf.nivel_habilidade || 1}: ${sf.nome || sf.id}`;
      if (sf.id === form.id) opt.selected = true;
      stageSel.appendChild(opt);
    });

    // Populate Move Form Dropdowns
    const moveRaceSel = el("inspMoveRaceSelect");
    const moveTreeSel = el("inspMoveTreeSelect");
    if (moveRaceSel && moveTreeSel && state.catalog) {
      moveRaceSel.innerHTML = "";
      Object.entries(state.catalog.racas || {}).forEach(([rId, rObj]) => {
        if (rId !== raceKey && isRaceHiddenByDisabledAddons(rId, rObj)) return;
        const opt = document.createElement("option");
        opt.value = rId;
        opt.textContent = getRaceDisplayName(rObj, rId);
        if (rId === raceKey) opt.selected = true;
        moveRaceSel.appendChild(opt);
      });
      if (state.catalog.formas_universais_e_stack && Object.keys(state.catalog.formas_universais_e_stack).length > 0) {
        const uniOpt = document.createElement("option");
        uniOpt.value = "universal";
        uniOpt.textContent = tr("Universal & Stack Forms", "Formas Universais & Stack");
        if (raceKey === "universal") uniOpt.selected = true;
        moveRaceSel.appendChild(uniOpt);
      }

      function updateMoveTrees(selectedRId) {
        moveTreeSel.innerHTML = "";
        if (selectedRId === "universal") {
          Object.entries(state.catalog.formas_universais_e_stack || {}).forEach(([gId, gData]) => {
            const visForms = (gData?.formas || []).filter((f) => !isFormHiddenByDisabledAddons(f));
            if (visForms.length === 0 && !(raceKey === "universal" && gId === treeKey)) return;
            const opt = document.createElement("option");
            opt.value = gId;
            opt.textContent = gData.arquivo || `${gId}.json`;
            if (raceKey === "universal" && gId === treeKey) opt.selected = true;
            moveTreeSel.appendChild(opt);
          });
          return;
        }
        const rData = state.catalog.racas?.[selectedRId];
        if (rData) {
          Object.entries(rData.arvores_de_transformacao || {}).forEach(([tId, tData]) => {
            const visForms = (tData?.formas || []).filter((f) => !isFormHiddenByDisabledAddons(f));
            if (visForms.length === 0 && !(selectedRId === raceKey && tId === treeKey)) return;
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
    const tpNumVal = form.custo_tp_numerico ?? 0;
    el("inpTp").value = tpNumVal;
    updateTpPreviewBadge(tpNumVal);
    el("inpSkillLvl").value = form.nivel_habilidade ?? 1;
    el("chkBuyMaster").checked = Boolean(form.comprar_no_mestre);

    // Origin badge + Custom Model section visibility (hidden on original forms, unlocked on custom/cloned forms)
    const isCustomForm = Boolean(form.origem_custom);
    const originBadge = el("inspOriginBadge");
    if (originBadge) {
      const addonSrc = String(form.addon_origem || "").trim();
      if (isCustomForm) {
        originBadge.className = "badge badge-origin-custom";
        originBadge.textContent = tr("Custom / Clone", "Custom / Cópia");
      } else if (addonSrc && !/^(core|dragonminez|base)$/i.test(addonSrc)) {
        originBadge.className = "badge badge-origin-addon";
        originBadge.textContent = `Addon: ${addonSrc}`;
      } else {
        originBadge.className = "badge badge-origin-original";
        originBadge.textContent = tr("Original", "Original");
      }
    }
    const customModelSection = el("visCustomModelSection");
    if (customModelSection) {
      customModelSection.style.display = isCustomForm ? "block" : "none";
    }

    // Master dropdown (respects active Studio addons while keeping current master if already linked)
    const mSel = el("inpMasterSelect");
    const curMasterLow = String(form.mestre || "").trim().toLowerCase();
    mSel.innerHTML = `<option value="">${tr("— No master linked —", "— Nenhum mestre vinculado —")}</option>`;
    (state.catalog.opcoes_mestres || []).forEach((m) => {
      const mSrc = m.addon_source || "dragonminez";
      const isCur = curMasterLow && curMasterLow.split(",").map((x) => x.trim()).includes(m.id.toLowerCase());
      if (!isCur && !isAddonActiveInStudio(mSrc)) return;
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = m.nome;
      if (curMasterLow && curMasterLow === m.id.toLowerCase()) {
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
    const previewSpec = resolveEffectivePreviewSpec(raceKey, treeKey, form.id);
    const effectiveRace = previewSpec.race || raceKey;
    const raceDefs = getMergedRaceDefaults(raceKey, treeKey, form.id);
    if (el("visAuraStyle")) {
      const rawStyle = String(vis.estilo_aura || "dragonminez").toLowerCase();
      const ultraOn = isAddonActiveInStudio("dmzultra");
      el("visAuraStyle").value = (ultraOn && rawStyle !== "dragonminez") ? "dmzultra" : "dragonminez";
    }
    el("visHairType").value = normalizeHairTypeSelectValue(vis.tipo_cabelo, form.id, effectiveRace);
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
    populateSkinVariantSelect(raceKey, vis.skin_variant || "", treeKey, form.id);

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
    el("visLightningToggle").checked = Boolean(raios.ativo ?? raios.ativado);
    el("visLightningHex").value = raios.cor || "#38BDF8";
    el("visLightningColorPicker").value = (raios.cor && raios.cor.startsWith("#") && raios.cor.length === 7) ? raios.cor : "#38BDF8";

    const manto = vis.manto || {};
    el("visCloakToggle").checked = Boolean(manto.ativado);
    el("visCloakHex").value = manto.cor || auraHex;
    el("visCloakColorPicker").value = (manto.cor && manto.cor.startsWith("#") && manto.cor.length === 7) ? manto.cor : "#A78BFA";
    el("visCloakOpacity").value = manto.opacidade ?? 0.45;

    // Outline Shader (DMZ 2.2+)
    const ol = vis.outline_shader && typeof vis.outline_shader === "object" ? vis.outline_shader : {};
    if (el("visOutlineEnabled")) el("visOutlineEnabled").checked = Boolean(ol.enabled);
    const olP = ol.primaryColor || "#FFFFFF";
    const olS = ol.secondaryColor || "#38BDF8";
    if (el("visOutlinePrimaryHex")) el("visOutlinePrimaryHex").value = olP;
    if (el("visOutlinePrimaryPicker")) el("visOutlinePrimaryPicker").value = /^#[0-9A-Fa-f]{6}$/.test(olP) ? olP : "#FFFFFF";
    if (el("visOutlineSecondaryHex")) el("visOutlineSecondaryHex").value = olS;
    if (el("visOutlineSecondaryPicker")) el("visOutlineSecondaryPicker").value = /^#[0-9A-Fa-f]{6}$/.test(olS) ? olS : "#38BDF8";
    if (el("visOutlineThickness")) el("visOutlineThickness").value = ol.outlineThickness ?? 1.0;
    if (el("visOutlineFireIntensity")) el("visOutlineFireIntensity").value = ol.fireIntensity ?? 0.5;
    if (el("visOutlineColorMode")) el("visOutlineColorMode").value = ol.colorMode || "pulse";

    // DMZ 2.2.1 Native Form Layers, Head Bones, Forced Hair & Animation
    if (el("visTransfAnim")) el("visTransfAnim").value = vis.animacao_transformacao || "transf.generic";
    if (el("visAuraType")) el("visAuraType").value = vis.tipo_aura || "kakarot";
    if (el("visForcedHairCode")) el("visForcedHairCode").value = vis.hair_code_forcado || "";
    if (el("visKeepBaseHeadBones")) el("visKeepBaseHeadBones").checked = Boolean(vis.keep_base_head_bones);
    if (el("visExtraFormLayer")) el("visExtraFormLayer").value = vis.extra_form_layer || "";
    const efCol = vis.extra_form_color || "";
    if (el("visExtraFormColorHex")) el("visExtraFormColorHex").value = efCol;
    if (el("visExtraFormColorPicker")) el("visExtraFormColorPicker").value = /^#[0-9A-Fa-f]{6}$/.test(efCol) ? efCol : "#FFFFFF";
    if (el("visExtraAuraLayer")) el("visExtraAuraLayer").value = vis.extra_aura_layer ?? -1;
    if (el("visExtraAuraType")) el("visExtraAuraType").value = vis.extra_aura_type || "";
    const eaCol = vis.extra_aura_color || "";
    if (el("visExtraAuraColorHex")) el("visExtraAuraColorHex").value = eaCol;
    if (el("visExtraAuraColorPicker")) el("visExtraAuraColorPicker").value = /^#[0-9A-Fa-f]{6}$/.test(eaCol) ? eaCol : "#FFFFFF";

    // Tab 3: Passivas & Efeitos (mobEffects + Passiva Racial + Custos de Itens)
    if (el("mst_share_with")) {
      el("mst_share_with").value = Array.isArray(mst.compartilhar_com)
        ? mst.compartilhar_com.join(", ")
        : String(mst.compartilhar_com || "");
    }
    if (el("mst_share_mult")) {
      el("mst_share_mult").value = mst.mult_compartilhamento ?? 0;
    }
    renderMobEffectsList(Array.isArray(form.efeitos_passivos) ? form.efeitos_passivos : []);
    renderItemCostsSummary(form.custos_itens || {});
    populateInspectorRacialSkill(raceKey);

    // Tab 4: Sagas & Requisitos (DMZ 2.2.1 full coverage)
    const reqs = form.requisitos || {};
    el("req_dmz_lvl").value = reqs.nivel_dmz_minimo ?? 1;
    el("req_lvl_req").value = reqs.nivel_requisito ?? 0;
    if (el("req_form_req_type")) el("req_form_req_type").value = reqs.tipo_requisito_forma || "all";
    if (el("req_unlock_mastery")) el("req_unlock_mastery").value = reqs.maestria_desbloqueio ?? 0;
    if (el("req_stack_mastery")) el("req_stack_mastery").value = reqs.maestria_stack ?? 0;
    if (el("req_otherworld_drain")) el("req_otherworld_drain").value = reqs.dreno_outro_mundo_maestria ?? 1.0;
    if (el("req_free_mastery")) el("req_free_mastery").value = reqs.maestria_transf_gratis ?? 0;

    // Saga select grouped by saga with every quest (`saga_id:quest_num`)
    populateSagaTwoStepUI(reqs.saga || "");
    el("req_saga").value = reqs.saga || "";

    // Prior form select & Incompatible form select across ALL trees of current race + Universal (`treeKey.formId`)
    populateRaceFormsGroupedSelect(el("req_prev_form_select"), raceKey, form.id, reqs.forma_previa || "", tr("— No prior form required —", "— Nenhuma forma prévia exigida —"));
    el("req_prev_form").value = reqs.forma_previa || "";

    populateRaceFormsGroupedSelect(el("req_incompatible_select"), raceKey, form.id, "", tr("+ Add incompatible form...", "+ Adicionar forma incompatível..."));

    // Incompatible tags (filter blank entries!)
    const cleanedIncomp = (Array.isArray(reqs.incompativel_com) ? reqs.incompativel_com : [])
      .map((x) => String(x || "").trim())
      .filter(Boolean);
    renderIncompatibleTags(cleanedIncomp);
  }

  function populateSagaSelectWithQuests(selectEl, currentVal = "") {
    if (!selectEl) return;
    const cur = String(currentVal || "").trim();
    const curLow = cur.toLowerCase();
    selectEl.innerHTML = `<option value="">${tr("— No saga required —", "— Nenhuma saga exigida —")}</option>`;
    let matched = false;

    (state.catalog?.opcoes_sagas || []).forEach((s) => {
      const sagaAddon = String(s?.addon_source || "dragonminez");
      const matchesCur = Boolean(curLow && s?.id && (curLow === String(s.id).toLowerCase() || curLow.startsWith(`${String(s.id).toLowerCase()}:`)));
      if (!matchesCur && !isAddonActiveInStudio(sagaAddon)) return;
      const quests = Array.isArray(s.quests) ? s.quests : [];
      if (quests.length > 0) {
        const og = document.createElement("optgroup");
        og.label = `${s.nome || s.id} (${s.id})`;
        quests.forEach((q) => {
          const val = String(q.valor || `${s.id}:${q.numero}`).trim();
          const opt = document.createElement("option");
          opt.value = val;
          opt.textContent = `#${q.numero} — ${q.titulo || val} (${val})`;
          if (cur && val.toLowerCase() === curLow) {
            opt.selected = true;
            matched = true;
          }
          og.appendChild(opt);
        });
        selectEl.appendChild(og);
      } else if (s.id) {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = `${s.nome || s.id} (${s.id})`;
        if (cur && String(s.id).toLowerCase() === curLow) {
          opt.selected = true;
          matched = true;
        }
        selectEl.appendChild(opt);
      }
    });

    if (cur && !matched) {
      const customOg = document.createElement("optgroup");
      customOg.label = tr("Custom / Current Value", "Valor Atual / Custom");
      const opt = document.createElement("option");
      opt.value = cur;
      opt.textContent = cur;
      opt.selected = true;
      customOg.appendChild(opt);
      selectEl.appendChild(customOg);
    }
  }

  function populateRaceFormsGroupedSelect(selectEl, raceKey, currentFormId, selectedVal, placeholderLabel) {
    if (!selectEl) return;
    const sel = String(selectedVal || "").trim();
    const selLow = sel.toLowerCase();
    selectEl.innerHTML = `<option value="">${escapeHtml(placeholderLabel)}</option>`;
    let matched = false;

    const addGroupOpts = (groupLabel, groupKey, formsList) => {
      const validForms = (formsList || []).filter((pf) => {
        if (!pf || !pf.id || pf.id === currentFormId) return false;
        const canonical = `${groupKey}.${pf.id}`.toLowerCase();
        const isCurrentSel = Boolean(sel && (selLow === canonical || selLow === String(pf.id).toLowerCase()));
        return isCurrentSel || !isFormHiddenByDisabledAddons(pf);
      });
      if (validForms.length === 0) return;
      const og = document.createElement("optgroup");
      og.label = groupLabel;
      validForms.forEach((pf) => {
        const canonical = `${groupKey}.${pf.id}`;
        const opt = document.createElement("option");
        opt.value = canonical;
        opt.textContent = `${pf.nome || pf.id} (${canonical})`;
        if (sel && (selLow === canonical.toLowerCase() || selLow === String(pf.id).toLowerCase())) {
          opt.selected = true;
          matched = true;
        }
        og.appendChild(opt);
      });
      selectEl.appendChild(og);
    };

    if (raceKey && raceKey !== "universal" && state.catalog?.racas?.[raceKey]) {
      const trees = state.catalog.racas[raceKey].arvores_de_transformacao || {};
      Object.entries(trees).forEach(([tKey, tObj]) => {
        addGroupOpts(`${tObj.arquivo || `${tKey}.json`}`, tKey, tObj.formas || []);
      });
    }

    const univ = state.catalog?.formas_universais_e_stack || {};
    Object.entries(univ).forEach(([gKey, gObj]) => {
      addGroupOpts(`${tr("Universal", "Universal")} · ${gObj.arquivo || `${gKey}.json`}`, gKey, gObj.formas || []);
    });

    if (sel && !matched) {
      const customOg = document.createElement("optgroup");
      customOg.label = tr("Current / Custom", "Atual / Custom");
      const opt = document.createElement("option");
      opt.value = sel;
      opt.textContent = sel;
      opt.selected = true;
      customOg.appendChild(opt);
      selectEl.appendChild(customOg);
    }
  }

  function saveFieldChange(sectionKey, fieldKey, newValue) {
    if (!state.activeForm) return;
    if (sectionKey) {
      state.activeForm[sectionKey] = {
        ...(state.activeForm[sectionKey] || {}),
        [fieldKey]: newValue,
      };
      if (state.dirtyFields) state.dirtyFields.add(`${sectionKey}.${fieldKey}`);
    } else {
      state.activeForm[fieldKey] = newValue;
      if (state.dirtyFields) state.dirtyFields.add(fieldKey);
    }
    state.dirty = true;
    if (el("statusDirtyPill")) el("statusDirtyPill").style.display = "inline-block";
    persistFormUpdateToServer();
  }

  function renderIncompatibleTags(incompList) {
    const container = el("incompatibleTagsContainer");
    if (!container) return;
    container.innerHTML = "";
    const cleanList = (Array.isArray(incompList) ? incompList : [])
      .map((x) => String(x || "").trim())
      .filter(Boolean);

    if (cleanList.length === 0) {
      container.innerHTML = `<span class="text-xs text-muted">${tr("No incompatible forms configured.", "Nenhuma forma incompatível configurada.")}</span>`;
      return;
    }

    cleanList.forEach((id) => {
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
        const nextList = cleanList.filter((x) => x !== id);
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
        if (tab === "passives") el("tabPanelPassives")?.classList.add("active");
        if (tab === "reqs") el("tabPanelReqs")?.classList.add("active");
      });
    });

    // Inputs change listeners for Tab 1 (Stats & Drains) + Shared Mastery
    const statsInputs = [
      "inpTp", "inpSkillLvl", "chkBuyMaster", "inpMasterSelect",
      "mult_str", "mult_pwr", "mult_def", "mult_skp", "mult_spd", "mult_atk_spd",
      "mult_stm", "mult_vit", "mult_ene", "dr_ki", "dr_stm", "dr_hp", "dr_stm_hit",
      "dr_stack_mult", "chkStackable", "mst_max", "mst_instant", "mst_hit_dealt",
      "mst_hit_rcv", "mst_passive", "mst_cost_mult", "mst_stat_mult",
      "mst_share_with", "mst_share_mult",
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
    el("simClassSelect")?.addEventListener("change", () => {
      state.simClassSelected = el("simClassSelect")?.value || null;
      recalculateStatsAndBars();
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
      ["visOutlinePrimaryPicker", "visOutlinePrimaryHex"],
      ["visOutlineSecondaryPicker", "visOutlineSecondaryHex"],
      ["visExtraFormColorPicker", "visExtraFormColorHex"],
      ["visExtraAuraColorPicker", "visExtraAuraColorHex"],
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
    [
      "visAuraStyle", "visHairType", "visModelType", "visCustomModel",
      "visSkinVariantSelect", "visModModelSelect", "visModelScale",
      "visEmissiveToggle", "visLightningToggle", "visLightningDensity", "visCloakToggle", "visCloakOpacity",
      "visOutlineEnabled", "visOutlineThickness", "visOutlineFireIntensity", "visOutlineColorMode",
      "visTransfAnim", "visAuraType", "visForcedHairCode", "visKeepBaseHeadBones",
      "visExtraFormLayer", "visExtraAuraLayer", "visExtraAuraType",
    ].forEach((id) => {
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

    // Sagas & Requisitos inputs (full 2-way binding)
    el("req_saga_select")?.addEventListener("change", (e) => {
      el("req_saga").value = e.target.value;
      markDirtyByInputId("req_saga");
      syncActiveFormFromDOM();
      persistFormUpdateToServer();
    });

    el("req_prev_form_select")?.addEventListener("change", (e) => {
      el("req_prev_form").value = e.target.value;
      markDirtyByInputId("req_prev_form");
      syncActiveFormFromDOM();
      persistFormUpdateToServer();
    });

    [
      "req_dmz_lvl",
      "req_lvl_req",
      "req_saga",
      "req_prev_form",
      "req_form_req_type",
      "req_unlock_mastery",
      "req_stack_mastery",
      "req_otherworld_drain",
      "req_free_mastery",
    ].forEach((id) => {
      const inp = el(id);
      if (!inp) return;
      inp.addEventListener("change", () => {
        markDirtyByInputId(id);
        syncActiveFormFromDOM();
        persistFormUpdateToServer();
      });
    });

    const addIncompatibleFormId = (rawVal) => {
      const val = String(rawVal || "").trim();
      if (!val || !state.activeForm) return;
      const curList = (Array.isArray(state.activeForm.requisitos?.incompativel_com) ? state.activeForm.requisitos.incompativel_com : [])
        .map((x) => String(x || "").trim())
        .filter(Boolean);
      if (!curList.includes(val)) {
        const nextList = [...curList, val];
        saveFieldChange("requisitos", "incompativel_com", nextList);
        renderIncompatibleTags(nextList);
      }
    };

    el("req_incompatible_select")?.addEventListener("change", (e) => {
      if (e.target.value) {
        addIncompatibleFormId(e.target.value);
        e.target.value = "";
      }
    });

    document.querySelectorAll(".btn-incompat-quick").forEach((btn) => {
      btn.addEventListener("click", () => {
        addIncompatibleFormId(btn.dataset.incompatQuick || "ultimate.ultimate");
      });
    });

    // Item Costs add button (Tab 3)
    el("btnAddItemCost")?.addEventListener("click", () => {
      if (!state.activeForm) return;
      const costType = el("newItemCostType")?.value === "duracao" ? "duracao" : "ativacao";
      const itemId = String(el("newItemCostId")?.value || "").trim();
      if (!itemId) {
        showToast(tr("Enter an Item ID or tag first.", "Informe o ID ou tag do item primeiro."), true);
        return;
      }
      const numVal = Math.max(1, parseInt(el("newItemCostCount")?.value || "1", 10) || 1);
      const consumeFlag = Boolean(el("newItemCostConsume")?.checked);
      const curCustos = {
        ativacao: Array.isArray(state.activeForm.custos_itens?.ativacao) ? [...state.activeForm.custos_itens.ativacao] : [],
        duracao: Array.isArray(state.activeForm.custos_itens?.duracao) ? [...state.activeForm.custos_itens.duracao] : [],
      };
      if (costType === "duracao") {
        curCustos.duracao.push({ itemId, durationSeconds: numVal, consume: consumeFlag });
      } else {
        curCustos.ativacao.push({ itemId, count: numVal, consume: consumeFlag });
      }
      state.activeForm.custos_itens = curCustos;
      if (state.dirtyFields) state.dirtyFields.add("custos_itens");
      if (el("newItemCostId")) el("newItemCostId").value = "";
      renderItemCostsSummary(curCustos);
      state.dirty = true;
      if (el("statusDirtyPill")) el("statusDirtyPill").style.display = "inline-block";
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
      const fv = state.three.fittedView || { dist: 56, targetY: 17 };
      state.three.camera.position.set(0, fv.targetY + fv.dist * 0.04, fv.dist);
      state.three.controls.target.set(0, fv.targetY, 0);
      state.three.controls.update();
    });

    el("btnThreeBack")?.addEventListener("click", () => {
      const fv = state.three.fittedView || { dist: 56, targetY: 17 };
      state.three.camera.position.set(0, fv.targetY + fv.dist * 0.04, -fv.dist);
      state.three.controls.target.set(0, fv.targetY, 0);
      state.three.controls.update();
    });

    el("btnThreeZoomIn")?.addEventListener("click", () => {
      const target = state.three.controls.target;
      const offset = state.three.camera.position.clone().sub(target).multiplyScalar(0.84);
      state.three.camera.position.copy(target).add(offset);
      state.three.controls.update();
    });

    el("btnThreeZoomOut")?.addEventListener("click", () => {
      const target = state.three.controls.target;
      const offset = state.three.camera.position.clone().sub(target).multiplyScalar(1.18);
      state.three.camera.position.copy(target).add(offset);
      state.three.controls.update();
    });

    el("btnThreeReset")?.addEventListener("click", () => {
      state.three.characterGroup.rotation.set(0, 0, 0);
      if (typeof state.three.fitCameraAndAura === "function") {
        state.three.fitCameraAndAura(true);
      } else {
        state.three.camera.position.set(20, 21, 52);
        state.three.controls.target.set(0, 17, 0);
      }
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

    // Staging Dock Toggle & Positioning
    el("btnToggleStagingDock")?.addEventListener("click", () => {
      setStagingDockOpen(!state.stagingOpen);
    });
    el("btnCloseStagingDock")?.addEventListener("click", () => {
      setStagingDockOpen(false);
    });
    window.addEventListener("resize", () => {
      if (state.stagingOpen) positionStagingDrawer();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.stagingOpen) {
        const anyModalOpen = Array.from(document.querySelectorAll(".modal-backdrop")).some(
          (m) => m.style.display && m.style.display !== "none"
        );
        if (!anyModalOpen) {
          setStagingDockOpen(false);
        }
      }
    });

    // Stage Cloning / Auto-Scaling / Deletion
    el("btnDuplicateStage")?.addEventListener("click", handleCloneStage);
    el("cloneStageBtn")?.addEventListener("click", handleCloneStage);
    el("btnAutoScaleStage")?.addEventListener("click", handleAutoScaleStage);
    el("scaleGroupBtn")?.addEventListener("click", () => {
      openBatchBalanceModal();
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
      ...(state.activeForm.maestria || {}),
      maestria_maxima: parseFloat(el("mst_max")?.value || "100"),
      maestria_transf_instantanea: parseFloat(el("mst_instant")?.value || "40"),
      ganho_golpe_dado: parseFloat(el("mst_hit_dealt")?.value || "0.025"),
      ganho_dano_recebido: parseFloat(el("mst_hit_rcv")?.value || "0.025"),
      ganho_passivo_5s: parseFloat(el("mst_passive")?.value || "0.01"),
      mult_custo_maestria_max: parseFloat(el("mst_cost_mult")?.value || "0.75"),
      mult_status_maestria_max: parseFloat(el("mst_stat_mult")?.value || "1.0"),
      compartilhar_com: el("mst_share_with")
        ? String(el("mst_share_with").value || "").split(",").map((s) => s.trim()).filter(Boolean)
        : (state.activeForm.maestria?.compartilhar_com || []),
      mult_compartilhamento: parseFloat(el("mst_share_mult")?.value || "0"),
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
      estilo_aura: el("visAuraStyle")?.value || "dmzultra",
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
        ativo: Boolean(el("visLightningToggle")?.checked),
        ativado: Boolean(el("visLightningToggle")?.checked),
        cor: el("visLightningHex")?.value || "#38BDF8",
      },
      manto: {
        ativado: Boolean(el("visCloakToggle")?.checked),
        cor: el("visCloakHex")?.value || "#FFE600",
        opacidade: parseFloat(el("visCloakOpacity")?.value || "0.45"),
      },
      outline_shader: el("visOutlineEnabled")
        ? {
            ...(prevVis.outline_shader && typeof prevVis.outline_shader === "object" ? prevVis.outline_shader : {}),
            enabled: Boolean(el("visOutlineEnabled").checked),
            primaryColor: el("visOutlinePrimaryHex")?.value || "#FFFFFF",
            secondaryColor: el("visOutlineSecondaryHex")?.value || "#38BDF8",
            outlineThickness: parseFloat(el("visOutlineThickness")?.value || "1.0"),
            fireIntensity: parseFloat(el("visOutlineFireIntensity")?.value || "0.5"),
            colorMode: el("visOutlineColorMode")?.value || "pulse",
          }
        : prevVis.outline_shader,
      animacao_transformacao: el("visTransfAnim") ? String(el("visTransfAnim").value || "").trim() || "transf.generic" : (prevVis.animacao_transformacao || "transf.generic"),
      tipo_aura: el("visAuraType") ? String(el("visAuraType").value || "").trim() || "kakarot" : (prevVis.tipo_aura || "kakarot"),
      hair_code_forcado: el("visForcedHairCode") ? String(el("visForcedHairCode").value || "").trim() : (prevVis.hair_code_forcado || ""),
      keep_base_head_bones: el("visKeepBaseHeadBones") ? Boolean(el("visKeepBaseHeadBones").checked) : Boolean(prevVis.keep_base_head_bones),
      extra_form_layer: el("visExtraFormLayer") ? String(el("visExtraFormLayer").value || "").trim() : (prevVis.extra_form_layer || ""),
      extra_form_color: el("visExtraFormColorHex") ? String(el("visExtraFormColorHex").value || "").trim() : (prevVis.extra_form_color || ""),
      extra_aura_layer: el("visExtraAuraLayer") ? parseInt(el("visExtraAuraLayer").value || "-1", 10) : (prevVis.extra_aura_layer ?? -1),
      extra_aura_type: el("visExtraAuraType") ? String(el("visExtraAuraType").value || "").trim() : (prevVis.extra_aura_type || ""),
      extra_aura_color: el("visExtraAuraColorHex") ? String(el("visExtraAuraColorHex").value || "").trim() : (prevVis.extra_aura_color || ""),
    };

    const prevReqs = state.activeForm.requisitos || {};
    state.activeForm.requisitos = {
      ...prevReqs,
      nivel_dmz_minimo: parseInt(el("req_dmz_lvl")?.value || "1", 10),
      nivel_requisito: parseInt(el("req_lvl_req")?.value || "0", 10),
      saga: el("req_saga")?.value || "",
      forma_previa: el("req_prev_form")?.value || "",
      tipo_requisito_forma: el("req_form_req_type")?.value || prevReqs.tipo_requisito_forma || "all",
      maestria_desbloqueio: parseFloat(el("req_unlock_mastery")?.value || "0"),
      maestria_stack: parseFloat(el("req_stack_mastery")?.value || "0"),
      maestria_transf_gratis: parseFloat(el("req_free_mastery")?.value || "0"),
      dreno_outro_mundo_maestria: parseFloat(el("req_otherworld_drain")?.value || "1.0"),
      incompativel_com: (Array.isArray(prevReqs.incompativel_com) ? prevReqs.incompativel_com : [])
        .map((x) => String(x || "").trim())
        .filter(Boolean),
    };

    state.dirty = true;
    el("statusDirtyPill").style.display = "inline-block";
  }

  let saveDebounceTimer = null;
  let pendingFormUpdate = null;

  function _buildFormUpdatePayload(snap) {
    const formObj = snap.forma || {};
    const isUniversal = snap.raca === "universal" || snap.raca === "formas_universais_e_stack";
    return {
      ...formObj,
      escopo: isUniversal ? "universal" : "raca",
      grupo: isUniversal ? snap.arvore : undefined,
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
    setSyncingState(true);
    try {
      const payload = _buildFormUpdatePayload(snap);
      const res = await apiPost("/api/update-form", payload);
      applyServerState(res);
      if (state.selectedFormKey === snap.chave_forma && res?.catalog) {
        const refreshed = _findCatalogForm(res.catalog, snap.raca, snap.arvore, snap.id);
        if (refreshed) state.activeForm = refreshed;
      }
    } catch (err) {
      showToast(tr(`Failed to save form: ${err.message}`, `Erro ao salvar forma: ${err.message}`), true);
    } finally {
      if (!pendingFormUpdate) setSyncingState(false);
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
    setSyncingState(false);
    return Promise.resolve();
  }

  function persistFormUpdateToServer() {
    if (!state.activeForm) return;
    setSyncingState(true);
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
    openCloneFormModal();
  }

  async function handleAutoScaleStage() {
    if (!state.selectedTree) return;
    const ok = await showConfirmDialog({
      title: tr("Auto-Scale Group", "Escala Automática do Grupo"),
      message: tr(
        "Apply automatic scaling (+15% multipliers / +10% drains) sequentially across all stages in this group?",
        "Deseja aplicar escala automática (+15% mult / +10% dreno) sequencialmente em todos os estágios deste grupo?"
      ),
      confirmText: tr("Apply Scale", "Aplicar Escala"),
    });
    if (!ok) return;
    try {
      const res = await apiPost("/api/form/auto-scale", {
        race: state.selectedRace,
        tree: state.selectedTree,
        mult_step_pct: 15.0,
        drain_step_pct: 10.0,
      });
      applyServerState(res);
      showToast(tr("Auto-scale applied to tree!", "Escala automática aplicada na árvore!"));
    } catch (err) {
      showToast(`Erro na escala: ${err.message}`, true);
    }
  }

  async function handleDeleteForm() {
    if (!state.activeForm) return;
    const ok = await showConfirmDialog({
      title: tr("Delete Transformation", "Excluir Transformação"),
      message: tr(
        `Delete '${state.activeForm.nome || state.activeForm.id}'? (You can undo with Ctrl+Z.)`,
        `Tem certeza que deseja excluir '${state.activeForm.nome || state.activeForm.id}'? (Você pode desfazer com Ctrl+Z.)`
      ),
      confirmText: tr("Delete", "Excluir"),
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await apiPost("/api/form/delete", {
        chave_forma: state.selectedFormKey,
        raca: state.selectedRace,
        arvore: state.selectedTree,
        id: state.activeForm.id,
      });
      applyServerState(res);
      showToast(tr("Form deleted!", "Forma excluída!"));
    } catch (err) {
      showToast(tr(`Delete failed: ${err.message}`, `Erro ao excluir: ${err.message}`), true);
    }
  }

  // ==================== STAGING DOCK & IMPORT/EXPORT ====================

  function positionStagingDrawer() {
    const drawer = el("stagingDockDrawer");
    const dockBar = el("stagingDockBar");
    if (!drawer || !dockBar) return;
    const rect = dockBar.getBoundingClientRect();
    const topPx = Math.max(76, Math.round(rect.bottom + 6));
    drawer.style.top = `${topPx}px`;

    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const measuredW = drawer.offsetWidth || Math.min(state.stagingExpanded ? 1320 : 1040, vw * 0.94);
    const barCenterX = rect.left + rect.width / 2;
    const halfW = measuredW / 2;
    const margin = 12;
    const clampedCenter = Math.max(halfW + margin, Math.min(vw - halfW - margin, barCenterX));
    drawer.style.left = `${Math.round(clampedCenter)}px`;
  }

  function setStagingDockOpen(open) {
    state.stagingOpen = Boolean(open);
    const drawer = el("stagingDockDrawer");
    if (drawer) {
      drawer.style.display = state.stagingOpen ? "flex" : "none";
      drawer.classList.toggle("expanded", Boolean(state.stagingExpanded));
    }
    if (el("stagingToggleIcon")) {
      el("stagingToggleIcon").textContent = state.stagingOpen ? "^" : "v";
    }
    if (state.stagingOpen) {
      renderStagingDock();
      positionStagingDrawer();
      requestAnimationFrame(() => positionStagingDrawer());
    }
  }

  function _stagingItemKey(item, fallbackIdx = 0) {
    return String(item?.staging_id || item?.id || `stg_${fallbackIdx}`);
  }

  function _normalizeStagingTreeFile(rawTree) {
    const clean = String(rawTree || "").trim();
    if (!clean) return "customforms.json";
    return clean.toLowerCase().endsWith(".json") ? clean : `${clean}.json`;
  }

  function _getStagingRowConfig(item, fallbackIdx = 0) {
    const sid = _stagingItemKey(item, fallbackIdx);
    const ov = state.stagingOverrides?.[sid] || {};
    const hintRace = String(item?.origin_hint?.race || "").trim();
    const hintTree = String(item?.origin_hint?.tree || "").trim();
    const fallbackRace = hintRace || (state.selectedRace !== "all" ? state.selectedRace : "saiyan") || "saiyan";
    const racas = state.catalog?.racas || {};
    const raceExists = fallbackRace === "universal" || Boolean(racas[fallbackRace]);

    let race = ov.race;
    let newRace = ov.newRace ?? "";
    if (!race) {
      if (raceExists || !hintRace) {
        race = fallbackRace;
      } else {
        race = "__new__";
        newRace = hintRace;
      }
    }
    const tree = _normalizeStagingTreeFile(ov.tree !== undefined ? ov.tree : (hintTree || "customforms.json"));
    const conflict = ov.conflict || "rename";
    return { sid, race, newRace, tree, conflict };
  }

  function _saveStagingRowOverride(sid, patch) {
    if (!state.stagingOverrides) state.stagingOverrides = {};
    state.stagingOverrides[sid] = { ...(state.stagingOverrides[sid] || {}), ...patch };
  }

  function _computeStagingItemStatus(item, cfg) {
    const diffSt = String(item?.origin_hint?.diff_status || "").toLowerCase();
    if (diffSt === "new" || diffSt === "modified" || diffSt === "identical") {
      return diffSt;
    }
    const fid = String(item?.id || "");
    if (!fid || !state.catalog) return "new";
    const effRace = cfg.race === "__new__" ? cfg.newRace.trim() : cfg.race;
    const stem = String(cfg.tree || "customforms.json").replace(/\.json$/i, "");
    let formsList = null;
    if (effRace === "universal") {
      formsList = state.catalog.formas_universais_e_stack?.[stem]?.formas;
    } else if (effRace && state.catalog.racas?.[effRace]) {
      formsList = state.catalog.racas[effRace].arvores_de_transformacao?.[stem]?.formas;
    }
    if (Array.isArray(formsList) && formsList.some((f) => f && f.id === fid)) {
      return "exists";
    }
    return "new";
  }

  function _formatCompactTp(tp) {
    const n = Number(tp || 0);
    if (!Number.isFinite(n) || n <= 0) return "";
    if (n >= 1000000) return `${(n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1)}M TP`;
    if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k TP`;
    return `${Math.round(n)} TP`;
  }

  function _updateSharedStagingTreeDatalist(chosenRace) {
    const dl = el("stagingSharedTreeDatalist");
    if (!dl || !state.catalog) return;
    const trees = chosenRace === "universal"
      ? (state.catalog.formas_universais_e_stack || {})
      : (state.catalog.racas?.[chosenRace]?.arvores_de_transformacao || {});
    const keys = new Set(["customforms.json"]);
    Object.entries(trees).forEach(([tKey, tObj]) => {
      keys.add(tObj.arquivo || `${tKey}.json`);
    });
    dl.innerHTML = Array.from(keys)
      .sort()
      .map((fname) => `<option value="${escapeHtml(fname)}"></option>`)
      .join("");
  }

  function _getStagingRaceLabel(rKey) {
    if (!rKey || rKey === "__unknown__") return tr("Unassigned", "Sem Raça");
    if (rKey === "universal") return tr("Universal & Stack", "Universal & Stack");
    const rObj = state.catalog?.racas?.[rKey];
    if (rObj) return getRaceDisplayName(rObj, rKey);
    return rKey;
  }

  function _computeFilteredStagingEntries() {
    const items = state.stagingDock || [];
    const q = String(state.stagingSearch || "").trim().toLowerCase();
    const raceFilter = state.stagingRaceFilter || "all";
    const statusFilter = state.stagingStatusFilter || "all";

    const raceCounts = {};
    const statusCounts = { all: items.length, new: 0, modified: 0, exists: 0, identical: 0 };
    const enriched = items.map((item, idx) => {
      const cfg = _getStagingRowConfig(item, idx);
      const status = _computeStagingItemStatus(item, cfg);
      const effRace = cfg.race === "__new__"
        ? (cfg.newRace.trim() || String(item?.origin_hint?.race || "__new__"))
        : cfg.race;
      raceCounts[effRace] = (raceCounts[effRace] || 0) + 1;
      if (statusCounts[status] !== undefined) statusCounts[status] += 1;
      return { item, idx, cfg, status, effRace };
    });

    const filtered = enriched.filter(({ item, cfg, status, effRace }) => {
      if (raceFilter !== "all" && effRace !== raceFilter) return false;
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (q) {
        const mults = item.multiplicadores_detalhados || {};
        const multStr = `${(mults.forca_str || item.multiplicador || 1.0).toFixed(1)}x`;
        const hay = [
          item.nome || "",
          item.id || "",
          effRace,
          _getStagingRaceLabel(effRace),
          item.origin_hint?.race || "",
          item.origin_hint?.tree || "",
          cfg.tree || "",
          multStr,
        ].join(" ");
        if (!matchesSearchQuery(hay, q)) return false;
      }
      return true;
    });

    return { items, enriched, filtered, raceCounts, statusCounts };
  }

  function _buildStagingRaceOptionsHtml() {
    const parts = [];
    if (state.catalog?.racas) {
      Object.entries(state.catalog.racas).forEach(([rKey, rObj]) => {
        if (isRaceHiddenByDisabledAddons(rKey, rObj)) return;
        parts.push(`<option value="${escapeHtml(rKey)}">${escapeHtml(getRaceDisplayName(rObj, rKey))}</option>`);
      });
    }
    parts.push(`<option value="universal">${escapeHtml(tr("Universal & Stack", "Universal & Stack"))}</option>`);
    parts.push(`<option value="__new__">${escapeHtml(tr("+ New Race Tab...", "+ Nova Aba de Raça..."))}</option>`);
    return parts.join("");
  }

  function _renderStagingStatusBadge(status) {
    if (status === "new") {
      return `<span class="badge" style="background:rgba(16,185,129,0.2); color:#34D399; font-size:9px;">NEW</span>`;
    }
    if (status === "modified") {
      return `<span class="badge" style="background:rgba(245,158,11,0.22); color:#FBBF24; font-size:9px;">DIFF</span>`;
    }
    if (status === "exists") {
      return `<span class="badge" style="background:rgba(244,63,94,0.2); color:#FB7185; font-size:9px;">EXISTS</span>`;
    }
    if (status === "identical") {
      return `<span class="badge" style="background:rgba(148,163,184,0.16); color:#94A3B8; font-size:9px;">SAME</span>`;
    }
    return "";
  }

  async function _allocateStagingSubsetWithOverrides(entries, labelText) {
    if (!entries || entries.length === 0) return;
    const stagingIds = [];
    const itemOverrides = {};
    for (const entry of entries) {
      const cfg = _getStagingRowConfig(entry.item, entry.idx);
      const effRace = cfg.race === "__new__" ? cfg.newRace.trim() : cfg.race;
      if (cfg.race === "__new__" && !effRace) {
        showToast(tr("Type a new Race ID / Name before allocating!", "Digite o ID / Nome da nova Raça antes de alocar!"), true);
        return;
      }
      stagingIds.push(cfg.sid);
      itemOverrides[cfg.sid] = {
        race: effRace || "saiyan",
        new_race_name: cfg.race === "__new__" ? effRace : "",
        tree_filename: _normalizeStagingTreeFile(cfg.tree),
        conflict_strategy: cfg.conflict || "rename",
      };
    }

    try {
      const res = await withLoadingOverlay(
        tr("Allocating Forms...", "Alocando Formas..."),
        tr(`Applying ${stagingIds.length} form(s) from ${labelText}...`, `Aplicando ${stagingIds.length} forma(s) de ${labelText}...`),
        () => apiPost("/api/staging/allocate-all", {
          target_mode: "preserve_origin",
          create_missing_races: true,
          staging_ids: stagingIds,
          item_overrides: itemOverrides,
        })
      );
      stagingIds.forEach((sid) => {
        if (state.stagingOverrides) delete state.stagingOverrides[sid];
      });
      applyServerState(res);
      const s = res.allocate_all_summary || {};
      showToast(
        tr(
          `Group allocated (${labelText}): ${s.allocated || 0} new, ${s.merged || 0} merged, ${s.overwritten || 0} overwritten, ${s.renamed || 0} renamed, ${s.skipped || 0} skipped.`,
          `Grupo alocado (${labelText}): ${s.allocated || 0} novas, ${s.merged || 0} mescladas, ${s.overwritten || 0} substituídas, ${s.renamed || 0} renomeadas, ${s.skipped || 0} ignoradas.`
        )
      );
    } catch (err) {
      showToast(tr(`Allocate group error: ${err.message}`, `Erro ao alocar grupo: ${err.message}`), true);
    }
  }

  async function _removeStagingSubset(stagingIds, titleText, msgText) {
    if (!stagingIds || stagingIds.length === 0) return;
    const ok = await showConfirmDialog({
      title: titleText,
      message: msgText,
      confirmText: tr("Remove", "Remover"),
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await apiPost("/api/staging/remove", { staging_ids: stagingIds });
      stagingIds.forEach((sid) => {
        if (state.stagingOverrides) delete state.stagingOverrides[sid];
      });
      state.stagingDock = res.staging_dock || [];
      renderStagingDock();
      showToast(
        tr(
          `Removed ${stagingIds.length} form(s) from Staging Dock.`,
          `${stagingIds.length} forma(s) removida(s) da Gaveta.`
        )
      );
    } catch (err) {
      showToast(tr(`Remove error: ${err.message}`, `Erro ao remover: ${err.message}`), true);
    }
  }

  function _createStagingItemCard(entry, raceOptionsHtml, visualPosIndex) {
    const { item, idx, cfg, status } = entry;
    const card = document.createElement("div");
    card.className = "staging-item-card staging-card";
    if (visualPosIndex >= 12) {
      card.classList.add("staging-deferred");
    }
    card.draggable = true;
    card.dataset.stagingId = cfg.sid;

    const vis = item.visual || {};
    const auraColor = safeCssHexColor(vis.cor_aura, "#FFE600");
    const hairColor = safeCssHexColor(vis.cor_cabelo, "#FFE600");
    const mults = item.multiplicadores_detalhados || {};
    const multVal = (mults.forca_str || item.multiplicador || 1.0).toFixed(1);
    const tpStr = _formatCompactTp(item.custo_tp);
    const hintRace = item.origin_hint?.race || "";
    const hintTree = item.origin_hint?.tree || "";
    const hint = (hintRace || hintTree) ? `[${hintRace || "?"}/${hintTree || "customforms"}]` : "";

    card.addEventListener("dragstart", (e) => {
      window._draggingStagingItem = true;
      e.dataTransfer.setData("text/plain", JSON.stringify({
        source: "staging",
        stagingId: cfg.sid,
        formId: item.id,
        formName: item.nome || item.id,
        originRace: hintRace,
        originTree: hintTree,
      }));
      e.dataTransfer.effectAllowed = "copyMove";
      const drawer = el("stagingDockDrawer");
      if (drawer) setTimeout(() => drawer.classList.add("dragging-active"), 10);
    });
    card.addEventListener("dragend", () => {
      window._draggingStagingItem = false;
      const drawer = el("stagingDockDrawer");
      if (drawer) drawer.classList.remove("dragging-active");
      document.querySelectorAll(".staging-drop-hover").forEach((n) => n.classList.remove("staging-drop-hover"));
    });

    card.innerHTML = `
      <div class="staging-item-header">
        <span class="staging-drag-pill" title="${tr("Drag directly onto any race tree or transformation on the left!", "Arraste direto para qualquer árvore ou transformação à esquerda!")}">&#8942;&#8942;</span>
        <div class="staging-color-chips">
          <span class="color-chip" style="background:${escapeHtml(auraColor)};" title="Aura: ${escapeHtml(auraColor)}"></span>
          <span class="color-chip" style="background:${escapeHtml(hairColor)};" title="${tr("Hair", "Cabelo")}: ${escapeHtml(hairColor)}"></span>
        </div>
        <span class="staging-item-name" title="${escapeHtml(item.nome || item.id)} (${escapeHtml(item.id)})">${escapeHtml(item.nome || item.id)}</span>
        ${_renderStagingStatusBadge(status)}
        <span class="badge badge-bp">${multVal}x BP</span>
        ${tpStr ? `<span class="staging-tp-pill">${escapeHtml(tpStr)}</span>` : ""}
        ${!state.stagingGrouped && hint ? `<span class="staging-item-origin" title="${escapeHtml(hint)}">${escapeHtml(hint)}</span>` : ""}
      </div>
      <div class="staging-item-controls">
        <select class="select-xs staging-race-select" title="${tr("Target Race", "Raça Alvo")}">${raceOptionsHtml}</select>
        <input type="text" class="staging-newrace-input" style="display:${cfg.race === "__new__" ? "inline-block" : "none"};" value="${escapeHtml(cfg.newRace)}" placeholder="${tr("new_race_id", "id_nova_raca")}" title="${tr("New Race ID / Name", "ID / Nome da Nova Raça")}" />
        <input type="text" class="staging-tree-input" list="stagingSharedTreeDatalist" value="${escapeHtml(cfg.tree)}" placeholder="customforms.json" title="${tr("Target .json (blank = customforms.json)", ".json alvo (vazio = customforms.json)")}" />
        <select class="select-xs staging-conflict-select" title="${tr("On ID Conflict", "Em caso de conflito de ID")}">
          <option value="merge">${tr("Merge", "Mesclar")}</option>
          <option value="overwrite">${tr("Overwrite", "Substituir")}</option>
          <option value="rename">${tr("Rename", "Renomear")}</option>
          <option value="skip">${tr("Skip", "Ignorar")}</option>
        </select>
        <button type="button" class="btn btn-xs btn-cyan" data-action="allocate">${tr("Allocate", "Alocar")}</button>
        <button type="button" class="btn btn-xs btn-danger" data-action="remove" title="${tr("Remove from dock", "Remover da gaveta")}">&times;</button>
      </div>
    `;

    const raceSel = card.querySelector(".staging-race-select");
    const newRaceInp = card.querySelector(".staging-newrace-input");
    const treeInp = card.querySelector(".staging-tree-input");
    const conflictSel = card.querySelector(".staging-conflict-select");

    if (raceSel) {
      raceSel.value = cfg.race;
      if (raceSel.value !== cfg.race) {
        raceSel.value = "__new__";
        if (newRaceInp) {
          newRaceInp.style.display = "inline-block";
          if (!newRaceInp.value) newRaceInp.value = cfg.newRace || cfg.race;
        }
      }
      raceSel.addEventListener("change", () => {
        const chosen = raceSel.value;
        if (newRaceInp) {
          newRaceInp.style.display = chosen === "__new__" ? "inline-block" : "none";
        }
        _saveStagingRowOverride(cfg.sid, { race: chosen });
        _updateSharedStagingTreeDatalist(chosen);
      });
    }
    if (newRaceInp) {
      newRaceInp.addEventListener("input", () => {
        _saveStagingRowOverride(cfg.sid, { newRace: newRaceInp.value });
      });
    }
    if (treeInp) {
      treeInp.addEventListener("focus", () => {
        _updateSharedStagingTreeDatalist(raceSel?.value || cfg.race);
      });
      treeInp.addEventListener("change", () => {
        _saveStagingRowOverride(cfg.sid, { tree: _normalizeStagingTreeFile(treeInp.value) });
      });
      treeInp.addEventListener("input", () => {
        _saveStagingRowOverride(cfg.sid, { tree: treeInp.value });
      });
    }
    if (conflictSel) {
      conflictSel.value = cfg.conflict;
      conflictSel.addEventListener("change", () => {
        _saveStagingRowOverride(cfg.sid, { conflict: conflictSel.value });
      });
    }

    card.querySelector('[data-action="allocate"]')?.addEventListener("click", async () => {
      let rKey = raceSel?.value || "saiyan";
      let newRaceName = "";
      if (rKey === "__new__") {
        const customRaw = String(newRaceInp?.value || "").trim();
        if (!customRaw) {
          showToast(tr("Type a new Race ID / Name first!", "Digite o ID / Nome da nova Raça primeiro!"), true);
          newRaceInp?.focus();
          return;
        }
        rKey = customRaw;
        newRaceName = customRaw;
      }
      const rawTree = String(treeInp?.value || "").trim();
      const treeFile = _normalizeStagingTreeFile(rawTree);
      try {
        const res = await apiPost("/api/staging/allocate", {
          item_index: idx,
          staging_id: cfg.sid,
          id: item.id,
          race: rKey,
          tree: treeFile.replace(/\.json$/i, ""),
          tree_filename: treeFile,
          new_race_name: newRaceName,
          conflict_strategy: conflictSel?.value || "rename",
        });
        if (state.stagingOverrides) delete state.stagingOverrides[cfg.sid];
        applyServerState(res);
        showToast(
          tr(
            `Form '${item.nome || item.id}' allocated into ${rKey} / ${treeFile}!`,
            `Forma '${item.nome || item.id}' alocada em ${rKey} / ${treeFile}!`
          )
        );
      } catch (err) {
        showToast(tr(`Allocate error: ${err.message}`, `Erro ao alocar: ${err.message}`), true);
      }
    });

    card.querySelector('[data-action="remove"]')?.addEventListener("click", async () => {
      try {
        const res = await apiPost("/api/staging/remove", {
          item_index: idx,
          staging_id: cfg.sid,
          id: item.id,
        });
        if (state.stagingOverrides) delete state.stagingOverrides[cfg.sid];
        state.stagingDock = res.staging_dock || [];
        renderStagingDock();
        showToast(tr("Item removed from Staging Dock.", "Item removido da Gaveta!"));
      } catch (err) {
        showToast(tr(`Error: ${err.message}`, `Erro: ${err.message}`), true);
      }
    });

    return card;
  }

  function renderStagingDock() {
    const list = el("stagingDockList");
    const countBadge = el("stagingBadgeCount");
    const visibleBadge = el("stagingVisibleBadge");
    const dockBar = el("stagingDockBar");
    const toolbar = el("stagingDockToolbar");
    const footer = el("stagingDockFooter");
    const footerSummary = el("stagingFooterSummary");
    const btnAllocAll = el("btnAllocateAllStaging");
    const btnAllocFiltered = el("btnAllocateFilteredStaging");
    const btnClearFiltered = el("btnClearFilteredStaging");
    const btnClear = el("btnClearStagingDock");
    const raceFilterSel = el("stagingRaceFilter");
    const groupToggleBtn = el("btnStagingGroupToggle");
    const toggleGroupsBtn = el("btnStagingToggleGroups");
    const expandBtn = el("btnExpandStagingDock");
    if (!list || !countBadge) return;

    const { items, filtered, raceCounts, statusCounts } = _computeFilteredStagingEntries();
    countBadge.textContent = items.length;
    if (btnAllocAll) btnAllocAll.disabled = items.length === 0;
    if (btnClear) btnClear.disabled = items.length === 0;
    if (expandBtn) {
      expandBtn.textContent = state.stagingExpanded
        ? tr("Compact", "Compactar")
        : tr("Expand", "Expandir");
    }
    if (groupToggleBtn) {
      groupToggleBtn.classList.toggle("active", Boolean(state.stagingGrouped));
    }
    if (toggleGroupsBtn) {
      toggleGroupsBtn.style.display = state.stagingGrouped && items.length > 0 ? "inline-flex" : "none";
    }

    list.innerHTML = "";

    if (items.length === 0) {
      state.stagingSearch = "";
      state.stagingRaceFilter = "all";
      state.stagingStatusFilter = "all";
      if (el("stagingSearchInput")) el("stagingSearchInput").value = "";
      if (el("btnClearStagingSearch")) el("btnClearStagingSearch").style.display = "none";
      if (dockBar) {
        dockBar.classList.add("empty");
        dockBar.classList.remove("has-items");
      }
      if (toolbar) toolbar.style.display = "none";
      if (footer) footer.style.display = "none";
      if (visibleBadge) visibleBadge.textContent = "0";
      if (btnAllocFiltered) btnAllocFiltered.style.display = "none";
      if (btnClearFiltered) btnClearFiltered.style.display = "none";
      list.innerHTML = `<div class="staging-empty-state">${tr("Staging Dock is empty (0 forms). Use Import above to load forms or packs.", "A Gaveta de Importados está vazia (0 formas). Use Importar acima para carregar formas ou pacotes.")}</div>`;
      return;
    }

    if (dockBar) {
      dockBar.classList.remove("empty");
      dockBar.classList.add("has-items");
    }
    if (toolbar) toolbar.style.display = "flex";
    if (footer) footer.style.display = "flex";

    // Keep race filter dropdown in sync with live staged races + counts
    if (raceFilterSel) {
      const curVal = state.stagingRaceFilter || "all";
      const raceKeys = Object.keys(raceCounts).sort((a, b) =>
        _getStagingRaceLabel(a).localeCompare(_getStagingRaceLabel(b))
      );
      if (curVal !== "all" && !raceCounts[curVal]) {
        state.stagingRaceFilter = "all";
      }
      const opts = [
        `<option value="all">${escapeHtml(tr(`All Races (${items.length})`, `Todas as Raças (${items.length})`))}</option>`,
        ...raceKeys.map((rk) => `<option value="${escapeHtml(rk)}">${escapeHtml(_getStagingRaceLabel(rk))} (${raceCounts[rk]})</option>`),
      ];
      raceFilterSel.innerHTML = opts.join("");
      raceFilterSel.value = state.stagingRaceFilter || "all";
    }

    // Update status pills counts & hide empty non-"all" pills
    const pillsWrap = el("stagingStatusPills");
    if (pillsWrap) {
      pillsWrap.querySelectorAll(".staging-pill").forEach((pill) => {
        const st = pill.dataset.status || "all";
        const cnt = statusCounts[st] || 0;
        pill.classList.toggle("active", (state.stagingStatusFilter || "all") === st);
        if (st !== "all" && cnt === 0 && state.stagingStatusFilter !== st) {
          pill.style.display = "none";
        } else {
          pill.style.display = "inline-flex";
          const baseLabel = st === "all"
            ? tr("All", "Todas")
            : st === "new" ? "NEW"
            : st === "modified" ? "DIFF"
            : st === "exists" ? "EXISTS"
            : "SAME";
          pill.textContent = `${baseLabel} (${cnt})`;
        }
      });
    }

    const isFiltered = filtered.length < items.length;
    if (visibleBadge) {
      visibleBadge.textContent = isFiltered
        ? tr(`${filtered.length} / ${items.length} shown`, `${filtered.length} / ${items.length} exibidas`)
        : `${items.length}`;
    }
    if (btnAllocFiltered) {
      if (isFiltered && filtered.length > 0) {
        btnAllocFiltered.style.display = "inline-flex";
        btnAllocFiltered.textContent = tr(`Allocate Filtered (${filtered.length})`, `Alocar Filtradas (${filtered.length})`);
      } else {
        btnAllocFiltered.style.display = "none";
      }
    }
    if (btnClearFiltered) {
      if (isFiltered && filtered.length > 0) {
        btnClearFiltered.style.display = "inline-flex";
        btnClearFiltered.textContent = tr(`Clear Filtered (${filtered.length})`, `Remover Filtradas (${filtered.length})`);
      } else {
        btnClearFiltered.style.display = "none";
      }
    }

    if (footerSummary) {
      const chips = [];
      if (statusCounts.new > 0) chips.push(`<span class="badge" style="background:rgba(16,185,129,0.18); color:#34D399; font-size:9.5px;">NEW: ${statusCounts.new}</span>`);
      if (statusCounts.modified > 0) chips.push(`<span class="badge" style="background:rgba(245,158,11,0.18); color:#FBBF24; font-size:9.5px;">DIFF: ${statusCounts.modified}</span>`);
      if (statusCounts.exists > 0) chips.push(`<span class="badge" style="background:rgba(244,63,94,0.18); color:#FB7185; font-size:9.5px;">EXISTS: ${statusCounts.exists}</span>`);
      if (statusCounts.identical > 0) chips.push(`<span class="badge" style="background:rgba(148,163,184,0.16); color:#94A3B8; font-size:9.5px;">SAME: ${statusCounts.identical}</span>`);
      footerSummary.innerHTML = chips.join("");
    }

    if (filtered.length === 0) {
      list.innerHTML = `
        <div class="staging-empty-state">
          <span>${tr("No staged forms match the current filter.", "Nenhuma forma na Gaveta corresponde ao filtro atual.")}</span>
          <button type="button" id="btnResetStagingFilters" class="btn btn-xs btn-cyan">${tr("Reset Filters", "Limpar Filtros")}</button>
        </div>
      `;
      el("btnResetStagingFilters")?.addEventListener("click", () => {
        state.stagingSearch = "";
        state.stagingRaceFilter = "all";
        state.stagingStatusFilter = "all";
        if (el("stagingSearchInput")) el("stagingSearchInput").value = "";
        if (el("btnClearStagingSearch")) el("btnClearStagingSearch").style.display = "none";
        renderStagingDock();
      });
      return;
    }

    const raceOptionsHtml = _buildStagingRaceOptionsHtml();
    const frag = document.createDocumentFragment();
    let visualIdx = 0;

    if (state.stagingGrouped) {
      const groupsMap = new Map();
      filtered.forEach((entry) => {
        const gKey = `${entry.effRace}::${entry.cfg.tree}`;
        if (!groupsMap.has(gKey)) {
          groupsMap.set(gKey, {
            key: gKey,
            race: entry.effRace,
            tree: entry.cfg.tree,
            entries: [],
          });
        }
        groupsMap.get(gKey).entries.push(entry);
      });

      groupsMap.forEach((grp) => {
        const isCollapsed = state.stagingCollapsedGroups?.has(grp.key);
        const block = document.createElement("div");
        block.className = "staging-group-block";

        const raceLabel = _getStagingRaceLabel(grp.race);
        const grpLabel = `${raceLabel} / ${grp.tree}`;

        const header = document.createElement("div");
        header.className = "staging-group-header";
        header.innerHTML = `
          <button type="button" class="staging-group-toggle-btn" title="${escapeHtml(grpLabel)}">
            <span class="staging-group-chevron">${isCollapsed ? "&#9656;" : "&#9662;"}</span>
            <span>${escapeHtml(raceLabel)}</span>
            <span style="color:#475569;">&middot;</span>
            <span class="staging-group-file">${escapeHtml(grp.tree)}</span>
            <span class="badge badge-cyan" style="font-size:9.5px;">${grp.entries.length}</span>
          </button>
          <div class="staging-group-actions">
            <button type="button" class="btn btn-xs btn-emerald" data-group-action="allocate" title="${tr("Allocate all forms in this group immediately", "Alocar todas as formas deste grupo agora")}">${tr("Allocate Group", "Alocar Grupo")}</button>
            <button type="button" class="btn btn-xs btn-danger" data-group-action="remove" title="${tr("Remove this group from the Staging Dock", "Remover este grupo da Gaveta")}">&times;</button>
          </div>
        `;

        header.querySelector(".staging-group-toggle-btn")?.addEventListener("click", () => {
          if (!state.stagingCollapsedGroups) state.stagingCollapsedGroups = new Set();
          if (state.stagingCollapsedGroups.has(grp.key)) {
            state.stagingCollapsedGroups.delete(grp.key);
          } else {
            state.stagingCollapsedGroups.add(grp.key);
          }
          renderStagingDock();
        });

        header.querySelector('[data-group-action="allocate"]')?.addEventListener("click", () => {
          _allocateStagingSubsetWithOverrides(grp.entries, grpLabel);
        });

        header.querySelector('[data-group-action="remove"]')?.addEventListener("click", () => {
          const ids = grp.entries.map((e) => e.cfg.sid);
          _removeStagingSubset(
            ids,
            tr("Remove Group from Dock", "Remover Grupo da Gaveta"),
            tr(
              `Remove all ${ids.length} form(s) in '${grpLabel}' from the Staging Dock?`,
              `Remover todas as ${ids.length} forma(s) de '${grpLabel}' da Gaveta?`
            )
          );
        });

        block.appendChild(header);

        if (!isCollapsed) {
          const itemsWrap = document.createElement("div");
          itemsWrap.className = "staging-group-items";
          grp.entries.forEach((entry) => {
            itemsWrap.appendChild(_createStagingItemCard(entry, raceOptionsHtml, visualIdx++));
          });
          block.appendChild(itemsWrap);
        }

        frag.appendChild(block);
      });
    } else {
      filtered.forEach((entry) => {
        frag.appendChild(_createStagingItemCard(entry, raceOptionsHtml, visualIdx++));
      });
    }

    list.appendChild(frag);
  }

  function bindStagingDockToolbar() {
    let searchDebounce = null;
    const searchInp = el("stagingSearchInput");
    const clearSearchBtn = el("btnClearStagingSearch");
    if (searchInp) {
      searchInp.addEventListener("input", () => {
        const val = searchInp.value || "";
        if (clearSearchBtn) clearSearchBtn.style.display = val ? "inline-block" : "none";
        if (searchDebounce) clearTimeout(searchDebounce);
        searchDebounce = setTimeout(() => {
          state.stagingSearch = val;
          renderStagingDock();
        }, 90);
      });
    }
    clearSearchBtn?.addEventListener("click", () => {
      state.stagingSearch = "";
      if (searchInp) {
        searchInp.value = "";
        searchInp.focus();
      }
      clearSearchBtn.style.display = "none";
      renderStagingDock();
    });

    el("stagingRaceFilter")?.addEventListener("change", (e) => {
      state.stagingRaceFilter = e.target.value || "all";
      renderStagingDock();
    });

    el("stagingStatusPills")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".staging-pill");
      if (!btn) return;
      state.stagingStatusFilter = btn.dataset.status || "all";
      renderStagingDock();
    });

    el("btnStagingGroupToggle")?.addEventListener("click", () => {
      state.stagingGrouped = !state.stagingGrouped;
      renderStagingDock();
    });

    el("btnStagingToggleGroups")?.addEventListener("click", () => {
      const { filtered } = _computeFilteredStagingEntries();
      const allKeys = new Set(filtered.map((e) => `${e.effRace}::${e.cfg.tree}`));
      if (!state.stagingCollapsedGroups) state.stagingCollapsedGroups = new Set();
      const allCollapsed = Array.from(allKeys).every((k) => state.stagingCollapsedGroups.has(k));
      if (allCollapsed) {
        allKeys.forEach((k) => state.stagingCollapsedGroups.delete(k));
      } else {
        allKeys.forEach((k) => state.stagingCollapsedGroups.add(k));
      }
      renderStagingDock();
    });

    el("btnExpandStagingDock")?.addEventListener("click", () => {
      state.stagingExpanded = !state.stagingExpanded;
      el("stagingDockDrawer")?.classList.toggle("expanded", state.stagingExpanded);
      renderStagingDock();
      positionStagingDrawer();
      requestAnimationFrame(() => positionStagingDrawer());
    });

    el("stagingBulkConflict")?.addEventListener("change", (e) => {
      const mode = e.target.value;
      if (!mode) return;
      const { filtered } = _computeFilteredStagingEntries();
      filtered.forEach((entry) => {
        _saveStagingRowOverride(entry.cfg.sid, { conflict: mode });
      });
      e.target.value = "";
      renderStagingDock();
      showToast(
        tr(
          `Updated conflict policy to '${mode}' for ${filtered.length} visible form(s).`,
          `Conflito definido para '${mode}' em ${filtered.length} forma(s) visíveis.`
        )
      );
    });

    el("btnAllocateFilteredStaging")?.addEventListener("click", () => {
      const { filtered } = _computeFilteredStagingEntries();
      if (filtered.length === 0) return;
      openAllocateAllModal(filtered.map((e) => e.cfg.sid));
    });

    el("btnClearFilteredStaging")?.addEventListener("click", () => {
      const { filtered } = _computeFilteredStagingEntries();
      if (filtered.length === 0) return;
      const ids = filtered.map((e) => e.cfg.sid);
      _removeStagingSubset(
        ids,
        tr("Remove Filtered Forms", "Remover Formas Filtradas"),
        tr(
          `Remove the ${ids.length} currently filtered form(s) from the Staging Dock?`,
          `Remover as ${ids.length} forma(s) filtradas da Gaveta?`
        )
      );
    });
  }

  async function refreshDetectedLocations() {
    const list = el("knownLocationsList");
    if (!list) return;
    list.innerHTML = `<div style="font-size:12px; color:var(--text-muted);">${tr("Scanning for instances and files...", "Procurando instâncias e arquivos...")}</div>`;
    try {
      const res = await apiPost("/api/detect-locations", {});
      if (!res || !res.ok) {
        list.innerHTML = `<div style="font-size:11.5px; color:#F59E0B;">${tr("Could not detect folders automatically. Use Browse Folder below.", "Não foi possível detectar pastas automaticamente. Use Procurar Pasta abaixo.")}</div>`;
        return;
      }
      list.innerHTML = "";
      const modpacks = res.modpacks || res.detected_modpacks || [];
      const jsons = res.jsons || res.detected_jsons || [];
      if (modpacks.length === 0 && jsons.length === 0) {
        list.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted);">${tr("No DragonMineZ instances found automatically. Use Browse Folder below.", "Nenhuma instância DragonMineZ detectada automaticamente. Use Procurar Pasta abaixo.")}</div>`;
        return;
      }
      const selLabel = tr("Select", "Selecionar");
      modpacks.forEach((mp) => {
        const item = document.createElement("div");
        item.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:8px; background:#0B0F19; border:1px solid #1E293B; border-radius:4px; padding:5px 8px; margin-bottom:4px; font-size:11px; cursor:pointer;";
        item.innerHTML = `<span style="word-break:break-all;"><b>Modpack:</b> ${escapeHtml(mp)}</span><span class="badge badge-emerald" style="flex-shrink:0;">${selLabel}</span>`;
        item.addEventListener("click", () => {
          if (el("inpModpackPath")) el("inpModpackPath").value = mp;
        });
        list.appendChild(item);
      });
      jsons.forEach((js) => {
        const item = document.createElement("div");
        item.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:8px; background:#0B0F19; border:1px solid #1E293B; border-radius:4px; padding:5px 8px; margin-bottom:4px; font-size:11px; cursor:pointer;";
        item.innerHTML = `<span style="word-break:break-all;"><b>JSON:</b> ${escapeHtml(js)}</span><span class="badge badge-cyan" style="flex-shrink:0;">${selLabel}</span>`;
        item.addEventListener("click", () => {
          if (el("inpJsonPath")) el("inpJsonPath").value = js;
        });
        list.appendChild(item);
      });
    } catch (err) {
      list.innerHTML = `<div style="font-size:11.5px; color:#F43F5E;">${tr("Scan failed:", "Falha ao escanear:")} ${escapeHtml(err?.message || "Unknown error")}</div>`;
    }
  }

  // ==================== MODAIS: WIZARD, DIFF, REORDER, EXPORT ====================

  function bindModals() {
    let _wzIdManuallyEdited = false;

    const updateWizardLiveBalance = () => {
      const bar = el("wzLiveBalanceBar");
      if (!bar) return;
      const str = parseFloat(el("wzStr")?.value || "1") || 1;
      const pwr = parseFloat(el("wzPwr")?.value || "1") || 1;
      const def = parseFloat(el("wzDef")?.value || "1") || 1;
      const skp = parseFloat(el("wzSkp")?.value || "1") || 1;
      const kiD = parseFloat(el("wzDrainKi")?.value || "0") || 0;
      const stmD = parseFloat(el("wzDrainStm")?.value || "0") || 0;
      const hpD = parseFloat(el("wzDrainHp")?.value || "0") || 0;
      const sum6 = str + pwr + def + skp + 2.0; // vit=1, ene=1
      const avgBp = (str + pwr + def + skp) / 4.0;
      const tier = sum6 < 10 ? 1 : Math.min(10, Math.floor(sum6 / 10) + 1);
      let drainLabel = tr("Low / Efficient", "Leve / Econômico");
      let drainColor = "#34D399";
      if (kiD > 1.2 || hpD > 0.15) {
        drainLabel = tr("Extreme Drain (Caution!)", "Dreno Extremo (Cuidado!)");
        drainColor = "#FB7185";
      } else if (kiD > 0.35 || stmD > 0.15 || hpD > 0) {
        drainLabel = tr("Heavy Strain", "Dreno Pesado");
        drainColor = "#FBBF24";
      } else if (kiD > 0.12 || stmD > 0) {
        drainLabel = tr("Moderate", "Moderado");
        drainColor = "#38BDF8";
      }
      bar.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span class="tier-badge tier-${tier}">TIER ${tier}</span>
          <span>${tr("Avg Combat Mult:", "Mult. Médio de Combate:")} <b style="color:#F8FAFC;">${avgBp.toFixed(2)}x BP</b></span>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="text-xs text-muted">${tr("Drain Profile:", "Perfil de Dreno:")}</span>
          <b style="color:${drainColor};">${escapeHtml(drainLabel)}</b>
        </div>
      `;
    };

    const updateWizardFinalSummary = () => {
      const box = el("wzFinalSummary");
      if (!box) return;
      const name = String(el("wzFormName")?.value || "").trim() || tr("(Unnamed Form)", "(Sem Nome)");
      const fid = String(el("wzFormId")?.value || "").trim() || tr("(no_id)", "(sem_id)");
      const race = el("wzRaceSelect")?.value || "saiyan";
      const tree = el("wzTreeSelect")?.value || "superforms";
      const tp = parseInt(el("wzTpCost")?.value || "0", 10) || 0;
      const str = parseFloat(el("wzStr")?.value || "1") || 1;
      const pwr = parseFloat(el("wzPwr")?.value || "1") || 1;
      const def = parseFloat(el("wzDef")?.value || "1") || 1;
      const skp = parseFloat(el("wzSkp")?.value || "1") || 1;
      const kiD = parseFloat(el("wzDrainKi")?.value || "0") || 0;
      const aura = safeCssHexColor(el("wzAuraColor")?.value, "#FFE600");
      const hair = safeCssHexColor(el("wzHairColor")?.value, "#FFE600");
      const ht = el("wzHairType")?.value || "ssj1";
      box.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
          <strong style="color:#F8FAFC;">${escapeHtml(name)} <span style="color:#64748B; font-family:var(--font-mono);">(${escapeHtml(fid)})</span></strong>
          <div class="staging-color-chips">
            <span class="color-chip" style="background:${escapeHtml(aura)};" title="Aura"></span>
            <span class="color-chip" style="background:${escapeHtml(hair)};" title="Hair"></span>
          </div>
        </div>
        <div>${tr("Target:", "Destino:")} <b>${escapeHtml(race)} / ${escapeHtml(tree)}.json</b> · ${tr("Cost:", "Custo:")} <b>${tp.toLocaleString()} TP</b> · ${tr("Hair:", "Cabelo:")} <b>${escapeHtml(ht)}</b></div>
        <div>STR <b>${str.toFixed(1)}x</b> · PWR <b>${pwr.toFixed(1)}x</b> · DEF <b>${def.toFixed(1)}x</b> · SKP <b>${skp.toFixed(1)}x</b> · Ki Drain <b>${kiD.toFixed(2)}</b></div>
      `;
    };

    // Open Wizard
    const openWz = () => {
      _wzIdManuallyEdited = false;
      populateWizardOptions();
      if (el("wzCustomModel")) el("wzCustomModel").value = "";
      if (el("wzDrainKi")) el("wzDrainKi").value = "0.08";
      if (el("wzDrainStm")) el("wzDrainStm").value = "0.0";
      if (el("wzDrainHp")) el("wzDrainHp").value = "0.0";
      if (el("wzAuraColorPicker") && el("wzAuraColor")) el("wzAuraColorPicker").value = /^#[0-9A-Fa-f]{6}$/.test(el("wzAuraColor").value) ? el("wzAuraColor").value : "#FFE600";
      if (el("wzHairColorPicker") && el("wzHairColor")) el("wzHairColorPicker").value = /^#[0-9A-Fa-f]{6}$/.test(el("wzHairColor").value) ? el("wzHairColor").value : "#FFE600";
      if (state.selectedRace && state.selectedRace !== "all" && state.selectedRace !== "universal" && el("wzRaceSelect")) {
        if (Array.from(el("wzRaceSelect").options).some((o) => o.value === state.selectedRace)) {
          el("wzRaceSelect").value = state.selectedRace;
          el("wzRaceSelect").dispatchEvent(new Event("change"));
        }
      }
      el("wizardModal").style.display = "flex";
      setWizardStep(1);
      updateWizardLiveBalance();
      updateWizardFinalSummary();
    };
    el("btnOpenAddForm")?.addEventListener("click", openWz);
    el("newFormBtn")?.addEventListener("click", openWz);
    el("btnWizardNewForm")?.addEventListener("click", openWz);
    el("newFormBtnBottom")?.addEventListener("click", openWz);

    el("btnCloseWizardHeader")?.addEventListener("click", () => (el("wizardModal").style.display = "none"));
    el("btnWizardCancel")?.addEventListener("click", () => (el("wizardModal").style.display = "none"));

    // Auto-slug from Name -> ID unless ID manually edited
    el("wzFormId")?.addEventListener("input", () => {
      _wzIdManuallyEdited = Boolean(el("wzFormId").value.trim());
    });
    el("wzFormName")?.addEventListener("input", () => {
      if (!_wzIdManuallyEdited && el("wzFormId")) {
        el("wzFormId").value = String(el("wzFormName").value || "")
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
          .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
      }
      updateWizardFinalSummary();
    });

    // Quick TP Chips
    document.querySelectorAll(".wz-tp-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (el("wzTpCost")) el("wzTpCost").value = btn.dataset.tp || "0";
        updateWizardFinalSummary();
      });
    });

    // Quick Power Tier Presets on Step 2
    const WZ_TIER_PRESETS = {
      t1: { str: 1.8, pwr: 1.8, def: 1.6, skp: 1.7, spd: 1.08, atk: 1.05, ki: 0.05, stm: 0.0, hp: 0.0 },
      t3: { str: 3.5, pwr: 3.5, def: 3.0, skp: 3.2, spd: 1.15, atk: 1.10, ki: 0.12, stm: 0.0, hp: 0.0 },
      t5: { str: 7.0, pwr: 7.0, def: 5.8, skp: 6.5, spd: 1.24, atk: 1.15, ki: 0.24, stm: 0.0, hp: 0.0 },
      t7: { str: 12.0, pwr: 12.0, def: 10.0, skp: 11.2, spd: 1.32, atk: 1.20, ki: 0.38, stm: 0.0, hp: 0.0 },
      t9: { str: 18.0, pwr: 18.0, def: 15.0, skp: 17.0, spd: 1.40, atk: 1.25, ki: 0.55, stm: 0.0, hp: 0.0 },
    };
    document.querySelectorAll(".wz-tier-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = WZ_TIER_PRESETS[btn.dataset.tier];
        if (!p) return;
        if (el("wzStr")) el("wzStr").value = p.str;
        if (el("wzPwr")) el("wzPwr").value = p.pwr;
        if (el("wzDef")) el("wzDef").value = p.def;
        if (el("wzSkp")) el("wzSkp").value = p.skp;
        if (el("wzSpd")) el("wzSpd").value = p.spd;
        if (el("wzAtkSpd")) el("wzAtkSpd").value = p.atk;
        if (el("wzDrainKi")) el("wzDrainKi").value = p.ki;
        if (el("wzDrainStm")) el("wzDrainStm").value = p.stm;
        if (el("wzDrainHp")) el("wzDrainHp").value = p.hp;
        updateWizardLiveBalance();
        updateWizardFinalSummary();
      });
    });

    // Live balance updates on Step 2 inputs
    ["wzStr", "wzPwr", "wzDef", "wzSkp", "wzSpd", "wzAtkSpd", "wzDrainKi", "wzDrainStm", "wzDrainHp"].forEach((id) => {
      el(id)?.addEventListener("input", () => {
        updateWizardLiveBalance();
        updateWizardFinalSummary();
      });
    });

    // Step 3 Visual Color Picker 2-way sync + DB Presets
    const syncWzColorPair = (pickId, hexId) => {
      const pk = el(pickId);
      const hx = el(hexId);
      if (!pk || !hx) return;
      pk.addEventListener("input", () => {
        hx.value = pk.value.toUpperCase();
        updateWizardFinalSummary();
      });
      hx.addEventListener("input", () => {
        const v = hx.value.trim();
        const n = !v.startsWith("#") && /^[0-9A-Fa-f]{6}$/.test(v) ? `#${v}` : v;
        if (/^#[0-9A-Fa-f]{6}$/.test(n)) pk.value = n;
        updateWizardFinalSummary();
      });
    };
    syncWzColorPair("wzAuraColorPicker", "wzAuraColor");
    syncWzColorPair("wzHairColorPicker", "wzHairColor");

    const WZ_VIS_PRESETS = {
      ssj: { hair: "ssj1", aura: "#FFE600", hcol: "#FFE600", sparks: false },
      ssj2: { hair: "ssj2", aura: "#FFE600", hcol: "#FFE600", sparks: true },
      ssj3: { hair: "ssj3", aura: "#FFD700", hcol: "#FFD700", sparks: true },
      god: { hair: "base", aura: "#FF2A40", hcol: "#FF1E56", sparks: false },
      blue: { hair: "ssj1", aura: "#00D4FF", hcol: "#00D4FF", sparks: true },
      rose: { hair: "ssj1", aura: "#FF4DA6", hcol: "#FF77B7", sparks: true },
      ui: { hair: "base", aura: "#D8ECFF", hcol: "#E6EEF8", sparks: false },
      ue: { hair: "ssj2", aura: "#9333EA", hcol: "#A855F7", sparks: true },
      beast: { hair: "beast", aura: "#C64AF2", hcol: "#DCE2EC", sparks: true },
      legendary: { hair: "ssj2", aura: "#34D399", hcol: "#A3FF12", sparks: true },
    };
    document.querySelectorAll(".wz-vis-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = WZ_VIS_PRESETS[btn.dataset.preset];
        if (!p) return;
        if (el("wzHairType")) el("wzHairType").value = p.hair;
        if (el("wzAuraColor")) el("wzAuraColor").value = p.aura;
        if (el("wzAuraColorPicker")) el("wzAuraColorPicker").value = p.aura;
        if (el("wzHairColor")) el("wzHairColor").value = p.hcol;
        if (el("wzHairColorPicker")) el("wzHairColorPicker").value = p.hcol;
        if (el("wzSparks")) el("wzSparks").checked = Boolean(p.sparks);
        updateWizardFinalSummary();
      });
    });

    // Wizard Step Navigation (also clickable stepper nodes!)
    let currentStep = 1;
    function setWizardStep(s) {
      currentStep = Math.max(1, Math.min(4, s));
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
      if (currentStep === 2) updateWizardLiveBalance();
      if (currentStep === 4) updateWizardFinalSummary();
    }

    document.querySelectorAll(".wizard-step-node").forEach((node) => {
      node.addEventListener("click", () => {
        const stepNum = parseInt(node.dataset.step, 10);
        if (stepNum >= 1 && stepNum <= 4) setWizardStep(stepNum);
      });
    });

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
          modelo_custom: String(el("wzCustomModel")?.value || "").trim(),
          raios: { ativo: Boolean(el("wzSparks")?.checked) },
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
        showToast(tr("New transformation created!", "Nova transformação criada com sucesso!"));
      } catch (err) {
        showToast(`Erro ao criar: ${err.message}`, true);
      }
    });

    // Diff Visual Modal (always flush 400ms debounce before diff & apply!)
    el("btnApplyModpack")?.addEventListener("click", async () => {
      try {
        await flushPendingFormUpdate();
        const diffRes = await apiGet("/api/diff");
        renderDiffTable(diffRes.diff);
        el("diffModal").style.display = "flex";
      } catch (err) {
        showToast(tr(`Diff failed: ${err.message}`, `Erro ao calcular diff: ${err.message}`), true);
      }
    });

    el("btnCloseDiffHeader")?.addEventListener("click", () => (el("diffModal").style.display = "none"));
    el("btnCancelDiff")?.addEventListener("click", () => (el("diffModal").style.display = "none"));

    el("btnConfirmApplyModpack")?.addEventListener("click", async () => {
      const confirmed = await showConfirmDialog({
        title: tr(
          "Confirm Apply to Modpack (Realism Mode Notice)",
          "Confirmar Aplicação no Modpack (Aviso: Realism Mode)"
        ),
        message: tr(
          "Write all changes to your Modpack (an automatic .zip backup will be created first)?\n\n" +
          "⚠️ IMPORTANT — DragonMineZ Realism Mode:\n" +
          "If you activate Realism Mode (\"Tougher foes, less TP\") when creating a new world, DragonMineZ automatically overwrites transformation JSON files on the first world initialization.\n\n" +
          "Recommendation: Keep Realism Mode disabled during world creation, or click Apply again in Capsule Studio after your new world finishes loading.",
          "Gravar todas as alterações no seu Modpack (um backup .zip automático será criado antes)?\n\n" +
          "⚠️ IMPORTANTE — Realism Mode do DragonMineZ:\n" +
          "Se você ativar o Realism Mode (\"Inimigos mais fortes, menos TP\") ao criar um novo mundo, o DragonMineZ sobrescreve automaticamente os arquivos de transformações na primeira inicialização do mundo.\n\n" +
          "Recomendação: Deixe o Realism Mode desativado ao criar o mundo ou clique em Aplicar novamente no Capsule Studio depois que o mundo carregar."
        ),
        confirmText: tr("Understood — Apply to Modpack", "Entendi — Aplicar no Modpack"),
        danger: false,
      });
      if (!confirmed) return;

      try {
        await withLoadingOverlay(
          tr("Applying to Modpack...", "Aplicando no Modpack..."),
          tr("Creating .zip backup, writing forms and updating .dmzultra_hash...", "Criando backup .zip, gravando formas e atualizando .dmzultra_hash..."),
          async () => {
            await flushPendingFormUpdate();
            const res = await apiPost("/api/apply-modpack", {});
            el("diffModal").style.display = "none";
            applyServerState(res);
            showToast(tr(
              `Success! ${res.arquivos_atualizados} file(s) written to Modpack with .zip backup!`,
              `Sucesso! ${res.arquivos_atualizados} arquivo(s) gravados no Modpack com backup .zip!`
            ));
          }
        );
      } catch (err) {
        showToast(tr(`Apply failed: ${err.message}`, `Erro ao aplicar: ${err.message}`), true);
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
            ? tr(`Transformations for '${raceFilter}' sorted by Tier (T1→T10)!`, `Transformações de '${raceFilter}' organizadas por Tier (T1→T10)!`)
            : tr("All races sorted by Tier (T1→T10)!", "Todas as raças organizadas por Tier (T1→T10)!")
        );
      } catch (err) {
        showToast(tr(`Tier sort failed: ${err.message}`, `Erro ao organizar por Tier: ${err.message}`), true);
      }
    };
    el("btnOrganizeTiers")?.addEventListener("click", () => handleOrganizeByTier(false));
    el("organizeTiersBtn")?.addEventListener("click", () => handleOrganizeByTier(false));
    el("btnReorderByTierQuick")?.addEventListener("click", () => handleOrganizeByTier(true));

    // Export Modal
    const openExportModal = () => {
      if (el("exportSearchInput")) el("exportSearchInput").value = "";
      populateExportSelectionTree();
      el("exportModal").style.display = "flex";
    };
    el("btnExportSelective")?.addEventListener("click", openExportModal);
    el("btnCloseExportHeader")?.addEventListener("click", () => (el("exportModal").style.display = "none"));
    el("btnCopyShareCode")?.addEventListener("click", handleCopyShareCode);
    el("btnCopyExportClipboard")?.addEventListener("click", handleCopyExport);
    el("btnSaveExportJson")?.addEventListener("click", handleSaveExportFile);

    // Import Staging / Verification & Granular Merge Modal
    el("btnImportStaging")?.addEventListener("click", openImportModal);
    bindImportModal();

    // Staging Dock Bulk Actions: Toolbar, Allocate All & Clear Dock
    bindStagingDockToolbar();
    el("btnAllocateAllStaging")?.addEventListener("click", () => openAllocateAllModal(null));
    bindAllocateAllModal();
    el("btnClearStagingDock")?.addEventListener("click", async () => {
      if (!state.stagingDock || state.stagingDock.length === 0) return;
      const ok = await showConfirmDialog({
        title: tr("Clear Staging Dock", "Limpar Gaveta de Importados"),
        message: tr(
          `Remove all ${state.stagingDock.length} staged form(s) from the dock?`,
          `Limpar todas as ${state.stagingDock.length} forma(s) da Gaveta?`
        ),
        confirmText: tr("Clear Dock", "Limpar Gaveta"),
        danger: true,
      });
      if (!ok) return;
      try {
        const res = await apiPost("/api/staging/clear", {});
        state.stagingDock = res.staging_dock || [];
        state.stagingOverrides = {};
        state.stagingSearch = "";
        state.stagingRaceFilter = "all";
        state.stagingStatusFilter = "all";
        if (el("stagingSearchInput")) el("stagingSearchInput").value = "";
        if (el("btnClearStagingSearch")) el("btnClearStagingSearch").style.display = "none";
        renderStagingDock();
        showToast(tr("Staging Dock cleared!", "Gaveta limpa com sucesso!"));
      } catch (err) {
        showToast(tr(`Clear dock error: ${err.message}`, `Erro ao limpar gaveta: ${err.message}`), true);
      }
    });

    // Move form button in inspector
    el("btnConfirmMoveForm")?.addEventListener("click", handleMoveForm);

    // Mod 3D Model select listener (sync clean customModel key on custom forms too!)
    el("visModModelSelect")?.addEventListener("change", () => {
      const val = el("visModModelSelect")?.value || "";
      if (val && state.activeForm?.origem_custom && el("visCustomModel")) {
        try {
          const parsed = JSON.parse(val);
          const derived = deriveCleanDmzCustomModelKey(parsed.id || parsed.path || parsed.bundledPath || "");
          if (derived) {
            el("visCustomModel").value = derived;
            state.dirtyFields.add("visual.modelo_custom");
          }
        } catch {
          // ignore non-json value
        }
      }
      updateThreeColorsAndTexture();
    });

    // Live TP preview badge update
    el("inpTp")?.addEventListener("input", () => {
      updateTpPreviewBadge(el("inpTp")?.value);
    });

    // Backups Folder & Restore Original Modpack
    el("btnOpenBackupsFolder")?.addEventListener("click", openBackupsFolder);
    el("btnOpenBackupsDirSettings")?.addEventListener("click", openBackupsFolder);
    el("btnRestoreOriginalModpack")?.addEventListener("click", async () => {
      const ok = await showConfirmDialog({
        title: tr("Restore Original Modpack", "Restaurar Modpack Original"),
        message: tr(
          "Restore modpack to its original state (before Capsule Studio edits) and regenerate .dmzultra_hash?",
          "Deseja restaurar o modpack para o estado original (antes das edições do Capsule Studio) e regenerar .dmzultra_hash?"
        ),
        confirmText: tr("Restore Original", "Restaurar Original"),
        danger: true,
      });
      if (!ok) return;
      try {
        await withLoadingOverlay(
          tr("Restoring Original Backup...", "Restaurando Backup Original..."),
          tr("Rewriting original files and updating hashes...", "Regravando arquivos originais e atualizando hashes..."),
          async () => {
            const res = await apiPost("/api/backups/restore", {});
            el("settingsModal").style.display = "none";
            applyServerState(res);
            showToast(tr(`Original modpack restored (${res.arquivos_restaurados || 0} files)!`, `Modpack original restaurado (${res.arquivos_restaurados || 0} arquivos)!`));
          }
        );
      } catch (err) {
        showToast(tr(`Restore error: ${err.message}`, `Erro ao restaurar original: ${err.message}`), true);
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
    el("btnChooseFolderSidebar")?.addEventListener("click", openSettingsModal);
    el("btnRescanLocations")?.addEventListener("click", refreshDetectedLocations);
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
    el("btnUnlinkJson")?.addEventListener("click", async () => {
      try {
        if (el("inpJsonPath")) el("inpJsonPath").value = "";
        const res = await apiPost("/api/settings", { unlink_json: true });
        applyServerState(res);
        showToast(tr("Linked JSON unlinked.", "Arquivo JSON desvinculado."));
      } catch (err) {
        showToast(tr(`Error: ${err.message}`, `Erro: ${err.message}`), true);
      }
    });
    el("btnResetDefaultPath")?.addEventListener("click", async () => {
      try {
        if (el("inpModpackPath")) el("inpModpackPath").value = "";
        if (el("inpJsonPath")) el("inpJsonPath").value = "";
        const res = await apiPost("/api/settings", { clear_paths: true });
        applyServerState(res);
        showToast(tr("Configured paths cleared!", "Caminhos configurados limpos!"));
      } catch (err) {
        showToast(tr(`Error: ${err.message}`, `Erro: ${err.message}`), true);
      }
    });
    el("btnSaveSettings")?.addEventListener("click", async () => {
      const dmzPath = String(el("inpModpackPath")?.value || "").trim();
      const jsonPath = String(el("inpJsonPath")?.value || "").trim();
      try {
        await withLoadingOverlay(
          tr("Scanning Modpack...", "Analisando Modpack..."),
          tr("Loading races, forms and sagas from disk...", "Carregando raças, transformações e sagas do disco..."),
          async () => {
            await flushPendingFormUpdate();
            if (dmzPath) {
              const preview = await apiPost("/api/settings/preview-connect", {
                dmz_config_dir: dmzPath,
              });
              if (preview && preview.needs_prompt) {
                el("settingsModal").style.display = "none";
                openConnectModpackModal(dmzPath, jsonPath, preview);
                return;
              }
            }
            const res = await apiPost("/api/settings", {
              dmz_config_dir: dmzPath,
              desktop_json_path: jsonPath,
            });
            el("settingsModal").style.display = "none";
            applyServerState(res);
            showToast(tr("Folders updated & catalog reloaded!", "Pastas atualizadas e catálogo recarregado!"));
          }
        );
      } catch (err) {
        showToast(tr(`Error: ${err.message}`, `Erro: ${err.message}`), true);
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

    // Batch Balancing Modal (Primary Balancing Studio)
    el("btnOpenBatch")?.addEventListener("click", () => openBatchBalanceModal());
    el("btnHeaderCloseBatch")?.addEventListener("click", () => (el("batchModal").style.display = "none"));
    el("btnCloseBatch")?.addEventListener("click", () => (el("batchModal").style.display = "none"));

    // Undo / Redo
    el("btnUndo")?.addEventListener("click", async () => {
      const res = await apiPost("/api/undo", {});
      applyServerState(res);
    });
    el("btnRedo")?.addEventListener("click", async () => {
      const res = await apiPost("/api/redo", {});
      applyServerState(res);
    });

    // Save JSON Only (flushes 400ms debounce + saves to linked JSON or opens Save As dialog)
    el("btnSaveJson")?.addEventListener("click", async () => {
      try {
        await withLoadingOverlay(
          tr("Saving JSON...", "Salvando JSON..."),
          tr("Flushing pending edits and writing catalog file...", "Finalizando edições pendentes e gravando arquivo..."),
          async () => {
            await flushPendingFormUpdate();
            const res = await apiPost("/api/save-json", { save_dialog: true });
            if (res && res.cancelled) return;
            applyServerState(res);
            const savedPath = (res.json_salvos && res.json_salvos[0]) || state.desktopJson || "";
            const shortName = savedPath ? savedPath.split(/[\\/]/).pop() : "JSON";
            showToast(tr(`Saved to ${shortName}!`, `Salvo em ${shortName}!`));
          }
        );
      } catch (err) {
        showToast(tr(`Save JSON failed: ${err.message}`, `Erro ao salvar JSON: ${err.message}`), true);
      }
    });

    // Reload Modpack
    el("btnReloadModpack")?.addEventListener("click", async () => {
      try {
        await withLoadingOverlay(
          tr("Reloading Modpack...", "Recarregando Modpack..."),
          tr("Reading live files from disk...", "Lendo arquivos atualizados do disco..."),
          async () => {
            const res = await apiPost("/api/reload", { source: "modpack" });
            applyServerState(res);
            showToast(tr("Modpack reloaded from disk!", "Modpack recarregado do disco!"));
          }
        );
      } catch (err) {
        showToast(tr(`Reload failed: ${err.message}`, `Erro ao recarregar: ${err.message}`), true);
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
      if (isRaceHiddenByDisabledAddons(r.id_raca, r)) return;
      const opt = document.createElement("option");
      opt.value = r.id_raca;
      opt.textContent = getRaceDisplayName(r, r.id_raca);
      rSel.appendChild(opt);
    });

    const updateTrees = () => {
      const rKey = rSel.value;
      const tSel = el("wzTreeSelect");
      tSel.innerHTML = "";
      const rObj = state.catalog.racas?.[rKey];
      if (rObj) {
        Object.entries(rObj.arvores_de_transformacao || {}).forEach(([tKey, tObj]) => {
          const visForms = (tObj?.formas || []).filter((f) => !isFormHiddenByDisabledAddons(f));
          if (visForms.length === 0 && (tObj?.formas || []).length > 0) return;
          const opt = document.createElement("option");
          opt.value = tKey;
          opt.textContent = tKey;
          tSel.appendChild(opt);
        });
      }
    };
    rSel.onchange = updateTrees;
    updateTrees();

    // Sagas dropdown (grouped by saga with every quest)
    populateSagaSelectWithQuests(el("wzSagaSelect"), "");
  }

  function renderDiffTable(diff) {
    const tbody = el("diffTableBody");
    tbody.innerHTML = "";

    const added = diff.added || [];
    const modified = diff.modified || [];
    const deleted = diff.deleted || [];

    const total = added.length + modified.length + deleted.length;
    el("diffStatsCount").textContent = tr(
      `${total} changes detected: ${added.length} added, ${modified.length} modified, ${deleted.length} deleted`,
      `${total} alterações detectadas: ${added.length} novas, ${modified.length} modificadas, ${deleted.length} excluídas`
    );

    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:20px; color:var(--text-muted);">${tr("No changes detected compared to the modpack on disk.", "Nenhuma alteração detectada em relação ao modpack lido do disco.")}</td></tr>`;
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
      list.innerHTML = `<div style="text-align:center; padding:15px; color:var(--text-muted); font-size:12px;">${tr("No groups found in this race.", "Nenhum grupo encontrado nesta raça.")}</div>`;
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
      const safeReorderStage = Number.isFinite(Number(f.nivel_habilidade)) && Number(f.nivel_habilidade) > 0
        ? Math.trunc(Number(f.nivel_habilidade))
        : idx + 1;
      row.innerHTML = `
        <div style="display:flex; align-items:center; gap:6px;">
          <span style="cursor:grab; color:var(--text-muted); font-size:12px;">::</span>
          <span style="font-weight:700; color:#38BDF8; margin-right:4px;">#${safeReorderStage}</span>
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
        showToast(tr(`Failed to reorder groups: ${err.message}`, `Erro ao reordenar grupos: ${err.message}`), true);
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
      showToast(tr(`Reorder failed: ${err.message}`, `Erro ao reordenar: ${err.message}`), true);
    }
  }

  async function handleMoveForm() {
    if (!state.activeForm) return;
    const tgtRace = el("inspMoveRaceSelect")?.value;
    const tgtTree = el("inspMoveTreeSelect")?.value;
    if (!tgtRace || !tgtTree) {
      showToast(tr("Select target race and group!", "Selecione raça e grupo de destino!"), true);
      return;
    }
    if (tgtRace === state.selectedRace && tgtTree === state.selectedTree) {
      showToast(tr("This form is already in that group!", "A forma já está neste grupo!"), true);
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
      showToast(tr("Form moved successfully!", "Forma movida com sucesso!"));
    } catch (err) {
      showToast(tr(`Failed to move form: ${err.message}`, `Erro ao mover forma: ${err.message}`), true);
    }
  }

  // ==================== GRANULAR 3-TIER EXPORT MODAL ====================

  function _appendExportRaceSection(container, rKey, displayName, treesEntries, isUniversal) {
    const visibleTrees = [];
    let rFormCount = 0;
    treesEntries.forEach(([tKey, tObj]) => {
      const visForms = (tObj?.formas || []).filter((f) => !isFormHiddenByDisabledAddons(f));
      if (visForms.length === 0) return;
      rFormCount += visForms.length;
      visibleTrees.push([tKey, tObj, visForms]);
    });
    if (rFormCount === 0) return 0;

    const rBox = document.createElement("div");
    rBox.className = "export-race-node";
    rBox.dataset.search = `${displayName} ${rKey}`;
    rBox.style.cssText = "margin-bottom:8px; border-bottom:1px solid #1E293B; padding-bottom:6px;";

    const rHeader = document.createElement("div");
    rHeader.style.cssText = "display:flex; align-items:center; justify-content:space-between; gap:6px;";
    const accentColor = isUniversal ? "#38BDF8" : "#F8FAFC";
    rHeader.innerHTML = `
      <label style="display:flex; align-items:center; gap:6px; font-weight:700; color:${accentColor}; cursor:pointer;">
        <input type="checkbox" class="export-chk export-race-chk" data-race="${escapeHtml(rKey)}" data-form-count="${rFormCount}" checked />
        <span>${escapeHtml(displayName)}</span>
        <span class="badge" style="background:#1E293B; font-size:9.5px;">${rFormCount}</span>
      </label>
      <button type="button" class="btn btn-xs export-toggle-btn" style="padding:1px 6px;">v</button>
    `;

    const treesContainer = document.createElement("div");
    treesContainer.className = "export-trees-container";
    treesContainer.style.cssText = "margin-left:20px; margin-top:4px;";

    visibleTrees.forEach(([tKey, tObj, forms]) => {
      const tBox = document.createElement("div");
      tBox.className = "export-tree-node";
      tBox.dataset.search = `${displayName} ${rKey} ${tKey} ${tObj.arquivo || ""}`;
      tBox.style.cssText = "margin-bottom:4px;";

      const tHeader = document.createElement("div");
      tHeader.style.cssText = "display:flex; align-items:center; justify-content:space-between; gap:6px;";
      tHeader.innerHTML = `
        <label style="display:flex; align-items:center; gap:6px; font-weight:600; color:#94A3B8; font-size:11.5px; cursor:pointer;">
          <input type="checkbox" class="export-chk export-tree-chk" data-race="${escapeHtml(rKey)}" data-tree="${escapeHtml(tKey)}" checked />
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
        fBox.className = "export-form-row";
        fBox.dataset.search = `${displayName} ${rKey} ${tKey} ${tObj.arquivo || ""} ${f.nome || ""} ${f.id || ""}`;
        fBox.style.cssText = "display:flex; align-items:center; gap:6px; font-size:11px; color:#CBD5E1; padding:2px 0;";
        fBox.innerHTML = `
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" class="export-chk export-form-chk" data-race="${escapeHtml(rKey)}" data-tree="${escapeHtml(tKey)}" data-form="${escapeHtml(f.id)}" checked />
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
    return rFormCount;
  }

  function populateExportSelectionTree() {
    const container = el("exportSelectionTree");
    if (!container || !state.catalog) return;
    container.innerHTML = "";

    const racas = state.catalog.racas || {};
    let totalFormCount = 0;

    Object.entries(racas).forEach(([rKey, rObj]) => {
      if (isRaceHiddenByDisabledAddons(rKey, rObj)) return;
      const trees = Object.entries(rObj.arvores_de_transformacao || {});
      totalFormCount += _appendExportRaceSection(
        container,
        rKey,
        getRaceDisplayName(rObj, rKey),
        trees,
        false
      );
    });

    const univMap = state.catalog.formas_universais_e_stack || {};
    const univEntries = Object.entries(univMap);
    if (univEntries.length > 0) {
      totalFormCount += _appendExportRaceSection(
        container,
        "universal",
        tr("Universal & Stack Forms", "Formas Universais & Stack"),
        univEntries,
        true
      );
    }

    bindExportTreeEvents(totalFormCount);
  }

  function bindExportTreeEvents(totalPossible) {
    const container = el("exportSelectionTree");
    if (!container) return;

    function updateExportCount() {
      const checkedForms = container.querySelectorAll(".export-form-chk:checked");
      const countEl = el("exportSelectedCount");
      if (countEl) {
        countEl.textContent = tr(
          `${checkedForms.length} of ${totalPossible} forms selected`,
          `${checkedForms.length} de ${totalPossible} formas selecionadas`
        );
      }
      const modsPrevEl = el("exportModsPreview");
      if (modsPrevEl) {
        if (checkedForms.length === 0) {
          modsPrevEl.innerHTML = `<span class="text-muted">${tr("Select forms above to preview the Mods & Addons metadata embedded in the exported JSON.", "Selecione formas acima para visualizar os Mods & Addons gravados no JSON exportado.")}</span>`;
        } else {
          const detectedSet = new Set(["DragonMineZ (Core)"]);
          const selectedRaces = new Set();
          checkedForms.forEach((chk) => {
            const r = String(chk.dataset.race || "").toLowerCase();
            const t = String(chk.dataset.tree || "");
            const fid = String(chk.dataset.form || "");
            selectedRaces.add(r);
            let formObj = null;
            if (r === "universal") {
              formObj = (state.catalog?.formas_universais_e_stack?.[t]?.formas || []).find((x) => x.id === fid);
            } else {
              formObj = (state.catalog?.racas?.[r]?.arvores_de_transformacao?.[t]?.formas || []).find((x) => x.id === fid);
            }
            const origin = String(formObj?.addon_origem || formObj?.source_addon || "").toLowerCase();
            if (origin.includes("ultra") || DMZ_ULTRA_KNOWN_RACES.has(r) || r.startsWith("bleach_") || r.startsWith("jjk_")) {
              detectedSet.add("DMZ Ultra");
            }
            const layer = String(formObj?.visual?.extra_form_layer || "").toLowerCase();
            if (layer.startsWith("dmzlayers")) detectedSet.add("DMZ Layers+");
          });
          selectedRaces.forEach((r) => {
            const rObj = state.catalog?.racas?.[r];
            if (!rObj) return;
            const rs = String(rObj?.defaults?.racial_skill || "").toLowerCase();
            const cls = rObj?.stats?.classes || {};
            if (rs.endsWith("revamp") || ("race" in cls && !("warrior" in cls))) {
              detectedSet.add("DMZ Revamp");
            } else if (["rage_mode", "self_destruction", "ki_master", "long_reach", "cold_blood", "parasitism", "ki_absorption", "tenacity"].includes(rs)) {
              detectedSet.add("DMZ Passives+");
            }
          });
          const modLabels = Array.from(detectedSet);
          const summaryStr = modLabels.length === 1
            ? `${modLabels[0]} (${tr("Vanilla — No Addons", "Vanilla — Sem Addons")})`
            : modLabels.join(" + ");
          modsPrevEl.innerHTML = `<b>${tr("Mods & Addons embedded in JSON:", "Mods & Addons gravados no JSON:")}</b> ${escapeHtml(summaryStr)}`;
        }
      }
    }

    function applyExportSearchFilter() {
      const q = String(el("exportSearchInput")?.value || "").trim();
      const raceNodes = container.querySelectorAll(".export-race-node");
      let anyVisible = false;
      raceNodes.forEach((rNode) => {
        const raceMatches = q ? matchesSearchQuery(rNode.dataset.search || "", q) : true;
        let raceHasVisible = false;
        rNode.querySelectorAll(".export-tree-node").forEach((tNode) => {
          const treeMatches = q ? (raceMatches || matchesSearchQuery(tNode.dataset.search || "", q)) : true;
          let treeHasVisible = false;
          tNode.querySelectorAll(".export-form-row").forEach((fRow) => {
            const showRow = !q || treeMatches || matchesSearchQuery(fRow.dataset.search || "", q);
            fRow.style.display = showRow ? "flex" : "none";
            if (showRow) treeHasVisible = true;
          });
          tNode.style.display = treeHasVisible ? "" : "none";
          if (q && treeHasVisible) {
            const fc = tNode.querySelector(".export-forms-container");
            const btn = tNode.querySelector(".export-toggle-btn");
            if (fc) fc.style.display = "block";
            if (btn) btn.textContent = "v";
          }
          if (treeHasVisible) raceHasVisible = true;
        });
        rNode.style.display = raceHasVisible ? "" : "none";
        if (q && raceHasVisible) {
          const tc = rNode.querySelector(".export-trees-container");
          const btn = rNode.querySelector(".export-toggle-btn");
          if (tc) tc.style.display = "block";
          if (btn) btn.textContent = "v";
        }
        if (raceHasVisible) anyVisible = true;
      });

      let emptyMsg = container.querySelector(".export-search-empty");
      if (!anyVisible && q) {
        if (!emptyMsg) {
          emptyMsg = document.createElement("div");
          emptyMsg.className = "export-search-empty text-xs text-muted";
          emptyMsg.style.cssText = "text-align:center; padding:18px;";
          container.appendChild(emptyMsg);
        }
        emptyMsg.textContent = tr("No races or forms match this search.", "Nenhuma raça ou forma encontrada nesta busca.");
        emptyMsg.style.display = "block";
      } else if (emptyMsg) {
        emptyMsg.style.display = "none";
      }
    }

    const searchInp = el("exportSearchInput");
    if (searchInp) {
      searchInp.oninput = applyExportSearchFilter;
      searchInp.onkeydown = (e) => {
        if (e.key === "Escape" && searchInp.value) {
          searchInp.value = "";
          applyExportSearchFilter();
        }
      };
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
        const allTrees = container.querySelectorAll(`.export-tree-chk[data-race="${race}"]`);
        const anyTreeChecked = Array.from(allTrees).some((c) => c.checked);
        const rChk = container.querySelector(`.export-race-chk[data-race="${race}"]`);
        if (rChk) rChk.checked = anyTreeChecked;
        updateExportCount();
      });
    });

    container.querySelectorAll(".export-form-chk").forEach((fChk) => {
      fChk.addEventListener("change", () => {
        const race = fChk.dataset.race;
        const tree = fChk.dataset.tree;
        const treeForms = container.querySelectorAll(`.export-form-chk[data-race="${race}"][data-tree="${tree}"]`);
        const tChk = container.querySelector(`.export-tree-chk[data-race="${race}"][data-tree="${tree}"]`);
        if (tChk) tChk.checked = Array.from(treeForms).some((c) => c.checked);
        const raceForms = container.querySelectorAll(`.export-form-chk[data-race="${race}"]`);
        const rChk = container.querySelector(`.export-race-chk[data-race="${race}"]`);
        if (rChk) rChk.checked = Array.from(raceForms).some((c) => c.checked);
        updateExportCount();
      });
    });

    const syncParentCheckboxes = () => {
      container.querySelectorAll(".export-tree-chk").forEach((tChk) => {
        const forms = container.querySelectorAll(`.export-form-chk[data-race="${tChk.dataset.race}"][data-tree="${tChk.dataset.tree}"]`);
        tChk.checked = Array.from(forms).some((c) => c.checked);
      });
      container.querySelectorAll(".export-race-chk").forEach((rChk) => {
        const forms = container.querySelectorAll(`.export-form-chk[data-race="${rChk.dataset.race}"]`);
        rChk.checked = Array.from(forms).some((c) => c.checked);
      });
    };

    const btnAll = el("btnExportSelectAll");
    if (btnAll) {
      btnAll.onclick = () => {
        const hasSearch = Boolean(String(el("exportSearchInput")?.value || "").trim());
        container.querySelectorAll(".export-form-row").forEach((row) => {
          if (!hasSearch || row.style.display !== "none") {
            const c = row.querySelector(".export-form-chk");
            if (c) c.checked = true;
          }
        });
        syncParentCheckboxes();
        updateExportCount();
      };
    }

    const btnNone = el("btnExportDeselectAll");
    if (btnNone) {
      btnNone.onclick = () => {
        const hasSearch = Boolean(String(el("exportSearchInput")?.value || "").trim());
        container.querySelectorAll(".export-form-row").forEach((row) => {
          if (!hasSearch || row.style.display !== "none") {
            const c = row.querySelector(".export-form-chk");
            if (c) c.checked = false;
          }
        });
        syncParentCheckboxes();
        updateExportCount();
      };
    }

    const btnExp = el("btnExportExpandAll");
    if (btnExp) {
      btnExp.onclick = () => {
        container.querySelectorAll(".export-trees-container, .export-forms-container").forEach((c) => (c.style.display = "block"));
        container.querySelectorAll(".export-toggle-btn").forEach((b) => (b.textContent = "v"));
      };
    }

    const btnCol = el("btnExportCollapseAll");
    if (btnCol) {
      btnCol.onclick = () => {
        container.querySelectorAll(".export-trees-container, .export-forms-container").forEach((c) => (c.style.display = "none"));
        container.querySelectorAll(".export-toggle-btn").forEach((b) => (b.textContent = ">"));
      };
    }

    updateExportCount();
  }

  function collectExportSelections() {
    const container = el("exportSelectionTree");
    if (!container) return [];
    const selections = [];
    const coveredRaces = new Set();
    container.querySelectorAll(".export-form-chk:checked").forEach((chk) => {
      coveredRaces.add(chk.dataset.race);
      selections.push({
        race: chk.dataset.race,
        tree: chk.dataset.tree,
        form_id: chk.dataset.form,
      });
    });
    // Include explicitly checked empty races (0 forms, e.g. Yardrat)
    container.querySelectorAll(".export-race-chk:checked").forEach((rChk) => {
      const rKey = rChk.dataset.race;
      if (rKey && rKey !== "universal" && !coveredRaces.has(rKey) && Number(rChk.dataset.formCount || 0) === 0) {
        selections.push({ race: rKey });
      }
    });
    return selections;
  }

  async function _copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {
        // Fallback below for restricted WebView contexts
      }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed; left:-9999px; top:-9999px;";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  async function handleCopyShareCode() {
    await flushPendingFormUpdate();
    const selections = collectExportSelections();
    if (selections.length === 0) {
      showToast(tr("Select at least 1 form or race to export!", "Selecione ao menos 1 forma ou raça para exportar!"), true);
      return;
    }
    try {
      const res = await apiPost("/api/export/selective", { selections });
      if (res.share_code) {
        await _copyTextToClipboard(res.share_code);
        const len = res.share_code.length;
        showToast(
          tr(
            `Share Code copied (${len} chars — paste directly into Discord or Import)!`,
            `Código CS1 copiado (${len} caracteres — cole direto no Discord ou em Importar)!`
          )
        );
        el("exportModal").style.display = "none";
      }
    } catch (err) {
      showToast(tr(`Share Code error: ${err.message}`, `Erro ao gerar código CS1: ${err.message}`), true);
    }
  }

  async function handleCopyExport() {
    await flushPendingFormUpdate();
    const selections = collectExportSelections();
    if (selections.length === 0) {
      showToast(tr("Select at least 1 form or race to export!", "Selecione ao menos 1 forma ou raça para exportar!"), true);
      return;
    }

    try {
      const res = await apiPost("/api/export/selective", { selections });
      if (res.package_json) {
        await _copyTextToClipboard(res.package_json);
        showToast(tr("Exported JSON copied to Clipboard!", "Pacote JSON copiado para a Área de Transferência!"));
        el("exportModal").style.display = "none";
      }
    } catch (err) {
      showToast(tr(`Export error: ${err.message}`, `Erro ao exportar: ${err.message}`), true);
    }
  }

  async function handleSaveExportFile() {
    await flushPendingFormUpdate();
    const selections = collectExportSelections();
    if (selections.length === 0) {
      showToast(tr("Select at least 1 form or race to export!", "Selecione ao menos 1 forma ou raça para exportar!"), true);
      return;
    }

    const saveBtn = el("btnSaveExportJson");
    const prevDisabled = saveBtn ? saveBtn.disabled : false;
    if (saveBtn) saveBtn.disabled = true;

    try {
      const res = await apiPost("/api/export/selective", {
        selections,
        save_dialog: true,
        default_filename: "capsule_studio_forms.json",
      });

      if (res.cancelled) {
        return;
      }

      if (res.written_file) {
        const shortName = String(res.written_file).split(/[\\/]/).pop() || "capsule_studio_forms.json";
        showToast(tr(`Exported JSON saved to ${shortName}!`, `Arquivo JSON exportado em ${shortName}!`));
        el("exportModal").style.display = "none";
        return;
      }

      if (res.package_json) {
        // Fallback for standard web browser without native desktop dialog
        const blob = new Blob([res.package_json], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `capsule_studio_forms_${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast(tr("JSON file exported!", "Arquivo JSON exportado!"));
        el("exportModal").style.display = "none";
      }
    } catch (err) {
      showToast(tr(`Error exporting file: ${err.message}`, `Erro ao exportar arquivo: ${err.message}`), true);
    } finally {
      if (saveBtn) saveBtn.disabled = prevDisabled;
    }
  }

  // ==================== DEDICATED SMART IMPORT MODAL (VERIFY + GRANULAR MERGE) & ALLOCATE ALL ====================

  function _applyMergePresetCheckboxes(selector, presetName) {
    const chks = document.querySelectorAll(selector);
    chks.forEach((chk) => {
      const sec = chk.dataset.section;
      if (presetName === "all") {
        chk.checked = true;
      } else if (presetName === "stats_only") {
        chk.checked = sec === "stats" || sec === "progression" || sec === "drains_mastery";
      } else if (presetName === "visual_only") {
        chk.checked = sec === "visual";
      }
    });
  }

  function _collectMergeSections(selector) {
    const out = {};
    document.querySelectorAll(selector).forEach((chk) => {
      if (chk.dataset.section) out[chk.dataset.section] = Boolean(chk.checked);
    });
    return out;
  }

  function _populateRaceSelectWithNewOption(selectEl, includeKeepOrigin = false) {
    if (!selectEl) return;
    selectEl.innerHTML = "";
    if (includeKeepOrigin) {
      const keepOpt = document.createElement("option");
      keepOpt.value = "";
      keepOpt.textContent = tr("— Keep Original Race IDs from File —", "— Manter IDs Originais das Raças do Arquivo —");
      selectEl.appendChild(keepOpt);
    }
    Object.entries(state.catalog?.racas || {}).forEach(([rKey, rObj]) => {
      if (isRaceHiddenByDisabledAddons(rKey, rObj)) return;
      const opt = document.createElement("option");
      opt.value = rKey;
      opt.textContent = getRaceDisplayName(rObj, rKey);
      selectEl.appendChild(opt);
    });
    const univOpt = document.createElement("option");
    univOpt.value = "universal";
    univOpt.textContent = tr("Universal & Stack Forms", "Formas Universais & Stack");
    selectEl.appendChild(univOpt);
    const newOpt = document.createElement("option");
    newOpt.value = "__new__";
    newOpt.textContent = tr("+ Create New Race Tab...", "+ Criar Nova Aba de Raça...");
    selectEl.appendChild(newOpt);
  }

  let _lastImportAnalysis = null;
  let _importLoadSeq = 0;

  function _clearImportSourceLinkUi() {
    state.importSourcePath = "";
    if (el("importLinkSourceWrap")) el("importLinkSourceWrap").style.display = "none";
    if (el("importManualLinkHint")) el("importManualLinkHint").style.display = "none";
    if (el("importFileNameDisplay")) {
      el("importFileNameDisplay").style.display = "none";
      el("importFileNameDisplay").textContent = "";
      el("importFileNameDisplay").title = "";
    }
  }

  function applyImportSourcePathUi(sourcePath, filename, fileSize, analysis) {
    const cleanPath = String(sourcePath || "").trim();
    state.importSourcePath = cleanPath;
    const nameDisp = el("importFileNameDisplay");
    const linkWrap = el("importLinkSourceWrap");
    const linkChk = el("chkImportLinkSourceJson");
    const manualHint = el("importManualLinkHint");

    if (nameDisp && filename) {
      nameDisp.style.display = "inline-block";
      if (cleanPath) {
        nameDisp.textContent = `${filename} (${tr("Linked path ready", "Caminho vinculado")})`;
        nameDisp.title = cleanPath;
      } else {
        const kb = fileSize > 0 ? ` (${(fileSize / 1024).toFixed(1)} KB)` : "";
        nameDisp.textContent = `${filename}${kb}`;
        nameDisp.title = "";
      }
    }

    if (linkWrap) linkWrap.style.display = cleanPath ? "flex" : "none";
    if (manualHint) manualHint.style.display = !cleanPath && filename ? "flex" : "none";
    if (linkChk && cleanPath) {
      const isFullPack = (analysis?.total_races || 0) >= 2 || !state.dmzConfigDir;
      linkChk.checked = isFullPack;
    }
  }

  function readFileAsArrayBuffer(file) {
    if (file && typeof file.arrayBuffer === "function") {
      return file.arrayBuffer();
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result || new ArrayBuffer(0));
      reader.onerror = () => reject(reader.error || new Error("File read failed"));
      reader.readAsArrayBuffer(file);
    });
  }

  async function computeBufferSha256Hex(arrayBuffer) {
    try {
      if (!window.crypto?.subtle?.digest || !arrayBuffer) return "";
      const hashBuf = await window.crypto.subtle.digest("SHA-256", arrayBuffer);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      return "";
    }
  }

  function openImportModal() {
    const m = el("importModal");
    if (!m) return;
    m.style.display = "flex";
    _lastImportAnalysis = null;
    _importLoadSeq += 1;
    _clearImportSourceLinkUi();
    if (el("importJsonTextarea")) el("importJsonTextarea").value = "";
    if (el("importFileInput")) el("importFileInput").value = "";
    if (el("chkImportLinkSourceJson")) el("chkImportLinkSourceJson").checked = true;
    if (el("importVerifyPanel")) el("importVerifyPanel").style.display = "none";
    if (el("importSummaryBox")) el("importSummaryBox").innerHTML = "";
    if (el("importParseStatus")) el("importParseStatus").textContent = "";
    if (el("btnConfirmImport")) el("btnConfirmImport").disabled = true;
    if (el("importScopeSelect")) el("importScopeSelect").value = "all";
    // Default destination: Main Table (direct), moving to Staging Dock if user later connects a Modpack!
    if (el("importDestSelect")) el("importDestSelect").value = "direct";
    if (el("importConflictMode")) el("importConflictMode").value = "merge";
    if (el("importTargetTreeInput")) el("importTargetTreeInput").value = "";
    if (el("importNewRaceName")) el("importNewRaceName").value = "";
    if (el("importNewRaceWrap")) el("importNewRaceWrap").style.display = "none";
    _populateRaceSelectWithNewOption(el("importTargetRaceOverride"), true);
    _applyMergePresetCheckboxes(".imp-merge-chk", "all");
    updateImportOptionsVisibility();
  }

  function updateImportOptionsVisibility() {
    const scope = el("importScopeSelect")?.value || "all";
    const dest = el("importDestSelect")?.value || "staging";
    const conflict = el("importConflictMode")?.value || "merge";
    const directBox = el("importDirectOptionsBox");
    const mergeWrap = el("importMergeSectionsWrap");
    const raceOver = el("importTargetRaceOverride")?.value || "";
    const newRaceWrap = el("importNewRaceWrap");

    const showDirect = dest === "direct" || scope === "races_only";
    if (directBox) directBox.style.display = showDirect ? "block" : "none";
    if (mergeWrap) mergeWrap.style.display = conflict === "merge" ? "block" : "none";
    if (newRaceWrap) newRaceWrap.style.display = raceOver === "__new__" ? "block" : "none";
  }

  function bindImportModal() {
    const dropZone = el("importDropZone");
    const fileInput = el("importFileInput");
    if (!dropZone || !fileInput) return;

    el("btnImportNativeBrowse")?.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        const res = await apiPost("/api/import/browse-and-read", {});
        if (!res || res.cancelled || !res.raw_text) return;
        _importLoadSeq += 1;
        if (el("importJsonTextarea")) el("importJsonTextarea").value = res.raw_text;
        applyImportSourcePathUi(res.path || "", res.filename || "file.json", 0, res.analysis);
        await parseAndPreviewImportText(res.raw_text);
      } catch (err) {
        showToast(tr(`File open error: ${err.message}`, `Erro ao abrir arquivo: ${err.message}`), true);
      }
    });

    el("btnImportLinkExistingPath")?.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        const res = await apiPost("/api/browse-json", {});
        const pickedPath = String(res?.path || "").trim();
        if (!pickedPath) return;
        const shortName = pickedPath.split(/[\\/]/).pop() || "file.json";
        applyImportSourcePathUi(pickedPath, shortName, 0, _lastImportAnalysis);
        showToast(tr(`Linked to ${shortName} for Save JSON!`, `Vinculado a ${shortName} para Salvar JSON!`));
      } catch (err) {
        showToast(tr(`Link error: ${err.message}`, `Erro ao vincular: ${err.message}`), true);
      }
    });

    dropZone.addEventListener("click", (e) => {
      if (e.target === fileInput || e.target.closest("#btnImportNativeBrowse")) return;
      // Prefer native file picker so full disk path is captured and can be linked for Save JSON
      const nativeBtn = el("btnImportNativeBrowse");
      if (nativeBtn) {
        nativeBtn.click();
      } else {
        fileInput.click();
      }
    });

    fileInput.addEventListener("click", (e) => e.stopPropagation());

    fileInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) handleImportFile(file);
    });

    dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropZone.style.borderColor = "#38BDF8";
      dropZone.style.background = "rgba(56,189,248,0.15)";
    });

    dropZone.addEventListener("dragleave", (e) => {
      if (e.relatedTarget && dropZone.contains(e.relatedTarget)) return;
      dropZone.style.borderColor = "#38BDF8";
      dropZone.style.background = "rgba(56,189,248,0.05)";
    });

    dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropZone.style.borderColor = "#38BDF8";
      dropZone.style.background = "rgba(56,189,248,0.05)";
      const file = e.dataTransfer?.files?.[0];
      if (file) handleImportFile(file);
    });

    let importPreviewTimer = null;
    el("importJsonTextarea")?.addEventListener("input", () => {
      _importLoadSeq += 1;
      _clearImportSourceLinkUi();
      clearTimeout(importPreviewTimer);
      importPreviewTimer = setTimeout(() => {
        parseAndPreviewImportText(el("importJsonTextarea")?.value || "");
      }, 240);
    });

    el("btnPasteShareCode")?.addEventListener("click", async () => {
      const ta = el("importJsonTextarea");
      try {
        if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
          throw new Error("clipboard_unavailable");
        }
        const clip = String(await navigator.clipboard.readText() || "").trim();
        if (!clip) {
          showToast(tr("Clipboard is empty. Copy a CS1:... code or JSON first.", "Área de transferência vazia. Copie um código CS1:... ou JSON primeiro."), true);
          ta?.focus();
          return;
        }
        _importLoadSeq += 1;
        _clearImportSourceLinkUi();
        if (ta) ta.value = clip;
        await parseAndPreviewImportText(clip);
        showToast(tr("Pasted from clipboard & analyzed!", "Colado da área de transferência e analisado!"));
      } catch (_) {
        ta?.focus();
        showToast(tr("Press Ctrl+V in the box below to paste your CS1:... Share Code.", "Pressione Ctrl+V na caixa abaixo para colar seu código CS1:..."));
      }
    });

    el("btnParseImportJson")?.addEventListener("click", () => {
      parseAndPreviewImportText(el("importJsonTextarea")?.value || "");
    });

    ["importScopeSelect", "importDestSelect", "importConflictMode", "importTargetRaceOverride"].forEach((id) => {
      el(id)?.addEventListener("change", updateImportOptionsVisibility);
    });

    document.querySelectorAll(".import-merge-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        _applyMergePresetCheckboxes(".imp-merge-chk", btn.dataset.preset || "all");
      });
    });

    el("btnCloseImportHeader")?.addEventListener("click", () => {
      el("importModal").style.display = "none";
    });
    el("btnCancelImport")?.addEventListener("click", () => {
      el("importModal").style.display = "none";
    });

    el("btnConfirmImport")?.addEventListener("click", async () => {
      const rawText = String(el("importJsonTextarea")?.value || "").replace(/^\uFEFF/, "").trim();
      if (!rawText) return;
      const scope = el("importScopeSelect")?.value || "all";
      const dest = scope === "races_only" ? "direct" : (el("importDestSelect")?.value || "staging");
      const conflictMode = el("importConflictMode")?.value || "merge";
      let raceOverride = el("importTargetRaceOverride")?.value || "";
      let newRaceName = "";
      if (raceOverride === "__new__") {
        newRaceName = String(el("importNewRaceName")?.value || "").trim();
        if (!newRaceName) {
          showToast(tr("Enter the new Race ID / Name first!", "Informe o ID / Nome da nova Raça primeiro!"), true);
          el("importNewRaceName")?.focus();
          return;
        }
        raceOverride = newRaceName;
      }

      const newRaceRaw = String(el("importNewRaceName")?.value || "").trim();
      const targetTreeRaw = String(el("importTargetTreeInput")?.value || "").trim();
      if ((raceOverride && raceOverride !== "__new__" && isForbiddenObjectKey(raceOverride))
        || (newRaceRaw && isForbiddenObjectKey(newRaceRaw))
        || (targetTreeRaw && isForbiddenObjectKey(targetTreeRaw))) {
        showToast(tr("Forbidden identifier or Windows reserved name (e.g. __proto__, CON, NUL).", "Identificador proibido ou nome reservado do Windows (ex.: __proto__, CON, NUL)."), true);
        return;
      }

      const options = {
        import_scope: scope,
        destination: dest,
        conflict_mode: conflictMode,
        merge_sections: _collectMergeSections(".imp-merge-chk"),
        create_missing_races: Boolean(el("chkImportCreateMissingRaces")?.checked ?? true),
        target_race_override: raceOverride,
        new_race_name: newRaceName,
        default_tree_filename: String(el("importTargetTreeInput")?.value || "").trim() || "customforms.json",
        source_path: state.importSourcePath || "",
        link_source_json: Boolean(state.importSourcePath && el("chkImportLinkSourceJson")?.checked),
      };

      try {
        let reqPayload;
        try {
          reqPayload = { data: JSON.parse(rawText), options };
        } catch {
          reqPayload = { raw_text: rawText, options };
        }
        const res = await withLoadingOverlay(
          tr("Importing JSON Package...", "Importando Pacote JSON..."),
          tr("Validating and merging races & transformations...", "Validando e integrando raças e transformações..."),
          () => apiPost("/api/import/execute", reqPayload)
        );
        el("importModal").style.display = "none";
        applyServerState(res);
        const s = res.import_summary || {};
        if ((s.forms_staged || 0) > 0) {
          setStagingDockOpen(true);
        }
        const parts = [];
        if (s.races_created) parts.push(tr(`${s.races_created} new race(s)`, `${s.races_created} nova(s) raça(s)`));
        if (s.races_merged) parts.push(tr(`${s.races_merged} race(s) updated`, `${s.races_merged} raça(s) atualizada(s)`));
        if (s.forms_staged) parts.push(tr(`${s.forms_staged} staged in dock`, `${s.forms_staged} na Gaveta`));
        if (s.forms_added) parts.push(tr(`${s.forms_added} form(s) added`, `${s.forms_added} forma(s) adicionada(s)`));
        if (s.forms_merged) parts.push(tr(`${s.forms_merged} merged`, `${s.forms_merged} mesclada(s)`));
        if (s.forms_overwritten) parts.push(tr(`${s.forms_overwritten} overwritten`, `${s.forms_overwritten} sobrescrita(s)`));
        if (s.forms_renamed) parts.push(tr(`${s.forms_renamed} renamed`, `${s.forms_renamed} renomeada(s)`));
        if (s.forms_skipped) parts.push(tr(`${s.forms_skipped} ignored`, `${s.forms_skipped} ignorada(s)`));
        showToast(
          parts.length > 0
            ? `${tr("Import complete:", "Importação concluída:")} ${parts.join(" · ")}`
            : tr("Import processed.", "Importação processada.")
        );
      } catch (err) {
        showToast(tr(`Import error: ${err.message}`, `Erro ao importar: ${err.message}`), true);
      }
    });
  }

  async function handleImportFile(file) {
    if (!file || !String(file.name || "").toLowerCase().endsWith(".json")) {
      showToast(tr("Please select a .json file!", "Por favor selecione um arquivo .json!"), true);
      return;
    }
    const seq = ++_importLoadSeq;
    _clearImportSourceLinkUi();
    const nameDisp = el("importFileNameDisplay");
    if (nameDisp) {
      nameDisp.style.display = "inline-block";
      nameDisp.textContent = `${file.name} (${tr("Resolving path...", "Localizando caminho...")})`;
    }
    const confirmBtn = el("btnConfirmImport");
    if (confirmBtn) confirmBtn.disabled = true;

    try {
      const buf = await readFileAsArrayBuffer(file);
      if (seq !== _importLoadSeq) return;
      const text = new TextDecoder("utf-8").decode(buf).replace(/^\uFEFF/, "");
      if (el("importJsonTextarea")) el("importJsonTextarea").value = text;

      const directPath = typeof file.path === "string" && file.path.trim() ? file.path.trim() : "";
      const sha256 = directPath ? "" : await computeBufferSha256Hex(buf);
      if (seq !== _importLoadSeq) return;

      const resolvePromise = directPath
        ? Promise.resolve({ ok: true, found: true, path: directPath })
        : apiPost("/api/import/resolve-dropped-path", {
            filename: file.name,
            size: file.size,
            sha256,
            raw_text: sha256 ? undefined : text,
          }).catch(() => ({ ok: false, found: false, path: "" }));

      const [, resolved] = await Promise.all([
        parseAndPreviewImportText(text, { deferEnableConfirm: true }),
        resolvePromise,
      ]);
      if (seq !== _importLoadSeq) return;

      const resolvedPath = resolved && resolved.found && resolved.path ? String(resolved.path) : "";
      applyImportSourcePathUi(resolvedPath, file.name, file.size, _lastImportAnalysis);
      if (confirmBtn) {
        const totalItems = (_lastImportAnalysis?.total_races || 0) + (_lastImportAnalysis?.total_forms || 0);
        confirmBtn.disabled = totalItems === 0;
      }
    } catch (err) {
      if (seq !== _importLoadSeq) return;
      showToast(tr(`File read error: ${err.message}`, `Erro ao ler arquivo: ${err.message}`), true);
    }
  }

  async function parseAndPreviewImportText(rawText, { deferEnableConfirm = false } = {}) {
    const verifyPanel = el("importVerifyPanel");
    const countersBox = el("importVerifyCounters");
    const summaryBox = el("importSummaryBox");
    const statusSpan = el("importParseStatus");
    const confirmBtn = el("btnConfirmImport");
    const cleanText = String(rawText || "").replace(/^\uFEFF/, "").trim();
    _lastImportAnalysis = null;

    if (!cleanText) {
      if (statusSpan) statusSpan.textContent = tr("Paste or select a JSON file first.", "Cole ou selecione um JSON primeiro.");
      if (verifyPanel) verifyPanel.style.display = "none";
      if (confirmBtn) confirmBtn.disabled = true;
      return;
    }

    const isCs1Code = /^CS1:/i.test(cleanText);
    let analyzePayload = null;
    if (isCs1Code) {
      analyzePayload = { raw_text: cleanText };
    } else {
      let parsed;
      try {
        parsed = JSON.parse(cleanText);
      } catch (err) {
        if (statusSpan) {
          statusSpan.innerHTML = `<span style="color:#EF4444;">${tr("JSON / CS1 syntax error:", "Erro de sintaxe JSON / CS1:")} ${escapeHtml(err.message)}</span>`;
        }
        if (verifyPanel) verifyPanel.style.display = "none";
        if (confirmBtn) confirmBtn.disabled = true;
        return;
      }
      analyzePayload = { data: parsed };
    }

    try {
      const analysis = await apiPost("/api/import/analyze", analyzePayload);
      _lastImportAnalysis = analysis;
      const totalItems = (analysis.total_races || 0) + (analysis.total_forms || 0);
      if (totalItems === 0) {
        if (statusSpan) {
          statusSpan.innerHTML = `<span style="color:#F59E0B;">${tr("No races or transformations recognized in JSON.", "Nenhuma raça ou transformação reconhecida no JSON.")}</span>`;
        }
        if (verifyPanel) verifyPanel.style.display = "none";
        if (confirmBtn) confirmBtn.disabled = true;
        return;
      }

      const rNew = analysis.races_new || [];
      const rExist = analysis.races_existing || [];
      const fNew = analysis.forms_new || [];
      const fConf = analysis.forms_conflicts || [];

      if (statusSpan) {
        statusSpan.innerHTML = `<span style="color:#10B981; font-weight:600;">${tr(
          `Verified: ${analysis.total_races} race(s), ${analysis.total_forms} form(s)`,
          `Verificado: ${analysis.total_races} raça(s), ${analysis.total_forms} forma(s)`
        )}</span>`;
      }

      if (countersBox) {
        const modsSum = String(analysis.mods_summary || "").trim();
        const modsPill = modsSum
          ? `<span class="verify-pill" style="background:rgba(56,189,248,0.16); color:#7DD3FC; border:1px solid rgba(56,189,248,0.38);" title="${escapeHtml(modsSum)}">${tr("Mods:", "Mods:")} ${escapeHtml(modsSum)}</span>`
          : "";
        countersBox.innerHTML = `
          <span class="verify-pill new-race">${rNew.length} ${tr("New Race(s)", "Nova(s) Raça(s)")}</span>
          <span class="verify-pill exist-race">${rExist.length} ${tr("Existing Race(s)", "Raça(s) Existente(s)")}</span>
          <span class="verify-pill new-form">${fNew.length} ${tr("New Form(s)", "Nova(s) Forma(s)")}</span>
          <span class="verify-pill conflict">${fConf.length} ${tr("ID Conflict(s)", "Conflito(s) de ID")}</span>
          ${modsPill}
        `;
      }

      if (summaryBox) {
        const lines = [];
        rNew.slice(0, 8).forEach((r) => {
          lines.push(`<div><span style="color:#34D399; font-weight:700;">[+ ${tr("NEW RACE", "NOVA RAÇA")}]</span> <b>${escapeHtml(r.id_raca)}</b> — ${escapeHtml(state.language === "pt" ? r.nome_exibicao : r.nome_exibicao_en)} (${r.total_formas} ${tr("forms", "formas")})</div>`);
        });
        rExist.slice(0, 6).forEach((r) => {
          lines.push(`<div><span style="color:#38BDF8; font-weight:700;">[= ${tr("RACE", "RAÇA")}]</span> <b>${escapeHtml(r.id_raca)}</b> (${r.total_formas} ${tr("forms", "formas")})</div>`);
        });
        fConf.slice(0, 8).forEach((f) => {
          lines.push(`<div><span style="color:#FCD34D; font-weight:700;">[! ${tr("CONFLICT", "CONFLITO")}]</span> <b>${escapeHtml(f.nome)}</b> <code>${escapeHtml(f.race || "?")}/${escapeHtml(f.tree)}.json :: ${escapeHtml(f.id)}</code> (${escapeHtml(f.existing_bp)} -&gt; ${escapeHtml(f.incoming_bp)})</div>`);
        });
        fNew.slice(0, 8).forEach((f) => {
          lines.push(`<div><span style="color:#C4B5FD; font-weight:700;">[+ ${tr("FORM", "FORMA")}]</span> ${escapeHtml(f.nome)} <code>${escapeHtml(f.race || "?")}/${escapeHtml(f.tree)}.json :: ${escapeHtml(f.id)}</code></div>`);
        });
        const shown = Math.min(rNew.length, 8) + Math.min(rExist.length, 6) + Math.min(fConf.length, 8) + Math.min(fNew.length, 8);
        const totalLines = rNew.length + rExist.length + fConf.length + fNew.length;
        if (totalLines > shown) {
          lines.push(`<div class="text-muted">...${tr(`and ${totalLines - shown} more item(s)`, `e mais ${totalLines - shown} item(ns)`)}</div>`);
        }
        summaryBox.innerHTML = lines.join("");
      }

      // Smart default: if races or conflicts exist, suggest Direct Apply / Merge so user immediately sees granular merge controls
      if ((fConf.length > 0 || rNew.length > 0) && el("importDestSelect")) {
        el("importDestSelect").value = "direct";
      }
      if (verifyPanel) verifyPanel.style.display = "flex";
      updateImportOptionsVisibility();
      if (confirmBtn && !deferEnableConfirm) confirmBtn.disabled = false;
    } catch (err) {
      if (statusSpan) {
        statusSpan.innerHTML = `<span style="color:#EF4444;">${tr("Analysis error:", "Erro na análise:")} ${escapeHtml(err.message)}</span>`;
      }
      if (verifyPanel) verifyPanel.style.display = "none";
      if (confirmBtn) confirmBtn.disabled = true;
    }
  }

  function openAllocateAllModal(subsetIds = null) {
    const m = el("allocateAllModal");
    if (!m) return;
    const totalCount = (state.stagingDock || []).length;
    if (totalCount === 0) {
      showToast(tr("Staging Dock is empty.", "A Gaveta está vazia."), true);
      return;
    }
    const cleanSubset = Array.isArray(subsetIds) && subsetIds.length > 0 ? subsetIds : null;
    state.stagingAllocSubsetIds = cleanSubset;
    const count = cleanSubset ? cleanSubset.length : totalCount;
    if (el("allocAllSummaryBanner")) {
      el("allocAllSummaryBanner").textContent = cleanSubset
        ? tr(
            `${count} filtered form(s) selected (out of ${totalCount} in Staging Dock)`,
            `${count} forma(s) filtrada(s) selecionada(s) (de ${totalCount} na Gaveta)`
          )
        : tr(
            `${count} form(s) ready in Staging Dock`,
            `${count} forma(s) prontas na Gaveta`
          );
    }
    _populateRaceSelectWithNewOption(el("allocAllRaceSelect"), false);
    if (el("allocAllTreeFilename")) el("allocAllTreeFilename").value = "";
    if (el("allocAllNewRaceInput")) el("allocAllNewRaceInput").value = "";
    if (el("allocAllConflictSelect")) el("allocAllConflictSelect").value = "merge";
    const preserveRadio = document.querySelector('input[name="allocAllMode"][value="preserve_origin"]');
    if (preserveRadio) preserveRadio.checked = true;
    _applyMergePresetCheckboxes(".alloc-merge-chk", "all");
    updateAllocateAllVisibility();
    m.style.display = "flex";
  }

  function updateAllocateAllVisibility() {
    const mode = document.querySelector('input[name="allocAllMode"]:checked')?.value || "preserve_origin";
    const conflict = el("allocAllConflictSelect")?.value || "merge";
    const raceVal = el("allocAllRaceSelect")?.value || "";
    if (el("allocAllOriginOpts")) el("allocAllOriginOpts").style.display = mode === "preserve_origin" ? "block" : "none";
    if (el("allocAllSingleOpts")) el("allocAllSingleOpts").style.display = mode === "single_target" ? "block" : "none";
    if (el("allocAllNewRaceWrap")) el("allocAllNewRaceWrap").style.display = (mode === "single_target" && raceVal === "__new__") ? "block" : "none";
    if (el("allocAllMergeSectionsWrap")) el("allocAllMergeSectionsWrap").style.display = conflict === "merge" ? "block" : "none";
  }

  function bindAllocateAllModal() {
    el("btnCloseAllocAllHeader")?.addEventListener("click", () => {
      if (el("allocateAllModal")) el("allocateAllModal").style.display = "none";
    });
    el("btnCancelAllocAll")?.addEventListener("click", () => {
      if (el("allocateAllModal")) el("allocateAllModal").style.display = "none";
    });
    document.querySelectorAll('input[name="allocAllMode"]').forEach((r) => {
      r.addEventListener("change", updateAllocateAllVisibility);
    });
    el("allocAllRaceSelect")?.addEventListener("change", updateAllocateAllVisibility);
    el("allocAllConflictSelect")?.addEventListener("change", updateAllocateAllVisibility);
    document.querySelectorAll(".alloc-merge-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        _applyMergePresetCheckboxes(".alloc-merge-chk", btn.dataset.preset || "all");
      });
    });

    el("btnConfirmAllocAll")?.addEventListener("click", async () => {
      const mode = document.querySelector('input[name="allocAllMode"]:checked')?.value || "preserve_origin";
      const conflictStrategy = el("allocAllConflictSelect")?.value || "merge";
      let targetRace = el("allocAllRaceSelect")?.value || "saiyan";
      let newRaceName = "";
      if (mode === "single_target" && targetRace === "__new__") {
        newRaceName = String(el("allocAllNewRaceInput")?.value || "").trim();
        if (!newRaceName) {
          showToast(tr("Enter the new Race ID / Name first!", "Digite o ID / Nome da nova Raça primeiro!"), true);
          el("allocAllNewRaceInput")?.focus();
          return;
        }
        targetRace = newRaceName;
      }
      const treeFile = String(el("allocAllTreeFilename")?.value || "").trim() || "customforms.json";

      try {
        const subsetIds = Array.isArray(state.stagingAllocSubsetIds) && state.stagingAllocSubsetIds.length > 0
          ? state.stagingAllocSubsetIds
          : null;
        const reqBody = {
          target_mode: mode,
          target_race: targetRace,
          new_race_name: newRaceName,
          tree_filename: treeFile,
          create_missing_races: Boolean(el("chkAllocCreateMissingRaces")?.checked ?? true),
          conflict_strategy: conflictStrategy,
          merge_sections: _collectMergeSections(".alloc-merge-chk"),
        };
        if (subsetIds) reqBody.staging_ids = subsetIds;
        const res = await withLoadingOverlay(
          tr("Allocating Staged Forms...", "Alocando Formas da Gaveta..."),
          tr("Merging transformations into catalog...", "Integrando transformações ao catálogo..."),
          () => apiPost("/api/staging/allocate-all", reqBody)
        );
        if (el("allocateAllModal")) el("allocateAllModal").style.display = "none";
        if (subsetIds) {
          subsetIds.forEach((sid) => {
            if (state.stagingOverrides) delete state.stagingOverrides[sid];
          });
        } else {
          state.stagingOverrides = {};
        }
        state.stagingAllocSubsetIds = null;
        applyServerState(res);
        const s = res.allocate_all_summary || {};
        showToast(
          tr(
            `Allocated: ${s.allocated || 0} new, ${s.merged || 0} merged, ${s.overwritten || 0} overwritten, ${s.renamed || 0} renamed, ${s.skipped || 0} skipped, ${s.races_created || 0} race(s) created!`,
            `Alocação concluída: ${s.allocated || 0} novas, ${s.merged || 0} mescladas, ${s.overwritten || 0} substituídas, ${s.renamed || 0} renomeadas, ${s.skipped || 0} ignoradas, ${s.races_created || 0} raça(s) criada(s)!`
          )
        );
      } catch (err) {
        showToast(tr(`Allocate All error: ${err.message}`, `Erro ao alocar tudo: ${err.message}`), true);
      }
    });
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
      showToast(tr(`Failed to open backups: ${err.message}`, `Erro ao abrir backups: ${err.message}`), true);
    }
  }

  async function reloadAddonsTable(force = false) {
    const tbody = el("addonsTableBody");
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:15px; color:var(--text-muted);">${tr("Scanning modpack & loaded forms...", "Escaneando modpack e formas carregadas...")}</td></tr>`;
    try {
      const res = await apiGet(`/api/addons?force=${force ? "1" : "0"}`);
      const addons = res.addons || [];
      if (Array.isArray(res?.disabled_addons)) {
        state.disabledAddons = new Set(res.disabled_addons);
      }
      if (Array.isArray(res?.active_addons)) {
        state.activeAddons = new Set(res.active_addons);
      }
      if (Array.isArray(res?.detected_addons)) {
        state.detectedAddons = new Set(res.detected_addons);
      }
      tbody.innerHTML = "";

      if (addons.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:15px; color:var(--text-muted);">${tr("No DMZ mods or addon forms detected yet. Connect a modpack or import a JSON.", "Nenhum mod DMZ ou forma de addon detectado ainda. Conecte um modpack ou importe um JSON.")}</td></tr>`;
        return;
      }

      addons.forEach((add) => {
        const row = document.createElement("tr");
        const isCore = Boolean(add.is_core) || normalizeStudioAddonId(add.mod_id || add.filename) === "dragonminez";
        const studioOn = isCore ? true : Boolean(add.studio_enabled ?? add.enabled);
        const diskOff = add.disk_enabled === false;
        const srcMode = String(add.source_mode || "modpack");
        let statusBadge;
        if (isCore) {
          statusBadge = `<span class="badge" style="background:rgba(56,189,248,0.22); color:#7DD3FC; border:1px solid rgba(56,189,248,0.45);">${tr("Core (Always On)", "Core (Sempre Ativo)")}</span>`;
        } else if (studioOn) {
          statusBadge = `<span class="badge" style="background:#10B981; color:#FFF;">${tr("Active in Studio", "Ativo no Studio")}</span>`;
        } else {
          statusBadge = `<span class="badge" style="background:#475569; color:#E2E8F0;">${tr("Hidden in Studio", "Oculto no Studio")}</span>`;
        }
        const diskNote = diskOff
          ? `<div class="text-xs text-muted" style="margin-top:2px;">${tr("(.disabled in modpack)", "(.disabled no modpack)")}</div>`
          : "";
        let srcBadge = "";
        if (srcMode === "json") {
          srcBadge = `<span class="badge" style="background:rgba(167,139,250,0.2); color:#C4B5FD; border:1px solid rgba(167,139,250,0.4); font-size:9.5px; margin-left:6px;">${tr("Detected in JSON", "Detectado no JSON")}</span>`;
        } else if (srcMode === "modpack+json") {
          srcBadge = `<span class="badge" style="background:rgba(16,185,129,0.16); color:#6EE7B7; border:1px solid rgba(16,185,129,0.35); font-size:9.5px; margin-left:6px;">Modpack + JSON</span>`;
        } else {
          srcBadge = `<span class="badge" style="background:rgba(56,189,248,0.14); color:#7DD3FC; border:1px solid rgba(56,189,248,0.3); font-size:9.5px; margin-left:6px;">Modpack</span>`;
        }
        const summaryNote = add.detected_summary
          ? `<div class="text-xs text-muted" style="margin-top:2px;">${escapeHtml(add.detected_summary)}</div>`
          : "";
        const sizeLabel = Number(add.size_mb || 0) > 0 ? `${add.size_mb} MB` : "—";

        row.innerHTML = `
          <td>${statusBadge}${diskNote}</td>
          <td><b>${escapeHtml(add.display_name)}</b>${srcBadge}${summaryNote}</td>
          <td>${escapeHtml(add.version || "—")}</td>
          <td>${escapeHtml(add.authors || "—")}</td>
          <td style="font-family:var(--font-mono); font-size:11px;">${escapeHtml(add.filename || "—")}</td>
          <td>${sizeLabel}</td>
        `;

        if (isCore) {
          row.style.cursor = "default";
          row.title = tr("Core DragonMineZ mod cannot be hidden.", "O mod principal DragonMineZ não pode ser ocultado.");
        } else {
          row.style.cursor = "pointer";
          row.title = tr(
            "Click to show or hide this addon inside Capsule Studio (does NOT modify your modpack files)",
            "Clique para mostrar ou ocultar este addon no Capsule Studio (NÃO modifica os arquivos do modpack)"
          );
          row.addEventListener("click", async () => {
            try {
              const toggleRes = await apiPost("/api/addons/toggle", {
                mod_id: add.mod_id_normalized || add.mod_id || "",
                filename: add.filename,
                enabled: !studioOn,
              });
              if (Array.isArray(toggleRes?.disabled_addons)) {
                state.disabledAddons = new Set(toggleRes.disabled_addons);
              }
              if (Array.isArray(toggleRes?.active_addons)) {
                state.activeAddons = new Set(toggleRes.active_addons);
              }
              if (Array.isArray(toggleRes?.detected_addons)) {
                state.detectedAddons = new Set(toggleRes.detected_addons);
              }
              cachedPassivesData = null;
              state.itemsCatalog = null;
              applyStudioAddonVisibility();
              updateTopbarStatusI18n();
              renderRaceDropdown();
              renderTreeAccordion();
              populateModModelSelect();

              // Refresh inspector or switch away if the active race/form is now hidden
              const curRaceObj = state.selectedRace && state.selectedRace !== "universal" && state.selectedRace !== "all"
                ? state.catalog?.racas?.[state.selectedRace]
                : null;
              const activeHidden = (curRaceObj && isRaceHiddenByDisabledAddons(state.selectedRace, curRaceObj))
                || (state.activeForm && isFormHiddenByDisabledAddons(state.activeForm));
              if (activeHidden) {
                state.selectedFormKey = null;
                state.activeForm = null;
                autoSelectFirstFormOfRace(el("raceSelectDropdown")?.value || "all");
              } else if (state.selectedRace && state.selectedTree && state.activeForm?.id) {
                selectForm(state.selectedRace, state.selectedTree, state.activeForm.id);
              } else {
                updateThreeColorsAndTexture();
              }

              await reloadAddonsTable(false);
              showToast(
                tr(
                  `'${add.display_name}' ${!studioOn ? "shown" : "hidden"} in Capsule Studio (modpack untouched).`,
                  `'${add.display_name}' ${!studioOn ? "reativado" : "ocultado"} no Capsule Studio (modpack intacto).`
                )
              );
            } catch (err) {
              showToast(tr(`Addon filter error: ${err.message}`, `Erro ao alternar addon: ${err.message}`), true);
            }
          });
        }

        tbody.appendChild(row);
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:15px; color:#F43F5E;">${tr("Error:", "Erro:")} ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  // ==================== PASSIVES STUDIO, MOB EFFECTS & RACIAL SKILLS ====================

  let cachedPassivesData = null;

  async function ensurePassivesData(forceReload = false) {
    if (cachedPassivesData && !forceReload) return cachedPassivesData;
    try {
      const data = await apiGet("/api/passives");
      cachedPassivesData = data;
      return data;
    } catch {
      return cachedPassivesData;
    }
  }

  const CORE_DMZ_RACIAL_SKILLS = [
    { id: "saiyan", label: "Saiyan — Zenkai Boost", desc_en: "Boosts stats after recovering from near-death combat (DragonMineZ Core).", desc_pt: "Aumenta status ao se recuperar de combate próximo da morte (DragonMineZ Core)." },
    { id: "human", label: "Human — Ki Mastery", desc_en: "Balanced Ki regeneration and faster martial mastery (DragonMineZ Core).", desc_pt: "Regeneração de Ki equilibrada e maestria marcial acelerada (DragonMineZ Core)." },
    { id: "namekian", label: "Namekian — Regeneration", desc_en: "Passive HP regeneration and Namekian vitality (DragonMineZ Core).", desc_pt: "Regeneração passiva de vida e vitalidade Namekuseijin (DragonMineZ Core)." },
    { id: "frostdemon", label: "Frost Demon — Cold Endurance", desc_en: "Space survival and suppressed-form energy reserve (DragonMineZ Core).", desc_pt: "Sobrevivência espacial e reserva energética (DragonMineZ Core)." },
    { id: "bioandroid", label: "Bio-Android — Bio Absorption", desc_en: "Absorb energy and adapt DNA traits from foes (DragonMineZ Core).", desc_pt: "Absorção de energia e adaptação genética (DragonMineZ Core)." },
    { id: "majin", label: "Majin — Elastic Regeneration", desc_en: "High HP pool, elastic resilience and absorption (DragonMineZ Core).", desc_pt: "Vida alta, elasticidade corporal e absorção (DragonMineZ Core)." },
    { id: "glind", label: "Glind — Kaioshin Spirit", desc_en: "Native Glind / Shinjin divine racial skill (DragonMineZ 2.2.1 Core).", desc_pt: "Passiva racial divina nativa de Glind / Shinjin (DragonMineZ 2.2.1 Core)." },
  ];

  function buildRacialSkillOptionsHtml(selectedVal = "") {
    const cat = cachedPassivesData?.catalog || {};
    const plusActive = isAddonActiveInStudio("dmz_passives_plus");
    const revampActive = isAddonActiveInStudio("dmzrevamp");

    const plusList = Array.isArray(cat.dmz_passives_plus) && cat.dmz_passives_plus.length > 0
      ? cat.dmz_passives_plus
      : [
          { id: "rage_mode", name: "Rage Mode" },
          { id: "self_destruction", name: "Self Destruction" },
          { id: "ki_master", name: "Ki Master" },
          { id: "long_reach", name: "Long Reach" },
          { id: "cold_blood", name: "Cold Blood" },
          { id: "parasitism", name: "Parasitism" },
          { id: "ki_absorption", name: "Ki Absorption" },
          { id: "tenacity", name: "Tenacity" },
        ];
    const rawRevamp = Array.isArray(cat.dmz_revamp_racials) && cat.dmz_revamp_racials.length > 0
      ? cat.dmz_revamp_racials
      : [
          { id: "saiyanrevamp", label: "Saiyan Revamp" },
          { id: "humanrevamp", label: "Human Revamp" },
          { id: "namekianrevamp", label: "Namekian Revamp" },
          { id: "frostdemonrevamp", label: "Frost Demon Revamp" },
          { id: "majinrevamp", label: "Majin Revamp" },
          { id: "bioandroidrevamp", label: "Bio-Android Revamp" },
        ];
    // glind is a native DragonMineZ 2.2.1 Core racial skill, NOT DMZRevamp
    const revampList = rawRevamp.filter((r) => String(r?.id || "").toLowerCase() !== "glind");

    const cur = String(selectedVal || "").trim();
    const visibleIds = new Set([""]);
    let html = `<option value="">${tr("— None / Default —", "— Nenhuma / Padrão —")}</option>`;

    html += `<optgroup label="${tr("DragonMineZ 2.2.1 (Core Racial Skills)", "DragonMineZ 2.2.1 (Passivas Raciais Core)")}">`;
    CORE_DMZ_RACIAL_SKILLS.forEach((c) => {
      visibleIds.add(c.id);
      html += `<option value="${escapeHtml(c.id)}"${cur === c.id ? " selected" : ""}>${escapeHtml(c.label)} (${escapeHtml(c.id)})</option>`;
    });
    html += `</optgroup>`;

    if (plusActive) {
      html += `<optgroup label="${tr("DMZPassives+ (8 Passives)", "DMZPassives+ (8 Passivas)")}">`;
      plusList.forEach((p) => {
        visibleIds.add(p.id);
        html += `<option value="${escapeHtml(p.id)}"${cur === p.id ? " selected" : ""}>${escapeHtml(p.name || p.id)} (${escapeHtml(p.id)})</option>`;
      });
      html += `</optgroup>`;
    }

    if (revampActive) {
      html += `<optgroup label="${tr("DMZRevamp (6 Racial Passives)", "DMZRevamp (6 Passivas Raciais)")}">`;
      revampList.forEach((r) => {
        visibleIds.add(r.id);
        html += `<option value="${escapeHtml(r.id)}"${cur === r.id ? " selected" : ""}>${escapeHtml(r.label || r.id)} (${escapeHtml(r.id)})</option>`;
      });
      html += `</optgroup>`;
    }

    if (cur && !visibleIds.has(cur)) {
      html += `<optgroup label="${tr("Current / Custom Value", "Valor Atual / Custom")}"><option value="${escapeHtml(cur)}" selected>${escapeHtml(cur)}</option></optgroup>`;
    }
    return html;
  }

  function describeRacialSkill(skillId) {
    const clean = String(skillId || "").trim();
    if (!clean) return tr("No explicit racial passive defined in character.json.", "Nenhuma passiva racial explícita definida no character.json.");
    const hitCore = CORE_DMZ_RACIAL_SKILLS.find((c) => c.id === clean.toLowerCase());
    if (hitCore) return state.language === "pt" ? hitCore.desc_pt : hitCore.desc_en;
    const cat = cachedPassivesData?.catalog || {};
    const hitPlus = (cat.dmz_passives_plus || []).find((p) => p.id === clean);
    if (hitPlus) return `DMZPassives+: ${state.language === "pt" ? (hitPlus.desc || hitPlus.desc_en || hitPlus.name) : (hitPlus.desc_en || hitPlus.desc || hitPlus.name)}`;
    const hitRev = (cat.dmz_revamp_racials || []).find((r) => r.id === clean && String(r.id).toLowerCase() !== "glind");
    if (hitRev) return `DMZRevamp: ${hitRev.label}`;
    return `${tr("Custom skill configured in modpack", "Skill custom configurada no modpack")}: ${clean}`;
  }

  function populateInspectorRacialSkill(raceKey) {
    const sel = el("inspRaceRacialSkill");
    const descEl = el("inspRaceRacialSkillDesc");
    const btn = el("btnSaveRaceRacialSkill");
    if (!sel) return;
    if (!raceKey || raceKey === "universal" || raceKey === "all") {
      sel.innerHTML = `<option value="">${tr("(Universal Form — no single racial passive)", "(Forma Universal — sem passiva racial única)")}</option>`;
      sel.disabled = true;
      if (btn) btn.disabled = true;
      if (descEl) descEl.textContent = tr("Universal forms apply effects via mobEffects or [linepassives].", "Formas universais aplicam efeitos via mobEffects ou [linepassives].");
      return;
    }
    sel.disabled = false;
    if (btn) btn.disabled = false;
    const raceObj = state.catalog?.racas?.[raceKey];
    const currentSkill = raceObj?.defaults?.racial_skill
      ?? cachedPassivesData?.race_skills?.[raceKey]
      ?? "";
    sel.innerHTML = buildRacialSkillOptionsHtml(currentSkill);
    sel.value = currentSkill;
    if (descEl) descEl.textContent = describeRacialSkill(currentSkill);
  }

  function renderMobEffectsList(effects = []) {
    const container = el("mobEffectsList");
    const badge = el("mobEffectsCountBadge");
    if (!container) return;
    const list = Array.isArray(effects) ? effects : [];
    if (badge) {
      badge.textContent = state.language === "pt"
        ? `${list.length} efeito${list.length === 1 ? "" : "s"}`
        : `${list.length} effect${list.length === 1 ? "" : "s"}`;
    }
    container.innerHTML = "";

    if (list.length === 0) {
      container.innerHTML = `<div class="text-xs text-muted" style="padding:6px 8px; background:#070A10; border:1px dashed #1E293B; border-radius:6px;">${tr("No passive effects (<code>mobEffects</code>) active on this transformation.", "Nenhum efeito passivo (<code>mobEffects</code>) ativo nesta transformação.")}</div>`;
      return;
    }

    list.forEach((eff, idx) => {
      const row = document.createElement("div");
      row.className = "mob-effect-row";
      const amp = parseInt(eff.amplifier ?? 0, 10) || 0;
      const dur = parseInt(eff.durationTicks ?? 200, 10) || 200;
      const durSec = (dur / 20).toFixed(1);
      row.innerHTML = `
        <div class="mob-effect-row-info">
          <span class="mob-effect-id">${escapeHtml(eff.effectId || "minecraft:speed")}</span>
          <span class="mob-effect-meta">${tr("Level", "Nível")} ${amp + 1} (amp=${amp}) · ${dur} ticks (${durSec}s) · ${eff.showIcon !== false ? tr("Icon ON", "Ícone ON") : tr("Icon OFF", "Ícone OFF")}</span>
        </div>
        <button type="button" class="btn btn-xs btn-danger" title="${tr("Remove effect", "Remover efeito")}">${tr("Remove", "Remover")}</button>
      `;
      row.querySelector("button").addEventListener("click", () => {
        if (!state.activeForm) return;
        const nextList = list.filter((_, i) => i !== idx);
        state.activeForm.efeitos_passivos = nextList;
        if (state.dirtyFields) state.dirtyFields.add("efeitos_passivos");
        renderMobEffectsList(nextList);
        state.dirty = true;
        if (el("statusDirtyPill")) el("statusDirtyPill").style.display = "inline-block";
        persistFormUpdateToServer();
      });
      container.appendChild(row);
    });
  }

  function renderItemCostsSummary(custos = {}) {
    const box = el("itemCostsSummaryBox");
    const listBox = el("itemCostsEditorList");
    const trig = Array.isArray(custos.ativacao) ? custos.ativacao : [];
    const dur = Array.isArray(custos.duracao) ? custos.duracao : [];

    if (box) {
      if (trig.length === 0 && dur.length === 0) {
        box.textContent = tr(
          "No item costs (triggerItemCosts / durationItemCosts) configured on this form.",
          "Nenhum custo de item (triggerItemCosts / durationItemCosts) configurado nesta forma."
        );
      } else {
        const parts = [];
        if (trig.length > 0) {
          parts.push(`${tr("Trigger", "Ativação")}: ${trig.map((i) => `${i.count || 1}x ${i.itemId || i.itemTag || "?"}${i.consume ? tr(" (consumed)", " (consome)") : ""}`).join(", ")}`);
        }
        if (dur.length > 0) {
          parts.push(`${tr("Upkeep", "Manutenção")}: ${dur.map((i) => `${i.itemId || i.itemTag || "?"} (${i.durationSeconds || 0}s)`).join(", ")}`);
        }
        box.textContent = parts.join(" · ");
      }
    }

    if (!listBox) return;
    listBox.innerHTML = "";
    const addRow = (kind, item, idx) => {
      const row = document.createElement("div");
      row.className = "item-cost-row";
      const label = kind === "ativacao"
        ? `[${tr("Trigger", "Ativação")}] ${item.count || 1}x ${item.itemId || item.itemTag || "?"}${item.consume ? ` (${tr("consume", "consome")})` : ""}`
        : `[${tr("Upkeep", "Manutenção")}] ${item.itemId || item.itemTag || "?"} (${item.durationSeconds || 0}s)`;
      row.innerHTML = `<span>${escapeHtml(label)}</span><button type="button" class="btn btn-xs btn-danger">x</button>`;
      row.querySelector("button").addEventListener("click", () => {
        if (!state.activeForm) return;
        const nextCustos = {
          ativacao: kind === "ativacao" ? trig.filter((_, i) => i !== idx) : [...trig],
          duracao: kind === "duracao" ? dur.filter((_, i) => i !== idx) : [...dur],
        };
        state.activeForm.custos_itens = nextCustos;
        if (state.dirtyFields) state.dirtyFields.add("custos_itens");
        renderItemCostsSummary(nextCustos);
        state.dirty = true;
        if (el("statusDirtyPill")) el("statusDirtyPill").style.display = "inline-block";
        persistFormUpdateToServer();
      });
      listBox.appendChild(row);
    };
    trig.forEach((it, idx) => addRow("ativacao", it, idx));
    dur.forEach((it, idx) => addRow("duracao", it, idx));
  }

  function renderPassivesStudioModal(data) {
    const cat = data?.catalog || {};
    const raceSkills = data?.race_skills || {};
    const ppValues = data?.passives_plus_values || {};
    const lpValues = data?.line_passives_values || {};
    const files = data?.files_detected || {};

    // Tab 1: Races racialSkill grid
    const racesGrid = el("passivesRacesGrid");
    if (racesGrid) {
      racesGrid.innerHTML = "";
      const allRaceIds = Array.from(
        new Set([...Object.keys(state.catalog?.racas || {}), ...Object.keys(raceSkills)])
      ).sort();

      allRaceIds.forEach((rId) => {
        const rObj = state.catalog?.racas?.[rId];
        if (isRaceHiddenByDisabledAddons(rId, rObj)) return;
        const rLabel = getRaceDisplayName(rObj, rId);
        const curSkill = rObj?.defaults?.racial_skill ?? raceSkills[rId] ?? "";
        const card = document.createElement("div");
        card.className = "passive-race-card";
        card.innerHTML = `
          <div class="passive-race-card-head">
            <span>${escapeHtml(rLabel)}</span>
            <code class="text-xs text-muted">${escapeHtml(rId)}</code>
          </div>
          <select class="select-field select-sm passive-race-select" data-race-id="${escapeHtml(rId)}">
            ${buildRacialSkillOptionsHtml(curSkill)}
          </select>
          <span class="text-xs text-muted passive-race-desc">${escapeHtml(describeRacialSkill(curSkill))}</span>
        `;
        const selEl = card.querySelector("select");
        const descSpan = card.querySelector(".passive-race-desc");
        selEl.value = curSkill;
        selEl.addEventListener("change", () => {
          descSpan.textContent = describeRacialSkill(selEl.value);
        });
        racesGrid.appendChild(card);
      });
    }

    // Tab 2: DMZPassives+ TOML sections
    const ppBox = el("passivesPlusSections");
    if (ppBox) {
      ppBox.innerHTML = "";
      const sections = Object.entries(ppValues);
      if (sections.length === 0) {
        ppBox.innerHTML = `<div class="text-xs text-muted" style="grid-column:1/-1; padding:12px;">${tr(
          "File <code>config/DMZPassives+/dmzpassivesplus-common.toml</code> was not detected in the current modpack folder.",
          "Arquivo <code>config/DMZPassives+/dmzpassivesplus-common.toml</code> não detectado na pasta do modpack atual."
        )}</div>`;
      } else {
        sections.forEach(([secName, kvObj]) => {
          const secMeta = (cat.dmz_passives_plus || []).find((p) => p.config_section === secName);
          const secCard = document.createElement("div");
          secCard.className = "passive-toml-section";
          secCard.innerHTML = `
            <h4>${escapeHtml(secMeta ? `${secMeta.name} [${secName}]` : `[${secName}]`)}</h4>
            ${secMeta ? `<div class="text-xs text-muted" style="margin-bottom:4px;">${escapeHtml(secMeta.desc || "")}</div>` : ""}
          `;
          Object.entries(kvObj || {}).forEach(([k, v]) => {
            const row = document.createElement("label");
            row.className = "passive-kv-row";
            const isBool = typeof v === "boolean";
            const isNum = typeof v === "number";
            const inpHtml = isBool
              ? `<input type="checkbox" class="pp-toml-input" data-sec="${escapeHtml(secName)}" data-key="${escapeHtml(k)}" data-type="bool"${v ? " checked" : ""} />`
              : isNum
                ? `<input type="number" step="any" class="input-field pp-toml-input" data-sec="${escapeHtml(secName)}" data-key="${escapeHtml(k)}" data-type="${Number.isInteger(v) ? "int" : "float"}" value="${escapeHtml(String(v))}" />`
                : `<input type="text" class="input-field pp-toml-input" data-sec="${escapeHtml(secName)}" data-key="${escapeHtml(k)}" data-type="str" value="${escapeHtml(Array.isArray(v) ? JSON.stringify(v) : String(v))}" />`;
            row.innerHTML = `<span>${escapeHtml(k)}</span>${inpHtml}`;
            secCard.appendChild(row);
          });
          ppBox.appendChild(secCard);
        });
      }
    }

    // Tab 3: DMZUltra [linepassives] + DMZRevamp class passive reference
    const lpGrid = el("ultraLinePassivesGrid");
    const lpStatus = el("ultraLinePassivesStatus");
    if (lpGrid) {
      lpGrid.innerHTML = "";
      const lpDescMap = {};
      (cat.dmz_ultra_line_passives || []).forEach((item) => {
        lpDescMap[item.id] = item.description || "";
      });
      const lpKeys = Object.keys(lpValues);
      if (lpStatus) {
        lpStatus.textContent = lpKeys.length > 0
          ? `${lpKeys.length} ${tr("keys", "chaves")}`
          : tr("TOML not detected", "TOML não detectado");
      }
      if (lpKeys.length === 0) {
        lpGrid.innerHTML = `<div class="text-xs text-muted" style="grid-column:1/-1;">${tr(
          "File <code>config/dmzultra-common.toml</code> was not detected in the current modpack folder.",
          "Arquivo <code>config/dmzultra-common.toml</code> não detectado na pasta do modpack atual."
        )}</div>`;
      } else {
        lpKeys.forEach((k) => {
          const val = lpValues[k];
          const label = document.createElement("label");
          label.className = "toggle-row";
          label.title = lpDescMap[k] || k;
          label.innerHTML = `
            <span style="display:flex; flex-direction:column; gap:1px;">
              <strong style="color:#E2E8F0; font-size:11.5px;">${escapeHtml(k)}</strong>
              ${lpDescMap[k] ? `<span style="font-size:10px; color:#94A3B8;">${escapeHtml(lpDescMap[k])}</span>` : ""}
            </span>
            <input type="checkbox" class="lp-toml-input" data-key="${escapeHtml(k)}"${val ? " checked" : ""} />
          `;
          lpGrid.appendChild(label);
        });
      }
    }

    const revRef = el("revampClassPassivesRef");
    if (revRef) {
      revRef.innerHTML = "";
      const typesObj = cat.dmz_revamp_class_passive_types || {};
      Object.entries(typesObj).forEach(([tNum, tInfo]) => {
        const items = tInfo.effects || tInfo.triggers || tInfo.resources || tInfo.specials || [];
        const div = document.createElement("div");
        div.style.cssText = "background:#080D17; border:1px solid #1E293B; border-radius:6px; padding:8px;";
        div.innerHTML = `
          <div style="font-weight:700; color:#A78BFA; margin-bottom:4px;">Tipo ${escapeHtml(tNum)} — ${escapeHtml(tInfo.name || "")}</div>
          <div style="color:#94A3B8; line-height:1.45;">${escapeHtml(items.join(" · "))}</div>
        `;
        revRef.appendChild(div);
      });
    }

    const pathsInfo = el("passivesFilePathsInfo");
    if (pathsInfo) {
      const detected = Object.keys(files).length;
      pathsInfo.textContent = detected > 0
        ? `Arquivos TOML conectados: ${Object.keys(files).join(", ")}`
        : "Conecte a pasta config/dragonminez para editar arquivos TOML de passivas.";
    }
  }

  function bindPassivesStudio() {
    const dialog = el("passivesModal");
    if (!dialog) return;

    // Progressive enhancement fallback for closedby="any" (modern-web-guidance)
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = isOutside(e);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && isOutside(e)) dialog.close();
      });
    }

    const openPassivesModal = async () => {
      const data = await ensurePassivesData(true);
      renderPassivesStudioModal(data || {});
      applyStudioAddonVisibility();
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    };

    const closePassivesModal = () => {
      if (typeof dialog.close === "function") {
        if (dialog.open) dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    };

    el("btnOpenPassives")?.addEventListener("click", openPassivesModal);
    el("btnOpenPassivesFromTab")?.addEventListener("click", openPassivesModal);
    el("btnHeaderClosePassives")?.addEventListener("click", closePassivesModal);
    el("btnClosePassives")?.addEventListener("click", closePassivesModal);

    // Sub-tabs inside Passives dialog
    dialog.querySelectorAll(".passives-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        dialog.querySelectorAll(".passives-tab-btn").forEach((b) => {
          b.classList.remove("active", "btn-cyan");
        });
        dialog.querySelectorAll(".passives-tab-panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active", "btn-cyan");
        const tab = btn.dataset.ptab;
        if (tab === "races") el("passivesTabRaces")?.classList.add("active");
        if (tab === "passivesplus") el("passivesTabPlus")?.classList.add("active");
        if (tab === "linepassives") el("passivesTabUltra")?.classList.add("active");
      });
    });

    // Save all passives from modal
    el("btnSavePassives")?.addEventListener("click", async () => {
      try {
        const raceSkillsPayload = {};
        dialog.querySelectorAll(".passive-race-select").forEach((sel) => {
          const rId = sel.dataset.raceId;
          if (rId) raceSkillsPayload[rId] = sel.value || "";
        });

        const ppPayload = {};
        dialog.querySelectorAll(".pp-toml-input").forEach((inp) => {
          const sec = inp.dataset.sec;
          const key = inp.dataset.key;
          const typ = inp.dataset.type;
          if (!sec || !key) return;
          if (!ppPayload[sec]) ppPayload[sec] = {};
          if (typ === "bool") ppPayload[sec][key] = Boolean(inp.checked);
          else if (typ === "int") ppPayload[sec][key] = parseInt(inp.value || "0", 10);
          else if (typ === "float") ppPayload[sec][key] = parseFloat(inp.value || "0");
          else ppPayload[sec][key] = inp.value;
        });

        const lpPayload = {};
        dialog.querySelectorAll(".lp-toml-input").forEach((inp) => {
          const key = inp.dataset.key;
          if (key) lpPayload[key] = Boolean(inp.checked);
        });

        const res = await apiPost("/api/passives/save", {
          race_skills: raceSkillsPayload,
          passives_plus_values: ppPayload,
          line_passives_values: lpPayload,
        });
        cachedPassivesData = null;
        if (res.state) applyServerState(res.state);
        await ensurePassivesData(true);
        populateInspectorRacialSkill(state.selectedRace);
        showToast(`Passivas salvas! (${res.updated_count || 0} arquivo(s) atualizado(s))`);
        closePassivesModal();
      } catch (err) {
        showToast(tr(`Failed to save passives: ${err.message}`, `Erro ao salvar passivas: ${err.message}`), true);
      }
    });

    // Quick Inspector Tab 3: Apply current race's racialSkill
    el("inspRaceRacialSkill")?.addEventListener("change", (e) => {
      if (el("inspRaceRacialSkillDesc")) {
        el("inspRaceRacialSkillDesc").textContent = describeRacialSkill(e.target.value);
      }
    });

    el("btnSaveRaceRacialSkill")?.addEventListener("click", async () => {
      const rId = state.selectedRace;
      if (!rId || rId === "universal" || rId === "all") return;
      const skillVal = el("inspRaceRacialSkill")?.value || "";
      try {
        const res = await apiPost("/api/race/racial-skill", {
          race_id: rId,
          racial_skill: skillVal,
        });
        applyServerState(res);
        showToast(tr(
          `Racial passive for '${rId}' set to '${skillVal || "none"}' (remember to Apply to Modpack).`,
          `Passiva racial de '${rId}' definida para '${skillVal || "nenhuma"}' (lembre de Aplicar no Modpack).`
        ));
      } catch (err) {
        showToast(tr(`Failed to set racial passive: ${err.message}`, `Erro ao definir passiva racial: ${err.message}`), true);
      }
    });

    // Quick Inspector Tab 3: Add MobEffect to active form
    el("btnAddMobEffect")?.addEventListener("click", () => {
      if (!state.activeForm) return;
      const customId = String(el("newMobEffectCustomId")?.value || "").trim();
      const presetId = String(el("newMobEffectPreset")?.value || "minecraft:speed").trim();
      const effectId = customId || presetId;
      if (!effectId) return;
      const amp = Math.max(0, parseInt(el("newMobEffectAmp")?.value || "0", 10) || 0);
      const dur = Math.max(20, parseInt(el("newMobEffectDuration")?.value || "200", 10) || 200);

      const curList = Array.isArray(state.activeForm.efeitos_passivos) ? [...state.activeForm.efeitos_passivos] : [];
      curList.push({
        effectId: effectId,
        amplifier: amp,
        durationTicks: dur,
        ambient: true,
        visible: false,
        showIcon: true,
      });
      state.activeForm.efeitos_passivos = curList;
      if (state.dirtyFields) state.dirtyFields.add("efeitos_passivos");
      if (el("newMobEffectCustomId")) el("newMobEffectCustomId").value = "";
      renderMobEffectsList(curList);
      state.dirty = true;
      if (el("statusDirtyPill")) el("statusDirtyPill").style.display = "inline-block";
      persistFormUpdateToServer();
      showToast(`Efeito '${effectId}' adicionado à forma!`);
    });
  }

  // ==================== INITIALIZATION & STATE LOAD ====================

  function applyServerState(data) {
    if (!data) return;
    if (data.app_version) state.appVersion = data.app_version;
    state.catalog = data.catalog || state.catalog;
    if (data.source) state.source = data.source;
    state.dirty = Boolean(data.dirty);
    state.modifiedFormKeys = new Set(Array.isArray(data.modified_form_keys) ? data.modified_form_keys : []);
    state.canUndo = Boolean(data.can_undo);
    state.canRedo = Boolean(data.can_redo);
    if (data.staging_dock !== undefined) state.stagingDock = data.staging_dock || [];
    if (data.dmz_config_dir !== undefined) state.dmzConfigDir = data.dmz_config_dir || "";
    if (data.desktop_json !== undefined) state.desktopJson = data.desktop_json || "";
    if (data.desktop_json_format) state.desktopJsonFormat = data.desktop_json_format;
    const prevActiveSig = Array.from(state.activeAddons || []).sort().join(",");
    if (Array.isArray(data.disabled_addons)) {
      state.disabledAddons = new Set(data.disabled_addons);
    }
    if (Array.isArray(data.active_addons)) {
      state.activeAddons = new Set(data.active_addons);
    }
    if (Array.isArray(data.detected_addons)) {
      state.detectedAddons = new Set(data.detected_addons);
    }
    state.ultraZeroHpDrain = Boolean(data.ultra_zero_hp_drain);
    state.revampFormMitigation = data.revamp_form_mitigation && typeof data.revamp_form_mitigation === "object"
      ? data.revamp_form_mitigation
      : null;
    if (data.balance_passive_factors && typeof data.balance_passive_factors === "object") {
      state.balancePassiveFactors = data.balance_passive_factors;
    }
    if (Array.isArray(data.balance_human_android_trees)) {
      state.balanceHumanAndroidTrees = new Set(data.balance_human_android_trees.map((x) => String(x || "").toLowerCase()));
    }
    if (data.balance_tier_benchmarks && typeof data.balance_tier_benchmarks === "object") {
      state.balanceTierBenchmarks = data.balance_tier_benchmarks;
    }
    state._tierScaleCache = null;
    const nextActiveSig = Array.from(state.activeAddons || []).sort().join(",");
    if (prevActiveSig !== nextActiveSig) {
      state.itemsCatalog = null;
      cachedPassivesData = null;
    }
    applyStudioAddonVisibility();

    // Update Topbar
    el("statusDirtyPill").style.display = state.dirty ? "inline-block" : "none";
    el("btnUndo").disabled = !state.canUndo;
    el("btnRedo").disabled = !state.canRedo;

    updateTopbarStatusI18n();
    const pathEl = el("statusPathInfo");
    if (pathEl) {
      const parts = [];
      if (state.dmzConfigDir) parts.push(state.dmzConfigDir.split(/[\\/]/).slice(-3).join("/"));
      if (state.desktopJson) parts.push(`JSON: ${state.desktopJson.split(/[\\/]/).pop()}`);
      pathEl.textContent = parts.join(" · ");
      pathEl.title = [state.dmzConfigDir, state.desktopJson].filter(Boolean).join("\n");
    }

    // Render Components
    renderRaceDropdown();
    renderSimClassDropdown();
    renderTreeAccordion();
    renderStagingDock();

    // Auto-select first visible form if none selected (or if current race/form became missing/hidden)
    const _selectedStillExists = (() => {
      if (!state.selectedFormKey || !state.catalog) return false;
      const parts = String(state.selectedFormKey).split("::");
      if (parts.length !== 3) return false;
      const [rKey, tKey, fId] = parts;
      const treeObj = rKey === "universal"
        ? state.catalog.formas_universais_e_stack?.[tKey]
        : state.catalog.racas?.[rKey]?.arvores_de_transformacao?.[tKey];
      return Boolean(treeObj && Array.isArray(treeObj.formas) && treeObj.formas.some((f) => f && f.id === fId));
    })();
    const activeRaceObj = state.selectedRace && state.selectedRace !== "universal" && state.selectedRace !== "all"
      ? state.catalog?.racas?.[state.selectedRace]
      : null;
    const currentIsHidden = (activeRaceObj && isRaceHiddenByDisabledAddons(state.selectedRace, activeRaceObj))
      || (state.activeForm && isFormHiddenByDisabledAddons(state.activeForm));

    if ((!state.selectedFormKey || !_selectedStillExists || currentIsHidden) && state.catalog) {
      state.selectedFormKey = null;
      state.selectedTree = null;
      state.activeForm = null;
      const visibleRaces = Object.values(state.catalog.racas || {})
        .filter((r) => !isRaceHiddenByDisabledAddons(r.id_raca, r));
      const preferredRace = visibleRaces.find((r) => r.id_raca === "saiyan") || visibleRaces[0];
      if (preferredRace) {
        let picked = false;
        for (const [tKey, tObj] of Object.entries(preferredRace.arvores_de_transformacao || {})) {
          const visForms = (tObj?.formas || []).filter((f) => !isFormHiddenByDisabledAddons(f));
          if (visForms.length > 0) {
            selectForm(preferredRace.id_raca, tKey, visForms[0].id);
            picked = true;
            break;
          }
        }
        if (!picked) {
          autoSelectFirstFormOfRace("all");
        }
      } else {
        autoSelectFirstFormOfRace("universal");
      }

      if (!state.selectedFormKey) {
        state.selectedRace = "all";
        if (el("inspectorContent")) el("inspectorContent").style.display = "none";
        if (el("inspectorEmpty")) el("inspectorEmpty").style.display = "flex";
        renderRaceDropdown();
        renderTreeAccordion();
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
              extraGroup.label = tr("Extracted Presets (DMZ)", "Presets Extraídos (DMZ)");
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
    sel.innerHTML = `<option value="">${tr("(Auto by Race / Real .geo.json Model)", "(Automático da Raça / Modelo .geo.json Real)")}</option>`;

    // Include only bundled .geo.json bodies/entities whose source addon is active in Studio
    try {
      if (window.DMZ3DEngine) {
        const manifest = await window.DMZ3DEngine.loadBundledManifest();
        if (manifest && Array.isArray(manifest.bodies) && manifest.bodies.length > 0) {
          const activeBodies = manifest.bodies
            .filter((b) => {
              const bSrc = String(b.source || b.source_jar || "dragonminez");
              return isAddonActiveInStudio(bSrc);
            })
            .sort((a, b) =>
              String(a.label || a.name || a.id || "").localeCompare(
                String(b.label || b.name || b.id || "")
              )
            );
          if (activeBodies.length > 0) {
            const bg = document.createElement("optgroup");
            bg.label = tr("Extracted Bodies & Races (.geo.json)", "Corpos & Raças Extraídos (.geo.json)");
            activeBodies.forEach((b) => {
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
      }
    } catch {
      // ignore manifest error
    }

    const models = (state.modAssets?.models || []).filter(
      (m) => (m.category || "other") !== "hair" && isAddonActiveInStudio((m.jar || "").split("-")[0] || "dragonminez")
    );
    if (models.length === 0) {
      if (curVal && Array.from(sel.options).some((o) => o.value === curVal)) {
        sel.value = curVal;
      }
      return;
    }

    const cats = {
      body: tr("Bodies & Races (Mods)", "Corpos & Raças (Mods)"),
      horn: tr("Horns & Accessories", "Chifres & Acessórios"),
      tail: tr("Tails (Mods)", "Caudas (Mods)"),
      other: tr("Other Models", "Outros Modelos"),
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

  // ==================== v2.4.1 — TP PREVIEW, MODEL PICKER, CLONE, NEW RACE, STACK MODAL, VISUAL DROP & UPDATE CHECKER ====================

  function updateTpPreviewBadge(rawVal) {
    const badge = el("inspTpPreview");
    if (!badge) return;
    const num = parseInt(String(rawVal ?? "0"), 10);
    if (!Number.isFinite(num) || num === 0) {
      badge.textContent = tr("Free (0 TP)", "Grátis (0 TP)");
    } else if (num < 0) {
      badge.textContent = tr("Unbuyable (-1)", "Não comprável (-1)");
    } else {
      badge.textContent = `${num.toLocaleString("en-US")} TP`;
    }
  }

  function deriveCleanDmzCustomModelKey(rawIdOrPath) {
    let s = String(rawIdOrPath || "").trim();
    if (!s) return "";
    s = s.split("/").pop().replace(/\.geo\.json$/i, "");
    s = s.replace(/_(male|female)$/i, "");
    return s.toLowerCase();
  }

  const NATIVE_DMZ_MODELS = [
    { key: "human", label: "Human (Base)", cat: "saiyan_human", native: true },
    { key: "saiyan", label: "Saiyan (Base)", cat: "saiyan_human", native: true },
    { key: "buffed", label: "Buffed (Muscular)", cat: "saiyan_human", native: true },
    { key: "buffedg3", label: "Buffed Grade 3", cat: "saiyan_human", native: true },
    { key: "ssj4gt", label: "SSJ4 (GT)", cat: "saiyan_human", native: true },
    { key: "ssj4d", label: "SSJ4 (Daima)", cat: "saiyan_human", native: true },
    { key: "oozaru", label: "Oozaru (Great Ape)", cat: "saiyan_human", native: true },
    { key: "4arms", label: "Four Arms (Shiyoken)", cat: "saiyan_human", native: true },
    { key: "frostdemon", label: "Frost Demon (1st Form)", cat: "frostdemon", native: true },
    { key: "frostdemon_second", label: "Frost Demon (2nd Form)", cat: "frostdemon", native: true },
    { key: "frostdemon_third", label: "Frost Demon (3rd Form)", cat: "frostdemon", native: true },
    { key: "frostdemon_final", label: "Frost Demon (Final Form)", cat: "frostdemon", native: true },
    { key: "frostdemon_fp", label: "Frost Demon (Full Power)", cat: "frostdemon", native: true },
    { key: "frostdemon_fifth", label: "Frost Demon (5th / Cooler)", cat: "frostdemon", native: true },
    { key: "frostdemon_mecha", label: "Mecha Frost Demon", cat: "frostdemon", native: true },
    { key: "frostdemon_metalcore", label: "Metal Core Frost Demon", cat: "frostdemon", native: true },
    { key: "bioandroid", label: "Bio-Android (Imperfect)", cat: "bioandroid", native: true },
    { key: "bioandroid_base", label: "Bio-Android (Base)", cat: "bioandroid", native: true },
    { key: "bioandroid_semi", label: "Bio-Android (Semi-Perfect)", cat: "bioandroid", native: true },
    { key: "bioandroid_perfect", label: "Bio-Android (Perfect)", cat: "bioandroid", native: true },
    { key: "bioandroid_ultra", label: "Bio-Android (Ultra)", cat: "bioandroid", native: true },
    { key: "bioandroid_xeno", label: "Bio-Android (Xeno)", cat: "bioandroid", native: true },
    { key: "bioandroid_xenofp", label: "Bio-Android (Xeno FP)", cat: "bioandroid", native: true },
    { key: "namekian", label: "Namekian (Base)", cat: "namekian", native: true },
    { key: "namekian_orange", label: "Orange Namekian", cat: "namekian", native: true },
    { key: "namekian_buffed", label: "Namekian (Buffed)", cat: "namekian", native: true },
    { key: "majin", label: "Majin (Base)", cat: "majin", native: true },
    { key: "majin_super", label: "Super Majin", cat: "majin", native: true },
    { key: "majin_ultra", label: "Ultra Majin", cat: "majin", native: true },
    { key: "majin_evil", label: "Evil Majin", cat: "majin", native: true },
    { key: "majin_kid", label: "Kid Majin", cat: "majin", native: true },
    { key: "janemba_imperfect", label: "Janemba (Imperfect)", cat: "majin", native: true },
    { key: "janemba_fat", label: "Janemba (Fat)", cat: "majin", native: true },
    { key: "janemba_super", label: "Super Janemba", cat: "majin", native: true },
    { key: "glindtrueform", label: "Glind (True Form)", cat: "glind", native: true },
    { key: "glinddark", label: "Dark Glind / Demon King", cat: "glind", native: true },
    { key: "trascended", label: "Transcended Glind", cat: "glind", native: true },
  ];

  const MODEL_CATEGORIES = [
    { id: "recommended", labelEn: "Recommended for Race", labelPt: "Recomendados p/ Raça" },
    { id: "all", labelEn: "All Models", labelPt: "Todos" },
    { id: "saiyan_human", labelEn: "Saiyan / Human", labelPt: "Saiyan / Humano" },
    { id: "frostdemon", labelEn: "Frost Demon", labelPt: "Frost Demon" },
    { id: "bioandroid", labelEn: "Bio-Android", labelPt: "Bio-Android" },
    { id: "namekian", labelEn: "Namekian", labelPt: "Namekian" },
    { id: "majin", labelEn: "Majin & Janemba", labelPt: "Majin & Janemba" },
    { id: "glind", labelEn: "Glind / Shinjin", labelPt: "Glind / Shinjin" },
    { id: "angel", labelEn: "Angel", labelPt: "Angel", addon: "dmzultra" },
    { id: "demon", labelEn: "Demon / Makaijin", labelPt: "Demon / Makaijin", addon: "dmzultra" },
    { id: "sphinxian", labelEn: "Sphinxian / Sekhari", labelPt: "Sphinxian / Sekhari", addon: "dmzultra" },
    { id: "ultra_races", labelEn: "DMZ Ultra Races", labelPt: "Raças DMZ Ultra", addon: "dmzultra" },
    { id: "bleach", labelEn: "Bleach / Crossover", labelPt: "Bleach / Crossover", addon: "dmzultra" },
    { id: "jjk", labelEn: "Jujutsu Kaisen (JJK)", labelPt: "Jujutsu Kaisen (JJK)", addon: "dmzultra" },
    { id: "other", labelEn: "Other / Special", labelPt: "Outros / Especiais" },
  ];

  function inferModelCategory(key) {
    const k = String(key || "").toLowerCase();
    if (/^(saiyan|human|hbuffed|buffed|h4arms|4arms|ssj4|oozaru)/.test(k)) return "saiyan_human";
    if (k.startsWith("frostdemon")) return "frostdemon";
    if (k.startsWith("bioandroid")) return "bioandroid";
    if (k.startsWith("namekian")) return "namekian";
    if (k.startsWith("majin") || k.startsWith("janemba")) return "majin";
    if (/^(glind|shinjin|trascended)/.test(k)) return "glind";
    if (k.startsWith("angel")) return "angel";
    if (/^(demon|makaijin|demigra)/.test(k)) return "demon";
    if (/^(sphinxian|sekhari)/.test(k)) return "sphinxian";
    if (/^(taimujin|tuffle|cerealian|heeter|yardrat|seiunjin|shadowdragon)/.test(k)) return "ultra_races";
    if (/^(bleach|soulreaper|fullbringer|hollow|quincy)/.test(k)) return "bleach";
    if (/^(jjk|saga_jjk|sukuna)/.test(k)) return "jjk";
    return "other";
  }

  function mapRaceToModelCategory(raceKey) {
    const r = String(raceKey || "").toLowerCase();
    if (!r || r === "all" || r === "universal") return "all";
    if (r.includes("saiyan") || r.includes("human") || r.includes("android") && !r.includes("bio")) return "saiyan_human";
    if (r.includes("frost") || r.includes("arcosian") || r.includes("frieza")) return "frostdemon";
    if (r.includes("bio")) return "bioandroid";
    if (r.includes("namek")) return "namekian";
    if (r.includes("majin") || r.includes("janemba")) return "majin";
    if (r.includes("glind") || r.includes("shinjin") || r.includes("kai")) return "glind";
    if (r.includes("angel")) return "angel";
    if (r.includes("demon") || r.includes("makai")) return "demon";
    if (r.includes("sphinx") || r.includes("sekhari")) return "sphinxian";
    if (/bleach|hollow|quincy|soulreaper|fullbringer/.test(r)) return "bleach";
    if (/jjk|sukuna|sorcerer/.test(r)) return "jjk";
    if (/taimujin|tuffle|cerealian|heeter|yardrat|seiunjin|shadowdragon/.test(r)) return "ultra_races";
    return "saiyan_human";
  }

  async function buildCategorizedModelsList() {
    const map = new Map();
    NATIVE_DMZ_MODELS.forEach((m) => map.set(m.key, { ...m }));

    const addAddonGeo = (rawId, label, srcName) => {
      if (isAddonDisabledInStudio(srcName || "dmzultra")) return;
      const cleanKey = deriveCleanDmzCustomModelKey(rawId);
      if (!cleanKey || cleanKey === "weighted_items" || cleanKey === "raceparts" || cleanKey === "accesories") return;
      if (map.has(cleanKey)) return;
      const niceLabel = String(label || cleanKey)
        .replace(/\b(Male|Female)\b/gi, "")
        .replace(/\s+/g, " ")
        .trim() || cleanKey;
      map.set(cleanKey, {
        key: cleanKey,
        label: niceLabel,
        cat: inferModelCategory(cleanKey),
        native: false,
        source: srcName || "addon",
      });
    };

    try {
      if (window.DMZ3DEngine) {
        const manifest = await window.DMZ3DEngine.loadBundledManifest();
        if (manifest && Array.isArray(manifest.bodies)) {
          manifest.bodies.forEach((b) => {
            addAddonGeo(b.id || b.file || "", b.label || b.name || b.id, b.source || "dmzultra");
          });
        }
      }
    } catch {
      // ignore manifest errors
    }

    (state.modAssets?.models || []).forEach((m) => {
      if ((m.category || "other") === "body") {
        addAddonGeo(m.id || m.path || "", m.display_name || m.id, (m.jar || "").split("-")[0]);
      }
    });

    return Array.from(map.values()).sort((a, b) => {
      if (a.native !== b.native) return a.native ? -1 : 1;
      return a.label.localeCompare(b.label);
    });
  }

  let _modelPickerCtx = { targetRace: "", selectedKey: "", activeCat: "all", allModels: [], onSelect: null };

  async function openModelPickerModal({ targetRace = "", currentModel = "", onSelect = null } = {}) {
    const modal = el("modelPickerModal");
    if (!modal) return;
    _modelPickerCtx.targetRace = String(targetRace || "");
    _modelPickerCtx.selectedKey = String(currentModel || "").trim();
    _modelPickerCtx.onSelect = onSelect;
    _modelPickerCtx.allModels = await buildCategorizedModelsList();

    const recCat = mapRaceToModelCategory(targetRace);
    _modelPickerCtx.activeCat = (targetRace && recCat !== "all") ? "recommended" : "all";
    if (el("modelPickerSearch")) el("modelPickerSearch").value = "";
    if (el("modelPickerSubtitle")) {
      el("modelPickerSubtitle").textContent = targetRace && recCat !== "all"
        ? tr(
            `Showing models matching '${targetRace}' first — switch tabs to freely choose any other race's model.`,
            `Mostrando modelos parecidos com '${targetRace}' primeiro — mude de aba para escolher livremente qualquer outro modelo.`
          )
        : tr(
            "All in-game 3D character models organized by race category.",
            "Todos os modelos 3D do jogo organizados por categoria de raça."
          );
    }
    renderModelPickerModal();
    modal.style.display = "flex";
  }

  function renderModelPickerModal() {
    const tabsBox = el("modelPickerCategoryTabs");
    const grid = el("modelPickerGrid");
    const preview = el("modelPickerSelectedPreview");
    if (!tabsBox || !grid) return;

    const search = String(el("modelPickerSearch")?.value || "").trim();
    const recCat = mapRaceToModelCategory(_modelPickerCtx.targetRace);
    const hasRec = Boolean(_modelPickerCtx.targetRace && recCat !== "all");
    const visibleCatIds = new Set();

    tabsBox.innerHTML = "";
    MODEL_CATEGORIES.forEach((cat) => {
      if (cat.id === "recommended" && !hasRec) return;
      if (cat.addon && !isAddonActiveInStudio(cat.addon)) return;
      visibleCatIds.add(cat.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "model-cat-pill"
        + (cat.id === "recommended" ? " recommended" : "")
        + (_modelPickerCtx.activeCat === cat.id ? " active" : "");
      btn.textContent = tr(cat.labelEn, cat.labelPt);
      btn.addEventListener("click", () => {
        _modelPickerCtx.activeCat = cat.id;
        renderModelPickerModal();
      });
      tabsBox.appendChild(btn);
    });

    if (!visibleCatIds.has(_modelPickerCtx.activeCat)) {
      _modelPickerCtx.activeCat = "all";
    }

    const raceLow = _modelPickerCtx.targetRace.toLowerCase();
    const filtered = _modelPickerCtx.allModels.filter((m) => {
      if (search) {
        return matchesSearchQuery(`${m.key} ${m.label} ${m.cat} ${m.source || ""}`, search);
      }
      if (_modelPickerCtx.activeCat === "all") return true;
      if (_modelPickerCtx.activeCat === "recommended") {
        return m.cat === recCat || (raceLow && m.key.includes(raceLow));
      }
      return m.cat === _modelPickerCtx.activeCat;
    });

    grid.innerHTML = "";
    if (filtered.length === 0) {
      grid.innerHTML = `<div class="text-xs text-muted" style="grid-column:1/-1; text-align:center; padding:24px;">${tr("No models match this filter.", "Nenhum modelo encontrado neste filtro.")}</div>`;
    } else {
      filtered.forEach((m) => {
        const card = document.createElement("div");
        card.className = "model-card" + (_modelPickerCtx.selectedKey === m.key ? " selected" : "");
        card.innerHTML = `
          <div class="model-card-title">${escapeHtml(m.label)}</div>
          <div class="model-card-key">${escapeHtml(m.key)}</div>
          <span class="model-card-badge ${m.native ? "native" : "addon"}">${m.native ? tr("DMZ Native (Auto Skin)", "Nativo DMZ (Textura Auto)") : escapeHtml(`Addon (${m.source || "geo"})`)}</span>
        `;
        card.addEventListener("click", () => {
          _modelPickerCtx.selectedKey = m.key;
          renderModelPickerModal();
        });
        card.addEventListener("dblclick", () => {
          _modelPickerCtx.selectedKey = m.key;
          confirmModelPickerSelection();
        });
        grid.appendChild(card);
      });
    }

    if (preview) {
      preview.textContent = _modelPickerCtx.selectedKey
        ? `${tr("Selected customModel:", "Modelo selecionado:")} ${_modelPickerCtx.selectedKey}`
        : tr("Selected: (Race Default / Auto)", "Selecionado: (Padrão da Raça / Auto)");
    }
  }

  function confirmModelPickerSelection() {
    const modal = el("modelPickerModal");
    if (modal) modal.style.display = "none";
    if (typeof _modelPickerCtx.onSelect === "function") {
      _modelPickerCtx.onSelect(_modelPickerCtx.selectedKey);
    }
  }

  function initModelPickerModal() {
    el("btnCloseModelPickerHeader")?.addEventListener("click", () => (el("modelPickerModal").style.display = "none"));
    el("btnCancelModelPicker")?.addEventListener("click", () => (el("modelPickerModal").style.display = "none"));
    el("btnConfirmModelPicker")?.addEventListener("click", confirmModelPickerSelection);
    el("btnModelPickerAuto")?.addEventListener("click", () => {
      _modelPickerCtx.selectedKey = "";
      renderModelPickerModal();
    });
    el("modelPickerSearch")?.addEventListener("input", renderModelPickerModal);

    // Visual Panel button (only visible on custom/cloned forms)
    el("btnOpenVisualModelPicker")?.addEventListener("click", () => {
      const effRace = resolveEffectivePreviewSpec(
        state.selectedRace,
        state.selectedTree,
        state.activeForm?.id
      ).race;
      openModelPickerModal({
        targetRace: effRace || state.selectedRace,
        currentModel: el("visCustomModel")?.value || "",
        onSelect: (chosen) => {
          if (el("visCustomModel")) el("visCustomModel").value = chosen;
          state.dirtyFields.add("visual.modelo_custom");
          updateThreeColorsAndTexture();
          scheduleFormUpdate();
        },
      });
    });

    // Wizard Step 3 model picker buttons
    el("btnWzPickModel")?.addEventListener("click", () => {
      openModelPickerModal({
        targetRace: el("wzRaceSelect")?.value || state.selectedRace,
        currentModel: el("wzCustomModel")?.value || "",
        onSelect: (chosen) => {
          if (el("wzCustomModel")) el("wzCustomModel").value = chosen;
        },
      });
    });
    el("btnWzClearModel")?.addEventListener("click", () => {
      if (el("wzCustomModel")) el("wzCustomModel").value = "";
    });
  }

  // ---- Quick Clone Form Modal (Option B) ----
  function openCloneFormModal() {
    const m = el("cloneFormModal");
    if (!m || !state.activeForm) return;
    const f = state.activeForm;
    if (el("cloneFormName")) el("cloneFormName").value = `${f.nome || f.id} (Copy)`;
    if (el("cloneFormId")) el("cloneFormId").value = `${f.id}_clone`;
    if (el("cloneFormLevel")) el("cloneFormLevel").value = (parseInt(f.nivel_habilidade || 1, 10) || 1) + 1;
    if (el("cloneCustomModel")) el("cloneCustomModel").value = f.visual?.modelo_custom || "";
    if (el("cloneModalSourceInfo")) {
      el("cloneModalSourceInfo").textContent = tr(
        `Cloning '${f.nome || f.id}' in ${state.selectedRace} / ${state.selectedTree}. Original stays untouched.`,
        `Clonando '${f.nome || f.id}' em ${state.selectedRace} / ${state.selectedTree}. A forma original permanece intacta.`
      );
    }
    m.style.display = "flex";
  }

  function initCloneFormModal() {
    el("btnCloseCloneModalHeader")?.addEventListener("click", () => (el("cloneFormModal").style.display = "none"));
    el("btnCancelCloneModal")?.addEventListener("click", () => (el("cloneFormModal").style.display = "none"));
    el("btnClonePickModel")?.addEventListener("click", () => {
      openModelPickerModal({
        targetRace: state.selectedRace,
        currentModel: el("cloneCustomModel")?.value || "",
        onSelect: (chosen) => {
          if (el("cloneCustomModel")) el("cloneCustomModel").value = chosen;
        },
      });
    });
    el("btnConfirmCloneModal")?.addEventListener("click", async () => {
      if (!state.activeForm) return;
      try {
        await flushPendingFormUpdate();
        const res = await apiPost("/api/form/duplicate", {
          race: state.selectedRace,
          tree: state.selectedTree,
          form_id: state.activeForm.id,
          new_name: String(el("cloneFormName")?.value || "").trim(),
          new_id: String(el("cloneFormId")?.value || "").trim(),
          new_level: parseInt(el("cloneFormLevel")?.value || "1", 10),
          custom_model: String(el("cloneCustomModel")?.value || "").trim(),
        });
        el("cloneFormModal").style.display = "none";
        applyServerState(res);
        if (res.created_form_id) {
          selectForm(state.selectedRace, state.selectedTree, res.created_form_id);
        }
        showToast(tr("Transformation cloned with custom appearance unlocked!", "Transformação clonada com aparência custom liberada!"));
      } catch (err) {
        showToast(`Erro ao clonar: ${err.message}`, true);
      }
    });
  }

  // ---- Shared Racial Skills Catalog & Reusable Live Mini 3D Race Previewer ----
  const KNOWN_RACIAL_SKILLS = [
    { id: "", label: "— None / Mod Default —", desc: "Uses DMZ's built-in default behavior for this race.", addon: "" },
    { id: "saiyan", label: "saiyan — Zenkai Boost", desc: "Boosts power after recovering from near-death combat (DragonMineZ Core).", addon: "" },
    { id: "human", label: "human — Ki Mastery / Potential", desc: "Balanced Ki regeneration and faster martial mastery (DragonMineZ Core).", addon: "" },
    { id: "namekian", label: "namekian — Namekian Regeneration", desc: "Passive HP regeneration and Namekian vitality (DragonMineZ Core).", addon: "" },
    { id: "frostdemon", label: "frostdemon — Space Survival & Reserve", desc: "Cold endurance and suppressed-form energy conservation (DragonMineZ Core).", addon: "" },
    { id: "bioandroid", label: "bioandroid — Bio Absorption", desc: "Absorb energy & adapt DNA traits from enemies (DragonMineZ Core).", addon: "" },
    { id: "majin", label: "majin — Elastic Regeneration", desc: "High HP pool, elastic body resilience & absorption (DragonMineZ Core).", addon: "" },
    { id: "glind", label: "glind — Kaioshin Spirit", desc: "Native Glind / Shinjin divine racial skill (DragonMineZ 2.2.1 Core).", addon: "" },
    { id: "saiyanrevamp", label: "saiyanrevamp — Revamp Zenkai", desc: "Enhanced Saiyan Zenkai & combat scaling (DMZRevamp).", addon: "dmzrevamp" },
    { id: "humanrevamp", label: "humanrevamp — Revamp Human Spirit", desc: "Upgraded Human resilience & Ki efficiency (DMZRevamp).", addon: "dmzrevamp" },
    { id: "namekianrevamp", label: "namekianrevamp — Revamp Regeneration", desc: "Enhanced passive regeneration & limb recovery (DMZRevamp).", addon: "dmzrevamp" },
    { id: "frostdemonrevamp", label: "frostdemonrevamp — Revamp Tyrant", desc: "Upgraded Frost Demon combat & reserve passive (DMZRevamp).", addon: "dmzrevamp" },
    { id: "bioandroidrevamp", label: "bioandroidrevamp — Revamp Bio-Cell", desc: "Enhanced bio-regeneration & absorption (DMZRevamp).", addon: "dmzrevamp" },
    { id: "majinrevamp", label: "majinrevamp — Revamp Majin", desc: "Upgraded Majin recovery & endurance (DMZRevamp).", addon: "dmzrevamp" },
    { id: "rage_mode", label: "rage_mode — Rage Mode", desc: "Combat fury damage scaling passive (DMZPassives+).", addon: "dmz_passives_plus" },
    { id: "self_destruction", label: "self_destruction — Self Destruction", desc: "Explosive last-resort passive (DMZPassives+).", addon: "dmz_passives_plus" },
    { id: "ki_master", label: "ki_master — Ki Master", desc: "Enhanced Ki generation & control (DMZPassives+).", addon: "dmz_passives_plus" },
    { id: "long_reach", label: "long_reach — Long Reach", desc: "Extended melee attack reach (DMZPassives+).", addon: "dmz_passives_plus" },
    { id: "cold_blood", label: "cold_blood — Cold Blood", desc: "Survival & low-drain composure passive (DMZPassives+).", addon: "dmz_passives_plus" },
    { id: "parasitism", label: "parasitism — Parasitism", desc: "Life/energy drain on combat hits (DMZPassives+).", addon: "dmz_passives_plus" },
    { id: "ki_absorption", label: "ki_absorption — Ki Absorption", desc: "Absorb incoming Ki attacks into reserve (DMZPassives+).", addon: "dmz_passives_plus" },
    { id: "tenacity", label: "tenacity — Tenacity", desc: "Endurance & survival resistance at low HP (DMZPassives+).", addon: "dmz_passives_plus" },
  ];

  function getVisibleRacialSkills() {
    return KNOWN_RACIAL_SKILLS.filter((s) => !s.addon || !isAddonDisabledInStudio(s.addon));
  }

  function createMiniRace3DPreview({ wrapId, badgeId, rotateBtnId, frontBtnId, auraBtnId }) {
    const ctx = {
      initialized: false,
      running: false,
      rafId: null,
      renderer: null,
      scene: null,
      camera: null,
      pivot: null,
      charGroup: null,
      bodyGroup: null,
      auraGroup: null,
      autoRotate: true,
      auraVisible: true,
      yaw: 0.34,
      startTime: 0,
      loadSeq: 0,
      worldH: 32,
      worldW: 18,
    };

    const fitCamera = () => {
      if (!ctx.camera) return;
      const wrap = el(wrapId);
      const w = Math.max(180, wrap?.clientWidth || 290);
      const h = Math.max(220, wrap?.clientHeight || 410);
      const aspect = Math.max(0.45, w / h);
      ctx.camera.aspect = aspect;
      ctx.camera.updateProjectionMatrix();

      const vFovRad = THREE.MathUtils.degToRad(ctx.camera.fov || 38);
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
      const spanH = Math.max(40, ctx.worldH * 1.44);
      const spanW = Math.max(28, ctx.worldW * 1.55);
      const fitH = spanH / (2 * Math.tan(vFovRad / 2));
      const fitW = spanW / (2 * Math.tan(hFovRad / 2));
      const dist = Math.max(72, Math.min(230, Math.max(fitH, fitW)));
      const targetY = Math.max(14, ctx.worldH * 0.50);
      ctx.camera.position.set(0, targetY + dist * 0.06, dist);
      ctx.camera.lookAt(0, targetY, 0);
    };

    const ensureInit = () => {
      if (ctx.initialized || !window.THREE) return;
      const wrap = el(wrapId);
      if (!wrap) return;
      const w = Math.max(220, wrap.clientWidth || 290);
      const h = Math.max(280, wrap.clientHeight || 410);

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      if (THREE.SRGBColorSpace) {
        renderer.outputColorSpace = THREE.SRGBColorSpace;
      } else if (THREE.sRGBEncoding) {
        renderer.outputEncoding = THREE.sRGBEncoding;
      }
      if (THREE.ACESFilmicToneMapping) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.96;
      }
      wrap.innerHTML = "";
      wrap.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, w / h, 0.5, 500);

      // Calibrated studio lighting matching main GeckoLib viewport
      scene.add(new THREE.AmbientLight(0xffffff, 0.55));
      const key = new THREE.DirectionalLight(0xfff8f0, 0.78);
      key.position.set(22, 42, 34);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x93c5fd, 0.34);
      rim.position.set(-24, 22, -28);
      scene.add(rim);

      // Subtle floor stage disc
      const floorGeo = new THREE.CircleGeometry(13.5, 36);
      const floorMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.42, depthWrite: false });
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = -0.05;
      scene.add(floorMesh);

      const pivot = new THREE.Group();
      scene.add(pivot);

      if (window.DMZ3DEngine?.buildCustomAura3DPreview) {
        ctx.auraGroup = window.DMZ3DEngine.buildCustomAura3DPreview("#38BDF8", {});
        if (ctx.auraGroup) pivot.add(ctx.auraGroup);
      }

      // Drag-to-orbit on canvas
      let dragging = false;
      let lastX = 0;
      wrap.addEventListener("pointerdown", (e) => {
        dragging = true;
        lastX = e.clientX;
        ctx.autoRotate = false;
        el(rotateBtnId)?.classList.remove("active");
        try { wrap.setPointerCapture(e.pointerId); } catch (_) {}
      });
      wrap.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        ctx.yaw += dx * 0.012;
      });
      const stopDrag = () => { dragging = false; };
      wrap.addEventListener("pointerup", stopDrag);
      wrap.addEventListener("pointercancel", stopDrag);

      ctx.renderer = renderer;
      ctx.scene = scene;
      ctx.camera = camera;
      ctx.pivot = pivot;
      ctx.initialized = true;
      ctx.startTime = performance.now();
      fitCamera();
    };

    const applyBoneIdle = (bone, dx, dy, dz) => {
      if (!bone) return;
      if (!bone.userData._idleInit) {
        bone.userData._idleInit = { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z };
      }
      bone.rotation.x = bone.userData._idleInit.x + dx;
      bone.rotation.y = bone.userData._idleInit.y + dy;
      bone.rotation.z = bone.userData._idleInit.z + dz;
    };

    const start = () => {
      ensureInit();
      if (!ctx.initialized || ctx.running) return;
      ctx.running = true;
      const wrap = el(wrapId);
      const loop = (now) => {
        if (!ctx.running) return;
        ctx.rafId = requestAnimationFrame(loop);
        if (wrap && ctx.renderer) {
          const w = wrap.clientWidth;
          const h = wrap.clientHeight;
          const dpr = ctx.renderer.getPixelRatio();
          if (w > 40 && h > 40 && (ctx.renderer.domElement.width !== Math.round(w * dpr) || ctx.renderer.domElement.height !== Math.round(h * dpr))) {
            ctx.renderer.setSize(w, h);
            fitCamera();
          }
        }
        const elapsed = (now - ctx.startTime) * 0.001;
        if (ctx.autoRotate) ctx.yaw += 0.008;
        if (ctx.pivot) ctx.pivot.rotation.y = ctx.yaw;
        if (ctx.auraGroup && ctx.auraVisible && window.DMZ3DEngine?.tickRealAura) {
          window.DMZ3DEngine.tickRealAura(ctx.auraGroup, elapsed);
        }
        if (ctx.bodyGroup) {
          const bMap = ctx.bodyGroup.userData?.boneMap;
          if (bMap) {
            const swayZ = Math.cos(elapsed * 2.2) * 0.03 + 0.075;
            applyBoneIdle(bMap.get("right_arm") || bMap.get("RightArm"), -0.04, 0, -swayZ);
            applyBoneIdle(bMap.get("left_arm") || bMap.get("LeftArm"), -0.04, 0, swayZ);
            const pitchCurve = [-0.26, -0.28, 0.14, 0.34, 0.28, -0.06, -0.03, 0.02, 0.04];
            for (let ti = 1; ti <= 9; ti++) {
              const tBone = bMap.get("tail" + ti) || bMap.get("Tail" + ti);
              if (tBone) {
                const ph = elapsed * 2.3 - (ti - 1) * 0.52;
                applyBoneIdle(tBone, pitchCurve[ti - 1] + Math.sin(ph) * 0.045, Math.cos(ph) * 0.15, 0);
              }
            }
          }
          if (window.DMZ3DEngine?.tickCharacterMotions) {
            window.DMZ3DEngine.tickCharacterMotions(ctx.bodyGroup, elapsed);
          }
        }
        ctx.renderer.render(ctx.scene, ctx.camera);
      };
      ctx.rafId = requestAnimationFrame(loop);
    };

    const stop = () => {
      ctx.running = false;
      if (ctx.rafId) {
        cancelAnimationFrame(ctx.rafId);
        ctx.rafId = null;
      }
    };

    const updateAura = (auraHex, auraStyleObj) => {
      if (!ctx.initialized || !ctx.auraGroup || !window.DMZ3DEngine?.updateCustomAura3DUniforms) return;
      window.DMZ3DEngine.updateCustomAura3DUniforms(ctx.auraGroup, auraHex || "#38BDF8", auraStyleObj || {});
      ctx.auraGroup.visible = Boolean(ctx.auraVisible);
    };

    const loadCharacter = async (opts) => {
      ensureInit();
      const loader = window.DMZ3DEngine?.loadRaceBodyAndHair || window.DMZ3DEngine?.loadRaceCharacter;
      if (!ctx.initialized || !loader) return;
      const mySeq = ++ctx.loadSeq;
      const sx = Math.max(0.4, Math.min(3.5, Number(opts.scaleX ?? 0.9375) || 0.9375));
      const sy = Math.max(0.4, Math.min(3.5, Number(opts.scaleY ?? 0.9375) || 0.9375));
      const sz = Math.max(0.4, Math.min(3.5, Number(opts.scaleZ ?? 0.9375) || 0.9375));

      if (el(badgeId) && opts.badgeLabel) {
        el(badgeId).textContent = opts.badgeLabel;
      }

      try {
        const built = await loader({
          race: opts.race || "human",
          formId: "",
          formGroup: "",
          customModel: opts.customModel || "",
          bodyType: String(opts.bodyType ?? "0"),
          hairType: opts.hairType || "preset_01",
          hairColor: opts.hairColor || "#1A1A2E",
          bodyColor1: opts.bodyColor1 || "#FFE0BD",
          skinColor: opts.bodyColor1 || "#FFE0BD",
          bodyColor2: opts.bodyColor2 || "#D4A373",
          bodyColor3: opts.bodyColor3 || "#C68642",
          eye1Color: opts.eye1Color || "#00E5FF",
          eye2Color: opts.eye2Color || "#00E5FF",
          hasTail: Boolean(opts.hasTail),
          auraColor: opts.auraColor || "#38BDF8",
        });
        if (mySeq !== ctx.loadSeq) return;
        const bodyMesh = built?.bodyGroup || built?.group;
        if (ctx.charGroup && ctx.pivot) {
          ctx.pivot.remove(ctx.charGroup);
        }
        if (bodyMesh && ctx.pivot) {
          const wrapper = new THREE.Group();
          wrapper.add(bodyMesh);
          wrapper.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(bodyMesh);
          let coreH = 32;
          let coreW = 16;
          if (!box.isEmpty()) {
            const szVec = box.getSize(new THREE.Vector3());
            if (Number.isFinite(box.min.y)) {
              bodyMesh.position.y = -box.min.y;
            }
            coreH = Math.max(18, Math.min(54, szVec.y || 32));
            coreW = Math.max(12, Math.min(40, Math.max(szVec.x, szVec.z) || 16));
          }
          wrapper.scale.set(sx, sy, sz);
          ctx.charGroup = wrapper;
          ctx.bodyGroup = bodyMesh;
          ctx.pivot.add(wrapper);

          ctx.worldH = Math.max(24, coreH * sy);
          ctx.worldW = Math.max(16, coreW * Math.max(sx, sz));
          if (ctx.auraGroup) {
            const aXZ = Math.max(0.74, Math.min(2.6, (coreW / 16) * Math.max(sx, sz)));
            const aY = Math.max(0.76, Math.min(2.8, (coreH / 32) * sy));
            ctx.auraGroup.scale.set(aXZ, aY, aXZ);
          }
          fitCamera();
        }
      } catch (err) {
        console.warn("MiniRace3DPreview load error:", err);
      }
      updateAura(opts.auraColor || "#38BDF8", opts.auraStyle || {});
    };

    // Bind toolbar controls once
    el(rotateBtnId)?.addEventListener("click", () => {
      ctx.autoRotate = !ctx.autoRotate;
      el(rotateBtnId)?.classList.toggle("active", ctx.autoRotate);
    });
    el(frontBtnId)?.addEventListener("click", () => {
      ctx.autoRotate = false;
      ctx.yaw = 0;
      el(rotateBtnId)?.classList.remove("active");
    });
    el(auraBtnId)?.addEventListener("click", () => {
      ctx.auraVisible = !ctx.auraVisible;
      el(auraBtnId)?.classList.toggle("active", ctx.auraVisible);
      if (el(auraBtnId)) el(auraBtnId).textContent = ctx.auraVisible ? "Aura: ON" : "Aura: OFF";
      if (ctx.auraGroup) ctx.auraGroup.visible = ctx.auraVisible;
    });

    return { ctx, start, stop, loadCharacter, updateAura, fitCamera };
  }

  // ---- Create Custom Race Modal (+ Race — Live 3D Studio, BETA) ----
  function initNewRaceModal() {
    const modal = el("newRaceModal");
    if (!modal) return;

    const nrPreview = createMiniRace3DPreview({
      wrapId: "nrPreviewCanvasWrap",
      badgeId: "nrPrevInfoBadge",
      rotateBtnId: "btnNrPrevRotate",
      frontBtnId: "btnNrPrevFront",
      auraBtnId: "btnNrPrevAura",
    });

    let _nrRebuildTimer = null;
    let _nrLastCustomModel = "human";
    let _nrUserEditedSlug = false;

    const NR_COLOR_PAIRS = [
      ["nrBodyColor1", "nrBodyColor1Hex", "#FFE0BD"],
      ["nrBodyColor2", "nrBodyColor2Hex", "#D4A373"],
      ["nrBodyColor3", "nrBodyColor3Hex", "#C68642"],
      ["nrHairColor", "nrHairColorHex", "#1A1A2E"],
      ["nrEye1Color", "nrEye1ColorHex", "#00E5FF"],
      ["nrEye2Color", "nrEye2ColorHex", "#00E5FF"],
      ["nrAuraColor", "nrAuraColorHex", "#38BDF8"],
    ];

    const updateNrRacialSkillInfo = (skillId) => {
      const box = el("nrRacialSkillInfo");
      if (!box) return;
      const clean = String(skillId || "").trim().toLowerCase();
      const hit = KNOWN_RACIAL_SKILLS.find((s) => s.id.toLowerCase() === clean);
      if (hit) {
        box.innerHTML = `<strong style="color:#6EE7B7;">${escapeHtml(hit.label)}</strong><div style="margin-top:2px;">${escapeHtml(hit.desc)}</div>`;
      } else if (clean) {
        box.innerHTML = `<strong style="color:#7DD3FC;">${escapeHtml(clean)}</strong><div style="margin-top:2px;">${tr("Custom / addon racial passive ID.", "ID de passiva racial custom / addon.")}</div>`;
      } else {
        box.textContent = tr("Racial passive: None / Mod default.", "Passiva racial: Nenhuma / Padrão do mod.");
      }
    };

    const populateNrRacialSkills = (currentId = "") => {
      const sel = el("nrRacialSkillSelect");
      if (!sel) return;
      const visible = getVisibleRacialSkills();
      sel.innerHTML = visible.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)}</option>`).join("");
      sel.value = visible.some((s) => s.id === currentId) ? currentId : "";
      updateNrRacialSkillInfo(currentId);
    };

    const updateNrStatsPresetSummary = () => {
      const presetId = el("nrStatsPreset")?.value || "saiyan";
      const badge = el("nrPresetSummaryBadge");
      const box = el("nrStatsPreviewBox");
      const rObj = state.catalog?.racas?.[presetId];
      if (badge) badge.textContent = rObj ? getRaceDisplayName(rObj, presetId) : presetId;
      if (!box) return;
      const cls = rObj?.stats?.classes?.race || rObj?.stats?.classes?.warrior || rObj?.stats;
      if (!cls || !cls.statScaling) {
        box.textContent = tr("Balanced starter attributes & scaling template.", "Modelo balanceado de atributos e scalings iniciais.");
        return;
      }
      const sc = cls.statScaling || {};
      const bs = cls.baseStats || {};
      const _num = (v, fb) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : fb;
      };
      const str100 = Math.round(100 * _num(sc.STR_scaling, 0.65));
      const pwr100 = Math.round(100 * _num(sc.PWR_scaling, 0.6));
      const hp100 = Math.round(20 + 100 * _num(sc.VIT_scaling, 0.95) * 20);
      const tpSpd = Math.round((_num(cls.tpGainMultiplier, 1) / Math.max(0.1, _num(cls.tpCostMultiplier, 1))) * 100);
      const bsStr = _num(bs.STR, 5);
      const bsVit = _num(bs.VIT, 1);
      const bsPwr = _num(bs.PWR, 1);
      const bsEne = _num(bs.ENE, 1);
      box.innerHTML = `<strong style="color:#7DD3FC;">${tr("At 100 pts:", "Com 100 pts:")}</strong> Melee ${str100} · Ki ${pwr100} · HP ${hp100.toLocaleString()} · TP ${tpSpd}%<div style="margin-top:2px; opacity:0.85;">Base: STR ${bsStr}, VIT ${bsVit}, PWR ${bsPwr}, ENE ${bsEne}</div>`;
    };

    const rebuildNrPreviewNow = () => {
      const useVanilla = Boolean(el("nrUseVanillaSkin")?.checked);
      const customModel = useVanilla ? "" : String(el("nrCustomModel")?.value || "human").trim();
      const hairIdx = parseInt(el("nrDefHairType")?.value || "1", 10) || 0;
      const hairSlug = hairIdx <= 0 ? "bald" : `preset_${String(Math.min(28, hairIdx)).padStart(2, "0")}`;
      const sc = parseFloat(el("nrModelScale")?.value || "0.94") || 0.94;
      const auraHex = el("nrAuraColorHex")?.value || el("nrAuraColor")?.value || "#38BDF8";
      const mLbl = useVanilla ? "Vanilla Skin" : (customModel || "human");
      nrPreview.loadCharacter({
        race: useVanilla ? "human" : (customModel || "human"),
        customModel: customModel,
        bodyType: String(el("nrDefBodyType")?.value || "0"),
        hairType: hairSlug,
        hairColor: el("nrHairColorHex")?.value || el("nrHairColor")?.value || "#1A1A2E",
        bodyColor1: el("nrBodyColor1Hex")?.value || el("nrBodyColor1")?.value || "#FFE0BD",
        bodyColor2: el("nrBodyColor2Hex")?.value || el("nrBodyColor2")?.value || "#D4A373",
        bodyColor3: el("nrBodyColor3Hex")?.value || el("nrBodyColor3")?.value || "#C68642",
        eye1Color: el("nrEye1ColorHex")?.value || el("nrEye1Color")?.value || "#00E5FF",
        eye2Color: el("nrEye2ColorHex")?.value || el("nrEye2Color")?.value || "#00E5FF",
        hasTail: Boolean(el("nrHasTail")?.checked),
        auraColor: auraHex,
        scaleX: sc,
        scaleY: sc,
        scaleZ: sc,
        badgeLabel: `${mLbl} · ${sc.toFixed(2)}×`,
      });
    };

    const scheduleNrPreviewRebuild = () => {
      if (_nrRebuildTimer) clearTimeout(_nrRebuildTimer);
      _nrRebuildTimer = setTimeout(rebuildNrPreviewNow, 110);
    };

    const syncNewRaceVanillaSkinLock = () => {
      const useVanilla = Boolean(el("nrUseVanillaSkin")?.checked);
      const inp = el("nrCustomModel");
      const pickBtn = el("btnNrPickModel");
      const box = el("nrModelSection");
      const hint = el("nrVanillaSkinLockHint");
      if (useVanilla) {
        if (inp && inp.value && inp.value.trim() && inp.value.trim().toLowerCase() !== "human") {
          _nrLastCustomModel = inp.value.trim();
        }
        if (inp) {
          inp.value = "human";
          inp.disabled = true;
        }
        if (pickBtn) pickBtn.disabled = true;
        if (box) box.style.opacity = "0.62";
        if (hint) {
          hint.textContent = tr(
            "Locked to 'human' preview while Use Vanilla Skin is enabled (in-game uses the player's Minecraft skin).",
            "Travado em 'human' no preview enquanto Use Vanilla Skin estiver ligado (no jogo usa a skin Minecraft do jogador)."
          );
          hint.style.display = "block";
        }
      } else {
        if (inp) {
          inp.disabled = false;
          if (_nrLastCustomModel) inp.value = _nrLastCustomModel;
        }
        if (pickBtn) pickBtn.disabled = false;
        if (box) box.style.opacity = "1";
        if (hint) hint.style.display = "none";
      }
      scheduleNrPreviewRebuild();
    };

    // Bind Color Pickers <-> Hex inputs
    NR_COLOR_PAIRS.forEach(([pickId, hexId]) => {
      const p = el(pickId);
      const h = el(hexId);
      if (!p || !h) return;
      p.addEventListener("input", () => {
        h.value = p.value.toUpperCase();
        if (pickId === "nrAuraColor") nrPreview.updateAura(h.value, {});
        else scheduleNrPreviewRebuild();
      });
      h.addEventListener("input", () => {
        const v = h.value.trim();
        const norm = !v.startsWith("#") && /^[0-9A-Fa-f]{6}$/.test(v) ? `#${v}` : v;
        if (/^#[0-9A-Fa-f]{6}$/.test(norm)) p.value = norm;
        if (hexId === "nrAuraColorHex") nrPreview.updateAura(norm, {});
        else scheduleNrPreviewRebuild();
      });
    });

    // Auto-slug from Display Name -> Technical ID
    el("nrRaceName")?.addEventListener("input", () => {
      if (_nrUserEditedSlug) return;
      const slug = String(el("nrRaceName").value || "")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28);
      if (el("nrRaceId")) el("nrRaceId").value = slug;
    });
    el("nrRaceId")?.addEventListener("input", () => {
      _nrUserEditedSlug = Boolean(el("nrRaceId").value.trim());
    });

    // Bind scale quick presets, racial skills, stats preset, visual fields
    modal.querySelectorAll(".nr-scale-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (el("nrModelScale")) el("nrModelScale").value = btn.dataset.scale || "0.94";
        scheduleNrPreviewRebuild();
      });
    });
    el("nrRacialSkillSelect")?.addEventListener("change", () => {
      const v = el("nrRacialSkillSelect").value;
      if (el("nrRacialSkill")) el("nrRacialSkill").value = v;
      updateNrRacialSkillInfo(v);
    });
    el("nrRacialSkill")?.addEventListener("input", () => updateNrRacialSkillInfo(el("nrRacialSkill").value));
    el("nrStatsPreset")?.addEventListener("change", updateNrStatsPresetSummary);
    el("nrUseVanillaSkin")?.addEventListener("change", syncNewRaceVanillaSkinLock);
    ["nrCustomModel", "nrHasTail", "nrModelScale", "nrDefHairType", "nrDefBodyType", "nrDefEyesType"].forEach((id) => {
      el(id)?.addEventListener("change", scheduleNrPreviewRebuild);
      el(id)?.addEventListener("input", scheduleNrPreviewRebuild);
    });

    const closeNewRace = () => {
      modal.style.display = "none";
      nrPreview.stop();
    };

    const openNewRace = () => {
      _nrUserEditedSlug = false;
      _nrLastCustomModel = "human";
      if (el("nrRaceId")) el("nrRaceId").value = "";
      if (el("nrRaceName")) el("nrRaceName").value = "";
      if (el("nrCustomModel")) el("nrCustomModel").value = "human";
      if (el("nrInitialTree")) el("nrInitialTree").value = "superforms";
      if (el("nrModelScale")) el("nrModelScale").value = "0.94";
      if (el("nrUseVanillaSkin")) el("nrUseVanillaSkin").checked = false;
      if (el("nrHasGender")) el("nrHasGender").checked = true;
      if (el("nrHasTail")) el("nrHasTail").checked = false;
      if (el("nrIsLayered")) el("nrIsLayered").checked = true;
      if (el("nrRacialSkill")) el("nrRacialSkill").value = "";
      if (el("nrAuraType")) el("nrAuraType").value = "kakarot";
      if (el("nrHeadBones")) el("nrHeadBones").value = "hair";
      if (el("nrDefHairType")) el("nrDefHairType").value = "1";
      if (el("nrDefBodyType")) el("nrDefBodyType").value = "0";
      if (el("nrDefEyesType")) el("nrDefEyesType").value = "0";
      if (el("nrDefNoseType")) el("nrDefNoseType").value = "0";
      if (el("nrDefMouthType")) el("nrDefMouthType").value = "0";
      if (el("nrDefTattooType")) el("nrDefTattooType").value = "0";

      NR_COLOR_PAIRS.forEach(([pickId, hexId, defHex]) => {
        if (el(pickId)) el(pickId).value = defHex;
        if (el(hexId)) el(hexId).value = defHex;
      });
      populateNrRacialSkills("");

      const presetSel = el("nrStatsPreset");
      if (presetSel) {
        presetSel.innerHTML = "";
        const races = Object.values(state.catalog?.racas || {}).filter((r) => !isRaceHiddenByDisabledAddons(r.id_raca, r));
        if (races.length === 0) {
          presetSel.innerHTML = `<option value="saiyan">Default Balanced</option>`;
        } else {
          races.forEach((r) => {
            const opt = document.createElement("option");
            opt.value = r.id_raca;
            opt.textContent = getRaceDisplayName(r, r.id_raca);
            if (r.id_raca === "saiyan") opt.selected = true;
            presetSel.appendChild(opt);
          });
        }
      }
      updateNrStatsPresetSummary();
      modal.style.display = "flex";
      nrPreview.start();
      syncNewRaceVanillaSkinLock();
      rebuildNrPreviewNow();
    };

    el("btnOpenNewRace")?.addEventListener("click", openNewRace);
    el("btnOpenNewRaceTop")?.addEventListener("click", openNewRace);
    el("btnCloseNewRaceHeader")?.addEventListener("click", closeNewRace);
    el("btnCancelNewRace")?.addEventListener("click", closeNewRace);
    el("btnNrPickModel")?.addEventListener("click", () => {
      if (el("nrUseVanillaSkin")?.checked) return;
      openModelPickerModal({
        targetRace: "",
        currentModel: el("nrCustomModel")?.value || "",
        onSelect: (chosen) => {
          if (el("nrCustomModel")) el("nrCustomModel").value = chosen;
          _nrLastCustomModel = chosen;
          rebuildNrPreviewNow();
        },
      });
    });

    el("btnConfirmNewRace")?.addEventListener("click", async () => {
      const id = String(el("nrRaceId")?.value || "").trim().toLowerCase();
      const name = String(el("nrRaceName")?.value || "").trim();
      if (!id) {
        showToast(tr("Enter a technical Race ID (slug) first!", "Informe o ID técnico da nova Raça primeiro!"), true);
        el("nrRaceId")?.focus();
        return;
      }
      try {
        await flushPendingFormUpdate();
        const res = await apiPost("/api/race/create", {
          id,
          display_name: name || id,
          custom_model: String(el("nrCustomModel")?.value || "").trim(),
          stats_preset_race: el("nrStatsPreset")?.value || "saiyan",
          initial_tree: String(el("nrInitialTree")?.value || "superforms").trim(),
          model_scale: parseFloat(el("nrModelScale")?.value || "0.9375"),
          use_vanilla_skin: Boolean(el("nrUseVanillaSkin")?.checked),
          has_gender: Boolean(el("nrHasGender")?.checked ?? true),
          has_saiyan_tail: Boolean(el("nrHasTail")?.checked),
          is_layered: Boolean(el("nrIsLayered")?.checked ?? true),
          racial_skill: String(el("nrRacialSkill")?.value || "").trim(),
          aura_type: String(el("nrAuraType")?.value || "kakarot").trim() || "kakarot",
          head_bones: String(el("nrHeadBones")?.value || "hair").trim(),
          body_color_1: el("nrBodyColor1Hex")?.value || el("nrBodyColor1")?.value || "#FFE0BD",
          body_color_2: el("nrBodyColor2Hex")?.value || el("nrBodyColor2")?.value || "#D4A373",
          body_color_3: el("nrBodyColor3Hex")?.value || el("nrBodyColor3")?.value || "#C68642",
          hair_color: el("nrHairColorHex")?.value || el("nrHairColor")?.value || "#1A1A2E",
          eye1_color: el("nrEye1ColorHex")?.value || el("nrEye1Color")?.value || "#00E5FF",
          eye2_color: el("nrEye2ColorHex")?.value || el("nrEye2Color")?.value || "#00E5FF",
          aura_color: el("nrAuraColorHex")?.value || el("nrAuraColor")?.value || "#38BDF8",
          default_body_type: parseInt(el("nrDefBodyType")?.value || "0", 10),
          default_hair_type: parseInt(el("nrDefHairType")?.value || "1", 10),
          default_eyes_type: parseInt(el("nrDefEyesType")?.value || "0", 10),
          default_nose_type: parseInt(el("nrDefNoseType")?.value || "0", 10),
          default_mouth_type: parseInt(el("nrDefMouthType")?.value || "0", 10),
          default_tattoo_type: parseInt(el("nrDefTattooType")?.value || "0", 10),
        });
        closeNewRace();
        applyServerState(res);
        if (res.created_race_id && el("raceSelectDropdown")) {
          state.selectedRace = res.created_race_id;
          el("raceSelectDropdown").value = res.created_race_id;
          renderTreeAccordion();
        }
        showToast(tr(
          `Custom race '${name || id}' created! Click Apply to generate its DMZ folder.`,
          `Raça custom '${name || id}' criada! Clique em Aplicar para gerar os arquivos no modpack.`
        ));
      } catch (err) {
        showToast(tr(`Failed to create race: ${err.message}`, `Erro ao criar raça: ${err.message}`), true);
      }
    });
  }

  // ---- Edit Existing Race Studio Modal (Live 3D Preview + Sliders + Stat Progression Simulator + Backup/Restore — BETA) ----
  function initEditRaceModal() {
    const modal = el("editRaceModal");
    if (!modal) return;

    let _erCurrentRaceId = "";
    let _erStatsDoc = {};
    let _erCurrentClass = "race";
    let _erLastCustomModel = "";
    let _erRebuildTimer = null;

    const erPreview = createMiniRace3DPreview({
      wrapId: "erPreviewCanvasWrap",
      badgeId: "erPrevInfoBadge",
      rotateBtnId: "btnErPrevRotate",
      frontBtnId: "btnErPrevFront",
      auraBtnId: "btnErPrevAura",
    });

    const AURA3D_PRESETS = {
      kakarot: {
        size: [1.1, 1.17, 1.02], flamePeaks: 12, waveFrequency: 2.0, waveSpeed: 5.0, waveAmplitude: 0.75,
        noiseDetail: 0.1, upwardBias: 0.54, coreAlpha: 0.05, rimAlpha: 1.0, rimPower: 4.0, rimThreshold: 0.05,
        bloomIntensity: 1.0, bandStart: 0.5, spikeDensity: 32, spikeBurstRate: 3.0, spikeRarity: 3.0,
        coreColor: "", rimColor: "", noiseColor: "", secondBorderColor: "",
      },
      god: {
        size: [1.06, 1.24, 1.02], flamePeaks: 9, waveFrequency: 1.6, waveSpeed: 3.6, waveAmplitude: 0.55,
        noiseDetail: 0.24, upwardBias: 0.82, coreAlpha: 0.08, rimAlpha: 1.05, rimPower: 3.2, rimThreshold: 0.08,
        bloomIntensity: 1.55, bandStart: 0.65, spikeDensity: 10, spikeBurstRate: 1.8, spikeRarity: 5.5,
        coreColor: "#FFF3D6", rimColor: "#FF2A40", noiseColor: "#FF6B35", secondBorderColor: "#FF9F1C",
      },
      berserker: {
        size: [1.45, 1.48, 1.35], flamePeaks: 22, waveFrequency: 4.2, waveSpeed: 9.8, waveAmplitude: 1.45,
        noiseDetail: 0.35, upwardBias: 0.95, coreAlpha: 0.18, rimAlpha: 1.15, rimPower: 2.6, rimThreshold: 0.04,
        bloomIntensity: 1.85, bandStart: 0.42, spikeDensity: 52, spikeBurstRate: 7.2, spikeRarity: 1.8,
        coreColor: "#D9F99D", rimColor: "#22C55E", noiseColor: "#4ADE80", secondBorderColor: "#84CC16",
      },
      ui: {
        size: [1.12, 1.26, 1.06], flamePeaks: 7, waveFrequency: 1.3, waveSpeed: 2.6, waveAmplitude: 0.42,
        noiseDetail: 0.48, upwardBias: 0.88, coreAlpha: 0.12, rimAlpha: 1.1, rimPower: 5.2, rimThreshold: 0.14,
        bloomIntensity: 1.75, bandStart: 0.72, spikeDensity: 6, spikeBurstRate: 1.2, spikeRarity: 6.5,
        coreColor: "#F8FAFC", rimColor: "#BAE6FD", noiseColor: "#93C5FD", secondBorderColor: "#38BDF8",
      },
      destroyer: {
        size: [1.26, 1.34, 1.18], flamePeaks: 18, waveFrequency: 3.4, waveSpeed: 6.8, waveAmplitude: 1.05,
        noiseDetail: 0.42, upwardBias: 0.7, coreAlpha: 0.22, rimAlpha: 1.1, rimPower: 3.5, rimThreshold: 0.06,
        bloomIntensity: 1.45, bandStart: 0.52, spikeDensity: 40, spikeBurstRate: 5.2, spikeRarity: 2.4,
        coreColor: "#2E1065", rimColor: "#A855F7", noiseColor: "#7E22CE", secondBorderColor: "#EC4899",
      },
      calm: {
        size: [0.98, 1.08, 0.96], flamePeaks: 6, waveFrequency: 1.2, waveSpeed: 2.0, waveAmplitude: 0.28,
        noiseDetail: 0.08, upwardBias: 0.35, coreAlpha: 0.04, rimAlpha: 0.8, rimPower: 4.8, rimThreshold: 0.12,
        bloomIntensity: 0.85, bandStart: 0.6, spikeDensity: 0, spikeBurstRate: 1.0, spikeRarity: 4.0,
        coreColor: "", rimColor: "", noiseColor: "", secondBorderColor: "",
      },
    };

    const ER_COLOR_PAIRS = [
      ["erBodyColor1", "erBodyColor1Hex", "#FFE0BD"],
      ["erBodyColor2", "erBodyColor2Hex", "#D4A373"],
      ["erBodyColor3", "erBodyColor3Hex", "#C68642"],
      ["erHairColor", "erHairColorHex", "#1A1A2E"],
      ["erEye1Color", "erEye1ColorHex", "#00E5FF"],
      ["erEye2Color", "erEye2ColorHex", "#00E5FF"],
      ["erAuraColor", "erAuraColorHex", "#38BDF8"],
    ];

    const A3D_COLOR_PAIRS = [
      ["erA3dCoreColorPick", "erA3dCoreColor", "#FFFFFF"],
      ["erA3dRimColorPick", "erA3dRimColor", "#38BDF8"],
      ["erA3dNoiseColorPick", "erA3dNoiseColor", "#7DD3FC"],
      ["erA3dSecondBorderPick", "erA3dSecondBorder", "#A855F7"],
    ];

    const setSelectValSafe = (selEl, rawVal, fallbackPrefix = "Custom") => {
      if (!selEl) return;
      const val = String(rawVal ?? "");
      if (!Array.from(selEl.options).some((o) => o.value === val)) {
        const opt = document.createElement("option");
        opt.value = val;
        opt.textContent = `${val} — ${fallbackPrefix}`;
        selEl.appendChild(opt);
      }
      selEl.value = val;
    };

    const readCurrentAura3DStyleFromDOM = () => ({
      size: [
        parseFloat(el("erA3dSizeX")?.value || "1.1"),
        parseFloat(el("erA3dSizeY")?.value || "1.17"),
        parseFloat(el("erA3dSizeZ")?.value || "1.02"),
      ],
      flamePeaks: parseInt(el("erA3dFlamePeaks")?.value || "12", 10),
      waveFrequency: parseFloat(el("erA3dWaveFreq")?.value || "2.0"),
      waveSpeed: parseFloat(el("erA3dWaveSpeed")?.value || "5.0"),
      waveAmplitude: parseFloat(el("erA3dWaveAmp")?.value || "0.75"),
      noiseDetail: parseFloat(el("erA3dNoiseDetail")?.value || "0.1"),
      upwardBias: parseFloat(el("erA3dUpwardBias")?.value || "0.54"),
      coreAlpha: parseFloat(el("erA3dCoreAlpha")?.value || "0.05"),
      rimAlpha: parseFloat(el("erA3dRimAlpha")?.value || "1.0"),
      rimPower: parseFloat(el("erA3dRimPower")?.value || "4.0"),
      rimThreshold: parseFloat(el("erA3dRimThreshold")?.value || "0.05"),
      bloomIntensity: parseFloat(el("erA3dBloom")?.value || "1.0"),
      bandStart: parseFloat(el("erA3dBandStart")?.value || "0.5"),
      spikeDensity: parseInt(el("erA3dSpikeDensity")?.value || "32", 10),
      spikeBurstRate: parseFloat(el("erA3dSpikeBurst")?.value || "3.0"),
      spikeRarity: parseFloat(el("erA3dSpikeRarity")?.value || "3.0"),
      coreColor: String(el("erA3dCoreColor")?.value || "").trim(),
      rimColor: String(el("erA3dRimColor")?.value || "").trim(),
      noiseColor: String(el("erA3dNoiseColor")?.value || "").trim(),
      secondBorderColor: String(el("erA3dSecondBorder")?.value || "").trim(),
    });

    const syncAllAuraSlidersFromNumbers = () => {
      modal.querySelectorAll(".er-range[data-sync]").forEach((rng) => {
        const target = el(rng.dataset.sync);
        if (target) rng.value = target.value;
      });
    };

    const updateLiveAura3DPreview = () => {
      const baseAuraHex = el("erAuraColorHex")?.value || "#38BDF8";
      erPreview.updateAura(baseAuraHex, readCurrentAura3DStyleFromDOM());
    };

    const startEr3dLoop = () => erPreview.start();
    const stopEr3dLoop = () => erPreview.stop();

    const rebuildEr3dCharacterNow = async () => {
      if (!_erCurrentRaceId) return;
      const useVanilla = Boolean(el("erUseVanillaSkin")?.checked);
      const customModel = useVanilla ? "" : String(el("erCustomModel")?.value || "").trim();
      const hairIdx = parseInt(el("erHairType")?.value || "1", 10) || 0;
      const hairSlug = hairIdx <= 0 ? "bald" : `preset_${String(Math.min(28, hairIdx)).padStart(2, "0")}`;
      const sx = parseFloat(el("erScaleX")?.value || "0.9375") || 0.9375;
      const sy = parseFloat(el("erScaleY")?.value || "0.9375") || 0.9375;
      const sz = parseFloat(el("erScaleZ")?.value || "0.9375") || 0.9375;
      const mLbl = useVanilla ? "Vanilla Skin" : (customModel || _erCurrentRaceId);

      await erPreview.loadCharacter({
        race: useVanilla ? "human" : _erCurrentRaceId,
        customModel: customModel,
        bodyType: String(el("erBodyType")?.value || "0"),
        hairType: hairSlug,
        hairColor: el("erHairColorHex")?.value || "#1A1A2E",
        bodyColor1: el("erBodyColor1Hex")?.value || "#FFE0BD",
        bodyColor2: el("erBodyColor2Hex")?.value || "#D4A373",
        bodyColor3: el("erBodyColor3Hex")?.value || "#C68642",
        eye1Color: el("erEye1ColorHex")?.value || "#00E5FF",
        eye2Color: el("erEye2ColorHex")?.value || "#00E5FF",
        hasTail: Boolean(el("erHasTail")?.checked),
        auraColor: el("erAuraColorHex")?.value || "#38BDF8",
        auraStyle: readCurrentAura3DStyleFromDOM(),
        scaleX: sx,
        scaleY: sy,
        scaleZ: sz,
        badgeLabel: `${mLbl} · ${sy.toFixed(2)}×`,
      });
    };

    const scheduleEr3dRebuild = () => {
      if (_erRebuildTimer) clearTimeout(_erRebuildTimer);
      _erRebuildTimer = setTimeout(rebuildEr3dCharacterNow, 110);
    };

    // Racial Skill description helper
    const updateRacialSkillDescription = (skillId) => {
      const box = el("erRacialSkillInfo");
      if (!box) return;
      const clean = String(skillId || "").trim().toLowerCase();
      const hit = KNOWN_RACIAL_SKILLS.find((s) => s.id.toLowerCase() === clean);
      if (hit) {
        box.innerHTML = `<strong style="color:#6EE7B7;">${escapeHtml(hit.label)}</strong><div style="margin-top:2px;">${escapeHtml(hit.desc)}</div>`;
      } else if (clean) {
        box.innerHTML = `<strong style="color:#7DD3FC;">${escapeHtml(clean)}</strong><div style="margin-top:2px;">${tr("Custom / addon racial passive ID.", "ID de passiva racial custom / addon.")}</div>`;
      } else {
        box.textContent = tr("Racial passive: None / Mod default.", "Passiva racial: Nenhuma / Padrão do mod.");
      }
    };

    const populateRacialSkillSelect = (currentId) => {
      const sel = el("erRacialSkillSelect");
      if (!sel) return;
      const visible = getVisibleRacialSkills();
      sel.innerHTML = visible
        .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)}</option>`)
        .join("");
      const clean = String(currentId || "").trim();
      if (clean && !visible.some((s) => s.id === clean)) {
        const opt = document.createElement("option");
        opt.value = clean;
        opt.textContent = `${clean} — Custom / Mod Passive`;
        sel.appendChild(opt);
      }
      sel.value = clean;
      updateRacialSkillDescription(clean);
    };

    // Live Stats Progression & Balance Simulator
    const computeRacePowerScore = (clsDoc) => {
      const sc = clsDoc?.statScaling || {};
      const strS = Number(sc.STR_scaling ?? 0.65);
      const skpS = Number(sc.SKP_scaling ?? 0.9);
      const defS = Number(sc.DEF_scaling ?? 0.6);
      const vitS = Number(sc.VIT_scaling ?? 0.95);
      const pwrS = Number(sc.PWR_scaling ?? 0.6);
      const eneS = Number(sc.ENE_scaling ?? 1.0);
      const tpCost = Math.max(0.1, Number(clsDoc?.tpCostMultiplier ?? 1.0));
      const tpGain = Math.max(0.1, Number(clsDoc?.tpGainMultiplier ?? 1.0));
      const econFactor = Math.pow(tpGain / tpCost, 0.35);
      return (strS * 1.3 + pwrS * 1.3 + skpS * 0.9 + defS * 1.1 + vitS * 1.0 + eneS * 0.8) * econFactor;
    };

    const updateRaceStatsSimulator = () => {
      const progBox = el("erStatsProgTable");
      const badge = el("erStatsBalanceBadge");
      const pillLeft = el("erBalanceSummaryPill");
      const cmpTxt = el("erStatsCompareText");
      if (!progBox) return;

      const curDoc = {
        baseStats: {
          STR: parseInt(el("erStatSTR")?.value || "5", 10) || 5,
          SKP: parseInt(el("erStatSKP")?.value || "3", 10) || 3,
          RES: parseInt(el("erStatRES")?.value || "2", 10) || 2,
          VIT: parseInt(el("erStatVIT")?.value || "1", 10) || 1,
          PWR: parseInt(el("erStatPWR")?.value || "1", 10) || 1,
          ENE: parseInt(el("erStatENE")?.value || "1", 10) || 1,
        },
        statScaling: {
          STR_scaling: parseFloat(el("erScaleSTR")?.value || "0.65") || 0.65,
          SKP_scaling: parseFloat(el("erScaleSKP")?.value || "0.9") || 0.9,
          STM_scaling: parseFloat(el("erScaleSTM")?.value || "1.1") || 1.1,
          DEF_scaling: parseFloat(el("erScaleDEF")?.value || "0.6") || 0.6,
          VIT_scaling: parseFloat(el("erScaleVIT")?.value || "0.95") || 0.95,
          PWR_scaling: parseFloat(el("erScalePWR")?.value || "0.6") || 0.6,
          ENE_scaling: parseFloat(el("erScaleENE")?.value || "1.0") || 1.0,
        },
        baseHp5: parseFloat(el("erBaseHp5")?.value || "1.25") || 0,
        hp5VitScaling: parseFloat(el("erHp5Vit")?.value || "0.04") || 0,
        baseEp5: parseFloat(el("erBaseEp5")?.value || "4.75") || 0,
        ep5EneScaling: parseFloat(el("erEp5Ene")?.value || "0.095") || 0,
        tpCostMultiplier: Math.max(0.1, parseFloat(el("erTpCostMult")?.value || "1.0") || 1.0),
        tpGainMultiplier: Math.max(0.1, parseFloat(el("erTpGainMult")?.value || "1.0") || 1.0),
      };

      // Average across loaded races in catalog (fallback to Saiyan default ~5.06)
      const scores = [];
      Object.values(state.catalog?.racas || {}).forEach((ro) => {
        const c = ro?.stats?.classes?.race || ro?.stats?.classes?.warrior || ro?.stats;
        if (c && c.statScaling) scores.push(computeRacePowerScore(c));
      });
      const avgScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 5.06;
      const myScore = computeRacePowerScore(curDoc);
      const pct = Math.round((myScore / Math.max(0.1, avgScore)) * 100);
      const tpSpeedPct = Math.round((curDoc.tpGainMultiplier / curDoc.tpCostMultiplier) * 100);

      let label = tr(`Balanced (${pct}% vs avg)`, `Equilibrada (${pct}% da média)`);
      let bg = "rgba(16,185,129,0.2)";
      let fg = "#34D399";
      if (pct < 82) {
        label = tr(`Underpowered (${pct}% vs avg)`, `Fraca (${pct}% da média)`);
        bg = "rgba(245,158,11,0.22)";
        fg = "#FBBF24";
      } else if (pct > 135) {
        label = tr(`Overpowered (${pct}% — Caution!)`, `Muito Forte (${pct}% — Cuidado!)`);
        bg = "rgba(244,63,94,0.22)";
        fg = "#FB7185";
      } else if (pct > 115) {
        label = tr(`Strong (${pct}% vs avg)`, `Forte (${pct}% da média)`);
        bg = "rgba(56,189,248,0.2)";
        fg = "#7DD3FC";
      }

      [badge, pillLeft].forEach((b) => {
        if (!b) return;
        b.textContent = label;
        b.style.background = bg;
        b.style.color = fg;
      });
      if (cmpTxt) {
        cmpTxt.textContent = tr(`TP Speed: ${tpSpeedPct}%`, `Ritmo TP: ${tpSpeedPct}%`);
      }

      const stages = [
        { title: tr("Lv 1 (Base)", "Nv 1 (Inicial)"), bonus: 0 },
        { title: tr("Mid (100 pts)", "Médio (100 pts)"), bonus: 100 },
        { title: tr("Late (500 pts)", "Alto (500 pts)"), bonus: 500 },
      ];
      const bs = curDoc.baseStats;
      const sc = curDoc.statScaling;
      progBox.innerHTML = stages.map((st) => {
        const strPts = bs.STR + st.bonus;
        const resPts = bs.RES + st.bonus;
        const vitPts = bs.VIT + st.bonus;
        const pwrPts = bs.PWR + st.bonus;
        const enePts = bs.ENE + st.bonus;
        const melee = Math.round(strPts * sc.STR_scaling);
        const def = Math.round(resPts * sc.DEF_scaling);
        const maxHp = Math.round(20 + vitPts * sc.VIT_scaling * 20);
        const kiDmg = Math.round(pwrPts * sc.PWR_scaling);
        const maxKi = Math.round(100 + enePts * sc.ENE_scaling * 20);
        const hpReg = (curDoc.baseHp5 + vitPts * curDoc.hp5VitScaling).toFixed(1);
        return `
          <div class="er-prog-col">
            <div class="er-prog-col-title">${escapeHtml(st.title)}</div>
            <div class="er-prog-line"><span>Melee / Ki DMG</span><b>${melee} / ${kiDmg}</b></div>
            <div class="er-prog-line"><span>Defense</span><b>${def}</b></div>
            <div class="er-prog-line"><span>Max HP</span><b>${maxHp.toLocaleString()}</b></div>
            <div class="er-prog-line"><span>Max Ki</span><b>${maxKi.toLocaleString()}</b></div>
            <div class="er-prog-line"><span>HP Regen / 5s</span><b>+${hpReg}</b></div>
          </div>
        `;
      }).join("");
    };

    // Bind Color Pickers (Tab 1 + Tab 2)
    ER_COLOR_PAIRS.forEach(([pickId, hexId]) => {
      const p = el(pickId);
      const h = el(hexId);
      if (!p || !h) return;
      p.addEventListener("input", () => {
        h.value = p.value.toUpperCase();
        if (pickId === "erAuraColor") updateLiveAura3DPreview();
        else scheduleEr3dRebuild();
      });
      h.addEventListener("input", () => {
        const v = h.value.trim();
        const norm = !v.startsWith("#") && /^[0-9A-Fa-f]{6}$/.test(v) ? `#${v}` : v;
        if (/^#[0-9A-Fa-f]{6}$/.test(norm)) p.value = norm;
        if (hexId === "erAuraColorHex") updateLiveAura3DPreview();
        else scheduleEr3dRebuild();
      });
    });

    A3D_COLOR_PAIRS.forEach(([pickId, hexId]) => {
      const p = el(pickId);
      const h = el(hexId);
      if (!p || !h) return;
      p.addEventListener("input", () => {
        h.value = p.value.toUpperCase();
        updateLiveAura3DPreview();
      });
      h.addEventListener("input", () => {
        const v = h.value.trim();
        const norm = !v.startsWith("#") && /^[0-9A-Fa-f]{6}$/.test(v) ? `#${v}` : v;
        if (/^#[0-9A-Fa-f]{6}$/.test(norm)) p.value = norm;
        updateLiveAura3DPreview();
      });
    });

    modal.querySelectorAll(".er-clear-col").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = el(btn.dataset.clear);
        if (target) target.value = "";
        updateLiveAura3DPreview();
      });
    });

    // Bind all Tab 2 range sliders <-> number inputs (60 FPS live aura shader update!)
    modal.querySelectorAll(".er-range[data-sync]").forEach((rng) => {
      const num = el(rng.dataset.sync);
      if (!num) return;
      rng.addEventListener("input", () => {
        num.value = rng.value;
        updateLiveAura3DPreview();
      });
      num.addEventListener("input", () => {
        rng.value = num.value;
        updateLiveAura3DPreview();
      });
    });

    // Bind 6 one-click Aura 3D Presets
    modal.querySelectorAll(".er-aura-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = AURA3D_PRESETS[btn.dataset.preset];
        if (!p) return;
        applyAura3DStyleToDOM(p);
        updateLiveAura3DPreview();
        showToast(tr(`Aura preset '${btn.textContent}' applied to preview!`, `Preset de aura '${btn.textContent}' aplicado no preview!`));
      });
    });

    // Bind Scale quick presets
    modal.querySelectorAll(".er-scale-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sc = btn.dataset.scale || "0.9375";
        if (el("erScaleX")) el("erScaleX").value = sc;
        if (el("erScaleY")) el("erScaleY").value = sc;
        if (el("erScaleZ")) el("erScaleZ").value = sc;
        scheduleEr3dRebuild();
      });
    });

    // Bind Racial Skill select <-> custom input
    el("erRacialSkillSelect")?.addEventListener("change", () => {
      const v = el("erRacialSkillSelect").value;
      if (el("erRacialSkill")) el("erRacialSkill").value = v;
      updateRacialSkillDescription(v);
    });
    el("erRacialSkill")?.addEventListener("input", () => {
      updateRacialSkillDescription(el("erRacialSkill").value);
    });

    // Rebuild 3D preview when visual character fields change
    ["erCustomModel", "erHasTail", "erHairType", "erBodyType", "erEyesType", "erScaleX", "erScaleY", "erScaleZ"].forEach((id) => {
      el(id)?.addEventListener("change", scheduleEr3dRebuild);
      el(id)?.addEventListener("input", scheduleEr3dRebuild);
    });

    // Live Stats Simulator updates on any Tab 3 input
    [
      "erStatSTR", "erStatSKP", "erStatRES", "erStatVIT", "erStatPWR", "erStatENE",
      "erScaleSTR", "erScaleSKP", "erScaleSTM", "erScaleDEF", "erScaleDEFMax",
      "erScaleVIT", "erScaleVITMax", "erScalePWR", "erScaleENE",
      "erBaseHp5", "erHp5Vit", "erBaseEp5", "erEp5Ene", "erBaseSp5", "erSp5Stm",
      "erTpCostMult", "erTpGainMult",
    ].forEach((id) => {
      el(id)?.addEventListener("input", updateRaceStatsSimulator);
    });

    // Copy Baseline race stats buttons
    modal.querySelectorAll(".er-copy-stats-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const src = btn.dataset.src;
        const srcRace = state.catalog?.racas?.[src];
        const srcCls = srcRace?.stats?.classes?.race || srcRace?.stats?.classes?.warrior || srcRace?.stats;
        if (!srcCls || !srcCls.statScaling) {
          showToast(tr(`Race '${src}' stats not found in this modpack.`, `Status da raça '${src}' não encontrados neste modpack.`), true);
          return;
        }
        _erStatsDoc = {
          ...(_erStatsDoc || {}),
          classes: {
            ...(_erStatsDoc?.classes || {}),
            [_erCurrentClass || "race"]: JSON.parse(JSON.stringify(srcCls)),
          },
        };
        populateStatsClassFields(_erCurrentClass || "race");
        showToast(tr(`Copied base stats & scaling from ${src}!`, `Status e scalings copiados de ${src}!`));
      });
    });

    const applyAura3DStyleToDOM = (a3d) => {
      const sz = Array.isArray(a3d.size) && a3d.size.length >= 3 ? a3d.size : [1.1, 1.17, 1.02];
      if (el("erA3dSizeX")) el("erA3dSizeX").value = sz[0];
      if (el("erA3dSizeY")) el("erA3dSizeY").value = sz[1];
      if (el("erA3dSizeZ")) el("erA3dSizeZ").value = sz[2];
      if (el("erA3dFlamePeaks")) el("erA3dFlamePeaks").value = a3d.flamePeaks ?? 12;
      if (el("erA3dWaveFreq")) el("erA3dWaveFreq").value = a3d.waveFrequency ?? 2.0;
      if (el("erA3dWaveSpeed")) el("erA3dWaveSpeed").value = a3d.waveSpeed ?? 5.0;
      if (el("erA3dWaveAmp")) el("erA3dWaveAmp").value = a3d.waveAmplitude ?? 0.75;
      if (el("erA3dNoiseDetail")) el("erA3dNoiseDetail").value = a3d.noiseDetail ?? 0.1;
      if (el("erA3dUpwardBias")) el("erA3dUpwardBias").value = a3d.upwardBias ?? 0.54;
      if (el("erA3dCoreAlpha")) el("erA3dCoreAlpha").value = a3d.coreAlpha ?? 0.05;
      if (el("erA3dRimAlpha")) el("erA3dRimAlpha").value = a3d.rimAlpha ?? 1.0;
      if (el("erA3dRimPower")) el("erA3dRimPower").value = a3d.rimPower ?? 4.0;
      if (el("erA3dRimThreshold")) el("erA3dRimThreshold").value = a3d.rimThreshold ?? 0.05;
      if (el("erA3dBloom")) el("erA3dBloom").value = a3d.bloomIntensity ?? 1.0;
      if (el("erA3dBandStart")) el("erA3dBandStart").value = a3d.bandStart ?? 0.5;
      if (el("erA3dSpikeDensity")) el("erA3dSpikeDensity").value = a3d.spikeDensity ?? 32;
      if (el("erA3dSpikeBurst")) el("erA3dSpikeBurst").value = a3d.spikeBurstRate ?? 3.0;
      if (el("erA3dSpikeRarity")) el("erA3dSpikeRarity").value = a3d.spikeRarity ?? 3.0;

      const cMap = [
        ["erA3dCoreColorPick", "erA3dCoreColor", a3d.coreColor || "", "#FFFFFF"],
        ["erA3dRimColorPick", "erA3dRimColor", a3d.rimColor || "", "#38BDF8"],
        ["erA3dNoiseColorPick", "erA3dNoiseColor", a3d.noiseColor || "", "#7DD3FC"],
        ["erA3dSecondBorderPick", "erA3dSecondBorder", a3d.secondBorderColor || "", "#A855F7"],
      ];
      cMap.forEach(([pkId, hxId, val, fb]) => {
        if (el(hxId)) el(hxId).value = val;
        if (el(pkId)) el(pkId).value = /^#[0-9A-Fa-f]{6}$/.test(val) ? val : fb;
      });
      syncAllAuraSlidersFromNumbers();
    };

    const syncErVanillaLock = () => {
      const useV = Boolean(el("erUseVanillaSkin")?.checked);
      const inp = el("erCustomModel");
      const btn = el("btnErPickModel");
      const box = el("erModelSection");
      const hint = el("erVanillaLockHint");
      if (useV) {
        if (inp && inp.value.trim()) _erLastCustomModel = inp.value.trim();
        if (inp) {
          inp.value = "";
          inp.disabled = true;
        }
        if (btn) btn.disabled = true;
        if (box) box.style.opacity = "0.62";
        if (hint) hint.style.display = "block";
      } else {
        if (inp) {
          inp.disabled = false;
          if (!inp.value && _erLastCustomModel) inp.value = _erLastCustomModel;
        }
        if (btn) btn.disabled = false;
        if (box) box.style.opacity = "1";
        if (hint) hint.style.display = "none";
      }
      scheduleEr3dRebuild();
    };
    el("erUseVanillaSkin")?.addEventListener("change", syncErVanillaLock);

    const setErBackupBadge = (bStatus, modpackConnected) => {
      const badge = el("editRaceBackupBadge");
      const restoreBtn = el("btnRestoreRaceBackup");
      const backupBtn = el("btnBackupRaceNow");
      if (backupBtn) backupBtn.disabled = !modpackConnected;
      if (bStatus?.has_backup) {
        if (badge) {
          badge.textContent = tr(`Backup: ${bStatus.backup_time}`, `Backup: ${bStatus.backup_time}`);
          badge.style.background = "rgba(16,185,129,0.2)";
          badge.style.color = "#6EE7B7";
        }
        if (restoreBtn) restoreBtn.disabled = !modpackConnected;
      } else {
        if (badge) {
          badge.textContent = modpackConnected
            ? tr("Auto-backup on first save", "Auto-backup ao salvar")
            : tr("JSON mode (no modpack)", "Modo JSON (sem modpack)");
          badge.style.background = "rgba(148,163,184,0.16)";
          badge.style.color = "#94A3B8";
        }
        if (restoreBtn) restoreBtn.disabled = true;
      }
    };

    const populateStatsClassFields = (clsKey) => {
      _erCurrentClass = clsKey || "race";
      const classes = _erStatsDoc?.classes || { race: _erStatsDoc || {} };
      const cdoc = classes[_erCurrentClass] || {};
      const bs = cdoc.baseStats || {};
      const sc = cdoc.statScaling || {};
      if (el("erStatSTR")) el("erStatSTR").value = bs.STR ?? 5;
      if (el("erStatSKP")) el("erStatSKP").value = bs.SKP ?? 3;
      if (el("erStatRES")) el("erStatRES").value = bs.RES ?? 2;
      if (el("erStatVIT")) el("erStatVIT").value = bs.VIT ?? 1;
      if (el("erStatPWR")) el("erStatPWR").value = bs.PWR ?? 1;
      if (el("erStatENE")) el("erStatENE").value = bs.ENE ?? 1;

      if (el("erScaleSTR")) el("erScaleSTR").value = sc.STR_scaling ?? 0.65;
      if (el("erScaleSKP")) el("erScaleSKP").value = sc.SKP_scaling ?? 0.9;
      if (el("erScaleSTM")) el("erScaleSTM").value = sc.STM_scaling ?? 1.1;
      if (el("erScaleDEF")) el("erScaleDEF").value = sc.DEF_scaling ?? 0.6;
      if (el("erScaleDEFMax")) el("erScaleDEFMax").value = sc.DEF_scaling_max ?? 1.2;
      if (el("erScaleVIT")) el("erScaleVIT").value = sc.VIT_scaling ?? 0.95;
      if (el("erScaleVITMax")) el("erScaleVITMax").value = sc.VIT_scaling_max ?? 3.8;
      if (el("erScalePWR")) el("erScalePWR").value = sc.PWR_scaling ?? 0.6;
      if (el("erScaleENE")) el("erScaleENE").value = sc.ENE_scaling ?? 1.0;

      if (el("erBaseHp5")) el("erBaseHp5").value = cdoc.baseHp5 ?? 1.25;
      if (el("erHp5Vit")) el("erHp5Vit").value = cdoc.hp5VitScaling ?? 0.04;
      if (el("erBaseEp5")) el("erBaseEp5").value = cdoc.baseEp5 ?? 4.75;
      if (el("erEp5Ene")) el("erEp5Ene").value = cdoc.ep5EneScaling ?? 0.095;
      if (el("erBaseSp5")) el("erBaseSp5").value = cdoc.baseSp5 ?? 11.75;
      if (el("erSp5Stm")) el("erSp5Stm").value = cdoc.sp5StmScaling ?? 0.11;
      if (el("erTpCostMult")) el("erTpCostMult").value = cdoc.tpCostMultiplier ?? 1.0;
      if (el("erTpGainMult")) el("erTpGainMult").value = cdoc.tpGainMultiplier ?? 1.0;
      updateRaceStatsSimulator();
    };

    const loadRaceIntoModal = async (raceId) => {
      if (!raceId) return;
      _erCurrentRaceId = raceId;
      try {
        const res = await apiPost("/api/race/get", { race_id: raceId });
        const defs = res.defaults || {};
        _erLastCustomModel = defs.custom_model || "";
        if (el("erCustomModel")) el("erCustomModel").value = defs.custom_model || "";
        if (el("erUseVanillaSkin")) el("erUseVanillaSkin").checked = Boolean(defs.use_vanilla_skin);
        if (el("erHasGender")) el("erHasGender").checked = defs.has_gender !== false;
        if (el("erHasTail")) el("erHasTail").checked = Boolean(defs.has_tail ?? defs.has_saiyan_tail);
        if (el("erIsLayered")) el("erIsLayered").checked = defs.is_layered !== false;
        if (el("erRacialSkill")) el("erRacialSkill").value = defs.racial_skill || "";
        populateRacialSkillSelect(defs.racial_skill || "");
        setSelectValSafe(el("erAuraType"), defs.aura_type || "kakarot", "Custom Aura");
        setSelectValSafe(el("erAuraType3D"), defs.aura_type_3d || "userPreference", "Custom 3D");
        if (el("erHeadBones")) {
          const hb = Array.isArray(defs.head_bones) ? defs.head_bones : ["hair"];
          el("erHeadBones").value = hb.join(", ");
        }
        const ms = Array.isArray(defs.default_model_scaling) && defs.default_model_scaling.length >= 3
          ? defs.default_model_scaling
          : [0.9375, 0.9375, 0.9375];
        if (el("erScaleX")) el("erScaleX").value = ms[0];
        if (el("erScaleY")) el("erScaleY").value = ms[1];
        if (el("erScaleZ")) el("erScaleZ").value = ms[2];

        const colorValues = [
          defs.cor_pele || defs.default_body_color || "#FFE0BD",
          defs.cor_pele_2 || defs.default_body_color_2 || "#D4A373",
          defs.cor_pele_3 || defs.default_body_color_3 || "#C68642",
          defs.hair_color || defs.default_hair_color || "#1A1A2E",
          defs.cor_olho_1 || defs.default_eye_1_color || "#00E5FF",
          defs.cor_olho_2 || defs.default_eye_2_color || "#00E5FF",
          defs.cor_aura || defs.default_aura_color || "#38BDF8",
        ];
        ER_COLOR_PAIRS.forEach(([pickId, hexId, fb], idx) => {
          const val = colorValues[idx] || fb;
          if (el(hexId)) el(hexId).value = val;
          if (el(pickId)) el(pickId).value = /^#[0-9A-Fa-f]{6}$/.test(val) ? val : fb;
        });

        setSelectValSafe(el("erBodyType"), defs.body_type ?? defs.default_body_type ?? 0, "Body Variant");
        setSelectValSafe(el("erHairType"), defs.hair_type ?? defs.default_hair_type ?? 1, "Hair Preset");
        setSelectValSafe(el("erEyesType"), defs.eyes_type ?? defs.default_eyes_type ?? 0, "Eyes Style");
        setSelectValSafe(el("erNoseType"), defs.nose_type ?? defs.default_nose_type ?? 0, "Nose Style");
        setSelectValSafe(el("erMouthType"), defs.mouth_type ?? defs.default_mouth_type ?? 0, "Mouth Style");
        setSelectValSafe(el("erTattooType"), defs.tattoo_type ?? defs.default_tattoo_type ?? 0, "Mark/Tattoo");

        // Aura 3D Style
        const a3d = defs.aura_3d_style && typeof defs.aura_3d_style === "object" ? defs.aura_3d_style : {};
        applyAura3DStyleToDOM(a3d);

        // Stats.json
        _erStatsDoc = res.stats && typeof res.stats === "object" ? res.stats : {};
        const clsSel = el("erStatsClassSelect");
        const classKeys = Object.keys(_erStatsDoc.classes || {});
        const effectiveKeys = classKeys.length > 0 ? classKeys : ["race"];
        if (clsSel) {
          clsSel.innerHTML = effectiveKeys
            .map((ck) => `<option value="${escapeHtml(ck)}">${escapeHtml(ck)}</option>`)
            .join("");
          clsSel.value = effectiveKeys[0];
        }
        populateStatsClassFields(effectiveKeys[0]);
        syncErVanillaLock();
        setErBackupBadge(res.backup_status, res.modpack_connected);
        rebuildEr3dCharacterNow();
      } catch (err) {
        showToast(tr(`Failed to load race config: ${err.message}`, `Erro ao carregar raça: ${err.message}`), true);
      }
    };

    const closeEditRace = () => {
      modal.style.display = "none";
      stopEr3dLoop();
    };

    const openEditRace = async () => {
      const racas = state.catalog?.racas || {};
      const keys = Object.keys(racas).filter((rk) => !isRaceHiddenByDisabledAddons(rk, racas[rk]));
      if (keys.length === 0) {
        showToast(tr("No races loaded yet.", "Nenhuma raça carregada ainda."), true);
        return;
      }
      modal.style.display = "flex";
      startEr3dLoop();
      const sel = el("editRaceSelector");
      if (sel) {
        sel.innerHTML = keys
          .map((rk) => `<option value="${escapeHtml(rk)}">${escapeHtml(getRaceDisplayName(racas[rk], rk))} (${escapeHtml(rk)})</option>`)
          .join("");
        const preferred = (state.selectedRace && keys.includes(state.selectedRace)) ? state.selectedRace : keys[0];
        sel.value = preferred;
        await loadRaceIntoModal(preferred);
      }
    };

    el("btnOpenEditRace")?.addEventListener("click", openEditRace);
    el("btnCloseEditRaceHeader")?.addEventListener("click", closeEditRace);
    el("btnCancelEditRace")?.addEventListener("click", closeEditRace);
    el("editRaceSelector")?.addEventListener("change", (e) => loadRaceIntoModal(e.target.value));
    el("erStatsClassSelect")?.addEventListener("change", (e) => populateStatsClassFields(e.target.value));

    modal.querySelectorAll(".race-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        modal.querySelectorAll(".race-tab-btn").forEach((b) => b.classList.remove("active"));
        modal.querySelectorAll(".race-tab-panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        const t = btn.dataset.raceTab;
        if (t === "char") el("raceTabChar")?.classList.add("active");
        if (t === "aura3d") {
          el("raceTabAura3D")?.classList.add("active");
          er3d.auraVisible = true;
          el("btnErPrevAura")?.classList.add("active");
          if (el("btnErPrevAura")) el("btnErPrevAura").textContent = "Aura: ON";
          updateLiveAura3DPreview();
        }
        if (t === "stats") {
          el("raceTabStats")?.classList.add("active");
          updateRaceStatsSimulator();
        }
      });
    });

    el("btnErPickModel")?.addEventListener("click", () => {
      if (el("erUseVanillaSkin")?.checked) return;
      openModelPickerModal({
        targetRace: _erCurrentRaceId,
        currentModel: el("erCustomModel")?.value || "",
        onSelect: (chosen) => {
          if (el("erCustomModel")) el("erCustomModel").value = chosen;
          scheduleEr3dRebuild();
        },
      });
    });

    el("btnBackupRaceNow")?.addEventListener("click", async () => {
      if (!_erCurrentRaceId) return;
      try {
        const res = await apiPost("/api/race/backup", { race_id: _erCurrentRaceId, force: true });
        setErBackupBadge(res, true);
        showToast(tr(`Backup saved for race '${_erCurrentRaceId}'!`, `Backup salvo para a raça '${_erCurrentRaceId}'!`));
      } catch (err) {
        showToast(tr(`Backup error: ${err.message}`, `Erro ao salvar backup: ${err.message}`), true);
      }
    });

    el("btnRestoreRaceBackup")?.addEventListener("click", async () => {
      if (!_erCurrentRaceId) return;
      const ok = await showConfirmDialog({
        title: tr("Restore Race Backup", "Restaurar Backup da Raça"),
        message: tr(
          `Restore original character.json & stats.json for '${_erCurrentRaceId}'? Current race config edits will be replaced.`,
          `Restaurar character.json e stats.json originais de '${_erCurrentRaceId}'? As alterações atuais da raça serão substituídas.`
        ),
        confirmText: tr("Restore Backup", "Restaurar Backup"),
        danger: true,
      });
      if (!ok) return;
      try {
        const res = await apiPost("/api/race/restore", { race_id: _erCurrentRaceId });
        applyServerState(res);
        await loadRaceIntoModal(_erCurrentRaceId);
        showToast(tr(`Race '${_erCurrentRaceId}' restored from backup!`, `Raça '${_erCurrentRaceId}' restaurada do backup!`));
      } catch (err) {
        showToast(tr(`Restore error: ${err.message}`, `Erro ao restaurar: ${err.message}`), true);
      }
    });

    el("btnSaveEditRace")?.addEventListener("click", async () => {
      if (!_erCurrentRaceId) return;
      const payload = {
        race_id: _erCurrentRaceId,
        character: {
          custom_model: String(el("erCustomModel")?.value || "").trim(),
          use_vanilla_skin: Boolean(el("erUseVanillaSkin")?.checked),
          has_gender: Boolean(el("erHasGender")?.checked),
          has_tail: Boolean(el("erHasTail")?.checked),
          is_layered: Boolean(el("erIsLayered")?.checked),
          racial_skill: String(el("erRacialSkill")?.value || "").trim(),
          aura_type: String(el("erAuraType")?.value || "kakarot").trim() || "kakarot",
          aura_type_3d: el("erAuraType3D")?.value || "userPreference",
          head_bones: String(el("erHeadBones")?.value || "hair"),
          default_model_scaling: [
            parseFloat(el("erScaleX")?.value || "0.9375"),
            parseFloat(el("erScaleY")?.value || "0.9375"),
            parseFloat(el("erScaleZ")?.value || "0.9375"),
          ],
          cor_pele: el("erBodyColor1Hex")?.value || "#FFE0BD",
          cor_pele_2: el("erBodyColor2Hex")?.value || "#D4A373",
          cor_pele_3: el("erBodyColor3Hex")?.value || "#C68642",
          hair_color: el("erHairColorHex")?.value || "#1A1A2E",
          cor_olho_1: el("erEye1ColorHex")?.value || "#00E5FF",
          cor_olho_2: el("erEye2ColorHex")?.value || "#00E5FF",
          cor_aura: el("erAuraColorHex")?.value || "#38BDF8",
          body_type: parseInt(el("erBodyType")?.value || "0", 10),
          hair_type: parseInt(el("erHairType")?.value || "1", 10),
          eyes_type: parseInt(el("erEyesType")?.value || "0", 10),
          nose_type: parseInt(el("erNoseType")?.value || "0", 10),
          mouth_type: parseInt(el("erMouthType")?.value || "0", 10),
          tattoo_type: parseInt(el("erTattooType")?.value || "0", 10),
          aura_3d_style: readCurrentAura3DStyleFromDOM(),
        },
        stats: {
          class_key: _erCurrentClass || "race",
          baseStats: {
            STR: parseInt(el("erStatSTR")?.value || "5", 10),
            SKP: parseInt(el("erStatSKP")?.value || "3", 10),
            RES: parseInt(el("erStatRES")?.value || "2", 10),
            VIT: parseInt(el("erStatVIT")?.value || "1", 10),
            PWR: parseInt(el("erStatPWR")?.value || "1", 10),
            ENE: parseInt(el("erStatENE")?.value || "1", 10),
          },
          statScaling: {
            STR_scaling: parseFloat(el("erScaleSTR")?.value || "0.65"),
            SKP_scaling: parseFloat(el("erScaleSKP")?.value || "0.9"),
            STM_scaling: parseFloat(el("erScaleSTM")?.value || "1.1"),
            DEF_scaling: parseFloat(el("erScaleDEF")?.value || "0.6"),
            DEF_scaling_max: parseFloat(el("erScaleDEFMax")?.value || "1.2"),
            VIT_scaling: parseFloat(el("erScaleVIT")?.value || "0.95"),
            VIT_scaling_max: parseFloat(el("erScaleVITMax")?.value || "3.8"),
            PWR_scaling: parseFloat(el("erScalePWR")?.value || "0.6"),
            ENE_scaling: parseFloat(el("erScaleENE")?.value || "1.0"),
          },
          baseHp5: parseFloat(el("erBaseHp5")?.value || "1.25"),
          hp5VitScaling: parseFloat(el("erHp5Vit")?.value || "0.04"),
          baseEp5: parseFloat(el("erBaseEp5")?.value || "4.75"),
          ep5EneScaling: parseFloat(el("erEp5Ene")?.value || "0.095"),
          baseSp5: parseFloat(el("erBaseSp5")?.value || "11.75"),
          sp5StmScaling: parseFloat(el("erSp5Stm")?.value || "0.11"),
          tpCostMultiplier: parseFloat(el("erTpCostMult")?.value || "1.0"),
          tpGainMultiplier: parseFloat(el("erTpGainMult")?.value || "1.0"),
        },
      };
      try {
        await flushPendingFormUpdate();
        const res = await apiPost("/api/race/update", payload);
        closeEditRace();
        applyServerState(res);
        showToast(tr(
          `Race '${_erCurrentRaceId}' config updated! Click Apply to write character.json & stats.json to the modpack.`,
          `Configuração da raça '${_erCurrentRaceId}' atualizada! Clique em Aplicar para gravar character.json e stats.json no modpack.`
        ));
      } catch (err) {
        showToast(tr(`Save race error: ${err.message}`, `Erro ao salvar raça: ${err.message}`), true);
      }
    });
  }

  // ---- Form Line Generator Modal (2-10 Stages + Color Gradient) ----
  function initLineGenModal() {
    const modal = el("lineGenModal");
    if (!modal) return;
    const ROMANS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

    const lerpHex = (hexA, hexB, t) => {
      const parse = (h, fb) => {
        const clean = String(h || "").replace("#", "");
        if (clean.length === 6) {
          return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
        }
        return fb;
      };
      const a = parse(hexA, [56, 189, 248]);
      const b = parse(hexB, a);
      const r = Math.round(a[0] + (b[0] - a[0]) * t);
      const g = Math.round(a[1] + (b[1] - a[1]) * t);
      const bl = Math.round(a[2] + (b[2] - a[2]) * t);
      return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    };

    const collectLineGenPayload = () => ({
      race: el("lgRaceSelect")?.value || "saiyan",
      tree_name: String(el("lgTreeName")?.value || "customline.json").trim(),
      line_prefix: String(el("lgPrefix")?.value || "Power").trim() || "Power",
      stages_count: Math.max(2, Math.min(10, parseInt(el("lgStagesCount")?.value || "5", 10) || 5)),
      start_skill_level: Math.max(1, parseInt(el("lgStartLevel")?.value || "1", 10) || 1),
      stage_names: String(el("lgCustomNames")?.value || "").trim(),
      start_mult: parseFloat(el("lgStartMult")?.value || "1.8") || 1.8,
      mult_growth: parseFloat(el("lgMultGrowth")?.value || "1.45") || 1.45,
      curve_mode: el("lgCurveMode")?.value || "exponential",
      start_tp: parseInt(el("lgStartTp")?.value || "3500", 10) || 0,
      tp_growth: parseFloat(el("lgTpGrowth")?.value || "2.1") || 2.1,
      def_ratio: parseFloat(el("lgDefRatio")?.value || "0.85") || 0.85,
      start_ki_drain: parseFloat(el("lgStartDrain")?.value || "0.05") || 0,
      drain_growth: parseFloat(el("lgDrainGrowth")?.value || "1.35") || 1.35,
      lightning_from_stage: parseInt(el("lgLightFrom")?.value || "3", 10) || 0,
      start_aura_color: el("lgStartAura")?.value || "#38BDF8",
      end_aura_color: el("lgEndAura")?.value || "#EC4899",
      start_hair_color: el("lgStartHair")?.value || "#67E8F9",
      end_hair_color: el("lgEndHair")?.value || "#F472B6",
      hair_type: el("lgHairType")?.value || "ssj1",
      scale_start: parseFloat(el("lgScaleStart")?.value || "0.94") || 0.94,
      scale_end: parseFloat(el("lgScaleEnd")?.value || "1.05") || 1.05,
      chain_requisites: Boolean(el("lgChainReqs")?.checked ?? true),
      replace_existing_tree: Boolean(el("lgReplaceTree")?.checked),
    });

    const renderPreview = () => {
      const list = el("lgPreviewList");
      const badge = el("lgPreviewBadge");
      if (!list) return;
      const p = collectLineGenPayload();
      const customNames = p.stage_names ? p.stage_names.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean) : [];
      if (badge) badge.textContent = tr(`${p.stages_count} stages`, `${p.stages_count} estágios`);

      const rows = [];
      for (let i = 0; i < p.stages_count; i++) {
        const t = p.stages_count > 1 ? i / (p.stages_count - 1) : 0;
        const name = customNames[i] || `${p.line_prefix} ${ROMANS[i] || i + 1}`;
        const strM = p.curve_mode === "linear"
          ? (p.start_mult + Math.max(0.1, p.start_mult * (p.mult_growth - 1.0)) * i)
          : (p.start_mult * Math.pow(p.mult_growth, i));
        const tp = p.start_tp > 0 ? Math.max(50, Math.round((p.start_tp * Math.pow(p.tp_growth, i)) / 50) * 50) : 0;
        const drain = p.start_ki_drain * Math.pow(p.drain_growth, i);
        const aura = safeCssHexColor(lerpHex(p.start_aura_color, p.end_aura_color, t), "#FFE600");
        const hair = safeCssHexColor(lerpHex(p.start_hair_color, p.end_hair_color, t), "#FFE600");
        const sc = p.scale_start + (p.scale_end - p.scale_start) * t;
        const sparks = p.lightning_from_stage > 0 && (i + 1) >= p.lightning_from_stage;
        const stageNum = Math.trunc(Number(p.start_skill_level) || 1) + i;
        rows.push(`
          <div class="line-gen-stage-row" style="border-left:3px solid ${escapeHtml(aura)};">
            <div class="line-gen-stage-meta">
              <div class="line-gen-stage-name">#${stageNum} · ${escapeHtml(name)}</div>
              <div class="line-gen-stage-stats">
                <span class="badge badge-bp">${strM.toFixed(2)}x BP</span>
                ${tp > 0 ? `<span class="staging-tp-pill">${escapeHtml(_formatCompactTp(tp))}</span>` : ""}
                <span class="text-xs text-muted">${drain.toFixed(2)} Ki/s</span>
                <span class="text-xs text-muted">${sc.toFixed(2)}×</span>
                ${sparks ? `<span class="badge" style="background:rgba(56,189,248,0.18); color:#7DD3FC; font-size:9px;">⚡</span>` : ""}
              </div>
            </div>
            <div class="staging-color-chips">
              <span class="color-chip" style="background:${escapeHtml(aura)};" title="Aura ${escapeHtml(aura)}"></span>
              <span class="color-chip" style="background:${escapeHtml(hair)};" title="Hair ${escapeHtml(hair)}"></span>
            </div>
          </div>
        `);
      }
      list.innerHTML = rows.join("");
    };

    const openLineGen = () => {
      const sel = el("lgRaceSelect");
      if (sel && state.catalog) {
        const racas = state.catalog.racas || {};
        const visibleRaces = Object.entries(racas).filter(([rk, ro]) => !isRaceHiddenByDisabledAddons(rk, ro));
        const opts = visibleRaces.map(
          ([rk, ro]) => `<option value="${escapeHtml(rk)}">${escapeHtml(getRaceDisplayName(ro, rk))}</option>`
        );
        opts.push(`<option value="universal">${escapeHtml(tr("Universal & Stack", "Universal & Stack"))}</option>`);
        sel.innerHTML = opts.join("");
        if (state.selectedRace && (state.selectedRace === "universal" || visibleRaces.some(([rk]) => rk === state.selectedRace))) {
          sel.value = state.selectedRace;
        }
      }
      renderPreview();
      modal.style.display = "flex";
    };

    el("btnOpenLineGen")?.addEventListener("click", openLineGen);
    el("btnCloseLineGenHeader")?.addEventListener("click", () => (modal.style.display = "none"));
    el("btnCancelLineGen")?.addEventListener("click", () => (modal.style.display = "none"));

    modal.querySelectorAll("input, select").forEach((ctrl) => {
      ctrl.addEventListener("input", renderPreview);
      ctrl.addEventListener("change", renderPreview);
    });

    el("btnConfirmLineGen")?.addEventListener("click", async () => {
      const payload = collectLineGenPayload();
      try {
        await flushPendingFormUpdate();
        const res = await apiPost("/api/form/generate-line", payload);
        modal.style.display = "none";
        applyServerState(res);
        if (res.first_form_id && res.tree) {
          selectForm(payload.race, res.tree, res.first_form_id);
        }
        showToast(tr(
          `Generated ${res.created_count} transformation stage(s) in ${payload.race} / ${res.tree}.json!`,
          `${res.created_count} estágios gerados em ${payload.race} / ${res.tree}.json!`
        ));
      } catch (err) {
        showToast(tr(`Line Generator error: ${err.message}`, `Erro ao gerar linha: ${err.message}`), true);
      }
    });
  }

  // ---- Simulator Stack Form Picker Modal ----
  function _isUniversalFormStackable(f) {
    return (f?.drenos?.acumulavel ?? true) !== false;
  }

  function getEffectiveSimStackForm() {
    if (state.selectedSimStack) return state.selectedSimStack;
    const univ = state.catalog?.formas_universais_e_stack || {};
    // Auto-select Kaioken (first available visible, stackable, compatible form) as sensible fallback
    for (const [gKey, gObj] of Object.entries(univ)) {
      const forms = (gObj.formas || []).filter(
        (f) => !isFormHiddenByDisabledAddons(f) && _isUniversalFormStackable(f) && !isStackFormIncompatibleWithActive(gKey, f.id)
      );
      if (gKey.toLowerCase().includes("kaioken") && forms.length > 0) {
        const f = forms[0];
        return {
          groupKey: gKey,
          formId: f.id,
          name: f.nome || f.id,
          mults: f.multiplicadores_detalhados || {},
          drains: f.drenos || {},
          stackable: true,
        };
      }
    }
    for (const [gKey, gObj] of Object.entries(univ)) {
      const forms = (gObj.formas || []).filter(
        (f) => !isFormHiddenByDisabledAddons(f) && _isUniversalFormStackable(f) && !isStackFormIncompatibleWithActive(gKey, f.id)
      );
      if (forms.length > 0) {
        const f = forms[0];
        return {
          groupKey: gKey,
          formId: f.id,
          name: f.nome || f.id,
          mults: f.multiplicadores_detalhados || {},
          drains: f.drenos || {},
          stackable: true,
        };
      }
    }
    return null;
  }

  function renderSimStackList() {
    const box = el("simStackList");
    if (!box) return;
    const q = String(el("simStackSearch")?.value || "").trim();
    const univ = state.catalog?.formas_universais_e_stack || {};
    const mainFormStackable = Boolean(el("chkStackable")?.checked ?? true);
    box.innerHTML = "";
    let count = 0;

    if (!mainFormStackable) {
      const banner = document.createElement("div");
      banner.className = "sb-warning-banner";
      banner.style.marginBottom = "8px";
      banner.textContent = tr(
        "The active form has formStackable = false — overlays cannot stack onto it in-game.",
        "A forma ativa está com formStackable = false — overlays não podem empilhar sobre ela in-game."
      );
      box.appendChild(banner);
    }

    Object.entries(univ).forEach(([gKey, gObj]) => {
      const forms = (gObj.formas || []).filter((f) => {
        if (isFormHiddenByDisabledAddons(f)) return false;
        if (!q) return true;
        return matchesSearchQuery(`${f.nome || ""} ${f.id || ""} ${gKey} ${gObj.arquivo || ""}`, q);
      });
      if (forms.length === 0) return;

      const title = document.createElement("div");
      title.className = "sim-stack-group-title";
      title.textContent = `${gKey} (${gObj.arquivo || `${gKey}.json`})`;
      box.appendChild(title);

      forms.forEach((f) => {
        count += 1;
        const m = f.multiplicadores_detalhados || {};
        const d = f.drenos || {};
        const isStackableOverlay = _isUniversalFormStackable(f);
        const isIncompat = isStackFormIncompatibleWithActive(gKey, f.id);
        const isBlocked = !isStackableOverlay || isIncompat || !mainFormStackable;
        let blockLabel = "";
        if (!isStackableOverlay) blockLabel = tr("Non-Stackable", "Não Acumulável");
        else if (isIncompat) blockLabel = tr("Incompatible", "Incompatível");
        else if (!mainFormStackable) blockLabel = tr("Main Form Locked", "Forma Principal Bloqueada");

        const isSel = state.selectedSimStack && state.selectedSimStack.groupKey === gKey && state.selectedSimStack.formId === f.id;
        const row = document.createElement("div");
        row.className = "sim-stack-item" + (isSel ? " selected" : "") + (isBlocked ? " disabled" : "");
        row.innerHTML = `
          <div>
            <div style="font-size:12px; font-weight:700; color:#F1F5F9;">${escapeHtml(f.nome || f.id)}${blockLabel ? `<span class="sim-stack-block-tag">${escapeHtml(blockLabel)}</span>` : ""}</div>
            <div class="text-xs text-muted">STR ${Number(m.forca_str ?? 1).toFixed(2)}x · PWR ${Number(m.poder_ki_pwr ?? 1).toFixed(2)}x · DEF ${Number(m.defesa_def ?? 1).toFixed(2)}x</div>
          </div>
          <div style="text-align:right;">
            <span class="badge badge-bp">${escapeHtml(f.multiplicador_bp || `${Number(m.forca_str ?? 1).toFixed(2)}x`)}</span>
            <div class="text-xs text-muted" style="margin-top:2px;">Ki ${Number(d.energia_ki ?? 0).toFixed(2)}/s · HP ${Number(d.vida ?? 0).toFixed(2)}/s</div>
          </div>
        `;
        row.addEventListener("click", () => {
          if (isBlocked) {
            showToast(tr(
              `Cannot stack ${f.nome || f.id}: ${blockLabel}.`,
              `Não é possível empilhar ${f.nome || f.id}: ${blockLabel}.`
            ), true);
            return;
          }
          state.selectedSimStack = {
            groupKey: gKey,
            formId: f.id,
            name: f.nome || f.id,
            mults: m,
            drains: d,
            stackable: true,
          };
          if (el("chkSimStackActive")) el("chkSimStackActive").checked = true;
          el("simStackModal").style.display = "none";
          recalculateStatsAndBars();
          showToast(tr(`Testing with Stack: ${f.nome || f.id}`, `Testando com Stack: ${f.nome || f.id}`));
        });
        box.appendChild(row);
      });
    });

    if (count === 0) {
      box.innerHTML = `<div class="text-xs text-muted" style="text-align:center; padding:20px;">${tr("No stack/universal forms available in this catalog.", "Nenhuma forma universal/stack disponível neste catálogo.")}</div>`;
    }
  }

  function initSimStackModal() {
    const modal = el("simStackModal");
    if (!modal) return;
    el("btnOpenSimStackModal")?.addEventListener("click", () => {
      if (el("simStackSearch")) el("simStackSearch").value = "";
      renderSimStackList();
      modal.style.display = "flex";
    });
    el("btnCloseSimStackHeader")?.addEventListener("click", () => (modal.style.display = "none"));
    el("btnCloseSimStack")?.addEventListener("click", () => (modal.style.display = "none"));
    el("simStackSearch")?.addEventListener("input", renderSimStackList);
    el("btnSimStackClear")?.addEventListener("click", () => {
      state.selectedSimStack = null;
      if (el("chkSimStackActive")) el("chkSimStackActive").checked = false;
      modal.style.display = "none";
      recalculateStatsAndBars();
    });
  }

  // ---- Connect Modpack After JSON Import Popup (Send to Staging Dock) ----
  let _pendingConnectCtx = { dmzPath: "", jsonPath: "" };

  function openConnectModpackModal(dmzPath, jsonPath, preview) {
    const modal = el("connectModpackModal");
    if (!modal) return;
    _pendingConnectCtx = { dmzPath, jsonPath };
    const sum = el("connectModpackSummary");
    if (sum) {
      sum.innerHTML = tr(
        `Detected <b>${preview.total_imported}</b> form(s) in your current JSON table compared to this Modpack:<br/>` +
        `<span style="color:#34D399; font-weight:700;">${preview.total_new} new</span> · ` +
        `<span style="color:#FBBF24; font-weight:700;">${preview.total_modified} modified</span> · ` +
        `<span style="color:#94A3B8;">${preview.total_identical} identical</span>`,
        `Detectamos <b>${preview.total_imported}</b> forma(s) na sua tabela JSON atual em comparação com este Modpack:<br/>` +
        `<span style="color:#34D399; font-weight:700;">${preview.total_new} nova(s)</span> · ` +
        `<span style="color:#FBBF24; font-weight:700;">${preview.total_modified} diferente(s)</span> · ` +
        `<span style="color:#94A3B8;">${preview.total_identical} idêntica(s)</span>`
      );
    }
    if (el("connectDiffOnlyHint")) {
      el("connectDiffOnlyHint").textContent = tr(
        `Sends ${preview.total_diff} new/modified form(s) to the Staging Dock (skips ${preview.total_identical} identical).`,
        `Envia ${preview.total_diff} forma(s) nova(s)/diferente(s) para a Gaveta (ignora ${preview.total_identical} idêntica(s)).`
      );
    }
    if (el("connectAllHint")) {
      el("connectAllHint").textContent = tr(
        `Sends all ${preview.total_imported} form(s) to the Staging Dock so you decide what to allocate or clear.`,
        `Envia todas as ${preview.total_imported} forma(s) para a Gaveta para você decidir o que alocar ou limpar.`
      );
    }
    modal.style.display = "flex";
  }

  async function executeConnectModpackChoice(stageMode) {
    const modal = el("connectModpackModal");
    try {
      await withLoadingOverlay(
        tr("Connecting Modpack...", "Conectando Modpack..."),
        tr("Loading live modpack and organizing Staging Dock...", "Carregando modpack vivo e organizando a Gaveta..."),
        async () => {
          const res = await apiPost("/api/settings", {
            dmz_config_dir: _pendingConnectCtx.dmzPath,
            desktop_json_path: _pendingConnectCtx.jsonPath,
            stage_mode: stageMode,
          });
          if (modal) modal.style.display = "none";
          applyServerState(res);
          const stagedCount = res.staged_from_import_count || 0;
          if (stagedCount > 0) {
            setStagingDockOpen(true);
            showToast(tr(
              `Modpack loaded! ${stagedCount} imported form(s) moved to Staging Dock.`,
              `Modpack carregado! ${stagedCount} forma(s) importada(s) enviada(s) para a Gaveta.`
            ));
          } else {
            showToast(tr("Modpack connected cleanly!", "Modpack conectado com sucesso!"));
          }
        }
      );
    } catch (err) {
      showToast(tr(`Connection failed: ${err.message}`, `Erro ao conectar: ${err.message}`), true);
    }
  }

  function initConnectModpackModal() {
    el("btnCloseConnectModalHeader")?.addEventListener("click", () => (el("connectModpackModal").style.display = "none"));
    el("btnConnectStageDiffOnly")?.addEventListener("click", () => executeConnectModpackChoice("diff_only"));
    el("btnConnectStageAll")?.addEventListener("click", () => executeConnectModpackChoice("all"));
    el("btnConnectDiscard")?.addEventListener("click", () => executeConnectModpackChoice("discard"));
  }

  // ---- Visual Drag & Drop Choice Modal (Staging Card -> Existing Form) ----
  let _visualDropCtx = null;

  function openVisualDropModal(dragData, raceKey, treeKey, treeFile, targetForm) {
    const modal = el("visualDropModal");
    if (!modal) return;
    _visualDropCtx = { dragData, raceKey, treeKey, treeFile, targetForm };
    if (el("visualDropDesc")) {
      el("visualDropDesc").innerHTML = tr(
        `Dropped <b>${escapeHtml(dragData.formName || dragData.formId)}</b> onto <b>${escapeHtml(targetForm.nome || targetForm.id)}</b> (${escapeHtml(raceKey)} / ${escapeHtml(treeFile)}).`,
        `Você soltou <b>${escapeHtml(dragData.formName || dragData.formId)}</b> sobre <b>${escapeHtml(targetForm.nome || targetForm.id)}</b> (${escapeHtml(raceKey)} / ${escapeHtml(treeFile)}).`
      );
    }
    modal.style.display = "flex";
  }

  async function runVisualDropAction(strategy) {
    if (!_visualDropCtx) return;
    const { dragData, raceKey, treeKey, treeFile, targetForm } = _visualDropCtx;
    const body = {
      staging_id: dragData.stagingId,
      id: dragData.formId || dragData.stagingId,
      race: raceKey,
      tree: treeKey,
      tree_filename: treeFile,
      target_form_id: targetForm.id,
      conflict_strategy: strategy,
    };
    if (strategy === "merge") {
      body.merge_sections = _collectMergeSections(".vdrop-merge-chk");
    }
    try {
      const res = await apiPost("/api/staging/allocate", body);
      el("visualDropModal").style.display = "none";
      _visualDropCtx = null;
      applyServerState(res);
      if (res.allocated_form?.id) {
        selectForm(raceKey, treeKey, res.allocated_form.id);
      }
      showToast(tr("Form visually allocated!", "Forma alocada visualmente!"));
    } catch (err) {
      showToast(`Erro ao alocar: ${err.message}`, true);
    }
  }

  function initVisualDropModal() {
    el("btnCloseVisualDropHeader")?.addEventListener("click", () => (el("visualDropModal").style.display = "none"));
    el("btnVisualDropCancel")?.addEventListener("click", () => (el("visualDropModal").style.display = "none"));
    el("btnVisualDropMerge")?.addEventListener("click", () => runVisualDropAction("merge"));
    el("btnVisualDropOverwrite")?.addEventListener("click", () => runVisualDropAction("overwrite"));
    el("btnVisualDropInsert")?.addEventListener("click", () => runVisualDropAction("rename"));
  }

  // ---- GitHub Update Checker ----
  async function checkGithubUpdates(force = false) {
    const pill = el("btnUpdateBadge");
    try {
      const res = await apiGet(`/api/check-update${force ? "?force=1" : ""}`);
      if (!res || !res.ok) return;
      state.updateInfo = res;
      if (pill) {
        if (res.update_available) {
          pill.classList.add("has-update");
          pill.textContent = `Update v${res.latest_version} ↗`;
          pill.title = tr(`New version v${res.latest_version} available on GitHub! Click to view.`, `Nova versão v${res.latest_version} disponível no GitHub! Clique para ver.`);
        } else {
          pill.classList.remove("has-update");
          pill.textContent = `v${res.current_version || state.appVersion}`;
          pill.title = res.offline
            ? tr("Offline — click to retry GitHub update check", "Offline — clique para verificar novamente no GitHub")
            : tr(`Up to date (v${res.current_version})`, `Atualizado (v${res.current_version})`);
        }
      }
    } catch {
      // silent offline fallback
    }
  }

  function openUpdateInfoModal() {
    const modal = el("updateInfoModal");
    if (!modal) return;
    const info = state.updateInfo || {
      current_version: state.appVersion,
      latest_version: state.appVersion,
      update_available: false,
      offline: false,
      release_notes: "",
      release_url: "https://github.com/FPGAMESBR/Capsule-Studio-DMZ/releases",
    };
    if (el("updateInfoTitle")) {
      el("updateInfoTitle").textContent = info.update_available
        ? tr(`New Update Available: v${info.latest_version}`, `Nova Atualização Disponível: v${info.latest_version}`)
        : tr(`Capsule Studio v${info.current_version} — Up to Date`, `Capsule Studio v${info.current_version} — Atualizado`);
    }
    if (el("updateInfoSubtitle")) {
      el("updateInfoSubtitle").textContent = info.offline
        ? tr("Could not reach GitHub right now (offline or rate-limited).", "Não foi possível consultar o GitHub agora (offline ou limite de taxa).")
        : tr(`Current: v${info.current_version} · Latest on GitHub: v${info.latest_version}`, `Atual: v${info.current_version} · Última no GitHub: v${info.latest_version}`);
    }
    if (el("updateInfoNotes")) {
      el("updateInfoNotes").innerHTML = info.release_notes
        ? renderMarkdownSafe(info.release_notes)
        : `<p>${escapeHtml(tr("Click 'Open on GitHub' to view full release notes and downloads.", "Clique em 'Abrir no GitHub' para ver as notas completas da release e downloads."))}</p>`;
    }
    modal.style.display = "flex";
  }

  // ---- v2.4.1 Polish: Loading Overlay, Live Sync Pill, Dark Confirm Modal, Floating Tooltips, Markdown, 2-Step Sagas & Batch Studio ----

  function setSyncingState(isSyncing) {
    const pill = el("statusSyncPill");
    if (pill) pill.style.display = isSyncing ? "inline-flex" : "none";
  }

  async function withLoadingOverlay(title, subtitle, asyncFn) {
    const ov = el("globalLoadingOverlay");
    if (el("globalLoadingTitle")) el("globalLoadingTitle").textContent = title || tr("Processing...", "Processando...");
    if (el("globalLoadingSub")) el("globalLoadingSub").textContent = subtitle || tr("Please wait — do not close Capsule Studio.", "Aguarde — não feche o Capsule Studio.");
    if (ov) ov.style.display = "flex";
    try {
      return await asyncFn();
    } finally {
      if (ov) ov.style.display = "none";
    }
  }

  let _confirmResolver = null;

  function showConfirmDialog({ title = "Confirm", message = "", confirmText = "Confirm", danger = false } = {}) {
    const modal = el("confirmModal");
    if (!modal) return Promise.resolve(true);
    if (el("confirmModalTitle")) el("confirmModalTitle").textContent = title;
    if (el("confirmModalMessage")) el("confirmModalMessage").textContent = message;
    const okBtn = el("btnConfirmModalOk");
    if (okBtn) {
      okBtn.textContent = confirmText;
      okBtn.className = danger ? "btn btn-danger" : "btn btn-primary";
    }
    modal.style.display = "flex";
    return new Promise((resolve) => {
      _confirmResolver = resolve;
    });
  }

  function initConfirmModal() {
    const closeWith = (val) => {
      const m = el("confirmModal");
      if (m) m.style.display = "none";
      const fn = _confirmResolver;
      _confirmResolver = null;
      if (typeof fn === "function") fn(val);
    };
    el("btnConfirmModalOk")?.addEventListener("click", () => closeWith(true));
    el("btnConfirmModalCancel")?.addEventListener("click", () => closeWith(false));
    el("btnCloseConfirmModalHeader")?.addEventListener("click", () => closeWith(false));
  }

  function initFloatingHelpTooltips() {
    const tipEl = el("floatingHelpTooltip");
    if (!tipEl) return;

    const showTip = (target) => {
      const txt =
        (state.language === "pt" && target?.getAttribute?.("data-tip-pt")) ||
        target?.getAttribute?.("data-tip");
      if (!txt) return;
      tipEl.textContent = txt;
      tipEl.style.left = "0px";
      tipEl.style.top = "0px";
      tipEl.classList.add("visible");
      const rect = target.getBoundingClientRect();
      const tipW = tipEl.offsetWidth || 240;
      const tipH = tipEl.offsetHeight || 60;
      let left = rect.left + rect.width / 2 - tipW / 2;
      left = Math.max(12, Math.min(window.innerWidth - tipW - 12, left));
      let top = rect.top - tipH - 9;
      if (top < 12) top = rect.bottom + 9;
      if (top + tipH > window.innerHeight - 12) top = Math.max(12, window.innerHeight - tipH - 12);
      tipEl.style.left = `${Math.round(left)}px`;
      tipEl.style.top = `${Math.round(top)}px`;
    };

    const hideTip = () => {
      tipEl.classList.remove("visible");
      tipEl.style.left = "-9999px";
      tipEl.style.top = "-9999px";
    };

    document.addEventListener("mouseover", (e) => {
      const t = e.target?.closest?.(".help-tip");
      if (t) showTip(t);
    });
    document.addEventListener("mouseout", (e) => {
      if (e.target?.closest?.(".help-tip")) hideTip();
    });
    document.addEventListener("focusin", (e) => {
      const t = e.target?.closest?.(".help-tip");
      if (t) showTip(t);
    });
    document.addEventListener("focusout", (e) => {
      if (e.target?.closest?.(".help-tip")) hideTip();
    });
    window.addEventListener("scroll", hideTip, true);
  }

  function renderMarkdownSafe(mdText) {
    const lines = String(mdText || "").split(/\r?\n/);
    const out = [];
    let inList = false;
    const fmtInline = (s) =>
      escapeHtml(s)
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) {
        if (inList) { out.push("</ul>"); inList = false; }
        continue;
      }
      if (/^---+$/.test(line)) {
        if (inList) { out.push("</ul>"); inList = false; }
        out.push("<hr/>");
      } else if (line.startsWith("### ")) {
        if (inList) { out.push("</ul>"); inList = false; }
        out.push(`<h3>${fmtInline(line.slice(4))}</h3>`);
      } else if (line.startsWith("## ")) {
        if (inList) { out.push("</ul>"); inList = false; }
        out.push(`<h2>${fmtInline(line.slice(3))}</h2>`);
      } else if (line.startsWith("# ")) {
        if (inList) { out.push("</ul>"); inList = false; }
        out.push(`<h1>${fmtInline(line.slice(2))}</h1>`);
      } else if (/^[-*]\s+/.test(line)) {
        if (!inList) { out.push("<ul>"); inList = true; }
        out.push(`<li>${fmtInline(line.replace(/^[-*]\s+/, ""))}</li>`);
      } else {
        if (inList) { out.push("</ul>"); inList = false; }
        out.push(`<p>${fmtInline(line)}</p>`);
      }
    }
    if (inList) out.push("</ul>");
    return out.join("");
  }

  // ---- 2-Step Saga + Mission Selector (Reqs & Sagas Tab) ----
  function populateSagaTwoStepUI(currentVal = "") {
    const sagaGrpSel = el("req_saga_group_select");
    const missionSel = el("req_saga_select");
    const numInp = el("req_saga_num");
    if (!sagaGrpSel || !missionSel) {
      populateSagaSelectWithQuests(missionSel, currentVal);
      return;
    }
    const cur = String(currentVal || "").trim();
    let curSaga = "";
    let curNum = "";
    if (cur.includes(":")) {
      const parts = cur.split(":");
      curSaga = parts[0].trim();
      curNum = parts.slice(1).join(":").trim();
    } else if (cur) {
      curSaga = cur;
    }

    const sagas = state.catalog?.opcoes_sagas || [];
    sagaGrpSel.innerHTML = `<option value="">${tr("— No saga required —", "— Nenhuma saga exigida —")}</option>`;
    let foundSaga = false;
    sagas.forEach((s) => {
      if (!s || !s.id) return;
      const sagaAddon = String(s.addon_source || "dragonminez");
      const matchesCur = Boolean(curSaga && s.id.toLowerCase() === curSaga.toLowerCase());
      if (!matchesCur && !isAddonActiveInStudio(sagaAddon)) return;
      const opt = document.createElement("option");
      opt.value = s.id;
      const qCount = Array.isArray(s.quests) ? s.quests.length : 0;
      const sagaDisplay = state.language === "pt"
        ? (s.nome_pt || s.nome || s.id)
        : (s.nome_en || s.nome || s.id);
      opt.textContent = qCount > 0 ? `${sagaDisplay} (${qCount} ${tr("missions", "missões")})` : `${sagaDisplay} (${s.id})`;
      if (curSaga && s.id.toLowerCase() === curSaga.toLowerCase()) {
        opt.selected = true;
        foundSaga = true;
      }
      sagaGrpSel.appendChild(opt);
    });
    if (curSaga && !foundSaga) {
      const opt = document.createElement("option");
      opt.value = curSaga;
      opt.textContent = `${curSaga} (Custom)`;
      opt.selected = true;
      sagaGrpSel.appendChild(opt);
    }

    renderMissionsForSaga(sagaGrpSel.value, cur);
    if (numInp) numInp.value = /^\d+$/.test(curNum) ? curNum : "";
  }

  function renderMissionsForSaga(sagaId, selectedFullVal = "") {
    const missionSel = el("req_saga_select");
    if (!missionSel) return;
    missionSel.innerHTML = `<option value="">${tr("— Select mission —", "— Selecione a missão —")}</option>`;
    if (!sagaId) return;

    const sagas = state.catalog?.opcoes_sagas || [];
    const sagaObj = sagas.find((s) => s && String(s.id).toLowerCase() === String(sagaId).toLowerCase());
    const quests = Array.isArray(sagaObj?.quests) ? sagaObj.quests : [];
    const selLow = String(selectedFullVal || "").trim().toLowerCase();
    let matched = false;

    quests.forEach((q) => {
      const val = String(q.valor || `${sagaId}:${q.numero}`).trim();
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = `#${q.numero} — ${q.titulo || `Mission ${q.numero}`}`;
      if (selLow && val.toLowerCase() === selLow) {
        opt.selected = true;
        matched = true;
      }
      missionSel.appendChild(opt);
    });

    if (selectedFullVal && !matched) {
      const opt = document.createElement("option");
      opt.value = selectedFullVal;
      opt.textContent = selectedFullVal;
      opt.selected = true;
      missionSel.appendChild(opt);
    }
  }

  function initSagaTwoStepControls() {
    const commitSagaVal = (val) => {
      if (el("req_saga")) el("req_saga").value = val;
      markDirtyByInputId("req_saga");
      syncActiveFormFromDOM();
      persistFormUpdateToServer();
    };

    el("req_saga_group_select")?.addEventListener("change", (e) => {
      const sid = String(e.target.value || "").trim();
      if (!sid) {
        renderMissionsForSaga("", "");
        if (el("req_saga_num")) el("req_saga_num").value = "";
        commitSagaVal("");
        return;
      }
      const sagas = state.catalog?.opcoes_sagas || [];
      const sagaObj = sagas.find((s) => s && s.id === sid);
      const firstQ = Array.isArray(sagaObj?.quests) && sagaObj.quests.length > 0 ? sagaObj.quests[0] : null;
      const defaultVal = firstQ ? String(firstQ.valor || `${sid}:${firstQ.numero}`) : `${sid}:1`;
      const defaultNum = firstQ ? String(firstQ.numero) : "1";
      renderMissionsForSaga(sid, defaultVal);
      if (el("req_saga_num")) el("req_saga_num").value = defaultNum;
      commitSagaVal(defaultVal);
    });

    el("req_saga_select")?.addEventListener("change", (e) => {
      const fullVal = String(e.target.value || "").trim();
      if (fullVal.includes(":")) {
        const qpart = fullVal.split(":")[1];
        if (el("req_saga_num") && /^\d+$/.test(qpart)) el("req_saga_num").value = qpart;
      }
    });

    el("req_saga_num")?.addEventListener("change", () => {
      const sid = String(el("req_saga_group_select")?.value || "").trim();
      const qn = String(el("req_saga_num")?.value || "").trim();
      if (!sid || !qn) return;
      const fullVal = `${sid}:${qn}`;
      renderMissionsForSaga(sid, fullVal);
      commitSagaVal(fullVal);
    });

    el("req_saga")?.addEventListener("change", () => {
      populateSagaTwoStepUI(el("req_saga")?.value || "");
    });
  }

  // ---- Complete Working Advanced Batch Balancing Studio (#batchModal) ----
  const _batchSelectedIds = new Set();

  function _collectBatchFormsForScope() {
    const scopeVal = el("batchRaceSelect")?.value || "all";
    const search = String(el("batchFormSearch")?.value || "").trim();
    const tierFilter = el("batchTierFilter")?.value || "all";
    const list = [];
    if (!state.catalog) return list;

    const matchTier = (tier) => {
      if (tierFilter === "all") return true;
      if (tierFilter === "early") return tier >= 1 && tier <= 3;
      if (tierFilter === "mid") return tier >= 4 && tier <= 6;
      if (tierFilter === "high") return tier >= 7 && tier <= 8;
      if (tierFilter === "endgame") return tier >= 9;
      return true;
    };

    const pushForm = (raceKey, raceLabel, treeKey, f) => {
      if (isFormHiddenByDisabledAddons(f)) return;
      const tier = computeClientPowerTier(f.multiplicadores_detalhados || {});
      if (!matchTier(tier)) return;
      const hay = `${f.nome || ""} ${f.id || ""} ${raceLabel} ${treeKey}`;
      if (search && !matchesSearchQuery(hay, search)) return;
      list.push({ raceKey, raceLabel, treeKey, tier, form: f });
    };

    const resolvedScope = scopeVal === "current"
      ? (state.selectedRace && state.selectedRace !== "all" ? state.selectedRace : "all")
      : scopeVal;

    if (resolvedScope === "all" || resolvedScope === "universal") {
      Object.entries(state.catalog.formas_universais_e_stack || {}).forEach(([gKey, gObj]) => {
        (gObj.formas || []).forEach((f) => pushForm("universal", "Universal & Stack", gKey, f));
      });
    }
    if (resolvedScope !== "universal") {
      Object.entries(state.catalog.racas || {}).forEach(([rKey, rObj]) => {
        if (isRaceHiddenByDisabledAddons(rKey, rObj)) return;
        if (resolvedScope !== "all" && rKey !== resolvedScope) return;
        const rLabel = getRaceDisplayName(rObj, rKey);
        Object.entries(rObj.arvores_de_transformacao || {}).forEach(([tKey, tObj]) => {
          (tObj.formas || []).forEach((f) => pushForm(rKey, rLabel, tKey, f));
        });
      });
    }
    return list;
  }

  function renderBatchFormsList(selectAllDefault = false) {
    const box = el("batchFormsList");
    const summaryEl = el("batchListSummary");
    const countBadge = el("batchSelectedFormsCount");
    if (!box) return;

    const items = _collectBatchFormsForScope();
    if (selectAllDefault) {
      _batchSelectedIds.clear();
      items.forEach((it) => _batchSelectedIds.add(it.form.id));
    }

    box.innerHTML = "";
    let visibleChecked = 0;
    items.forEach((it) => {
      const isChk = _batchSelectedIds.has(it.form.id);
      if (isChk) visibleChecked += 1;
      const row = document.createElement("label");
      row.className = "batch-form-row";
      const tierClass = `tier-${Math.min(10, Math.max(1, it.tier))}`;
      row.innerHTML = `
        <span class="batch-form-row-left">
          <input type="checkbox" class="batch-form-chk" value="${escapeHtml(it.form.id)}" ${isChk ? "checked" : ""} />
          <span class="batch-form-row-name">${escapeHtml(it.form.nome || it.form.id)}</span>
          <span class="text-xs text-muted">${escapeHtml(it.raceLabel)} / ${escapeHtml(it.treeKey)}</span>
        </span>
        <span style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
          <span class="badge badge-bp" style="font-size:10px;">${escapeHtml(it.form.multiplicador_bp || "1.0x")}</span>
          <span class="tier-badge ${tierClass}">T${it.tier}</span>
        </span>
      `;
      row.querySelector(".batch-form-chk").addEventListener("change", (e) => {
        if (e.target.checked) _batchSelectedIds.add(it.form.id);
        else _batchSelectedIds.delete(it.form.id);
        updateBatchSelectedBadge(items.length);
      });
      box.appendChild(row);
    });

    if (items.length === 0) {
      box.innerHTML = `<div class="text-xs text-muted" style="text-align:center; padding:16px;">${tr("No transformations match this filter.", "Nenhuma transformação encontrada neste filtro.")}</div>`;
    }
    if (summaryEl) {
      summaryEl.textContent = tr(
        `Showing ${items.length} form(s) (${visibleChecked} selected)`,
        `Mostrando ${items.length} forma(s) (${visibleChecked} selecionadas)`
      );
    }
    updateBatchSelectedBadge(items.length);
  }

  function updateBatchSelectedBadge(totalVisible = 0) {
    const badge = el("batchSelectedFormsCount");
    const summaryEl = el("batchListSummary");
    const checkedNow = document.querySelectorAll("#batchFormsList .batch-form-chk:checked").length;
    if (badge) badge.textContent = tr(`${checkedNow} selected`, `${checkedNow} selecionada(s)`);
    if (summaryEl && totalVisible > 0) {
      summaryEl.textContent = tr(
        `Showing ${totalVisible} form(s) (${checkedNow} selected)`,
        `Mostrando ${totalVisible} forma(s) (${checkedNow} selecionadas)`
      );
    }
  }

  function renderBatchRuleParams() {
    const rule = el("batchRuleSelect")?.value || "teto_hierarquico";
    const box = el("batchDynamicParams");
    const badge = el("batchRuleBadge");
    if (!box) return;

    const badges = {
      teto_hierarquico: "Tier Cap",
      escala_simples: "Scale",
      risco_recompensa: "Risk & Reward",
      teto_maximo: "Hard Cap",
      recalcular_tp: "TP Economy",
      normalizar_drenos: "Ki Drains",
      especializacao: "Archetype",
    };
    if (badge) badge.textContent = badges[rule] || rule;

    if (rule === "teto_hierarquico") {
      box.innerHTML = `
        <div class="batch-rule-hint">${tr("Compresses overpowered forms smoothly to a max attribute sum while keeping weaker lore stages proportional.", "Comprime suavemente formas exageradas até um teto máximo de soma de atributos, mantendo a hierarquia canônica.")}</div>
        <div class="grid-3">
          <div class="field-group"><label>Max 6-Stat Sum Cap</label><input id="bp_teto_max" type="number" step="1" min="6" value="50" class="input-field input-modern" /></div>
          <div class="field-group"><label>Min Floor</label><input id="bp_piso_min" type="number" step="0.5" min="1" value="4" class="input-field input-modern" /></div>
          <div class="field-group"><label>Curve</label><select id="bp_curva" class="select-field select-modern"><option value="suave" selected>Smooth (Recommended)</option><option value="linear">Linear</option><option value="logaritmica">Logarithmic</option></select></div>
        </div>`;
    } else if (rule === "escala_simples") {
      box.innerHTML = `
        <div class="batch-rule-hint">${tr("Multiply a chosen stat category or TP cost by a constant factor (e.g. 1.2 = +20%, 0.8 = -20%).", "Multiplica uma categoria de status ou custo de TP por um fator constante (ex.: 1.2 = +20%, 0.8 = -20%).")}</div>
        <div class="grid-2">
          <div class="field-group"><label>Target Field</label><select id="bp_campo" class="select-field select-modern"><option value="multiplicadores" selected>All Combat Multipliers</option><option value="tp">TP Cost</option><option value="dreno_ki">Ki Drain</option><option value="dreno_estamina">Stamina Drain</option><option value="str">STR Only</option><option value="pwr">PWR Only</option><option value="def">DEF Only</option><option value="spd">SPD (SKP) Only</option></select></div>
          <div class="field-group"><label>Multiplier Factor</label><input id="bp_fator" type="number" step="0.05" min="0.05" value="1.15" class="input-field input-modern" /></div>
        </div>`;
    } else if (rule === "risco_recompensa") {
      box.innerHTML = `
        <div class="batch-rule-hint">${tr("Boost form combat multipliers while proportionally increasing Ki and Stamina drain for tactical balance.", "Aumenta os multiplicadores de combate elevando proporcionalmente os drenos de Ki e Estamina.")}</div>
        <div class="grid-3">
          <div class="field-group"><label>Stat Bonus Mult</label><input id="bp_fator_bp" type="number" step="0.05" min="0.5" value="1.25" class="input-field input-modern" /></div>
          <div class="field-group"><label>Ki Drain Mult</label><input id="bp_fator_ki" type="number" step="0.05" min="0.5" value="1.40" class="input-field input-modern" /></div>
          <div class="field-group"><label>Stamina Drain Mult</label><input id="bp_fator_stm" type="number" step="0.05" min="0.5" value="1.35" class="input-field input-modern" /></div>
        </div>`;
    } else if (rule === "teto_maximo") {
      box.innerHTML = `
        <div class="batch-rule-hint">${tr("Enforces a strict upper limit either per individual stat or on the sum of all 6 main attributes.", "Impõe um teto rígido por atributo individual ou na soma total dos 6 atributos principais.")}</div>
        <div class="grid-3">
          <div class="field-group"><label>Cap Mode</label><select id="bp_tipo_teto" class="select-field select-modern"><option value="soma" selected>Sum of 6 Stats</option><option value="individual">Per Individual Stat</option></select></div>
          <div class="field-group"><label>Max Limit</label><input id="bp_limite_max" type="number" step="0.5" min="1" value="35" class="input-field input-modern" /></div>
          <div class="field-group"><label>Curve</label><select id="bp_curva" class="select-field select-modern"><option value="suave" selected>Smooth</option><option value="linear">Hard Clip</option></select></div>
        </div>`;
    } else if (rule === "recalcular_tp") {
      box.innerHTML = `
        <div class="batch-rule-hint">${tr("Recalculates TP prices automatically based on each form's combined combat power.", "Recalcula os preços de TP automaticamente com base no poder de combate de cada forma.")}</div>
        <div class="grid-2">
          <div class="field-group"><label>TP per BP Point</label><input id="bp_ratio_tp" type="number" step="1000" min="100" value="25000" class="input-field input-modern" /></div>
          <label class="toggle-row toggle-switch-row" style="margin-top:18px;">
            <span class="text-xs">Preserve Free (0) &amp; Special (-1)</span>
            <span class="ios-switch-wrap"><input id="bp_preservar" type="checkbox" class="ios-switch-input" checked /><span class="ios-switch-track"><span class="ios-switch-thumb"></span></span></span>
          </label>
        </div>`;
    } else if (rule === "normalizar_drenos") {
      box.innerHTML = `
        <div class="batch-rule-hint">${tr("Clamps extreme Ki drains to a sustainable ceiling while strictly preserving intentional negative Ki regen.", "Normaliza drenos extremos de Ki para um teto jogável preservando sempre a regeneração negativa intencional de Ki.")}</div>
        <div class="grid-3">
          <div class="field-group"><label>Max Ki Drain (/s)</label><input id="bp_teto_ki" type="number" step="0.05" min="0" value="0.60" class="input-field input-modern" /></div>
          <div class="field-group"><label>Min Ki Drain (/s)</label><input id="bp_piso_ki" type="number" step="0.01" min="0" value="0.05" class="input-field input-modern" /></div>
          <label class="toggle-row toggle-switch-row" style="margin-top:18px;">
            <span class="text-xs">${tr("Preserve 0-drain forms", "Preservar formas 0-drain")}</span>
            <span class="ios-switch-wrap"><input id="bp_preservar_zero" type="checkbox" class="ios-switch-input" checked /><span class="ios-switch-track"><span class="ios-switch-thumb"></span></span></span>
          </label>
        </div>`;
    } else if (rule === "especializacao") {
      box.innerHTML = `
        <div class="batch-rule-hint">${tr("Reshapes selected forms toward a combat archetype (Berserker, Ki Master, Tank, Speedster, or Balanced).", "Especializa as formas selecionadas para um arquétipo de combate (Berserker, Ki Master, Tank, Speedster ou Equilibrado).")}</div>
        <div class="grid-2">
          <div class="field-group"><label>Combat Archetype</label><select id="bp_papel" class="select-field select-modern"><option value="berserker">Berserker (+STR/PWR, -DEF)</option><option value="ki_blaster">Ki Master (+PWR/SKP, -STR)</option><option value="tanque">Tank (+DEF/VIT, -SPD)</option><option value="speedster">Speedster (+SPD/ATK SPD, -DEF)</option><option value="equilibrado">Balanced (Harmonize 4 Stats)</option></select></div>
          <div class="field-group"><label>Intensity (0.25x – 1.5x)</label><input id="bp_intensidade" type="number" step="0.1" min="0.25" max="1.5" value="1.0" class="input-field input-modern" /></div>
        </div>`;
    }
  }

  // ---- Smart Auto-Balance Engine (Tab 1) + Legacy Manual Batch Studio (Tab 2) ----
  let _activeBatchTab = "smart";
  let _smartBalanceReport = null;

  function _sbFmtNum(val, decimals = 2) {
    const n = Number(val);
    if (!Number.isFinite(n)) return "0";
    return formatDecimalForLanguage(n.toFixed(decimals));
  }

  function _sbFmtTp(tp, isPricelessLocked = false) {
    const n = parseInt(tp, 10);
    if (Number.isNaN(n)) return "—";
    if (n === -1) return tr("Special (-1)", "Especial (-1)");
    if (n === 0) return tr("Free (0)", "Grátis (0)");
    if (isPricelessLocked && (n >= 100000000 || n === 9999999 || n === 99999999)) {
      return n >= 2000000000 ? tr("Locked (Event)", "Bloqueado (Evento)") : tr(`Locked (${Math.round(n / 1000000)}M)`, `Bloqueado (${Math.round(n / 1000000)}M)`);
    }
    if (n >= 1000000) return `${formatDecimalForLanguage((n / 1000000).toFixed(2))}M`;
    if (n >= 1000) return `${Math.round(n / 1000)}K`;
    return String(n);
  }

  function _sbDeltaHtml(oldVal, newVal, suffix = "", decimals = 2) {
    const o = Number(oldVal);
    const n = Number(newVal);
    const diff = n - o;
    let cls = "sb-delta-same";
    if (Math.abs(diff) >= 0.005) cls = diff > 0 ? "sb-delta-up" : "sb-delta-down";
    return `<span class="sb-delta-old">${_sbFmtNum(o, decimals)}${suffix}</span><span class="sb-delta-arrow">&rarr;</span><span class="${cls}">${_sbFmtNum(n, decimals)}${suffix}</span>`;
  }

  function _sbAlertTooltip(code) {
    const map = {
      MONOTONICITY_FIXED: tr(
        "Progression inversion corrected so next stage is at least +8% stronger.",
        "Inversão de progressão corrigida para que o próximo estágio seja ao menos +8% mais forte."
      ),
      REVAMP_SCALE_UPLIFTED: tr(
        "Addon T7+ form translated above Revamp 19.5x scale.",
        "Forma de addon T7+ traduzida para cima da escala 19,5x do Revamp."
      ),
      ZERO_DRAIN_TAXED: tr(
        "0-drain autonomy tax (0.90x) applied to raw stat ceiling.",
        "Taxa de autonomia 0-drain (0,90x) aplicada ao teto bruto de status."
      ),
      STACK_COMPRESSED: tr(
        "Stackable overlay compressed to safe multiplicative band.",
        "Overlay acumulável comprimido para faixa multiplicativa segura."
      ),
      NEGATIVE_KI_DRAIN: tr(
        "Intentional passive Ki regeneration preserved with 0.90x autonomy tax.",
        "Regeneração passiva intencional de Ki preservada com taxa de autonomia 0,90x."
      ),
      KAIOKEN_NO_HP_DRAIN: tr(
        "Burst form lacked HP drain; mandatory HP drain assigned.",
        "Forma Burst estava sem dreno de HP; dreno obrigatório de HP atribuído."
      ),
      PRICELESS_TP_LOCKED: tr(
        "Event / Shenlong / Ritual / Priceless TP cost preserved untouched.",
        "Custo de TP de Evento / Shenlong / Ritual / Priceless preservado intacto."
      ),
    };
    return map[code] || code;
  }

  function _buildSmartBalancePayload() {
    const roster = el("sbRosterSelect")?.value || "vanilla";
    const overhaul = el("sbOverhaulSelect")?.value || "standard";
    const difficulty = el("sbDifficultySelect")?.value || "challenging_fair";
    const normalizeMinor = Boolean(el("chkSbNormalizeMinor")?.checked ?? true);
    const scopeMode = el("sbScopeSelect")?.value || "all";

    const payload = {
      roster,
      overhaul,
      difficulty,
      normalize_minor_and_crossover_races: normalizeMinor,
    };
    if (scopeMode === "universal") {
      payload.scope_race = "universal";
    } else if (scopeMode === "current") {
      payload.scope_race = state.selectedRace && state.selectedRace !== "all" ? state.selectedRace : "all";
    } else if (scopeMode === "manual_checked") {
      const ids = Array.from(_batchSelectedIds);
      if (ids.length > 0) payload.selected_form_ids = ids;
    } else {
      payload.scope_race = "all";
    }
    return payload;
  }

  function _updateMinorRaceToggleVisibility() {
    const wrap = el("sbMinorRaceToggleWrap");
    const roster = el("sbRosterSelect")?.value || "vanilla";
    if (!wrap) return;
    const isUltraOrCustom = roster === "ultra" || roster === "custom";
    wrap.classList.toggle("highlight-ultra", isUltraOrCustom);
    wrap.style.opacity = isUltraOrCustom ? "1" : "0.65";
  }

  function switchBatchModalTab(tabName) {
    _activeBatchTab = tabName === "manual" ? "manual" : "smart";
    const isSmart = _activeBatchTab === "smart";
    const smartPane = el("batchTabSmart");
    const manualPane = el("batchTabManual");
    const btnSmart = el("btnBatchTabSmart");
    const btnManual = el("btnBatchTabManual");
    const btnApplySmart = el("btnConfirmSmartBalance");
    const btnApplyManual = el("btnConfirmBatch");

    if (smartPane) smartPane.style.display = isSmart ? "flex" : "none";
    if (manualPane) manualPane.style.display = isSmart ? "none" : "flex";
    if (btnSmart) {
      btnSmart.classList.toggle("active", isSmart);
      btnSmart.setAttribute("aria-selected", isSmart ? "true" : "false");
    }
    if (btnManual) {
      btnManual.classList.toggle("active", !isSmart);
      btnManual.setAttribute("aria-selected", !isSmart ? "true" : "false");
    }
    if (btnApplySmart) btnApplySmart.style.display = isSmart ? "inline-flex" : "none";
    if (btnApplyManual) btnApplyManual.style.display = isSmart ? "none" : "inline-flex";

    if (isSmart && _smartBalanceReport) {
      const badge = el("batchSelectedFormsCount");
      if (badge) {
        const cnt = _smartBalanceReport.total_forms_evaluated || 0;
        badge.textContent = tr(`${cnt} forms`, `${cnt} formas`);
      }
    } else if (!isSmart) {
      const hasExistingRows = document.querySelectorAll("#batchFormsList .batch-form-chk").length > 0;
      renderBatchFormsList(!hasExistingRows);
    }
  }

  function renderSmartBalanceDiffTable() {
    const tbody = el("sbDiffTableBody");
    const countEl = el("sbPreviewCountLabel");
    if (!tbody) return;
    const report = _smartBalanceReport;
    if (!report || !Array.isArray(report.diffs) || report.diffs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:18px; color:var(--text-muted);">${tr(
        "No transformations available to preview. Load a modpack or JSON file first.",
        "Nenhuma transformação disponível para preview. Carregue um modpack ou arquivo JSON primeiro."
      )}</td></tr>`;
      if (countEl) countEl.textContent = tr("0 forms", "0 formas");
      return;
    }

    const q = String(el("sbPreviewSearch")?.value || "").trim();
    const alertFilter = el("sbPreviewAlertFilter")?.value || "all";

    const filtered = report.diffs.filter((row) => {
      const alerts = Array.isArray(row.alerts) ? row.alerts : [];
      if (alertFilter === "any_alert" && alerts.length === 0) return false;
      if (alertFilter !== "all" && alertFilter !== "any_alert" && !alerts.includes(alertFilter)) return false;
      if (q) {
        const hay = `${row.form_name || ""} ${row.form_id || ""} ${row.race || ""} ${row.tree || ""} ${row.tier_key || ""}`;
        if (!matchesSearchQuery(hay, q)) return false;
      }
      return true;
    });

    if (countEl) {
      countEl.textContent = tr(
        `Showing ${filtered.length} of ${report.diffs.length} form(s)`,
        `Mostrando ${filtered.length} de ${report.diffs.length} forma(s)`
      );
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:16px; color:var(--text-muted);">${tr(
        "No preview rows match this filter.",
        "Nenhuma forma do preview corresponde ao filtro."
      )}</td></tr>`;
      return;
    }

    const htmlParts = [];
    filtered.forEach((row) => {
      const alerts = Array.isArray(row.alerts) ? row.alerts : [];
      const badgesHtml = alerts.map((code) =>
        `<span class="sb-alert-badge sb-alert-${escapeHtml(code)}" title="${escapeHtml(_sbAlertTooltip(code))}">${escapeHtml(code)}</span>`
      ).join("");
      const tierShort = String(row.tier_key || "").split("_")[0] || row.layer || "—";
      const kiHtml = _sbDeltaHtml(row.old_ki_drain, row.new_ki_drain, "/s", 2)
        + (Number(row.new_hp_drain) > 0 ? `<div class="sb-form-sub" style="color:#FCA5A5;">HP ${_sbFmtNum(row.new_hp_drain, 3)}/s</div>` : "");
      const mstCls = Number(row.new_max_mastery) <= 1.001 ? "sb-delta-up" : "sb-delta-same";
      const mstHtml = `<span class="sb-delta-old">${_sbFmtNum(row.old_max_mastery, 2)}x</span><span class="sb-delta-arrow">&rarr;</span><span class="${mstCls}">${_sbFmtNum(row.new_max_mastery, 2)}x</span>`;
      const isPriceless = Boolean(row.priceless_tp_locked) || alerts.includes("PRICELESS_TP_LOCKED");
      const tpHtml = isPriceless
        ? `<span class="sb-delta-same" title="TP: ${escapeHtml(String(row.old_tp))}">${escapeHtml(_sbFmtTp(row.old_tp, true))}</span>`
        : `<span class="sb-delta-old">${escapeHtml(_sbFmtTp(row.old_tp))}</span><span class="sb-delta-arrow">&rarr;</span><span class="sb-delta-same">${escapeHtml(_sbFmtTp(row.new_tp))}</span>`;

      htmlParts.push(`
        <tr>
          <td>
            <div class="sb-form-title">${escapeHtml(row.form_name || row.form_id)}</div>
            <div class="sb-form-sub">${escapeHtml(row.race)} / ${escapeHtml(row.tree)} &middot; Lv.${escapeHtml(row.skill_level)}</div>
            ${badgesHtml ? `<div>${badgesHtml}</div>` : ""}
          </td>
          <td><span class="sb-tier-pill" title="${escapeHtml(row.tier_key || "")}">${escapeHtml(tierShort)}</span></td>
          <td>${_sbDeltaHtml(row.old_avg, row.new_avg, "x", 2)}</td>
          <td>${_sbDeltaHtml(row.old_ep, row.new_ep, "", 2)}</td>
          <td>${kiHtml}</td>
          <td>${mstHtml}</td>
          <td>${tpHtml}</td>
        </tr>
      `);
    });
    tbody.innerHTML = htmlParts.join("");
  }

  function renderSmartBalanceReport(report) {
    _smartBalanceReport = report || null;
    const presetBadge = el("sbActivePresetBadge");
    if (presetBadge && report) {
      presetBadge.textContent = state.language === "pt"
        ? (report.preset_label_pt || report.preset_label || report.preset_key || "Auto")
        : (report.preset_label || report.preset_key || "Auto");
    }

    if (_activeBatchTab === "smart") {
      const badge = el("batchSelectedFormsCount");
      if (badge && report) {
        const cnt = report.total_forms_evaluated || 0;
        badge.textContent = tr(`${cnt} forms`, `${cnt} formas`);
      }
    }

    // Global warnings (e.g., zeroDmzHealthDrain = true in dmzultra-common.toml)
    const warnBox = el("sbGlobalWarnings");
    if (warnBox) {
      const warns = (report && Array.isArray(report.global_warnings)) ? report.global_warnings : [];
      if (warns.length === 0) {
        warnBox.style.display = "none";
        warnBox.innerHTML = "";
      } else {
        warnBox.style.display = "flex";
        warnBox.innerHTML = warns.map((w) => {
          const msg = state.language === "pt" ? (w.message_pt || w.message_en) : (w.message_en || w.message_pt);
          return `<div class="sb-warning-banner">&#9888; ${escapeHtml(msg)}</div>`;
        }).join("");
      }
    }

    // Alert summary clickable chips
    const summaryBox = el("sbAlertSummary");
    if (summaryBox) {
      const counts = (report && report.alert_counts) ? report.alert_counts : {};
      const entries = Object.entries(counts).filter(([, c]) => c > 0);
      if (entries.length === 0) {
        summaryBox.innerHTML = `<span class="text-xs text-muted">${tr("No safety alerts triggered", "Nenhum alerta de segurança disparado")}</span>`;
      } else {
        summaryBox.innerHTML = entries.map(([code, cnt]) =>
          `<button type="button" class="sb-alert-badge sb-alert-${escapeHtml(code)}" data-alert-code="${escapeHtml(code)}" title="${escapeHtml(_sbAlertTooltip(code))}">${escapeHtml(code)}: ${cnt}</button>`
        ).join("");
        summaryBox.querySelectorAll("[data-alert-code]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const code = btn.getAttribute("data-alert-code") || "all";
            const sel = el("sbPreviewAlertFilter");
            if (sel) {
              sel.value = sel.value === code ? "all" : code;
              renderSmartBalanceDiffTable();
            }
          });
        });
      }
    }

    renderSmartBalanceDiffTable();
  }

  async function runSmartBalancePreview() {
    const tbody = el("sbDiffTableBody");
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:16px; color:var(--text-muted);">${tr(
        "Computing Smart Auto-Balance preview...",
        "Calculando preview do Smart Auto-Balance..."
      )}</td></tr>`;
    }
    _updateMinorRaceToggleVisibility();
    try {
      const payload = _buildSmartBalancePayload();
      const report = await apiPost("/api/smart-balance/preview", payload);
      renderSmartBalanceReport(report);
    } catch (err) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:16px; color:#FCA5A5;">${escapeHtml(err.message || "Preview error")}</td></tr>`;
      }
    }
  }

  async function runSmartBalanceDetect() {
    try {
      const res = await apiGet("/api/smart-balance/detect");
      const det = res?.detected || {};
      if (el("sbRosterSelect") && det.roster) el("sbRosterSelect").value = det.roster;
      if (el("sbOverhaulSelect") && det.overhaul) el("sbOverhaulSelect").value = det.overhaul;
      if (el("sbDifficultySelect") && det.difficulty) el("sbDifficultySelect").value = det.difficulty;
      const reasonsBox = el("sbDetectReasons");
      if (reasonsBox) {
        const reasons = Array.isArray(det.reasons) ? det.reasons : [];
        reasonsBox.innerHTML = reasons.map((r) => `<span class="sb-reason-chip">${escapeHtml(r)}</span>`).join("");
      }
      _updateMinorRaceToggleVisibility();
      await runSmartBalancePreview();
    } catch (err) {
      showToast(tr(`Auto-Detect error: ${err.message}`, `Erro no Auto-Detect: ${err.message}`), true);
    }
  }

  function openBatchBalanceModal() {
    const modal = el("batchModal");
    if (!modal) return;
    const raceSel = el("batchRaceSelect");
    if (raceSel && state.catalog) {
      raceSel.innerHTML = `
        <option value="all">${tr("All Races + Universal", "Todas as Raças + Universais")}</option>
        <option value="current">${tr("Current Selected Scope", "Escopo Atual Selecionado")}</option>
        <option value="universal">${tr("Universal & Stack Forms Only", "Apenas Formas Universais & Stack")}</option>
      `;
      Object.entries(state.catalog.racas || {})
        .filter(([rKey, r]) => !isRaceHiddenByDisabledAddons(rKey, r))
        .sort(([kA, a], [kB, b]) => String(getRaceDisplayName(a, kA)).localeCompare(String(getRaceDisplayName(b, kB))))
        .forEach(([rKey, r]) => {
          let visCnt = 0;
          Object.values(r?.arvores_de_transformacao || {}).forEach((tObj) => {
            (tObj?.formas || []).forEach((f) => {
              if (!isFormHiddenByDisabledAddons(f)) visCnt += 1;
            });
          });
          const opt = document.createElement("option");
          opt.value = rKey;
          opt.textContent = `${getRaceDisplayName(r, rKey)} (${visCnt})`;
          raceSel.appendChild(opt);
        });
      if (state.selectedRace && state.selectedRace !== "all" && Array.from(raceSel.options).some((o) => o.value === state.selectedRace)) {
        raceSel.value = state.selectedRace;
      } else {
        raceSel.value = "all";
      }
    }
    if (el("batchFormSearch")) el("batchFormSearch").value = "";
    if (el("batchTierFilter")) el("batchTierFilter").value = "all";
    if (el("sbPreviewSearch")) el("sbPreviewSearch").value = "";
    if (el("sbPreviewAlertFilter")) el("sbPreviewAlertFilter").value = "all";
    renderBatchFormsList(true);
    renderBatchRuleParams();
    switchBatchModalTab("smart");
    modal.style.display = "flex";
    runSmartBalanceDetect();
  }

  function initBatchBalanceModal() {
    // Mode tab switcher
    el("btnBatchTabSmart")?.addEventListener("click", () => switchBatchModalTab("smart"));
    el("btnBatchTabManual")?.addEventListener("click", () => switchBatchModalTab("manual"));

    // Smart Auto-Balance controls
    el("btnSbAutoDetect")?.addEventListener("click", () => runSmartBalanceDetect());
    el("btnSbPreview")?.addEventListener("click", () => runSmartBalancePreview());
    el("sbRosterSelect")?.addEventListener("change", () => runSmartBalancePreview());
    el("sbOverhaulSelect")?.addEventListener("change", () => runSmartBalancePreview());
    el("sbDifficultySelect")?.addEventListener("change", () => runSmartBalancePreview());
    el("chkSbNormalizeMinor")?.addEventListener("change", () => runSmartBalancePreview());
    el("sbScopeSelect")?.addEventListener("change", () => runSmartBalancePreview());
    el("sbPreviewSearch")?.addEventListener("input", () => renderSmartBalanceDiffTable());
    el("sbPreviewAlertFilter")?.addEventListener("change", () => renderSmartBalanceDiffTable());

    el("btnConfirmSmartBalance")?.addEventListener("click", async () => {
      const payload = _buildSmartBalancePayload();
      const totalEval = _smartBalanceReport?.total_forms_evaluated || 0;
      if (totalEval === 0) {
        showToast(tr("No transformations to balance!", "Nenhuma transformação para balancear!"), true);
        return;
      }
      try {
        await withLoadingOverlay(
          tr("Applying Smart Auto-Balance...", "Aplicando Smart Auto-Balance..."),
          tr(`Recalibrating ${totalEval} transformation(s)...`, `Recalibrando ${totalEval} transformação(ões)...`),
          async () => {
            await flushPendingFormUpdate();
            const res = await apiPost("/api/smart-balance/apply", payload);
            el("batchModal").style.display = "none";
            applyServerState(res);
            if (state.selectedRace && state.selectedTree && state.activeForm?.id) {
              selectForm(state.selectedRace, state.selectedTree, state.activeForm.id);
            }
            const rep = res?.smart_balance_report || {};
            const appliedCnt = rep.total_forms_evaluated || totalEval;
            showToast(tr(
              `Smart Auto-Balance applied to ${appliedCnt} form(s)! (Undo with Ctrl+Z)`,
              `Smart Auto-Balance aplicado em ${appliedCnt} forma(s)! (Desfaça com Ctrl+Z)`
            ));
          }
        );
      } catch (err) {
        showToast(tr(`Smart Auto-Balance error: ${err.message}`, `Erro no Smart Auto-Balance: ${err.message}`), true);
      }
    });

    // Legacy Manual / Custom Rules controls
    el("batchRaceSelect")?.addEventListener("change", () => renderBatchFormsList(true));
    el("batchFormSearch")?.addEventListener("input", () => renderBatchFormsList(false));
    el("batchTierFilter")?.addEventListener("change", () => renderBatchFormsList(false));
    el("batchRuleSelect")?.addEventListener("change", renderBatchRuleParams);

    el("btnBatchSelectAll")?.addEventListener("click", () => {
      document.querySelectorAll("#batchFormsList .batch-form-chk").forEach((c) => {
        c.checked = true;
        _batchSelectedIds.add(c.value);
      });
      updateBatchSelectedBadge(document.querySelectorAll("#batchFormsList .batch-form-chk").length);
    });
    el("btnBatchDeselectAll")?.addEventListener("click", () => {
      document.querySelectorAll("#batchFormsList .batch-form-chk").forEach((c) => {
        c.checked = false;
        _batchSelectedIds.delete(c.value);
      });
      updateBatchSelectedBadge(document.querySelectorAll("#batchFormsList .batch-form-chk").length);
    });
    el("btnBatchInvertSel")?.addEventListener("click", () => {
      document.querySelectorAll("#batchFormsList .batch-form-chk").forEach((c) => {
        c.checked = !c.checked;
        if (c.checked) _batchSelectedIds.add(c.value);
        else _batchSelectedIds.delete(c.value);
      });
      updateBatchSelectedBadge(document.querySelectorAll("#batchFormsList .batch-form-chk").length);
    });

    el("btnConfirmBatch")?.addEventListener("click", async () => {
      const checkedIds = Array.from(document.querySelectorAll("#batchFormsList .batch-form-chk:checked")).map((c) => c.value);
      if (checkedIds.length === 0) {
        showToast(tr("Select at least 1 transformation to balance!", "Selecione ao menos 1 transformação para balancear!"), true);
        return;
      }
      const rule = el("batchRuleSelect")?.value || "teto_hierarquico";
      const raceScope = el("batchRaceSelect")?.value || "all";
      let escopoAlvo = { tipo: "tudo" };
      const resolved = raceScope === "current" ? (state.selectedRace || "all") : raceScope;
      if (resolved === "universal") escopoAlvo = { tipo: "universal" };
      else if (resolved !== "all") escopoAlvo = { tipo: "raca", raca: resolved };

      const payload = {
        regra: rule,
        escopo_alvo: escopoAlvo,
        formas_selecionadas: checkedIds,
      };
      if (rule === "teto_hierarquico") {
        payload.teto_maximo = parseFloat(el("bp_teto_max")?.value || "50");
        payload.piso_minimo = parseFloat(el("bp_piso_min")?.value || "4");
        payload.curva = el("bp_curva")?.value || "suave";
      } else if (rule === "escala_simples") {
        payload.campo = el("bp_campo")?.value || "multiplicadores";
        payload.fator = parseFloat(el("bp_fator")?.value || "1.15");
      } else if (rule === "risco_recompensa") {
        payload.fator_bp = parseFloat(el("bp_fator_bp")?.value || "1.25");
        payload.fator_dreno_ki = parseFloat(el("bp_fator_ki")?.value || "1.4");
        payload.fator_dreno_estamina = parseFloat(el("bp_fator_stm")?.value || "1.35");
      } else if (rule === "teto_maximo") {
        payload.tipo_teto = el("bp_tipo_teto")?.value || "soma";
        payload.limite_maximo = parseFloat(el("bp_limite_max")?.value || "35");
        payload.curva = el("bp_curva")?.value || "suave";
      } else if (rule === "recalcular_tp") {
        payload.ratio_tp_por_bp = parseFloat(el("bp_ratio_tp")?.value || "25000");
        payload.preservar_especiais = Boolean(el("bp_preservar")?.checked ?? true);
      } else if (rule === "normalizar_drenos") {
        payload.teto_dreno_ki = parseFloat(el("bp_teto_ki")?.value || "0.60");
        payload.piso_dreno_ki = parseFloat(el("bp_piso_ki")?.value || "0.05");
        payload.preservar_zero_drain = Boolean(el("bp_preservar_zero")?.checked ?? true);
      } else if (rule === "especializacao") {
        payload.papel = el("bp_papel")?.value || "berserker";
        payload.intensidade = parseFloat(el("bp_intensidade")?.value || "1.0");
      }

      try {
        await withLoadingOverlay(
          tr("Applying Batch Balance...", "Aplicando Balanceamento em Lote..."),
          tr(`Recalculating ${checkedIds.length} transformation(s)...`, `Recalculando ${checkedIds.length} transformação(ões)...`),
          async () => {
            await flushPendingFormUpdate();
            const res = await apiPost("/api/batch-balance", payload);
            el("batchModal").style.display = "none";
            applyServerState(res);
            if (state.selectedRace && state.selectedTree && state.activeForm?.id) {
              selectForm(state.selectedRace, state.selectedTree, state.activeForm.id);
            }
            showToast(tr(
              `Batch balance applied to ${checkedIds.length} form(s)! (Undo with Ctrl+Z)`,
              `Balanceamento aplicado em ${checkedIds.length} forma(s)! (Desfaça com Ctrl+Z)`
            ));
          }
        );
      } catch (err) {
        showToast(tr(`Batch Balance error: ${err.message}`, `Erro no Batch Balance: ${err.message}`), true);
      }
    });
  }

  // ---- Item Picker Modal (Minecraft / DMZ Item Costs — Strictly Installed Mods) ----
  const DMZ_VANILLA_MODS = new Set(["dragonminez", "dmzultra", "dmzsparking", "dmzrevamp", "dmz_passives_plus", "dmzlayers", "minecraft", "tag"]);
  let itemPickerActiveMod = "all";
  let itemPickerCacheKey = "";
  let itemPickerModpackFiltered = false;

  async function ensureItemsCatalog(force = false) {
    const curKey = String(state.catalog?.dmz_config_dir || "__offline__");
    if (!force && Array.isArray(state.itemsCatalog) && state.itemsCatalog.length > 0 && itemPickerCacheKey === curKey) {
      return state.itemsCatalog;
    }
    const res = await apiGet(`/api/items${force ? "?force=1" : ""}`);
    state.itemsCatalog = Array.isArray(res.items) ? res.items : [];
    itemPickerCacheKey = curKey;
    itemPickerModpackFiltered = Boolean(res.modpack_filtered);
    return state.itemsCatalog;
  }

  function renderItemPickerGrid() {
    const listEl = el("itemPickerList");
    const countEl = el("itemPickerCountInfo");
    const tabsEl = el("itemPickerModTabs");
    const modSel = el("itemPickerModSelect");
    const subEl = el("itemPickerSub");
    if (!listEl) return;
    const allItems = (Array.isArray(state.itemsCatalog) ? state.itemsCatalog : []).filter((it) => {
      const m = String(it?.mod || "").toLowerCase();
      if (MANAGED_STUDIO_ADDONS.has(m)) return isAddonActiveInStudio(m);
      return true;
    });
    const dmzOnly = Boolean(el("itemPickerDmzOnly")?.checked ?? true);
    const query = String(el("itemPickerSearch")?.value || "").trim();

    const modCounts = new Map();
    allItems.forEach((it) => {
      const m = it.mod || "other";
      modCounts.set(m, (modCounts.get(m) || 0) + 1);
    });
    const extraModsCount = Array.from(modCounts.keys()).filter((m) => !DMZ_VANILLA_MODS.has(m)).length;

    if (subEl) {
      if (itemPickerModpackFiltered) {
        subEl.textContent = extraModsCount > 0
          ? tr(
              `Filtered strictly to installed mods in your Modpack (${extraModsCount} extra mod(s) available via dropdown).`,
              `Filtrado estritamente aos mods instalados no seu Modpack (${extraModsCount} mod(s) extras disponíveis no seletor).`
            )
          : tr(
              "Filtered strictly to enabled mods installed in your connected Modpack.",
              "Filtrado estritamente aos mods ativos instalados no seu Modpack conectado."
            );
      } else {
        subEl.textContent = tr(
          "Offline reference catalog — connect your Modpack to filter strictly to your installed mods.",
          "Catálogo offline de referência — conecte seu Modpack para filtrar estritamente pelos mods instalados."
        );
      }
    }

    // Populate clean Mod Dropdown (all installed mods, zero pill clutter)
    if (modSel) {
      const prevVal = itemPickerActiveMod;
      modSel.innerHTML = "";
      const dmzBaseCount = allItems.filter((it) => DMZ_VANILLA_MODS.has(it.mod)).length;
      const optAll = document.createElement("option");
      optAll.value = "all";
      optAll.textContent = dmzOnly
        ? tr(`All DMZ & Vanilla (${dmzBaseCount})`, `Todos DMZ & Vanilla (${dmzBaseCount})`)
        : tr(`All Installed Mods (${allItems.length})`, `Todos os Mods Instalados (${allItems.length})`);
      modSel.appendChild(optAll);

      const coreOrder = [
        ["dragonminez", "DragonMineZ"],
        ["dmzultra", "DMZ Ultra"],
        ["dmzrevamp", "DMZ Revamp"],
        ["minecraft", "Minecraft (Vanilla)"],
        ["tag", "Forge Tags (#forge)"],
      ];
      coreOrder.forEach(([mid, mlabel]) => {
        const cnt = modCounts.get(mid) || 0;
        if (!cnt) return;
        const opt = document.createElement("option");
        opt.value = mid;
        opt.textContent = `${mlabel} (${cnt})`;
        modSel.appendChild(opt);
      });
      const extras = Array.from(modCounts.entries())
        .filter(([m]) => !DMZ_VANILLA_MODS.has(m))
        .sort((a, b) => a[0].localeCompare(b[0]));
      if (extras.length > 0) {
        const grp = document.createElement("optgroup");
        grp.label = tr("Other Installed Modpack Mods", "Outros Mods Instalados no Modpack");
        extras.forEach(([mid, cnt]) => {
          const opt = document.createElement("option");
          opt.value = mid;
          opt.textContent = `${mid} (${cnt})`;
          grp.appendChild(opt);
        });
        modSel.appendChild(grp);
      }
      modSel.value = Array.from(modSel.options).some((o) => o.value === prevVal) ? prevVal : "all";
      itemPickerActiveMod = modSel.value;
    }

    // Keep Quick Tabs to 1 single clean row (only core DMZ + Vanilla installed in this modpack)
    if (tabsEl) {
      const visibleTotal = dmzOnly
        ? allItems.filter((it) => DMZ_VANILLA_MODS.has(it.mod)).length
        : allItems.length;
      const quickTabs = [
        { id: "all", label: tr(`All (${visibleTotal})`, `Todos (${visibleTotal})`) },
        { id: "dragonminez", label: `DragonMineZ (${modCounts.get("dragonminez") || 0})` },
        { id: "dmzultra", label: `DMZ Ultra (${modCounts.get("dmzultra") || 0})` },
        { id: "dmzrevamp", label: `DMZ Revamp (${modCounts.get("dmzrevamp") || 0})` },
        { id: "minecraft", label: `Minecraft (${modCounts.get("minecraft") || 0})` },
        { id: "tag", label: `Forge Tags (${modCounts.get("tag") || 0})` },
      ];
      tabsEl.innerHTML = "";
      quickTabs.forEach((md) => {
        if (md.id !== "all" && !modCounts.get(md.id)) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `model-cat-pill${itemPickerActiveMod === md.id ? " active" : ""}`;
        btn.textContent = md.label;
        btn.addEventListener("click", () => {
          itemPickerActiveMod = md.id;
          if (modSel) modSel.value = md.id;
          renderItemPickerGrid();
        });
        tabsEl.appendChild(btn);
      });
    }

    const filtered = allItems.filter((it) => {
      if (itemPickerActiveMod === "all") {
        if (dmzOnly && !DMZ_VANILLA_MODS.has(it.mod)) return false;
      } else if (it.mod !== itemPickerActiveMod) {
        return false;
      }
      if (!query) return true;
      return matchesSearchQuery(`${it.id || ""} ${it.name || ""} ${it.mod || ""}`, query);
    });

    const maxShow = 180;
    const slice = filtered.slice(0, maxShow);
    if (countEl) {
      countEl.textContent = filtered.length > maxShow
        ? tr(
            `Showing ${maxShow} of ${filtered.length} matching items (type to refine)`,
            `Mostrando ${maxShow} de ${filtered.length} itens encontrados (digite para refinar)`
          )
        : tr(`${filtered.length} item(s) found`, `${filtered.length} item(ns) encontrado(s)`);
    }

    if (slice.length === 0) {
      listEl.innerHTML = `<div class="text-xs text-muted" style="grid-column:1/-1; padding:16px; text-align:center;">${tr("No items matched your filter.", "Nenhum item encontrado neste filtro.")}</div>`;
      return;
    }

    listEl.innerHTML = "";
    slice.forEach((it) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "item-picker-card";
      const modCls = ["dmzultra", "minecraft", "tag"].includes(it.mod) ? ` mod-${it.mod}` : "";
      card.innerHTML = `
        <div class="item-picker-card-top">
          <span class="item-picker-name" title="${escapeHtml(it.name)}">${escapeHtml(it.name)}</span>
          <span class="item-picker-mod${modCls}">${escapeHtml(it.mod || "mod")}</span>
        </div>
        <span class="item-picker-id" title="${escapeHtml(it.id)}">${escapeHtml(it.id)}</span>
      `;
      card.addEventListener("click", () => {
        if (el("newItemCostId")) {
          el("newItemCostId").value = it.id;
          el("newItemCostId").focus();
        }
        if (el("itemPickerModal")) el("itemPickerModal").style.display = "none";
        showToast(tr(`Selected item: ${it.id}`, `Item selecionado: ${it.id}`));
      });
      listEl.appendChild(card);
    });
  }

  function initItemPickerModal() {
    el("btnOpenItemPicker")?.addEventListener("click", async () => {
      const modal = el("itemPickerModal");
      if (!modal) return;
      modal.style.display = "flex";
      itemPickerActiveMod = "all";
      if (el("itemPickerSearch")) el("itemPickerSearch").value = "";
      if (el("itemPickerDmzOnly")) el("itemPickerDmzOnly").checked = true;
      if (el("itemPickerList")) {
        el("itemPickerList").innerHTML = `<div class="text-xs text-muted" style="grid-column:1/-1; padding:16px; text-align:center;">${tr("Loading item catalog...", "Carregando catálogo de itens...")}</div>`;
      }
      try {
        await ensureItemsCatalog(false);
        renderItemPickerGrid();
        el("itemPickerSearch")?.focus();
      } catch (err) {
        if (el("itemPickerList")) {
          el("itemPickerList").innerHTML = `<div class="text-xs text-muted" style="grid-column:1/-1; padding:16px; text-align:center;">${escapeHtml(err.message)}</div>`;
        }
      }
    });
    el("itemPickerSearch")?.addEventListener("input", renderItemPickerGrid);
    el("itemPickerDmzOnly")?.addEventListener("change", () => {
      if (el("itemPickerDmzOnly")?.checked && !DMZ_VANILLA_MODS.has(itemPickerActiveMod)) {
        itemPickerActiveMod = "all";
      }
      renderItemPickerGrid();
    });
    el("itemPickerModSelect")?.addEventListener("change", () => {
      const picked = el("itemPickerModSelect")?.value || "all";
      itemPickerActiveMod = picked;
      if (picked !== "all" && !DMZ_VANILLA_MODS.has(picked) && el("itemPickerDmzOnly")) {
        el("itemPickerDmzOnly").checked = false;
      }
      renderItemPickerGrid();
    });
    el("btnCloseItemPicker")?.addEventListener("click", () => {
      if (el("itemPickerModal")) el("itemPickerModal").style.display = "none";
    });
    el("btnCloseItemPickerHeader")?.addEventListener("click", () => {
      if (el("itemPickerModal")) el("itemPickerModal").style.display = "none";
    });
  }

  // ---- Share Mastery Forms Picker Modal ----
  function renderShareMasteryPickerList() {
    const listEl = el("shareMasteryList");
    if (!listEl || !state.catalog) return;
    const query = String(el("shareMasterySearch")?.value || "").trim();
    const curIds = new Set(
      String(el("mst_share_with")?.value || "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    );
    const activeId = String(state.activeForm?.id || "").toLowerCase();
    const forms = [];
    if (state.selectedRace === "universal") {
      Object.entries(state.catalog.formas_universais_e_stack || {}).forEach(([tKey, tObj]) => {
        (tObj?.formas || []).forEach((f) => {
          if (f?.id && !isFormHiddenByDisabledAddons(f) && String(f.id).toLowerCase() !== activeId) {
            forms.push({ id: f.id, nome: f.nome || f.id, tree: tKey });
          }
        });
      });
    } else if (state.selectedRace && state.catalog.racas?.[state.selectedRace]) {
      const trees = state.catalog.racas[state.selectedRace].arvores_de_transformacao || {};
      Object.entries(trees).forEach(([tKey, tObj]) => {
        (tObj?.formas || []).forEach((f) => {
          if (f?.id && !isFormHiddenByDisabledAddons(f) && String(f.id).toLowerCase() !== activeId) {
            forms.push({ id: f.id, nome: f.nome || f.id, tree: tKey });
          }
        });
      });
    }

    const filtered = forms.filter(
      (f) => !query || matchesSearchQuery(`${f.id} ${f.nome} ${f.tree}`, query)
    );

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="text-xs text-muted" style="padding:14px; text-align:center;">${tr("No other forms found in this race.", "Nenhuma outra forma encontrada nesta raça.")}</div>`;
      return;
    }

    listEl.innerHTML = "";
    filtered.forEach((f) => {
      const row = document.createElement("label");
      row.className = "batch-form-row";
      const checked = curIds.has(f.id.toLowerCase());
      row.innerHTML = `
        <span class="batch-form-row-left">
          <input type="checkbox" class="share-mastery-chk" value="${escapeHtml(f.id)}" ${checked ? "checked" : ""} />
          <span class="batch-form-row-name">${escapeHtml(f.nome)}</span>
        </span>
        <span class="text-xs text-muted">${escapeHtml(f.tree)} · <code>${escapeHtml(f.id)}</code></span>
      `;
      listEl.appendChild(row);
    });
  }

  function initShareMasteryPickerModal() {
    el("btnOpenShareMasteryPicker")?.addEventListener("click", () => {
      const modal = el("shareMasteryPickerModal");
      if (!modal) return;
      if (el("shareMasterySearch")) el("shareMasterySearch").value = "";
      renderShareMasteryPickerList();
      modal.style.display = "flex";
    });
    el("shareMasterySearch")?.addEventListener("input", renderShareMasteryPickerList);
    el("btnCancelShareMastery")?.addEventListener("click", () => {
      if (el("shareMasteryPickerModal")) el("shareMasteryPickerModal").style.display = "none";
    });
    el("btnCloseShareMasteryHeader")?.addEventListener("click", () => {
      if (el("shareMasteryPickerModal")) el("shareMasteryPickerModal").style.display = "none";
    });
    el("btnApplyShareMastery")?.addEventListener("click", () => {
      const checked = Array.from(document.querySelectorAll(".share-mastery-chk:checked"))
        .map((c) => c.value.trim())
        .filter(Boolean);
      const inp = el("mst_share_with");
      if (inp) {
        inp.value = checked.join(", ");
        inp.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (el("mst_share_mult") && checked.length > 0 && parseFloat(el("mst_share_mult").value || "0") <= 0) {
        el("mst_share_mult").value = "0.5";
        el("mst_share_mult").dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (el("shareMasteryPickerModal")) el("shareMasteryPickerModal").style.display = "none";
    });
  }

  function initUpdateChecker() {
    el("btnUpdateBadge")?.addEventListener("click", openUpdateInfoModal);
    el("btnCloseUpdateInfoHeader")?.addEventListener("click", () => (el("updateInfoModal").style.display = "none"));
    el("btnCloseUpdateInfo")?.addEventListener("click", () => (el("updateInfoModal").style.display = "none"));
    el("btnRecheckUpdate")?.addEventListener("click", async () => {
      await checkGithubUpdates(true);
      openUpdateInfoModal();
    });
    el("btnOpenUpdateGithub")?.addEventListener("click", async () => {
      try {
        await apiPost("/api/open-url", {
          url: state.updateInfo?.release_url || "https://github.com/FPGAMESBR/Capsule-Studio-DMZ/releases",
        });
      } catch (err) {
        showToast(tr(`Failed to open link: ${err.message}`, `Erro ao abrir link: ${err.message}`), true);
      }
    });
  }

  // Bootstrapping
  window.addEventListener("DOMContentLoaded", async () => {
    try {
      initLocaleDecimalInputs();
      initThreePreview();
      bindInputEvents();
      bindModals();
      bindPassivesStudio();
      initModelPickerModal();
      initCloneFormModal();
      initNewRaceModal();
      initEditRaceModal();
      initLineGenModal();
      initSimStackModal();
      initConnectModpackModal();
      initVisualDropModal();
      initUpdateChecker();
      initConfirmModal();
      initFloatingHelpTooltips();
      initSagaTwoStepControls();
      initBatchBalanceModal();
      initItemPickerModal();
      initShareMasteryPickerModal();

      // Language Toggle (English default)
      el("btnLangToggle")?.addEventListener("click", () => {
        applyLanguage(state.language === "pt" ? "en" : "pt");
      });
      applyLanguage(state.language || "en");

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
      checkGithubUpdates(false);
      ensurePassivesData(false).then(() => {
        if (state.selectedRace) populateInspectorRacialSkill(state.selectedRace);
      });
    } catch (err) {
      console.error("Initialization error:", err);
      showToast(tr(`Failed to load state: ${err.message}`, `Erro ao carregar estado: ${err.message}`), true);
    }
  });
})();
