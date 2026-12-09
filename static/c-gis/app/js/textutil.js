/* textutil.js — 与桌面版 src/specai/textutil.py 逐行对应的 JS 移植
 *
 * 分词规则（务必与 Python 保持一致，否则召回会漂移）：
 *   · 章节号 3.2.1  ->  §3.2.1 单独成词
 *   · 汉字/假名/谚文按「二元组」切分，跳过无意义高频二元组
 *   · 拉丁词按 [a-z0-9]+ 切分，去掉停用词，并附极简复数词干
 */
(function (root) {
  'use strict';

  var CJK = '\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af\u1100-\u11ff';

  var reCjkRun = new RegExp('[' + CJK + ']+', 'g');
  var reWord = /[a-z0-9]+/g;
  var reSecno = /\d+(?:\.\d+){1,5}/g;
  var reHangul = /[\uac00-\ud7af\u1100-\u11ff]/g;
  var reHan = /[\u3400-\u4dbf\u4e00-\u9fff]/g;
  var reKana = /[\u3040-\u30ff]/g;
  var reLatin = /[A-Za-z]/g;
  var reSpace = /[ \t]+/g;

  // 带单位的数值：80 kA / 10 K / 1.5 kV / 70K / 12,5 kV / 50 %
  // 与桌面版 textutil.py 的 _re_qty 完全一致
  var reQty = /(\d+(?:[.,]\d+)?)\s*(kv|v|mv|ma|ka|a|mm|cm|km|kg|mg|g|mhz|khz|hz|ms|kpa|mpa|pa|kva|mva|var|kw|mw|kj|wh|kwh|nm|kn|n|min|h|s|m|k|j|w|va|bar|%|deg|\u00b0c|\u2103)/g;
  // IP 防护等级：IP2X / IP3X / IP65 / IP2XC
  var reIpcode = /ip\s?([0-9]{1,2})\s?([a-d])?/g;

  // Python 的 \b 是 Unicode 感知的（汉字算 word 字符），JS 的 \w 只认 ASCII。
  // 为了和桌面版逐字一致，这里自己判断词边界。
  var reUnicodeWord = null;
  try {
    reUnicodeWord = new RegExp('[\\p{L}\\p{N}_]', 'u');
  } catch (e) {
    reUnicodeWord = null;
  }
  var reAsciiWord = /[A-Za-z0-9_]/;
  var reCjkWord = /[\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\u3040-\u30ff]/;

  function isWordChar(ch) {
    if (!ch) return false;
    if (reUnicodeWord) return reUnicodeWord.test(ch);
    return reAsciiWord.test(ch) || reCjkWord.test(ch);
  }

  var STOP_BIGRAMS = new Set(
    ('的规 规定 定中 中的 本文 文件 以及 及其 或者 并且 但是 因此 如果 可以 应当 应该 ' +
      '不得 必须 进行 采用 使用 符合 满足 要求 相关 有关 上述 如下 其中 对于 关于 由于 ' +
      '本条 本章 本节 以下 以上 以内 以外 其他 其它 需要 能够 具有 通过 根据 按照 依据 ' +
      '我们 他们 你们 一个 这个 那个 这些 那些 问题 情况 时候 什么 怎么 如何 哪些 哪个 ' +
      '是不 不是 是否有 没有 就是 还是 也是 都是 可能 一般 通常 主要 重要 相应 对应').split(/\s+/)
  );

  var DEFAULT_STOP_WORDS = new Set((
    'the and for are was were with that this from have has had not but you your any can ' +
      'will shall may must should what which when where how does did been being into than ' +
      'then there their about such also more most some only other').split(/\s+/)
  );

  function normalize(text) {
    if (!text) return '';
    var t = String(text);
    if (t.normalize) t = t.normalize('NFKC');
    t = t.replace(/[\u200b\ufeff]/g, '').replace(/\u00a0/g, ' ');
    t = t.replace(/[\u2010\u2011\u2012\u2013\u2014\u2015]/g, '-');
    return t.toLowerCase();
  }

  function stem(w) {
    if (w.length < 4 || !/^[a-z]+$/.test(w)) return w;
    if (w.slice(-3) === 'ies') return w.slice(0, -3) + 'y';
    if (w.slice(-2) === 'es' && 'sxzh'.indexOf(w.charAt(w.length - 3)) >= 0) return w.slice(0, -2);
    if (w.slice(-1) === 's' && !/^(ss|us|is|as)$/.test(w.slice(-2))) return w.slice(0, -1);
    return w;
  }

  function wordOk(w) {
    if (w.length < 2 && !/^[0-9]+$/.test(w)) return false;
    return !DEFAULT_STOP_WORDS.has(w);
  }

  function tokenize(text) {
    var t = normalize(text || '');
    var out = [];
    var m;

    reSecno.lastIndex = 0;
    while ((m = reSecno.exec(t)) !== null) out.push('\u00a7' + m[0]);

    reCjkRun.lastIndex = 0;
    while ((m = reCjkRun.exec(t)) !== null) {
      var run = m[0];
      if (run.length === 1) {
        out.push(run);
      } else {
        for (var i = 0; i < run.length - 1; i++) {
          var bg = run.slice(i, i + 2);
          if (!STOP_BIGRAMS.has(bg) && bg.trim()) out.push(bg);
        }
      }
    }

    // 数值 + 单位：「80 kA」-> q80ka，让「按 80kA 问」也能命中原文的 80 kA
    reQty.lastIndex = 0;
    while ((m = reQty.exec(t)) !== null) {
      var num = m[1].replace(/,/g, '.');
      var unit = m[2].toLowerCase().replace(/\u00b0c|\u2103/g, 'c');
      out.push('q' + num + unit);
    }

    // IP 等级：「IP2X」-> ip2x（按 Python 的 Unicode 词边界取舍）
    reIpcode.lastIndex = 0;
    while ((m = reIpcode.exec(t)) !== null) {
      var start = m.index;
      var end = start + m[0].length;
      if (start > 0 && isWordChar(t.charAt(start - 1))) continue;
      if (end < t.length && isWordChar(t.charAt(end))) continue;
      out.push('ip' + m[1] + (m[2] || ''));
    }

    reWord.lastIndex = 0;
    while ((m = reWord.exec(t)) !== null) {
      var w = m[0];
      if (!wordOk(w)) continue;
      out.push(w);
      var st = stem(w);
      if (st !== w) out.push(st);
    }
    return out;
  }

  function countOf(text, re) {
    re.lastIndex = 0;
    var n = 0;
    while (re.exec(text) !== null) n++;
    return n;
  }

  function detectLang(text) {
    if (!text) return 'zh';
    var ko = countOf(text, reHangul);
    var han = countOf(text, reHan);
    var kana = countOf(text, reKana);
    var lat = countOf(text, reLatin);
    if (ko && ko >= han * 0.3) return 'ko';
    if (kana && kana > 4 && kana >= han * 0.2) return 'ja';
    if (han) return 'zh';
    if (lat) return 'en';
    return 'zh';
  }

  function extractSecnos(text) {
    var t = normalize(text || '');
    var out = [];
    var m;
    reSecno.lastIndex = 0;
    while ((m = reSecno.exec(t)) !== null) out.push(m[0]);
    return out;
  }

  function cleanPageText(text) {
    if (!text) return '';
    var t = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    t = t.replace(/\n[ \t]*\n[ \t]*\n+/g, '\n\n');
    t = t.replace(reSpace, ' ');
    return t.trim();
  }

  /** 截取包含命中最多的窗口，保证摘录落在关键句附近。 */
  function trimWindow(text, terms, maxLen) {
    maxLen = maxLen || 460;
    var t = String(text || '').replace(reSpace, ' ');
    t = t.replace(/\n{3,}/g, '\n\n').trim();
    if (t.length <= maxLen) return t;

    var low = t.toLowerCase();
    var hits = [];
    for (var k = 0; k < (terms || []).length; k++) {
      var term = terms[k];
      if (!term || term.length < 2) continue;
      var start = 0;
      while (true) {
        var i = low.indexOf(term, start);
        if (i < 0) break;
        hits.push(i);
        start = i + 1;
        if (hits.length > 200) break;
      }
    }

    if (!hits.length) return t.slice(0, maxLen).replace(/\s+$/, '') + ' …';

    hits.sort(function (a, b) { return a - b; });
    var center = hits[Math.floor(hits.length / 2)];
    var begin = Math.max(0, center - Math.floor(maxLen / 3));
    var end = Math.min(t.length, begin + maxLen);
    if (end - begin < maxLen && begin > 0) begin = Math.max(0, end - maxLen);

    var frag = t.slice(begin, end);
    if (begin > 0) {
      var cut = frag.indexOf('\n');
      if (cut > 0 && cut < 60) frag = frag.slice(cut + 1);
      frag = '…' + frag;
    }
    if (end < t.length) {
      var cut2 = frag.lastIndexOf('\n');
      if (cut2 > frag.length - 80) frag = frag.slice(0, cut2);
      frag = frag + ' …';
    }
    return frag.trim();
  }

  root.SpecText = {
    normalize: normalize,
    tokenize: tokenize,
    stem: stem,
    detectLang: detectLang,
    extractSecnos: extractSecnos,
    trimWindow: trimWindow,
    cleanPageText: cleanPageText
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
