/* =========================================================================
   三体 · 三日凌空 — orbits.js
   三体运动（8 字精确解）+ 行星开普勒轨道 + 轨迹拖尾 + 三星光照同步
   所有天体位置都在这里计算，渲染模块只负责“样子”，不负责“位置”。
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, L = TS.L, M = TS.math;

  const O = (TS.orbit = {});
  const pos = (O.pos = {
    sunA: new T.Vector3(),
    sunB: new T.Vector3(),
    sunC: new T.Vector3(),
    trisolaris: new T.Vector3(),
    giant: new T.Vector3(),
    ice: new T.Vector3(),
    lava: new T.Vector3(),
    barycenter: new T.Vector3(0, 0, 0),
  });
  O.occluders = [];   // 用于镜头耀光遮挡：{ pos: Vector3, radius }
  O.visibleTrails = true;
  O.visibleOrbits = true;

  /* ------------------------------------------------------------ 8 字轨道 */
  // Chenciner–Montgomery 8 字形三体解（等质量，G=1）
  // 初始条件与周期均为标准归一化值，积分一次后存入查找表。
  const T8 = 6.32591398;
  const TABLE_N = 3600;
  const fig = (function integrateFigure8() {
    const G = 1, m = 1;
    const b = [
      { p: [-0.97000436, 0.24308753], v: [0.466203685, 0.43236573] },
      { p: [0, 0], v: [-0.93240737, -0.86473146] },
      { p: [0.97000436, -0.24308753], v: [0.466203685, 0.43236573] },
    ];
    const p = b.map((q) => q.p.slice());
    const v = b.map((q) => q.v.slice());
    const acc = (out) => {
      for (let i = 0; i < 3; i++) {
        let ax = 0, ay = 0;
        for (let j = 0; j < 3; j++) {
          if (i === j) continue;
          const dx = p[j][0] - p[i][0], dy = p[j][1] - p[i][1];
          const r2 = dx * dx + dy * dy;
          const inv = 1 / (r2 * Math.sqrt(r2) + 1e-12);
          ax += G * m * dx * inv;
          ay += G * m * dy * inv;
        }
        out[i][0] = ax;
        out[i][1] = ay;
      }
    };
    // 每个输出采样点做 SUB 步速度 Verlet（辛积分，长期稳定）
    const SUB = 4;
    const dt = T8 / (TABLE_N * SUB);
    const a = [[0, 0], [0, 0], [0, 0]];
    const table = new Float32Array((TABLE_N + 1) * 2);
    acc(a);
    for (let s = 0; s <= TABLE_N; s++) {
      table[s * 2] = p[0][0];
      table[s * 2 + 1] = p[0][1];
      for (let sub = 0; sub < SUB; sub++) {
        for (let i = 0; i < 3; i++) {
          for (let d = 0; d < 2; d++) {
            v[i][d] += a[i][d] * dt * 0.5;
            p[i][d] += v[i][d] * dt;
          }
        }
        acc(a);
        for (let i = 0; i < 3; i++) {
          for (let d = 0; d < 2; d++) v[i][d] += a[i][d] * dt * 0.5;
        }
      }
    }
    // 闭合误差（用于自检，不影响画面）
    const seam = Math.hypot(table[0] - table[TABLE_N * 2], table[1] - table[TABLE_N * 2 + 1]);
    if (seam > 0.02) console.warn('[orbit] figure-8 seam error', seam.toFixed(4));
    return { table, T: T8, seam };
  })();

  function sample8(phase, out) {
    const n = TABLE_N;
    let f = ((phase % 1) + 1) % 1;
    const x = f * n;
    const i0 = Math.floor(x) % n;
    const i1 = (i0 + 1) % n;
    const t = x - Math.floor(x);
    const a = i0 * 2, b = i1 * 2;
    out.x = fig.table[a] + (fig.table[b] - fig.table[a]) * t;
    out.y = fig.table[a + 1] + (fig.table[b + 1] - fig.table[a + 1]) * t;
    return out;
  }

  const f8 = { S: L.figure8Scale, tilt: M.deg(20), period: 23.0, spin: 0.0045 };
  O.figure8 = f8;
  const tmp2 = { x: 0, y: 0 };

  // 8 字轨道 → 世界坐标。t 为模拟时间；phase 为轨道相位（含各自的偏移）
  // 平面：e1 = x 轴，e2 由 tilt 倾斜；整体再缓慢绕 y 轴旋转（spin）。
  function figure8Pos(t, phase, out) {
    sample8(phase, tmp2);
    const s = f8.S;
    const px = tmp2.x * s;
    const py = tmp2.y * s;
    const ct = Math.cos(f8.tilt), st = Math.sin(f8.tilt);
    // 平面内的倾斜：y 方向映射到 (0, ct, st) —— 让 8 字略微立起来
    let x = px;
    let y = py * ct;
    let z = py * st;
    const spin = t * f8.spin;
    const c = Math.cos(spin), sn = Math.sin(spin);
    out.set(x * c + z * sn, y, -x * sn + z * c);
    return out;
  }

  /* --------------------------------------------------------- 行星轨道 */
  // 开普勒椭圆：给定平近点角求偏近点角
  function solveKepler(Ma, e) {
    let E = Ma;
    for (let i = 0; i < 5; i++) {
      E -= (E - e * Math.sin(E) - Ma) / (1 - e * Math.cos(E));
    }
    return E;
  }
  function keplerPos(t, cfg, out) {
    const n = (Math.PI * 2) / cfg.period;
    const Ma = cfg.M0 + n * t;
    const e = cfg.e;
    const E = solveKepler(Ma, e);
    const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
    const r = cfg.a * (1 - e * Math.cos(E));
    const u = cfg.argPeri + nu + (cfg.precession || 0) * t;
    let x = Math.cos(u) * r;
    let z = Math.sin(u) * r;
    const ci = Math.cos(cfg.inc), si = Math.sin(cfg.inc);
    // 绕 x 轴倾斜
    let y = -z * si;
    z = z * ci;
    // 绕 y 轴升交点
    const cn = Math.cos(cfg.node), sn = Math.sin(cfg.node);
    const x2 = x * cn + z * sn;
    const z2 = -x * sn + z * cn;
    out.set(x2, y + (cfg.yOffset || 0), z2);
    return out;
  }

  const OC = L.orbit;
  const cfg = O.config = {
    trisolaris: {
      a: OC.trisolaris.a, e: OC.trisolaris.e, inc: M.deg(OC.trisolaris.inc),
      period: OC.trisolaris.period, node: M.deg(47), argPeri: 0.0, M0: 0.0,
      precession: 0.0045,
    },
    giant: {
      a: OC.giant.a, e: OC.giant.e, inc: M.deg(OC.giant.inc),
      period: OC.giant.period, node: M.deg(-78), argPeri: 1.9, M0: 2.2,
      precession: -0.0022,
    },
  };
  O.keplerPos = keplerPos;
  O.sample8 = (t, offset, out) => figure8Pos(t, (t / f8.period) + offset, out);

  // 卫星（由 giant 模块驱动其公转，但位置也在轨道层维护，方便 UI / 遮挡）
  const moonState = O.moons = {
    ice: { dist: L.moons.ice.dist, period: L.moons.ice.period, inc: M.deg(L.moons.ice.inc), phase: 1.2, angle: 0 },
    lava: { dist: L.moons.lava.dist, period: L.moons.lava.period, inc: M.deg(L.moons.lava.inc), phase: 3.9, angle: 0 },
  };

  function updateMoons(t) {
    const list = [['ice', L.moons.ice], ['lava', L.moons.lava]];
    for (let k = 0; k < list.length; k++) {
      const key = list[k][0], spec = list[k][1];
      const m = moonState[key];
      const ang = m.phase + (Math.PI * 2 * t) / m.period;
      m.angle = ang;
      const x = Math.cos(ang) * m.dist;
      const z = Math.sin(ang) * m.dist;
      const ci = Math.cos(m.inc), si = Math.sin(m.inc);
      pos[key].set(
        pos.giant.x + x,
        pos.giant.y + (-z * si),
        pos.giant.z + z * ci
      );
    }
  }

  /* ------------------------------------------------------------ 拖尾 */
  const trailGroup = new T.Group();
  trailGroup.name = 'trails';
  const trails = [];
  const guides = [];

  function makeTrailMaterial(color, intensity, opacity) {
    return new T.ShaderMaterial({
      uniforms: {
        uColor: { value: color.clone ? color.clone() : new T.Color(color) },
        uIntensity: { value: intensity },
        uOpacity: { value: opacity !== undefined ? opacity : 0.85 },
      },
      vertexShader: /* glsl */`
        attribute float aT;
        varying float vA;
        void main(){
          vA = pow(clamp(aT, 0.0, 1.0), 1.6);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform vec3 uColor;
        uniform float uIntensity, uOpacity;
        varying float vA;
        void main(){
          gl_FragColor = vec4(uColor * uIntensity, vA * uOpacity);
        }
      `,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });
  }

  /**
   * spec: { key, color, intensity, opacity, points, span, sampler(t, index, total, out) }
   * sampler 必须把第 index 个点（0=头，total-1=尾）写入 out(Vector3)。
   */
  function addTrail(spec) {
    const n = spec.points || 200;
    const geo = new T.BufferGeometry();
    const position = new Float32Array(n * 3);
    const fade = new Float32Array(n);
    for (let i = 0; i < n; i++) fade[i] = 1 - i / (n - 1);
    geo.setAttribute('position', new T.BufferAttribute(position, 3));
    geo.setAttribute('aT', new T.BufferAttribute(fade, 1));
    geo.setDrawRange(0, 0);
    const mat = makeTrailMaterial(spec.color, spec.intensity, spec.opacity);
    const line = new T.Line(geo, mat);
    line.frustumCulled = false;
    line.userData.trailKey = spec.key;
    trailGroup.add(line);
    const rec = { spec, line, geo, position, count: 0, tmp: new T.Vector3() };
    trails.push(rec);
    return rec;
  }

  function addGuide(key, color) {
    const pts = new Float32Array(361 * 3);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pts, 3));
    const mat = new T.LineBasicMaterial({
      color: color, transparent: true, opacity: 0.0, depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const line = new T.Line(geo, mat);
    line.frustumCulled = false;
    trailGroup.add(line);
    guides.push({ key, line, geo, pts });
    return line;
  }

  /* ------------------------------------------------------------ 初始化 */
  O.init = function (scene) {
    scene.add(trailGroup);

    // 三星拖尾：每颗恒星都是同一条 8 字曲线，只是相位不同
    const sunKeys = ['sunA', 'sunB', 'sunC'];
    const sunColors = ['#ffc266', '#ff9f4d', '#ff5f2e'];
    const sunIntensity = [2.4, 2.1, 1.8];
    for (let i = 0; i < 3; i++) {
      addTrail({
        key: sunKeys[i],
        color: new T.Color(sunColors[i]),
        intensity: sunIntensity[i],
        opacity: 0.78,
        points: 240,
        span: f8.period * 0.52,
        sampler(t, idx, total, out) {
          const age = (idx / (total - 1)) * (f8.period * 0.52);
          const phase = (t - age) / f8.period + i / 3;
          figure8Pos(t, phase, out);
        },
      });
    }

    // 三体行星拖尾
    addTrail({
      key: 'trisolaris',
      color: new T.Color('#6fd2ff'),
      intensity: 2.6,
      opacity: 0.9,
      points: 260,
      span: cfg.trisolaris.period * 0.55,
      sampler(t, idx, total, out) {
        const age = (idx / (total - 1)) * (cfg.trisolaris.period * 0.55);
        keplerPos(t - age, cfg.trisolaris, out);
      },
    });

    // 巨行星拖尾
    addTrail({
      key: 'giant',
      color: new T.Color('#ffb066'),
      intensity: 2.2,
      opacity: 0.70,
      points: 240,
      span: cfg.giant.period * 0.5,
      sampler(t, idx, total, out) {
        const age = (idx / (total - 1)) * (cfg.giant.period * 0.5);
        keplerPos(t - age, cfg.giant, out);
      },
    });

    // 完整轨道（极淡）：随岁差缓慢变化
    addGuide('trisolaris', new T.Color('#5f9fc4'));
    addGuide('giant', new T.Color('#a8824f'));

    O.occluders.push(
      { pos: pos.trisolaris, radius: L.trisolaris.radius },
      { pos: pos.giant, radius: L.giant.radius },
      { pos: pos.ice, radius: L.moons.ice.radius },
      { pos: pos.lava, radius: L.moons.lava.radius }
    );

    O.update(TS.sim.t);
    return O;
  };

  /* ------------------------------------------------------------ 每帧更新 */
  function updateTrailGeometry(rec, t) {
    const spec = rec.spec;
    const n = spec.points || 200;
    const arr = rec.position;
    const tmp = rec.tmp;
    for (let i = 0; i < n; i++) {
      spec.sampler(t, i, n, tmp);
      arr[i * 3] = tmp.x; arr[i * 3 + 1] = tmp.y; arr[i * 3 + 2] = tmp.z;
    }
    rec.geo.attributes.position.needsUpdate = true;
    rec.geo.setDrawRange(0, n);
    rec.geo.computeBoundingSphere();
  }

  function updateGuides(t) {
    for (let k = 0; k < guides.length; k++) {
      const g = guides[k];
      const c = cfg[g.key];
      const tmp = new T.Vector3();
      const n = 361;
      for (let i = 0; i < n; i++) {
        const tt = (i / (n - 1)) * c.period;
        keplerPos(tt, c, tmp);
        g.pts[i * 3] = tmp.x; g.pts[i * 3 + 1] = tmp.y; g.pts[i * 3 + 2] = tmp.z;
      }
      g.geo.attributes.position.needsUpdate = true;
      g.geo.computeBoundingSphere();
      g.line.material.opacity = O.visibleOrbits && O.visibleTrails ? 0.10 : 0;
    }
  }

  O.update = function (t) {
    // 三颗恒星：8 字曲线上的三个相位
    figure8Pos(t, t / f8.period, pos.sunA);
    figure8Pos(t, t / f8.period + 1 / 3, pos.sunB);
    figure8Pos(t, t / f8.period + 2 / 3, pos.sunC);
    TS.lights.pos[0].copy(pos.sunA);
    TS.lights.pos[1].copy(pos.sunB);
    TS.lights.pos[2].copy(pos.sunC);
    TS.lights.writeUniforms();

    // 行星
    keplerPos(t, cfg.trisolaris, pos.trisolaris);
    keplerPos(t, cfg.giant, pos.giant);
    updateMoons(t);

    // 拖尾
    trailGroup.visible = O.visibleTrails;
    if (O.visibleTrails) {
      for (let i = 0; i < trails.length; i++) updateTrailGeometry(trails[i], t);
      updateGuides(t);
    }
    return O;
  };

  O.setTrailsVisible = function (on) { O.visibleTrails = on; trailGroup.visible = on; };
  O.setOrbitsVisible = function (on) { O.visibleOrbits = on; };
  O.trailGroup = trailGroup;

  // 给 UI / 相机使用的元数据
  O.meta = {
    suns: [
      { key: 'sunA', label: '恒星 · 甲', color: '#fff1d6' },
      { key: 'sunB', label: '恒星 · 乙', color: '#ffc07a' },
      { key: 'sunC', label: '恒星 · 丙', color: '#ff7a4d' },
    ],
  };

  /* ------------------------------------------------------ 相机预设视角 */
  TS.views = {
    overview: { label: '星系全景', en: 'OVERVIEW', look: [10, -3, -8], radius: 78, theta: 0.2, phi: 1.12, fov: 44 },
    suns: { label: '三日', en: 'THREE SUNS', look: [0, 0, 0], radius: 33, theta: 2.15, phi: 1.02, fov: 42 },
    trisolaris: { label: '三体行星', en: 'TRISOLARIS', focus: 'trisolaris', radius: 6.1, fov: 34, sunward: 0.55 },
    giant: { label: '巨行星', en: 'GIANT', focus: 'giant', radius: 30, fov: 44, sunward: 0.45 },
    ice: { label: '冰卫星', en: 'ICE MOON', focus: 'ice', radius: 4.4, fov: 34, sunward: 0.7 },
    lava: { label: '熔岩卫星', en: 'LAVA MOON', focus: 'lava', radius: 3.7, fov: 34, sunward: 0.7 },
  };
})();
