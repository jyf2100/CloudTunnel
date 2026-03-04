// src/tunnel/manager.js
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { parseTunnelUrl } = require('./parser');

function getCloudflaredPath() {
  // 优先使用本地 cloudflared.exe
  const localPath = path.join(process.cwd(), 'cloudflared.exe');
  if (fs.existsSync(localPath)) {
    return localPath;
  }
  return 'cloudflared'; // 使用系统 PATH 中的
}

class TunnelManager {
  constructor() {
    this.process = null;
    this.url = null;
    this.cloudflaredPath = getCloudflaredPath();
  }

  async checkInstalled() {
    return new Promise((resolve) => {
      const proc = spawn(this.cloudflaredPath, ['--version'], { shell: true });
      proc.on('error', () => resolve(false));
      proc.on('close', (code) => resolve(code === 0));
    });
  }

  async startQuickTunnel(localPort) {
    return new Promise((resolve, reject) => {
      this.process = spawn(this.cloudflaredPath, ['tunnel', '--url', `http://localhost:${localPort}`], {
        shell: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });

      let output = '';
      const timeout = setTimeout(() => {
        reject(new Error('Tunnel 启动超时'));
        this.process.kill();
      }, 30000);

      this.process.stdout.on('data', (data) => {
        output += data.toString();
        const url = parseTunnelUrl(output);
        if (url) {
          clearTimeout(timeout);
          this.url = url;
          resolve(url);
        }
      });

      this.process.stderr.on('data', (data) => {
        output += data.toString();
        const url = parseTunnelUrl(output);
        if (url) {
          clearTimeout(timeout);
          this.url = url;
          resolve(url);
        }
      });

      this.process.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });
  }

  stop() {
    if (this.process) {
      this.process.kill();
      this.process = null;
      this.url = null;
    }
  }
}

module.exports = { TunnelManager };
