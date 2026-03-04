// src/server.js
const express = require('express');
const http = require('http');
const path = require('path');
const cookieParser = require('cookie-parser');
const { TokenManager } = require('./auth/token');
const { createAuthMiddleware } = require('./auth/middleware');
const { createProxyRouter } = require('./router/proxy');
const { TunnelManager } = require('./tunnel/manager');

// 单个服务实例
class ServiceInstance {
  constructor(service, authConfig) {
    this.service = service;
    this.authConfig = authConfig;
    this.tokenManager = new TokenManager(authConfig);
    this.tunnelManager = new TunnelManager();
    this.url = null;
    this.token = null;
    this.server = null;
    this.port = null;
  }

  async start() {
    const isWebSocket = this.service.type === 'ws' || this.service.type === 'websocket';

    // 生成 Token
    this.token = this.tokenManager.generate();

    if (isWebSocket) {
      // WebSocket 服务：使用原生 HTTP Server 处理 upgrade 事件
      await this._startWebSocketServer();
    } else {
      // HTTP 服务：使用 Express + 中间件
      await this._startHttpServer();
    }

    // 启动 Tunnel
    const installed = await this.tunnelManager.checkInstalled();
    if (!installed) {
      throw new Error('cloudflared 未安装');
    }

    this.url = await this.tunnelManager.startQuickTunnel(this.port);

    return { url: this.url, token: this.token };
  }

  async _startHttpServer() {
    const app = express();
    app.use(express.urlencoded({ extended: true }));
    app.use(cookieParser());
    app.use(express.json());

    const authMiddleware = createAuthMiddleware(this.tokenManager, this.authConfig);
    app.post('/__auth/login', authMiddleware);

    const proxyRouter = createProxyRouter([this.service]);
    app.use('/', authMiddleware, ...Object.values(proxyRouter));

    app.get('/', authMiddleware, (req, res) => res.redirect('/'));

    this.server = app.listen(0);
    this.port = this.server.address().port;
  }

  async _startWebSocketServer() {
    const self = this;

    // 创建简单的 Express 应用处理 HTTP 请求
    const app = express();

    // HTTP 请求返回提示页面
    app.get('*', (req, res) => {
      res.send(`
        <!DOCTYPE html>
        <html>
        <head><title>WebSocket Service</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:50px;background:#f5f7fa;">
          <div style="background:white;padding:40px;border-radius:12px;max-width:400px;margin:0 auto;box-shadow:0 2px 10px rgba(0,0,0,0.1)">
            <h1 style="color:#333;margin-bottom:16px">🔌 WebSocket 服务</h1>
            <p style="color:#666">此服务仅支持 WebSocket 连接</p>
            <p style="color:#999;font-size:12px;margin-top:20px">使用 wss:// 连接并在 URL 中携带 token 参数</p>
          </div>
        </body>
        </html>
      `);
    });

    // 创建 HTTP 服务器
    this.server = http.createServer(app);

    // 监听 WebSocket upgrade 事件
    this.server.on('upgrade', (req, socket, head) => {
      const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
      const token = parsedUrl.searchParams.get('token');

      // 验证 token
      const result = self.tokenManager.verify(token);
      if (!result.valid) {
        console.log(`❌ WebSocket 认证失败: ${result.reason}`);
        socket.write('HTTP/1.1 401 Unauthorized\r\nContent-Type: application/json\r\n\r\n{"error":"Invalid token"}');
        socket.destroy();
        return;
      }

      console.log(`✅ WebSocket 认证成功，代理到端口 ${self.service.port}`);

      // 构建代理请求
      const options = {
        hostname: 'localhost',
        port: self.service.port,
        path: parsedUrl.pathname + parsedUrl.search,
        method: req.method,
        headers: {
          ...req.headers,
          host: `localhost:${self.service.port}`
        }
      };

      // 发起代理请求
      const proxyReq = http.request(options, (proxyRes) => {
        proxyRes.on('end', () => {
          // 响应结束
        });
      });

      proxyReq.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
        // 转发 101 响应
        let responseHeaders = '';
        for (const [key, value] of Object.entries(proxyRes.headers)) {
          responseHeaders += `${key}: ${value}\r\n`;
        }

        socket.write(`HTTP/1.1 101 Switching Protocols\r\n${responseHeaders}\r\n`);

        // 双向数据转发
        proxySocket.on('data', (chunk) => socket.write(chunk));
        socket.on('data', (chunk) => proxySocket.write(chunk));

        proxySocket.on('close', () => socket.destroy());
        socket.on('close', () => proxySocket.destroy());

        proxySocket.on('error', (err) => {
          console.error('代理 socket 错误:', err.message);
          socket.destroy();
        });
        socket.on('error', (err) => {
          console.error('客户端 socket 错误:', err.message);
          proxySocket.destroy();
        });
      });

      proxyReq.on('error', (err) => {
        console.error('代理请求错误:', err.message);
        socket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
        socket.destroy();
      });

      // 发送 upgrade 请求头
      proxyReq.end();

      // 如果有数据，转发
      if (head && head.length > 0) {
        proxyReq.write(head);
      }
    });

    // 启动服务器
    await new Promise((resolve) => {
      this.server.listen(0, () => {
        this.port = this.server.address().port;
        resolve();
      });
    });
  }

  stop() {
    this.tunnelManager.stop();
    if (this.server) {
      this.server.close();
    }
  }

  refreshToken() {
    this.token = this.tokenManager.refresh();
    return this.token;
  }

  getStatus() {
    const tokenInfo = this.tokenManager.get();
    return {
      name: this.service.name,
      port: this.service.port,
      type: this.service.type || 'http',
      description: this.service.description,
      url: this.url,
      token: tokenInfo.token,
      expiresAt: tokenInfo.expiresAt
    };
  }
}

