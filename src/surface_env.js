/* =========================================================================
   三体 · 三日凌空 — surface_env.js
   三体行星地表环境：程序化地形 / 河谷与湖泊 / 三相天空 / 云层 / 星海 / 远山
   入口：TS.surfaceEnv.create({ quality })
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, M = TS.math;

  /* ---------------------------------------------------------- 基础工具 */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const lerp = (a, b, t) => a + (b - a) * t;

  // 2D value noise / fbm / ridged（JS 地形生成用）
  function hash2(x, y) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi), b = hash2(xi + 1, yi);
    const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }
  function fbm(x, y, oct) {
    let s = 0, a = 0.5, n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * vnoise(x, y); n += a;
      x = x * 2.03 + 13.7; y = y * 2.03 + 7.3; a *= 0.5;
    }
    return s / n;
  }
  function ridged(x, y, oct) {
    let s = 0, a = 0.5, n = 0;
    for (let i = 0; i < oct; i++) {
      let v = 1 - Math.abs(vnoise(x, y) * 2 - 1);
      v *= v;
      s += a * v; n += a;
      x = x * 2.07 + 3.1; y = y * 2.07 + 5.3; a *= 0.5;
    }
    return s / n;
  }

  /* ---------------------------------------------------------- 地形参数 */
  const SIZE = 6200, HALF = SIZE / 2;

  // 由生态档案驱动的地形生成器
  function makeTerrain(P) {
    const T = P.terrain, W = P.water;
    const riverX = (z) =>
      (280 * Math.sin(z * 0.0009 + 0.4) +
        118 * Math.sin(z * 0.0021 + 1.9) +
        42 * Math.sin(z * 0.0051 + 0.7)) * (T.riverAmp === undefined ? 1 : T.riverAmp);
    const LAKE = { x: riverX(-900), z: -900, rx: 620, rz: 430 };
    const level = W.level || 0;
    function heightAt(x, z) {
      const u = x * T.freq, v = z * T.freq;
      let h = T.base;
      h += (fbm(u * 1.35 + 5.2, v * 1.35 - 2.7, 4) - 0.5) * T.amp;
      h += (fbm(u * 4.1 + 2.2, v * 4.1 + 9.1, 3) - 0.5) * T.detail;
      // 东侧山脉：向西逐渐抬升
      const m = smoothstep(T.ridgeFrom, T.ridgeTo, x);
      h += Math.pow(ridged(u * 0.9 + 1.7, v * 0.9 - 3.3, 4), 1.5) * T.ridge * m * m;
      // 西侧丘陵
      h += (fbm(u * 0.55 - 8.0, v * 0.55 + 4.0, 3) - 0.42) * T.hills * smoothstep(-800, -2500, x);
      // 河谷
      const d = Math.abs(x - riverX(z));
      const lakeD = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
      const widen = 1 + 2.4 * smoothstep(900, 0, Math.abs(z - LAKE.z));
      h -= T.valley * Math.exp(-(d * d) / (T.valleyW * T.valleyW * widen));
      // 湖盆
      h -= T.lake * Math.exp(-lakeD * lakeD * 1.7);
      return h + level;
    }
    function rawSlope(x, z) {
      const e = 9;
      const dx = heightAt(x + e, z) - heightAt(x - e, z);
      const dz = heightAt(x, z + e) - heightAt(x, z - e);
      return Math.min(1, Math.hypot(dx, dz) / (2 * e));
    }
    function rawMoisture(x, z) {
      const dr = Math.abs(x - riverX(z));
      const dl = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) * 520;
      const wet = Math.exp(-Math.pow(Math.min(dr, dl) / 520, 2));
      return clamp(0.18 + 0.62 * wet + 0.26 * (fbm(x * 0.0016 - 3.1, z * 0.0016 + 6.2, 3) - 0.45), 0, 1);
    }
    return { heightAt, rawSlope, rawMoisture, riverX, LAKE, level };
  }

  /* ---------------------------------------------------------- 环境创建 */
  TS.surfaceEnv = {
    async create(opts) {
      opts = opts || {};
      const P = opts.profile || (TS.surfaceBiomes && TS.surfaceBiomes.trisolaris);
      const TER = makeTerrain(P);
      const heightAt = TER.heightAt, rawSlope = TER.rawSlope, rawMoisture = TER.rawMoisture;
      const riverX = TER.riverX, LAKE = TER.LAKE, WATER = TER.level;
      const root = new T.Group();
      root.name = 'surface-env';
      const scene = opts.scene;
      if (scene) scene.add(root);

      /* ---------- 共享 uniform（life 模块也使用） ---------- */
      const U = {};
      TS.surfaceBiome = U;
      U.uLdir = { value: [new T.Vector3(0, 1, 0), new T.Vector3(0.4, 0.8, 0), new T.Vector3(-0.4, 0.8, 0)] };
      U.uLcol = { value: [new T.Color(1, 0.95, 0.85), new T.Color(1, 0.7, 0.4), new T.Color(1, 0.4, 0.2)] };
      U.uDay = { value: 1 };
      U.uNight = { value: 0 };
      U.uSunset = { value: 0 };
      U.uSkyTop = { value: new T.Color(0.02, 0.05, 0.12) };
      U.uSkyMid = { value: new T.Color(0.09, 0.09, 0.22) };
      U.uSkyHor = { value: new T.Color(0.4, 0.32, 0.25) };
      U.uFog = { value: new T.Color(0.22, 0.24, 0.28) };
      /* ---------- 生态调色板 uniform（地形 / 水 / 植被共用） ---------- */
      const pal = P.pal, life = P.life, wat = P.water;
      const v3 = (a) => ({ value: new T.Vector3(a[0], a[1], a[2]) });
      const c3 = (a) => ({ value: new T.Color(a[0], a[1], a[2]) });
      U.uGrassA = v3(pal.grassA); U.uGrassB = v3(pal.grassB); U.uGrassC = v3(pal.grassC);
      U.uMoss = v3(pal.moss); U.uSand = v3(pal.sand);
      U.uRockA = v3(pal.rock); U.uRockB = v3(pal.rock2); U.uSnow = v3(pal.snow);
      U.uSnowLine = { value: pal.snowLine };
      U.uSnowBand = { value: pal.snowBand };
      U.uReefGlow = v3(pal.reefGlow);
      U.uWater0 = v3(wat.shallow); U.uWater1 = v3(wat.deep);
      U.uWaterFoam = v3(wat.foam); U.uWaterEmis = v3(wat.emis);
      U.uWaterKind = { value: wat.kind === 'ice' ? 1 : wat.kind === 'lava' ? 2 : wat.kind === 'none' ? 3 : 0 };
      U.uWaterFoamAmt = { value: wat.foamAmt };
      U.uLeafA = v3(life.leafA); U.uLeafB = v3(life.leafB); U.uLeafC = v3(life.leafC); U.uLeafD = v3(life.leafD);
      U.uTrunkA = v3(life.trunkA); U.uTrunkB = v3(life.trunkB);
      U.uBushA = v3(life.bushA); U.uBushB = v3(life.bushB); U.uBushC = v3(life.bushC);
      U.uLifeGrassA = v3(life.grassA); U.uLifeGrassB = v3(life.grassB); U.uLifeGrassC = v3(life.grassC);
      U.uLifeRockA = v3(life.rockA); U.uLifeRockB = v3(life.rockB);
      U.uGlow = v3(life.glow);
      U.uKind = { value: life.kind === 'crystal' ? 1 : life.kind === 'volcanic' ? 2 : life.kind === 'aerial' ? 3 : life.kind === 'plasma' ? 4 : 0 };
      U.uCloudLit = c3(P.sky.cloudLit);
      U.uCloudCover = { value: P.sky.cloudCover };
      const Uenv = U;

      /* ---------- 生物群系数据（高度/湿度/坡度/森林密度） ---------- */
      const TEX_N = 384;   // 高度场分辨率（降低构建耗时，视觉几乎无损）
      const HGT = new Float32Array(TEX_N * TEX_N);
      const MOI = new Float32Array(TEX_N * TEX_N);
      const SLP = new Float32Array(TEX_N * TEX_N);
      const FOR = new Float32Array(TEX_N * TEX_N);
      const cellSize = SIZE / (TEX_N - 1);
      for (let j = 0; j < TEX_N; j++) {
        if ((j & 63) === 0) await TS.yieldFrame();
        const z = -HALF + j * cellSize;
        for (let i = 0; i < TEX_N; i++) {
          const x = -HALF + i * cellSize;
          HGT[j * TEX_N + i] = heightAt(x, z);
        }
      }
      for (let j = 0; j < TEX_N; j++) {
        if ((j & 63) === 0) await TS.yieldFrame();
        for (let i = 0; i < TEX_N; i++) {
          const x = -HALF + i * cellSize, z = -HALF + j * cellSize;
          const i0 = Math.max(0, i - 1), i1 = Math.min(TEX_N - 1, i + 1);
          const j0 = Math.max(0, j - 1), j1 = Math.min(TEX_N - 1, j + 1);
          const h = HGT[j * TEX_N + i];
          const s = Math.min(1, Math.hypot(
            (HGT[j * TEX_N + i1] - HGT[j * TEX_N + i0]) / ((i1 - i0) * cellSize),
            (HGT[j1 * TEX_N + i] - HGT[j0 * TEX_N + i]) / ((j1 - j0) * cellSize)
          ));
          const m = rawMoisture(x, z);
          const patch = fbm(x * 0.0022 + 11.7, z * 0.0022 - 4.3, 4);
          const f = (h < 1.6 || h > 330 || s > 0.52) ? 0 :
            clamp((m - 0.42) * 2.6 * smoothstep(0.36, 0.62, patch) * (1 - smoothstep(250, 340, h)), 0, 1);
          SLP[j * TEX_N + i] = s;
          MOI[j * TEX_N + i] = m;
          FOR[j * TEX_N + i] = f;
        }
      }
      const texData = new Uint8Array(TEX_N * TEX_N * 4);
      for (let k = 0; k < TEX_N * TEX_N; k++) {
        texData[k * 4] = clamp(Math.round((HGT[k] + 512) / 2048 * 255), 0, 255);
        texData[k * 4 + 1] = clamp(Math.round(MOI[k] * 255), 0, 255);
        texData[k * 4 + 2] = clamp(Math.round(SLP[k] * 255), 0, 255);
        texData[k * 4 + 3] = clamp(Math.round(FOR[k] * 255), 0, 255);
      }
      const biomeTex = new T.DataTexture(texData, TEX_N, TEX_N, T.RGBAFormat);
      biomeTex.minFilter = T.LinearFilter;
      biomeTex.magFilter = T.LinearFilter;
      biomeTex.wrapS = biomeTex.wrapT = T.ClampToEdgeWrapping;
      biomeTex.needsUpdate = true;

      // 双线性采样（地形高度 / 湿度 / 坡度 / 森林）
      const sampleOut = { h: 0, m: 0, s: 0, f: 0 };
      function sample(x, z) {
        const fx = clamp((x + HALF) / cellSize, 0, TEX_N - 1.001);
        const fz = clamp((z + HALF) / cellSize, 0, TEX_N - 1.001);
        const i = fx | 0, j = fz | 0;
        const tx = fx - i, tz = fz - j;
        const k00 = j * TEX_N + i, k10 = k00 + 1, k01 = k00 + TEX_N, k11 = k01 + 1;
        const b = (arr) => (arr[k00] * (1 - tx) + arr[k10] * tx) * (1 - tz) + (arr[k01] * (1 - tx) + arr[k11] * tx) * tz;
        sampleOut.h = b(HGT); sampleOut.m = b(MOI); sampleOut.s = b(SLP); sampleOut.f = b(FOR);
        return sampleOut;
      }

      /* ---------- 地形 ---------- */
      const seg = Math.min(240, Math.max(96, TS.q.sphere + 24));
      const geo = new T.PlaneGeometry(SIZE, SIZE, seg, seg);
      geo.rotateX(-Math.PI / 2);
      const pa = geo.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        if ((i & 16383) === 0) await TS.yieldFrame();
        pa.setY(i, sample(pa.getX(i), pa.getZ(i)).h);
      }
      pa.needsUpdate = true;
      geo.computeVertexNormals();

      const terrainUniforms = {
        uBiome: { value: biomeTex },
        uLdir: Uenv.uLdir, uLcol: Uenv.uLcol,
        uDay: Uenv.uDay, uNight: Uenv.uNight, uSunset: Uenv.uSunset,
        uFog: Uenv.uFog,
        uHalf: { value: HALF },
        uGrassA: Uenv.uGrassA, uGrassB: Uenv.uGrassB, uGrassC: Uenv.uGrassC,
        uMoss: Uenv.uMoss, uSand: Uenv.uSand, uRockA: Uenv.uRockA, uRockB: Uenv.uRockB,
        uSnow: Uenv.uSnow, uSnowLine: Uenv.uSnowLine, uSnowBand: Uenv.uSnowBand,
        uReefGlow: Uenv.uReefGlow, uKind: Uenv.uKind,
      };
      const terrainMat = TS.shader({
        uniforms: terrainUniforms,
        vs: /* glsl */`
          varying vec3 vWorld;
          varying vec3 vN;
          void main(){
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: TS.glsl.common + TS.glsl.noise + /* glsl */`
          uniform sampler2D uBiome;
          uniform vec3 uLdir[3];
          uniform vec3 uLcol[3];
          uniform float uDay, uNight, uSunset, uHalf, uSnowLine, uSnowBand, uKind;
          uniform vec3 uFog;
          uniform vec3 uGrassA, uGrassB, uGrassC, uMoss, uSand, uRockA, uRockB, uSnow, uReefGlow;
          varying vec3 vWorld;
          varying vec3 vN;

          float ah(vec2 p){ return texture2D(uBiome, (p + uHalf) / (uHalf * 2.0)).r * 2048.0 - 512.0; }

          void main(){
            vec3 N = normalize(vN);
            vec3 p = vWorld;
            vec2 uv = (p.xz + uHalf) / (uHalf * 2.0);
            vec4 bm = texture2D(uBiome, uv);
            float h = p.y;
            float moist = bm.g;
            float slope = bm.b;
            float forest = bm.a;

            // 大尺度色斑 / 中尺度纹理 / 微观颗粒
            vec2 q = p.xz;
            float dist = length(p - cameraPosition);
            float near = 1.0 - smoothstep(40.0, 620.0, dist);   // 近景细节权重
            float ldr = 1.0 - smoothstep(300.0, 2600.0, dist);  // 中景细节权重
            float n1 = ts_fbm2d(q * 0.0028 + 3.1);
            float n2 = ts_fbm2d(q * 0.011 - 5.7);
            float n3 = ts_fbm2d(q * 0.045 + 9.3);
            float n4 = ts_fbm2d(q * 0.13 - 2.2);

            // 基色（来自各星球生态调色板）
            vec3 grassA = uGrassA;
            vec3 grassB = uGrassB;
            vec3 grassC = uGrassC;
            vec3 moss   = uMoss;
            vec3 sand   = uSand;
            vec3 rock   = uRockA;
            vec3 rock2  = uRockB;
            vec3 snow   = uSnow;

            float micro1 = ts_fbm2d(q * 0.62 + 5.3);
            float micro2 = ts_fbm2d(q * 2.1 - 1.1);
            float micro3 = ts_fbm2d(q * 1.15 + 7.7);
            float micro4 = ts_fbm2d(q * 3.9 - 3.9);
            vec3 col = mix(grassA, grassB, smoothstep(0.22, 0.82, n1));
            col = mix(col, grassC, smoothstep(0.40, 0.92, n2) * 0.55);
            col = mix(col, moss, smoothstep(0.42, 0.9, n3) * (0.30 + 0.60 * (1.0 - n2)) * 0.9);
            col = mix(col, col * vec3(0.78, 0.98, 0.90), forest * 0.6);
            // 近景微斑：草色/泥土/落叶
            col = mix(col, vec3(0.075, 0.060, 0.038), smoothstep(0.62, 0.9, micro1) * 0.26 * near * (1.0 - forest * 0.6));
            col = mix(col, moss * 1.5, smoothstep(0.68, 0.95, micro2) * 0.26 * near);
            // 草地纹理：亮草尖 / 干草斑 / 细小色差
            col *= 0.70 + 0.60 * mix(0.5, micro3, ldr);
            col = mix(col, col * vec3(1.38, 1.26, 0.86), smoothstep(0.60, 0.92, micro2) * 0.34 * near);
            col += vec3(0.045, 0.095, 0.030) * smoothstep(0.62, 0.94, micro4) * near;

            // 沙滩/河岸
            float shore = smoothstep(5.0, 0.4, h);
            col = mix(col, sand, shore * (0.55 + 0.35 * n4));

            // 岩石（陡坡 + 高海拔）
            float rocky = smoothstep(0.16, 0.42, slope) * (0.5 + 0.5 * smoothstep(60.0, 240.0, h));
            col = mix(col, mix(rock, rock2, n2), clamp(rocky, 0.0, 0.92));
            // 高山剥蚀带
            col = mix(col, rock2, smoothstep(240.0, 340.0, h) * 0.55);

            // 雪线 / 冰壳 / 云顶（由生态参数驱动）
            float snowLine = uSnowLine + 55.0 * n1 + 24.0 * n2;
            float snowMask = smoothstep(snowLine, snowLine + uSnowBand, h) * (1.0 - smoothstep(0.34, 0.6, slope));
            snowMask = max(snowMask, smoothstep(uSnowLine + 95.0, uSnowLine + 155.0, h) * (1.0 - smoothstep(0.5, 0.72, slope)) * 0.9);
            if (uKind > 0.5 && uKind < 1.5) {
              // 冰壳：低处也结霜，草甸被霜壳覆盖
              snowMask = max(snowMask, smoothstep(0.30, 0.72, n2) * 0.55 * (1.0 - smoothstep(0.42, 0.62, slope)));
            }
            if (uKind > 2.5) {
              // 云顶：软化成云团，没有岩石/雪
              snowMask = 0.0;
            }
            col = mix(col, snow * (0.92 + 0.16 * n4), snowMask);

            // 潮湿河岸 & 森林地表加深
            col *= 1.0 - 0.22 * smoothstep(0.45, 0.9, moist) * (1.0 - shore);
            // 湿地/苔藓亮斑
            col += moss * smoothstep(0.70, 0.95, n3) * smoothstep(0.55, 0.9, moist) * 0.5;

            // 熔岩生态：玄武岩更暗，靠裂缝发光出效果
            if (uKind > 1.5 && uKind < 2.5) col *= 0.42;

            // 微小花簇/孢子（近景可见的彩色斑点）
            float flowers = step(0.78, ts_fbm2d(q * 1.05 + 17.3));
            float flowerMask = flowers * smoothstep(0.3, 0.7, n2) * (1.0 - snowMask) * smoothstep(0.1, 0.4, forest + 0.2);
            vec3 flowerCol = mix(vec3(0.75, 0.30, 0.85), vec3(0.95, 0.82, 0.35), step(0.5, ts_fbm2d(q * 0.5)));
            flowerMask *= smoothstep(0.45, 0.85, ts_fbm2d(q * 1.9 + 9.1)) * near;
            col = mix(col, col * 0.55 + flowerCol * 0.75, flowerMask * 0.7);

            // 微观明暗（含更细的草皮颗粒，仅近景）
            col *= 0.72 + 0.52 * n4;
            float grain = ts_fbm2d(q * 1.6 + 21.7) * 0.55 + ts_fbm2d(q * 4.3 - 6.1) * 0.45;
            col *= 1.0 + (grain - 0.5) * 0.55 * near;

            // 法线细节：多尺度噪声求导，制造草皮/碎石的凹凸
            float e = 0.9;
            float d1 = ts_fbm2d(q * 0.22 + 4.7);
            float d1x = ts_fbm2d((q + vec2(e, 0.0)) * 0.22 + 4.7) - d1;
            float d1z = ts_fbm2d((q + vec2(0.0, e)) * 0.22 + 4.7) - d1;
            float d2 = ts_fbm2d(q * 0.85 - 2.3);
            float d2x = ts_fbm2d((q + vec2(e, 0.0)) * 0.85 - 2.3) - d2;
            float d2z = ts_fbm2d((q + vec2(0.0, e)) * 0.85 - 2.3) - d2;
            vec3 bump = vec3(-(d1x * 5.0 + d2x * 2.2) * ldr, 0.0, -(d1z * 5.0 + d2z * 2.2) * ldr);
            N = normalize(N + bump * 0.55);

            // 三星方向光
            vec3 lit = vec3(0.0);
            float energy = 0.0;
            for (int i = 0; i < 3; i++){
              float ndl = max(dot(N, uLdir[i]), 0.0);
              float wrap = max((dot(N, uLdir[i]) + 0.28) / 1.28, 0.0);
              lit += col * uLcol[i] * (ndl * 1.15 + wrap * 0.18);
              energy += ndl;
            }
            // 天光 / 环境光（随昼、夜变化）
            vec3 skyAmb = mix(vec3(0.006, 0.010, 0.022), vec3(0.055, 0.075, 0.105), clamp(uDay, 0.0, 1.0));
            vec3 ambient = col * skyAmb * (0.55 + 0.45 * N.y) * 2.4;
            // 夜晚：微弱生物荧光在地表/苔藓
            float bio = smoothstep(0.42, 0.86, n3) * smoothstep(0.5, 0.85, moist) * uNight;
            ambient += vec3(0.03, 0.18, 0.12) * bio * 0.55;

            vec3 outc = lit + ambient;
            if (uKind > 3.5) {
              // 恒星光球：米粒对流 / 黑子 / 自发光等离子
              float cell = ts_fbm2d(q * 0.85 + 5.5);
              float cell2 = ts_fbm2d(q * 3.2 - 2.2);
              float gran = pow(clamp(cell * 0.6 + cell2 * 0.4, 0.0, 1.0), 1.5);
              float umbra = smoothstep(0.60, 0.88, n1) * smoothstep(0.45, 0.9, n3);
              vec3 plasma = mix(uGrassA, uGrassB, gran) * (0.85 + 1.05 * gran);
              plasma = mix(plasma, uMoss * 0.55, umbra * 0.9);
              float fil = smoothstep(0.70, 0.96, ts_fbm2d(q * 0.32 + 9.1));
              plasma += uGrassC * fil * 0.55;
              plasma += uGrassA * pow(gran, 4.0) * 0.65;
              outc = plasma;
            }

            // 熔岩生态：地壳裂缝与熔渣自发光
            if (uKind > 1.5 && uKind < 2.5) {
              float crack = smoothstep(0.58, 0.90, n2) * smoothstep(0.30, 0.72, n3);
              float vein = smoothstep(0.70, 0.95, ts_fbm2d(q * 0.95 + 3.3));
              vec3 lava = vec3(1.45, 0.40, 0.075);
              outc += lava * (crack * 0.50 + vein * 0.85) * (0.30 + 0.70 * slope);
              outc += vec3(1.05, 0.24, 0.05) * smoothstep(0.52, 0.94, micro2) * 0.30;
              outc += lava * pow(smoothstep(0.55, 1.0, micro1), 3.0) * 0.25;
            }
            // 云顶生态：云海反照，边缘更亮更软
            if (uKind > 2.5) {
              col *= 0.55;
              float soft = 0.45 + 0.55 * (1.0 - smoothstep(0.0, 0.35, slope));
              vec3 cloudTop = mix(vec3(0.22, 0.18, 0.165), vec3(0.62, 0.545, 0.46), clamp(uDay, 0.0, 1.0));
              outc = mix(outc, cloudTop * (0.55 + 0.60 * soft), 0.30);
              outc += vec3(0.05, 0.04, 0.035) * smoothstep(0.4, 0.9, n3);
            }

            // 高度雾 / 距离雾，隐藏地形边缘并衔接天空
            float fogA = smoothstep(1600.0, 5200.0, dist);
            outc = mix(outc, uFog, fogA * 0.92);

            gl_FragColor = vec4(outc, 1.0);
          }`,
      });
      const terrain = new T.Mesh(geo, terrainMat);
      terrain.frustumCulled = false;
      terrain.name = 'terrain';
      root.add(terrain);

      /* ---------- 水面（只在水位以下显示） ---------- */
      const waterGeo = new T.PlaneGeometry(SIZE, SIZE, 1, 1);
      waterGeo.rotateX(-Math.PI / 2);
      const water = new T.Mesh(waterGeo, TS.shader({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uBiome: { value: biomeTex },
          uLdir: Uenv.uLdir, uLcol: Uenv.uLcol,
          uDay: Uenv.uDay, uNight: Uenv.uNight,
          uSkyTop: Uenv.uSkyTop, uSkyMid: Uenv.uSkyMid, uSkyHor: Uenv.uSkyHor, uFog: Uenv.uFog,
          uHalf: { value: HALF },
          uWater0: Uenv.uWater0, uWater1: Uenv.uWater1, uWaterFoam: Uenv.uWaterFoam,
          uWaterEmis: Uenv.uWaterEmis, uWaterKind: Uenv.uWaterKind, uWaterFoamAmt: Uenv.uWaterFoamAmt,
        },
        vs: /* glsl */`
          varying vec3 vWorld;
          varying vec3 vN;
          void main(){
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: TS.glsl.common + TS.glsl.noise + /* glsl */`
          uniform sampler2D uBiome;
          uniform vec3 uLdir[3];
          uniform vec3 uLcol[3];
          uniform vec3 uSkyTop, uSkyMid, uSkyHor, uFog;
          uniform vec3 uWater0, uWater1, uWaterFoam, uWaterEmis;
          uniform float uDay, uNight, uHalf, uTime, uWaterKind, uWaterFoamAmt;
          varying vec3 vWorld;
          varying vec3 vN;

          void main(){
            vec2 uv = (vWorld.xz + uHalf) / (uHalf * 2.0);
            float h = texture2D(uBiome, uv).r * 2048.0 - 512.0;
            float depth = -h;
            if (depth < 0.25) discard;

            vec3 V = normalize(cameraPosition - vWorld);
            vec2 q = vWorld.xz;
            float t = uTime;
            float frac = fract(uWaterKind / 3.0);
            float kindLiquid = step(uWaterKind, 0.5);
            float kindIce = step(0.5, uWaterKind) * step(uWaterKind, 1.5);
            float kindLava = step(1.5, uWaterKind);

            // 多层波纹法线（冰面/熔岩面流动更慢）
            float speed = mix(1.0, 0.16, max(kindIce, kindLava));
            vec2 o1 = vec2(ts_snoise(vec3(q * 0.035 + t * 0.02 * speed, 0.0)), ts_snoise(vec3(q * 0.035 - t * 0.016 * speed, 3.7)));
            vec2 o2 = vec2(ts_snoise(vec3(q * 0.11 + t * 0.045 * speed, 1.3)), ts_snoise(vec3(q * 0.11 - t * 0.04 * speed, 5.1)));
            vec3 n = normalize(vec3(o1.x * 0.16 + o2.x * 0.07, 1.0, o1.y * 0.16 + o2.y * 0.07));

            float deep = smoothstep(2.0, 55.0, depth);
            vec3 col = mix(uWater0, uWater1, deep);
            // 天光反射
            float fres = pow(1.0 - max(dot(n, V), 0.0), 5.0);
            vec3 refl = mix(uSkyHor, uSkyTop, 0.35 + 0.3 * n.y);
            col = mix(col, refl, clamp(fres * mix(0.55, 0.34, max(kindIce, kindLava)) + 0.06, 0.0, 0.62));
            // 水流条带
            float flow = ts_fbm2d(vec2(q.x * 0.012, q.y * 0.045 + t * 0.06 * speed)) - 0.5;
            col *= 1.0 + flow * 0.16;

            // 冰壳：裂纹 + 霜层
            if (kindIce > 0.5) {
              float cr = ts_fbm2d(q * 0.05 + 7.7);
              float crack = smoothstep(0.46, 0.50, abs(cr - 0.5) * 2.0 + 0.42);
              float crack2 = smoothstep(0.74, 0.80, abs(ts_fbm2d(q * 0.16 - 2.3) - 0.5) * 2.0 + 0.62);
              col += vec3(0.16, 0.26, 0.34) * crack * 0.9 + vec3(0.22, 0.34, 0.42) * crack2;
              col = mix(col, vec3(0.72, 0.82, 0.90), smoothstep(0.42, 0.72, ts_fbm2d(q * 0.02 + 3.1)) * 0.35);
            }
            // 熔岩：自发光 + 结壳纹
            if (kindLava > 0.5) {
              float crust = smoothstep(0.40, 0.62, ts_fbm2d(q * 0.035 + 5.1));
              col = mix(col, vec3(0.10, 0.055, 0.045), crust * 0.85);
              col += uWaterEmis * (1.0 - crust) * (0.85 + 0.35 * sin(t * 0.8 + q.x * 0.01));
              col += uWaterEmis * smoothstep(0.62, 0.95, ts_fbm2d(q * 0.12 - t * 0.01)) * 0.7;
              col *= 1.0 + 0.25 * ts_fbm2d(vec2(q.x * 0.006, q.y * 0.014 + t * 0.02));
            }

            // 三星高光 + 碎金
            for (int i = 0; i < 3; i++){
              vec3 H = normalize(uLdir[i] + V);
              float sp = pow(max(dot(n, H), 0.0), 1500.0);
              float broad = pow(max(dot(n, H), 0.0), 120.0) * 0.020;
              col += uLcol[i] * (sp * mix(0.26, 0.10, max(kindIce, kindLava)) + broad);
            }
            float glitter = smoothstep(0.72, 0.96, ts_vnoise2(q * 2.6 + t * 0.3)) * smoothstep(0.62, 0.92, ts_vnoise2(q * 1.1 - t * 0.15));
            col += vec3(1.0, 0.92, 0.74) * glitter * 0.03 * uDay * kindLiquid;

            // 岸边白沫（冰/熔岩换成霜边/熔渣边）
            float foam = smoothstep(1.2, 0.10, depth) * (0.35 + 0.45 * ts_fbm2d(q * 0.9 + t * 0.1));
            vec3 foamCol = mix(uWaterFoam, vec3(0.55, 0.30, 0.16), kindLava);
            col = mix(col, foamCol, foam * uWaterFoamAmt);

            // 夜间微弱磷光
            col += vec3(0.02, 0.11, 0.10) * uNight * smoothstep(0.4, 0.9, ts_fbm2d(q * 0.4 + t * 0.02)) * (1.0 - deep * 0.5) * kindLiquid;

            float dist = length(vWorld - cameraPosition);
            col = mix(col, uFog, smoothstep(1500.0, 4800.0, dist) * 0.9);

            float alpha = mix(0.72, 0.94, deep);
            alpha = max(alpha, foam * 0.8);
            if (kindIce > 0.5) alpha = max(alpha, 0.96);
            gl_FragColor = vec4(col, alpha);
          }`,
      }));
      water.position.y = WATER;
      water.frustumCulled = false;
      water.renderOrder = 2;
      if (P.water.on === false) water.visible = false;
      root.add(water);

      /* ---------- 天空穹顶 ---------- */
      const bodySky = P.sky.body;
      const skyUniforms = {
        uLdir: Uenv.uLdir, uLcol: Uenv.uLcol,
        uDay: Uenv.uDay, uNight: Uenv.uNight, uSunset: Uenv.uSunset,
        uSkyTop: Uenv.uSkyTop, uSkyMid: Uenv.uSkyMid, uSkyHor: Uenv.uSkyHor,
        uGalN: { value: new T.Vector3(0.35, 0.55, -0.76).normalize() },
        uStars: { value: 0 },
        uSpace: { value: P.sky.spaceSky ? 1 : 0 },
        uAurora: { value: P.sky.aurora },
        uAuroraCol: c3(P.sky.auroraCol), uAuroraCol2: c3(P.sky.auroraCol2),
        uBodyVis: { value: 0 },
        uBodyDir: { value: new T.Vector3(0, 1, 0) },
        uBodyU: { value: new T.Vector3(1, 0, 0) },
        uBodyV: { value: new T.Vector3(0, 0, 1) },
        uBodySize: { value: bodySky ? bodySky.size : 0.2 },
        uBodyRingInner: { value: bodySky ? bodySky.ringInner : 1.4 },
        uBodyRingOuter: { value: bodySky ? bodySky.ringOuter : 2.5 },
        uBodyBands: { value: bodySky ? bodySky.bands : 14 },
        uBodyColA: c3(bodySky ? bodySky.colA : [0.8, 0.7, 0.55]),
        uBodyColB: c3(bodySky ? bodySky.colB : [0.95, 0.9, 0.8]),
      };
      const sky = new T.Mesh(new T.SphereGeometry(14000, 48, 24), TS.shader({
        side: T.BackSide, depthWrite: false, depthTest: false, transparent: false,
        uniforms: skyUniforms,
        vs: /* glsl */`
          varying vec3 vDir;
          void main(){
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vDir = normalize(wp.xyz - cameraPosition);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: TS.glsl.common + TS.glsl.noise + /* glsl */`
          uniform vec3 uLdir[3];
          uniform vec3 uLcol[3];
          uniform vec3 uSkyTop, uSkyMid, uSkyHor, uGalN;
          uniform vec3 uAuroraCol, uAuroraCol2;
          uniform vec3 uBodyDir, uBodyU, uBodyV, uBodyColA, uBodyColB;
          uniform float uDay, uNight, uSunset, uStars, uTime, uAurora, uBodyVis, uSpace;
          uniform float uBodySize, uBodyRingInner, uBodyRingOuter, uBodyBands;
          varying vec3 vDir;

          void main(){
            vec3 d = normalize(vDir);
            float up = clamp(d.y, -1.0, 1.0);

            // 三段渐变：地平暖霞 → 中空紫罗兰 → 天顶深靛
            vec3 top = uSkyTop;
            vec3 mid = uSkyMid;
            vec3 hor = uSkyHor;
            float h1 = smoothstep(-0.02, 0.30, up);      // 地平 → 中空
            float h2 = smoothstep(0.18, 0.82, up);       // 中空 → 天顶
            vec3 col = mix(hor, mid, h1);
            col = mix(col, top, h2);
            // 地平线最下方再压暖一点
            col = mix(col, hor * 1.05, smoothstep(0.055, -0.02, up) * 0.55);

            // 三颗恒星：本影/光晕/大气散射近地平
            for (int i = 0; i < 3; i++){
              vec3 L = uLdir[i];
              float sd = max(dot(d, L), 0.0);
              float ang = acos(clamp(dot(d, L), -1.0, 1.0));
              // 大范围闪耀
              col += uLcol[i] * pow(sd, 4.0) * 0.085;
              // 日冕
              col += uLcol[i] * exp(-ang * 20.0) * 0.50;
              col += uLcol[i] * exp(-ang * 6.0) * 0.10;
              // 日盘（HDR，给 bloom）
              float disk = smoothstep(0.0140, 0.0090, ang);
              col += uLcol[i] * disk * 4.6;
              // 星体边缘暖色
              col += uLcol[i] * smoothstep(0.032, 0.011, ang) * 0.42;
              // 地平线附近的大气增亮
              vec2 hd = normalize(vec2(d.x, d.z) + 1e-5);
              vec2 hl = normalize(vec2(L.x, L.z) + 1e-5);
              float az = pow(max(dot(hd, hl), 0.0), 5.0);
              float low = smoothstep(0.24, -0.04, L.y) * smoothstep(-0.10, 0.24, up);
              col += uLcol[i] * az * low * 0.34;
            }

            // 地平线薄雾
            col += uSkyHor * exp(-abs(up) * 11.0) * 0.30;

            // 夜间银河 + 星际尘埃
            float nf = max(uNight, uSpace);
            if (nf > 0.005){
              float band = exp(-pow(dot(d, uGalN) * 2.6, 2.0));
              float dust = ts_fbm3(d * 5.0 + vec3(3.1)) * 0.5 + 0.5;
              vec3 gal = mix(vec3(0.02, 0.035, 0.06), vec3(0.09, 0.08, 0.13), dust);
              col += gal * band * nf * 0.55;
              // 极光：南北地平上方的幕帘
              float north = smoothstep(0.05, 0.45, d.z) * exp(-pow((up - 0.18) / 0.16, 2.0));
              float curtain = pow(0.5 + 0.5 * sin(d.x * 9.0 + uTime * 0.45 + sin(d.z * 6.0) * 2.0), 4.0);
              float curtain2 = pow(0.5 + 0.5 * sin(d.x * 17.0 - uTime * 0.3 + 1.7), 6.0);
              col += uAuroraCol * north * (curtain * 0.55 + curtain2 * 0.25) * uNight * 1.2 * uAurora;
              col += uAuroraCol2 * north * curtain2 * 0.35 * uNight * uAurora;
            }

            // 天上的巨行星（冰卫星 / 熔岩卫星视角）
            if (uBodyVis > 0.001 && dot(d, uBodyDir) > 0.2){
              float ang = acos(clamp(dot(d, uBodyDir), -1.0, 1.0));
              float r = ang / uBodySize;
              // 环：投影到行星赤道面
              vec2 pp = vec2(dot(d, uBodyU), dot(d, uBodyV));
              float rho = length(pp);
              float ringT = (rho - 1.0) / (uBodyRingOuter / uBodyRingInner - 1.0);
              float ringMask = smoothstep(0.0, 0.05, ringT) * (1.0 - smoothstep(0.92, 1.0, ringT));
              vec3 ringCol = mix(uBodyColA * 0.85, uBodyColB, 0.45 + 0.35 * sin(ringT * 46.0));
              ringCol *= 0.55 + 0.45 * smoothstep(0.1, 0.55, fract(ringT * 5.3));
              // 环被行星遮挡的那一半
              float behindBody = step(rho, uBodySize * 1.0) * 0.35 + 0.65;
              float ringVis = uNight > 0.02 ? mix(0.35, 1.0, uNight) : 0.55;
              ringVis *= mix(0.35, 1.0, clamp(uDay + uSunset * 0.8, 0.0, 1.0));
              col += ringCol * ringMask * behindBody * ringVis * uBodyVis * 0.55;

              if (r < 1.05){
                // 行星本体：Lambert + 条带 + 临边昏暗
                vec3 nrm = normalize(d - uBodyDir * (1.0 - r * r * 0.5));
                float lam = 0.0;
                for (int i = 0; i < 3; i++) lam += max(dot(nrm, uLdir[i]), 0.0);
                lam = clamp(lam, 0.0, 1.6);
                float bands = 0.5 + 0.5 * sin(dot(d, uBodyU) * uBodyBands * 6.0 + ts_fbm3(d * 9.0) * 2.0);
                vec3 pc = mix(uBodyColA, uBodyColB, bands);
                pc *= 0.16 + 1.05 * lam * (0.25 + 0.75 * uDay + 0.35 * uSunset);
                // 临边
                pc *= 0.55 + 0.55 * sqrt(max(0.0, 1.0 - r * r));
                float edge = smoothstep(1.05, 0.96, r);
                col = mix(col, pc, edge * uBodyVis);
                // 大气边缘光
                col += uBodyColB * smoothstep(1.16, 1.0, r) * smoothstep(0.94, 1.0, r) * 0.35 * uBodyVis * (0.3 + uDay);
              }
            }

            // 天顶/地平线收束，避免球壳痕迹
            col *= 0.92 + 0.08 * smoothstep(-0.2, 0.3, up);
            gl_FragColor = vec4(col, 1.0);
          }`,
      }));
      sky.renderOrder = -20;
      sky.frustumCulled = false;
      root.add(sky);

      /* ---------- 星空 ---------- */
      const starN = Math.max(2500, Math.min(7000, (TS.q.stars | 0) * 0.36));
      const srng = T.Math && T.Math.generateUUID ? T.Math.generateUUID : (() => 0);
      const sRnd = M.rng(0x3a91c7);
      const sPos = new Float32Array(starN * 3), sCol = new Float32Array(starN * 3), sSize = new Float32Array(starN), sPhase = new Float32Array(starN);
      const vv = new T.Vector3();
      for (let i = 0; i < starN; i++) {
        // 60% 银河带分布
        if (sRnd() < 0.6) {
          const th = sRnd() * Math.PI * 2;
          const n = new T.Vector3(0.35, 0.55, -0.76).normalize();
          const u = new T.Vector3(0, 0, 1).cross(n).normalize();
          const v2 = new T.Vector3().crossVectors(n, u).normalize();
          vv.copy(u).multiplyScalar(Math.cos(th)).addScaledVector(v2, Math.sin(th)).addScaledVector(n, M.gauss(sRnd) * 0.11).normalize();
        } else {
          const u2 = sRnd() * 2 - 1, th = sRnd() * Math.PI * 2;
          const r = Math.sqrt(1 - u2 * u2);
          vv.set(Math.cos(th) * r, u2, Math.sin(th) * r);
        }
        vv.multiplyScalar(11000);
        sPos[i * 3] = vv.x; sPos[i * 3 + 1] = vv.y; sPos[i * 3 + 2] = vv.z;
        const temp = sRnd();
        const cr = temp < 0.3 ? [0.65, 0.78, 1] : temp < 0.7 ? [1, 0.94, 0.85] : [1, 0.76, 0.52];
        const b = 0.4 + Math.pow(sRnd(), 2.6) * 2.2;
        sCol[i * 3] = cr[0] * b; sCol[i * 3 + 1] = cr[1] * b; sCol[i * 3 + 2] = cr[2] * b;
        sSize[i] = 1.0 + Math.pow(sRnd(), 2.2) * 2.6;
        sPhase[i] = sRnd() * 100;
      }
      const sg = new T.BufferGeometry();
      sg.setAttribute('position', new T.BufferAttribute(sPos, 3));
      sg.setAttribute('aColor', new T.BufferAttribute(sCol, 3));
      sg.setAttribute('aSize', new T.BufferAttribute(sSize, 1));
      sg.setAttribute('aPhase', new T.BufferAttribute(sPhase, 1));
      const starMat = TS.shader({
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false,
        uniforms: { uNight: Uenv.uNight, uSpace: { value: P.sky.spaceSky ? 1 : 0 } },
        vs: /* glsl */`
          attribute vec3 aColor; attribute float aSize, aPhase;
          uniform float uTime, uPixelRatio;
          varying vec3 vCol; varying float vA;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            float tw = 0.75 + 0.25 * sin(uTime * 1.2 + aPhase * 6.2831);
            vCol = aColor * tw;
            vA = tw;
            gl_PointSize = aSize * uPixelRatio;
          }`,
        fs: /* glsl */`
          uniform float uNight, uSpace;
          varying vec3 vCol; varying float vA;
          void main(){
            float nf2 = max(uNight, uSpace * 0.95);
            if (nf2 < 0.02) discard;
            vec2 d = gl_PointCoord - 0.5;
            float r = length(d) * 2.0;
            float a = smoothstep(1.0, 0.1, r) * (0.8 + 0.4 * exp(-r * r * 4.0));
            gl_FragColor = vec4(vCol, a * vA * nf2);
          }`,
      });
      const stars = new T.Points(sg, starMat);
      stars.renderOrder = -15;
      stars.frustumCulled = false;
      root.add(stars);

      /* ---------- 云层（两层） ---------- */
      const cloudDefs = [
        { y: P.sky.cloudY[0], scale: 0.00026, speed: 0.0011, opacity: 0.72, seed: 1.7 },
        { y: P.sky.cloudY[1], scale: 0.00012, speed: 0.0006, opacity: 0.42, seed: 5.3 },
      ];
      const clouds = [];
      for (const c of cloudDefs) {
        const g = new T.PlaneGeometry(30000, 30000, 1, 1);
        g.rotateX(-Math.PI / 2);
        const mat = TS.shader({
          transparent: true, depthWrite: false, side: T.DoubleSide,
          uniforms: {
            uLdir: Uenv.uLdir, uLcol: Uenv.uLcol,
            uDay: Uenv.uDay, uNight: Uenv.uNight, uSunset: Uenv.uSunset,
            uSkyHor: Uenv.uSkyHor, uSkyMid: Uenv.uSkyMid, uSkyTop: Uenv.uSkyTop,
            uFog: Uenv.uFog,
            uCloudLit: Uenv.uCloudLit, uCloudCover: Uenv.uCloudCover,
            uScale: { value: c.scale },
            uSpeed: { value: c.speed },
            uOpacity: { value: c.opacity },
            uSeed: { value: c.seed },
          },
          vs: /* glsl */`
            varying vec2 vUv; varying vec3 vWorld;
            void main(){
              vUv = uv;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorld = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }`,
          fs: TS.glsl.common + TS.glsl.noise + /* glsl */`
            uniform vec3 uLdir[3];
            uniform vec3 uLcol[3];
            uniform vec3 uSkyHor, uSkyMid, uSkyTop, uFog, uCloudLit;
            uniform float uDay, uNight, uSunset, uScale, uSpeed, uOpacity, uSeed, uTime, uCloudCover;
            varying vec2 vUv; varying vec3 vWorld;
            void main(){
              vec3 V = normalize(cameraPosition - vWorld);
              // 掠射角淡出，避免云层在地平线糊成一片
              float graze = smoothstep(0.02, 0.30, -V.y);
              if (graze < 0.004) discard;

              vec2 uv = vWorld.xz * uScale + vec2(uSeed * 3.1, uSeed * 1.7);
              float t = uTime * uSpeed * 60.0;
              vec2 q = uv + vec2(t, t * 0.55);
              float n = ts_fbm5(vec3(q * 1.9, uSeed + t * 0.10));
              float n2 = ts_fbm4(vec3(q * 5.7 + 3.1, uSeed * 2.0));
              float n3 = ts_fbm3(vec3(q * 14.0 - 7.2, uSeed * 3.0));
              float base = n * 0.62 + n2 * 0.28 + n3 * 0.10;
              // 云团：少量浓密块 + 大量丝缕
              float puff = smoothstep(0.52, 0.74, base);
              float wisp = smoothstep(0.40, 0.58, base) * 0.55;
              float cover = clamp(puff + wisp * (0.55 - puff), 0.0, 1.0);
              // 生态档案里的云量
              cover *= uCloudCover;
              // 边缘被风撕碎
              float streak = ts_fbm3(vec3(uv.x * 22.0, uv.y * 3.2 + t * 1.6, uSeed));
              cover *= 0.42 + 0.86 * smoothstep(-0.30, 0.55, streak);
              cover = clamp(cover * graze, 0.0, 1.0);
              if (cover < 0.02) discard;

              // 云色：以天空中间色为底，太阳方向加亮/加暖
              vec3 lit = mix(uSkyMid * 1.15 + uSkyHor * 0.42, uCloudLit, clamp(uDay, 0.0, 1.0) * 0.72);
              vec3 shade = uSkyMid * 0.85 + uSkyTop * 0.30;
              float thick = smoothstep(0.35, 0.95, cover);
              vec3 col = mix(lit, shade, thick * 0.72);

              // 三星透射：云薄处透出暖光（只算地平线以上的恒星）
              vec3 trans = vec3(0.0);
              for (int i = 0; i < 3; i++){
                float above = smoothstep(-0.04, 0.18, uLdir[i].y);
                float back = pow(max(dot(-V, uLdir[i]), 0.0), 3.0);
                float near = exp(-acos(clamp(dot(normalize(vec3(V.x, 0.0, V.z)), normalize(vec3(uLdir[i].x, 0.0, uLdir[i].z))), -1.0, 1.0)) * 1.6);
                trans += uLcol[i] * (back * 0.55 + near * 0.20) * above;
              }
              col += trans * (0.30 + 0.70 * (1.0 - thick)) * 0.80;
              // 逆光银边
              col += (1.0 - thick) * 0.05 * (1.0 - graze * 0.5);

              float dist = length(vWorld - cameraPosition);
              col = mix(col, uFog, smoothstep(9000.0, 22000.0, dist));

              float alpha = cover * uOpacity;
              gl_FragColor = vec4(col, alpha);
            }`,
        });
        const m = new T.Mesh(g, mat);
        m.position.y = c.y;
        m.renderOrder = 6;
        m.frustumCulled = false;
        root.add(m);
        clouds.push(m);
      }

      /* ---------- 远山剪影（遮盖地形边缘） ---------- */
      const farGeo = new T.ConeGeometry(1, 1, 6, 1);
      const farMat = TS.shader({
        depthWrite: false,
        uniforms: { uFog: Uenv.uFog, uNight: Uenv.uNight, uDay: Uenv.uDay },
        vs: /* glsl */`
          varying vec3 vWorld; varying vec3 vN;
          void main(){
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: /* glsl */`
          uniform vec3 uFog;
          uniform float uNight, uDay;
          varying vec3 vWorld; varying vec3 vN;
          void main(){
            float up = smoothstep(0.0, 0.55, normalize(vN).y);
            vec3 c = mix(vec3(0.10, 0.12, 0.16), vec3(0.26, 0.24, 0.28), up);
            c = mix(c, uFog, 0.55);
            gl_FragColor = vec4(c, 1.0);
          }`,
      });
      const farMt = new T.InstancedMesh(farGeo, farMat, 54);
      const dummy = new T.Object3D();
      const fRnd = M.rng(0x7c3a2b);
      for (let i = 0; i < 54; i++) {
        const a = (i / 54) * Math.PI * 2 + fRnd() * 0.09;
        const r = 5600 + fRnd() * 2600;
        const w = 620 + fRnd() * 1100;
        const h = 520 + Math.pow(fRnd(), 1.5) * 1500;
        dummy.position.set(Math.cos(a) * r, h * 0.5 - 150, Math.sin(a) * r);
        dummy.rotation.y = fRnd() * 6.28;
        dummy.scale.set(w, h, w);
        dummy.updateMatrix();
        farMt.setMatrixAt(i, dummy.matrix);
      }
      farMt.instanceMatrix.needsUpdate = true;
      farMt.frustumCulled = false;
      root.add(farMt);

      /* ---------------------------------------------------------- update */
      const sunLocal = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
      const planetToSun = new T.Vector3();
      const centroid = new T.Vector3();
      const axis = new T.Vector3();
      const upV = new T.Vector3();
      const eastV = new T.Vector3();
      const northV = new T.Vector3();
      const worldY = new T.Vector3(0, 1, 0);
      const tmpC = new T.Color();
      const bodyDirV = new T.Vector3();
      const WARM_SUN = new T.Color(1.0, 0.63, 0.36);
      const bodyKey = P.key;
      // 生态圈所在的母天体（用于恒星方向与天上巨行星的计算）
      const hostPos = () => {
        if (P.key === 'trisolaris') return TS.orbit.pos.trisolaris;
        if (TS.orbit.pos[P.key]) return TS.orbit.pos[P.key];
        return TS.orbit.pos.ice;      // 冰/熔岩卫星 + 巨行星云海
      };

      const env = {
        group: root,
        scene,
        profile: P,
        biome: P.biome,
        biomeName: P.name,
        biomeTagline: P.tagline,
        biomeTex,
        size: SIZE,
        sample,
        riverX,
        heightAt: (x, z) => sample(x, z).h,
        slopeAt: (x, z) => sample(x, z).s,
        moistureAt: (x, z) => sample(x, z).m,
        forestAt: (x, z) => sample(x, z).f,
        U: Uenv,
        stats: {
          sunAlt: 0, sunCount: 0, night: 0, day: 1, temp: 24, wind: 3,
          era: '恒纪元', elevation: 20,
        },
        entrySkyT: 0,
        sunGain: [1, 1, 1],
        // 相机高度参考
        setEntry(t) { env.entrySkyT = t; },
        update(t, dt) {
          const planet = hostPos();
          // 三颗恒星方向（世界），相对行星
          centroid.copy(planet).multiplyScalar(-1).normalize();
          axis.copy(centroid).cross(worldY);
          if (axis.lengthSq() < 1e-4) axis.set(1, 0, 0);
          axis.normalize();

          const ph = (t - env.entrySkyT) * 0.0315 + 0.06;   // 200s 周期
          const elev = 0.34 + 0.95 * Math.sin(ph);
          upV.copy(centroid).applyAxisAngle(axis, Math.PI / 2 - elev);
          upV.applyAxisAngle(centroid, ph * 0.22).normalize();
          eastV.crossVectors(worldY, upV);
          if (eastV.lengthSq() < 1e-4) eastV.set(1, 0, 0);
          eastV.normalize();
          northV.crossVectors(upV, eastV).normalize();

          let maxAlt = -1, sunCount = 0;
          const alts = [0, 0, 0];
          for (let i = 0; i < 3; i++) {
            planetToSun.copy(TS.lights.pos[i]).sub(planet).normalize();
            // 方向在本地上/东/北坐标系的投影
            const lx = planetToSun.dot(eastV);
            const ly = planetToSun.dot(upV);
            const lz = planetToSun.dot(northV);
            let d = sunLocal[i].set(lx, ly, lz);
            if (d.lengthSq() < 1e-6) d.set(0, 1, 0);
            d.normalize();
            // 适度放大三日之间的角距，让“三日凌空”更具戏剧性
            d.x *= 2.05; d.z *= 2.05; d.normalize();
            alts[i] = Math.asin(clamp(d.y, -1, 1));
            maxAlt = Math.max(maxAlt, d.y);
            if (d.y > 0.015) sunCount++;
            Uenv.uLdir.value[i].copy(d);
            // 光照颜色：太阳颜色×强度（线性 HDR 方向光）+ 日产/日落偏暖
            const warm = 1 - smoothstep(-0.04, 0.34, d.y);
            tmpC.copy(TS.lights.color[i]).lerp(WARM_SUN, warm * 0.55).multiplyScalar(TS.lights.power[i] * 0.74);
            Uenv.uLcol.value[i].copy(tmpC);
            // 地平线以下的恒星不再产生镜头耀光
            env.sunGain[i] = smoothstep(-0.02, 0.14, d.y);
          }
          const day = smoothstep(-0.10, 0.16, maxAlt);
          const night = 1 - smoothstep(-0.20, 0.05, maxAlt);
          const sunset = smoothstep(-0.14, 0.01, maxAlt) * (1 - smoothstep(0.02, 0.30, maxAlt));
          Uenv.uDay.value = day;
          Uenv.uNight.value = night;
          Uenv.uSunset.value = sunset;

          // 天空/雾颜色（来自生态档案）
          const SK = P.sky;
          const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
          const top = mix3(SK.nightTop, mix3(SK.dayTop, SK.duskTop, sunset * 0.80), day);
          const mid = mix3(SK.nightMid, mix3(SK.dayMid, SK.duskMid, sunset), day);
          const hor = mix3(SK.nightHor, mix3(SK.dayHor, SK.duskHor, sunset), day);
          Uenv.uSkyTop.value.setRGB(top[0], top[1], top[2]);
          Uenv.uSkyMid.value.setRGB(mid[0], mid[1], mid[2]);
          Uenv.uSkyHor.value.setRGB(hor[0], hor[1], hor[2]);
          // 雾：以地平色为主但去饱和、压暗，避免远景糊成一片暖黄
          const fogL = (hor[0] * 0.6 + hor[1] * 0.3 + hor[2] * 0.1);
          Uenv.uFog.value.setRGB(
            lerp(hor[0], fogL, 0.30) * 0.78 + mid[0] * 0.18,
            lerp(hor[1], fogL, 0.30) * 0.78 + mid[1] * 0.18,
            lerp(hor[2], fogL, 0.30) * 0.78 + mid[2] * 0.18
          );

          // 天上的巨行星：按真实轨道位置换算到本地天空坐标系
          if (bodySky) {
            const bKey = P.key === 'giant' ? 'ice' : 'giant';
            const bPos = TS.orbit && TS.orbit.pos ? TS.orbit.pos[bKey] : null;
            if (bPos) {
              bodyDirV.copy(bPos).sub(planet).normalize();
              const bx = bodyDirV.dot(eastV), by = bodyDirV.dot(upV), bz = bodyDirV.dot(northV);
              skyUniforms.uBodyDir.value.set(bx, by, bz).normalize();
              // 投影到天空坐标系的两个切向轴，供环面使用
              skyUniforms.uBodyU.value.set(1, 0, 0).addScaledVector(skyUniforms.uBodyDir.value, -skyUniforms.uBodyDir.value.x).normalize();
              skyUniforms.uBodyV.value.crossVectors(skyUniforms.uBodyDir.value, skyUniforms.uBodyU.value).normalize();
              skyUniforms.uBodyVis.value = 1.0;
            }
          }

          // 云层缓慢移动
          for (let i = 0; i < clouds.length; i++) {
            clouds[i].position.x = cameraX * 0.35;
            clouds[i].position.z = cameraZ * 0.35;
          }

          // 环境读数
          const maxAltDeg = Math.asin(clamp(Math.max(-1, Math.min(1, maxAlt)), -1, 1)) * 180 / Math.PI;
          env.stats.sunAlt = maxAltDeg;
          env.stats.sunCount = sunCount;
          env.stats.night = night;
          env.stats.day = day;
          env.stats.temp = Math.round(
            (P.key === 'lava' ? 300 : P.key === 'ice' ? -145 : P.key === 'giant' ? -96 : -28) +
            88 * day + 10 * Math.sin(t * 0.07) + sunCount * 4
          );
          env.stats.wind = +(2.2 + 2.6 * Math.abs(Math.sin(t * 0.11 + 0.7)) + 0.6 * Math.sin(t * 0.37) + (P.key === 'giant' ? 60 : 0)).toFixed(1);
          env.stats.elevation = +(upV.y * 1000).toFixed(0);
          env.stats.era = sunCount >= 3 ? '三日凌空' : sunCount === 2 ? '双日纪' : sunCount === 1 ? (day > 0.5 ? '恒纪元' : '黄昏过渡') : '长夜 · 乱纪元';
          return env.stats;
        },
        sunWorld(i, out, camPos) {
          out.copy(sunLocal[i]).multiplyScalar(9000).add(camPos);
          return out;
        },
      };

      let cameraX = 0, cameraZ = 0;
      env.setCameraRef = (x, z) => { cameraX = x; cameraZ = z; };

      return env;
    },
  };
})();
