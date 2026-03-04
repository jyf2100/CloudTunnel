// src/admin/ui/app.js
let services = [];

// 获取所有服务状态
async function fetchServices() {
  try {
    const res = await fetch('/api/services');
    services = await res.json();
    updateUI();
  } catch (e) {
    console.error('获取服务列表失败:', e);
  }
}

// 更新 UI
function updateUI() {
  const container = document.getElementById('services-list');
  const noServices = document.getElementById('no-services');

  if (services.length === 0) {
    container.innerHTML = '';
    noServices.style.display = 'block';
    return;
  }

  noServices.style.display = 'none';
  container.innerHTML = services.map(s => {
    const isWS = s.type === 'ws' || s.type === 'websocket';
    const typeLabel = isWS ? '<span class="badge badge-ws">WebSocket</span>' : '<span class="badge badge-http">HTTP</span>';

    return `
    <div class="service-card">
      <div class="service-header">
        <div>
          <span class="service-name">${s.name}</span>
          <span class="service-port">: ${s.port}</span>
          ${typeLabel}
        </div>
        <button class="btn btn-small btn-danger" onclick="deleteService('${s.name}')">删除</button>
      </div>
      <div class="service-info">
        <label>URL:</label>
        <span class="value url">${s.url || '启动中...'}</span>
        <button class="btn btn-small" onclick="copyText('${s.url}')">复制</button>
      </div>
      <div class="service-info">
        <label>Token:</label>
        <span class="value">${s.token || '-'}</span>
        <button class="btn btn-small" onclick="copyText('${s.token}')">复制</button>
      </div>
      <div class="service-info">
        <label>过期:</label>
        <span class="value">${s.expiresAt ? formatTime(s.expiresAt) : '永不过期'}</span>
        <button class="btn btn-small btn-primary" onclick="refreshToken('${s.name}')">刷新</button>
      </div>
      ${s.description ? `<div class="service-info"><label>描述:</label><span class="value">${s.description}</span></div>` : ''}
    </div>
  `}).join('');
}

// 格式化时间
function formatTime(timestamp) {
  if (!timestamp) return '-';
  const date = new Date(timestamp);
  return date.toLocaleString();
}

// 添加服务
async function addService() {
  const name = document.getElementById('new-service-name').value.trim();
  const port = document.getElementById('new-service-port').value;
  const type = document.getElementById('new-service-type').value;
  const desc = document.getElementById('new-service-desc').value.trim();

  if (!name || !port) {
    showToast('请填写服务名称和端口', 'error');
    return;
  }

  try {
    const res = await fetch('/api/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, port: parseInt(port), type, description: desc })
    });
    const data = await res.json();

    if (data.success) {
      showToast(`服务 ${name} 已启动`, 'success');
      // 清空表单
      document.getElementById('new-service-name').value = '';
      document.getElementById('new-service-port').value = '';
      document.getElementById('new-service-desc').value = '';
      fetchServices();
    } else {
      showToast(data.message || '添加失败', 'error');
    }
  } catch (e) {
    showToast('添加服务失败', 'error');
  }
}

// 删除服务
async function deleteService(name) {
  if (!confirm(`确定要删除服务 ${name} 吗？`)) return;

  try {
    const res = await fetch(`/api/services/${name}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast(`服务 ${name} 已删除`, 'success');
      fetchServices();
    } else {
      showToast(data.message || '删除失败', 'error');
    }
  } catch (e) {
    showToast('删除服务失败', 'error');
  }
}

// 刷新 Token
async function refreshToken(name) {
  try {
    const res = await fetch(`/api/services/${name}/token`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast(`Token 已刷新: ${data.token}`, 'success');
      fetchServices();
    } else {
      showToast(data.message || '刷新失败', 'error');
    }
  } catch (e) {
    showToast('刷新 Token 失败', 'error');
  }
}

// 复制文本
function copyText(text) {
  if (!text) return;
  navigator.clipboard.writeText(text).then(() => {
    showToast('已复制到剪贴板', 'success');
  }).catch(() => {
    showToast('复制失败', 'error');
  });
}

// 显示提示
function showToast(message, type = 'success') {
  // 移除旧的 toast
  const oldToast = document.querySelector('.toast');
  if (oldToast) oldToast.remove();

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  // 显示
  setTimeout(() => toast.classList.add('show'), 10);

  // 3秒后消失
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// 初始化
fetchServices();
// 每5秒刷新一次
setInterval(fetchServices, 5000);
