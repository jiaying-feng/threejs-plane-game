# 3D 飞机大战（Three.js Plane Game）

## 1. 游戏简介

本项目是一款基于 **Three.js** 的浏览器 3D 射击游戏。玩家驾驶飞船在纵深空间中躲避敌机、击败 Boss、收集道具、提升武器等级，并争取更高分数。

- **游戏类型**：浏览器 3D 纵向射击 / 街机射击
- **游玩方式**：打开网页即可游玩，无需安装客户端
- **支持设备**：桌面电脑、手机、平板
- **控制方式**：键盘、鼠标、触摸拖动、手机体感
- **数据记录**：本地个人最高分 + 当前浏览器本地排行榜（不上传）
- **许可证**：MIT License，允许自由下载、使用、修改与分发

## 2. 功能特性

- 3D 纵深视角、星空背景、粒子爆炸与镜头震动反馈
- 多波次敌机、Boss 关卡、精英敌机词缀
- 三档武器：单发、三连发、散射；伤害与解锁条件随进度提升
- 道具系统：护盾、武器升级、加速、回血、炸弹；支持库存、冷却和暂停选择
- 瞄准辅助：目标吸附、准星跟随、子弹扩散收敛、连续碰撞检测
- 连击系统、任务系统、成就系统、Boss 三选一奖励
- 平缓计分：击杀基础分与连击上限下调，Boss/道具奖励改为固定值，武器解锁阈值同步降低
- 移动端适配：触摸拖动、设备方向体感、聚焦按钮、响应式 HUD
- 音效反馈：命中、未命中、拾取、受击、Boss 等 Web Audio 合成音效
- 本地最高分：保存在浏览器 `localStorage`
- 本地排行榜：成绩保存在当前浏览器 `localStorage`，纯静态部署可用，不上传服务器
- 二维码分享：局域网内可用手机扫码打开游戏

## 3. 运行环境

### 直接运行交付包

适合普通玩家：

- Windows 10/11：双击 `start.bat`
- macOS/Linux：执行 `sh start.sh`
- 现代浏览器：Chrome、Edge、Firefox、Safari 等
- 交付包已内置 Node 运行时，无需另行安装 Node.js 或执行 `npm install`

### 源码运行

适合开发者：

- Node.js 20 LTS 或更高
- npm
- 现代浏览器

### 体感控制要求

手机体感使用 `DeviceOrientationEvent`，必须在安全上下文中运行：

- `localhost`
- 或 HTTPS 地址

如果通过局域网 HTTP 地址访问，触摸和游戏功能正常，但体感不可用。

## 4. 安装与运行步骤

### 方式 A：下载交付包直接运行

1. 下载并解压交付压缩包。
2. 进入解压目录。
3. Windows 双击 `start.bat`。
4. 浏览器会自动打开 `http://127.0.0.1:3001/`。
5. 开始游戏。

如需手机通过 HTTPS 访问并启用体感：

1. Windows 双击 `start-https.bat`，或 macOS/Linux 执行 `sh start-https.sh`。
2. 电脑浏览器打开 `https://127.0.0.1:3443/`。
3. 自签证书警告处选择“继续访问”。
4. 游戏内点击“排行榜 → 显示手机扫码”。
5. 手机与电脑连接同一 WiFi，扫码打开。

### 方式 B：从源码运行

```bash
npm ci
npm run dev
```

开发地址：

```text
http://localhost:5173/
```

生产构建与单端口运行：

```bash
npm run build
npm start
```

访问：

```text
http://localhost:3001/
```

本地 HTTPS 开发：

```bash
npm run cert
npm run dev:https
```

使用 HTTPS 模式启动生产服务：

```bash
npm run cert
npm start:https
```

默认 HTTPS 端口为 `3443`。

## 5. 操作说明

### 桌面端

| 操作 | 按键 / 方式 |
|---|---|
| 移动飞船 | `WASD` / 方向键 / 鼠标 / 触摸拖动 |
| 切换武器 | `1`、`2`、`3` 或鼠标滚轮 |
| 聚焦模式 | 按住 `F`，缩小 FOV，提升远处目标辨识度 |
| 使用最近道具 | `空格` |
| 使用指定道具 | `Z` 护盾、`X` 武器、`C` 加速、`V` 回血、`B` 炸弹 |
| 打开/关闭道具面板 | `P` 或点击“道具”按钮 |
| 重新开始 | `R` |
| 体感开关 | 点击 HUD 中“启用体感”按钮，仅安全上下文可用 |

### 移动端

| 操作 | 方式 |
|---|---|
| 移动飞船 | 手指在画布上拖动 |
| 体感移动 | 点击“启用体感”，左右/前后倾斜设备 |
| 聚焦 | 长按“聚焦 F”按钮 |
| 道具面板 | 点击“道具”按钮 |
| 查看排行榜 | 点击“排行榜”按钮 |

