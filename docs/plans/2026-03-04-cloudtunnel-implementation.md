# CloudTunnel 实现计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 构建一个将本地 Web 服务通过 Cloudflare Tunnel 映射到公网的工具，支持 Token 认证和 Web 管理界面。

**Architecture:** Express 服务器作为核心，通过 http-proxy-middleware 代理请求到本地服务，cloudflared 创建公网隧道，Token 中间件保护访问，Web 管理界面提供配置能力。

**Tech Stack:** Node.js 20.x LTS, Express 4.18.x, Commander 11.x, http-proxy-middleware 2.x

---

## Task 1: 项目初始化

**Files:**
- Create: `package.json`
- Create: `src/index.js`
- Create: `config.example.json`
- Create: `.gitignore`

**Step 1: 初始化 package.json**

```bash
cd D:/workspace/www.cloudflare.com
npm init -y
```

**Step 2: 安装依赖**

```bash
npm install express@4.18.2 commander@11.1.0 http-proxy-middleware@2.0.6 qrcode-terminal@0.12.0 clipboardy@3.0.0
```

**Step 3: 创建 .gitignore**

```gitignore
node_modules/
config.json
.DS_Store
*.log
```

**Step 4: 创建 config.example.json**

```json
{
  "services": [
    { "name": "api", "port": 3000, "description": "后端 API" },
    { "name": "web", "port": 8080, "description": "前端页面" }
  ],
  "tunnel": {
    "type": "quick",
    "namedTunnel": {
      "id": "",
      "credentialsFile": ""
    }
  },
  "auth": {
    "tokenLength": 8,
    "expireMinutes": 60,
    "loginPageTitle": "安全访问验证"
  },
  "admin": {
    "port": 9999
  }
}
```

**Step 5: 提交**

```bash
git add package.json package-lock.json .gitignore config.example.json
git commit -m "chore: initialize project with dependencies"
```

---

## Task 2: CLI 入口实现

**Files:**
- Create: `src/index.js`
- Create: `src/config/loader.js`

**Step 1: 创建配置加载器**

```javascript
// src/config/loader.js
const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = {
  services: [],
  tunnel: { type: 'quick', namedTunnel: { id: '', credentialsFile: '' } },
  auth: { tokenLength: 8, expireMinutes: 60, loginPageTitle: '安全访问验证' },
  admin: { port: 9999 }
};

function loadConfig(configPath = 'config.json') {
  const fullPath = path.resolve(configPath);
  if (fs.existsSync(fullPath)) {
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');
      return { ...DEFAULT_CONFIG, ...JSON.parse(content) };
    } catch (e) {
      console.error(`配置文件解析失败: ${e.message}`);
    }
  }
  return { ...DEFAULT_CONFIG };
}

function mergeCliOptions(config, options) {
  if (options.service) {
    config.services = options.service.map(s => {
      const [name, port] = s.split('=');
      return { name, port: parseInt(port), description: name };
    });
  }
  if (options.expire) {
    config.auth.expireMinutes = parseInt(options.expire);
  }
  if (options.tunnel) {
    config.tunnel.type = options.tunnel;
  }
  return config;
}

module.exports = { loadConfig, mergeCliOptions, DEFAULT_CONFIG };
```

**Step 2: 创建 CLI 入口**

```javascript
// src/index.js
#!/usr/bin/env node

const { program } = require('commander');
const { loadConfig, mergeCliOptions, DEFAULT_CONFIG } = require('./config/loader');
const fs = require('fs');
const path = require('path');

program
  .name('cloudtunnel')
  .description('将本地 Web 服务通过 Cloudflare Tunnel 映射到公网')
  .version('1.0.0');

program.command('start')
  .description('启动隧道服务')
  .option('-s, --service <name=port>', '添加服务映射', (val, prev) => prev.concat([val]), [])
  .option('-t, --tunnel <type>', '隧道类型: quick 或 named')
  .option('--tunnel-id <id>', 'Named Tunnel ID')
  .option('-e, --expire <minutes>', 'Token 过期时间(分钟)')
  .action((options) => {
    let config = loadConfig();
    config = mergeCliOptions(config, options);
    console.log('配置加载完成:', JSON.stringify(config, null, 2));
    // TODO: 启动服务器
  });

program.command('token')
  .description('显示或刷新当前 Token')
  .option('-r, --refresh', '刷新 Token')
  .action((options) => {
    console.log('Token 功能待实现');
  });

program.command('config')
  .description('配置管理')
  .command('init')
  .description('生成默认配置文件')
  .action(() => {
    const configPath = path.resolve('config.json');
    if (fs.existsSync(configPath)) {
      console.log('config.json 已存在');
      return;
    }
    fs.copyFileSync(path.resolve('config.example.json'), configPath);
    console.log('已生成 config.json');
  });

program.parse();
```

