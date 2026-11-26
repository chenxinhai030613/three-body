# 三体 · 三日凌空 — 协作规范 (KIT)

> 一句话目标：一个可以在浏览器里自由环视的「三体星系」三维演绎 —— 三颗恒星以三体运动的精确 8 字解共舞，三体行星、带环巨行星、冰卫星与熔岩卫星各自精细，轨道拖尾流动，画面达到电影级。
>
> 交付物是**单文件 HTML**（`trisolaris.html`），所有内容纯程序化生成，无外部贴图 / 模型 / 网络请求。

---

## 1. 文件所有权（严禁越界）

| 文件 | 负责人 |
|---|---|
| `src/core.js` `src/orbits.js` `src/ui.js` `src/main.js` `index.html` `build.mjs` `dev/dev.js` `dev/smoke.html` `README.md` | **Lead** |
| `src/suns.js`、`dev/suns.html`、`shots/suns_*.png` | **suns 作者** |
| `src/trisolaris.js`、`dev/trisolaris.html`、`shots/trisolaris_*.png` | **trisolaris 作者** |
| `src/giant.js`、`dev/giant.html`、`shots/giant_*.png` | **giant 作者** |
| `src/space.js`、`dev/space.html`、`shots/space_*.png` | **space 作者** |

只写自己名下的 `src/*.js`（外加自己的 dev 页/截图）。**不要修改 core.js / orbits.js / dev.js**。
需要新的共享能力 / 坐标常量 / uniform，用 `send_message` 告诉 Lead，不要自行改公共文件。
自己的模块内部可以随意加函数、着色器、几何，但**必须通过 `TS.module(...)` 注册**，并且不允许影响其它模块。

---

## 2. 运行 / 自检（必须做，至少 3 轮迭代）

所有命令在 `E:\dsh\three-body` 下执行。开发页只加载 `core + orbits + 你的模块`，相机、星空、后处理、三恒星光照都已就绪。

```powershell
cd E:\dsh\three-body

# 单帧截图（推荐：固定时间，便于比较）
node tools/shot.cjs --url="file:///E:/dsh/three-body/dev/trisolaris.html?focus=trisolaris&t=8&paused=1&q=medium" `
  --out=shots/trisolaris_1.png --wait=15000 --w=1280 --h=720 --eval="window.__INFO && window.__INFO()"

# 多帧
node tools/shot.cjs --url="file:///E:/dsh/three-body/dev/trisolaris.html?focus=trisolaris&t=8&paused=1&q=medium" `
  --out=shots/dummy.png --wait=14000 --w=1280 --h=720 `
  --seq="1000:shots/trisolaris_1.png,4000:shots/trisolaris_2.png,7000:shots/trisolaris_3.png"
