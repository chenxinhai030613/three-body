# 三体 · 三日凌空 / Three-Body: Three Suns in the Sky

> 中英双语说明 / Bilingual documentation: Chinese first, followed by English.

## 中文

一个纯程序化生成的「三体星系」实时三维演绎：三颗恒星沿三体问题的 8 字精确解共舞，三体行星、带环巨行星、冰卫星与熔岩卫星各自精细，轨道拖尾流动，HDR 泛光 + ACES 调色。**并且可以降落到三体行星地表**，以第一人称视角观察河谷、森林、湖泊、遗迹与三日凌空下的昼夜生态。

**打开方式**：直接双击 `trisolaris.html`（单文件，无网络请求、无外部贴图/字体/模型）。

---

### 画面里有什么

| 天体 | 表现 |
|---|---|
| 恒星 · 甲（G2V） | 程序化米粒组织、黑子（本影/半影）、临边昏暗、色球针状体、多层日冕冕流 |
| 恒星 · 乙（K1V） | 更暖的橙金色、更大的对流胞与成对黑子、橙色冕流 |
| 恒星 · 丙（M5.5Ve） | 暗红矮星、粗糙沸腾米粒、巨大黑子群、放射状日冕、周期 9.6s 耀斑 |
| 三体行星 | 海陆/海岸/沙漠/森林/苔原/山脊/极冠、三星海洋高光、夜面城市灯光、差速云壳、大气瑞利边缘、极地极光 |
| **三体行星 · 地表** | 6.2 km × 6.2 km 程序化河谷地形（高度 / 湿度 / 坡度 / 森林密度四通道生物群系贴图）、蜿蜒河流与湖泊、5.5 万丛风摆草丛、900 棵异星乔木（伞冠 + 塔冠 + 副冠）、灌木苔石、夜光孢子、三日鸟群、铁甲兽群、远古观星台遗迹 |
| 巨行星 | 涡旋条带大气、暗红大风暴、程序化环系（卡西尼缝/前向散射）、行星影投环、环影投行星 |
| 冰卫星 · 凝霜 | 冰壳裂纹、撞击坑、极区霜、青蓝高光 |
| 熔岩卫星 · 赤焰 | 玄武岩地壳、发光熔岩裂隙、火山热点、夜面自发光 |
| 深空 | 1.8 万颗带色温/闪烁的恒星、银河带、尘埃暗带、程序化星云穹顶、小行星带、彗星与彗尾 |

轨道：三颗恒星按 Chenciner–Montgomery 8 字轨道（周期 23 秒）运动；三体行星与巨行星按开普勒椭圆公转，带缓慢岁差；轨迹为实时的渐隐拖尾 + 极淡完整轨道。

### 星球生态模式（可放大观察）

**四个可降落生态圈**，每个都有独立的地形参数、地表调色板、天空调色板与生态物种：

| 天体 | 生态圈 | 关键细节 |
|---|---|---|
| 三体行星 | 河谷草原 · 温带生态 | 河谷/湖泊/雪线、5.2 万丛风摆草（夜间脱水伏倒）、900 棵伞冠乔木、灌木苔石、夜光孢子、三日鸟群、铁甲兽群、观星台遗迹 |
| 冰卫星·凝霜 | 冰壳荒原 · 低温生态 | 冰壳裂纹与霜层（河道冻成冰面）、冰晶塔林与冰刺、飘雪粒子、强极光、天上挂着带环的巨行星 |
| 熔岩卫星·赤焰 | 玄武岩原 · 熔岩生态 | 熔岩河（结壳流动 + 自发光）、地壳裂缝发光带、玄武岩柱、喷气孔、橙色余烬上升、火山灰天空 |
| 巨行星·云海 | 高空云顶 · 浮空生态 | 云顶海面、浮空岩岛、气囊生物漂流、高空云塔、碎云与鸟群、风暴带 |
| 恒星·甲 / 乙 / 丙 | 光球对流层 · 等离子生态 | 米粒对流自发光地表、黑子本影、日冕磁流管半环、针状体喷射；天空是真正的星空（另两颗恒星悬在天上） |

**文明只生长在适合生存的星球上**（与原著设定一致：三体行星有文明，冰卫星只有脱水前哨）：

