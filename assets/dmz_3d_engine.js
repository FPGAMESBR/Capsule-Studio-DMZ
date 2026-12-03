/* ==========================================================================
   Capsule Studio — Real GeckoLib 3D Engine & Volumetric Aura Renderer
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
      eye0: "overlays/majin/faces/majin_eye_0_0.png",
      eye1: "overlays/majin/faces/majin_eye_0_1.png",
      eye2: "overlays/majin/faces/majin_eye_0_2.png",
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
      skin: "skins/demon/bodytype_male_1_layer1.png",
      layer2: "skins/demon/bodytype_male_1_layer2.png",
      layer3: "skins/demon/bodytype_male_1_layer3.png",
      layer4: "skins/demon/bodytype_male_1_layer4.png",
      eye0: "overlays/demon/faces/demon_eye_0_0.png",
      eye1: "overlays/demon/faces/demon_eye_0_1.png",
      eye2: "overlays/demon/faces/demon_eye_0_2.png",
      eye3: "overlays/demon/faces/demon_eye_0_3.png",
      defaultBodyType: 1,
      defaultHairType: "7",
      defaultHairColor: "#FFFFFF",
      defaultColors: { body1: "#9DC7EB", body2: "#4A6FA5", body3: "#1E293B", body4: "#9DC7EB", eye: "#D0C64F" },
      raceParts: ["ears1"],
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
      raceParts: ["ears1"],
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
      tail: false,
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
      tail: false,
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
    shinjin: {
      customModel: "shinjin",
      body: "bodies/shinjin_male.geo.json",
      skin: "skins/shinjin/shinjin_male_0_layer1.png",
      layer2: "skins/shinjin/shinjin_male_0_layer2.png",
      layer3: "skins/shinjin/shinjin_male_0_layer3.png",
      eye0: "overlays/shinjin/faces/shinjin_eye_0_0.png",
      eye1: "overlays/shinjin/faces/shinjin_eye_0_1.png",
      eye2: "overlays/shinjin/faces/shinjin_eye_0_2.png",
      eye3: "overlays/shinjin/faces/shinjin_eye_0_3.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#F6F6F6",
      defaultColors: { body1: "#EAB6FC", body2: "#6B57E1", body3: "#FFFFFF", eye: "#1C1A24" },
      tail: false,
      hasHair: true,
    },
    tuffle: {
      customModel: "tuffle",
      body: "bodies/tuffle_male.geo.json",
      skin: "skins/tuffle/tuffle_male_0_layer1.png",
      layer2: "skins/tuffle/tuffle_male_0_layer2.png",
      layer3: "skins/tuffle/tuffle_male_0_layer3.png",
      eye0: "overlays/tuffle/faces/tuffle_baby_eye_0_0.png",
      eye1: "overlays/tuffle/faces/tuffle_baby_eye_0_1.png",
      eye2: "overlays/tuffle/faces/tuffle_baby_eye_0_2.png",
      eye3: "overlays/tuffle/faces/tuffle_baby_eye_0_3.png",
      defaultBodyType: 0,
      defaultHairType: "1",
      defaultHairColor: "#3B3F4A",
      defaultColors: { body1: "#E9D3BE", body2: "#D9DCE0", body3: "#FFFFFF", eye: "#2A2D34" },
      tail: false,
      hasHair: true,
    },
    yardrat: {
      customModel: "yardrat",
      body: "bodies/yardrat_male.geo.json",
      skin: "skins/yardrat/yardrat_male_0_layer1.png",
      layer2: "skins/yardrat/yardrat_male_0_layer2.png",
      layer3: "skins/yardrat/yardrat_male_0_layer3.png",
      eye0: "overlays/yardrat/faces/yardrat_eye_0_0.png",
      eye1: "overlays/yardrat/faces/yardrat_eye_0_1.png",
      eye2: "overlays/yardrat/faces/yardrat_eye_0_2.png",
      eye3: "overlays/yardrat/faces/yardrat_eye_0_3.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#B39DD6",
      defaultColors: { body1: "#C8B6E2", body2: "#B39DD6", body3: "#FFFFFF", eye: "#1C1826" },
      tail: false,
      hasHair: false,
    },
    jjk_sorcerer: {
      customModel: "jjk_sorcerer",
      body: "bodies/jjk_sorcerer_male.geo.json",
      skin: "skins/jjk_sorcerer/jjk_sorcerer_male_0_layer1.png",
      layer2: "skins/jjk_sorcerer/jjk_sorcerer_male_0_layer2.png",
      layer3: "skins/jjk_sorcerer/jjk_sorcerer_male_0_layer3.png",
      eye0: "overlays/jjk_sorcerer/faces/jjk_sorcerer_eye_1_0.png",
      eye1: "overlays/jjk_sorcerer/faces/jjk_sorcerer_eye_1_1.png",
      eye2: "overlays/jjk_sorcerer/faces/jjk_sorcerer_eye_1_2.png",
      eye3: "overlays/jjk_sorcerer/faces/jjk_sorcerer_eye_1_3.png",
      mouth: "overlays/jjk_sorcerer/faces/jjk_sorcerer_mouth_0.png",
      defaultBodyType: 0,
      defaultHairType: "1",
      defaultHairColor: "#1E1C24",
      defaultColors: { body1: "#E8C1A0", body2: "#1C2233", body3: "#C9A646", eye: "#3C3A48" },
      tail: false,
      hasHair: true,
    },
    oozaru: {
      customModel: "oozaru",
      body: "bodies/oozaru.geo.json",
      skin: "skins/humansaiyan/oozaru_layer1.png",
      layer2: "skins/humansaiyan/oozaru_layer2.png",
      layer3: "skins/humansaiyan/oozaru_layer3.png",
      defaultBodyType: 0,
      defaultHairType: "0",
      defaultHairColor: "#572117",
      defaultColors: { body1: "#FFD3C9", body2: "#572117", body3: "#FFFFFF", eye: "#EF4444" },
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

  // Mapeamento de grupos Universais & Stack -> raça/modelo canônico de preview 3D
  const UNIVERSAL_PREVIEW_MAP = {
    namekgiant: { race: "namekian", defaultCustomModel: "", defaultHairType: "bald" },
    frostgodforms: { race: "frostdemon", defaultCustomModel: "", defaultHairType: "bald" },
    friezabiodata: { race: "bioandroid", defaultCustomModel: "bioandroid_perfect", defaultHairType: "bald" },
    piccolobiodata: { race: "bioandroid", defaultCustomModel: "bioandroid_perfect", defaultHairType: "bald" },
    visoredmask: { race: "soulreaper", defaultCustomModel: "soulreaper", defaultHairType: "" },
    jjk_sukuna: { race: "jjk_sorcerer", defaultCustomModel: "jjk_sorcerer", defaultHairType: "" },
    beast: { race: "saiyan", defaultCustomModel: "", defaultHairType: "" },
    ultimate: { race: "saiyan", defaultCustomModel: "", defaultHairType: "" },
    ultrainstinct: { race: "saiyan", defaultCustomModel: "", defaultHairType: "" },
    ultraego: { race: "saiyan", defaultCustomModel: "", defaultHairType: "" },
    kaioken: { race: "saiyan", defaultCustomModel: "", defaultHairType: "" },
    godki: { race: "saiyan", defaultCustomModel: "", defaultHairType: "" },
  };

  function resolveUniversalPreviewSpec(rawRace, formGroup, formId) {
    const r = String(rawRace || "").trim().toLowerCase();
    const g = String(formGroup || "")
      .trim()
      .toLowerCase()
      .split("/")
      .pop()
      .replace(/\.json$/i, "");
    const f = String(formId || "").trim().toLowerCase();
    const isUniv = !r || r === "universal" || r === "all" || r === "formas_universais_e_stack";
    if (!isUniv) {
      return { race: r, defaultCustomModel: "", defaultHairType: "" };
    }
    if (g && UNIVERSAL_PREVIEW_MAP[g]) {
      return UNIVERSAL_PREVIEW_MAP[g];
    }
    if (f.includes("bioandroid") || g.includes("biodata")) {
      return { race: "bioandroid", defaultCustomModel: "bioandroid_perfect", defaultHairType: "bald" };
    }
    if (g.includes("namek") || f === "giant") {
      return { race: "namekian", defaultCustomModel: "", defaultHairType: "bald" };
    }
    if (g.includes("frost")) {
      return { race: "frostdemon", defaultCustomModel: "", defaultHairType: "bald" };
    }
    if (g.includes("visored")) {
      return { race: "soulreaper", defaultCustomModel: "soulreaper", defaultHairType: "" };
    }
    if (g.includes("sukuna") || g.includes("jjk")) {
      return { race: "jjk_sorcerer", defaultCustomModel: "jjk_sorcerer", defaultHairType: "" };
    }
    return { race: "saiyan", defaultCustomModel: "", defaultHairType: "" };
  }

  /**
   * Converte cor hex sRGB para THREE.Color no espaço linear do renderer (corrige lavagem de cor no Three.js r128).
   */
  function makeLinearColor(hexOrColor, fallbackHex) {
    if (!window.THREE) return null;
    if (hexOrColor && hexOrColor.isColor) {
      return hexOrColor.clone();
    }
    const c = new THREE.Color(hexOrColor || fallbackHex || "#FFFFFF");
    const autoManaged = Boolean(THREE.ColorManagement && THREE.ColorManagement.enabled);
    if (!autoManaged && typeof c.convertSRGBToLinear === "function") {
      c.convertSRGBToLinear();
    }
    return c;
  }

  function hexPerceivedLuma(hex) {
    const clean = String(hex || "").trim().replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 0.5;
    const r = parseInt(clean.slice(0, 2), 16) / 255.0;
    const g = parseInt(clean.slice(2, 4), 16) / 255.0;
    const b = parseInt(clean.slice(4, 6), 16) / 255.0;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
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
      // Em Three.js BoxGeometry, os 4 lados verticais (+X, -X, +Z, -Z) percorrem o eixo horizontal
      // no sentido inverso ao unwrap left-handed do Bedrock/Minecraft; flipV = !mirror alinha as costeletas
      // (hair_base.png), rosto e costuras laterais com 100% de fidelidade ao jogo.
      const flipV = !Boolean(mirror);
      // +X (East / Left side) e -X (West / Right side)
      if (mirror) {
        setFaceUV(0, u, v + d, u + d, v + d + h, false);
        setFaceUV(1, u + d + w, v + d, u + d + w + d, v + d + h, false);
      } else {
        setFaceUV(0, u + d + w, v + d, u + d + w + d, v + d + h, true);
        setFaceUV(1, u, v + d, u + d, v + d + h, true);
      }
      // +Y (Up / Top) e -Y (Down / Bottom)
      setFaceUV(2, u + d, v, u + d + w, v + d, Boolean(mirror));
      setFaceUV(3, u + d + w, v, u + d + w + w, v + d, Boolean(mirror));
      // +Z (South / Back) e -Z (North / Front)
      setFaceUV(4, u + d + w + d, v + d, u + d + w + d + w, v + d + h, flipV);
      setFaceUV(5, u + d, v + d, u + d + w, v + d + h, flipV);
    } else if (typeof uvConfig === "object") {
      // Mapeamento Per-Face UV do Blockbench / GeckoLib
      // Em Three.js BoxGeometry, os 4 lados verticais (east/west/south/north) percorrem o eixo horizontal
      // no sentido espelhado do sistema left-handed do Bedrock; inverter flipH corrige asas planas (@r/@l)
      // para que a base da asa fixe nos ombros e as penas abram para fora.
      const faceOrder = ["east", "west", "up", "down", "south", "north"];
      const posAttr = geometry.attributes.position;
      faceOrder.forEach((fName, idx) => {
        const fData = uvConfig[fName];
        if (fData && Array.isArray(fData.uv)) {
          const usz = Array.isArray(fData.uv_size) ? fData.uv_size : [w, h];
          const isVerticalFace = fName === "north" || fName === "south" || fName === "east" || fName === "west";
          setFaceUV(
            idx,
            fData.uv[0],
            fData.uv[1],
            fData.uv[0] + usz[0],
            fData.uv[1] + usz[1],
            isVerticalFace ? !Boolean(mirror) : Boolean(mirror)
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
          // Bedrock/GeckoLib conjuga Rz(+rz)*Ry(-ry)*Rx(-rx) por S=diag(-1,1,1) => ZYX(-rx, +ry, -rz) em Three.js
          grp.rotation.order = "ZYX";
          grp.rotation.set(
            THREE.MathUtils.degToRad(-b.rotation[0]),
            THREE.MathUtils.degToRad(b.rotation[1]),
            THREE.MathUtils.degToRad(-b.rotation[2])
          );
        }
      }

      const isTailBone = rawName.toLowerCase().startsWith("tail") && Boolean(opts.tailMaterial);
      if (Array.isArray(b.cubes)) {
        b.cubes.forEach((c) => {
          const sz = c.size || [1, 1, 1];
          const orig = c.origin || [0, 0, 0];
          const inf = typeof c.inflate === "number" ? c.inflate : 0;
          const cw = Math.max(0.05, (sz[0] + inf * 2) * unitScale);
          const ch = Math.max(0.05, (sz[1] + inf * 2) * unitScale);
          const cd = Math.max(0.05, (sz[2] + inf * 2) * unitScale);

          const boxGeo = new THREE.BoxGeometry(cw, ch, cd);
          if (isTailBone) {
            // Mapeamento completo de pelagem (tail_fur.png 16x16) em cada segmento da cauda Saiyan
            const uvAttr = boxGeo.attributes.uv;
            if (uvAttr) {
              const lenRep = Math.max(1.0, Math.round(sz[2] / Math.max(1.0, sz[0])));
              for (let vi = 0; vi < uvAttr.count; vi++) {
                const faceIdx = Math.floor(vi / 4);
                const u = uvAttr.getX(vi);
                const v = uvAttr.getY(vi);
                if (faceIdx === 0 || faceIdx === 1) {
                  uvAttr.setXY(vi, u * lenRep, v);
                } else if (faceIdx === 2 || faceIdx === 3) {
                  uvAttr.setXY(vi, u, v * lenRep);
                }
              }
              uvAttr.needsUpdate = true;
            }
          } else if (c.uv !== undefined) {
            applyBoxUVs(boxGeo, c.uv, sz, texW, texH, Boolean(c.mirror || b.mirror));
          }
          if (isCustomHair && boxGeo.attributes.position) {
            const posAttr = boxGeo.attributes.position;
            const normAttr = boxGeo.attributes.normal;
            const segT = typeof b.capsule_seg_t === "number" ? b.capsule_seg_t : 0.4;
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

          const meshMat = isTailBone
            ? opts.tailMaterial
            : (typeof opts.materialResolver === "function" ? opts.materialResolver(rawName, b) : material);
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
                THREE.MathUtils.degToRad(c.rotation[1]),
                THREE.MathUtils.degToRad(-c.rotation[2])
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
    if (cm === "trascended") {
      if (isSlimFlag && (!bodySet || bodySet.has("trascended_fem"))) return "bodies/trascended_fem.geo.json";
      return "bodies/trascended.geo.json";
    }
    if (cm === "namekian_demonkingyouth") return "bodies/namekian_demonkingyouth_male.geo.json";
    if (cm === "namekian_orange") return "bodies/human.geo.json";
    if (cm === "majin_kid" || cm === "majin_evil") return "bodies/majin_slim.geo.json";
    if (cm === "4arms" || cm === "fourarms" || cm === "h4arms" || cm === "h4armsslim") {
      return isSlimFlag ? "bodies/h4armsslim.geo.json" : "bodies/h4arms.geo.json";
    }
    if (cm && (cm.startsWith("jjk_") || cm.startsWith("saga_jjk_"))) {
      if (bodySet && bodySet.has(cm)) return "bodies/" + cm + ".geo.json";
      if (bodySet && bodySet.has(cm + "_male")) return "bodies/" + cm + "_male.geo.json";
      if (!bodySet) return "bodies/" + (cm === "jjk_sorcerer" ? "jjk_sorcerer_male" : cm) + ".geo.json";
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
      if (cm === "frostdemon_mecha" || f === "mecha") return "bodies/frostdemon.geo.json";
      if (cm === "frostdemon_metalcore" || f.includes("metalcore")) return "bodies/frostdemon_metalcore.geo.json";
      if (cm === "frostdemon_fifth" || f.includes("fifth") || f.includes("cooler")) return "bodies/frostdemon_fifth.geo.json";
      if (cm === "frostdemon_third" || f.includes("third")) return "bodies/frostdemon_third.geo.json";
      if (cm === "frostdemon_second" || f.includes("second")) return "bodies/frostdemon_second.geo.json";
      if (cm === "frostdemon_fp" || f.includes("full") || f.includes("fp") || f.includes("100")) return "bodies/frostdemon_fp.geo.json";
      return "bodies/frostdemon.geo.json";
    }
    if (r === "tuffle") {
      if (cm === "tuffle_baby_grown" || f.includes("grown")) {
        return isSlimFlag ? "bodies/tuffle_baby_grown_slim_male.geo.json" : "bodies/tuffle_baby_grown_male.geo.json";
      }
      if (cm === "tuffle_baby" || f.includes("mutant")) {
        return isSlimFlag ? "bodies/tuffle_baby_slim_male.geo.json" : "bodies/tuffle_baby_male.geo.json";
      }
      return isSlimFlag ? "bodies/tuffle_slim_male.geo.json" : "bodies/tuffle_male.geo.json";
    }
    if (r === "bioandroid") {
      if (cm === "bioandroid_xenofp" || f.includes("xenofp")) return "bodies/bioandroid_xenofp.geo.json";
      if (cm === "bioandroid_xeno" || f.includes("xeno") || f.includes("absolutebio")) return "bodies/bioandroid_xeno.geo.json";
      if (cm === "bioandroid_impfp" || f.includes("impfp")) return "bodies/bioandroid_impfp.geo.json";
      if (cm === "bioandroid_semi" || f.includes("semi")) return "bodies/bioandroid_semi.geo.json";
      if (cm === "bioandroid_ultra" || f.includes("super_perfect") || f.includes("ultra") || f.includes("max")) return "bodies/bioandroid_ultra.geo.json";
      if (cm === "bioandroid_perfect" || f.includes("perfect") || f.includes("bioandroid") || formGroup.includes("biodata")) return "bodies/bioandroid_perfect.geo.json";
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
      const janembaFace = {
        eye0: "overlays/majin/faces/janemba_eye_0.png",
        eye1: "overlays/majin/faces/janemba_eye_1.png",
        mouth: "overlays/majin/faces/janemba_mouth.png",
      };
      if (slug.includes("fat")) {
        return {
          raceKey: "majin",
          skin: "skins/majin/janembafat_0_male_layer1.png",
          shadow: "skins/majin/janembafat_0_male_layer1_shadow.png",
          layer2: "skins/majin/janembafat_0_male_layer2.png",
          layer2Shadow: "skins/majin/janembafat_0_male_layer2_shadow.png",
          defaultColors: { body1: "#FFFC82", body2: "#FFB8FD", body3: "#FFFFFF", eye: "#111622" },
          faceCfg: janembaFace,
          suppressHair: true,
          tail: true,
        };
      }
      if (slug.includes("super")) {
        return {
          raceKey: "majin",
          skin: "skins/majin/janembasuper_0_male_layer1.png",
          shadow: "skins/majin/janembasuper_0_male_layer1_shadow.png",
          layer2: "skins/majin/janembasuper_0_male_layer2.png",
          layer2Shadow: "skins/majin/janembasuper_0_male_layer2_shadow.png",
          layer3: "skins/majin/janembasuper_0_male_layer3.png",
          layer3Shadow: "skins/majin/janembasuper_0_male_layer3_shadow.png",
          defaultColors: { body1: "#FF6161", body2: "#E1A8FF", body3: "#4C1D95", eye: "#FACC15" },
          faceCfg: janembaFace,
          suppressHair: true,
          tail: true,
        };
      }
      return {
        raceKey: "majin",
        skin: "skins/majin/janemba_0_male_layer1.png",
        shadow: "skins/majin/janemba_0_male_layer1_shadow.png",
        defaultColors: { body1: "#FFFC82", body2: "#FFB8FD", body3: "#FFFFFF", eye: "#111622" },
        faceCfg: janembaFace,
        suppressHair: true,
        tail: true,
      };
    }
    if (slug === "jjk_sukuna_king" || slug.startsWith("saga_jjk_")) {
      const sagaTex = pickExisting(["skins/sagas/" + slug + ".png"]);
      if (sagaTex) {
        return {
          skin: sagaTex,
          skipFaceOverlays: true,
          preColored: true,
          suppressHair: true,
        };
      }
    }
    if (slug.startsWith("jjk_") && !slug.startsWith("jjk_sorcerer")) {
      const entTex = pickExisting([
        "skins/dmzultra_entities/jjk/" + slug + ".png",
        "skins/sagas/" + slug + ".png",
      ]);
      if (entTex) {
        return {
          skin: entTex,
          skipFaceOverlays: true,
          preColored: true,
          suppressHair: true,
        };
      }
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
      // No DragonMineZ: oozaru_layer1 = PELO (6148px -> bodyColor2), oozaru_layer2 = PELE (1103px -> bodyColor1), oozaru_layer3 = olhos/boca vermelhos pré-coloridos
      const isGolden = f.includes("golden");
      return {
        raceKey: "oozaru",
        skin: "skins/humansaiyan/oozaru_layer1.png",
        layer2: "skins/humansaiyan/oozaru_layer2.png",
        layer3: "skins/humansaiyan/oozaru_layer3.png",
        shadow: "",
        swapLayer1And2: true,
        layer3PreColored: true,
        skipFaceOverlays: true,
        defaultColors: {
          body1: "#FFD3C9",
          body2: isGolden ? "#FFD700" : "#572117",
          body3: "#FFFFFF",
          eye: "#DC2626",
        },
        suppressHair: true,
        tail: true,
      };
    }
    const cmLow = String(extra.customModel || "").toLowerCase();
    const isSsj4ModelOrForm =
      slug.includes("ssj4") ||
      cmLow === "ssj4gt" ||
      cmLow === "ssj4d" ||
      cmLow === "ssj4final" ||
      ((r === "saiyan" || r === "human" || r === "tuffle") &&
        (f.includes("ssj4") || f.includes("supersaiyan4") || f.includes("ssj5") || f.includes("supersaiyan5")));
    if (isSsj4ModelOrForm) {
      const isSlimBody = slug.includes("slim");
      const furBase =
        cmLow === "ssj4d"
          ? (isSlimBody ? "ssj4dslim" : "ssj4d")
          : cmLow === "ssj4final"
            ? (isSlimBody ? "ssj4finalslim" : "ssj4final")
            : (isSlimBody ? "ssj4gtslim" : "ssj4gt");
      const furLayer = pickExisting([
        "skins/humansaiyan/" + furBase + "_layer1.png",
        "skins/humansaiyan/ssj4gt_layer1.png",
      ]);
      const furShadow = pickExisting([
        "skins/humansaiyan/" + furBase + "_layer1_shadow.png",
        "skins/humansaiyan/ssj4gt_layer1_shadow.png",
      ]);
      const isSsj5 = f.includes("ssj5") || f.includes("supersaiyan5");
      return {
        raceKey: r,
        skin: "skins/humansaiyan/bodytype_male_1_layer1.png",
        shadow: "skins/humansaiyan/bodytype_male_1_layer1_shadow.png",
        layer2: furLayer,
        layer2Shadow: furShadow,
        defaultColors: {
          body1: "#FFD3C9",
          body2: isSsj5 ? "#A9ADB8" : "#9D1E31",
          body3: "#FFD3C9",
          eye: isSsj5 ? "#FFD34D" : "#FFD700",
        },
        isSsj4Fur: true,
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
      const cmLow = String(extra.customModel || "").toLowerCase();
      if (cmLow === "frostdemon_mecha" || f === "mecha") {
        return {
          raceKey: "frostdemon",
          skin: "skins/frostdemon/finalform_bodytype_1_layer1.png",
          shadow: "skins/frostdemon/finalform_bodytype_1_layer1_shadow.png",
          layer2: "skins/frostdemon/finalform_bodytype_1_layer2.png",
          layer2Shadow: "skins/frostdemon/finalform_bodytype_1_layer2_shadow.png",
          layer3: "skins/frostdemon/finalform_bodytype_1_layer3.png",
          layer4: "skins/frostdemon/finalform_bodytype_1_layer4.png",
          layer5: "",
          extraOverlays: ["skins/frostdemon/mechaform_layer1.png"],
          defaultColors: { body1: "#F8FAFC", body2: "#7C3AED", body3: "#3B0764", body4: "#E2E8F0", body5: "#F8FAFC", eye: "#FF001D" },
          faceCfg: RACE_MODEL_MAP.frostdemon,
          suppressHair: true,
          tail: true,
        };
      }
      let skin = pickExisting([
        "skins/frostdemon/bodytype_" + fBt + "_layer1.png",
        "skins/frostdemon/bodytype_0_layer1.png",
      ]) || "skins/frostdemon/bodytype_0_layer1.png";
      let shadow = skin.replace(/_layer1\.png$/, "_layer1_shadow.png");
      let layer2 = skin.replace(/_layer1\.png$/, "_layer2.png");
      let layer2Shadow = skin.replace(/_layer1\.png$/, "_layer2_shadow.png");
      let layer3 = skin.replace(/_layer1\.png$/, "_layer3.png");
      let layer3Shadow = skin.replace(/_layer1\.png$/, "_layer3_shadow.png");
      let layer4 = skin.replace(/_layer1\.png$/, "_layer4.png");
      let layer5 = skin.replace(/_layer1\.png$/, "_layer5.png");
      let frostDefCols = RACE_MODEL_MAP.frostdemon.defaultColors;
      if (slug.includes("metalcore") || f.includes("metalcore")) {
        skin = "skins/frostdemon/metalcore_layer1.png";
        layer2 = "skins/frostdemon/metalcore_layer2.png";
        shadow = "";
        layer2Shadow = "";
        layer3 = "";
        layer3Shadow = "";
        layer4 = "";
        layer5 = "";
        frostDefCols = { body1: "#94A3B8", body2: "#38BDF8", body3: "#E2E8F0", body4: "#334155", body5: "#F8FAFC", eye: "#38BDF8" };
      } else if (slug.includes("fifth") || f.includes("fifth") || f.includes("cooler")) {
        skin = "skins/frostdemon/fifth_bodytype_1_layer1.png";
        shadow = "skins/frostdemon/fifth_bodytype_1_layer1_shadow.png";
        layer2 = "skins/frostdemon/fifth_bodytype_1_layer2.png";
        layer2Shadow = "skins/frostdemon/fifth_bodytype_1_layer2_shadow.png";
        layer3 = "skins/frostdemon/fifth_bodytype_1_layer3.png";
        layer3Shadow = "skins/frostdemon/fifth_bodytype_1_layer3_shadow.png";
        layer4 = "skins/frostdemon/fifth_bodytype_1_layer4.png";
        layer5 = "";
      } else if (slug.includes("third") || f.includes("third")) {
        skin = "skins/frostdemon/thirdform_bodytype_0_layer1.png";
        shadow = "skins/frostdemon/thirdform_bodytype_0_layer1_shadow.png";
        layer2 = "skins/frostdemon/thirdform_bodytype_0_layer2.png";
        layer2Shadow = "skins/frostdemon/thirdform_bodytype_0_layer2_shadow.png";
        layer3 = "skins/frostdemon/thirdform_bodytype_0_layer3.png";
        layer3Shadow = "skins/frostdemon/thirdform_bodytype_0_layer3_shadow.png";
        layer4 = "skins/frostdemon/thirdform_bodytype_0_layer4.png";
        layer5 = "skins/frostdemon/thirdform_bodytype_0_layer5.png";
      } else if (slug.includes("fp") || f.includes("final") || f.includes("full") || f.includes("golden") || f.includes("black") || f === "metal" || String(extra.formGroup || "").toLowerCase().includes("frostgod")) {
        skin = "skins/frostdemon/finalform_bodytype_1_layer1.png";
        shadow = "skins/frostdemon/finalform_bodytype_1_layer1_shadow.png";
        layer2 = "skins/frostdemon/finalform_bodytype_1_layer2.png";
        layer2Shadow = "skins/frostdemon/finalform_bodytype_1_layer2_shadow.png";
        layer3 = "skins/frostdemon/finalform_bodytype_1_layer3.png";
        layer3Shadow = "skins/frostdemon/finalform_bodytype_1_layer3_shadow.png";
        layer4 = "skins/frostdemon/finalform_bodytype_1_layer4.png";
        layer5 = "";
      }
      return {
        raceKey: "frostdemon",
        skin: skin,
        shadow: shadow,
        layer2: layer2,
        layer2Shadow: layer2Shadow,
        layer3: layer3,
        layer3Shadow: layer3Shadow,
        layer4: layer4,
        layer5: layer5,
        defaultColors: frostDefCols,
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
      } else if (slug.includes("perfect") || slug.includes("ultra") || f.includes("perfect") || f.includes("ultra") || f.includes("bioandroid") || String(extra.formGroup || "").toLowerCase().includes("biodata")) {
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
        "skins/demon/bodytype_male_" + dBt + "_layer1.png",
        "skins/demon/bodytype_male_1_layer1.png",
        "skins/demon/bodytype_male_0_layer1.png",
        "skins/demon/demon_male_0_layer1.png",
      ]) || "skins/demon/bodytype_male_1_layer1.png").replace(/_layer1\.png$/, "");
      return {
        raceKey: "demon",
        skin: prefix + "_layer1.png",
        shadow: pickExisting([prefix + "_layer1_shadow.png"]),
        layer2: pickExisting([prefix + "_layer2.png", "skins/demon/bodytype_male_1_layer2.png"]),
        layer3: pickExisting([prefix + "_layer3.png", "skins/demon/bodytype_male_1_layer3.png"]),
        layer4: pickExisting([prefix + "_layer4.png", "skins/demon/bodytype_male_1_layer4.png"]),
        layer4UseBody1: true,
        defaultColors: RACE_MODEL_MAP.demon.defaultColors,
        faceCfg: RACE_MODEL_MAP.demon,
      };
    }

    // Genérico para modelos customizados das raças modulares do DMZ Ultra (incluindo tuffle, shinjin, yardrat da 0.6.2)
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
      "shinjin",
      "tuffle",
      "yardrat",
      "jjk_sorcerer",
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

    const isSsj4 = Boolean(
      (entOverride && entOverride.isSsj4Fur) ||
      ((r === "saiyan" || r === "human" || r === "tuffle") &&
        (formId.includes("ssj4") || formId.includes("supersaiyan4") || formId.includes("ssj5") || formId.includes("supersaiyan5")))
    );
    const preferOverrideBody1 = switchEntityColors && (!opts.bodyColor1 || opts.bodyColor1.toUpperCase() === String(baseDefCols.body1 || "").toUpperCase());
    const preferOverrideBody2 = switchEntityColors && (!opts.bodyColor2 || opts.bodyColor2.toUpperCase() === String(baseDefCols.body2 || "").toUpperCase());
    const preferOverrideBody3 = switchEntityColors && (!opts.bodyColor3 || opts.bodyColor3.toUpperCase() === String(baseDefCols.body3 || "").toUpperCase());

    const body1Color = preferOverrideBody1 ? defCols.body1 : (opts.bodyColor1 || defCols.body1);
    const ssj4DefaultFur = (formId.includes("ssj5") || formId.includes("supersaiyan5")) ? "#A9ADB8" : (defCols.body2 || "#9D1E31");
    const body2Color = isSsj4 ? (opts.bodyColor2 || ssj4DefaultFur) : (preferOverrideBody2 ? defCols.body2 : (opts.bodyColor2 || defCols.body2));
    const body3Color = preferOverrideBody3 ? defCols.body3 : (opts.bodyColor3 || defCols.body3);
    const body4Color = defCols.body4 || "#1E293B";
    const body5Color = defCols.body5 || "#F8FAFC";
    // Contraste automático quando Hollow/Demon receberem b1=b2=b3=#FFFFFF puro do JSON
    const effectiveLayer1Color = (entOverride && entOverride.swapLayer1And2)
      ? body2Color
      : body1Color;
    const effectiveLayer2Color = (entOverride && entOverride.swapLayer1And2)
      ? body1Color
      : (r === "bleach_hollow" && String(body1Color).toUpperCase() === "#FFFFFF" && String(body2Color).toUpperCase() === "#FFFFFF"
          ? "#CFC9BC"
          : body2Color);
    const effectiveLayer3Color =
      r === "bleach_hollow" && String(body1Color).toUpperCase() === "#FFFFFF" && String(body3Color).toUpperCase() === "#FFFFFF"
        ? "#2D2A33"
        : body3Color;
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
    drawTintedImage(ctx, layer1Source, isPreColored ? null : colorUtilsSkinBaseTone(effectiveLayer1Color), w, h);

    // 2. Sombra muscular real (.png) usando ColorUtils.skinShadowTone
    if (imgShadow) {
      drawShadowMask(ctx, imgShadow, effectiveLayer1Color, w, h);
    }
    // 3. Camadas de anatomia / pelagem / bio-armadura (layer2..layer5) e suas sombras companheiras
    if (img2) {
      drawTintedImage(ctx, img2, effectiveLayer2Color, w, h);
    }
    if (img2Shadow) {
      drawShadowMask(ctx, img2Shadow, effectiveLayer2Color, w, h);
    }
    if (img3) {
      const layer3Tint = (entOverride && entOverride.layer3PreColored) ? null : effectiveLayer3Color;
      drawTintedImage(ctx, img3, layer3Tint, w, h);
    }
    if (img3Shadow) {
      drawShadowMask(ctx, img3Shadow, effectiveLayer3Color, w, h);
    }
    if (img4) {
      const layer4Tint = (entOverride && entOverride.layer4UseHairColor)
        ? hairColor
        : (entOverride && entOverride.layer4UseBody1)
          ? effectiveLayer1Color
          : body4Color;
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

    const resolvedHairHex = hairColor || "#0E1016";
    const hairLuma = hexPerceivedLuma(resolvedHairHex);
    const shouldGlowHair = isGlowingHair && hairLuma > 0.22;
    const linearHairCol = makeLinearColor(resolvedHairHex, "#0E1016");

    const hairTex = loadTextureCached("skins/hair.png", false);
    const hairMat = new THREE.MeshStandardMaterial({
      map: hairTex,
      vertexColors: true,
      color: linearHairCol,
      roughness: shouldGlowHair ? 0.58 : 0.80,
      metalness: shouldGlowHair ? 0.04 : 0.02,
      emissive: linearHairCol.clone(),
      emissiveIntensity: shouldGlowHair ? 0.14 : 0.0,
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
    if (f.includes("solaris") || f.includes("supernova")) return "solaris.json";
    if (f.includes("godfist") || f.includes("divinemartialist")) return "human_fist_god.json";
    if (f.includes("fusedandroid")) return "fused_android.json";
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
   * Constrói coluna flamejante aberta (base larga assentada no chão, topo rasgado em labaredas sem
   * fechar em cápsula/ovo elipsoidal), fiel ao `VolumeAuras` (`au3d_shell.fsh`) do DMZ Ultra 0.6.2 e DragonMineZ.
   */
  function buildOpenFlameColumnGeometry(mode, scaleX, scaleY) {
    const segU = 48;
    const segV = 32;
    const positions = [];
    const normals = [];
    const uvs = [];
    const lifts = [];
    const indices = [];
    const isSpark = mode === "sparking";
    const rx = (scaleX || 1.0) * 8.4;
    const hy = (scaleY || 1.0) * (isSpark ? 38.5 : 37.5);
    const baseY = 0.0;

    for (let iv = 0; iv <= segV; iv++) {
      const t = iv / segV;
      // Perfil 3D volumétrico próximo ao corpo: base firme junto aos pés, cintura justa abraçando o torso e coroa em labaredas
      const flareBase = 1.0 + 0.24 * Math.pow(Math.max(0.0, 1.0 - t), 2.0);
      const midBulge = 1.0 + 0.05 * Math.sin(t * Math.PI);
      const topTaper = 1.0 - 0.22 * Math.pow(t, 1.5);
      const rRing = rx * flareBase * midBulge * topTaper;
      const y = baseY + t * hy;
      const lift = t;

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const ang = u * Math.PI * 2.0;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const px = rRing * cosA;
        const pz = rRing * 0.92 * sinA;
        positions.push(px, y, pz);
        normals.push(cosA, 0.14 * (1.0 - t), sinA);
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

  // Alias mantido por compatibilidade retroativa
  function buildAuraDropletGeometry(mode, scaleX, scaleY) {
    return buildOpenFlameColumnGeometry(mode, scaleX, scaleY);
  }

  /**
   * Port WebGL1/2 fiel ao `assets/dmzultra/shaders/core/au3d_shell.fsh` (DMZ Ultra 0.6.2 VolumeAuras):
   * - Coluna aberta com coroa rasgada em labaredas irregulares (`gate` crescente com `u`), SEM contorno oval de ovo;
   * - Suporta modos `flame` (0), `smooth` (1), `wisp` (2), `smoke` (3) e `storm` (4);
   * - Clareia o centro frontal (`frontClear`) para o personagem permanecer 100% nítido.
   */
  function createAu3dShellMaterial(options) {
    const opts = options || {};
    const noiseTex = getAuraNoiseTexture();
    const colorChunk = getOutputColorShaderChunk();
    const skinCol = (opts.skinColor || new THREE.Color("#FFD700")).clone();
    const innerCol = (opts.innerColor || skinCol.clone().lerp(new THREE.Color("#FFFFFF"), 0.35)).clone();
    const coreCol = (opts.coreColor || skinCol.clone().lerp(new THREE.Color("#FFFFFF"), 0.72)).clone();
    const edgeCol = (opts.edgeColor || skinCol).clone();
    const kindMap = { flame: 0.0, smooth: 1.0, wisp: 2.0, smoke: 3.0, storm: 4.0 };
    const kindNum = typeof opts.kind === "number" ? opts.kind : (kindMap[String(opts.kind || "flame").toLowerCase()] || 0.0);
    const speed = Number(opts.speed || 1.15);
    const strength = Number(opts.strength !== undefined ? opts.strength : 0.72);
    const edgeShare = Number(opts.edgeShare !== undefined ? opts.edgeShare : 0.45);
    const phase = Number(opts.phase || 0.0);
    const seed = Number(opts.seed || 0.0);
    const flamePeaks = Math.max(4.0, Math.min(24.0, Number(opts.flamePeaks || 8.0)));
    const waveAmp = Math.max(0.2, Math.min(2.2, Number(opts.waveAmplitude || 0.85)));

    const vert = [
      "varying vec2 vUv;",
      "varying vec3 vNormal;",
      "varying vec3 vViewPos;",
      "uniform float uTime;",
      "uniform float uSpeed;",
      "uniform float uPhase;",
      "uniform float uPeaks;",
      "uniform float uWaveAmp;",
      "void main() {",
      "  vUv = uv;",
      "  vec3 pos = position;",
      "  float a = uv.x * 6.283185307 + uPhase;",
      "  float u = uv.y;",
      "  float t = uTime * uSpeed;",
      "  float env = smoothstep(0.02, 0.25, u);",
      "  float tongue = sin(a * uPeaks - t * 4.2 + u * 6.0) * 0.55",
      "               + sin(a * (uPeaks * 1.6) + t * 5.6 - u * 8.5) * 0.35",
      "               + cos(a * 3.0 - t * 2.4 + u * 3.0) * 0.25;",
      "  vec2 rad = normalize(vec2(pos.x, pos.z) + vec2(1.0e-5, 0.0));",
      "  float disp = uWaveAmp * 1.15 * tongue * env;",
      "  pos.x += rad.x * disp;",
      "  pos.z += rad.y * disp;",
      "  pos.y += max(0.0, tongue) * 2.4 * pow(u, 1.3);",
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
      "uniform sampler2D uNoiseTex;",
      "uniform float uTime;",
      "uniform float uSpeed;",
      "uniform float uKind;",
      "uniform float uPhase;",
      "uniform float uSeed;",
      "uniform float uStrength;",
      "uniform float uEdgeShare;",
      "uniform vec3 uSkin;",
      "uniform vec3 uInner;",
      "uniform vec3 uCore;",
      "uniform vec3 uEdgeColor;",
      "float au3dN3(vec3 x) {",
      "  vec3 p = floor(x);",
      "  vec3 f = fract(x);",
      "  f = f * f * (3.0 - 2.0 * f);",
      "  vec2 at = (p.xy + vec2(37.0, 17.0) * p.z) + f.xy;",
      "  vec2 rg = texture2D(uNoiseTex, (at + 0.5) / 256.0).rg;",
      "  return mix(rg.x, rg.y, f.z);",
      "}",
      "void main() {",
      "  vec3 eye = normalize(vViewPos);",
      "  vec3 nn = normalize(vNormal);",
      "  float facing = dot(eye, nn);",
      "  float frontness = abs(facing);",
      "  float rim = 1.0 - frontness;",
      "  float smoothness = (uKind > 0.5 && uKind < 1.5) ? 1.0 : 0.0;",
      "  float wisp = (uKind > 1.5 && uKind < 2.5) ? 1.0 : 0.0;",
      "  float smoke = (uKind > 2.5 && uKind < 3.5) ? 1.0 : 0.0;",
      "  float storm = (uKind > 3.5) ? 1.0 : 0.0;",
      "  float a = vUv.x * 6.283185307 + uPhase;",
      "  float ca = cos(a);",
      "  float sa = sin(a);",
      "  float u = vUv.y;",
      "  float t = uTime * uSpeed;",
      "  float band = au3dN3(vec3(ca * 2.2 + uSeed, u * 3.0 - t * 1.9, sa * 2.2 - uSeed));",
      "  float fine = au3dN3(vec3(ca * 6.0 - uSeed, u * 7.0 - t * 4.1, sa * 6.0 + uSeed));",
      "  float streaks = pow(au3dN3(vec3(ca * 9.0 + uSeed * 1.3, u * 1.6 - t * 3.6, sa * 9.0)), 2.1) * mix(2.2, 2.9, smoothness);",
      "  float gate = 0.08 + mix(0.66, 0.34, smoothness) * pow(clamp(u, 0.0, 1.0), 1.15);",
      "  float alive = smoothstep(gate - 0.14, gate + 0.08, band * 0.54 + fine * 0.46);",
      "  if (wisp > 0.5) {",
      "    float peel = au3dN3(vec3(ca * 2.3 + uSeed, u * 4.0 - t * 3.4, sa * 2.3));",
      "    alive *= mix(1.0, smoothstep(0.36, 0.62, peel), smoothstep(0.38, 0.85, u));",
      "  }",
      "  float fade = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.76, 1.0, u));",
      "  float edgeSoft = smoothstep(0.06, 0.48, frontness);",
      "  float frontClear = facing >= 0.0 ? mix(0.04, 1.0, smoothstep(0.24, 0.74, rim)) : 0.82;",
      "  float skinFactor = (0.14 + 0.86 * pow(rim, mix(1.4, 2.1, smoothness))) * edgeSoft * frontClear;",
      "  float alpha = uStrength * skinFactor * (0.45 + streaks * 0.75) * alive * fade;",
      "  if (storm > 0.5) {",
      "    alpha *= 0.84 + 0.28 * step(0.5, fract(sin(floor(uTime * 18.0) + uSeed) * 43758.5453));",
      "  }",
      "  float hot = clamp(streaks * 0.42 + exp(-u * 6.5) * 0.52, 0.0, 1.0);",
      "  vec3 col = mix(uInner, uSkin, smoothstep(0.15, 0.80, rim));",
      "  col = mix(col, uCore, hot * mix(0.52, 0.36, smoke));",
      "  col = mix(col, uEdgeColor, clamp(uEdgeShare, 0.0, 1.0) * rim * rim);",
      "  if (smoke > 0.5) col = mix(uSkin * 0.45, uCore, pow(rim, 2.4) * 0.85);",
      "  alpha = clamp(alpha, 0.0, 0.68);",
      "  if (alpha < 0.006) discard;",
      "  gl_FragColor = vec4(col, alpha);",
      "  #include <tonemapping_fragment>",
    ];
    if (colorChunk) fragLines.push("  " + colorChunk);
    fragLines.push("}");

    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uSpeed: { value: speed },
        uNoiseTex: { value: noiseTex },
        uKind: { value: kindNum },
        uPhase: { value: phase },
        uSeed: { value: seed },
        uStrength: { value: strength },
        uEdgeShare: { value: edgeShare },
        uPeaks: { value: flamePeaks },
        uWaveAmp: { value: waveAmp },
        uSkin: { value: skinCol },
        uInner: { value: innerCol },
        uCore: { value: coreCol },
        uEdgeColor: { value: edgeCol },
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
   * Port fiel da primeira metade (`v 0..1`) de `au3d_ribbon.fsh` (DMZ Ultra 0.6.2):
   * línguas de fogo em gota individuais subindo e tremulando em volta da silhueta do lutador.
   */
  function buildAu3dFlameTongues(auraRoot, mainColorObj, coreColorObj, count, radius, height, speed) {
    const colorChunk = getOutputColorShaderChunk();
    const n = count || 16;
    const rad = radius || 11.2;
    const hMax = height || 32.0;
    const spd = speed || 1.15;

    const vert = [
      "varying vec2 vUv;",
      "uniform float uTime;",
      "uniform float uSeed;",
      "uniform float uSpeed;",
      "void main() {",
      "  vUv = uv;",
      "  vec3 p = position;",
      "  float y = uv.y;",
      "  float sway = sin(uTime * 6.5 * uSpeed + uSeed * 9.7 + y * 5.2) * (1.2 + 2.2 * y);",
      "  p.x += sway;",
      "  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);",
      "}",
    ].join("\n");

    const fragLines = [
      "varying vec2 vUv;",
      "uniform float uTime;",
      "uniform float uSeed;",
      "uniform float uAlpha;",
      "uniform vec3 uColor;",
      "uniform vec3 uCore;",
      "void main() {",
      "  float y = clamp(vUv.y, 0.0, 1.0);",
      "  float across = abs(vUv.x - 0.5) * 2.0;",
      "  float wide = pow(sin(3.14159265 * clamp(y * 0.85 + 0.08, 0.0, 1.0)), 0.7) * (1.0 - 0.55 * y);",
      "  float shape = 1.0 - smoothstep(wide * 0.42, max(0.01, wide), across);",
      "  float hot = 1.0 - smoothstep(0.0, max(0.01, wide * 0.52), across);",
      "  float flick = 0.78 + 0.22 * sin(uTime * 26.0 + uSeed * 40.0 + y * 9.0);",
      "  vec3 c = mix(uColor, uCore, hot * 0.62 * (1.0 - y));",
      "  float alpha = shape * uAlpha * flick * smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.84, 1.0, y));",
      "  if (alpha < 0.008) discard;",
      "  gl_FragColor = vec4(c, alpha);",
      "  #include <tonemapping_fragment>",
    ];
    if (colorChunk) fragLines.push("  " + colorChunk);
    fragLines.push("}");

    const tongueGeo = new THREE.PlaneGeometry(5.6, 15.0, 1, 8);
    tongueGeo.translate(0, 7.5, 0);

    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2.0 + (i % 3) * 0.19;
      const rVar = rad * (0.86 + (i % 4) * 0.09);
      const seed = (i * 0.6180339) % 1.0;
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0.0 },
          uSeed: { value: seed },
          uSpeed: { value: spd },
          uAlpha: { value: 0.50 },
          uColor: { value: mainColorObj.clone() },
          uCore: { value: coreColorObj.clone() },
        },
        vertexShader: vert,
        fragmentShader: fragLines.join("\n"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      auraRoot.userData.animatedMaterials.push(mat);

      const mesh = new THREE.Mesh(tongueGeo, mat);
      const yStart = (seed * hMax * 0.75);
      mesh.position.set(Math.cos(ang) * rVar, yStart, Math.sin(ang) * rVar * 0.9);
      mesh.rotation.y = -ang + Math.PI / 2;
      mesh.rotation.z = ((i % 2 === 0 ? 1 : -1) * 0.14);
      const sc = 0.72 + (i % 3) * 0.24;
      mesh.scale.set(sc, sc * (0.85 + (i % 4) * 0.15), 1.0);
      auraRoot.add(mesh);
      auraRoot.userData.animatedMotes.push({
        sprite: mesh,
        baseAngle: ang,
        radius: rVar,
        phase: seed,
        speed: 14.0 * spd + (i % 5) * 3.0,
        maxY: hMax,
        baseScale: sc,
        isTongue: true,
      });
    }
  }

  /**
   * Port fiel da segunda metade (`v 2..3`) de `au3d_ribbon.fsh` (DMZ Ultra 0.6.2):
   * arcos bio-elétricos 3D curtos, finos e ramificados abraçando a silhueta do personagem
   * (sem fitas longas cruzando a tela), com núcleo branco nítido + halo colorido e flash assíncrono.
   */
  function buildAu3dLightningArcs(auraRoot, boltColorObj, densityOrCount, radius, height) {
    const colorChunk = getOutputColorShaderChunk();
    let poolCount = 10;
    let dutyThreshold = 0.56;
    if (typeof densityOrCount === "string") {
      const dLow = densityOrCount.toLowerCase();
      if (dLow === "low") {
        poolCount = 6;
        dutyThreshold = 0.65;
      } else if (dLow === "high") {
        poolCount = 15;
        dutyThreshold = 0.44;
      } else {
        poolCount = 10;
        dutyThreshold = 0.56;
      }
    } else if (typeof densityOrCount === "number" && densityOrCount > 0) {
      poolCount = Math.min(18, Math.max(4, Math.round(densityOrCount)));
    }
    const baseRad = Math.max(6.2, Math.min(10.2, radius || 7.8));
    const hMax = height || 32.0;

    const vert = [
      "varying vec2 vUv;",
      "void main() {",
      "  vUv = uv;",
      "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
      "}",
    ].join("\n");

    const fragLines = [
      "varying vec2 vUv;",
      "uniform float uTime;",
      "uniform float uSeed;",
      "uniform float uIntensity;",
      "uniform vec3 uColor;",
      "void main() {",
      "  float across = abs(vUv.x - 0.5) * 2.0;",
      "  float core = exp(-across * across * 95.0);",
      "  float glow = exp(-across * across * 10.5) * 0.72;",
      "  float endFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));",
      "  float flicker = 0.78 + 0.22 * sin(uTime * 34.0 + uSeed * 41.0);",
      "  vec3 c = mix(uColor, vec3(1.0), clamp(core * 0.95, 0.0, 1.0));",
      "  float alpha = (core * 1.15 + glow) * 0.88 * uIntensity * flicker * endFade;",
      "  if (alpha < 0.012) discard;",
      "  gl_FragColor = vec4(c, alpha);",
      "  #include <tonemapping_fragment>",
    ];
    if (colorChunk) fragLines.push("  " + colorChunk);
    fragLines.push("}");

    const sparkGroup = new THREE.Group();
    sparkGroup.name = "Au3dLightningArcs";

    function appendRibbonPolyline(pts, halfWBase, positions, uvs, indices) {
      const segs = pts.length - 1;
      if (segs < 1) return;
      const startVert = positions.length / 3;
      for (let s = 0; s <= segs; s++) {
        const f = s / segs;
        const p = pts[s];
        const next = pts[Math.min(segs, s + 1)];
        const prev = pts[Math.max(0, s - 1)];
        const tang = new THREE.Vector3().subVectors(next, prev).normalize();
        const radial = new THREE.Vector3(p.x, 0, p.z).normalize();
        if (radial.lengthSq() < 0.01) radial.set(0, 0, 1);
        const side = new THREE.Vector3().crossVectors(tang, radial).normalize();
        if (side.lengthSq() < 0.01) side.set(1, 0, 0);
        // Afila suavemente nas pontas para formato real de descarga elétrica
        const taper = 0.28 + 0.72 * Math.sin(Math.PI * Math.min(1.0, Math.max(0.0, f)));
        const hw = halfWBase * taper;
        const pL = p.clone().addScaledVector(side, -hw);
        const pR = p.clone().addScaledVector(side, hw);
        positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
        uvs.push(0, f, 1, f);
        if (s < segs) {
          const bIdx = startVert + s * 2;
          indices.push(bIdx, bIdx + 1, bIdx + 2, bIdx + 1, bIdx + 3, bIdx + 2);
        }
      }
    }

    const boltItems = [];
    for (let i = 0; i < poolCount; i++) {
      const positions = [];
      const uvs = [];
      const indices = [];
      const seed = (i + 1) * 0.6180339;
      const baseAng = (i / poolCount) * Math.PI * 2.0 + (i % 3) * 0.21;
      const yBase = 3.5 + ((i * 7.3) % Math.max(10.0, hMax - 11.0));
      const arcLen = 5.2 + (i % 4) * 1.45;
      const angSpan = 0.36 + (i % 3) * 0.12;
      const dir = i % 2 === 0 ? 1 : -1;
      const segs = 7;
      const pts = [];

      for (let s = 0; s <= segs; s++) {
        const f = s / segs;
        const jag = (s === 0 || s === segs) ? 0.0 : Math.sin(s * 6.7 + i * 4.9) * 0.14;
        const ang = baseAng + f * angSpan * dir + jag;
        const rr = baseRad * (0.86 + ((i + s) % 3) * 0.10 + Math.cos(s * 5.3 + i * 3.1) * 0.08);
        const yy = Math.max(1.5, Math.min(hMax - 1.0, yBase + f * arcLen + Math.sin(s * 5.1 + i * 2.7) * 0.55));
        pts.push(new THREE.Vector3(Math.cos(ang) * rr, yy, Math.sin(ang) * rr * 0.88));
      }

      const mainHalfW = 0.28 + (i % 3) * 0.04;
      appendRibbonPolyline(pts, mainHalfW, positions, uvs, indices);

      // 1 a 2 micro-ramificações laterais saindo de nós intermediários do arco
      const forkCount = (i % 3 === 0) ? 2 : 1;
      for (let fk = 0; fk < forkCount; fk++) {
        const nodeIdx = fk === 0 ? 3 : 5;
        const originPt = pts[Math.min(segs - 1, nodeIdx)];
        const forkPts = [originPt.clone()];
        const forkDir = (fk % 2 === 0 ? 1 : -1) * dir;
        for (let fs = 1; fs <= 3; fs++) {
          const ff = fs / 3;
          const prevP = forkPts[fs - 1];
          const curAng = Math.atan2(prevP.z, prevP.x) + forkDir * (0.14 + fs * 0.03);
          const curR = Math.max(baseRad * 0.78, Math.hypot(prevP.x, prevP.z) + (fs % 2 === 0 ? 0.45 : -0.30));
          const curY = Math.max(1.2, Math.min(hMax - 0.5, prevP.y + (fk === 0 ? 1.15 : -0.95) * (0.7 + ff * 0.3)));
          forkPts.push(new THREE.Vector3(Math.cos(curAng) * curR, curY, Math.sin(curAng) * curR * 0.90));
        }
        appendRibbonPolyline(forkPts, mainHalfW * 0.58, positions, uvs, indices);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0.0 },
          uSeed: { value: seed },
          uIntensity: { value: 1.0 },
          uColor: { value: boltColorObj.clone() },
        },
        vertexShader: vert,
        fragmentShader: fragLines.join("\n"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      auraRoot.userData.animatedMaterials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      // Garante 2 a 4 faíscas visíveis já no primeiro frame estático
      mesh.visible = i % 3 === 0;
      sparkGroup.add(mesh);
      boltItems.push({
        mesh: mesh,
        mat: mat,
        seed: seed,
        duty: dutyThreshold,
        lastSlot: -1,
      });
    }

    auraRoot.add(sparkGroup);
    auraRoot.userData.sparkGroup = sparkGroup;
    auraRoot.userData.lightningBolts = boltItems;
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
      "  float density = fire + (0.22 * wall - 0.24 * smoothstep(0.72, 1.0, rim)) * uLayer + 0.16 * base + 0.05 * inner - 0.07 * t * t - 0.10 * vLift;",
      "  float edge = mix(0.41, 0.40, uSpark);",
      "  float flame = smoothstep(edge - 0.12, edge + 0.14, density);",
      "  float heat = 0.26 + 0.90 * (fire - 0.46) + 0.48 * (1.0 - outer) - 0.24 * t - 0.26 * vLift + 0.22 * base;",
      "  heat += 0.14 * smoothstep(edge + 0.02, edge + 0.30, density - 0.20 * wall * uLayer) + 0.08 * inner;",
      "  heat = clamp(mix(heat, max(heat, 0.54), uHollow), 0.0, 1.0);",
      "  vec3 bright = auraBrightest(uRimColor);",
      "  float warm = warmth(bright);",
      "  vec3 hot = mix(bright, vec3(1.0, 0.90, 0.48), 0.78 * warm);",
      "  hot = mix(hot, vec3(1.0), mix(0.24, 0.10, warm));",
      "  vec3 deep = mix(mix(uRimColor * 0.76, bright * 0.86, 0.35), uSecondaryColor, uSpark * 0.28);",
      "  vec3 color = mix(deep, uRimColor, smoothstep(0.08, 0.45, heat));",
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
    const cleanGroup = String(formGroup || "").toLowerCase().split("/").slice(-1)[0].replace(/\.json$/i, "");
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
   * Constrói o sistema de Aura 3D Volumétrica pura (ZERO PNGs 2D girando ao redor do modelo):
   * - "dmzultra": DMZ Ultra 0.6.2 VolumeAuras — 3 cascas 3D volumétricas (`au3d_shell.fsh`) + chão procedural (`vfx_ground.fsh`)
   * - "dragonminez": DragonMineZ 2.2.1 Aura3DRenderer — 2 cascas 3D volumétricas (`aura_god.fsh` / `aura_sparking.fsh`) + chão procedural
   * (Nota: `dmzsparking` foi descontinuado/absorvido pelo DMZ Ultra e redireciona automaticamente para `dmzultra`.)
   */
  async function buildRealAuraSystem(styleOrOpts, auraColorHex, lightningActive, lightningColorHex) {
    if (!window.THREE) return null;

    let cleanStyle = "dmzultra";
    let mainColorHex = auraColorHex || "#FFD700";
    let secColorHex = "";
    let hasLightning = Boolean(lightningActive);
    let boltColorHex = lightningColorHex || "#00FFFF";
    let lightningDensity = "medium";
    let auraSizeScale = 1.0;
    let formId = "";
    let formGroup = "";
    let raceSlug = "saiyan";
    let dmzSubType = "";
    let aura3DStyle = null;

    if (typeof styleOrOpts === "object" && styleOrOpts !== null) {
      cleanStyle = String(styleOrOpts.style || styleOrOpts.auraStyle || "dmzultra").toLowerCase();
      mainColorHex = styleOrOpts.auraColor || styleOrOpts.color || mainColorHex;
      secColorHex = styleOrOpts.secondaryAuraColor || "";
      hasLightning = Boolean(styleOrOpts.hasLightnings !== undefined ? styleOrOpts.hasLightnings : styleOrOpts.lightningActive);
      boltColorHex = styleOrOpts.lightningColor || boltColorHex;
      lightningDensity = String(styleOrOpts.lightningDensity || "medium").toLowerCase();
      auraSizeScale = Math.max(0.4, Math.min(3.0, Number(styleOrOpts.size || styleOrOpts.auraSize || 1.0)));
      formId = String(styleOrOpts.formId || "");
      formGroup = String(styleOrOpts.formGroup || "");
      raceSlug = String(styleOrOpts.race || "saiyan");
      dmzSubType = String(styleOrOpts.auraType || styleOrOpts.aura3DType || "").toLowerCase();
      if (styleOrOpts.aura3DStyle && typeof styleOrOpts.aura3DStyle === "object") {
        aura3DStyle = styleOrOpts.aura3DStyle;
      }
    } else {
      cleanStyle = String(styleOrOpts || "dmzultra").toLowerCase();
    }

    // DMZ Ultra absorveu o antigo Sparking: redireciona silenciosamente para 3D VolumeAuras
    if (cleanStyle !== "dragonminez") {
      cleanStyle = "dmzultra";
    }

    const styleRimCol = aura3DStyle && aura3DStyle.rimColor ? new THREE.Color(aura3DStyle.rimColor) : null;
    const styleCoreCol = aura3DStyle && aura3DStyle.coreColor ? new THREE.Color(aura3DStyle.coreColor) : null;
    const styleEdgeCol = aura3DStyle && aura3DStyle.secondBorderColor ? new THREE.Color(aura3DStyle.secondBorderColor) : null;
    const colorObj = styleRimCol || new THREE.Color(mainColorHex || "#FFD700");
    const secColorObj = styleEdgeCol || (secColorHex ? new THREE.Color(secColorHex) : colorObj.clone().lerp(new THREE.Color("#FFFFFF"), 0.28));
    const coreDefaultObj = styleCoreCol || colorObj.clone().lerp(new THREE.Color("#FFFFFF"), 0.65);
    const lightColorObj = new THREE.Color(boltColorHex || "#00FFFF");
    const stylePeaks = aura3DStyle && aura3DStyle.flamePeaks ? Number(aura3DStyle.flamePeaks) : 9;
    const styleWaveAmp = aura3DStyle && aura3DStyle.waveAmplitude ? Number(aura3DStyle.waveAmplitude) : 0.9;
    const styleSpeed = aura3DStyle && aura3DStyle.waveSpeed ? Math.max(0.6, Math.min(2.4, Number(aura3DStyle.waveSpeed) / 4.2)) : 1.15;

    const auraRoot = new THREE.Group();
    auraRoot.name = "RealAura_" + cleanStyle;
    auraRoot.userData.style = cleanStyle;
    auraRoot.userData.baseScale = auraSizeScale;
    auraRoot.userData.animatedMaterials = [];
    auraRoot.userData.animatedMeshes = [];
    auraRoot.userData.frameTextures = [];
    auraRoot.userData.animatedMotes = [];

    if (cleanStyle === "dmzultra") {
      // Estilo Principal: DMZ Ultra 0.6.2 VolumeAuras — 3 cascas 3D volumétricas (`au3d_shell.fsh`) + chão procedural (`vfx_ground.fsh`)
      const ultraBundle = await fetchJsonCached("auras/dmzultra/ultra_aura_bundle.json").catch(() => null);
      const ultraDef = resolveUltraStyleFromBundle(ultraBundle, raceSlug, formGroup, formId);

      const speedFactor = ultraDef && ultraDef.shape && ultraDef.shape.speed ? Number(ultraDef.shape.speed) : 1.15;
      const widthScale = ultraDef && ultraDef.shape && ultraDef.shape.width ? Number(ultraDef.shape.width) : 1.0;
      const heightScale = ultraDef && ultraDef.shape && ultraDef.shape.height ? Number(ultraDef.shape.height) : 1.0;
      const shapeDef = (ultraDef && ultraDef.shape) || {};
      let shellKind = "flame";
      if (shapeDef.murk && Number(shapeDef.murk) > 0.35) shellKind = "smoke";
      else if (shapeDef.smooth && Number(shapeDef.smooth) > 0.6) shellKind = "smooth";
      else if (shapeDef.calm && Number(shapeDef.calm) > 0.6) shellKind = "wisp";
      else if (shapeDef.tongues && Number(shapeDef.tongues) > 1.2) shellKind = "storm";

      const skinColorObj = resolveUltraColorExpr(ultraDef && ultraDef.colors ? ultraDef.colors.skin : "$form", colorObj, lightColorObj);
      const coreColorObj = resolveUltraColorExpr(ultraDef && ultraDef.colors ? ultraDef.colors.core : "light($form,0.8)", colorObj, lightColorObj);
      const innerColorObj = resolveUltraColorExpr(ultraDef && ultraDef.colors ? ultraDef.colors.inner : "light($form,0.4)", colorObj, lightColorObj);
      const edgeColorObj = resolveUltraColorExpr(ultraDef && ultraDef.colors ? ultraDef.colors.edge : "$extra", colorObj, secColorObj);

      const shellOuter = createAu3dShellMaterial({
        kind: shellKind,
        skinColor: skinColorObj,
        innerColor: innerColorObj,
        coreColor: coreColorObj,
        edgeColor: edgeColorObj,
        strength: 0.72,
        edgeShare: 0.54,
        speed: speedFactor,
        flamePeaks: Math.max(8, stylePeaks),
        waveAmplitude: 1.05,
        phase: 0.0,
        seed: 0.8,
      });
      const shellMid = createAu3dShellMaterial({
        kind: shellKind === "smoke" ? "flame" : shellKind,
        skinColor: innerColorObj,
        innerColor: skinColorObj,
        coreColor: coreColorObj,
        edgeColor: edgeColorObj,
        strength: 0.50,
        edgeShare: 0.34,
        speed: speedFactor * 1.25,
        flamePeaks: Math.max(10, stylePeaks + 2),
        waveAmplitude: 0.88,
        phase: 2.1,
        seed: 3.4,
      });
      const shellInner = createAu3dShellMaterial({
        kind: shellKind === "smooth" ? "wisp" : "flame",
        skinColor: coreColorObj,
        innerColor: innerColorObj,
        coreColor: coreColorObj,
        edgeColor: skinColorObj,
        strength: 0.32,
        edgeShare: 0.18,
        speed: speedFactor * 1.48,
        flamePeaks: Math.max(6, stylePeaks - 2),
        waveAmplitude: 0.65,
        phase: 4.3,
        seed: 6.1,
      });
      auraRoot.userData.animatedMaterials.push(shellOuter, shellMid, shellInner);

      // Fluxo 3D puramente vertical pelo shader, ajustado rente ao corpo do lutador (rotSpeed=0)
      const outerCol = new THREE.Mesh(buildOpenFlameColumnGeometry("god", 1.02 * widthScale, 1.02 * heightScale), shellOuter);
      const midCol = new THREE.Mesh(buildOpenFlameColumnGeometry("god", 0.88 * widthScale, 0.94 * heightScale), shellMid);
      const innerCol = new THREE.Mesh(buildOpenFlameColumnGeometry("god", 0.74 * widthScale, 0.85 * heightScale), shellInner);
      auraRoot.add(outerCol, midCol, innerCol);
      auraRoot.userData.animatedMeshes.push(
        { mesh: outerCol, rotSpeed: 0.0, pulseSpeed: 3.4, baseScale: 1.0 },
        { mesh: midCol, rotSpeed: 0.0, pulseSpeed: 4.2, baseScale: 1.0 },
        { mesh: innerCol, rotSpeed: 0.0, pulseSpeed: 5.0, baseScale: 1.0 }
      );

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
      const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(30.0, 30.0), groundMat);
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.position.y = 0.18;
      auraRoot.add(groundMesh);
    } else {
      // Estilo DragonMineZ 2.2.1 Aura3DRenderer — 2 cascas 3D volumétricas (`aura_god.fsh` / `aura_sparking.fsh` + NoiseTex) + chão procedural
      const isSparkingVariant =
        dmzSubType.includes("sparking") ||
        formId.toLowerCase().includes("ssj2") ||
        formId.toLowerCase().includes("beast") ||
        formId.toLowerCase().includes("ego");
      const dmzMode = isSparkingVariant ? "sparking" : "god";

      const dmzOuterMat = createDragonMineZAuraShaderMaterial(dmzMode, colorObj, {
        secondaryColor: secColorObj,
        layer: 1.0,
        rimAlpha: 0.88,
        hollow: dmzSubType.includes("smooth") ? 0.35 : 0.0,
        speed: styleSpeed,
      });
      const dmzInnerMat = createDragonMineZAuraShaderMaterial(dmzMode, coreDefaultObj, {
        secondaryColor: colorObj,
        layer: 0.0,
        rimAlpha: 0.68,
        hollow: 0.15,
        speed: styleSpeed * 1.25,
      });
      auraRoot.userData.animatedMaterials.push(dmzOuterMat, dmzInnerMat);

      const outerCol = new THREE.Mesh(buildOpenFlameColumnGeometry(dmzMode, 1.02, 1.00), dmzOuterMat);
      const innerCol = new THREE.Mesh(buildOpenFlameColumnGeometry("god", 0.84, 0.90), dmzInnerMat);
      auraRoot.add(outerCol, innerCol);
      auraRoot.userData.animatedMeshes.push(
        { mesh: outerCol, rotSpeed: 0.0, pulseSpeed: 3.6, baseScale: 1.0 },
        { mesh: innerCol, rotSpeed: 0.0, pulseSpeed: 4.4, baseScale: 1.0 }
      );

      // Brilho de solo 100% procedural (vfx_ground.fsh — zero PNG 2D girando)
      const dmzGroundMat = createUltraGroundShaderMaterial(colorObj, coreDefaultObj, {
        glow: 0.72,
        ringRadius: 0.42,
        ringStrength: 0.65,
        pulse: 0.85,
        crack: 0.0,
        swirl: 0.45,
        cover: 0.62,
      });
      auraRoot.userData.animatedMaterials.push(dmzGroundMat);
      const dmzGroundMesh = new THREE.Mesh(new THREE.PlaneGeometry(28.0, 28.0), dmzGroundMat);
      dmzGroundMesh.rotation.x = -Math.PI / 2;
      dmzGroundMesh.position.y = 0.18;
      auraRoot.add(dmzGroundMesh);
    }

    // Raios Elétricos 3D reais (`au3d_ribbon.fsh` — faíscas curtas, finas e ramificadas rente à silhueta)
    if (hasLightning) {
      buildAu3dLightningArcs(auraRoot, lightColorObj, lightningDensity, 7.8, 32.0);
    }

    auraRoot.scale.set(auraSizeScale, auraSizeScale, auraSizeScale);
    return auraRoot;
  }

  /**
   * Constrói o efeito oficial `SolarisSmokeRenderer` + shader `solaris_smoke.fsh` (DragonMineZ 2.2.1):
   * colar celestial dourado ao redor do pescoço/ombros, pluma direita, mecha esquerda e anéis/chamas nos pulsos e tornozelos.
   */
  function createSolarisSmokeMaterial() {
    const colorChunk = getOutputColorShaderChunk();
    const vert = [
      "attribute vec4 aInfo;",
      "varying vec2 vUv;",
      "varying vec4 vInfo;",
      "void main() {",
      "  vUv = uv;",
      "  vInfo = aInfo;",
      "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
      "}",
    ].join("\n");

    const fragLines = [
      "varying vec2 vUv;",
      "varying vec4 vInfo;",
      "uniform float uTime;",
      "const float RADIUS_SCALE = 8.0;",
      "const float WARP_FREQ = 0.22;",
      "const float WARP_AMOUNT = 2.2;",
      "const float WARP_SPEED = 0.7;",
      "const float PUFF_FREQ = 0.55;",
      "const float PUFF_AMOUNT = 0.45;",
      "const float PUFF_SPEED = 1.4;",
      "const float END_FADE = 0.12;",
      "const float CURL_SPACING = 9.0;",
      "const float CURL_SIZE = 0.5;",
      "const float CURL_TURNS = 1.7;",
      "const float CURL_WIDTH = 0.09;",
      "const float CURL_SPIN = 0.8;",
      "const vec2 LIGHT_OFFSET = vec2(-0.55, 0.75);",
      "const vec3 OUTLINE = vec3(0.788, 0.584, 0.282);",
      "const vec3 DEEP = vec3(0.922, 0.780, 0.486);",
      "const vec3 SHADOW = vec3(0.965, 0.902, 0.737);",
      "const vec3 LIGHT = vec3(1.0, 0.992, 0.957);",
      "const vec3 CURL = vec3(0.878, 0.741, 0.471);",
      "float sHash(vec2 p) {",
      "  p = fract(p * vec2(123.34, 456.21));",
      "  p += dot(p, p + 45.32);",
      "  return fract(p.x * p.y);",
      "}",
      "float sNoise(vec2 p) {",
      "  vec2 i = floor(p); vec2 f = fract(p);",
      "  vec2 s = f * f * (3.0 - 2.0 * f);",
      "  float a = sHash(i), b = sHash(i + vec2(1.0, 0.0)), c = sHash(i + vec2(0.0, 1.0)), d = sHash(i + vec2(1.0, 1.0));",
      "  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);",
      "}",
      "float sFbm(vec2 p) {",
      "  float v = 0.0; float amp = 0.5;",
      "  for (int i = 0; i < 3; i++) { v += sNoise(p) * amp; p *= 2.03; amp *= 0.5; }",
      "  return v;",
      "}",
      "float sBillow(vec2 p) {",
      "  float v = 0.0; float amp = 0.6;",
      "  for (int i = 0; i < 2; i++) { v += (1.0 - abs(2.0 * sNoise(p) - 1.0)) * amp; p *= 2.1; amp *= 0.4; }",
      "  return v;",
      "}",
      "float sField(vec2 uv, float radius, float along, float closed, float seed, float t) {",
      "  vec2 q = vec2(uv.x, uv.y * radius) + seed * 17.0;",
      "  vec2 warp = vec2(sFbm(q * WARP_FREQ + vec2(3.1, -t * WARP_SPEED)), sFbm(q * WARP_FREQ + vec2(-7.7, 5.0 - t * WARP_SPEED))) - 0.5;",
      "  float v = uv.y + warp.y * WARP_AMOUNT / radius;",
      "  float base = 1.0 - abs(v);",
      "  if (closed < 0.5) {",
      "    base -= (1.0 - smoothstep(0.0, END_FADE, along)) * 1.2;",
      "    base -= smoothstep(1.0 - END_FADE, 1.0, along) * 1.2;",
      "  }",
      "  float puff = sBillow(vec2(q.x - t * PUFF_SPEED, q.y) * PUFF_FREQ + warp);",
      "  return base + (puff - 0.55) * PUFF_AMOUNT;",
      "}",
      "bool sCurl(vec2 uv, float radius, float t) {",
      "  if (radius < 1.1) return false;",
      "  float cell = floor(uv.x / CURL_SPACING);",
      "  vec2 c = vec2((cell + 0.5) * CURL_SPACING, 0.0);",
      "  vec2 d = vec2(uv.x - c.x, uv.y * radius);",
      "  float size = radius * CURL_SIZE;",
      "  float rr = length(d);",
      "  if (rr > size || rr < 0.12) return false;",
      "  float k = size / (6.28318530718 * CURL_TURNS);",
      "  float th = mod(atan(d.y, d.x) + 3.14159265 + t * CURL_SPIN, 6.28318530718);",
      "  for (int n = 0; n < 3; n++) {",
      "    if (abs(rr - k * (th + 6.28318530718 * float(n))) < CURL_WIDTH) return true;",
      "  }",
      "  return false;",
      "}",
      "void main() {",
      "  float radius = max(vInfo.r * RADIUS_SCALE, 0.2);",
      "  float seed = vInfo.g;",
      "  float along = vInfo.b;",
      "  float closed = vInfo.a;",
      "  float t = uTime * 1.85;",
      "  float val = sField(vUv, radius, along, closed, seed, t);",
      "  if (val <= 0.0) discard;",
      "  vec3 col;",
      "  if (val < 0.085) {",
      "    col = OUTLINE;",
      "  } else {",
      "    vec2 lightUv = vUv + vec2(LIGHT_OFFSET.x, LIGHT_OFFSET.y / radius);",
      "    float facing = val - sField(lightUv, radius, along, closed, seed, t);",
      "    if (val > 0.18 && sCurl(vUv, radius, t)) col = CURL;",
      "    else if (facing < -0.2 && val < 0.22) col = DEEP;",
      "    else if (facing < -0.09) col = SHADOW;",
      "    else col = LIGHT;",
      "  }",
      "  vec3 linCol = pow(max(col, vec3(0.0)), vec3(2.2));",
      "  gl_FragColor = vec4(linCol, 0.96);",
      "  #include <tonemapping_fragment>",
    ];
    if (colorChunk) fragLines.push("  " + colorChunk);
    fragLines.push("}");

    return new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0.0 } },
      vertexShader: vert,
      fragmentShader: fragLines.join("\n"),
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
  }

  function buildSolarisSmokeGroup() {
    if (!window.THREE) return null;
    const grp = new THREE.Group();
    grp.name = "solaris_smoke_fx";
    const mat = createSolarisSmokeMaterial();
    grp.userData.shaderMaterials = [mat];

    const RIBBON_MARGIN = 1.6;
    const RADIUS_SCALE = 8.0;

    function buildCrossRibbonMesh(pts, radii, closed, seed) {
      const n = pts.length;
      if (n < 2) return null;
      const segs = closed ? n : n - 1;
      // Calcula distância acumulada ao longo da curva
      const dists = [0.0];
      let totalDist = 0.0;
      for (let i = 1; i <= segs; i++) {
        const a = pts[i - 1];
        const b = pts[i % n];
        totalDist += a.distanceTo(b);
        dists.push(totalDist);
      }
      totalDist = Math.max(0.001, totalDist);

      const positions = [];
      const uvs = [];
      const infos = [];
      const indices = [];
      let vCursor = 0;

      // Gera 2 faixas ortogonais cruzadas ao longo do caminho (volumetria 360° sem desaparecer de lado)
      for (let planeIdx = 0; planeIdx < 2; planeIdx++) {
        const startCursor = vCursor;
        for (let i = 0; i <= segs; i++) {
          const idx = i % n;
          const prev = pts[(idx - 1 + n) % n];
          const curr = pts[idx];
          const next = pts[(idx + 1) % n];
          const tang = closed
            ? next.clone().sub(prev)
            : (i === 0 ? next.clone().sub(curr) : i === segs ? curr.clone().sub(prev) : next.clone().sub(prev));
          if (tang.lengthSq() < 1e-6) tang.set(0, 1, 0);
          else tang.normalize();

          const refUp = Math.abs(tang.y) > 0.88 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
          const sideA = new THREE.Vector3().crossVectors(tang, refUp).normalize();
          const sideB = new THREE.Vector3().crossVectors(tang, sideA).normalize();
          const dir = planeIdx === 0 ? sideA : sideB;

          const rad = radii[idx];
          const halfW = rad * RIBBON_MARGIN;
          const pPos = curr.clone().addScaledVector(dir, halfW);
          const pNeg = curr.clone().addScaledVector(dir, -halfW);
          const arcU = dists[i];
          const along = closed ? 0.5 : (dists[i] / totalDist);
          const radEnc = Math.min(1.0, rad / RADIUS_SCALE);

          positions.push(pNeg.x, pNeg.y, pNeg.z, pPos.x, pPos.y, pPos.z);
          uvs.push(arcU, -RIBBON_MARGIN, arcU, RIBBON_MARGIN);
          infos.push(radEnc, seed, along, closed ? 1.0 : 0.0, radEnc, seed, along, closed ? 1.0 : 0.0);
          vCursor += 2;
        }
        for (let i = 0; i < segs; i++) {
          const a = startCursor + i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          indices.push(a, b, c, b, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute("aInfo", new THREE.Float32BufferAttribute(infos, 4));
      geo.setIndex(indices);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      return mesh;
    }

    function sampleCurve(rawPts, rStart, rEnd, samples, seed) {
      const vecs = rawPts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(vecs);
      const sampled = curve.getPoints(samples);
      const radii = sampled.map((_, idx) => rStart + (rEnd - rStart) * (idx / Math.max(1, samples)));
      return buildCrossRibbonMesh(sampled, radii, false, seed);
    }

    // 1. Colar celestial (SolarisSmokeRenderer.collar)
    const collarPts = [];
    const collarRadii = [];
    const COLLAR_SAMPLES = 48;
    for (let i = 0; i < COLLAR_SAMPLES; i++) {
      const a = Math.PI * 0.5 + (Math.PI * 2.0 * i) / COLLAR_SAMPLES;
      collarPts.push(new THREE.Vector3(Math.cos(a) * 7.0, 24.6, 0.5 + Math.sin(a) * 4.2));
      collarRadii.push(2.0 * (1.0 + 0.5 * Math.abs(Math.cos(a))));
    }
    const collarMesh = buildCrossRibbonMesh(collarPts, collarRadii, true, 0.11);
    if (collarMesh) grp.add(collarMesh);

    // 2. Pluma direita alta (SolarisSmokeRenderer.PLUME)
    const plumeMesh = sampleCurve(
      [
        [4.5, 25.0, 2.0],
        [8.5, 28.5, 4.0],
        [10.5, 33.0, 5.0],
        [8.5, 37.5, 5.5],
        [9.5, 41.5, 6.0],
        [13.5, 43.0, 6.0],
        [15.5, 40.0, 6.0],
        [13.5, 38.5, 6.0],
      ],
      3.0,
      1.4,
      44,
      0.42
    );
    if (plumeMesh) grp.add(plumeMesh);

    // 3. Mecha esquerda ascendente (SolarisSmokeRenderer.WISP)
    const wispMesh = sampleCurve(
      [
        [-4.5, 25.0, 2.0],
        [-9.0, 27.5, 3.5],
        [-10.5, 31.0, 4.0],
        [-9.0, 33.5, 4.5],
      ],
      2.0,
      1.0,
      28,
      0.68
    );
    if (wispMesh) grp.add(wispMesh);

    // 4. Anéis & chamas nos pulsos e tornozelos (SolarisSmokeRenderer.renderWrist)
    const limbSpecs = [
      { cx: 6.0, cy: 13.4, cz: 0.0, rx: 2.9, rz: 2.9, dir: 1, seed: 0.24 },
      { cx: -6.0, cy: 13.4, cz: 0.0, rx: 2.9, rz: 2.9, dir: -1, seed: 0.82 },
      { cx: 1.9, cy: 1.4, cz: 0.0, rx: 2.7, rz: 2.7, dir: 1, seed: 0.37 },
      { cx: -1.9, cy: 1.4, cz: 0.0, rx: 2.7, rz: 2.7, dir: -1, seed: 0.91 },
    ];
    limbSpecs.forEach((ls) => {
      const rPts = [];
      const rRads = [];
      for (let i = 0; i < 24; i++) {
        const a = (Math.PI * 2.0 * i) / 24;
        rPts.push(new THREE.Vector3(ls.cx + Math.cos(a) * ls.rx, ls.cy, ls.cz + Math.sin(a) * ls.rz));
        rRads.push(1.15);
      }
      const rMesh = buildCrossRibbonMesh(rPts, rRads, true, ls.seed);
      if (rMesh) grp.add(rMesh);

      const tailMesh = sampleCurve(
        [
          [ls.cx + ls.dir * 2.2, ls.cy + 0.4, ls.cz],
          [ls.cx + ls.dir * 3.4, ls.cy + 2.2, ls.cz + 0.5],
          [ls.cx + ls.dir * 2.8, ls.cy + 4.2, ls.cz + 1.0],
          [ls.cx + ls.dir * 3.8, ls.cy + 5.8, ls.cz + 1.2],
        ],
        0.75,
        0.35,
        16,
        ls.seed + 0.19
      );
      if (tailMesh) grp.add(tailMesh);
    });

    return grp;
  }

  /**
   * Constrói o Halo Divino do Tempo oficial `TimeHaloRenderer` + shader `time_halo.fsh` (DragonMineZ 2.2.1)
   * para Glind — Time Power: Realm of Light (`glind/legendaryforms/timepower_realmoflight`).
   */
  function buildTimeHaloGroup() {
    if (!window.THREE) return null;
    const grp = new THREE.Group();
    grp.name = "time_halo_fx";
    const colorChunk = getOutputColorShaderChunk();

    const vert = [
      "varying vec2 vHalo;",
      "void main() {",
      "  vHalo = vec2(mix(-1.64, 1.64, uv.x), mix(-1.22, 1.46, uv.y));",
      "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
      "}",
    ].join("\n");

    const fragLines = [
      "varying vec2 vHalo;",
      "uniform float uTime;",
      "const float RING_INNER = 0.71;",
      "const float RING_OUTER = 0.87;",
      "const float TOOTH_OUTER = 1.0;",
      "const float TOOTH_COUNT = 10.0;",
      "const float TOOTH_HALF = 0.15;",
      "const float TOOTH_ROUND = 0.012;",
      "const float TOOTH_SINK = 0.06;",
      "const float TOOTH_PHASE = 1.5707963;",
      "const vec2 ARM_DIR = vec2(0.7431448, 0.6691306);",
      "const float ARM_LENGTH = 1.85;",
      "const float ARM_HALF = 0.105;",
      "const float ARM_TAPER_START = 0.86;",
      "const float ARM_TAPER_CURVE = 1.15;",
      "const float STEM_HALF = 0.09;",
      "const float STEM_BOTTOM = -0.82;",
      "const float WOBBLE_FREQ = 3.2;",
      "const float WOBBLE_AMOUNT = 0.022;",
      "const float WOBBLE_RISE = 0.35;",
      "const vec2 LICK_FREQ = vec2(2.1, 1.2);",
      "const float LICK_LIFT = 0.03;",
      "const float LICK_RISE = 0.55;",
      "const float RIM_WIDTH = 0.048;",
      "const float RIM_KEEP = 0.78;",
      "const float CORE_FADE = 0.05;",
      "const float GLOW_FALLOFF = 0.075;",
      "const float GLOW_REACH = 0.24;",
      "const float GLOW_STRENGTH = 0.82;",
      "const float BEVEL_WIDTH = 0.05;",
      "const float BEVEL_TILT = 1.6;",
      "const vec3 BEVEL_LIGHT = vec3(-0.45, 0.7, 0.55);",
      "const vec3 CORE_COL = vec3(1.0, 0.980, 0.851);",
      "const vec3 EDGE_COL = vec3(1.0, 0.949, 0.604);",
      "const vec3 RIM_COL = vec3(1.0, 0.933, 0.420);",
      "const vec3 GLOW_COL = vec3(1.0, 0.902, 0.302);",
      "float tHash(vec2 p) {",
      "  vec3 p3 = fract(vec3(p.xyx) * 0.1031);",
      "  p3 += dot(p3, p3.yzx + 33.33);",
      "  return fract((p3.x + p3.y) * p3.z);",
      "}",
      "float tNoise(vec2 p) {",
      "  vec2 i = floor(p); vec2 f = fract(p);",
      "  vec2 u = f * f * (3.0 - 2.0 * f);",
      "  return mix(mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x), mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x), u.y);",
      "}",
      "float sdBox2(vec2 p, vec2 b) {",
      "  vec2 q = abs(p) - b;",
      "  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);",
      "}",
      "float sdGear(vec2 p) {",
      "  float r = length(p);",
      "  float ring = abs(r - 0.5 * (RING_INNER + RING_OUTER)) - 0.5 * (RING_OUTER - RING_INNER);",
      "  float sector = 6.2831853 / TOOTH_COUNT;",
      "  float angle = TOOTH_PHASE + floor((atan(p.y, p.x) - TOOTH_PHASE) / sector + 0.5) * sector;",
      "  vec2 q = vec2(cos(angle) * p.x + sin(angle) * p.y, cos(angle) * p.y - sin(angle) * p.x);",
      "  float base = RING_OUTER - TOOTH_SINK;",
      "  vec2 extent = vec2(0.5 * (TOOTH_OUTER - base), TOOTH_HALF) - TOOTH_ROUND;",
      "  float tooth = sdBox2(q - vec2(0.5 * (base + TOOTH_OUTER), 0.0), extent) - TOOTH_ROUND;",
      "  return min(ring, tooth);",
      "}",
      "float sdArm(vec2 p) {",
      "  vec2 w = vec2(abs(p.x), p.y);",
      "  float s = clamp(dot(w, ARM_DIR), 0.0, ARM_LENGTH);",
      "  float t = clamp((s - ARM_TAPER_START) / (ARM_LENGTH - ARM_TAPER_START), 0.0, 1.0);",
      "  return length(w - ARM_DIR * s) - ARM_HALF * pow(1.0 - t, ARM_TAPER_CURVE);",
      "}",
      "float sdStem(vec2 p) {",
      "  return sdBox2(p - vec2(0.0, 0.5 * STEM_BOTTOM), vec2(STEM_HALF, -0.5 * STEM_BOTTOM));",
      "}",
      "float sdHalo(vec2 p) {",
      "  return min(sdGear(p), min(sdArm(p), sdStem(p)));",
      "}",
      "void main() {",
      "  vec2 p = vHalo;",
      "  float d = sdHalo(p);",
      "  float aa = 0.012;",
      "  float core = 1.0 - smoothstep(-aa, aa, d);",
      "  vec2 q = p * WOBBLE_FREQ - vec2(0.0, uTime * WOBBLE_RISE);",
      "  vec2 wobble = vec2(tNoise(q), tNoise(q + vec2(5.2, 1.3))) - 0.5;",
      "  float lick = smoothstep(0.25, 0.85, tNoise(p * LICK_FREQ + vec2(11.0, -uTime * LICK_RISE)));",
      "  vec2 warp = wobble * 2.0 * WOBBLE_AMOUNT - vec2(0.0, lick * LICK_LIFT);",
      "  float dw = sdHalo(p + warp);",
      "  float rim = max((1.0 - smoothstep(0.0, RIM_WIDTH * 0.7, d)) * RIM_KEEP, 1.0 - smoothstep(0.0, RIM_WIDTH, dw));",
      "  rim = clamp(rim * (1.0 + 0.06 * sin(uTime * 2.3 + p.x * 3.0)), 0.0, 1.0);",
      "  float glow = exp(-max(dw, 0.0) / GLOW_FALLOFF) * (1.0 - smoothstep(GLOW_REACH * 0.55, GLOW_REACH, d));",
      "  glow *= GLOW_STRENGTH * (1.0 + 0.08 * sin(uTime * 1.7));",
      "  vec2 grad = vec2(sdHalo(p + vec2(0.004, 0.0)) - d, sdHalo(p + vec2(0.0, 0.004)) - d);",
      "  grad /= max(length(grad), 1.0e-5);",
      "  float plateau = clamp(-d / BEVEL_WIDTH, 0.0, 1.0);",
      "  vec3 n = normalize(vec3(grad * BEVEL_TILT * (1.0 - plateau), 1.0));",
      "  vec3 l = normalize(BEVEL_LIGHT);",
      "  float shade = clamp((dot(n, l) - l.z) * 2.2, -1.0, 1.0);",
      "  vec3 body = mix(EDGE_COL, CORE_COL, smoothstep(0.0, CORE_FADE, -d));",
      "  body = shade > 0.0 ? mix(body, vec3(1.0), shade * 0.55) : mix(body, RIM_COL, -shade * 0.7);",
      "  vec3 col = GLOW_COL * glow;",
      "  float alpha = glow;",
      "  col = RIM_COL * rim + col * (1.0 - rim);",
      "  alpha = rim + alpha * (1.0 - rim);",
      "  col = body * core + col * (1.0 - core);",
      "  alpha = core + alpha * (1.0 - core);",
      "  if (alpha < 0.005) discard;",
      "  vec3 linCol = pow(max(col / max(alpha, 1.0e-4), vec3(0.0)), vec3(2.2));",
      "  gl_FragColor = vec4(linCol, clamp(alpha, 0.0, 1.0));",
      "  #include <tonemapping_fragment>",
    ];
    if (colorChunk) fragLines.push("  " + colorChunk);
    fragLines.push("}");

    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0.0 } },
      vertexShader: vert,
      fragmentShader: fragLines.join("\n"),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    grp.userData.shaderMaterials = [mat];

    const HALO_SCALE = 13.65;
    const planeW = (1.64 - -1.64) * HALO_SCALE;
    const planeH = (1.46 - -1.22) * HALO_SCALE;
    const centerY = 26.5 + 0.5 * (1.46 + -1.22) * HALO_SCALE;
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH), mat);
    quad.position.set(0.0, centerY, 11.0);
    quad.frustumCulled = false;
    grp.add(quad);
    return grp;
  }

  /**
   * Aplica animações modulares (`sway`, `flap`, `bob`, `spin`, `flicker`, `spring`) de `form_parts_rules.json`
   * de forma ADITIVA sobre a rotação/posição base do .geo.json (nunca sobrescreve o ângulo das asas),
   * além de atualizar shaders embutidos no personagem (SolarisSmokeRenderer / TimeHaloRenderer).
   */
  function tickCharacterMotions(bodyGroup, elapsedSeconds) {
    if (!bodyGroup || !bodyGroup.userData) return;
    const t = typeof elapsedSeconds === "number" ? elapsedSeconds : performance.now() * 0.001;
    if (Array.isArray(bodyGroup.userData.shaderMaterials)) {
      const shList = bodyGroup.userData.shaderMaterials;
      for (let s = 0; s < shList.length; s++) {
        if (shList[s] && shList[s].uniforms && shList[s].uniforms.uTime) {
          shList[s].uniforms.uTime.value = t;
        }
      }
    }
    if (!Array.isArray(bodyGroup.userData.motionBindings)) return;
    const tick = t * 20.0;
    const bindings = bodyGroup.userData.motionBindings;
    for (let i = 0; i < bindings.length; i++) {
      const entry = bindings[i];
      const bone = entry.bone;
      if (!bone) continue;
      const baseRot = entry.baseRot || { x: 0, y: 0, z: 0 };
      const cmds = entry.cmds || [];
      for (let j = 0; j < cmds.length; j++) {
        const cmd = cmds[j];
        if (!Array.isArray(cmd) || cmd.length === 0) continue;
        const kind = String(cmd[0] || "");
        if (kind === "sway" && cmd.length >= 5) {
          // Formato form_parts_rules.json: ["sway", axis, restOffset, amp, speed, flightBias, phase]
          const axis = String(cmd[1] || "x");
          const rest = Number(cmd[2]) || 0.0;
          const amp = Number(cmd[3]) || 0.05;
          const speed = Number(cmd[4]) || 0.05;
          const phase = Number(cmd[6]) || 0.0;
          const delta = rest + Math.sin(tick * speed + phase) * amp;
          if (axis === "x") bone.rotation.x = baseRot.x + delta;
          else if (axis === "y") bone.rotation.y = baseRot.y + delta;
          else if (axis === "z") bone.rotation.z = baseRot.z + delta;
        } else if (kind === "flap" && cmd.length >= 3) {
          const amp = Number(cmd[1]) || 0.12;
          const speed = Number(cmd[2]) || 0.09;
          const sign = entry.isLeft ? -1.0 : 1.0;
          bone.rotation.y = baseRot.y + sign * Math.sin(tick * speed) * amp;
        } else if (kind === "spin" && cmd.length >= 3) {
          const axis = String(cmd[1] || "z");
          const rate = Number(cmd[2]) || 0.02;
          bone.rotation[axis] = (baseRot[axis] || 0) + ((tick * rate) % (Math.PI * 2.0));
        } else if (kind === "bob" && cmd.length >= 3) {
          const amp = Number(cmd[1]) || 0.3;
          const speed = Number(cmd[2]) || 0.06;
          bone.position.y = (entry.baseY || 0) + Math.sin(tick * speed) * amp;
        } else if (kind === "spring" && cmd.length >= 3) {
          const axis = typeof cmd[1] === "string" ? cmd[1] : "x";
          const phase = Number(cmd[cmd.length - 1]) || 0.0;
          const delta = Math.sin(tick * 0.055 + phase) * 0.04;
          if (axis === "x") bone.rotation.x = baseRot.x + delta;
          else if (axis === "y") bone.rotation.y = baseRot.y + delta;
          else if (axis === "z") bone.rotation.z = baseRot.z + delta;
        } else if (kind === "flicker" && cmd.length >= 3) {
          const amp = Math.min(0.12, Number(cmd[1]) || 0.04);
          const speed = Number(cmd[2]) || 0.3;
          const sc = 1.0 + Math.sin(tick * speed) * amp;
          bone.scale.set(sc, sc, sc);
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
        if (m.uniforms.uSpeed && m.uniforms.uTex && !m.uniforms.uDeep && !m.uniforms.uNoiseTex && !m.uniforms.uSeed) {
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
      if (mt.isTongue) {
        const span = mt.maxY || 32.0;
        const y = (mt.phase * span + t * mt.speed) % span;
        const life = y / span;
        const ang = (mt.baseAngle || 0) + Math.sin(t * 1.4 + mt.phase * 6.28) * 0.12;
        const r = (mt.radius || 10.5) * (1.06 - life * 0.22);
        mt.sprite.position.set(Math.cos(ang) * r, y - 1.5, Math.sin(ang) * r * 0.9);
        mt.sprite.rotation.y = -ang + Math.PI / 2;
        if (mt.sprite.material && mt.sprite.material.uniforms && mt.sprite.material.uniforms.uAlpha) {
          mt.sprite.material.uniforms.uAlpha.value = Math.sin(life * Math.PI) * 0.52;
        }
        return;
      }
      const y = (mt.phase + t * mt.speed) % 36.0;
      const life = y / 36.0;
      const spiral = mt.angle + t * 0.7;
      const r = mt.radius * (1.0 - life * 0.25);
      mt.sprite.position.set(Math.cos(spiral) * r, y - 0.5, Math.sin(spiral) * r);
      if (mt.mat) mt.mat.opacity = Math.sin(life * Math.PI) * 0.72;
    });

    if (Array.isArray(auraRoot.userData.lightningBolts) && auraRoot.userData.lightningBolts.length > 0) {
      const bolts = auraRoot.userData.lightningBolts;
      for (let bi = 0; bi < bolts.length; bi++) {
        const b = bolts[bi];
        const slot = Math.floor(t * 7.5 + b.seed * 19.0);
        if (slot !== b.lastSlot) {
          b.lastSlot = slot;
          const h1 = Math.abs(Math.sin(slot * 12.9898 + b.seed * 78.233) * 43758.5453) % 1.0;
          const isOn = h1 > b.duty;
          b.mesh.visible = isOn;
          if (isOn) {
            const h2 = Math.abs(Math.sin(slot * 39.346 + b.seed * 11.135) * 19341.123) % 1.0;
            const h3 = Math.abs(Math.sin(slot * 73.156 + b.seed * 52.235) * 28411.771) % 1.0;
            b.mesh.rotation.y = (h2 - 0.5) * 1.45;
            b.mesh.position.y = (h3 - 0.5) * 3.8;
            if (b.mat && b.mat.uniforms && b.mat.uniforms.uIntensity) {
              b.mat.uniforms.uIntensity.value = 0.72 + 0.36 * h1;
            }
          }
        }
      }
    } else if (auraRoot.userData.sparkGroup) {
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
    const cleanGroup = String(formGroup || "")
      .toLowerCase()
      .split("/")
      .slice(-1)[0]
      .replace(/\.json$/i, "");
    const cleanFormId = String(formId || "").toLowerCase();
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

    let def =
      tryKeys(raceSlug + "/" + cleanGroup + "/" + cleanFormId) ||
      tryKeys(raceSlug + "/" + formGroup + "/" + cleanFormId);

    // Formas Universais/Stack com kits dedicados (devem ter prioridade sobre `<race>/base/base`)
    if (!def && (cleanGroup === "jjk_sukuna" || cleanGroup === "sukuna")) {
      const sukunaKey = "jjk/sukuna/" + (cleanFormId || "vessel");
      def = tryKeys(sukunaKey) || fpForms[sukunaKey] || tryKeys("jjk/sukuna/vessel") || null;
    }

    // Máscaras Visored universais (visoredmask/l1..l4 -> bleach_visored_kit em form_parts_rules.json)
    if (!def && cleanGroup === "visoredmask") {
      const visMap = {
        l1: "soulreaper/maskkit/skull_l1",
        l2: "soulreaper/maskkit/hooded_l2_round",
        l3: "soulreaper/maskkit/skull_l3",
        l4: "soulreaper/maskkit/skull_l4_full",
      };
      const vk = visMap[cleanFormId] || "soulreaper/maskkit/skull_l1";
      def = tryKeys(vk) || fpForms[vk] || null;
    }

    if (!def) {
      def = tryKeys(raceSlug + "/base/base");
    }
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
    const formId = String(opts.formId || "").toLowerCase();
    const formGroup = String(opts.formGroup || "").toLowerCase();
    const univSpec = resolveUniversalPreviewSpec(opts.race, formGroup, formId);
    const raceSlug = univSpec.race;
    const hairType = String(opts.hairType || univSpec.defaultHairType || "base").toLowerCase();
    const raceCfg = RACE_MODEL_MAP[raceSlug] || RACE_MODEL_MAP.saiyan;
    const hairColor = opts.hairColor || raceCfg.defaultHairColor || "#0E1016";
    const modelType = String(opts.modelType || (opts.bodyType && !/^\d+$/.test(String(opts.bodyType)) ? opts.bodyType : "player") || "player").toLowerCase();
    const effectiveCustomModel = String(
      opts.customModel !== undefined && opts.customModel !== null && opts.customModel !== ""
        ? opts.customModel
        : (univSpec.defaultCustomModel || raceCfg.customModel || "")
    ).trim();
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

    const fpHasTailPart = Boolean(
      fpDef &&
      Array.isArray(fpDef.parts) &&
      fpDef.parts.some((p) => /tail/i.test(String(p)))
    );
    const showTail =
      opts.hasTail === false || fpHasTailPart
        ? false
        : Boolean(
            raceCfg.tail ||
            (entityOverride && entityOverride.tail) ||
            formId.includes("ssj4") ||
            formId.includes("ssj5") ||
            formId.includes("supersaiyan5") ||
            formId.includes("oozaru") ||
            opts.hasTail === true
          );
    const hideAngelRing = raceSlug === "angel" && formGroup.includes("severedforms");

    // Cauda Saiyan/Tuffle/SSJ4/SSJ5 usa overlays/tail_fur.png (16x16) em vez do pixel cinza (12,18) do bodytype
    const isHumanSaiyanGeo =
      bodyPath.endsWith("human.geo.json") ||
      bodyPath.endsWith("human_slim.geo.json") ||
      bodyPath.includes("hbuffed");
    const isSsj4Or5Tail = Boolean(
      (entityOverride && entityOverride.isSsj4Fur) ||
      formId.includes("ssj4") ||
      formId.includes("supersaiyan4") ||
      formId.includes("ssj5") ||
      formId.includes("supersaiyan5") ||
      formId.includes("oozaru")
    );
    let tailMat = null;
    if (showTail && isHumanSaiyanGeo && (raceSlug === "saiyan" || raceSlug === "tuffle" || isSsj4Or5Tail)) {
      const tailFurTex = loadTextureCached("overlays/tail_fur.png", false);
      if (tailFurTex) {
        tailFurTex.wrapS = THREE.RepeatWrapping;
        tailFurTex.wrapT = THREE.RepeatWrapping;
        tailFurTex.needsUpdate = true;
      }
      const b1Low = String(opts.bodyColor1 || opts.skinColor || "#FFD3C9").toLowerCase();
      const b2Low = String(opts.bodyColor2 || "").toLowerCase();
      const hasCustomNonSkinTailColor = Boolean(b2Low && b2Low !== b1Low && b2Low !== "#ffd3c9" && b2Low !== "#572117" && b2Low !== "#ffffff");
      const tailHex = opts.furUsesHairColor
        ? hairColor
        : isSsj4Or5Tail
          ? (opts.bodyColor2 || (formId.includes("ssj5") || formId.includes("supersaiyan5") ? "#A9ADB8" : formId.includes("golden") ? "#FFD700" : "#9D1E31"))
          : (hasCustomNonSkinTailColor ? opts.bodyColor2 : "#7A3B20");
      const linearTailCol = makeLinearColor(tailHex, "#7A3B20");
      tailMat = new THREE.MeshStandardMaterial({
        map: tailFurTex || null,
        color: linearTailCol,
        emissive: linearTailCol.clone(),
        emissiveIntensity: hexPerceivedLuma(tailHex) > 0.25 ? 0.10 : 0.0,
        roughness: 0.78,
        metalness: 0.02,
      });
    }

    const bodyGroup = bodyGeoJson
      ? buildBedrockGeoGroup(bodyGeoJson, bodyMat, {
          hideTail: !showTail,
          hideAngelRing: hideAngelRing,
          tailMaterial: tailMat,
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
            color: rpImg ? 0xffffff : makeLinearColor(rpHex, "#F2C6A0"),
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

            const linearTint = makeLinearColor(tintHex, "#FFFFFF");
            const matOpts = {
              map: fpTex,
              color: linearTint,
              transparent: true,
              alphaTest: 0.05,
              roughness: 0.62,
              metalness: 0.04,
              side: THREE.DoubleSide,
            };
            if (isEmissive) {
              matOpts.color = linearTint.clone().multiplyScalar(0.55);
              matOpts.emissive = linearTint.clone();
              matOpts.emissiveMap = fpTex;
              matOpts.emissiveIntensity = 0.75;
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
                      baseRot: { x: bGrp.rotation.x, y: bGrp.rotation.y, z: bGrp.rotation.z },
                      isLeft: String(bName || "").toLowerCase().includes("@l"),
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

    // 4. Outline Shader (FormData.outlineShader — contorno luminoso limpo apenas nos ossos sólidos do corpo, sem caixas *_layer ou cauda estática)
    const olCfg = opts.outlineShader && typeof opts.outlineShader === "object" ? opts.outlineShader : null;
    if (bodyGroup && olCfg && olCfg.enabled) {
      const olColor = makeLinearColor(olCfg.primaryColor || opts.auraColor || "#FFFFFF", "#FFFFFF");
      const olThick = Math.max(0.4, Math.min(2.2, Number(olCfg.outlineThickness || 1.0)));
      const olScale = 1.0 + 0.014 * olThick;
      const olMat = new THREE.MeshBasicMaterial({
        color: olColor,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const olGroup = bodyGeoJson
        ? buildBedrockGeoGroup(bodyGeoJson, olMat, {
            hideTail: true,
            hideAngelRing: hideAngelRing,
            noShadow: true,
            boneFilter: (name) => !String(name || "").toLowerCase().endsWith("_layer"),
          })
        : null;
      if (olGroup) {
        applyBodyProportionOverride(olGroup, modelType, bodyPath);
        olGroup.scale.set(olScale, 1.0 + 0.01 * olThick, olScale);
        bodyGroup.add(olGroup);
      }
    }

    // 5. Efeitos exclusivos do DragonMineZ 2.2.1 ligados ao corpo (SolarisSmokeRenderer & Glind TimeHaloRenderer)
    if (bodyGroup) {
      if (!Array.isArray(bodyGroup.userData.shaderMaterials)) {
        bodyGroup.userData.shaderMaterials = [];
      }
      if (formId === "solaris") {
        const solarisFx = buildSolarisSmokeGroup();
        if (solarisFx) {
          bodyGroup.add(solarisFx);
          if (Array.isArray(solarisFx.userData.shaderMaterials)) {
            bodyGroup.userData.shaderMaterials.push(...solarisFx.userData.shaderMaterials);
          }
        }
      }
      if (formId === "timepower_realmoflight" || (raceSlug === "glind" && formId.includes("realmoflight"))) {
        const timeHaloFx = buildTimeHaloGroup();
        if (timeHaloFx) {
          bodyGroup.add(timeHaloFx);
          if (Array.isArray(timeHaloFx.userData.shaderMaterials)) {
            bodyGroup.userData.shaderMaterials.push(...timeHaloFx.userData.shaderMaterials);
          }
        }
      }
    }

    return {
      group: bodyGroup,
      bodyGroup: bodyGroup,
      hairGroup: hairGroup,
      bodyMaterial: bodyMat,
      skinTexture: compositeTex,
      bodyPath: bodyPath,
    };
  }

  /**
   * Constrói um sistema de Aura 3D interativo dirigido 100% pelos 19 parâmetros nativos
   * de `character.json -> aura3DStyle` do DragonMineZ 2.2.1 (atualizável em 60 FPS sem reconstruir geometria).
   */
  function _readAuraStyleParams(auraColorHex, styleObj) {
    const s = (styleObj && typeof styleObj === "object") ? styleObj : {};
    const sz = Array.isArray(s.size) && s.size.length >= 3 ? s.size : [1.1, 1.17, 1.02];
    const baseHex = /^#[0-9A-Fa-f]{6}$/.test(String(auraColorHex || "").trim()) ? String(auraColorHex).trim() : "#38BDF8";
    const pickCol = (hexVal, fallbackHex) => {
      const clean = String(hexVal || "").trim();
      return makeLinearColor(/^#[0-9A-Fa-f]{6}$/.test(clean) ? clean : fallbackHex);
    };
    const baseCol = makeLinearColor(baseHex);
    const coreCol = String(s.coreColor || "").trim()
      ? pickCol(s.coreColor, baseHex)
      : baseCol.clone().lerp(new THREE.Color(1, 1, 1), 0.55);
    const rimCol = pickCol(s.rimColor, baseHex);
    const noiseCol = String(s.noiseColor || "").trim()
      ? pickCol(s.noiseColor, baseHex)
      : rimCol.clone().lerp(new THREE.Color(1, 1, 1), 0.25);
    const secondCol = String(s.secondBorderColor || "").trim()
      ? pickCol(s.secondBorderColor, baseHex)
      : rimCol.clone().multiplyScalar(0.7);
    return {
      sizeX: Math.max(0.3, Math.min(4.0, Number(sz[0] ?? 1.1) || 1.1)),
      sizeY: Math.max(0.3, Math.min(4.0, Number(sz[1] ?? 1.17) || 1.17)),
      sizeZ: Math.max(0.3, Math.min(4.0, Number(sz[2] ?? 1.02) || 1.02)),
      flamePeaks: Math.max(1, Math.min(48, Number(s.flamePeaks ?? 12) || 12)),
      waveFrequency: Math.max(0.1, Math.min(12.0, Number(s.waveFrequency ?? 2.0) || 2.0)),
      waveSpeed: Math.max(0.0, Math.min(20.0, Number(s.waveSpeed ?? 5.0))),
      waveAmplitude: Math.max(0.0, Math.min(3.5, Number(s.waveAmplitude ?? 0.75))),
      noiseDetail: Math.max(0.0, Math.min(2.0, Number(s.noiseDetail ?? 0.1))),
      upwardBias: Math.max(0.0, Math.min(2.0, Number(s.upwardBias ?? 0.54))),
      coreAlpha: Math.max(0.0, Math.min(1.0, Number(s.coreAlpha ?? 0.05))),
      rimAlpha: Math.max(0.0, Math.min(1.5, Number(s.rimAlpha ?? 1.0))),
      rimPower: Math.max(0.4, Math.min(12.0, Number(s.rimPower ?? 4.0) || 4.0)),
      rimThreshold: Math.max(0.0, Math.min(0.95, Number(s.rimThreshold ?? 0.05))),
      bloomIntensity: Math.max(0.0, Math.min(3.5, Number(s.bloomIntensity ?? 1.0))),
      bandStart: Math.max(0.0, Math.min(1.0, Number(s.bandStart ?? 0.5))),
      spikeDensity: Math.max(0, Math.min(96, Number(s.spikeDensity ?? 32))),
      spikeBurstRate: Math.max(0.0, Math.min(12.0, Number(s.spikeBurstRate ?? 3.0))),
      spikeRarity: Math.max(0.4, Math.min(12.0, Number(s.spikeRarity ?? 3.0) || 3.0)),
      baseCol,
      coreCol,
      rimCol,
      noiseCol,
      secondCol,
    };
  }

  function updateCustomAura3DUniforms(auraGroup, auraColorHex, styleObj) {
    if (!auraGroup || !auraGroup.userData || !auraGroup.userData.customAuraUniforms) return;
    const p = _readAuraStyleParams(auraColorHex, styleObj);
    const u = auraGroup.userData.customAuraUniforms;
    u.uFlamePeaks.value = p.flamePeaks;
    u.uWaveFreq.value = p.waveFrequency;
    u.uWaveSpeed.value = p.waveSpeed;
    u.uWaveAmp.value = p.waveAmplitude;
    u.uNoiseDetail.value = p.noiseDetail;
    u.uUpwardBias.value = p.upwardBias;
    u.uCoreAlpha.value = p.coreAlpha;
    u.uRimAlpha.value = p.rimAlpha;
    u.uRimPower.value = p.rimPower;
    u.uRimThreshold.value = p.rimThreshold;
    u.uBloom.value = p.bloomIntensity;
    u.uBandStart.value = p.bandStart;
    u.uSpikeDensity.value = p.spikeDensity;
    u.uSpikeBurst.value = p.spikeBurstRate;
    u.uSpikeRarity.value = p.spikeRarity;
    u.uBaseColor.value.copy(p.baseCol);
    u.uCoreColor.value.copy(p.coreCol);
    u.uRimColor.value.copy(p.rimCol);
    u.uNoiseColor.value.copy(p.noiseCol);
    u.uSecondBorderColor.value.copy(p.secondCol);
    if (auraGroup.userData.shellRoot) {
      auraGroup.userData.shellRoot.scale.set(p.sizeX / 1.1, p.sizeY / 1.17, p.sizeZ / 1.02);
    }
    if (auraGroup.userData.ringMesh && auraGroup.userData.ringMesh.material) {
      auraGroup.userData.ringMesh.material.color.copy(p.rimCol);
      auraGroup.userData.ringMesh.material.opacity = Math.min(0.85, 0.25 + p.bloomIntensity * 0.22);
      auraGroup.userData.ringMesh.scale.set(p.sizeX / 1.1, p.sizeZ / 1.02, 1.0);
    }
  }

  function buildCustomAura3DPreview(auraColorHex, styleObj) {
    if (!window.THREE) return null;
    const p = _readAuraStyleParams(auraColorHex, styleObj);
    const noiseTex = getAuraNoiseTexture();
    const sharedUniforms = {
      uTime: { value: 0.0 },
      uNoiseTex: { value: noiseTex },
      uFlamePeaks: { value: p.flamePeaks },
      uWaveFreq: { value: p.waveFrequency },
      uWaveSpeed: { value: p.waveSpeed },
      uWaveAmp: { value: p.waveAmplitude },
      uNoiseDetail: { value: p.noiseDetail },
      uUpwardBias: { value: p.upwardBias },
      uCoreAlpha: { value: p.coreAlpha },
      uRimAlpha: { value: p.rimAlpha },
      uRimPower: { value: p.rimPower },
      uRimThreshold: { value: p.rimThreshold },
      uBloom: { value: p.bloomIntensity },
      uBandStart: { value: p.bandStart },
      uSpikeDensity: { value: p.spikeDensity },
      uSpikeBurst: { value: p.spikeBurstRate },
      uSpikeRarity: { value: p.spikeRarity },
      uBaseColor: { value: p.baseCol.clone() },
      uCoreColor: { value: p.coreCol.clone() },
      uRimColor: { value: p.rimCol.clone() },
      uNoiseColor: { value: p.noiseCol.clone() },
      uSecondBorderColor: { value: p.secondCol.clone() },
    };

    const vert = [
      "varying vec2 vUv;",
      "varying vec3 vNormal;",
      "varying vec3 vViewPos;",
      "uniform float uTime;",
      "uniform float uFlamePeaks;",
      "uniform float uWaveFreq;",
      "uniform float uWaveSpeed;",
      "uniform float uWaveAmp;",
      "uniform float uUpwardBias;",
      "void main() {",
      "  vUv = uv;",
      "  vec3 pos = position;",
      "  float theta = uv.x * 6.283185307;",
      "  float t = uv.y;",
      "  float env = smoothstep(0.04, 0.25, t) * (1.0 - smoothstep(0.84, 1.0, t));",
      "  float peaks = sin(theta * uFlamePeaks - uTime * uWaveSpeed * 0.55 + t * uWaveFreq * 2.2);",
      "  float rip = cos(theta * max(2.0, uFlamePeaks * 0.5) + uTime * uWaveSpeed * 0.35 - t * uWaveFreq * 3.1);",
      "  float disp = (peaks * 0.65 + rip * 0.35) * uWaveAmp * 1.15 * env;",
      "  vec2 rad = normalize(vec2(pos.x, pos.z) + vec2(1.0e-5, 0.0));",
      "  pos.x += rad.x * disp;",
      "  pos.z += rad.y * disp;",
      "  pos.y += (0.5 + 0.5 * peaks) * uUpwardBias * 2.6 * t * smoothstep(0.35, 1.0, t);",
      "  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);",
      "  vNormal = normalize(normalMatrix * normal);",
      "  vViewPos = -mvPos.xyz;",
      "  gl_Position = projectionMatrix * mvPos;",
      "}",
    ].join("\n");

    const frag = [
      "varying vec2 vUv;",
      "varying vec3 vNormal;",
      "varying vec3 vViewPos;",
      "uniform sampler2D uNoiseTex;",
      "uniform float uTime;",
      "uniform float uFlamePeaks;",
      "uniform float uWaveFreq;",
      "uniform float uWaveSpeed;",
      "uniform float uNoiseDetail;",
      "uniform float uUpwardBias;",
      "uniform float uCoreAlpha;",
      "uniform float uRimAlpha;",
      "uniform float uRimPower;",
      "uniform float uRimThreshold;",
      "uniform float uBloom;",
      "uniform float uBandStart;",
      "uniform float uSpikeDensity;",
      "uniform float uSpikeBurst;",
      "uniform float uSpikeRarity;",
      "uniform vec3 uBaseColor;",
      "uniform vec3 uCoreColor;",
      "uniform vec3 uRimColor;",
      "uniform vec3 uNoiseColor;",
      "uniform vec3 uSecondBorderColor;",
      "void main() {",
      "  vec3 N = normalize(vNormal);",
      "  vec3 V = normalize(vViewPos);",
      "  float front = abs(dot(V, N));",
      "  float rimRaw = clamp(1.0 - front, 0.0, 1.0);",
      "  float rim = pow(smoothstep(uRimThreshold, 1.0, rimRaw), max(0.35, uRimPower * 0.55));",
      "  float t = vUv.y;",
      "  float flow = uTime * max(0.15, uWaveSpeed * 0.14);",
      "  float nFreq = 1.6 + uNoiseDetail * 9.0;",
      "  float n1 = texture2D(uNoiseTex, vec2(vUv.x * max(1.0, uFlamePeaks * 0.25), t * uWaveFreq * 0.45 - flow)).r;",
      "  float n2 = texture2D(uNoiseTex, vec2(vUv.x * nFreq + n1 * 0.22, t * nFreq * 0.45 - flow * 1.65)).g;",
      "  float flameNoise = mix(n1, n2, clamp(uNoiseDetail * 1.4, 0.0, 0.85));",
      "  float spikeSlot = fract(vUv.x * max(1.0, uSpikeDensity) + n1 * 0.18);",
      "  float spikePulse = 0.5 + 0.5 * sin(uTime * max(0.2, uSpikeBurst * 1.4) + floor(vUv.x * max(1.0, uSpikeDensity)) * 3.7);",
      "  float spikeShape = pow(max(0.0, 1.0 - abs(spikeSlot * 2.0 - 1.0)), max(1.0, uSpikeRarity * 1.35));",
      "  float spikes = step(0.5, uSpikeDensity) * spikeShape * smoothstep(0.15, 0.95, spikePulse) * (1.0 - smoothstep(0.55, 0.98, t));",
      "  float bandMask = 1.0 - smoothstep(uBandStart, 0.99, t);",
      "  float topFade = 1.0 - smoothstep(0.62 + clamp(uUpwardBias * 0.18, 0.0, 0.30), 1.0, t);",
      "  float bottomFade = smoothstep(0.0, 0.12, t);",
      "  float frontClear = smoothstep(0.08, 0.72, rimRaw);",
      "  float rimGlow = rim * uRimAlpha * (0.62 + 0.55 * flameNoise) * mix(0.45, 1.0, bandMask);",
      "  float coreGlow = uCoreAlpha * (0.45 + 0.55 * flameNoise) * mix(0.28, 0.85, frontClear);",
      "  float spikeGlow = spikes * 0.72 * (0.14 + 0.86 * rimRaw);",
      "  float alpha = clamp((rimGlow + coreGlow + spikeGlow) * topFade * bottomFade, 0.0, 0.90);",
      "  vec3 col = mix(uCoreColor, uNoiseColor, clamp(flameNoise, 0.0, 1.0));",
      "  col = mix(col, uRimColor, clamp(rim * 1.25, 0.0, 1.0));",
      "  float outerBorder = smoothstep(0.74, 0.96, rimRaw);",
      "  col = mix(col, uSecondBorderColor, outerBorder * 0.65);",
      "  col += uRimColor * spikes * 0.55;",
      "  col *= (0.72 + uBloom * 0.50);",
      "  gl_FragColor = vec4(col, alpha);",
      "}",
    ].join("\n");

    const outerMat = new THREE.ShaderMaterial({
      uniforms: sharedUniforms,
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const auraRoot = new THREE.Group();
    auraRoot.name = "CustomAura3DStylePreview";
    const shellRoot = new THREE.Group();
    shellRoot.scale.set(p.sizeX / 1.1, p.sizeY / 1.17, p.sizeZ / 1.02);

    const outerGeo = buildAuraDropletGeometry("god", 1.12, 1.04);
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.renderOrder = 22;
    shellRoot.add(outerMesh);

    const innerGeo = buildAuraDropletGeometry("smooth", 0.92, 0.94);
    const innerMesh = new THREE.Mesh(innerGeo, outerMat);
    innerMesh.renderOrder = 21;
    shellRoot.add(innerMesh);

    auraRoot.add(shellRoot);

    const ringGeo = new THREE.RingGeometry(8.2, 10.6, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: p.rimCol.clone(),
      transparent: true,
      opacity: Math.min(0.65, 0.18 + p.bloomIntensity * 0.14),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.25;
    ringMesh.renderOrder = 20;
    auraRoot.add(ringMesh);

    auraRoot.userData = {
      style: "custom_aura3d",
      shellRoot,
      ringMesh,
      customAuraUniforms: sharedUniforms,
      animatedMaterials: [outerMat],
      animatedMeshes: [],
      frameTextures: [],
      animatedMotes: [],
    };
    return auraRoot;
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
    resolveUniversalPreviewSpec: resolveUniversalPreviewSpec,
    makeLinearColor: makeLinearColor,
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
    buildCustomAura3DPreview: buildCustomAura3DPreview,
    updateCustomAura3DUniforms: updateCustomAura3DUniforms,
    buildSolarisSmokeGroup: buildSolarisSmokeGroup,
    buildTimeHaloGroup: buildTimeHaloGroup,
    updateAuraAnimation: tickRealAura,
    tickRealAura: tickRealAura,
    tickCharacterMotions: tickCharacterMotions,
  };
})();
