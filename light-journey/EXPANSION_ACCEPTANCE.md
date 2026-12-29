# 《光的旅程》第八阶段验收与修改清单

基线为第七阶段提交 `2cfc5d5`，开发分支为 `light-journey/twenty-stages`。四章二十关列表、地图布局、每关路线、难度、收集物和重试规则见 [新增关卡策划](EXPANSION_DESIGN.md)。光线端口、颜色规则、平台时序、场景反馈和终局见 [新机关设计](EXPANSION_MECHANISMS.md)。

## 可解性

自动验证枚举「角色所在节点 + 各机关档位」。从每一关实际起点出发，再从所有终点状态反向检查。十关合计覆盖 1,747 个可达状态，均有通关路径。时限平台的自动归航也被建模为一种转移。另通过真实 `GameState` 重放可选收集路线，确认最终到达、计步和领取事件。轨迹中 `@` 表示操作机关，其他字符是关卡数据节点。可执行路线见 `tests/expansion-routes.cjs`。

| 关卡 | 最短步数 | 三星上限 | 含棱晶路线步数 | 可达且能通关的状态 |
| --- | ---: | ---: | ---: | ---: |
| 11 镜面 | 3 | 4 | 5 | 7 |
| 12 折光 | 5 | 6 | 7 | 17 |
| 13 分岔 | 5 | 6 | 7 | 10 |
| 14 色谱 | 7 | 8 | 9 | 27 |
| 15 棱镜之心 | 10 | 11 | 12 | 97 |
| 16 浮岛 | 6 | 8 | 10 | 9 |
| 17 星门 | 6 | 8 | 8 | 15 |
| 18 双生 | 6 | 7 | 8 | 15 |
| 19 交错 | 11 | 13 | 15 | 90 |
| 20 归光 | 18 | 20 | 22 | 1,460 |

三星上限以主路线为基准。部分关的收集路线比三星上限多一步或数步，已收集棱晶可以跨尝试保留。第 17 关的浏览器验收会主动等待一次归航，再呼叫平台继续，比表中路线多一次手动操作。

## 实测记录

- 核心基线 `npm run test:core` 76 项通过。包含原版与模块版前十关快照和路线、新机关、扩展可解性、旧版本存档迁移、关卡解锁、成就、光尘和商品测试。
- 生产构建使用本地 Three.js 0.160.1，`npm run build` 完成 TypeScript 检查和 Vite 单文件打包。
- 新关界面验收从一个拥有原十关完成记录和薄雾织衣的确定性 v4 档案进入第 11 关。第 11–20 关的移动、操作、收集和结算由实际界面交互完成。原十关由单独的 Chromium 套件从新档逐个通关。

第一次界面实测在第 13 关发现斜坡点击区域盖住落脚岛。新增关卡的斜坡随后按两端高度搭建，行走点击由节点承担。并行执行时遇到了套件总时限，原十关重跑采用游戏自带的性能画质，离线、暂停和音效另开流程。第 20 关终局镜头的缩放与普通门不同，专项测试点击终点岛屿中心。单独的原版场景对照仍以既有配置运行。

Linux Electron 39.2.7 x64 打包成功，ASAR 内的游戏页面与网页产物逐字节相同。网页产物 SHA-256 为 `597de639c4b5f47f6dd252b479a5771bbdf43d3f2e70ee9f59158abcf861562c`。Windows EXE 实机运行尚未验收。