**Step 3: 测试 CLI**

```bash
node src/index.js --help
node src/index.js config init
node src/index.js start --service api=3000
```

**Step 4: 提交**

```bash
git add src/index.js src/config/loader.js
git commit -m "feat: add CLI entry and config loader"
```

---

## Task 3: Token 认证模块

**Files:**
- Create: `src/auth/token.js`
- Create: `src/auth/middleware.js`
- Create: `src/auth/login.html`

**Step 1: 创建 Token 生成器**

```javascript
// src/auth/token.js
const crypto = require('crypto');

class TokenManager {
  constructor(options = {}) {
    this.tokenLength = options.tokenLength || 8;
    this.expireMinutes = options.expireMinutes || 60;
    this.token = null;
    this.expiresAt = null;
  }

  generate() {
    this.token = crypto.randomBytes(Math.ceil(this.tokenLength / 2))
      .toString('hex')
      .slice(0, this.tokenLength);
    this.expiresAt = this.expireMinutes > 0
      ? Date.now() + this.expireMinutes * 60 * 1000
      : null;
    return this.token;
  }

  verify(inputToken) {
    if (!this.token) return { valid: false, reason: 'no_token' };
    if (this.token !== inputToken) return { valid: false, reason: 'mismatch' };
    if (this.expiresAt && Date.now() > this.expiresAt) {
      return { valid: false, reason: 'expired' };
    }
    return { valid: true };
  }

  get() {
    return { token: this.token, expiresAt: this.expiresAt };
  }

  refresh() {
    return this.generate();
  }
}

module.exports = { TokenManager };
```

**Step 2: 创建登录页面**

```html
<!-- src/auth/login.html -->
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{TITLE}}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh; display: flex; align-items: center; justify-content: center;
    }
    .container {
      background: white; padding: 40px; border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2); width: 100%; max-width: 360px;
    }
    h1 { font-size: 24px; color: #333; margin-bottom: 8px; text-align: center; }
    p { color: #666; margin-bottom: 24px; text-align: center; }
    .error { color: #e74c3c; margin-bottom: 16px; text-align: center; display: none; }
    input {
      width: 100%; padding: 14px; border: 2px solid #eee; border-radius: 8px;
      font-size: 16px; margin-bottom: 16px; transition: border-color 0.3s;
    }
    input:focus { outline: none; border-color: #667eea; }
    button {
      width: 100%; padding: 14px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white; border: none; border-radius: 8px; font-size: 16px; cursor: pointer;
      transition: transform 0.2s;
    }
    button:hover { transform: translateY(-2px); }
  </style>
</head>
<body>
  <div class="container">
    <h1>{{TITLE}}</h1>
    <p>请输入访问令牌</p>
    <div class="error" id="error">{{ERROR}}</div>
    <form method="POST" action="/__auth/login">
      <input type="text" name="token" placeholder="输入 Token" required autocomplete="off">
      <button type="submit">验证访问</button>
    </form>
  </div>
</body>
</html>
```

**Step 3: 创建认证中间件**

