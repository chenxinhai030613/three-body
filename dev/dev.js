/* 开发期单模块预览：core + orbits + 某个渲染模块，不加载 UI。
   用法（PowerShell）：
   node tools/shot.cjs --url="file:///E:/dsh/three-body/dev/suns.html?focus=sunA&t=5&paused=1" --out=shots/x.png
   参数：
     ?focus=key       相机对准某个 target（suns 模块注册 sunA/sunB/sunC，行星为 trisolaris…）
     ?dist=12 &az=1.2&el=1.05   控制相机距离与方位/仰角（弧度）
     ?t=12            设定模拟时间
     ?paused=1        暂停时间（截图时用）
     ?q=medium        质量档
     ?ui=0            隐藏调试 HUD
*/
(function () {
  'use strict';
  const TS = window.TS, T = THREE, P = TS.params;
  const app = document.getElementById('app');
  const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.setSize(innerWidth, innerHeight);
  app.appendChild(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color(0x03050a);
  const camera = new T.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 6000);
  const dpr = Math.min(window.devicePixelRatio || 1, TS.q.pixelRatio);
  const post = TS.createPost(renderer, {
    samples: TS.q.msaa, levels: TS.q.bloomLevels,
    exposure: TS.paramNum('exposure', 1.12), bloom: TS.paramNum('bloom', 0.95),
  });
  post.setSize(innerWidth, innerHeight, dpr);

  const ctl = TS.createControls(camera, renderer.domElement, {
    target: [0, 0, 0], radius: TS.paramNum('dist', 80), phi: TS.paramNum('el', 1.05),
    theta: TS.paramNum('az', 0.9), autoRotate: false,
  });
  const occluders = [];
  TS.orbit.init(scene);

  /* ---------- 简易星空，仅作参考背景 ---------- */
  (function stars() {
    const n = 4000;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const rnd = TS.math.rng(0x1234);
    const v = new T.Vector3();
    for (let i = 0; i < n; i++) {
      TS.util.randomSphere(rnd, 900, 1800, v);
      pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      const t = rnd();
      col[i * 3] = 0.6 + t * 0.4; col[i * 3 + 1] = 0.7 + t * 0.25; col[i * 3 + 2] = 0.9;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    const m = new T.PointsMaterial({ size: 2.0, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false });
    const pts = new T.Points(g, m);
    pts.frustumCulled = false;
    scene.add(pts);
  })();

  /* ---------- 三恒星位置参考点（未加载 suns 模块时） ---------- */
  let sunMarks = [];
  if (!TS.modules.some((m) => m.key === 'suns')) {
    const g = new T.SphereGeometry(0.6, 16, 8);
    const cols = [0xfff1d0, 0xffb060, 0xff5020];
    for (let i = 0; i < 3; i++) {
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: cols[i], transparent: true, opacity: 0.85 }));
      m.position.copy(TS.lights.pos[i]);
      scene.add(m);
      sunMarks.push(m);
    }
  }

  /* ---------- 构建已加载的模块 ---------- */
  const root = new T.Group();
  scene.add(root);
  const targets = [];
  const instances = [];
  for (const mod of TS.modules) {
    try {
      const inst = mod.build({ scene, root, q: TS.q, orbit: TS.orbit, lights: TS.lights, camera, renderer, occluders });
      if (!inst) continue;
      instances.push(inst);
      for (const t of inst.targets || []) targets.push(t);
    } catch (e) {
      console.error('[dev] module ' + mod.key + ' failed', e);
      window.__ERR.push('[dev] ' + mod.key + ': ' + (e && e.stack || e));
    }
  }
  TS.targets = targets;
  const resolve = (key) => targets.find((t) => t.key === key);

  // 初始视角
  if (P.get('view') && TS.views && TS.views[P.get('view')]) {
    ctl.applyView(TS.views[P.get('view')], true, resolve);
  } else if (P.get('focus')) {
    const entry = resolve(P.get('focus'));
    if (entry) ctl.setFocus(entry, true);
  }
  if (P.has('dist')) ctl.dRadius = ctl.radius = TS.paramNum('dist', 80);
  if (P.has('az')) ctl.dTheta = ctl.theta = TS.paramNum('az', 0.9);
  if (P.has('el')) ctl.dPhi = ctl.phi = TS.paramNum('el', 1.05);
  if (P.has('look')) {
    const lk = P.get('look').split(',').map(Number);
    ctl.dTarget.fromArray(lk); ctl.target.fromArray(lk);
  }
  ctl.autoRotate = TS.flag('auto', false);

  /* ---------- HUD ---------- */
  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;left:14px;top:12px;z-index:10;color:#9fb4cc;font:11px/1.6 ui-monospace,Consolas,monospace;' +
    'letter-spacing:.06em;background:rgba(5,8,14,.5);padding:8px 12px;border:1px solid rgba(120,170,210,.2);pointer-events:none;white-space:pre';
  if (TS.flag('ui', true)) document.body.appendChild(hud);

  /* ---------- 时间 / 循环 ---------- */
  const clock = new T.Clock();
  let simT = TS.sim.t;
  let paused = TS.sim.paused;
  let fpsAcc = 0, fpsN = 0, fps = 0;
  const sunColors = TS.lights.color;

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const sdt = paused ? 0 : dt * TS.sim.speed;
    simT += sdt;
    TS.sim.t = simT; TS.sim.dt = sdt; TS.sim.realDt = dt;
    TS.u.uTime.value = simT;
    TS.u.uRealTime.value += dt;
    TS.u.uCamPos.value.copy(camera.position);
    TS.orbit.update(simT);
    for (let i = 0; i < sunMarks.length; i++) sunMarks[i].position.copy(TS.lights.pos[i]);
    for (const inst of instances) { try { inst.update && inst.update(simT, sdt); } catch (e) { window.__ERR.push(String(e && e.stack || e)); } }
    ctl.update(dt);
    post.render(scene, camera, TS.lights.pos, sunColors, TS.orbit.occluders);
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    if (hud.parentNode) {
      hud.textContent = `DEV ${TS.modules.map((m) => m.key).join('+')}  fps ${fps}  tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k  calls ${renderer.info.render.calls}\n` +
        `t=${simT.toFixed(2)} ${paused ? 'PAUSED' : 'RUNNING'}  err=${window.__ERR.length}`;
    }
  }
  frame();

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    post.setSize(innerWidth, innerHeight, dpr);
  });

  window.__INFO = () => JSON.stringify({
    err: window.__ERR.slice(0, 6),
    tris: renderer.info.render.triangles,
    calls: renderer.info.render.calls,
    t: simT, fps,
    targets: targets.map((t) => ({ key: t.key, name: t.name, pos: t.getPos().toArray().map((v) => +v.toFixed(2)) })),
  });
  window.__READY = 1;
})();
