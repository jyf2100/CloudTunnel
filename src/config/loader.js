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