```javascript
// src/auth/middleware.js
const fs = require('fs');
const path = require('path');

function createAuthMiddleware(tokenManager, options = {}) {
  const loginPagePath = path.join(__dirname, 'login.html');
  let loginPage = fs.readFileSync(loginPagePath, 'utf-8');
  loginPage = loginPage.replace('{{TITLE}}', options.loginPageTitle || '安全访问验证');

  const SESSION_COOKIE = 'cloudtunnel_session';
  const sessions = new Set();

  return (req, res, next) => {
    // 排除认证相关路径
    if (req.path.startsWith('/__auth')) {
      if (req.path === '/__auth/login' && req.method === 'POST') {
        const token = req.body?.token || '';
        const result = tokenManager.verify(token);
        if (result.valid) {
          const sessionId = require('crypto').randomBytes(16).toString('hex');
          sessions.add(sessionId);
          res.cookie(SESSION_COOKIE, sessionId, {
            httpOnly: true,
            secure: false, // 开发环境设为 false
            maxAge: 24 * 60 * 60 * 1000
          });
          return res.redirect(req.query.redirect || '/');
        }
        let errorPage = loginPage.replace('{{ERROR}}', 'Token 无效或已过期');
        errorPage = errorPage.replace('display: none', 'display: block');
        return res.status(401).send(errorPage);
      }
      return next();
    }

    // 检查 session
    const sessionCookie = req.cookies?.[SESSION_COOKIE];
    if (sessionCookie && sessions.has(sessionCookie)) {
      return next();
    }

    // 未认证，显示登录页
    if (req.method === 'GET') {
      let page = loginPage.replace('{{ERROR}}', '');
      return res.status(401).send(page);
    }
    res.status(401).json({ error: 'Unauthorized' });
  };
}

module.exports = { createAuthMiddleware };
```

**Step 4: 提交**

```bash
git add src/auth/
git commit -m "feat: add token authentication module"
```

---

## Task 4: 代理路由模块

**Files:**
- Create: `src/router/proxy.js`

**Step 1: 创建代理路由**

```javascript
// src/router/proxy.js
const { createProxyMiddleware } = require('http-proxy-middleware');

function createProxyRouter(services) {
  const routers = {};

  services.forEach(service => {
    const routePath = `/${service.name}`;
    routers[routePath] = createProxyMiddleware({
      target: `http://localhost:${service.port}`,
      changeOrigin: true,
      pathRewrite: { [`^${routePath}`]: '' },
      onError: (err, req, res) => {
        res.status(502).send(`
          <html><body style="font-family:sans-serif;text-align:center;padding:50px;">
            <h1>502 - 服务不可达</h1>
            <p>本地服务 <strong>${service.name}</strong> (端口 ${service.port}) 未启动</p>
          </body></html>
        `);
      }
    });
  });

  return routers;
}

module.exports = { createProxyRouter };
```

**Step 2: 提交**

```bash
git add src/router/proxy.js
git commit -m "feat: add proxy router module"
```

---

## Task 5: Tunnel 管理器

**Files:**
- Create: `src/tunnel/manager.js`
- Create: `src/tunnel/parser.js`

**Step 1: 创建 URL 解析器**

```javascript
// src/tunnel/parser.js
const TUNNEL_URL_REGEX = /https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/;

function parseTunnelUrl(output) {
  const match = output.match(TUNNEL_URL_REGEX);
  return match ? match[0] : null;
}

module.exports = { parseTunnelUrl };
```

**Step 2: 创建 Tunnel 管理器**

```javascript
// src/tunnel/manager.js
const { spawn } = require('child_process');
const { parseTunnelUrl } = require('./parser');

class TunnelManager {
  constructor() {
    this.process = null;
    this.url = null;
  }

  async checkInstalled() {
    return new Promise((resolve) => {
      const proc = spawn('cloudflared', ['--version'], { shell: true });
      proc.on('error', () => resolve(false));
      proc.on('close', (code) => resolve(code === 0));
    });
  }

  async startQuickTunnel(localPort) {
    return new Promise((resolve, reject) => {
      this.process = spawn('cloudflared', ['tunnel', '--url', `http://localhost:${localPort}`], {
        shell: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });

      let output = '';
      const timeout = setTimeout(() => {
        reject(new Error('Tunnel 启动超时'));
        this.process.kill();
      }, 30000);

      this.process.stdout.on('data', (data) => {
        output += data.toString();
        const url = parseTunnelUrl(output);
        if (url) {
          clearTimeout(timeout);
          this.url = url;
          resolve(url);
        }
      });

      this.process.stderr.on('data', (data) => {
        output += data.toString();
        const url = parseTunnelUrl(output);
        if (url) {
          clearTimeout(timeout);
          this.url = url;
          resolve(url);
        }
      });

      this.process.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });
  }

