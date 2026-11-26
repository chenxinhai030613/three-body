/* =========================================================================
   三体 · 三日凌空 — space.js
   深空环境：程序化星空 / 银河带 / 星云穹顶 / 小行星带 / 彗星
   全部无外部贴图；星点与碎石均受三颗恒星影响（碎石用三盏点光源）
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, M = TS.math;

  const BAND_N = new T.Vector3(0.22, 0.92, -0.32).normalize(); // 银河带法线
  const BAND_U = new T.Vector3().crossVectors(BAND_N, new T.Vector3(0, 0, 1)).normalize();
  const BAND_V = new T.Vector3().crossVectors(BAND_N, BAND_U).normalize();

  function buildStars(ctx) {
    const rng = TS.math.rng(0x51ab7f3d);
    const n = Math.max(3000, TS.q.stars | 0);
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const phase = new Float32Array(n);
    const bright = new Float32Array(n);
    const v = new T.Vector3();
    // 色温调色：蓝白 / 冷白 / 暖白 / 橙 / 深橙
    const palette = [
      [0.62, 0.75, 1.0], [0.78, 0.86, 1.0], [1.0, 0.96, 0.88],
      [1.0, 0.86, 0.66], [1.0, 0.72, 0.48], [1.0, 0.58, 0.36],
    ];
    const weights = [0.07, 0.14, 0.28, 0.26, 0.17, 0.08];
    const pick = () => {
      let r = rng(), acc = 0;
      for (let i = 0; i < weights.length; i++) { acc += weights[i]; if (r <= acc) return palette[i]; }
      return palette[2];
    };
    for (let i = 0; i < n; i++) {
      const inBand = rng() < 0.6;
      if (inBand) {
        const th = rng() * Math.PI * 2;
        const spread = (TS.math.gauss(rng) * 0.085);
        v.copy(BAND_U).multiplyScalar(Math.cos(th))
          .addScaledVector(BAND_V, Math.sin(th))
          .addScaledVector(BAND_N, spread).normalize();
      } else {
        TS.util.randomSphere(rng, 1, 1, v).normalize();
      }
      const r = 1500 + rng() * 1600;
      pos[i * 3] = v.x * r; pos[i * 3 + 1] = v.y * r; pos[i * 3 + 2] = v.z * r;
      const c = pick();
      const b = 0.40 + Math.pow(rng(), 2.8) * 2.3;
      col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
      size[i] = (inBand ? 0.9 : 1.0) + Math.pow(rng(), 2.4) * (inBand ? 1.2 : 1.9);
      phase[i] = rng() * 100;
      bright[i] = 0.50 + rng() * 0.50;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new T.BufferAttribute(col, 3));
    g.setAttribute('aSize', new T.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new T.BufferAttribute(phase, 1));
    g.setAttribute('aBright', new T.BufferAttribute(bright, 1));
    const mat = TS.shader({
      uniforms: {},
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vs: /* glsl */`
        attribute vec3 aColor;
        attribute float aSize, aPhase, aBright;
        uniform float uTime, uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.70 + 0.30 * sin(uTime * 0.7 + aPhase * 6.2831);
          vColor = aColor * (0.72 + 0.5 * tw);
          vAlpha = aBright * (0.62 + 0.38 * tw);
          gl_PointSize = aSize * uPixelRatio;
        }`,
      fs: /* glsl */`
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d) * 2.0;
          float core = smoothstep(1.0, 0.15, r);
          float halo = exp(-r * r * 3.4) * 0.30;
          gl_FragColor = vec4(vColor, (core * 0.92 + halo) * vAlpha);
        }`,
    });
    const pts = new T.Points(g, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 1;
    ctx.root.add(pts);

    /* ---------- 少量亮星：四芒星衍射 ---------- */
    const nb = 55;
    const bp = new Float32Array(nb * 3), bc = new Float32Array(nb * 3),
      bs = new Float32Array(nb), bph = new Float32Array(nb);
    for (let i = 0; i < nb; i++) {
      const th = rng() * Math.PI * 2;
      const spread = (TS.math.gauss(rng) * 0.11);
      v.copy(BAND_U).multiplyScalar(Math.cos(th)).addScaledVector(BAND_V, Math.sin(th))
        .addScaledVector(BAND_N, spread).normalize();
      const r = 1500 + rng() * 900;
      bp[i * 3] = v.x * r; bp[i * 3 + 1] = v.y * r; bp[i * 3 + 2] = v.z * r;
      const c = pick();
      const b = 0.9 + rng() * 1.8;
      bc[i * 3] = c[0] * b; bc[i * 3 + 1] = c[1] * b; bc[i * 3 + 2] = c[2] * b;
      bs[i] = 3.0 + Math.pow(rng(), 1.5) * 5.0;
      bph[i] = rng() * 100;
    }
    const bg = new T.BufferGeometry();
    bg.setAttribute('position', new T.BufferAttribute(bp, 3));
    bg.setAttribute('aColor', new T.BufferAttribute(bc, 3));
    bg.setAttribute('aSize', new T.BufferAttribute(bs, 1));
    bg.setAttribute('aPhase', new T.BufferAttribute(bph, 1));
    const bmat = TS.shader({
      uniforms: {},
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vs: /* glsl */`
        attribute vec3 aColor; attribute float aSize, aPhase;
        uniform float uTime, uPixelRatio;
        varying vec3 vColor; varying float vPhase;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.82 + 0.18 * sin(uTime * 1.1 + aPhase * 6.2831);
          vColor = aColor * tw;
          vPhase = aPhase;
          gl_PointSize = aSize * uPixelRatio;
        }`,
      fs: /* glsl */`
        varying vec3 vColor; varying float vPhase;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d) * 2.0;
          float core = exp(-r * r * 28.0);
          float cross = (exp(-abs(d.x) * 52.0) * exp(-abs(d.y) * 5.0)
                      + exp(-abs(d.y) * 52.0) * exp(-abs(d.x) * 5.0)) * 0.32;
          float glow = exp(-r * r * 5.0) * 0.14;
          float a = core * 1.15 + cross + glow;
          gl_FragColor = vec4(vColor, a);
        }`,
    });
    const bpts = new T.Points(bg, bmat);
    bpts.frustumCulled = false;
    bpts.renderOrder = 2;
    ctx.root.add(bpts);
  }

  /* ---------------------------------------------------------- 星云穹顶 */
  function buildNebula(ctx) {
    const geo = new T.SphereGeometry(3000, 64, 32);
    const mat = TS.shader({
      side: T.BackSide,
      transparent: false,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uBandN: { value: BAND_N.clone() },
      },
      vs: /* glsl */`
        varying vec3 vWorld;
        void main(){
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }`,
      fs: TS.glsl.common + TS.glsl.noise + /* glsl */`
        uniform vec3 uCamPos;
        uniform vec3 uBandN;
        uniform float uTime;
        varying vec3 vWorld;
        void main(){
          vec3 dir = normalize(vWorld - uCamPos);
          float band = exp(-pow(dot(dir, uBandN) * 2.3, 2.0));
          vec3 p = dir * 2.2;
          float n1 = ts_fbm5(p + vec3(0.0, uTime * 0.004, 0.0));
          float n2 = ts_fbm4(p * 2.6 + vec3(3.7));
          float n3 = ts_fbm3(p * 5.2 - vec3(8.1));
          float cloud = smoothstep(-0.28, 0.62, n1) * (0.45 + 0.55 * band);
          float dust = smoothstep(0.20, 0.78, ts_fbm4(p * 4.0 + vec3(11.3))) * (0.35 + 0.65 * band);

          vec3 base = vec3(0.0025, 0.0040, 0.0090);
          vec3 teal = vec3(0.018, 0.070, 0.078);
          vec3 violet = vec3(0.060, 0.026, 0.080);
          vec3 rust = vec3(0.080, 0.036, 0.015);
          vec3 tint = mix(teal, violet, smoothstep(-0.35, 0.65, n2));
          tint = mix(tint, rust, smoothstep(0.15, 0.85, n3 * 0.5 + 0.5) * 0.85);

          vec3 col = base;
          col += tint * cloud * (0.65 + 0.55 * n3);
          // 银河弥漫光
          col += vec3(0.050, 0.056, 0.080) * band * (0.20 + 0.80 * smoothstep(-0.4, 0.7, n2)) * 0.5;
          // 尘埃暗带
          col *= 1.0 - 0.72 * dust * band;
          // 远离银河处极暗的深空底色
          col += vec3(0.0020, 0.0030, 0.0060) * (1.0 - band);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const dome = new T.Mesh(geo, mat);
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    ctx.root.add(dome);
  }

  /* ---------------------------------------------------------- 小行星带 */
  function buildBelt(ctx) {
    const rng = TS.math.rng(0x2d1f6a4b);
    const count = Math.max(120, Math.floor((TS.q.rocks | 0) * 0.30));
    const geometry = new T.DodecahedronGeometry(1, 0);
    // 轻微不规则化
    const pa = geometry.getAttribute('position');
    for (let i = 0; i < pa.count; i++) {
      const s = 0.78 + rng() * 0.44;
      pa.setXYZ(i, pa.getX(i) * s, pa.getY(i) * s * (0.8 + rng() * 0.4), pa.getZ(i) * s);
    }
    geometry.computeVertexNormals();
    const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.0, flatShading: true });
    const mesh = new T.InstancedMesh(geometry, mat, count);
    mesh.frustumCulled = false;
    const dummy = new T.Object3D();
    const belt = new T.Group();
    belt.rotation.z = M.deg(3.2);
    belt.rotation.x = M.deg(1.4);
    belt.add(mesh);
    ctx.root.add(belt);
    const inner = 31, outer = 38;
    const c = new T.Color();
    for (let i = 0; i < count; i++) {
      const r = inner + Math.pow(rng(), 0.85) * (outer - inner);
      const th = rng() * Math.PI * 2;
      const y = (rng() - 0.5) * 2.0 * (0.3 + rng() * 0.7);
      dummy.position.set(Math.cos(th) * r, y, Math.sin(th) * r);
      dummy.rotation.set(rng() * 6.28, rng() * 6.28, rng() * 6.28);
      const s = 0.006 + Math.pow(rng(), 3.2) * 0.075;
      dummy.scale.set(s * (0.7 + rng() * 0.8), s * (0.6 + rng() * 0.7), s * (0.7 + rng() * 0.8));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      c.setHSL(0.055 + rng() * 0.05, 0.10 + rng() * 0.18, 0.09 + rng() * 0.20);
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    // 三盏点光源（仅影响碎石，位置每帧同步恒星）
    const lights = [];
    const lightCols = [0xffe6c4, 0xffb066, 0xff6a3a];
    for (let i = 0; i < 3; i++) {
      const l = new T.PointLight(lightCols[i], 1.15, 0, 1);
      l.position.copy(TS.lights.pos[i]);
      ctx.root.add(l);
      lights.push(l);
    }

    // 碎石尘埃
    const dn = Math.min(700, Math.floor(count * 1.1));
    const dp = new Float32Array(dn * 3), ds = new Float32Array(dn), dph = new Float32Array(dn);
    for (let i = 0; i < dn; i++) {
      const r = inner + rng() * (outer - inner);
      const th = rng() * Math.PI * 2;
      const y = (rng() - 0.5) * 1.8;
      dp[i * 3] = Math.cos(th) * r; dp[i * 3 + 1] = y; dp[i * 3 + 2] = Math.sin(th) * r;
      ds[i] = 0.6 + rng() * 1.1;
      dph[i] = rng() * 100;
    }
    const dg = new T.BufferGeometry();
    dg.setAttribute('position', new T.BufferAttribute(dp, 3));
    dg.setAttribute('aSize', new T.BufferAttribute(ds, 1));
    dg.setAttribute('aPhase', new T.BufferAttribute(dph, 1));
    const dmat = TS.shader({
      transparent: true, blending: T.AdditiveBlending, depthWrite: false,
      vs: /* glsl */`
        attribute float aSize, aPhase;
        uniform float uTime, uPixelRatio;
        varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          vA = 0.06 + 0.06 * sin(uTime * 0.9 + aPhase);
          gl_PointSize = aSize * uPixelRatio;
        }`,
      fs: /* glsl */`
        varying float vA;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.0, length(d));
          gl_FragColor = vec4(vec3(0.9, 0.82, 0.70) * 0.45, a * vA);
        }`,
    });
    const dust = new T.Points(dg, dmat);
    dust.frustumCulled = false;
    belt.add(dust);

    return {
      belt,
      mesh,
      lights,
      update(t) {
        belt.rotation.y = t * 0.020;
        for (let i = 0; i < 3; i++) lights[i].position.copy(TS.lights.pos[i]);
      },
    };
  }

  /* ---------------------------------------------------------- 彗星 */
  function buildComet(ctx) {
    const cfg = {
      a: 66, e: 0.74, inc: M.deg(21), period: 620, node: 1.15,
      argPeri: 2.5, M0: 0.9, precession: 0,
    };
    const group = new T.Group();
    group.frustumCulled = false;
    ctx.root.add(group);
    const cometPos = new T.Vector3();

    // 彗发
    const comaMat = TS.shader({
      transparent: true, blending: T.AdditiveBlending, depthWrite: false,
      uniforms: { uSeed: { value: Math.random() * 100 } },
      vs: TS.glsl.billboardVS,
      fs: TS.glsl.common + /* glsl */`
        uniform float uSeed;
        varying vec2 vUv;
        void main(){
          vec2 d = vUv - 0.5;
          float r = length(d) * 2.0;
          float core = exp(-r * r * 26.0) * 2.2;
          float halo = exp(-r * r * 3.2) * 0.45;
          float tail = exp(-r * 1.0) * 0.12;
          vec3 col = mix(vec3(0.72, 0.88, 1.0), vec3(0.95, 0.98, 1.0), core);
          gl_FragColor = vec4(col * (core + halo + tail), core + halo + tail);
        }`,
    });
    const coma = new T.Mesh(new T.PlaneGeometry(1, 1), comaMat);
    coma.scale.setScalar(4.2);
    group.add(coma);

    // 彗尾粒子
    const TN = 260;
    const tp = new Float32Array(TN * 3);
    const tsize = new Float32Array(TN);
    const tseed = new Float32Array(TN);
    const rng = TS.math.rng(0x7e31c2);
    const off = [];
    for (let i = 0; i < TN; i++) {
      const k = i / (TN - 1);
      off.push({
        k,
        sx: TS.math.gauss(rng) * (0.6 + k * 4.6),
        sy: TS.math.gauss(rng) * (0.5 + k * 3.2),
        sz: TS.math.gauss(rng) * (0.5 + k * 2.0),
      });
      tsize[i] = (1.2 - k * 0.9) * (0.7 + rng() * 0.6);
      tseed[i] = rng() * 100;
    }
    const tg = new T.BufferGeometry();
    tg.setAttribute('position', new T.BufferAttribute(tp, 3));
    tg.setAttribute('aSize', new T.BufferAttribute(tsize, 1));
    tg.setAttribute('aSeed', new T.BufferAttribute(tseed, 1));
    const tmat = TS.shader({
      transparent: true, blending: T.AdditiveBlending, depthWrite: false,
      vs: /* glsl */`
        attribute float aSize, aSeed;
        uniform float uTime, uPixelRatio;
        varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float fl = 0.75 + 0.25 * sin(uTime * 2.0 + aSeed);
          vA = fl;
          gl_PointSize = max(1.0, aSize * uPixelRatio * 2.2);
        }`,
      fs: /* glsl */`
        varying float vA;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.0, length(d));
          gl_FragColor = vec4(vec3(0.72, 0.88, 1.0) * 0.7, a * 0.35 * vA);
        }`,
    });
    const tail = new T.Points(tg, tmat);
    tail.frustumCulled = false;
    group.add(tail);

    // 彗星轨道
    const orbitPts = new Float32Array(241 * 3);
    const og = new T.BufferGeometry();
    og.setAttribute('position', new T.BufferAttribute(orbitPts, 3));
    const orbitLine = new T.Line(og, new T.LineBasicMaterial({
      color: 0x4f6f86, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false,
    }));
    orbitLine.frustumCulled = false;
    ctx.root.add(orbitLine);
    const tmp = new T.Vector3();
    for (let i = 0; i < 241; i++) {
      TS.orbit.keplerPos((i / 240) * cfg.period, cfg, tmp);
      orbitPts[i * 3] = tmp.x; orbitPts[i * 3 + 1] = tmp.y; orbitPts[i * 3 + 2] = tmp.z;
    }
    og.attributes.position.needsUpdate = true;

    const tailDir = new T.Vector3();
    return {
      update(t) {
        TS.orbit.keplerPos(t, cfg, cometPos);
        coma.position.copy(cometPos);
        // 彗尾方向：背离三颗恒星的加权方向
        tailDir.set(0, 0, 0);
        for (let i = 0; i < 3; i++) {
          tmp.copy(cometPos).sub(TS.lights.pos[i]).normalize();
          tailDir.add(tmp);
        }
        if (tailDir.lengthSq() < 1e-6) tailDir.set(0, 1, 0);
        tailDir.normalize();
        const perp = new T.Vector3(0, 1, 0).cross(tailDir);
        if (perp.lengthSq() < 1e-4) perp.set(1, 0, 0);
        perp.normalize();
        const perp2 = new T.Vector3().crossVectors(tailDir, perp).normalize();
        const pa = tg.attributes.position.array;
        for (let i = 0; i < TN; i++) {
          const o = off[i];
          const along = o.k * (16 + 6 * Math.sin(t * 0.13));
          pa[i * 3] = cometPos.x + tailDir.x * along + perp.x * o.sx + perp2.x * o.sy;
          pa[i * 3 + 1] = cometPos.y + tailDir.y * along + perp.y * o.sx + perp2.y * o.sy;
          pa[i * 3 + 2] = cometPos.z + tailDir.z * along + perp.z * o.sx + perp2.z * o.sy;
        }
        tg.attributes.position.needsUpdate = true;
        coma.material.uniforms.uSeed.value = t * 0.2;
      },
    };
  }

  /* ---------------------------------------------------------- 注册 */
  TS.module('space', {
    build(ctx) {
      buildNebula(ctx);
      buildStars(ctx);
      const belt = buildBelt(ctx);
      const comet = buildComet(ctx);
      return {
        targets: [],
        update(t, dt) {
          belt.update(t);
          comet.update(t);
        },
      };
    },
  });
})();
