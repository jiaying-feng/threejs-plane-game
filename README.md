# 3D 飞机大战（Three.js Plane Game）

## 1. 游戏简介

本项目是一款基于 **Three.js** 的浏览器 3D 射击游戏。玩家驾驶飞船在纵深空间中躲避敌机、击败 Boss、收集道具、提升武器等级，并争取更高分数。

- **游戏类型**：浏览器 3D 纵向射击 / 街机射击
- **游玩方式**：打开网页即可游玩，无需安装客户端
- **支持设备**：桌面电脑、手机、平板
- **控制方式**：键盘、鼠标、触摸拖动、手机体感
- **数据记录**：本地个人最高分 + 全局在线排行榜
- **许可证**：MIT License，允许自由下载、使用、修改与分发

## 2. 功能特性

- 3D 纵深视角、星空背景、粒子爆炸与镜头震动反馈
- 多波次敌机、Boss 关卡、精英敌机词缀
- 三档武器：单发、三连发、散射；伤害与解锁条件随进度提升
- 道具系统：护盾、武器升级、加速、回血、炸弹；支持库存、冷却和暂停选择
- 瞄准辅助：目标吸附、准星跟随、子弹扩散收敛、连续碰撞检测
- 连击系统、任务系统、成就系统、Boss 三选一奖励
- 移动端适配：触摸拖动、设备方向体感、聚焦按钮、响应式 HUD
- 音效反馈：命中、未命中、拾取、受击、Boss 等 Web Audio 合成音效
- 本地最高分：保存在浏览器 `localStorage`
- 全局排行榜：由轻量 Node 服务持久化保存所有玩家历史最高分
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
│   ├── index.js               静态页面与排行榜 API
│   └── data/                  排行榜数据目录
├── src/
│   ├── main.js                HUD 模板与游戏启动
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
│   ├── index.js               服务端源码
│   ├── index.mjs              服务端运行入口
│   ├── certs/                 HTTPS 自签证书
│   └── data/                  空排行榜数据
├── start.bat                  Windows 本机启动
├── start.sh                   macOS/Linux 本机启动
├── start-lan.bat              Windows HTTP 局域网启动
├── start-lan.sh               macOS/Linux HTTP 局域网启动
├── start-https.bat            Windows HTTPS 启动
└── start-https.sh             macOS/Linux HTTPS 启动
```

普通玩家只需使用 `start*.bat` / `start*.sh` 启动即可；开发者可在解压目录执行 `npm ci` 后继续修改源码并运行 `npm run build`、`npm run dev`。

## 7. 数据与隐私

- 本地个人最高分保存在浏览器 `localStorage`。
- 排行榜服务端只保存匿名昵称、分数、波次、粗略设备类型和随机 `clientId`。
- 不收集姓名、手机号、IP、精确位置或登录信息。
- 建议使用匿名昵称，不要填写真实姓名、学号或联系方式。
- `server/data/scores.json` 与 `server/certs/` 不应提交到公开仓库。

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

免费版限制：15 分钟无访问会休眠，下次打开需等待约 30–60 秒唤醒；服务重启后在线排行榜会清空（本地最高分仍保存在各浏览器 `localStorage`）。若需持久排行榜，可后续接入外部数据库。

## 12. 公网部署（Cloudflare Workers，前后端同域）

仓库已包含 `wrangler.jsonc` 与 `worker.js`，前端页面与排行榜 API 部署在同一个 Worker 上，不存在跨域问题。

1. 在 Cloudflare Workers 中连接 GitHub 仓库，配置：
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
2. 部署完成后得到形如 `https://threejs-plane-game.<子域>.workers.dev/` 的地址。
3. 打开该地址即可游玩，排行榜接口为同域的 `/api/*`。

### 排行榜接口说明

| 接口 | 方法 | 参数 | 说明 |
|---|---|---|---|
| `/api/health` | GET | 无 | 健康检查 |
| `/api/scores?limit=20` | GET | `limit`（1–100） | 排行榜 |
| `/api/scores` | POST | JSON：`clientId`、`name`、`score`、`wave`、`level`、`device` | 提交成绩 |
| `/api/me?clientId=xxx` | GET | `clientId` | 查询本人成绩与排名 |
| `/api/lan-urls` | GET | 无 | 返回当前公网地址，供游戏内二维码使用 |

- **接口来源**：与前端同域部署的 `worker.js`，无需第三方账号。
- **认证方式**：无认证、匿名提交。玩家身份由浏览器随机生成的 `clientId` 区分，服务端不收集姓名、手机号、IP 或精确位置。
- **CORS**：Worker 按请求 `Origin` 反射 `Access-Control-Allow-Origin`，并处理 `OPTIONS` 预检，前后端分离部署也可调用。
- **错误处理**：请求 5 秒超时；HTTP 错误码与 `ok:false` 响应会转成提示；排行榜不可用时 UI 自动降级为本地最高分。

### 排行榜持久化（可选）

默认使用 Worker 实例内存，重启后记录会清空。如需持久化：

1. 在 Cloudflare 控制台创建 KV namespace，例如 `threejs-plane-scores`。
2. 在 `wrangler.jsonc` 中增加绑定（把 `ID` 换成控制台显示的实际值）：
   ```jsonc
   "kv_namespaces": [
     { "binding": "SCORES_KV", "id": "YOUR_KV_NAMESPACE_ID" }
   ]
   ```
3. 重新部署。Worker 检测到 `SCORES_KV` 后会自动把排行榜写入 KV。

### 前后端分离（可选）

如果前端部署在其他平台，构建时指定 API 绝对地址即可：

```bash
VITE_API_BASE=https://threejs-plane-game.<子域>.workers.dev npm run build
```

前端请求地址统一由 `src/api.js` 生成，默认空前缀（同域相对路径），无需改动各调用点。

### 本地验证

```bash
npm run build
npx wrangler dev --local --port 8787
# 另开终端：curl http://127.0.0.1:8787/api/health
```
