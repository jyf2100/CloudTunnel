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

## CLI 命令

| 命令 | 说明 |
|------|------|
| `start` | 启动隧道服务 |
| `token` | 显示或刷新当前 Token |
| `config init` | 生成默认配置文件 |

## 功能

- 多本地服务代理
- Token 认证保护
- Web 管理界面
- QR 码分享
- 自动复制到剪贴板

## 配置

编辑 `config.json` 配置本地服务:

```json
{
  "services": [
    { "name": "api", "port": 3000, "description": "后端 API" },
    { "name": "web", "port": 8080, "description": "前端页面" }
  ],
  "auth": {
    "tokenLength": 8,
    "expireMinutes": 60
  }
}
```

## 许可证

MIT
