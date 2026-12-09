/* glossary.js — 离线多语言术语表：驱动「中/英/韩」跨语言检索
 *
 * 数据来自桌面版 src/specai/glossary.py（导出为 glossary.json），
 * 算法逐行对齐：长词优先 + 已消费字符不重复匹配 + 韩文去空格二次匹配。
 */
(function (root) {
  'use strict';

  var TERMS = [];             // [[zh, [en...], [ko...]], ...]
  var VARIANTS = new Map();   // zh -> [zh, en..., ko...]
  var ALIAS = new Map();      // 任意写法(小写) -> 规范中文词
  var ALIAS_KEYS = [];        // 按长度倒序的全部别名
  var SYNONYMS = {};
  var GENERIC = new Set();    // 泛词：有专指术语时丢弃，避免稀释关键词

  var HANGUL = /[\uac00-\ud7af]/;
  var EN_SHAPE = /^[A-Za-z][A-Za-z0-9 \-/.]*$/;
  var EN_SHAPE_LONG = /^[A-Za-z][A-Za-z0-9 \-/.]{1,60}$/;

  function init(data) {
    TERMS = (data && data.terms) || [];
    SYNONYMS = (data && data.synonyms) || {};
    GENERIC = new Set((data && data.generic) || []);
    VARIANTS = new Map();
    ALIAS = new Map();

    for (var i = 0; i < TERMS.length; i++) {
      var zh = TERMS[i][0];
      var ens = TERMS[i][1] || [];
      var kos = TERMS[i][2] || [];
      var vs = VARIANTS.get(zh);
      if (!vs) { vs = []; VARIANTS.set(zh, vs); }
      var all = [zh].concat(ens, kos);
      for (var j = 0; j < all.length; j++) {
        var v = all[j];
        if (vs.indexOf(v) < 0) vs.push(v);
        var low = v.toLowerCase();
        if (!ALIAS.has(low)) ALIAS.set(low, zh);
      }
    }

    ALIAS_KEYS = [];
    ALIAS.forEach(function (_zh, k) {
      if (k.length >= 2) ALIAS_KEYS.push(k);
    });
    // 与 Python 的 sorted(key=len, reverse=True) 一致：等长时保持插入顺序
    ALIAS_KEYS.sort(function (a, b) { return b.length - a.length; });
  }

  function compact(s) {
    return String(s).replace(/\s+/g, '');
  }

  /** 在任意语言的文本中识别术语，返回规范中文词列表。 */
  function detectTerms(text) {
    if (!text) return [];
    var low = String(text).toLowerCase();
    var consumed = new Array(low.length);
    var out = [];

    for (var k = 0; k < ALIAS_KEYS.length; k++) {
      var key = ALIAS_KEYS[k];
      var start = 0;
      while (true) {
        var i = low.indexOf(key, start);
        if (i < 0) break;
        var j = i + key.length;
        var hit = false;
        for (var p = i; p < j; p++) {
          if (consumed[p]) { hit = true; break; }
        }
        if (!hit) {
          for (var q = i; q < j; q++) consumed[q] = true;
          out.push(ALIAS.get(key));
        }
        start = i + 1;
      }
    }

    // 韩文常带空格（"기계적 수명"），术语表里是连写，这里再做一次去空格匹配
    var cpt = compact(low);
    for (var m = 0; m < ALIAS_KEYS.length; m++) {
      var key2 = ALIAS_KEYS[m];
      if (!HANGUL.test(key2)) continue;
      if (low.indexOf(key2) >= 0) continue;
      if (cpt.indexOf(compact(key2)) >= 0) out.push(ALIAS.get(key2));
    }

    var seen = new Set();
    var uniq = [];
    for (var n = 0; n < out.length; n++) {
      if (!seen.has(out[n])) { seen.add(out[n]); uniq.push(out[n]); }
    }

    // 有专指术语时丢掉泛词（"试验""表格""标准"…），避免稀释关键词
    var specific = uniq.filter(function (w) { return !GENERIC.has(w); });
    return specific.length ? specific : uniq;
  }

  /** 给定规范中文词，返回其在中文/英文/韩文中的全部写法。 */
  function variantsOf(terms) {
    var out = [];
    for (var i = 0; i < (terms || []).length; i++) {
      var t = terms[i];
      var vs = VARIANTS.get(t) || [t];
      for (var j = 0; j < vs.length; j++) {
        if (out.indexOf(vs[j]) < 0) out.push(vs[j]);
      }
    }
    return out;
  }

  function expandMultilang(text) {
    return variantsOf(detectTerms(text));
  }

  /** 把规范中文词改写成提问语言的说法，用于展示与高亮。 */
  function localizeTerms(terms, lang) {
    var out = [];
    for (var i = 0; i < (terms || []).length; i++) {
      var t = terms[i];
      if (lang === 'zh' || !t) { out.push(t); continue; }
      var pick = null;
      var vs = VARIANTS.get(t) || [t];
      for (var j = 0; j < vs.length; j++) {
        var v = vs[j];
        if (lang === 'en' && EN_SHAPE.test(v)) { pick = v; break; }
        if (lang === 'ko' && HANGUL.test(v)) { pick = v; break; }
      }
      out.push(pick || t);
    }
    return out;
  }

  /** 中文同义词扩展。 */
  function expandZh(terms) {
    var out = [];
    for (var i = 0; i < (terms || []).length; i++) {
      var t = terms[i];
      out.push(t);
      var syns = SYNONYMS[t] || [];
      for (var j = 0; j < syns.length; j++) {
        if (out.indexOf(syns[j]) < 0) out.push(syns[j]);
      }
    }
    return out;
  }

  /** 列出文本中出现的专业术语，给出 英文 / 中文 / 韩文 对照。 */
  function termTable(text, limit) {
    limit = limit || 10;
    var out = [];
    var zhs = detectTerms(text || '');
    for (var i = 0; i < zhs.length; i++) {
      var zh = zhs[i];
      var vs = VARIANTS.get(zh) || [];
      var en = '', ko = '';
      for (var j = 0; j < vs.length; j++) {
        if (!en && EN_SHAPE_LONG.test(vs[j])) en = vs[j];
        if (!ko && HANGUL.test(vs[j])) ko = vs[j];
      }
      if (en && en.toLowerCase() !== zh.toLowerCase()) out.push([en, zh, ko]);
      if (out.length >= limit) break;
    }
    return out;
  }

  root.SpecGlossary = {
    init: init,
    detectTerms: detectTerms,
    variantsOf: variantsOf,
    expandMultilang: expandMultilang,
    localizeTerms: localizeTerms,
    expandZh: expandZh,
    termTable: termTable,
    count: function () { return TERMS.length; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
