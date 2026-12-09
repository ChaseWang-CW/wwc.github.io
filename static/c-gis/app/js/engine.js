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
  var MAX_PHRASE_LIMIT = 10;
  var PHRASE_SCAN_CAP = 600;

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
    n: 0,
    avgdl: 1,
    _lowerSpaced: null
  };

  function rowOf(c) {
    return {
      id: c[0], docId: c[1], seq: c[2], chapter: c[3], sec: c[4], heading: c[5],
      ps: c[6], pe: c[7], dl: c[8], text: c[9] || '', zh: c[10] || '', ko: c[11] || ''
    };
  }

  function init(data) {
    state.manifest = data.manifest;
    state.docs = (data.manifest && data.manifest.docs) || [];
    state.n = (data.manifest && data.manifest.n) || 0;
    state.avgdl = (data.manifest && data.manifest.avgdl) || 1;
    state.vocab = (data.index && data.index.v) || {};
    state.postings = (data.index && data.index.p) || {};
    state.chunks = data.chunks || [];
    state.byId = new Map();
    state.docById = new Map();
    state._lowerSpaced = null;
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

  function lowerSpaced() {
    if (!state._lowerSpaced) {
      state._lowerSpaced = state.ordered.map(function (r) {
        return (r.text || '').replace(/\n/g, ' ').toLowerCase();
      });
    }
    return state._lowerSpaced;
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

  function applyPhraseBonus(scores, phrases, dfmap, n) {
    var base = 0;
    scores.forEach(function (v) { if (v > base) base = v; });
    if (base <= 0) return;

    var used = 0;
    var lower = null;
    for (var i = 0; i < phrases.length; i++) {
      var ph = String(phrases[i] || '').trim();
      if (ph.length < 4) continue;
      var toks = SpecText.tokenize(ph);
      var real = false;
      for (var a = 0; a < toks.length; a++) {
        if ((dfmap.get(toks[a]) || 0) > 0) { real = true; break; }
      }
      if (!real) continue;

      if (!lower) lower = lowerSpaced();
      var lowPh = ph.toLowerCase();
      var rows = [];
      for (var k = 0; k < lower.length && rows.length < PHRASE_SCAN_CAP; k++) {
        if (lower[k].indexOf(lowPh) >= 0) rows.push(state.ordered[k].id);
      }
      if (!rows.length) continue;

      used++;
      var df = Math.max(1, rows.length);
      var idf = Math.log(1.0 + Math.max(1, n) / df);
      var w = Math.min(3.0, 0.34 * idf);
      for (var r = 0; r < rows.length; r++) {
        var cid = rows[r];
        scores.set(cid, (scores.get(cid) || 0) + base * w);
      }
      if (used >= MAX_PHRASE_LIMIT) break;
    }
  }

  /** BM25 检索 + 短语命中加成，返回 [[score, row], ...]（已排序）。 */
  function kbSearch(tokens, topk, phrases) {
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
    var denom = usable.length;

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
      var cov = matched.get(cid).size / denom;
      scores.set(cid, sc * (0.15 + 0.85 * cov * cov));
    });

    if (phrases.length) applyPhraseBonus(scores, phrases, dfmap, n);
    if (!scores.size) return [];

    var ranked = [];
    scores.forEach(function (v, k) { ranked.push([k, v]); });
    ranked.sort(function (a, b) { return b[1] - a[1]; });

    var cand = ranked.slice(0, Math.max(topk * 6, 40));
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

  function toItem(row, score, n, keywords, zhText, lang) {
    var chapter = row.chapter || '';
    var sectionNo = row.sec || '';
    var heading = row.heading || '';

    var terms = (keywords || []).filter(Boolean);
    var toks = SpecText.tokenize(zhText || '').filter(function (t) { return t.length === 2; });
    var full = SpecText.cleanPageText(row.text || '');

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
      score: Math.round(score * 10000) / 10000
    };
  }

  function dedupe(hits, topk, keywords, zhText, lang) {
    var picked = [];
    var perDoc = {};
    for (var i = 0; i < hits.length; i++) {
      var sc = hits[i][0];
      var row = hits[i][1];
      var docId = row.docId;
      var seq = row.seq || 0;
      if ((perDoc[docId] || 0) >= 2) continue;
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
      if (picked.length >= topk) break;
    }
    return picked;
  }

  /** 问题 -> 检索词（含中/英/韩术语扩展、条文号加权）。 */
  function buildQuery(question) {
    var parts = [];
    var keywords = [];

    var mapped = SpecGlossary.expandMultilang(question);
    if (mapped.length) {
      parts.push(mapped.join(' '));
      keywords = SpecGlossary.detectTerms(question);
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

    var phrases = mapped.filter(function (t) { return t.length >= 4; });
    return { toks: toks, keywords: keywords, secs: secs, text: text, phrases: phrases };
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
    var hits = kbSearch(bq.toks, topk, bq.phrases);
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
    var srcLang = '';
    if (items.length) srcLang = SpecText.detectLang(items[0].full_text || '');

    return {
      question: q,
      lang: lang,
      srcLang: srcLang,
      keywords: keywords,
      sectionHints: secs,
      items: items,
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
    chunksBySection: chunksBySection,
    deriveKeywords: deriveKeywords
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
