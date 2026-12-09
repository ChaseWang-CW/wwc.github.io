/* semantic.js — 手机端本地语义检索（与桌面版同一套：bge-small-zh-v1.5 int8 + ONNX Runtime Web）
 *
 * 解决的是"大白话提问"：纯 BM25 只做字面匹配，问「柜子里防触电的东西要求」是零结果，
 * 语义能把 IEC 62271-201 的 8.3.3 找出来。
 *
 * 设计：
 *   · 模型 23 MB、wasm 11 MB、向量 1.7 MB，全部本地；首次启用时后台加载，之后秒开
 *   · 不破坏字面检索：融合用 RRF 且语义权重 0.55（<1），BM25 排第一的仍是第一
 *   · 加载失败自动退回纯 BM25，界面只提示一句，不阻塞任何操作
 */
(function (root) {
  'use strict';

  var CFG = {
    modelUrl: 'vendor/semantic/model.onnx',
    wasmDir: 'vendor/ort/',
    tokenizerUrl: 'data/tokenizer.json',
    metaUrl: 'data/sem.json',
    vectorsUrl: 'data/vectors.bin',
    maxLen: 512
  };

  var state = {
    ort: null,
    session: null,
    tokenizer: null,
    vectors: null,     // Float32Array（n*dim）
    ids: null,         // Int32Array
    dim: 512,
    n: 0,
    status: 'idle',    // idle | loading | ready | failed
    error: '',
    onStatus: null
  };

  function setStatus(s, msg) {
    state.status = s;
    state.error = msg || '';
    if (state.onStatus) {
      try { state.onStatus(s, state.error); } catch (e) { }
    }
  }

  /* ------------------------------------------------ WordPiece 分词 */

  var RE_WS = /[\s\u00a0]+/g;
  var RE_CTRL = /[\u0000-\u0008\u000b-\u001f\u007f\ufffd]/g;
  var RE_CJK = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/;
  var RE_PUNCT = /[\u0021-\u002f\u003a-\u0040\u005b-\u0060\u007b-\u007e\u00a1-\u00bf\u2000-\u206f\u3000-\u303f\uff00-\uffef]/;

  function cleanText(t) {
    t = String(t || '');
    t = t.replace(RE_CTRL, '');
    t = t.replace(/\s+/g, ' ');
    return t.trim();
  }

  function padCjk(t) {
    var out = [];
    for (var i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (RE_CJK.test(ch)) out.push(' ', ch, ' ');
      else out.push(ch);
    }
    return out.join('');
  }

  /** BertPreTokenizer：空白 + 标点各自切开，汉字逐字 */
  function preTokenize(t) {
    var out = [];
    var buf = '';
    for (var i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (ch === ' ' || ch === '\t' || ch === '\n') {
        if (buf) { out.push(buf); buf = ''; }
        continue;
      }
      if (RE_PUNCT.test(ch)) {
        if (buf) { out.push(buf); buf = ''; }
        out.push(ch);
        continue;
      }
      buf += ch;
    }
    if (buf) out.push(buf);
    return out;
  }

  function wordPiece(word, vocab, unk) {
    if (vocab[word] !== undefined) return [vocab[word]];
    var ids = [];
    var start = 0;
    while (start < word.length) {
      var end = word.length;
      var found = null;
      while (start < end) {
        var sub = word.slice(start, end);
        if (start > 0) sub = '##' + sub;
        if (vocab[sub] !== undefined) { found = vocab[sub]; break; }
        end--;
      }
      if (found === null) return [unk];
      ids.push(found);
      start = end;
    }
    return ids;
  }

  function encodeText(text) {
    var tk = state.tokenizer;
    var t = cleanText(text).toLowerCase();
    t = padCjk(t);
    var words = preTokenize(t);
    var ids = [tk.cls];
    for (var i = 0; i < words.length; i++) {
      var sub = wordPiece(words[i], tk.vocab, tk.unk);
      for (var j = 0; j < sub.length; j++) {
        if (ids.length >= CFG.maxLen - 1) break;
        ids.push(sub[j]);
      }
      if (ids.length >= CFG.maxLen - 1) break;
    }
    ids.push(tk.sep);
    return ids;
  }

  /* ------------------------------------------------ 向量 */

  function halfToFloat(h) {
    var s = (h & 0x8000) >> 15;
    var e = (h & 0x7c00) >> 10;
    var f = h & 0x03ff;
    if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
    if (e === 31) return f ? NaN : (s ? -Infinity : Infinity);
    return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
  }

  async function loadVectors() {
    var meta = await (await fetch(CFG.metaUrl, { cache: 'force-cache' })).json();
    state.dim = meta.dim || 512;
    state.n = meta.n || 0;
    state.ids = Int32Array.from(meta.ids || []);
    var buf = await (await fetch(CFG.vectorsUrl, { cache: 'force-cache' })).arrayBuffer();
    var half = new Uint16Array(buf);
    var mat = new Float32Array(half.length);
    for (var i = 0; i < half.length; i++) mat[i] = halfToFloat(half[i]);
    state.vectors = mat;
  }

  function queryText(question) {
    // 中文模型：英文/韩文提问先经术语表换成中文（与桌面 build_query_text 一致）
    var q = String(question || '');
    try {
      if (root.SpecGlossary) {
        var terms = root.SpecGlossary.detectTerms(q);
        var zh = [];
        for (var i = 0; i < terms.length; i++) {
          var vs = root.SpecGlossary.variantsOf([terms[i]]);
          for (var j = 0; j < vs.length; j++) {
            if (/[\u4e00-\u9fff]/.test(vs[j])) { zh.push(vs[j]); break; }
          }
        }
        if (zh.length) return (q + ' ' + zh.join(' ')).trim();
      }
    } catch (e) { /* ignore */ }
    return q;
  }

  async function embed(text) {
    if (!state.session) throw new Error('模型未加载');
    var ids = encodeText(text);
    var seq = ids.length;
    var feeds = {};
    var big = new BigInt64Array(seq);
    var mask = new BigInt64Array(seq);
    for (var i = 0; i < seq; i++) { big[i] = BigInt(ids[i]); mask[i] = 1n; }

    var names = state.session.inputNames || [];
    var ort = state.ort;
    var dims = [1, seq];
    feeds[names.indexOf('token_type_ids') >= 0 ? 'token_type_ids'
      : 'input_ids'] = new ort.Tensor('int64', big, dims);
    if (names.indexOf('input_ids') >= 0) {
      feeds['input_ids'] = new ort.Tensor('int64', big, dims);
    }
    feeds['attention_mask'] = new ort.Tensor('int64', mask, dims);
    if (names.indexOf('token_type_ids') >= 0) {
      feeds['token_type_ids'] = new ort.Tensor('int64', new BigInt64Array(seq), dims);
    }

    var out = await state.session.run(feeds);
    var first = out[state.session.outputNames[0]] || out[Object.keys(out)[0]];
    var data = first.data;
    var v = new Float32Array(data.length);
    var norm = 0;
    for (var k = 0; k < data.length; k++) { v[k] = data[k]; norm += data[k] * data[k]; }
    norm = Math.sqrt(norm) || 1;
    for (var m = 0; m < v.length; m++) v[m] /= norm;
    return v;
  }

  async function search(question, topk) {
    topk = topk || 60;
    if (state.status !== 'ready' || !state.vectors) return [];
    var qv = await embed(queryText(question));
    if (!qv.length) return [];
    var dim = state.dim;
    var n = state.n;
    var mat = state.vectors;
    var heap = [];
    for (var i = 0; i < n; i++) {
      var off = i * dim;
      var s = 0;
      for (var d = 0; d < dim; d++) s += mat[off + d] * qv[d];
      heap.push({ cid: state.ids[i], sim: s });
    }
    heap.sort(function (a, b) { return b.sim - a.sim; });
    return heap.slice(0, Math.min(topk, heap.length));
  }

  /* ------------------------------------------------ 加载 */

  async function load() {
    if (state.status === 'ready' || state.status === 'loading') return state.status;
    setStatus('loading');
    try {
      // 1) tokenizer
      state.tokenizer = await (await fetch(CFG.tokenizerUrl, { cache: 'force-cache' })).json();
      CFG.maxLen = state.tokenizer.maxLen || 512;

      // 2) onnxruntime-web（wasm 后端，单线程：不依赖 SharedArrayBuffer）
      var ort = await loadOrt();
      state.ort = ort;
      // 必须是绝对/带 ./ 的 URL：ORT 内部用动态 import() 加载 .mjs，
      // 裸相对路径（vendor/ort/xxx.mjs）在 import() 里会被当成模块名而报错。
      ort.env.wasm.wasmPaths = new URL(CFG.wasmDir, location.href).href;
      ort.env.wasm.numThreads = 1;
      ort.env.logLevel = 'error';

      // 3) 模型 + 向量
      await loadVectors();
      state.session = await ort.InferenceSession.create(CFG.modelUrl, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all'
      });
      setStatus('ready');
      return 'ready';
    } catch (e) {
      setStatus('failed', String((e && e.message) || e).slice(0, 160));
      return 'failed';
    }
  }

  function loadOrt() {
    return new Promise(function (resolve, reject) {
      if (root.ort) { resolve(root.ort); return; }
      var s = document.createElement('script');
      s.src = 'vendor/ort/ort.wasm.min.js';
      s.onload = function () { root.ort ? resolve(root.ort) : reject(new Error('ort 未就绪')); };
      s.onerror = function () { reject(new Error('onnxruntime 加载失败')); };
      document.head.appendChild(s);
    });
  }

  root.SpecSem = {
    load: load,
    search: search,
    status: function () { return state.status; },
    error: function () { return state.error; },
    vectors: function () { return state.n; },
    onStatus: function (fn) { state.onStatus = fn; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