  stop() {
    if (this.process) {
      this.process.kill();
      this.process = null;
      this.url = null;
    }
  }
}

module.exports = { TunnelManager };
```

**Step 3: 提交**

```bash
git add src/tunnel/
git commit -m "feat: add cloudflared tunnel manager"
```

---

## Task 6: 工具函数模块

**Files:**
- Create: `src/utils/logger.js`
- Create: `src/utils/clipboard.js`
- Create: `src/utils/qrcode.js`

**Step 1: 创建日志工具**

```javascript
// src/utils/logger.js
function printStartupBanner(options) {
  const { url, token, expireMinutes, services, adminPort } = options;

  const servicesList = services
    .map(s => `     /${s.name} → localhost:${s.port} (${s.description || s.name})`)
    .join('\n');

  const banner = `
╭──────────────────────────────────────────────╮
│  🚀 CloudTunnel 启动成功                      │
├──────────────────────────────────────────────┤
│  📡 公网地址: ${url.padEnd(32)}│
│  🔑 Token: ${token.padEnd(36)}│
│  ⏱️  过期时间: ${expireMinutes} 分钟${' '.repeat(28 - expireMinutes.toString().length)}│
│                                              │
│  📦 已代理服务:                               │
${servicesList.split('\n').map(l => '│' + l.padEnd(45) + '│').join('\n')}
│                                              │
│  🖥️  管理面板: http://localhost:${adminPort}${' '.repeat(16)}│
╰──────────────────────────────────────────────╯
`;
  console.log(banner);
}

module.exports = { printStartupBanner };
```

**Step 2: 创建剪贴板工具**

```javascript
// src/utils/clipboard.js
const clipboardy = require('clipboardy');

function copyToClipboard(text) {
  try {
    clipboardy.writeSync(text);
    return true;
  } catch {
    return false;
  }
}

module.exports = { copyToClipboard };
```

**Step 3: 创建二维码工具**

```javascript
// src/utils/qrcode.js
const qrcode = require('qrcode-terminal');

function printQRCode(text) {
  return new Promise((resolve) => {
    qrcode.generate(text, { small: true }, (qr) => {
      console.log(qr);
      resolve();
    });
  });
}

module.exports = { printQRCode };
```

**Step 4: 提交**

```bash
git add src/utils/
git commit -m "feat: add utility modules (logger, clipboard, qrcode)"
```

---

## Task 7: Express 服务器

**Files:**
- Create: `src/server.js`

**Step 1: 创建主服务器**

```javascript
// src/server.js
const express = require('express');
const cookieParser = require('cookie-parser');
const { TokenManager } = require('./auth/token');
const { createAuthMiddleware } = require('./auth/middleware');
const { createProxyRouter } = require('./router/proxy');
const { TunnelManager } = require('./tunnel/manager');
const { printStartupBanner } = require('./utils/logger');
const { copyToClipboard } = require('./utils/clipboard');
const { printQRCode } = require('./utils/qrcode');

class CloudTunnelServer {
  constructor(config) {
    this.config = config;
    this.app = express();
    this.tokenManager = new TokenManager(config.auth);
    this.tunnelManager = new TunnelManager();
    this.serverPort = null;
  }

  async start() {
    // 中间件
    this.app.use(express.urlencoded({ extended: true }));
    this.app.use(cookieParser());

    // 生成 Token
    const token = this.tokenManager.generate();

    // 认证中间件（保护代理路由）
    const authMiddleware = createAuthMiddleware(this.tokenManager, this.config.auth);

    // 代理路由
    const proxyRouters = createProxyRouter(this.config.services);
    Object.entries(proxyRouters).forEach(([path, middleware]) => {
      this.app.use(path, authMiddleware, middleware);
    });

    // 根路由重定向
    this.app.get('/', authMiddleware, (req, res) => {
      if (this.config.services.length > 0) {
        res.redirect(`/${this.config.services[0].name}`);
      } else {
        res.send('CloudTunnel 运行中，但未配置服务');
      }
    });

    // 启动本地服务器
    const server = await new Promise((resolve) => {
      const srv = this.app.listen(0, () => resolve(srv));
    });
    this.serverPort = server.address().port;

    // 启动 Tunnel
    const installed = await this.tunnelManager.checkInstalled();
    if (!installed) {
      console.error('❌ cloudflared 未安装，请先安装: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/');
      process.exit(1);
    }

    const tunnelUrl = await this.tunnelManager.startQuickTunnel(this.serverPort);

    // 输出启动信息
    printStartupBanner({
      url: tunnelUrl,
      token,
      expireMinutes: this.config.auth.expireMinutes,
      services: this.config.services,
      adminPort: this.config.admin.port
    });

    // 生成二维码
    await printQRCode(tunnelUrl);

    // 复制到剪贴板
    const linkWithToken = `${tunnelUrl} (Token: ${token})`;
    if (copyToClipboard(linkWithToken)) {
      console.log('✅ 已复制到剪贴板');
    }

    // 优雅关闭
    process.on('SIGINT', () => this.stop());
    process.on('SIGTERM', () => this.stop());
  }

