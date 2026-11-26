/* =========================================================================
   三体 · 三日凌空 — surface_life.js
   三体行星地表生态：紫冠伞树 / 螺旋塔树 / 脱水草丛 / 苔石 / 荧光孢 /
                   三日鸟群 / 铁甲兽群 / 远古观星台遗迹
   依赖 surface_env.js 提供的地形函数与共享光照 uniform
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, M = TS.math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ---------------------------------------------------------- 着色器公共块 */
  function lightChunk() {
    return /* glsl */`
      uniform vec3 uLdir[3];
      uniform vec3 uLcol[3];
      uniform float uDay, uNight, uSunset;
      uniform vec3 uFog;
      uniform float uTime;

      vec3 envLight(vec3 albedo, vec3 n, out float energy){
        vec3 col = vec3(0.0);
        energy = 0.0;
        for (int i = 0; i < 3; i++){
          float ndl = max(dot(n, uLdir[i]), 0.0);
          col += albedo * uLcol[i] * ndl;
          energy += ndl;
        }
        vec3 amb = mix(vec3(0.008, 0.012, 0.024), vec3(0.090, 0.120, 0.165), clamp(uDay, 0.0, 1.0));
        col += albedo * amb * (0.45 + 0.55 * n.y) * 2.6;
        return col;
      }
      vec3 applyFog(vec3 col, vec3 worldPos){
        float dist = length(worldPos - cameraPosition);
        return mix(col, uFog, smoothstep(1500.0, 4700.0, dist) * 0.92);
      }
      float hash13s(vec3 p){
        p = fract(p * 0.1031);
        p += dot(p, p.zyx + 31.32);
        return fract((p.x + p.y) * p.z);
      }
    `;
  }
  const VS_WORLD = /* glsl */`
    varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
    void main(){
      vLocal = position;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;
  const VS_HASH = /* glsl */`
    float hash13s(vec3 p){
      p = fract(p * 0.1031);
      p += dot(p, p.zyx + 31.32);
      return fract((p.x + p.y) * p.z);
    }
  `;

  TS.surfaceLife = {
    async create(opts) {
      const scene = opts.scene;
      const env = opts.env;
      const U = (env && env.U) || TS.surfaceBiome;
      const P = (env && env.profile) || opts.profile || (TS.surfaceBiomes && TS.surfaceBiomes.trisolaris);
      const L = P.life;
      const KIND = L.kind;
      const isCrystal = KIND === 'crystal', isVolcanic = KIND === 'volcanic', isAerial = KIND === 'aerial';
      const isPlasma = KIND === 'plasma';
      const root = new T.Group();
      root.name = 'surface-life';
      scene.add(root);

      const rnd = M.rng(0x6b2f91d3 + (isCrystal ? 71 : isVolcanic ? 137 : isAerial ? 211 : 0));
      const dummy = new T.Object3D();
      const tmpColor = new T.Color();
      const dummy2 = new T.Object3D();

      const shared = Object.assign({}, U);

      /* ------------------------------------------------------ 草丛 */
      function makeGrassGeometry() {
        const pos = [], nor = [], uv = [];
        const blades = 5;
        for (let b = 0; b < blades; b++) {
          const a = (b / blades) * Math.PI * 2 + 0.4;
          const lean = 0.22 + rnd() * 0.26;
          const w = 0.075;
          const h = 0.50 + rnd() * 0.40;
          const dx = Math.cos(a), dz = Math.sin(a);
          const px = Math.cos(a + Math.PI / 2) * w, pz = Math.sin(a + Math.PI / 2) * w;
          const bx = dx * 0.07, bz = dz * 0.07;
          // 三角形：根（宽）→ 两侧 → 尖（略弯）
          pos.push(-px + bx, 0, -pz + bz, px + bx, 0, pz + bz, dx * lean * h, h, dz * lean * h);
          for (let k = 0; k < 3; k++) {
            nor.push(dx * 0.25, 0.95, dz * 0.25);
            uv.push(k === 2 ? 0.5 : 0.0, k === 2 ? 1.0 : 0.0);
          }
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.computeBoundingSphere();
        return g;
      }

      const grassGeo = makeGrassGeometry();
      const grassMat = TS.shader({
        uniforms: Object.assign({}, shared),
        side: T.DoubleSide,
        vs: VS_HASH + /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          varying float vSeed; varying float vTone;
          uniform float uTime, uNight;
          void main(){
            vLocal = position;
            vec3 ip = instanceMatrix[3].xyz;
            vSeed = hash13s(vec3(ip.x, 0.0, ip.z));
            vTone = fract(vSeed * 7.31);
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            float wind = sin(uTime * 1.15 + ip.x * 0.16 + ip.z * 0.13) * 0.9
                       + sin(uTime * 2.1 + ip.z * 0.31) * 0.35;
            float yf = clamp(position.y, 0.0, 1.0);
            // 风摆 + 夜间脱水（伏倒）
            wp.xz += vec2(wind * 0.09, wind * 0.05) * yf * yf * (0.6 + vTone * 0.6);
            wp.y *= 1.0 - uNight * 0.45;
            wp.xz += vec2(0.10, -0.06) * uNight * yf;
            vWorld = wp.xyz;
            vN = normalize(mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          uniform vec3 uLifeGrassA, uLifeGrassB, uLifeGrassC, uGlow;
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          varying float vSeed; varying float vTone;

          void main(){
            vec3 n = normalize(vN);
            vec3 base = mix(uLifeGrassA, uLifeGrassB, vTone);
            base = mix(base, uLifeGrassC, smoothstep(0.65, 0.95, vTone) * 0.7);
            // 夜间脱水：枯黄
            base = mix(base, vec3(0.16, 0.11, 0.045), uNight * 0.62);
            vec3 v = normalize(cameraPosition - vWorld);
            float energy;
            vec3 col = envLight(base, n, energy);
            // 叶片透光
            vec3 trans = vec3(0.0);
            for (int i = 0; i < 3; i++){
              trans += uLcol[i] * pow(max(dot(-v, uLdir[i]), 0.0), 2.0);
            }
            col += base * 0.55 * trans;
            // 夜光孢子（少量草尖）
            float glow = smoothstep(0.82, 0.97, vTone) * smoothstep(0.5, 0.95, vLocal.y);
            col += uGlow * glow * uNight * 0.8;
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });

      // 草：在符合条件的地面撒
      const grassCount = Math.min(L.counts.grass, Math.floor(TS.q.rocks * (isAerial ? 7 : 24)));
      const grass = new T.InstancedMesh(grassGeo, grassMat, Math.max(1, grassCount));
      grass.frustumCulled = false;
      let gi = 0, guard = 0;
      while (gi < grassCount && guard < grassCount * 8) {
        guard++;
        if ((guard & 4095) === 0) await TS.yieldFrame();
        // 草丛集中在河谷走廊，近景才有细密质感
        const z = (rnd() * 2 - 1) * 1750;
        const x = env.riverX(z) + (rnd() * 2 - 1) * L.grassRange;
        const h = env.heightAt(x, z);
        if (h < 1.0 || h > (isAerial ? 400 : 330)) continue;
        const s = env.slopeAt(x, z);
        if (s > 0.55) continue;
        const m = env.moistureAt(x, z);
        if (m < 0.12) continue;
        const forest = env.forestAt(x, z);
        if (rnd() > 0.72 + forest * 0.28) continue;
        const scale = 1.4 + rnd() * 2.2;
        dummy.position.set(x, h - 0.05, z);
        dummy.rotation.set(0, rnd() * 6.28, 0);
        dummy.scale.set(scale * (1.0 + rnd() * 0.6), scale * (0.55 + rnd() * 0.7), scale * (1.0 + rnd() * 0.6));
        dummy.updateMatrix();
        grass.setMatrixAt(gi, dummy.matrix);
        const moist = m;
        tmpColor.setRGB(0.78 + rnd() * 0.5, 0.95 + rnd() * 0.45, 0.68 + rnd() * 0.5);
        grass.setColorAt(gi, tmpColor);
        gi++;
      }
      grass.count = gi;
      grass.instanceMatrix.needsUpdate = true;
      if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
      root.add(grass);

      /* ------------------------------------------------------ 树木 */
      function makeUmbrellaCanopy() {
        // 伞状冠层：12 片弯曲叶片（每片 2 段 × 2 三角形）+ 中央穹顶
        const pos = [], nor = [], uv = [];
        const fronds = 16;
        const pushTri = (ax, ay, az, bx, by, bz, cx2, cy, cz, nx, ny, nz, u0, v0, u1, v1, u2, v2) => {
          pos.push(ax, ay, az, bx, by, bz, cx2, cy, cz);
          for (let k = 0; k < 3; k++) { nor.push(nx, ny, nz); }
          uv.push(u0, v0, u1, v1, u2, v2);
        };
        for (let f = 0; f < fronds; f++) {
          const a = (f / fronds) * Math.PI * 2 + (f % 2) * 0.06;
          const dx = Math.cos(a), dz = Math.sin(a);
          const px = -Math.sin(a), pz = Math.cos(a);
          const w0 = 0.062, w1 = 0.185;
          const r0 = 0.20, r1 = 0.68, r2 = 1.04;
          const y0 = 0.18, y1 = -0.05, y2 = -0.46;
          const droop = 0.10 + (f % 4) * 0.055;
          // 段 1（内 → 中）
          pushTri(
            dx * r0 + px * w0, y0, dz * r0 + pz * w0,
            dx * r0 - px * w0, y0, dz * r0 - pz * w0,
            dx * r1 + px * w1, y1 - droop, dz * r1 + pz * w1,
            0, 1, 0, 0, 0, 1, 0, 0.5
          );
          pushTri(
            dx * r0 - px * w0, y0, dz * r0 - pz * w0,
            dx * r1 - px * w1, y1 - droop, dz * r1 - pz * w1,
            dx * r1 + px * w1, y1 - droop, dz * r1 + pz * w1,
            0, 1, 0, 0, 0, 1, 0, 0.55
          );
          // 段 2（中 → 尖）
          pushTri(
            dx * r1 + px * w1, y1 - droop, dz * r1 + pz * w1,
            dx * r1 - px * w1, y1 - droop, dz * r1 - pz * w1,
            dx * r2, y2 - droop, dz * r2,
            0, 0.6, 0, 0.5, 0.55, 1.0, 0.55
          );
        }
        // 中央小穹顶
        for (let f = 0; f < 8; f++) {
          const a0 = (f / 8) * Math.PI * 2, a1 = ((f + 1) / 8) * Math.PI * 2;
          pushTri(0, 0.46, 0,
            Math.cos(a0) * 0.34, 0.16, Math.sin(a0) * 0.34,
            Math.cos(a1) * 0.34, 0.16, Math.sin(a1) * 0.34,
            0, 1, 0, 0.5, 1, 0, 0.6, 1, 0.6);
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.computeVertexNormals();
        g.computeBoundingSphere();
        return g;
      }
      function makeTowerCanopy() {
        const pos = [], nor = [], uv = [];
        const rings = 4;
        for (let r = 0; r < rings; r++) {
          const y0 = r * 0.24;
          const y1 = y0 + 0.30;
          const r0 = 0.72 * (1 - r / rings) + 0.14;
          const r1 = 0.72 * (1 - (r + 1) / rings) + 0.10;
          const seg = 7;
          for (let s = 0; s < seg; s++) {
            const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 0.5) / seg) * Math.PI * 2, a2 = ((s + 1) / seg) * Math.PI * 2;
            pos.push(Math.cos(a0) * r0, y0, Math.sin(a0) * r0,
              Math.cos(a1) * r1 * 1.12, y1, Math.sin(a1) * r1 * 1.12,
              Math.cos(a2) * r0, y0, Math.sin(a2) * r0);
            for (let k = 0; k < 3; k++) {
              nor.push(Math.cos(a1), 0.7, Math.sin(a1));
              uv.push(0.5, 0.5);
            }
          }
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.computeBoundingSphere();
        return g;
      }

      const foliageMat = TS.shader({
        uniforms: Object.assign({}, shared),
        side: T.DoubleSide,
        vs: VS_HASH + /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          varying float vSeed;
          uniform float uTime;
          void main(){
            vLocal = position;
            vec3 ip = instanceMatrix[3].xyz;
            vSeed = hash13s(vec3(ip.x, ip.y, ip.z));
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            float sway = sin(uTime * 0.75 + ip.x * 0.09) * 0.5 + sin(uTime * 1.3 + ip.z * 0.12) * 0.25;
            wp.xz += vec2(sway, sway * 0.6) * (position.y * 0.12 + 0.05);
            vWorld = wp.xyz;
            vN = normalize(mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          uniform vec3 uLeafA, uLeafB, uLeafC, uLeafD, uGlow;
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          varying float vSeed;

          void main(){
            vec3 n = normalize(vN);
            if (!gl_FrontFacing) n = -n;
            vec3 base = mix(uLeafA, uLeafB, smoothstep(0.62, 0.96, vSeed));
            base = mix(base, uLeafC, smoothstep(0.50, 0.95, fract(vSeed * 5.7)) * 0.65);
            base = mix(base, uLeafD, smoothstep(0.30, 0.05, vSeed) * 0.45);
            base = mix(base, vec3(0.15, 0.10, 0.04), uNight * 0.45);
            // 叶脉/叶片分层明暗（避免整片死板）
            float blade = smoothstep(0.2, 0.8, vLocal.x * vLocal.z + vLocal.y);
            base *= 0.82 + 0.42 * fract(vSeed * 91.7 + blade * 3.0);
            vec3 v = normalize(cameraPosition - vWorld);
            float energy;
            vec3 col = envLight(base, n, energy);
            vec3 trans = vec3(0.0);
            for (int i = 0; i < 3; i++){
              trans += uLcol[i] * pow(max(dot(-v, uLdir[i]), 0.0), 3.0);
            }
            col += base * 1.05 * trans;
            // 夜间叶尖荧光
            float glow = step(0.72, fract(vSeed * 13.7)) * smoothstep(0.35, 0.95, length(vLocal)) * uNight;
            col += uGlow * glow * 1.15;
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });

      const trunkMat = TS.shader({
        uniforms: Object.assign({}, shared),
        vs: /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          void main(){
            vLocal = position;
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          uniform vec3 uTrunkA, uTrunkB;
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          void main(){
            vec3 n = normalize(vN);
            vec3 v = normalize(cameraPosition - vWorld);
            // 树皮：向光面亮、背光面仍保留环境色，避免变成黑柱子
            vec3 base = mix(uTrunkA, uTrunkB, smoothstep(-0.3, 0.75, dot(n, v)));
            // 竖纹（笛卡尔近似）
            base *= 0.86 + 0.24 * fract(vLocal.y * 6.0 + n.x * 2.0 + n.z * 2.0);
            // 夜间压暗，避免树干在长夜里发白发亮
            base *= mix(0.22, 1.0, clamp(uDay, 0.0, 1.0) + uSunset * 0.35);
            float energy;
            vec3 col = envLight(base, n, energy);
            // 边缘逆光轮廓
            float rim = pow(1.0 - max(dot(n, v), 0.0), 2.4);
            for (int i = 0; i < 3; i++){
              col += uLcol[i] * rim * max(dot(-v, uLdir[i]), 0.0) * 0.16;
            }
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });

      const trunkGeo = new T.CylinderGeometry(0.10, 0.19, 1, 5, 1, true);
      trunkGeo.translate(0, 0.5, 0);
      const canopyA = makeUmbrellaCanopy();
      const canopyB = makeTowerCanopy();

      const treeDefs = [];
      const treeCount = L.counts.tree | 0;
      guard = 0;
      while (treeDefs.length < treeCount && guard < treeCount * 24) {
        guard++;
        if ((guard & 127) === 0) await TS.yieldFrame();
        let x, z;
        if (rnd() < 0.62) {
          z = (rnd() * 2 - 1) * 1500;
          x = env.riverX(z) + (rnd() < 0.5 ? -1 : 1) * (95 + rnd() * 430);
        } else {
          x = (rnd() * 2 - 1) * 2600;
          z = (rnd() * 2 - 1) * 2600;
        }
        const h = env.heightAt(x, z);
        if (h < 2.5 || h > 240) continue;
        if (env.slopeAt(x, z) > 0.40) continue;
        const f = env.forestAt(x, z);
        if (f < 0.16) continue;
        if (rnd() > 0.14 + f * 0.78) continue;
        const H = 11 + rnd() * 11 + f * 6;
        treeDefs.push({
          x, z, y: h, H,
          type: rnd() < 0.62 ? 0 : 1,
          rad: 3.6 + rnd() * 4.2,
          rot: rnd() * 6.28,
          tone: rnd(),
        });
      }
      const trunk = new T.InstancedMesh(trunkGeo, trunkMat, Math.max(1, treeDefs.length));
trunk.count = treeDefs.length;
      const canopy0 = [], canopy1 = [];
      for (const td of treeDefs) {
        dummy.position.set(td.x, td.y - 0.4, td.z);
        dummy.rotation.set(0, td.rot, 0);
        dummy.scale.set(5.2 + td.tone * 4.2, td.H, 5.2 + td.tone * 4.2);
        dummy.updateMatrix();
        trunk.setMatrixAt(treeDefs.indexOf(td), dummy.matrix);
        dummy2.position.set(td.x, td.y + td.H * 0.90, td.z);
        dummy2.rotation.set(0, td.rot, 0);
        if (isCrystal) {
          // 冰晶林：细高的塔状晶簇
          dummy2.scale.set(td.rad * 0.34, td.rad * 0.95, td.rad * 0.34);
        } else if (isVolcanic) {
          // 玄武岩柱 + 火星状冠层
          dummy2.scale.set(td.rad * 0.55, td.rad * 0.75, td.rad * 0.55);
        } else {
          dummy2.scale.set(td.rad, td.rad * (td.type ? 1.05 : 0.92), td.rad);
        }
        dummy2.updateMatrix();
        if (td.type === 0) canopy0.push(dummy2.matrix.clone());
        else canopy1.push(dummy2.matrix.clone());
        // 上层小冠：让树冠有层次而不是一片扁平伞
        dummy2.position.set(td.x, td.y + td.H * 0.90 + td.rad * 0.44, td.z);
        dummy2.rotation.set(0, td.rot + 0.7, 0);
        if (isCrystal) dummy2.scale.set(td.rad * 0.20, td.rad * 0.60, td.rad * 0.20);
        else if (isVolcanic) dummy2.scale.set(td.rad * 0.34, td.rad * 0.42, td.rad * 0.34);
        else dummy2.scale.set(td.rad * 0.60, td.rad * (td.type ? 0.58 : 0.52), td.rad * 0.60);
        dummy2.updateMatrix();
        if (td.type === 0) canopy0.push(dummy2.matrix.clone());
        else canopy1.push(dummy2.matrix.clone());
      }
      trunk.instanceMatrix.needsUpdate = true;
      root.add(trunk);
      const makeCanopyInstances = (geo, mats, seedBase) => {
        const im = new T.InstancedMesh(geo, foliageMat, Math.max(1, mats.length));
        im.frustumCulled = false;
        for (let i = 0; i < mats.length; i++) {
          im.setMatrixAt(i, mats[i]);
          tmpColor.setRGB(0.8 + rnd() * 0.4, 0.85 + rnd() * 0.4, 0.8 + rnd() * 0.4);
          im.setColorAt(i, tmpColor);
        }
        im.count = mats.length;
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        root.add(im);
        return im;
      };
      makeCanopyInstances(canopyA, canopy0, 1);
      makeCanopyInstances(canopyB, canopy1, 2);

      /* ------------------------------------------------------ 灌木 / 蕨类 */
      const bushGeo = new T.IcosahedronGeometry(1, 1);
      const bushMat = TS.shader({
        uniforms: Object.assign({}, shared),
        vs: /* glsl */`
          varying vec3 vWorld; varying vec3 vN;
          void main(){
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          uniform vec3 uBushA, uBushB, uBushC, uGlow;
          varying vec3 vWorld; varying vec3 vN;
          void main(){
            vec3 n = normalize(vN);
            float hgt = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 base = mix(uBushA, uBushB, hgt);
            base = mix(base, uBushC, smoothstep(0.55, 0.95, hgt) * 0.55);
            base = mix(base, vec3(0.22, 0.15, 0.07), uNight * 0.4);
            float energy;
            vec3 col = envLight(base, n, energy);
            vec3 v = normalize(cameraPosition - vWorld);
            float trans = 0.0;
            for (int i = 0; i < 3; i++){
              trans += pow(max(dot(-v, uLdir[i]), 0.0), 2.0);
            }
            col += base * trans * 0.9;
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const bushCount = L.counts.bush | 0;
      const bushes = new T.InstancedMesh(bushGeo, bushMat, Math.max(1, bushCount));
      bushes.frustumCulled = false;
      let bi = 0; guard = 0;
      while (bi < bushCount && guard < bushCount * 20) {
        guard++;
        if ((guard & 255) === 0) await TS.yieldFrame();
        const z = (rnd() * 2 - 1) * 1600;
        const x = env.riverX(z) + (rnd() < 0.5 ? -1 : 1) * (40 + rnd() * 520);
        const h = env.heightAt(x, z);
        if (h < 1.4 || h > 260) continue;
        if (env.slopeAt(x, z) > 0.55) continue;
        const sc = 0.55 + rnd() * 1.9;
        dummy.position.set(x, h + sc * 0.45, z);
        dummy.rotation.set(0, rnd() * 6.28, 0);
        dummy.scale.set(sc * (1.0 + rnd() * 0.8), sc * (0.55 + rnd() * 0.5), sc * (1.0 + rnd() * 0.8));
        dummy.updateMatrix();
        bushes.setMatrixAt(bi, dummy.matrix);
        bi++;
      }
      bushes.count = bi;
      bushes.instanceMatrix.needsUpdate = true;
      root.add(bushes);

      /* ------------------------------------------------------ 岩石 */
      const rockGeo = new T.DodecahedronGeometry(1, 0);
      const rockMat = TS.shader({
        uniforms: Object.assign({}, shared),
        vs: /* glsl */`
          varying vec3 vWorld; varying vec3 vN;
          void main(){
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          uniform vec3 uLifeRockA, uLifeRockB, uGlow;
          varying vec3 vWorld; varying vec3 vN;
          void main(){
            vec3 n = normalize(vN);
            vec3 base = mix(uLifeRockA, uLifeRockB,
                            smoothstep(-0.4, 0.7, n.y) * 0.75 + 0.25);
            base = mix(base, uLifeRockA * 0.6, smoothstep(0.3, 0.9, n.x) * 0.25);
            float energy;
            vec3 col = envLight(base, n, energy);
            vec3 v = normalize(cameraPosition - vWorld);
            for (int i = 0; i < 3; i++){
              col += uLcol[i] * pow(max(dot(v, uLdir[i]), 0.0), 3.0) * 0.06;
            }
            col += uGlow * smoothstep(0.4, 0.9, n.y) * uNight * 0.30;
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const rockCount = L.counts.rock | 0;
      const rocks = new T.InstancedMesh(rockGeo, rockMat, Math.max(1, rockCount));
      let ri = 0; guard = 0;
      while (ri < rockCount && guard < rockCount * 10) {
        guard++;
        if ((guard & 255) === 0) await TS.yieldFrame();
        const x = (rnd() * 2 - 1) * 2800;
        const z = (rnd() * 2 - 1) * 2800;
        const h = env.heightAt(x, z);
        const s = env.slopeAt(x, z);
        const riverD = Math.abs(x - 0); // 随意，靠 slope 与高度控制
        if (h < 0.5) continue;
        if (s < 0.16 && rnd() > 0.25) continue;
        const sc = 1.2 + Math.pow(rnd(), 2.6) * 9.0;
        dummy.position.set(x, h - sc * 0.25, z);
        dummy.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
        dummy.scale.set(sc * (0.8 + rnd() * 0.8), sc * (0.5 + rnd() * 0.7), sc * (0.8 + rnd() * 0.8));
        dummy.updateMatrix();
        rocks.setMatrixAt(ri, dummy.matrix);
        ri++;
      }
      rocks.count = ri;
      rocks.instanceMatrix.needsUpdate = true;
      root.add(rocks);

      /* ------------------------------------------------------ 荧光孢子 */
      const sporeN = L.counts.spore | 0;
      const spPos = new Float32Array(sporeN * 3);
      const spSeed = new Float32Array(sporeN);
      const spSize = new Float32Array(sporeN);
      let si = 0, sguard = 0;
      while (si < sporeN && sguard < sporeN * 20) {
        sguard++;
        if ((sguard & 255) === 0) await TS.yieldFrame();
        const x = (rnd() * 2 - 1) * 2200;
        const z = (rnd() * 2 - 1) * 2200;
        const h = env.heightAt(x, z);
        if (h < 0.5 || h > 280) continue;
        const f = env.forestAt(x, z);
        if (rnd() > 0.15 + f) continue;
        spPos[si * 3] = x;
        spPos[si * 3 + 1] = h + 0.4 + rnd() * 7.0;
        spPos[si * 3 + 2] = z;
        spSeed[si] = rnd() * 100;
        spSize[si] = 1.1 + rnd() * 2.4;
        si++;
      }
      const sporeGeo = new T.BufferGeometry();
      sporeGeo.setAttribute('position', new T.BufferAttribute(spPos, 3));
      sporeGeo.setAttribute('aSeed', new T.BufferAttribute(spSeed, 1));
      sporeGeo.setAttribute('aSize', new T.BufferAttribute(spSize, 1));
      const sporeMat = TS.shader({
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        uniforms: Object.assign({}, shared),
        vs: /* glsl */`
          attribute float aSeed, aSize;
          uniform float uTime, uPixelRatio, uKind;
          varying float vA; varying float vSeed;
          void main(){
            vec3 p = position;
            if (uKind > 0.5 && uKind < 1.5){
              // 冰卫星：飘雪，缓慢下坠 + 横向漂移
              p.y -= mod(uTime * 3.4 + aSeed * 7.0, 26.0);
              p.x += sin(uTime * 0.35 + aSeed) * 2.2;
              p.z += cos(uTime * 0.29 + aSeed * 1.9) * 2.2;
            } else if (uKind > 1.5 && uKind < 2.5){
              // 熔岩卫星：余烬上升
              p.y += mod(uTime * 5.2 + aSeed * 9.0, 34.0);
              p.x += sin(uTime * 0.7 + aSeed * 2.1) * 2.6;
              p.z += cos(uTime * 0.6 + aSeed * 1.3) * 2.6;
            } else {
              p.y += sin(uTime * 0.6 + aSeed) * 0.8;
              p.x += sin(uTime * 0.23 + aSeed * 1.7) * 1.2;
              p.z += cos(uTime * 0.19 + aSeed * 2.3) * 1.2;
            }
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            vSeed = aSeed;
            vA = 0.5 + 0.5 * sin(uTime * 1.7 + aSeed * 4.0);
            gl_PointSize = aSize * uPixelRatio * (uKind > 0.5 && uKind < 1.5 ? 1.35 : 1.0);
          }`,
        fs: /* glsl */`
          uniform float uNight, uDay, uKind;
          uniform vec3 uGlow;
          varying float vA; varying float vSeed;
          void main(){
            vec2 d = gl_PointCoord - 0.5;
            float r = length(d) * 2.0;
            float a = smoothstep(1.0, 0.0, r);
            vec3 col;
            float vis;
            if (uKind > 0.5 && uKind < 1.5){
              col = vec3(0.86, 0.94, 1.0);
              vis = 0.30 + 0.50 * uNight;
            } else if (uKind > 1.5 && uKind < 2.5){
              col = mix(vec3(1.5, 0.55, 0.12), vec3(1.1, 0.22, 0.05), fract(vSeed * 3.7));
              vis = 0.85;
            } else {
              col = mix(vec3(0.45, 0.85, 0.55), vec3(0.35, 0.65, 0.95), fract(vSeed * 3.7));
              col = mix(col, vec3(1.0, 0.82, 0.35), step(0.8, fract(vSeed * 7.3)));
              vis = 0.12 + 0.88 * uNight;
            }
            gl_FragColor = vec4(col * (0.6 + vis) * 0.9, a * vA * vis * 0.8);
          }`,
      });
      const spores = new T.Points(sporeGeo, sporeMat);
      spores.frustumCulled = false;
      root.add(spores);

      /* ------------------------------------------------------ 鸟群 */
      function makeBirdGeometry() {
        // 身体 + 双翼（三角面）
        const pos = [], nor = [];
        // 身体（两个三角组成的细长菱形）
        pos.push(0, 0, -0.9, -0.16, 0.03, 0.35, 0.16, 0.03, 0.35);
        pos.push(0, 0, -0.9, 0.16, 0.03, 0.35, 0, 0.10, 0.5);
        for (let i = 0; i < 6; i++) nor.push(0, 1, 0);
        // 左翼
        pos.push(0.05, 0, 0.0, 1.25, 0.04, 0.35, 0.15, 0, 0.55);
        // 右翼
        pos.push(-0.05, 0, 0.0, -1.25, 0.04, 0.35, -0.15, 0, 0.55);
        for (let i = 0; i < 6; i++) nor.push(0, 0.8, 0.6);
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        g.computeBoundingSphere();
        return g;
      }
      const birdMat = TS.shader({
        uniforms: Object.assign({}, shared),
        side: T.DoubleSide,
        vs: VS_HASH + /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying float vSeed;
          uniform float uTime;
          void main(){
            vec3 p = position;
            vec3 ip = instanceMatrix[3].xyz;
            vSeed = hash13s(vec3(ip.x, ip.y, ip.z));
            float flap = sin(uTime * 6.5 + vSeed * 17.0);
            if (abs(p.x) > 0.12){
              p.y += abs(p.x) * flap * 0.55;
              p.x *= 1.0 + flap * 0.06;
            }
            vec4 wp = instanceMatrix * vec4(p, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying float vSeed;
          void main(){
            vec3 n = normalize(vN);
            if (!gl_FrontFacing) n = -n;
            vec3 base = vec3(0.055, 0.045, 0.045);
            vec3 col = vec3(0.0);
            for (int i = 0; i < 3; i++){
              float ndl = max(dot(n, uLdir[i]), 0.0);
              col += base * uLcol[i] * ndl * 2.2;
            }
            // 逆光轮廓
            vec3 v = normalize(cameraPosition - vWorld);
            for (int i = 0; i < 3; i++){
              col += uLcol[i] * pow(max(dot(v, uLdir[i]), 0.0), 2.0) * 0.10;
            }
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const birdN = L.counts.bird | 0;
      const birds = new T.InstancedMesh(makeBirdGeometry(), birdMat, Math.max(1, birdN));
      birds.count = birdN;
      birds.frustumCulled = false;
      root.add(birds);
      const birdState = [];
      for (let i = 0; i < birdN; i++) {
        birdState.push({
          cx: -200 + (rnd() * 2 - 1) * 700,
          cz: -300 + (rnd() * 2 - 1) * 700,
          r: 220 + rnd() * 560,
          a: rnd() * Math.PI * 2,
          speed: 0.09 + rnd() * 0.10,
          h: 120 + rnd() * 260,
          size: 0.8 + rnd() * 0.8,
          bob: rnd() * 6.28,
        });
      }

      /* ------------------------------------------------------ 铁甲兽群 */
      const herdN = L.counts.herd | 0;
      const bodyGeo = new T.IcosahedronGeometry(1, 1);
      const herdMat = TS.shader({
        uniforms: Object.assign({}, shared),
        vs: /* glsl */`
          varying vec3 vWorld; varying vec3 vN;
          void main(){
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          varying vec3 vWorld; varying vec3 vN;
          void main(){
            vec3 n = normalize(vN);
            vec3 base = mix(vec3(0.075, 0.062, 0.055), vec3(0.16, 0.14, 0.11),
                            smoothstep(-0.5, 0.8, n.y));
            base = mix(base, vec3(0.10, 0.12, 0.13), smoothstep(0.6, 0.9, n.x) * 0.5);
            float energy;
            vec3 col = envLight(base, n, energy);
            col += vec3(0.05, 0.12, 0.11) * smoothstep(0.75, 0.98, n.y) * uNight * 0.4;
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const legGeo = new T.CylinderGeometry(0.16, 0.22, 1, 4);
      legGeo.translate(0, -0.5, 0);
      const legMat = TS.shader({
        uniforms: Object.assign({}, shared),
        vs: /* glsl */`
          varying vec3 vWorld; varying vec3 vN;
          void main(){
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          varying vec3 vWorld; varying vec3 vN;
          void main(){
            vec3 n = normalize(vN);
            float energy;
            vec3 col = envLight(vec3(0.06, 0.05, 0.045), n, energy);
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const herdBodies = new T.InstancedMesh(bodyGeo, herdMat, Math.max(1, herdN));
      const herdLegs = new T.InstancedMesh(legGeo, legMat, Math.max(1, herdN * 4));
      herdBodies.frustumCulled = false;
      herdLegs.frustumCulled = false;
      root.add(herdBodies); root.add(herdLegs);
      const herdState = [];
      for (let i = 0; i < herdN; i++) {
        herdState.push({
          cx: 560 + rnd() * 300,
          cz: 180 + rnd() * 500,
          r: 140 + rnd() * 220,
          a: rnd() * 6.28,
          speed: 0.012 + rnd() * 0.01,
          phase: rnd() * 6.28,
          scale: 1.5 + rnd() * 0.9,
        });
      }

      /* ------------------------------------------------------ 观星台遗迹 */
      const ruinGroup = new T.Group();
      root.add(ruinGroup);
      const monolithMat = TS.shader({
        uniforms: Object.assign({}, shared),
        vs: /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          void main(){
            vLocal = position;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          void main(){
            vec3 n = normalize(vN);
            vec3 base = vec3(0.105, 0.108, 0.105);
            // 石纹
            float band = smoothstep(0.4, 0.9, fract(vWorld.y * 0.12 + 0.2));
            base *= 0.8 + 0.3 * band;
            float energy;
            vec3 col = envLight(base, n, energy);
            // 夜间窗格灯（横向细线）
            float win = smoothstep(0.80, 0.94, fract(vWorld.y * 0.11));
            win *= step(0.42, fract(vWorld.y * 0.11 + 0.5));
            float side = step(0.4, abs(n.x) + abs(n.z));
            vec3 rune = mix(vec3(0.95, 0.62, 0.24), vec3(0.30, 0.65, 0.9), step(0.5, fract(vWorld.y * 0.31)));
            col += rune * win * side * uNight * 2.4;
            // 顶端微弱信标
            float top = smoothstep(0.97, 1.0, vLocal.y);
            col += vec3(1.0, 0.55, 0.22) * top * (0.35 + uNight * 1.6);
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const ruinBase = { x: 1050, z: -1150 };
      ruinBase.y = env.heightAt(ruinBase.x, ruinBase.z);
      // 如果地形太陡，简单垫高
      const monolithGeo = new T.BoxGeometry(1, 1, 1);
      // 让顶部略收窄
      {
        const pa = monolithGeo.attributes.position;
        for (let i = 0; i < pa.count; i++) {
          const y = pa.getY(i);
          if (y > 0.4) pa.setX(i, pa.getX(i) * 0.72), pa.setZ(i, pa.getZ(i) * 0.72);
        }
        monolithGeo.computeVertexNormals();
      }
      const monoCount = 6;
      const monoliths = new T.InstancedMesh(monolithGeo, monolithMat, monoCount);
      monoliths.frustumCulled = false;
      for (let i = 0; i < monoCount; i++) {
        const a = (i / monoCount) * Math.PI * 2 + 0.25;
        const rr = 92 + (i % 2) * 42;
        const w = 12 + rnd() * 9;
        const hh = 34 + rnd() * 56;
        const tilt = (rnd() - 0.5) * 0.16;
        dummy.position.set(ruinBase.x + Math.cos(a) * rr, ruinBase.y + hh * 0.5 - 2, ruinBase.z + Math.sin(a) * rr);
        dummy.rotation.set(tilt, a + rnd() * 0.4, tilt * 0.5);
        dummy.scale.set(w, hh, w * 0.55);
        dummy.updateMatrix();
        monoliths.setMatrixAt(i, dummy.matrix);
      }
      monoliths.instanceMatrix.needsUpdate = true;
      ruinGroup.add(monoliths);
      // 观星台圆环
      const daisGeo = new T.CylinderGeometry(150, 168, 10, 8, 1);
      const daisMat = TS.shader({
        uniforms: Object.assign({}, shared),
        vs: /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          void main(){
            vLocal = position;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          void main(){
            vec3 n = normalize(vN);
            vec3 base = vec3(0.12, 0.12, 0.115);
            float energy;
            vec3 col = envLight(base, n, energy);
            float top = smoothstep(0.35, 0.49, vLocal.y + 0.5);
            float r = length(vLocal.xz);
            float ring = smoothstep(0.02, 0.0, abs(fract(r * 0.045) - 0.5)) * top;
            col += vec3(1.0, 0.55, 0.2) * ring * uNight * 2.0;
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const dais = new T.Mesh(daisGeo, daisMat);
      dais.position.set(ruinBase.x, ruinBase.y + 3, ruinBase.z);
      ruinGroup.add(dais);
      // 观星台旁断裂石柱
      const pillarGeo = new T.CylinderGeometry(3.5, 4.5, 1, 6);
      const pillars = new T.InstancedMesh(pillarGeo, monolithMat, 10);
      pillars.frustumCulled = false;
      for (let i = 0; i < 10; i++) {
        const a = i * 0.63 + 0.4;
        const rr = 210 + (i % 3) * 26;
        const hh = 8 + rnd() * 22;
        dummy.position.set(ruinBase.x + Math.cos(a) * rr, ruinBase.y + hh * 0.5 - 1, ruinBase.z + Math.sin(a) * rr);
        dummy.rotation.set((rnd() - 0.5) * 0.2, rnd() * 6.28, (rnd() - 0.5) * 0.2);
        dummy.scale.set(1, hh, 1);
        dummy.updateMatrix();
        pillars.setMatrixAt(i, dummy.matrix);
      }
      pillars.instanceMatrix.needsUpdate = true;
      ruinGroup.add(pillars);

      /* ------------------------------------------------------ 生态专属元素 */
      const props = [];
      function addInstanced(geo, mat, n, place) {
        const im = new T.InstancedMesh(geo, mat, Math.max(1, n));
        im.frustumCulled = false;
        let k = 0, g = 0;
        while (k < n && g < n * 16) {
          g++;
          const m = place(k);
          if (!m) continue;
          im.setMatrixAt(k, m);
          k++;
        }
        im.count = k;
        im.instanceMatrix.needsUpdate = true;
        root.add(im);
        props.push(im);
        return im;
      }

      let driftBags = null, driftState = null;
      if (isAerial) {
        // 浮空岩岛：云顶上的倒锥形岛屿
        const islGeo = new T.IcosahedronGeometry(1, 2);
        const ip = islGeo.attributes.position;
        for (let i = 0; i < ip.count; i++) {
          const y = ip.getY(i);
          if (y > 0.05) ip.setY(i, 0.05 + (y - 0.05) * 0.30);
        }
        islGeo.computeVertexNormals();
        addInstanced(islGeo, rockMat, 34, () => {
          const z = (rnd() * 2 - 1) * 2000;
          const x = env.riverX(z) + (rnd() * 2 - 1) * 950;
          const h = env.heightAt(x, z);
          const sc = 55 + rnd() * 130;
          dummy.position.set(x, h + 38 + rnd() * 110, z);
          dummy.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.5);
          dummy.scale.set(sc, sc * (0.24 + rnd() * 0.20), sc * (0.75 + rnd() * 0.55));
          dummy.updateMatrix();
          return dummy.matrix.clone();
        });
        // 气囊生物：成串漂在云海之上
        const bagGeo = new T.SphereGeometry(1, 12, 9);
        const bp = bagGeo.attributes.position;
        for (let i = 0; i < bp.count; i++) bp.setY(i, bp.getY(i) * 1.35);
        bagGeo.computeVertexNormals();
        driftBags = addInstanced(bagGeo, bushMat, 34, (k) => {
          const z = (rnd() * 2 - 1) * 1900;
          const x = env.riverX(z) + (rnd() * 2 - 1) * 700;
          const h = env.heightAt(x, z);
          const sc = 6 + rnd() * 16;
          driftState = driftState || [];
          driftState.push({ x, z, h, sc, ph: rnd() * 6.28, sp: 0.6 + rnd() * 0.9, amp: 18 + rnd() * 40 });
          dummy.position.set(x, h + 60 + rnd() * 120, z);
          dummy.rotation.set(0, rnd() * 6.28, 0);
          dummy.scale.set(sc, sc * (0.85 + rnd() * 0.5), sc);
          dummy.updateMatrix();
          return dummy.matrix.clone();
        });
      }
      if (isCrystal) {
        // 冰刺：从冰壳里长出的尖锥
        const shardGeo = new T.ConeGeometry(1, 1, 5, 1);
        shardGeo.translate(0, 0.5, 0);
        addInstanced(shardGeo, foliageMat, 380, () => {
          const z = (rnd() * 2 - 1) * 1700;
          const x = env.riverX(z) + (rnd() * 2 - 1) * 620;
          const h = env.heightAt(x, z);
          if (h < 1.0 || h > 300) return null;
          if (env.slopeAt(x, z) > 0.5) return null;
          const sc = 0.35 + rnd() * 1.1;
          dummy.position.set(x, h - 0.2, z);
          dummy.rotation.set((rnd() - 0.5) * 0.35, rnd() * 6.28, (rnd() - 0.5) * 0.35);
          dummy.scale.set(sc * (0.5 + rnd() * 0.6), sc * (2.0 + rnd() * 5.5), sc * (0.5 + rnd() * 0.6));
          dummy.updateMatrix();
          return dummy.matrix.clone();
        });
      }
      if (isVolcanic) {
        // 熔岩喷气孔：细小的玄武岩管与发光口
        const ventGeo = new T.CylinderGeometry(0.6, 1.4, 1, 6, 1, true);
        ventGeo.translate(0, 0.5, 0);
        addInstanced(ventGeo, foliageMat, 260, () => {
          const z = (rnd() * 2 - 1) * 1600;
          const x = env.riverX(z) + (rnd() * 2 - 1) * 560;
          const h = env.heightAt(x, z);
          if (h < 1.0 || h > 320) return null;
          const sc = 1.2 + rnd() * 4.0;
          dummy.position.set(x, h - 0.3, z);
          dummy.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6.28, (rnd() - 0.5) * 0.3);
          dummy.scale.set(sc, sc * (2.5 + rnd() * 6), sc);
          dummy.updateMatrix();
          return dummy.matrix.clone();
        });
      }
      if (isPlasma) {
        // 恒星表面：日冕磁流管 + 针状体喷射（自发光等离子）
        const plasmaMat = TS.shader({
          uniforms: Object.assign({}, shared),
          vs: `varying vec3 vWorld; varying vec3 vN; void main(){ vec4 wp = instanceMatrix * vec4(position, 1.0); vWorld = wp.xyz; vN = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
          fs: lightChunk() + `uniform vec3 uLeafA, uLeafB, uLeafC, uGlow; varying vec3 vWorld; varying vec3 vN; void main(){ vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vWorld); float rim = pow(1.0 - max(dot(n, v), 0.0), 1.5); vec3 c = mix(uLeafB, uLeafA, 0.45) * (0.85 + 0.85 * rim); c += uGlow * rim * 0.22; c += uLeafC * 0.18; gl_FragColor = vec4(c, 1.0); }`,
        });
        const loopGeo = new T.TorusGeometry(1, 0.09, 5, 16, Math.PI);
        addInstanced(loopGeo, plasmaMat, 110, () => {
          const z = (rnd() * 2 - 1) * 1500, x = env.riverX(z) + (rnd() * 2 - 1) * 700;
          const h = env.heightAt(x, z);
          if (h < -30) return null;
          const sc = 26 + rnd() * 90;
          dummy.position.set(x, h - sc * 0.15, z);
          dummy.rotation.set(0, rnd() * 6.28, 0);
          dummy.scale.set(sc, sc * (0.7 + rnd() * 0.9), sc);
          dummy.updateMatrix(); return dummy.matrix.clone();
        });
        const jetGeo = new T.ConeGeometry(0.7, 1, 5, 1); jetGeo.translate(0, 0.5, 0);
        addInstanced(jetGeo, plasmaMat, 320, () => {
          const z = (rnd() * 2 - 1) * 1700, x = env.riverX(z) + (rnd() * 2 - 1) * 620;
          const h = env.heightAt(x, z);
          if (h < -40) return null;
          const sc = 0.8 + rnd() * 2.4;
          dummy.position.set(x, h - 1, z);
          dummy.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.4);
          dummy.scale.set(sc, sc * (6 + rnd() * 22), sc);
          dummy.updateMatrix(); return dummy.matrix.clone();
        });
      }
      if (!L.ruins) ruinGroup.visible = false;

      /* ------------------------------------------------------ 更新 */
      const birdTmp = new T.Vector3();
      const birdNext = new T.Vector3();
      const herdTmp = new T.Vector3();
      const legTmp = new T.Vector3();
      const envRef = env;

      return {
        group: root,
        ruinBase,
        update(t, dt) {
          // 气囊生物漂流（巨行星云海）
          if (driftBags && driftState) {
            for (let i = 0; i < driftState.length; i++) {
              const d = driftState[i];
              dummy.position.set(
                d.x + Math.sin(t * 0.06 * d.sp + d.ph) * d.amp,
                d.h + 60 + Math.sin(t * 0.12 * d.sp + d.ph) * 12,
                d.z + Math.cos(t * 0.05 * d.sp + d.ph * 1.3) * d.amp
              );
              dummy.rotation.set(0, t * 0.05 + d.ph, Math.sin(t * 0.2 + d.ph) * 0.08);
              dummy.scale.set(d.sc, d.sc * 0.95, d.sc);
              dummy.updateMatrix();
              driftBags.setMatrixAt(i, dummy.matrix);
            }
            driftBags.instanceMatrix.needsUpdate = true;
          }
          // 鸟群
          for (let i = 0; i < birdN; i++) {
            const b = birdState[i];
            b.a += dt * b.speed;
            const cx = b.cx + Math.cos(b.a) * b.r;
            const cz = b.cz + Math.sin(b.a) * b.r;
            const gy = env.heightAt(cx, cz);
            const y = gy + b.h + Math.sin(t * 0.5 + b.bob) * 6;
            const nx = b.cx + Math.cos(b.a + 0.05) * b.r;
            const nz = b.cz + Math.sin(b.a + 0.05) * b.r;
            const ny = env.heightAt(nx, nz) + b.h + Math.sin(t * 0.5 + b.bob + 0.3) * 6;
            dummy.position.set(cx, y, cz);
            dummy.lookAt(nx, ny, nz);
            dummy.rotateY(Math.PI);
            dummy.scale.setScalar(b.size * 1.8);
            dummy.updateMatrix();
            birds.setMatrixAt(i, dummy.matrix);
          }
          birds.instanceMatrix.needsUpdate = true;

          // 兽群
          for (let i = 0; i < herdN; i++) {
            const st = herdState[i];
            st.a += dt * st.speed;
            const cx = st.cx + Math.cos(st.a) * st.r;
            const cz = st.cz + Math.sin(st.a) * st.r;
            const gy = env.heightAt(cx, cz);
            const heading = st.a + Math.PI / 2;
            const sc = st.scale;
            hedgePlace(st, cx, cz, gy, heading, sc, t);
          }
          herdBodies.instanceMatrix.needsUpdate = true;
          herdLegs.instanceMatrix.needsUpdate = true;

          function hedgePlace(st, cx, cz, gy, heading, sc, t2) {
            // 身体
            dummy.position.set(cx, gy + 1.55 * sc + Math.sin(t2 * 1.6 + st.phase) * 0.12 * sc, cz);
            dummy.rotation.set(0, heading, 0);
            dummy.scale.set(3.1 * sc, 1.55 * sc, 1.6 * sc);
            dummy.updateMatrix();
            herdBodies.setMatrixAt(herdState.indexOf(st), dummy.matrix);
            // 四条腿
            const legAng = [0.55, -0.55, 2.2, -2.2];
            const legZ = [0.55, -0.55, 0.55, -0.55];
            for (let k = 0; k < 4; k++) {
              const swing = Math.sin(t2 * 2.4 + st.phase + k * 1.7) * 0.30;
              const lx = Math.cos(heading) * legAng[k] * sc - Math.sin(heading) * legZ[k] * sc;
              const lz = Math.sin(heading) * legAng[k] * sc + Math.cos(heading) * legZ[k] * sc;
              dummy2.position.set(cx + lx, gy + 1.25 * sc, cz + lz);
              dummy2.rotation.set(swing, heading, 0);
              dummy2.scale.set(sc, 1.25 * sc, sc);
              dummy2.updateMatrix();
              herdLegs.setMatrixAt(herdState.indexOf(st) * 4 + k, dummy2.matrix);
            }
          }
        },
      };
    },
  };
})();