```

* 截图里出现红色报错 / 控制台 EXCEPTION 必须修掉；`--eval` 输出的 `err` 应为空。
* 用 `read_image` 亲眼看截图，再改代码。**不要不看图就交付。**
* 常用相机参数：`?focus=trisolaris&dist=7.6&az=1.9&el=1.2`、`?view=overview`、`?view=suns`
* `?q=low|medium|high|ultra` 控制几何精度；`?ui=0` 隐藏左上角调试信息。
* 截图使用 SwiftShader 软渲染，一帧可能要几秒，`--wait` 给足 12–18 秒。

---

## 3. 模块契约

模块是**经典脚本**（不是 ES module）。文件末尾：

```js
TS.module('trisolaris', {
  build(ctx) {
    // ctx = { scene, root, q, orbit, lights, camera, renderer, occluders }
    // root 是一个已加入场景的 Group；把 mesh 加到 root（不要 scene.add）
    // occluders 是镜头耀光遮挡用的数组，可以往里 push { pos: Vector3, radius }（可选）

    // === 建几何 / 材质 / 灯光 ===
    const mesh = new THREE.Mesh(TS.geo.sphere(TS.q.sphere), TS.shader({/* … */}));
    ctx.root.add(mesh);

    return {
      // 每帧调用：t = 模拟秒（受速度/暂停控制），dt = 上一帧模拟步长（暂停为 0）
      update(t, dt) {
        mesh.rotation.y = t * 0.12;
        // 位置从轨道层读取，不要自己积分
        // mesh.position.copy(TS.orbit.pos.trisolaris);
      },
      // UI / 相机 / 标签使用；每个可聚焦天体注册一个
      targets: [{
        key: 'trisolaris',          // 全局唯一
        name: '三体行星',            // 中文名（HUD 大标题）
        en: 'TRISOLARIS',           // 拉丁名（小字）
        color: '#8fd6ff',           // HUD 强调色（CSS 颜色）
        radius: 1.5,                // 世界半径，用于对焦/标签偏移
        getPos: () => TS.orbit.pos.trisolaris,   // 返回 Vector3（必须是实时的引用）
        focus: { radius: 7.6, fov: 34, theta: 1.95, phi: 1.2 }, // 聚焦机位（可选）
        info: {
          title: '三体行星',
          subtitle: 'TRISOLARIS · 三体文明母星',
          desc: '……2-4 句中文介绍……',
          stats: [['半径', '1.0 R⊕'], ['公转', '混沌'], ['文明', '第 137 号']],
        },
      }],
    };
  },
});
```

**硬性要求**

1. `build` 不得抛异常；不得依赖别的模块已加载（顺序由 Lead 控制，但你的模块要能单独跑）。
2. 位置一律从 `TS.orbit.pos.*` 读取（`sunA/sunB/sunC/trisolaris/giant/ice/lava`），不要自己算轨道。
3. 三星光照用 `TS.glsl.lights` 提供的 `uSunPos`/`uSunColor`（`TS.shader` 会自动合并这些 uniform），不要自己写死光照方向。
4. 不要把 `scene.add` 用在主场景（除了 `ctx.root`）；不要改渲染器设置 / 后处理开关。
5. 不要创建 DOM 标签（UI 统一处理）；不要在 `update` 里每帧 new 大量对象（用预分配临时向量）。
6. 文件名/键名按上表；注册 key 唯一。

---

## 4. 共享 API 速查

```js
TS.T                 // THREE（r149）
TS.L                 // 全局尺度常量：figure8Scale、行星半径、巨行星环半径、卫星参数
TS.q                 // 质量档：{ level, pixelRatio, msaa, bloomLevels, sphere, sphere2, cloud, stars, rocks }
TS.sim               // { t, dt, speed, paused }
TS.u                 // 共享 uniform 对象（直接展开进 uniforms）：
                     //   uTime(uTime)、uRealTime、uCamPos、uPixelRatio、uSunPos[3]、uSunColor[3]
TS.shader(spec)      // 创建 ShaderMaterial，自动带共享 uniform
                     // spec: { vs, fs, uniforms, transparent, blending, depthWrite, side }
TS.geo.sphere(seg)   // 单位球 Geometry（缓存可选，注意复用）
TS.lights            // { pos:[V3,V3,V3], color:[Color], power:[…], radius:[…] }
TS.orbit.pos         // 实时位置（Vector3 引用）
TS.orbit.occluders   // 可 push { pos, radius }（参与镜头耀光的遮挡判断）
TS.glsl.common       // 常量 / hash / 旋转 / luma
TS.glsl.noise        // ts_snoise、ts_fbm3/4/5/6、ts_fbm(p,oct)、ts_ridged、ts_worley、ts_vnoise2、ts_fbm2d
TS.glsl.lights       // uSunPos/uSunColor 声明 + ts_diffuse3(n,p,albedo)、ts_specular3(n,p,v,spec,shin)
TS.glsl.billboardVS  // 相机朝向 billboard 顶点着色器（配合 PlaneGeometry(1,1) 与 mesh.scale 使用）
```

### 4.1 着色器模板

```js
const VS = /* glsl */`
  varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
  void main(){
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);      // 非均匀缩放请用 transpose(inverse())
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const FS = TS.glsl.common + TS.glsl.noise + TS.glsl.lights + /* glsl */`
  uniform vec3 uCamPos;
  varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
  void main(){
    vec3 n = normalize(vN);
    vec3 albedo = vec3(0.2);
    vec3 col = ts_diffuse3(n, vWorld, albedo);
    gl_FragColor = vec4(col, 1.0);   // 线性 HDR，不做 tonemap！
  }`;
const mat = TS.shader({ vs: VS, fs: FS, uniforms: { /* … */ } });
```

