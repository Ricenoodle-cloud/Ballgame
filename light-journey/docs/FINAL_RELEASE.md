# 《光的旅程》2.0 最终交付

最终分支 `light-journey/final-release` 从第八阶段 `62007cc` 创建。前十关的关卡数据、原版独立 HTML 和已有音轨保留。第九阶段应用奶油白、浅蓝、淡紫和柔金色，统一标题、地图、HUD、结算、档案、商城及换装界面。新增键盘选点，升级第 20 关的星座点亮演出。

## 交付物

| 内容 | 位置 |
| --- | --- |
| 公开网页版 | [打开《光的旅程》](https://light-journey-ricenoodle.paperybottle1.chatgpt.site/) |
| 独立分支 | [GitHub light-journey/final-release](https://github.com/Ricenoodle-cloud/Ballgame/tree/light-journey/final-release) |
| 完整源代码 | `release/Light-Journey-Source.zip` |
| 离线 ZIP | `release/Light-Journey-Offline.zip`，内附启动脚本与说明 |
| Windows 便携 EXE | [直接下载 EXE](https://github.com/Ricenoodle-cloud/Ballgame/releases/download/light-journey-v2.0.0/Light-Journey-Windows.exe) · [备用 ZIP](https://github.com/Ricenoodle-cloud/Ballgame/releases/download/light-journey-v2.0.0/Light-Journey-Windows.zip) · [校验值](https://github.com/Ricenoodle-cloud/Ballgame/releases/download/light-journey-v2.0.0/SHA256.txt) |
| 展示截图 | `release/screenshots/` |
| 操作与设计资料 | [操作说明](PLAY.md) · [游戏设计](GAME_DESIGN.md) · [技术架构](ARCHITECTURE.md) · [二十关](LEVELS.md) · [新机关](../EXPANSION_MECHANISMS.md) · [美术资源](ART_ASSETS.md) |

## 实测结果

| 检查 | 结果 |
| --- | --- |
| 生产构建和依赖 | Vite 构建与 TypeScript 检查通过。单文件为 651,060 字节，Three.js 0.160.1。将 Windows 应用内的 HTML、离线 ZIP 解压的 HTML 与公开站点的响应逐字节比较，SHA-256 均为 `1aae74bcf22a601db51648ab378343acbfb218ab7af27144d46038ca86fb2755`。 |
| 核心自动化 | 76 项通过，包括 20 关数据与解谜规则、后十关可解性搜索、四种新机关及限时渡台、存档迁移、星级、成就、光尘去重和购买事务。 |
| 原版十关 | Chromium 19 项通过。逐关实际操作并通关，验证诗句、原有机关、暂停冻结、选关、重开、切关、刷新、音乐、交互音效和静音。零外部资源请求和控制台错误。 |
| 新增十关 | Chromium 实际通关第 11–19 关并收齐这九关的棱晶。第 20 关的规则与关卡求解通过，连续浏览器套件在末关完成前达到 900 秒总时限，第 20 关在本阶段的完整操作和最终演出仍待复验。 |
| 商城与换装 | Chromium 通过五类商品的实际购买、预览、装备、拖尾消散、两关外观一致、刷新和档案 JSON 往返。 |
| 公网页面与触屏 | 开放 HTTPS 访问。Chromium 检查首页、四章地图与刷新，返回 200 且无外部资源请求或控制台错误。390×844 触屏模拟在「性能优先」画质下实际通关并显示结算。 |
| 离线 ZIP | Chromium 从 ZIP 解压后的本地文件启动。Linux 隔离网络命名空间没有可用网络接口，键盘选点、鼠标通关、刷新恢复和手机布局通过。 |
| Windows 便携 EXE | Windows Runner 实际运行 Electron win32/x64 两次。外层 NSIS 自解压启动器为 32 位，内置游戏进程为 64 位。操作系统对程序实施出站阻断，验证启动、选关、窗口大小、全屏、音乐和音效的音频总线、静音、保存和重启读取。产物 SHA-256 校验通过。[构建与验收日志](https://github.com/Ricenoodle-cloud/Ballgame/actions/runs/52773680977) |
| 其他浏览器和回归边界 | 桌面界面子测试通过，完整界面套件和档案浏览器专项超时。Firefox 无头环境无法创建 WebGL 上下文。原版逐像素对照前九关通过，第十关的画面对照达到总时限。 |

软件渲染环境通过 HTTPS 启动至首页约 10.8 秒。一次暂停前后 Three.js 观察值维持 77 个几何体、2 个纹理。需要人工复核实体 Windows 电脑和手机、扬声器听感及长时间运行的内存趋势。

## 修改范围

- `index.html`、`src/ui/finish.css`、`src/ui/index.ts`、`src/ui/content.ts`、`src/ui/icons.ts`、`src/ui/keyboard.ts`、`src/main.ts` 更新界面、键盘和全屏入口。
- `src/assets/`、`src/vite-env.d.ts` 管理本地 SVG。`src/scenes/start-scene.ts`、`src/mechanisms/expansion-visuals.ts` 更新开场、晶体、光路及最终演出。
- `src/characters/player.ts`、`src/scenes/game-scene.ts`、`src/effects/particles.ts` 复用渲染资源、降低暂停与隐藏状态的重绘负担并限制粒子数量。
- `desktop/main.cjs`、`desktop/package*.json`、`../.github/workflows/light-journey-windows.yml` 更新 Windows 包装与实际运行验证。`scripts/package-offline.cjs`、`tests/release-browser.test.cjs`、`package.json` 增加离线发包、解压启动和发布检查入口。
- `.gitattributes`、`.gitignore` 统一构建文本换行并排除交付目录。`docs/` 收录操作、美术、技术及关卡说明。

未合并 `main`。本次不签署 Windows EXE。玩家档案可以通过游戏内 JSON 导出从旧版本迁移至网页、离线版或桌面版。