// 主服务器（管理界面）
class CloudTunnelServer {
  constructor(config) {
    this.config = config;
    this.serviceInstances = new Map();
    this.adminApp = express();
  }

  async start() {
    this.adminApp.use(express.json());
    this.adminApp.use(express.static(path.join(__dirname, 'admin/ui')));
    this.adminApp.use('/', this._createAdminRoutes());

    await new Promise((resolve) => {
      this.adminApp.listen(this.config.admin.port, () => {
        console.log(`管理界面已启动: http://localhost:${this.config.admin.port}`);
        resolve();
      });
    });

    for (const service of this.config.services) {
      await this.addService(service);
    }

    this._printStartupBanner();
    process.on('SIGINT', () => this.stop());
    process.on('SIGTERM', () => this.stop());
  }

  async addService(service) {
    if (this.serviceInstances.has(service.name)) {
      return { success: false, message: `服务 ${service.name} 已存在` };
    }

    try {
      const instance = new ServiceInstance(service, this.config.auth);
      const { url, token } = await instance.start();
      this.serviceInstances.set(service.name, instance);

      const typeLabel = (service.type || 'http').toUpperCase();
      console.log(`✅ 服务 ${service.name} [${typeLabel}] 已启动:`);
      console.log(`   URL: ${url}`);
      console.log(`   Token: ${token}`);

      return { success: true, url, token };
    } catch (err) {
      console.error(`❌ 服务 ${service.name} 启动失败:`, err.message);
      return { success: false, message: err.message };
    }
  }

  async removeService(name) {
    const instance = this.serviceInstances.get(name);
    if (!instance) {
      return { success: false, message: `服务 ${name} 不存在` };
    }
    instance.stop();
    this.serviceInstances.delete(name);
    console.log(`🗑️ 服务 ${name} 已停止`);
    return { success: true };
  }

  refreshToken(name) {
    const instance = this.serviceInstances.get(name);
    if (!instance) return null;
    return instance.refreshToken();
  }

  getAllServices() {
    return Array.from(this.serviceInstances.values()).map(i => i.getStatus());
  }

  _createAdminRoutes() {
    const router = express.Router();

    router.get('/api/services', (req, res) => res.json(this.getAllServices()));

    router.post('/api/services', async (req, res) => {
      const service = {
        name: req.body.name,
        port: parseInt(req.body.port),
        type: req.body.type || 'http',
        description: req.body.description || req.body.name
      };

      if (!/^[a-zA-Z0-9_-]+$/.test(service.name)) {
        return res.status(400).json({ success: false, message: '服务名称格式错误' });
      }

      const result = await this.addService(service);
      if (result.success) this.config.services.push(service);
      res.json(result);
    });

    router.delete('/api/services/:name', (req, res) => {
      const name = req.params.name;
      const result = this.removeService(name);
      const idx = this.config.services.findIndex(s => s.name === name);
      if (idx >= 0) this.config.services.splice(idx, 1);
      res.json(result);
    });

    router.post('/api/services/:name/token', (req, res) => {
      const name = req.params.name;
      const newToken = this.refreshToken(name);
      if (newToken) {
        const instance = this.serviceInstances.get(name);
        res.json({ success: true, token: newToken, expiresAt: instance.tokenManager.expiresAt });
      } else {
        res.status(404).json({ success: false, message: '服务不存在' });
      }
    });

    router.get('/api/config', (req, res) => res.json(this.config));

    return router;
  }

  _printStartupBanner() {
    const services = this.getAllServices();
    console.log('\n');
    console.log('╭─────────────────────────────────────────────────────────────╮');
    console.log('│  🚀 CloudTunnel 启动成功                                    │');
    console.log('├─────────────────────────────────────────────────────────────┤');
    console.log(`│  🖥️  管理面板: http://localhost:${this.config.admin.port}                        │`);
    console.log('│                                                             │');

    for (const svc of services) {
      const typeLabel = (svc.type || 'http').toUpperCase();
      console.log(`│  📦 ${svc.name} (端口 ${svc.port}) [${typeLabel}]`);
      console.log(`│     URL: ${svc.url}`);
      console.log(`│     Token: ${svc.token}`);
      console.log('│                                                             │');
    }

    console.log('╰─────────────────────────────────────────────────────────────╯');
    console.log('\n');
  }

  stop() {
    for (const [, instance] of this.serviceInstances) {
      instance.stop();
    }
    console.log('\n👋 CloudTunnel 已停止');
    process.exit(0);
  }
}

module.exports = { CloudTunnelServer };