  stop() {
    this.tunnelManager.stop();
    console.log('\n👋 CloudTunnel 已停止');
    process.exit(0);
  }
}

module.exports = { CloudTunnelServer };
```

**Step 2: 安装 cookie-parser**

```bash
npm install cookie-parser
```

**Step 3: 更新 CLI 入口调用服务器**

```javascript
// 更新 src/index.js 的 start 命令
const { CloudTunnelServer } = require('./server');

// 在 start 命令的 action 中:
.action(async (options) => {
  let config = loadConfig();
  config = mergeCliOptions(config, options);
  const server = new CloudTunnelServer(config);
  await server.start();
});
```

**Step 4: 提交**

```bash
git add src/server.js src/index.js package.json package-lock.json
git commit -m "feat: add Express server with tunnel integration"
```

---

## Task 8: Web 管理界面 - API

**Files:**
- Create: `src/admin/routes.js`

**Step 1: 创建管理 API 路由**

```javascript
// src/admin/routes.js
const express = require('express');

function createAdminRoutes(config, tokenManager, tunnelManager) {
  const router = express.Router();

  // 获取状态
  router.get('/api/status', (req, res) => {
    const tokenInfo = tokenManager.get();
    res.json({
      tunnel: { url: tunnelManager.url, type: config.tunnel.type },
      token: { value: tokenInfo.token, expiresAt: tokenInfo.expiresAt },
      services: config.services,
      config: {
        auth: config.auth,
        admin: config.admin
      }
    });
  });

  // 刷新 Token
  router.post('/api/token/refresh', (req, res) => {
    const newToken = tokenManager.refresh();
    res.json({ token: newToken, expiresAt: tokenManager.expiresAt });
  });

  // 获取配置
  router.get('/api/config', (req, res) => {
    res.json(config);
  });

  // 更新服务配置
  router.put('/api/services', (req, res) => {
    config.services = req.body;
    res.json({ success: true, services: config.services });
  });

  // 添加服务
  router.post('/api/services', (req, res) => {
    config.services.push(req.body);
    res.json({ success: true, services: config.services });
  });

  // 删除服务
  router.delete('/api/services/:name', (req, res) => {
    const idx = config.services.findIndex(s => s.name === req.params.name);
    if (idx >= 0) {
      config.services.splice(idx, 1);
    }
    res.json({ success: true, services: config.services });
  });

  return router;
}