| 星球 | 文明 | 地标 |
|---|---|---|
| 三体行星 | 三体文明 · 主城（约 1.2 亿人口，文明指数 T-8） | 中央尖塔与观测环、环形城墙、沿河街区（夜间万家窗灯）、**巨摆**纪念碑、**人列计算机**（3120 人方阵，按行波依次亮起传递计算）、引力波抛物面天线阵、脱水仓阵列、三体旗帜与图腾柱、沿河航灯 |
| 冰卫星 · 凝霜 | 冰壳前哨 · 观测站（约 3,400 人，T-2） | 长期脱水值守的潮汐观测前哨 |

文明状态随昼夜演化：白昼「恒纪元 · 浸泡」→ 黄昏「归仓」→ 长夜「脱水储藏」，文明指数随之下降；夜间城市窗灯逐一点亮，白天则隐入日光。

**进入方式（三种，均有丝滑过渡：推近 → 白光漫入 → 高空俯冲落地）**

1. **双击任意星球** —— 直接降落并放大查看它的生态（推荐）
2. 单击聚焦后，点击信息卡的「放大查看生态 ›」，或继续滚轮推近
3. URL：`trisolaris.html?surface=ice`（可选 `trisolaris / ice / lava / giant`）

**地表模块组成**

- 过渡：先推近目标天体 0.6s，白光径向漫入覆盖全屏后再构建生态场景（构建开销藏在过渡里），随后相机从 600–6000 m 高空带俯仰缓动俯冲落地；返回时反向淡出并拉回环轨视距
- **WASD 方向键（设计）**：W/A/S/D 或方向键按视线方向前后左右移动（带加速度与阻尼，起步/刹车柔和）；Shift 冲刺（215 m/s）、Ctrl 精走（16 m/s）、Q/E 升降、Space 抬升、拖拽转视角；相机始终贴地，低空行走有轻微头部起伏；左下角键位面板实时高亮按键并显示速度与移动模式
- 相机使用真实帧时间驱动，与模拟时间（暂停/TIME 滑块）解耦 —— 暂停状态下依然可以自由行走观察

- 独立 scene / camera，与轨道场景互不干扰；切换星球时自动销毁上一个生态场景
- **恒星驱动光照**：三颗恒星的真实方向按 200 秒昼夜周期换算到地表本地坐标系，恒星沉入地平线即不再照亮/产生耀光
- 天空：三段渐变（地平暖霞 → 紫罗兰中空 → 深靛天顶）、三星日冕与日盘、程序化云层（掠射角淡出）、远山剪影、夜间银河与极光；冰/熔岩卫星的天空中还会出现带环巨行星
- 生态细节：多尺度噪声地表（近景草皮颗粒 + 凹凸法线）、花草苔藓配色、湿地与雪线、森林地表加深、夜间生物荧光
- 相机：沿河谷低空自动巡游；拖拽环视 / 滚轮升降 2.5–420 m / Shift+滚轮变焦 / ESC 返回轨道
- HUD：恒星高度、可见恒星数、纪元、地表温度、风速、海拔、昼夜进度、生态带

### 交互

- **拖拽** 环视；**滚轮** 缩放；**右键拖拽** 平移
- **单击天体**：聚焦跟随；**双击星球**：进入该星球生态圈
- **空格**：暂停 / 继续；**O**：轨迹；**L**：标注；**C**：电影运镜；**G**：生态；**Esc**：生态 → 轨道 / 轨道 → 星系全景
- 底部 **TIME** 滑块：0.12× – 8× 时间流速
- 地表模式下：**拖拽** 环视、**滚轮** 升降、**Shift+滚轮** 变焦

### 技术

