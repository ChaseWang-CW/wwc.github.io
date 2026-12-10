/* ocr.js — 扫描版 PDF 的联网 OCR（OpenAI 兼容的视觉模型接口）
 *
 * 为什么走这条路：扫描件没有文字层，手机端无法像桌面版那样调用系统 OCR。
 * 这里把 PDF 每页渲染成图片，交给任意「OpenAI 兼容」的多模态接口转成文字，
 * 拿回文字后仍由本机完成分块与建索引（与内置规范完全同一套）。
 *
 * 配置（存在本机 localStorage，不上传）：
 *   baseUrl  例如 https://dashscope.aliyuncs.com/compatible-mode/v1
 *   apiKey   你的 key
 *   model    例如 qwen-vl-max / gpt-4o-mini / glm-4v
 *
 * 注意：只有「你点了 OCR」才会联网，且只发送页面图片；文字结果缓存在本机，
 * 中断后重来只补没做完的页。
 */
(function (root) {
  'use strict';

  var CFG = {
    renderWidth: 1400,
    jpegQuality: 0.82,
    concurrency: 2,
    retries: 2,
    timeoutMs: 120000,
    prompt: 'Transcribe every line of text in this page image. '
      + 'Keep the reading order and one line per text line. '
      + 'Do not translate, summarise, or add commentary. '
      + 'If a line cannot be read, skip it. Output plain text only.'
  };

  var pdfjsLib = null;

  async function loadPdfjs() {
    if (pdfjsLib) return pdfjsLib;
    pdfjsLib = await import(new URL('vendor/pdfjs/pdf.min.mjs', location.href).href);
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
    } catch (e) { }
    return pdfjsLib;
  }

  /* ------------------------------------------------ 配置 */

  function getConfig() {
    try {
      var raw = localStorage.getItem('specai.ocr');
      if (!raw) return { baseUrl: '', apiKey: '', model: '' };
      var o = JSON.parse(raw) || {};
      return { baseUrl: o.baseUrl || '', apiKey: o.apiKey || '', model: o.model || '' };
    } catch (e) {
      return { baseUrl: '', apiKey: '', model: '' };
    }
  }

  function setConfig(cfg) {
    localStorage.setItem('specai.ocr', JSON.stringify({
      baseUrl: (cfg.baseUrl || '').trim().replace(/\/+$/, ''),
      apiKey: (cfg.apiKey || '').trim(),
      model: (cfg.model || '').trim()
    }));
  }

  function configured() {
    var c = getConfig();
    return !!(c.baseUrl && c.apiKey && c.model);
  }

  /* ------------------------------------------------ 渲染页面 */

  async function renderPage(doc, pageNo) {
    var page = await doc.getPage(pageNo);
    var viewport = page.getViewport({ scale: 1 });
    var scale = Math.min(3, CFG.renderWidth / viewport.width);
    var vp = page.getViewport({ scale: scale });
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    var url = canvas.toDataURL('image/jpeg', CFG.jpegQuality);
    try { page.cleanup(); } catch (e) { }
    canvas.width = 0;
    canvas.height = 0;
    return url;
  }

  /* ------------------------------------------------ 调模型 */

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  async function ocrImage(dataUrl, cfg, signal) {
    var body = {
      model: cfg.model,
      temperature: 0,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: CFG.prompt },
          { type: 'image_url', image_url: { url: dataUrl } }
        ]
      }]
    };
    var res = await fetch(cfg.baseUrl + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + cfg.apiKey
      },
      body: JSON.stringify(body),
      signal: signal
    });
    if (!res.ok) {
      var t = '';
      try { t = await res.text(); } catch (e) { }
      throw new Error('HTTP ' + res.status + ' ' + String(t).slice(0, 160));
    }
    var j = await res.json();
    var msg = j.choices && j.choices[0] && j.choices[0].message;
    var text = '';
    if (msg) {
      if (typeof msg.content === 'string') text = msg.content;
      else if (msg.content && msg.content.length) {
        text = msg.content.map(function (c) { return c.text || ''; }).join('');
      }
    }
    return String(text || '').trim();
  }

  async function withRetry(fn, tries) {
    var last = null;
    for (var i = 0; i <= tries; i++) {
      try { return await fn(); } catch (e) {
        last = e;
        if (String(e && e.name) === 'AbortError') throw e;
        if (i < tries) await sleep(1200 * (i + 1));
      }
    }
    throw last;
  }

  /* ------------------------------------------------ 缓存（断点续传） */

  var DB_NAME = 'specai';
  var STORE = 'ocrpages';
  var _db = null;

  function db() {
    if (_db) return Promise.resolve(_db);
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = function () {
        var d = req.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'k' });
        if (!d.objectStoreNames.contains('userdocs')) d.createObjectStore('userdocs', { keyPath: 'key' });
      };
      req.onblocked = function () {
        console.warn('[ocr] IndexedDB 升级被其它连接阻塞');
      };
      req.onsuccess = function () { _db = req.result; resolve(_db); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function cacheGet(k) {
    return db().then(function (d) {
      return new Promise(function (resolve) {
        var r = d.transaction(STORE, 'readonly').objectStore(STORE).get(k);
        r.onsuccess = function () { resolve(r.result ? r.result.t : null); };
        r.onerror = function () { resolve(null); };
      });
    });
  }

  function cachePut(k, t) {
    return db().then(function (d) {
      return new Promise(function (resolve) {
        var r = d.transaction(STORE, 'readwrite').objectStore(STORE).put({ k: k, t: t });
        r.onsuccess = function () { resolve(true); };
        r.onerror = function () { resolve(false); };
      });
    });
  }

  function cacheClear(prefix) {
    return db().then(function (d) {
      return new Promise(function (resolve) {
        var st = d.transaction(STORE, 'readwrite').objectStore(STORE);
        var r = st.openCursor();
        var n = 0;
        r.onsuccess = function () {
          var cur = r.result;
          if (!cur) { resolve(n); return; }
          if (!prefix || String(cur.key).indexOf(prefix) === 0) { cur.delete(); n++; }
          cur.continue();
        };
        r.onerror = function () { resolve(n); };
      });
    });
  }

  /* ------------------------------------------------ 主流程 */

  /**
   * @param {ArrayBuffer} arrayBuffer PDF 原始字节
   * @param {string} token  用作缓存前缀（同一文件可断点续传）
   * @param {function} onProgress (pct, msg, extra)
   * @param {AbortSignal} signal
   * @param {Array} pagesWanted 可选：只 OCR 这些页码（1 起）
   */
  async function ocrPdf(arrayBuffer, token, onProgress, signal, pagesWanted) {
    var cfg = getConfig();
    if (!cfg.baseUrl || !cfg.apiKey || !cfg.model) throw new Error('NO_CONFIG');

    var lib = await loadPdfjs();
    var doc = await lib.getDocument({ data: arrayBuffer }).promise;
    var total = doc.numPages;
    var list = pagesWanted && pagesWanted.length ? pagesWanted.slice() : null;
    if (!list) {
      list = [];
      for (var i = 1; i <= total; i++) list.push(i);
    }

    var say = function (pct, msg, extra) { if (onProgress) onProgress(pct, msg, extra || {}); };
    var results = {};
    var done = 0;
    var failed = [];

    say(2, '准备 OCR：共 ' + list.length + ' 页', { total: list.length });

    // 先看缓存
    for (var c = 0; c < list.length; c++) {
      var got = await cacheGet(token + ':' + list[c]);
      if (got !== null && got !== undefined) {
        results[list[c]] = got;
        done++;
      }
    }
    if (done) say(2 + 90 * done / list.length, '已复用缓存 ' + done + ' 页', { total: list.length, done: done });

    var queue = list.filter(function (n) { return results[n] === undefined; });
    var cursor = 0;

    async function worker() {
      while (cursor < queue.length) {
        if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError');
        var n = queue[cursor++];
        try {
          window.__ocrLog = (window.__ocrLog || []).concat(['render ' + n]);
          var png = await renderPage(doc, n);
          window.__ocrLog = window.__ocrLog.concat(['rendered ' + n + ' ' + (png || '').length]);
          var text = await withRetry(function () { return ocrImage(png, cfg, signal); }, CFG.retries);
          results[n] = text;
          await cachePut(token + ':' + n, text);
          done++;
          say(2 + 90 * done / list.length,
            '识别中 ' + done + ' / ' + list.length + ' 页',
            { total: list.length, done: done });
        } catch (e) {
          if (String(e && e.name) === 'AbortError') throw e;
          window.__ocrLog = (window.__ocrLog || []).concat(['fail ' + n + ': ' + String((e && e.message) || e)]);
          failed.push({ page: n, error: String((e && e.message) || e) });
          done++;
          say(2 + 90 * done / list.length, '第 ' + n + ' 页失败，继续',
            { total: list.length, done: done, failed: failed.length });
        }
      }
    }

    var workers = [];
    for (var w = 0; w < Math.min(CFG.concurrency, queue.length || 1); w++) workers.push(worker());
    try {
      await Promise.all(workers);
    } finally {
      try { doc.destroy(); } catch (e) { }
    }
    if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError');

    // 按页序拼起来（用 \f 分页，与桌面版 OCR 文本一致）
    var pages = list.map(function (n) { return results[n] || ''; });
    var text = pages.join('\f');
    say(100, 'OCR 完成', { total: list.length, failed: failed.length });
    return { text: text, pageCount: list.length, failed: failed, total: total };
  }

  /** 连通性自检：发一张 1×1 图，看接口是否可用 */
  async function testConnection() {
    var cfg = getConfig();
    if (!cfg.baseUrl || !cfg.apiKey || !cfg.model) throw new Error('NO_CONFIG');
    var png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    var t = await ocrImage(png, cfg, undefined);
    return { ok: true, sample: String(t).slice(0, 40) };
  }

  root.SpecOCR = {
    getConfig: getConfig,
    setConfig: setConfig,
    configured: configured,
    testConnection: testConnection,
    ocrPdf: ocrPdf,
    clearCache: cacheClear
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
