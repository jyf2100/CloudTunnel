#!/usr/bin/env node

const { program } = require('commander');
const { loadConfig, mergeCliOptions, DEFAULT_CONFIG } = require('./config/loader');
const { CloudTunnelServer } = require('./server');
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
  .action(async (options) => {
    let config = loadConfig();
    config = mergeCliOptions(config, options);
    const server = new CloudTunnelServer(config);
    await server.start();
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
