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
