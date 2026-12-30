// ==UserScript==
// @name         MoonBit 365 额度显示 (Balance & Quota)
// @namespace    moonbit365-balance
// @version      1.0.0
// @description  Show your MoonBit 365 remaining credit and quota windows (5h/weekly/monthly/total) inside the moonbit365.com web console. / 在 moonbit365.com 网页端显示剩余额度与用量窗口
// @author       lunarvv03
// @license      MIT
// @homepageURL  https://github.com/lunarvv03
// @match        https://moonbit365.com/*
// @match        https://moonbit365.cn/*
// @match        https://seekmoon.moonbitlang.com/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  // ---- 1. 抓取页面自己请求里的 Authorization: Bearer 令牌 ----
  let capturedToken = null;
  function rememberAuth(headers) {
    if (!headers) return;
    try {
      let val = null;
      if (typeof headers.get === 'function') {
        val = headers.get('Authorization') || headers.get('authorization');
      } else if (Array.isArray(headers)) {
        for (const [k, v] of headers) {
          if (String(k).toLowerCase() === 'authorization') { val = v; break; }
        }
      } else if (typeof headers === 'object') {
        for (const k of Object.keys(headers)) {
          if (k.toLowerCase() === 'authorization') { val = headers[k]; break; }
        }
      }
      if (val && /^Bearer\s+/i.test(String(val))) {
        capturedToken = String(val).replace(/^Bearer\s+/i, '');
      }
    } catch (e) { /* ignore */ }
  }

  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function (input, init) {
      try {
        if (init && init.headers) rememberAuth(init.headers);
        if (input && typeof input === 'object' && input.headers) rememberAuth(input.headers);
      } catch (e) { /* ignore */ }
      return origFetch.apply(this, arguments);
    };
  }

  // 老式 XHR（比如某些 SDK）也顺手抓一下
  try {
    const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
      try {
        if (String(name).toLowerCase() === 'authorization') {
          rememberAuth({ Authorization: String(value) });
        }
      } catch (e) { /* ignore */ }
      return origSetHeader.apply(this, arguments);
    };
  } catch (e) { /* ignore */ }

  // 页面里可能把 token 存在某处，兜底扫一下（只读，不发送任何地方）
  function scanStorage() {
    if (capturedToken) return;
    try {
      const hays = [localStorage, sessionStorage];
      for (const store of hays) {
        for (let i = 0; i < store.length; i++) {
          const k = store.key(i);
          const v = store.getItem(k) || '';
          if (/^[A-Za-z0-9._-]{20,}$/.test(v) && (v.split('.').length === 3 || k.toLowerCase().includes('token') || k.toLowerCase().includes('session'))) {
            // 只在看起来像 JWT / token 时记录
            if (v.split('.').length === 3 || k.toLowerCase().includes('token')) {
              capturedToken = v;
              return;
            }
          }
        }
      }
    } catch (e) { /* ignore */ }
  }

  // ---- 2. 查询 /v1/deepseek/status ----
  async function fetchStatus() {
    scanStorage();
    const attempts = [];
    const tryOne = async (token) => {
      const headers = { Accept: 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      const r = await fetch('/v1/deepseek/status', { headers, credentials: 'include' });
      const text = await r.text();
      if (r.status === 200) {
        try { return { ok: true, data: JSON.parse(text) }; } catch (e) { return { ok: false, error: 'bad json' }; }
      }
      return { ok: false, status: r.status };
    };
    if (capturedToken) attempts.push(await tryOne(capturedToken));
    attempts.push(await tryOne(null));           // 走 cookie 会话
    if (!capturedToken && attempts[0] && attempts[0].status === 401) {
      // 还没有拿到 token，稍后重试
      return { ok: false, status: 401, needToken: true };
    }
    for (const a of attempts) if (a.ok) return a;
    return attempts[attempts.length - 1] || { ok: false };
  }

  // ---- 3. 渲染面板 ----
  function el(tag, style, text) {
    const e = document.createElement(tag);
    if (style) e.setAttribute('style', style);
    if (text != null) e.textContent = text;
    return e;
  }
  const fmt = (v) => {
    if (v == null || v === '') return '-';
    const n = Number(v);
    return isNaN(n) ? String(v) : n.toFixed(2);
  };

  let panel = null, body = null, statusLine = null;

  function ensurePanel() {
    if (panel && document.body.contains(panel)) return;
    panel = el('div', [
      'position:fixed', 'right:16px', 'bottom:64px', 'z-index:2147483000',
      'min-width:230px', 'max-width:320px', 'background:#171a20', 'color:#e8eaed',
      'border:1px solid #2b3340', 'border-radius:12px', 'padding:12px 14px',
      'font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace',
      'box-shadow:0 8px 24px rgba(0,0,0,.45)'
    ].join(';'));
    const head = el('div', 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px');
    head.appendChild(el('span', 'color:#4f8cff;font-weight:700;font-size:12px', 'MoonBit 365 额度'));
    const btns = el('span');
    const refresh = el('button', 'background:#232a35;color:#e8eaed;border:1px solid #2b3340;border-radius:6px;padding:2px 8px;margin-left:6px;cursor:pointer;font-size:11px', '刷新');
    refresh.onclick = () => { render(); };
    const close = el('button', 'background:transparent;color:#9aa3af;border:none;cursor:pointer;font-size:13px;margin-left:4px', '×');
    close.onclick = () => { panel.style.display = 'none'; };
    btns.appendChild(refresh); btns.appendChild(close);
    head.appendChild(btns);
    panel.appendChild(head);
    body = el('div');
    panel.appendChild(body);
    statusLine = el('div', 'color:#9aa3af;font-size:10px;margin-top:6px', '');
    panel.appendChild(statusLine);
    document.body.appendChild(panel);
  }

  function renderStatus(d) {
    body.innerHTML = '';
    if (!d.enabled) {
      body.appendChild(el('div', 'color:#f2b134', '代理未启用（enabled=false）'));
      return;
    }
    if (d.configured === false) {
      body.appendChild(el('div', 'color:#f2b134', '未配置：' + (d.config_error || 'unknown')));
      return;
    }
    if (d.credits_enabled && d.available_credits_cny != null) {
      const n = Number(d.available_credits_cny);
      const color = n < 2 ? '#f2b134' : '#38c172';
      const line = el('div', 'margin-bottom:6px');
      line.appendChild(el('span', 'color:#9aa3af', '可用余额  '));
      line.appendChild(el('b', 'color:' + color + ';font-size:15px', '¥' + fmt(d.available_credits_cny)));
      body.appendChild(line);
      if (d.next_expires_at) {
        body.appendChild(el('div', 'color:#9aa3af;font-size:11px;margin-bottom:6px', '最近到期：' + d.next_expires_at));
      }
    } else {
      body.appendChild(el('div', 'color:#f2b134;margin-bottom:6px', '积分余额未启用（credits_enabled=false）'));
    }
    const rows = [
      ['5 小时', 'five_hour_used_cny', 'five_hour_limit_cny'],
      ['本周', 'weekly_used_cny', 'weekly_limit_cny'],
      ['本月', 'monthly_used_cny', 'monthly_limit_cny'],
      ['总额', 'total_used_cny', 'total_limit_cny'],
    ];
    for (const [label, usedKey, limitKey] of rows) {
      const used = d[usedKey];
      const limit = d[limitKey];
      if (used == null && limit == null) continue;
      const line = el('div', 'display:flex;justify-content:space-between;gap:8px');
      line.appendChild(el('span', 'color:#9aa3af', label));
      const right = el('span');
      if (limit == null) {
        right.textContent = '已用 ¥' + fmt(used);
        right.setAttribute('style', 'color:#9aa3af');
      } else {
        const u = Number(used || 0), l = Number(limit);
        const ratio = l > 0 ? u / l : 0;
        right.textContent = '¥' + fmt(used) + ' / ¥' + fmt(limit);
        right.setAttribute('style', 'color:' + (ratio >= 1 ? '#e05a5a' : ratio >= 0.8 ? '#f2b134' : '#e8eaed'));
      }
      line.appendChild(right);
      body.appendChild(line);
    }
  }

  async function render() {
    try { ensurePanel(); } catch (e) { /* DOM 还没好 */ }
    if (!panel) return;
    try {
      if (!document.body.contains(panel)) document.body.appendChild(panel);
    } catch (e) { /* ignore */ }
    if (statusLine) statusLine.textContent = '查询中…';
    const res = await fetchStatus();
    if (!res.ok) {
      if (body) body.innerHTML = '';
      if (body) {
        if (res.needToken || res.status === 401) {
          body.appendChild(el('div', 'color:#f2b134', '未取到登录凭据（HTTP 401）'));
          body.appendChild(el('div', 'color:#9aa3af;font-size:11px', '请刷新页面后点“刷新”；脚本会复用页面自己的 Authorization 令牌。'));
        } else {
          body.appendChild(el('div', 'color:#f2b134', '查询失败' + (res.status ? '（HTTP ' + res.status + '）' : '')));
        }
      }
      if (statusLine) statusLine.textContent = '';
      return;
    }
    renderStatus(res.data);
    if (statusLine) statusLine.textContent = '更新于 ' + new Date().toLocaleTimeString() + (capturedToken ? ' · 已捕获令牌' : ' · cookie 会话');
  }

  // ---- 4. 挂载与自动刷新 ----
  function start() {
    if (!document.body) { setTimeout(start, 300); return; }
    render();
    setInterval(render, 60000);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
