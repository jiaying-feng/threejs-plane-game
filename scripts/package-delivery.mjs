import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = path.join(ROOT, 'dist');
const OUTPUT_DIR = path.join(ROOT, 'releases');
const IS_WINDOWS = process.platform === 'win32';
const NEWLINE = IS_WINDOWS ? '\r\n' : '\n';
const PACKAGE_FOLDER = 'game-delivery-package';

const SOURCE_FILES = [
  'README.md',
  'LICENSE',
  'DEPENDENCIES.md',
  'index.html',
  'package.json',
  'package-lock.json',
  'vite.config.js',
  '.gitignore',
  'worker.js',
  'wrangler.jsonc',
];
const SOURCE_DIRS = ['src', 'scripts'];

function fail(message) {
  console.error(`[打包失败] ${message}`);
  process.exit(1);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, options);
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      result.stderr?.toString() || result.stdout?.toString() || `${command} 退出码 ${result.status}`,
    );
  }
  return result;
}

function psQuote(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function hashFile(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function listFiles(dir, base = dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...listFiles(full, base));
    else if (entry.isFile()) result.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return result.sort();
}

function writeLines(file, lines) {
  fs.writeFileSync(file, lines.join(NEWLINE) + NEWLINE, 'utf8');
}

function copySource(target) {
  for (const name of SOURCE_FILES) {
    const source = path.join(ROOT, name);
    if (!fs.existsSync(source)) fail(`缺少交付文件: ${name}`);
    fs.copyFileSync(source, path.join(target, name));
  }
  for (const name of SOURCE_DIRS) {
    const source = path.join(ROOT, name);
    if (!fs.existsSync(source)) fail(`缺少交付目录: ${name}`);
    fs.cpSync(source, path.join(target, name), { recursive: true });
  }
}

function writeStartScripts(target) {
  if (IS_WINDOWS) {
    writeLines(path.join(target, 'start.bat'), [
      '@echo off',
      'setlocal',
      'cd /d "%~dp0"',
      'if "%HOST%"=="" set HOST=127.0.0.1',
      'if "%PORT%"=="" set PORT=3001',
      'if not exist "runtime\\node.exe" (',
      '  echo [错误] 未找到内置运行时 runtime\\node.exe',
      '  pause',
      '  exit /b 1',
      ')',
      'echo 正在启动 3D 飞机大战...',
      'start "PlaneGame Server" /MIN "runtime\\node.exe" "server\\index.mjs"',
      'timeout /t 2 /nobreak >nul',
      'start "" "http://127.0.0.1:%PORT%/"',
      'echo 游戏已启动: http://127.0.0.1:%PORT%/',
      'echo 关闭标题为 PlaneGame Server 的窗口即可停止服务。',
      'exit /b 0',
    ]);

    writeLines(path.join(target, 'start-lan.bat'), [
      '@echo off',
      'setlocal',
      'cd /d "%~dp0"',
      'set HOST=0.0.0.0',
      'if "%PORT%"=="" set PORT=3001',
      'if not exist "runtime\\node.exe" (',
      '  echo [错误] 未找到内置运行时 runtime\\node.exe',
      '  pause',
      '  exit /b 1',
      ')',
      'echo 正在启动局域网模式...',
      'start "PlaneGame Server (LAN)" /MIN "runtime\\node.exe" "server\\index.mjs"',
      'timeout /t 2 /nobreak >nul',
      'echo 电脑本机: http://127.0.0.1:%PORT%/',
      'echo 手机/平板: 同一 WiFi 下访问 http://电脑IP:%PORT%/',
      'echo 查看电脑 IP: 在 CMD 执行 ipconfig，查找 IPv4 地址',
      'echo 如打不开，请允许 Windows 防火墙放行端口 %PORT%',
      'echo 注意: HTTP 局域网地址无法启用体感，体感需 HTTPS 或 localhost',
      'start "" "http://127.0.0.1:%PORT%/"',
      'exit /b 0',
    ]);

    writeLines(path.join(target, 'start-https.bat'), [
      '@echo off',
      'setlocal',
      'cd /d "%~dp0"',
      'set HOST=0.0.0.0',
      'set HTTPS=1',
      'if "%PORT%"=="" set PORT=3443',
      'if not exist "runtime\\node.exe" (',
      '  echo [错误] 未找到内置运行时 runtime\\node.exe',
      '  pause',
      '  exit /b 1',
      ')',
      'echo 正在启动 HTTPS 模式...',
      'start "PlaneGame Server (HTTPS)" /MIN "runtime\\node.exe" "server\\index.mjs"',
      'timeout /t 3 /nobreak >nul',
      'echo 电脑本机: https://127.0.0.1:%PORT%/',
      'echo 手机/平板: 同一 WiFi 下访问 https://电脑IP:%PORT%/',
      'echo 首次访问自签证书请点“高级/继续访问”，之后即可使用体感。',
      'echo 在游戏内点“排行榜 - 显示手机扫码”可直接扫码。',
      'echo 如打不开，请允许 Windows 防火墙放行 TCP 端口 %PORT%',
      'start "" "https://127.0.0.1:%PORT%/"',
      'exit /b 0',
    ]);
  }

  writeLines(path.join(target, 'start.sh'), [
    '#!/usr/bin/env sh',
    'cd "$(dirname "$0")" || exit 1',
    'HOST=${HOST:-127.0.0.1}',
    'PORT=${PORT:-3001}',
    'export HOST PORT',
    'if [ -x "./runtime/node" ]; then NODE="./runtime/node"; else NODE="node"; fi',
    '"$NODE" server/index.mjs &',
    'PID=$!',
    'sleep 2',
    'if command -v xdg-open >/dev/null 2>&1; then xdg-open "http://127.0.0.1:$PORT/" >/dev/null 2>&1',
    'elif command -v open >/dev/null 2>&1; then open "http://127.0.0.1:$PORT/" >/dev/null 2>&1; fi',
    'echo "游戏已启动: http://127.0.0.1:$PORT/"',
    'echo "按 Ctrl+C 停止服务。"',
    'wait "$PID"',
  ]);
  fs.chmodSync(path.join(target, 'start.sh'), 0o755);

  writeLines(path.join(target, 'start-lan.sh'), [
    '#!/usr/bin/env sh',
    'cd "$(dirname "$0")" || exit 1',
    'HOST=0.0.0.0',
    'PORT=${PORT:-3001}',
    'export HOST PORT',
    'if [ -x "./runtime/node" ]; then NODE="./runtime/node"; else NODE="node"; fi',
    '"$NODE" server/index.mjs &',
    'PID=$!',
    'sleep 2',
    'echo "电脑本机: http://127.0.0.1:$PORT/"',
    'echo "手机/平板: 同一 WiFi 下访问 http://电脑IP:$PORT/"',
    'echo "查看电脑 IP: 执行 ipconfig 或 ifconfig 查找 IPv4 地址"',
    'echo "注意: HTTP 局域网地址无法启用体感，体感需 HTTPS 或 localhost"',
    'echo "按 Ctrl+C 停止服务。"',
    'wait "$PID"',
  ]);
  fs.chmodSync(path.join(target, 'start-lan.sh'), 0o755);

  writeLines(path.join(target, 'start-https.sh'), [
    '#!/usr/bin/env sh',
    'cd "$(dirname "$0")" || exit 1',
    'HOST=0.0.0.0',
    'HTTPS=1',
    'PORT=${PORT:-3443}',
    'export HOST HTTPS PORT',
    'if [ -x "./runtime/node" ]; then NODE="./runtime/node"; else NODE="node"; fi',
    '"$NODE" server/index.mjs &',
    'PID=$!',
    'sleep 3',
    'echo "电脑本机: https://127.0.0.1:$PORT/"',
    'echo "手机/平板: 同一 WiFi 下访问 https://电脑IP:$PORT/"',
    'echo "首次访问自签证书请点“高级/继续访问”，之后即可使用体感。"',
    'echo "在游戏内点“排行榜 - 显示手机扫码”可直接扫码。"',
    'echo "按 Ctrl+C 停止服务。"',
    'wait "$PID"',
  ]);
  fs.chmodSync(path.join(target, 'start-https.sh'), 0o755);
}

function writeQuickStart(target) {
  writeLines(path.join(target, 'README.txt'), [
    '3D 飞机大战 - 完整交付包（源码 + 已构建游戏 + 内置运行时）',
    '========================================================',
    '',
    '一、普通玩家：直接运行（无需安装 Node.js）',
    IS_WINDOWS
      ? 'Windows：双击 start.bat，浏览器会自动打开 http://127.0.0.1:3001/'
      : 'macOS/Linux：在终端执行 sh start.sh，浏览器会自动打开 http://127.0.0.1:3001/',
    '包内已附带 Node 运行时与已构建页面，无需执行 npm install。',
    '',
    '二、停止服务',
    IS_WINDOWS
      ? '关闭标题为 PlaneGame Server 的黑色窗口即可。'
      : '在运行 start.sh 的终端按 Ctrl+C。',
    '',
    '三、手机/平板通过 HTTPS 访问（推荐，体感可用）',
    IS_WINDOWS
      ? 'Windows：双击 start-https.bat，默认端口 3443。'
      : 'macOS/Linux：执行 sh start-https.sh，默认端口 3443。',
    '电脑本机打开 https://127.0.0.1:3443/，首次自签证书警告请点“高级/继续访问”。',
    '在游戏内点“排行榜 → 显示手机扫码”，用手机扫描二维码即可打开。',
    '手机与电脑需在同一 WiFi；若打不开，请在防火墙放行 TCP 端口 3443。',
    'HTTPS 是安全上下文，可启用体感控制。自签证书仅在局域网演示使用；',
    '若要面向公网用户，请部署到正式 HTTPS 域名（如 Caddy + Let’s Encrypt）。',
    '',
    '四、仅触摸游玩（HTTP 局域网，体感不可用）',
    IS_WINDOWS
      ? 'Windows：双击 start-lan.bat，手机访问 http://电脑IP:3001/'
      : 'macOS/Linux：执行 sh start-lan.sh，手机访问 http://电脑IP:3001/',
    '查看电脑 IP：Windows 执行 ipconfig，macOS/Linux 执行 ifconfig，找 IPv4 地址。',
    'HTTP 地址下触摸拖动、分数、道具和排行榜均正常，但体感控制不可用。',
    '',
    '五、开发者：修改源码与重新构建',
    '本包同时包含完整源码（src/、scripts/、server/index.js、index.html 等）。',
    '如需二次开发，请在解压目录自行安装 Node.js 20 LTS+，然后执行：',
    '  npm ci',
    '  npm run dev',
    '重新构建生产版本：',
    '  npm run build',
    '重新生成本包：',
    '  npm run package:delivery',
    '',
    '六、修改端口',
    '在启动前设置环境变量 PORT 即可，例如 PORT=3100。',
    'start.bat 默认仅本机；start-lan/start-https 会监听 0.0.0.0 供手机访问。',
    '',
    '七、成绩数据与隐私',
    '个人最高分保存在当前浏览器；全球排行榜与累计玩家数由服务端存储。',
    '服务端只保存匿名昵称、分数、波次、粗略设备类型和随机 clientId。',
    '不收集姓名、手机号、IP、精确位置或登录信息，也不需要 API Key。',
    '昵称建议使用匿名昵称，不要填写真实姓名、学号或联系方式。',
    '本地服务数据文件为 server/data/scores.json 与 server/data/players.json。',
    '',
    '八、目录说明',
    'README.md / LICENSE / DEPENDENCIES.md  项目文档、MIT 许可证、依赖清单',
    'README.txt                             本快速开始说明',
    'index.html / package.json / vite.config.js / src / scripts   前端源码与构建配置',
    'worker.js / wrangler.jsonc            Cloudflare Worker 与 Durable Object 部署配置',
    'dist/                                  已构建的游戏页面与静态资源',
    'server/index.js                        本地 Node 服务端源码（接口与线上一致）',
    'server/index.mjs                       本地 Node 服务端运行入口',
    'server/data/                           排行榜与玩家统计数据目录',
    'server/certs/                          HTTPS 自签证书与私钥',
    'runtime/                               内置 Node 运行时',
    'start.bat/.sh                          本机启动入口',
    'start-lan.bat/.sh                      手机/平板 HTTP 局域网入口',
    'start-https.bat/.sh                    手机/平板 HTTPS 入口（体感可用）',
    '',
    '九、全球排行榜部署（可选，用于跨玩家共享）',
    '本地运行时排行榜数据保存在当前浏览器；跨玩家共享需要部署服务端：',
    '  npm install -g wrangler',
    '  npx wrangler deploy',
    '部署后在 Netlify 等静态托管中设置环境变量 VITE_API_BASE 为 Worker 地址，',
    '例如 https://threejs-plane-game.<子域>.workers.dev，然后重新构建部署。',
    '未配置时游戏会自动降级为本地模式，不影响正常游玩与提交。',
    '',
    '注意：压缩包解压到任意目录后均可运行，请勿单独移动 runtime 或 server 目录。',
    '许可证：MIT License，允许自由下载、使用、修改与分发；详见 LICENSE。',
  ]);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const zipPath = path.join(OUTPUT_DIR, `threejs-plane-game-delivery-${stamp}.zip`);
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plane-game-delivery-'));
const stageRoot = path.join(workDir, 'stage');
const stageDir = path.join(stageRoot, PACKAGE_FOLDER);
const verifyDir = path.join(workDir, 'verify');

try {
  console.log('[1/8] 构建生产版本...');
  const npmCli = path.join(
    path.dirname(process.execPath),
    'node_modules',
    'npm',
    'bin',
    'npm-cli.js',
  );
  if (fs.existsSync(npmCli)) {
    run(process.execPath, [npmCli, 'run', 'build'], { cwd: ROOT, stdio: 'inherit' });
  } else {
    run(IS_WINDOWS ? 'npm.cmd' : 'npm', ['run', 'build'], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: true,
    });
  }
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) fail('未找到 dist/index.html');

  console.log('[2/8] 生成 HTTPS 自签证书...');
  run(process.execPath, [path.join(ROOT, 'scripts', 'generate-cert.mjs')], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  const certDir = path.join(ROOT, 'server', 'certs');
  if (!fs.existsSync(path.join(certDir, 'key.pem')) || !fs.existsSync(path.join(certDir, 'cert.pem'))) {
    fail('HTTPS 证书生成失败');
  }

  console.log('[3/8] 收集文档与源码...');
  fs.rmSync(stageRoot, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });
  copySource(stageDir);

  console.log('[4/8] 收集构建产物、运行时与服务端...');
  fs.cpSync(DIST_DIR, path.join(stageDir, 'dist'), { recursive: true });

  fs.mkdirSync(path.join(stageDir, 'server', 'data'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'server', 'index.js'), path.join(stageDir, 'server', 'index.js'));
  fs.copyFileSync(path.join(ROOT, 'server', 'index.js'), path.join(stageDir, 'server', 'index.mjs'));
  fs.cpSync(certDir, path.join(stageDir, 'server', 'certs'), { recursive: true });
  fs.writeFileSync(path.join(stageDir, 'server', 'data', 'scores.json'), '[]\n', 'utf8');
  fs.writeFileSync(path.join(stageDir, 'server', 'data', 'players.json'), '[]\n', 'utf8');

  const runtimeName = IS_WINDOWS ? 'node.exe' : 'node';
  fs.mkdirSync(path.join(stageDir, 'runtime'), { recursive: true });
  fs.copyFileSync(process.execPath, path.join(stageDir, 'runtime', runtimeName));

  console.log('[5/8] 生成启动脚本与快速说明...');
  writeStartScripts(stageDir);
  writeQuickStart(stageDir);

  console.log('[6/8] 生成压缩包...');
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.rmSync(zipPath, { force: true });
  if (IS_WINDOWS) {
    const script = [
      '$ErrorActionPreference = "Stop"',
      `Compress-Archive -LiteralPath ${psQuote(stageDir)} -DestinationPath ${psQuote(zipPath)} -Force`,
    ].join('\n');
    run('powershell.exe', [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      script,
    ]);
  } else {
    run('zip', ['-rq', zipPath, PACKAGE_FOLDER], { cwd: stageRoot });
  }
  if (!fs.existsSync(zipPath)) fail('压缩包未生成');

  console.log('[7/8] 校验压缩包完整性...');
  fs.rmSync(verifyDir, { recursive: true, force: true });
  fs.mkdirSync(verifyDir, { recursive: true });
  if (IS_WINDOWS) {
    run('powershell.exe', [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      `Expand-Archive -LiteralPath ${psQuote(zipPath)} -DestinationPath ${psQuote(verifyDir)} -Force`,
    ]);
  } else {
    run('unzip', ['-q', zipPath, '-d', verifyDir]);
  }

  const expected = listFiles(stageRoot);
  const actual = listFiles(verifyDir);
  if (expected.length === 0) fail('暂存目录为空');
  if (expected.join('|') !== actual.join('|')) fail('压缩包文件清单与暂存目录不一致');
  for (const relative of expected) {
    const sourceHash = hashFile(path.join(stageRoot, relative));
    const extractedHash = hashFile(path.join(verifyDir, relative));
    if (sourceHash !== extractedHash) fail(`文件校验失败: ${relative}`);
  }

  console.log('[8/8] 清理临时文件并汇总...');
  fs.rmSync(workDir, { recursive: true, force: true });

  const sizeBytes = fs.statSync(zipPath).size;
  const sizeMB = (sizeBytes / 1024 / 1024).toFixed(2);
  console.log('[交付包完成]');
  console.log(`压缩包路径: ${zipPath}`);
  console.log(`压缩包大小: ${sizeMB} MB (${sizeBytes} 字节)`);
  console.log(`SHA256:     ${hashFile(zipPath)}`);
  console.log(`文件数量:   ${expected.length}`);
  console.log('完整性校验: 通过（文件清单 + 逐文件 SHA256）');
  console.log('顶层目录:   ' + PACKAGE_FOLDER + '/');
  console.log('使用说明:');
  console.log(
    IS_WINDOWS
      ? '  解压后双击 start.bat，浏览器会自动打开 http://127.0.0.1:3001/'
      : '  解压后执行 sh start.sh，浏览器会自动打开 http://127.0.0.1:3001/',
  );
  console.log('  手机体感: 使用 start-https.bat / start-https.sh，再点“排行榜 → 显示手机扫码”。');
  console.log('  包内含源码、文档、已构建页面、Node 运行时与 HTTPS 证书；详见 README.txt。');
} catch (error) {
  fs.rmSync(workDir, { recursive: true, force: true });
  fail(error.message || String(error));
}
