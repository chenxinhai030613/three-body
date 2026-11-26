/* =========================================================================
   三体 · 三日凌空 — core.js
   基础层：命名空间 / 数学 / 质量档 / GLSL 噪声库 / 共享 uniform 与三星光照
           程序化海量星点工具 / HDR 泛光后处理 / 轨道相机
   坐标：+x 右，+y 上，+z 朝向观察者；单位：任意场景单位（1 ≈ 十万公里级）
   约定：所有材质都是 ShaderMaterial，线性 HDR 输出，由 post 统一 ACES 调色。
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE;
  const TS = (window.TS = window.TS || {});
  TS.T = T;
  TS.VERSION = '1.0';

  /* ---------------------------------------------------------------- 数学 */
  const M = (TS.math = {
    lerp: (a, b, t) => a + (b - a) * t,
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    smooth: (t) => t * t * (3 - 2 * t),
    smoothstep: (a, b, x) => {
      const t = M.clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    },
    deg: (d) => (d * Math.PI) / 180,
    rng: (seed) => {
      let s = seed >>> 0;
      return function () {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    // 稳定的 0..1 随机序列（可复现）
    gauss: (rng) => {
      let u = 0, v = 0;
      while (u === 0) u = rng();
      while (v === 0) v = rng();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
  });
  TS.rng = M.rng(0x3f1d7c21);
  TS.rr = (a, b) => a + (b - a) * TS.rng();

  /* ------------------------------------------------------------ 参数与档位 */
  const P = (TS.params = new URLSearchParams(location.search));
  TS.flag = (k, def) => (P.has(k) ? P.get(k) !== '0' : def !== false);
  TS.paramNum = (k, def) => (P.has(k) && isFinite(parseFloat(P.get(k))) ? parseFloat(P.get(k)) : def);

  const QLEVELS = {
    ultra: { dpr: 2.0, msaa: 4, bloomLevels: 6, sphere: 256, sphere2: 192, cloud: 160, stars: 26000, rocks: 2600, shadows: 1024 },
    high: { dpr: 1.65, msaa: 4, bloomLevels: 5, sphere: 192, sphere2: 160, cloud: 144, stars: 18000, rocks: 2000, shadows: 1024 },
    medium: { dpr: 1.35, msaa: 2, bloomLevels: 4, sphere: 144, sphere2: 120, cloud: 112, stars: 12000, rocks: 1400, shadows: 512 },
    low: { dpr: 1.0, msaa: 0, bloomLevels: 3, sphere: 96, sphere2: 80, cloud: 80, stars: 7000, rocks: 800, shadows: 512 },
  };
  const autoLevel = (() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'low';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    if (/swiftshader|software|llvmpipe/i.test(name)) return 'medium';
    return 'high';
  })();
  const level = (P.get('q') || autoLevel).toLowerCase();
  const q = (TS.q = Object.assign({
    level: QLEVELS[level] ? level : 'high',
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
  }, QLEVELS[QLEVELS[level] ? level : 'high']));
  if (P.get('stars')) q.stars = parseInt(P.get('stars'), 10) || q.stars;
  if (P.get('rocks')) q.rocks = parseInt(P.get('rocks'), 10) || q.rocks;
  if (P.get('dpr')) q.pixelRatio = parseFloat(P.get('dpr')) || q.pixelRatio;
  q.pixelRatio = Math.min(q.pixelRatio, q.level === 'ultra' ? 2 : q.dpr || 1.65);
  TS.q = q;

  /* ----------------------------------------------------------- 共享 uniform */
  // 所有模块把这些 uniform 对象展开进自己的 ShaderMaterial，即可自动获得
  // 时间 / 相机位置 / 三星位置与颜色。core 每帧统一更新，不要各自另存一份。
  const U = (TS.u = {
    uTime: { value: 0 },          // 模拟时间（秒，受速度控制）
    uRealTime: { value: 0 },      // 真实时间（秒）
    uCamPos: { value: new T.Vector3() },
    uPixelRatio: { value: q.pixelRatio },
    uSunPos: { value: [new T.Vector3(), new T.Vector3(), new T.Vector3()] },
    uSunColor: { value: [new T.Color(1, 1, 1), new T.Color(1, 1, 1), new T.Color(1, 1, 1)] },
  });

  // 三星（恒星）的物理/美术参数。orbits.js 每帧把位置写进 U.uSunPos。
  TS.lights = {
    count: 3,
    // 视觉半径（场景单位）
    radius: [2.0, 1.62, 1.22],
    // 线性 HDR 颜色 × 强度（后处理 ACES 会压回可见范围）
    color: [
      new T.Color(1.0, 0.93, 0.80),   // 甲：金白（G2V）
      new T.Color(1.0, 0.70, 0.36),   // 乙：橙金（K1V）
      new T.Color(1.0, 0.36, 0.17),   // 丙：暗红（M5.5Ve）
    ],
    power: [2.35, 1.55, 1.05],
    // 供行星着色使用的方向光强度（已乘入 uSunColor）
    writeUniforms() {
      for (let i = 0; i < 3; i++) {
        U.uSunPos.value[i].copy(this.pos[i]);
        U.uSunColor.value[i].copy(this.color[i]).multiplyScalar(this.power[i]);
      }
    },
    pos: [new T.Vector3(), new T.Vector3(), new T.Vector3()],
  };
  TS.lights.writeUniforms();

  /* -------------------------------------------------------------- GLSL 库 */
  const glsl = (TS.glsl = {});

  glsl.common = /* glsl */`
    #ifndef TS_COMMON
    #define TS_COMMON
    const float TS_PI = 3.141592653589793;
    const float TS_TAU = 6.283185307179586;
    float ts_sat(float x){ return clamp(x, 0.0, 1.0); }
    vec3 ts_sat(vec3 x){ return clamp(x, 0.0, 1.0); }
    float ts_hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
    float ts_hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float ts_hash13(vec3 p3){ p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
    vec2 ts_hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
    vec3 ts_hash33(vec3 p3){ p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }
    vec3 ts_rotX(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
    vec3 ts_rotY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
    vec3 ts_rotZ(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
    float ts_luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    #endif
  `;

  glsl.noise = glsl.common + /* glsl */`
    #ifndef TS_NOISE
    #define TS_NOISE
    vec3 ts_mod289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 ts_mod289(vec4 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 ts_permute(vec4 x){ return ts_mod289(((x * 34.0) + 1.0) * x); }
    vec4 ts_taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }

    // Ashima 三维 simplex noise，返回 -1..1
    float ts_snoise(vec3 v){
      const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
      const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
      vec3 i  = floor(v + dot(v, C.yyy));
      vec3 x0 = v - i + dot(i, C.xxx);
      vec3 g = step(x0.yzx, x0.xyz);
      vec3 l = 1.0 - g;
      vec3 i1 = min(g.xyz, l.zxy);
      vec3 i2 = max(g.xyz, l.zxy);
      vec3 x1 = x0 - i1 + C.xxx;
      vec3 x2 = x0 - i2 + C.yyy;
      vec3 x3 = x0 - D.yyy;
      i = ts_mod289(i);
      vec4 p = ts_permute(ts_permute(ts_permute(
                 i.z + vec4(0.0, i1.z, i2.z, 1.0))
               + i.y + vec4(0.0, i1.y, i2.y, 1.0))
               + i.x + vec4(0.0, i1.x, i2.x, 1.0));
      float n_ = 0.142857142857;
      vec3 ns = n_ * D.wyz - D.xzx;
      vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
      vec4 x_ = floor(j * ns.z);
      vec4 y_ = floor(j - 7.0 * x_);
      vec4 x = x_ * ns.x + ns.yyyy;
      vec4 y = y_ * ns.x + ns.yyyy;
      vec4 h = 1.0 - abs(x) - abs(y);
      vec4 b0 = vec4(x.xy, y.xy);
      vec4 b1 = vec4(x.zw, y.zw);
      vec4 s0 = floor(b0) * 2.0 + 1.0;
      vec4 s1 = floor(b1) * 2.0 + 1.0;
      vec4 sh = -step(h, vec4(0.0));
      vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
      vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
      vec3 p0 = vec3(a0.xy, h.x);
      vec3 p1 = vec3(a0.zw, h.y);
      vec3 p2 = vec3(a1.xy, h.z);
      vec3 p3 = vec3(a1.zw, h.w);
      vec4 norm = ts_taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
      p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
      vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
      m = m * m;
      return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
    }

    float ts_fbm2(vec3 p){ return 0.5 * ts_snoise(p) + 0.25 * ts_snoise(p * 2.03 + 17.1); }
    float ts_fbm3(vec3 p){
      float s = 0.0, a = 0.5;
      s += a * ts_snoise(p); p = p * 2.02 + 11.3; a *= 0.5;
      s += a * ts_snoise(p); p = p * 2.01 + 31.7; a *= 0.5;
      s += a * ts_snoise(p);
      return s;
    }
    float ts_fbm4(vec3 p){
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++){ s += a * ts_snoise(p); p = p * 2.03 + vec3(9.1, 17.3, 5.7); a *= 0.5; }
      return s;
    }
    float ts_fbm5(vec3 p){
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 5; i++){ s += a * ts_snoise(p); p = p * 2.04 + vec3(9.1, 17.3, 5.7); a *= 0.5; }
      return s;
    }
    float ts_fbm6(vec3 p){
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 6; i++){ s += a * ts_snoise(p); p = p * 2.03 + vec3(9.1, 17.3, 5.7); a *= 0.5; }
      return s;
    }
    float ts_fbm(vec3 p, int oct){
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 8; i++){
        if (i >= oct) break;
        s += a * ts_snoise(p); p = p * 2.03 + vec3(9.1, 17.3, 5.7); a *= 0.5;
      }
      return s;
    }
    // 山脊噪声，返回 0..1（1 为脊线）
    float ts_ridged(vec3 p, int oct){
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 8; i++){
        if (i >= oct) break;
        float n = 1.0 - abs(ts_snoise(p));
        n *= n;
        s += a * n; p = p * 2.07 + vec3(4.3, 1.7, 8.1); a *= 0.5;
      }
      return s;
    }
    // 三维 Worley：返回 (F1, F2)
    vec2 ts_worley(vec3 p){
      vec3 ip = floor(p), fp = fract(p);
      float f1 = 8.0, f2 = 8.0;
      for (int z = -1; z <= 1; z++)
      for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++){
        vec3 g = vec3(float(x), float(y), float(z));
        vec3 o = ts_hash33(ip + g);
        vec3 r = g + o - fp;
        float d = dot(r, r);
        if (d < f1){ f2 = f1; f1 = d; } else if (d < f2){ f2 = d; }
      }
      return sqrt(vec2(f1, f2));
    }
    // 2D value noise + fbm（用于环带、极光等条带）
    float ts_vnoise2(vec2 p){
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = ts_hash12(i);
      float b = ts_hash12(i + vec2(1.0, 0.0));
      float c = ts_hash12(i + vec2(0.0, 1.0));
      float d = ts_hash12(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    float ts_fbm2d(vec2 p){
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 5; i++){ s += a * ts_vnoise2(p); p = p * 2.03 + vec2(7.1, 3.9); a *= 0.5; }
      return s;
    }
    #endif
  `;

  glsl.lights = /* glsl */`
    uniform vec3 uSunPos[3];
    uniform vec3 uSunColor[3];
    // 场景尺度（行星到恒星约 24 单位）衰减；如需更硬的光可自行重写
    float ts_sunAtten(float d){ return 1.0 / (1.0 + 0.00055 * d * d); }
    vec3 ts_sunDir(int i, vec3 p){ return normalize(uSunPos[i] - p); }
    // 三颗恒星的总漫反射（含轻微暖色变化）
    vec3 ts_diffuse3(vec3 n, vec3 p, vec3 albedo){
      vec3 acc = vec3(0.0);
      for (int i = 0; i < 3; i++){
        vec3 d = uSunPos[i] - p;
        float dist = length(d);
        vec3 l = d / max(dist, 0.0001);
        float ndl = max(dot(n, l), 0.0);
        acc += albedo * uSunColor[i] * (ndl * ts_sunAtten(dist));
      }
      return acc;
    }
    // 三颗恒星的高光（Blinn-Phong），shininess 越大越锐
    vec3 ts_specular3(vec3 n, vec3 p, vec3 v, vec3 specColor, float shininess){
      vec3 acc = vec3(0.0);
      for (int i = 0; i < 3; i++){
        vec3 d = uSunPos[i] - p;
        float dist = length(d);
        vec3 l = d / max(dist, 0.0001);
        vec3 h = normalize(l + v);
        float spec = pow(max(dot(n, h), 0.0), shininess);
        acc += specColor * uSunColor[i] * (spec * ts_sunAtten(dist));
      }
      return acc;
    }
  `;

  /* ---------------------------------------------------------- 着色器工具 */
  // 创建一个 ShaderMaterial，并自动展开共享 uniform。
  TS.shader = function (spec) {
    const uniforms = Object.assign({}, TS.u, spec.uniforms || {});
    const mat = new T.ShaderMaterial({
      uniforms,
      vertexShader: spec.vs,
      fragmentShader: spec.fs,
      transparent: !!spec.transparent,
      blending: spec.blending !== undefined ? spec.blending : T.NormalBlending,
      depthWrite: spec.depthWrite !== undefined ? spec.depthWrite : !spec.transparent,
      depthTest: spec.depthTest !== false,
      side: spec.side !== undefined ? spec.side : T.FrontSide,
      alphaTest: spec.alphaTest || 0,
      defines: spec.defines || {},
      extensions: spec.extensions || {},
    });
    mat.extensions = mat.extensions || {};
    return mat;
  };

  glsl.billboardVS = /* glsl */`
    varying vec2 vUv;
    void main(){
      vUv = uv;
      vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      // 相机朝向的公告板：直接使用模型矩阵的缩放
      vec3 scale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
      mv.xy += position.xy * scale.xy;
      gl_Position = projectionMatrix * mv;
    }
  `;

  /* ---------------------------------------------------------------- 几何 */
  TS.geo = {
    sphere(seg) {
      const s = Math.max(24, seg | 0);
      return new T.SphereGeometry(1, s, Math.max(12, s >> 1));
    },
    // 带半径的球，供模块自取
    unitSphere: new T.SphereGeometry(1, 96, 48),
  };

  /* --------------------------------------------------------- 模块注册表 */
  TS.modules = [];
  /**
   * 注册一个渲染模块。e.g.
   *   TS.module('suns', {
   *     build(ctx) => { update(t, dt), targets: [ { key, name, en, color, getPos, focus, info } ] }
   *   })
   */
  TS.module = function (key, def) {
    def.key = key;
    TS.modules.push(def);
    return def;
  };
  TS.targets = [];       // 由 main 在 build 后填充
  TS.pickables = [];     // 可点击的 mesh，userData.targetKey

  /* ------------------------------------------------------------ 时间状态 */
  TS.sim = {
    t: 0, dt: 0, realDt: 0, speed: TS.paramNum('speed', 1), paused: false,
    reset(t) { this.t = t || 0; },
  };
  if (P.get('t')) TS.sim.t = parseFloat(P.get('t')) || 0;
  if (P.has('paused')) TS.sim.paused = P.get('paused') !== '0';

  /* =========================================================================
     HDR 后处理：场景 → 亮部提取 → 多级模糊（Bloom）→ 合成（ACES / 色散 /
     晕影 / 镜头光斑 / 颗粒）→ 屏幕
     ========================================================================= */
  TS.createPost = function (renderer, opts) {
    opts = opts || {};
    const samples = opts.samples !== undefined ? opts.samples : 4;
    const levels = Math.max(1, opts.levels || 5);
    const FS_VS = /* glsl */`
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `;
    const fsScene = new T.Scene();
    const fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), null);
    quad.frustumCulled = false;
    fsScene.add(quad);

    const sceneRT = new T.WebGLRenderTarget(1, 1, {
      minFilter: T.LinearFilter, magFilter: T.LinearFilter,
      format: T.RGBAFormat, type: T.HalfFloatType,
      depthBuffer: true, stencilBuffer: false, samples: samples,
    });
    sceneRT.texture.generateMipmaps = false;

    const mip = [];   // 下采样链：{ rt, w, h }
    const upRT = [];  // 上采样临时靶

    /* ---- 亮部提取 ---- */
    const brightMat = new T.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: sceneRT.texture },
        uThreshold: { value: opts.threshold !== undefined ? opts.threshold : 1.0 },
        uKnee: { value: opts.knee !== undefined ? opts.knee : 0.35 },
      },
      vertexShader: FS_VS,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform float uThreshold, uKnee;
        varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          float l = ts_luma(c);
          float soft = clamp(l - uThreshold + uKnee, 0.0, 2.0 * uKnee);
          soft = soft * soft / (4.0 * uKnee + 1e-5);
          float contrib = max(soft, l - uThreshold) / max(l, 1e-5);
          gl_FragColor = vec4(c * contrib, 1.0);
        }
      `,
      depthTest: false, depthWrite: false,
    });
    brightMat.fragmentShader = glsl.common + brightMat.fragmentShader;

    /* ---- 下采样（4-tap 盒式） ---- */
    const downMat = new T.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uTexel: { value: new T.Vector2() } },
      vertexShader: FS_VS,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform vec2 uTexel;
        varying vec2 vUv;
        void main(){
          vec2 o = uTexel * 0.5;
          vec3 c = texture2D(tDiffuse, vUv + vec2( o.x,  o.y)).rgb;
          c += texture2D(tDiffuse, vUv + vec2(-o.x,  o.y)).rgb;
          c += texture2D(tDiffuse, vUv + vec2( o.x, -o.y)).rgb;
          c += texture2D(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb;
          gl_FragColor = vec4(c * 0.25, 1.0);
        }
      `,
      depthTest: false, depthWrite: false,
    });

    /* ---- 上采样（9-tap tent + 叠加） ---- */
    const upMat = new T.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tHigh: { value: null },
        uTexel: { value: new T.Vector2() }, uRadius: { value: 0.62 },
      },
      vertexShader: FS_VS,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse, tHigh;
        uniform vec2 uTexel;
        uniform float uRadius;
        varying vec2 vUv;
        void main(){
          vec2 o = uTexel;
          vec3 s = texture2D(tDiffuse, vUv).rgb * 4.0;
          s += texture2D(tDiffuse, vUv + vec2(o.x, 0.0)).rgb * 2.0;
          s += texture2D(tDiffuse, vUv + vec2(-o.x, 0.0)).rgb * 2.0;
          s += texture2D(tDiffuse, vUv + vec2(0.0, o.y)).rgb * 2.0;
          s += texture2D(tDiffuse, vUv + vec2(0.0, -o.y)).rgb * 2.0;
          s += texture2D(tDiffuse, vUv + vec2(o.x, o.y)).rgb;
          s += texture2D(tDiffuse, vUv + vec2(-o.x, o.y)).rgb;
          s += texture2D(tDiffuse, vUv + vec2(o.x, -o.y)).rgb;
          s += texture2D(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb;
          s /= 16.0;
          vec3 high = texture2D(tHigh, vUv).rgb;
          gl_FragColor = vec4(high + s * uRadius, 1.0);
        }
      `,
      depthTest: false, depthWrite: false,
    });

    /* ---- 合成 ---- */
    const compMat = new T.ShaderMaterial({
      uniforms: {
        tScene: { value: sceneRT.texture },
        tBloom: { value: null },
        uExposure: { value: opts.exposure !== undefined ? opts.exposure : 1.05 },
        uBloomStrength: { value: opts.bloom !== undefined ? opts.bloom : 0.62 },
        uResolution: { value: new T.Vector2(1, 1) },
        uTime: { value: 0 },
        uVignette: { value: opts.vignette !== undefined ? opts.vignette : 0.5 },
        uGrain: { value: opts.grain !== undefined ? opts.grain : 0.012 },
        uCA: { value: opts.ca !== undefined ? opts.ca : 0.0016 },
        uSunGlow: { value: opts.sunGlow !== undefined ? opts.sunGlow : 0.5 },
        uSunScreen: { value: [new T.Vector2(), new T.Vector2(), new T.Vector2()] },
        uSunVis: { value: [0, 0, 0] },
        uSunTint: { value: [new T.Color(1, 1, 1), new T.Color(1, 1, 1), new T.Color(1, 1, 1)] },
      },
      vertexShader: FS_VS,
      fragmentShader: glsl.common + /* glsl */`
        uniform sampler2D tScene, tBloom;
        uniform vec2 uResolution;
        uniform float uExposure, uBloomStrength, uTime, uVignette, uGrain, uCA, uSunGlow;
        uniform vec2 uSunScreen[3];
        uniform float uSunVis[3];
        uniform vec3 uSunTint[3];
        varying vec2 vUv;

        vec3 aces(vec3 x){
          const mat3 IN = mat3(
            0.59719, 0.07600, 0.02840,
            0.35458, 0.90834, 0.13383,
            0.04823, 0.01566, 0.83777);
          const mat3 OUT = mat3(
             1.60475, -0.10208, -0.00327,
            -0.53108,  1.10813, -0.07276,
            -0.07367, -0.00605,  1.07602);
          vec3 v = IN * x;
          vec3 a = v * (v + 0.0245786) - 0.000090537;
          vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
          return clamp(OUT * (a / b), 0.0, 1.0);
        }

        vec3 sampleCA(vec2 uv){
          vec2 d = (uv - 0.5) * uCA * vec2(1.0, 0.75);
          float r = texture2D(tScene, uv + d).r;
          float g = texture2D(tScene, uv).g;
          float b = texture2D(tScene, uv - d).b;
          return vec3(r, g, b);
        }

        void main(){
          vec2 uv = vUv;
          vec2 cc = uv - 0.5;
          float aspect = uResolution.x / max(uResolution.y, 1.0);
          float r2 = dot(cc * vec2(aspect, 1.0), cc * vec2(aspect, 1.0));

          vec3 col = sampleCA(uv);
          vec3 bloom = texture2D(tBloom, uv).rgb;
          // 轻微横向拉丝，模拟镜头光晕
          vec3 streak = texture2D(tBloom, uv + vec2(0.014, 0.0)).rgb
                      + texture2D(tBloom, uv - vec2(0.014, 0.0)).rgb;
          bloom += streak * 0.07;
          col += bloom * uBloomStrength;

          // ---- 镜头耀光：恒星光斑 / 鬼影 ----
          for (int i = 0; i < 3; i++){
            if (uSunVis[i] > 0.001){
              vec2 sp = uSunScreen[i];
              vec2 dv = (uv - sp) * vec2(aspect, 1.0);
              float d = length(dv);
              float halo = exp(-d * 26.0) * 0.85 + exp(-d * 5.0) * 0.10;
              col += uSunTint[i] * halo * uSunGlow * uSunVis[i];
              for (int k = 1; k <= 3; k++){
                float gk = float(k);
                vec2 gp = mix(vec2(0.5), sp, 1.0 - 0.34 * gk);
                float gd = length((uv - gp) * vec2(aspect, 1.0));
                float gr = 0.008 + 0.007 * gk;
                float ring = smoothstep(gr, gr * 0.35, gd) * (0.045 / gk);
                col += uSunTint[i] * ring * uSunVis[i];
              }
            }
          }

          col *= uExposure;
          col = aces(max(col, 0.0));

          // ---- 调色：暖高光 / 冷暗部 ----
          float lum = ts_luma(col);
          col = mix(col, col * vec3(1.035, 0.995, 0.945), smoothstep(0.30, 0.92, lum) * 0.7);
          col += vec3(0.0035, 0.0055, 0.0110) * (1.0 - smoothstep(0.0, 0.30, lum));

          // ---- 暗角 ----
          col *= 1.0 - uVignette * smoothstep(0.28, 1.05, sqrt(r2));

          // ---- 颗粒 + 抖动，避免暗部色带 ----
          float g = ts_hash12(gl_FragCoord.xy * 0.7 + vec2(uTime * 37.0, uTime * 17.0));
          col += (g - 0.5) * uGrain;
          col = pow(max(col, 0.0), vec3(1.0 / 2.2));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthTest: false, depthWrite: false,
    });

    let W = 1, H = 1;
    const post = {
      enabled: true,
      sceneRT,
      levels,
      getsize: () => [W, H],
      setSize(w, h, dpr) {
        W = Math.max(1, Math.round(w));
        H = Math.max(1, Math.round(h));
        const ratio = dpr || 1;
        renderer.setPixelRatio(ratio);
        renderer.setSize(W, H);
        const bw = Math.max(1, Math.round(W * ratio));
        const bh = Math.max(1, Math.round(H * ratio));
        sceneRT.setSize(bw, bh);
        let mw = Math.max(2, W >> 1), mh = Math.max(2, H >> 1);
        for (let i = 0; i < levelCount; i++) {
          if (!mip[i]) {
            mip[i] = new T.WebGLRenderTarget(mw, mh, {
              minFilter: T.LinearFilter, magFilter: T.LinearFilter,
              format: T.RGBAFormat, type: T.HalfFloatType,
              depthBuffer: false, stencilBuffer: false,
            });
            mip[i].texture.generateMipmaps = false;
            upRT[i] = mip[i].clone();
            upRT[i].texture.generateMipmaps = false;
          } else {
            mip[i].setSize(mw, mh);
            upRT[i].setSize(mw, mh);
          }
          mip[i].userData = { w: mw, h: mh };
          upRT[i].userData = { w: mw, h: mh };
          mw = Math.max(2, mw >> 1);
          mh = Math.max(2, mh >> 1);
        }
        compMat.uniforms.uResolution.value.set(bw, bh);
        U.uPixelRatio.value = ratio;
      },
      // 每帧更新：把恒星的屏幕位置/可见性/颜色传给合成 shader
      updateSunScreen(camera, sunPos, sunColors, occluders, gains) {
        const camPos = camera.position;
        const tmp = new T.Vector3();
        const dir = new T.Vector3();
        const oc = new T.Vector3();
        for (let i = 0; i < 3; i++) {
          const sp = sunPos[i];
          tmp.copy(sp).project(camera);
          const behind = tmp.z > 1 || tmp.z < -1;
          let vis = behind ? 0 : 1;
          // 可选增益（地表模式用来淡出地平线以下的恒星）
          if (gains) vis *= M.clamp(gains[i] === undefined ? 1 : gains[i], 0, 1);
          // 屏幕边缘淡出
          const edge = Math.max(Math.abs(tmp.x), Math.abs(tmp.y));
          vis *= 1 - M.smoothstep(0.92, 1.25, edge);
          const uvx = tmp.x * 0.5 + 0.5, uvy = tmp.y * 0.5 + 0.5;
          if (vis > 0 && occluders) {
            // 射线遮挡：相机 → 恒星，与主要球体求交
            dir.copy(sp).sub(camPos);
            const dist = dir.length();
            dir.multiplyScalar(1 / dist);
            for (let k = 0; k < occluders.length; k++) {
              const o = occluders[k];
              if (!o || o.radius <= 0) continue;
              oc.copy(o.pos).sub(camPos);
              const tca = oc.dot(dir);
              if (tca <= 0 || tca > dist) continue;
              const d2 = oc.lengthSq() - tca * tca;
              if (d2 < o.radius * o.radius * 0.92) { vis *= 0.0; break; }
            }
          }
          compMat.uniforms.uSunScreen.value[i].set(uvx, uvy);
          compMat.uniforms.uSunVis.value[i] = vis;
          compMat.uniforms.uSunTint.value[i].copy(sunColors[i]);
        }
      },
      render(scene, camera, sunPos, sunColors, occluders, gains) {
        if (!post.enabled) {
          renderer.setRenderTarget(null);
          renderer.render(scene, camera);
          return;
        }
        const prevAutoClear = renderer.autoClear;
        renderer.autoClear = false;

        renderer.setRenderTarget(sceneRT);
        renderer.clear();
        renderer.render(scene, camera);

        // 亮部 → mip0
        quad.material = brightMat;
        brightMat.uniforms.tDiffuse.value = sceneRT.texture;
        renderer.setRenderTarget(mip[0]);
        renderer.render(fsScene, fsCam);

        // 逐级下采样
        for (let i = 1; i < levelCount; i++) {
          quad.material = downMat;
          downMat.uniforms.tDiffuse.value = mip[i - 1].texture;
          downMat.uniforms.uTexel.value.set(1 / mip[i - 1].userData.w, 1 / mip[i - 1].userData.h);
          renderer.setRenderTarget(mip[i]);
          renderer.render(fsScene, fsCam);
        }

        // 逐级上采样叠加
        for (let i = levelCount - 2; i >= 0; i--) {
          quad.material = upMat;
          upMat.uniforms.tDiffuse.value = mip[i + 1].texture;
          upMat.uniforms.tHigh.value = mip[i].texture;
          upMat.uniforms.uTexel.value.set(1 / mip[i + 1].userData.w, 1 / mip[i + 1].userData.h);
          renderer.setRenderTarget(upRT[i]);
          renderer.render(fsScene, fsCam);
          // 交换引用，让下一次迭代继续基于完整图使用
          const t = mip[i]; mip[i] = upRT[i]; upRT[i] = t;
        }

        // 合成
        quad.material = compMat;
        compMat.uniforms.tScene.value = sceneRT.texture;
        compMat.uniforms.tBloom.value = mip[0].texture;
        compMat.uniforms.uTime.value = U.uRealTime.value;
        if (sunPos) post.updateSunScreen(camera, sunPos, sunColors, occluders, gains);
        renderer.setRenderTarget(null);
        renderer.render(fsScene, fsCam);

        renderer.autoClear = prevAutoClear;
      },
      dispose() {
        sceneRT.dispose();
        mip.forEach((m) => m.dispose());
        upRT.forEach((u) => u.dispose());
      },
    };
    const levelCount = Math.min(levels, 6);
    post.setSize(window.innerWidth, window.innerHeight, q.pixelRatio);
    return post;
  };

  /* =========================================================================
     轨道相机：球坐标 + 目标跟随 + 阻尼 + 自动巡游 + 飞行转场
     ========================================================================= */
  TS.createControls = function (camera, dom, opts) {
    opts = opts || {};
    const ctl = {
      camera,
      target: new T.Vector3(),
      dTarget: new T.Vector3(),
      theta: opts.theta !== undefined ? opts.theta : 0.55,
      phi: opts.phi !== undefined ? opts.phi : 1.12,
      radius: opts.radius || 90,
      dTheta: 0, dPhi: 0, dRadius: 0,
      fov: camera.fov,
      dFov: camera.fov,
      minR: opts.minR || 1.2,
      maxR: opts.maxR || 2000,
      damping: 4.5,
      idle: 0,
      autoRotate: opts.autoRotate !== false,
      autoRotateSpeed: opts.autoRotateSpeed || 0.012,
      focus: null,       // { key, getPos, radius, fov, theta, phi, offset? }
      fly: null,
      enabled: true,
    };
    ctl.dTheta = ctl.theta;
    ctl.dPhi = ctl.phi;
    ctl.dRadius = ctl.radius;
    ctl.dFov = ctl.fov;
    if (opts.target) {
      ctl.target.fromArray(opts.target);
      ctl.dTarget.copy(ctl.target);
    }
    if (opts.pos) {
      const rel = new T.Vector3().fromArray(opts.pos).sub(ctl.target);
      ctl.radius = ctl.dRadius = rel.length();
      ctl.theta = ctl.dTheta = Math.atan2(rel.x, rel.z);
      ctl.phi = ctl.dPhi = Math.acos(M.clamp(rel.y / rel.length(), -1, 1));
    }

    const domEl = dom || document.body;
    let dragMode = 0, lastX = 0, lastY = 0, pid = null;
    const markInput = () => { ctl.idle = 0; };

    domEl.addEventListener('contextmenu', (e) => e.preventDefault());
    domEl.addEventListener('pointerdown', (e) => {
      if (!ctl.enabled) return;
      if (e.button === 2 || e.shiftKey) dragMode = 2;
      else if (e.button === 0) dragMode = 1;
      else return;
      lastX = e.clientX; lastY = e.clientY; pid = e.pointerId;
      try { domEl.setPointerCapture(pid); } catch (_) {}
      domEl.style.cursor = dragMode === 2 ? 'move' : 'grabbing';
      markInput();
      ctl.fly = null;
    });
    domEl.addEventListener('pointerup', (e) => {
      dragMode = 0;
      domEl.style.cursor = '';
      try { if (pid !== null) domEl.releasePointerCapture(pid); } catch (_) {}
      pid = null;
    });
    domEl.addEventListener('pointercancel', () => { dragMode = 0; });
    domEl.addEventListener('pointermove', (e) => {
      if (!dragMode) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      markInput();
      if (dragMode === 1) {
        ctl.dTheta -= dx * 0.0045;
        ctl.dPhi = M.clamp(ctl.dPhi - dy * 0.0038, 0.08, Math.PI - 0.08);
      } else if (dragMode === 2 && !ctl.focus) {
        const scale = ctl.dRadius * 0.0014;
        const right = new T.Vector3().setFromMatrixColumn(camera.matrix, 0);
        const up = new T.Vector3().setFromMatrixColumn(camera.matrix, 1);
        ctl.dTarget.addScaledVector(right, -dx * scale);
        ctl.dTarget.addScaledVector(up, dy * scale);
      }
    });
    domEl.addEventListener('wheel', (e) => {
      if (!ctl.enabled) return;
      e.preventDefault();
      markInput();
      ctl.dRadius = M.clamp(ctl.dRadius * Math.exp(M.clamp(e.deltaY, -240, 240) * 0.0011), ctl.minR, ctl.maxR);
      ctl.fly = null;
    }, { passive: false });

    // 触屏双指
    let pinch = 0, touch2 = false;
    domEl.addEventListener('touchstart', (e) => {
      touch2 = e.touches.length === 2;
      if (touch2) {
        pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      }
      markInput();
    }, { passive: true });
    domEl.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        if (pinch && d > 0) {
          ctl.dRadius = M.clamp(ctl.dRadius * (pinch / d), ctl.minR, ctl.maxR);
          pinch = d;
        }
        markInput();
      }
    }, { passive: true });
    domEl.addEventListener('touchend', () => { pinch = 0; }, { passive: true });

    ctl.setFocus = function (entry, immediate) {
      if (!entry) { ctl.focus = null; return; }
      ctl.focus = entry;
      const f = entry.focus || {};
      ctl.dRadius = M.clamp(f.radius || Math.max(4, (entry.radius || 1) * 4), ctl.minR, ctl.maxR);
      ctl.dFov = f.fov || 34;
      if (f.sunward !== undefined && entry.getPos) {
        // 让相机落在“朝向恒星的一侧”偏开一点，保证能看到昼面 + 晨昏线
        const p = entry.getPos();
        const avg = new T.Vector3();
        const d = new T.Vector3();
        for (let i = 0; i < 3; i++) {
          d.copy(TS.lights.pos[i]).sub(p).normalize();
          avg.add(d);
        }
        if (avg.lengthSq() > 1e-4) {
          avg.normalize();
          const up = new T.Vector3(0, 1, 0);
          let side = new T.Vector3().crossVectors(avg, up);
          if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
          side.normalize();
          const dir = avg.clone().addScaledVector(side, f.sunward).normalize();
          ctl.dTheta = Math.atan2(dir.x, dir.z);
          ctl.dPhi = M.clamp(Math.acos(M.clamp(dir.y, -1, 1)), 0.92, 1.46);
        }
      } else {
        if (f.theta !== undefined) ctl.dTheta = f.theta;
        else ctl.dTheta = ctl.theta + 0.8;
        if (f.phi !== undefined) ctl.dPhi = f.phi;
        else ctl.dPhi = M.clamp(ctl.phi, 0.85, 1.55);
      }
      const p = entry.getPos();
      if (p) { ctl.dTarget.copy(p); if (immediate) { ctl.target.copy(p); ctl.radius = ctl.dRadius; ctl.theta = ctl.dTheta; ctl.phi = ctl.dPhi; } }
      if (immediate) { ctl.fov = ctl.dFov; ctl.idle = 0; }
    };

    ctl.clearFocus = function () {
      ctl.focus = null;
      ctl.dTarget.set(0, 0, 0);
    };

    // 视角预设：{ look:[x,y,z] 或 focus:'key', radius, theta, phi, fov }
    ctl.applyView = function (view, immediate, resolve) {
      if (!view) return;
      if (view.focus) {
        const entry = resolve ? resolve(view.focus) : null;
        if (entry) {
          ctl.setFocus(entry, immediate);
        }
      } else if (view.look) {
        ctl.focus = null;
        ctl.dTarget.fromArray(view.look);
        if (immediate) ctl.target.fromArray(view.look);
      } else {
        ctl.focus = null;
        ctl.dTarget.set(0, 0, 0);
        if (immediate) ctl.target.set(0, 0, 0);
      }
      if (view.radius !== undefined) ctl.dRadius = view.radius;
      if (view.theta !== undefined) ctl.dTheta = view.theta;
      if (view.phi !== undefined) ctl.dPhi = view.phi;
      if (view.fov !== undefined) ctl.dFov = view.fov;
      if (immediate) {
        ctl.radius = ctl.dRadius;
        ctl.theta = ctl.dTheta;
        ctl.phi = ctl.dPhi;
        ctl.fov = ctl.dFov;
        camera.fov = ctl.fov;
        camera.updateProjectionMatrix();
        ctl.idle = 0;
        ctl.fly = null;
      }
    };

    ctl.update = function (dt) {
      dt = Math.min(dt, 0.1);
      ctl.idle += dt;
      if (ctl.focus) {
        const p = ctl.focus.getPos();
        if (p) {
          const off = ctl.focus.offset;
          ctl.dTarget.copy(p);
          if (off) ctl.dTarget.add(off);
        }
        const trackDamp = 1 - Math.exp(-dt * 5.5);
        ctl.target.lerp(ctl.dTarget, trackDamp);
      } else {
        const d = 1 - Math.exp(-dt * ctl.damping);
        ctl.target.lerp(ctl.dTarget, d);
      }
      // 自动巡游
      if (ctl.autoRotate && ctl.idle > 6 && !dragMode) {
        ctl.dTheta += dt * ctl.autoRotateSpeed * M.clamp((ctl.idle - 6) * 0.25, 0, 1);
      }
      const d = 1 - Math.exp(-dt * ctl.damping);
      ctl.theta += (ctl.dTheta - ctl.theta) * d;
      ctl.phi += (ctl.dPhi - ctl.phi) * d;
      ctl.radius += (ctl.dRadius - ctl.radius) * d;
      const fd = 1 - Math.exp(-dt * 3.5);
      if (Math.abs(ctl.fov - ctl.dFov) > 0.001) {
        ctl.fov += (ctl.dFov - ctl.fov) * fd;
        camera.fov = ctl.fov;
        camera.updateProjectionMatrix();
      }
      const sp = new T.Vector3(
        Math.sin(ctl.phi) * Math.sin(ctl.theta),
        Math.cos(ctl.phi),
        Math.sin(ctl.phi) * Math.cos(ctl.theta)
      );
      camera.position.copy(ctl.target).addScaledVector(sp, ctl.radius);
      camera.lookAt(ctl.target);
    };

    ctl.orbitAround = function (theta) { ctl.dTheta = theta; };

    domEl.addEventListener('pointerdown', () => { markInput(); });
    return ctl;
  };

  /* -------------------------------------------------------- 通用小工具 */
  TS.util = {
    // 屏幕像素 → 世界单位（在给定距离处）
    pixelSize(camera, distance) {
      return (2 * Math.tan(M.deg(camera.fov) / 2) * distance) / window.innerHeight;
    },
    disposeObject(obj) {
      obj.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
    },
    // 让人/物/粒子随机分布在球壳里
    randomSphere(rng, minR, maxR, out) {
      const u = rng() * 2 - 1;
      const th = rng() * Math.PI * 2;
      const r = minR + (maxR - minR) * Math.cbrt(rng());
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      out.set(Math.cos(th) * s * r, u * r, Math.sin(th) * s * r);
      return out;
    },
    lerpColor(a, b, t) {
      return a.clone().lerp(b, t);
    },
    // 把世界坐标投影到屏幕（返回 {x,y,visible,depth}）
    project(camera, pos, out) {
      out = out || {};
      const v = pos.clone().project(camera);
      out.x = (v.x * 0.5 + 0.5) * window.innerWidth;
      out.y = (-v.y * 0.5 + 0.5) * window.innerHeight;
      out.visible = v.z > -1 && v.z < 1;
      out.depth = v.z;
      return out;
    },
  };

  // 供模块/后处理使用的空间尺寸约定（避免各处硬编码）
  TS.L = {
    figure8Scale: 8.0,
    orbit: {
      trisolaris: { a: 24.0, e: 0.16, inc: 10.5, period: 165 },
      giant: { a: 41.0, e: 0.055, inc: -14.0, period: 420 },
    },
    trisolaris: { radius: 1.5 },
    giant: { radius: 4.2, ringInner: 6.0, ringOuter: 11.6 },
    moons: { ice: { radius: 1.15, dist: 13.4, period: 26, inc: 8 }, lava: { radius: 0.95, dist: 17.4, period: 40, inc: -12 } },
  };

  /* 分帧切片：把重活切成小片，避免主线程长任务造成卡断 */
  TS.yieldFrame = function () {
    return new Promise(function (res) {
      // 用宏任务让出主线程：低帧率设备上也能持续推进（rAF 会等下一帧，慢机型上反而更慢）
      setTimeout(res, 0);
    });
  };

  TS.ready = false;
  window.__ERR = window.__ERR || [];
  window.addEventListener('error', function (e) {
    window.__ERR.push((e.error && e.error.stack) || e.message);
  });
})();
