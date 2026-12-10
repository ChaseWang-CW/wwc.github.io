/* engine.js — 检索内核（BM25 + 覆盖率加权 + 短语加成），桌面版 store.py/service.py 的 JS 移植
 *
 * 关键点：知识库只有 927 条条款、36 万条倒排记录，完全可以整体放进手机内存，
 * 因此不需要 SQLite/WASM，纯 JS 就能做到与桌面版一致的排序结果。
 */
(function (root) {
  'use strict';

  var K1 = 1.5;
  var B = 0.6;
  var MAX_POSTINGS = 20000;
  var MAX_DF_RATIO = 0.55;
  var ALL_MODE_RATIO = 0.30;
  var ALL_MODE_MAX = 150;

  var KW_STOP = new Set(('规定 要求 多少 如何 什么 是否 可以 应当 不得 必须 进行 采用 使用 以及 或者 ' +
    '其中 对于 关于 一般 通常 主要 有关 相关 以上 以下 不应 不宜 最小 最大 时候 问题 情况 怎么 哪些 哪个').split(/\s+/));

  var state = {
    manifest: null,
    docs: [],
    docById: new Map(),
    chunks: [],          // 原始紧凑数组
    byId: new Map(),     // id -> row object
    ordered: [],         // row objects, seq order
    vocab: {},
    postings: {},
    phrases: {},
    tables: [],            // 结构化表格（桌面版 2.5 的 tables 表）
    figures: [],           // 插图元数据（图片本体暂不随包）
    n: 0,
    avgdl: 1,
    extras: false,         // 质量增强（缩写归一 / 排版归一）：默认关，测试时可与桌面版严格对齐
    userDocIds: []         // 用户自己上传的规范（doc_id 从 USER_DOC_BASE 起）
  };

  var USER_DOC_BASE = 900000;   // 用户文档 id 偏移，避免与内置库撞号

  var STATUS_LABEL = {
    current: ['现行', 'Current', '현행'],
    superseded: ['已被替代', 'Superseded', '대체됨'],
    withdrawn: ['已废止', 'Withdrawn', '폐지됨']
  };

  function statusLabel(status, lang) {
    var idx = lang === 'en' ? 1 : (lang === 'ko' ? 2 : 0);
    var pair = STATUS_LABEL[status] || STATUS_LABEL.current;
    return pair[idx];
  }

  function rowOf(c) {
    return {
      id: c[0], docId: c[1], seq: c[2], chapter: c[3], sec: c[4], heading: c[5],
      ps: c[6], pe: c[7], dl: c[8], text: c[9] || '', zh: c[10] || '', ko: c[11] || ''
    };
  }

  function init(data) {
    state.manifest = data.manifest;
    state.extras = data.extras === true;
    state.docs = (data.manifest && data.manifest.docs) || [];
    state.n = (data.manifest && data.manifest.n) || 0;
    state.avgdl = (data.manifest && data.manifest.avgdl) || 1;
    state.vocab = (data.index && data.index.v) || {};
    state.postings = (data.index && data.index.p) || {};
    state.phrases = (data.index && data.index.h) || {};
    state.tables = data.tables || [];
    state.figures = data.figures || [];
    state._tablesByDoc = null;
    state._figuresByDoc = null;
    state._secIndex = null;
    state.indexReady = !!(data.index && data.index.v);
    state.chunks = data.chunks || [];
    state.byId = new Map();
    state.docById = new Map();
    var ordered = [];
    for (var i = 0; i < state.chunks.length; i++) {
      var r = rowOf(state.chunks[i]);
      state.byId.set(r.id, r);
      ordered.push(r);
    }
    ordered.sort(function (a, b) { return a.id - b.id; });
    state.ordered = ordered;
    state.docs.forEach(function (d) { state.docById.set(d.id, d); });
  }

  /**
   * 合并一份用户上传的规范：条款、倒排表、文档信息一起进内存。
   * 索引里存的是「文档内序号」，这里换算成全局 chunk_id。
   */
  function mergeUserDoc(rec) {
    if (!rec || !rec.chunks || !rec.chunks.length) return 0;
    var docId = USER_DOC_BASE + (rec.docIndex || 1);
    if (state.docById.has(docId)) return 0;

    var chunkIds = [];
    var nextId = state._userChunkSeq || 0;
    for (var i = 0; i < rec.chunks.length; i++) {
      var c = rec.chunks[i];
      var id = nextId++;
      chunkIds.push(id);
      var row = {
        id: id, docId: docId, seq: c.seq || i,
        chapter: c.chapter || '', sec: c.section_no || '', heading: c.heading || '',
        ps: c.page_start || 0, pe: c.page_end || 0,
        dl: c.dl || SpecText.tokenize(c.text || '').length,
        text: c.text || '', zh: c.text_zh || '', ko: c.text_ko || ''
      };
      state.byId.set(id, row);
      state.ordered.push(row);
    }
    state._userChunkSeq = nextId;

    var postings = rec.postings || {};
    Object.keys(postings).forEach(function (tok) {
      var src = postings[tok];
      var dst = state.postings[tok];
      if (!dst) { dst = []; state.postings[tok] = dst; }
      var before = dst.length / 2;
      for (var k = 0; k < src.length; k += 2) {
        dst.push(chunkIds[src[k]], src[k + 1]);
      }
      var added = dst.length / 2 - before;
      state.vocab[tok] = (state.vocab[tok] || 0) + added;
    });

    var doc = {
      id: docId,
      key: rec.key,
      title: rec.title,
      code: rec.code || '',
      edition: rec.edition || '',
      issued: rec.issued || '',
      page_count: rec.pageCount || 0,
      chunk_count: rec.chunks.length,
      char_count: rec.chunks.reduce(function (a, c) { return a + (c.text || '').length; }, 0),
      status: 'current',
      subtitle: '', subtitle_zh: '',
      userAdded: true,
      pdfParts: [], pdfMirror: ''
    };
    state.docs.push(doc);
    state.docById.set(docId, doc);
    state.userDocIds.push(docId);

    // 全局统计更新（BM25 用 n 与 avgdl）
    state.n = state.ordered.length;
    var total = 0;
    for (var m = 0; m < state.ordered.length; m++) total += state.ordered[m].dl || 0;
    state.avgdl = state.ordered.length ? total / state.ordered.length : 1;
    state._secIndex = null;
    return docId;
  }

  /** 移除用户文档（内存侧） */
  function removeUserDoc(docId) {
    if (state.userDocIds.indexOf(docId) < 0) return false;
    var ids = new Set();
    state.ordered = state.ordered.filter(function (r) {
      if (r.docId === docId) { ids.add(r.id); return false; }
      return true;
    });
    ids.forEach(function (id) { state.byId.delete(id); });
    state.docs = state.docs.filter(function (d) { return d.id !== docId; });
    state.docById.delete(docId);
    state.userDocIds = state.userDocIds.filter(function (x) { return x !== docId; });
    // 倒排表重建（用户文档量小，直接扫一遍更快也更稳）
    state.postings = {};
    state.vocab = {};
    for (var i = 0; i < state.ordered.length; i++) {
      var row = state.ordered[i];
      var toks = SpecText.tokenize(row.text || '');
      var seen = new Map();
      for (var j = 0; j < toks.length; j++) seen.set(toks[j], (seen.get(toks[j]) || 0) + 1);
      seen.forEach(function (c, tok) {
        var arr = state.postings[tok];
        if (!arr) { arr = []; state.postings[tok] = arr; }
        arr.push(row.id, c);
        state.vocab[tok] = (state.vocab[tok] || 0) + 1;
      });
    }
    state.n = state.ordered.length;
    state._secIndex = null;
    return true;
  }

  /** 索引（3.7 MB）可以晚于界面加载：界面先用 chunks，索引到了再置入 */
  function setIndex(index) {
    state.vocab = (index && index.v) || {};
    state.postings = (index && index.p) || {};
    state.phrases = (index && index.h) || {};
    state.indexReady = !!(index && index.v);
    return state.indexReady;
  }

  function isIndexReady() {
    return !!state.indexReady;
  }


  function docTitle(docId) {
    var d = state.docById.get(docId);
    return d ? d.title : '';
  }

  /* ------------------------------------------------------------ BM25 */

  function digitPenalty(text) {
    if (!text) return 1.0;
    var digits = 0;
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c >= 48 && c <= 57) digits++;
    }
    var ratio = digits / text.length;
    if (ratio <= 0.16) return 1.0;
    return 1.0 / (1.0 + 7.0 * (ratio - 0.16));
  }

  function applyPhraseBonus(scores, phrases, n) {
    // 与桌面版 _apply_phrase_bonus_indexed 一致：查预建的短语索引，不再扫全文
    var base = 0;
    scores.forEach(function (v) { if (v > base) base = v; });
    if (base <= 0 || !phrases.length) return;

    var cand = [];
    var seen = new Set();
    for (var i = 0; i < phrases.length; i++) {
      var ph = String(phrases[i] || '').trim().toLowerCase();
      if (ph.length < 4 || seen.has(ph)) continue;
      seen.add(ph);
      cand.push(ph);
    }
    if (!cand.length) return;

    var df = new Map();
    var perChunk = new Map();
    for (var j = 0; j < cand.length; j++) {
      var ids = state.phrases[cand[j]];
      if (!ids || !ids.length) continue;
      df.set(cand[j], ids.length);
      for (var k = 0; k < ids.length; k++) {
        var cid = ids[k];
        var arr = perChunk.get(cid);
        if (!arr) { arr = []; perChunk.set(cid, arr); }
        arr.push(cand[j]);
      }
    }
    if (!perChunk.size) return;

    var weight = new Map();
    df.forEach(function (cnt, ph2) {
      var idf = Math.log(1.0 + Math.max(1, n) / Math.max(1, cnt));
      weight.set(ph2, Math.min(3.0, 0.34 * idf));
    });

    perChunk.forEach(function (phs, chunkId) {
      var add = 0;
      for (var a = 0; a < phs.length; a++) add += weight.get(phs[a]) || 0;
      if (add > 0) scores.set(chunkId, (scores.get(chunkId) || 0) + base * add);
    });
  }

  /** BM25 检索 + 短语命中加成，返回 [[score, row], ...]（已排序）。
   *  aliasTokens：由缩写扩展出来的词，只参与加分，不计入覆盖率分母（否则会稀释相关性）。
   */
  function kbSearch(tokens, topk, phrases, aliasTokens) {
    topk = topk || 6;
    phrases = phrases || [];
    if (!tokens.length && !phrases.length) return [];
    var n = state.n;
    if (n <= 0) return [];
    var avgdl = state.avgdl || 1;

    var tfs = new Map();
    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      if (!tk) continue;
      tfs.set(tk, (tfs.get(tk) || 0) + 1);
    }
    var uniq = [];
    tfs.forEach(function (_v, k) { uniq.push(k); });
    if (!uniq.length) return [];

    var dfmap = new Map();
    for (var u = 0; u < uniq.length; u++) {
      var d = state.vocab[uniq[u]];
      if (d) dfmap.set(uniq[u], d);
    }

    var usable = [];
    for (var j = 0; j < uniq.length; j++) {
      var t = uniq[j];
      var df = dfmap.get(t) || 0;
      if (df <= 0) continue;
      if (df > Math.max(50, n * MAX_DF_RATIO)) continue;
      usable.push(t);
    }
    if (!usable.length) return [];

    // 覆盖率只统计"提问本身的词"，缩写扩展词不算分母
    var core = usable;
    if (aliasTokens && aliasTokens.size) {
      core = usable.filter(function (t2) { return !aliasTokens.has(t2); });
      if (!core.length) core = usable;
    }
    var coreSet = new Set(core);
    var denom = core.length;

    var scores = new Map();
    var matched = new Map();
    for (var s = 0; s < usable.length; s++) {
      var tok = usable[s];
      var dfv = dfmap.get(tok) || 0;
      var idf = Math.log(1.0 + (n - dfv + 0.5) / (dfv + 0.5));
      var qw = tfs.get(tok) || 0;
      var posts = state.postings[tok];
      if (!posts || !posts.length) continue;
      var limit = Math.min(posts.length, MAX_POSTINGS * 2);
      for (var p = 0; p < limit; p += 2) {
        var cid = posts[p];
        var tf = posts[p + 1];
        var row = state.byId.get(cid);
        if (!row) continue;
        var dl = row.dl || 0;
        var denomDl = tf + K1 * (1 - B + B * dl / avgdl);
        scores.set(cid, (scores.get(cid) || 0) + qw * idf * (tf * (K1 + 1)) / denomDl);
        var set = matched.get(cid);
        if (!set) { set = new Set(); matched.set(cid, set); }
        set.add(tok);
      }
    }
    if (!scores.size) return [];


    scores.forEach(function (sc, cid) {
      var set = matched.get(cid);
      var coreHits = 0;
      set.forEach(function (tk) { if (coreSet.has(tk)) coreHits++; });
      var cov = Math.min(1, coreHits / denom);
      scores.set(cid, sc * (0.15 + 0.85 * cov * cov));
    });

    if (phrases.length) applyPhraseBonus(scores, phrases, n);
    if (!scores.size) return [];

    var ranked = [];
    scores.forEach(function (v, k) { ranked.push([k, v]); });
    ranked.sort(function (a, b) { return b[1] - a[1]; });

    var cand = ranked.slice(0, topk <= 0 ? 600 : Math.max(topk * 6, 40));
    var phLow = [];
    for (var q = 0; q < phrases.length; q++) {
      if (phrases[q].length >= 3) phLow.push(phrases[q].toLowerCase());
    }

    var out = [];
    for (var c = 0; c < cand.length; c++) {
      var id = cand[c][0];
      var sc2 = cand[c][1];
      var r2 = state.byId.get(id);
      if (!r2) continue;
      if (phLow.length) {
        var hl = ((r2.heading || '') + ' ' + (r2.chapter || '')).toLowerCase();
        for (var h = 0; h < phLow.length; h++) {
          if (hl.indexOf(phLow[h]) >= 0) { sc2 *= 1.8; break; }
        }
      }
      out.push([sc2 * digitPenalty(r2.text), r2]);
    }
    out.sort(function (a, b) { return b[0] - a[0]; });
    return out;
  }

  /* ------------------------------------------------------------ 业务编排 */

  function chunksBySection(secno, limit) {
    limit = limit || 30;
    var out = [];
    for (var i = 0; i < state.ordered.length && out.length < limit; i++) {
      var r = state.ordered[i];
      if (r.sec === secno || (r.sec && r.sec.indexOf(secno) === 0)) out.push(r);
    }
    return out;
  }

  function longestSpans(text, corpus, out, lo, hi, maxLen, minLen) {
    maxLen = maxLen || 14;
    minLen = minLen || 2;
    if (hi - lo < minLen) return;
    for (var len = Math.min(hi - lo, maxLen); len >= minLen; len--) {
      for (var i = lo; i <= hi - len; i++) {
        var seg = text.slice(i, i + len);
        if (corpus.indexOf(seg) >= 0) {
          out.push(seg);
          longestSpans(text, corpus, out, lo, i, maxLen, minLen);
          longestSpans(text, corpus, out, i + len, hi, maxLen, minLen);
          return;
        }
      }
    }
  }

  function deriveKeywords(zhText, rows, limit) {
    limit = limit || 8;
    if (!zhText) return [];
    var corpus = rows.map(function (r) { return r.text || ''; }).join('\n').slice(0, 20000);
    if (!corpus) return [];
    var low = corpus.toLowerCase();

    var found = [];
    SpecGlossary.variantsOf(SpecGlossary.detectTerms(zhText)).forEach(function (v) {
      if (v.length >= 2 && low.indexOf(v.toLowerCase()) >= 0) found.push(v);
    });

    var runs = zhText.match(/[\u3400-\u4dbf\u4e00-\u9fff]+/g) || [];
    runs.forEach(function (run) {
      if (run.length < 2) return;
      longestSpans(run, corpus, found, 0, run.length);
    });

    found.sort(function (a, b) { return b.length - a.length; });
    var out = [];
    for (var i = 0; i < found.length; i++) {
      var s = found[i];
      if (KW_STOP.has(s)) continue;
      var dup = false;
      for (var j = 0; j < out.length; j++) {
        if (out[j].toLowerCase().indexOf(s.toLowerCase()) >= 0) { dup = true; break; }
      }
      if (dup) continue;
      out.push(s);
      if (out.length >= limit) break;
    }
    return out;
  }

  /**
   * 排版归一（仅质量增强模式）：
   *   1) OCR 把表格按单元格拆成「一行一两个词」时，合并成正常段落
   *   2) 目录式的裸编号行（42.2: / 5.2.2: / 6.8: / a)）并入相邻句子，避免出现
   *      "limited to one range of 40 oc / 42.2: / 5.2.2: / 6.8: / to -25 oc." 这种碎片
   */
  var RE_BARE_NUM = /^\(?\d+(?:\.\d+)*[:：.)]?$/;
  var RE_BARE_LETTER = /^\(?[a-z][)）.:]?$/i;

  function joinBareNumbers(text) {
    var lines = String(text || '').split('\n');
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      var t = raw.trim();
      if (!t) continue;
      var bare = RE_BARE_NUM.test(t) || (t.length <= 4 && RE_BARE_LETTER.test(t));
      if (bare && out.length) {
        out[out.length - 1] = out[out.length - 1].replace(/\s+$/, '') + ' ' + t;
      } else if (bare) {
        out.push(t);          // 段首就是编号：保留，不往前贴
      } else {
        out.push(raw);
      }
    }
    return out.join('\n');
  }

  function tidyLayout(text) {
    var out = joinBareNumbers(text);
    var lines = out.split('\n');
    var nonEmpty = 0;
    var short = 0;
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim();
      if (!t) continue;
      nonEmpty++;
      if (t.length <= 18) short++;
    }
    if (nonEmpty < 6 || short / nonEmpty < 0.6) return out;
    var joined = [];
    for (var j = 0; j < lines.length; j++) {
      var s = lines[j].trim();
      if (s) joined.push(s);
    }
    return joined.join(' ');
  }

  /* ---------------- 文档状态 / 副标题 / 表格 / 兄弟条款 / 交叉引用 ---------------- */

  function docStatus(docId, lang) {
    var d = state.docById.get(docId) || {};
    var st = d.status || 'current';
    return {
      status: st,
      label: statusLabel(st, lang || 'zh'),
      superseded_by: d.superseded_by || '',
      edition: d.edition || '',
      issued: d.issued || ''
    };
  }

  function subtitleOf(docId) {
    var d = state.docById.get(docId) || {};
    return [d.subtitle || '', d.subtitle_zh || ''];
  }

  function tablesByDoc() {
    if (!state._tablesByDoc) {
      var m = new Map();
      for (var i = 0; i < state.tables.length; i++) {
        var t = state.tables[i];
        var arr = m.get(t.doc);
        if (!arr) { arr = []; m.set(t.doc, arr); }
        arr.push(t);
      }
      m.forEach(function (arr) { arr.sort(function (a, b) { return a.page - b.page || a.id - b.id; }); });
      state._tablesByDoc = m;
    }
    return state._tablesByDoc;
  }

  function figuresByDoc() {
    if (!state._figuresByDoc) {
      var m = new Map();
      for (var i = 0; i < state.figures.length; i++) {
        var f = state.figures[i];
        var arr = m.get(f.doc);
        if (!arr) { arr = []; m.set(f.doc, arr); }
        arr.push(f);
      }
      state._figuresByDoc = m;
    }
    return state._figuresByDoc;
  }

  function inPageRange(item, p1, p2) {
    var pg = item.page || 0;
    if (!p1) return true;
    return pg >= p1 && pg <= (p2 || p1);
  }

  function tablesFor(docId, p1, p2) {
    var arr = tablesByDoc().get(docId) || [];
    var out = [];
    for (var i = 0; i < arr.length && out.length < 4; i++) {
      if (inPageRange(arr[i], p1, p2)) out.push(arr[i]);
    }
    return out;
  }

  function figuresFor(docId, p1, p2) {
    var arr = figuresByDoc().get(docId) || [];
    var out = [];
    for (var i = 0; i < arr.length && out.length < 4; i++) {
      if (inPageRange(arr[i], p1, p2)) out.push(arr[i]);
    }
    return out;
  }

  /** 同一 section_no 在其它规范里的对应条款（工程上最容易踩坑的地方） */
  function siblingsFor(row, limit) {
    limit = limit || 3;
    if (!row.sec) return [];
    if (!state._secIndex) {
      var m = new Map();
      for (var i = 0; i < state.ordered.length; i++) {
        var r = state.ordered[i];
        if (!r.sec) continue;
        var arr = m.get(r.sec);
        if (!arr) { arr = []; m.set(r.sec, arr); }
        arr.push(r);
      }
      state._secIndex = m;
    }
    var list = state._secIndex.get(row.sec) || [];
    var out = [];
    for (var j = 0; j < list.length && out.length < limit; j++) {
      var r2 = list[j];
      if (r2.docId === row.docId) continue;
      out.push({
        doc_id: r2.docId,
        title: docTitle(r2.docId),
        section_no: r2.sec,
        page: r2.ps || 0,
        chunk_id: r2.id
      });
    }
    return out;
  }

  /* 交叉引用：移植自桌面版 refs.py（抽取 + 库内解析，只展开 1 跳） */
  var RE_REF_SUB = /[Ss]ub-?\s?clauses?\s+(\d{1,2}(?:\.\d{1,3}){0,4})\s+of\s+(?:this\s+document|IEC\s+(6\d{4}(?:-\d+)?))/gi;
  var RE_REF_CLAUSE = /[Cc]lauses?\s+(\d{1,2})\s+of\s+(?:this\s+document|IEC\s+(6\d{4}(?:-\d+)?))/gi;
  var RE_REF_SEE = /(?:[Ss]ee\s+also\s+|[Ss]ee\s+|参见\s*|見\s*|见\s*)(\d{1,2}(?:\.\d{1,3}){1,4})(?!\s*(?:kV|kA|mm|ms|Hz|%))/g;
  var RE_REF_DEFINED = /(?:defined|specified|given|listed|described|set\s+out|stated|detailed|indicated|shown)\s+in\s+(\d{1,2}(?:\.\d{1,3}){1,4})(?!\s*(?:kV|kA|mm|ms|Hz|%))/gi;
  var RE_REF_ACCORD = /(?:[Aa]ccording\s+to|[Ii]n\s+accordance\s+with)\s+(\d{1,2}(?:\.\d{1,3}){1,4})/g;
  var RE_REF_ANNEX = /[Aa]nnex\s+([A-Z])(?![a-z])/g;
  var RE_REF_ANNEX_SUB = /\b([A-Z])\.(\d{1,2}(?:\.\d{1,3}){0,3})\b/g;
  var RE_REF_STD_NEAR = /IEC\s+(6\d{4}(?:-\d+)?)/;

  function normalizeCode(s) {
    var m = String(s || '').match(/(6\d{4}(?:-\d+)?)/);
    return m ? m[1] : '';
  }

  function extractRefs(text) {
    var t = String(text || '');
    var out = [];
    var seen = {};
    function add(kind, sec, std, raw) {
      var key = kind + '|' + (sec || '') + '|' + (std || '');
      if (seen[key]) return;
      seen[key] = 1;
      out.push({ kind: kind, std: std || '', sec: sec || '', raw: String(raw).slice(0, 60) });
    }
    var m;
    while ((m = RE_REF_SUB.exec(t)) !== null) add('clause', m[1], m[2] || '', m[0]);
    while ((m = RE_REF_CLAUSE.exec(t)) !== null) add('clause', m[1], m[2] || '', m[0]);
    while ((m = RE_REF_SEE.exec(t)) !== null) add('see', m[1], '', m[0]);
    while ((m = RE_REF_DEFINED.exec(t)) !== null) add('see', m[1], '', m[0]);
    while ((m = RE_REF_ACCORD.exec(t)) !== null) add('see', m[1], '', m[0]);
    while ((m = RE_REF_ANNEX.exec(t)) !== null) add('annex', m[1], '', m[0]);
    while ((m = RE_REF_ANNEX_SUB.exec(t)) !== null) add('annex_sub', m[1] + '.' + m[2], '', m[0]);

    var near = t.match(RE_REF_STD_NEAR);
    if (near) {
      for (var i = 0; i < out.length; i++) {
        if (!out[i].std && out[i].kind === 'clause') out[i].std = near[1];
      }
    }
    return out;
  }

  /** 在库内找引用目标：精确 → 前缀 → 逐级上级 */
  function resolveRef(docId, r) {
    var myCode = normalizeCode((state.docById.get(docId) || {}).title || '');
    var std = normalizeCode(r.std) || myCode;
    var targetDoc = (!r.std || std === myCode) ? docId : byCodeDoc(std);
    var item = {
      kind: r.kind, raw: r.raw, std: std, sec: r.sec, found: false,
      page: 0, chunk_id: 0, doc_id: targetDoc || 0, title: '', reason: ''
    };
    if (!targetDoc) { item.reason = 'external'; return item; }

    var rows = docChunks(targetDoc);
    function find(pred) {
      for (var i = 0; i < rows.length; i++) if (pred(rows[i])) return rows[i];
      return null;
    }
    var hit = null;
    if (r.kind === 'annex' || r.kind === 'annex_sub') {
      var pref = r.sec;
      hit = find(function (x) { return x.sec && (x.sec === pref || x.sec.indexOf(pref + '.') === 0); });
    } else {
      hit = find(function (x) { return x.sec === r.sec; })
        || find(function (x) { return x.sec && x.sec.indexOf(r.sec + '.') === 0; });
    }
    if (!hit) {
      // 退到最近上级条款（3.2.1 可能被合并在 3.2 里）
      var probe = r.sec;
      while (probe.indexOf('.') > 0) {
        probe = probe.slice(0, probe.lastIndexOf('.'));
        hit = find(function (x) { return x.sec === probe; });
        if (hit) { item.reason = 'parent'; item.sec = probe; break; }
      }
      if (!hit) { item.reason = 'missing'; return item; }
    }
    item.found = true;
    item.page = hit.ps || 0;
    item.chunk_id = hit.id;
    item.title = docTitle(targetDoc);
    return item;
  }

  function byCodeDoc(code) {
    var docs = state.docs;
    for (var i = 0; i < docs.length; i++) {
      if (normalizeCode(docs[i].title) === code) return docs[i].id;
    }
    return 0;
  }

  function refsFor(row, limit) {
    try {
      var got = extractRefs(row.text || '');
      if (!got.length) return [];
      var out = [];
      for (var i = 0; i < got.length && out.length < (limit || 6); i++) {
        out.push(resolveRef(row.docId, got[i]));
      }
      return out;
    } catch (e) {
      return [];
    }
  }

  /**
   * 给「我上传的规范」留一个位置。
   * 不能只从 hits 里挑：候选池只保留前 40~48 条，上传件往往排在后面，
   * 所以这里直接对用户文档的块单独打分（数量很小，扫一遍即可）。
   */
  function reserveUserHit(items, hits, topk, keywords, zhText, lang) {
    if (!state.userDocIds.length) return items;
    var hasUser = false;
    for (var i = 0; i < items.length; i++) {
      if (items[i].doc_id >= USER_DOC_BASE) { hasUser = true; break; }
    }
    if (hasUser) return items;

    var tokens = SpecText.tokenize(zhText || '');
    var wanted = new Set(tokens.filter(function (x) { return x; }));
    if (!wanted.size) return items;

    var best = null;
    for (var u = 0; u < state.ordered.length; u++) {
      var row = state.ordered[u];
      if (row.docId < USER_DOC_BASE) continue;
      var toks = SpecText.tokenize(row.text || '');
      var hit = 0, tf = 0;
      for (var k = 0; k < toks.length; k++) {
        if (wanted.has(toks[k])) { tf++; }
      }
      var uniq = new Set(toks.filter(function (x) { return wanted.has(x); }));
      hit = uniq.size;
      if (!hit) continue;
      var sc = hit * 100 + tf;               // 命中不同词数优先，其次总频次
      if (!best || sc > best.sc) best = { sc: sc, row: row, hit: hit };
    }
    if (!best) return items;
    var item = toItem(best.row, best.sc, items.length + 1, keywords, zhText, lang);
    item.from_user = true;
    var limit = topk > 0 ? topk : (items.length + 1);
    if (items.length < limit) {
      items.push(item);
    } else if (items.length) {
      items[items.length - 1] = item;
    }
    return items;
  }


  function toItem(row, score, n, keywords, zhText, lang) {
    var chapter = row.chapter || '';
    var sectionNo = row.sec || '';
    var heading = row.heading || '';

    var terms = (keywords || []).filter(Boolean);
    var toks = SpecText.tokenize(zhText || '').filter(function (t) { return t.length === 2; });
    var full = SpecText.cleanPageText(row.text || '');
    if (state.extras) full = tidyLayout(full);

    var trZh = (row.zh || '').trim();
    var trKo = (row.ko || '').trim();
    var translation = (lang === 'ko') ? (trKo || trZh) : (trZh || trKo);

    var excerpt;
    if (translation) {
      excerpt = full.length <= 900 ? full : full.slice(0, 900).replace(/\s+$/, '') + ' …';
    } else {
      excerpt = SpecText.trimWindow(full, terms.concat(toks), 460);
    }

    if (heading) {
      var firstLine = String(excerpt || '').trim().split('\n')[0];
      var probe = heading.slice(0, 14);
      if (probe && (firstLine.indexOf(probe) >= 0 ||
        (row.text || '').slice(0, 60).indexOf(probe) >= 0)) {
        heading = '';
      } else if (heading.indexOf('/') >= 0 && heading.length < 20) {
        heading = '';
      }
    }

    var ps = row.ps || 0;
    var pe = row.pe || 0;

    return {
      n: n,
      doc_id: row.docId,
      chunk_id: row.id,
      seq: row.seq || 0,
      title: docTitle(row.docId),
      code: '',
      chapter: SpecI18n.chapterLabel(lang, chapter),
      section_no: sectionNo,
      heading: heading,
      page: SpecI18n.pageLabel(lang, ps, pe),
      page_start: ps,
      page_end: pe,
      loc: SpecI18n.buildLoc(lang, chapter, sectionNo, heading, ps, pe),
      excerpt: excerpt,
      translation: translation,
      terms: SpecGlossary.termTable(full, 6),
      full_text: full,
      score: Math.round(score * 10000) / 10000,
      // 桌面版 2.5 新增：文档状态、副标题、表格 / 插图、兄弟条款、交叉引用
      doc_status: docStatus(row.docId, lang),
      subtitle: subtitleOf(row.docId)[0],
      subtitle_zh: subtitleOf(row.docId)[1],
      tables: tablesFor(row.docId, ps, pe),
      figures: figuresFor(row.docId, ps, pe),
      siblings: siblingsFor(row, 3),
      refs: refsFor(row, 6),
      from_user: row.docId >= USER_DOC_BASE
    };
  }

  /**
   * 挑选结果（与桌面版 service._dedupe 一致）：
   *   topk>0  每本规范的上限随 topk 放大，第一轮被卡住时再补一轮
   *   topk<=0 「全部」模式：按相对分数阈值返回，最多 ALL_MODE_MAX 条
   */
  function dedupe(hits, topk, keywords, zhText, lang) {
    var docCount = new Set();
    for (var d = 0; d < hits.length; d++) docCount.add(hits[d][1].docId);

    var perDocCap;
    var limit;
    if (topk <= 0) {
      var real = [];
      for (var r = 0; r < hits.length; r++) if (hits[r][0] < 1e5) real.push(hits[r][0]);
      var floor = real.length ? Math.max.apply(null, real) * ALL_MODE_RATIO : 0;
      hits = hits.filter(function (h) { return h[0] >= floor || h[0] >= 1e5; });
      perDocCap = 40;
      limit = ALL_MODE_MAX;
    } else {
      perDocCap = Math.max(2, Math.round(topk / Math.max(1, docCount.size) * 1.6));
      limit = topk;
    }

    var picked = [];
    var perDoc = {};
    for (var i = 0; i < hits.length; i++) {
      var sc = hits[i][0];
      var row = hits[i][1];
      var docId = row.docId;
      var seq = row.seq || 0;
      if ((perDoc[docId] || 0) >= perDocCap) continue;
      var adjacent = false;
      for (var j = 0; j < picked.length; j++) {
        if (picked[j].doc_id === docId && Math.abs(picked[j].seq - seq) <= 1) {
          adjacent = true;
          break;
        }
      }
      if (adjacent) continue;
      perDoc[docId] = (perDoc[docId] || 0) + 1;
      picked.push(toItem(row, sc, picked.length + 1, keywords, zhText, lang));
      if (picked.length >= limit) break;
    }

    // 第二轮：每篇上限导致条数不够时，放开上限补齐
    if (picked.length < limit) {
      var have = new Set();
      for (var h = 0; h < picked.length; h++) have.add(picked[h].chunk_id);
      for (var k = 0; k < hits.length && picked.length < limit; k++) {
        var row2 = hits[k][1];
        if (have.has(row2.id)) continue;
        var near = false;
        for (var m = 0; m < picked.length; m++) {
          if (picked[m].doc_id === row2.docId &&
              Math.abs(picked[m].seq - (row2.seq || 0)) <= 1) { near = true; break; }
        }
        if (near) continue;
        picked.push(toItem(row2, hits[k][0], picked.length + 1, keywords, zhText, lang));
      }
    }
    return picked;
  }

  /** 问题 -> 检索词（含中/英/韩术语扩展、条文号加权）。 */
  function buildQuery(question) {
    var parts = [];
    var keywords = [];

    var mapped = SpecGlossary.expandMultilang(question);

    // 质量增强：把现场缩写（SF6 / GIS / RMU / VCB…）也展开成三语术语
    var aliasTerms = [];
    if (state.extras && root.SpecAliases) {
      aliasTerms = root.SpecAliases.detect(question);
      if (aliasTerms.length) {
        var extra = SpecGlossary.variantsOf(aliasTerms);
        for (var e = 0; e < extra.length; e++) {
          if (mapped.indexOf(extra[e]) < 0) mapped.push(extra[e]);
        }
      }
    }

    if (mapped.length) {
      parts.push(mapped.join(' '));
      keywords = SpecGlossary.detectTerms(question);
    }
    for (var a = 0; a < aliasTerms.length; a++) {
      if (keywords.indexOf(aliasTerms[a]) < 0) keywords.push(aliasTerms[a]);
    }
    parts.push(question);

    var expanded = SpecGlossary.expandZh(keywords);
    if (expanded.length) parts.push(expanded.join(' '));

    var text = parts.join(' ');
    var toks = SpecText.tokenize(text);

    var secs = SpecText.extractSecnos(question);
    for (var i = 0; i < secs.length; i++) {
      toks.push('\u00a7' + secs[i], '\u00a7' + secs[i], '\u00a7' + secs[i]);
    }

    // 缩写词自己产生的 token：检索时只加分，不计入覆盖率分母；
    // 它们的长短语也不参与短语加成（否则 "gas-insulated switchgear" 这种常见短语会把别的条款顶上来）
    var aliasTokens = new Set();
    var aliasPhrases = new Set();
    if (state.extras && aliasTerms.length) {
      var avs = SpecGlossary.variantsOf(aliasTerms);
      for (var v = 0; v < avs.length; v++) {
        if (avs[v].length >= 4) aliasPhrases.add(avs[v]);
        var at = SpecText.tokenize(avs[v]);
        for (var w = 0; w < at.length; w++) aliasTokens.add(at[w]);
      }
    }

    var phrases = mapped.filter(function (t) {
      return t.length >= 4 && !aliasPhrases.has(t);
    });
    return {
      toks: toks, keywords: keywords, secs: secs, text: text,
      phrases: phrases, aliasTokens: aliasTokens
    };
  }

  // 术语与定义章：问"要求/规定"时不该压过实质条款（桌面版 2.5 的 _downweight_definitions）
  var RE_DEFINITIONAL = /(是什么|什么是|定义|含义|概念|指的是|术语|怎么定义|what\s+is|what\s+are|define|definition|term\b|meaning)/i;
  var RE_CHAPTER_DEF = /(terms\s+and\s+definitions|definitions|术语和定义|术语与定义|术语)/i;

  function isDefinitional(question) {
    return RE_DEFINITIONAL.test(question || '');
  }

  function downweightDefinitions(hits, factor) {
    factor = factor || 0.55;
    var out = [];
    for (var i = 0; i < hits.length; i++) {
      var sc = hits[i][0];
      var row = hits[i][1];
      if (sc < 1e5) {
        var ch = row.chapter || '';
        if (RE_CHAPTER_DEF.test(ch)) sc = sc * factor;
      }
      out.push([sc, row]);
    }
    out.sort(function (a, b) { return b[0] - a[0]; });
    return out;
  }

  /* 语义融合（RRF）：与桌面版 service._fuse_semantic 一致
   * 语义权重要小于 1，保证 BM25 排第一的仍然排第一；语义只负责"字面检索不到时兜底"。 */
  var SEM_WEIGHT = 0.55;
  var RRF_K = 12;

  function fuseSemantic(hits, sem) {
    if (!sem || !sem.length) return hits;
    var bmRank = new Map();
    for (var i = 0; i < hits.length; i++) {
      var cid0 = hits[i][1].id;
      if (!bmRank.has(cid0)) bmRank.set(cid0, i);
    }
    var fused = new Map();
    bmRank.forEach(function (r, cid) { fused.set(cid, 1.0 / (RRF_K + r + 1)); });
    for (var j = 0; j < sem.length; j++) {
      var s = sem[j];
      fused.set(s.cid, (fused.get(s.cid) || 0) + SEM_WEIGHT / (RRF_K + j + 1));
    }
    var known = new Map();
    for (var k = 0; k < hits.length; k++) known.set(hits[k][1].id, hits[k][0]);

    var merged = [];
    fused.forEach(function (f, cid) {
      var row = state.byId.get(cid);
      if (!row) return;
      var sc = known.has(cid) ? known.get(cid) : 0;
      merged.push([f, sc, row]);
    });
    merged.sort(function (a, b) { return b[0] - a[0]; });
    var topF = merged.length ? merged[0][0] : 1;
    var out = [];
    for (var m = 0; m < merged.length; m++) {
      var f2 = merged[m][0], sc2 = merged[m][1], row2 = merged[m][2];
      if (sc2 >= 1e5) out.push([sc2, row2]);                 // 条文号精确命中永远置顶
      else out.push([sc2 + (f2 / topF) * 500.0, row2]);
    }
    return out;
  }

  function search(question, opts) {
    opts = opts || {};
    var topk = opts.topk || 6;
    var langHint = opts.langHint || 'auto';
    var q = String(question || '').trim();
    if (!q) {
      return { question: q, lang: 'zh', srcLang: '', keywords: [], items: [], sectionHints: [] };
    }

    var bq = buildQuery(q);
    var hits = kbSearch(bq.toks, topk, bq.phrases, bq.aliasTokens);

    // 语义召回（如果调用方给了）：RRF 融合，只补充不推翻
    var semUsed = 0;
    if (opts.semantic && opts.semantic.length) {
      semUsed = opts.semantic.length;
      hits = fuseSemantic(hits, opts.semantic);
    }

    // 术语定义类条款降权：问「要求/规定」时，定义不该压过实质条款
    if (!isDefinitional(q)) hits = downweightDefinitions(hits);
    var keywords = bq.keywords;
    var secs = bq.secs;

    if (secs.length) {
      var exact = [];
      for (var i = 0; i < secs.length; i++) {
        exact = exact.concat(chunksBySection(secs[i], 10));
      }
      var seen = new Set();
      var merged = [];
      for (var a = 0; a < exact.length; a++) {
        var row = exact[a];
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        merged.push([1e6, row]);
      }
      for (var b = 0; b < hits.length; b++) {
        if (!seen.has(hits[b][1].id)) merged.push([hits[b][0], hits[b][1]]);
      }
      hits = merged;
    }

    var lang = SpecText.detectLang(q);
    if (langHint && langHint !== 'auto') lang = langHint;

    if (keywords.length) keywords = SpecGlossary.localizeTerms(keywords, lang);

    if (!keywords.length && hits.length) {
      var topRows = [];
      for (var c = 0; c < hits.length && c < 8; c++) topRows.push(hits[c][1]);
      keywords = deriveKeywords(bq.text, topRows);
    }

    var items = dedupe(hits, topk, keywords, bq.text, lang);

    // 自上传的规范保留名额：用户刚导入的标准，命中时至少要露一条，
    // 否则会被「内置 7 本」淹没（实测同一问句内置分 66、上传件只有 4）。
    items = reserveUserHit(items, hits, topk, keywords, bq.text, lang);
    var srcLang = '';
    if (items.length) srcLang = SpecText.detectLang(items[0].full_text || '');

    return {
      question: q,
      lang: lang,
      srcLang: srcLang,
      keywords: keywords,
      sectionHints: secs,
      items: items,
      sem_used: semUsed,
      offline: true
    };
  }

  /* ------------------------------------------------------------ 浏览用 */

  function listDocs() {
    return state.docs.slice();
  }

  function getDoc(docId) {
    return state.docById.get(docId) || null;
  }

  function getChunk(chunkId) {
    return state.byId.get(chunkId) || null;
  }

  function docChunks(docId) {
    return state.ordered.filter(function (r) { return r.docId === docId; });
  }

  function neighbours(docId, seq, radius) {
    radius = radius === undefined ? 1 : radius;
    var rows = docChunks(docId);
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      if (Math.abs(rows[i].seq - seq) <= radius && rows[i].seq !== seq) out.push(rows[i]);
    }
    return out;
  }

  /** 目录：按条文号聚合的章节列表（用于「按规范翻条文」）。 */
  function toc(docId) {
    var rows = docChunks(docId);
    var out = [];
    var seen = new Set();
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var key = r.sec || ('#' + r.seq);
      if (seen.has(key)) continue;
      seen.add(key);
      var head = (r.heading || '').trim();
      if (!head) {
        var first = String(r.text || '').trim().split('\n')[0] || '';
        head = first.slice(0, 60);
      }
      out.push({
        chunk_id: r.id, seq: r.seq, section_no: r.sec,
        heading: head, chapter: r.chapter, ps: r.ps, pe: r.pe
      });
      if (out.length >= 400) break;
    }
    return out;
  }

  function stats() {
    return {
      docs: state.docs.length,
      chunks: state.ordered.length,
      tokens: Object.keys(state.vocab).length,
      chars: state.docs.reduce(function (a, d) { return a + (d.char_count || 0); }, 0),
      translatedZh: state.ordered.filter(function (r) { return (r.zh || '').trim(); }).length,
      translatedKo: state.ordered.filter(function (r) { return (r.ko || '').trim(); }).length
    };
  }

  function itemFor(row, lang, keywords) {
    return toItem(row, 0, 0, keywords || [], '', lang || 'zh');
  }

  root.SpecEngine = {
    init: init,
    setIndex: setIndex,
    isIndexReady: isIndexReady,
    search: search,
    buildQuery: buildQuery,
    kbSearch: kbSearch,
    listDocs: listDocs,
    getDoc: getDoc,
    getChunk: getChunk,
    docChunks: docChunks,
    neighbours: neighbours,
    toc: toc,
    stats: stats,
    itemFor: itemFor,
    docStatus: docStatus,
    subtitleOf: subtitleOf,
    tablesFor: tablesFor,
    figuresFor: figuresFor,
    siblingsFor: siblingsFor,
    refsFor: refsFor,
    extractRefs: extractRefs,
    mergeUserDoc: mergeUserDoc,
    debugToken: function (tok) {
      var arr = state.postings[tok] || [];
      var ids = [];
      for (var i = 0; i < arr.length && ids.length < 8; i += 2) ids.push(arr[i]);
      return {
        df: state.vocab[tok] || 0,
        postings: arr.length / 2,
        firstIds: ids,
        n: state.n,
        userDocs: state.userDocIds.slice()
      };
    },
    removeUserDoc: removeUserDoc,
    userDocBase: USER_DOC_BASE,
    chunksBySection: chunksBySection,
    deriveKeywords: deriveKeywords
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
