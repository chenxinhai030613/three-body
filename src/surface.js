/* =========================================================================
   三体 · 三日凌空 — surface.js
   行星地表生态场景：环境 + 生态 + 相机漫游
   进入方式：TS.enterSurface() / ?view=surface / 聚焦三体行星后继续拉近
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, M = TS.math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  TS.createSurface = async function (opts) {
    opts = opts || {};
    const KEY = opts.key || 'trisolaris';
    const PROF = (TS.surfaceBiomes && TS.surfaceBiomes[KEY]) || (TS.surfaceBiomes && TS.surfaceBiomes.trisolaris);
    const C0 = PROF.cam;
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(C0.fov, window.innerWidth / window.innerHeight, 0.3, 28000);
    const env = await TS.surfaceEnv.create({ scene, profile: PROF });
    const life = await TS.surfaceLife.create({ scene, env });
    let civ = null;
    if (PROF.civ && TS.surfaceCiv) {
      try { civ = await TS.surfaceCiv.create({ scene, env, profile: PROF }); }
      catch (err) { window.__ERR.push('[civ] ' + (err && err.stack || err)); }
    }

    const cam = {
      z: opts.z !== undefined ? opts.z : C0.z,
      alt: opts.alt !== undefined ? opts.alt : C0.alt,
      side: opts.side !== undefined ? opts.side : C0.side,
      yaw: opts.yaw !== undefined ? opts.yaw : C0.yaw,
      pitch: opts.pitch !== undefined ? opts.pitch : C0.pitch,
      fov: opts.fov !== undefined ? opts.fov : C0.fov,
      speed: C0.speed,
      loop: C0.loop,
      auto: true,
      dragging: 0,
      enabled: true,
      smoothAlt: opts.alt !== undefined ? opts.alt : C0.alt,
      smoothYaw: opts.yaw !== undefined ? opts.yaw : C0.yaw,
      free: false,
      freePos: new T.Vector3(),
      moveSpeed: 0,
      bob: 0,
    };
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();

    const target = new T.Vector3();
    const pos = new T.Vector3();
    const dir = new T.Vector3();
    const sunWorld = [new T.Vector3(), new T.Vector3(), new T.Vector3()];

    /* ---------------------------------------------------------- 交互 */
    const dom = opts.dom || document.body;
    const listeners = [];
    const on = (evt, fn, opt) => { dom.addEventListener(evt, fn, opt); listeners.push([evt, fn, opt]); };
    const onWin = (evt, fn) => { window.addEventListener(evt, fn); listeners.push([evt, fn, undefined, window]); };
    let lastX = 0, lastY = 0;
    on('pointerdown', (e) => {
      if (!cam.enabled || e.button !== 0) return;
      cam.dragging = 1; lastX = e.clientX; lastY = e.clientY;
      try { dom.setPointerCapture(e.pointerId); } catch (_) {}
      dom.style.cursor = 'grabbing';
    });
    on('pointerup', () => { cam.dragging = 0; dom.style.cursor = ''; });
    on('pointercancel', () => { cam.dragging = 0; });
    on('pointermove', (e) => {
      if (!cam.dragging || !cam.enabled) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      cam.yaw = clamp(cam.yaw - dx * 0.0045, -1.7, 1.7);
      cam.pitch = clamp(cam.pitch - dy * 0.0024, -0.55, 0.6);
      cam.auto = false;
    });
    on('wheel', (e) => {
      if (!cam.enabled) return;
      e.preventDefault();
      if (e.shiftKey) {
        cam.fov = clamp(cam.fov + e.deltaY * 0.02, 32, 78);
        camera.fov = cam.fov; camera.updateProjectionMatrix();
      } else {
        cam.alt = clamp(cam.alt * Math.exp(e.deltaY * 0.0012), 2.5, 420);
        cam.smoothAlt = cam.alt;
      }
    }, { passive: false });
    // 触屏：单指旋转，双指缩放高度
    let pinch = 0;
    on('touchstart', (e) => {
      if (!cam.enabled) return;
      if (e.touches.length === 2) {
        pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      } else { cam.dragging = 1; lastX = e.touches[0].clientX; lastY = e.touches[0].clientY; }
    }, { passive: true });
    on('touchmove', (e) => {
      if (!cam.enabled) return;
      if (e.touches.length === 2) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        if (pinch) cam.alt = clamp(cam.alt * (pinch / d), 2.5, 420);
        pinch = d;
      } else if (cam.dragging) {
        const t = e.touches[0];
        cam.yaw = clamp(cam.yaw - (t.clientX - lastX) * 0.0045, -1.7, 1.7);
        cam.pitch = clamp(cam.pitch - (t.clientY - lastY) * 0.0024, -0.55, 0.6);
        lastX = t.clientX; lastY = t.clientY;
        cam.auto = false;
      }
    }, { passive: true });
    on('touchend', () => { cam.dragging = 0; pinch = 0; }, { passive: true });

    /* ---------------------------------------------------------- 相机：巡游 + 自由行走 */
    // 全局键位表（模块级注册一次，任何生态场景共用，切换星球也不会丢键）
    const keys = (TS.surfaceKeysDown = TS.surfaceKeysDown || { w: 0, a: 0, s: 0, d: 0, q: 0, e: 0, boost: 0, slow: 0 });
    cam.keys = keys;
    const vel = { x: 0, z: 0, y: 0 };
    const SPEED_CFG = { walk: 58, sprint: 215, slow: 16, lift: 110 };
    let bobT = 0;
    const KEYMAP = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyQ: 'q', KeyE: 'e',
      ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
    const _unusedKeyDown = ((e) => {
      if (!cam.enabled) return;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { keys.boost = 1; return; }
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') { keys.slow = 1; return; }
      if (e.code === 'Space') { e.preventDefault(); cam.alt = clamp(cam.alt + 26, 2.2, 1800); return; }
      const k = KEYMAP[e.code];
      if (!k) return;
      e.preventDefault();
      keys[k] = 1;
      if (!cam.free) { cam.free = true; cam.freePos.copy(pos); }
      cam.auto = false;
    });
    const _unusedKeyUp = ((e) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { keys.boost = 0; return; }
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') { keys.slow = 0; return; }
      const k = KEYMAP[e.code];
      if (k) keys[k] = 0;
    });
    window.addEventListener('blur', () => {
      keys.w = keys.a = keys.s = keys.d = keys.q = keys.e = keys.boost = keys.slow = 0;
      vel.x = vel.z = vel.y = 0;
    });

    function updateCamera(dt) {
      dt = Math.min(dt, 0.06);
      if (cam.auto && !cam.free) {
        cam.z -= dt * cam.speed;
        if (cam.z < -(cam.loop - 100)) cam.z = cam.loop;
      } else if (cam.free) {
        // —— WASD / 方向键：视线相对移动 + 加速度阻尼（有惯性，起步与刹车都柔和）——
        const sy = Math.sin(cam.smoothYaw), cy = Math.cos(cam.smoothYaw);
        const targetSp = keys.boost ? SPEED_CFG.sprint : (keys.slow ? SPEED_CFG.slow : SPEED_CFG.walk);
        let dx = 0, dz = 0;
        if (keys.w) { dx -= sy; dz -= cy; }
        if (keys.s) { dx += sy; dz += cy; }
        if (keys.a) { dx -= cy; dz += sy; }
        if (keys.d) { dx += cy; dz -= sy; }
        const len = Math.hypot(dx, dz);
        let tx2 = 0, tz2 = 0;
        if (len > 1e-4) { tx2 = dx / len * targetSp; tz2 = dz / len * targetSp; }
        const accel = 1 - Math.exp(-dt * (len > 1e-4 ? 7.0 : 10.0));
        vel.x += (tx2 - vel.x) * accel;
        vel.z += (tz2 - vel.z) * accel;
        cam.freePos.x = clamp(cam.freePos.x + vel.x * dt, -2980, 2980);
        cam.freePos.z = clamp(cam.freePos.z + vel.z * dt, -2980, 2980);
        // 垂直：Q 升 / E 降（同样带阻尼）
        let ty2 = 0;
        if (keys.q) ty2 += SPEED_CFG.lift;
        if (keys.e) ty2 -= SPEED_CFG.lift;
        vel.y += (ty2 - vel.y) * accel;
        cam.alt = clamp(cam.alt + vel.y * dt, 2.2, 1800);
        cam.moveSpeed = Math.hypot(vel.x, vel.z);
        // 贴地行走时轻微头部起伏
        if (cam.alt < 6) bobT += dt * (1.1 + cam.moveSpeed * 0.05);
        cam.bob = cam.alt < 6 ? Math.sin(bobT * 3.4) * 0.10 * Math.min(1, cam.moveSpeed / 30) : 0;
      }
      cam.smoothAlt += (cam.alt - cam.smoothAlt) * (1 - Math.exp(-dt * 3.2));
      cam.smoothYaw += (cam.yaw - cam.smoothYaw) * (1 - Math.exp(-dt * 3.2));
      let gx, gz;
      if (cam.free) { gx = cam.freePos.x; gz = cam.freePos.z; }
      else {
        gz = cam.z;
        gx = env.riverX(gz) + cam.side;
        cam.freePos.set(gx, 0, gz);
      }
      const ground = env.heightAt(gx, gz);
      pos.set(gx, ground + Math.max(2.0, cam.smoothAlt) + (cam.bob || 0), gz);
      // 视线：偏航 + 俯仰
      const yaw = cam.smoothYaw, pitch = cam.pitch;
      target.set(
        pos.x - Math.sin(yaw) * Math.cos(pitch) * 620,
        pos.y + Math.sin(pitch) * 620 + 22,
        pos.z - Math.cos(yaw) * Math.cos(pitch) * 620
      );
      camera.position.copy(pos);
      camera.lookAt(target);
    }

    /* ---------------------------------------------------------- 更新 */
    const surface = {
      scene, camera, env, life, civ,
      key: KEY,
      profile: PROF,
      sunWorld,
      controls: cam,
      keys,
      vel,
      stats: env.stats,
      biome: PROF.biome,
      name: PROF.name,
      dispose() {
        cam.enabled = false;
        for (let i = 0; i < listeners.length; i++) {
          try { (listeners[i][3] || dom).removeEventListener(listeners[i][0], listeners[i][1], listeners[i][2]); } catch (_) {}
        }
        listeners.length = 0;
        try { TS.util.disposeObject(scene); } catch (_) {}
        scene.clear();
      },
      setView(v) {
        v = v || {};
        if (v.z !== undefined) { cam.z = v.z; cam.free = false; }
        if (v.alt !== undefined) { cam.alt = v.alt; cam.smoothAlt = v.alt; }
        if (v.side !== undefined) cam.side = v.side;
        if (v.yaw !== undefined) { cam.yaw = v.yaw; cam.smoothYaw = v.yaw; }
        if (v.pitch !== undefined) cam.pitch = v.pitch;
        if (v.fov !== undefined) { cam.fov = v.fov; camera.fov = v.fov; camera.updateProjectionMatrix(); }
        if (v.auto !== undefined) cam.auto = v.auto;
        updateCamera(0.016);
      },
      enter() {
        cam.enabled = true;
        cam.auto = true;
        cam.free = false;
        surface.setView({});
      },
      exit() { cam.enabled = false; },
      update(t, dt, realDt) {
        const stats = env.update(t, dt);
        env.setCameraRef(camera.position.x, camera.position.z);
        life.update(t, dt);
        if (civ) civ.update(t, dt);
        updateCamera(realDt === undefined ? dt : realDt);
        env.setCameraRef(camera.position.x, camera.position.z);
        for (let i = 0; i < 3; i++) env.sunWorld(i, sunWorld[i], camera.position);
        return stats;
      },
      resize() {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
      },
      getSunWorld() { return sunWorld; },
      getSunGain() { return env.sunGain; },
    };
    updateCamera(0.016);
    return surface;
  };
})();

  /* ------------------------------------------------ 模块级键盘监听（一次注册） */
  (function () {
    const G = (window.TS && TS.surfaceKeysDown) || (window.TS && (TS.surfaceKeysDown = { w: 0, a: 0, s: 0, d: 0, q: 0, e: 0, boost: 0, slow: 0 }));
    const MAP = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyQ: 'q', KeyE: 'e',
      ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
    function active() {
      const s = window.TS && TS.surface;
      return s && s.controls && s.controls.enabled ? s.controls : null;
    }
    window.addEventListener('keydown', function (e) {
      const ctl = active();
      if (!ctl) return;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { G.boost = 1; return; }
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') { G.slow = 1; return; }
      if (e.code === 'Space') { e.preventDefault(); ctl.alt = Math.min(1800, ctl.alt + 26); return; }
      const k = MAP[e.code];
      if (!k) return;
      e.preventDefault();
      G[k] = 1;
      if (!ctl.free) { ctl.free = true; ctl.freePos.copy(TS.surface.camera.position); }
      ctl.auto = false;
    }, true);
    window.addEventListener('keyup', function (e) {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { G.boost = 0; return; }
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') { G.slow = 0; return; }
      const k = MAP[e.code];
      if (k) G[k] = 0;
    }, true);
    window.addEventListener('blur', function () {
      G.w = G.a = G.s = G.d = G.q = G.e = G.boost = G.slow = 0;
    });
  })();