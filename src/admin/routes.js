// src/admin/routes.js
const express = require('express');

function createAdminRoutes(config, tokenManager, tunnelManager, server) {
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
    res.json({ success: true, services: config.services, message: '配置已更新，重启服务后生效' });
  });

  // 添加服务
  router.post('/api/services', (req, res) => {
    const service = {
      name: req.body.name,
      port: parseInt(req.body.port),
      description: req.body.description || req.body.name
    };

    // 使用服务器的动态添加方法
    if (server && server.addService) {
      const added = server.addService(service);
      if (added) {
        res.json({ success: true, services: config.services, message: `服务 /${service.name} 已添加` });
      } else {
        res.status(400).json({ success: false, message: `服务 /${service.name} 已存在` });
      }
    } else {
      config.services.push(service);
      res.json({ success: true, services: config.services, message: '服务已添加，重启后生效' });
    }
  });

  // 删除服务
  router.delete('/api/services/:name', (req, res) => {
    const name = req.params.name;

    if (server && server.removeService) {
      const removed = server.removeService(name);
      res.json({ success: removed, services: config.services, message: removed ? '服务已移除' : '服务不存在' });
    } else {
      const idx = config.services.findIndex(s => s.name === name);
      if (idx >= 0) {
        config.services.splice(idx, 1);
      }
      res.json({ success: true, services: config.services });
    }
  });

  return router;
}

module.exports = { createAdminRoutes };