## 6. 目录结构说明

源码仓库结构：

```text
threejs-plane-game/
├── index.html                 页面入口
├── package.json               项目脚本与依赖声明
├── package-lock.json          依赖锁定文件
├── vite.config.js             Vite 构建与 HTTPS 开发配置
├── README.md                  项目说明
├── LICENSE                    MIT 许可证
├── DEPENDENCIES.md            依赖与资源清单
├── .gitignore                 Git 忽略规则
├── scripts/
│   ├── generate-cert.mjs      自签证书生成
│   ├── start-https.mjs        HTTPS 启动入口
│   └── package-game.mjs       离线运行包打包脚本
├── server/
│   ├── index.js               旧版 Node 服务（当前前端不依赖）
│   └── data/                  旧版服务端数据目录
├── src/
│   ├── main.js                HUD 模板与游戏启动
│   ├── api.js                 本地排行榜读写（无网络请求）
│   ├── styles.css             HUD 与响应式样式
│   ├── config.js              全局配置
│   ├── core/                  输入、主控、工具与对象池
│   ├── entities/              玩家、敌机、Boss、子弹、道具
│   ├── factories/             飞船与材质工厂
│   └── systems/               波次、碰撞、分数、瞄准、音效、任务等系统
└── releases/                  打包输出目录（不提交 Git）
```

交付压缩包结构（解压后为 `game-delivery-package/` 目录，同时包含源码与可直接运行的文件）：

```text
game-delivery-package/
├── README.md                  完整项目文档
├── LICENSE                    MIT 许可证
├── DEPENDENCIES.md            依赖与资源清单
├── README.txt                 快速开始说明
├── index.html                 页面入口源码
├── package.json               项目脚本与依赖声明
├── package-lock.json          依赖锁定文件
├── vite.config.js             Vite 构建与 HTTPS 开发配置
├── .gitignore                 Git 忽略规则
├── src/                       前端源码
├── scripts/                   证书生成、HTTPS 启动与打包脚本
├── dist/                      已构建的游戏页面
├── runtime/                   内置 Node 运行时
├── server/
│   ├── index.js               旧版服务端源码（当前前端不依赖）
│   ├── index.mjs              旧版服务端运行入口
│   ├── certs/                 HTTPS 自签证书
│   └── data/                  旧版服务端数据目录
├── start.bat                  Windows 本机启动
├── start.sh                   macOS/Linux 本机启动
├── start-lan.bat              Windows HTTP 局域网启动
├── start-lan.sh               macOS/Linux HTTP 局域网启动
├── start-https.bat            Windows HTTPS 启动
└── start-https.sh             macOS/Linux HTTPS 启动
```

普通玩家只需使用 `start*.bat` / `start*.sh` 启动即可；开发者可在解压目录执行 `npm ci` 后继续修改源码并运行 `npm run build`、`npm run dev`。

## 7. 数据与隐私

- 当前前端的排行榜是纯本地实现：个人最高分和排行榜记录只保存在当前浏览器的 `localStorage`，不会上传。
- 浏览器存储不可用时自动降级为内存存储，本次会话仍可提交和查看；刷新后内存记录会丢失。
- 不收集姓名、手机号、IP、精确位置或登录信息，也不需要 API Key、第三方账号或后端服务。
- 建议使用匿名昵称，不要填写真实姓名、学号或联系方式。
- 清除浏览器站点数据、更换浏览器或设备后，本地排行榜不会同步。
- 仓库中的 `server/`、`worker.js` 与 `wrangler.jsonc` 是旧版服务端代码，当前前端不再调用。

## 8. 许可证

本项目使用 **MIT License**，允许他人自由下载、使用、修改、合并、发布、分发、再许可和出售本软件。详见 `LICENSE` 文件。

第三方依赖版权归各自作者所有，详见 `DEPENDENCIES.md`。

## 9. 贡献指南

欢迎提交 Issue 或 Pull Request。

建议流程：

1. Fork 本仓库。
2. 创建功能分支：
   ```bash
   git checkout -b feature/your-feature
   ```
3. 修改代码并确保构建通过：
   ```bash
   npm ci
   npm run build
   ```
4. 提交修改：
   ```bash
   git commit -m "描述你的改动"
   ```
5. 推送分支并创建 Pull Request。

贡献时请注意：

- 不要提交任何真实个人信息、密钥、证书私钥或玩家数据。
- 保持核心玩法风格一致。
- 新增功能应兼顾桌面端与移动端。
- 修改玩法参数时优先调整 `src/config.js`。
- 对 UI、输入或碰撞系统的改动请在浏览器中验证。

