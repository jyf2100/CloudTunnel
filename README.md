# CloudTunnel

将本地 Web 服务通过 Cloudflare Tunnel 映射到公网，支持 Token 认证、WebSocket 协议和 Web 管理界面。

## 特性

- **独立服务隔离** - 每个服务拥有独立的公网 URL 和 Token
- **多协议支持** - 支持 HTTP 和 WebSocket 两种服务类型
- **Token 认证** - 安全的访问控制，支持自定义过期时间
- **Web 管理面板** - 可视化管理服务，实时查看状态
- **一键复制** - URL 和 Token 自动复制到剪贴板
- **QR 码分享** - 终端显示 QR 码，方便移动设备访问

## 安装

### 1. 安装依赖

```bash
npm install
```

### 2. 安装 cloudflared

CloudTunnel 依赖 Cloudflare Tunnel，请先安装 cloudflared：

- **Windows**: 下载 [cloudflared.exe](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) 并放入项目目录
- **macOS**: `brew install cloudflared`
- **Linux**:
  ```bash
  curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -o cloudflared
  chmod +x cloudflared
  sudo mv cloudflared /usr/local/bin/
  ```

## 快速开始

### 初始化配置

```bash
node src/index.js config init
```

这会生成 `config.json` 配置文件。

### 启动服务

```bash
node src/index.js start
```

启动后会显示类似以下信息：

```
╭─────────────────────────────────────────────────────────────╮
│  🚀 CloudTunnel 启动成功                                    │
├─────────────────────────────────────────────────────────────┤
│  🖥️  管理面板: http://localhost:9997                        │
│                                                             │
│  📦 api (端口 3000) [HTTP]
│     URL: https://random-name.trycloudflare.com
│     Token: a1b2c3d4
│                                                             │
│  📦 ws-service (端口 8080) [WS]
│     URL: https://another-name.trycloudflare.com
│     Token: e5f6g7h8
│                                                             │
╰─────────────────────────────────────────────────────────────╯
```

## Web 管理面板

访问 `http://localhost:9997` 打开管理面板，可以：

- **查看服务状态** - URL、Token、过期时间
- **添加新服务** - 支持 HTTP 和 WebSocket 类型
- **删除服务** - 停止并移除服务
- **刷新 Token** - 重新生成 Token
- **一键复制** - 复制 URL 或 Token 到剪贴板

## 使用方式

### HTTP 服务

1. 首次访问会显示登录页面
2. 输入控制台显示的 Token
3. 认证通过后跳转到目标服务
4. 后续访问通过 Cookie 保持会话（24小时有效）

### WebSocket 服务

WebSocket 服务需要在 URL 中携带 Token 参数：

```javascript
// 浏览器 WebSocket 连接
const ws = new WebSocket('wss://your-tunnel.trycloudflare.com/ws?token=YOUR_TOKEN');

// Node.js WebSocket 连接
const WebSocket = require('ws');
const ws = new WebSocket('wss://your-tunnel.trycloudflare.com/ws?token=YOUR_TOKEN');
```

**注意**：
- Token 必须作为 URL 查询参数 `?token=xxx` 传递
- 直接浏览器访问 WebSocket URL 会显示提示页面

## CLI 命令

| 命令 | 说明 |
|------|------|
| `start` | 启动隧道服务 |
| `start --service name=port` | 启动时添加服务 |
| `start --expire 30` | 启动时设置 Token 过期时间（分钟） |
| `token` | 显示当前所有服务的 Token |
| `token --refresh` | 刷新所有 Token |
| `config init` | 生成默认配置文件 |

### 启动参数

```bash
# 添加多个服务
node src/index.js start --service api=3000 --service web=8080

# 设置 Token 30 分钟过期
node src/index.js start --expire 30

# 组合使用
node src/index.js start --service api=3000 --service ws=8080:ws --expire 60
```

## 配置文件

编辑 `config.json` 配置本地服务：

```json
{
  "admin": {
    "port": 9997
  },
  "services": [
    {
      "name": "api",
      "port": 3000,
      "type": "http",
      "description": "后端 API 服务"
    },
    {
      "name": "ws-chat",
      "port": 8080,
      "type": "ws",
      "description": "WebSocket 聊天服务"
    }
  ],
  "auth": {
    "tokenLength": 8,
    "expireMinutes": 60
  }
}
```

### 配置说明

| 字段 | 类型 | 说明 |
|------|------|------|
| `admin.port` | number | 管理面板端口，默认 9997 |
| `services[].name` | string | 服务名称（仅字母数字下划线横线） |
| `services[].port` | number | 本地服务端口 |
| `services[].type` | string | 服务类型：`http` 或 `ws` |
| `services[].description` | string | 服务描述（可选） |
| `auth.tokenLength` | number | Token 长度，默认 8 |
| `auth.expireMinutes` | number | Token 过期时间（分钟），0 表示永不过期 |

## API 接口

管理面板提供以下 API：

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/services` | GET | 获取所有服务状态 |
| `/api/services` | POST | 添加新服务 |
| `/api/services/:name` | DELETE | 删除服务 |
| `/api/services/:name/token` | POST | 刷新服务 Token |
| `/api/config` | GET | 获取当前配置 |

### 添加服务示例

```bash
curl -X POST http://localhost:9997/api/services \
  -H "Content-Type: application/json" \
  -d '{"name":"new-service","port":4000,"type":"http","description":"新服务"}'
```

## 常见问题

### Q: 启动后无法访问？

Cloudflare Tunnel 需要约 30-60 秒建立连接，请稍等片刻后再尝试访问。

### Q: WebSocket 连接失败？

1. 确保服务类型设置为 `ws`
2. 确保 URL 中携带了 `?token=xxx` 参数
3. 使用 `wss://` 协议（不是 `ws://`）

### Q: 如何查看日志？

服务运行时会在控制台输出日志，包括：
- 认证成功/失败记录
- WebSocket 连接状态
- 服务启动/停止信息

### Q: Token 过期了怎么办？

1. 访问管理面板 `/api/services` 查看 Token
2. 或在管理面板点击"刷新"按钮生成新 Token
3. 或使用命令 `node src/index.js token --refresh`

## 技术栈

- Node.js 20.x LTS
- Express.js - Web 框架
- http-proxy-middleware - HTTP 代理
- ws - WebSocket 支持
- cloudflared - Cloudflare Tunnel 客户端

## 许可证

MIT