module.exports = { createAdminRoutes };
```

**Step 2: 提交**

```bash
git add src/admin/routes.js
git commit -m "feat: add admin API routes"
```

---

## Task 9: Web 管理界面 - UI

**Files:**
- Create: `src/admin/ui/index.html`
- Create: `src/admin/ui/style.css`
- Create: `src/admin/ui/app.js`

**Step 1: 创建管理界面 HTML**

```html
<!-- src/admin/ui/index.html -->
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CloudTunnel 管理面板</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="container">
    <header>
      <h1>CloudTunnel 管理面板</h1>
      <span class="status" id="status">● 运行中</span>
    </header>

    <section class="card">
      <h2>连接信息</h2>
      <div class="info-row">
        <label>公网地址:</label>
        <span id="tunnel-url">-</span>
        <button class="btn-small" onclick="copyUrl()">复制</button>
      </div>
      <div class="info-row">
        <label>当前 Token:</label>
        <span id="token-value">-</span>
        <button class="btn-small" onclick="copyToken()">复制</button>
        <button class="btn-small btn-primary" onclick="refreshToken()">刷新</button>
      </div>
      <div class="info-row">
        <label>过期时间:</label>
        <span id="token-expire">-</span>
      </div>
    </section>

    <section class="card">
      <h2>本地服务</h2>
      <table class="service-table">
        <thead>
          <tr><th>名称</th><th>端口</th><th>描述</th><th>操作</th></tr>
        </thead>
        <tbody id="services-list"></tbody>
      </table>
      <button class="btn" onclick="showAddService()">+ 添加服务</button>
    </section>

    <section class="card">
      <h2>访问控制</h2>
      <div class="form-row">
        <label>Token 长度:</label>
        <input type="number" id="token-length" min="4" max="32" value="8">
      </div>
      <div class="form-row">
        <label>过期时间(分钟):</label>
        <input type="number" id="expire-minutes" min="0" value="60">
      </div>
    </section>

    <!-- 添加服务弹窗 -->
    <div class="modal" id="add-modal">
      <div class="modal-content">
        <h3>添加服务</h3>
        <div class="form-row">
          <label>名称:</label>
          <input type="text" id="new-service-name" placeholder="api">
        </div>
        <div class="form-row">
          <label>端口:</label>
          <input type="number" id="new-service-port" placeholder="3000">
        </div>
        <div class="form-row">
          <label>描述:</label>
          <input type="text" id="new-service-desc" placeholder="后端 API">
        </div>
        <div class="modal-actions">
          <button class="btn" onclick="hideAddService()">取消</button>
          <button class="btn btn-primary" onclick="addService()">添加</button>
        </div>
      </div>
    </div>
  </div>
  <script src="app.js"></script>
