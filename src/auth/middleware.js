// src/auth/middleware.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function createAuthMiddleware(tokenManager, options = {}) {
  const loginPagePath = path.join(__dirname, 'login.html');
  let loginPage = fs.readFileSync(loginPagePath, 'utf-8');
  loginPage = loginPage.replace('{{TITLE}}', options.loginPageTitle || '安全访问验证');

  const SESSION_COOKIE = 'cloudtunnel_session';
  const sessions = new Set();

  return (req, res, next) => {
    // WebSocket 升级请求 - 通过 URL 参数认证
    const isWebSocket = req.headers.upgrade === 'websocket';

    // 排除认证相关路径
    if (req.path.startsWith('/__auth')) {
      if (req.path === '/__auth/login' && req.method === 'POST') {
        const token = req.body?.token || '';
        const result = tokenManager.verify(token);
        if (result.valid) {
          const sessionId = crypto.randomBytes(16).toString('hex');
          sessions.add(sessionId);
          res.cookie(SESSION_COOKIE, sessionId, {
            httpOnly: true,
            secure: false,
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

    // WebSocket 连接 - 通过 URL 参数 token 认证
    if (isWebSocket) {
      const urlToken = req.query.token;
      if (urlToken) {
        const result = tokenManager.verify(urlToken);
        if (result.valid) {
          const sessionId = crypto.randomBytes(16).toString('hex');
          sessions.add(sessionId);
          // 为 WebSocket 请求设置 session
          req.cookies = req.cookies || {};
          req.cookies[SESSION_COOKIE] = sessionId;
          return next();
        }
      }
      // WebSocket 认证失败 - 返回 426
      return res.status(426).json({ error: 'Upgrade Required', message: 'Invalid token for WebSocket' });
    }

    // 检查 session
    const sessionCookie = req.cookies?.[SESSION_COOKIE];
    if (sessionCookie && sessions.has(sessionCookie)) {
      return next();
    }

    // URL 参数 token 认证 (支持非 WebSocket 的 token 参数)
    const urlToken = req.query.token;
    if (urlToken) {
      const result = tokenManager.verify(urlToken);
      if (result.valid) {
        const sessionId = crypto.randomBytes(16).toString('hex');
        sessions.add(sessionId);
        res.cookie(SESSION_COOKIE, sessionId, {
          httpOnly: true,
          secure: false,
          maxAge: 24 * 60 * 60 * 1000
        });
        return next();
      }
    }

    // 未认证，显示登录页
    if (req.method === 'GET' && !req.xhr && !req.headers.accept?.includes('application/json')) {
      let page = loginPage.replace('{{ERROR}}', '');
      return res.status(401).send(page);
    }
    res.status(401).json({ error: 'Unauthorized' });
  };
}

module.exports = { createAuthMiddleware };