* 输出是**线性 HDR**：太阳 / 高光 / 熔岩可以写 `>1` 的值，后处理会 bloom + ACES。**不要在模块里做 tonemap / gamma / 手动 bloom。**
* GLSL 里用到的 uniform 要自己声明；`TS.shader` 只负责给值。
* 所有精灵/光晕用 `AdditiveBlending` + `transparent:true` + `depthWrite:false`；注意排序，避免把行星糊住。
* 需要用「几何法线」做凹凸时，可用 `dFdx/dFdy` 或便宜的噪声导数，不要生成巨大的法线贴图纹理（本工程无外部贴图）。

---

## 5. 性能预算

* 单模块三角形 ≤ 20 万；整个场景 ≤ 60 万。
* 单模块 draw call ≤ 45。能合并的几何合并；粒子用 Points / InstancedMesh。
* 片元着色器避免 27 次循环以上的 Worley + 多层 fbm 叠加；高成本细节尽量放到光照面/可见面。
* 后处理已占 ~10 个 draw call，1280×720 软渲染可到 10–25 fps 即可。
* 质量档：`TS.q.sphere`（主球分段）、`TS.q.sphere2`（次级球）、`TS.q.cloud`（云/大气壳）。不要用 512 分段。

---

## 6. 美术要求（每个模块的验收线）

### 6.1 suns.js — 三恒星
* 视觉半径 `TS.lights.radius = [2.0, 1.62, 1.22]`，位置 `TS.lights.pos[0..2]`，只渲染，不移动。
* 三颗星**光谱/色温必须可辨**：甲 = 金白（约 5800K）、乙 = 橙金（约 5000K）、丙 = 暗红（约 3200K，红矮星，带强烈耀斑）。
* 光球层：程序化米粒组织（domain warp + worley/fbm）、临边昏暗、太阳黑子（大尺度噪声阈值 + 半影）、明亮光斑/米粒网；整体缓慢流动（uTime）。
* 色球层：边缘细亮环 + 针状体闪烁；日冕：2–3 层 billboard 衰减（半径 3–5 倍），带角向流苏/冕流结构、缓慢脉动；丙星日冕更狂暴、有耀斑爆发（可周期闪光）。
* HDR 亮度：核心 4–10，日冕 1–4，靠后处理泛光；**不要全部过曝成白色**——甲/乙/丙在画面里要能看出颜色层次。
* 近景（`?focus=sunA&dist=9`）与远景（`?view=suns`）都要好看；日冕不能有明显方块/圆片边界。

### 6.2 trisolaris.js — 三体行星
* 半径 `TS.L.trisolaris.radius = 1.5`，位置 `TS.orbit.pos.trisolaris`；自转 + 23.5° 轴倾角。
* 地表：海陆分布（3D fbm + domain warp）、海岸浅海、深海、沙漠/草原/森林/苔原按纬度与噪声混合、山脊（ridged noise）与地形明暗、极冠（噪声边缘）、海洋高光（三颗恒星各自的镜面高光）。
* 夜面：城市灯光（暖橙/淡金，沿海岸/河谷聚集，微闪烁），夜面不是纯黑（极弱环境光）；晨昏线柔和，三颗恒星造成**多重明暗界线/彩色边缘**。
* 云层：独立球壳（1.005–1.012R），fbm/domain warp，透明、缓慢差速旋转、被三星照亮，不能把地表细节全糊住；可以有几处气旋。
* 大气：1.02–1.08R 辉光壳，蓝青色瑞利散射边缘，晨昏线附近偏橙；从行星侧逆光看要有细亮弧线；可加极地极光（夜间侧）。
* 近景（`?focus=trisolaris&dist=5.6`）要经得起看：噪声不能有明显重复/网格纹，晨昏线不能硬切。

