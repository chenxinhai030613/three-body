/* =========================================================================
   三体 · 三日凌空 — ui.js
   HUD：天体索引、标签投影、信息卡、时间控制、纪元读数、启动进度
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, M = TS.math;
  const UI = (TS.ui = {});
  const $ = (id) => document.getElementById(id);
  const fmtTime = (t) => {
    const m = Math.floor(t / 60), s = t - m * 60;
    return 'T+' + String(m).padStart(2, '0') + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  };
  const SPEED_MIN = 0.12, SPEED_MAX = 8;
  const speedFromSlider = (v) => SPEED_MIN * Math.pow(SPEED_MAX / SPEED_MIN, v / 100);
  const sliderFromSpeed = (s) => (100 * Math.log(s / SPEED_MIN)) / Math.log(SPEED_MAX / SPEED_MIN);

  UI.setProgress = (p, text) => {
    const bar = $('bootbar'), tip = $('boottip');
    if (bar) bar.style.width = (M.clamp(p, 0, 1) * 100).toFixed(1) + '%';
    if (tip && text) tip.textContent = text;
  };

  UI.ready = () => {
    const boot = $('boot');
    if (!boot) return;
    boot.classList.add('hide');
    $('hud').classList.add('on');
    setTimeout(() => { boot.style.display = 'none'; }, 1400);
    UI.tip('三日凌空 · 三星共舞', 5200);
  };

  UI.tip = (text, ms) => {
    const el = $('tip');
    if (!el) return;
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(UI._tipTimer);
    UI._tipTimer = setTimeout(() => el.classList.remove('on'), ms || 3200);
  };

  /* --------------------------------------------------------------- 初始化 */
  UI.init = function (opts) {
    const { camera, renderer, controls, targets, post, orbit } = opts;
    UI.camera = camera;
    UI.renderer = renderer;
    UI.ctl = controls;
    UI.post = post;
    UI.orbit = orbit;
    UI.targets = targets || [];
    UI.sorted = UI.targets.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    UI.byKey = {};
    UI.targets.forEach((t) => { UI.byKey[t.key] = t; });
    UI.focusKey = null;
    UI.labelsOn = true;
    UI.visibleLabels = [];

    /* ---------- 天体索引 ---------- */
    const list = $('bodyList');
    list.innerHTML = '';
    UI.items = {};
    const addItem = (opt) => {
      const el = document.createElement('div');
      el.className = 'body' + (opt.isSystem ? ' system' : '');
      el.innerHTML = `<span class="idx">${opt.idx}</span>` +
        `<span class="dot" style="color:${opt.color};background:${opt.color}"></span>` +
        `<span class="nm">${opt.name}</span>` +
        `<span class="en">${opt.en || ''}</span>`;
      el.addEventListener('click', () => opt.onClick());
      list.appendChild(el);
      return el;
    };
    UI.items.__system = addItem({
      idx: '00', name: '星系全景', en: 'SYSTEM', color: '#d9bb7d', isSystem: true,
      onClick: () => UI.overview(),
    });
    UI.sorted.forEach((t, i) => {
      UI.items[t.key] = addItem({
        idx: String(i + 1).padStart(2, '0'),
        name: t.name, en: t.en || '',
        color: t.color || '#d9bb7d',
        onClick: () => UI.focus(t.key),
      });
    });

    /* ---------- 标签 ---------- */
    const labelRoot = $('labels');
    labelRoot.innerHTML = '';
    UI.labelEls = {};
    UI.labelRoot = labelRoot;
    if (innerWidth < 760) labelRoot.style.display = 'none';
    UI.sorted.forEach((t) => {
      const el = document.createElement('div');
      el.className = 'label';
      el.innerHTML = `<span class="d" style="color:${t.color || '#d9bb7d'};background:${t.color || '#d9bb7d'}"></span>` +
        `<span class="t"><b>${t.name}</b><i>${t.en || ''}</i></span>`;
      el.addEventListener('click', (e) => { e.stopPropagation(); UI.focus(t.key); });
      labelRoot.appendChild(el);
      UI.labelEls[t.key] = el;
    });

    /* ---------- 信息卡 ---------- */
    $('cardClose').addEventListener('click', () => {
      $('card').classList.remove('on');
      $('index').classList.remove('detail');
    });

    /* ---------- 时间 / 显示 ---------- */
    const speed = $('speed');
    speed.value = sliderFromSpeed(TS.sim.speed).toFixed(1);
    const syncSpeed = () => {
      TS.sim.speed = speedFromSlider(parseFloat(speed.value));
      $('speedLabel').textContent = (TS.sim.speed < 0.995 ? TS.sim.speed.toFixed(2) : TS.sim.speed.toFixed(1)) + '×';
    };
    syncSpeed();
    speed.addEventListener('input', syncSpeed);

    const pauseBtn = $('btnPause');
    const syncPause = () => {
      pauseBtn.textContent = TS.sim.paused ? '继续' : '暂停';
      pauseBtn.classList.toggle('on', TS.sim.paused);
    };
    syncPause();
    pauseBtn.addEventListener('click', () => { TS.sim.paused = !TS.sim.paused; syncPause(); UI.tip(TS.sim.paused ? '时间暂停' : '时间继续'); });

    const trailsBtn = $('btnTrails');
    trailsBtn.addEventListener('click', () => {
      const on = !trailsBtn.classList.contains('on');
      trailsBtn.classList.toggle('on', on);
      TS.orbit.setTrailsVisible(on);
      UI.tip(on ? '轨迹显示' : '轨迹隐藏');
    });

    const labelsBtn = $('btnLabels');
    labelsBtn.addEventListener('click', () => {
      UI.labelsOn = !UI.labelsOn;
      labelsBtn.classList.toggle('on', UI.labelsOn);
      Object.values(UI.labelEls).forEach((el) => el.classList.toggle('show', false));
      UI.tip(UI.labelsOn ? '标注显示' : '标注隐藏');
    });

    const cinemaBtn = $('btnCinema');
    cinemaBtn.addEventListener('click', () => {
      UI.ctl.autoRotate = !UI.ctl.autoRotate;
      cinemaBtn.classList.toggle('on', UI.ctl.autoRotate);
      UI.tip(UI.ctl.autoRotate ? '电影运镜开启' : '电影运镜关闭');
    });
    cinemaBtn.classList.toggle('on', UI.ctl.autoRotate);

    $('btnOverview').addEventListener('click', () => {
      if (UI.mode === 'surface') TS.exitSurface();
      else UI.overview();
    });
    const surfBtn = $('btnSurface');
    if (surfBtn) surfBtn.addEventListener('click', () => {
      if (UI.mode === 'surface') { TS.exitSurface(); return; }
      const k = (UI.focusKey && TS.surfaceBiomes && TS.surfaceBiomes[UI.focusKey]) ? UI.focusKey : 'trisolaris';
      TS.enterSurface({ key: k });
    });

    /* ---------- 键盘 ---------- */
    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); pauseBtn.click(); }
      else if (e.key === 'Escape') { if (UI.mode === 'surface') TS.exitSurface(); else UI.overview(); }
      else if (e.key === 'o' || e.key === 'O') trailsBtn.click();
      else if (e.key === 'l' || e.key === 'L') labelsBtn.click();
      else if (e.key === 'c' || e.key === 'C') cinemaBtn.click();
      else if (e.key === 'r' || e.key === 'R') UI.overview();
      else if (/^[1-7]$/.test(e.key)) {
        const t = UI.sorted[parseInt(e.key, 10) - 1];
        if (t) UI.focus(t.key);
      }
    });

    /* ---------- 状态 ---------- */
    UI._fpsAcc = 0; UI._fpsN = 0; UI._fps = 0; UI._era = '';
    UI._surfAcc = 0;
  };

  /* --------------------------------------------------------- 模式切换 */
  UI.mode = 'orbit';
  UI.setMode = function (m, surface) {
    UI.mode = m;
    if (m === 'surface' && surface) {
      const hd = document.querySelector('#surf .panel .hd .cn');
      const en = document.querySelector('#surf .panel .hd .en');
      if (hd) hd.textContent = surface.name;
      if (en) en.textContent = surface.profile ? surface.profile.en : 'SURFACE';
      const bio = $('sfBiome');
      if (bio) bio.textContent = surface.biome;
      const note = $('sfNote');
      if (note && surface.profile) note.textContent = surface.profile.tagline;
    }
    if (m === 'surface') {
      Object.values(UI.labelEls || {}).forEach((el) => el.classList.toggle('show', false));
      $('card').classList.remove('on');
      $('index').classList.remove('detail');
      const oldEco = document.getElementById('cardEco');
      if (oldEco) oldEco.remove();
      UI._surfAcc = 0;
    } else {
      const btn = $('btnSurface');
      if (btn) btn.classList.remove('on');
    }
  };

  /* --------------------------------------------------------- 地表读数 */
  UI.updateSurface = function (st, dt, surface) {
    UI._surfAcc += dt;
    const surfEl = $('surf');
    if (surfEl) surfEl.style.display = 'block';
    const btn = $('btnSurface');
    if (btn && !btn.classList.contains('on')) btn.classList.add('on');
    if (UI._surfAcc < 0.16) return;
    UI._surfAcc = 0;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    if (!UI.keyEls) {
      UI.keyEls = {};
      document.querySelectorAll("#surf [data-k]").forEach(function (el) { UI.keyEls[el.getAttribute("data-k")] = el; });
    }
    const ctl2 = surface && surface.controls;
    if (ctl2 && UI.keyEls) {
      const kk = ctl2.keys || {};
      ["w", "a", "s", "d", "q", "e"].forEach(function (n) { if (UI.keyEls[n]) UI.keyEls[n].classList.toggle("on", !!kk[n]); });
      const camNow = surface.camera.position;
      if (!UI._lastCam) { UI._lastCam = camNow.clone(); UI._lastT = performance.now(); }
      const nowT = performance.now();
      const dtm = Math.max(0.02, (nowT - UI._lastT) / 1000);
      const vSp = UI._lastCam.distanceTo(camNow) / dtm;
      UI._lastCam.copy(camNow);
      UI._lastT = nowT;
      set("sfMove", vSp.toFixed(0));
      set("sfMode", kk.boost ? "冲刺" : kk.slow ? "精走" : "行走");
      const civ = surface && surface.civ;
      if (civ) {
        set("sfCiv", civ.stats.label);
        set("sfPop", civ.stats.pop);
        set("sfCivState", civ.stats.state);
        set("sfCivLv", "T-" + Math.max(1, Math.round(civ.stats.index * 9)));
        const ci2 = document.getElementById("sfIndex");
        if (ci2) ci2.style.width = Math.round(civ.stats.index * 100) + "%";
      }
    }
    set('sfAlt', st.sunAlt.toFixed(1) + '°');
    set('sfSuns', st.sunCount + ' / 3');
    set('sfEra', st.era);
    set('sfTemp', st.temp + ' °C');
    set('sfWind', st.wind.toFixed(1) + ' m/s');
    set('sfElev', (st.elevation >= 0 ? '+' : '') + st.elevation + ' m');
    const cyc = st.night > 0.5 ? '长夜' : st.day > 0.75 ? '白昼' : '晨昏';
    set('sfCycle', cyc);
    const meter = $('sfMeter');
    if (meter) meter.style.width = Math.round(M.clamp(st.day, 0, 1) * 100) + '%';
    const forest = surface && surface.camera ? 1 : 1;
    if (surface && surface.profile) set('sfBiome', surface.profile.biome);
    const note = $('sfNote');
    if (note) {
      note.textContent = st.sunCount >= 3
        ? '三日凌空 · 三颗恒星同时悬于地表上空'
        : st.night > 0.5
          ? '长夜降临 · 地表生物荧光与极光显现'
          : '恒星掠过 · 光影在河谷与林线之间流动';
    }
    // 顶部读数同步
    const ro = $('roEra');
    if (ro) ro.textContent = st.era;
  };

  /* --------------------------------------------------------------- 交互 */
  UI.setActiveItem = function (key) {
    Object.keys(UI.items).forEach((k) => {
      if (k === '__system') UI.items[k].classList.toggle('on', key === null);
      else UI.items[k].classList.toggle('on', k === key);
    });
  };

  UI.overview = function () {
    UI.focusKey = null;
    UI.ctl.clearFocus();
    UI.ctl.applyView(TS.views.overview, false);
    UI.setActiveItem(null);
    $('card').classList.remove('on');
    $('index').classList.remove('detail');
    UI.tip('星系全景', 2200);
  };

  UI.focus = function (key) {
    const t = UI.byKey[key];
    if (!t) return;
    UI.focusKey = key;
    UI.ctl.setFocus(t);
    UI.setActiveItem(key);
    UI.showCard(t);
    UI.tip('已锁定 · ' + t.name, 2000);
  };

  const TAG_FALLBACK = {
    sunA: '恒星 · STAR', sunB: '恒星 · STAR', sunC: '恒星 · STAR',
    trisolaris: '行星 · PLANET', giant: '气态巨行星 · GAS GIANT',
    ice: '卫星 · MOON', lava: '卫星 · MOON',
  };

  UI.showCard = function (t) {
    const info = t.info || {};
    $('cardTag').textContent = info.tag || t.tag || TAG_FALLBACK[t.key] || 'CELESTIAL BODY';
    $('cardName').textContent = info.title || t.name;
    $('cardEn').textContent = info.subtitle || t.en || '';
    $('cardDesc').textContent = info.desc || '';
    const stats = info.stats || [];
    const box = $('cardStats');
    box.innerHTML = '';
    stats.forEach((s) => {
      const el = document.createElement('div');
      el.className = 'stat';
      el.innerHTML = `<i>${s[0]}</i><b>${s[1]}</b>`;
      box.appendChild(el);
    });
    // 可降落生态圈：直接给一个入口
    const oldEco = document.getElementById('cardEco');
    if (oldEco) oldEco.remove();
    if (TS.surfaceBiomes && TS.surfaceBiomes[t.key]) {
      const eco = document.createElement('div');
      eco.id = 'cardEco';
      eco.className = 'eco';
      eco.innerHTML = `<span>双击星球 / 点击此处 · 放大查看生态</span><b>${TS.surfaceBiomes[t.key].biome} ›</b>`;
      eco.addEventListener('click', () => TS.enterSurface({ key: t.key }));
      $('card').appendChild(eco);
    }
    $('index').classList.add('detail');
    $('card').classList.add('on');
  };

  /* --------------------------------------------------------------- 每帧 */
  UI.update = function (dt) {
    const cam = UI.camera, ctl = UI.ctl;
    const w = innerWidth, h = innerHeight;
    const sim = TS.sim;

    UI._fpsAcc += dt; UI._fpsN++;
    if (UI._fpsAcc > 0.5) {
      UI._fps = Math.round(UI._fpsN / UI._fpsAcc);
      UI._fpsAcc = 0; UI._fpsN = 0;
      $('roFps').textContent = `${UI._fps} FPS · ${TS.q.level.toUpperCase()}`;
    }
    $('roTime').textContent = fmtTime(sim.t);
    if (window.__ERR && window.__ERR.length) {
      const el = $('err');
      el.style.display = 'block';
      el.textContent = window.__ERR.slice(0, 3).join('\n\n');
    }
    if (UI.mode === 'surface') return;

    /* ---- 读数 ---- */
    const suns = TS.lights.pos;
    const planet = TS.orbit.pos.trisolaris;
    const dirs = suns.map((p) => p.clone().sub(planet).normalize());
    const angs = [];
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) angs.push(Math.acos(M.clamp(dirs[i].dot(dirs[j]), -1, 1)));
    const maxAng = Math.max.apply(null, angs);
    let era;
    if (maxAng < 0.42) era = '三日凌空 · 极热';
    else if (maxAng < 1.35) era = '三星同辉 · 恒纪元';
    else era = '三星异轨 · 乱纪元';
    if (era !== UI._era) { UI._era = era; $('roEra').textContent = era; }

    /* ---- 标签投影 ---- */
    const worldUp = new T.Vector3(0, 1, 0);
    const projected = [];
    const fovScale = h / (2 * Math.tan(M.deg(cam.fov) / 2));
    for (let i = 0; i < UI.sorted.length; i++) {
      const t = UI.sorted[i], el = UI.labelEls[t.key];
      if (!el) continue;
      if (!UI.labelsOn) { el.classList.remove('show'); continue; }
      const p = t.getPos();
      if (!p) { el.classList.remove('show'); continue; }
      const dist = cam.position.distanceTo(p);
      const v = p.clone().project(cam);
      const onScreen = v.z > -1 && v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
      if (!onScreen || dist > 900) { el.classList.remove('show'); continue; }
      let sx = (v.x * 0.5 + 0.5) * w;
      let sy = (-v.y * 0.5 + 0.5) * h;
      // 依据天体半径把标签抬到球体上方
      const offsetPx = (t.radius || 1) * 1.25 * fovScale / Math.max(dist, 0.001);
      sy -= Math.min(offsetPx, h * 0.32) + 6;
      if (sx < 24 || sx > w - 24 || sy < 16 || sy > h - 60) { el.classList.remove('show'); continue; }
      // 避让右侧索引面板 / 顶部品牌区
      if (sx > w - 336 && sy > 112 && sy < h - 120) { el.classList.remove('show'); continue; }
      // 简单避让
      let clash = false;
      for (let k = 0; k < projected.length; k++) {
        const q = projected[k];
        if (Math.abs(q[0] - sx) < 104 && Math.abs(q[1] - sy) < 30) { clash = true; break; }
      }
      if (clash) { el.classList.remove('show'); continue; }
      projected.push([sx, sy]);
      el.style.left = sx.toFixed(1) + 'px';
      el.style.top = sy.toFixed(1) + 'px';
      const alpha = M.clamp(1.35 - dist / 620, 0.28, 1);
      el.style.opacity = alpha.toFixed(2);
      el.classList.toggle('show', true);
      el.classList.toggle('active', UI.focusKey === t.key);
    }

    /* ---- 错误 ---- */
    if (window.__ERR && window.__ERR.length) {
      const el = $('err');
      el.style.display = 'block';
      el.textContent = window.__ERR.slice(0, 3).join('\n\n');
    }
  };

  UI.speedLabel = () => $('speedLabel') && $('speedLabel').textContent;
})();
