/* =========================================================================
   三体 · 三日凌空 — main.js
   总装：渲染器 / 场景 / 后处理 → 轨道层 → 各模块建造 → HUD → 主循环
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, P = TS.params, M = TS.math;

  /* ------------------------------------------------------------ 渲染器 */
  const app = document.getElementById('app');
  const renderer = new T.WebGLRenderer({
    antialias: false, powerPreference: 'high-performance',
    stencil: false, alpha: false, preserveDrawingBuffer: false,
  });
  renderer.setClearColor(0x03050a, 1);
  renderer.info.autoReset = false;
  app.appendChild(renderer.domElement);
  TS.renderer = renderer;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(40, innerWidth / innerHeight, 0.04, 12000);
  TS.scene = scene; TS.camera = camera;

  const dpr = Math.min(window.devicePixelRatio || 1, TS.q.pixelRatio);
  const post = TS.createPost(renderer, {
    samples: TS.q.msaa,
    levels: TS.q.bloomLevels,
    exposure: TS.paramNum('exposure', 1.14),
    bloom: TS.paramNum('bloom', 0.68),
    threshold: TS.paramNum('threshold', 1.0),
    sunGlow: TS.paramNum('sunglow', 0.5),
  });
  post.setSize(innerWidth, innerHeight, dpr);
  TS.post = post;

  const ctl = TS.createControls(camera, renderer.domElement, {
    target: [0, 0, 0], radius: TS.views.overview.radius,
    theta: TS.views.overview.theta, phi: TS.views.overview.phi,
    autoRotate: TS.flag('cinema', true),
    autoRotateSpeed: 0.011,
  });
  TS.controls = ctl;

  /* ------------------------------------------------------------ 地表模式 */
  let surface = null;
  let surfaceKey = null;
  let mode = 'orbit';
  const fadeEl = document.getElementById('fade');
  const warpEl = document.getElementById('warp');
  let warping = false, zoomTween = null, arrive = null;
  function flash() {
    if (!fadeEl) return;
    fadeEl.classList.add('on');
    setTimeout(() => fadeEl.classList.remove('on'), 240);
  }
  /* 生态场景缓存：来回切换秒进（最多保留 2 个） */
  const surfaceCache = new Map();
  function stashCurrent() {
    if (!surface || !surfaceKey) return;
    surface.exit();
    surfaceCache.set(surfaceKey, surface);
    surface = null;
    surfaceKey = null;
    TS.surface = null;
    while (surfaceCache.size > 2) {
      const k = surfaceCache.keys().next().value;
      const s = surfaceCache.get(k);
      surfaceCache.delete(k);
      try { s.dispose(); } catch (_) {}
    }
  }
  async function ensureSurface(key) {
    key = key || 'trisolaris';
    if (surface && surfaceKey === key) return surface;
    const prof = TS.surfaceBiomes && TS.surfaceBiomes[key];
    if (!prof) return null;
    if (surfaceCache.has(key)) {
      const cached = surfaceCache.get(key);
      surfaceCache.delete(key);
      surface = cached;
      surfaceKey = key;
      TS.surface = cached;
      cached.enter();
      return cached;
    }
    if (surface) { try { surface.dispose(); } catch (e) { console.warn(e); } surface = null; }
    const s = await TS.createSurface({ dom: renderer.domElement, key });
    s.setView({});
    surface = s;
    surfaceKey = key;
    TS.surface = s;
    return s;
  }
  async function enterSurface(opt) {
    opt = opt || {};
    const key = opt.key || surfaceKey || 'trisolaris';
    const prof = TS.surfaceBiomes && TS.surfaceBiomes[key];
    if (!prof) return;
    if (mode === 'surface' && surfaceKey === key) return;
    if (warping) return;
    warping = true;
    const t0 = performance.now();
    // ① 推近目标天体 + 白光遮罩（CSS 动画，立刻开始走）
    const tgt = targets.find((t) => t.key === key);
    if (tgt && tgt.getPos && mode === 'orbit') {
      const near = tgt.focus && tgt.focus.radius ? tgt.focus.radius : (tgt.radius ? tgt.radius * 4 : 8);
      zoomTween = { from: ctl.dRadius, to: Math.max(2.2, near * 0.42), t: 0, dur: 0.62 };
      ctl.setFocus(tgt);
      ctl.dRadius = ctl.radius;
      TS.ui.setActiveItem && TS.ui.setActiveItem(key);
    }
    if (warpEl) warpEl.classList.add('on');
    TS.ui.tip('正在降落 · ' + prof.name, 3600);
    // ② 先让遮罩动起来，再开始分帧构建（构建被切成小片，主线程不再冻结）
    await TS.yieldFrame();
    await TS.yieldFrame();
    if (surface && surfaceKey && surfaceKey !== key) stashCurrent();
    let s = null;
    try {
      s = await ensureSurface(key);
    } catch (e) {
      window.__ERR.push('[surface] ' + (e && e.stack || e));
      s = null;
    }
    if (!s) { warping = false; if (warpEl) warpEl.classList.remove('on'); return; }
    // 遮罩至少要停留一小会儿，读起来才连贯
    const el2 = performance.now() - t0;
    if (el2 < 460) await new Promise((r) => setTimeout(r, 460 - el2));
    mode = 'surface';
    document.body.classList.add('mode-surface');
    ctl.enabled = false;
    ctl.autoRotate = false;
    if (opt.view) s.setView(opt.view);
    if (opt.sky !== undefined) s.env.setEntry(TS.sim.t - (opt.sky * 6.2832 - 0.06) / 0.0315);
    else s.env.setEntry(TS.sim.t);
    s.enter();
    if (opt.auto === false) s.controls.auto = false;
    // ③ 从高空俯冲进入：高度与俯仰一起缓动
    const baseAlt = s.controls.alt;
    const fromAlt = Math.max(baseAlt * 22, 620);
    arrive = { t: 0, dur: 1.55, from: fromAlt, to: baseAlt, fromPitch: -0.34, toPitch: s.controls.pitch };
    s.controls.alt = fromAlt;
    s.controls.smoothAlt = fromAlt;
    s.controls.pitch = -0.34;
    s.controls.auto = false;
    if (TS.ui.setMode) TS.ui.setMode('surface', s);
    TS.ui.tip(s.name + ' · ' + s.biome, 4200);
    setTimeout(() => { if (warpEl) warpEl.classList.remove('on'); }, 90);
    setTimeout(() => { warping = false; s.controls.auto = opt.auto !== false; }, 1600);
  }
  function exitSurface() {
    if (mode !== 'surface' || warping) return;
    warping = true;
    if (warpEl) warpEl.classList.add('on');
    setTimeout(() => {
      mode = 'orbit';
      document.body.classList.remove('mode-surface');
      ctl.enabled = true;
      if (surface) surface.exit();
      if (TS.ui.setMode) TS.ui.setMode('orbit');
      // 回到轨道时轻轻拉回视距
      const tgt = targets.find((t) => t.key === surfaceKey);
      if (tgt && tgt.focus) { ctl.dRadius = (tgt.focus.radius || 8) * 2.6; ctl.fly = null; }
      ctl.autoRotate = true;
      setTimeout(() => { if (warpEl) warpEl.classList.remove('on'); }, 80);
      setTimeout(() => { warping = false; }, 700);
      TS.ui.tip('返回轨道视角', 2400);
    }, 460);
  }
  function exitSurface() {
    if (mode !== 'surface' || warping) return;
    warping = true;
    if (warpEl) warpEl.classList.add('on');
    setTimeout(() => {
      mode = 'orbit';
      document.body.classList.remove('mode-surface');
      ctl.enabled = true;
      if (surface) surface.exit();
      if (TS.ui.setMode) TS.ui.setMode('orbit');
      // 回到轨道时轻轻拉回视距
      const tgt = targets.find((t) => t.key === surfaceKey);
      if (tgt && tgt.focus) { ctl.dRadius = (tgt.focus.radius || 8) * 2.6; ctl.fly = null; }
      ctl.autoRotate = true;
      setTimeout(() => { if (warpEl) warpEl.classList.remove('on'); }, 80);
      setTimeout(() => { warping = false; }, 700);
      TS.ui.tip('返回轨道视角', 2400);
    }, 460);
  }
  TS.enterSurface = enterSurface;
  TS.exitSurface = exitSurface;
  TS.getMode = () => mode;
  TS.getSurfaceKey = () => surfaceKey;

  /* ------------------------------------------------------------ 建造 */
  const built = [];
  const targets = [];
  TS.orbit.init(scene);
  const occluders = TS.orbit.occluders;

  function buildModule(mod) {
    const root = new T.Group();
    root.name = 'module:' + mod.key;
    scene.add(root);
    const ctx = {
      scene, root, q: TS.q, orbit: TS.orbit, lights: TS.lights,
      camera, renderer, post, occluders, TS,
    };
    let inst = null;
    try {
      inst = mod.build(ctx);
    } catch (e) {
      console.error('[build] module ' + mod.key + ' failed', e);
      window.__ERR.push('[build] ' + mod.key + ': ' + (e && e.stack || e));
    }
    if (!inst) return;
    built.push({ key: mod.key, inst });
    for (const tg of inst.targets || []) {
      tg.order = targets.length;
      targets.push(tg);
    }
  }

  /* ---------- 兜底占位（模块缺失时） ---------- */
  function ensureFallbacks() {
    const keys = new Set(targets.map((t) => t.key));
    if (!keys.has('sunA')) {
      const root = new T.Group(); scene.add(root);
      const geo = TS.geo.sphere(TS.q.sphere2);
      const labels = ['甲', '乙', '丙'];
      const cols = ['#fff1d6', '#ffc07a', '#ff7a4d'];
      const vs = `varying vec3 vN; varying vec3 vW; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`;
      const fs = TS.glsl.common + TS.glsl.noise + `
        uniform vec3 uCol, uCamPos; varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 v = normalize(uCamPos - vW);
          float rim = pow(1.0 - max(dot(normalize(vN), v), 0.0), 2.0);
          float n = ts_fbm4(normalize(vW) * 6.0);
          vec3 c = uCol * (3.6 + n * 0.9 + rim * 3.2);
          gl_FragColor = vec4(c, 1.0);
        }`;
      for (let i = 0; i < 3; i++) {
        const mat = TS.shader({ vs, fs, uniforms: { uCol: { value: TS.lights.color[i].clone().multiplyScalar(TS.lights.power[i]) } } });
        const m = new T.Mesh(geo, mat);
        m.scale.setScalar(TS.lights.radius[i]);
        root.add(m);
        targets.push({
          key: ['sunA', 'sunB', 'sunC'][i], name: '恒星 · ' + labels[i], en: 'SUN ' + 'ABC'[i],
          color: cols[i], radius: TS.lights.radius[i], order: targets.length,
          getPos: () => TS.lights.pos[i],
          focus: { radius: 9, fov: 32 },
          info: { tag: 'STAR', desc: '恒星。', stats: [] },
        });
        built.push({ key: 'fallbackSun' + i, inst: { update: () => { m.position.copy(TS.lights.pos[i]); } } });
      }
    }
    if (!keys.has('trisolaris')) {
      const root = new T.Group(); scene.add(root);
      const vs = `varying vec3 vN; varying vec3 vW; varying vec3 vObj; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vObj=position; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`;
      const fs = TS.glsl.common + TS.glsl.noise + TS.glsl.lights + `
        uniform vec3 uCamPos; varying vec3 vN; varying vec3 vW; varying vec3 vObj;
        void main(){
          vec3 n=normalize(vN); vec3 p=normalize(vObj);
          float f = ts_fbm5(p*4.0);
          vec3 base = mix(vec3(0.03,0.09,0.16), vec3(0.55,0.46,0.30), smoothstep(0.02,0.28,f));
          base = mix(base, vec3(0.86,0.9,0.94), smoothstep(0.72,0.95,abs(p.y)));
          vec3 v=normalize(uCamPos-vW);
          vec3 c = ts_diffuse3(n, vW, base) + ts_specular3(n, vW, v, vec3(0.25), 60.0);
          gl_FragColor = vec4(c, 1.0);
        }`;
      const m = new T.Mesh(TS.geo.sphere(TS.q.sphere), TS.shader({ vs, fs }));
      m.scale.setScalar(TS.L.trisolaris.radius);
      root.add(m);
      targets.push({
        key: 'trisolaris', name: '三体行星', en: 'TRISOLARIS', color: '#8fd6ff',
        radius: TS.L.trisolaris.radius, order: targets.length,
        getPos: () => TS.orbit.pos.trisolaris,
        focus: { radius: 7.6, fov: 34 },
        info: { tag: 'PLANET', desc: '占位行星。', stats: [] },
      });
      built.push({ key: 'fallbackPlanet', inst: { update: (t) => { m.position.copy(TS.orbit.pos.trisolaris); m.rotation.y = t * 0.15; } } });
    }
    if (!keys.has('giant')) {
      const root = new T.Group(); scene.add(root);
      const geo = TS.geo.sphere(TS.q.sphere2);
      const mat = new T.MeshBasicMaterial({ color: 0x6b5340 });
      const m = new T.Mesh(geo, mat);
      m.scale.setScalar(TS.L.giant.radius);
      root.add(m);
      const ring = new T.Mesh(new T.RingGeometry(TS.L.giant.ringInner, TS.L.giant.ringOuter, 96, 1),
        new T.MeshBasicMaterial({ color: 0xb99a6a, transparent: true, opacity: 0.35, side: T.DoubleSide }));
      ring.rotation.x = Math.PI / 2 - 0.4;
      root.add(ring);
      targets.push({
        key: 'giant', name: '巨行星', en: 'GIANT', color: '#ffc27a',
        radius: TS.L.giant.radius, order: targets.length,
        getPos: () => TS.orbit.pos.giant,
        focus: { radius: 21, fov: 36 },
        info: { tag: 'PLANET', desc: '占位巨行星。', stats: [] },
      });
      built.push({ key: 'fallbackGiant', inst: { update: () => { m.position.copy(TS.orbit.pos.giant); ring.position.copy(TS.orbit.pos.giant); } } });
    }
  }

  /* ------------------------------------------------------------ HUD */
  function initUI() {
    TS.ui.init({ camera, renderer, controls: ctl, targets, post, orbit: TS.orbit });
    // 初始视角：URL 优先，否则全景 + 轻微推近的开场
    const viewName = P.get('view');
    if (viewName && TS.views[viewName]) {
      ctl.applyView(TS.views[viewName], true, (k) => targets.find((t) => t.key === k));
      if (TS.views[viewName].focus) TS.ui.focus(TS.views[viewName].focus);
      TS.ui.setActiveItem(TS.views[viewName].focus || null);
    } else if (P.get('focus')) {
      const t = targets.find((x) => x.key === P.get('focus'));
      if (t) {
        TS.ui.focus(t.key);
        if (P.has('dist')) ctl.dRadius = ctl.radius = parseFloat(P.get('dist'));
        if (P.has('az')) ctl.dTheta = ctl.theta = parseFloat(P.get('az'));
        if (P.has('el')) ctl.dPhi = ctl.phi = parseFloat(P.get('el'));
      }
    } else {
      ctl.applyView(TS.views.overview, true, null);
      // 竖屏/窄屏：拉远视距、抬高目标，避免天体跑出画面
      const aspect = innerWidth / innerHeight;
      if (aspect < 0.95) {
        ctl.dRadius = ctl.radius = TS.views.overview.radius * (aspect < 0.7 ? 2.0 : 1.5);
        ctl.dPhi = ctl.phi = TS.views.overview.phi;
        ctl.dFov = 46;
        camera.fov = ctl.fov = 46;
        camera.updateProjectionMatrix();
      }
      TS.ui.setActiveItem(null);
      // 开场：从更远处缓缓推近
      ctl.radius = ctl.dRadius * 1.9;
      ctl.phi = TS.views.overview.phi - 0.16;
      ctl.dPhi = TS.views.overview.phi;
    }
    if (P.get('ui') === '0') {
      document.getElementById('hud').style.display = 'none';
      document.getElementById('labels').style.display = 'none';
    }
    // 调试/截图用：直接指定机位
    if (P.get('look') || P.has('radius') || P.has('theta') || P.has('phi') || P.has('fov')) {
      if (P.get('look')) {
        const lk = P.get('look').split(',').map(Number);
        ctl.focus = null;
        ctl.target.fromArray(lk);
        ctl.dTarget.fromArray(lk);
        TS.ui.setActiveItem(null);
      }
      if (P.has('radius')) ctl.radius = ctl.dRadius = parseFloat(P.get('radius'));
      if (P.has('theta')) ctl.theta = ctl.dTheta = parseFloat(P.get('theta'));
      if (P.has('phi')) ctl.phi = ctl.dPhi = parseFloat(P.get('phi'));
      if (P.has('fov')) { camera.fov = parseFloat(P.get('fov')); ctl.fov = ctl.dFov = camera.fov; camera.updateProjectionMatrix(); }
    }
    if (P.get('labels') === '0') document.getElementById('btnLabels').click();
    if (P.get('cinema') === '0') {
      ctl.autoRotate = false;
      document.getElementById('btnCinema').classList.remove('on');
    }
    if (P.get('trails') === '0') document.getElementById('btnTrails').click();
  }

  function boot() {
    const steps = [
      [0.08, '正在点燃第一颗恒星…', 40],
      [0.20, '铺设星海与尘埃…', 30],
      [0.34, '校准三体轨道…', 30],
      [0.50, '唤醒三体行星…', 30],
      [0.70, '为巨行星系上光环…', 30],
      [0.86, '文明悄然苏醒…', 20],
    ];
    let si = 0;
    const tick = () => {
      if (si < steps.length) {
        TS.ui.setProgress(steps[si][0], steps[si][1]);
        si++;
        setTimeout(tick, steps[si - 1][2] || 30);
        return;
      }
      // 建造全部已注册模块
      const order = ['suns', 'trisolaris', 'giant', 'space'];
      const mods = TS.modules.slice().sort((a, b) => {
        const ia = order.indexOf(a.key), ib = order.indexOf(b.key);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      for (const mod of mods) {
        try { buildModule(mod); } catch (e) {
          console.error(e); window.__ERR.push('[build] ' + mod.key + ': ' + (e && e.stack || e));
        }
      }
      ensureFallbacks();
      TS.targets = targets;
      initUI();
      renderer.info.reset();
      post.render(scene, camera, TS.lights.pos, TS.lights.color, occluders);
      TS.ui.setProgress(1, '三日凌空');
      setTimeout(() => {
        TS.ui.ready();
        TS.ready = true;
        window.__READY = 1;
      }, 260);
      loop();
      // 直接进入地表（?surface=1 或 ?surface=ice|lava|giant 或 ?view=surface）
      const sv = P.get('surface');
      const vk = P.get('view');
      if (sv || vk === 'surface') {
        const keys = TS.surfaceBiomes || {};
        const key = (sv && sv !== '1' && keys[sv]) ? sv : 'trisolaris';
        const v = {};
        ['z', 'alt', 'side', 'yaw', 'pitch', 'fov'].forEach((k2) => { if (P.has(k2)) v[k2] = parseFloat(P.get(k2)); });
        setTimeout(() => enterSurface({
          key,
          view: v, auto: P.get('auto') !== '0',
          sky: P.has('sky') ? parseFloat(P.get('sky')) : undefined,
        }), 420);
      }
    };
    TS.ui.setProgress(0.02, '正在点燃第一颗恒星…');
    setTimeout(tick, 40);
  }

  /* ------------------------------------------------------------ 主循环 */
  let last = performance.now();
  let fpsAcc = 0, fpsN = 0, fps = 0;
  function loop() {
    requestAnimationFrame(loop);
    const now = performance.now();
    const dtReal = Math.min(0.08, (now - last) / 1000);
    last = now;
    const sdt = TS.sim.paused ? 0 : dtReal * TS.sim.speed;
    TS.sim.t += sdt;
    TS.sim.dt = sdt;
    TS.sim.realDt = dtReal;
    TS.u.uTime.value = TS.sim.t;
    TS.u.uRealTime.value += dtReal;
    TS.u.uCamPos.value.copy(camera.position);

    TS.orbit.update(TS.sim.t);

    if (mode === 'surface' && surface) {
      if (arrive) {
        arrive.t += dtReal;
        const ak = Math.min(1, arrive.t / arrive.dur);
        const ae = 1 - Math.pow(1 - ak, 3);
        const sc2 = surface.controls;
        sc2.alt = arrive.from + (arrive.to - arrive.from) * ae;
        sc2.smoothAlt = sc2.alt;
        sc2.pitch = arrive.fromPitch + (arrive.toPitch - arrive.fromPitch) * ae;
        if (ak >= 1) arrive = null;
      }
      const st = surface.update(TS.sim.t, sdt, dtReal);
      TS.u.uCamPos.value.copy(surface.camera.position);
      if (TS.ui.updateSurface) TS.ui.updateSurface(st, dtReal, surface);
      if (TS.ui.update) TS.ui.update(dtReal);
      renderer.info.reset();
      post.render(surface.scene, surface.camera, surface.getSunWorld(), TS.lights.color, null, surface.getSunGain());
      fpsAcc += dtReal; fpsN++;
      if (fpsAcc > 0.6) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
      return;
    }

    for (let i = 0; i < built.length; i++) {
      try { built[i].inst.update && built[i].inst.update(TS.sim.t, sdt); }
      catch (e) { if (!built[i]._err) { built[i]._err = 1; window.__ERR.push('[update] ' + built[i].key + ': ' + (e && e.stack || e)); } }
    }
    if (zoomTween) {
      zoomTween.t += dtReal;
      const zk = Math.min(1, zoomTween.t / zoomTween.dur);
      const ze = 1 - Math.pow(1 - zk, 3);
      ctl.dRadius = zoomTween.from + (zoomTween.to - zoomTween.from) * ze;
      if (zk >= 1) zoomTween = null;
    }
    ctl.update(dtReal);

    renderer.info.reset();
    post.render(scene, camera, TS.lights.pos, TS.lights.color, occluders);
    if (TS.ui.update) TS.ui.update(dtReal);

    fpsAcc += dtReal; fpsN++;
    if (fpsAcc > 0.6) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  }

  /* ------------------------------------------------------------ 拾取 */
  function pickTarget(cx, cy, maxPx) {
    let best = null, bestD = maxPx || 64;
    const v = new T.Vector3();
    for (const t of targets) {
      const p = t.getPos();
      if (!p) continue;
      v.copy(p).project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * innerWidth;
      const sy = (-v.y * 0.5 + 0.5) * innerHeight;
      const d = Math.hypot(sx - cx, sy - cy);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  }
  (function pick() {
    let downX = 0, downY = 0, downT = 0;
    renderer.domElement.addEventListener('pointerdown', (e) => {
      downX = e.clientX; downY = e.clientY; downT = performance.now();
    });
    renderer.domElement.addEventListener('pointerup', (e) => {
      if (mode !== 'orbit') return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7 || performance.now() - downT > 500) return;
      const best = pickTarget(e.clientX, e.clientY);
      if (best) TS.ui.focus(best.key);
    });
    // 双击：进入该星球的生态圈
    renderer.domElement.addEventListener('dblclick', (e) => {
      if (mode === 'surface') return;
      const best = pickTarget(e.clientX, e.clientY, 90);
      if (!best) return;
      if (TS.surfaceBiomes && TS.surfaceBiomes[best.key]) enterSurface({ key: best.key });
      else { TS.ui.focus(best.key); TS.ui.tip(best.name + ' · 该天体暂无地表生态', 2600); }
    });
  })();

  /* ------------------------------------------------------------ 尺寸 */
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    const d = Math.min(window.devicePixelRatio || 1, TS.q.pixelRatio);
    post.setSize(innerWidth, innerHeight, d);
    if (surface) surface.resize();
  });

  /* -------------------------------------------------- 缩放进入地表 / 快捷键 */
  renderer.domElement.addEventListener('wheel', (e) => {
    if (mode !== 'orbit') return;
    const f = ctl.focus;
    if (!f || !TS.surfaceBiomes || !TS.surfaceBiomes[f.key]) return;
    const near = f.focus && f.focus.radius ? f.focus.radius : 6;
    if (e.deltaY < -26 && ctl.dRadius < near * 0.78) enterSurface({ key: f.key });
  }, { passive: true });
  addEventListener('keydown', (e) => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'g' || e.key === 'G') { mode === 'surface' ? exitSurface() : enterSurface(); }
    else if (e.key === 'Escape' && mode === 'surface') exitSurface();
  });

  /* ------------------------------------------------------------ 调试接口 */
  TS.debug = {
    scene, camera, renderer, post, ctl, built,
    get surface() { return surface; },
    get mode() { return mode; },
    enterSurface, exitSurface,
    get targets() { return targets; },
    view(name) { if (name === 'surface') { enterSurface(); return; } if (TS.views[name]) { ctl.applyView(TS.views[name], true, (k) => targets.find((t) => t.key === k)); if (TS.views[name].focus) TS.ui.focus(TS.views[name].focus); else TS.ui.setActiveItem(null); } },
    surfView(v) { if (surface) surface.setView(v); },
    focus(key) { TS.ui.focus(key); },
    setTime(t) { TS.sim.t = t; },
    stats() {
      return {
        t: +TS.sim.t.toFixed(2), paused: TS.sim.paused, speed: TS.sim.speed, mode,
        tris: renderer.info.render.triangles, calls: renderer.info.render.calls,
        fps, cam: camera.position.toArray().map((v) => +v.toFixed(2)),
        target: ctl.target.toArray().map((v) => +v.toFixed(2)),
        focus: ctl.focus && ctl.focus.key, targets: targets.map((t) => t.key),
        surf: surface ? surface.stats : null,
        err: window.__ERR.slice(0, 5),
      };
    },
  };
  if (P.get('t')) TS.sim.t = parseFloat(P.get('t')) || 0;
  if (P.has('paused')) TS.sim.paused = P.get('paused') !== '0';
  window.__INFO = () => JSON.stringify(TS.debug.stats());

  // 启动
  try {
    boot();
  } catch (e) {
    console.error('boot failed', e);
    window.__ERR.push('boot: ' + (e && e.stack || e));
    const tip = document.getElementById('boottip');
    if (tip) tip.textContent = '启动异常：' + (e.message || e);
  }
})();
