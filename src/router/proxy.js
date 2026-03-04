// src/router/proxy.js
const { createProxyMiddleware } = require('http-proxy-middleware');

function createProxyRouter(services) {
  const routers = {};

  services.forEach(service => {
    const routePath = `/${service.name}`;
    const isWebSocket = service.type === 'ws' || service.type === 'websocket';

    routers[routePath] = createProxyMiddleware({
      target: `http://localhost:${service.port}`,
      changeOrigin: true,
      pathRewrite: { [`^${routePath}`]: '' },
      // 启用 WebSocket 支持
      ws: true,
      // WebSocket 配置
      ...(isWebSocket && {
        headers: {
          'Upgrade': 'websocket',
          'Connection': 'Upgrade'
        }
      }),
      onError: (err, req, res) => {
        // WebSocket 错误处理
        if (res.writeHead && !res.headersSent) {
          res.status(502).send(`
            <html><body style="font-family:sans-serif;text-align:center;padding:50px;">
              <h1>502 - 服务不可达</h1>
              <p>本地服务 <strong>${service.name}</strong> (端口 ${service.port}) 未启动</p>
              ${isWebSocket ? '<p><small>WebSocket 服务</small></p>' : ''}
            </body></html>
          `);
        }
      }
    });
  });

  return routers;
}

module.exports = { createProxyRouter };
