# 《光的旅程》第七阶段角色形象验收

开发基线为 `7aa8fa8`。开发分支为 `light-journey/character-customization`。

## 角色与装备实现

原角色由斗篷、兜帽、晶体、四肢和脚下光圈组成。展示台调用关卡使用的 `buildPlayer()`，并沿用同一套行走与摆动逻辑。关卡切换复用角色几何体、材质与拖尾缓冲。原版 HTML、关卡坐标、寻路、机关、角色速度、镜头和音频模块保持在第六阶段的版本。

- 皮肤更换斗篷和兜帽材质。头饰和胸饰绑定在角色身体节点，随身体朝向与动画移动。光环相对角色位于脚边，持续缓慢旋转。
- 移动拖尾使用一份可复用的点缓冲，最多 56 粒，最长寿命 0.8 秒。设置中的「额外装饰特效」可关闭拖尾与环绕光环，基础角色与衣饰继续显示。
- 展示使用正交镜头、柔和主光和轮廓光。用户可以拖动或用旋转按钮查看，并主动演示步行。试穿时在展示台内渐变材质和显示新装饰，返回标题时释放展示台的渲染器、几何体、材质与事件监听。
- 商城目录和装备使用同一商品 ID。五个基础装备槽分别接受一件商品。保留的两个主题商品另使用主题槽，可组合佩戴。主题改变服色并添加领饰，单独装备的皮肤优先决定服色。
- v4 存档保存由购买流水推导的拥有 ID、各槽装备 ID、默认形象选择与特效设置。购买与装备分别记录。装备保存成功后才更新正式关卡，未购买的外观可以试穿。v3 升级保留验证过的购买流水，装备从初始形象开始。导入检查拥有 ID 与流水是否一致，也检查每个装备槽和拥有资格。

## 商品清单

商城仍沿用第六阶段的五个商品分类。展示台将「角色配饰」分出头部和身体两槽。既有 10 件商品保留名称、ID 和价格。本阶段补入 17 件，目录合计 27 件、3,510 光尘。可获得的光尘上限仍为 1,340，目录供玩家选择各自的搭配。

| 装备槽 | 商品及其统一 ID | 光尘 |
| --- | --- | --- |
| 皮肤 | 薄雾织衣 `mist-weaver` | 75 |
| 皮肤 | 守曦人 `dawn-keeper` | 220 |
| 皮肤 | 月光纱衣 `moonlight-silk` | 90 |
| 皮肤 | 星空斗篷 `starlit-cloak` | 125 |
| 皮肤 | 银河织锦 `galaxy-silk` | 170 |
| 皮肤 | 森林旅装 `forest-mantle` | 85 |
| 皮肤 | 琉璃旅装 `porcelain-light` | 195 |
| 头饰 | 弦月发饰 `moon-needle` | 140 |
| 头饰 | 星芒冠 `little-star` | 65 |
| 头饰 | 晨花发饰 `petal-pin` | 70 |
| 头饰 | 轻羽双翼 `wing-clips` | 100 |
| 身体装饰 | 芽光别针 `bud-brooch` | 55 |
| 身体装饰 | 光之纹章 `light-crest` | 75 |
| 身体装饰 | 星辰缀饰 `chest-constellation` | 90 |
| 拖尾 | 萤火流线 `firefly-stream` | 80 |
| 拖尾 | 紫潮彗尾 `violet-comet` | 190 |
| 拖尾 | 浅蓝流光 `azure-stream` | 85 |
| 拖尾 | 虹彩流线 `prism-stream` | 145 |
| 拖尾 | 星尘余迹 `stellar-dust` | 115 |
| 光环 | 青漪光环 `ripple-ring` | 95 |
| 光环 | 曦轮 `dawn-orbit` | 210 |
| 光环 | 光之圆环 `circle-of-light` | 110 |
| 光环 | 银月环 `silver-moonring` | 105 |
| 光环 | 星环 `starring` | 125 |
| 光环 | 花环 `blossom-ring` | 105 |
| 主题 | 冰川梦境 `glacier-dream` | 260 |
| 主题 | 琥珀星庭 `amber-sanctuary` | 330 |

## 实测记录

