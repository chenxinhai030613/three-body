/* =========================================================================
   三体 · 三日凌空 — suns.js
   三颗恒星：
     甲 sunA — G2V 金白黄矮星（视觉半径 2.0）
     乙 sunB — K1V 橙金矮星（1.62）
     丙 sunC — M5.5Ve 暗红耀星（1.22，周期性耀斑爆发）
   组成：
     · 光球：domain warp + Worley 米粒组织 / 超米粒网 / 黑子（本影+半影+不规则边界）
              / 光斑 / 临边昏暗 + 临边色偏，随时间缓慢沸腾
     · 色球：略大一层球壳，边缘细亮环 + 针状体闪烁
     · 日冕：相机朝向 billboard，多层径向衰减 + 世界空间角向冕流 / 流苏 / 缓慢脉动
     · 丙星耀斑：周期尖峰闪光 + 角向喷流 + 外层闪光 billboard
   位置只读 TS.lights.pos[0..2]（由 orbits.js 每帧更新），本模块只负责“样子”。

   说明：后处理是 ACES + bloom，任何 >3.5 的线性亮度都会被压成白色。因此本模块
   把圆面亮度控制在“能看见临边昏暗与米粒层次”的区间（盘心约 1.5–2.5 HDR），
   色相主要靠 临边/暗纹的色温偏移 + 色球 + 日冕，而不是把盘面烧白。
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, M = TS.math;

  /* --------------------------------------------------------------- 星体参数 */
  const DEFS = [
    {
      // 甲：G2V 金白 —— 米粒细密、黑子稀疏、冕流规矩
      key: 'sunA', idx: 0,
      name: '恒星 · 甲', en: 'SUN A · G2V', hud: '#ffe9c4',
      intensity: 2.07,
      core: [1.0, 0.875, 0.700], limb: [1.0, 0.400, 0.095], spot: [0.50, 0.24, 0.080],
      granScale: 30.0, flow: 0.050, spin: 0.048,
      spotScale: 3.20, spotThreshold: 0.38, spotDark: 0.93, facula: 1.00,
      chroma: [1.0, 0.52, 0.19], chromaIntensity: 0.18, spicScale: 42.0, spicSpeed: 2.6,
      corona: {
        outer: 4.30,
        colIn: [1.0, 0.84, 0.64], colMid: [1.0, 0.55, 0.23], colOut: [0.84, 0.34, 0.12],
        bright: [0.88, 0.66, 0.32],
        turb: 1.55, seed: 0.37, pulse: 0.45,
      },
      flare: 0,
      focus: { radius: 9.0, fov: 34.0, theta: 2.05, phi: 1.15 },
      info: {
        title: '恒星 · 甲',
        subtitle: 'SUN A · G2V 黄矮星',
        desc: '三体世界最明亮的一颗太阳：约 5800 K 的 G2V 型主序星，直径约 140 万公里。金白色的光球上密布米粒状对流胞与稀疏黑子群，色球和日冕向真空抛出淡金色的冕流。它是三体行星白昼的主要光源，也是“三日”中最接近人类太阳的一颗。',
        stats: [['光谱型', 'G2V'], ['表面温度', '5,800 K'], ['半径', '1.00 R☉'], ['自转周期', '约 25 天'], ['视觉半径', '2.0']],
      },
    },
    {
      // 乙：K1V 橙金 —— 米粒稍大、黑子成双成群、冕流更暖
      key: 'sunB', idx: 1,
      name: '恒星 · 乙', en: 'SUN B · K1V', hud: '#ffbe78',
      intensity: 1.85,
      core: [1.0, 0.660, 0.285], limb: [1.0, 0.260, 0.045], spot: [0.45, 0.19, 0.045],
      granScale: 23.0, flow: 0.046, spin: 0.040,
      spotScale: 2.70, spotThreshold: 0.34, spotDark: 0.93, facula: 0.90,
      chroma: [1.0, 0.36, 0.10], chromaIntensity: 0.20, spicScale: 34.0, spicSpeed: 2.2,
      corona: {
        outer: 4.10,
        colIn: [1.0, 0.72, 0.44], colMid: [1.0, 0.43, 0.13], colOut: [0.80, 0.26, 0.075],
        bright: [0.85, 0.70, 0.33],
        turb: 1.30, seed: 1.71, pulse: 0.60,
      },
      flare: 0,
      focus: { radius: 8.2, fov: 34.0, theta: 3.65, phi: 1.18 },
      info: {
        title: '恒星 · 乙',
        subtitle: 'SUN B · K1V 橙矮星',
        desc: '一颗约 5000 K 的 K1V 型橙矮星，质量约为太阳的 0.85 倍，表面偏橙金。它的对流胞比甲更大、寿命更长，黑子常成对出现并伴随大片光斑；日冕里层带着明显的暖橙色，冕流比甲更浓、更舒展。',
        stats: [['光谱型', 'K1V'], ['表面温度', '5,000 K'], ['半径', '0.85 R☉'], ['自转周期', '约 30 天'], ['视觉半径', '1.62']],
      },
    },
    {
      // 丙：M5.5Ve 暗红耀星 —— 粗糙米粒、巨大黑子、狂暴日冕、周期性耀斑
      key: 'sunC', idx: 2,
      name: '恒星 · 丙', en: 'SUN C · M5.5Ve', hud: '#ff7a4d',
      intensity: 1.45,
      core: [1.0, 0.200, 0.040], limb: [0.70, 0.080, 0.010], spot: [0.40, 0.085, 0.014],
      granScale: 6.5, flow: 0.070, spin: 0.080,
      spotScale: 1.80, spotThreshold: 0.15, spotDark: 0.92, facula: 0.75,
      chroma: [1.0, 0.16, 0.032], chromaIntensity: 0.28, spicScale: 26.0, spicSpeed: 3.4,
      corona: {
        outer: 4.80,
        colIn: [1.0, 0.38, 0.13], colMid: [0.90, 0.20, 0.055], colOut: [0.72, 0.10, 0.030],
        bright: [0.88, 0.66, 0.30],
        turb: 2.10, seed: 3.14, pulse: 0.85,
      },
      flare: 1, // 耀斑
      focus: { radius: 7.0, fov: 34.0, theta: 1.35, phi: 1.12 },
      info: {
        title: '恒星 · 丙',
        subtitle: 'SUN C · M5.5Ve 红矮星',
        desc: '三颗太阳里最小、最暗的一颗：约 3200 K 的 M5.5Ve 型红矮星。它是一颗活跃的耀星——巨大的暗黑子群覆盖了小半个光球，日冕比另外两颗更狂暴、更不规则，并且每隔约十个模拟秒就会喷出一次耀斑与等离子体喷流。',
        stats: [['光谱型', 'M5.5Ve'], ['表面温度', '3,200 K'], ['半径', '0.25 R☉'], ['自转周期', '约 10 天'], ['活动', '耀星 · 周期耀斑']],
      },
    },
  ];

  /* ----------------------------------------------------------- 共享 uniform */
  // 相机世界基向量（billboard 的屏幕平面），每帧更新一次，所有日冕材质共享
  const camBasis = {
    uCamRight: { value: new T.Vector3(1, 0, 0) },
    uCamUp: { value: new T.Vector3(0, 1, 0) },
  };

  /* --------------------------------------------------------------- 顶点着色 */
  const PH_VS = /* glsl */`
    varying vec3 vObj;
    varying vec3 vN;
    varying vec3 vWorld;
    void main(){
      vObj = normalize(position);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const BB_VS = /* glsl */`
    varying vec2 vP;
    void main(){
      vP = position.xy;
      vec3 sc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
      vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      mv.xy += position.xy * sc.xy;
      gl_Position = projectionMatrix * mv;
    }
  `;

  /* ------------------------------------------------------------- 光球 shader */
  const PH_FS = TS.glsl.noise + /* glsl */`
    uniform vec3 uCamPos;
    uniform float uTime;
    uniform vec3 uCoreColor;
    uniform vec3 uLimbColor;
    uniform vec3 uSpotColor;
    uniform float uIntensity;
    uniform float uGranScale;
    uniform float uGranLod;
    uniform float uFlow;
    uniform float uSpotScale;
    uniform float uSpotThreshold;
    uniform float uSpotDark;
    uniform float uFacula;
    uniform float uSeed;
    varying vec3 vObj;
    varying vec3 vN;
    varying vec3 vWorld;

    void main(){
      vec3 p = normalize(vObj);
      vec3 nrm = normalize(vN);
      vec3 vd = normalize(uCamPos - vWorld);
      float mu = clamp(dot(nrm, vd), 0.0, 1.0);
      float t = uTime;
      vec3 seed = vec3(uSeed * 7.3, uSeed * 3.1, uSeed * 5.7);

      // ---------------- 米粒组织 ----------------
      float meso = ts_snoise(p * (uGranScale * 0.19) + seed + vec3(0.0, t * 0.030, 0.0));
      float net = meso * 0.5 + 0.5;
      float gran;
#ifdef SUN_BLOBBY
      // 红矮星：粗大的对流斑块（比 A/B 更糙、更“沸腾”，不是规则细胞）
      vec3 bq = p * uGranScale;
      float b1 = ts_fbm(bq + seed + vec3(0.0, t * 0.045, 0.0), 4);
      float b2 = ts_snoise(bq * 2.30 + seed * 1.7 + vec3(0.0, t * 0.070, 0.0));
      gran = clamp(0.48 + 1.10 * b1 + 0.32 * b2 + 0.20 * (net - 0.5), 0.0, 1.0);
      gran = gran * gran * (3.0 - 2.0 * gran);
#else
      // 黄矮星 / 橙矮星：域扭曲 + Worley 米粒（多边形胞 + 窄暗纹）
      vec3 q = p * uGranScale;
      float w1 = ts_snoise(q * 0.15 + seed + vec3(0.0, 0.0, t * 0.085));
      float w2 = ts_snoise(q * 0.15 + seed * 1.7 + vec3(4.7, 2.3, t * 0.071));
      vec3 wq = q + vec3(w1, w2, w1 * w2) * 1.85 + vec3(0.0, t * uFlow, 0.0);
      vec2 wl = ts_worley(wq);
      float edge = wl.y - wl.x + (net - 0.5) * 0.14;         // 用大尺度噪声让胞界不规则
      float cell = wl.x;
      gran = smoothstep(0.030, 0.400, edge)
           * (0.80 + 0.20 * (1.0 - smoothstep(0.10, 0.75, cell)));
#endif
      float gv = mix(0.55, clamp(gran * (0.80 + 0.30 * net), 0.0, 1.30), uGranLod);

      // ---------------- 黑子：大尺度阈值 + 不规则边界 + 本影 / 半影 ----------------
      float sn = ts_fbm(p * uSpotScale + seed * 2.1, 3);
      sn += 0.14 * ts_snoise(p * uSpotScale * 5.1 + seed * 3.3);   // 让黑子边缘更不规则
      float spot = smoothstep(uSpotThreshold, uSpotThreshold + 0.090, sn);
      float pen = smoothstep(uSpotThreshold - 0.200, uSpotThreshold + 0.015, sn) - spot;
      pen = max(pen, 0.0);
      // 光斑（faculae）：黑子外围亮环 + 网络亮结
      float fac = smoothstep(uSpotThreshold - 0.280, uSpotThreshold - 0.080, sn)
                - smoothstep(uSpotThreshold - 0.015, uSpotThreshold + 0.080, sn);
      fac = max(fac, 0.0) * uFacula * (0.60 + 0.50 * net);

      // ---------------- 亮度 ----------------
      float shade = (0.66 + 0.44 * gv) * (0.86 + 0.28 * net);
      shade *= 1.0 - uSpotDark * spot;                        // 本影
      shade *= 1.0 - 0.46 * pen;                              // 半影
      shade *= 1.0 + fac * 0.95
             + uFacula * pow(1.0 - mu, 2.2) * smoothstep(0.30, 0.90, net) * 0.80;
      shade = max(shade, 0.02);

      // ---------------- 临边昏暗 + 色温偏移（暗纹/临边偏橙红） ----------------
      float ld = mix(0.13, 1.0, pow(mu, 1.22));
      float limbK = pow(1.0 - mu, 2.10);
      float temp = clamp(limbK * 1.15 + (1.0 - clamp(gv, 0.0, 1.0)) * 0.78, 0.0, 1.0) * 0.95;
      vec3 tint = mix(uCoreColor, uLimbColor, temp);
      tint = mix(tint, uSpotColor, spot * 0.92);              // 黑子偏褐
      vec3 col = tint * (uIntensity * shade * ld);
      col += uLimbColor * (uIntensity * 0.05) * pow(1.0 - mu, 8.0);   // 色球底光
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `;

  /* ------------------------------------------------------------- 色球 shader */
  const CH_FS = TS.glsl.noise + /* glsl */`
    uniform vec3 uCamPos;
    uniform float uTime;
    uniform vec3 uChromaColor;
    uniform float uChromaIntensity;
    uniform float uSpicScale;
    uniform float uSpicSpeed;
    uniform float uSeed;
    uniform float uDetail;
    varying vec3 vObj;
    varying vec3 vN;
    varying vec3 vWorld;

    void main(){
      vec3 p = normalize(vObj);
      vec3 nrm = normalize(vN);
      vec3 vd = normalize(uCamPos - vWorld);
      float mu = abs(dot(nrm, vd));
      float rim = pow(1.0 - mu, 4.0);
      float ring = pow(1.0 - mu, 9.0);

      // 针状体（spicules）：高频闪烁
      float s1 = ts_snoise(p * uSpicScale + vec3(0.0, uTime * uSpicSpeed, 0.0) + vec3(uSeed));
      float s2 = ts_snoise(p * uSpicScale * 2.7 - vec3(uTime * uSpicSpeed * 1.4, 0.0, uTime * 0.7));
      float spic = 0.60 + 0.40 * smoothstep(-0.25, 0.85, s1) + 0.25 * s2 * uDetail;
      float glow = rim * (0.45 + 0.60 * spic) + ring * 0.55;
      gl_FragColor = vec4(max(uChromaColor * (uChromaIntensity * glow), 0.0), 1.0);
    }
  `;

  /* ------------------------------------------------------------- 日冕 shader */
  const CO_FS = TS.glsl.noise + /* glsl */`
    uniform vec3 uCamRight;
    uniform vec3 uCamUp;
    uniform float uTime;
    uniform vec3 uColIn;
    uniform vec3 uColMid;
    uniform vec3 uColOut;
    uniform vec3 uBright;
    uniform float uOuter;
    uniform float uTurb;
    uniform float uSeed;
    uniform float uFlare;
    uniform float uPulse;
    uniform float uDetail;
    varying vec2 vP;

    // 便宜的二维 fbm（4 octave value noise），用于角向冕流
    float ts_fb2(vec2 p){
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++){ s += a * ts_vnoise2(p); p = p * 2.03 + vec2(7.1, 3.9); a *= 0.5; }
      return s;
    }

    void main(){
      float rn = length(vP);
      if (rn > 0.9990) discard;
      float rr = rn * uOuter;                              // 距星心（单位：星半径）
      vec2 pc = vP / max(rn, 1e-5);
      // 撞击方向：世界空间固定在“视线垂直平面”上 → 相机环视时冕流不随屏幕滚动
      vec3 dir = normalize(uCamRight * pc.x + uCamUp * pc.y + vec3(0.0, 0.0001, 0.0));

      // ---------------- 角向冕流 / 流苏（缓慢旋转 + 脉动） ----------------
      vec2 q = vec2(dir.x, dir.z);
      float ca = cos(uTime * 0.016), sa = sin(uTime * 0.016);
      q = vec2(q.x * ca - q.y * sa, q.x * sa + q.y * ca);
      vec2 sd = vec2(uSeed * 3.7, uSeed * 1.9);

      float sL = ts_fb2(q * uTurb * 0.62 + sd * 0.70 + vec2(uTime * 0.007, uTime * 0.004));  // 大冕流
      float sA = ts_fb2(q * uTurb * 1.55 + sd          + vec2(uTime * 0.010, uTime * 0.007));  // 中尺度
      float sB = ts_fb2(q * uTurb * 4.20 + sd * 1.70   + vec2(uTime * -0.018, uTime * 0.012)); // 细流苏

      float lobes = smoothstep(0.20, 0.66, sL);           // 2–4 组大冕流
      float rays  = smoothstep(0.30, 0.78, sA);
      float fine  = smoothstep(0.38, 0.86, sB);
      float streak = 0.10 + 1.90 * pow(lobes, 1.30) * (0.50 + 0.70 * rays);
      float ang = streak
                * mix(0.80, 1.0, uDetail)
                * (0.70 + 0.50 * fine * mix(0.30, 1.0, uDetail));

      float pulse = 1.0 + uPulse * sin(uTime * 0.52 + uSeed * 9.0) * 0.5;

      // ---------------- 径向包络 ----------------
      float edge = 1.0 - smoothstep(uOuter * 0.35, uOuter, rr);   // 外缘平滑归零
      float ring = exp(-pow((rr - 1.070) / 0.085, 2.0));          // 极薄色球亮环
      float inK  = exp(-max(rr - 1.050, 0.0) * 5.20);             // 内冕（很紧）
      float midK = pow(1.0 / max(rr, 1.0), 3.00) * smoothstep(1.02, 1.45, rr);
      float outK = pow(1.0 / max(rr, 1.0), 2.60) * smoothstep(1.10, 2.20, rr);

      float gIn  = (ring * (0.18 + 0.22 * rays) + inK * (0.14 + 0.85 * ang))
                 * (1.0 - smoothstep(1.4, 3.8, rr));
      float gMid = midK * (0.10 + 1.55 * ang) * pulse
                 * (1.0 - smoothstep(uOuter * 0.50, uOuter, rr));
      float gOut = outK * (0.12 + 1.45 * ang) * edge * pulse;

      vec3 col = uColIn  * (uBright.x * gIn)
               + uColMid * (uBright.y * gMid)
               + uColOut * (uBright.z * gOut);

      // ---------------- 耀斑：角向喷流 + 整体闪光 ----------------
      if (uFlare > 0.002){
        vec3 j1 = normalize(uCamUp);
        vec3 j2 = normalize(uCamUp * 0.85 + uCamRight * 0.55);
        vec3 j3 = normalize(uCamUp * 0.75 - uCamRight * 0.75);
        float e = pow(max(dot(dir, j1), 0.0), 26.0) * 1.6
                + pow(max(dot(dir, j2), 0.0), 40.0) * 1.2
                + pow(max(dot(dir, j3), 0.0), 50.0) * 0.9;
        float ext = exp(-max(rr - 1.0, 0.0) * 1.10) * (1.0 - smoothstep(2.2, 3.6, rr));
        float flash = 0.55 * ring + 0.35 * inK;
        col += uColIn * (uFlare * (e * ext * 0.95 + flash * 0.42));
        col *= 1.0 + uFlare * 0.10;
      }

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `;

  /* ------------------------------------------------------- 耀斑闪光 billboard */
  const FL_FS = TS.glsl.common + /* glsl */`
    uniform vec3 uColIn;
    uniform float uFlash;
    uniform float uOuter;
    varying vec2 vP;
    void main(){
      float rn = length(vP);
      if (rn > 0.999) discard;
      float rr = rn * uOuter;
      float g = exp(-max(rr - 1.0, 0.0) * 1.05) * (1.0 - smoothstep(uOuter * 0.65, uOuter, rr));
      float ring = exp(-pow((rr - 1.04) / 0.18, 2.0));
      vec3 hot = mix(uColIn, vec3(1.0, 0.52, 0.26), 0.22);
      vec3 col = hot * (uFlash * (g * 0.55 + ring * 0.85));
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `;

  /* --------------------------------------------------------------- 耀斑时序 */
  // 周期 9.6s：主闪光（相位 0.15）+ 余晖 + 一次较小的次级爆发（相位 0.62）
  const FLARE_PERIOD = 9.6, FLARE_T0 = 7.02;
  function flareLevel(t) {
    let ph = ((t - FLARE_T0) / FLARE_PERIOD) % 1;
    if (ph < 0) ph += 1;
    const d1 = ph - 0.15;
    let f = Math.exp(-(d1 * d1) / (2 * 0.045 * 0.045));
    f += 0.26 * Math.exp(-(d1 * d1) / (2 * 0.140 * 0.140));
    const d2 = ph - 0.62;
    f += 0.34 * Math.exp(-(d2 * d2) / (2 * 0.050 * 0.050));
    return Math.min(f, 1.00);
  }

  /* ---------------------------------------------------------------- 模块注册 */
  TS.module('suns', {
    build(ctx) {
      const q = ctx.q || TS.q;
      const root = ctx.root;
      const camera = ctx.camera || null;
      const sphereGeo = TS.geo.sphere(q.sphere);
      const chromoGeo = TS.geo.sphere(Math.max(64, Math.round(q.sphere2 * 0.70)));
      const discGeo = new T.CircleGeometry(1, 80);

      // 预分配临时向量（update 里不 new）
      const _right = new T.Vector3();
      const _up = new T.Vector3();
      const _tmp = new T.Vector3();

      const list = [];
      let triCount = 0, drawCalls = 0;
      const triOf = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

      for (let i = 0; i < DEFS.length; i++) {
        const d = DEFS[i];
        const R = TS.lights.radius[d.idx];
        const co = d.corona;

        const group = new T.Group();
        group.name = 'sun-' + d.key;
        group.position.copy(TS.lights.pos[d.idx]);
        root.add(group);

        /* -------- 光球 -------- */
        const phMat = TS.shader({
          vs: PH_VS,
          fs: PH_FS,
          defines: d.flare ? { SUN_BLOBBY: 1 } : {},
          uniforms: {
            uCoreColor: { value: new T.Color(d.core[0], d.core[1], d.core[2]) },
            uLimbColor: { value: new T.Color(d.limb[0], d.limb[1], d.limb[2]) },
            uSpotColor: { value: new T.Color(d.spot[0], d.spot[1], d.spot[2]) },
            uIntensity: { value: d.intensity },
            uGranScale: { value: d.granScale },
            uGranLod: { value: 1 },
            uFlow: { value: d.flow },
            uSpotScale: { value: d.spotScale },
            uSpotThreshold: { value: d.spotThreshold },
            uSpotDark: { value: d.spotDark },
            uFacula: { value: d.facula },
            uSeed: { value: 0.37 + i * 2.71 },
          },
        });
        const phMesh = new T.Mesh(sphereGeo, phMat);
        phMesh.name = 'photo';
        phMesh.scale.setScalar(R);
        phMesh.userData.targetKey = d.key;
        phMesh.userData.sunIndex = d.idx;
        group.add(phMesh);
        triCount += triOf(sphereGeo); drawCalls++;

        /* -------- 色球壳 -------- */
        const chMat = TS.shader({
          vs: PH_VS,
          fs: CH_FS,
          uniforms: {
            uChromaColor: { value: new T.Color(d.chroma[0], d.chroma[1], d.chroma[2]) },
            uChromaIntensity: { value: d.chromaIntensity },
            uSpicScale: { value: d.spicScale },
            uSpicSpeed: { value: d.spicSpeed },
            uSeed: { value: 1.13 + i * 3.17 },
            uDetail: { value: 1 },
          },
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
        });
        const chMesh = new T.Mesh(chromoGeo, chMat);
        chMesh.name = 'chromo';
        chMesh.scale.setScalar(R * 1.034);
        chMesh.renderOrder = 2;
        group.add(chMesh);
        triCount += triOf(chromoGeo); drawCalls++;

        /* -------- 日冕（多层合并 billboard） -------- */
        const coMat = TS.shader({
          vs: BB_VS,
          fs: CO_FS,
          uniforms: {
            uCamRight: camBasis.uCamRight,
            uCamUp: camBasis.uCamUp,
            uColIn: { value: new T.Color(co.colIn[0], co.colIn[1], co.colIn[2]) },
            uColMid: { value: new T.Color(co.colMid[0], co.colMid[1], co.colMid[2]) },
            uColOut: { value: new T.Color(co.colOut[0], co.colOut[1], co.colOut[2]) },
            uBright: { value: new T.Vector3(co.bright[0], co.bright[1], co.bright[2]) },
            uOuter: { value: co.outer },
            uTurb: { value: co.turb },
            uSeed: { value: co.seed },
            uFlare: { value: 0 },
            uPulse: { value: co.pulse },
            uDetail: { value: 1 },
          },
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
        });
        const coMesh = new T.Mesh(discGeo, coMat);
        coMesh.name = 'corona';
        coMesh.scale.setScalar(R * co.outer);
        coMesh.frustumCulled = false;
        coMesh.renderOrder = 3;
        group.add(coMesh);
        triCount += triOf(discGeo); drawCalls++;

        /* -------- 丙星专用：耀斑闪光 -------- */
        let flMat = null;
        if (d.flare) {
          flMat = TS.shader({
            vs: BB_VS,
            fs: FL_FS,
            uniforms: {
              uColIn: { value: new T.Color(co.colIn[0], co.colIn[1], co.colIn[2]) },
              uFlash: { value: 0 },
              uOuter: { value: 6.4 },
            },
            transparent: true,
            blending: T.AdditiveBlending,
            depthWrite: false,
          });
          const flMesh = new T.Mesh(discGeo, flMat);
          flMesh.name = 'flare';
          flMesh.scale.setScalar(R * 6.4);
          flMesh.frustumCulled = false;
          flMesh.renderOrder = 4;
          group.add(flMesh);
          triCount += triOf(discGeo); drawCalls++;
        }

        list.push({ d, R, group, phMat, chMat, coMat, flMat });
      }

      // 调试统计（renderer.info 会被后处理覆盖，这里给模块自己的三角形 / draw call 数）
      window.__SUNS_STATS = { tris: triCount, calls: drawCalls };
      window.__SUNS_DEBUG = list;   // dev 调试句柄（可切换各层可见性）

      const targets = DEFS.map((d) => ({
        key: d.key,
        name: d.name,
        en: d.en,
        color: d.hud,
        radius: TS.lights.radius[d.idx],
        getPos: () => TS.lights.pos[d.idx],
        focus: d.focus,
        info: d.info,
      }));

      /* ------------------------------------------------------------ 每帧更新 */
      const viewH = () => Math.max(1, (typeof window !== 'undefined' && window.innerHeight) || 720);

      return {
        update(t, dt) {
          const camPos = TS.u.uCamPos.value;
          // 相机世界基向量（billboard 的屏幕平面轴向）
          if (camera) {
            const e = camera.matrixWorld.elements;
            camBasis.uCamRight.value.set(e[0], e[1], e[2]);
            camBasis.uCamUp.value.set(e[4], e[5], e[6]);
          } else {
            _tmp.copy(camPos).normalize();
            _right.set(0, 1, 0).cross(_tmp);
            if (_right.lengthSq() < 1e-6) _right.set(1, 0, 0);
            _right.normalize();
            _up.copy(_tmp).cross(_right).normalize();
            camBasis.uCamRight.value.copy(_right);
            camBasis.uCamUp.value.copy(_up);
          }
          const fov = camera ? camera.fov : 40;
          const tanHalf = Math.tan(fov * 0.5 * Math.PI / 180);
          const vh = viewH();
          const flare = flareLevel(t);

          for (let i = 0; i < list.length; i++) {
            const s = list[i];
            const d = s.d;
            const sp = TS.lights.pos[d.idx];
            s.group.position.copy(sp);
            s.group.rotation.y = t * d.spin;

            // 距离 / 屏幕尺寸 → 细节 LOD（远处淡出高频米粒与流苏，防止闪烁）
            const dist = camPos.distanceTo(sp);
            const worldPerPx = (2 * tanHalf * dist) / vh;
            const px = s.R / Math.max(worldPerPx, 1e-5);
            s.phMat.uniforms.uGranLod.value = M.smoothstep(55, 150, px);
            s.chMat.uniforms.uDetail.value = M.smoothstep(25, 80, px);
            s.coMat.uniforms.uDetail.value = M.smoothstep(120, 260, px);
            if (s.flMat) {
              s.coMat.uniforms.uFlare.value = flare;
              s.flMat.uniforms.uFlash.value = flare * flare * 0.30;
            }
          }
        },
        targets,
      };
    },
  });
})();
