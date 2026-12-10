/* ingest.js — 手机端本地入库：PDF → 条款块 → 倒排索引
 *
 * 与桌面版 extract.py 的思路一致，但只保留对检索质量影响最大的几步：
 *   1. 按行的 y 坐标还原文本行（PDF 里文字是散落的 item）
 *   2. 去掉页眉页脚（同一行在多页重复出现）与目录页
 *   3. 认章节/条文号，按 <=2400 字符切块，块内保留页码
 *   4. 用与检索同一套 tokenizer 建倒排表
 *
 * 不支持：扫描版 PDF（无文字层）——手机端没有 OCR，会明确提示。
 */
(function (root) {
  'use strict';

  var MAX_CHUNK = 2400;     // 与桌面版 MAX_CHUNK_CHARS 一致
  var MIN_CHUNK = 30;
  var MIN_TEXT_PAGES = 0.15;  // 有文字层的页占比低于此值 → 判定为扫描件

  var PDFJS_URL = 'vendor/pdfjs/pdf.min.mjs';
  var PDFJS_WORKER = 'vendor/pdfjs/pdf.worker.min.mjs';
  var pdfjsLib = null;

  async function loadPdfjs() {
    if (pdfjsLib) return pdfjsLib;
    // 动态 import 必须用绝对 URL：裸相对路径会被当成模块名而解析失败
    pdfjsLib = await import(new URL(PDFJS_URL, location.href).href);
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(PDFJS_WORKER, location.href).href;
    } catch (e) { }
    return pdfjsLib;
  }

  /* ------------------------------------------------ PDF → 行 */

  function groupLines(items, tol) {
    var rows = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var str = it.str;
      if (!str || !str.trim()) continue;
      var tr = it.transform || [1, 0, 0, 1, 0, 0];
      var x = tr[4];
      var y = tr[5];
      var size = Math.abs(tr[3]) || Math.abs(it.height) || 10;
      var placed = false;
      for (var r = 0; r < rows.length; r++) {
        if (Math.abs(rows[r].y - y) <= (tol || 2.2)) {
          rows[r].items.push({ x: x, s: str, size: size });
          placed = true;
          break;
        }
      }
      if (!placed) rows.push({ y: y, items: [{ x: x, s: str, size: size }] });
    }
    rows.sort(function (a, b) { return b.y - a.y; });   // PDF 的 y 轴向上
    var out = [];
    for (var k = 0; k < rows.length; k++) {
      var parts = rows[k].items.sort(function (a, b) { return a.x - b.x; });
      var text = '';
      var prevEnd = null;
      for (var p = 0; p < parts.length; p++) {
        var seg = parts[p];
        if (prevEnd !== null && seg.x - prevEnd > 6 && text && !/[\s-]$/.test(text)) text += ' ';
        text += seg.s;
        prevEnd = seg.x + (seg.s.length * seg.size * 0.5);
      }
      var clean = text.replace(/\s+/g, ' ').trim();
      if (clean) out.push(clean);
    }
    return out;
  }

  async function readPdf(arrayBuffer, onProgress) {
    var lib = await loadPdfjs();
    var doc = await lib.getDocument({ data: arrayBuffer }).promise;
    var pages = [];
    var textPages = 0;
    for (var n = 1; n <= doc.numPages; n++) {
      var page = await doc.getPage(n);
      var content = await page.getTextContent();
      var lines = groupLines(content.items, 2.2);
      if (lines.join('').length > 40) textPages++;
      pages.push({ no: n, lines: lines });
      try { page.cleanup(); } catch (e) { }
      if (onProgress && (n % 5 === 0 || n === doc.numPages)) {
        onProgress(n / doc.numPages, '读取第 ' + n + ' / ' + doc.numPages + ' 页');
      }
    }
    var ratio = doc.numPages ? textPages / doc.numPages : 0;
    try { doc.destroy(); } catch (e) { }
    return { pages: pages, pageCount: pages.length, textRatio: ratio };
  }

  /* ------------------------------------------------ 清洗 */

  function noiseKey(s) {
    return String(s).replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function isTocLine(s) {
    if (/\.{3,}\s*\d{1,4}\s*$/.test(s)) return true;
    if (/^\d+(\.\d+){0,4}\s+\S.{0,60}\.{2,}\s*\d{1,4}$/.test(s)) return true;
    return false;
  }

  function dropRunningNoise(pages) {
    var counter = new Map();
    for (var i = 0; i < pages.length; i++) {
      var seen = new Set();
      for (var j = 0; j < pages[i].lines.length; j++) {
        var k = noiseKey(pages[i].lines[j]);
        if (!k || k.length > 90 || seen.has(k)) continue;
        seen.add(k);
        counter.set(k, (counter.get(k) || 0) + 1);
      }
    }
    var thresh = Math.max(3, Math.round(pages.length * 0.5));
    var noise = new Set();
    counter.forEach(function (c, k) { if (c >= thresh) noise.add(k); });

    // 安全阀：如果去掉的行超过一半，说明「重复行」其实是正文
    // （例如 OCR 每页返回高度相似的文本），这时宁可不删。
    var before = 0;
    for (var q = 0; q < pages.length; q++) before += pages[q].lines.length;
    var after = 0;
    var trial = [];
    for (var p = 0; p < pages.length; p++) {
      var keep = pages[p].lines.filter(function (s) { return !noise.has(noiseKey(s)); });
      trial.push(keep);
      after += keep.length;
    }
    if (before > 0 && after < before * 0.5) {
      return 0;   // 放弃这次去噪
    }
    for (var r2 = 0; r2 < pages.length; r2++) pages[r2].lines = trial[r2];
    return noise.size;
  }

  function dropTocPages(pages) {
    var kept = [];
    for (var i = 0; i < pages.length; i++) {
      var lines = pages[i].lines;
      if (!lines.length) continue;
      var toc = 0;
      for (var j = 0; j < lines.length; j++) if (isTocLine(lines[j])) toc++;
      var ratio = toc / lines.length;
      // 目录页：多数行带引导点和页码；但正文页偶尔也有一两条，用 0.35 卡住
      if (lines.length >= 6 && ratio >= 0.35) continue;
      kept.push(pages[i]);
    }
    return kept;
  }

  /* ------------------------------------------------ 标题识别 */

  var RE_CLAUSE = /^(\d{1,3}(?:\.\d{1,3}){2,5})\s+(.{3,80})$/;
  var RE_SEC = /^(\d{1,3}(?:\.\d{1,3}){1,2})\s+(.{3,80})$/;
  var RE_CHAPTER = /^(?:(?:Clause|CHAPTER|Chapter)\s+(\d{1,3})|第\s*(\d{1,3})\s*章|Annex\s+([A-Z]))\s*(.{0,80})$/;
  var RE_DOCCODE = /\b(IEC|GB\/T|GB|DL\/T|EN|ISO|IEEE)\s*[\d][\d.\-]*/i;
  var RE_END_PUNCT = /[。；：;:,，、]$/;

  function looksLikeHeading(s) {
    var t = String(s).trim();
    if (!t || t.length > 70) return false;
    if (isTocLine(t)) return false;
    if (RE_END_PUNCT.test(t)) return false;
    if (RE_CHAPTER.test(t)) return true;
    var m = t.match(RE_CLAUSE);
    if (m) return true;
    m = t.match(RE_SEC);
    if (m && /[A-Za-z\u4e00-\u9fff]/.test(m[2])) return true;
    return false;
  }

  /* ------------------------------------------------ 分块 */

  function buildChunks(pages) {
    var chunks = [];
    var chapter = '';
    var section = '';
    var heading = '';
    var buf = [];
    var bufLen = 0;
    var startPage = 0;
    var endPage = 0;

    function flush() {
      if (!buf.length) return;
      var text = buf.join('\n').trim();
      if (text.length >= MIN_CHUNK) {
        chunks.push({
          seq: chunks.length,
          chapter: chapter,
          section_no: section,
          heading: heading,
          page_start: startPage || 1,
          page_end: endPage || startPage || 1,
          text: text
        });
      }
      buf = [];
      bufLen = 0;
      startPage = 0;
    }

    for (var i = 0; i < pages.length; i++) {
      var page = pages[i];
      for (var j = 0; j < page.lines.length; j++) {
        var line = page.lines[j];
        var isHead = looksLikeHeading(line);

        if (isHead) {
          var mc = line.match(RE_CHAPTER);
          if (mc) {
            flush();
            section = '';
            heading = line.trim();
            chapter = line.trim();
            continue;
          }
          var mcl = line.match(RE_CLAUSE) || line.match(RE_SEC);
          if (mcl) {
            // 新条文：先收尾上一块
            flush();
            section = mcl[1];
            heading = line.trim();
            if (!startPage) startPage = page.no;
          }
        }

        if (!startPage) startPage = page.no;
        endPage = page.no;
        buf.push(line);
        bufLen += line.length + 1;

        // 块过大：按条文边界优先，没有边界就硬切
        if (bufLen >= MAX_CHUNK) {
          var carrySection = section, carryHeading = heading, carryChapter = chapter;
          flush();
          chapter = carryChapter;
          section = carrySection;
          heading = carryHeading;
          startPage = page.no;
        }
      }
    }
    flush();
    return chunks;
  }

  /* ------------------------------------------------ 元信息 */

  function guessMeta(pages, fileName) {
    var front = '';
    for (var i = 0; i < Math.min(3, pages.length); i++) {
      front += pages[i].lines.join('\n') + '\n';
      if (front.length > 2500) break;
    }
    var m = front.match(/\b(IEC|GB\/T|GB|DL\/T|EN|ISO|IEEE)\s*(\d{4,5}(?:-\d+)?)/i);
    var code = m ? (m[1].toUpperCase() + ' ' + m[2]) : '';
    var edition = (front.match(/Edition\s+([\d.]+)/i) || [])[1] || '';
    var year = (front.match(/\b(19|20)\d{2}\b/) || [])[0] || '';
    var title = '';
    if (code) {
      title = code + (edition ? ' Edition ' + edition : '') + (year ? ' ' + year : '');
    }
    if (!title) {
      title = String(fileName || '未命名规范').replace(/\.pdf$/i, '').slice(0, 60);
    }
    return { title: title, code: code, edition: edition, issued: year };
  }

  /* ------------------------------------------------ 建索引 */

  function buildIndex(chunks) {
    var vocab = {};
    var postings = {};
    for (var i = 0; i < chunks.length; i++) {
      var toks = SpecText.tokenize(chunks[i].text);
      chunks[i].dl = toks.length;
      var tf = new Map();
      for (var t = 0; t < toks.length; t++) tf.set(toks[t], (tf.get(toks[t]) || 0) + 1);
      tf.forEach(function (c, tok) {
        var arr = postings[tok];
        if (!arr) { arr = []; postings[tok] = arr; }
        arr.push(i, c);
        vocab[tok] = (vocab[tok] || 0) + 1;
      });
    }
    return { vocab: vocab, postings: postings };
  }

  /* ------------------------------------------------ 对外 */

  /** OCR 文本（桌面版 tools\ocr_pdf.py 生成）：用 \f 分页 */
  function readOcrText(text) {
    var raw = String(text || '').replace(/\r\n/g, '\n');
    var parts = raw.split('\f');
    if (parts.length < 2) {
      // 没有分页符：按空行粗分，至少让它能进来
      parts = raw.split(/\n{2,}/);
    }
    var pages = [];
    for (var i = 0; i < parts.length; i++) {
      var lines = parts[i].split('\n').map(function (s) { return s.trim(); })
        .filter(function (s) { return s.length > 0; });
      if (lines.length) pages.push({ no: pages.length + 1, lines: lines });
    }
    return pages;
  }

  async function ingestText(text, fileName, onProgress) {
    var say = function (pct, msg) { if (onProgress) onProgress(pct, msg); };
    say(10, '读取 OCR 文本…');
    var pages = readOcrText(text);
    if (!pages.length) throw new Error('EMPTY');
    say(45, '清理页眉页脚与目录…');
    dropRunningNoise(pages);
    var kept = dropTocPages(pages);
    if (!kept.length) throw new Error('EMPTY');
    say(60, '识别章节与条文…');
    var chunks = buildChunks(kept);
    if (!chunks.length) throw new Error('EMPTY');
    say(78, '建立检索索引…');
    var idx = buildIndex(chunks);
    var meta = guessMeta(kept, fileName);
    say(100, '完成');
    return {
      title: meta.title, code: meta.code, edition: meta.edition, issued: meta.issued,
      pageCount: pages.length, chunks: chunks, vocab: idx.vocab, postings: idx.postings
    };
  }

  async function ingestPdf(arrayBuffer, fileName, onProgress) {
    var say = function (pct, msg) { if (onProgress) onProgress(pct, msg); };

    say(2, '解析 PDF…');
    var read = await readPdf(arrayBuffer, function (r, msg) { say(2 + r * 55, msg); });
    if (read.textRatio < MIN_TEXT_PAGES) {
      throw new Error('SCANNED');
    }

    say(60, '清理页眉页脚与目录…');
    dropRunningNoise(read.pages);
    var pages = dropTocPages(read.pages);
    if (!pages.length) throw new Error('EMPTY');

    say(68, '识别章节与条文…');
    var chunks = buildChunks(pages);
    if (!chunks.length) throw new Error('EMPTY');

    say(78, '建立检索索引…');
    var idx = buildIndex(chunks);
    var meta = guessMeta(pages, fileName);

    say(100, '完成');
    return {
      title: meta.title,
      code: meta.code,
      edition: meta.edition,
      issued: meta.issued,
      pageCount: read.pageCount,
      chunks: chunks,
      vocab: idx.vocab,
      postings: idx.postings
    };
  }

  /** 只读页数，用于「将 OCR N 页」确认框 */
  async function pdfPageCount(arrayBuffer) {
    var lib = await loadPdfjs();
    var doc = await lib.getDocument({ data: arrayBuffer }).promise;
    var n = doc.numPages;
    try { doc.destroy(); } catch (e) { }
    return n;
  }

  root.SpecIngest = {
    ingestPdf: ingestPdf,
    pdfPageCount: pdfPageCount,
    ingestText: ingestText,
    readOcrText: readOcrText,
    // 供测试
    groupLines: groupLines,
    buildChunks: buildChunks,
    buildIndex: buildIndex,
    guessMeta: guessMeta,
    dropRunningNoise: dropRunningNoise,
    dropTocPages: dropTocPages
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
