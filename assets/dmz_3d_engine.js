/* ==========================================================================
   KiForge: DMZ Form Studio — Real GeckoLib 3D Engine & 3-Mod Aura Renderer
   Carrega modelos .geo.json reais (corpos + cabelos decodificados de HairPresets),
   texturas .png reais (skins + overlays faciais mapeados via UV) e os 3 sistemas
   de aura reais (dragonminez, dmzultra, dmzsparking) em escala 1:1 de pixels
   do Minecraft (altura do personagem = 32 unidades, pivô da cabeça = [0, 24, 0]).
   ========================================================================== */
(function () {
  "use strict";

  const BUNDLED_BASE = "/assets/dmz_bundled_cache";

  // Mapeamento completo das raças para modelos .geo.json, skins .png e padrões reais de character.json
  const RACE_MODEL_MAP = {
    saiyan: {
      customModel: "",
      body: "bodies/human.geo.json",
      skin: "skins/humansaiyan/bodytype_male_1_layer1.png",
      shadow: "skins/humansaiyan/bodytype_male_1_layer1_shadow.png",
      eye0: "overlays/humansaiyan/faces/humansaiyan_eye_0_0.png",
      eye1: "overlays/humansaiyan/faces/humansaiyan_eye_0_1.png",
      eye2: "overlays/humansaiyan/faces/humansaiyan_eye_0_2.png",
      eye3: "overlays/humansaiyan/faces/humansaiyan_eye_0_3.png",
      mouth: "overlays/humansaiyan/faces/humansaiyan_mouth_0.png",
      defaultBodyType: 0,
      defaultHairType: "1",
      defaultHairColor: "#222629",
      defaultColors: { body1: "#FFD3C9", body2: "#572117", body3: "#FFD3C9", eye: "#222629" },
      tail: true,
      hasHair: true,
    },
    human: {
      customModel: "",
      body: "bodies/human.geo.json",
      skin: "skins/humansaiyan/bodytype_male_1_layer1.png",
      shadow: "skins/humansaiyan/bodytype_male_1_layer1_shadow.png",
      eye0: "overlays/humansaiyan/faces/humansaiyan_eye_0_0.png",
      eye1: "overlays/humansaiyan/faces/humansaiyan_eye_0_1.png",
      eye2: "overlays/humansaiyan/faces/humansaiyan_eye_0_2.png",
      eye3: "overlays/humansaiyan/faces/humansaiyan_eye_0_3.png",
      mouth: "overlays/humansaiyan/faces/humansaiyan_mouth_0.png",
      defaultBodyType: 0,
      defaultHairType: "1",
      defaultHairColor: "#222629",
      defaultColors: { body1: "#FFD3C9", body2: "#FFD3C9", body3: "#FFD3C9", eye: "#222629" },
      tail: false,
      hasHair: true,
    },
    namekian: {
      customModel: "",
      body: "bodies/human.geo.json",
      fallbackBody: "bodies/namekian_demonkingyouth_male.geo.json",
      skin: "skins/namekian/bodytype_0_layer1.png",
      shadow: "skins/namekian/bodytype_0_layer1_shadow.png",
      layer2: "skins/namekian/bodytype_0_layer2.png",
      layer3: "skins/namekian/bodytype_0_layer3.png",
      eye0: "overlays/namekian/faces/namekian_eye_0_0.png",
      eye1: "overlays/namekian/faces/namekian_eye_0_1.png",
      eye2: "overlays/namekian/faces/namekian_eye_0_2.png",
      eye3: "overlays/namekian/faces/namekian_eye_0_3.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#80FF69",
      defaultColors: { body1: "#1FAA24", body2: "#BB2024", body3: "#FF86A6", eye: "#222629" },
      raceParts: ["antennas1"],
      tail: false,
      hasHair: false,
    },
    frostdemon: {
      customModel: "",
      body: "bodies/frostdemon.geo.json",
      skin: "skins/frostdemon/bodytype_0_layer1.png",
      shadow: "skins/frostdemon/bodytype_0_layer1_shadow.png",
      layer2: "skins/frostdemon/bodytype_0_layer2.png",
      layer3: "skins/frostdemon/bodytype_0_layer3.png",
      layer4: "skins/frostdemon/bodytype_0_layer4.png",
      layer5: "skins/frostdemon/bodytype_0_layer5.png",
      eye0: "overlays/frostdemon/faces/frostdemon_eye_0_0.png",
      eye1: "overlays/frostdemon/faces/frostdemon_eye_0_1.png",
      eye2: "overlays/frostdemon/faces/frostdemon_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#8B1BCC",
      defaultColors: { body1: "#FFFFFF", body2: "#E8A2FF", body3: "#FF39A9", body4: "#311042", body5: "#F8FAFC", eye: "#FF001D" },
      tail: true,
      hasHair: false,
    },
    bioandroid: {
      customModel: "",
      body: "bodies/bioandroid.geo.json",
      skin: "skins/bioandroid/base_0_layer1.png",
      layer2: "skins/bioandroid/base_0_layer2.png",
      layer3: "skins/bioandroid/base_0_layer3.png",
      layer4: "skins/bioandroid/base_0_layer4.png",
      layer5: "skins/bioandroid/base_0_layer5.png",
      eye0: "overlays/bioandroid/faces/base_eye_1_layer0.png",
      eye1: "overlays/bioandroid/faces/base_eye_1_layer1.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#38628F",
      defaultColors: { body1: "#396E14", body2: "#C7B022", body3: "#FA9A02", body4: "#1E293B", body5: "#9333EA", eye: "#2E2424", eye2: "#F06F6E" },
      tail: true,
      hasHair: false,
    },
    majin: {
      customModel: "",
      body: "bodies/majin.geo.json",
      skin: "skins/majin/bodytype_male_0_layer1.png",
      shadow: "skins/majin/bodytype_male_0_layer1_shadow.png",
      eye0: "overlays/humansaiyan/faces/humansaiyan_eye_0_0.png",
      eye1: "overlays/humansaiyan/faces/humansaiyan_eye_0_1.png",
      eye2: "overlays/humansaiyan/faces/humansaiyan_eye_0_2.png",
      eye3: "overlays/humansaiyan/faces/humansaiyan_eye_0_3.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#FFA4FF",
      defaultColors: { body1: "#FFA4FF", body2: "#FFA4FF", body3: "#FFA4FF", eye: "#B40000" },
      raceParts: ["ears3"],
      tail: false,
      hasHair: false,
    },
    android: {
      customModel: "",
      body: "bodies/human.geo.json",
      skin: "skins/humansaiyan/bodytype_male_1_layer1.png",
      shadow: "skins/humansaiyan/bodytype_male_1_layer1_shadow.png",
      overlaySkin: "skins/male_android.png",
      eye0: "overlays/humansaiyan/faces/humansaiyan_eye_0_0.png",
      eye1: "overlays/humansaiyan/faces/humansaiyan_eye_0_1.png",
      eye2: "overlays/humansaiyan/faces/humansaiyan_eye_0_2.png",
      eye3: "overlays/humansaiyan/faces/humansaiyan_eye_0_3.png",
      mouth: "overlays/humansaiyan/faces/humansaiyan_mouth_0.png",
      defaultBodyType: 0,
      defaultHairType: "1",
      defaultHairColor: "#222629",
      defaultColors: { body1: "#FFD3C9", body2: "#3B82F6", body3: "#1E293B", eye: "#38BDF8" },
      tail: false,
      hasHair: true,
    },
    demon: {
      customModel: "demon",
      body: "bodies/demon_male.geo.json",
      fallbackBody: "bodies/makaijin_male.geo.json",
      skin: "skins/demon/demon_male_0_layer1.png",
      layer2: "skins/demon/demon_male_0_layer2.png",
      layer3: "skins/demon/demon_male_0_layer3.png",
      eye0: "overlays/demon/faces/demon_eye_0_0.png",
      eye1: "overlays/demon/faces/demon_eye_0_1.png",
      eye2: "overlays/demon/faces/demon_eye_0_2.png",
      defaultBodyType: 1,
      defaultHairType: "7",
      defaultHairColor: "#FFFFFF",
      defaultColors: { body1: "#9DC7EB", body2: "#9DC7EB", body3: "#9DC7EB", eye: "#D0C64F" },
      tail: false,
      hasHair: true,
    },
    makaijin: {
      customModel: "makaijin",
      body: "bodies/makaijin_male.geo.json",
      skin: "skins/makaijin/makaijin_male_0_layer1.png",
      shadow: "skins/makaijin/makaijin_male_0_layer1_shadow.png",
      layer2: "skins/makaijin/makaijin_male_0_layer2.png",
      layer3: "skins/makaijin/makaijin_male_0_layer3.png",
      eye0: "overlays/makaijin/faces/makaijin_eye_0_0.png",
      eye1: "overlays/makaijin/faces/makaijin_eye_0_1.png",
      eye2: "overlays/makaijin/faces/makaijin_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "1",
      defaultHairColor: "#1C1618",
      defaultColors: { body1: "#A63A3A", body2: "#463638", body3: "#FF6A1F", eye: "#FFB627" },
      tail: false,
      hasHair: true,
    },
    glind: {
      customModel: "human",
      body: "bodies/human.geo.json",
      fallbackBody: "bodies/glindtrueform.geo.json",
      skin: "skins/humansaiyan/bodytype_male_1_layer1.png",
      shadow: "skins/humansaiyan/bodytype_male_1_layer1_shadow.png",
      eye0: "overlays/glind/faces/glind_eye_0_0.png",
      eye1: "overlays/glind/faces/glind_eye_0_1.png",
      eye2: "overlays/glind/faces/glind_eye_0_2.png",
      defaultBodyType: 1,
      defaultHairType: "28",
      defaultHairColor: "#EDEDED",
      defaultColors: { body1: "#D2A3DA", body2: "#D2A3DA", body3: "#D2A3DA", eye: "#222629" },
      tail: false,
      hasHair: true,
    },
    angel: {
      customModel: "angel",
      body: "bodies/angel_male.geo.json",
      skin: "skins/angel/angel_male_0_layer1.png",
      layer2: "skins/angel/angel_male_0_layer2.png",
      layer3: "skins/angel/angel_male_0_layer3.png",
      eye0: "overlays/angel/faces/angel_attendant_eye_0_0.png",
      eye1: "overlays/angel/faces/angel_attendant_eye_0_1.png",
      eye2: "overlays/angel/faces/angel_attendant_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "11",
      defaultHairColor: "#F4F6FF",
      defaultColors: { body1: "#B9E6FB", body2: "#A8304E", body3: "#9FD8FF", eye: "#9A7CFF" },
      tail: false,
      hasHair: true,
    },
    heeter: {
      customModel: "heeter",
      body: "bodies/heeter_male.geo.json",
      skin: "skins/heeter/heeter_male_0_layer1.png",
      layer2: "skins/heeter/heeter_male_0_layer2.png",
      layer3: "skins/heeter/heeter_male_0_layer3.png",
      eye0: "overlays/heeter/faces/heeter_eye_0_0.png",
      eye1: "overlays/heeter/faces/heeter_eye_0_1.png",
      eye2: "overlays/heeter/faces/heeter_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#3A2A5E",
      defaultColors: { body1: "#4A8FD8", body2: "#1E3C78", body3: "#FFFFFF", eye: "#F2C14E" },
      tail: false,
      hasHair: true,
    },
    cerealian: {
      customModel: "cerealian",
      body: "bodies/cerealian_male.geo.json",
      skin: "skins/cerealian/cerealian_male_0_layer1.png",
      layer2: "skins/cerealian/cerealian_male_0_layer2.png",
      layer3: "skins/cerealian/cerealian_male_0_layer3.png",
      eye0: "overlays/cerealian/faces/cerealian_eye_0_0.png",
      eye1: "overlays/cerealian/faces/cerealian_eye_0_1.png",
      eye2: "overlays/cerealian/faces/cerealian_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#A6DCCB",
      defaultColors: { body1: "#F0DCCB", body2: "#4E9C72", body3: "#FFFFFF", eye: "#D8262E", eye2: "#3E9A5A" },
      tail: false,
      hasHair: true,
    },
    seiunjin: {
      customModel: "seiunjin",
      body: "bodies/seiunjin_male.geo.json",
      skin: "skins/seiunjin/seiunjin_male_0_layer1.png",
      layer2: "skins/seiunjin/seiunjin_male_0_layer2.png",
      layer3: "skins/seiunjin/seiunjin_male_0_layer3.png",
      eye0: "overlays/seiunjin/faces/seiunjin_eye_0_0.png",
      eye1: "overlays/seiunjin/faces/seiunjin_eye_0_1.png",
      eye2: "overlays/seiunjin/faces/seiunjin_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#FFF1C9",
      defaultColors: { body1: "#3B3F8C", body2: "#B04FA8", body3: "#FFF1C9", eye: "#7FF3FF" },
      tail: false,
      hasHair: true,
    },
    sekhari: {
      customModel: "sekhari",
      body: "bodies/sekhari_male.geo.json",
      skin: "skins/sekhari/sekhari_male_0_layer1.png",
      layer2: "skins/sekhari/sekhari_male_0_layer2.png",
      layer3: "skins/sekhari/sekhari_male_0_layer3.png",
      eye0: "overlays/sekhari/faces/sekhari_eye_0_0.png",
      eye1: "overlays/sekhari/faces/sekhari_eye_0_1.png",
      eye2: "overlays/sekhari/faces/sekhari_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#3B2316",
      defaultColors: { body1: "#D8A452", body2: "#5E3920", body3: "#F1E0B8", eye: "#FFB020" },
      tail: true,
      hasHair: true,
    },
    shadowdragon: {
      customModel: "shadowdragon",
      body: "bodies/shadowdragon_male.geo.json",
      skin: "skins/shadowdragon/shadowdragon_female_0_layer1.png",
      layer2: "skins/shadowdragon/shadowdragon_female_0_layer2.png",
      layer3: "skins/shadowdragon/shadowdragon_female_0_layer3.png",
      eye0: "overlays/shadowdragon/faces/shadowdragon_eye_0_0.png",
      eye1: "overlays/shadowdragon/faces/shadowdragon_eye_0_1.png",
      eye2: "overlays/shadowdragon/faces/shadowdragon_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#141418",
      defaultColors: { body1: "#E2E8F0", body2: "#1E3A8A", body3: "#DC2626", eye: "#DC2626" },
      tail: true,
      hasHair: false,
    },
    soulreaper: {
      customModel: "soulreaper",
      body: "bodies/soulreaper_male.geo.json",
      skin: "skins/soulreaper/soulreaper_male_0_layer1.png",
      layer2: "skins/soulreaper/soulreaper_male_0_layer2.png",
      layer3: "skins/soulreaper/soulreaper_male_0_layer3.png",
      eye0: "overlays/soulreaper/faces/soulreaper_eye_0_0.png",
      eye1: "overlays/soulreaper/faces/soulreaper_eye_0_1.png",
      eye2: "overlays/soulreaper/faces/soulreaper_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "1",
      defaultHairColor: "#E8782A",
      defaultColors: { body1: "#E8BE9A", body2: "#16161C", body3: "#ECE9E2", eye: "#7A4A2A" },
      tail: false,
      hasHair: true,
    },
    sphinxian: {
      customModel: "sphinxian",
      body: "bodies/sphinxian_male.geo.json",
      skin: "skins/sphinxian/sphinxian_male_0_layer1.png",
      layer2: "skins/sphinxian/sphinxian_male_0_layer2.png",
      layer3: "skins/sphinxian/sphinxian_male_0_layer3.png",
      eye0: "overlays/sphinxian/faces/sphinxian_eye_0_0.png",
      eye1: "overlays/sphinxian/faces/sphinxian_eye_0_1.png",
      eye2: "overlays/sphinxian/faces/sphinxian_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "5",
      defaultHairColor: "#17131D",
      defaultColors: { body1: "#8154B8", body2: "#633596", body3: "#B78CE4", eye: "#43E681" },
      tail: true,
      hasHair: true,
    },
    taimujin: {
      customModel: "taimujin",
      body: "bodies/taimujin_male.geo.json",
      skin: "skins/taimujin/taimujin_male_0_layer1.png",
      layer2: "skins/taimujin/taimujin_male_0_layer2.png",
      layer3: "skins/taimujin/taimujin_male_0_layer3.png",
      eye0: "overlays/taimujin/faces/taimujin_absolutetime_eye_0_0.png",
      eye1: "overlays/taimujin/faces/taimujin_absolutetime_eye_0_1.png",
      eye2: "overlays/taimujin/faces/taimujin_absolutetime_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#1B1B24",
      defaultColors: { body1: "#CC97FB", body2: "#FFFFFF", body3: "#FFFFFF", eye: "#F5C842" },
      tail: false,
      hasHair: false,
    },
    fullbringer: {
      customModel: "fullbringer",
      body: "bodies/fullbringer_male.geo.json",
      skin: "skins/fullbringer/fullbringer_male_0_layer1.png",
      layer2: "skins/fullbringer/fullbringer_male_0_layer2.png",
      layer3: "skins/fullbringer/fullbringer_male_0_layer3.png",
      eye0: "overlays/fullbringer/faces/fullbringer_eye_0_0.png",
      eye1: "overlays/fullbringer/faces/fullbringer_eye_0_1.png",
      eye2: "overlays/fullbringer/faces/fullbringer_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "1",
      defaultHairColor: "#2A211C",
      defaultColors: { body1: "#E2B48E", body2: "#2E3442", body3: "#E9E4DA", eye: "#5A4632" },
      tail: false,
      hasHair: true,
    },
    bleach_hollow: {
      customModel: "bleach_hollow",
      body: "bodies/bleach_hollow_male.geo.json",
      skin: "skins/bleach_hollow/bleach_hollow_male_0_layer1.png",
      layer2: "skins/bleach_hollow/bleach_hollow_male_0_layer2.png",
      layer3: "skins/bleach_hollow/bleach_hollow_male_0_layer3.png",
      eye0: "overlays/bleach_hollow/faces/bleach_hollow_eye_0_0.png",
      eye1: "overlays/bleach_hollow/faces/bleach_hollow_eye_0_1.png",
      eye2: "overlays/bleach_hollow/faces/bleach_hollow_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#2A211C",
      defaultColors: { body1: "#3A3840", body2: "#E2DCCB", body3: "#24222A", eye: "#5A4632" },
      tail: false,
      hasHair: false,
    },
    bleach_quincy: {
      customModel: "bleach_quincy",
      body: "bodies/bleach_quincy_male.geo.json",
      skin: "skins/bleach_quincy/bleach_quincy_male_0_layer1.png",
      layer2: "skins/bleach_quincy/bleach_quincy_male_0_layer2.png",
      layer3: "skins/bleach_quincy/bleach_quincy_male_0_layer3.png",
      eye0: "overlays/bleach_quincy/faces/bleach_quincy_eye_0_0.png",
      eye1: "overlays/bleach_quincy/faces/bleach_quincy_eye_0_1.png",
      eye2: "overlays/bleach_quincy/faces/bleach_quincy_eye_0_2.png",
      defaultBodyType: 0,
      defaultHairType: "1",
      defaultHairColor: "#2A211C",
      defaultColors: { body1: "#E3BD9B", body2: "#F3F5FF", body3: "#387FDC", eye: "#5A4632" },
      tail: false,
      hasHair: true,
    },
    alien: {
      customModel: "",
      body: "bodies/human.geo.json",
      skin: "skins/alien/alien_male_0_layer1.png",
      layer2: "skins/alien/alien_male_0_layer2.png",
      layer3: "skins/alien/alien_male_0_layer3.png",
      eye0: "overlays/alien/faces/alien_eye_0_0.png",
      eye1: "overlays/alien/faces/alien_eye_0_1.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#60A5FA",
      defaultColors: { body1: "#60A5FA", body2: "#1E3A8A", body3: "#FDE047", eye: "#FDE047" },
      tail: false,
      hasHair: false,
    },
    oozaru: {
      customModel: "oozaru",
      body: "bodies/oozaru.geo.json",
      skin: "skins/humansaiyan/oozaru_layer1.png",
      layer2: "skins/humansaiyan/oozaru_layer2.png",
      layer3: "skins/humansaiyan/oozaru_layer3.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#5C3A21",
      defaultColors: { body1: "#5C3A21", body2: "#D2A679", body3: "#3A2210", eye: "#EF4444" },
      tail: true,
      hasHair: false,
    },
  };

  // Mapeamento de tipo de cabelo da forma -> arquivo .geo.json real em dmz_bundled_cache/hairs/ ("" = careca/empty)
  const HAIR_SLUG_MAP = {
    base: "hairs/base.geo.json",
    default: "hairs/base.geo.json",
    normal: "hairs/base.geo.json",
    empty: "",
    bald: "",
    none: "",
    "0": "",
    ssj: "hairs/ssj.geo.json",
    ssj1: "hairs/ssj.geo.json",
    supersaiyan: "hairs/ssj.geo.json",
    ssj2: "hairs/ssj2.geo.json",
    supersaiyan2: "hairs/ssj2.geo.json",
    ssj3: "hairs/ssj3.geo.json",
    supersaiyan3: "hairs/ssj3.geo.json",
    ssj3_long: "hairs/ssj3_long.geo.json",
    ssj4: "hairs/ssj4.geo.json",
    supersaiyan4: "hairs/ssj4.geo.json",
    beast: "hairs/ssj2.geo.json",
    ultra: "hairs/ssj.geo.json",
  };

  const geoJsonCache = new Map();
  const textureCache = new Map();
  const imageCache = new Map();
  let bundledManifest = null;

  function normalizeBundledUrl(pathOrUrl) {
    if (!pathOrUrl) return "";
    const clean = String(pathOrUrl).trim();
    if (clean.startsWith("http://") || clean.startsWith("https://") || clean.startsWith("/")) {
      return clean;
    }
    return BUNDLED_BASE + "/" + clean.replace(/^\/+/, "");
  }

  async function fetchJsonCached(url) {
    const fullUrl = normalizeBundledUrl(url);
    if (geoJsonCache.has(fullUrl)) {
      return geoJsonCache.get(fullUrl);
    }
    const resp = await fetch(fullUrl);
    if (!resp.ok) {
      throw new Error("Falha ao carregar JSON: " + fullUrl);
    }
    const data = await resp.json();
    geoJsonCache.set(fullUrl, data);
    return data;
  }

  const FOUR_FRAME_SHEET_NAMES = [
    "god_aura.png",
    "kakarot_aura.png",
    "base_aura.png",
    "flame_sheet.png",
    "flame_tongue.png",
    "pressure_ring.png",
    "base_cross.png",
    "kakarot_cross.png",
    "god_cross.png",
  ];

  function isFourFrameSheetUrl(url) {
    const low = String(url || "").toLowerCase();
    return FOUR_FRAME_SHEET_NAMES.some((name) => low.endsWith(name));
  }

  function loadTextureCached(url, repeatWrap) {
    if (!window.THREE || !url) return null;
    const fullUrl = normalizeBundledUrl(url);
    const isFourFrame = isFourFrameSheetUrl(fullUrl);
    const cacheKey = fullUrl + (repeatWrap ? "#repeat" : "#clamp") + (isFourFrame ? "#4f" : "");
    if (textureCache.has(cacheKey)) {
      return textureCache.get(cacheKey);
    }
    const loader = new THREE.TextureLoader();
    const tex = loader.load(fullUrl);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    if (THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if (THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
    if (isFourFrame) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(0.25, 1.0);
      tex.offset.set(0.0, 0.0);
      tex.userData = { isFourFrameSheet: true };
    } else if (repeatWrap) {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    } else {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    textureCache.set(cacheKey, tex);
    return tex;
  }

  function loadImageCached(url) {
    const fullUrl = normalizeBundledUrl(url);
    if (imageCache.has(fullUrl)) {
      return imageCache.get(fullUrl);
    }
    const promise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = fullUrl;
    });
    imageCache.set(fullUrl, promise);
    return promise;
  }

  async function loadBundledManifest() {
    if (bundledManifest) return bundledManifest;
    try {
      const res = await fetch("/api/bundled-assets/manifest");
      if (res.ok) {
        const payload = await res.json();
        if (payload && payload.manifest) {
          bundledManifest = payload.manifest;
          return bundledManifest;
        }
      }
    } catch (_) {
      // Fallback para manifesto estático
    }
    try {
      bundledManifest = await fetchJsonCached(BUNDLED_BASE + "/asset_manifest.json");
    } catch (_) {
      bundledManifest = { hairs: [], bodies: [], skins: [], overlays: [], auras: {} };
    }
    return bundledManifest;
  }

  /**
   * Mapeia coordenadas UV do padrão Bedrock / GeckoLib / Blockbench em cada face do BoxGeometry.
   * No modelo Bedrock do Minecraft:
   *  - Frente do personagem (North) = -Z (faceIdx = 5 no BoxGeometry do Three.js)
   *  - Costas do personagem (South) = +Z (faceIdx = 4 no BoxGeometry do Three.js)
   *  - Braço Esquerdo / Lado Leste (East) = +X (faceIdx = 0)
   *  - Braço Direito / Lado Oeste (West) = -X (faceIdx = 1)
   *  - Topo (Up) = +Y (faceIdx = 2)
   *  - Base (Down) = -Y (faceIdx = 3)
   */
  function applyBoxUVs(geometry, uvConfig, size, texWidth, texHeight, mirror) {
    if (!uvConfig || !geometry.attributes.uv) return;
    const uvs = geometry.attributes.uv;
    const w = Math.floor(size[0]);
    const h = Math.floor(size[1]);
    const d = Math.floor(size[2]);

    function setFaceUV(faceIdx, u1, v1, u2, v2, flipH) {
      const nx1 = u1 / texWidth;
      const ny1 = 1.0 - v2 / texHeight;
      const nx2 = u2 / texWidth;
      const ny2 = 1.0 - v1 / texHeight;
      const offset = faceIdx * 4;
      if (flipH) {
        uvs.setXY(offset + 0, nx2, ny2);
        uvs.setXY(offset + 1, nx1, ny2);
        uvs.setXY(offset + 2, nx2, ny1);
        uvs.setXY(offset + 3, nx1, ny1);
      } else {
        uvs.setXY(offset + 0, nx1, ny2);
        uvs.setXY(offset + 1, nx2, ny2);
        uvs.setXY(offset + 2, nx1, ny1);
        uvs.setXY(offset + 3, nx2, ny1);
      }
    }

    if (Array.isArray(uvConfig) && uvConfig.length >= 2) {
      const u = uvConfig[0];
      const v = uvConfig[1];
      // +X (East / Left side) e -X (West / Right side)
      if (mirror) {
        setFaceUV(0, u, v + d, u + d, v + d + h, true);
        setFaceUV(1, u + d + w, v + d, u + d + w + d, v + d + h, true);
      } else {
        setFaceUV(0, u + d + w, v + d, u + d + w + d, v + d + h, false);
        setFaceUV(1, u, v + d, u + d, v + d + h, false);
      }
      // +Y (Up / Top) e -Y (Down / Bottom)
      setFaceUV(2, u + d, v, u + d + w, v + d, mirror);
      setFaceUV(3, u + d + w, v, u + d + w + w, v + d, mirror);
      // +Z (South / Back) e -Z (North / Front)
      setFaceUV(4, u + d + w + d, v + d, u + d + w + d + w, v + d + h, mirror);
      setFaceUV(5, u + d, v + d, u + d + w, v + d + h, mirror);
    } else if (typeof uvConfig === "object") {
      // Mapeamento Per-Face UV do Blockbench / GeckoLib
      const faceOrder = ["east", "west", "up", "down", "south", "north"];
      const posAttr = geometry.attributes.position;
      faceOrder.forEach((fName, idx) => {
        const fData = uvConfig[fName];
        if (fData && Array.isArray(fData.uv)) {
          const usz = Array.isArray(fData.uv_size) ? fData.uv_size : [w, h];
          setFaceUV(
            idx,
            fData.uv[0],
            fData.uv[1],
            fData.uv[0] + usz[0],
            fData.uv[1] + usz[1],
            Boolean(mirror)
          );
        } else {
          // Face omitida em UV por face não existe no GeckoLib/Blockbench (evita desenhar o atlas 1024px inteiro)
          setFaceUV(idx, 0, 0, 0, 0, false);
          if (posAttr) {
            const vOff = idx * 4;
            for (let vi = 0; vi < 4; vi++) {
              posAttr.setXYZ(vOff + vi, 0, 0, 0);
            }
          }
        }
      });
      if (posAttr) posAttr.needsUpdate = true;
    }
    uvs.needsUpdate = true;
  }

  /**
   * Constrói uma hierarquia THREE.Group fiel em escala 1:1 de pixels do Minecraft
   * a partir de um JSON Bedrock/GeckoLib (.geo.json).
   */
  function buildBedrockGeoGroup(geoJson, material, options) {
    if (!window.THREE || !geoJson) return null;
    const opts = options || {};
    const geos = geoJson["minecraft:geometry"];
    if (!Array.isArray(geos) || geos.length === 0) return null;

    const geoDef = geos[0];
    const desc = geoDef.description || {};
    const geoId = String(desc.identifier || "bedrock_geo");
    const isCustomHair = Boolean(opts.isCustomHair || geoId.startsWith("geometry.dmz.hair."));
    const unitScale = typeof opts.unitScale === "number" ? opts.unitScale : 1.0;
    const texW = desc.texture_width || 64;
    const texH = desc.texture_height || 64;
    const bones = geoDef.bones || [];

    const rootGroup = new THREE.Group();
    rootGroup.name = geoId;
    const boneMap = new Map();
    const boneMeta = new Map();

    bones.forEach((b) => {
      const rawName = String(b.name || "bone");
      const lowName = rawName.toLowerCase();
      // Ignora bones invisíveis de placeholder de armadura e itens de mão nos modelos .geo.json
      if (!opts.keepArmorBones && (lowName.startsWith("armor") || lowName.endsWith("_item"))) {
        return;
      }
      if (opts.hideTail && (lowName.startsWith("tail") || lowName === "tailenrolled")) {
        return;
      }
      if (opts.hideAngelRing && lowName === "angel_ring") {
        return;
      }
      if (typeof opts.boneFilter === "function" && !opts.boneFilter(rawName, b)) {
        return;
      }
      const grp = new THREE.Group();
      grp.name = rawName;
      const pivot = Array.isArray(b.pivot) ? b.pivot : [0, 0, 0];
      boneMap.set(rawName, grp);
      boneMap.set(lowName, grp);
      boneMeta.set(rawName, { def: b, pivot: pivot, group: grp });
    });

    bones.forEach((b) => {
      const rawName = String(b.name || "bone");
      const info = boneMeta.get(rawName);
      if (!info) return;
      const grp = info.group;
      const pivot = info.pivot;
      const parentInfo = b.parent ? boneMeta.get(b.parent) : null;
      const parentPivot = parentInfo ? parentInfo.pivot : [0, 0, 0];

      if (!parentInfo && opts.zeroRootPivot) {
        grp.position.set(0, 0, 0);
      } else {
        grp.position.set(
          (pivot[0] - parentPivot[0]) * unitScale,
          (pivot[1] - parentPivot[1]) * unitScale,
          (pivot[2] - parentPivot[2]) * unitScale
        );
      }

      if (Array.isArray(b.rotation) && b.rotation.length >= 3) {
        if (isCustomHair) {
          // HairPoseBuilder.buildGeometry usa Quaternionf.rotateX(rx).rotateY(ry).rotateZ(rz) direto
          grp.rotation.order = "XYZ";
          grp.rotation.set(
            THREE.MathUtils.degToRad(b.rotation[0]),
            THREE.MathUtils.degToRad(b.rotation[1]),
            THREE.MathUtils.degToRad(b.rotation[2])
          );
        } else {
          grp.rotation.order = "ZYX";
          grp.rotation.set(
            THREE.MathUtils.degToRad(-b.rotation[0]),
            THREE.MathUtils.degToRad(-b.rotation[1]),
            THREE.MathUtils.degToRad(b.rotation[2])
          );
        }
      }

      if (Array.isArray(b.cubes)) {
        b.cubes.forEach((c) => {
          const sz = c.size || [1, 1, 1];
          const orig = c.origin || [0, 0, 0];
          const inf = typeof c.inflate === "number" ? c.inflate : 0;
          const cw = Math.max(0.05, (sz[0] + inf * 2) * unitScale);
          const ch = Math.max(0.05, (sz[1] + inf * 2) * unitScale);
          const cd = Math.max(0.05, (sz[2] + inf * 2) * unitScale);

          const boxGeo = new THREE.BoxGeometry(cw, ch, cd);
          if (c.uv !== undefined) {
            applyBoxUVs(boxGeo, c.uv, sz, texW, texH, Boolean(c.mirror || b.mirror));
          }
          if (isCustomHair && boxGeo.attributes.position) {
            const posAttr = boxGeo.attributes.position;
            const normAttr = boxGeo.attributes.normal;
            const segT = typeof b.kiforge_seg_t === "number" ? b.kiforge_seg_t : 0.4;
            const colors = new Float32Array(posAttr.count * 3);
            for (let vi = 0; vi < posAttr.count; vi++) {
              const vy = posAttr.getY(vi);
              const ny = normAttr ? normAttr.getY(vi) : 0.0;
              const nz = normAttr ? normAttr.getZ(vi) : 0.0;
              const uSeg = Math.max(0.0, Math.min(1.0, (vy + ch * 0.5) / ch));
              const tTotal = Math.max(0.0, Math.min(1.0, segT + uSeg * 0.25));
              const baseAO = 0.58 + 0.42 * Math.pow(tTotal, 0.72);
              const dirShade = 0.93 + 0.05 * Math.max(0.0, ny) + 0.04 * Math.max(0.0, -nz);
              const shade = Math.max(0.45, Math.min(1.0, baseAO * dirShade));
              colors[vi * 3 + 0] = shade;
              colors[vi * 3 + 1] = shade;
              colors[vi * 3 + 2] = shade;
            }
            boxGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
          }

          const cx = (orig[0] + sz[0] / 2.0 - pivot[0]) * unitScale;
          const cy = (orig[1] + sz[1] / 2.0 - pivot[1]) * unitScale;
          const cz = (orig[2] + sz[2] / 2.0 - pivot[2]) * unitScale;

          const meshMat = typeof opts.materialResolver === "function"
            ? opts.materialResolver(rawName, b)
            : material;
          const mesh = new THREE.Mesh(boxGeo, meshMat);
          mesh.castShadow = !opts.noShadow;
          mesh.receiveShadow = !opts.noShadow && !isCustomHair;

          if (Array.isArray(c.rotation) && c.rotation.length >= 3) {
            const cPivot = Array.isArray(c.pivot) ? c.pivot : pivot;
            const cGrp = new THREE.Group();
            cGrp.position.set(
              (cPivot[0] - pivot[0]) * unitScale,
              (cPivot[1] - pivot[1]) * unitScale,
              (cPivot[2] - pivot[2]) * unitScale
            );
            if (isCustomHair) {
              cGrp.rotation.order = "XYZ";
              cGrp.rotation.set(
                THREE.MathUtils.degToRad(c.rotation[0]),
                THREE.MathUtils.degToRad(c.rotation[1]),
                THREE.MathUtils.degToRad(c.rotation[2])
              );
            } else {
              cGrp.rotation.order = "ZYX";
              cGrp.rotation.set(
                THREE.MathUtils.degToRad(-c.rotation[0]),
                THREE.MathUtils.degToRad(-c.rotation[1]),
                THREE.MathUtils.degToRad(c.rotation[2])
              );
            }
            mesh.position.set(
              (orig[0] + sz[0] / 2.0 - cPivot[0]) * unitScale,
              (orig[1] + sz[1] / 2.0 - cPivot[1]) * unitScale,
              (orig[2] + sz[2] / 2.0 - cPivot[2]) * unitScale
            );
            cGrp.add(mesh);
            grp.add(cGrp);
          } else {
            mesh.position.set(cx, cy, cz);
            grp.add(mesh);
          }
        });
      }

      if (parentInfo) {
        parentInfo.group.add(grp);
      } else {
        rootGroup.add(grp);
      }
    });

    rootGroup.userData.boneMap = boneMap;
    return rootGroup;
  }

  /**
   * Resolve qual modelo .geo.json de corpo deve ser carregado para a raça, tipo_modelo, customModel e forma atuais.
   */
  function resolveBodyModelPath(raceSlug, formId, explicitModelGeo, opts) {
    const exp = String(explicitModelGeo || "").trim();
    if (exp && exp !== "default" && !exp.toLowerCase().startsWith("hairs/")) {
      if (exp.endsWith(".geo.json")) {
        return exp.includes("/") ? exp : "bodies/" + exp;
      }
      return "bodies/" + exp + ".geo.json";
    }

    const r = String(raceSlug || "saiyan").toLowerCase();
    const f = String(formId || "").toLowerCase();
    const extra = opts || {};
    const formGroup = String(extra.formGroup || "").toLowerCase();
    const cfg = RACE_MODEL_MAP[r] || RACE_MODEL_MAP.saiyan;
    const mt = String(extra.modelType || "").trim().toLowerCase();
    let cm = String(extra.customModel !== undefined && extra.customModel !== null ? extra.customModel : (cfg.customModel || "")).trim().toLowerCase();
    const bodySet = extra.manifestBodySet instanceof Set ? extra.manifestBodySet : null;

    const isSlimFlag = mt === "slim" || cm === "slim" || cm.endsWith("_slim");
    const isBuffFlag =
      mt === "buff" ||
      cm === "buff" ||
      cm === "buffed" ||
      cm === "buffedg3" ||
      cm === "hbuffed" ||
      cm === "namekian_buffed" ||
      cm === "majin_super" ||
      cm === "majin_ultra" ||
      cm === "demonbuffed";

    // Normaliza flag genérico sem sobrescrever customModels nominais de sub-raça/estágio
    if (cm === "player" || cm === "giant") cm = String(cfg.customModel || "").trim().toLowerCase();

    if (f.includes("oozaru") || cm === "oozaru") {
      return "bodies/oozaru.geo.json";
    }
    if (cm === "janemba_imperfect" || cm === "janemba_fat" || cm === "janemba_super") {
      return "bodies/" + cm + ".geo.json";
    }
    if (cm === "candy" || cm === "saibaman") {
      return "bodies/" + cm + ".geo.json";
    }
    if (cm === "glinddark") return "bodies/glinddark.geo.json";
    if (cm === "glindtrueform") return "bodies/glindtrueform.geo.json";
    if (cm === "namekian_demonkingyouth") return "bodies/namekian_demonkingyouth_male.geo.json";
    if (cm === "namekian_orange") return "bodies/human.geo.json";
    if (cm === "majin_kid" || cm === "majin_evil") return "bodies/majin_slim.geo.json";
    if (cm === "h4arms" || cm === "h4armsslim") {
      return isSlimFlag ? "bodies/h4armsslim.geo.json" : "bodies/h4arms.geo.json";
    }

    if (r === "demon") {
      if (formGroup.includes("makaioshinforms") || cm.startsWith("demigra")) {
        if (f.includes("beast") || cm === "demigra_2") return "bodies/demigra_2.geo.json";
        if (f.includes("demonking") || cm === "demigra_3") return "bodies/demigra_3.geo.json";
        return "bodies/demigra_1.geo.json";
      }
      if (
        isBuffFlag ||
        f === "archdemon" ||
        f === "sovereign" ||
        f === "crimsonregent" ||
        f === "demonemperor"
      ) {
        return "bodies/demonbuffed_male.geo.json";
      }
      return "bodies/demon_male.geo.json";
    }

    if (r === "frostdemon") {
      if (cm === "frostdemon_mecha" || f.includes("mecha")) return "bodies/frostdemon_metalcore.geo.json";
      if (cm === "frostdemon_metalcore" || f.includes("metalcore")) return "bodies/frostdemon_metalcore.geo.json";
      if (cm === "frostdemon_fifth" || f.includes("fifth") || f.includes("cooler")) return "bodies/frostdemon_fifth.geo.json";
      if (cm === "frostdemon_third" || f.includes("third")) return "bodies/frostdemon_third.geo.json";
      if (cm === "frostdemon_second" || f.includes("second")) return "bodies/frostdemon_second.geo.json";
      if (cm === "frostdemon_fp" || f.includes("full") || f.includes("fp") || f.includes("100")) return "bodies/frostdemon_fp.geo.json";
      return "bodies/frostdemon.geo.json";
    }
    if (r === "bioandroid") {
      if (cm === "bioandroid_xenofp" || f.includes("xenofp")) return "bodies/bioandroid_xenofp.geo.json";
      if (cm === "bioandroid_xeno" || f.includes("xeno") || f.includes("absolutebio")) return "bodies/bioandroid_xeno.geo.json";
      if (cm === "bioandroid_impfp" || f.includes("impfp")) return "bodies/bioandroid_impfp.geo.json";
      if (cm === "bioandroid_semi" || f.includes("semi")) return "bodies/bioandroid_semi.geo.json";
      if (cm === "bioandroid_ultra" || f.includes("super_perfect") || f.includes("ultra") || f.includes("max")) return "bodies/bioandroid_ultra.geo.json";
      if (cm === "bioandroid_perfect" || f.includes("perfect")) return "bodies/bioandroid_perfect.geo.json";
      return "bodies/bioandroid.geo.json";
    }
    if (r === "majin") {
      if (f.includes("kid") || f.includes("pure") || f.includes("evil") || isSlimFlag) return "bodies/majin_slim.geo.json";
      if (isBuffFlag || f.includes("super") || f.includes("ultra")) return "bodies/hbuffed.geo.json";
      return "bodies/majin.geo.json";
    }

    // Modelos humanoides clássicos (Saiyan, Human, Namekian, Android, Glind)
    const isClassicHumanoid =
      r === "saiyan" ||
      r === "human" ||
      r === "namekian" ||
      r === "android" ||
      r === "glind" ||
      cm === "human" ||
      cm === "trascended" ||
      cm === "ssj4gt" ||
      cm === "ssj4d" ||
      cm === "ssj4final";

    if (isClassicHumanoid) {
      if (isBuffFlag || ((r === "saiyan" || r === "human") && (f.includes("grade3") || f.includes("buffed") || f.includes("beserk") || f.includes("fp")))) {
        if (f.includes("grade3") || cm === "buffedg3") {
          return isSlimFlag ? "bodies/hbuffed_slimg3.geo.json" : "bodies/hbuffedg3.geo.json";
        }
        return isSlimFlag ? "bodies/hbuffed_slim.geo.json" : "bodies/hbuffed.geo.json";
      }
      if (isSlimFlag) return "bodies/human_slim.geo.json";
      if (r !== "namekian" || cm === "namekian_orange" || cm === "human") {
        return cfg.body || "bodies/human.geo.json";
      }
    }

    // Lookup inteligente em manifestBodySet para customModels específicos (Taimujin, Angel, SoulReaper, Sekhari, Makaijin, Seiunjin, Bleach Hollow)
    if (bodySet && bodySet.size > 0) {
      const candidates = [];
      if (cm && cm !== "slim" && cm !== "buff" && cm !== "buffed") {
        if (isSlimFlag) {
          candidates.push(cm + "_slim_male", cm + "_slim", r + "_" + cm + "_slim_male", r + "_" + cm + "_slim");
        }
        candidates.push(cm + "_male", cm, r + "_" + cm + "_male", r + "_" + cm);
      }
      if (f) {
        if (isSlimFlag) candidates.push(r + "_" + f + "_slim_male", r + "_" + f + "_slim");
        candidates.push(r + "_" + f + "_male", r + "_" + f);
      }
      if (isSlimFlag) {
        candidates.push(r + "_slim_male", r + "_slim");
      }
      for (let i = 0; i < candidates.length; i++) {
        const cid = candidates[i];
        if (bodySet.has(cid)) return "bodies/" + cid + ".geo.json";
      }
    }

    return cfg.body;
  }

  /**
   * Ajusta proporções de ossos quando `modelType` (`slim`, `buff`, `giant`) não possui `.geo.json` exclusivo.
   */
  function applyBodyProportionOverride(rootGroup, modelType, bodyPath) {
    if (!rootGroup || !rootGroup.userData || !rootGroup.userData.boneMap) return;
    const mt = String(modelType || "player").toLowerCase();
    const slug = String(bodyPath || "").toLowerCase();
    const boneMap = rootGroup.userData.boneMap;

    const alreadySlim = slug.includes("_slim") || slug.includes("slim");
    const alreadyBuff = slug.includes("hbuffed") || slug.includes("demonbuffed");

    const scaleBone = (names, sx, sy, sz) => {
      for (let i = 0; i < names.length; i++) {
        const b = boneMap.get(names[i]);
        if (b && b.scale) {
          b.scale.set(sx, sy, sz);
          break;
        }
      }
    };

    if (mt === "slim" && !alreadySlim) {
      scaleBone(["right_arm", "RightArm"], 0.75, 1.0, 0.80);
      scaleBone(["left_arm", "LeftArm"], 0.75, 1.0, 0.80);
      scaleBone(["body", "Body"], 0.94, 1.0, 0.94);
    } else if (mt === "buff" && !alreadyBuff) {
      scaleBone(["body", "Body"], 1.18, 1.04, 1.20);
      scaleBone(["right_arm", "RightArm"], 1.28, 1.02, 1.28);
      scaleBone(["left_arm", "LeftArm"], 1.28, 1.02, 1.28);
      scaleBone(["right_leg", "RightLeg"], 1.14, 1.0, 1.16);
      scaleBone(["left_leg", "LeftLeg"], 1.14, 1.0, 1.16);
    } else if (mt === "giant") {
      scaleBone(["body", "Body"], 1.10, 1.02, 1.12);
      scaleBone(["right_arm", "RightArm"], 1.14, 1.0, 1.14);
      scaleBone(["left_arm", "LeftArm"], 1.14, 1.0, 1.14);
    }
  }

  function hexToRgbNorm(hexColor) {
    const clean = String(hexColor || "#FFFFFF").replace("#", "").trim();
    const full = clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean.slice(0, 6);
    if (full.length !== 6) return [1, 1, 1];
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return [1, 1, 1];
    return [r / 255, g / 255, b / 255];
  }

  function rgbNormToHex(rgb) {
    const toByte = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, "0");
    return "#" + toByte(rgb[0]) + toByte(rgb[1]) + toByte(rgb[2]);
  }

  function selfSaturateRgb(rgb, power, brightness) {
    const mx = Math.max(rgb[0], rgb[1], rgb[2]);
    if (mx <= 0) return [0, 0, 0];
    return [
      rgb[0] * Math.pow(rgb[0] / mx, power) * brightness,
      rgb[1] * Math.pow(rgb[1] / mx, power) * brightness,
      rgb[2] * Math.pow(rgb[2] / mx, power) * brightness,
    ];
  }

  function colorUtilsSkinBaseTone(hexColor) {
    return rgbNormToHex(selfSaturateRgb(hexToRgbNorm(hexColor), 0.5, 1.0));
  }

  function colorUtilsSkinShadowTone(hexColor) {
    const rgb = hexToRgbNorm(hexColor);
    const mx = Math.max(rgb[0], rgb[1], rgb[2]);
    const mn = Math.min(rgb[0], rgb[1], rgb[2]);
    const s = mx <= 0 ? 0 : (mx - mn) / mx;
    const gainFn = (x) => {
      const t = 1 - x;
      return Math.pow(t, 1.5) - Math.pow(t, 2.7);
    };
    const gain = Math.max(0, 1 - gainFn(s) / gainFn(0.21));
    return rgbNormToHex(selfSaturateRgb(rgb, 1.7, 0.95 * (1.0 - 0.15 * gain)));
  }

  /**
   * Remove fundo cinza sólido opaco [e.g. 85,85,85] nas regiões UV da segunda camada (*_layer)
   * em skins base do DragonMineZ para que hat_layer/body_layer não cubram rosto e marcações.
   */
  function sanitizeLayer1Canvas(img, width, height) {
    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;
    const octx = off.getContext("2d");
    octx.imageSmoothingEnabled = false;
    octx.drawImage(img, 0, 0, width, height);
    if (width !== 64 || height !== 64) return off;
    try {
      const imgData = octx.getImageData(0, 0, width, height);
      const d = imgData.data;
      const idxAt = (x, y) => (y * width + x) * 4;
      const p0 = idxAt(0, 0);
      const ph = idxAt(40, 8);
      const pb = idxAt(20, 36);
      const r0 = d[p0], g0 = d[p0 + 1], b0 = d[p0 + 2], a0 = d[p0 + 3];
      const same = (idx) =>
        d[idx + 3] > 240 &&
        Math.abs(d[idx] - r0) <= 3 &&
        Math.abs(d[idx + 1] - g0) <= 3 &&
        Math.abs(d[idx + 2] - b0) <= 3;
      if (a0 > 240 && Math.abs(r0 - g0) <= 3 && Math.abs(g0 - b0) <= 3 && same(ph) && same(pb)) {
        const boxes = [
          [32, 0, 32, 16], // hat_layer
          [16, 32, 24, 16], // body_layer
          [40, 32, 16, 16], // right_arm_layer
          [48, 48, 16, 16], // left_arm_layer
          [0, 32, 16, 16], // right_leg_layer
          [0, 48, 16, 16], // left_leg_layer
        ];
        for (const [bx, by, bw, bh] of boxes) {
          for (let yy = by; yy < by + bh; yy++) {
            for (let xx = bx; xx < bx + bw; xx++) {
              const ii = idxAt(xx, yy);
              if (same(ii)) d[ii + 3] = 0;
            }
          }
        }
        octx.putImageData(imgData, 0, 0);
      }
    } catch (_) {
      // keep raw canvas if image data read unavailable
    }
    return off;
  }

  /**
   * Desenha uma imagem .png aplicando multiplicação de cor (tint) apenas nos pixels opacos.
   */
  function drawTintedImage(ctx, img, hexColor, width, height) {
    if (!img) return;
    if (!hexColor) {
      ctx.drawImage(img, 0, 0, width, height);
      return;
    }
    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;
    const octx = off.getContext("2d");
    octx.imageSmoothingEnabled = false;
    octx.drawImage(img, 0, 0, width, height);
    octx.globalCompositeOperation = "multiply";
    octx.fillStyle = hexColor;
    octx.fillRect(0, 0, width, height);
    octx.globalCompositeOperation = "destination-in";
    octx.drawImage(img, 0, 0, width, height);
    ctx.drawImage(off, 0, 0, width, height);
  }

  /**
   * Aplica *_shadow.png usando exatamente ColorUtils.skinShadowTone para máscaras neutras brancas,
   * preservando sombras pré-coloridas (ex: Frost Demon) quando não forem neutras.
   */
  function drawShadowMask(ctx, imgShadow, baseHexColor, width, height) {
    if (!imgShadow) return;
    const probe = document.createElement("canvas");
    probe.width = width;
    probe.height = height;
    const pctx = probe.getContext("2d");
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(imgShadow, 0, 0, width, height);

    let isNeutralWhiteMask = false;
    try {
      const data = pctx.getImageData(0, 0, width, height).data;
      let sampleCount = 0;
      let neutralWhiteCount = 0;
      for (let i = 0; i < data.length; i += 16) {
        const a = data[i + 3];
        if (a > 24) {
          sampleCount += 1;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (Math.max(r, g, b) > 205 && Math.max(Math.abs(r - g), Math.abs(g - b)) < 16) {
            neutralWhiteCount += 1;
          }
        }
      }
      isNeutralWhiteMask = sampleCount > 0 && neutralWhiteCount / sampleCount > 0.7;
    } catch (_) {
      isNeutralWhiteMask = true;
    }

    ctx.save();
    if (isNeutralWhiteMask) {
      ctx.globalAlpha = 0.92;
      drawTintedImage(ctx, imgShadow, colorUtilsSkinShadowTone(baseHexColor), width, height);
    } else {
      ctx.globalAlpha = 0.85;
      ctx.drawImage(imgShadow, 0, 0, width, height);
    }
    ctx.restore();
  }

  /**
   * Resolve skin, camadas, rosto e flags para modelos específicos ou mobs standalone
   * (ex: candy, bleach_adjuchas_*, frostdemon_fifth, bioandroid_xeno, angel_celestialguide_*, demon, glind, demigra).
   */
  function resolveEntitySkinOverride(modelGeoPath, raceSlug, formId, extraOpts) {
    const slug = String(modelGeoPath || "").split("/").pop().replace(/\.geo\.json$/i, "").toLowerCase();
    const r = String(raceSlug || "saiyan").toLowerCase();
    const f = String(formId || "").toLowerCase();
    const extra = extraOpts || {};
    const rawBt = extra.bodyType !== undefined && extra.bodyType !== null ? String(extra.bodyType).trim() : "";
    const bt = /^\d+$/.test(rawBt) ? rawBt : "";
    const skinSet = extra.skinSet instanceof Set ? extra.skinSet : null;
    const pickExisting = (candidates) => {
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        if (!c) continue;
        if (!skinSet || skinSet.size === 0 || skinSet.has(c)) return c;
      }
      return "";
    };
    if (!slug) return null;

    if (slug === "candy") {
      return {
        skin: "skins/candy.png",
        skipFaceOverlays: true,
        preColored: true,
        suppressHair: true,
      };
    }
    if (slug === "saibaman") {
      return {
        skin: "skins/saibaman.png",
        skipFaceOverlays: true,
        preColored: true,
        suppressHair: true,
      };
    }
    if (slug.startsWith("janemba")) {
      return {
        skin: slug.includes("fat") ? "skins/sagas/saga_janemba_fat.png" : "skins/sagas/saga_super_janemba.png",
        skipFaceOverlays: true,
        preColored: true,
        suppressHair: true,
        tail: true,
      };
    }
    const bleachMatch = slug.match(/^bleach_(adjuchas|arrancar|release|segunda|vasto)_([a-z0-9]+)_(male|female)$/);
    if (bleachMatch) {
      const stage = bleachMatch[1];
      const variant = stage === "segunda" ? "winged" : bleachMatch[2];
      return {
        skin: "skins/dmzultra_entities/" + stage + "/" + variant + ".png",
        skipFaceOverlays: true,
        preColored: true,
        suppressHair: stage === "adjuchas" || stage === "vasto",
      };
    }
    if (slug === "oozaru") {
      return {
        raceKey: "saiyan",
        skin: "skins/humansaiyan/oozaru_layer1.png",
        layer2: "skins/humansaiyan/oozaru_layer2.png",
        layer3: "skins/humansaiyan/oozaru_layer3.png",
        shadow: "",
        defaultColors: { body1: "#6B3E26", body2: "#9A6244", body3: "#D9A982", eye: "#DC2626" },
        suppressHair: true,
        tail: true,
      };
    }
    if (slug.includes("ssj4")) {
      return {
        skin: "skins/humansaiyan/bodytype_male_1_layer1.png",
        shadow: "skins/humansaiyan/bodytype_male_1_layer1_shadow.png",
        layer2: "skins/humansaiyan/ssj4gt_layer1.png",
        layer2Shadow: "skins/humansaiyan/ssj4gt_layer1_shadow.png",
        tail: true,
      };
    }
    if (slug === "glinddark") {
      return {
        raceKey: "glind",
        skin: "skins/humansaiyan/bodytype_male_1_layer1.png",
        shadow: "skins/humansaiyan/bodytype_male_1_layer1_shadow.png",
        layer2: "skins/glind/darkking_layer2.png",
        layer3: "skins/glind/darkking_layer3.png",
        defaultColors: RACE_MODEL_MAP.glind.defaultColors,
        faceCfg: RACE_MODEL_MAP.glind,
      };
    }
    if (slug === "trascended" || slug === "trascended_fem" || (r === "glind" && f.includes("transcended"))) {
      return {
        raceKey: "glind",
        skin: "skins/humansaiyan/bodytype_male_1_layer1.png",
        shadow: "skins/humansaiyan/bodytype_male_1_layer1_shadow.png",
        layer2: "skins/glind/trascended_layer2.png",
        layer2Shadow: "skins/glind/trascended_layer2_shadow.png",
        defaultColors: RACE_MODEL_MAP.glind.defaultColors,
        faceCfg: RACE_MODEL_MAP.glind,
      };
    }
    if (slug === "glindtrueform") {
      return {
        raceKey: "glind",
        skin: "skins/glind/trueform_layer1.png",
        shadow: "skins/glind/trueform_layer1_shadow.png",
        layer2: "skins/glind/trueform_layer2.png",
        layer2Shadow: "skins/glind/trueform_layer2_shadow.png",
        defaultColors: RACE_MODEL_MAP.glind.defaultColors,
        faceCfg: RACE_MODEL_MAP.glind,
        suppressHair: true,
      };
    }
    if (r === "namekian" || slug.startsWith("namekian")) {
      const nBt = bt || "0";
      const prefix = pickExisting([
        "skins/namekian/bodytype_" + nBt + "_layer1.png",
        "skins/namekian/bodytype_0_layer1.png",
      ]).replace(/_layer1\.png$/, "") || "skins/namekian/bodytype_0";
      return {
        raceKey: "namekian",
        skin: prefix + "_layer1.png",
        shadow: pickExisting([prefix + "_layer1_shadow.png"]),
        layer2: pickExisting([prefix + "_layer2.png", "skins/namekian/bodytype_0_layer2.png"]),
        layer2Shadow: pickExisting([prefix + "_layer2_shadow.png", "skins/namekian/bodytype_0_layer2_shadow.png"]),
        layer3: pickExisting([prefix + "_layer3.png", "skins/namekian/bodytype_0_layer3.png"]),
        layer3Shadow: pickExisting([prefix + "_layer3_shadow.png", "skins/namekian/bodytype_0_layer3_shadow.png"]),
        layer4: pickExisting([prefix + "_layer4.png"]),
        layer4UseHairColor: true,
        defaultColors: RACE_MODEL_MAP.namekian.defaultColors,
        faceCfg: RACE_MODEL_MAP.namekian,
        suppressHair: true,
      };
    }
    if (slug.startsWith("frostdemon")) {
      const fBt = bt || "0";
      let skin = pickExisting([
        "skins/frostdemon/bodytype_" + fBt + "_layer1.png",
        "skins/frostdemon/bodytype_0_layer1.png",
      ]) || "skins/frostdemon/bodytype_0_layer1.png";
      let shadow = skin.replace(/_layer1\.png$/, "_layer1_shadow.png");
      let layer2 = skin.replace(/_layer1\.png$/, "_layer2.png");
      let layer3 = "";
      let layer4 = "";
      let layer5 = "";
      if (slug.includes("metalcore")) {
        skin = "skins/frostdemon/metalcore_layer1.png";
        layer2 = "skins/frostdemon/metalcore_layer2.png";
        shadow = "";
      } else if (slug.includes("fifth") || f.includes("fifth") || f.includes("cooler")) {
        skin = "skins/frostdemon/fifth_bodytype_0_layer1.png";
        shadow = "skins/frostdemon/fifth_bodytype_0_layer1_shadow.png";
        layer2 = "skins/frostdemon/fifth_bodytype_0_layer2.png";
      } else if (slug.includes("third") || f.includes("third")) {
        skin = "skins/frostdemon/thirdform_bodytype_0_layer1.png";
        shadow = "skins/frostdemon/thirdform_bodytype_0_layer1_shadow.png";
        layer2 = "skins/frostdemon/thirdform_bodytype_0_layer2.png";
        layer3 = "skins/frostdemon/thirdform_bodytype_0_layer3.png";
        layer4 = "skins/frostdemon/thirdform_bodytype_0_layer4.png";
        layer5 = "skins/frostdemon/thirdform_bodytype_0_layer5.png";
      } else if (slug.includes("fp") || f.includes("final") || f.includes("full") || f.includes("golden") || f.includes("black")) {
        skin = "skins/frostdemon/finalform_bodytype_0_layer1.png";
        shadow = "skins/frostdemon/finalform_bodytype_0_layer1_shadow.png";
        layer2 = "skins/frostdemon/finalform_bodytype_0_layer2.png";
      }
      return {
        raceKey: "frostdemon",
        skin: skin,
        shadow: shadow,
        layer2: layer2,
        layer3: layer3,
        layer4: layer4,
        layer5: layer5,
        defaultColors: RACE_MODEL_MAP.frostdemon.defaultColors,
        faceCfg: RACE_MODEL_MAP.frostdemon,
        suppressHair: true,
        tail: true,
      };
    }
    if (slug.startsWith("bioandroid")) {
      let skin = "skins/bioandroid/base_0_layer1.png";
      let layer2 = "skins/bioandroid/base_0_layer2.png";
      let layer3 = "skins/bioandroid/base_0_layer3.png";
      let layer4 = "skins/bioandroid/base_0_layer4.png";
      let layer5 = "skins/bioandroid/base_0_layer5.png";
      let extraOverlays = [];
      if (slug.includes("xeno")) {
        skin = "skins/bioandroid/perfect_0_layer1.png";
        layer2 = "skins/bioandroid/perfect_0_layer2.png";
        layer3 = "skins/bioandroid/perfect_0_layer3.png";
        layer4 = "skins/bioandroid/perfect_0_layer4.png";
        layer5 = slug.includes("xenofp") || f.includes("xenofp") || f.includes("xenomax")
          ? ""
          : "skins/bioandroid/perfect_0_layer5.png";
        extraOverlays = [
          "skins/bioandroid/xenoform_layer1.png",
          "skins/bioandroid/xenoform_layer2.png",
        ];
      } else if (slug.includes("semi") || f.includes("semi")) {
        skin = "skins/bioandroid/semiperfect_0_layer1.png";
        layer2 = "skins/bioandroid/semiperfect_0_layer2.png";
        layer3 = "skins/bioandroid/semiperfect_0_layer3.png";
        layer4 = "skins/bioandroid/semiperfect_0_layer4.png";
        layer5 = "skins/bioandroid/semiperfect_0_layer5.png";
      } else if (slug.includes("perfect") || slug.includes("ultra") || f.includes("perfect") || f.includes("ultra")) {
        skin = "skins/bioandroid/perfect_0_layer1.png";
        layer2 = "skins/bioandroid/perfect_0_layer2.png";
        layer3 = "skins/bioandroid/perfect_0_layer3.png";
        layer4 = "skins/bioandroid/perfect_0_layer4.png";
        layer5 = "skins/bioandroid/perfect_0_layer5.png";
      }
      return {
        raceKey: "bioandroid",
        skin: skin,
        shadow: "",
        layer2: layer2,
        layer3: layer3,
        layer4: layer4,
        layer5: layer5,
        extraOverlays: extraOverlays,
        defaultColors: RACE_MODEL_MAP.bioandroid.defaultColors,
        faceCfg: RACE_MODEL_MAP.bioandroid,
        suppressHair: true,
        tail: true,
      };
    }
    if (slug.startsWith("angel_")) {
      const aBt = bt || "0";
      const prefix = (pickExisting([
        "skins/angel/" + slug + "_" + aBt + "_layer1.png",
        "skins/angel/" + slug + "_0_layer1.png",
        "skins/angel/angel_male_0_layer1.png",
      ]) || ("skins/angel/" + slug + "_0_layer1.png")).replace(/_layer1\.png$/, "");
      return {
        raceKey: "angel",
        skin: prefix + "_layer1.png",
        shadow: pickExisting([prefix + "_layer1_shadow.png"]),
        layer2: pickExisting([prefix + "_layer2.png"]),
        layer3: pickExisting([prefix + "_layer3.png"]),
        defaultColors: RACE_MODEL_MAP.angel.defaultColors,
        faceCfg: RACE_MODEL_MAP.angel,
      };
    }
    if (slug.startsWith("demigra") || slug.startsWith("demon")) {
      const dBt = bt || "1";
      const prefix = (pickExisting([
        "skins/demon/" + slug + "_" + dBt + "_layer1.png",
        "skins/demon/" + slug + "_0_layer1.png",
        "skins/demon/demon_male_" + dBt + "_layer1.png",
        "skins/demon/demon_male_1_layer1.png",
        "skins/demon/demon_male_0_layer1.png",
      ]) || "skins/demon/demon_male_0_layer1.png").replace(/_layer1\.png$/, "");
      return {
        raceKey: "demon",
        skin: prefix + "_layer1.png",
        shadow: pickExisting([prefix + "_layer1_shadow.png"]),
        layer2: pickExisting([prefix + "_layer2.png", "skins/demon/demon_male_0_layer2.png"]),
        layer3: pickExisting([prefix + "_layer3.png", "skins/demon/demon_male_0_layer3.png"]),
        layer4: "",
        defaultColors: RACE_MODEL_MAP.demon.defaultColors,
        faceCfg: RACE_MODEL_MAP.demon,
      };
    }

    // Genérico para modelos customizados das raças modulares do DMZ Ultra
    const ultraRacePrefixes = [
      "sekhari",
      "taimujin",
      "soulreaper",
      "makaijin",
      "seiunjin",
      "heeter",
      "sphinxian",
      "fullbringer",
      "bleach_hollow",
      "bleach_quincy",
      "cerealian",
      "shadowdragon",
    ];
    const matchedFolder = ultraRacePrefixes.find((p) => slug.startsWith(p));
    if (matchedFolder) {
      const normalizedSlug = slug.replace(/_fat_\d+$/, "").replace(/_slim(?=_|$)/, "");
      const uBt = bt || "0";
      const raceCfgMatch = RACE_MODEL_MAP[matchedFolder] || RACE_MODEL_MAP[r] || RACE_MODEL_MAP.saiyan;
      const prefix = (pickExisting([
        "skins/" + matchedFolder + "/" + normalizedSlug + "_" + uBt + "_layer1.png",
        "skins/" + matchedFolder + "/" + normalizedSlug + "_0_layer1.png",
        "skins/" + matchedFolder + "/" + matchedFolder + "_male_" + uBt + "_layer1.png",
        "skins/" + matchedFolder + "/" + matchedFolder + "_male_0_layer1.png",
      ]) || raceCfgMatch.skin || "").replace(/_layer1\.png$/, "");
      if (prefix && !prefix.endsWith(".png")) {
        return {
          raceKey: matchedFolder,
          skin: prefix + "_layer1.png",
          shadow: pickExisting([prefix + "_layer1_shadow.png"]),
          layer2: pickExisting([prefix + "_layer2.png"]),
          layer2Shadow: pickExisting([prefix + "_layer2_shadow.png"]),
          layer3: pickExisting([prefix + "_layer3.png"]),
          layer3Shadow: pickExisting([prefix + "_layer3_shadow.png"]),
          layer4: pickExisting([prefix + "_layer4.png"]),
          layer5: pickExisting([prefix + "_layer5.png"]),
          defaultColors: raceCfgMatch.defaultColors,
          faceCfg: raceCfgMatch,
        };
      }
    }
    return null;
  }

  /**
   * Compõe as camadas reais .png da raça (layer1..layer5 + shadow + emissive/glow + veias evil + olhos/sobrancelhas/boca)
   * em uma textura Three.js com filtro Nearest e SRGBColorSpace.
   */
  async function buildCompositeRaceTexture(raceSlug, options) {
    const opts = options || {};
    const r = String(raceSlug || "saiyan").toLowerCase();
    const formId = String(opts.formId || "").toLowerCase();
    const formGroup = String(opts.formGroup || "").toLowerCase();
    const cfg = RACE_MODEL_MAP[r] || RACE_MODEL_MAP.saiyan;
    const baseDefCols = cfg.defaultColors || {
      body1: "#F2C6A0",
      body2: "#D9A982",
      body3: "#334155",
      body4: "#1E293B",
      body5: "#F8FAFC",
      eye: "#111622",
    };

    const [manifest, glowRules] = await Promise.all([
      loadBundledManifest(),
      fetchJsonCached("glow_skin_rules.json").catch(() => null),
    ]);
    const skinSet = opts.skinSet instanceof Set
      ? opts.skinSet
      : new Set(((manifest && manifest.skins) || []).map((s) => s.file));
    const overlaySet = new Set(((manifest && manifest.overlays) || []).map((o) => o.file));

    const entOverride = opts.entityOverride || resolveEntitySkinOverride(opts.modelPath, r, formId, {
      bodyType: opts.bodyType,
      customModel: opts.customModel,
      formGroup: formGroup,
      skinSet: skinSet,
    });
    const activeFaceCfg = (entOverride && entOverride.faceCfg) || cfg;
    const defCols = (entOverride && entOverride.defaultColors) || baseDefCols;
    const switchEntityColors = Boolean(entOverride && entOverride.raceKey && entOverride.raceKey !== r);

    const isEntStandalone = Boolean(entOverride && entOverride.preColored);
    let primarySkinPath = opts.skinVariant || (entOverride ? entOverride.skin : cfg.skin);
    let shadowPath = (opts.skinVariant || isEntStandalone) ? "" : (entOverride && entOverride.shadow !== undefined ? entOverride.shadow : cfg.shadow || "");
    let layer2Path = (opts.skinVariant || isEntStandalone) ? "" : (entOverride && entOverride.layer2 !== undefined ? entOverride.layer2 : cfg.layer2 || "");
    let layer2ShadowPath = (opts.skinVariant || isEntStandalone) ? "" : (entOverride && entOverride.layer2Shadow !== undefined ? entOverride.layer2Shadow : cfg.layer2Shadow || "");
    let layer3Path = (opts.skinVariant || isEntStandalone) ? "" : (entOverride && entOverride.layer3 !== undefined ? entOverride.layer3 : cfg.layer3 || "");
    let layer3ShadowPath = (opts.skinVariant || isEntStandalone) ? "" : (entOverride && entOverride.layer3Shadow !== undefined ? entOverride.layer3Shadow : cfg.layer3Shadow || "");
    let layer4Path = (opts.skinVariant || isEntStandalone) ? "" : (entOverride && entOverride.layer4 !== undefined ? entOverride.layer4 : cfg.layer4 || "");
    let layer5Path = (opts.skinVariant || isEntStandalone) ? "" : (entOverride && entOverride.layer5 !== undefined ? entOverride.layer5 : cfg.layer5 || "");
    let overlaySkinPath = isEntStandalone ? "" : (cfg.overlaySkin || "");
    const skipFaceOverlays = Boolean(!opts.skinVariant && entOverride && entOverride.skipFaceOverlays);

    const safeSkinPath = (p) => (p && skinSet.size > 0 && p.startsWith("skins/") && !skinSet.has(p) ? "" : p);

    // Se o usuário selecionou uma variante *_layer1.png, descobre automaticamente as camadas companheiras no manifesto
    if (opts.skinVariant && String(opts.skinVariant).endsWith("_layer1.png")) {
      const basePrefix = String(opts.skinVariant).replace(/_layer1\.png$/, "");
      if (skinSet.has(basePrefix + "_layer1_shadow.png")) shadowPath = basePrefix + "_layer1_shadow.png";
      if (skinSet.has(basePrefix + "_layer2.png")) layer2Path = basePrefix + "_layer2.png";
      if (skinSet.has(basePrefix + "_layer2_shadow.png")) layer2ShadowPath = basePrefix + "_layer2_shadow.png";
      if (skinSet.has(basePrefix + "_layer3.png")) layer3Path = basePrefix + "_layer3.png";
      if (skinSet.has(basePrefix + "_layer3_shadow.png")) layer3ShadowPath = basePrefix + "_layer3_shadow.png";
      if (skinSet.has(basePrefix + "_layer4.png")) layer4Path = basePrefix + "_layer4.png";
      if (skinSet.has(basePrefix + "_layer5.png")) layer5Path = basePrefix + "_layer5.png";
    }

    // Seleção automática de camadas por forma (SSJ4, Oozaru) quando sem override específico
    if (!opts.skinVariant && !entOverride) {
      if (r === "saiyan" || r === "human") {
        if (formId.includes("oozaru")) {
          primarySkinPath = "skins/humansaiyan/oozaru_layer1.png";
          layer2Path = "skins/humansaiyan/oozaru_layer2.png";
          layer3Path = "skins/humansaiyan/oozaru_layer3.png";
          shadowPath = "";
        } else if (formId.includes("ssj4") || formId.includes("supersaiyan4")) {
          primarySkinPath = "skins/humansaiyan/bodytype_male_1_layer1.png";
          shadowPath = "skins/humansaiyan/bodytype_male_1_layer1_shadow.png";
          layer2Path = "skins/humansaiyan/ssj4gt_layer1.png";
          layer2ShadowPath = "skins/humansaiyan/ssj4gt_layer1_shadow.png";
        }
      }
    }

    shadowPath = safeSkinPath(shadowPath);
    layer2Path = safeSkinPath(layer2Path);
    layer2ShadowPath = safeSkinPath(layer2ShadowPath);
    layer3Path = safeSkinPath(layer3Path);
    layer3ShadowPath = safeSkinPath(layer3ShadowPath);
    layer4Path = safeSkinPath(layer4Path);
    layer5Path = safeSkinPath(layer5Path);
    overlaySkinPath = safeSkinPath(overlaySkinPath);
    const extraOverlayPaths = (!opts.skinVariant && entOverride && Array.isArray(entOverride.extraOverlays))
      ? entOverride.extraOverlays.map(safeSkinPath).filter(Boolean)
      : [];

    // Máscara emissiva/glow do dmzultra associada ao primarySkinPath (*_emissive.png ou glow/*_glow.png)
    let emissiveMaskPath = "";
    if (primarySkinPath && String(primarySkinPath).endsWith("_layer1.png")) {
      const basePrefix = String(primarySkinPath).replace(/_layer1\.png$/, "");
      const candEmissive = basePrefix + "_emissive.png";
      const candGlowDir = basePrefix.replace(/\/([^/]+)$/, "/glow/$1") + "_glow.png";
      const candGlowFlat = basePrefix + "_glow.png";
      if (skinSet.has(candEmissive)) emissiveMaskPath = candEmissive;
      else if (skinSet.has(candGlowDir)) emissiveMaskPath = candGlowDir;
      else if (skinSet.has(candGlowFlat)) emissiveMaskPath = candGlowFlat;
    }

    // Veias de malignidade (glow_skin_rules.json -> evil)
    const bodySlug = String(opts.modelPath || "").split("/").pop().replace(/\.geo\.json$/i, "").toLowerCase();
    const evilCfg = (glowRules && glowRules.evil) || null;
    const normalizedGroup = formGroup ? (formGroup.includes("/") ? formGroup : r + "/" + formGroup) : "";
    const isEvilGroup = Boolean(
      evilCfg &&
      normalizedGroup &&
      Array.isArray(evilCfg.groups) &&
      evilCfg.groups.includes(normalizedGroup) &&
      !(Array.isArray(evilCfg.skipModels) && evilCfg.skipModels.includes(bodySlug))
    );
    const evilVeinsPath = isEvilGroup
      ? ((Array.isArray(evilCfg.faceMaskModels) && evilCfg.faceMaskModels.includes(bodySlug))
          ? "overlays/dmzultra/evil/evil_veins_skin_face.png"
          : "overlays/dmzultra/evil/evil_veins_skin.png")
      : "";
    const validEvilVeinsPath = evilVeinsPath && (overlaySet.size === 0 || overlaySet.has(evilVeinsPath)) ? evilVeinsPath : "";

    const isSsj4 = (r === "saiyan" || r === "human") && (formId.includes("ssj4") || formId.includes("supersaiyan4"));
    const preferOverrideBody1 = switchEntityColors && (!opts.bodyColor1 || opts.bodyColor1.toUpperCase() === String(baseDefCols.body1 || "").toUpperCase());
    const preferOverrideBody2 = switchEntityColors && (!opts.bodyColor2 || opts.bodyColor2.toUpperCase() === String(baseDefCols.body2 || "").toUpperCase());
    const preferOverrideBody3 = switchEntityColors && (!opts.bodyColor3 || opts.bodyColor3.toUpperCase() === String(baseDefCols.body3 || "").toUpperCase());

    const body1Color = preferOverrideBody1 ? defCols.body1 : (opts.bodyColor1 || defCols.body1);
    const body2Color = isSsj4 ? (opts.bodyColor2 || "#D92638") : (preferOverrideBody2 ? defCols.body2 : (opts.bodyColor2 || defCols.body2));
    const body3Color = preferOverrideBody3 ? defCols.body3 : (opts.bodyColor3 || defCols.body3);
    const body4Color = defCols.body4 || "#1E293B";
    const body5Color = defCols.body5 || "#F8FAFC";
    const eye1Color = switchEntityColors ? defCols.eye : (opts.eye1Color || defCols.eye);
    const eye2Color = switchEntityColors ? defCols.eye : (opts.eye2Color || defCols.eye2 || opts.eye1Color || defCols.eye);
    const hairColor = opts.hairColor || RACE_MODEL_MAP[r]?.defaultHairColor || "#0E1016";

    const [
      img1,
      imgShadow,
      img2,
      img2Shadow,
      img3,
      img3Shadow,
      img4,
      img5,
      imgOverlaySkin,
      imgEmissive,
      imgEvilVeins,
      imgHairBase,
      imgEye0,
      imgEye1,
      imgEye2,
      imgEye3,
      imgMouth,
    ] = await Promise.all([
      primarySkinPath ? loadImageCached(primarySkinPath) : Promise.resolve(null),
      shadowPath ? loadImageCached(shadowPath) : Promise.resolve(null),
      layer2Path ? loadImageCached(layer2Path) : Promise.resolve(null),
      layer2ShadowPath ? loadImageCached(layer2ShadowPath) : Promise.resolve(null),
      layer3Path ? loadImageCached(layer3Path) : Promise.resolve(null),
      layer3ShadowPath ? loadImageCached(layer3ShadowPath) : Promise.resolve(null),
      layer4Path ? loadImageCached(layer4Path) : Promise.resolve(null),
      layer5Path ? loadImageCached(layer5Path) : Promise.resolve(null),
      overlaySkinPath ? loadImageCached(overlaySkinPath) : Promise.resolve(null),
      emissiveMaskPath ? loadImageCached(emissiveMaskPath) : Promise.resolve(null),
      validEvilVeinsPath ? loadImageCached(validEvilVeinsPath) : Promise.resolve(null),
      opts.withHairScalp && !skipFaceOverlays ? loadImageCached("skins/hair_base.png") : Promise.resolve(null),
      !skipFaceOverlays && activeFaceCfg.eye0 ? loadImageCached(activeFaceCfg.eye0) : Promise.resolve(null),
      !skipFaceOverlays && activeFaceCfg.eye1 ? loadImageCached(activeFaceCfg.eye1) : Promise.resolve(null),
      !skipFaceOverlays && activeFaceCfg.eye2 ? loadImageCached(activeFaceCfg.eye2) : Promise.resolve(null),
      !skipFaceOverlays && activeFaceCfg.eye3 ? loadImageCached(activeFaceCfg.eye3) : Promise.resolve(null),
      !skipFaceOverlays && activeFaceCfg.mouth ? loadImageCached(activeFaceCfg.mouth) : Promise.resolve(null),
    ]);
    const extraOverlayImgs = extraOverlayPaths.length > 0
      ? await Promise.all(extraOverlayPaths.map((p) => loadImageCached(p)))
      : [];

    if (!img1) {
      return loadTextureCached(primarySkinPath || "skins/base.png", false);
    }

    const w = Math.max(img1.width || 64, ...extraOverlayImgs.map((im) => (im && im.width) || 0));
    const h = Math.max(img1.height || 64, ...extraOverlayImgs.map((im) => (im && im.height) || 0));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    // 1. Camada base de pele (.png real com sanitização de outer layer + ColorUtils.skinBaseTone; sprites pré-coloridos sem tint)
    const lowPath = String(primarySkinPath || "").toLowerCase();
    const isPreColored =
      Boolean(entOverride && entOverride.preColored) ||
      lowPath.endsWith("base.png") ||
      lowPath.endsWith("candy.png") ||
      lowPath.endsWith("saibaman.png") ||
      lowPath.endsWith("majinm.png") ||
      lowPath.endsWith("male_android.png") ||
      lowPath.endsWith("female_android.png") ||
      lowPath.includes("/dmzultra_entities/") ||
      lowPath.includes("/sagas/");
    const layer1Source = isPreColored ? img1 : sanitizeLayer1Canvas(img1, w, h);
    drawTintedImage(ctx, layer1Source, isPreColored ? null : colorUtilsSkinBaseTone(body1Color), w, h);

    // 2. Sombra muscular real (.png) usando ColorUtils.skinShadowTone
    if (imgShadow) {
      drawShadowMask(ctx, imgShadow, body1Color, w, h);
    }
    // 3. Camadas de anatomia / pelagem / bio-armadura (layer2..layer5) e suas sombras companheiras
    if (img2) {
      drawTintedImage(ctx, img2, body2Color, w, h);
    }
    if (img2Shadow) {
      drawShadowMask(ctx, img2Shadow, body2Color, w, h);
    }
    if (img3) {
      drawTintedImage(ctx, img3, body3Color, w, h);
    }
    if (img3Shadow) {
      drawShadowMask(ctx, img3Shadow, body3Color, w, h);
    }
    if (img4) {
      const layer4Tint = (entOverride && entOverride.layer4UseHairColor) ? hairColor : body4Color;
      drawTintedImage(ctx, img4, layer4Tint, w, h);
    }
    if (img5) {
      drawTintedImage(ctx, img5, body5Color, w, h);
    }
    if (imgOverlaySkin) {
      ctx.drawImage(imgOverlaySkin, 0, 0, w, h);
    }
    for (const extraImg of extraOverlayImgs) {
      if (extraImg) {
        ctx.drawImage(extraImg, 0, 0, w, h);
      }
    }
    // 3b. Veias sombrias de formas corrupted/evil
    if (imgEvilVeins) {
      const veinColor = (evilCfg && evilCfg.veinColours && evilCfg.veinColours[r]) || (evilCfg && evilCfg.defaultColour) || "#9E1424";
      drawTintedImage(ctx, imgEvilVeins, veinColor, w, h);
    }
    // 3c. Detalhes emissivos sobrepostos à difusa (eyes/glow markings recebem também emissiveMap no material)
    if (imgEmissive) {
      drawTintedImage(ctx, imgEmissive, body3Color, w, h);
    }
    // Base capilar na cabeça (impede couro cabeludo cor de pele de vazar entre as mechas 3D)
    if (imgHairBase) {
      drawTintedImage(ctx, imgHairBase, hairColor, w, h);
    }
    // 4. Rosto completo: esclera (eye0), íris direita (eye1), íris esquerda (eye2), sobrancelhas (eye3) e boca (mouth)
    if (imgEye0) {
      ctx.drawImage(imgEye0, 0, 0, w, h);
    }
    if (imgEye1) {
      drawTintedImage(ctx, imgEye1, eye1Color, w, h);
    }
    if (imgEye2) {
      drawTintedImage(ctx, imgEye2, eye2Color, w, h);
    }
    if (imgEye3) {
      drawTintedImage(ctx, imgEye3, hairColor, w, h);
    }
    if (imgMouth) {
      drawTintedImage(ctx, imgMouth, colorUtilsSkinBaseTone(body1Color), w, h);
    }

    // Constrói emissiveMap Three.js quando houver *_emissive.png / *_glow.png ou regra layerGlow (ex: angel_lawlesslight)
    const modelRuleKey = String(opts.customModel || bodySlug.replace(/_(male|female)$/, "") || r).toLowerCase();
    const layerGlowList = glowRules && glowRules.layerGlow && glowRules.layerGlow[modelRuleKey];
    let emissiveTexture = null;
    if (imgEmissive || (Array.isArray(layerGlowList) && layerGlowList.length > 0)) {
      const emCanvas = document.createElement("canvas");
      emCanvas.width = w;
      emCanvas.height = h;
      const ectx = emCanvas.getContext("2d");
      ectx.imageSmoothingEnabled = false;
      if (imgEmissive) {
        drawTintedImage(ectx, imgEmissive, body3Color, w, h);
      }
      if (Array.isArray(layerGlowList)) {
        for (const lgName of layerGlowList) {
          if (lgName === "layer1") drawTintedImage(ectx, layer1Source, body1Color, w, h);
          if (lgName === "layer2" && img2) drawTintedImage(ectx, img2, body2Color, w, h);
          if (lgName === "layer3" && img3) drawTintedImage(ectx, img3, body3Color, w, h);
        }
      }
      emissiveTexture = new THREE.CanvasTexture(emCanvas);
      emissiveTexture.magFilter = THREE.NearestFilter;
      emissiveTexture.minFilter = THREE.NearestFilter;
      if (THREE.SRGBColorSpace) {
        emissiveTexture.colorSpace = THREE.SRGBColorSpace;
      } else if (THREE.sRGBEncoding) {
        emissiveTexture.encoding = THREE.sRGBEncoding;
      }
      emissiveTexture.needsUpdate = true;
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    if (THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if (THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.needsUpdate = true;
    tex.userData = {
      sourceSkin: primarySkinPath,
      sourceFace: (!skipFaceOverlays && activeFaceCfg.eye0) || "",
      isRealBundledSkin: true,
      emissiveTexture: emissiveTexture,
    };
    return tex;
  }

  function resolveHairFileUrl(hairTypeOrPreset, formId) {
    const raw = String(hairTypeOrPreset || "").trim().toLowerCase();
    const fId = String(formId || "").trim().toLowerCase();

    if (raw === "empty" || raw === "none" || raw === "bald" || raw === "0") {
      return "";
    }
    if (raw.endsWith(".geo.json")) {
      return normalizeBundledUrl(raw.includes("/") ? raw : "hairs/" + raw);
    }
    if (raw.startsWith("preset_")) {
      return BUNDLED_BASE + "/hairs/" + raw.replace(".geo.json", "") + ".geo.json";
    }
    if (/^\d+$/.test(raw)) {
      const num = parseInt(raw, 10);
      if (num <= 0) return "";
      const presetNum = Math.max(1, Math.min(28, num));
      return BUNDLED_BASE + "/hairs/preset_" + String(presetNum).padStart(2, "0") + ".geo.json";
    }
    if (Object.prototype.hasOwnProperty.call(HAIR_SLUG_MAP, raw)) {
      const mapped = HAIR_SLUG_MAP[raw];
      return mapped ? (BUNDLED_BASE + "/" + mapped) : "";
    }
    if (fId.includes("ssj4") || fId.includes("supersaiyan4") || fId.includes("primal")) {
      return BUNDLED_BASE + "/hairs/ssj4.geo.json";
    }
    if (fId.includes("ssj3") || fId.includes("supersaiyan3")) {
      return BUNDLED_BASE + "/hairs/ssj3.geo.json";
    }
    if (fId.includes("ssj2") || fId.includes("supersaiyan2") || fId.includes("beast")) {
      return BUNDLED_BASE + "/hairs/ssj2.geo.json";
    }
    if (fId.includes("ssj") || fId.includes("supersaiyan") || fId.includes("blue") || fId.includes("rose")) {
      return BUNDLED_BASE + "/hairs/ssj.geo.json";
    }
    return BUNDLED_BASE + "/hairs/base.geo.json";
  }

  /**
   * Carrega o cabelo .geo.json real em unidades 1:1 com pivô relativo (0,0,0) pronto para anexar ao osso `head`.
   */
  async function loadBundledHair(hairKeyOrOpts, colorHex) {
    if (!window.THREE) return null;
    let hairType = "base";
    let formId = "";
    let hairColor = colorHex || "#0E1016";

    if (typeof hairKeyOrOpts === "object" && hairKeyOrOpts !== null) {
      hairType = hairKeyOrOpts.hairType || hairKeyOrOpts.preset || "base";
      formId = hairKeyOrOpts.formId || "";
      hairColor = hairKeyOrOpts.hairColor || hairColor;
    } else {
      hairType = String(hairKeyOrOpts || "base");
    }

    const hairUrl = resolveHairFileUrl(hairType, formId);
    if (!hairUrl) return null;
    const hairGeoJson = await fetchJsonCached(hairUrl);
    const isGlowingHair =
      hairType.includes("ssj") ||
      hairType.includes("ultra") ||
      hairType.includes("beast") ||
      formId.includes("ssj") ||
      formId.includes("ultra") ||
      formId.includes("rose");

    const hairTex = loadTextureCached("skins/hair.png", false);
    const hairMat = new THREE.MeshStandardMaterial({
      map: hairTex,
      vertexColors: true,
      color: new THREE.Color(hairColor || "#0E1016"),
      roughness: isGlowingHair ? 0.45 : 0.68,
      metalness: isGlowingHair ? 0.08 : 0.03,
      emissive: new THREE.Color(hairColor || "#0E1016"),
      emissiveIntensity: isGlowingHair ? 0.18 : 0.02,
    });

    const hairGroup = buildBedrockGeoGroup(hairGeoJson, hairMat, {
      isCustomHair: true,
      zeroRootPivot: true,
    });
    if (hairGroup) {
      hairGroup.userData.hairMaterial = hairMat;
      hairGroup.userData.sourceUrl = hairUrl;
    }
    return hairGroup;
  }

  /**
   * Resolve o arquivo JSON de definição de aura do DMZ Ultra (`auras/dmzultra/*.json`)
   */
  function resolveUltraAuraDefName(formId, raceSlug) {
    const f = String(formId || "").toLowerCase();
    const r = String(raceSlug || "saiyan").toLowerCase();
    if (f.includes("ego")) return "ultra_ego.json";
    if (f.includes("ui") || f.includes("instinct") || f.includes("mui")) return "ui_mastered.json";
    if (f.includes("beast")) return "beast.json";
    if (f.includes("rose")) return "rose.json";
    if (f.includes("ssb") || f.includes("blue")) return "ssb.json";
    if (f.includes("ssg") || f.includes("god")) return "ssg.json";
    if (f.includes("ssj4")) return "ssj4.json";
    if (f.includes("ssj3")) return "ssj3.json";
    if (f.includes("ssj2")) return "ssj2.json";
    if (f.includes("ssj") || f.includes("supersaiyan")) return "ssj.json";
    if (r === "frostdemon") return "frost_final.json";
    if (r === "bioandroid") return "cell_perfect.json";
    if (r === "majin") return "super_buu.json";
    if (r === "namekian") return "orange_piccolo.json";
    if (r === "angel") return "angel_grace.json";
    if (r === "makaijin" || r === "demon") return "makaijin_demon_god.json";
    return "ssj.json";
  }

  /**
   * Resolve tokens de expressão do DMZ Ultra (ex: "light($form,0.85)", "mix($form,$extra,0.3)") em THREE.Color válido.
   */
  function resolveUltraColorExpr(expr, baseColorObj, extraColorObj) {
    const base = (baseColorObj && baseColorObj.isColor ? baseColorObj : new THREE.Color("#FFE600")).clone();
    const extra = (extraColorObj && extraColorObj.isColor ? extraColorObj : base).clone();
    const raw = String(expr || "").trim();
    if (!raw || raw === "$form") return base;
    if (raw === "$extra" || raw === "$lightning") return extra;
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw)) {
      return new THREE.Color(raw);
    }
    const lightMatch = raw.match(/^light\(\s*\$(\w+)\s*,\s*([0-9.]+)\s*\)$/i);
    if (lightMatch) {
      const target = lightMatch[1].toLowerCase() === "extra" ? extra.clone() : base.clone();
      const amt = Math.min(0.28, Math.max(0.0, parseFloat(lightMatch[2]) || 0.2));
      return target.lerp(new THREE.Color("#FFFFFF"), amt);
    }
    const mixMatch = raw.match(/^mix\(\s*\$(\w+)\s*,\s*\$(\w+)\s*,\s*([0-9.]+)\s*\)$/i);
    if (mixMatch) {
      const amt = Math.min(1.0, Math.max(0.0, parseFloat(mixMatch[3]) || 0.3));
      return base.clone().lerp(extra, amt);
    }
    return base.clone().lerp(new THREE.Color("#FFFFFF"), 0.16);
  }

  function getOutputColorShaderChunk() {
    if (window.THREE && THREE.ShaderChunk) {
      if (THREE.ShaderChunk.colorspace_fragment) return "#include <colorspace_fragment>";
      if (THREE.ShaderChunk.encodings_fragment) return "#include <encodings_fragment>";
    }
    return "";
  }

  /**
   * Cria ShaderMaterial aditivo com Fresnel cutout central (mantém o personagem visível dentro da aura)
   * e suporte nativo a sprite-sheets horizontais de 4 frames (20 TPS) com tone mapping + sRGB.
   */
  /**
   * Porta `vfx_ground.fsh` do DMZ Ultra para ShaderMaterial WebGL sem costura dura no chão.
   */
  function createUltraGroundShaderMaterial(colorObj, coreColorObj, options) {
    const opts = options || {};
    const colorChunk = getOutputColorShaderChunk();
    const fragLines = [
      "varying vec2 vUv;",
      "uniform float uTime;",
      "uniform vec3 uColor;",
      "uniform vec3 uCoreColor;",
      "uniform float uGlow;",
      "uniform vec2 uRing;",
      "uniform float uPulse;",
      "uniform float uCrack;",
      "uniform float uScorch;",
      "uniform float uFine;",
      "uniform float uSwirl;",
      "uniform float uSeed;",
      "uniform float uCover;",
      "float hash12(vec2 p) {",
      "  vec3 p3 = fract(vec3(p.xyx) * 0.1031);",
      "  p3 += dot(p3, p3.yzx + 33.33);",
      "  return fract((p3.x + p3.y) * p3.z);",
      "}",
      "vec2 hash22(vec2 p) {",
      "  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));",
      "  p3 += dot(p3, p3.yzx + 33.33);",
      "  return fract((p3.xx + p3.yz) * p3.zy);",
      "}",
      "float vnoise2(vec2 p) {",
      "  vec2 i = floor(p);",
      "  vec2 f = fract(p);",
      "  vec2 u = f * f * (3.0 - 2.0 * f);",
      "  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);",
      "}",
      "float fbm2(vec2 p) {",
      "  float v = 0.0;",
      "  float a = 0.5;",
      "  for (int i = 0; i < 3; i++) {",
      "    v += a * vnoise2(p);",
      "    p = p * 2.03 + vec2(17.1, 9.2);",
      "    a *= 0.5;",
      "  }",
      "  return v;",
      "}",
      "float seams(vec2 p) {",
      "  vec2 cell = floor(p);",
      "  vec2 f = fract(p);",
      "  vec2 nearest = vec2(0.0);",
      "  float first = 8.0;",
      "  for (int y = -1; y <= 1; y++) {",
      "    for (int x = -1; x <= 1; x++) {",
      "      vec2 g = vec2(float(x), float(y));",
      "      vec2 o = g + hash22(cell + g + uSeed) - f;",
      "      float d = dot(o, o);",
      "      if (d < first) { first = d; nearest = o; }",
      "    }",
      "  }",
      "  float edge = 8.0;",
      "  for (int y = -2; y <= 2; y++) {",
      "    for (int x = -2; x <= 2; x++) {",
      "      vec2 g = vec2(float(x), float(y));",
      "      vec2 o = g + hash22(cell + g + uSeed) - f;",
      "      vec2 between = o - nearest;",
      "      if (dot(between, between) > 1.0e-5) {",
      "        edge = min(edge, dot(0.5 * (nearest + o), normalize(between)));",
      "      }",
      "    }",
      "  }",
      "  return edge;",
      "}",
      "float ringLine(float r, float front, float width) {",
      "  float d = r - front;",
      "  float line = exp(-pow(d / (width * 0.35), 2.0));",
      "  float shoulder = exp(-pow(d / width, 2.0)) * 0.45;",
      "  float wake = smoothstep(-width * 7.0, 0.0, d) * step(d, 0.0) * 0.22;",
      "  return line + shoulder + wake;",
      "}",
      "void main() {",
      "  vec2 p = (vUv - 0.5) * 2.0;",
      "  float r = length(p);",
      "  if (r >= 1.0) discard;",
      "  vec2 q = p / max(r, 1.0e-4);",
      "  float rim = 1.0 - smoothstep(0.84, 1.0, r);",
      "  vec3 light = vec3(0.0);",
      "  float breathe = 0.86 + 0.14 * vnoise2(vec2(uTime * 2.3, uSeed)) + 0.06 * sin(uTime * 17.0);",
      "  float pool = exp(-r * r * 5.5) * 0.6 + exp(-r * r * 26.0) * 0.5;",
      "  light += (uColor * pool + uCoreColor * exp(-r * r * 60.0) * 0.5) * uGlow * breathe;",
      "  float torn = 0.62 + 0.38 * vnoise2(q * 9.0 + uSeed * 3.1) + 0.25 * (vnoise2(q * 31.0 - uSeed) - 0.5);",
      "  if (uRing.y > 0.001) {",
      "    float line = ringLine(r, uRing.x, 0.032);",
      "    light += mix(uColor, uCoreColor, clamp(line * 0.7, 0.0, 1.0)) * line * torn * uRing.y;",
      "  }",
      "  if (uPulse > 0.001) {",
      "    for (int k = 0; k < 2; k++) {",
      "      float f = fract(uTime * 0.62 + float(k) * 0.5 + uSeed * 0.37);",
      "      float pLine = ringLine(r, 0.08 + f * 0.86, 0.024) * (1.0 - f) * (1.0 - f) * smoothstep(0.0, 0.08, f);",
      "      light += mix(uColor, uCoreColor, clamp(pLine * 0.5, 0.0, 1.0)) * pLine * torn * uPulse * 0.8;",
      "    }",
      "  }",
      "  if (uCrack > 0.001 || uScorch > 0.001) {",
      "    vec2 warped = p * mix(4.6, 12.5, step(0.001, uFine)) + (vec2(fbm2(p * 3.0 + uSeed), fbm2(p * 3.0 - uSeed + 7.7)) - 0.5) * 1.5;",
      "    float e = seams(warped);",
      "    float reach = max(uCrack, uScorch * 0.75);",
      "    float open = smoothstep(reach * 0.95, reach * 0.95 - 0.3, r + (vnoise2(q * 4.0 + uSeed) - 0.5) * 0.3);",
      "    float thin = (0.035 + 0.05 * (1.0 - r));",
      "    float seam = smoothstep(thin, thin * 0.25, e) * open;",
      "    float halo = exp(-e * 11.0) * open * 0.38;",
      "    float beat = 0.72 + 0.28 * sin(uTime * 9.0 + vnoise2(warped * 0.7) * 12.0);",
      "    light += (uCoreColor * seam * 1.15 + uColor * halo) * beat * uCrack;",
      "  }",
      "  if (uSwirl > 0.001) {",
      "    float turn = r * 2.2 + uTime * 0.9;",
      "    vec2 spun = vec2(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn));",
      "    float streak = pow(vnoise2(spun * 7.0 + uSeed) * vnoise2(vec2(r * 9.0 + uTime * 3.4, uSeed + spun.x * 2.0)), 1.6);",
      "    float band = smoothstep(0.12, 0.35, r) * (1.0 - smoothstep(0.6, 0.95, r));",
      "    light += uColor * streak * band * uSwirl * 1.5;",
      "  }",
      "  light *= rim;",
      "  float strongest = max(light.r, max(light.g, light.b));",
      "  if (strongest < 0.004) discard;",
      "  gl_FragColor = vec4(light, clamp(strongest * uCover, 0.0, 0.88));",
      "  #include <tonemapping_fragment>",
    ];
    if (colorChunk) fragLines.push("  " + colorChunk);
    fragLines.push("}");

    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uColor: { value: (colorObj || new THREE.Color("#FFE600")).clone() },
        uCoreColor: { value: (coreColorObj || colorObj || new THREE.Color("#FFFFFF")).clone() },
        uGlow: { value: typeof opts.glow === "number" ? opts.glow : 0.92 },
        uRing: { value: new THREE.Vector2(typeof opts.ringRadius === "number" ? opts.ringRadius : 0.45, typeof opts.ringStrength === "number" ? opts.ringStrength : 0.88) },
        uPulse: { value: typeof opts.pulse === "number" ? opts.pulse : 1.0 },
        uCrack: { value: typeof opts.crack === "number" ? opts.crack : 0.65 },
        uScorch: { value: typeof opts.scorch === "number" ? opts.scorch : 0.0 },
        uFine: { value: typeof opts.fine === "number" ? opts.fine : 0.0 },
        uSwirl: { value: typeof opts.swirl === "number" ? opts.swirl : 0.85 },
        uSeed: { value: typeof opts.seed === "number" ? opts.seed : 1.37 },
        uCover: { value: typeof opts.cover === "number" ? opts.cover : 0.78 },
      },
      vertexShader: [
        "varying vec2 vUv;",
        "void main() {",
        "  vUv = uv;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
        "}",
      ].join("\n"),
      fragmentShader: fragLines.join("\n"),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  function createAuraFlameShaderMaterial(tex, colorObj, coreColorObj, options) {
    const opts = options || {};
    const isFourFrame = Boolean(tex && ((tex.userData && tex.userData.isFourFrameSheet) || opts.isFourFrame));
    const colorChunk = getOutputColorShaderChunk();
    const fragLines = [
      "varying vec2 vUv;",
      "varying vec3 vNormal;",
      "varying vec3 vViewPosition;",
      "uniform vec3 uColor;",
      "uniform vec3 uCoreColor;",
      "uniform float uOpacity;",
      "uniform sampler2D uTex;",
      "uniform float uFrameIndex;",
      "uniform float uIsFourFrame;",
      "uniform float uRimPower;",
      "uniform float uCenterFloor;",
      "void main() {",
      "  vec3 viewDir = normalize(vViewPosition);",
      "  float ndv = abs(dot(normalize(vNormal), viewDir));",
      "  float rim = pow(clamp(1.0 - ndv, 0.0, 1.0), uRimPower);",
      "  float frontHollow = mix(uCenterFloor, 1.0, rim);",
      "  float edgeMask = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265) * sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);",
      "  float subU = clamp(vUv.x, 0.0, 1.0);",
      "  float subV = clamp(vUv.y, 0.0, 1.0);",
      "  float uCoord = uIsFourFrame > 0.5 ? (subU * 0.25 + mod(floor(uFrameIndex), 4.0) * 0.25) : subU;",
      "  vec4 texSample = texture2D(uTex, vec2(uCoord, subV));",
      "  float texLum = max(max(texSample.r, texSample.g), texSample.b) * texSample.a;",
      "  float alphaVal = clamp(texLum * edgeMask * frontHollow * uOpacity, 0.0, 0.92);",
      "  if (alphaVal < 0.01) discard;",
      "  vec3 finalCol = mix(uColor, uCoreColor, pow(clamp(texLum, 0.0, 1.0), 2.4) * 0.16);",
      "  gl_FragColor = vec4(finalCol, alphaVal);",
      "  #include <tonemapping_fragment>",
    ];
    if (colorChunk) fragLines.push("  " + colorChunk);
    fragLines.push("}");

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uColor: { value: (colorObj || new THREE.Color("#FFE600")).clone() },
        uCoreColor: { value: (coreColorObj || colorObj || new THREE.Color("#FFFFFF")).clone() },
        uOpacity: { value: typeof opts.opacity === "number" ? opts.opacity : 0.62 },
        uTex: { value: tex || null },
        uFrameIndex: { value: typeof opts.frameOffset === "number" ? opts.frameOffset : 0.0 },
        uIsFourFrame: { value: isFourFrame ? 1.0 : 0.0 },
        uRimPower: { value: typeof opts.rimPower === "number" ? opts.rimPower : 1.35 },
        uCenterFloor: { value: typeof opts.centerFloor === "number" ? opts.centerFloor : 0.06 },
        uWaveAmp: { value: typeof opts.waveAmp === "number" ? opts.waveAmp : 0.45 },
      },
      vertexShader: [
        "varying vec2 vUv;",
        "varying vec3 vNormal;",
        "varying vec3 vViewPosition;",
        "uniform float uTime;",
        "uniform float uWaveAmp;",
        "void main() {",
        "  vUv = uv;",
        "  vNormal = normalize(normalMatrix * normal);",
        "  vec3 pos = position;",
        "  float hNorm = clamp(pos.y / 32.0, 0.0, 1.2);",
        "  float wave = sin(pos.y * 0.24 - uTime * 8.5 + pos.x * 0.2) * uWaveAmp * hNorm;",
        "  pos.x += normal.x * wave;",
        "  pos.z += normal.z * wave;",
        "  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);",
        "  vViewPosition = -mvPos.xyz;",
        "  gl_Position = projectionMatrix * mvPos;",
        "}",
      ].join("\n"),
      fragmentShader: fragLines.join("\n"),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    mat.userData.frameOffset = typeof opts.frameOffset === "number" ? opts.frameOffset : 0;
    return mat;
  }

  let cachedAuraNoiseTexture = null;

  /**
   * Gera textura procedural 256x256 seamless (NoiseTex) equivalente à usada pelos shaders
   * `aura_god.fsh` e `aura_smooth.fsh` do mod DragonMineZ.
   */
  function getAuraNoiseTexture() {
    if (cachedAuraNoiseTexture) return cachedAuraNoiseTexture;
    if (!window.THREE) return null;
    const size = 256;
    const data = new Uint8Array(size * size * 4);
    const hash2 = (ix, iy, seed) => {
      const px = ((ix % size) + size) % size;
      const py = ((iy % size) + size) % size;
      const h = Math.sin(px * 127.1 + py * 311.7 + seed * 74.7) * 43758.5453123;
      return h - Math.floor(h);
    };
    const periodicNoise = (u, v, freq, seed) => {
      const x = u * freq;
      const y = v * freq;
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const wrap = (n) => ((n % freq) + freq) % freq;
      const n00 = hash2(wrap(ix), wrap(iy), seed);
      const n10 = hash2(wrap(ix + 1), wrap(iy), seed);
      const n01 = hash2(wrap(ix), wrap(iy + 1), seed);
      const n11 = hash2(wrap(ix + 1), wrap(iy + 1), seed);
      const nx0 = n00 + (n10 - n00) * sx;
      const nx1 = n01 + (n11 - n01) * sx;
      return nx0 + (nx1 - nx0) * sy;
    };
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const rNoise = periodicNoise(u, v, 8, 1.0) * 0.65 + periodicNoise(u, v, 16, 2.0) * 0.35;
        const gNoise = periodicNoise(u, v, 12, 3.5) * 0.60 + periodicNoise(u, v, 24, 4.5) * 0.40;
        const bNoise = periodicNoise(u, v, 20, 6.0) * 0.55 + periodicNoise(u, v, 40, 7.0) * 0.45;
        const idx = (y * size + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.floor(rNoise * 255)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.floor(gNoise * 255)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.floor(bNoise * 255)));
        data[idx + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    cachedAuraNoiseTexture = tex;
    return tex;
  }

  /**
   * Constrói malha paramétrica em gota/chama (`phi = 2*t - 1`, `r = (0.8 + 0.5*(1-t)^1.5) * sqrt(1-phi^2)`)
   * fiel ao Envelope da aura volumétrica in-game do DragonMineZ e DMZ Ultra.
   */
  function buildAuraDropletGeometry(mode, scaleX, scaleY) {
    const segU = 40;
    const segV = 28;
    const positions = [];
    const normals = [];
    const uvs = [];
    const lifts = [];
    const indices = [];
    const isSpark = mode === "sparking";
    const rx = (scaleX || 1.0) * 9.5;
    const hy = (scaleY || 1.0) * (isSpark ? 36.8 : 35.4);
    const baseY = -1.2;

    for (let iv = 0; iv <= segV; iv++) {
      const t = iv / segV;
      const phi = 2.0 * t - 1.0;
      const sinCap = Math.sqrt(Math.max(0.0025, 1.0 - phi * phi));
      const profile = isSpark
        ? 0.84 + 0.42 * Math.pow(Math.max(0.0, 1.0 - t), 1.25)
        : 0.80 + 0.50 * Math.pow(Math.max(0.0, 1.0 - t), 1.50);
      const rRing = rx * profile * sinCap;
      const y = baseY + t * hy;
      const lift = isSpark ? t : (1.0 - t) * 0.25 + t * 0.75;

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const ang = u * Math.PI * 2.0;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const px = rRing * cosA;
        const pz = rRing * 0.88 * sinA;
        positions.push(px, y, pz);
        normals.push(cosA * sinCap, phi * 0.42, sinA * sinCap);
        uvs.push(u, t);
        lifts.push(lift);
      }
    }

    const row = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * row + iu;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute("aLift", new THREE.Float32BufferAttribute(lifts, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  const DMZ_GLSL_COLOR_HELPERS = [
    "float auraSaturation(vec3 c) {",
    "  float peak = max(c.r, max(c.g, c.b));",
    "  float low = min(c.r, min(c.g, c.b));",
    "  return peak > 1.0e-4 ? (peak - low) / peak : 0.0;",
    "}",
    "vec3 auraBrightest(vec3 c) {",
    "  return c / max(max(c.r, max(c.g, c.b)), 1.0e-4);",
    "}",
    "vec3 auraHighlight(vec3 c, float t) {",
    "  t = clamp(t, 0.0, 1.0);",
    "  return mix(mix(c, auraBrightest(c), t), vec3(1.0), t * 0.10);",
    "}",
    "vec3 auraKeepSaturation(vec3 c, vec3 base) {",
    "  float minSat = auraSaturation(base) * 0.75;",
    "  float peak = max(c.r, max(c.g, c.b));",
    "  float sat = auraSaturation(c);",
    "  if (sat >= minSat || peak < 1.0e-4) return c;",
    "  if (sat < 1.0e-3) return mix(vec3(peak), auraBrightest(base) * peak, 0.75);",
    "  return vec3(peak) - (vec3(peak) - c) * (minSat / sat);",
    "}",
  ];

  /**
   * Shader WebGL fiel ao `aura_god.fsh` e `aura_sparking.fsh` (compatível WebGL1/WebGL2).
   */
  function createDragonMineZAuraShaderMaterial(mode, colorObj, options) {
    const opts = options || {};
    const noiseTex = getAuraNoiseTexture();
    const colorChunk = getOutputColorShaderChunk();
    const baseCol = (colorObj || new THREE.Color("#FFD700")).clone();
    const secCol = (opts.secondaryColor || baseCol).clone();
    const layer = typeof opts.layer === "number" ? opts.layer : 1.0;
    const rimAlpha = typeof opts.rimAlpha === "number" ? opts.rimAlpha : 0.85;
    const hollow = typeof opts.hollow === "number" ? opts.hollow : 0.0;
    const speed = typeof opts.speed === "number" ? opts.speed : 1.0;
    const isSpark = mode === "sparking";

    const vert = [
      "attribute float aLift;",
      "varying vec2 vUv;",
      "varying vec3 vNormal;",
      "varying vec3 vViewPos;",
      "varying float vLift;",
      "uniform float uTime;",
      "uniform float uSpeed;",
      "uniform float uSpark;",
      "void main() {",
      "  vUv = uv;",
      "  vLift = aLift;",
      "  vec3 pos = position;",
      "  float theta = uv.x * 6.283185307;",
      "  float t = uv.y;",
      "  float env = smoothstep(0.03, 0.28, t) * (1.0 - smoothstep(0.82, 1.0, t));",
      "  float tongueWobble = sin(theta * 5.0 - uTime * 3.4 * uSpeed + t * 5.5) * 0.55",
      "                     + sin(theta * 9.0 + uTime * 4.8 * uSpeed - t * 8.0) * 0.30;",
      "  float disp = (0.65 + 0.60 * uSpark) * tongueWobble * env;",
      "  vec2 radial = normalize(vec2(pos.x, pos.z) + vec2(1.0e-5, 0.0));",
      "  pos.x += radial.x * disp;",
      "  pos.z += radial.y * disp;",
      "  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);",
      "  vNormal = normalize(normalMatrix * normal);",
      "  vViewPos = -mvPos.xyz;",
      "  gl_Position = projectionMatrix * mvPos;",
      "}",
    ].join("\n");

    const fragLines = [
      "varying vec2 vUv;",
      "varying vec3 vNormal;",
      "varying vec3 vViewPos;",
      "varying float vLift;",
      "uniform sampler2D uNoiseTex;",
      "uniform float uTime;",
      "uniform float uSpeed;",
      "uniform vec3 uRimColor;",
      "uniform vec3 uSecondaryColor;",
      "uniform float uRimAlpha;",
      "uniform float uHollow;",
      "uniform float uLayer;",
      "uniform float uSpark;",
      ...DMZ_GLSL_COLOR_HELPERS,
      "float warmth(vec3 c) {",
      "  float peak = max(c.r, max(c.g, c.b));",
      "  float low = min(c.r, min(c.g, c.b));",
      "  float d = peak - low;",
      "  if (d < 1.0e-4) return 0.0;",
      "  float h = 0.0;",
      "  if (peak == c.r) h = mod((c.g - c.b) / d, 6.0);",
      "  else if (peak == c.g) h = (c.b - c.r) / d + 2.0;",
      "  else h = (c.r - c.g) / d + 4.0;",
      "  h *= 60.0;",
      "  float gap = abs(mod(h - 30.0 + 180.0, 360.0) - 180.0);",
      "  return (1.0 - smoothstep(55.0, 100.0, gap)) * clamp(d / peak * 1.5, 0.0, 1.0);",
      "}",
      "void main() {",
      "  vec3 N = normalize(vNormal);",
      "  vec3 V = normalize(vViewPos);",
      "  float facingRaw = dot(V, N);",
      "  float frontness = abs(facingRaw);",
      "  float rim = 1.0 - frontness;",
      "  float inner = 1.0 - uLayer;",
      "  float wall = smoothstep(0.16, 0.58, rim);",
      "  float outer = smoothstep(0.55, 1.0, rim);",
      "  float u = vUv.x + inner * 0.37;",
      "  float t = vUv.y;",
      "  float flow = (uTime * uSpeed + inner * 13.7) * mix(0.32, 0.56, uSpark);",
      "  float warp = texture2D(uNoiseTex, vec2(u, t * 0.45 - flow * 0.8)).g - 0.5;",
      "  float big = texture2D(uNoiseTex, vec2(u * 2.0 + warp * 0.30, t * 0.60 - flow)).r;",
      "  float fine = texture2D(uNoiseTex, vec2(u * 5.0 - warp * 0.45, t * 1.40 - flow * 2.6)).g;",
      "  float angle = u * 6.283185307;",
      "  float needleRow = fract(angle / 6.283185307 * 14.0 + warp * 0.45 + sin(t * 7.0 - flow * 2.6) * 0.18);",
      "  float needle = pow(max(0.0, 1.0 - abs(needleRow * 2.0 - 1.0)), 2.2) * (0.45 + 0.55 * fine);",
      "  float fire = mix(big * 0.68 + fine * 0.32, big * 0.64 + needle * 0.24 + fine * 0.22, uSpark);",
      "  float base = 1.0 - smoothstep(0.0, 0.30, t);",
      "  float density = fire + (0.22 * wall - 0.28 * smoothstep(0.70, 1.0, rim)) * uLayer + 0.14 * base + 0.04 * inner - 0.08 * t * t - 0.12 * vLift;",
      "  float edge = mix(0.43, 0.42, uSpark);",
      "  float flame = smoothstep(edge - 0.06, edge + 0.06, density);",
      "  float heat = 0.20 + 0.95 * (fire - 0.48) + 0.48 * (1.0 - outer) - 0.28 * t - 0.30 * vLift + 0.22 * base;",
      "  heat += 0.14 * smoothstep(edge + 0.02, edge + 0.30, density - 0.20 * wall * uLayer) + 0.08 * inner;",
      "  heat = clamp(mix(heat, max(heat, 0.50), uHollow), 0.0, 1.0);",
      "  vec3 bright = auraBrightest(uRimColor);",
      "  float warm = warmth(bright);",
      "  vec3 hot = mix(bright, vec3(1.0, 0.87, 0.40), 0.80 * warm);",
      "  hot = mix(hot, vec3(1.0), mix(0.20, 0.08, warm));",
      "  vec3 deep = mix(mix(bright, vec3(0.80, 0.02, 0.20), 0.35 * warm) * 0.88, uSecondaryColor, uSpark * 0.35);",
      "  vec3 color = mix(deep, uRimColor, smoothstep(0.10, 0.45, heat));",
      "  color = mix(color, hot, smoothstep(0.45, 0.95, heat));",
      "  color = auraKeepSaturation(color, uRimColor);",
      "  float edgeFeather = smoothstep(0.08, 0.52, frontness);",
      "  float frontRimClear = facingRaw >= 0.0 ? mix(0.05, 1.0, smoothstep(0.22, 0.72, rim)) : 0.72;",
      "  float corona = smoothstep(0.10, 0.55, rim) * edgeFeather;",
      "  float shell = mix(corona * 0.88, wall * edgeFeather, uHollow);",
      "  float alpha = flame * uRimAlpha * mix(0.28 * corona * mix(0.35, 1.0, smoothstep(0.45, 0.88, t)), shell, uLayer);",
      "  alpha *= frontRimClear;",
      "  alpha *= smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.84, 1.0, t));",
      "  alpha = clamp(alpha, 0.0, 0.62);",
      "  if (alpha < 0.005) discard;",
      "  gl_FragColor = vec4(color, alpha);",
      "  #include <tonemapping_fragment>",
    ];
    if (colorChunk) fragLines.push("  " + colorChunk);
    fragLines.push("}");

    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uSpeed: { value: speed },
        uNoiseTex: { value: noiseTex },
        uRimColor: { value: baseCol },
        uSecondaryColor: { value: secCol },
        uRimAlpha: { value: rimAlpha },
        uHollow: { value: hollow },
        uLayer: { value: layer },
        uSpark: { value: isSpark ? 1.0 : 0.0 },
      },
      vertexShader: vert,
      fragmentShader: fragLines.join("\n"),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  /**
   * Porta `aura.fsh` (spritesheet horizontal de 4 frames com 4 faixas de threshold estilo DBZ Kakarot)
   * com suavização nas bordas para eliminar retângulos rígidos.
   */
  function createSteppedKakarotAuraMaterial(tex, colorObj, options) {
    const opts = options || {};
    const colorChunk = getOutputColorShaderChunk();
    const base = (colorObj || new THREE.Color("#FFD700")).clone();
    const core1 = base.clone().lerp(new THREE.Color("#FFFFFF"), 0.55);
    const mid2 = base.clone().lerp(new THREE.Color("#FFFFFF"), 0.22);
    const out4 = base.clone().multiplyScalar(0.75);

    const fragLines = [
      "varying vec2 vUv;",
      "uniform sampler2D uTex;",
      "uniform float uSpeed;",
      "uniform float uOpacity;",
      "uniform vec3 uColor1;",
      "uniform vec3 uColor2;",
      "uniform vec3 uColor3;",
      "uniform vec3 uColor4;",
      "vec4 steppedColor(float intensity) {",
      "  if (intensity >= 0.96) return vec4(uColor1, 0.92 * intensity);",
      "  if (intensity >= 0.70) return vec4(uColor2, 0.78 * intensity);",
      "  if (intensity > 0.48) return vec4(uColor3, 0.56 * intensity);",
      "  if (intensity > 0.05) return vec4(uColor4, 0.34 * intensity);",
      "  return vec4(0.0);",
      "}",
      "void main() {",
      "  float f0 = floor(mod(uSpeed, 4.0));",
      "  float f1 = floor(mod(uSpeed + 1.0, 4.0));",
      "  vec2 uv0 = vec2(clamp(vUv.x, 0.0, 1.0) * 0.25 + f0 * 0.25, clamp(vUv.y, 0.0, 1.0));",
      "  vec2 uv1 = vec2(clamp(vUv.x, 0.0, 1.0) * 0.25 + f1 * 0.25, clamp(vUv.y, 0.0, 1.0));",
      "  float i0 = texture2D(uTex, uv0).r;",
      "  float i1 = texture2D(uTex, uv1).r;",
      "  vec4 c0 = steppedColor(i0);",
      "  vec4 c1 = steppedColor(i1);",
      "  vec4 col = mix(c0, c1, fract(uSpeed));",
      "  float edgeSoft = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265) * smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));",
      "  float a = col.a * uOpacity * edgeSoft;",
      "  if (a < 0.01) discard;",
      "  gl_FragColor = vec4(col.rgb, a);",
      "  #include <tonemapping_fragment>",
    ];
    if (colorChunk) fragLines.push("  " + colorChunk);
    fragLines.push("}");

    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uTex: { value: tex || null },
        uSpeed: { value: typeof opts.frameOffset === "number" ? opts.frameOffset : 0.0 },
        uOpacity: { value: typeof opts.opacity === "number" ? opts.opacity : 0.34 },
        uColor1: { value: core1 },
        uColor2: { value: mid2 },
        uColor3: { value: base },
        uColor4: { value: out4 },
      },
      vertexShader: [
        "varying vec2 vUv;",
        "void main() {",
        "  vUv = uv;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
        "}",
      ].join("\n"),
      fragmentShader: fragLines.join("\n"),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  /**
   * Shader WebGL inspirado em `silhouette_compose.fsh` (campo fBM multicamada, véu luminoso e fios brancos nítidos)
   * usando paletas reais de `auras/dmzsparking/silhouette_palettes.json`.
   */
  function createSparkingSilhouetteMaterial(palette) {
    const pal = palette || {};
    const colorChunk = getOutputColorShaderChunk();
    const cDeep = new THREE.Color(pal.deep || "#4228E0");
    const cVeil = new THREE.Color(pal.veil || "#5068FA");
    const cTongue = new THREE.Color(pal.tongue || "#7AA6FF");
    const cThread = new THREE.Color(pal.thread || "#E6F0FF");
    const cHair = new THREE.Color(pal.hair || "#7F3CF5");
    const cSheen = new THREE.Color(pal.sheen || "#96A0FF");

    const fragLines = [
      "varying vec2 vUv;",
      "varying vec3 vNormal;",
      "varying vec3 vViewPos;",
      "uniform float uTime;",
      "uniform float uSpeed;",
      "uniform float uTurb;",
      "uniform float uIntensity;",
      "uniform vec3 uDeep;",
      "uniform vec3 uVeil;",
      "uniform vec3 uTongue;",
      "uniform vec3 uThread;",
      "uniform vec3 uHair;",
      "uniform vec3 uSheen;",
      "vec2 hash22s(vec2 p) {",
      "  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));",
      "  p3 += dot(p3, p3.yzx + 33.33);",
      "  return fract((p3.xx + p3.yz) * p3.zy);",
      "}",
      "float gnoise(vec2 p) {",
      "  vec2 i = floor(p); vec2 f = fract(p);",
      "  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);",
      "  float va = dot(hash22s(i) * 2.0 - 1.0, f);",
      "  float vb = dot(hash22s(i + vec2(1.0, 0.0)) * 2.0 - 1.0, f - vec2(1.0, 0.0));",
      "  float vc = dot(hash22s(i + vec2(0.0, 1.0)) * 2.0 - 1.0, f - vec2(0.0, 1.0));",
      "  float vd = dot(hash22s(i + vec2(1.0, 1.0)) * 2.0 - 1.0, f - vec2(1.0, 1.0));",
      "  return clamp(0.5 + 0.75 * mix(mix(va, vb, u.x), mix(vc, vd, u.x), u.y), 0.0, 1.0);",
      "}",
      "float fbms(vec2 p) {",
      "  float s = 0.0; float a = 0.5;",
      "  for (int i = 0; i < 3; i++) { s += a * gnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }",
      "  return s / 0.875;",
      "}",
      "void main() {",
      "  vec3 N = normalize(vNormal);",
      "  vec3 V = normalize(vViewPos);",
      "  float facingRaw = dot(V, N);",
      "  float frontness = abs(facingRaw);",
      "  float rim = 1.0 - frontness;",
      "  float edgeFeather = smoothstep(0.08, 0.52, frontness);",
      "  float frontRimClear = facingRaw >= 0.0 ? mix(0.06, 1.0, smoothstep(0.22, 0.72, rim)) : 0.72;",
      "  float t = vUv.y;",
      "  float rise = uTime * max(0.35, uSpeed);",
      "  float uWrap = sin(vUv.x * 6.283185307) * 2.5;",
      "  vec2 stField = vec2(uWrap * 1.4, t * 4.5 - rise * 1.35);",
      "  float f1 = fbms(stField);",
      "  float f2 = fbms(vec2(uWrap * 2.6 + (f1 - 0.5) * (0.4 + uTurb), t * 7.2 - rise * 2.1));",
      "  float streaks = smoothstep(0.36, 0.78, f1 * 0.55 + f2 * 0.65);",
      "  float filament = pow(max(0.0, 1.0 - abs(f2 - 0.5) * 4.2), 2.8) * (0.4 + 0.6 * uTurb);",
      "  float rimBand = pow(rim, 1.65) * 0.82 + smoothstep(0.35, 0.92, rim) * 0.45;",
      "  float veil = streaks * smoothstep(0.18, 0.85, rim) * (1.0 - t * 0.35);",
      "  vec3 col = mix(uDeep, uHair, smoothstep(0.35, 0.95, t));",
      "  col = mix(col, uVeil, clamp(veil * 0.85, 0.0, 1.0));",
      "  col = mix(col, uTongue, clamp(streaks * rimBand * 0.65, 0.0, 1.0));",
      "  col = mix(col, uSheen, smoothstep(0.76, 0.98, rim) * 0.55);",
      "  col += uThread * filament * (0.38 + 0.32 * rimBand);",
      "  float alpha = (veil * 0.44 + streaks * rimBand * 0.32 + filament * 0.36) * uIntensity;",
      "  alpha *= edgeFeather * frontRimClear;",
      "  alpha *= smoothstep(0.02, 0.12, t) * (1.0 - smoothstep(0.84, 1.0, t));",
      "  alpha = clamp(alpha, 0.0, 0.58);",
      "  if (alpha < 0.008) discard;",
      "  gl_FragColor = vec4(col, alpha);",
      "  #include <tonemapping_fragment>",
    ];
    if (colorChunk) fragLines.push("  " + colorChunk);
    fragLines.push("}");

    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uSpeed: { value: typeof pal.speed === "number" ? pal.speed : 0.65 },
        uTurb: { value: typeof pal.turbulence === "number" ? pal.turbulence : 0.5 },
        uIntensity: { value: typeof pal.intensity === "number" ? pal.intensity : 0.95 },
        uDeep: { value: cDeep },
        uVeil: { value: cVeil },
        uTongue: { value: cTongue },
        uThread: { value: cThread },
        uHair: { value: cHair },
        uSheen: { value: cSheen },
      },
      vertexShader: [
        "varying vec2 vUv;",
        "varying vec3 vNormal;",
        "varying vec3 vViewPos;",
        "uniform float uTime;",
        "uniform float uSpeed;",
        "void main() {",
        "  vUv = uv;",
        "  vec3 pos = position;",
        "  float t = uv.y;",
        "  float ang = uv.x * 6.283185307;",
        "  float wave = sin(ang * 4.0 - uTime * (2.5 + uSpeed * 3.0) + t * 5.0) * 0.35 * smoothstep(0.1, 0.5, t);",
        "  vec2 rad = normalize(vec2(pos.x, pos.z) + vec2(1.0e-5, 0.0));",
        "  pos.x += rad.x * wave; pos.z += rad.y * wave;",
        "  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);",
        "  vNormal = normalize(normalMatrix * normal);",
        "  vViewPos = -mvPos.xyz;",
        "  gl_Position = projectionMatrix * mvPos;",
        "}",
      ].join("\n"),
      fragmentShader: fragLines.join("\n"),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  /**
   * Resolve definição completa do estilo em `auras/dmzultra/ultra_aura_bundle.json` (incluindo herança `extends`).
   */
  function resolveUltraStyleFromBundle(bundle, raceSlug, formGroup, formId) {
    if (!bundle || !bundle.styles) return null;
    const styles = bundle.styles;
    const r = String(raceSlug || "").toLowerCase();
    const cleanGroup = String(formGroup || "").toLowerCase().split("/").slice(-1)[0];
    const f = String(formId || "").toLowerCase();

    let styleKey = "";
    const formsMap = bundle.forms || {};
    const groupsMap = bundle.groups || {};
    const racesMap = bundle.races || {};
    const namedMap = bundle.named || {};

    styleKey =
      formsMap[`${r}/${cleanGroup}/${f}`] ||
      formsMap[`*/${cleanGroup}/${f}`] ||
      formsMap[`${r}/*/${f}`] ||
      namedMap[f] ||
      groupsMap[`${r}/${cleanGroup}`] ||
      groupsMap[`*/${cleanGroup}`] ||
      racesMap[r] ||
      "";

    if (!styleKey && bundle.bleach) {
      const bRaces = bundle.bleach.races || [];
      if (bRaces.includes(r)) {
        styleKey = f.includes("mugetsu") ? "ui_sign" : "ki";
      }
    }
    if (!styleKey) {
      styleKey = resolveUltraAuraDefName(f, r).replace(/\.json$/i, "");
    }
    if (!styles[styleKey]) {
      styleKey = bundle.default || "ki";
    }

    // Mescla cadeia de herança `extends`
    const chain = [];
    const seen = new Set();
    let cur = styleKey;
    while (cur && styles[cur] && !seen.has(cur)) {
      seen.add(cur);
      chain.unshift(styles[cur]);
      cur = styles[cur].extends || "";
    }
    const merged = { colors: {}, shape: {}, ground: {}, particles: [], ornaments: [] };
    chain.forEach((node) => {
      if (node.colors) Object.assign(merged.colors, node.colors);
      if (node.shape) Object.assign(merged.shape, node.shape);
      if (node.ground) Object.assign(merged.ground, node.ground);
      if (Array.isArray(node.particles) && node.particles.length) merged.particles = node.particles;
      if (Array.isArray(node.ornaments) && node.ornaments.length) merged.ornaments = node.ornaments;
      if (node.shell) merged.shell = Object.assign(merged.shell || {}, node.shell);
      if (node.lightning) merged.lightning = Object.assign(merged.lightning || {}, node.lightning);
    });
    merged.resolvedKey = styleKey;
    return merged;
  }

  function addRisingAuraMotes(auraRoot, texList, colorObj, count, baseSpeed) {
    if (!texList || texList.length === 0) return;
    const motes = [];
    for (let i = 0; i < count; i++) {
      const tex = texList[i % texList.length];
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: colorObj.clone(),
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const angle = (i / Math.max(1, count)) * Math.PI * 2.0;
      const rad = 5.5 + (i % 5) * 1.45;
      const s = 1.6 + (i % 4) * 0.55;
      sprite.scale.set(s, s * 1.35, s);
      sprite.position.set(Math.cos(angle) * rad, (i / count) * 34.0, Math.sin(angle) * rad);
      auraRoot.add(sprite);
      motes.push({
        sprite: sprite,
        mat: mat,
        angle: angle,
        radius: rad,
        phase: (i / count) * 36.0,
        speed: (baseSpeed || 18.0) * (0.8 + (i % 3) * 0.25),
      });
    }
    auraRoot.userData.animatedMotes = (auraRoot.userData.animatedMotes || []).concat(motes);
  }

  /**
   * Constrói o sistema de Aura Real para qualquer um dos 3 estilos em escala 1:1 (personagem = 32 unidades):
   * - "dragonminez": Envólucro paramétrico `aura_god.fsh` / `aura_sparking.fsh` + `NoiseTex` + `ki_aura.geo.json` (`aura.fsh`)
   * - "dmzultra": `ultra_aura_bundle.json` (com herança `extends`), flame sheets, `vfx_ground.fsh` e motes
   * - "dmzsparking": `silhouette_palettes.json` + shader `silhouette_compose.fsh` + `aura_base`/`aura_outer`/`aura_ring`
   */
  async function buildRealAuraSystem(styleOrOpts, auraColorHex, lightningActive, lightningColorHex) {
    if (!window.THREE) return null;

    let cleanStyle = "dragonminez";
    let mainColorHex = auraColorHex || "#FFD700";
    let secColorHex = "";
    let hasLightning = Boolean(lightningActive);
    let boltColorHex = lightningColorHex || "#00FFFF";
    let auraSizeScale = 1.0;
    let formId = "";
    let formGroup = "";
    let raceSlug = "saiyan";
    let dmzSubType = "";

    if (typeof styleOrOpts === "object" && styleOrOpts !== null) {
      cleanStyle = String(styleOrOpts.style || styleOrOpts.auraStyle || "dragonminez").toLowerCase();
      mainColorHex = styleOrOpts.auraColor || styleOrOpts.color || mainColorHex;
      secColorHex = styleOrOpts.secondaryAuraColor || "";
      hasLightning = Boolean(styleOrOpts.hasLightnings !== undefined ? styleOrOpts.hasLightnings : styleOrOpts.lightningActive);
      boltColorHex = styleOrOpts.lightningColor || boltColorHex;
      auraSizeScale = Math.max(0.4, Math.min(3.0, Number(styleOrOpts.size || styleOrOpts.auraSize || 1.0)));
      formId = String(styleOrOpts.formId || "");
      formGroup = String(styleOrOpts.formGroup || "");
      raceSlug = String(styleOrOpts.race || "saiyan");
      dmzSubType = String(styleOrOpts.auraType || styleOrOpts.aura3DType || "").toLowerCase();
    } else {
      cleanStyle = String(styleOrOpts || "dragonminez").toLowerCase();
    }

    const colorObj = new THREE.Color(mainColorHex || "#FFD700");
    const secColorObj = secColorHex ? new THREE.Color(secColorHex) : colorObj.clone().lerp(new THREE.Color("#FFFFFF"), 0.25);
    const lightColorObj = new THREE.Color(boltColorHex || "#00FFFF");

    const auraRoot = new THREE.Group();
    auraRoot.name = "RealAura_" + cleanStyle;
    auraRoot.userData.style = cleanStyle;
    auraRoot.userData.baseScale = auraSizeScale;
    auraRoot.userData.animatedMaterials = [];
    auraRoot.userData.animatedMeshes = [];
    auraRoot.userData.frameTextures = [];
    auraRoot.userData.animatedMotes = [];

    if (cleanStyle === "dmzsparking") {
      // Estilo 3: DMZ Sparking! ZERO — silhouette_palettes.json + 3-depth Silhouette Compose + Needles + Rings
      const palBundle = await fetchJsonCached("auras/dmzsparking/silhouette_palettes.json").catch(() => null);
      const allPals = (palBundle && palBundle.palettes) || {};
      const cleanGrp = formGroup.split("/").slice(-1)[0].toLowerCase();
      const lowForm = formId.toLowerCase();
      let pal = null;
      if (allPals[`${cleanGrp}.${lowForm}`]) pal = allPals[`${cleanGrp}.${lowForm}`];
      else if (lowForm.includes("mui") || lowForm.includes("mastered")) pal = allPals["ultrainstinct.mastered"];
      else if (lowForm.includes("ui") || lowForm.includes("sign") || lowForm.includes("instinct")) pal = allPals["ultrainstinct.sign"];

      if (!pal) {
        const deepHex = "#" + colorObj.clone().multiplyScalar(0.82).getHexString();
        const veilHex = "#" + colorObj.clone().lerp(secColorObj, 0.35).getHexString();
        const tongueHex = "#" + colorObj.clone().lerp(new THREE.Color("#FFFFFF"), 0.42).getHexString();
        const sheenHex = "#" + secColorObj.clone().lerp(new THREE.Color("#FFFFFF"), 0.55).getHexString();
        const hairHex = "#" + colorObj.clone().lerp(secColorObj, 0.65).getHexString();
        pal = {
          deep: deepHex,
          veil: veilHex,
          tongue: tongueHex,
          thread: "#F0F6FF",
          sheen: sheenHex,
          hair: hairHex,
          intensity: 0.96,
          speed: 0.68,
          turbulence: 0.55,
          reach: 0.34,
        };
      }

      const outerSparkMat = createDragonMineZAuraShaderMaterial("sparking", colorObj, {
        secondaryColor: new THREE.Color(pal.deep || colorObj),
        layer: 1.0,
        rimAlpha: 0.56,
        hollow: 0.35,
        speed: Math.max(0.85, (pal.speed || 0.65) * 1.6),
      });
      const silhouetteMat = createSparkingSilhouetteMaterial(pal);
      auraRoot.userData.animatedMaterials.push(outerSparkMat, silhouetteMat);

      const outerDrop = new THREE.Mesh(buildAuraDropletGeometry("sparking", 1.12, 1.04), outerSparkMat);
      const midDrop = new THREE.Mesh(buildAuraDropletGeometry("god", 0.98, 0.98), silhouetteMat);
      auraRoot.add(outerDrop, midDrop);
      auraRoot.userData.animatedMeshes.push(
        { mesh: outerDrop, rotSpeed: 0.55, pulseSpeed: 4.0, baseScale: 1.0 },
        { mesh: midDrop, rotSpeed: -0.45, pulseSpeed: 3.4, baseScale: 1.0 }
      );

      const sparkEffectTex = loadTextureCached("auras/dmzsparking/sparking_effects.png", true);
      const ringTex = loadTextureCached("auras/dmzsparking/orange_ring.png", true) || loadTextureCached("auras/dmzsparking/aura_ring.png", true);
      try {
        const [baseGeoJson, ringGeoJson] = await Promise.all([
          fetchJsonCached("auras/dmzsparking/aura_base.geo.json"),
          fetchJsonCached("auras/dmzsparking/aura_ring.geo.json"),
        ]);
        const innerSpikeMat = createAuraFlameShaderMaterial(
          sparkEffectTex || loadTextureCached("auras/dmzsparking/god_aura.png", true),
          new THREE.Color(pal.tongue || mainColorHex),
          new THREE.Color(pal.thread || "#FFFFFF"),
          { opacity: 0.24, frameOffset: 1, rimPower: 1.65, centerFloor: 0.02 }
        );
        const plumeRingMat = createAuraFlameShaderMaterial(
          sparkEffectTex || loadTextureCached("auras/dmzultra/flame_tongue.png", true),
          new THREE.Color(pal.tongue || mainColorHex),
          new THREE.Color(pal.deep || mainColorHex),
          { opacity: 0.24, frameOffset: 0, rimPower: 1.4, centerFloor: 0.0 }
        );
        auraRoot.userData.animatedMaterials.push(innerSpikeMat, plumeRingMat);
        const baseGrp = buildBedrockGeoGroup(baseGeoJson, innerSpikeMat, { noShadow: true });
        if (baseGrp) {
          auraRoot.add(baseGrp);
          auraRoot.userData.animatedMeshes.push({ mesh: baseGrp, rotSpeed: 0.9, pulseSpeed: 4.5, baseScale: 0.96 });
        }
        const ringGrp = buildBedrockGeoGroup(ringGeoJson, plumeRingMat, { noShadow: true });
        if (ringGrp) {
          ringGrp.position.y = 0.25;
          auraRoot.add(ringGrp);
          auraRoot.userData.animatedMeshes.push({ mesh: ringGrp, rotSpeed: -1.4, pulseSpeed: 4.2, baseScale: 0.94 });
        }
      } catch (_) {}

      // Anel de choque plano no chão para Sparking (orange_ring.png plano em Y=0.2, sem moedas inclinadas)
      if (ringTex) {
        const flatRingMat = new THREE.MeshBasicMaterial({
          map: ringTex,
          color: new THREE.Color(pal.tongue || mainColorHex),
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        auraRoot.userData.animatedMaterials.push(flatRingMat);
        const flatRingMesh = new THREE.Mesh(new THREE.PlaneGeometry(34.0, 34.0), flatRingMat);
        flatRingMesh.rotation.x = -Math.PI / 2;
        flatRingMesh.position.y = 0.22;
        auraRoot.add(flatRingMesh);
        auraRoot.userData.animatedMeshes.push({ mesh: flatRingMesh, rotSpeedZ: 1.6, pulseSpeed: 4.5, baseScale: 1.0 });
      }

      const sparkMoteTex = loadTextureCached("auras/dmzultra/ember_spark.png", true) || loadTextureCached("auras/dragonminez/spark1.png", true);
      if (sparkMoteTex) addRisingAuraMotes(auraRoot, [sparkMoteTex], new THREE.Color(pal.thread || "#FFFFFF"), 14, 24.0);
    } else if (cleanStyle === "dmzultra") {
      // Estilo 2: DMZ Ultra — ultra_aura_bundle.json + Volumetric Droplet Shell + vfx_ground + Flame Motes
      const ultraBundle = await fetchJsonCached("auras/dmzultra/ultra_aura_bundle.json").catch(() => null);
      const ultraDef = resolveUltraStyleFromBundle(ultraBundle, raceSlug, formGroup, formId);

      const speedFactor = ultraDef && ultraDef.shape && ultraDef.shape.speed ? Number(ultraDef.shape.speed) : 1.15;
      const widthScale = ultraDef && ultraDef.shape && ultraDef.shape.width ? Number(ultraDef.shape.width) : 1.0;
      const heightScale = ultraDef && ultraDef.shape && ultraDef.shape.height ? Number(ultraDef.shape.height) : 1.0;
      const hollowVal = ultraDef && ultraDef.shape && typeof ultraDef.shape.hollow === "number" ? ultraDef.shape.hollow : 0.45;

      const skinColorObj = resolveUltraColorExpr(ultraDef && ultraDef.colors ? ultraDef.colors.skin : "$form", colorObj, lightColorObj);
      const coreColorObj = resolveUltraColorExpr(ultraDef && ultraDef.colors ? ultraDef.colors.core : "light($form,0.8)", colorObj, lightColorObj);
      const innerColorObj = resolveUltraColorExpr(ultraDef && ultraDef.colors ? ultraDef.colors.inner : "light($form,0.4)", colorObj, lightColorObj);
      const edgeColorObj = resolveUltraColorExpr(ultraDef && ultraDef.colors ? ultraDef.colors.edge : "$extra", colorObj, secColorObj);

      // Envelope volumétrico em gota estilo DMZ Ultra
      const ultraOuterMat = createDragonMineZAuraShaderMaterial("god", skinColorObj, {
        secondaryColor: edgeColorObj,
        layer: 1.0,
        rimAlpha: 0.56,
        hollow: Math.min(0.65, Math.max(0.25, hollowVal * 0.65)),
        speed: speedFactor,
      });
      const ultraInnerMat = createDragonMineZAuraShaderMaterial("god", innerColorObj, {
        secondaryColor: coreColorObj,
        layer: 0.15,
        rimAlpha: 0.34,
        hollow: 0.0,
        speed: speedFactor * 1.25,
      });
      auraRoot.userData.animatedMaterials.push(ultraOuterMat, ultraInnerMat);

      const outerDrop = new THREE.Mesh(buildAuraDropletGeometry("god", 1.05 * widthScale, 1.02 * heightScale), ultraOuterMat);
      const innerDrop = new THREE.Mesh(buildAuraDropletGeometry("god", 0.86 * widthScale, 0.94 * heightScale), ultraInnerMat);
      auraRoot.add(outerDrop, innerDrop);
      auraRoot.userData.animatedMeshes.push(
        { mesh: outerDrop, rotSpeed: 0.5 * speedFactor, pulseSpeed: 3.8, baseScale: 1.0 },
        { mesh: innerDrop, rotSpeed: -0.65 * speedFactor, pulseSpeed: 4.5, baseScale: 1.0 }
      );

      // Camadas flame_sheet + flame_tongue em ki_aura.geo.json
      const flameSheetTex = loadTextureCached("auras/dmzultra/flame_sheet.png", true);
      const flameTongueTex = loadTextureCached("auras/dmzultra/flame_tongue.png", true);
      const flameParticleFrames = [
        loadTextureCached("auras/dmzultra/flame_0.png", true),
        loadTextureCached("auras/dmzultra/flame_1.png", true),
        loadTextureCached("auras/dmzultra/flame_2.png", true),
        loadTextureCached("auras/dmzultra/flame_3.png", true),
        loadTextureCached("auras/dmzultra/flame_4.png", true),
        loadTextureCached("auras/dmzultra/flame_5.png", true),
      ].filter(Boolean);

      const sheetMat = createAuraFlameShaderMaterial(
        flameSheetTex || flameParticleFrames[0],
        skinColorObj,
        coreColorObj,
        { opacity: 0.28, frameOffset: 0, rimPower: 1.55, centerFloor: 0.0 }
      );
      auraRoot.userData.animatedMaterials.push(sheetMat);

      try {
        const kiAuraJson = await fetchJsonCached("auras/dragonminez/ki_aura.geo.json");
        const innerShell = buildBedrockGeoGroup(kiAuraJson, sheetMat, { noShadow: true });
        if (innerShell) {
          innerShell.scale.set(0.92 * widthScale, 0.98 * heightScale, 0.92 * widthScale);
          auraRoot.add(innerShell);
          auraRoot.userData.animatedMeshes.push({ mesh: innerShell, rotSpeed: 0.75 * speedFactor, pulseSpeed: 4.6, baseScale: 0.92 * widthScale });
        }
      } catch (_) {}

      const emberTex = loadTextureCached("auras/dmzultra/ember_spark.png", true) || flameTongueTex;
      if (emberTex || flameParticleFrames.length) {
        addRisingAuraMotes(auraRoot, emberTex ? [emberTex, ...flameParticleFrames.slice(0, 2)] : flameParticleFrames, coreColorObj, 14, 19.0 * speedFactor);
      }

      const groundColor = ultraDef && ultraDef.ground && ultraDef.ground.color
        ? resolveUltraColorExpr(ultraDef.ground.color, colorObj, edgeColorObj)
        : skinColorObj;
      const groundMat = createUltraGroundShaderMaterial(groundColor, coreColorObj, {
        glow: ultraDef && ultraDef.ground && typeof ultraDef.ground.glow === "number" ? ultraDef.ground.glow : 0.92,
        ringRadius: 0.45,
        ringStrength: 0.88,
        pulse: 1.0,
        crack: ultraDef && ultraDef.ground && typeof ultraDef.ground.cracks === "number" ? Math.min(1.4, ultraDef.ground.cracks) : 0.65,
        swirl: ultraDef && ultraDef.ground && typeof ultraDef.ground.swirl === "number" ? ultraDef.ground.swirl : 0.85,
        cover: 0.78,
      });
      auraRoot.userData.animatedMaterials.push(groundMat);
      const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(40.0, 40.0), groundMat);
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.position.y = 0.18;
      auraRoot.add(groundMesh);
    } else {
      // Estilo 1 (Padrão): DragonMineZ — Dual Parametric Flame Envelope (`aura_god.fsh` / `aura_sparking.fsh`) + Stepped `aura.fsh` + `kakarot_cross.png`
      const isSparkingVariant =
        dmzSubType.includes("sparking") ||
        formId.toLowerCase().includes("ssj2") ||
        formId.toLowerCase().includes("beast") ||
        formId.toLowerCase().includes("ego");
      const modeName = isSparkingVariant ? "sparking" : "god";

      const dmzOuterMat = createDragonMineZAuraShaderMaterial(modeName, colorObj, {
        secondaryColor: secColorObj,
        layer: 1.0,
        rimAlpha: 0.62,
        hollow: dmzSubType.includes("smooth") ? 0.55 : 0.25,
        speed: 1.05,
      });
      const dmzInnerMat = createDragonMineZAuraShaderMaterial(modeName, colorObj.clone().lerp(new THREE.Color("#FFFFFF"), 0.12), {
        secondaryColor: colorObj,
        layer: 0.20,
        rimAlpha: 0.34,
        hollow: 0.0,
        speed: 1.28,
      });
      auraRoot.userData.animatedMaterials.push(dmzOuterMat, dmzInnerMat);

      const outerDrop = new THREE.Mesh(buildAuraDropletGeometry(modeName, 1.04, 1.0), dmzOuterMat);
      const innerDrop = new THREE.Mesh(buildAuraDropletGeometry("god", 0.86, 0.92), dmzInnerMat);
      auraRoot.add(outerDrop, innerDrop);
      auraRoot.userData.animatedMeshes.push(
        { mesh: outerDrop, rotSpeed: 0.48, pulseSpeed: 3.8, baseScale: 1.0 },
        { mesh: innerDrop, rotSpeed: -0.62, pulseSpeed: 4.5, baseScale: 1.0 }
      );

      // Camada sutil interna `ki_aura.geo.json` usando `aura.fsh` stepped ramp (DBZ Kakarot streaks sem bordas quadradas)
      const godAuraTex = loadTextureCached("auras/dragonminez/god_aura.png", true);
      const kakarotAuraTex = loadTextureCached("auras/dragonminez/kakarot_aura.png", true);
      const kakarotCrossTex = loadTextureCached("auras/dragonminez/kakarot_cross.png", true);
      const sparkMoteTex = loadTextureCached("auras/dragonminez/spark1.png", true);

      const steppedTex = dmzSubType.includes("god") && godAuraTex ? godAuraTex : (kakarotAuraTex || godAuraTex);
      if (steppedTex) {
        const steppedMat = createSteppedKakarotAuraMaterial(steppedTex, colorObj, { opacity: 0.30, frameOffset: 0 });
        auraRoot.userData.animatedMaterials.push(steppedMat);
        try {
          const kiAuraJson = await fetchJsonCached("auras/dragonminez/ki_aura.geo.json");
          const coreCrossGrp = buildBedrockGeoGroup(kiAuraJson, steppedMat, { noShadow: true });
          if (coreCrossGrp) {
            coreCrossGrp.scale.set(0.88, 0.92, 0.88);
            auraRoot.add(coreCrossGrp);
            auraRoot.userData.animatedMeshes.push({ mesh: coreCrossGrp, rotSpeed: 0.72, pulseSpeed: 4.0, baseScale: 0.88 });
          }
        } catch (_) {}
      }

      if (sparkMoteTex) {
        addRisingAuraMotes(auraRoot, [sparkMoteTex], colorObj.clone().lerp(new THREE.Color("#FFFFFF"), 0.4), 10, 17.5);
      }

      if (kakarotCrossTex) {
        const groundMat = new THREE.MeshBasicMaterial({
          map: kakarotCrossTex,
          color: colorObj,
          transparent: true,
          opacity: 0.44,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        auraRoot.userData.animatedMaterials.push(groundMat);
        const groundRing = new THREE.Mesh(new THREE.RingGeometry(4.5, 17.5, 24), groundMat);
        groundRing.rotation.x = -Math.PI / 2;
        groundRing.position.y = 0.28;
        auraRoot.add(groundRing);
        auraRoot.userData.animatedMeshes.push({ mesh: groundRing, rotSpeedZ: 1.35, pulseSpeed: 4.0, baseScale: 1.0 });
      }
    }

    // Camada de Raios / Faíscas (spark.geo.json + rayo_0..2.png / lightning_arc.png)
    if (hasLightning) {
      const rayoFrames = [
        loadTextureCached("auras/dragonminez/rayo_0.png", true),
        loadTextureCached("auras/dragonminez/rayo_1.png", true),
        loadTextureCached("auras/dragonminez/rayo_2.png", true),
        loadTextureCached("auras/dmzultra/lightning_arc.png", true),
      ].filter(Boolean);
      const sparkMat = new THREE.MeshBasicMaterial({
        map: rayoFrames[0] || null,
        color: lightColorObj,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      sparkMat.userData.rayoFrames = rayoFrames;
      auraRoot.userData.animatedMaterials.push(sparkMat);
      try {
        const sparkJson = await fetchJsonCached("auras/dragonminez/spark.geo.json");
        const sparkGrp = buildBedrockGeoGroup(sparkJson, sparkMat, { noShadow: true });
        if (sparkGrp) {
          auraRoot.add(sparkGrp);
          auraRoot.userData.sparkGroup = sparkGrp;
        }
      } catch (_) {}
    }

    auraRoot.scale.set(auraSizeScale, auraSizeScale, auraSizeScale);
    return auraRoot;
  }

  /**
   * Aplica animações modulares (`sway`, `bob`, `spin`, `flicker`) de `form_parts_rules.json` em ossos do personagem.
   */
  function tickCharacterMotions(bodyGroup, elapsedSeconds) {
    if (!bodyGroup || !bodyGroup.userData || !Array.isArray(bodyGroup.userData.motionBindings)) return;
    const t = typeof elapsedSeconds === "number" ? elapsedSeconds : performance.now() * 0.001;
    const tick = t * 20.0;
    const bindings = bodyGroup.userData.motionBindings;
    for (let i = 0; i < bindings.length; i++) {
      const entry = bindings[i];
      const bone = entry.bone;
      if (!bone) continue;
      const cmds = entry.cmds || [];
      for (let j = 0; j < cmds.length; j++) {
        const cmd = cmds[j];
        if (!Array.isArray(cmd) || cmd.length === 0) continue;
        const kind = String(cmd[0] || "");
        if (kind === "sway" && cmd.length >= 6) {
          const axis = String(cmd[1] || "x");
          const speed = Number(cmd[3]) || 0.05;
          const amp = Number(cmd[4]) || 0.05;
          const base = Number(cmd[5]) || 0.0;
          const phase = Number(cmd[6]) || 0.0;
          const val = base + Math.sin(tick * speed + phase) * amp;
          if (axis === "x") bone.rotation.x = val;
          else if (axis === "y") bone.rotation.y = val;
          else if (axis === "z") bone.rotation.z = val;
        } else if (kind === "spin" && cmd.length >= 3) {
          const axis = String(cmd[1] || "z");
          const rate = Number(cmd[2]) || 0.02;
          bone.rotation[axis] = (tick * rate) % (Math.PI * 2.0);
        } else if (kind === "bob" && cmd.length >= 3) {
          const amp = Number(cmd[1]) || 0.3;
          const speed = Number(cmd[2]) || 0.06;
          bone.position.y = (entry.baseY || 0) + Math.sin(tick * speed) * amp;
        }
      }
    }
  }

  /**
   * Atualiza a animação de frame (20 TPS / 60 FPS) da aura real ativa.
   */
  function tickRealAura(auraRoot, elapsedSeconds) {
    if (!auraRoot) return;
    const t = typeof elapsedSeconds === "number" ? elapsedSeconds : performance.now() * 0.001;
    const tick20 = Math.floor(t * 20.0);

    const mats = auraRoot.userData.animatedMaterials || [];
    mats.forEach((m) => {
      if (m.uniforms) {
        if (m.uniforms.uTime) m.uniforms.uTime.value = t;
        if (m.uniforms.uSpeed && !m.uniforms.uDeep && !m.uniforms.uNoiseTex) {
          // `uSpeed` contínuo para `createSteppedKakarotAuraMaterial` (0..4)
          m.uniforms.uSpeed.value = (t * 8.0) % 4.0;
        }
        if (m.uniforms.uFrameIndex) {
          const fOff = (m.userData && m.userData.frameOffset) || 0;
          m.uniforms.uFrameIndex.value = (tick20 + fOff) % 4;
        }
      } else {
        if (Array.isArray(m.userData.rayoFrames) && m.userData.rayoFrames.length > 1) {
          m.map = m.userData.rayoFrames[tick20 % m.userData.rayoFrames.length];
        } else if (
          Array.isArray(m.userData.auraFrames) &&
          m.userData.auraFrames.length > 1 &&
          (!m.map || !m.map.userData || !m.map.userData.isFourFrameSheet)
        ) {
          m.map = m.userData.auraFrames[tick20 % m.userData.auraFrames.length];
        }
        if (m.map && m.map.userData && m.map.userData.isFourFrameSheet) {
          const fOff = m.userData.frameOffset || 0;
          m.map.offset.x = ((tick20 + fOff) % 4) * 0.25;
          m.map.offset.y = 0.0;
        }
      }
    });

    const meshes = auraRoot.userData.animatedMeshes || [];
    meshes.forEach((item, idx) => {
      const obj = item.mesh;
      if (!obj) return;
      if (item.rotSpeed) obj.rotation.y += item.rotSpeed * 0.016;
      if (item.rotSpeedZ) obj.rotation.z += item.rotSpeedZ * 0.016;
      if (item.pulseSpeed) {
        const bScale = item.baseScale || 1.0;
        const s = bScale * (1.0 + Math.sin(t * item.pulseSpeed + idx) * 0.035);
        const sy = bScale * (1.0 + Math.cos(t * item.pulseSpeed) * 0.025);
        obj.scale.set(s, sy, s);
      }
    });

    const motes = auraRoot.userData.animatedMotes || [];
    motes.forEach((mt) => {
      const y = (mt.phase + t * mt.speed) % 36.0;
      const life = y / 36.0;
      const spiral = mt.angle + t * 0.7;
      const r = mt.radius * (1.0 - life * 0.25);
      mt.sprite.position.set(Math.cos(spiral) * r, y - 0.5, Math.sin(spiral) * r);
      mt.mat.opacity = Math.sin(life * Math.PI) * 0.72;
    });

    if (auraRoot.userData.sparkGroup) {
      const spk = auraRoot.userData.sparkGroup;
      if (Math.random() < 0.35) {
        spk.rotation.y = Math.random() * Math.PI * 2;
        spk.position.y = (Math.random() - 0.5) * 3.0;
        spk.visible = Math.random() > 0.12;
      }
    }
  }

  /**
   * Lista as skins .png reais disponíveis para uma raça no manifesto embutido.
   */
  async function getSkinsForRace(raceSlug) {
    const manifest = await loadBundledManifest();
    const r = String(raceSlug || "saiyan").toLowerCase();
    const targetFolder = r === "saiyan" || r === "human" ? "humansaiyan" : r;
    const allSkins = Array.isArray(manifest.skins) ? manifest.skins : [];
    const filtered = allSkins.filter((s) => {
      const sRace = String(s.race || "").toLowerCase();
      const sFile = String(s.file || "").toLowerCase();
      return (
        (sRace === targetFolder || sFile.includes("/" + targetFolder + "/")) &&
        !sFile.includes("_shadow") &&
        !sFile.includes("_glow") &&
        !sFile.includes("_emissive") &&
        (sFile.includes("_layer1.png") || !sFile.includes("_layer"))
      );
    });
    if (filtered.length === 0 && RACE_MODEL_MAP[r] && RACE_MODEL_MAP[r].skin) {
      return [{ id: r + "_default", race: r, file: RACE_MODEL_MAP[r].skin }];
    }
    return filtered;
  }

  function resolveFormPartsDef(formPartsRules, raceSlug, formGroup, formId, opts) {
    if (!formPartsRules || !formPartsRules.forms) return null;
    const fpForms = formPartsRules.forms;
    const fpTables = formPartsRules.tables || {};
    const extra = opts || {};
    const cleanGroup = formGroup.includes("/") ? formGroup.split("/").slice(-1)[0] : formGroup;
    const bodySlug = String(extra.bodyPath || "").split("/").pop().replace(/\.geo\.json$/i, "").toLowerCase();
    const rawBt = extra.bodyType !== undefined && extra.bodyType !== null ? String(extra.bodyType).trim() : "";
    const numBt = /^\d+$/.test(rawBt) ? rawBt : "";
    const isSlim = String(extra.modelType || "").toLowerCase() === "slim";

    const tryKeys = (prefix) => {
      if (!prefix) return null;
      const list = [];
      if (bodySlug) list.push(prefix + "#model:" + bodySlug);
      if (numBt && isSlim) list.push(prefix + "#bt" + numBt + "#slim");
      if (isSlim) list.push(prefix + "#slim");
      if (numBt) list.push(prefix + "#bt" + numBt);
      list.push(prefix);
      for (let i = 0; i < list.length; i++) {
        if (fpForms[list[i]]) return fpForms[list[i]];
      }
      return null;
    };

    const def =
      tryKeys(raceSlug + "/" + cleanGroup + "/" + formId) ||
      tryKeys(raceSlug + "/" + formGroup + "/" + formId) ||
      tryKeys(raceSlug + "/base/base");
    if (!def) return null;

    const tableMeta = (def._set && fpTables[def._set]) || {};
    const motions = Object.assign({}, tableMeta.motions || {}, def.motions || {});
    return Object.assign({}, def, {
      model: def.model || tableMeta.model || "hairs/form_parts.geo.json",
      texture: def.texture || tableMeta.texture || "overlays/dmzultra/form_parts.png",
      motions: motions,
    });
  }

  /**
   * Carrega o personagem 3D completo (modelo .geo.json real da raça + textura .png mapeada via UV
   * + raceparts/form_parts modulares + cabelo .geo.json real ancorado ao osso `head`).
   */
  async function loadRaceBodyAndHair(options) {
    const opts = options || {};
    const raceSlug = String(opts.race || "saiyan").toLowerCase();
    const hairType = String(opts.hairType || "base").toLowerCase();
    const formId = String(opts.formId || "").toLowerCase();
    const formGroup = String(opts.formGroup || "").toLowerCase();
    const raceCfg = RACE_MODEL_MAP[raceSlug] || RACE_MODEL_MAP.saiyan;
    const hairColor = opts.hairColor || raceCfg.defaultHairColor || "#0E1016";
    const modelType = String(opts.modelType || (opts.bodyType && !/^\d+$/.test(String(opts.bodyType)) ? opts.bodyType : "player") || "player").toLowerCase();
    const effectiveCustomModel = String(opts.customModel !== undefined && opts.customModel !== null && opts.customModel !== "" ? opts.customModel : (raceCfg.customModel || "")).trim();
    const bodyType = opts.bodyType !== undefined && opts.bodyType !== null && opts.bodyType !== ""
      ? String(opts.bodyType)
      : String(raceCfg.defaultBodyType ?? "0");

    const [manifest, formPartsRules] = await Promise.all([
      loadBundledManifest(),
      fetchJsonCached("form_parts_rules.json").catch(() => null),
    ]);
    const manifestBodySet = new Set(
      ((manifest && manifest.bodies) || []).map((b) => String(b.id || "").toLowerCase())
    );
    const skinSet = new Set(
      ((manifest && manifest.skins) || []).map((s) => s.file)
    );

    const bodyPath = resolveBodyModelPath(raceSlug, formId, opts.modelGeo, {
      customModel: effectiveCustomModel,
      formGroup: formGroup,
      bodyType: bodyType,
      modelType: modelType,
      manifestBodySet: manifestBodySet,
    });
    const entityOverride = resolveEntitySkinOverride(bodyPath, raceSlug, formId, {
      bodyType: bodyType,
      customModel: effectiveCustomModel,
      formGroup: formGroup,
      skinSet: skinSet,
    });

    const fpDef = resolveFormPartsDef(formPartsRules, raceSlug, formGroup, formId, {
      bodyPath: bodyPath,
      bodyType: bodyType,
      modelType: modelType,
    });
    const fpHairMode = String((fpDef && fpDef.hair) || "").toLowerCase();
    const fpHasHairPart = Boolean(
      fpDef &&
      Array.isArray(fpDef.parts) &&
      fpDef.parts.some((p) => {
        const lp = String(p || "").toLowerCase();
        return (
          lp.startsWith("hair_") ||
          lp.includes("_hair") ||
          lp.includes("mane_long") ||
          lp.startsWith("sekf_sunmane") ||
          lp.startsWith("sekf_beastmane")
        );
      })
    );

    const defaultHairId = raceCfg.defaultHairType ? String(raceCfg.defaultHairType).toLowerCase() : "0";
    const resolvedDefaultHairSlug =
      HAIR_SLUG_MAP[defaultHairId] ||
      (defaultHairId !== "0" ? "preset_" + defaultHairId.padStart(2, "0") : "");
    const effectiveHairType =
      (hairType === "base" || hairType === "") && defaultHairId !== "0"
        ? defaultHairId
        : hairType;
    const isUsingDefaultRaceHair =
      hairType === "base" ||
      hairType === "" ||
      hairType === defaultHairId ||
      hairType === resolvedDefaultHairSlug;
    const baseMeansNoHair =
      defaultHairId === "0" && (hairType === "base" || hairType === "");

    const suppressPresetHair =
      baseMeansNoHair ||
      fpHairMode === "helmet" ||
      fpHairMode === "bald" ||
      (fpHasHairPart && isUsingDefaultRaceHair);

    const hasExplicitHairChoice =
      !suppressPresetHair &&
      effectiveHairType !== "none" &&
      effectiveHairType !== "bald" &&
      effectiveHairType !== "0" &&
      effectiveHairType !== "empty" &&
      effectiveHairType !== "" &&
      !formId.includes("oozaru") &&
      !(entityOverride && entityOverride.suppressHair) &&
      (raceCfg.hasHair ||
        effectiveHairType.startsWith("preset_") ||
        effectiveHairType.includes("ssj") ||
        (/^\d+$/.test(effectiveHairType) && Number(effectiveHairType) > 0));

    let bodyGeoJson = null;
    try {
      bodyGeoJson = await fetchJsonCached(bodyPath);
    } catch (_) {
      if (raceCfg.fallbackBody) {
        try {
          bodyGeoJson = await fetchJsonCached(raceCfg.fallbackBody);
        } catch (__) {
          bodyGeoJson = null;
        }
      }
      if (!bodyGeoJson) {
        try {
          bodyGeoJson = await fetchJsonCached("bodies/human.geo.json");
        } catch (___) {
          bodyGeoJson = null;
        }
      }
    }

    const wantsHairScalp =
      (hasExplicitHairChoice && fpHairMode !== "fringe") ||
      (fpHasHairPart && fpHairMode !== "helmet" && fpHairMode !== "bald");

    const compositeTex = await buildCompositeRaceTexture(raceSlug, {
      formId: formId,
      formGroup: formGroup,
      customModel: effectiveCustomModel,
      bodyType: bodyType,
      skinSet: skinSet,
      modelPath: bodyPath,
      entityOverride: entityOverride,
      withHairScalp: wantsHairScalp,
      skinVariant: opts.skinVariant || "",
      bodyColor1: opts.bodyColor1 || opts.skinColor || "",
      bodyColor2: opts.bodyColor2 || "",
      bodyColor3: opts.bodyColor3 || "",
      eye1Color: opts.eye1Color || "",
      eye2Color: opts.eye2Color || "",
      hairColor: hairColor,
    });

    const bodyMat = new THREE.MeshStandardMaterial({
      map: compositeTex,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.03,
      alphaTest: 0.08,
      transparent: false,
    });
    if (compositeTex && compositeTex.userData && compositeTex.userData.emissiveTexture) {
      bodyMat.emissiveMap = compositeTex.userData.emissiveTexture;
      bodyMat.emissive = new THREE.Color(0xffffff);
      bodyMat.emissiveIntensity = 1.05;
    }

    const showTail =
      opts.hasTail === false
        ? false
        : Boolean(
            raceCfg.tail ||
            (entityOverride && entityOverride.tail) ||
            formId.includes("ssj4") ||
            formId.includes("oozaru") ||
            opts.hasTail === true
          );
    const hideAngelRing = raceSlug === "angel" && formGroup.includes("severedforms");
    const bodyGroup = bodyGeoJson
      ? buildBedrockGeoGroup(bodyGeoJson, bodyMat, {
          hideTail: !showTail,
          hideAngelRing: hideAngelRing,
        })
      : null;

    if (bodyGroup) {
      // No Bedrock .geo.json a frente do modelo aponta para -Z; rotacionamos 180° em Y para encarar a câmera em +Z
      bodyGroup.rotation.y = Math.PI;
      bodyGroup.userData.bodyPath = bodyPath;
      bodyGroup.userData.raceSlug = raceSlug;
      bodyGroup.userData.modelType = modelType;
      bodyGroup.userData.skinTexture = compositeTex;
      bodyGroup.userData.motionBindings = [];
      applyBodyProportionOverride(bodyGroup, modelType, bodyPath);

      // 1. RaceParts estruturais nativas do DragonMineZ (antenas do Namekian, orelhas Majin)
      const racePartsList = Array.isArray(raceCfg.raceParts) ? raceCfg.raceParts : [];
      if (
        racePartsList.length > 0 &&
        !formId.includes("oozaru") &&
        !(entityOverride && entityOverride.skipFaceOverlays)
      ) {
        try {
          const [rpGeo, rpImg] = await Promise.all([
            fetchJsonCached("bodies/raceparts.geo.json"),
            loadImageCached("skins/raceparts.png"),
          ]);
          const rpKeepSet = new Set(["root", "waist", "head", "body", ...racePartsList.map((p) => String(p).toLowerCase())]);
          const defBody1 = (entityOverride && entityOverride.defaultColors && entityOverride.defaultColors.body1) ||
            (raceCfg.defaultColors && raceCfg.defaultColors.body1) || "#F2C6A0";
          const rpHex = colorUtilsSkinBaseTone(opts.bodyColor1 || opts.skinColor || defBody1);
          let rpTex = null;
          if (rpImg) {
            const rpCanvas = document.createElement("canvas");
            rpCanvas.width = rpImg.width || 64;
            rpCanvas.height = rpImg.height || 64;
            const rpCtx = rpCanvas.getContext("2d");
            rpCtx.imageSmoothingEnabled = false;
            drawTintedImage(rpCtx, rpImg, rpHex, rpCanvas.width, rpCanvas.height);
            rpTex = new THREE.CanvasTexture(rpCanvas);
            rpTex.magFilter = THREE.NearestFilter;
            rpTex.minFilter = THREE.NearestFilter;
            if (THREE.SRGBColorSpace) rpTex.colorSpace = THREE.SRGBColorSpace;
            rpTex.needsUpdate = true;
          } else {
            rpTex = loadTextureCached("skins/raceparts.png", false);
          }
          const rpMat = new THREE.MeshStandardMaterial({
            map: rpTex,
            color: rpImg ? 0xffffff : new THREE.Color(rpHex),
            roughness: 0.72,
            metalness: 0.03,
            alphaTest: 0.08,
            side: THREE.DoubleSide,
          });
          const rpGroup = buildBedrockGeoGroup(rpGeo, rpMat, {
            boneFilter: (name) => rpKeepSet.has(String(name || "").toLowerCase()),
            hideTail: true,
          });
          if (rpGroup) {
            applyBodyProportionOverride(rpGroup, modelType, bodyPath);
            bodyGroup.add(rpGroup);
          }
        } catch (_) {
          // raceparts opcional se falhar carregamento
        }
      }

      // 2. FormParts modulares do DMZ Ultra (hakama, bhv_* Vasto Lorde, sekhari_*, hair_long_black, armaduras, etc.)
      if (fpDef && Array.isArray(fpDef.parts) && fpDef.parts.length > 0) {
        try {
          const [fpGeo] = await Promise.all([
            fetchJsonCached(fpDef.model || "hairs/form_parts.geo.json"),
          ]);
          const fpTex = loadTextureCached(fpDef.texture || "overlays/dmzultra/form_parts.png", false);
          const selectedParts = new Set(fpDef.parts.map((p) => String(p).toLowerCase()));
          const skelKeep = new Set([
            "root",
            "waist",
            "head",
            "body",
            "right_arm",
            "left_arm",
            "right_leg",
            "left_leg",
            "boobas",
            "tail9",
          ]);
          const matCache = new Map();
          const baseSkinHex = opts.bodyColor1 || opts.skinColor || (raceCfg.defaultColors && raceCfg.defaultColors.body1) || "#F2C6A0";
          const baseSecondHex = opts.bodyColor2 || (raceCfg.defaultColors && raceCfg.defaultColors.body2) || "#D9A982";

          const getPartMaterial = (boneName) => {
            const raw = String(boneName || "");
            const suffixMatch = raw.match(/\.([abcghstwx])(?:\.j\d+)?$/i);
            const key = suffixMatch ? suffixMatch[1].toLowerCase() : "_";
            if (matCache.has(key)) return matCache.get(key);
            let tintHex = "#FFFFFF";
            let isEmissive = false;
            if (key === "a") tintHex = fpDef.a || "#FFFFFF";
            else if (key === "b") tintHex = fpDef.b || "#FFFFFF";
            else if (key === "c") tintHex = fpDef.c || "#FFFFFF";
            else if (key === "g") {
              tintHex = fpDef.g || opts.auraColor || "#FFFFFF";
              isEmissive = true;
            } else if (key === "x") {
              tintHex = "#FFFFFF";
              isEmissive = true;
            } else if (key === "h") tintHex = hairColor;
            else if (key === "s") tintHex = colorUtilsSkinBaseTone(baseSkinHex);
            else if (key === "t") tintHex = baseSecondHex;
            else if (key === "w") tintHex = "#FFFFFF";

            const matOpts = {
              map: fpTex,
              color: new THREE.Color(tintHex),
              transparent: true,
              alphaTest: 0.05,
              roughness: 0.52,
              metalness: 0.05,
              side: THREE.DoubleSide,
            };
            if (isEmissive) {
              matOpts.color = new THREE.Color(tintHex).multiplyScalar(0.55);
              matOpts.emissive = new THREE.Color(tintHex);
              matOpts.emissiveMap = fpTex;
              matOpts.emissiveIntensity = 0.65;
            }
            const mat = new THREE.MeshStandardMaterial(matOpts);
            matCache.set(key, mat);
            return mat;
          };

          const fpGroup = buildBedrockGeoGroup(fpGeo, getPartMaterial("_"), {
            boneFilter: (rawName) => {
              const low = String(rawName || "").toLowerCase();
              if (skelKeep.has(low)) return true;
              const match = low.match(/^(?:part|seg)\.([^.#@]+)/);
              return Boolean(match && selectedParts.has(match[1]));
            },
            materialResolver: (rawName) => getPartMaterial(rawName),
            hideTail: true,
          });
          if (fpGroup) {
            applyBodyProportionOverride(fpGroup, modelType, bodyPath);
            if (fpDef.motions && fpGroup.userData && fpGroup.userData.boneMap) {
              const fpBones = fpGroup.userData.boneMap;
              Object.keys(fpDef.motions).forEach((mKey) => {
                const cmds = fpDef.motions[mKey];
                const lowM = String(mKey || "").toLowerCase();
                const baseM = lowM.split("#")[0];
                for (const [bName, bGrp] of fpBones.entries()) {
                  if (
                    bName === "part." + lowM ||
                    bName.startsWith("part." + lowM + ".") ||
                    bName.startsWith("part." + baseM + "#" + lowM.split("#").slice(1).join("#"))
                  ) {
                    bodyGroup.userData.motionBindings.push({
                      bone: bGrp,
                      cmds: cmds,
                      baseY: bGrp.position.y,
                    });
                  }
                }
              });
              tickCharacterMotions(bodyGroup, 0.25);
            }
            bodyGroup.add(fpGroup);
          }
        } catch (_) {
          // form_parts opcional se falhar carregamento
        }
      }
    }

    let hairGroup = null;
    const shouldLoadHair = hasExplicitHairChoice;

    if (shouldLoadHair) {
      try {
        hairGroup = await loadBundledHair(
          {
            hairType: effectiveHairType,
            formId: formId,
            hairColor: hairColor,
            fringeOnly: fpHairMode === "fringe",
          },
          hairColor
        );
        if (hairGroup && bodyGroup && bodyGroup.userData.boneMap) {
          if (fpHairMode === "fringe") {
            hairGroup.traverse((child) => {
              if (child && child.isMesh && child.position && child.position.z > 0.8) {
                child.visible = false;
              }
            });
          }
          const headBone =
            bodyGroup.userData.boneMap.get("head") ||
            bodyGroup.userData.boneMap.get("Head");
          if (headBone) {
            headBone.add(hairGroup);
          } else {
            hairGroup.position.set(0, 24, 0);
            bodyGroup.add(hairGroup);
          }
        }
      } catch (_) {
        hairGroup = null;
      }
    }

    return {
      bodyGroup: bodyGroup,
      hairGroup: hairGroup,
      bodyMaterial: bodyMat,
      skinTexture: compositeTex,
      bodyPath: bodyPath,
    };
  }

  window.DMZ3DEngine = {
    BUNDLED_BASE: BUNDLED_BASE,
    RACE_MODEL_MAP: RACE_MODEL_MAP,
    HAIR_SLUG_MAP: HAIR_SLUG_MAP,
    loadBundledManifest: loadBundledManifest,
    fetchJsonCached: fetchJsonCached,
    loadTextureCached: loadTextureCached,
    buildCompositeRaceTexture: buildCompositeRaceTexture,
    buildBedrockGeoGroup: buildBedrockGeoGroup,
    resolveBodyModelPath: resolveBodyModelPath,
    applyBodyProportionOverride: applyBodyProportionOverride,
    resolveFormPartsDef: resolveFormPartsDef,
    resolveHairFileUrl: resolveHairFileUrl,
    getSkinsForRace: getSkinsForRace,
    // Nomes unificados + aliases para compatibilidade total com dmz_form_editor.js
    loadBundledHair: loadBundledHair,
    loadRaceCharacter: loadRaceBodyAndHair,
    loadRaceBodyAndHair: loadRaceBodyAndHair,
    buildModAura: buildRealAuraSystem,
    buildRealAuraSystem: buildRealAuraSystem,
    updateAuraAnimation: tickRealAura,
    tickRealAura: tickRealAura,
    tickCharacterMotions: tickCharacterMotions,
  };
})();
