/* ============================================================
   班级积分系统 v4.0 — 前端共享库 common.js（纯原生 JS，无依赖）
   所有页面通过 <script src="/assets/common.js"></script> 引入
   （/admin 下用 ../assets/common.js）
   ============================================================ */
(function () {
  'use strict';
  const CP = {};
  window.CP = CP;

  CP.API = '/api';
  const LS_DEVICE = 'cp_device_token';
  const LS_DEVICE_UUID = 'cp_device_uuid';
  const LS_ADMIN = 'admin_token';
  const LS_READ_MAX = 'cp_read_ann_max';
  const LS_READ_SET = 'cp_read_ann_set';
  const LS_STYLE = 'cp_style';

  /* ---------- 基础工具 ---------- */
  CP.uuid = function () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  };

  CP.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  CP.qs = function (name) {
    return new URLSearchParams(location.search).get(name);
  };

  // cyrb53 哈希（用于设备指纹）
  function hash53(str, seed = 2507) {
    let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (let i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(13, '0');
  }

  CP.fmtTime = function (ms, withSec) {
    if (!ms && ms !== 0) return '';
    const d = new Date(Number(ms));
    if (isNaN(d)) return '';
    const p = n => String(n).padStart(2, '0');
    let s = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    if (withSec) s += `:${p(d.getSeconds())}`;
    return s;
  };
  CP.fmtDate = function (ms) {
    if (!ms && ms !== 0) return '';
    const d = new Date(Number(ms)), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };

  /* ---------- 本地存储 ---------- */
  CP.getDeviceToken = () => { try { return localStorage.getItem(LS_DEVICE) || ''; } catch (e) { return ''; } };
  CP.setDeviceToken = t => { try { localStorage.setItem(LS_DEVICE, t); } catch (e) {} };
  CP.clearDeviceToken = () => { try { localStorage.removeItem(LS_DEVICE); } catch (e) {} };
  CP.getAdminToken = () => { try { return localStorage.getItem(LS_ADMIN) || ''; } catch (e) { return ''; } };
  CP.setAdminToken = t => { try { localStorage.setItem(LS_ADMIN, t); } catch (e) {} };
  CP.clearAdminToken = () => { try { localStorage.removeItem(LS_ADMIN); } catch (e) {} };

  CP.getDeviceUUID = function () {
    let u = '';
    try { u = localStorage.getItem(LS_DEVICE_UUID) || ''; } catch (e) {}
    if (!u) { u = CP.uuid(); try { localStorage.setItem(LS_DEVICE_UUID, u); } catch (e) {} }
    return u;
  };

  /* ---------- 设备指纹（canvas/webgl/屏幕/时区/语言/字体） ---------- */
  CP.deviceFingerprint = async function () {
    const parts = [
      screen.width, screen.height, screen.availWidth, screen.availHeight,
      screen.colorDepth, new Date().getTimezoneOffset(),
      navigator.language, (navigator.languages || []).join(','),
      navigator.hardwareConcurrency || 0, navigator.platform || '',
      navigator.maxTouchPoints || 0, (navigator.userAgentData && navigator.userAgentData.mobile) ? 1 : 0
    ];
    // canvas
    try {
      const c = document.createElement('canvas'); c.width = 240; c.height = 72;
      const ctx = c.getContext('2d');
      ctx.textBaseline = 'top'; ctx.font = "16px 'Arial'";
      ctx.fillStyle = '#f60'; ctx.fillRect(8, 8, 70, 30);
      ctx.fillStyle = '#069'; ctx.fillText('班级积分·points 2507', 12, 18);
      ctx.fillStyle = 'rgba(102,204,0,0.7)'; ctx.fillText('指纹▱Δ⚡', 26, 40);
      parts.push(c.toDataURL());
      const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) parts.push(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL), gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
      }
    } catch (e) {}
    // 字体探测
    try {
      const fonts = ['Arial', 'Calibri', 'Consolas', 'Courier New', 'Helvetica', 'Segoe UI', 'SimSun', 'Microsoft YaHei', 'PingFang SC', 'Songti SC'];
      const probe = document.createElement('span');
      probe.style.cssText = 'position:absolute;left:-9999px;visibility:hidden;font-size:72px';
      probe.textContent = 'mmmmmmmmmmlliΔ积';
      document.body.appendChild(probe);
      const base = {};
      ['monospace', 'sans-serif', 'serif'].forEach(f => { probe.style.fontFamily = f; base[f] = probe.offsetWidth; });
      const hit = [];
      fonts.forEach(f => {
        ['monospace', 'sans-serif', 'serif'].forEach(fam => {
          probe.style.fontFamily = `'${f}',${fam}`;
          if (probe.offsetWidth !== base[fam]) hit.push(f);
        });
      });
      document.body.removeChild(probe);
      parts.push(hit.sort().join(','));
    } catch (e) {}
    return hash53(parts.join('|'));
  };

  CP.defaultDeviceName = function () {
    const ua = navigator.userAgent;
    let os = '未知设备';
    if (/Windows NT 10/.test(ua)) os = 'Windows';
    else if (/Android/.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iOS/.test(ua)) os = 'iOS';
    else if (/Mac OS X/.test(ua)) os = 'macOS';
    else if (/Linux/.test(ua)) os = 'Linux';
    let br = '浏览器';
    if (/Edg\//.test(ua)) br = 'Edge';
    else if (/Chrome\//.test(ua)) br = 'Chrome';
    else if (/Firefox\//.test(ua)) br = 'Firefox';
    else if (/Safari\//.test(ua)) br = 'Safari';
    return `${os} · ${br}`;
  };

  /* ---------- 网络错误 ---------- */
  class ApiError extends Error {
    constructor(msg, status, data) { super(msg); this.name = 'ApiError'; this.status = status; this.data = data || {}; }
  }
  class NetworkError extends Error {
    constructor(msg) { super(msg || '网络连接失败'); this.name = 'NetworkError'; }
  }
  CP.ApiError = ApiError;
  CP.NetworkError = NetworkError;

  // 统一的失败提示：网络错误 → 固定文案
  CP.failToast = function (e, prefix) {
    if (e instanceof NetworkError) { CP.toast('操作失败，请检查网络连接', 'error'); return; }
    CP.toast((prefix ? prefix + '：' : '') + (e && e.message ? e.message : '操作失败'), 'error');
  };

  function authHeaders(extra) {
    const h = Object.assign({}, extra || {});
    const at = CP.getAdminToken(); if (at) h['Authorization'] = 'Bearer ' + at;
    const dt = CP.getDeviceToken(); if (dt) h['X-Device-Token'] = dt;
    return h;
  }

  // XHR 封装（支持上传进度）
  function xhrSend(method, url, body, headers, onProgress, timeoutMs) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open(method, url, true);
      x.timeout = timeoutMs || 15000;
      Object.entries(headers).forEach(([k, v]) => x.setRequestHeader(k, v));
      x.upload.onprogress = e => { if (onProgress && e.lengthComputable) onProgress(e.loaded, e.total); };
      x.onload = () => {
        let data = {};
        try { data = JSON.parse(x.responseText); } catch (e) { data = {}; }
        resolve({ status: x.status, data });
      };
      x.onerror = () => reject(new NetworkError());
      x.ontimeout = () => reject(new NetworkError('请求超时'));
      x.send(body);
    });
  }

  /* ---------- API 调用 ----------
     CP.api('/students')                      GET JSON
     CP.api('/announcements', {method:'POST', body:{...}})
     CP.api('/upload', {method:'POST', body:formData, onProgress:(l,t)=>{}})
     CP.api('/export/records', {raw:true})    返回 {status, data:text} */
  CP.api = async function (path, opts) {
    opts = opts || {};
    const method = (opts.method || 'GET').toUpperCase();
    const url = (opts.absolute || CP.API) + path;
    const headers = authHeaders(opts.headers);
    if (opts.noDeviceToken) delete headers['X-Device-Token'];
    if (opts.noStaffToken) delete headers['Authorization'];
    let body = null;
    if (opts.body instanceof FormData) {
      body = opts.body; // 浏览器自动设置 multipart boundary
    } else if (opts.body != null) {
      body = JSON.stringify(opts.body);
      headers['Content-Type'] = 'application/json';
    }
    const timeoutMs = opts.timeoutMs || 15000;
    let abortCtrl = null;
    const fetchSignal = opts.signal || (() => {
      abortCtrl = new AbortController();
      const t = setTimeout(() => abortCtrl.abort(), timeoutMs);
      abortCtrl.signal.addEventListener('abort', () => clearTimeout(t));
      return abortCtrl.signal;
    })();
    try {
      let res;
      if (opts.onProgress || body instanceof FormData) {
        res = await xhrSend(method, url, body, headers, opts.onProgress, timeoutMs);
      } else {
        const r = await fetch(url, { method, headers, body, signal: fetchSignal, credentials: 'omit' });
        const text = await r.text();
        let data = {};
        try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { rawText: text }; }
        res = { status: r.status, data };
      }
      if (res.status === 429) throw new ApiError((res.data && res.data.error) || '尝试过于频繁，请稍后再试', 429, res.data);
      if (!opts.raw && res.data && res.data.ok === false) {
        throw new ApiError(res.data.error || '请求失败', res.status, res.data);
      }
      if (res.status >= 500) throw new ApiError((res.data && res.data.error) || '服务器错误', res.status, res.data);
      if (res.status === 401 && opts.handle401 !== false) {
        // 后台会话失效
        if (CP.getAdminToken() && /auth|admin|upload|backup|config|super|device\/(generate|list|delete)/.test(path)) {
          CP.clearAdminToken();
          if (window.onAdminUnauthorized) { window.onAdminUnauthorized(); }
        }
        throw new ApiError((res.data && res.data.error) || '未登录或登录已过期', 401, res.data);
      }
      return opts.raw ? res : res.data;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      if (e && e.name === 'AbortError') throw new NetworkError('请求超时');
      if (e instanceof TypeError || (e && e.name === 'NetworkError')) throw new NetworkError();
      throw e;
    }
  };

  /* ---------- Toast ---------- */
  let toastWrap = null;
  function ensureToast() {
    if (toastWrap) return toastWrap;
    toastWrap = document.createElement('div');
    toastWrap.className = 'toast-wrap';
    document.body.appendChild(toastWrap);
    return toastWrap;
  }
  CP.toast = function (msg, type, duration) {
    const wrap = ensureToast();
    const el = document.createElement('div');
    el.className = 'toast ' + (type || 'info');
    const icons = { success: 'fa-circle-check', error: 'fa-circle-exclamation', warn: 'fa-triangle-exclamation', info: 'fa-circle-info' };
    el.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><span>${CP.esc(msg)}</span>`;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity .3s, transform .3s';
      el.style.opacity = '0'; el.style.transform = 'translateY(-8px)';
      setTimeout(() => el.remove(), 320);
    }, duration || 2400);
    return el;
  };

  /* ---------- Modal ---------- */
  let modalBack = null, modalBox = null;
  function ensureModal() {
    if (modalBack) return;
    modalBack = document.createElement('div');
    modalBack.className = 'modal-back';
    modalBox = document.createElement('div');
    modalBox.className = 'modal';
    modalBack.appendChild(modalBox);
    modalBack.addEventListener('click', e => { if (e.target === modalBack) CP.closeModal(); });
    document.body.appendChild(modalBack);
  }
  CP.modal = function (html, opts) {
    ensureModal();
    opts = opts || {};
    modalBox.className = 'modal' + (opts.size ? ' modal-' + opts.size : '');
    modalBox.innerHTML = html;
    modalBack.classList.add('show');
    document.body.style.overflow = 'hidden';
    if (opts.onShow) try { opts.onShow(modalBox); } catch (e) {}
    return modalBox;
  };
  CP.closeModal = function () {
    if (modalBack) modalBack.classList.remove('show');
    document.body.style.overflow = '';
  };
  CP.confirm = function (title, msg, okText, danger) {
    return new Promise(resolve => {
      CP.modal(
        `<h3>${CP.esc(title)}</h3><p style="color:var(--text-2);margin:0 0 4px;white-space:pre-wrap">${CP.esc(msg)}</p>
         <div class="modal-foot">
           <button class="btn" data-act="cancel">取消</button>
           <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="ok">${CP.esc(okText || '确定')}</button>
         </div>`, { size: 'sm' });
      modalBox.querySelector('[data-act=cancel]').onclick = () => { CP.closeModal(); resolve(false); };
      modalBox.querySelector('[data-act=ok]').onclick = () => { CP.closeModal(); resolve(true); };
    });
  };

  /* ---------- 头像 / 图片 ---------- */
  CP.resolveAvatar = function (a) {
    const s = String(a == null ? '' : a);
    if (!s) return { emoji: '👦' };
    if (/^(https?:)?\/\//.test(s) || s.startsWith('/') || s.startsWith('data:')) return { img: s };
    return { emoji: s };
  };
  CP.avatarHTML = function (av, opts) {
    opts = opts || {};
    const size = opts.size || 44;
    const r = CP.resolveAvatar(av);
    const bg = opts.bg || 'var(--fill)';
    const frame = opts.frame ? ` ${CP.esc(opts.frame)}` : '';
    const radius = opts.radius || '50%';
    const border = opts.border ? `border:2px solid ${opts.border};box-sizing:border-box;` : '';
    const style = `width:${size}px;height:${size}px;font-size:${Math.round(size * .5)}px;background:${bg};`;
    if (r.img) {
      return `<span class="av-img${frame}" style="display:inline-flex;border-radius:${radius};overflow:hidden;flex:none;${border}${style}"
        data-protect><img data-protect draggable="false" src="${CP.esc(r.img)}" alt=""
        style="width:100%;height:100%;object-fit:cover;pointer-events:none"></span>`;
    }
    return `<span class="av-emoji${frame}" data-protect
      style="display:inline-flex;align-items:center;justify-content:center;border-radius:${radius};flex:none;${border}${style}">${CP.esc(r.emoji)}</span>`;
  };

  /* ---------- 防盗图：右键 / 拖拽 ---------- */
  CP.bindImageGuard = function () {
    document.addEventListener('contextmenu', e => {
      if (e.target.closest('img, [data-protect]')) {
        e.preventDefault();
        CP.toast('你想干嘛！？', 'warn', 1600);
      }
    }, true);
    document.addEventListener('dragstart', e => {
      if (e.target.closest('img, [data-protect]')) e.preventDefault();
    }, true);
  };

  /* ---------- 设备激活门禁 ---------- */
  CP.gotoStart = function () {
    const p = location.pathname + location.search;
    if (!/\/start(\.html)?$/.test(location.pathname)) {
      location.replace('/start?next=' + encodeURIComponent(p));
    }
  };
  CP.requireDevice = async function () {
    const token = CP.getDeviceToken();
    if (!token) { CP.gotoStart(); return false; }
    try {
      const r = await CP.api('/device/verify', { handle401: false });
      if (!r.valid) { CP.clearDeviceToken(); CP.gotoStart(); return false; }
      return true;
    } catch (e) {
      // 验证请求本身网络故障：放行浏览缓存/只读，写操作会各自报网络错误
      return true;
    }
  };

  /* ---------- 5 秒轮询（页面隐藏暂停，恢复立即刷新） ---------- */
  CP.poll = function (fn, ms) {
    ms = ms || 5000;
    let timer = setInterval(run, ms);
    let running = false;
    async function run() {
      if (running || document.hidden) return;
      running = true;
      try { await fn(); } catch (e) { /* 轮询静默，不弹错误 */ }
      running = false;
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) run();
    });
    return { stop() { clearInterval(timer); }, run };
  };

  /* ---------- 网站标题 ---------- */
  CP.siteTitle = '班级积分系统';
  CP.applyTitle = function (suffix) {
    try {
      const cached = localStorage.getItem('cp_site_title');
      if (cached) CP.siteTitle = cached;
    } catch (e) {}
    function render() { document.title = suffix ? `${CP.siteTitle} · ${suffix}` : CP.siteTitle; }
    render();
    CP.api('/snapshot').then(d => {
      const t = d && d.data && d.data.config && d.data.config.site_title;
      if (t) {
        CP.siteTitle = t;
        try { localStorage.setItem('cp_site_title', t); } catch (e) {}
        render();
        document.dispatchEvent(new CustomEvent('cp:title', { detail: t }));
      }
    }).catch(() => {});
  };

  /* ---------- 班级动态未读（v4.1：服务端为准，localStorage 仅离线缓存） ---------- */
  CP.CATEGORIES = ['通知公告', '作业提醒', '考试成绩', '班级活动', '其他'];
  CP._serverRead = new Set();
  CP.readStateReady = false;
  CP._readSet = function () {
    try { return JSON.parse(localStorage.getItem(LS_READ_SET) || '[]'); } catch (e) { return []; }
  };
  CP.isAnnRead = function (item) {
    if (!item) return true;
    const uid = item.uid;
    if (uid && CP._serverRead.has(uid)) return true;
    const max = Number(localStorage.getItem(LS_READ_MAX) || 0);
    if (Number(item.created_at) <= max) return true;
    return uid && CP._readSet().includes(uid);
  };
  CP.unreadCount = function (items) {
    return (items || []).filter(a => !CP.isAnnRead(a)).length;
  };
  CP.reportRead = async function (uid) {
    if (!uid) return;
    CP._serverRead.add(uid);
    try { await CP.api('/announcements/' + encodeURIComponent(uid) + '/read', { method: 'POST' }); } catch (e) { /* 离线时本地已记 */ }
    document.dispatchEvent(new CustomEvent('cp:read-change'));
  };
  CP.loadReadState = async function () {
    try {
      const d = await CP.api('/device/read-state', { handle401: false });
      const arr = (d && (d.read_ann_uids || (d.data && d.data.read_ann_uids))) || [];
      CP._serverRead = new Set(arr);
      // 把本地缓存已读集合补报一次（离线期间读过的）
      CP._readSet().forEach(uid => { if (!CP._serverRead.has(uid)) CP.reportRead(uid); });
    } catch (e) { /* 网络故障：沿用本地缓存 */ }
    CP.readStateReady = true;
    document.dispatchEvent(new CustomEvent('cp:read-change'));
  };
  CP.markAnnRead = function (item) {
    if (!item) return;
    const uid = item.uid;
    if (uid && !CP._serverRead.has(uid)) CP.reportRead(uid);
    const set = CP._readSet();
    if (uid && !set.includes(uid)) { set.push(uid); try { localStorage.setItem(LS_READ_SET, JSON.stringify(set.slice(-500))); } catch (e) {} }
    document.dispatchEvent(new CustomEvent('cp:read-change'));
  };
  CP.markAllRead = function (items) {
    let max = Number(localStorage.getItem(LS_READ_MAX) || 0);
    (items || []).forEach(i => { max = Math.max(max, Number(i.created_at) || 0); });
    try { localStorage.setItem(LS_READ_MAX, String(max)); localStorage.removeItem(LS_READ_SET); } catch (e) {}
    document.dispatchEvent(new CustomEvent('cp:read-change'));
  };

  /* ---------- Markdown 小渲染器（先转义后白名单替换，禁止外部库） ---------- */
  CP.mdToHtml = function (src) {
    if (src == null) return '';
    let text = String(src);
    // 先 HTML 转义
    let s = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    // 图片 ![alt](url) —— url 限 http(s) 或本站 /api/file/
    s = s.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+|\/api\/file\/[^)\s]+)\)/g,
      (m, alt, url) => `<img src="${url}" alt="${alt}" loading="lazy" data-md-img>`);
    // 链接 [t](url)
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/api\/file\/[^)\s]+)\)/g,
      (m, t, url) => `<a href="${url}" target="_blank" rel="noopener">${t}</a>`);
    // 行内代码 `code`
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    // 粗体/斜体
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
    // 按行处理
    const lines = s.split('\n');
    let html = '', inUl = false, inOl = false, i = 0;
    const closeLists = () => { if (inUl) { html += '</ul>'; inUl = false; } if (inOl) { html += '</ol>'; inOl = false; } };
    while (i < lines.length) {
      let line = lines[i].trim();
      if (!line) { closeLists(); i++; continue; }
      if (/^###\s+/.test(line)) { closeLists(); html += '<h4>' + line.replace(/^###\s+/, '') + '</h4>'; i++; continue; }
      if (/^##\s+/.test(line)) { closeLists(); html += '<h3>' + line.replace(/^##\s+/, '') + '</h3>'; i++; continue; }
      if (/^#\s+/.test(line)) { closeLists(); html += '<h2>' + line.replace(/^#\s+/, '') + '</h2>'; i++; continue; }
      if (/^---+$/.test(line)) { closeLists(); html += '<hr>'; i++; continue; }
      if (/^&gt;\s?/.test(line)) { closeLists(); let q = line.replace(/^&gt;\s?/, ''); i++;
        while (i < lines.length && /^&gt;\s?/.test(lines[i].trim())) { q += '<br>' + lines[i].trim().replace(/^&gt;\s?/, ''); i++; }
        html += '<blockquote>' + q + '</blockquote>'; continue; }
      if (/^[-*]\s+/.test(line)) { if (!inUl) { closeLists(); html += '<ul>'; inUl = true; } html += '<li>' + line.replace(/^[-*]\s+/, '') + '</li>'; i++; continue; }
      if (/^\d+\.\s+/.test(line)) { if (!inOl) { closeLists(); html += '<ol>'; inOl = true; } html += '<li>' + line.replace(/^\d+\.\s+/, '') + '</li>'; i++; continue; }
      closeLists();
      html += '<p>' + line + '</p>'; i++;
    }
    closeLists();
    return html;
  };

  /* ---------- 上传进度卡片 ---------- */
  CP.uploadCard = function (title) {
    const card = document.createElement('div');
    card.className = 'card glass progress-card';
    card.innerHTML = `
      <div class="flex aic gap-10">
        <i class="fas fa-cloud-arrow-up text-orange"></i>
        <div class="flex1" style="font-weight:700;font-size:14px">${CP.esc(title || '正在上传…')}</div>
        <span class="pct badge badge-blue">0%</span>
      </div>
      <div class="progress-track"><div class="progress-bar"></div></div>
      <div class="progress-meta"><span class="stage">准备中…</span><span class="sz"></span></div>`;
    document.body.appendChild(card);
    const bar = card.querySelector('.progress-bar'), pct = card.querySelector('.pct'),
      stage = card.querySelector('.stage'), sz = card.querySelector('.sz');
    function fmtSize(n) {
      if (n == null) return '';
      if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
      return Math.max(1, Math.round(n / 1024)) + ' KB';
    }
    return {
      progress(loaded, total) {
        const p = total ? Math.round(loaded / total * 100) : 0;
        bar.style.width = p + '%'; pct.textContent = p + '%';
        stage.textContent = p < 100 ? '正在上传文件…' : '正在保存…';
        sz.textContent = total ? `${fmtSize(loaded)} / ${fmtSize(total)}` : '';
      },
      stage(text) { stage.textContent = text; },
      done() {
        bar.style.width = '100%'; pct.textContent = '完成'; pct.className = 'pct badge badge-green';
        stage.textContent = '上传完成';
        setTimeout(() => { card.style.transition = 'opacity .4s, transform .4s'; card.style.opacity = '0'; card.style.transform = 'translateY(12px)'; setTimeout(() => card.remove(), 420); }, 900);
      },
      fail() {
        pct.textContent = '失败'; pct.className = 'pct badge badge-red'; stage.textContent = '操作失败，请检查网络连接';
        setTimeout(() => card.remove(), 3600);
      },
      el: card
    };
  };

  /* ---------- Bootstrap（公开引导：sites/ext_links/version/sound） ---------- */
  CP.bootstrap = {
    sites: [{ name: '主站', url: 'https://points.example.com' }, { name: '备用站', url: 'https://points1.example.com' }],
    ext_links: {}, system_version: '', notify_sound: 'ganlu', notify_sound_url: '',
    ctx_menu_title: '你想干嘛？', saying_link: 'https://uapis.cn', custom_stickers: [], modal_blur_enabled: '1',
    style_switch_enabled: '1', group_stats_enabled: '1'
  };
  // 弹窗背景模糊开关：在 <html> 上切换 class，CSS 见 apple.css（:root.modal-blur-off）
  CP.applyModalBlur = function () {
    document.documentElement.classList.toggle('modal-blur-off', CP.bootstrap.modal_blur_enabled === '0');
  };
  CP.loadBootstrap = async function () {
    try {
      const r = await CP.api('/public/bootstrap', { handle401: false });
      const d = (r && (r.data || r)) || {};
      if (Array.isArray(d.sites) && d.sites.length) CP.bootstrap.sites = d.sites;
      if (d.ext_links) CP.bootstrap.ext_links = d.ext_links;
      if (d.system_version) CP.bootstrap.system_version = d.system_version;
      if (d.notify_sound) CP.bootstrap.notify_sound = d.notify_sound;
      if (d.notify_sound_url) CP.bootstrap.notify_sound_url = d.notify_sound_url;
      if (d.ctx_menu_title !== undefined) CP.bootstrap.ctx_menu_title = d.ctx_menu_title;
      if (d.saying_link !== undefined) CP.bootstrap.saying_link = d.saying_link;
      if (Array.isArray(d.custom_stickers)) CP.bootstrap.custom_stickers = d.custom_stickers;
      if (d.modal_blur_enabled !== undefined) CP.bootstrap.modal_blur_enabled = d.modal_blur_enabled;
      if (d.style_switch_enabled !== undefined) CP.bootstrap.style_switch_enabled = d.style_switch_enabled;
      if (d.group_stats_enabled !== undefined) CP.bootstrap.group_stats_enabled = d.group_stats_enabled;
      CP.applyModalBlur();
      CP.applyStyle();
    } catch (e) { /* 静默 */ }
    return CP.bootstrap;
  };

  /* ---------- 提示音合成（WebAudio，原创无版权） ---------- */
  CP.playNotifySound = function () {
    const kind = CP.bootstrap.notify_sound || 'ganlu';
    if (kind === 'system') { try { new Notification(' '); } catch (e) {} return; }
    if (kind === 'custom' && CP.bootstrap.notify_sound_url) {
      try { const a = new Audio(CP.bootstrap.notify_sound_url); a.play(); } catch (e) {} return;
    }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      function tone(freq, t0, dur, vol) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(0, ctx.currentTime + t0);
        g.gain.linearRampToValueAtTime(vol, ctx.currentTime + t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t0 + dur);
        o.connect(g); g.connect(ctx.destination);
        o.start(ctx.currentTime + t0); o.stop(ctx.currentTime + t0 + dur);
      }
      if (kind === 'ding') tone(1318.5, 0, 0.5, 0.18);
      else { tone(880, 0, 0.18, 0.16); tone(1318.5, 0.14, 0.35, 0.16); }
    } catch (e) {}
  };

  /* ---------- 站点切换器（popover 吸附 anchor，边缘不溢出） ---------- */
  CP.openSiteSwitcher = function (anchor) {
    if (!window.CP || !CP.bootstrap) return;
    let pop = null, back = null;
    function close() {
      if (pop) pop.remove(); pop = null;
      if (back) back.remove(); back = null;
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    // 已打开则关闭
    const old = document.querySelector('.site-switch-pop');
    if (old) { old.remove(); const ob = document.querySelector('.site-switch-back'); if (ob) ob.remove(); return; }
    const host = location.origin;
    back = document.createElement('div');
    back.className = 'site-switch-back';
    pop = document.createElement('div');
    pop.className = 'site-switch-pop';
    pop.innerHTML = '<div class="ss-title">切换站点</div>' + CP.bootstrap.sites.map(s => {
      const cur = host === s.url;
      return `<button class="ss-item ${cur ? 'cur' : ''}" data-url="${CP.esc(s.url)}">
        <i class="fas ${cur ? 'fa-check' : 'fa-server'}"></i><span>${CP.esc(s.name)}</span></button>`;
    }).join('');
    document.body.appendChild(back);
    document.body.appendChild(pop);
    // 定位：优先吸附 anchor；无 anchor 时居中
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left, top;
    if (anchor && anchor.getBoundingClientRect) {
      const r = anchor.getBoundingClientRect();
      // 左对齐吸附；右侧放不下才右对齐
      left = r.left;
      if (left + pw > window.innerWidth - 8) left = r.right - pw;
      if (left < 8) left = 8;
      if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
      top = r.bottom + 8;
      if (top + ph > window.innerHeight - 8) top = r.top - ph - 8;
    } else {
      left = (window.innerWidth - pw) / 2;
      top = (window.innerHeight - ph) / 2;
    }
    pop.style.left = left + 'px'; pop.style.top = top + 'px'; pop.style.right = 'auto';
    back.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    pop.querySelectorAll('.ss-item').forEach(b => b.onclick = () => {
      location.href = b.dataset.url + location.pathname + location.hash;
    });
  };
  CP.siteSwitcher = function (anchor) {
    if (!anchor) return;
    anchor.addEventListener('click', () => CP.openSiteSwitcher(anchor));
  };

  /* ---------- 更多聚合菜单（站点/反馈/版本）：点击即开 ---------- */
  /* ---------- 极速预载（只预缓存表情图片，页面/字体等由 SW 自动缓存） ---------- */
  CP.openPreloadStation = function () {
    let imageUrls = [];
    let running = false;

    function stationHTML(statusText) {
      return `
        <h3><i class="fas fa-gauge-high" style="color:var(--primary);margin-right:7px"></i>极速预载</h3>
        <p class="text-2" style="margin:0 0 12px">提前把表情图片下载到本机，聊天发图秒开、弱网也流畅。</p>
        <div id="pl-status" style="font-size:13px;margin-bottom:12px">${statusText || '正在读取图片清单…'}</div>
        <div id="pl-progress" style="display:none;margin-bottom:14px">
          <div class="pl-bar"><div id="pl-bar-fill" class="pl-bar-fill"></div></div>
          <div id="pl-pct" class="text-3" style="margin-top:6px;font-size:12px"></div>
        </div>
        <div class="modal-foot">
          <button class="btn" id="pl-clear">清除预载</button>
          <button class="btn btn-primary" id="pl-go">下载图片包</button>
        </div>`;
    }

    // 一次建好完整首帧，后续只更新内部容器，避免空白卡
    const box = CP.modal(stationHTML(), { size: 'md' });

    function render(statusText) {
      const st = box.querySelector('#pl-status');
      if (st) st.innerHTML = statusText || '正在读取图片清单…';
      const prog = box.querySelector('#pl-progress');
      if (prog) prog.style.display = 'none';
      const fill = box.querySelector('#pl-bar-fill');
      if (fill) fill.style.width = '0%';
      const pct = box.querySelector('#pl-pct');
      if (pct) pct.textContent = '';
    }

    function onMsg(e) {
      const m = e.data || {};
      if (m.type === 'PRECACHE_PROGRESS' || m.type === 'PRECACHE_DONE') {
        const prog = box.querySelector('#pl-progress');
        if (prog) {
          prog.style.display = '';
          const pct = m.total ? Math.round(m.done / m.total * 100) : 0;
          box.querySelector('#pl-bar-fill').style.width = pct + '%';
          box.querySelector('#pl-pct').textContent = `${m.done} / ${m.total}（${pct}%）`;
        }
        if (m.type === 'PRECACHE_DONE') {
          running = false;
          render(`<i class="fas fa-circle-check" style="color:var(--green,#34c759)"></i> 预载完成，共缓存 ${m.total} 张图片，之后聊天发图秒开。`);
        }
      }
    }

    function start(urls, label) {
      if (running) return;
      const reg = navigator.serviceWorker;
      if (!reg || !reg.controller) { CP.toast('预载组件尚未就绪，请稍后重试', 'error'); return; }
      if (!urls.length) { CP.toast('图片清单为空', 'error'); return; }
      running = true;
      render(`正在下载${label}，请保持页面打开…`);
      box.querySelector('#pl-progress').style.display = '';
      reg.controller.postMessage({ type: 'PRECACHE', urls });
    }

    box.querySelector('#pl-clear').onclick = () => {
      if (running) return;
      navigator.serviceWorker.controller && navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_PRELOAD' });
      render('已清除预载缓存，恢复为默认联网加载。');
    };
    box.querySelector('#pl-go').onclick = () => start(imageUrls, '图片包');

    navigator.serviceWorker.addEventListener('message', onMsg);
    // 读取表情清单，只收集图片（带 15s 超时，避免弱网下一直挂起）
    const ctrl = new AbortController();
    const toTimer = setTimeout(() => ctrl.abort(), 15000);
    fetch('/assets/qq-face/face-manifest.json', { signal: ctrl.signal }).then(r => r.json()).then(mf => {
      clearTimeout(toTimer);
      const collect = sec => (sec.order || []).map(id => {
        const f = sec.faces[id];
        const p = f && (f.anim || f.png);
        return p ? '/assets/qq-face/' + p : null;
      }).filter(Boolean);
      let urls = [];
      if (mf.wechat) urls = urls.concat(collect(mf.wechat));
      if (mf.qq) urls = urls.concat(collect(mf.qq));
      imageUrls = [...new Set(urls)];
      render(`图片包共 <b>${imageUrls.length}</b> 张表情（约 100MB，建议 WiFi 下下载）。页面、字体等会自动缓存，无需手动下载。`);
    }).catch(() => { clearTimeout(toTimer); render('图片清单暂不可用（网络慢或未加载），可稍后再试。'); });
    // 报告当前预载状态
    if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: 'PRELOAD_STATUS' });
  };

  /* ---------- 主题风格：苹果风 / 液态玻璃 ---------- */
  CP.isAdminArea = (function () {
    const p = location.pathname.replace(/\/index\.html$/, '/');
    if (/^\/admin(\/|$)/.test(p)) return true;
    // 后台「历史记录」入口跳到这里，按后台区域处理（可自由换风格）
    if (/^\/history(\.html)?$/.test(p)) {
      const q = new URLSearchParams(location.search);
      return q.get('from') === 'admin';
    }
    return false;
  })();
  const STYLES = ['apple', 'liquid', 'vivid'];
  CP.getStyle = function () {
    let v = 'apple';
    try { v = localStorage.getItem(LS_STYLE) || 'apple'; } catch (e) {}
    return STYLES.includes(v) ? v : 'apple';
  };
  CP.setStyle = function (v) {
    try { localStorage.setItem(LS_STYLE, STYLES.includes(v) ? v : 'apple'); } catch (e) {}
  };
  CP.applyStyle = function () {
    const locked = CP.bootstrap && CP.bootstrap.style_switch_enabled === '0' && !CP.isAdminArea;
    const s = locked ? 'apple' : CP.getStyle();
    if (s === 'apple') delete document.documentElement.dataset.style;
    else document.documentElement.dataset.style = s;
  };

  CP.openStyleSheet = function () {
    const cur = CP.getStyle();
    const names = { apple: '苹果风', liquid: '液态玻璃', vivid: '炫彩玻璃' };
    const opts = [
      { id: 'apple', icon: 'fa-brands fa-apple', name: '苹果风', desc: '默认简洁质感' },
      { id: 'liquid', icon: 'fas fa-droplet', name: '液态玻璃', desc: '柔和光斑 · 边缘折射' },
      { id: 'vivid', icon: 'fas fa-gem', name: '炫彩玻璃', desc: '鲜艳壁纸 · 强透镜折射' }
    ];
    const box = CP.modal(
      '<h3><i class="fas fa-palette" style="color:var(--primary);margin-right:7px"></i>风格切换</h3>' +
      '<div style="display:flex;flex-direction:column;gap:9px;margin-top:4px">' +
      opts.map(o => `
        <button class="style-opt" data-style="${o.id}" style="display:flex;align-items:center;gap:11px;width:100%;padding:13px 14px;border-radius:13px;background:var(--surface-2);text-align:left;transition:transform .12s,background .18s">
          <i class="${o.icon}" style="font-size:18px;color:var(--primary);width:22px;text-align:center"></i>
          <span style="flex:1;min-width:0">
            <span style="display:block;font-size:15px;font-weight:700">${o.name}</span>
            <span style="display:block;font-size:12px;color:var(--text-3);margin-top:1px">${o.desc}</span>
          </span>
          <i class="fas fa-check" style="color:var(--primary);font-size:15px;${cur === o.id ? '' : 'visibility:hidden'}"></i>
        </button>`).join('') +
      '</div>', { size: 'sm' });
    box.querySelectorAll('.style-opt').forEach(b => b.onclick = () => {
      const v = b.dataset.style;
      CP.setStyle(v);
      CP.applyStyle();
      CP.liquidGlass.reload();
      CP.closeModal();
      CP.toast('已切换为' + names[v], 'success');
    });
  };

  /* ---------- 小组双周积分统计（每 14 天一期，首期 2026-11-30 00:00 起） ---------- */
  const GS_ANCHOR = new Date(2026, 10, 30).getTime();
  const GS_SPAN = 14 * 86400000;
  function gsWindow(offset) {
    const k = Math.max(0, Math.floor((Date.now() - GS_ANCHOR) / GS_SPAN) + (offset || 0));
    const start = GS_ANCHOR + k * GS_SPAN;
    return { k, start, end: start + GS_SPAN - 1 };
  }
  function gsSign(v) { return (v > 0 ? '+' : '') + v; }
  function gsColor(v) { return v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--text-3)'; }
  function gsRangeText(w) {
    const p = n => String(n).padStart(2, '0');
    const f = ms => { const d = new Date(ms); return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`; };
    return `${f(w.start)} — ${f(w.end)}`;
  }
  function gsShortTime(ms) {
    const d = new Date(Number(ms)), p = n => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  CP.openGroupStats = function (group) {
    if (!group) return;
    const color = group.color || '#007aff';
    const PREVIEW = 6;
    let offset = 0, showStudents = true, openUid = '', openAll = false, gsList = [];
    const box = CP.modal('', { size: 'md', onShow: b => b.classList.add('gs-modal') });
    const token = String((CP._gsSeq = (CP._gsSeq || 0) + 1));
    box.dataset.gs = token;
    const alive = () => box.dataset.gs === token;

    function shell(w, total, list) {
      if (!alive()) return;
      gsList = list;
      const totalPoints = list.reduce((a, s) => a + Number(s.points || 0), 0);
      const maxK = Math.floor((Date.now() - GS_ANCHOR) / GS_SPAN);
      box.innerHTML = `
        <div class="gs-head" style="--gs-c:${color}">
          <div class="gs-ico"><i class="fas fa-chart-simple"></i></div>
          <div class="gs-head-txt">
            <div class="gs-title">${CP.esc(group.name || '小组')} · 双周积分</div>
            <div class="gs-sub">第 ${w.k + 1} 期 · ${gsRangeText(w)}</div>
          </div>
          <div class="gs-nav">
            <button class="gs-nav-btn" data-gsnav="-1" ${w.k <= 0 ? 'disabled' : ''}><i class="fas fa-chevron-left"></i></button>
            <button class="gs-nav-btn" data-gsnav="1" ${w.k >= maxK ? 'disabled' : ''}><i class="fas fa-chevron-right"></i></button>
          </div>
        </div>
        <div class="gs-hero">
          <div class="gs-hero-cell">
            <div class="gs-hero-label">本期积分变化</div>
            <div class="gs-hero-v" style="color:${gsColor(total)}">${gsSign(total)}</div>
          </div>
          <div class="gs-hero-cell gs-hero-r">
            <div class="gs-hero-label">当前全组总分</div>
            <div class="gs-hero-p">${totalPoints}</div>
          </div>
        </div>
        <button class="gs-more${showStudents ? ' on' : ''}" data-gsmore>
          <span><i class="fas fa-users"></i> 学生明细 <em>${list.length} 人</em></span>
          <i class="fas fa-chevron-down gs-more-ic"></i>
        </button>
        <div class="gs-body" id="gs-students"${showStudents ? '' : ' hidden'}></div>`;
      if (showStudents) renderStudents(list, w);
    }

    function renderStudents(list, w) {
      if (!alive()) return;
      const wrap = box.querySelector('#gs-students');
      if (!wrap) return;
      if (!list.length) { wrap.innerHTML = '<div class="gs-empty">本组暂无学生</div>'; return; }
      const add = list.reduce((a, s) => a + Math.max(0, Number(s.delta || 0)), 0);
      const sub = list.reduce((a, s) => a + Math.min(0, Number(s.delta || 0)), 0);
      const cnt = list.reduce((a, s) => a + Number(s.count || 0), 0);
      wrap.innerHTML = `
        <div class="gs-sum">
          <span>加分 <b style="color:var(--green)">+${add}</b></span>
          <span>扣分 <b style="color:var(--red)">${sub}</b></span>
          <span>记录 <b>${cnt}</b> 条</span>
        </div>` + list.map(s => `
        <div class="gs-stu" data-gsstu="${CP.esc(s.uid)}">
          <div class="gs-stu-main">
            <div class="gs-stu-txt">
              <div class="gs-stu-name">${CP.esc(s.name)}</div>
              <div class="gs-stu-no">学号 ${s.student_no ? CP.esc(s.student_no) : '—'}</div>
            </div>
            <div class="gs-stu-delta" style="color:${gsColor(s.delta)}">${gsSign(s.delta)}</div>
            <i class="fas fa-chevron-right gs-stu-ic"></i>
          </div>
          <div class="gs-stu-detail" id="gsd-${CP.esc(s.uid)}"></div>
        </div>`).join('');
      if (openUid) loadStudentDetail(openUid, w);
    }

    async function loadStudentDetail(uid, w) {
      if (!alive()) return;
      const slot = box.querySelector('#gsd-' + CSS.escape(uid));
      if (!slot) return;
      slot.innerHTML = '<div class="gs-empty">加载中…</div>';
      try {
        const r = await CP.api(`/records?student=${encodeURIComponent(uid)}&start=${w.start}&end=${w.end}&limit=300&include_hidden=1`, { handle401: false });
        if (!alive()) return;
        const rows = (r && r.data) || [];
        if (!rows.length) { slot.innerHTML = '<div class="gs-empty">本期无记录</div>'; return; }
        const sum = rows.reduce((a, x) => a + (x.type === 'sub' ? -Number(x.points || 0) : Number(x.points || 0)), 0);
        const stu = gsList.find(x => x.uid === uid);
        const sumAll = stu && typeof stu.delta === 'number' ? Number(stu.delta) : sum;
        const shown = openAll ? rows : rows.slice(0, PREVIEW);
        slot.innerHTML = shown.map(x => {
          const v = x.type === 'sub' ? -Number(x.points || 0) : Number(x.points || 0);
          return `<div class="gs-rec">
            <span class="gs-rec-t">${gsShortTime(x.created_at)}</span>
            <span class="gs-rec-r">${CP.esc(x.reason || '-')}${x.hidden ? ' <span class="fab-badge hid-badge">直改</span>' : x.fabricated ? ' <span class="fab-badge">拟造</span>' : ''}</span>
            <span class="gs-rec-v" style="color:${gsColor(v)}">${gsSign(v)}</span>
          </div>`;
        }).join('') + `<div class="gs-rec-foot">
          <span>共 ${rows.length} 条 · 合计 <b style="color:${gsColor(sumAll)}">${gsSign(sumAll)}</b></span>
          ${rows.length > PREVIEW ? `<button class="gs-all" data-gsall>${openAll ? '收起' : '查看全部'}</button>` : ''}
        </div>`;
      } catch (e) { slot.innerHTML = `<div class="gs-empty">加载失败：${CP.esc(e.message || '')}</div>`; }
    }

    async function load() {
      if (!alive()) return;
      const w = gsWindow(offset);
      if (!box.querySelector('.gs-head')) box.innerHTML = '<div class="gs-empty" style="padding:30px">加载中…</div>';
      try {
        const r = await CP.api(`/window-stats?group_id=${group.id}&start=${w.start}&end=${w.end}`, { handle401: false });
        if (!alive()) return;
        const list = (r && r.students) || [];
        const total = r && typeof r.total === 'number' ? r.total : list.reduce((a, b) => a + b.delta, 0);
        shell(w, total, list);
      } catch (e) {
        box.innerHTML = `<div class="gs-empty" style="padding:30px">加载失败：${CP.esc(e.message || '')}</div>`;
      }
    }

    box.onclick = async e => {
      if (!alive()) return;
      const nav = e.target.closest('[data-gsnav]');
      if (nav) { offset += Number(nav.getAttribute('data-gsnav')); openUid = ''; openAll = false; await load(); return; }
      const more = e.target.closest('[data-gsmore]');
      if (more) { showStudents = !showStudents; openUid = ''; openAll = false; await load(); return; }
      const all = e.target.closest('[data-gsall]');
      if (all) { openAll = !openAll; await loadStudentDetail(openUid, gsWindow(offset)); return; }
      const stu = e.target.closest('[data-gsstu]');
      if (stu) {
        const uid = stu.getAttribute('data-gsstu');
        const slot = box.querySelector('#gsd-' + CSS.escape(uid));
        if (!slot) return;
        if (openUid === uid && slot.innerHTML) { openUid = ''; openAll = false; slot.innerHTML = ''; return; }
        openUid = uid; openAll = false;
        box.querySelectorAll('.gs-stu-detail').forEach(d => { d.innerHTML = ''; });
        await loadStudentDetail(uid, gsWindow(offset));
      }
    };

    load();
  };

  /* ---------- 液态玻璃折射引擎（per-element userSpaceOnUse，失败回退纯 CSS） ---------- */
  CP.liquidGlass = (function () {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const SELECTOR = '.stu-card, .grp-card, .top-stat, .modal, .toast, .site-switch-pop, .saying-card';
    const MAX_PIXELS = 480000;
    const DEPTH = .55, SPREAD = .45, REFRACTION = .62, DISPERSION = .08, FROST = .03;
    let svgRoot = null, ro = null, mo = null, seq = 0, scheduled = false;
    const registry = new Map();

    function sdf(x, y, w, h, r) {
      const qx = Math.abs(x) - w + r, qy = Math.abs(y) - h + r;
      return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
    }
    function makeOpticsLut(depth) {
      const n = .65 + depth * .7;
      const lut = new Float32Array(256);
      for (let k = 0; k < 256; k++) {
        const t = (k + .5) / 256;
        const a = 1 - Math.min(1, Math.max(1e-4, t));
        const r = Math.pow(1 - Math.pow(a, 4), .25);
        const ang = Math.atan(n * Math.pow(a, 3) / Math.max(1e-5, Math.pow(r, 3)));
        const refr = Math.asin(Math.sin(ang) / 1.5);
        lut[k] = (.45 + n * r) * Math.tan(ang - refr);
      }
      let max = 0;
      for (const v of lut) max = Math.max(max, v);
      for (let k = 0; k < 256; k++) lut[k] /= max;
      lut[255] = 0;
      return lut;
    }
    function sampleLut(lut, t) {
      const p = Math.max(0, t * lut.length - .5);
      const i = Math.floor(p);
      return lut[i] + ((lut[i + 1] || 0) - lut[i]) * (p - i);
    }
    function makeMap(w, h, radius) {
      const ms = Math.min(1, 400 / Math.max(w, h));
      const mw = Math.max(2, Math.round(w * ms));
      const mh = Math.max(2, Math.round(h * ms));
      const r = Math.min(radius * ms, mw / 2, mh / 2);
      const c = document.createElement('canvas'); c.width = mw; c.height = mh;
      const ctx = c.getContext('2d');
      const data = new Uint8ClampedArray(mw * mh * 4);
      const band = Math.max(1, Math.min(Math.min(mw, mh) / 2 * .8, (8 + 28 * SPREAD) * ms));
      const lut = makeOpticsLut(DEPTH);
      for (let py = 0; py < mh; py++) for (let px = 0; px < mw; px++) {
        const fx = px + .5 - mw / 2, fy = py + .5 - mh / 2;
        const d = sdf(fx, fy, mw / 2, mh / 2, r);
        let dx = 0, dy = 0;
        if (d < 0 && -d < band) {
          const e = sampleLut(lut, -d / band);
          const qx = Math.abs(fx) - (mw / 2 - r), qy = Math.abs(fy) - (mh / 2 - r);
          if (qx > 0 && qy > 0) {
            const nn = Math.hypot(qx, qy);
            dx = -Math.sign(fx) * qx / nn * e;
            dy = -Math.sign(fy) * qy / nn * e;
          } else if (qx > qy) dx = -Math.sign(fx) * e;
          else dy = -Math.sign(fy) * e;
        }
        const i = (py * mw + px) * 4;
        data[i] = 127.5 + 127.5 * dx;
        data[i + 1] = 127.5 + 127.5 * dy;
        data[i + 2] = 127.5; data[i + 3] = 255;
      }
      ctx.putImageData(new ImageData(data, mw, mh), 0, 0);
      let base = REFRACTION * (36 + 36 * DEPTH);
      base = Math.min(base, .7 * Math.min(w, h));
      return { url: c.toDataURL(), scale: base };
    }
    function ensureSvg() {
      if (!svgRoot) {
        svgRoot = document.createElementNS(SVG_NS, 'svg');
        svgRoot.setAttribute('width', '0'); svgRoot.setAttribute('height', '0');
        svgRoot.style.position = 'absolute';
        document.body.appendChild(svgRoot);
      }
      return svgRoot;
    }
    function clearInline(el) {
      el.style.removeProperty('backdrop-filter');
      el.style.removeProperty('-webkit-backdrop-filter');
    }
    function teardown(el) {
      const rec = registry.get(el);
      if (rec) {
        if (rec.filter.parentNode) rec.filter.parentNode.removeChild(rec.filter);
        registry.delete(el);
      }
      if (ro) ro.unobserve(el);
      clearInline(el);
    }
    function build(el) {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return;
      const rec = registry.get(el);
      if (rec && rec.width === w && rec.height === h) return;
      teardown(el);
      if (w * h > MAX_PIXELS) return;
      const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      const map = makeMap(w, h, radius);
      const id = 'lgf' + (++seq);
      const f = document.createElementNS(SVG_NS, 'filter');
      f.id = id;
      f.setAttribute('color-interpolation-filters', 'sRGB');
      f.setAttribute('x', '0'); f.setAttribute('y', '0');
      f.setAttribute('width', '100%'); f.setAttribute('height', '100%');
      const img = document.createElementNS(SVG_NS, 'feImage');
      img.id = id + '_img';
      img.setAttribute('x', '0'); img.setAttribute('y', '0');
      img.setAttribute('width', w); img.setAttribute('height', h);
      img.setAttribute('preserveAspectRatio', 'none');
      img.setAttribute('href', map.url);
      f.appendChild(img);
      const scales = [map.scale * (1 - DISPERSION), map.scale, map.scale * (1 + DISPERSION)];
      const matrices = [
        '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
        '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
        '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'
      ];
      for (let k = 0; k < 3; k++) {
        const dm = document.createElementNS(SVG_NS, 'feDisplacementMap');
        dm.setAttribute('in', 'SourceGraphic');
        dm.setAttribute('in2', '#' + img.id);
        dm.setAttribute('xChannelSelector', 'R');
        dm.setAttribute('yChannelSelector', 'G');
        dm.setAttribute('scale', scales[k]);
        dm.setAttribute('result', 'd' + k);
        const cm = document.createElementNS(SVG_NS, 'feColorMatrix');
        cm.setAttribute('in', 'd' + k);
        cm.setAttribute('type', 'matrix');
        cm.setAttribute('values', matrices[k]);
        cm.setAttribute('result', 'ch' + k);
        f.appendChild(dm); f.appendChild(cm);
      }
      const blend1 = document.createElementNS(SVG_NS, 'feBlend');
      blend1.setAttribute('in', 'ch0'); blend1.setAttribute('in2', 'ch1');
      blend1.setAttribute('mode', 'screen'); blend1.setAttribute('result', 'rg');
      const blend2 = document.createElementNS(SVG_NS, 'feBlend');
      blend2.setAttribute('in', 'rg'); blend2.setAttribute('in2', 'ch2');
      blend2.setAttribute('mode', 'screen'); blend2.setAttribute('result', 'refracted');
      const blur = document.createElementNS(SVG_NS, 'feGaussianBlur');
      blur.setAttribute('in', 'refracted');
      blur.setAttribute('stdDeviation', 16 * FROST);
      blur.setAttribute('result', 'frosted');
      const sat = document.createElementNS(SVG_NS, 'feColorMatrix');
      sat.setAttribute('in', 'frosted');
      sat.setAttribute('type', 'saturate');
      sat.setAttribute('values', '1.25');
      f.appendChild(blend1); f.appendChild(blend2); f.appendChild(blur); f.appendChild(sat);
      ensureSvg().appendChild(f);
      const chain = 'url(#' + id + ')';
      el.style.webkitBackdropFilter = chain;
      el.style.backdropFilter = chain;
      registry.set(el, { width: w, height: h, filter: f });
    }
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => { scheduled = false; refresh(); });
    }
    function refresh() {
      if (CP.getStyle() === 'apple') return;
      document.querySelectorAll(SELECTOR).forEach(el => {
        if (ro) ro.observe(el);
        if (el.isConnected) build(el);
      });
      Array.from(registry.keys()).forEach(el => { if (!el.isConnected) teardown(el); });
    }
    function start() {
      if (ro) return;
      ro = new ResizeObserver(schedule);
      mo = new MutationObserver(muts => {
        if (muts.some(m => m.addedNodes.length || m.removedNodes.length)) schedule();
      });
      mo.observe(document.body, { childList: true, subtree: true });
      schedule();
    }
    function stop() {
      if (ro) { ro.disconnect(); ro = null; }
      if (mo) { mo.disconnect(); mo = null; }
      Array.from(registry.keys()).forEach(teardown);
      if (svgRoot) { svgRoot.remove(); svgRoot = null; }
    }
    function reload() {
      stop();
      if (CP.getStyle() !== 'apple') start();
    }
    return { start, stop, reload, refresh };
  })();

  CP.openMoreMenu = function (anchor) {
    if (!anchor || !anchor.getBoundingClientRect) return;
    let pop = null, back = null;
    function close() {
      if (pop) pop.remove(); pop = null;
      if (back) back.remove(); back = null;
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    // 已打开则关闭（toggle）
    const old = document.querySelector('.more-pop');
    if (old) { old.remove(); const ob = document.querySelector('.site-switch-back'); if (ob) ob.remove(); return; }
    back = document.createElement('div');
    back.className = 'site-switch-back';
    pop = document.createElement('div');
    pop.className = 'site-switch-pop more-pop';
    const items = [
      ['切换站点', 'fa-globe', 'switch'],
      ['风格切换', 'fa-palette', 'style'],
      ['极速预载', 'fa-gauge-high', 'preload'],
      ['意见反馈', 'fa-comment-dots', 'feedback'],
      ['关于版本', 'fa-circle-info', 'version']
    ].filter(it => !(it[2] === 'style' && CP.bootstrap && CP.bootstrap.style_switch_enabled === '0' && !CP.isAdminArea));
    pop.innerHTML = '<div class="ss-title">更多</div>' + items
      .map(it => `<button class="ss-item" data-act="${it[2]}"><i class="fas ${it[1]}"></i><span>${it[0]}</span></button>`).join('');
    document.body.appendChild(back);
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = r.right - pw;
    if (left < 8) left = 8;
    if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
    let top = r.bottom + 8;
    if (top + ph > window.innerHeight - 8) top = r.top - ph - 8;
    pop.style.left = left + 'px'; pop.style.top = top + 'px'; pop.style.right = 'auto';
    back.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    pop.querySelectorAll('.ss-item').forEach(b => b.onclick = () => {
      const act = b.dataset.act; close();
      if (act === 'switch') CP.openSiteSwitcher(anchor);
      else if (act === 'style') CP.openStyleSheet();
      else if (act === 'preload') CP.openPreloadStation();
      else if (act === 'feedback') CP.feedbackModal();
      else if (act === 'version') CP.versionToast();
    });
  };
  // 兼容内联 onclick 直接调用：点击即打开
  CP.moreMenu = function (anchor) { CP.openMoreMenu(anchor); };

  /* ---------- 反馈弹窗 ---------- */
  CP.feedbackModal = function () {
    let remaining = 3;
    const box = CP.modal('', { size: 'md' });
    function render() {
      box.innerHTML = `
        <h3><i class="fas fa-comment-dots" style="color:var(--primary);margin-right:7px"></i>意见反馈</h3>
        <p class="text-2" style="margin:0 0 12px">今日还可提交 <b id="fb-rem">${remaining}</b> 次（每天 3 次）</p>
        <textarea id="fb-content" class="form-input" rows="4" placeholder="遇到的问题或建议…"></textarea>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
          <button class="btn btn-soft btn-sm" id="fb-add"><i class="fas fa-paperclip"></i> 添加附件</button>
          <input id="fb-file" type="file" multiple style="display:none" accept="image/*,.pdf,.doc,.docx,.txt,.zip">
        </div>
        <div id="fb-list" style="margin-top:10px;display:flex;flex-direction:column;gap:6px"></div>
        <div class="modal-foot">
          <button class="btn" data-act="cancel">取消</button>
          <button class="btn btn-primary" data-act="ok">提交</button>
        </div>`;
      box.querySelector('[data-act=cancel]').onclick = () => CP.closeModal();
      box.querySelector('#fb-add').onclick = () => box.querySelector('#fb-file').click();
      box.querySelector('#fb-file').onchange = async e => {
        for (const f of e.target.files) {
          if (attachments.length >= 3) { CP.toast('最多 3 个附件', 'warn'); break; }
          const fd = new FormData(); fd.append('file', f);
          try {
            const up = await CP.api('/upload', { method: 'POST', body: fd });
            const u = (up && (up.data || up)) || {};
            attachments.push({ name: f.name, size: f.size, type: f.type, url: u.url || u.file_url || '' });
          } catch (err) { CP.failToast(err, '上传失败'); }
        }
        renderList();
        e.target.value = '';
      };
      box.querySelector('[data-act=ok]').onclick = submit;
      renderList();
    }
    const attachments = [];
    function renderList() {
      const el = box.querySelector('#fb-list');
      el.innerHTML = attachments.map((a, i) => `
        <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--surface-2);border-radius:9px">
          <i class="fas fa-paperclip text-3"></i>
          <span style="flex:1;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${CP.esc(a.name)} <span class="text-3">(${(a.size/1024).toFixed(0)}KB)</span></span>
          <button class="btn btn-sm" data-rm="${i}"><i class="fas fa-times"></i></button>
        </div>`).join('');
      el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { attachments.splice(Number(b.dataset.rm), 1); renderList(); });
    }
    async function submit() {
      const content = box.querySelector('#fb-content').value.trim();
      if (!content && !attachments.length) return CP.toast('请填写内容或添加附件', 'error');
      const btn = box.querySelector('[data-act=ok]'); btn.disabled = true;
      try {
        await CP.api('/feedback', { method: 'POST', body: { content, attachments } });
        CP.closeModal();
        CP.toast('已提交，感谢反馈', 'success');
      } catch (e) { CP.failToast(e, '提交失败'); btn.disabled = false; }
    }
    render();
    CP.api('/feedback/remaining', { handle401: false }).then(r => {
      const v = r && (r.remaining != null ? r.remaining : (r.data && r.data.remaining));
      if (v != null) { remaining = v; const el = box.querySelector('#fb-rem'); if (el) el.textContent = v; }
    }).catch(() => {});
  };

  /* ---------- 版本 toast ---------- */
  CP.versionToast = async function () {
    if (!CP.bootstrap.system_version) await CP.loadBootstrap();
    const v = CP.bootstrap.system_version || '未知版本';
    CP.toast(v, 'info', 3000);
  };

  /* ---------- 群聊未读角标（v5.0） ---------- */
  // v5.2: 移除全局 SSE，保留未读轮询 + 公告轮询
  const isStaffPage = () => /^\/(admin|chat-staff|chat\/teacher|chat\/admin)/.test(location.pathname);
  CP.pollChatUnread = function (onUpdate) {
    let lastCount = -1;
    async function tick() {
      if (document.hidden) return;
      try {
        const opts = { handle401: false };
        if (isStaffPage()) opts.noDeviceToken = true; else opts.noStaffToken = true;
        const r = await CP.api('/chat/unread-count', opts);
        if (r && typeof r.count === 'number' && r.count !== lastCount) {
          lastCount = r.count;
          try { onUpdate(r.count); } catch {}
        }
      } catch {}
    }
    tick();
    setInterval(tick, 10000);
  };

  // v5.2: 独立公告轮询（首次 3s 基线，之后 60s，uid 变化弹 toast）
  CP.pollChatNotice = function (onNotice) {
    let lastNoticeUid = null;
    async function tick() {
      if (document.hidden) return;
      try {
        const opts = isStaffPage() ? { noDeviceToken: true, handle401: false }
                                    : { noStaffToken: true, handle401: false };
        const nc = await CP.api('/chat/notice', opts);
        const d = (nc && nc.data) ? nc.data : nc;
        const n = d && d.notice ? d.notice : d;
        if (n && n.uid) {
          if (lastNoticeUid && lastNoticeUid !== n.uid) {
            if (onNotice) onNotice(n);
            else if (n.content) CP.toast('📢 群公告：' + n.content, 'info', 4000);
          }
          lastNoticeUid = n.uid;
        }
      } catch {}
    }
    setTimeout(tick, 3000);
    setInterval(tick, 60000);
  };

  /* ---------- SW 注册（离线外壳缓存） ---------- */
  CP.registerSW = function () {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  };

  /* ---------- 初始化 ---------- */
  CP.applyStyle();
  CP.bindImageGuard();
  CP.registerSW();
  CP.loadBootstrap();
  if (CP.getStyle() !== 'apple') CP.liquidGlass.start();

})();
