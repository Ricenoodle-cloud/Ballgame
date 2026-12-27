# 《光的旅程》模块化迁移与验收

## 迁移顺序

1. 以 `ebe5fc3` 和 `Light-Journey.html` 为回退基线。保留原版十关快照、实际点击路线和音频测量。新增生产入口，只在新入口加载模块。
2. 提取十关数据、机关连通规则、寻路、动作调度和通关状态。运行同一组 Node 规则测试对照原版与新核心，包括第 7–10 关组合边和机关时序。
3. 移动 Web Audio 合成器、角色、机关模型、粒子与场景构建。按原版的创建和帧更新顺序接线，保留数值、拾取顺序、音色和转场。构建可运行入口后，复跑 Chromium 的十关真实交互与视觉、音频检查。
4. 加入应用生命周期、开始/暂停/结算界面及版本化存档接口。保留直接游玩和十关任选；真实通关记录和上次打开的关卡分开。验证旧索引迁移、旧档容错、存储失败、暂停与恢复及设置默认值。
5. 用 Vite 构建含本地 Three.js 的单文件产物，网页和 Electron 使用同一字节产物。检查外部请求、离线导航、本地依赖、Electron 渲染与音频。专用 Windows CI 使用同一构建进行便携版打包与产物冒烟。
6. 重跑全部测试，记录已验证与待人工验收事项。确认原始 HTML 字节一致，变更只在独立开发分支。

如果原版路径、场景或音频回归失败，先定位并恢复原行为，再继续迁移对应模块。

## 目录与边界

| 路径 | 变更 |
| --- | --- |
| `Light-Journey.html` | 原版回退入口，字节保持一致。 |
| `index.html`、`src/main.ts` | 生产页面骨架、装配入口。主入口接收玩家动作，订阅核心事件并协调表现和存档。 |
| `src/core/`、`src/levels/` | 游戏状态、事件、暂停和过场；带稳定 ID 的原十关和类型定义。 |
| `src/mechanisms/`、`src/characters/` | 机关连通规则、桥/台/光板表现，寻路与小旅人网格、步进和动作。 |
| `src/scenes/`、`src/effects/` | 开始界面、相机、光照、场景对象、射线拾取、原散光粒子。 |
| `src/audio/`、`src/ui/` | 原 Web Audio 合成参数、基于事件的交互音效；原章节 HUD、暂停、设置和终章结算。 |
| `src/storage/`、`src/settings/`、`src/platform/` | 持久化接口、档案验证、画质/音量/振动设置，网页和 Electron 的启动及存储适配。 |
| `package*.json`、`tsconfig.json`、`vite.config.ts` | 锁定的本地工具和 Three.js 0.160.1、严格 TypeScript、可部署的单文件生产构建和 Three.js MIT 声明。 |
| `desktop/main.cjs`、`desktop/prepare-game.cjs`、`desktop/package*.json`、`desktop/.gitignore` | 桌面窗口和资源限制、生产构建字节复制、打包和音频诊断；忽略生成目录。 |
| `tests/core.test.cjs`、`tests/browser.test.cjs`、`tests/storage.test.cjs`、`tests/visual-parity.test.cjs` | 同一规则套件执行两套实现；生产浏览器回归、档案迁移和逐关渲染比较。 |
| `.github/workflows/light-journey-windows.yml` | 只调整《光的旅程》专用 CI，构建同版网页及便携 EXE，核对文件哈希。生成 CI 附件，保留历史公开 Release。 |

游戏状态通过关卡加载、机关落定、踩踏及完成事件通知应用。场景读取帧字段，拾取只返回节点或机关。关卡视图与核心共享稳定 ID 与关卡数据，网页和桌面没有分叉的游戏逻辑。开始界面可从暂停菜单进入，默认直接打开最后访问的关卡以保持原操作；十关仍可自由选择，通关依旧按原节奏自动切换。