| 范围 | 实际结果 |
| --- | --- |
| 原版 1–10 关 | 最终构建的 Chromium 测试逐关通关，选关、重开、进度恢复及桥梁动画检查通过。原版关卡快照逐项一致。 |
| 原版画面对照 | 逐关比较原版 HTML 与最终构建的场景截图。第 1–9 关与独立复测的第 10 关均低于 1% 差异阈值，十关中最大差异为 0.124%。 |
| 原有运行功能 | 独立的 Chromium 回归验证了断网打开独立 HTML、暂停冻结步行与机关、总静音、音乐与音效音量控制。页面请求和控制台监测通过。 |
| 桌面和手机界面 | 3/3 通过。检查了标题、章节地图、设置、引导、暂停、重试和结算，包括 390 × 844 触摸视口。 |
| 玩家档案和商城 | Chromium 通过。实际记录 3 次通关、6 颗最佳星、5 项成就、1 次光尘兑换及 1 次 JSON 转档，并检查手机端进度与商城布局。 |
| 角色换装 | Chromium 通过。实际兑换与装备五种外观，在两个原关卡中验证效果、刷新恢复及存档导入导出。新增关卡专项验证薄雾织衣在第 11–20 关均正常显示。 |
| 新增 11–19 关 | 连续实测九关通关。九枚棱晶均实际收集，检查每条路线的步数、星级和关卡解锁。第 11 关重玩升星，继续重复通关后，首次奖励、星级流水和棱晶时间保持一致。第 17 关实际等空船归航并召回。 |
| 第 20 关 | 用此前完成记录的测试档独立实测完整的第 20 关，实际取得棱晶并通关，最终动画和 `20 / 20` 结算通过。复测检查最终成就、光尘去重、刷新后棱晶与流水恢复。 |
| Linux Electron | 最终打包版实际游玩并通关第 11、17、20 关，验证换装仍生效、镜面点灯、归航后重召、终局点亮、`20 / 20`、成就、余额流水和刷新恢复。第 17 和 20 关以有前序通关记录的测试档开始。 |

使用 `npm run test:core`、`npm run build` 和 `npm test` 运行关卡和全套回归。低资源环境可使用 `LIGHT_JOURNEY_BROWSER_RUNTIME=1 npm run test:browser` 独立复测离线、暂停和音效，用 `LIGHT_JOURNEY_EXPANSION_LEVEL=20 npm run test:expansion` 单独重放终局。`LIGHT_JOURNEY_VISUAL_LEVEL=10 npm run test:visual` 可单独核验第 10 关截图。打包版验收使用 `LIGHT_JOURNEY_ELECTRON_BINARY` 指向桌面应用，设置 `LIGHT_JOURNEY_ELECTRON_SMOKE=1` 可重复验证三个桌面检查点。原始运行日志位于 `dist/expansion/logs/`。

## 存档与经济

v5 在既有记录、购买流水和装备之外新增每关棱晶时间。v1–v4 可继续导入，v4 已买商品和已装备外观从原存档恢复。原版十关成就保留原有达成范围，新成就分别检查第三章、四种新机关、二十关通关、十枚棱晶。既有奖励键继续按关卡 ID、单颗星和成就 ID 去重。初通和新星合计最多增加 600 光尘，新成就增加 350 光尘。商品目录和既有价格仍由原商城管理。

## 修改文件清单

| 路径 | 内容 |
| --- | --- |
| `src/levels/expansion.ts`、`types.ts`、`index.ts`、`chapters.ts` | 新关与光路数据、稳定 ID、章节和原关卡分界。 |
| `src/mechanisms/optics.ts`、`rules.ts`、`expansion-visuals.ts`、`visuals.ts` | 定向光路、接收器和连接判定、平台插值与发光结构。 |
| `src/core/game-state.ts`、`session.ts`、`src/scenes/game-scene.ts`、`geometry.ts`、`src/main.ts` | 动画定时、角色随动、棱晶事件、章节背景、斜坡及终局。 |
| `src/progression/ratings.ts`、`records.ts`、`achievements.ts`、`src/economy/config.ts` | 新关评价、二十关统计与新成就奖励。 |
| `src/storage/profile.ts`、`src/storage/index.ts` | v5、棱晶证据与旧档兼容。 |
| `index.html`、`src/ui/expansion.css`、`expansion.ts`、`index.ts`、`journal.ts`、`content.ts` | 四章地图、机关控制和提示、档案收藏数与结算。 |
| `desktop/main.cjs` | 桌面诊断按二十关校验地图。 |
| `package.json`、`tests/expansion.test.cjs`、`expansion-routes.cjs`、`expansion-browser.test.cjs` | 验证新机关、无死局状态、公开路线和两端交互。 |
| `tests/browser.test.cjs`、`visual-parity.test.cjs`、`interface.test.cjs`、`core.test.cjs`、`customization-browser.test.cjs`、`customization.test.cjs`、`economy.test.cjs`、`progression-browser.test.cjs`、`progression.test.cjs`、`storage.test.cjs` | 更新覆盖范围断言，维持原十关和既有系统验证。 |
| `EXPANSION_DESIGN.md`、`EXPANSION_MECHANISMS.md`、`EXPANSION_ACCEPTANCE.md` | 关卡策划、新机关设计、实测和修改清单。 |