### 6.3 giant.js — 巨行星 + 环 + 双月
* 巨行星：半径 `TS.L.giant.radius = 4.2`，位置 `TS.orbit.pos.giant`；自转 + 26° 轴倾角。
* 大气：纬向条带（domain-warped fbm），奶油/琥珀/赭红/橄榄/暗青灰；至少一个明显的大风暴椭圆 + 若干涡旋；夜面可有极弱闪电。
* 光环：`TS.L.giant.ringInner = 6.0`、`ringOuter = 11.6`，与赤道共面（随轴倾角倾斜）；程序化环带（径向条带 + 卡西尼缝等空隙 + 冰/岩色变化 + 前向散射），半透明，**行星在环上的影子**（三颗恒星 → 三重影子）与**环在行星上的影子**至少实现一个，最好都做。
* 冰卫星（`TS.orbit.pos.ice`，半径 1.15）：冰壳裂纹（线性断裂/ridge）、高反照率、蓝白；熔岩卫星（`TS.orbit.pos.lava`，半径 0.95）：暗玄武岩 + 发光熔岩裂隙（HDR 橙红）、火山热点、夜面自发光。
* 卫星位置由轨道层给，不要自己算；可加极淡的卫星轨道细环。
* 目标注册：`giant`、`ice`、`lava`（对焦半径 21 / 5.2 / 4.4 左右）。

### 6.4 space.js — 星空环境
* 球壳星场 15000–20000 颗（`TS.q.stars` 缩放）：大小/亮度/色温都有差异（蓝白→橙红），微闪烁；一条**银河带**（密集星 + 尘埃暗带）；深空底色不是纯黑（暗蓝/紫）。
* 星云：1–2 个超大 billboard 或内表面球壳，程序化 fbm 云气（深蓝、暗紫、青绿、锈色尘埃），亮度很低但可辨层次；无形边界、无色带。
* 小行星带：半径 30–37 的环带，`TS.q.rocks` 个低模碎石（InstancedMesh，20–60 面），随机大小/自转/轨道，被三星照亮（简单 lambert 即可）；远看不能像噪点。
* 可选加分：一颗周期彗星（彗发 + 尘埃尾），极淡的星尘。不能遮挡/污染 UI 与行星。
* 环境要适配远景与近景；相机在 ±100 内移动时视差自然。

---

## 7. 汇报格式（send_message 给 lead）

```
模块: trisolaris 已提交（vN）
文件: src/trisolaris.js（未改其他文件）
截图: shots/trisolaris_1.png / _2.png / _3.png
参数: tris=xxx calls=xx err=0（1280×720 q=medium）
实现: 地表 fbm4 + 3 层云 + 城市灯 + 三重晨昏线 + 极光
已知问题: ……
```

有 API 需求 / 被别的模块阻塞，**立刻**发消息给 lead，不要自己改公共文件。

---

## 8. 关键坐标与尺度（直接抄，不要改）

```js
TS.L.figure8Scale = 8.0            // 三恒星 8 字轨道尺度
TS.L.orbit.trisolaris = { a: 24.0, e: 0.16, inc: 10.5, period: 165 }
TS.L.orbit.giant = { a: 41.0, e: 0.055, inc: -14.0, period: 420 }
TS.L.trisolaris.radius = 1.5
TS.L.giant = { radius: 4.2, ringInner: 6.0, ringOuter: 11.6 }
TS.L.moons.ice = { radius: 1.15, dist: 13.4, period: 26, inc: 8 }
TS.L.moons.lava = { radius: 0.95, dist: 17.4, period: 40, inc: -12 }
TS.lights.radius = [2.0, 1.62, 1.22]
```

* 坐标：y 向上，行星几乎在 XZ 平面公转；8 字轨道在 XZ 平面内倾斜 20°。
* 时间：8 字轨道周期 `TS.orbit.figure8.period = 23` 秒（模拟时间）；行星 165 秒；巨行星 420 秒。
* 相机：`TS.views` 已定义 `overview / suns / trisolaris / giant / ice / lava`，dev 页支持 `?view=` 或 `?focus=key&dist=&az=&el=`。
