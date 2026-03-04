# CloudTunnel 设计文档

## 概述

CloudTunnel 是一个将本地 Web 服务通过 Cloudflare Tunnel 映射到公网的工具，支持 Token 认证和 Web 管理界面。

### 核心功能

- 多本地服务代理，自动路由（`/api` → 3000, `/web` → 8080）
- Token 认证，自定义登录页
- Token 重启失效 + 可选过期时间
- Web 管理界面配置
- 支持 Quick Tunnel（零配置）和 Named Tunnel（固定域名）
- 多种 Token 分发方式：控制台、剪贴板、二维码

## 技术栈

- **运行时**: Node.js 20.x LTS
- **框架**: Express 4.18.x
- **CLI**: Commander 11.x
- **代理**: http-proxy-middleware 2.x
- **二维码**: qrcode-terminal
- **剪贴板**: clipboardy

## 架构

```
┌─────────────────────────────────────────────────────────────┐
│                      远程用户                                │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│              Cloudflare Tunnel (公网)                       │
│         https://xxx.trycloudflare.com                       │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│              CloudTunnel (本地 Node.js)                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ Token 认证层  │  │  路由层      │  │  配置管理    │      │
│  │ (登录页/验证) │  │ /api → 3000  │  │  + CLI参数   │      │
│  └──────────────┘  │ /web → 8080  │  └──────────────┘      │
│                    └──────────────┘                         │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│              本地 Web 服务                                   │
│         localhost:3000, localhost:8080, ...                 │
└─────────────────────────────────────────────────────────────┘
```

## 组件设计

### 1. Tunnel Manager (`src/tunnel/`)

管理 cloudflared 进程的生命周期：

- 检测 cloudflared 是否安装
- 启动/停止/重启 tunnel
- 解析 tunnel 输出获取公网 URL
- 支持 Quick Tunnel 和 Named Tunnel 两种模式

### 2. Auth Module (`src/auth/`)

Token 认证系统：

- **Token 生成**: 使用 `crypto.randomBytes()` 生成安全随机 token
- **Token 验证**: 检查 token 是否匹配、是否过期
- **Session 管理**: Cookie-based session，`HttpOnly + Secure`
- **登录页面**: 自定义 HTML 表单，可配置标题

### 3. Router (`src/router/`)

请求代理和路由：

- 根据路径前缀路由到不同本地服务
- 使用 `http-proxy-middleware` 进行代理
- 处理代理错误（服务不可达返回 502）

### 4. Config (`src/config/`)

配置管理：

- 加载 JSON 配置文件
- 合并 CLI 参数
- 配置校验和默认值

### 5. Admin UI (`src/admin/`)

Web 管理界面：

- 服务配置管理（增删改）
- Token 管理（查看、刷新、设置过期）
- 隧道设置切换
- 本地访问，端口 9999

## 配置文件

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

## CLI 命令

```bash
# 启动服务
cloudtunnel start
cloudtunnel start --service api=3000 --service web=8080
cloudtunnel start --tunnel quick
cloudtunnel start --tunnel named --tunnel-id my-tunnel
cloudtunnel start --expire 30

# Token 管理
cloudtunnel token              # 显示当前 token
cloudtunnel token --refresh    # 刷新 token

# 配置
cloudtunnel config init        # 生成默认配置
cloudtunnel config show        # 显示当前配置
```

## 认证流程

```
请求进入
    │
    ▼
检查 Session Cookie ──有效──► 放行到路由层
    │
   无效
    │
    ▼
显示登录页 ◄─────────────┐
    │                    │
    │ 用户输入 Token     │ 验证失败
    ▼                    │
验证 Token ──失败────────┘
    │
   成功
    │
    ▼
设置 Cookie ──► 放行到路由层
```

## 项目结构

```
cloudtunnel/
├── package.json
├── src/
│   ├── index.js              # 入口，CLI 命令解析
│   ├── server.js             # Express 主服务
│   ├── tunnel/
│   │   ├── manager.js        # cloudflared 进程管理
│   │   └── parser.js         # 解析 tunnel URL
│   ├── auth/
│   │   ├── token.js          # Token 生成/验证
│   │   ├── middleware.js     # 认证中间件
│   │   └── login.html        # 登录页面
│   ├── router/
│   │   └── proxy.js          # 请求代理
│   ├── config/
│   │   ├── loader.js         # 配置加载
│   │   └── schema.js         # 配置校验
│   ├── admin/
│   │   ├── routes.js         # 管理接口 API
│   │   └── ui/               # 管理界面
│   └── utils/
│       ├── logger.js         # 日志输出
│       ├── clipboard.js      # 剪贴板
│       └── qrcode.js         # 二维码
├── config.example.json
└── README.md
```

## 错误处理

| 场景 | 处理 |
|------|------|
| cloudflared 未安装 | 提示安装命令，退出 |
| cloudflared 启动失败 | 重试 3 次后退出 |
| 本地服务不可达 | 返回 502 页面 |
| Token 过期 | 重定向登录页并提示 |
| 端口被占用 | 提示更换端口 |
| 配置文件错误 | 使用默认配置 |

## 依赖

```json
{
  "dependencies": {
    "express": "^4.18.2",
    "commander": "^11.1.0",
    "http-proxy-middleware": "^2.0.6",
    "qrcode-terminal": "^0.12.0",
    "clipboardy": "^3.0.0"
  }
}
```