- 单文件、零外部资源；three.js r149（内联）
- 粒子/岩石/植被使用 Points & InstancedMesh；自研 HDR 后处理链（亮部提取 → 6 级泛光 → 色调映射 → 色散 / 暗角 / 颗粒 / 镜头耀光）
- 三颗恒星的动态位置通过共享 uniform 驱动所有行星、卫星、环、碎石的光照（多点光源 / 多重晨昏线 / 多重影子）
- 地表地形：JS 端 value-noise fbm/ridged 生成 512² 高度场并烘焙成 RGBA 生物群系 DataTexture（高度 / 湿度 / 坡度 / 森林），着色器双线性采样；植被实例化放置时共用同一套采样与高度累加
- 程序化噪声（simplex / Worley / ridged / fbm）全部在 GLSL 内实时生成
- 三体 8 字轨道由速度 Verlet 提前积分一张 3600 点查找表，运行时按相位采样
- 画质档：`?q=low|medium|high|ultra`（默认按 GPU 自动选择；`?dpr=` 可覆盖像素比）
- 截图/调试参数：`?view=overview|suns|trisolaris|giant|ice|lava|surface`、`?t=秒`、`?paused=1`、`?ui=0`、`?look=x,y,z&radius=&theta=&phi=&fov=`
- 地表调试参数：`?surface=1&z=&alt=&side=&yaw=&pitch=&fov=&sky=0..1`（`sky` 为昼夜相位，0.68 ≈ 长夜）、`?auto=0` 关闭自动巡游

### 文件

```text
index.html          开发版入口（外链 src/*.js）
trisolaris.html     最终单文件成品
src/core.js         基础层：数学 / GLSL 噪声库 / 共享光照 uniform / HDR 后处理 / 轨道相机
src/orbits.js       三体 8 字轨道 + 开普勒行星 + 拖尾 + 相机预设
src/suns.js         三颗恒星
src/trisolaris.js   三体行星
src/giant.js        巨行星 / 光环 / 冰卫星 / 熔岩卫星
src/space.js        星空 / 银河 / 星云 / 小行星带 / 彗星
src/surface_env.js  地表环境：地形 / 河流湖泊 / 天空 / 云 / 星空 / 远山 / 昼夜光照时钟
src/surface_life.js 地表生态：草丛 / 乔木 / 灌木 / 苔石 / 孢子 / 鸟群 / 兽群 / 遗迹
src/surface.js      地表相机与场景装配（进入 / 退出 / 交互）
src/ui.js           HUD / 索引 / 标签 / 信息卡 / 地表读数
src/main.js         总装 / 模式切换 / 拾取 / 主循环 / 启动
build.mjs           打包单文件
dev/                各模块独立预览页（含 dev/surface.html 地表预览）
tools/shot.cjs      无头 Chrome 截图工具
```

> 说明：三颗恒星与三体行星基于《三体》设定；巨行星与两颗卫星是为丰富星系画面所做的艺术延伸。8 字轨道为等质量三体问题的精确周期解，在本作中仅做视觉演绎。

---

## English

A fully procedural real-time 3D interpretation of a "three-body star system": three stars follow the exact figure-eight solution of the three-body problem, while the Trisolaran planet, a ringed gas giant, an icy moon, and a lava moon are each rendered in detail. Orbits leave fading trails, and the image is finished with HDR bloom and ACES color grading. **You can also land on the surface of the Trisolaran planet** and explore rivers, forests, lakes, ruins, and day–night ecology under three suns in the first person.

**Run it**: double-click `trisolaris.html` (single file; no network requests and no external textures, fonts, or models).

---

### What is on screen

| Object | Rendering |
|---|---|
| Star A (G2V) | procedural granulation, sunspots with umbra and penumbra, limb darkening, chromospheric spicules, layered coronal streams |
| Star B (K1V) | warmer orange-gold color, larger convection cells, paired sunspots, orange coronal streams |
| Star C (M5.5Ve) | dim red dwarf, rough boiling granulation, huge spot groups, radial corona, 9.6-second flare cycle |
| Trisolaran planet | oceans and continents, coasts, deserts, forests, tundra, ridges, polar caps, three-star ocean highlights, night-side city lights, differential cloud shell, atmospheric Rayleigh rim, polar aurora |
| **Trisolaran surface** | 6.2 km × 6.2 km procedural river-valley terrain with a four-channel biome texture (height / moisture / slope / forest density), winding rivers and lakes, 55,000 wind-swayed grass clumps, 900 alien trees (umbrella + tower + secondary crowns), shrubs and mossy rocks, glowing spores, three-sun bird flocks, armored beast herds, and an ancient observatory ruin |
| Gas giant | swirling banded atmosphere, dark red great storm, procedural ring system with Cassini division and forward scattering, planetary shadow on rings, ring shadow on planet |
| Ice moon · Frost | cracked ice shell, impact craters, polar frost, cyan-blue highlights |
| Lava moon · Blaze | basaltic crust, glowing lava fissures, volcanic hotspots, night-side self-illumination |
| Deep space | 18,000 color-temperature and twinkle stars, Milky Way band, dark dust lanes, procedural nebula dome, asteroid belt, comets with tails |

