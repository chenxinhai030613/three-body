/* =========================================================================
   三体 · 三日凌空 — surface_biomes.js
   每个星球的生态档案：地形参数 / 地表调色板 / 天空调色板 / 生态配置 / 相机预设
   —— 四个可降落生态圈：
      trisolaris  三体行星 · 河谷草原（恒纪元温带生态）
      ice         冰卫星 · 凝霜（冰壳裂隙 + 冰晶林 + 雪暴 + 极光）
      lava        熔岩卫星 · 赤焰（玄武岩原 + 熔岩河 + 火山灰 + 余烬）
      giant       巨行星 · 云海（高空云顶浮岛 + 气囊生物 + 雷暴云塔）
   ========================================================================= */
(function () {
  'use strict';
  const TS = window.TS;

  TS.surfaceBiomes = {
    /* ------------------------------------------------------------ 三体行星 */
    trisolaris: {
      key: 'trisolaris',
      name: '三体行星',
      en: 'TRISOLARIS',
      biome: '河谷草原 · 温带生态',
      tagline: '三日凌空之下，河谷里的草木在风里脱水又苏醒',
      cam: { z: 700, alt: 30, side: 195, yaw: 0.12, pitch: -0.03, fov: 58, speed: 4.2, loop: 1700 },
      terrain: {
        freq: 0.0011, base: 80, amp: 175, detail: 30, ridge: 860, hills: 110,
        valley: 118, valleyW: 95, lake: 190, riverAmp: 1.0,
        ridgeFrom: 120, ridgeTo: 2500,
      },
      water: {
        on: true, level: 0, kind: 'liquid',
        shallow: [0.032, 0.115, 0.120], deep: [0.004, 0.026, 0.052],
        foam: [0.62, 0.68, 0.68], emis: [0.0, 0.02, 0.02], foamAmt: 0.40,
      },
      pal: {
        grassA: [0.042, 0.105, 0.055], grassB: [0.105, 0.170, 0.072], grassC: [0.155, 0.115, 0.060],
        moss: [0.105, 0.040, 0.145], sand: [0.36, 0.295, 0.195],
        rock: [0.115, 0.106, 0.096], rock2: [0.195, 0.165, 0.130], snow: [0.68, 0.72, 0.77],
        snowLine: 335, snowBand: 55, reefGlow: [0.03, 0.18, 0.12],
      },
      sky: {
        dayTop: [0.020, 0.052, 0.150], dayMid: [0.085, 0.115, 0.255], dayHor: [0.560, 0.415, 0.360],
        duskTop: [0.040, 0.030, 0.090], duskMid: [0.230, 0.105, 0.170], duskHor: [0.860, 0.360, 0.150],
        nightTop: [0.0030, 0.0050, 0.0140], nightMid: [0.0075, 0.0095, 0.0245], nightHor: [0.0180, 0.0220, 0.0400],
        aurora: 1.0, auroraCol: [0.03, 0.42, 0.30], auroraCol2: [0.24, 0.12, 0.50],
        cloudLit: [0.92, 0.90, 0.88], cloudCover: 1.0, cloudY: [2300, 4100],
        body: null,
      },
      life: {
        kind: 'temperate',
        grassA: [0.055, 0.155, 0.075], grassB: [0.130, 0.185, 0.080], grassC: [0.115, 0.055, 0.145],
        leafA: [0.052, 0.145, 0.100], leafB: [0.170, 0.075, 0.215], leafC: [0.080, 0.205, 0.140], leafD: [0.165, 0.150, 0.070],
        trunkA: [0.115, 0.088, 0.066], trunkB: [0.215, 0.170, 0.120],
        bushA: [0.035, 0.105, 0.055], bushB: [0.120, 0.135, 0.070], bushC: [0.120, 0.050, 0.150],
        rockA: [0.14, 0.125, 0.105], rockB: [0.30, 0.27, 0.225],
        glow: [0.10, 0.70, 0.55],
        counts: { grass: 52000, tree: 900, bush: 780, rock: 420, spore: 900, bird: 52, herd: 7 },
        grassRange: 330, treeMinH: 2.5, treeMaxH: 240, spores: true, birds: true, herd: true, ruins: true,
      },
      hud: { sunNote: '三日凌空 · 三颗恒星同时悬于地表上空' },
      civ: { kind: 'city', label: '三体文明 · 主城', pop: '约 1.2 亿', index: 0.87, note: '脱水与浸泡交替的城市文明 · 巨摆与人列计算机' },
    },

    /* ------------------------------------------------------------ 冰卫星 */
    ice: {
      key: 'ice',
      name: '冰卫星 · 凝霜',
      en: 'RIMEFROST',
      biome: '冰壳荒原 · 低温生态',
      tagline: '冰壳在巨行星的潮汐里呻吟，霜晶林在极光下生长',
      cam: { z: 900, alt: 26, side: 170, yaw: 0.10, pitch: -0.02, fov: 60, speed: 3.4, loop: 1900 },
      terrain: {
        freq: 0.0012, base: 60, amp: 110, detail: 26, ridge: 620, hills: 70,
        valley: 96, valleyW: 120, lake: 230, riverAmp: 0.8,
        ridgeFrom: 380, ridgeTo: 2600,
      },
      water: {
        on: true, level: 0, kind: 'ice',
        shallow: [0.20, 0.34, 0.42], deep: [0.06, 0.14, 0.24],
        foam: [0.78, 0.88, 0.95], emis: [0.02, 0.07, 0.11], foamAmt: 0.55,
      },
      pal: {
        grassA: [0.135, 0.185, 0.235], grassB: [0.235, 0.290, 0.340], grassC: [0.330, 0.365, 0.395],
        moss: [0.115, 0.170, 0.245], sand: [0.375, 0.415, 0.450],
        rock: [0.150, 0.170, 0.195], rock2: [0.265, 0.290, 0.320], snow: [0.760, 0.820, 0.880],
        snowLine: 90, snowBand: 60, reefGlow: [0.06, 0.22, 0.34],
      },
      sky: {
        dayTop: [0.030, 0.070, 0.175], dayMid: [0.110, 0.175, 0.310], dayHor: [0.470, 0.520, 0.600],
        duskTop: [0.045, 0.045, 0.115], duskMid: [0.210, 0.150, 0.260], duskHor: [0.560, 0.420, 0.440],
        nightTop: [0.0035, 0.0060, 0.0165], nightMid: [0.0090, 0.0135, 0.0300], nightHor: [0.0220, 0.0320, 0.0520],
        aurora: 2.1, auroraCol: [0.10, 0.60, 0.55], auroraCol2: [0.30, 0.22, 0.72],
        cloudLit: [0.86, 0.90, 0.96], cloudCover: 0.75, cloudY: [2000, 3600],
        body: { // 天上的巨行星（含光环）
          size: 0.20, ringInner: 1.45, ringOuter: 2.55, tilt: 0.30,
          colA: [0.78, 0.66, 0.50], colB: [0.92, 0.84, 0.70], bands: 16.0,
        },
      },
      life: {
        kind: 'crystal',
        grassA: [0.20, 0.42, 0.52], grassB: [0.42, 0.66, 0.78], grassC: [0.55, 0.72, 0.92],
        leafA: [0.30, 0.58, 0.72], leafB: [0.55, 0.78, 0.95], leafC: [0.38, 0.80, 0.86], leafD: [0.68, 0.82, 0.92],
        trunkA: [0.26, 0.34, 0.42], trunkB: [0.52, 0.62, 0.70],
        bushA: [0.24, 0.48, 0.60], bushB: [0.52, 0.74, 0.86], bushC: [0.62, 0.80, 0.95],
        rockA: [0.20, 0.30, 0.38], rockB: [0.46, 0.58, 0.66],
        glow: [0.18, 0.80, 0.92],
        counts: { grass: 34000, tree: 760, bush: 620, rock: 520, spore: 1400, bird: 26, herd: 0 },
        grassRange: 380, treeMinH: 2.0, treeMaxH: 200, spores: true, birds: true, herd: false, ruins: false,
      },
      hud: { sunNote: '三颗恒星掠过冰壳 · 极光在冰晶林上翻涌' },
      civ: { kind: 'outpost', label: '冰壳前哨 · 观测站', pop: '约 3,400', index: 0.24, note: '巨行星潮汐观测前哨 · 长期脱水值守' },
    },

    /* ------------------------------------------------------------ 熔岩卫星 */
    lava: {
      key: 'lava',
      name: '熔岩卫星 · 赤焰',
      en: 'EMBER',
      biome: '玄武岩原 · 熔岩生态',
      tagline: '地壳裂开橙红的河，硅基生命在热浪里呼吸',
      cam: { z: 820, alt: 24, side: 180, yaw: 0.10, pitch: -0.02, fov: 60, speed: 3.8, loop: 1750 },
      terrain: {
        freq: 0.0013, base: 70, amp: 150, detail: 46, ridge: 760, hills: 90,
        valley: 150, valleyW: 105, lake: 210, riverAmp: 1.05,
        ridgeFrom: 260, ridgeTo: 2400,
      },
      water: {
        on: true, level: 0, kind: 'lava',
        shallow: [0.85, 0.20, 0.030], deep: [0.34, 0.045, 0.012],
        foam: [0.95, 0.48, 0.14], emis: [0.52, 0.115, 0.022], foamAmt: 0.35,
      },
      pal: {
        grassA: [0.055, 0.042, 0.040], grassB: [0.105, 0.080, 0.070], grassC: [0.165, 0.105, 0.070],
        moss: [0.130, 0.060, 0.045], sand: [0.215, 0.170, 0.145],
        rock: [0.085, 0.075, 0.072], rock2: [0.160, 0.132, 0.120], snow: [0.42, 0.40, 0.40],
        snowLine: 900, snowBand: 60, reefGlow: [0.70, 0.18, 0.03],
      },
      sky: {
        dayTop: [0.055, 0.030, 0.028], dayMid: [0.180, 0.085, 0.060], dayHor: [0.620, 0.290, 0.150],
        duskTop: [0.060, 0.024, 0.022], duskMid: [0.300, 0.100, 0.060], duskHor: [0.900, 0.330, 0.110],
        nightTop: [0.020, 0.007, 0.006], nightMid: [0.055, 0.016, 0.012], nightHor: [0.120, 0.035, 0.020],
        aurora: 0.35, auroraCol: [0.60, 0.20, 0.10], auroraCol2: [0.55, 0.10, 0.30],
        cloudLit: [0.42, 0.30, 0.26], cloudCover: 0.55, cloudY: [2400, 4200],
        body: {
          size: 0.24, ringInner: 1.45, ringOuter: 2.55, tilt: 0.24,
          colA: [0.82, 0.58, 0.42], colB: [0.95, 0.80, 0.62], bands: 16.0,
        },
      },
      life: {
        kind: 'volcanic',
        grassA: [0.16, 0.075, 0.055], grassB: [0.34, 0.13, 0.065], grassC: [0.52, 0.19, 0.075],
        leafA: [0.10, 0.075, 0.070], leafB: [0.20, 0.11, 0.085], leafC: [0.34, 0.13, 0.075], leafD: [0.42, 0.20, 0.09],
        trunkA: [0.075, 0.065, 0.062], trunkB: [0.150, 0.125, 0.115],
        bushA: [0.22, 0.10, 0.06], bushB: [0.42, 0.15, 0.07], bushC: [0.60, 0.22, 0.08],
        rockA: [0.085, 0.078, 0.075], rockB: [0.185, 0.155, 0.140],
        glow: [1.30, 0.45, 0.10],
        counts: { grass: 30000, tree: 520, bush: 700, rock: 620, spore: 1200, bird: 0, herd: 5 },
        grassRange: 350, treeMinH: 1.6, treeMaxH: 230, spores: true, birds: false, herd: true, ruins: false,
      },
      hud: { sunNote: '熔岩河在玄武岩原上流动 · 火山灰遮蔽三星' },
    },

    /* ------------------------------------------------------------ 巨行星云海 */
    giant: {
      key: 'giant',
      name: '巨行星 · 云海',
      en: 'GAS GIANT · CLOUD DECK',
      biome: '高空云顶 · 浮空生态',
      tagline: '在两万米高的云顶之上，气囊生物随风暴带漂流',
      cam: { z: 780, alt: 42, side: 210, yaw: 0.12, pitch: 0.02, fov: 62, speed: 3.0, loop: 1900 },
      terrain: {
        freq: 0.0009, base: 120, amp: 130, detail: 22, ridge: 380, hills: 60,
        valley: 90, valleyW: 150, lake: 150, riverAmp: 0.9,
        ridgeFrom: 500, ridgeTo: 2800,
      },
      water: { on: false, level: 0, kind: 'none', shallow: [0, 0, 0], deep: [0, 0, 0], foam: [0, 0, 0], emis: [0, 0, 0], foamAmt: 0 },
      pal: {
        grassA: [0.30, 0.26, 0.225], grassB: [0.42, 0.36, 0.30], grassC: [0.55, 0.46, 0.36],
        moss: [0.30, 0.25, 0.27], sand: [0.56, 0.50, 0.42],
        rock: [0.26, 0.22, 0.20], rock2: [0.40, 0.35, 0.31], snow: [0.72, 0.66, 0.58],
        snowLine: 260, snowBand: 70, reefGlow: [0.35, 0.28, 0.12],
      },
      sky: {
        dayTop: [0.100, 0.075, 0.135], dayMid: [0.300, 0.215, 0.235], dayHor: [0.760, 0.560, 0.400],
        duskTop: [0.080, 0.045, 0.080], duskMid: [0.340, 0.150, 0.150], duskHor: [0.920, 0.430, 0.180],
        nightTop: [0.0080, 0.0075, 0.0180], nightMid: [0.0180, 0.0150, 0.0300], nightHor: [0.0450, 0.0330, 0.0420],
        aurora: 0.8, auroraCol: [0.35, 0.45, 0.55], auroraCol2: [0.45, 0.30, 0.60],
        cloudLit: [0.98, 0.88, 0.74], cloudCover: 0.4, cloudY: [3000, 5200],
        body: {
          size: 0.17, ringInner: 1.55, ringOuter: 2.60, tilt: 0.34,
          colA: [0.80, 0.70, 0.56], colB: [0.94, 0.88, 0.76], bands: 14.0,
        },
      },
      life: {
        kind: 'aerial',
        grassA: [0.34, 0.30, 0.26], grassB: [0.46, 0.40, 0.34], grassC: [0.58, 0.50, 0.42],
        leafA: [0.26, 0.235, 0.215], leafB: [0.40, 0.34, 0.29], leafC: [0.52, 0.44, 0.36], leafD: [0.62, 0.54, 0.44],
        trunkA: [0.20, 0.17, 0.15], trunkB: [0.36, 0.31, 0.27],
        bushA: [0.24, 0.215, 0.20], bushB: [0.38, 0.33, 0.29], bushC: [0.50, 0.44, 0.38],
        rockA: [0.20, 0.18, 0.16], rockB: [0.38, 0.33, 0.29],
        glow: [0.55, 0.72, 0.85],
        counts: { grass: 18000, tree: 0, bush: 260, rock: 320, spore: 1600, bird: 78, herd: 0 },
        grassRange: 420, treeMinH: 2.0, treeMaxH: 260, spores: true, birds: true, herd: false, ruins: false,
      },
      hud: { sunNote: '云海之上 · 浮空岩岛与气囊生物随风暴带漂流' },
    },
  };

  /* ------------------------------------------------------------ 恒星表面（三颗） */
  function makeStarProfile(key, opts) {
    const c = opts.core, e = opts.edge, d = opts.dark;
    return {
      key,
      name: opts.name,
      en: opts.en,
      biome: opts.biome,
      tagline: opts.tagline,
      star: true,
      cam: { z: 600, alt: 260, side: 120, yaw: 0.1, pitch: 0.10, fov: 62, speed: 2.4, loop: 1600 },
      terrain: {
        freq: 0.0016, base: 40, amp: 120, detail: 34, ridge: 300, hills: 40,
        valley: 60, valleyW: 170, lake: 90, riverAmp: 1.3,
        ridgeFrom: 700, ridgeTo: 2600,
      },
      water: { on: false, level: 0, kind: 'none', shallow: [0, 0, 0], deep: [0, 0, 0], foam: [0, 0, 0], emis: [0, 0, 0], foamAmt: 0 },
      pal: {
        grassA: c, grassB: e, grassC: e, moss: d, sand: e,
        rock: d, rock2: e, snow: c,
        snowLine: 9000, snowBand: 40, reefGlow: e,
      },
      sky: {
        dayTop: [0.004, 0.004, 0.010], dayMid: [0.010, 0.008, 0.016], dayHor: [0.045, 0.022, 0.014],
        duskTop: [0.004, 0.004, 0.010], duskMid: [0.012, 0.008, 0.016], duskHor: [0.055, 0.024, 0.014],
        nightTop: [0.003, 0.003, 0.008], nightMid: [0.007, 0.006, 0.014], nightHor: [0.030, 0.016, 0.012],
        aurora: 0.0, auroraCol: [0.4, 0.2, 0.1], auroraCol2: [0.3, 0.15, 0.2],
        cloudLit: [0.35, 0.18, 0.10], cloudCover: 0.18, cloudY: [1600, 3000],
        spaceSky: true,
        body: null,
      },
      life: {
        kind: 'plasma',
        grassA: c, grassB: e, grassC: e,
        leafA: c, leafB: e, leafC: e, leafD: c,
        trunkA: d, trunkB: e,
        bushA: c, bushB: e, bushC: c,
        rockA: d, rockB: e,
        glow: [c[0] * 1.5, c[1] * 1.2, c[2] * 0.9],
        counts: { grass: 0, tree: 0, bush: 0, rock: 220, spore: 900, bird: 0, herd: 0 },
        grassRange: 300, treeMinH: 0, treeMaxH: 0, spores: true, birds: false, herd: false, ruins: false,
      },
      hud: { sunNote: opts.note },
    };
  }

  TS.surfaceBiomes.sunA = makeStarProfile('sunA', {
    name: '恒星 · 甲', en: 'SUN A · G2V', biome: '光球对流层 · 等离子生态',
    tagline: '米粒组织在脚下沸腾，磁力线把等离子抛向太空',
    core: [0.60, 0.50, 0.33], edge: [0.38, 0.20, 0.075], dark: [0.085, 0.035, 0.014],
    note: '光球表面的米粒对流 · 黑子与日冕环在头顶炸开',
  });
  TS.surfaceBiomes.sunB = makeStarProfile('sunB', {
    name: '恒星 · 乙', en: 'SUN B · K1V', biome: '橙金光球 · 等离子生态',
    tagline: '更大的对流胞，更慢的沸腾，更浓的橙色日冕',
    core: [0.56, 0.33, 0.15], edge: [0.32, 0.14, 0.05], dark: [0.075, 0.028, 0.010],
    note: '橙色光球上的巨型对流胞 · 成对黑子缓慢漂移',
  });
  TS.surfaceBiomes.sunC = makeStarProfile('sunC', {
    name: '恒星 · 丙', en: 'SUN C · M5.5Ve', biome: '暗红光球 · 耀斑生态',
    tagline: '暗红的沸腾海洋，每 9.6 秒撕开一道耀斑',
    core: [0.48, 0.145, 0.075], edge: [0.26, 0.060, 0.030], dark: [0.070, 0.016, 0.010],
    note: '暗红光球 · 巨大黑子群与周期性耀斑爆发',
  });

  // 可作为「生态圈」进入的天体
  TS.surfaceKeys = Object.keys(TS.surfaceBiomes);

  // 给注册的 target 挂上生态入口（双击进入用）
  TS.biomeFor = function (key) {
    return TS.surfaceBiomes[key] || null;
  };
})();
