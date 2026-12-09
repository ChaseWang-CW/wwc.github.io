/* i18n.js — 界面文案随提问语言切换（中文 / English / 한국어）
 * 与桌面版 src/specai/i18n.py 对应：规范原文不翻译，只翻译「栏目名 · 位置 · 页码」。
 */
(function (root) {
  'use strict';

  var STR = {};
  var LANG_NAMES = {};
  var SUPPORTED = ['zh', 'en', 'ko'];

  function init(data) {
    STR = (data && data.STR) || {};
    LANG_NAMES = (data && data.LANG_NAMES) || {};
    SUPPORTED = (data && data.SUPPORTED) || SUPPORTED;
  }

  function normLang(lang) {
    return SUPPORTED.indexOf(lang) >= 0 ? lang : 'zh';
  }

  function fmt(s, kw) {
    if (!kw) return s;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) {
      return kw[k] === undefined ? m : String(kw[k]);
    });
  }

  function t(uiLang, key, kw) {
    uiLang = normLang(uiLang);
    var table = STR[uiLang] || STR.zh || {};
    var base = STR.zh || {};
    var s = table[key] || base[key] || key;
    return fmt(s, kw);
  }

  function langName(lang, target) {
    target = normLang(target || 'zh');
    var src = LANG_NAMES[lang] ? lang : 'en';
    var tbl = LANG_NAMES[target] || {};
    return tbl[src] || src;
  }

  function pageLabel(lang, ps, pe) {
    lang = normLang(lang);
    ps = ps || 0; pe = pe || 0;
    if (!ps) return '';
    if (pe && pe > ps) return t(lang, 'pages', { p: ps, q: pe });
    return t(lang, 'page', { p: ps });
  }

  function chapterLabel(lang, chapter) {
    lang = normLang(lang);
    var ch = String(chapter || '').trim();
    if (!ch) return '';
    var m = ch.match(/^(?:第\s*(\d+)\s*章|Clause\s+(\d+))\s*([\s\S]*)$/);
    if (m) {
      var num = m[1] || m[2];
      var title = (m[3] || '').trim();
      var head = t(lang, 'chapter', { n: num });
      return (head + ' ' + title).trim();
    }
    m = ch.match(/^(?:附录|Annex)\s*([A-Za-z])\s*([\s\S]*)$/i);
    if (m) {
      var letter = m[1].toUpperCase();
      var ttl = (m[2] || '').trim();
      ttl = ttl.replace(/^\((?:informative|normative|informativ|normativ)\)\s*/i, '');
      var head2 = t(lang, 'annex', { n: letter });
      return (head2 + ' ' + ttl).trim();
    }
    return ch;
  }

  function buildLoc(lang, chapter, sectionNo, heading, ps, pe) {
    lang = normLang(lang);
    var parts = [];
    var c = chapterLabel(lang, chapter);
    if (c) parts.push(c);
    if (sectionNo) parts.push(sectionNo);
    if (heading && heading !== chapter && heading !== sectionNo) parts.push(heading);
    var p = pageLabel(lang, ps, pe);
    if (p) parts.push(p);
    var out = parts.filter(function (x) { return x; }).join(' · ');
    return out || '-';
  }

  root.SpecI18n = {
    init: init,
    t: t,
    normLang: normLang,
    langName: langName,
    pageLabel: pageLabel,
    chapterLabel: chapterLabel,
    buildLoc: buildLoc
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
