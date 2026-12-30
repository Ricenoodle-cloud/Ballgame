# 《光的旅程》技术架构

Vite 与 TypeScript 构建网页，Three.js 固定为 `0.160.1`。`src/main.ts` 连接 UI、游戏会话、3D 渲染、音频和存档。生产构建只有 `dist/web/index.html`，其中含脚本、样式、SVG 和许可。静态站点发布此文件，Electron 的 `prepare-game.cjs` 将同一文件复制进应用，离线 ZIP 打包该文件与启动脚本。

| 模块 | 职责 |
| --- | --- |
| `core`、`levels`、`mechanisms` | 会话计时、暂停、行走图、关卡定义、机关状态、光路传播和渡台转换 |
| `scenes`、`characters`、`effects` | 生命周期、Three.js 场景和角色、粒子几何与材质、通关演出 |
| `ui`、`settings`、`audio`、`platform` | 屏幕与输入、画质和音量、已有 Web Audio 乐句与反馈、浏览器和桌面运行环境 |
| `progression`、`economy`、`shop` | 关卡记录、星级、成就、按交易 ID 去重的奖励、购买和拥有权 |
| `character-customization`、`storage` | 共享本体外观、存档校验、版本迁移、异常恢复、导出与导入 |

关卡由节点和行走边定义。后十关光路使用独立有向图，光颜色和入射端口共同参与路径去重，渲染读取与机关判断一致的结果。玩家档案统一序列化为本地 JSON，线上站点、离线浏览器和 Electron 各自使用当前环境的本地存储，可通过档案导入导出转移。

进入关卡时创建当前层的网格，离开时释放几何体、材质和光束。环境星尘实例化，通关粒子复用一个最多 144 点的缓冲和 6 个光环。隐藏标签不重绘，暂停仅在画面失效时重绘，主菜单最高 30 FPS。画质设置影响像素比、阴影和额外饰品。

开发命令为 `npm ci`、`npm run dev`、`npm test`、`npm run build` 和 `npm run package:offline`。Windows 便携程序用 `npm --prefix desktop ci` 后执行 `npm --prefix desktop run build:win`。独立分支的 GitHub Actions 在 Windows 运行产物并核对生产 HTML 摘要。测试所需浏览器由 Playwright 或环境指定的二进制提供。