## 10. 打包发布

生成自包含离线运行包：

```bash
npm run package
```

生成包含源码、文档、构建产物和运行时交付包：

```bash
npm run package:delivery
```

输出目录：

```text
releases/
```

## 11. 公网部署（Render 免费版）

适合希望“自己电脑不用开机，别人随时可玩”的场景：

1. 用 GitHub 账号注册 Render：https://dashboard.render.com/
2. 点击 **New + → Blueprint**，连接本仓库 `threejs-plane-game`，Render 会自动识别根目录的 `render.yaml`。
3. 确认服务配置为免费计划（Free），点击 **Create Resources**。
4. 等待构建完成后，得到形如 `https://threejs-plane-game.onrender.com/` 的地址，任何人打开即可游玩，手机体感可用。

说明：仓库已包含 `render.yaml`，构建命令会自动安装依赖并执行 `npm run build`，无需手动上传 `dist/`。

免费版限制：15 分钟无访问会休眠，下次打开需等待约 30–60 秒唤醒；当前前端的本地排行榜不依赖服务状态，也不会跨浏览器共享。

## 12. 公网部署（Netlify 纯静态）

当前前端已改为纯静态实现，推荐直接部署到 Netlify。排行榜不再请求 `/api/*`，成绩保存在当前浏览器的 `localStorage`，因此不需要后端、函数或数据库。

### Netlify 构建配置

| 配置项 | 值 |
|---|---|
| Repository | `https://github.com/jiaying-feng/threejs-plane-game.git` |
| Branch | `main` |
| Base directory | 留空（仓库根目录就是本项目） |
| Build command | `npm run build` |
| Publish directory | `dist` |

无需配置：

- `VITE_API_BASE`、`API_BASE` 等环境变量；
- Netlify Functions、Redirects 或代理规则；
- Supabase、Firebase、JSONBin 等第三方服务与 API Key。

保存配置后重新部署。Netlify 会从 `src/` 重新构建 `dist/`，浏览器需要刷新一次以加载新资源。

### 为什么不会再出现提交报错

旧版本向静态站点请求 `/api/*`。静态托管没有对应接口时返回 HTML 页面，前端再按 JSON 解析就会报 `Unexpected token '<', "<!DOCTYPE "... is not valid JSON`。

现在：

- `src/api.js` 直接使用 `localStorage` 读写排行榜；
- `src/systems/ScoreService.js` 只调用本地函数，不再使用 `fetch()`；
- `src/core/Game.js` 的二维码地址直接使用当前页面地址，不再请求 `/api/lan-urls`；
- 浏览器开发者工具的 Network 面板中不会出现 `/api/` 请求。

### 本地排行榜行为

- 排行榜是**当前浏览器本地**的，不会在不同玩家、设备或浏览器之间共享。
- 每个浏览器最多保留 50 条记录，面板默认显示前 20 名；同一 `clientId` 只保留最高分。
- 昵称最多 16 个字符，身份由浏览器随机生成的 `clientId` 区分，不上传服务器。
- 清除站点数据、更换浏览器或设备后，本地排行榜不会同步。
- 隐私模式或存储配额不足时自动降级为内存存储，本次会话仍可提交和查看；刷新后内存记录会丢失。
- 页面文案会明确显示“本地排行榜（当前浏览器）”“已保存到本地排行榜”等状态。

### Netlify 浮层遮挡处理

`src/styles.css` 会隐藏常见的 Netlify 徽标、横幅和身份组件浮层，并提高 `.hud` 的层级；底部“聚焦”“音效”“道具”“种子模式”等按钮也会上移，避免被托管平台浮窗遮挡。页面布局仍按桌面端与移动端分别适配。

### 旧版后端代码

仓库中仍保留 `server/`、`worker.js` 与 `wrangler.jsonc`，供历史版本参考。当前前端不调用它们，也不影响 Netlify 静态部署。若以后要恢复跨玩家排行榜，需要同时改回 `src/api.js`、`src/systems/ScoreService.js` 并另行部署后端。

### 本地验证

```bash
npm ci
npm run build
npm run preview
```

验证清单：

1. 打开预览地址，点击“排行榜”，标题应为“本地排行榜（当前浏览器）”。
2. 完成一局后点击“保存成绩”，状态应显示“已保存到本地排行榜 · 本机第 N 名”。
3. 刷新页面再次打开排行榜，刚才的成绩仍在。
4. DevTools 的 Network 过滤 `/api/`，结果应为 0；Console 不应有 JSON 解析错误。
5. 在手机尺寸下确认“聚焦”“音效”“道具”“种子模式”可见且可点击。
