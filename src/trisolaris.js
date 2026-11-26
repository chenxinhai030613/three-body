/* =========================================================================
   三体 · 三日凌空 — trisolaris.js
   三体行星：程序化海陆 / 山脊 / 极冠 / 三恒星多重晨昏线 / 海洋三星高光
            / 夜面城市灯群 / 差速云壳 / 大气辉光 / 极地极光
   位置只读 TS.orbit.pos.trisolaris；半径 1.5；自转 23.5° 轴倾角。
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, TS = window.TS, M = TS.math;
  const R = TS.L.trisolaris.radius;

  /* ------------------------------------------------------------ 顶点着色器 */
  const VS_SURF = /* glsl */`
    varying vec3 vWorld;
    varying vec3 vN;
    varying vec3 vObj;
    void main(){
      vObj = normalize(position);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;
  const VS_SHELL = /* glsl */`
    varying vec3 vWorld;
    varying vec3 vN;
    varying vec3 vObj;
    varying vec3 vViewDir;
    void main(){
      vObj = normalize(position);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      vViewDir = cameraPosition - vWorld;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  /* ------------------------------------------------------------ 地表 */
  const FS_SURF = TS.glsl.common + TS.glsl.noise + TS.glsl.lights + /* glsl */`
    uniform vec3 uCamPos;
    uniform float uTime;
    varying vec3 vWorld;
    varying vec3 vN;
    varying vec3 vObj;

    // 大陆高度场：两层域扭曲 + 细节
    float triHeight(vec3 p){
      vec3 warp = vec3(
        ts_snoise(p * 1.55 + 3.71),
        ts_snoise(p * 1.55 + 11.23),
        ts_snoise(p * 1.55 - 5.47)
      );
      vec3 q = p * 1.42 + warp * 0.42;
      float cont = ts_fbm4(q * 1.18);
      float detail = ts_fbm3(q * 4.3 + 7.1);
      return cont * 0.86 + detail * 0.20;
    }

    void main(){
      vec3 p = normalize(vObj);
      vec3 N0 = normalize(vN);
      vec3 V = normalize(uCamPos - vWorld);
      float lat = abs(p.y);
      float sea = 0.012;
      float h = triHeight(p);

      float land = smoothstep(sea - 0.010, sea + 0.022, h);
      float heightN = clamp((h - sea) / 0.40, 0.0, 1.0);
      float depth = clamp((sea - h) / 0.34, 0.0, 1.0);
      float iceMask = smoothstep(0.735, 0.905, lat + 0.07 * ts_snoise(p * 5.1 + 2.3));

      /* ---------- 海洋 ---------- */
      vec3 deep = vec3(0.0035, 0.016, 0.040);
      vec3 mid  = vec3(0.010, 0.060, 0.100);
      vec3 shelf= vec3(0.035, 0.150, 0.165);
      vec3 ocean = mix(mid, deep, smoothstep(0.05, 0.85, depth));
      ocean = mix(ocean, shelf, smoothstep(0.82, 1.0, 1.0 - depth) * 0.55);

      /* ---------- 陆地 ---------- */
      float moist = 0.5 + 0.5 * ts_fbm3(p * 3.1 + 13.7);
      float temp = clamp(1.05 - lat * 1.25, 0.0, 1.0);
      vec3 desert = vec3(0.38, 0.255, 0.125);
      vec3 steppe = vec3(0.255, 0.245, 0.125);
      vec3 forest = vec3(0.055, 0.145, 0.062);
      vec3 tundra = vec3(0.225, 0.255, 0.245);
      vec3 rock   = vec3(0.195, 0.175, 0.155);

      vec3 landCol = mix(desert, forest, smoothstep(0.30, 0.72, moist) * smoothstep(0.12, 0.55, temp));
      landCol = mix(landCol, steppe, smoothstep(0.45, 0.85, 1.0 - temp) * 0.55);
      landCol = mix(landCol, tundra, smoothstep(0.58, 0.84, lat));

      // 山脊与雪峰
      float ridge = ts_ridged(p * 6.2 + 1.7, 4);
      float mount = smoothstep(0.50, 0.88, ridge) * smoothstep(0.04, 0.32, heightN);
      landCol = mix(landCol, rock, mount * 0.85);
      landCol = mix(landCol, vec3(0.82, 0.86, 0.90), smoothstep(0.62, 0.92, heightN) * 0.55);
      // 海岸沙滩
      landCol = mix(vec3(0.50, 0.43, 0.28), landCol, smoothstep(0.0, 0.055, heightN));
      // 极冠
      landCol = mix(landCol, vec3(0.76, 0.82, 0.87), iceMask);
      ocean = mix(ocean, vec3(0.50, 0.63, 0.72), iceMask * 0.82);
      vec3 albedo = mix(ocean, landCol, land);

      /* ---------- 地形法线扰动 ---------- */
      vec3 t1 = normalize(cross(p, vec3(0.0, 1.0, 0.0)));
      vec3 t2 = normalize(cross(p, t1));
      float e0 = ts_fbm3(p * 17.0 + 4.3);
      float ex = ts_fbm3((p + t1 * 0.0045) * 17.0 + 4.3);
      float ey = ts_fbm3((p + t2 * 0.0045) * 17.0 + 4.3);
      vec3 N = normalize(N0 - (t1 * (ex - e0) + t2 * (ey - e0)) * 2.4 * land);

      /* ---------- 三星光照 ---------- */
      vec3 col = vec3(0.0);
      float maxNdl = 0.0;
      float dayEnergy = 0.0;
      for (int i = 0; i < 3; i++){
        vec3 L = ts_sunDir(i, vWorld);
        float dist = length(uSunPos[i] - vWorld);
        float att = ts_sunAtten(dist);
        float ndl = max(dot(N, L), 0.0);
        float ndl0 = max(dot(N0, L), 0.0);
        col += albedo * uSunColor[i] * (ndl * att * 0.52);
        dayEnergy += ndl0 * att;
        maxNdl = max(maxNdl, ndl0);
        // 海面高光（窄 + 宽两层）
        vec3 H = normalize(L + V);
        float nh = max(dot(N, H), 0.0);
        float spec = pow(nh, 170.0) * 1.25 + pow(nh, 28.0) * 0.10;
        col += uSunColor[i] * spec * att * (1.0 - land) * 1.15;
        // 晨昏线暖边（大气在低角度时的红化，提前给一点）
        float term = pow(1.0 - abs(dot(N0, L)), 6.0);
        col += uSunColor[i] * term * (0.008 + 0.018 * (1.0 - land));
      }

      /* ---------- 夜面城市灯光 ---------- */
      float night = 1.0 - smoothstep(0.0, 0.18, maxNdl);
      float region = smoothstep(0.32, 0.58, ts_fbm3(p * 3.4 + 7.3));
      float fine = ts_fbm5(p * 34.0 + 2.1);
      float spot = smoothstep(0.27, 0.51, fine);
      float city = region * spot;
      city *= smoothstep(0.0, 0.05, heightN + 0.05) * smoothstep(0.96, 0.50, lat);
      city *= (1.0 - iceMask);
      // 沿海岸更亮
      city *= 0.45 + 0.55 * smoothstep(0.18, 0.0, heightN);
      float flick = 0.82 + 0.18 * sin(uTime * 2.7 + p.x * 61.0 + p.z * 43.0);
      vec3 cityCol = mix(vec3(1.0, 0.54, 0.16), vec3(1.0, 0.80, 0.50), 0.30) * city * night * flick * 3.0;
      col += cityCol;

      /* ---------- 极地极光 ---------- */
      float aurBand = smoothstep(0.73, 0.845, lat) * (1.0 - smoothstep(0.90, 0.985, lat));
      float curtain = pow(0.5 + 0.5 * sin(p.x * 40.0 + p.z * 29.0 + uTime * 0.7 + sin(p.x * 13.0) * 2.0), 5.0);
      float aurora = aurBand * curtain * night;
      col += vec3(0.08, 0.75, 0.50) * aurora * 0.42;
      col += vec3(0.32, 0.18, 0.85) * aurora * aurora * 0.28;

      /* ---------- 微弱环境光（星光/城市散射） ---------- */
      col += albedo * vec3(0.012, 0.016, 0.026) * (0.25 + 0.75 * night);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------ 云层 */
  const FS_CLOUD = TS.glsl.common + TS.glsl.noise + TS.glsl.lights + /* glsl */`
    uniform vec3 uCamPos;
    uniform float uTime;
    varying vec3 vWorld;
    varying vec3 vN;
    varying vec3 vObj;

    void main(){
      vec3 p = normalize(vObj);
      vec3 N = normalize(vN);
      vec3 V = normalize(uCamPos - vWorld);

      // 域扭曲的云：纬向拉伸 + 缓慢流动
      vec3 q = p * 2.6;
      q.xz += vec2(
        ts_snoise(p * 1.7 + vec3(uTime * 0.008)),
        ts_snoise(p * 1.7 + vec3(3.1, uTime * 0.006, -1.7))
      ) * 0.55;
      float n = ts_fbm5(q * 1.35 + vec3(1.3, 0.0, 2.1));
      float n2 = ts_fbm4(q * 4.2 - 5.7);
      float cloud = smoothstep(0.06, 0.36, n) * (0.7 + 0.5 * (0.5 + 0.5 * n2));
      // 气旋结构
      float swirl = ts_ridged(p * 7.0 + vec3(uTime * 0.01), 3);
      cloud *= 0.78 + 0.30 * smoothstep(0.55, 0.95, swirl);
      float lat = abs(p.y);
      cloud *= 0.55 + 0.45 * smoothstep(0.0, 0.2, abs(sin(lat * 3.0)));
      cloud = clamp(cloud, 0.0, 1.0) * 0.55;

      vec3 col = vec3(0.0);
      for (int i = 0; i < 3; i++){
        vec3 L = ts_sunDir(i, vWorld);
        float ndl = max(dot(N, L), 0.0);
        float att = ts_sunAtten(length(uSunPos[i] - vWorld));
        col += vec3(0.80, 0.83, 0.87) * uSunColor[i] * (ndl * att * 0.62);
      }
      float day = clamp(dot(N, normalize(uSunPos[0] - vWorld)), 0.0, 1.0);
      // 云影/暗面
      col *= 0.42 + 0.62 * smoothstep(-0.25, 0.55, day);
      col += vec3(0.010, 0.015, 0.026);
      gl_FragColor = vec4(col, cloud);
    }
  `;

  /* ------------------------------------------------------------ 大气 */
  const FS_ATMO = TS.glsl.common + TS.glsl.noise + TS.glsl.lights + /* glsl */`
    uniform vec3 uCamPos;
    uniform float uTime;
    varying vec3 vWorld;
    varying vec3 vN;
    varying vec3 vObj;
    varying vec3 vViewDir;

    void main(){
      vec3 p = normalize(vObj);
      vec3 N = normalize(vN);
      vec3 V = normalize(uCamPos - vWorld);
      float rim = pow(1.0 - max(dot(N, V), 0.0), 3.4);

      vec3 glow = vec3(0.0);
      float energy = 0.0;
      float sunset = 0.0;
      for (int i = 0; i < 3; i++){
        vec3 L = ts_sunDir(i, vWorld);
        float att = ts_sunAtten(length(uSunPos[i] - vWorld));
        float ndl = max(dot(N, L), 0.0);
        energy += ndl * att;
        glow += uSunColor[i] * ndl * att * vec3(0.30, 0.55, 1.00);
        sunset += pow(1.0 - abs(dot(N, L)), 8.0) * att;
      }
      vec3 blue = vec3(0.040, 0.17, 0.50);
      vec3 col = blue * (0.045 + 0.85 * rim) * (0.06 + 0.20 * energy);
      col += vec3(1.0, 0.42, 0.12) * sunset * rim * 0.16;
      // 逆向观察时的一圈细亮弧（前向散射）
      float back = pow(clamp(dot(-V, N), 0.0, 1.0), 3.0);
      col += vec3(0.26, 0.44, 0.72) * back * rim * (0.08 + 0.22 * energy);
      // 极地极光（夜侧）
      float night = smoothstep(0.10, -0.10, dot(N, normalize(uSunPos[0] - vWorld)));
      float aurora = smoothstep(0.74, 0.86, abs(p.y)) * (1.0 - smoothstep(0.92, 0.99, abs(p.y)));
      float ribbon = pow(0.5 + 0.5 * sin(p.x * 48.0 + p.z * 31.0 + uTime * 0.6), 4.0);
      col += vec3(0.08, 0.75, 0.50) * aurora * ribbon * night * 0.16;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------ 模块注册 */
  TS.module('trisolaris', {
    build(ctx) {
      const body = new T.Group();
      body.name = 'trisolaris';
      ctx.root.add(body);

      const spin = new T.Group();
      spin.rotation.z = M.deg(23.5);      // 轴倾角
      body.add(spin);

      const segSurf = TS.q.sphere, segShell = TS.q.cloud;
      const surface = new T.Mesh(TS.geo.sphere(segSurf), TS.shader({ vs: VS_SURF, fs: FS_SURF }));
      surface.scale.setScalar(R);
      spin.add(surface);

      const cloudMat = TS.shader({
        vs: VS_SHELL, fs: FS_CLOUD,
        transparent: true, depthWrite: false,
        uniforms: {},
      });
      const clouds = new T.Mesh(TS.geo.sphere(Math.max(64, segShell)), cloudMat);
      clouds.scale.setScalar(R * 1.0115);
      spin.add(clouds);

      const atmoMat = TS.shader({
        vs: VS_SHELL, fs: FS_ATMO,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      });
      const atmo = new T.Mesh(TS.geo.sphere(Math.max(64, segShell)), atmoMat);
      atmo.scale.setScalar(R * 1.028);
      spin.add(atmo);

      const state = {
        surface, clouds, atmo, body, spin,
        lastCloudSpin: 0,
      };

      return {
        targets: [{
          key: 'trisolaris',
          name: '三体行星',
          en: 'TRISOLARIS',
          color: '#8fd6ff',
          radius: R,
          getPos: () => TS.orbit.pos.trisolaris,
          focus: { radius: 6.1, fov: 34, sunward: 0.55 },
          info: {
            tag: 'PLANET · 文明母星',
            title: '三体行星',
            subtitle: 'TRISOLARIS · 三体文明母星',
            desc: '三体世界唯一已知的行星。它没有稳定的太阳：三颗恒星以 8 字形彼此追逐，行星时而沐浴三倍日光，时而坠入漫长寒夜。为了在乱纪元的烈焰与极寒中延续，三体人学会了脱水与浸泡——文明在一次次毁灭后重建，已延续至第 137 号。',
            stats: [
              ['半径', '1.00 R⊕'],
              ['自转', '约 30 小时'],
              ['公转', '绕三星共同质心'],
              ['光照', '三星 · 多重晨昏线'],
              ['文明', '第 137 号 · 乱纪元'],
            ],
          },
        }],
        update(t, dt) {
          body.position.copy(TS.orbit.pos.trisolaris);
          spin.rotation.y = t * 0.052;
          // 云层相对地表差速旋转
          clouds.rotation.y = t * 0.0085;
          // 极轻微的大气呼吸
          const s = R * (1.028 + 0.0005 * Math.sin(t * 0.6));
          atmo.scale.setScalar(s);
          state.lastCloudSpin = t * 0.0085;
        },
      };
    },
  });
})();
