/* cite.js — 标准引用格式
 *
 *   输入：文档标题（"IEC 62271-100 Edition 3.1 2024-06"）+ 条文号（"7.2.10"）
 *   输出："IEC 62271-100:2024, 7.2.10"
 *
 * 目标是给出「能直接贴进报告/邮件」的写法：标准号 + 年份 + 条款号。
 * 也兼容 GB/T、DL/T、EN、ISO、IEEE 这类编号；编号里已带年份的不重复补。
 */
(function (root) {
  'use strict';

  var RE = /((?:IEC|GB\s*\/\s*T|GB|DL\s*\/\s*T|DL|EN|ISO|IEEE)\s*[\d][\d.\-]*)(?:\s*Edition\s*([\d.]+))?(?:\s*(\d{4})-(\d{2}))?/i;

  /** 从标题里拆出 标准号 / 版次 / 年份 */
  function parse(title) {
    var t = String(title || '');
    var m = t.match(RE);
    var code = m ? m[1].replace(/\s+/g, ' ').trim() : t.trim();
    var edition = m && m[2] ? m[2] : '';
    var year = m && m[3] ? m[3] : '';
    if (!year) {
      // 标题里没有 "2024-06" 这种版次日期时，退而找任意四位年份
      var y = t.match(/\b(19|20)\d{2}\b/);
      if (y) year = y[0];
    }
    // 编号自带年份（GB/T 11022-2020）就不再补
    var hasYearInCode = /\b(19|20)\d{2}\b/.test(code);
    return { code: code, edition: edition, year: year, hasYearInCode: hasYearInCode };
  }

  function pageText(ps, pe, lang) {
    if (!ps) return '';
    var body = (pe && pe > ps) ? (ps + '-' + pe) : String(ps);
    if (lang === 'zh') return '第' + body + '页';
    if (lang === 'ko') return body + '페이지';
    return 'p. ' + body;
  }

  /**
   * @param {object} item   检索结果 / 条款对象（用 title、section_no、page_start/end）
   * @param {object} [opts] { lang: 'zh'|'en'|'ko', page: true|false, edition: true|false }
   */
  function of(item, opts) {
    opts = opts || {};
    var p = parse(item && item.title);
    var head = p.code;
    if (p.year && !p.hasYearInCode) head += ':' + p.year;
    if (opts.edition && p.edition) head += ' (Ed. ' + p.edition + ')';

    var parts = [head];
    var sec = (item && (item.section_no || '')) + '';
    if (sec) parts.push(sec);
    if (opts.page) {
      var pg = pageText(item && item.page_start, item && item.page_end, opts.lang);
      if (pg) parts.push(pg);
    }
    return parts.join(', ');
  }

  root.SpecCite = { parse: parse, of: of };
})(typeof globalThis !== 'undefined' ? globalThis : this);