The three stars follow the Chenciner–Montgomery figure-eight orbit (23-second cycle). The Trisolaran planet and the gas giant orbit on Kepler ellipses with slow precession. Trails fade in real time and are accompanied by a very faint full-orbit line.

### Planetary ecology modes (zoom in to inspect)

**Four landable ecosystems**, each with its own terrain parameters, surface palette, sky palette, and species:

| Object | Ecosystem | Key details |
|---|---|---|
| Trisolaran planet | River-valley grassland · temperate ecology | valleys, lakes, snow line, 52,000 wind-swayed grass clumps (wilt at night), 900 umbrella-crown trees, shrubs and mossy rocks, glowing spores, three-sun birds, armored beasts, observatory ruins |
| Ice moon · Frost | Ice-shell wasteland · cryogenic ecology | cracked ice and frost (frozen riverbeds), ice-crystal towers and spikes, snow particles, strong aurora, ringed giant hanging in the sky |
| Lava moon · Blaze | Basalt plain · lava ecology | lava rivers with crust flow and self-illumination, glowing crust fissures, basalt columns, fumaroles, rising orange embers, ash sky |
| Gas giant · Cloud sea | High-altitude cloud tops · aerial ecology | cloud-top sea, floating rock islands, gas-bag organisms, high cloud towers, broken clouds and birds, storm bands |
| Stars A / B / C | Photospheric convection · plasma ecology | self-luminous granulation, sunspot umbra, coronal magnetic-loop arcs, spicule jets; the sky is real starlight with the other two suns hanging above |

**Civilization appears only on habitable worlds** (matching the source fiction: the Trisolaran planet has a civilization, while the ice moon has only a dehydrated outpost):

| World | Civilization | Landmarks |
|---|---|---|
| Trisolaran planet | Trisolaran civilization · capital city (about 120 million people, civilization index T-8) | central spire and observation ring, circular city wall, riverside blocks with lit windows at night, **giant pendulum** monument, **human computer array** (3,120 people in formation lighting up in travelling waves), gravitational-wave parabolic antenna array, dehydration warehouses, flags and totem poles, riverside navigation lights |
| Ice moon · Frost | Ice-shell outpost · observation station (about 3,400 people, T-2) | long-term dehydrated tidal-observation outpost |

Civilization state follows the day–night cycle: daytime "Stable Era · soaking" → dusk "harvesting" → long night "dehydration and storage", with the civilization index falling accordingly. City windows light up one by one at night and disappear into daylight.

**Three ways to enter the surface** (all with smooth transitions: push in → white light wash → high-altitude swoop and landing):

1. **Double-click any planet** — land directly and inspect its ecosystem (recommended)
2. Single-click to focus, then click "Explore ecosystem ›" on the info card, or keep scrolling in
3. URL: `trisolaris.html?surface=ice` (choices: `trisolaris / ice / lava / giant`)

**Surface module**

- Transition: push toward the target body for 0.6 s, build the ecosystem scene while a radial white-light wipe covers the screen, then swoop from 600–6,000 m with eased pitch; the reverse plays when leaving
- **WASD / arrow keys**: move forward, back, left, and right relative to view direction with acceleration and damping; Shift sprints (215 m/s), Ctrl walks precisely (16 m/s), Q/E adjust altitude, Space lifts, and dragging turns the view. The camera stays near the ground with subtle head bob at low altitude; the bottom-left key panel highlights active keys and shows speed and movement mode
- Camera motion uses real frame time, decoupled from simulation time (pause / TIME slider) — you can still walk around freely while paused