存档 v1 含玩家名、最后打开的关卡、完成与解锁元数据、预留星级和最佳用时、设置、成就、余额及拥有/装备栏。旧索引只迁移为最后打开的关卡。损坏主档可回退到上一份有效档，再尝试旧索引；读写不可用时保留本次内存状态。未来版本档案保留在原存储键。星级、最佳用时、成就、货币与外观只有数据字段。浏览器和 Electron 各自使用本地存储，便携 HTML 的文件源存储由浏览器策略决定。

## 构建与操作

在 `light-journey/` 内，用支持原生 TypeScript 类型擦除的 Node.js（建议 22.18+）执行：

```sh
npm ci
npx playwright install chromium
npm test
npm run build
npm --prefix desktop ci
npm --prefix desktop start
```

Cloud 使用系统 Chromium 时，把 `LIGHT_JOURNEY_CHROMIUM_PATH` 设为其可执行文件（本次为 `/usr/bin/chromium`），可以复用系统浏览器。Vite 输出 `dist/web/index.html`，可直接部署，也可作为本地离线文件。Electron 开发启动加载该文件；发布时 `desktop/prepare-game.cjs` 将其逐字节复制到 `desktop/app/index.html`，收入 app.asar。构建需要先安装依赖，产物游玩不需要下载资源。目标 Windows 可执行 `npm --prefix desktop run build:win` 生成便携 EXE。

## 实测结果

| 检查 | 实际结果 |
| --- | --- |
| 核心与存档 | Node 测试 **41/41** 通过。原版和模块版各 18 项规则用例，另有 5 项迁移、备份、较新版本保护、数据修复和存储拒绝用例。 |
| Chromium 十关回归 | Chromium 154 无头测试 **19/19** 通过（含父测试）。用鼠标实际通关十关，验证三类机关、行走、自动切关、终章、选关和重开、刷新恢复、暂停、设置、音效及离线启动。无外部请求、资源失败或渲染器控制台错误。 |
| 原版画面对照 | **11/11** 通过（含父测试）。同一 Chromium、960×640 视口、相同随机种子，比较不含新增控件的场景裁剪。十关超过色差门限的像素占比为 **0.017%、0.001%、0.020%、0.034%、0.064%、0.044%、0.066%、0.089%、0.054%、0.078%**，均低于 1%。动态粒子、帧时序和物理设备画面另有人工验收。 |
| 网页生产构建 | TypeScript 严格检查及 Vite 构建通过。输出约 498.51 kB 的单文件，含 Three.js 0.160.1 和 MIT 许可声明。 |
| Electron 39.2.7 | Linux x64 下分别启动开发运行和 ASAR 打包版本。打包应用从 `app.asar/app/index.html` 加载十关，确认首关画布及选关；通过外部请求拦截检查和渲染器控制台检查。钢琴 RMS 约 0.03263、交互音效 RMS 约 0.02353、静音 RMS 为 0。 |
| 网页与包内资源对照 | 网站产物、桌面暂存文件及打包后 Electron 实读文件的 SHA-256 均为 `39a408693a236298f94e310e6433ae6eef440bd674b20d58e63a5938128d1ad4`。 |

本次 Linux 环境通过 Xvfb 启动 Electron。Cloud Linux 的嵌套 Chromium 沙箱启动受限，本次运行诊断时通过命令行使用 `--no-sandbox`，应用配置仍启用 `sandbox: true`、`contextIsolation: true` 并关闭 Node 集成。Linux Electron 的 DBus/软件 GPU 提示属于宿主进程日志，渲染器错误由诊断分别采集。

## 人工验收与暂停点

Windows x64 便携 EXE 的正式 CI、真实教学机的断网启动与全关游玩、物理扬声器听测以及触控视口验收留待下一次确认。浏览器的自动验收覆盖 Chromium；本次离线浏览器测试在禁网的上下文加载同一 HTML 内容，桌面另用真实 `file:` 装载。后续按本报告验收第三阶段，再决定新增系统的开发范围。