| 验收 | 实际方法和结果 |
| --- | --- |
| 核心与商品映射 | 60/60 通过。所有 27 件商品逐件应用在游戏共用的 Three.js 模型上，检查材质、锚点、粒子、还原与释放，同时检查旧档、非法装备和流水一致性。 |
| Chromium 换装 | 通过。测试旋转、未拥有试穿、五次实际光尘兑换、装备、在两关中移动、头饰胸饰和光环随动、拖尾停止后消散、关闭特效、刷新、卸下、重置与 JSON 往返。390 × 844 触控视口检查卡片宽度和横向溢出。 |
| Linux Electron 换装 | 最终打包版通过同一条换装测试，含五次实际兑换、正式关卡外观与存档往返。 |
| WebGL 绘制预算 | 在同一 Chromium、800 × 550 和性能画质下，对第六阶段与最终产物逐关采样静止帧。十关默认形象每帧绘制调用中位数相同。装满五个基本装备槽后静止帧均增加 10 次调用。移动粒子上限在自动化测试中验证为 56。绘制调用是本次性能比较的指标。 |
| 十关视觉差异 | 11/11 通过。以同一镜头逐关对比原版与最终产物，最大像素差异为 0.097%，低于 1% 验收阈值。 |
| 原有界面 | 3/3 通过。覆盖桌面和手机尺寸的标题、地图、设置、引导、暂停与结算。 |
| 第六阶段进度与商城 | Chromium 通过。实际记录 3 次通关、6 颗最佳星、5 项成就、1 次兑换及 1 次 JSON 转档。 |
| 原有十关和通用流程 | 最终独立运行 19/19 通过。逐关点击并完成十关，验证诗句、三类机关、角色移动、进度恢复、暂停、离线打开、音效和静音。未捕获控制台错误、外部请求或资源失败。 |

首轮十关回归完成了十关通关、离线与暂停检查，随后并行进程下的 420 秒总时限中断了音效子项。增加总时限后的并行复跑中，第十关已接受最终移动指令，角色在 15 秒观察窗结束时还在沿目标路径前进。复测改为单独运行 Chromium，整套时限为 600 秒，场景观测时限为 25 秒。通关、机关状态和音频等断言保持原样。

最终测试的原始日志位于 `dist/customization/logs/`。换装展示台和关卡截图位于 `dist/customization/`。

在 `light-journey` 下执行 `npm test` 可运行核心、生产构建、十关、视觉、界面、进度商城及换装测试。使用系统 Chromium 时可设定 `LIGHT_JOURNEY_CHROMIUM_PATH`。打包版复测使用 `LIGHT_JOURNEY_ELECTRON_BINARY` 指向应用可执行文件，再运行 `npm run test:customization`。换装测试从确定性的 v3 已通关档案起步，之后的商城兑换、按钮交互、关卡移动和 JSON 存档往返在实际客户端完成。

Linux Electron 39.2.7 x64 打包产物中的 `app/index.html` 与网页 `dist/web/index.html` 逐字节相同。SHA-256 为 `6b29d29a2a4d3d2b5e2d84130cade29db04bd83ba9e4d47fec382b25ca2e6917`。网页继续使用本地 Three.js 0.160.1。Windows EXE 和低配实体设备尚待实测。

## 修改文件

| 文件 | 内容 |
| --- | --- |
| `src/character-customization/loadout.ts`、`appearance.ts`、`trail.ts`、`preview.ts` | 装备权限与存档字段、外观绑定、粒子容量控制、展示台和资源释放。 |
| `src/shop/catalog.ts`、`src/shop/index.ts` | 统一商品数据，购买后从流水投影拥有 ID。 |
| `src/characters/player.ts`、`src/scenes/game-scene.ts`、`src/main.ts` | 角色节点复用，正式关卡应用外观，设置与运行接线。 |
| `src/storage/profile.ts`、`src/settings/index.ts` | v4、v1–v3 迁移、导入校验、特效选项。 |
| `index.html`、`src/ui/index.ts`、`src/ui/customization.ts`、`src/ui/customization.css` | 换装页面、试穿和装备状态、设置入口、桌面及移动布局。 |
| `package.json`、`tests/customization.test.cjs`、`tests/customization-browser.test.cjs` | 单元与浏览器、Electron 换装验收。 |
| `tests/economy.test.cjs`、`tests/storage.test.cjs`、`tests/progression-browser.test.cjs`、`tests/browser.test.cjs` | 校验第六阶段价格，更新迁移与版本断言，调整十关套件总时限。 |
| `CUSTOMIZATION_ACCEPTANCE.md` | 本报告。 |
