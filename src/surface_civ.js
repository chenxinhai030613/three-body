/* =========================================================================
   三体 · 三日凌空 — surface_civ.js
   三体文明地表：脱水城市 / 巨摆纪念碑 / 人列计算机 / 引力波天线阵 / 旗帜
   —— 只有「适合生存」的星球才会生长出文明（恒纪元温带、冰壳前哨）
   入口：TS.surfaceCiv.create({ scene, env, profile })
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, M = TS.math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  function lightChunk() {
    return /* glsl */`
      uniform vec3 uLdir[3];
      uniform vec3 uLcol[3];
      uniform float uDay, uNight, uSunset;
      uniform vec3 uFog;
      vec3 envLight(vec3 albedo, vec3 n){
        vec3 col = vec3(0.0);
        for (int i = 0; i < 3; i++){
          col += albedo * uLcol[i] * max(dot(n, uLdir[i]), 0.0);
        }
        vec3 amb = mix(vec3(0.010, 0.014, 0.026), vec3(0.090, 0.115, 0.155), clamp(uDay, 0.0, 1.0));
        col += albedo * amb * (0.45 + 0.55 * n.y) * 2.4;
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

  // 三体文明建筑配色：青铜/暗铁 + 暖金灯火 + 青蓝科技光
  const CONCRETE_A = [0.115, 0.108, 0.100];
  const CONCRETE_B = [0.205, 0.190, 0.170];
  const METAL_A = [0.085, 0.095, 0.110];
  const METAL_B = [0.230, 0.245, 0.265];
  const GOLD = [0.72, 0.53, 0.22];
  const TECH = [0.28, 0.72, 0.92];

  TS.surfaceCiv = {
    async create(opts) {
      const scene = opts.scene, env = opts.env, U = env.U;
      const P = env.profile;
      const CIV = P.civ;
      const root = new T.Group();
      root.name = 'surface-civ';
      scene.add(root);

      const rnd = M.rng(0x51b7a3 + (CIV.kind === 'outpost' ? 91 : 0));
      const dummy = new T.Object3D();
      const shared = Object.assign({}, U);
      const V3 = (a) => new T.Vector3(a[0], a[1], a[2]);

      /* ------------------------------------------------ 建筑主体材质 */
      const buildMat = TS.shader({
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
          uniform float uTime;
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          void main(){
            vec3 n = normalize(vN);
            vec3 base = mix(vec3(${CONCRETE_A.join(',')}), vec3(${CONCRETE_B.join(',')}),
                            smoothstep(0.2, 0.9, fract(vWorld.y * 0.08 + 0.3)));
            // 竖向结构线条
            base *= 0.88 + 0.22 * smoothstep(0.0, 1.0, abs(fract(vWorld.x * 0.055 + vWorld.z * 0.055) - 0.5) * 2.0);
            vec3 col = envLight(base, n);
            // 夜间窗灯：横竖网格，随机点亮/熄灭
            vec2 wg = vec2(vWorld.x * 0.16 + vWorld.z * 0.16, vWorld.y * 0.30);
            vec2 cell = floor(wg);
            vec2 f = fract(wg);
            float inWin = step(0.22, f.x) * step(f.x, 0.78) * step(0.30, f.y) * step(f.y, 0.86);
            float seed = hash13s(vec3(cell, 7.3));
            float blink = step(0.42, fract(seed * 13.7 + uTime * 0.05));
            float warm = step(0.25, seed);
            vec3 lamp = mix(vec3(0.30, 0.62, 0.95), vec3(1.00, 0.62, 0.26), warm);
            float lit = inWin * blink * uNight * (0.55 + 0.75 * hash13s(vec3(cell, 3.1)));
            col += lamp * lit * 1.65;
            // 白天也有微弱的窗框反光
            col += vec3(0.05, 0.055, 0.065) * inWin * uDay;
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });

      /* ------------------------------------------------ 金属 / 纪念碑材质 */
      const metalMat = TS.shader({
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
          uniform float uTime;
          varying vec3 vWorld; varying vec3 vN; varying vec3 vLocal;
          void main(){
            vec3 n = normalize(vN);
            vec3 v = normalize(cameraPosition - vWorld);
            vec3 base = mix(vec3(${METAL_A.join(',')}), vec3(${METAL_B.join(',')}),
                            smoothstep(-0.4, 0.8, dot(n, v)));
            vec3 col = envLight(base, n);
            // 蚀刻的环形符文（三体文明的观测刻度）
            float ring = smoothstep(0.46, 0.50, abs(fract(vLocal.y * 0.42) - 0.5) * 2.0);
            col += vec3(${GOLD.join(',')}) * ring * (0.10 + 0.55 * uNight);
            // 边缘科技光
            float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
            col += vec3(${TECH.join(',')}) * rim * (0.06 + 0.22 * uNight);
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });

      /* ------------------------------------------------ 自发光科技件 */
      const glowMat = (color) => TS.shader({
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        uniforms: Object.assign({}, shared, { uCol: { value: V3(color) } }),
        vs: /* glsl */`
          varying vec3 vWorld;
          void main(){
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: /* glsl */`
          uniform vec3 uCol;
          uniform float uDay, uNight, uTime;
          varying vec3 vWorld;
          void main(){
            float d = length(vWorld - cameraPosition);
            float a = 1.0 - smoothstep(1200.0, 3600.0, d);
            float pulse = 0.72 + 0.28 * sin(uTime * 1.6);
            gl_FragColor = vec4(uCol * (0.35 + 0.95 * uNight) * pulse, a * 0.85);
          }`,
      });

      /* ------------------------------------------------ 城市基址 */
      // 建在河岸缓坡上：沿河谷找一块平缓地
      function findFlat(z0, xOff) {
        let best = null;
        for (let dz = 0; dz < 900; dz += 40) {
          for (let sgn = -1; sgn <= 1; sgn += 2) {
            const z = z0 + dz * sgn;
            for (let k = 0; k < 6; k++) {
              const x = env.riverX(z) + xOff + k * 40 * (xOff >= 0 ? 1 : -1);
              const h = env.heightAt(x, z);
              const s = env.slopeAt(x, z);
              if (h < 6 || h > 200 || s > 0.16) continue;
              // 检查周围 120m 内平均坡度
              let acc = 0, n2 = 0;
              for (let a = 0; a < 6; a++) {
                const ang = (a / 6) * Math.PI * 2;
                acc += env.slopeAt(x + Math.cos(ang) * 120, z + Math.sin(ang) * 120);
                n2++;
              }
              const avg = acc / n2;
              if (!best || avg < best.score) best = { x, z, y: h, score: avg };
            }
          }
        }
        return best;
      }
      const city = findFlat(260, 300) || { x: 300, z: 260, y: env.heightAt(300, 260) };

      /* ------------------------------------------------ 一、城市街区 */
      const blockGeo = new T.BoxGeometry(1, 1, 1);
      blockGeo.translate(0, 0.5, 0);   // 底部对齐，便于按地形高度摆放
      // 顶部收窄，像三体建筑那样上小下大
      {
        const pa = blockGeo.attributes.position;
        for (let i = 0; i < pa.count; i++) {
          if (pa.getY(i) > 0.4) { pa.setX(i, pa.getX(i) * 0.82); pa.setZ(i, pa.getZ(i) * 0.82); }
        }
        blockGeo.computeVertexNormals();
      }
      const CITY_N = 26;   // 主城区街区数量（沿河谷两侧成片布置）
      const blocks = new T.InstancedMesh(blockGeo, buildMat, CITY_N);
      blocks.frustumCulled = false;
      let ci = 0, guard = 0;
      const citySpots = [];
      while (ci < CITY_N && guard < CITY_N * 30) {
        guard++;
        // 沿河谷两岸成条带状分布（更符合依水建城的直觉）
        const zz = city.z + (rnd() * 2 - 1) * 300;
        const side2 = rnd() < 0.5 ? -1 : 1;
        const off = 190 + Math.pow(rnd(), 0.8) * 170;
        const x = env.riverX(zz) + side2 * off;
        const z = zz;
        const h = env.heightAt(x, z);
        if (h < 4 || h > 240) continue;
        if (env.slopeAt(x, z) > 0.34) continue;
        const w = 16 + rnd() * 26;
        const d = 16 + rnd() * 26;
        const H = 16 + Math.pow(rnd(), 1.7) * 54;
        dummy.position.set(x, h + H * 0.5 - 2.0, z);
        dummy.rotation.set(0, Math.atan2(city.z - z, city.x - x) + 0.6 + rnd() * 0.5, 0);
        dummy.scale.set(w, H, d);
        dummy.updateMatrix();
        blocks.setMatrixAt(ci, dummy.matrix);
        citySpots.push({ x, z, h, H, w, d });
        ci++;
      }
      blocks.count = ci;
      blocks.instanceMatrix.needsUpdate = true;
      root.add(blocks);

      /* ------------------------------------------------ 二、中央塔与圆环城墙 */
      const CAT = { x: city.x, z: city.z, y: env.heightAt(city.x, city.z) };
      const spire = new T.Mesh(new T.CylinderGeometry(6, 15, 190, 6, 1), metalMat);
      spire.position.set(CAT.x, CAT.y + 95, CAT.z);
      root.add(spire);
      // 塔顶观测环
      const crown = new T.Mesh(new T.TorusGeometry(19, 2.2, 6, 20), metalMat);
      crown.position.set(CAT.x, CAT.y + 118, CAT.z);
      crown.rotation.x = Math.PI / 2;
      root.add(crown);
      // 塔顶信标
      const beacon = new T.Mesh(new T.SphereGeometry(3.4, 10, 8), glowMat([1.6, 0.72, 0.26]));
      beacon.position.set(CAT.x, CAT.y + 136, CAT.z);
      root.add(beacon);
      const beaconLight = new T.Mesh(new T.SphereGeometry(9.0, 10, 8), glowMat([0.9, 0.42, 0.14]));
      beaconLight.position.copy(beacon.position);
      beaconLight.material.uniforms.uCol.value.multiplyScalar(0.35);
      root.add(beaconLight);


      // 中央广场：同心环台地
      const plazaGeo = new T.CylinderGeometry(150, 156, 4.0, 40, 1);
      const plaza = new T.Mesh(plazaGeo, metalMat);
      plaza.position.set(CAT.x, CAT.y + 1.0, CAT.z);
      root.add(plaza);
      const plaza2 = new T.Mesh(new T.CylinderGeometry(64, 68, 2.2, 32, 1), metalMat);
      plaza2.position.set(CAT.x, CAT.y + 3.0, CAT.z);
      root.add(plaza2);
      // 广场外圈的立柱图腾
      const totemGeo = new T.CylinderGeometry(1.6, 2.6, 26, 5);
      const totemMat = metalMat;
      const totems = new T.InstancedMesh(totemGeo, totemMat, 18);
      totems.frustumCulled = false;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const r = 118;
        const x = CAT.x + Math.cos(a) * r, z = CAT.z + Math.sin(a) * r;
        dummy.position.set(x, env.heightAt(x, z) + 13, z);
        dummy.rotation.set(0, a, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        totems.setMatrixAt(i, dummy.matrix);
      }
      totems.instanceMatrix.needsUpdate = true;
      root.add(totems);

      // 环形城墙（低矮分段）
      const wallN = 30;
      const wallGeo = new T.BoxGeometry(1, 1, 1);
      const walls = new T.InstancedMesh(wallGeo, buildMat, wallN);
      walls.frustumCulled = false;
      for (let i = 0; i < wallN; i++) {
        const a0 = (i / wallN) * Math.PI * 2;
        const a1 = ((i + 1) / wallN) * Math.PI * 2;
        const am = (a0 + a1) / 2;
        const R = 300;
        const x0 = CAT.x + Math.cos(a0) * R, z0 = CAT.z + Math.sin(a0) * R * 0.82;
        const x1 = CAT.x + Math.cos(a1) * R, z1 = CAT.z + Math.sin(a1) * R * 0.82;
        const seg = Math.hypot(x1 - x0, z1 - z0);
        const h0 = env.heightAt(x0, z0), h1 = env.heightAt(x1, z1);
        dummy.position.set((x0 + x1) / 2, Math.max(h0, h1) + 8, (z0 + z1) / 2);
        dummy.rotation.set(0, -Math.atan2(z1 - z0, x1 - x0), 0);
        dummy.scale.set(seg * 1.06, 22, 9);
        dummy.updateMatrix();
        walls.setMatrixAt(i, dummy.matrix);
      }
      walls.instanceMatrix.needsUpdate = true;
      root.add(walls);

      /* ------------------------------------------------ 三、巨摆（三体文明纪念碑） */
      const pendGroup = new T.Group();
      const pendX = CAT.x + 520, pendZ = CAT.z - 180;
      const pendY = env.heightAt(pendX, pendZ);
      pendGroup.position.set(pendX, pendY, pendZ);
      root.add(pendGroup);
      // 两根立柱 + 横梁
      for (let s = -1; s <= 1; s += 2) {
        const leg = new T.Mesh(new T.CylinderGeometry(3.6, 6.4, 150, 5), metalMat);
        leg.position.set(s * 34, 75, 0);
        leg.rotation.z = -s * 0.12;
        pendGroup.add(leg);
      }
      const beam = new T.Mesh(new T.BoxGeometry(92, 7, 9), metalMat);
      beam.position.set(0, 152, 0);
      pendGroup.add(beam);
      // 摆杆 + 摆球（摆动动画）
      const swing = new T.Group();
      swing.position.set(0, 152, 0);
      pendGroup.add(swing);
      const rod = new T.Mesh(new T.CylinderGeometry(1.1, 1.6, 118, 5), metalMat);
      rod.position.set(0, -59, 0);
      swing.add(rod);
      const bob = new T.Mesh(new T.SphereGeometry(11, 14, 11), metalMat);
      bob.position.set(0, -122, 0);
      swing.add(bob);
      const bobGlow = new T.Mesh(new T.SphereGeometry(15, 12, 10), glowMat([0.55, 0.42, 0.16]));
      bobGlow.position.set(0, -122, 0);
      swing.add(bobGlow);

      /* ------------------------------------------------ 四、人列计算机（平原方阵） */
      const hcX = CAT.x - 620, hcZ = CAT.z + 120;
      const hcY = env.heightAt(hcX, hcZ);
      const hcGroup = new T.Group();
      hcGroup.position.set(hcX, hcY, hcZ);
      root.add(hcGroup);
      const soldierGeo = new T.BoxGeometry(2.6, 5.0, 2.6);
      const HCX = 26, HCZ = 18;
      const hcMat = TS.shader({
        uniforms: Object.assign({}, shared),
        vs: /* glsl */`
          attribute float aIdx;
          varying float vIdx; varying vec3 vWorld; varying vec3 vN;
          void main(){
            vIdx = aIdx;
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          uniform float uTime;
          varying float vIdx; varying vec3 vWorld; varying vec3 vN;
          void main(){
            vec3 n = normalize(vN);
            vec3 base = mix(vec3(${CONCRETE_A.join(',')}), vec3(${METAL_B.join(',')}), step(3.0, mod(vIdx, 7.0)));
            vec3 col = envLight(base, n);
            // 人列计算机：按行波依次亮起（传递一个"计算波"）
            float wave = sin(vIdx * 0.42 - uTime * 2.3);
            float on = smoothstep(0.55, 0.95, wave);
            col += vec3(${TECH.join(',')}) * on * (0.55 + 0.85 * uNight);
            col += vec3(1.0, 0.58, 0.22) * smoothstep(0.94, 1.0, wave) * 0.9;
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const hcN = HCX * HCZ;
      const soldiers = new T.InstancedMesh(soldierGeo, hcMat, hcN);
      soldiers.frustumCulled = false;
      const idxArr = new Float32Array(hcN);
      for (let j = 0; j < HCZ; j++) {
        for (let i = 0; i < HCX; i++) {
          const k = j * HCX + i;
          const x = (i - HCX / 2) * 5.2;
          const z = (j - HCZ / 2) * 5.6;
          const gy = env.heightAt(hcX + x, hcZ + z);
          dummy.position.set(x, gy - hcY + 2.0, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          soldiers.setMatrixAt(k, dummy.matrix);
          idxArr[k] = k;
        }
      }
      soldierGeo.setAttribute('aIdx', new T.InstancedBufferAttribute(idxArr, 1));
      soldiers.instanceMatrix.needsUpdate = true;
      hcGroup.add(soldiers);
      // 计算台（中央控制塔）
      const hcTower = new T.Mesh(new T.CylinderGeometry(7, 12, 46, 6), metalMat);
      hcTower.position.set(0, 23, 0);
      hcGroup.add(hcTower);
      const hcTop = new T.Mesh(new T.SphereGeometry(4.2, 10, 8), glowMat(TECH));
      hcTop.position.set(0, 50, 0);
      hcGroup.add(hcTop);

      /* ------------------------------------------------ 五、引力波天线阵 */
      const dishX = CAT.x + 130, dishZ = CAT.z + 600;
      const dishY = env.heightAt(dishX, dishZ);
      const dishGroup = new T.Group();
      dishGroup.position.set(dishX, dishY, dishZ);
      root.add(dishGroup);
      // 抛物面（用球面片段）
      const dishGeo = new T.SphereGeometry(38, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.34);
      const dish = new T.Mesh(dishGeo, metalMat);
      dish.rotation.x = -Math.PI * 0.62;
      dish.position.set(0, 44, 0);
      dishGroup.add(dish);
      const tripod = new T.Mesh(new T.CylinderGeometry(3.4, 7, 44, 5), metalMat);
      tripod.position.set(0, 22, 0);
      dishGroup.add(tripod);
      const feed = new T.Mesh(new T.SphereGeometry(3.0, 9, 7), glowMat(TECH));
      feed.position.set(0, 62, 12);
      dishGroup.add(feed);
      // 天线基座环
      const dishRing = new T.Mesh(new T.TorusGeometry(52, 2.2, 6, 22), metalMat);
      dishRing.position.set(0, 3, 0);
      dishRing.rotation.x = Math.PI / 2;
      dishGroup.add(dishRing);

      /* ------------------------------------------------ 六、脱水仓阵列 */
      const vaultGeo = new T.BoxGeometry(1, 1, 1);
      const VAULT_N = 90;
      const vaults = new T.InstancedMesh(vaultGeo, buildMat, VAULT_N);
      vaults.frustumCulled = false;
      const vX = CAT.x - 60, vZ = CAT.z - 470;
      const vY = env.heightAt(vX, vZ);
      let vi = 0;
      for (let r = 0; r < 9 && vi < VAULT_N; r++) {
        for (let c = 0; c < 10 && vi < VAULT_N; c++) {
          const x = vX + (c - 4.5) * 17;
          const z = vZ + (r - 4) * 12;
          const gy = env.heightAt(x, z);
          dummy.position.set(x, gy + 2.2, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(7.0, 4.4, 9.4);
          dummy.updateMatrix();
          vaults.setMatrixAt(vi, dummy.matrix);
          vi++;
        }
      }
      vaults.count = vi;
      vaults.instanceMatrix.needsUpdate = true;
      root.add(vaults);

      /* ------------------------------------------------ 七、旗帜（随风摆动） */
      const bannerGeo = new T.PlaneGeometry(7, 14, 6, 4);
      bannerGeo.translate(0, -7, 0);
      const bannerMat = TS.shader({
        side: T.DoubleSide,
        uniforms: Object.assign({}, shared),
        vs: /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
          uniform float uTime;
          void main(){
            vUv = uv;
            vec3 p = position;
            float w = (1.0 - uv.y);
            p.z += sin(uTime * 2.4 + uv.y * 5.0 + position.x) * 1.5 * w;
            p.x += sin(uTime * 1.9 + uv.y * 3.0) * 0.5 * w;
            vec4 wp = instanceMatrix * vec4(p, 1.0);
            vWorld = wp.xyz;
            vN = normalize(mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0));
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fs: lightChunk() + /* glsl */`
          varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
          void main(){
            vec3 col = envLight(vec3(0.62, 0.16, 0.12), normalize(vN));
            // 三道金色横纹（三体文明徽记）
            float band = smoothstep(0.02, 0.0, abs(fract(vUv.y * 3.0) - 0.5) - 0.34);
            col += vec3(${GOLD.join(',')}) * band * 0.55;
            col = applyFog(col, vWorld);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const BANNER_N = 14;
      const banners = new T.InstancedMesh(bannerGeo, bannerMat, BANNER_N);
      banners.frustumCulled = false;
      const bannerPosts = new T.InstancedMesh(new T.CylinderGeometry(0.5, 0.7, 30, 4), metalMat, BANNER_N);
      bannerPosts.frustumCulled = false;
      for (let i = 0; i < BANNER_N; i++) {
        const a = (i / BANNER_N) * Math.PI * 2 + 0.3;
        const R = 425;
        const x = CAT.x + Math.cos(a) * R;
        const z = CAT.z + Math.sin(a) * R * 0.82;
        const gy = env.heightAt(x, z);
        dummy.position.set(x, gy + 30, z);
        dummy.rotation.set(0, -a + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bannerPosts.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, gy + 30, z);
        dummy.rotation.set(0, -a + Math.PI / 2, 0);
        dummy.updateMatrix();
        banners.setMatrixAt(i, dummy.matrix);
      }
      bannerPosts.instanceMatrix.needsUpdate = true;
      banners.instanceMatrix.needsUpdate = true;
      root.add(bannerPosts); root.add(banners);

      /* ------------------------------------------------ 八、夜间航灯（沿河谷的灯带） */
      const lampN = 120;
      const lampGeo = new T.SphereGeometry(2.4, 7, 6);
      const lampMat = glowMat([1.5, 0.75, 0.28]);
      const lamps = new T.InstancedMesh(lampGeo, lampMat, lampN);
      lamps.frustumCulled = false;
      for (let i = 0; i < lampN; i++) {
        const t = i / lampN;
        const z = city.z + 900 - t * 1800;
        const x = env.riverX(z) + (i % 2 ? 40 : -40);
        const gy = env.heightAt(x, z);
        dummy.position.set(x, gy + 8, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lamps.setMatrixAt(i, dummy.matrix);
      }
      lamps.instanceMatrix.needsUpdate = true;
      root.add(lamps);

      /* ------------------------------------------------ 文明读数 */
      const civStats = {
        kind: CIV.kind,
        label: CIV.label,
        pop: CIV.pop,
        index: CIV.index,
        state: '恒纪元 · 浸泡',
        note: CIV.note,
      };

      const surfaceCiv = {
        group: root,
        center: CAT,
        stats: civStats,
        update(t, dt) {
          // 巨摆：30 秒一个来回
          swing.rotation.z = Math.sin(t * 0.21) * 0.42;
          swing.rotation.x = Math.sin(t * 0.14 + 1.1) * 0.16;
          // 天线：缓慢扫描
          dishGroup.rotation.y = Math.sin(t * 0.055) * 0.85 + 0.4;
          dish.rotation.x = -Math.PI * 0.62 + Math.sin(t * 0.09) * 0.10;
          // 塔顶信标呼吸
          const pulse = 0.7 + 0.3 * Math.sin(t * 2.1);
          beacon.scale.setScalar(pulse);
          beaconLight.scale.setScalar(0.8 + 0.35 * Math.sin(t * 2.1 + 0.7));
          // 文明状态随昼夜：夜晚脱水休眠，白天浸泡活动
          const night = U.uNight.value || 0;
          civStats.state = night > 0.55 ? '长夜 · 脱水储藏' : night > 0.2 ? '黄昏 · 归仓' : '恒纪元 · 浸泡';
          civStats.index = CIV.index * (1 - night * 0.45);
        },
      };
      TS.surfaceCivStats = civStats;
      return surfaceCiv;
    },
  };
})();