</body>
</html>
```

**Step 2: 创建样式文件**

```css
/* src/admin/ui/style.css */
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: #f5f7fa; min-height: 100vh; padding: 20px;
}
.container { max-width: 800px; margin: 0 auto; }
header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
h1 { font-size: 24px; color: #333; }
.status { color: #27ae60; font-weight: bold; }
.card { background: white; border-radius: 8px; padding: 20px; margin-bottom: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
h2 { font-size: 18px; color: #333; margin-bottom: 16px; border-bottom: 1px solid #eee; padding-bottom: 8px; }
.info-row { display: flex; align-items: center; padding: 10px 0; border-bottom: 1px solid #f5f5f5; }
.info-row label { width: 100px; color: #666; }
.info-row span { flex: 1; font-family: monospace; color: #333; }
.form-row { display: flex; align-items: center; padding: 10px 0; }
.form-row label { width: 140px; color: #666; }
.form-row input { padding: 8px 12px; border: 1px solid #ddd; border-radius: 4px; width: 200px; }
.btn { padding: 8px 16px; border: 1px solid #ddd; border-radius: 4px; background: white; cursor: pointer; }
.btn-small { padding: 4px 8px; font-size: 12px; margin-left: 8px; }
.btn-primary { background: #667eea; color: white; border-color: #667eea; }
.btn-primary:hover { background: #5a6fd6; }
.service-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
.service-table th, .service-table td { padding: 10px; text-align: left; border-bottom: 1px solid #eee; }
.service-table th { color: #666; font-weight: normal; }
.btn-delete { color: #e74c3c; background: none; border: none; cursor: pointer; }
.modal { display: none; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); align-items: center; justify-content: center; }
.modal.show { display: flex; }
.modal-content { background: white; padding: 24px; border-radius: 8px; width: 400px; }
.modal-content h3 { margin-bottom: 16px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
```

**Step 3: 创建前端脚本**

```javascript
// src/admin/ui/app.js
let state = { tunnel: {}, token: {}, services: [], config: {} };

async function fetchStatus() {
  const res = await fetch('/admin/api/status');
  state = await res.json();
  updateUI();
}

function updateUI() {
  document.getElementById('tunnel-url').textContent = state.tunnel.url || '-';
  document.getElementById('token-value').textContent = state.token.value || '-';
  document.getElementById('token-expire').textContent = state.token.expiresAt
    ? new Date(state.token.expiresAt).toLocaleString()
    : '永不过期';

  const tbody = document.getElementById('services-list');
  tbody.innerHTML = state.services.map(s => `
    <tr>
      <td>/${s.name}</td>
      <td>${s.port}</td>
      <td>${s.description || '-'}</td>
      <td><button class="btn-delete" onclick="deleteService('${s.name}')">删除</button></td>
    </tr>
  `).join('');

  if (state.config.auth) {
    document.getElementById('token-length').value = state.config.auth.tokenLength || 8;
    document.getElementById('expire-minutes').value = state.config.auth.expireMinutes || 60;
  }
}

async function refreshToken() {
  const res = await fetch('/admin/api/token/refresh', { method: 'POST' });
  const data = await res.json();
  state.token = { value: data.token, expiresAt: data.expiresAt };
  updateUI();
}

function copyUrl() {
  navigator.clipboard.writeText(state.tunnel.url);
}

function copyToken() {
  navigator.clipboard.writeText(state.token.value);
}

function showAddService() {
  document.getElementById('add-modal').classList.add('show');
}

function hideAddService() {
  document.getElementById('add-modal').classList.remove('show');
}

async function addService() {
  const service = {
    name: document.getElementById('new-service-name').value,
    port: parseInt(document.getElementById('new-service-port').value),
    description: document.getElementById('new-service-desc').value
  };
  await fetch('/admin/api/services', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(service)
  });
  hideAddService();
  fetchStatus();
}

async function deleteService(name) {
  await fetch(`/admin/api/services/${name}`, { method: 'DELETE' });
  fetchStatus();
}

// 初始化
fetchStatus();
setInterval(fetchStatus, 5000);
```

**Step 4: 提交**

```bash
git add src/admin/ui/
git commit -m "feat: add admin web UI"
```

---

## Task 10: 集成管理界面到服务器

**Files:**
- Modify: `src/server.js`

**Step 1: 更新服务器集成管理界面**

```javascript
// 在 src/server.js 中添加
const path = require('path');
const { createAdminRoutes } = require('./admin/routes');

// 在 start() 方法中，添加管理界面路由（在 tunnel 启动之前）
const adminApp = express();
adminApp.use(express.json());
adminApp.use(express.static(path.join(__dirname, 'admin/ui')));
adminApp.use('/', createAdminRoutes(this.config, this.tokenManager, this.tunnelManager));

// 启动管理界面服务器
const adminServer = await new Promise((resolve) => {
  const srv = adminApp.listen(this.config.admin.port, () => resolve(srv));
});
```

**Step 2: 提交**

```bash
git add src/server.js
git commit -m "feat: integrate admin UI into server"
```

---

## Task 11: 最终测试与完善

**Step 1: 本地测试**

```bash
# 1. 复制配置文件
cp config.example.json config.json

# 2. 启动一个测试服务
node -e "require('http').createServer((req,res)=>res.end('API OK')).listen(3000)" &

# 3. 启动 CloudTunnel
node src/index.js start

# 4. 访问管理界面
# 打开浏览器 http://localhost:9999
```

**Step 2: 添加 README.md**

```markdown
# CloudTunnel

将本地 Web 服务通过 Cloudflare Tunnel 映射到公网，支持 Token 认证。

## 安装

```bash
npm install
```

## 前置要求

安装 cloudflared: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/

## 使用

```bash
# 初始化配置
node src/index.js config init

# 启动
node src/index.js start

# 带参数启动
node src/index.js start --service api=3000 --service web=8080 --expire 30
```

## 功能

- 多本地服务代理
- Token 认证保护
- Web 管理界面
- QR 码分享
```

**Step 3: 最终提交**

```bash
git add README.md
git commit -m "docs: add README"
```

---

## 执行顺序总结

| Task | 描述 | 依赖 |
|------|------|------|
| 1 | 项目初始化 | - |
| 2 | CLI 入口 | 1 |
| 3 | Token 认证 | 1 |
| 4 | 代理路由 | 1 |
| 5 | Tunnel 管理 | 1 |
| 6 | 工具函数 | 1 |
| 7 | Express 服务器 | 2,3,4,5,6 |
| 8 | 管理 API | 1 |
| 9 | 管理 UI | 8 |
| 10 | 集成管理界面 | 7,9 |
| 11 | 测试与完善 | 10 |