- Independent scene and camera, isolated from the orbital scene; the previous ecosystem is disposed when switching planets
- **Star-driven lighting**: the real directions of the three stars are mapped into the surface's local frame over a 200-second day–night cycle; a star below the horizon no longer lights the scene or produces glare
- Sky: three-stage gradient (warm horizon glow → violet mid-sky → deep indigo zenith), three stellar coronas and discs, procedural clouds that fade at grazing angles, distant mountain silhouettes, night Milky Way and aurora; ice and lava moons also show the ringed giant
- Ecology detail: multi-scale noise terrain (close-up grass grain plus bump normals), grass/flower/moss palettes, wetlands and snow lines, darker forest floors, nighttime bioluminescence
- Camera: automatic low-altitude river-valley tour; drag to look around, scroll for 2.5–420 m altitude, Shift + scroll to zoom, ESC to return to orbit
- HUD: star altitudes, visible star count, era, surface temperature, wind speed, altitude, day–night progress, and biome band

### Interaction

- **Drag** to look around; **scroll** to zoom; **right-drag** to pan
- **Single-click a body**: focus and follow; **double-click a planet**: enter its ecosystem
- **Space**: pause/resume; **O**: trails; **L**: labels; **C**: cinematic camera; **G**: ecology; **Esc**: ecosystem → orbit / orbit → galaxy overview
- Bottom **TIME** slider: 0.12× – 8× simulation speed
- Surface mode: **drag** to look around, **scroll** to change altitude, **Shift + scroll** to zoom

### Technical notes

- Single file, zero external resources; three.js r149 inlined
- Points and InstancedMesh for particles, rocks, and vegetation; custom HDR post chain (bright-pass → 6-level bloom → tone mapping → chromatic aberration / vignette / grain / lens flare)
- The three stars' dynamic positions drive all lighting through shared uniforms (multi-point lights, multiple terminators, multiple shadows)
- Surface terrain: JS-side value-noise fbm/ridged 512² height field baked into an RGBA biome DataTexture (height / moisture / slope / forest), bilinearly sampled in the shader; instanced vegetation shares the same sampling and height accumulation
- Procedural noise (simplex / Worley / ridged / fbm) generated in real time in GLSL
- Figure-eight orbit pre-integrated into a 3,600-point lookup table with velocity Verlet, sampled by phase at runtime
- Quality presets: `?q=low|medium|high|ultra` (auto-selected by GPU by default; `?dpr=` overrides pixel ratio)
- Screenshot/debug parameters: `?view=overview|suns|trisolaris|giant|ice|lava|surface`, `?t=seconds`, `?paused=1`, `?ui=0`, `?look=x,y,z&radius=&theta=&phi=&fov=`
- Surface debug parameters: `?surface=1&z=&alt=&side=&yaw=&pitch=&fov=&sky=0..1` (`sky` is the day–night phase; 0.68 ≈ deep night), `?auto=0` disables the automatic tour

### Files

```text
index.html          development entry (external src/*.js)
trisolaris.html     final single-file build
src/core.js         math / GLSL noise library / shared lighting uniforms / HDR post / orbit camera
src/orbits.js       figure-eight orbit + Kepler planets + trails + camera presets
src/suns.js         three stars
src/trisolaris.js   Trisolaran planet
src/giant.js        gas giant / rings / ice moon / lava moon
src/space.js        stars / Milky Way / nebula / asteroid belt / comets
src/surface_env.js  terrain / rivers and lakes / sky / clouds / starfield / mountains / day-night clock
src/surface_life.js grass / trees / shrubs / mossy rocks / spores / birds / beasts / ruins
src/surface.js      surface camera and scene assembly (enter / exit / interaction)
src/ui.js           HUD / index / labels / info cards / surface readouts
src/main.js         assembly / mode switching / picking / main loop / startup
build.mjs           single-file bundler
dev/                individual module previews (including dev/surface.html)
tools/shot.cjs      headless Chrome screenshot tool
```

> Note: the three stars and the Trisolaran planet are based on the setting of *The Three-Body Problem*; the gas giant and its two moons are artistic extensions added to enrich the system. The figure-eight orbit is an exact periodic solution of the equal-mass three-body problem and is used here purely for visual interpretation.
