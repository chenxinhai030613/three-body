/* =========================================================================
   三体 · 三日凌空 — giant.js
   巨行星系：条带大气 / 大风暴 / 三重恒星光的晨昏线 / 程序化环系（含
   行星影投环、环影投行星、前向散射）/ 冰卫星 / 熔岩卫星
   位置只读 TS.orbit.pos.giant / .ice / .lava
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, M = TS.math;
  const Rg = TS.L.giant.radius;
  const RIN = TS.L.giant.ringInner, ROUT = TS.L.giant.ringOuter;

  const VS_WORLD = /* glsl */`
    varying vec3 vWorld; varying vec3 vN; varying vec3 vObj;
    void main(){
      vObj = normalize(position);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;
  const VS_RING = /* glsl */`
    varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
    void main(){
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  /* ------------------------------------------------------------ 巨行星 */
  const FS_GIANT = TS.glsl.common + TS.glsl.noise + TS.glsl.lights + /* glsl */`
    uniform vec3 uCamPos;
    uniform float uTime;
    uniform vec3 uPlanetPos;
    uniform vec3 uRingN;
    uniform float uRingInner, uRingOuter;
    varying vec3 vWorld; varying vec3 vN; varying vec3 vObj;

    void main(){
      vec3 p = normalize(vObj);
      vec3 N = normalize(vN);
      vec3 V = normalize(uCamPos - vWorld);
      float lat = p.y;

      // 域扭曲的纬向流
      float w1 = ts_fbm3(p * vec3(1.7, 3.4, 1.7) + vec3(0.0, 3.1, 0.0));
      float w2 = ts_snoise(p * vec3(4.2, 3.0, 4.2) + 7.7);
      float y = lat + w1 * 0.030;
      float bandA = sin(y * 22.0 + w2 * 0.8);
      float bandB = sin(y * 46.0 + w1 * 5.0 + w2 * 1.6);

      vec3 cCream = vec3(0.715, 0.640, 0.480);
      vec3 cAmber = vec3(0.500, 0.350, 0.195);
      vec3 cRust  = vec3(0.265, 0.135, 0.075);
      vec3 cOlive = vec3(0.275, 0.250, 0.175);
      vec3 cSlate = vec3(0.100, 0.110, 0.130);
      vec3 cPale  = vec3(0.790, 0.735, 0.600);

      vec3 col = mix(cAmber, cPale, smoothstep(-0.55, 0.85, bandA));
      col = mix(col, cRust, smoothstep(0.42, 0.92, -bandA) * 0.62);
      col = mix(col, cCream, smoothstep(0.30, 0.92, bandB) * 0.28);
      col = mix(col, cOlive, smoothstep(0.65, 0.98, sin(y * 9.0 + w1 * 2.0)) * 0.22);
      col = mix(col, cSlate, smoothstep(0.72, 0.98, sin(y * 31.0 + w1 * 6.0)) * 0.20);
      // 极区偏冷
      col = mix(col, vec3(0.20, 0.235, 0.275), smoothstep(0.55, 0.95, abs(lat)) * 0.40);

      // 大风暴（暗红斑）
      vec3 sc = normalize(vec3(cos(2.30) * cos(0.20), sin(0.20), sin(2.30) * cos(0.20)));
      float ang = acos(clamp(dot(p, sc), -1.0, 1.0));
      float storm = smoothstep(0.30, 0.04, ang);
      float swirl = 0.5 + 0.5 * sin(ang * 42.0 + w2 * 5.0 + ang * 26.0);
      vec3 stormCol = mix(vec3(0.30, 0.115, 0.065), vec3(0.62, 0.30, 0.15), swirl);
      col = mix(col, stormCol, storm * 0.88);
      // 白色伴生风暴
      vec3 sc3 = normalize(vec3(cos(1.05) * cos(-0.30), sin(-0.30), sin(1.05) * cos(-0.30)));
      float ang3 = acos(clamp(dot(p, sc3), -1.0, 1.0));
      col = mix(col, vec3(0.80, 0.76, 0.66), smoothstep(0.10, 0.02, ang3) * 0.55);

      // 细流湍
      float fine = ts_fbm4(vec3(p.x * 9.0, p.y * 44.0, p.z * 9.0) + 3.3);
      col *= 0.88 + 0.22 * (0.5 + 0.5 * fine);

      // 三星光照
      vec3 light = vec3(0.0);
      float day = 0.0;
      for (int i = 0; i < 3; i++){
        vec3 L = ts_sunDir(i, vWorld);
        float att = ts_sunAtten(length(uSunPos[i] - vWorld));
        float ndl = max(dot(N, L), 0.0);
        light += uSunColor[i] * ndl * att;
        day += ndl * att;
      }
      float mu = max(dot(N, V), 0.0);
      float limb = 0.72 + 0.36 * pow(1.0 - mu, 2.2);
      vec3 outc = col * light * (0.42 * limb) + col * vec3(0.006, 0.009, 0.016);

      // 夜面闪电（极淡）
      float night = 1.0 - smoothstep(0.02, 0.25, day);
      float flash = pow(0.5 + 0.5 * sin(p.x * 90.0 + p.z * 73.0 + uTime * 2.2), 24.0);
      outc += vec3(0.55, 0.70, 1.0) * flash * night * 0.20;

      // 环影投在行星上（三颗恒星 → 多重环影），边缘软化避免锯齿
      float ringShadow = 1.0;
      for (int i = 0; i < 3; i++){
        vec3 S = uSunPos[i];
        vec3 d = S - vWorld;
        float denom = dot(d, uRingN);
        if (abs(denom) > 1e-4){
          float tt = dot(uPlanetPos - vWorld, uRingN) / denom;
          if (tt > 0.0 && tt < 1.0){
            vec3 X = vWorld + d * tt;
            vec3 rel = X - uPlanetPos;
            float rr = length(rel - uRingN * dot(rel, uRingN));
            float edgeIn = smoothstep(uRingInner - 0.35, uRingInner + 0.45, rr);
            float edgeOut = 1.0 - smoothstep(uRingOuter - 0.55, uRingOuter + 0.35, rr);
            float band = edgeIn * edgeOut;
            float gap = 1.0 - 0.85 * smoothstep(0.55, 0.70, abs(rr / uRingOuter - 0.78));
            ringShadow *= 1.0 - band * gap * 0.30;
          }
        }
      }
      outc *= ringShadow;

      gl_FragColor = vec4(outc, 1.0);
    }
  `;

  /* ------------------------------------------------------------ 环 */
  function buildRingGeometry(inner, outer, radialSeg, angularSeg) {
    const rn = radialSeg + 1, an = angularSeg + 1;
    const pos = new Float32Array(rn * an * 3);
    const nor = new Float32Array(rn * an * 3);
    const uv = new Float32Array(rn * an * 2);
    let k = 0, u = 0;
    for (let i = 0; i < rn; i++) {
      const fr = i / radialSeg;
      const r = inner + (outer - inner) * fr;
      for (let j = 0; j < an; j++) {
        const th = (j / angularSeg) * Math.PI * 2;
        pos[k * 3] = Math.cos(th) * r;
        pos[k * 3 + 1] = 0;
        pos[k * 3 + 2] = Math.sin(th) * r;
        nor[k * 3] = 0; nor[k * 3 + 1] = 1; nor[k * 3 + 2] = 0;
        uv[k * 2] = fr; uv[k * 2 + 1] = j / angularSeg;
        k++;
      }
    }
    const idx = [];
    for (let i = 0; i < radialSeg; i++) {
      for (let j = 0; j < angularSeg; j++) {
        const a = i * an + j, b = a + 1, c = a + an, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  const FS_RING = TS.glsl.common + TS.glsl.noise + TS.glsl.lights + /* glsl */`
    uniform vec3 uCamPos;
    uniform float uInner, uOuter, uTime;
    uniform vec3 uPlanetPos;
    uniform vec3 uRingN;
    varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;

    void main(){
      float r = length(vWorld - uPlanetPos);
      float t = (r - uInner) / (uOuter - uInner);
      if (t < 0.0 || t > 1.0) discard;

      // 径向环带纹理
      float n1 = ts_fbm2d(vec2(t * 7.0, 2.3));
      float n2 = ts_fbm2d(vec2(t * 34.0, 8.7));
      float n3 = ts_fbm2d(vec2(t * 160.0, 4.4));
      float dens = 0.38 + 0.40 * smoothstep(0.26, 0.74, n1)
                        + 0.26 * smoothstep(0.36, 0.80, n2)
                        + 0.10 * n3;
      // 主要空隙：卡西尼缝 / 恩克缝
      dens *= smoothstep(0.0, 0.026, abs(t - 0.645) - 0.014);
      dens *= smoothstep(0.0, 0.010, abs(t - 0.875) - 0.004);
      dens *= smoothstep(0.0, 0.035, t) * smoothstep(0.0, 0.028, 1.0 - t);
      dens = clamp(dens, 0.0, 1.0);

      vec3 cIce  = vec3(0.74, 0.705, 0.645);
      vec3 cWarm = vec3(0.56, 0.455, 0.325);
      vec3 cDark = vec3(0.235, 0.220, 0.205);
      vec3 col = mix(cDark, cIce, smoothstep(0.18, 0.82, n1));
      col = mix(col, cWarm, smoothstep(0.45, 0.92, n2) * 0.35);
      col *= 0.90 + 0.18 * n3;

      vec3 V = normalize(uCamPos - vWorld);
      vec3 light = vec3(0.02);
      for (int i = 0; i < 3; i++){
        vec3 L = normalize(uSunPos[i] - vWorld);
        float att = ts_sunAtten(length(uSunPos[i] - vWorld));
        float ndl = abs(dot(uRingN, L));
        float fwd = pow(max(dot(-V, L), 0.0), 3.0);
        light += uSunColor[i] * (0.16 + 0.50 * ndl + 0.55 * fwd) * att * 0.55;
      }
      // 角向团块，避免过于像唱片
      float clump = 0.72 + 0.28 * ts_vnoise2(vec2(vUv.y * 42.0, uTime * 0.05))
                         + 0.16 * ts_vnoise2(vec2(vUv.y * 170.0, uTime * 0.11));
      col *= clump;
      // 行星影子投在环上（软边）
      float shadow = 1.0;
      for (int i = 0; i < 3; i++){
        vec3 S = uSunPos[i];
        vec3 d = S - vWorld;
        vec3 oc = uPlanetPos - vWorld;
        float tt = clamp(dot(oc, d) / max(dot(d, d), 1e-5), 0.0, 1.0);
        float dist = length(oc - d * tt);
        shadow *= smoothstep(3.86, 4.62, dist);
      }
      col *= light * mix(0.16, 1.0, shadow) * 1.15;
      gl_FragColor = vec4(col, dens * 0.40);
    }
  `;

  /* ------------------------------------------------------------ 冰卫星 */
  const FS_ICE = TS.glsl.common + TS.glsl.noise + TS.glsl.lights + /* glsl */`
    uniform vec3 uCamPos;
    varying vec3 vWorld; varying vec3 vN; varying vec3 vObj;
    void main(){
      vec3 p = normalize(vObj);
      vec3 N = normalize(vN);
      vec3 V = normalize(uCamPos - vWorld);
      float base = 0.62 + 0.16 * ts_fbm4(p * 3.2 + 1.7);
      vec3 ice = vec3(0.56, 0.675, 0.775) * base;
      // 大尺度撞击坑 + 细碎坑
      vec2 w = ts_worley(p * 3.6 + 2.0);
      float crat = smoothstep(0.12, 0.0, w.y - w.x);
      ice *= 1.0 - 0.20 * crat;
      float pits = ts_fbm5(p * 24.0 + 7.1);
      ice *= 0.94 + 0.10 * pits;
      // 冰壳线性裂谷（不同方向拉伸）+ 细碎裂纹
      float cr1 = smoothstep(0.80, 0.965, ts_ridged(vec3(p.x * 9.0, p.y * 2.0, p.z * 9.0) + 1.7, 4));
      float cr2 = smoothstep(0.84, 0.975, ts_ridged(vec3(p.x * 2.4, p.y * 10.0, p.z * 2.4) - 4.2, 4));
      float cr3 = smoothstep(0.88, 0.99, ts_ridged(p * 17.0 + 9.3, 3));
      ice = mix(ice, vec3(0.14, 0.235, 0.345), cr1 * 0.42);
      ice = mix(ice, vec3(0.24, 0.350, 0.470), cr2 * 0.30);
      ice = mix(ice, vec3(0.34, 0.450, 0.560), cr3 * 0.16);
      // 撞击坑：小尺度坑 + 亮环
      vec2 w2 = ts_worley(p * 9.5 + 5.3);
      float pits2 = smoothstep(0.20, 0.02, w2.y - w2.x);
      ice *= 1.0 - 0.16 * pits2;
      ice += vec3(0.12, 0.15, 0.19) * smoothstep(0.24, 0.10, w2.y - w2.x) * 0.35;
      // 极区霜
      ice = mix(ice, vec3(0.82, 0.88, 0.94), smoothstep(0.74, 0.97, abs(p.y)) * 0.55);

      vec3 col = ts_diffuse3(N, vWorld, ice) * 0.62;
      col += ts_specular3(N, vWorld, V, vec3(0.35, 0.42, 0.50), 42.0) * 0.55;
      col += ice * vec3(0.0035, 0.0050, 0.0080) * 4.0;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------ 熔岩卫星 */
  const FS_LAVA = TS.glsl.common + TS.glsl.noise + TS.glsl.lights + /* glsl */`
    uniform vec3 uCamPos;
    uniform float uTime;
    varying vec3 vWorld; varying vec3 vN; varying vec3 vObj;
    void main(){
      vec3 p = normalize(vObj);
      vec3 N = normalize(vN);
      vec3 V = normalize(uCamPos - vWorld);
      float crustN = 0.5 + 0.5 * ts_fbm4(p * 3.4 + 1.1);
      float crustN2 = 0.5 + 0.5 * ts_fbm5(p * 11.0 - 3.2);
      vec3 rock = mix(vec3(0.020, 0.017, 0.016), vec3(0.105, 0.078, 0.062), crustN * 0.9 + crustN2 * 0.25);
      float ridge = ts_ridged(p * 4.6 + 2.0, 4);
      float ridge2 = ts_ridged(p * 9.4 - 6.1, 3);
      float vein = smoothstep(0.72, 0.94, ridge) + smoothstep(0.84, 0.97, ridge2) * 0.6;
      vec2 w = ts_worley(p * 4.4);
      float hot = smoothstep(0.26, 0.03, w.x);
      float flicker = 0.80 + 0.20 * sin(uTime * 1.7 + p.x * 17.0 + p.z * 13.0);
      vec3 emis = vec3(1.0, 0.26, 0.040) * vein * 2.1 * flicker
                + vec3(1.0, 0.44, 0.09) * hot * 1.15 * flicker;
      vec3 col = ts_diffuse3(N, vWorld, rock) * 0.52 + emis;
      col += ts_specular3(N, vWorld, V, vec3(0.12, 0.10, 0.09), 18.0) * 0.25;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------ 大气薄壳 */
  const FS_HAZE = TS.glsl.common + TS.glsl.noise + TS.glsl.lights + /* glsl */`
    uniform vec3 uCamPos;
    varying vec3 vWorld; varying vec3 vN; varying vec3 vObj;
    void main(){
      vec3 N = normalize(vN);
      vec3 V = normalize(uCamPos - vWorld);
      float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      vec3 glow = vec3(0.0);
      for (int i = 0; i < 3; i++){
        vec3 L = ts_sunDir(i, vWorld);
        float att = ts_sunAtten(length(uSunPos[i] - vWorld));
        glow += uSunColor[i] * max(dot(N, L), 0.0) * att;
      }
      vec3 col = vec3(0.30, 0.42, 0.58) * rim * (0.05 + 0.16 * glow);
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------ 注册 */
  TS.module('giant', {
    build(ctx) {
      const root = ctx.root;
      const body = new T.Group();
      body.name = 'giant';
      root.add(body);
      const axis = new T.Group();
      axis.rotation.z = M.deg(26);
      body.add(axis);

      const planet = new T.Mesh(TS.geo.sphere(TS.q.sphere), null);
      const uni = {
        uPlanetPos: { value: new T.Vector3() },
        uRingN: { value: new T.Vector3(0, 1, 0) },
        uRingInner: { value: RIN },
        uRingOuter: { value: ROUT },
      };
      planet.material = TS.shader({ vs: VS_WORLD, fs: FS_GIANT, uniforms: uni });
      planet.scale.setScalar(Rg);
      axis.add(planet);

      const haze = new T.Mesh(TS.geo.sphere(Math.max(64, TS.q.cloud)), TS.shader({
        vs: VS_WORLD, fs: FS_HAZE, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      }));
      haze.scale.setScalar(Rg * 1.022);
      axis.add(haze);

      // 环
      const ringGeo = buildRingGeometry(RIN, ROUT, 96, 192);
      const ring = new T.Mesh(ringGeo, TS.shader({
        vs: VS_RING, fs: FS_RING, transparent: true, depthWrite: false,
        side: T.DoubleSide,
        uniforms: {
          uInner: { value: RIN }, uOuter: { value: ROUT },
          uPlanetPos: uni.uPlanetPos, uRingN: uni.uRingN,
        },
      }));
      ring.scale.setScalar(1);
      axis.add(ring);

      // 卫星轨道细线
      const ringLines = [];
      const moonSpecs = [
        { key: 'ice', dist: TS.L.moons.ice.dist, inc: M.deg(TS.L.moons.ice.inc), color: 0x8fb6d8 },
        { key: 'lava', dist: TS.L.moons.lava.dist, inc: M.deg(TS.L.moons.lava.inc), color: 0xd08a6a },
      ];
      for (let m = 0; m < moonSpecs.length; m++) {
        const sp = moonSpecs[m];
        const n = 160;
        const arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          arr[i * 3] = Math.cos(a) * sp.dist;
          arr[i * 3 + 1] = 0;
          arr[i * 3 + 2] = Math.sin(a) * sp.dist;
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(arr, 3));
        const line = new T.LineLoop(g, new T.LineBasicMaterial({
          color: sp.color, transparent: true, opacity: 0.05,
          blending: T.AdditiveBlending, depthWrite: false,
        }));
        line.rotation.x = sp.inc;
        body.add(line);
        ringLines.push(line);      }

      // 卫星
      const ice = new T.Mesh(TS.geo.sphere(TS.q.sphere2), TS.shader({ vs: VS_WORLD, fs: FS_ICE }));
      ice.scale.setScalar(TS.L.moons.ice.radius);
      root.add(ice);
      const lava = new T.Mesh(TS.geo.sphere(TS.q.sphere2), TS.shader({ vs: VS_WORLD, fs: FS_LAVA }));
      lava.scale.setScalar(TS.L.moons.lava.radius);
      root.add(lava);

      const targets = [
        {
          key: 'giant', name: '巨行星', en: 'GAS GIANT', color: '#ffc27a',
          radius: Rg,
          getPos: () => TS.orbit.pos.giant,
          focus: { radius: 30, fov: 44, sunward: 0.45 },
          info: {
            tag: 'PLANET · 气态巨行星',
            title: '巨行星',
            subtitle: 'GIANT · 三体星系外围气态巨行星',
            desc: '三体星系外缘的一颗气态巨行星，半径约为三体行星的三倍。狂暴的纬向急流把云层撕成深浅相间的条带，一枚持续了数百年的暗红风暴盘踞在南半球。冰与岩屑组成的光环以 26° 的倾角环绕赤道，三颗太阳在环与行星之间投下三重的影子。',
            stats: [['半径', '约 3 R⊕'], ['光环', '6.0 – 11.6'], ['自转', '约 11 小时'], ['倾角', '26°'], ['卫星', '冰卫 · 熔岩卫']],
          },
        },
        {
          key: 'ice', name: '冰卫星 · 凝霜', en: 'ICE MOON', color: '#9fdcff',
          radius: TS.L.moons.ice.radius,
          getPos: () => TS.orbit.pos.ice,
          focus: { radius: 4.4, fov: 34, sunward: 0.7 },
          info: {
            tag: 'MOON · 冰封世界',
            title: '冰卫星 · 凝霜',
            subtitle: 'ICE MOON · 巨行星冰卫一',
            desc: '巨行星最内侧的冰卫星。表面覆盖着厚达数十公里的水冰壳，纵横交错的裂隙像一张被冻住的河网；反照率极高，在三颗太阳的照耀下几乎是一面银镜。裂隙深处透出幽蓝，暗示冰层之下仍藏着液态的海洋。',
            stats: [['半径', '1.15'], ['轨道', '13.4'], ['公转', '26 秒'], ['表面', '水冰 · 裂谷'], ['反照率', '0.78']],
          },
        },
        {
          key: 'lava', name: '熔岩卫星 · 赤焰', en: 'LAVA MOON', color: '#ff8a5c',
          radius: TS.L.moons.lava.radius,
          getPos: () => TS.orbit.pos.lava,
          focus: { radius: 3.7, fov: 34, sunward: 0.7 },
          info: {
            tag: 'MOON · 火山世界',
            title: '熔岩卫星 · 赤焰',
            subtitle: 'LAVA MOON · 巨行星熔岩卫二',
            desc: '潮汐加热把它的内部烤成一片熔炉。玄武岩地壳被无数发光裂隙切开，橙红色的岩浆在夜里也能把整颗卫星照亮；每一次火山喷发都会在巨行星的环面上留下一层新鲜的尘埃。',
            stats: [['半径', '0.95'], ['轨道', '17.4'], ['公转', '40 秒'], ['表面', '玄武岩 · 熔岩'], ['温度', '1,200 K']],
          },
        },
      ];

      const worldNormal = new T.Vector3();
      return {
        targets,
        update(t, dt) {
          body.position.copy(TS.orbit.pos.giant);
          planet.rotation.y = t * 0.030;
          haze.rotation.y = t * 0.030;
          ring.rotation.y = t * 0.030;
          ice.position.copy(TS.orbit.pos.ice);
          lava.position.copy(TS.orbit.pos.lava);
          ice.rotation.y = t * 0.09;
          lava.rotation.y = t * 0.12;
          axis.updateMatrixWorld();
          uni.uPlanetPos.value.copy(TS.orbit.pos.giant);
          worldNormal.set(0, 1, 0).applyEuler(axis.rotation).normalize();
          uni.uRingN.value.copy(worldNormal);
        },
      };
    },
  });
})();
