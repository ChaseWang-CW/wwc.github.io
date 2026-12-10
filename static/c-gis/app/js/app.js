/* app.js — 界面逻辑（无框架，纯 DOM）
 *
 * 数据流：data/*.json -> SpecEngine（BM25 内核）-> 结果卡片 / 阅读器
 * 与桌面版一致的功能：跨语言检索、条文号直达、原文+译文+术语、出处复制。
 */
(function () {
  'use strict';

  var UI = {
    zh: {
      search: '检索', searchPh: '输入问题或条文号，如：断路器额定短路开断电流',
      result: '检索结果', empty: '输入提问即可检索：中文 / English / 한국어 都可以。',
      noResult: '没有找到相关内容，换个说法或直接给条文号（如 7.2.10）。',
      items: ' 条出处', keywords: '关键词：', open: '阅读全文', copyLoc: '复制出处',
      copyText: '复制原文', copied: '已复制', docs: '规范库', tocBack: '‹ 返回规范列表',
      pages: '页', clauses: '条条款', history: '最近检索', noHistory: '还没有检索记录',
      lang: '界面语言', stats: '知识库', install: '装到手机桌面',
      installTip: 'Android：浏览器菜单 →「添加到主屏幕」；或直接安装 APK 版，离线可用。',
      about: '关于', loading: '正在加载知识库…', loadFail: '知识库加载失败，请重新打开应用。',
      allDocs: '全部规范', prev: '‹ 上一条', next: '下一条 ›', other: '其他',
      trans: '译文', terms: '术语',
      page: '原文页', pdfTitle: '原文 PDF（可选）',
      share: '分享', fav: '收藏', favOn: '已收藏', favOff: '已取消收藏',
      cite: '引用', citeLabel: '标准引用', citeCopy: '复制引用', citeCopyPage: '引用（含页码）',
      tablesLabel: '相关表格', refsLabel: '引用到的条款', refsExternal: '本库未收录', refsMissing: '未找到',
      figLabel: '相关插图', importTitle: '添加规范', semTitle: '语义检索', semOn: '已开启', semOff: '已关闭',
      importBtn: '选择文件上传', importHint: '支持两种文件：① 有文字层的 PDF；② 桌面版 OCR 生成的 .ocr.txt 文本。解析后直接进本地知识库，检索/引用/收藏都和内置规范一样。扫描版 PDF（无文字层）请先在桌面版 OCR 出 txt 再传。',
      importParsing: '解析中…', importDone: '已加入知识库', importFail: '无法解析：',
      importScanned: '这是扫描版 PDF（没有文字层），请先用桌面版 OCR 后再上传',
      importUserDocs: '我上传的规范',
      importRemove: '移除', importConfirmRemove: '确定移除这本规范及其索引？',
      semIdle: '未加载', semLoading: '加载中…', semReady: '已就绪', semFailed: '不可用',
      semHint: '开启后可以用大白话提问（例如「柜子里防触电的东西要求」），能命中字面搜不到的条款。首次加载约 35 MB，之后离线可用。',
      semReadyToast: '语义检索已就绪',
      refParent: '（上级条款）', siblingsLabel: '其他规范里的同一章节', pageShort: '第{p}页',
      chipTable: '表格', chipSibling: '其他规范', chipRef: '引用', chipMine: '我上传的',
      favTitle: '收藏的条款', noFav: '还没有收藏。打开条款后点右上角 ☆ 收藏。',
      viewSourcePage: '查看原文第 {p} 页',
      pdfLink: '关联 PDF', pdfChange: '更换', pdfClear: '解除',
      pdfLinked: '已关联', pdfCancel: '已取消', noPdf: '这本规范还没有关联 PDF',
      pdfHint: '点「下载原件」即可把该标准的 PDF 存到手机（需要联网，约 25–125 MB/本），下载后完全离线；也可以「选文件」用手机里已有的 PDF。',
      pdfMismatch: '页数与规范不一致', pdfOnlyApp: '（原文翻页需在 Android app 内使用）',
      pdfPrev: '‹ 上一页', pdfNext: '下一页 ›',
      pdfDownload: '下载原件', pdfPickFile: '选文件', pdfDownloading: '下载 {p}%', pdfNeedNet: '下载原件需要联网（约 25–125 MB/本），下载后离线可用',
      indexLoading: '正在加载检索索引，请稍候…',
      indexReady: '检索索引已就绪',
      authorRole: '作者 · 设计与开发',
      signature: '「把标准读薄，把现场做稳。」',
      fontSize: '正文字号',
      sameSection: '同一条款的其他片段',
      updateBtn: '检查更新', updateNew: '发现新版本，点此刷新', updateLatest: '已是最新版本', updateOffline: '离线版无需检查更新',
      iosTitle: '装到 iPhone / iPad 桌面',
      iosSteps: [
        '用 Safari 打开本页（微信/QQ 里点右上角「在浏览器打开」）。',
        '点屏幕底部中间的「分享」按钮（方框 + 向上箭头）。',
        '在列表里选「添加到主屏幕」，再点右上角「添加」。'
      ],
      iosNote: '添加后桌面会多一个「规范检索」图标，打开时没有地址栏，断网也能用（知识库已缓存在本机）。原文 PDF 翻页目前只有 Android 版支持。'
    },
    en: {
      search: 'Search', searchPh: 'Ask a question or type a clause no., e.g. rated short-circuit breaking current',
      result: 'Results', empty: 'Ask anything in Chinese / English / Korean.',
      noResult: 'Nothing found. Try other wording or a clause number (e.g. 7.2.10).',
      items: ' sources', keywords: 'Keywords: ', open: 'Read clause', copyLoc: 'Copy citation',
      copyText: 'Copy text', copied: 'Copied', docs: 'Standards', tocBack: '‹ Back to list',
      pages: 'pages', clauses: 'clauses', history: 'Recent searches', noHistory: 'No searches yet',
      lang: 'Interface language', stats: 'Knowledge base', install: 'Add to home screen',
      installTip: 'Android: browser menu → "Add to Home screen"; or install the APK for full offline use.',
      about: 'About', loading: 'Loading knowledge base…', loadFail: 'Failed to load the knowledge base. Reopen the app.',
      allDocs: 'All standards', prev: '‹ Previous', next: 'Next ›', other: 'Other',
      trans: 'Translation', terms: 'Terms',
      page: 'Source page', pdfTitle: 'Source PDF (optional)',
      share: 'Share', fav: 'Favourite', favOn: 'Saved', favOff: 'Removed',
      cite: 'Cite', citeLabel: 'Standard citation', citeCopy: 'Copy citation', citeCopyPage: 'Citation with page',
      tablesLabel: 'Related tables', refsLabel: 'References', refsExternal: 'not in library', refsMissing: 'not found',
      figLabel: 'Figures', importTitle: 'Add a standard', semTitle: 'Semantic search', semOn: 'On', semOff: 'Off',
      importBtn: 'Choose a file', importHint: 'Accepts ① a PDF with a text layer, or ② the .ocr.txt produced by the desktop OCR tool. Parsed locally; the result is searchable, citable and saveable just like the built-in standards.',
      importParsing: 'Parsing…', importDone: 'Added to library', importFail: 'Cannot parse: ',
      importScanned: 'This PDF is a scan (no text layer). Please OCR it on the desktop first.',
      importUserDocs: 'My uploads',
      importRemove: 'Remove', importConfirmRemove: 'Remove this standard and its index?',
      semIdle: 'not loaded', semLoading: 'loading…', semReady: 'ready', semFailed: 'unavailable',
      semHint: 'Ask in plain words and still find the clause. First load about 35 MB, then works offline.',
      semReadyToast: 'Semantic search ready',
      refParent: '(parent clause)', siblingsLabel: 'Same clause in other standards', pageShort: 'p. {p}',
      chipTable: 'tables', chipSibling: 'other standards', chipRef: 'refs', chipMine: 'my upload',
      favTitle: 'Saved clauses', noFav: 'Nothing saved yet. Open a clause and tap ☆.',
      viewSourcePage: 'View source page {p}',
      pdfLink: 'Link PDF', pdfChange: 'Change', pdfClear: 'Unlink',
      pdfLinked: 'Linked', pdfCancel: 'Cancelled', noPdf: 'No PDF linked for this standard',
      pdfHint: 'Tap "Download PDF" to save that standard to your phone (network required, 25–125 MB each); afterwards it works offline. Or "Pick file" to use a PDF you already have.',
      pdfMismatch: 'page count differs', pdfOnlyApp: '(source-page view requires the Android app)',
      pdfPrev: '‹ Prev page', pdfNext: 'Next page ›',
      pdfDownload: 'Download PDF', pdfPickFile: 'Pick file', pdfDownloading: '{p}%', pdfNeedNet: 'Downloading the original PDF needs network (25–125 MB each); offline afterwards.',
      indexLoading: 'Loading the search index, one moment…',
      indexReady: 'Search index ready',
      authorRole: 'Author · design & development',
      signature: '“Read the standard, build it right.”',
      fontSize: 'Text size',
      sameSection: 'Other parts of this clause',
      updateBtn: 'Check for updates', updateNew: 'New version available — tap to refresh', updateLatest: 'You are up to date', updateOffline: 'Offline build — no update check',
      iosTitle: 'Add to iPhone / iPad home screen',
      iosSteps: [
        'Open this page in Safari (in WeChat/QQ tap “Open in browser”).',
        'Tap the Share button at the bottom (square with an arrow).',
        'Choose “Add to Home Screen”, then tap “Add”.'
      ],
      iosNote: 'It installs with its own icon and no browser bars, and keeps working offline — the whole knowledge base is cached on your device. Source-page PDF viewing is Android-only for now.'
    },
    ko: {
      search: '검색', searchPh: '질문 또는 조항 번호를 입력하세요 (예: 7.2.10)',
      result: '검색 결과', empty: '중국어 / 영어 / 한국어로 질문할 수 있습니다.',
      noResult: '관련 내용을 찾지 못했습니다. 다른 표현이나 조항 번호(예: 7.2.10)를 사용해 보세요.',
      items: '개 출처', keywords: '키워드: ', open: '조항 읽기', copyLoc: '출처 복사',
      copyText: '원문 복사', copied: '복사됨', docs: '규격', tocBack: '‹ 목록으로',
      pages: '페이지', clauses: '조항', history: '최근 검색', noHistory: '검색 기록 없음',
      lang: '인터페이스 언어', stats: '지식베이스', install: '홈 화면에 추가',
      installTip: 'Android: 브라우저 메뉴 → "홈 화면에 추가"; 또는 APK를 설치하면 완전 오프라인으로 사용할 수 있습니다.',
      about: '정보', loading: '지식베이스를 불러오는 중…', loadFail: '지식베이스를 불러오지 못했습니다. 앱을 다시 실행하세요.',
      allDocs: '전체 규격', prev: '‹ 이전', next: '다음 ›', other: '기타',
      trans: '번역', terms: '용어',
      page: '원문 페이지', pdfTitle: '원문 PDF (선택)',
      share: '공유', fav: '즐겨찾기', favOn: '저장됨', favOff: '해제됨',
      cite: '인용', citeLabel: '표준 인용', citeCopy: '인용 복사', citeCopyPage: '인용(페이지 포함)',
      tablesLabel: '관련 표', refsLabel: '참조 조항', refsExternal: '미수록', refsMissing: '찾을 수 없음',
      figLabel: '관련 그림', importTitle: '규격 추가', semTitle: '의미 검색', semOn: '켜짐', semOff: '꺼짐',
      importBtn: '파일 선택', importHint: '① 텍스트 레이어가 있는 PDF, 또는 ② 데스크톱 OCR이 만든 .ocr.txt 를 지원합니다. 로컬에서 파싱되어内置 규격과 동일하게 검색·인용·저장됩니다.',
      importParsing: '파싱 중…', importDone: '지식베이스에 추가됨', importFail: '파싱 실패: ',
      importScanned: '스캔본 PDF(텍스트 없음)입니다. 데스크톱에서 OCR 후 올려 주세요.',
      importUserDocs: '내가 올린 규격',
      importRemove: '삭제', importConfirmRemove: '이 규격과 색인을 삭제할까요?',
      semIdle: '미로드', semLoading: '불러오는 중…', semReady: '준비됨', semFailed: '사용 불가',
      semHint: '일상적인 말로 질문해도 관련 조항을 찾습니다. 첫 로드 약 35 MB, 이후 오프라인 사용 가능.',
      semReadyToast: '의미 검색 준비 완료',
      refParent: '(상위 조항)', siblingsLabel: '다른 규격의 같은 조항', pageShort: '{p}페이지',
      chipTable: '표', chipSibling: '다른 규격', chipRef: '참조', chipMine: '내 업로드',
      favTitle: '저장한 조항', noFav: '저장한 조항이 없습니다. 조항을 열고 오른쪽 위 ☆를 누르세요.',
      viewSourcePage: '원문 {p}페이지 보기',
      pdfLink: 'PDF 연결', pdfChange: '변경', pdfClear: '해제',
      pdfLinked: '연결됨', pdfCancel: '취소됨', noPdf: '이 규격에는 PDF가 연결되어 있지 않습니다',
      pdfHint: '「원문 다운로드」를 누르면 해당 규격을 휴대폰에 저장합니다(네트워크 필요, 권당 25–125 MB). 이후 오프라인 사용 가능하며, 「파일 선택」으로 이미 가진 PDF를 쓸 수도 있습니다.',
      pdfMismatch: '페이지 수가 다름', pdfOnlyApp: '(원문 보기는 Android 앱에서만 지원)',
      pdfPrev: '‹ 이전 페이지', pdfNext: '다음 페이지 ›',
      pdfDownload: '원문 다운로드', pdfPickFile: '파일 선택', pdfDownloading: '{p}%', pdfNeedNet: '원문 다운로드는 네트워크가 필요합니다(권당 25–125 MB). 이후 오프라인 사용.',
      indexLoading: '검색 색인을 불러오는 중입니다…',
      indexReady: '검색 색인 준비 완료',
      authorRole: '저자 · 설계 및 개발',
      signature: '“표준은 얇게, 현장은 단단하게.”',
      fontSize: '본문 글자 크기',
      sameSection: '같은 조항의 다른 부분',
      updateBtn: '업데이트 확인', updateNew: '새 버전이 있습니다 — 눌러서 새로고침', updateLatest: '최신 버전입니다', updateOffline: '오프라인 빌드 — 업데이트 확인 불필요',
      iosTitle: 'iPhone / iPad 홈 화면에 추가',
      iosSteps: [
        'Safari에서 이 페이지를 엽니다 (위챗/QQ에서는 오른쪽 위 “브라우저에서 열기”).',
        '화면 아래 가운데의 공유 버튼(사각형 + 화살표)을 누릅니다.',
        '목록에서 “홈 화면에 추가”를 선택한 뒤 “추가”를 누릅니다.'
      ],
      iosNote: '설치하면 주소창 없는 전용 아이콘으로 열리고, 지식베이스가 기기에 캐시되어 오프라인에서도 동작합니다. 원문 PDF 보기는 현재 Android 버전만 지원합니다.'
    }
  };

  var state = {
    lang: 'zh',
    view: 'search',
    docFilter: 0,
    lastQuery: '',
    lastResult: null,
    history: [],
    reader: null,
    pdf: null,
    pdfLinks: {},
    pendingQuery: '',
    indexReady: false,
    readerScale: 1,
    importing: false,
    semanticOn: true,
    favs: [],
    ready: false
  };

  var $ = function (id) { return document.getElementById(id); };
  var ui = function (k) { return (UI[state.lang] || UI.zh)[k]; };

  /* ------------------------------------------------------------ 原生桥 */

  function nativeApi() { return window.SpecNative || null; }

  /** 是否具备「原文 PDF 翻页」能力（只有 Android 外壳提供） */
  // GitHub 加速节点（国内网络直连 github.com 常被拦，这些节点可正常下载）
  var PDF_PROXIES = ['https://gh-proxy.com/', 'https://ghfast.top/', 'https://ghproxy.net/'];

  /**
   * 下载候选：站点原件（若已发布）→ 加速节点 → 官方直连。
   * 原生侧按顺序试，前一个失败自动换下一个。
   */
  function pdfDownloadCandidates(doc) {
    var groups = [];
    var base = pdfBaseUrl();
    var segs = (doc.pdfParts || []).map(function (p) { return base + p; });
    if (segs.length) groups.push(segs.join('\n'));   // 站点：多段拼成一个文件
    var mirror = doc.pdfMirror || '';
    if (mirror) {
      for (var i = 0; i < PDF_PROXIES.length; i++) groups.push(PDF_PROXIES[i] + mirror);
      groups.push(mirror);
    }
    return groups;
  }

  /** 原件托管的站点根地址（可在「我的」里改，默认官方站点） */
  function pdfBaseUrl() {
    var saved = sit('specai.pdfBase');
    var base = saved || 'https://chasewang.top/c-gis/';
    if (base.charAt(base.length - 1) !== '/') base += '/';
    return base;
  }

  function pdfSupported() {
    var n = nativeApi();
    return !!(n && n.pdfLinks && n.pdfPageUrl && n.pdfPages);
  }

  function refreshPdfLinks() {
    if (!pdfSupported()) { state.pdfLinks = {}; return; }
    try {
      state.pdfLinks = JSON.parse(nativeApi().pdfLinks() || '{}') || {};
    } catch (e) {
      state.pdfLinks = {};
    }
  }

  /** 文档的稳定标识：manifest 里的 key（标题派生），老数据没有 key 时退回数字 id */
  function docKey(docId) {
    var d = SpecEngine.getDoc(parseInt(docId, 10)) || SpecEngine.getDoc(docId);
    if (d && d.key) return d.key;
    return String(docId);
  }

  /**
   * 取某本文档的 PDF 关联。
   * 优先用稳定 key；同时兼容旧版按数字 id 存的关联（重导数据导致 id 变了也不会丢）。
   */
  function pdfOf(docId) {
    var key = docKey(docId);
    if (state.pdfLinks[key]) return state.pdfLinks[key];
    return state.pdfLinks[String(docId)] || null;
  }

  /** 关联实际存在的那把 key：旧数据存在数字 id 下时，渲染仍要用旧 key 取文件 */
  function pdfLinkKey(docId) {
    var key = docKey(docId);
    if (state.pdfLinks[key]) return key;
    if (state.pdfLinks[String(docId)]) return String(docId);
    return key;
  }

  /* ------------------------------------------------------------ iOS / PWA */

  function isIOS() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    // iPadOS 13+ 的 UA 伪装成 Macintosh，靠触点数区分
    return /Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  }

  function isStandalone() {
    if (window.navigator.standalone === true) return true;
    try {
      return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    } catch (e) {
      return false;
    }
  }

  /** iOS 上「添加到主屏幕」的引导（已装进桌面时不再显示） */
  function renderIosPanel() {
    var panel = $('iosPanel');
    if (!panel) return;
    var show = isIOS() && !isStandalone();
    panel.hidden = !show;
    if (!show) return;

    var steps = ui('iosSteps') || [];
    $('iosSteps').innerHTML = steps.map(function (s) {
      return '<li>' + esc(s) + '</li>';
    }).join('');
    $('iosNote').textContent = ui('iosNote');
    if ($('installPanel')) $('installPanel').hidden = true;   // Android 的「添加到主屏幕」文案在 iOS 上不适用
  }

  /* ------------------------------------------------------------ 工具 */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /** 命中词标黄（与桌面版一致的视觉提示）。 */
  function highlight(text, terms) {
    var body = esc(text);
    if (!terms || !terms.length) return body;
    var list = terms.filter(function (t) { return t && t.length >= 2; })
      .slice(0, 12)
      .map(function (t) { return t.toLowerCase(); })
      .sort(function (a, b) { return b.length - a.length; });
    if (!list.length) return body;
    try {
      var re = new RegExp('(' + list.map(escRe).join('|') + ')', 'gi');
      return body.replace(re, '<mark>$1</mark>');
    } catch (e) {
      return body;
    }
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      el.classList.remove('show');
      setTimeout(function () { el.hidden = true; }, 220);
    }, 1300);
  }

  /** 系统分享：安卓走原生 Intent，iOS/浏览器走 Web Share，都没有就退回复制 */
  function shareText(text) {
    try {
      if (window.SpecNative && typeof SpecNative.share === 'function') {
        SpecNative.share(String(text));
        return true;
      }
    } catch (e) { /* fallthrough */ }
    if (navigator.share) {
      navigator.share({ text: String(text) }).catch(function (err) {
        if (err && err.name === 'AbortError') return;   // 用户自己取消，不打扰
        copyText(text);
        toast(ui('copied'));
      });
      return true;
    }
    copyText(text);
    toast(ui('copied'));
    return false;
  }

  function copyText(text) {    try {
      if (window.SpecNative && typeof SpecNative.copy === 'function') {
        SpecNative.copy(String(text));
        return true;
      }
    } catch (e) { /* fallthrough */ }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
      return true;
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  function sit(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) {}
    return null;
  }

  function mark(name) {
    try { if (window.performance && performance.mark) performance.mark(name); } catch (e) { }
  }

  function loadJson(name) {
    return fetch('data/' + name, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(name + ' ' + r.status);
      return r.json();
    });
  }

  /* ------------------------------------------------------------ 启动 */

  function setProgress(pct, hint) {
    var bar = $('splashBar');
    if (bar) bar.style.width = Math.max(5, Math.min(100, pct)) + '%';
    if (hint) $('splashHint').textContent = hint;
  }

  function boot() {
    var savedLang = sit('specai.lang');
    if (savedLang && UI[savedLang]) state.lang = savedLang;
    var savedHist = sit('specai.history');
    if (savedHist) {
      try { state.history = JSON.parse(savedHist) || []; } catch (e) { state.history = []; }
    }
    setReaderScale(parseFloat(sit('specai.readerScale') || '1'));
    state.imported = [];
    state._userSeq = 0;
    var savedSem = sit('specai.semantic');
    if (savedSem === '0') state.semanticOn = false;
    // ?sem=0 强制关闭（自动化测试用，避免每次都拉 35 MB 模型）
    if (/[?&]sem=0(&|$)/.test(location.search || '')) state.semanticOn = false;
    var savedFavs = sit('specai.favs');
    if (savedFavs) {
      try { state.favs = JSON.parse(savedFavs) || []; } catch (e) { state.favs = []; }
    }

    setProgress(8, ui('loading'));
    var manifestRef = null;
    loadJson('manifest.json').then(function (manifest) {
      manifestRef = manifest;
      setProgress(20, ui('loading'));
      return Promise.all([loadJson('glossary.json'), loadJson('i18n.json')]);
    }).then(function (r) {
      SpecGlossary.init(r[0]);
      SpecI18n.init(r[1]);
      setProgress(34, ui('loading'));
      // 表格/插图元数据很小（~70 KB），和条款一起给；检索索引仍在后台
      return Promise.all([
        loadJson('chunks.json'),
        loadJson('tables.json').catch(function () { return []; }),
        loadJson('figures.json').catch(function () { return []; })
      ]);
    }).then(function (pack) {
      var chunks = pack[0];
      SpecEngine.init({
        manifest: manifestRef,
        chunks: chunks,
        index: null,
        tables: pack[1],
        figures: pack[2],
        extras: true
      });
      mark('specai:chunks-loaded');
      setProgress(100, '');
      state.ready = true;
      initChrome(manifestRef);
      mark('specai:ui-ready');
      setTimeout(function () { $('splash').classList.add('hide'); }, 100);
      setTimeout(function () { $('splash').hidden = true; }, 460);
      registerSW();
      if (window.SpecNative && SpecNative.ready) {
        try { SpecNative.ready(); } catch (e) {}
      }
      return loadJson('index.json');
    }).then(function (index) {
      var ok = SpecEngine.setIndex(index);
      state.indexReady = ok;
      mark('specai:index-ready');
      updateIndexBadge();
      renderMe();
      renderSemPanel();
      maybeLoadSemantic();
      loadUserDocs();
      if (ok && state.pendingQuery) {
        var q = state.pendingQuery;
        state.pendingQuery = null;
        doSearch(q);
      }
      if (ok) toast(ui('indexReady'));
    }).catch(function (err) {
      console.error(err);
      setProgress(5, ui('loadFail'));
    });
  }

  /** 索引没就绪时，搜索框旁边显示一个轻提示 */
  function updateIndexBadge() {
    var badge = $('indexBadge');
    if (!badge) return;
    badge.hidden = !!state.indexReady;
    badge.textContent = ui('indexLoading');
  }

  function initChrome(manifest) {
    state.manifest = manifest;
    $('langBtn').textContent = state.lang === 'zh' ? '中' : (state.lang === 'en' ? 'EN' : '한');
    syncTopHeight();
    refreshPdfLinks();
    renderShell();
    $('q').placeholder = ui('searchPh');
    $('goBtn').textContent = ui('search');
    $('readerBack').textContent = '‹';
    $('prevBtn').textContent = ui('prev');
    $('nextBtn').textContent = ui('next');

    renderQuick();
    renderFilters();
    renderDocs();
    renderMe();
    renderPdfPanel();
    renderIosPanel();
    renderImportPanel();
    renderSemPanel();
    bindEvents();
    renderHistory();
    $('verLine').textContent = 'v' + (manifest.version || '1.5.0') + ' · build ' + (manifest.built || '');
    applyLangToStatic();
    applyDeepLink();
    if (new URLSearchParams(location.search).get('diag')) selfDiag();
  }

  function selfDiag() {
    var de = document.documentElement;
    var wide = [];
    var all = document.querySelectorAll('body *');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var r = el.getBoundingClientRect();
      if (r.width && r.right > de.clientWidth + 1) {
        wide.push((el.id || el.className || el.tagName) + '@' + Math.round(r.right) + 'w' + Math.round(r.width));
        if (wide.length > 12) break;
      }
    }
    document.title = JSON.stringify({
      cw: de.clientWidth, sw: de.scrollWidth, iw: window.innerWidth,
      dpr: window.devicePixelRatio, wide: wide
    });
  }

  /** 支持 ?q=问题 / ?doc=规范ID / ?chunk=条款ID / ?view=docs|me（便于分享与截图验证） */
  function applyDeepLink() {
    var params = new URLSearchParams(location.search || '');
    var q = params.get('q');
    var doc = parseInt(params.get('doc') || '0', 10);
    var chunk = parseInt(params.get('chunk') || '0', 10);
    var view = params.get('view');
    var pdfDoc = parseInt(params.get('pdf') || '0', 10);
    if (pdfDoc) {
      openPdfViewer(pdfDoc, parseInt(params.get('page') || '1', 10));
      return;
    }
    if (doc) { switchView('docs'); openToc(doc); return; }
    if (chunk) { openReader(chunk); return; }
    if (view === 'docs' || view === 'me' || view === 'search') { switchView(view); return; }
    if (q) { $('q').value = q; doSearch(q); }
  }

  /** 吸顶搜索框要贴着真实顶栏高度，避免 1~3px 缝隙里露出滚动内容 */
  function syncTopHeight() {
    var tb = document.querySelector('.topbar');
    if (tb) document.documentElement.style.setProperty('--topH', tb.offsetHeight + 'px');
  }

  /** 顶栏副标题、底部导航文案随语言切换 */
  function renderShell() {
    var st = SpecEngine.stats();
    var docsN = SpecEngine.listDocs().length;
    var sub;
    if (state.lang === 'en') sub = 'Offline · ' + docsN + ' standards · ' + st.chunks + ' clauses';
    else if (state.lang === 'ko') sub = '오프라인 · 규격 ' + docsN + ' · 조항 ' + st.chunks;
    else sub = '离线 · ' + docsN + ' 本 IEC 标准 · ' + st.chunks + ' 条条款';
    $('brandSub').textContent = sub;

    var tabs = {
      zh: ['检索', '规范', '我的'],
      en: ['Search', 'Standards', 'Me'],
      ko: ['검색', '규격', '내 정보']
    }[state.lang] || ['检索', '规范', '我的'];
    var labels = document.querySelectorAll('#tabbar button span');
    for (var i = 0; i < labels.length && i < tabs.length; i++) labels[i].textContent = tabs[i];
  }

  function applyLangToStatic() {    $('emptyText').textContent = ui('empty');
    var segs = document.querySelectorAll('#langSeg button');
    for (var i = 0; i < segs.length; i++) {
      segs[i].classList.toggle('on', segs[i].getAttribute('data-lang') === state.lang);
    }
    var titles = document.querySelectorAll('.view-title');
    if (titles[0]) titles[0].textContent = ui('docs');
    if (titles[1]) titles[1].textContent = state.lang === 'zh' ? '我的' : (state.lang === 'en' ? 'Me' : '내 정보');
    var panelKeys = { history: 'history', lang: 'lang', fav: 'favTitle', import: 'importTitle', sem: 'semTitle', reader: 'fontSize', stats: 'stats', pdf: 'pdfTitle', ios: 'iosTitle', install: 'install', about: 'about' };
    Object.keys(panelKeys).forEach(function (key) {
      var box = document.querySelector('[data-panel="' + key + '"] .panel-title');
      if (box) box.textContent = ui(panelKeys[key]);
    });
    var tip = $('installTip');
    if (tip) {
      tip.textContent = pdfSupported() ? ui('installTip') : (ui('installTip') + ' ' + ui('pdfOnlyApp'));
    }
    var roleEl = $('authorRole');
    if (roleEl) roleEl.textContent = ui('authorRole');
    var sigEl = $('signature');
    if (sigEl) sigEl.textContent = ui('signature');
    var tocBack = $('tocBack');
    if (tocBack) tocBack.textContent = ui('tocBack');
  }

  function renderQuick() {
    var samples = state.lang === 'en'
      ? ['rated short-circuit breaking current', 'degree of protection', 'temperature rise test', '7.2.10']
      : (state.lang === 'ko'
        ? ['차단기의 정격전류', '온도상승 시험', '부분방전', '7.2.10']
        : ['断路器的额定短路开断电流是多少？', '防护等级 IP 代码', '温升试验的限值', '接地开关', '7.2.10']);
    $('quick').innerHTML = samples.map(function (s) {
      return '<button data-q="' + esc(s) + '">' + esc(s) + '</button>';
    }).join('');
  }

  function renderFilters() {
    var docs = SpecEngine.listDocs();
    var html = '<button data-doc="0" class="' + (state.docFilter === 0 ? 'on' : '') + '">' +
      esc(ui('allDocs')) + '</button>';
    docs.forEach(function (d) {
      html += '<button data-doc="' + d.id + '" class="' + (state.docFilter === d.id ? 'on' : '') + '">' +
        esc(shortTitle(d.title)) + '</button>';
    });
    $('docFilter').innerHTML = html;
  }

  function shortTitle(t) {
    var m = String(t || '').match(/IEC\s*[\d\-]+/);
    return m ? m[0] : t;
  }

  /* ------------------------------------------------------------ 事件 */

  function bindEvents() {
    $('goBtn').addEventListener('click', function () { doSearch($('q').value); });
    $('q').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); doSearch($('q').value); $('q').blur(); }
    });

    $('quick').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-q]');
      if (!b) return;
      $('q').value = b.getAttribute('data-q');
      doSearch($('q').value);
    });

    $('docFilter').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-doc]');
      if (!b) return;
      state.docFilter = parseInt(b.getAttribute('data-doc'), 10) || 0;
      renderFilters();
      if (state.lastQuery) doSearch(state.lastQuery);
    });

    $('results').addEventListener('click', function (e) {
      var card = e.target.closest('.card');
      if (!card) return;
      var act = e.target.closest('[data-act]');
      if (act) {
        var what = act.getAttribute('data-act');
        var chunkId = parseInt(card.getAttribute('data-chunk'), 10);
        if (what === 'open') { openReader(chunkId); return; }
        if (what === 'page') {
          var it = findItem(chunkId);
          if (it) openPdfViewer(it.doc_id, it.page_start || 1);
          return;
        }
        if (what === 'copy') {
          var item = findItem(chunkId);
          if (item) {
            var cite = window.SpecCite
              ? window.SpecCite.of(item, { page: false, lang: state.lang })
              : ('《' + item.title + '》 ' + item.loc);
            copyText(cite);
            toast(ui('copied') + '：' + cite);
          }
          return;
        }
        if (what === 'share') {
          var it2 = findItem(chunkId);
          if (it2) {
            var msg = '';
            if (window.SpecCite) msg += window.SpecCite.of(it2, { page: true, lang: state.lang }) + '\n';
            msg += '《' + it2.title + '》\n' + it2.loc + '\n\n' + (it2.excerpt || it2.full_text || '');
            if (it2.translation) msg += '\n\n【' + SpecI18n.t(state.lang, 'translation') + '】\n' + it2.translation;
            shareText(msg);
          }
          return;
        }
        if (what === 'expand') {
          card.classList.toggle('expanded');
          act.textContent = act.textContent === '收起' ? '展开' : '收起';
          return;
        }
      }
      // 点卡片正文区域：展开/收起
      if (!e.target.closest('button')) card.classList.toggle('expanded');
    });

    $('tabbar').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-view]');
      if (!b) return;
      switchView(b.getAttribute('data-view'));
    });

    $('langBtn').addEventListener('click', function () {
      var order = ['zh', 'en', 'ko'];
      state.lang = order[(order.indexOf(state.lang) + 1) % order.length];
      setLang(state.lang);
    });

    $('langSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-lang]');
      if (!b) return;
      setLang(b.getAttribute('data-lang'));
    });

    $('importBtn').addEventListener('click', function () { $('importFile').click(); });
    $('ocrCfgBtn').addEventListener('click', function () {
      showOcrCfg($('ocrCfg').hidden);
    });
    $('ocrSave').addEventListener('click', saveOcrCfg);
    $('ocrTest').addEventListener('click', testOcrCfg);
    $('importFile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) importFile(f);
    });
    $('userDocs').addEventListener('click', function (e) {
      var del = e.target.closest('[data-udel]');
      if (del) { removeUserDoc(parseInt(del.getAttribute('data-udel'), 10)); return; }
    });

    $('semSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-sem]');
      if (!b) return;
      setSemanticEnabled(b.getAttribute('data-sem') === '1');
    });
    $('figBack').addEventListener('click', closeFigViewer);
    $('figBody').addEventListener('click', closeFigViewer);

    $('fsSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-fs]');
      if (!b) return;
      setReaderScale(parseFloat(b.getAttribute('data-fs')));
    });

    $('updateBtn').addEventListener('click', checkUpdate);

    $('historyList').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-h]');
      if (!b) return;
      $('q').value = b.getAttribute('data-h');
      switchView('search');
      doSearch(b.getAttribute('data-h'));
    });

    $('docList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-docid]');
      if (!b) return;
      openToc(parseInt(b.getAttribute('data-docid'), 10));
    });
    $('tocBack').addEventListener('click', closeToc);
    $('tocList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-chunk]');
      if (!b) return;
      openReader(parseInt(b.getAttribute('data-chunk'), 10));
    });

    $('readerBody').addEventListener('click', function (e) {
      var src = e.target.closest('[data-act="source"]');
      if (src && state.reader) {
        var r0 = SpecEngine.getChunk(state.reader.chunkId);
        if (r0) openPdfViewer(r0.docId, r0.ps || 1);
        return;
      }
      var citeBtn = e.target.closest('[data-act="cite"], [data-act="cite-page"]');
      if (citeBtn && state.reader && window.SpecCite) {
        var rc = SpecEngine.getChunk(state.reader.chunkId);
        if (rc) {
          var withPage = citeBtn.getAttribute('data-act') === 'cite-page';
          var citem = SpecEngine.itemFor(rc, state.lang, []);
          var c = window.SpecCite.of(citem, { page: withPage, lang: state.lang });
          copyText(c);
          toast(ui('copied') + '：' + c);
        }
        return;
      }
      var figBtn = e.target.closest('[data-fig]');
      if (figBtn) {
        openFigViewer(figBtn.getAttribute('data-fig'), figBtn.getAttribute('data-figcap'));
        return;
      }
      var refBtn = e.target.closest('[data-ref]');
      if (refBtn) {
        var rid = parseInt(refBtn.getAttribute('data-ref'), 10);
        if (rid) openReader(rid);
        return;
      }
      var b = e.target.closest('[data-same]');
      if (!b || !state.reader) return;
      var id = parseInt(b.getAttribute('data-same'), 10);
      var idx = state.reader.list.indexOf(id);
      if (idx < 0) return;
      state.reader.index = idx;
      state.reader.chunkId = id;
      renderReader();
    });

    $('readerBack').addEventListener('click', closeReader);

    $('readerFav').addEventListener('click', function () {
      if (!state.reader) return;
      var row = SpecEngine.getChunk(state.reader.chunkId);
      if (row) toggleFav(row);
    });
    $('readerShare').addEventListener('click', function () {
      if (!state.reader) return;
      var row = SpecEngine.getChunk(state.reader.chunkId);
      if (!row) return;
      var item = SpecEngine.itemFor(row, state.lang, (state.lastResult && state.lastResult.keywords) || []);
      var msg = '';
      if (window.SpecCite) msg += window.SpecCite.of(item, { page: true, lang: state.lang }) + '\n';
      msg += '《' + item.title + '》\n' + item.loc + '\n\n' + item.full_text;
      if (item.translation) msg += '\n\n【' + SpecI18n.t(state.lang, 'translation') + '】\n' + item.translation;
      shareText(msg);
    });

    $('favList').addEventListener('click', function (e) {
      var item = e.target.closest('.fav-item');
      if (!item) return;
      var id = parseInt(item.getAttribute('data-fav'), 10);
      if (e.target.closest('.del')) {
        var i = favIndex(id);
        if (i >= 0) state.favs.splice(i, 1);
        sit('specai.favs', JSON.stringify(state.favs));
        renderFavs();
        updateFavButton();
        rerenderCards();
        return;
      }
      if (e.target.closest('.open')) openReader(id);
    });
    $('readerCopy').addEventListener('click', function () {
      if (!state.reader) return;
      var r = SpecEngine.getChunk(state.reader.chunkId);
      if (!r) return;
      var item = SpecEngine.itemFor(r, state.lang, []);
      var txt = '《' + item.title + '》\n' + item.loc + '\n\n' + item.full_text;
      if (item.translation) txt += '\n\n[' + ui('trans') + ']\n' + item.translation;
      copyText(txt);
      toast(ui('copied'));
    });
    $('prevBtn').addEventListener('click', function () { stepReader(-1); });
    $('nextBtn').addEventListener('click', function () { stepReader(1); });

    // ---- 原文页

    $('pdfBack').addEventListener('click', closePdfViewer);
    $('pdfPrev').addEventListener('click', function () { stepPdf(-1); });
    $('pdfNext').addEventListener('click', function () { stepPdf(1); });
    $('pdfZoom').addEventListener('click', function () {
      var body = $('pdfBody');
      body.classList.toggle('zoomed');
      $('pdfZoom').classList.toggle('on', body.classList.contains('zoomed'));
    });
    $('pdfBody').addEventListener('dblclick', function () {
      $('pdfBody').classList.toggle('zoomed');
    });

    // ---- 「我的」里的 PDF 关联
    $('pdfList').addEventListener('click', function (e) {
      var pick = e.target.closest('[data-pdf-pick]');
      var clear = e.target.closest('[data-pdf-clear]');
      if (pick) {
        var key = pick.getAttribute('data-pdf-pick');
        if (!pdfSupported()) { toast(ui('pdfOnlyApp')); return; }
        try { nativeApi().pickPdf(key); } catch (err) { toast(String(err)); }
        return;
      }
      var dlBtn = e.target.closest('[data-pdf-dl]');
      if (dlBtn) {
        var dlKey = dlBtn.getAttribute('data-pdf-dl');
        var doc = null;
        var all = SpecEngine.listDocs();
        for (var i2 = 0; i2 < all.length; i2++) if ((all[i2].key || String(all[i2].id)) === dlKey) { doc = all[i2]; break; }
        if (!doc || !(doc.pdfParts || []).length) { toast(ui('noPdf')); return; }
        if (!pdfSupported() || !nativeApi().downloadPdf) { toast(ui('pdfOnlyApp')); return; }
        try {
          // 站点托管的相对路径 → 绝对地址（APK 的虚拟源站不能读这些文件）
          var cands = pdfDownloadCandidates(doc);
          if (!cands.length) { toast(ui('noPdf')); return; }
          nativeApi().downloadPdf(dlKey, cands.join('\n\n'), '');
          dlBtn.textContent = ui('pdfDownloading').replace('{p}', '0');
          toast(ui('pdfNeedNet'));
        } catch (err) { toast(String(err)); }
        return;
      }
      if (clear) {
        var k2 = clear.getAttribute('data-pdf-clear');
        var legacyId = clear.getAttribute('data-pdf-id');
        try {
          nativeApi().unlinkPdf(k2);
          if (legacyId && legacyId !== k2) nativeApi().unlinkPdf(legacyId);   // 清理旧版按数字 id 存的关联
        } catch (err) { /* ignore */ }
        refreshPdfLinks();
        renderPdfPanel();
        rerenderCards();
        if (state.reader) updateFavButton();
        return;
      }
    });

    // 物理返回键：交给 JS 决定是「关闭原文页 / 关闭阅读器 / 切回检索」还是退出应用
    window.__back = function () {
      if ($('figViewer') && $('figViewer').classList.contains('show')) { closeFigViewer(); return true; }
      if (state.pdf) { closePdfViewer(); return true; }
      if (state.reader) { closeReader(); return true; }
      if (state.view !== 'search') { switchView('search'); return true; }
      return false;
    };

    window.addEventListener('resize', syncTopHeight);
    window.addEventListener('orientationchange', function () {
      setTimeout(syncTopHeight, 120);
    });
  }

  function setLang(lang) {
    state.lang = lang;
    sit('specai.lang', lang);
    $('langBtn').textContent = lang === 'zh' ? '中' : (lang === 'en' ? 'EN' : '한');
    $('q').placeholder = ui('searchPh');
    $('goBtn').textContent = ui('search');
    $('prevBtn').textContent = ui('prev');
    $('nextBtn').textContent = ui('next');
    renderQuick();
    renderFilters();
    renderDocs();
    renderHistory();
    renderFavs();
    applyLangToStatic();
    renderShell();
    renderPdfPanel();
    renderIosPanel();
    if (state.pdf) renderPdf();
    renderMe();
    if (state.lastQuery) doSearch(state.lastQuery);
    if (state.reader) renderReader();
    if (state.tocDocId) openToc(state.tocDocId, true);
  }

  /** 条款正文字号（只影响阅读器，现场戴手套/光线差时用） */
  function setReaderScale(v) {
    var scale = Math.max(0.8, Math.min(1.6, v || 1));
    state.readerScale = scale;
    sit('specai.readerScale', String(scale));
    document.documentElement.style.setProperty('--reader-scale', String(scale));
    var btns = document.querySelectorAll('#fsSeg button');
    for (var i = 0; i < btns.length; i++) {
      var on = Math.abs(parseFloat(btns[i].getAttribute('data-fs')) - scale) < 0.01;
      btns[i].classList.toggle('on', on);
    }
  }

  function switchView(view) {
    state.view = view;
    ['search', 'docs', 'me'].forEach(function (v) {
      $('view-' + v).classList.toggle('active', v === view);
    });
    var btns = document.querySelectorAll('#tabbar button');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].getAttribute('data-view') === view);
    }
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------ 检索 */

  function findItem(chunkId) {
    if (!state.lastResult) return null;
    for (var i = 0; i < state.lastResult.items.length; i++) {
      if (state.lastResult.items[i].chunk_id === chunkId) return state.lastResult.items[i];
    }
    var r = SpecEngine.getChunk(chunkId);
    return r ? SpecEngine.itemFor(r, state.lang, []) : null;
  }

  async function doSearch(question) {
    var q = String(question || '').trim();
    if (!q) { $('q').focus(); return; }
    if (!SpecEngine.isIndexReady()) {
      // 索引还在后台加载：记住这次查询，就绪后自动执行
      state.pendingQuery = q;
      updateIndexBadge();
      toast(ui('indexLoading'));
      return;
    }
    state.lastQuery = q;
    $('q').value = q;

    var t0 = performance.now();
    // 语义召回：就绪且开启时先算（约 60~120 ms），再与 BM25 做 RRF 融合
    var sem = null;
    if (state.semanticOn && window.SpecSem && SpecSem.status() === 'ready') {
      try { sem = await SpecSem.search(q, 60); } catch (e) { sem = null; }
    }
    var res = SpecEngine.search(q, { topk: 8, semantic: sem });
    var items = res.items;

    if (state.docFilter) {
      items = items.filter(function (it) { return it.doc_id === state.docFilter; });
      if (!items.length) {
        // 限定规范内没有结果时，退回全文检索并只保留该规范
        var all = SpecEngine.search(q, { topk: 30, semantic: sem }).items;
        items = all.filter(function (it) { return it.doc_id === state.docFilter; }).slice(0, 8);
      }
    }
    res.items = items;
    state.lastResult = res;

    var head = $('resultHead');
    var meta = $('resultMeta');
    var langTag = $('resultLang');
    if (!items.length) {
      $('results').innerHTML = '';
      head.hidden = true;
      $('empty').hidden = false;
      $('emptyText').textContent = ui('noResult');
      pushHistory(q);
      return;
    }
    $('empty').hidden = true;
    head.hidden = false;
    var ms = Math.round(performance.now() - t0);
    meta.textContent = items.length + ui('items') + (res.keywords && res.keywords.length
      ? ' · ' + ui('keywords') + res.keywords.slice(0, 5).join(' / ') : '');
    langTag.textContent = SpecI18n.langName(res.lang, state.lang) + ' · ' + ms + ' ms';

    $('results').innerHTML = items.map(renderCard).join('');
    pushHistory(q);
    scrollToResults();
  }

  function renderCard(it) {
    var idx = it.n || 0;
    var kws = (it.terms || []).slice(0, 4);
    var loc = it.loc || '';
    var trans = it.translation || '';
    var chips = [];
    if (it.from_user) chips.push('<span class="chip user">' + esc(ui('chipMine')) + '</span>');
    if (it.doc_status && it.doc_status.status !== 'current') {
      chips.push('<span class="chip warn">' + esc(it.doc_status.label) + '</span>');
    }
    var tblCount = (it.tables || []).filter(function (tb) {
      return (tb.r || []).some(function (row) {
        return (row || []).some(function (c) { return c && String(c).trim(); });
      });
    }).length;
    if (tblCount) {
      chips.push('<span class="chip">' + esc(ui('chipTable')) + ' ' + tblCount + '</span>');
    }
    if (it.siblings && it.siblings.length) {
      chips.push('<span class="chip">' + esc(ui('chipSibling')) + ' ' + it.siblings.length + '</span>');
    }
    var refHit = (it.refs || []).filter(function (r) { return r.found; }).length;
    if (refHit) chips.push('<span class="chip">' + esc(ui('chipRef')) + ' ' + refHit + '</span>');
    var extrasChips = chips.length ? '<div class="chips">' + chips.join('') + '</div>' : '';

    var kwChips = (state.lastResult && state.lastResult.keywords || [])
      .slice(0, 6)
      .map(function (k) { return '<span>' + esc(k) + '</span>'; }).join('');

    var termsHtml = '';
    if (kws.length) {
      termsHtml = '<div class="sec-label">' + esc(SpecI18n.t(state.lang, 'terms')) + '</div><div class="terms">' +
        kws.map(function (t) {
          return '<div class="term-row"><b>' + esc(t[0]) + '</b> ' + esc(t[1]) +
            (t[2] ? ' · ' + esc(t[2]) : '') + '</div>';
        }).join('') + '</div>';
    }

    return '' +
      '<article class="card' + (isFav(it.chunk_id) ? ' fav' : '') + '" data-chunk="' + it.chunk_id + '">' +
      '<div class="card-top">' +
      '<span class="badge">' + idx + '</span>' +
      '<div class="card-title">《' + esc(it.title) + '》</div>' +
      (it.page ? '<span class="card-page">' + esc(it.page) + '</span>' : '') +
      '</div>' +
      '<div class="loc">' + esc(loc) + '</div>' +
      extrasChips +
      (kwChips ? '<div class="kws">' + kwChips + '</div>' : '') +
      '<div class="sec-label">' + esc(SpecI18n.t(state.lang, 'original')) + '</div>' +
      '<div class="orig">' + highlight(it.excerpt || it.full_text || '', state.lastResult && state.lastResult.keywords) + '</div>' +
      (trans ? '<div class="sec-label">' + esc(SpecI18n.t(state.lang, 'translation')) + '</div>' +
        '<div class="tr">' + highlight(trans, state.lastResult && state.lastResult.keywords) + '</div>' : '') +
      termsHtml +
      '<div class="card-actions">' +
      '<button class="primary" data-act="open">' + esc(ui('open')) + '</button>' +
      (pdfOf(it.doc_id) ? '<button data-act="page">' + esc(ui('page')) + '</button>' : '') +
      '<button data-act="share">' + esc(ui('share')) + '</button>' +
      '<button data-act="copy">' + esc(ui('cite')) + '</button>' +
      '</div>' +
      '</article>';
  }

  /** 让第一条结果露在「搜索框」下方；结果头已可见时不动，避免无谓跳动 */
  function scrollToResults() {
    requestAnimationFrame(function () {
      var head = $('resultHead');
      if (!head) return;
      var box = document.querySelector('.searchbox');
      var offset = (box ? box.getBoundingClientRect().bottom : 110) + 6;
      var top = head.getBoundingClientRect().top;
      if (top >= offset - 4 && top <= offset + 240) return;   // 已经在视线内
      var y = top + window.scrollY - offset;
      window.scrollTo(0, Math.max(0, y));
    });
  }

  function pushHistory(q) {
    state.history = [q].concat(state.history.filter(function (x) { return x !== q; })).slice(0, 12);
    sit('specai.history', JSON.stringify(state.history));
    renderHistory();
  }

  function renderHistory() {
    var el = $('historyList');
    if (!el) return;
    if (!state.history.length) {
      el.innerHTML = '<p class="muted small">' + esc(ui('noHistory')) + '</p>';
      return;
    }
    el.innerHTML = state.history.map(function (h) {
      return '<button data-h="' + esc(h) + '">' + esc(h) + '</button>';
    }).join('');
  }

  /* ------------------------------------------------------------ 规范库 */

  function renderDocs() {
    var docs = SpecEngine.listDocs();
    $('docList').innerHTML = docs.map(function (d) {
      var st = SpecEngine.docStatus(d.id, state.lang);
      var badge = st.status !== 'current'
        ? '<span class="doc-badge ' + esc(st.status) + '">' + esc(st.label) + '</span>'
        : '';
      var sub = (state.lang === 'zh' ? (d.subtitle_zh || d.subtitle) : d.subtitle) || '';
      var extra = st.superseded_by ? ' · ' + esc(st.superseded_by) : '';
      return '<button class="doc-card" data-docid="' + d.id + '">' +
        '<b>' + esc(d.title) + badge + '</b>' +
        '<span class="meta">' + (d.page_count || 0) + ' ' + esc(ui('pages')) + ' · ' +
        (d.chunk_count || 0) + ' ' + esc(ui('clauses')) + extra + '</span>' +
        (sub ? '<span class="meta doc-sub">' + esc(sub) + '</span>' : '') +
        '<span class="go">' + (state.lang === 'zh' ? '查看条文目录 ›' : 'Browse clauses ›') + '</span>' +
        '</button>';
    }).join('');
  }

  function openToc(docId, keep) {
    state.tocDocId = docId;
    var doc = SpecEngine.getDoc(docId);
    if (!doc) return;
    var entries = SpecEngine.toc(docId);
    $('tocTitle').textContent = doc.title;

    var html = '';
    var currentChapter = null;
    var lastChapter = '\u0000';
    entries.forEach(function (e) {
      var ch = (e.chapter || '').trim();
      if (ch && ch !== lastChapter) {
        html += '<div class="toc-chapter">' + esc(SpecI18n.chapterLabel(state.lang, ch)) + '</div>';
        lastChapter = ch;
      }
      var label = e.section_no || (state.lang === 'zh' ? '正文' : 'Text');
      html += '<button class="toc-item" data-chunk="' + e.chunk_id + '">' +
        '<span class="toc-sec">' + esc(label) + '</span>' +
        '<span class="toc-text">' + esc(e.heading || '') + '</span>' +
        (e.ps ? '<span class="toc-page">' + (e.ps === e.pe || !e.pe ? e.ps : e.ps + '-' + e.pe) + '</span>' : '') +
        '</button>';
    });
    $('tocList').innerHTML = html || '<div class="toc-item">—</div>';
    $('tocWrap').hidden = false;
    $('docList').hidden = true;
    if (!keep) window.scrollTo(0, 0);
  }

  function closeToc() {
    state.tocDocId = 0;
    $('tocWrap').hidden = true;
    $('docList').hidden = false;
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------ 添加规范（本机入库） */

  function renderImportPanel() {
    var hint = $('importHint');
    if (!hint) return;
    hint.textContent = ui('importHint');
    var btn = $('importBtn');
    if (btn) btn.textContent = ui('importBtn');

    var box = $('userDocs');
    if (!box) return;
    var mine = state.imported || [];
    if (!mine.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="sec-label">' + esc(ui('importUserDocs')) + '</div>' +
      mine.map(function (d) {
        return '<div class="user-doc" data-udoc="' + d.id + '">' +
          '<b>' + esc(d.title) + '</b>' +
          '<span class="muted small">' + (d.page_count || 0) + ' ' + esc(ui('pages')) + ' · ' +
          (d.chunk_count || 0) + ' ' + esc(ui('clauses')) + '</span>' +
          '<button class="del" data-udel="' + d.id + '">' + esc(ui('importRemove')) + '</button>' +
          '</div>';
      }).join('');
  }

  function setImportProgress(pct, msg) {
    var wrap = $('importProgress');
    if (!wrap) return;
    if (pct === null) { wrap.hidden = true; return; }
    wrap.hidden = false;
    $('importBar').style.width = Math.max(2, Math.min(100, pct)) + '%';
    $('importMsg').textContent = msg || ui('importParsing');
  }

  async function importFile(file) {
    if (!file) return;
    if (state.importing) { toast('正在处理上一个文件，请稍候'); return; }
    state.importing = true;
    try { await doImport(file); } finally { state.importing = false; }
  }

  async function doImport(file) {
    if (!window.SpecIngest || !window.SpecUserStore) { toast(ui('importFail') + ' not supported'); return; }
    setImportProgress(1, ui('importParsing') + ' ' + file.name);
    try {
      var isTxt = /\.(txt|ocr\.txt)$/i.test(file.name);
      var rec;
      if (isTxt) {
        var text = await file.text();
        rec = await SpecIngest.ingestText(text, file.name, function (pct, msg) {
          setImportProgress(pct, msg);
        });
      } else {
        var buf = await file.arrayBuffer();
        try {
          rec = await SpecIngest.ingestPdf(buf, file.name, function (pct, msg) {
            setImportProgress(pct, msg);
          });
        } catch (err) {
          if (String((err && err.message) || '') !== 'SCANNED') throw err;
          // 扫描件：走联网 OCR
          if (!window.SpecOCR) throw err;
          if (!SpecOCR.configured()) { showOcrCfg(true); throw new Error('NEED_OCR_CONFIG'); }
          // 注意：pdf.js 会把传入的 ArrayBuffer 转移走（原缓冲区失效），
          // 所以 OCR 这一路必须重新从文件读一份字节。
          var ocrBuf = await file.arrayBuffer();
          var pageCount = await SpecIngest.pdfPageCount(ocrBuf).catch(function () { return '?'; });
          ocrBuf = await file.arrayBuffer();
          var okGo = window.confirm(
            '这是扫描版 PDF（没有文字层），需要用联网 OCR 识别。\n\n' +
            '页数：' + pageCount + '\n' +
            '将把每页图片发送到你配置的接口，识别结果只保存在本机。\n\n继续吗？');
          if (!okGo) { setImportProgress(null); return; }
          var tokenKey = 'ocr:' + file.name + ':' + file.size;
          var ocrRes = await SpecOCR.ocrPdf(ocrBuf, tokenKey, function (pct, msg) {
            setImportProgress(pct, msg);
          });
          if (!ocrRes.text || ocrRes.text.replace(/\f/g, '').trim().length < 30) {
            throw new Error('OCR 没有返回可用文字');
          }
          rec = await SpecIngest.ingestText(ocrRes.text, file.name, function (pct, msg) {
            setImportProgress(pct, msg);
          });
          rec.ocr = true;
        }
      }
      // 存到 IndexedDB
      var idx = (state._userSeq || 0) + 1;
      var key = 'user-' + Date.now().toString(36);
      rec.key = key;
      rec.docIndex = idx;
      rec.addedAt = new Date().toISOString();
      rec.sizeBytes = file.size;
      await SpecUserStore.put(rec);

      var docId = SpecEngine.mergeUserDoc(rec);
      state._userSeq = idx;
      state.imported = (state.imported || []).concat([SpecEngine.getDoc(docId)]);
      setImportProgress(100, ui('importDone'));
      setTimeout(function () { setImportProgress(null); }, 900);
      toast(ui('importDone') + '：' + rec.title);
      renderDocs();
      renderFilters();
      renderImportPanel();
      renderMe();
      renderSemPanel();
    } catch (e) {
      setImportProgress(null);
      var msg = String((e && e.message) || e);
      window.__importErr = msg + ' | ' + String((e && e.stack) || '').slice(0, 300);
      console.error('[ingest]', window.__importErr);
      if (msg === 'NEED_OCR_CONFIG') toast('这是扫描件，请先在上方「OCR 设置」里填接口');
      else if (msg === 'SCANNED') toast(ui('importScanned'));
      else if (msg === 'EMPTY') toast(ui('importFail') + ' 未提取到文本');
      else toast(ui('importFail') + msg.slice(0, 80));
    }
  }

  async function removeUserDoc(docId) {
    if (!window.confirm(ui('importConfirmRemove'))) return;
    var doc = SpecEngine.getDoc(docId);
    try {
      if (doc && doc.key) await SpecUserStore.remove(doc.key);
    } catch (e) { }
    SpecEngine.removeUserDoc(docId);
    state.imported = (state.imported || []).filter(function (d) { return d.id !== docId; });
    renderDocs();
    renderFilters();
    renderImportPanel();
    renderMe();
  }

  /* ------------------------------------------------------------ OCR 设置 */

  function showOcrCfg(show) {
    var box = $('ocrCfg');
    if (!box) return;
    box.hidden = !show;
    if (!show) return;
    var c = window.SpecOCR ? SpecOCR.getConfig() : { baseUrl: '', apiKey: '', model: '' };
    $('ocrBase').value = c.baseUrl || '';
    $('ocrKey').value = c.apiKey || '';
    $('ocrModel').value = c.model || '';
  }

  function saveOcrCfg() {
    if (!window.SpecOCR) return;
    SpecOCR.setConfig({
      baseUrl: $('ocrBase').value,
      apiKey: $('ocrKey').value,
      model: $('ocrModel').value
    });
    $('ocrMsg').textContent = SpecOCR.configured() ? '已保存' : '还缺字段';
    renderImportPanel();
  }

  async function testOcrCfg() {
    if (!window.SpecOCR) return;
    saveOcrCfg();
    $('ocrMsg').textContent = '测试中…';
    try {
      await SpecOCR.testConnection();
      $('ocrMsg').textContent = '连接正常 ✓';
    } catch (e) {
      var m = String((e && e.message) || e);
      $('ocrMsg').textContent = m === 'NO_CONFIG' ? '请先填写三项' : ('失败：' + m.slice(0, 60));
    }
  }

  /* ------------------------------------------------------------ 收藏 */

  function favIndex(chunkId) {
    for (var i = 0; i < state.favs.length; i++) {
      if (state.favs[i].id === chunkId) return i;
    }
    return -1;
  }

  function isFav(chunkId) { return favIndex(chunkId) >= 0; }

  function toggleFav(row) {
    var i = favIndex(row.id);
    if (i >= 0) {
      state.favs.splice(i, 1);
      toast(ui('favOff'));
    } else {
      var item = SpecEngine.itemFor(row, state.lang, []);
      state.favs.unshift({
        id: row.id,
        docId: row.docId,
        sec: row.sec || '',
        title: item.title,
        loc: item.loc,
        snippet: String(item.full_text || '').replace(/\s+/g, ' ').slice(0, 90),
        at: Date.now()
      });
      if (state.favs.length > 100) state.favs.length = 100;
      toast(ui('favOn'));
    }
    sit('specai.favs', JSON.stringify(state.favs));
    renderFavs();
    updateFavButton();
    rerenderCards();
  }

  function renderFavs() {
    var el = $('favList');
    if (!el) return;
    if (!state.favs.length) {
      el.innerHTML = '<p class="muted small">' + esc(ui('noFav')) + '</p>';
      return;
    }
    el.innerHTML = state.favs.slice(0, 30).map(function (f) {
      return '<div class="fav-item" data-fav="' + f.id + '">' +
        '<button class="open">' +
        '<span class="fav-loc">' + esc(f.loc || f.title) + '</span>' +
        '<span class="fav-txt">' + esc(f.snippet || '') + '</span>' +
        '</button>' +
        '<button class="del" aria-label="remove">✕</button>' +
        '</div>';
    }).join('');
  }

  function updateFavButton() {
    var btn = $('readerFav');
    if (!btn) return;
    var on = state.reader ? isFav(state.reader.chunkId) : false;
    btn.textContent = on ? '★' : '☆';
    btn.classList.toggle('on', on);
  }

  /* ------------------------------------------------------------ 阅读器 */

  function openReader(chunkId) {
    var row = SpecEngine.getChunk(chunkId);
    if (!row) return;
    var list = SpecEngine.docChunks(row.docId).map(function (r) { return r.id; });
    state.reader = {
      chunkId: chunkId,
      docId: row.docId,
      list: list,
      index: list.indexOf(chunkId)
    };
    renderReader();
    var el = $('reader');
    el.hidden = false;
    requestAnimationFrame(function () { el.classList.add('show'); });
  }

  function renderReader() {
    if (!state.reader) return;
    var row = SpecEngine.getChunk(state.reader.chunkId);
    if (!row) return;
    var item = SpecEngine.itemFor(row, state.lang, []);
    var kws = state.lastResult && state.lastResult.keywords || [];

    $('readerDoc').textContent = item.title;
    $('readerLoc').textContent = item.loc;
    $('readerPos').textContent = (state.reader.index + 1) + ' / ' + state.reader.list.length;

    var html = '';
    if (item.section_no) html += '<div class="reader-sec">' + esc(item.section_no) + '</div>';
    if (item.heading) html += '<div class="muted small" style="margin-bottom:6px">' + esc(item.heading) + '</div>';
    html += '<div class="reader-text">' + highlight(item.full_text, kws) + '</div>';
    if (item.translation) {
      html += '<div class="sec-label">' + esc(SpecI18n.t(state.lang, 'translation')) + '</div>' +
        '<div class="reader-text reader-tr">' + highlight(item.translation, kws) + '</div>';
    }
    if (item.terms && item.terms.length) {
      html += '<div class="sec-label">' + esc(SpecI18n.t(state.lang, 'terms')) + '</div><div class="terms">' +
        item.terms.map(function (t) {
          return '<div class="term-row"><b>' + esc(t[0]) + '</b> ' + esc(t[1]) +
            (t[2] ? ' · ' + esc(t[2]) : '') + '</div>';
        }).join('') + '</div>';
    }

    // 结构化表格（桌面版 2.5 提取的表格，手机直接渲染）
    // 有些表只有编号没有内容（提取失败），这类不展示，避免"未识别出表格内容"
    var usableTables = (item.tables || []).filter(function (tb) {
      return (tb.r || []).some(function (row) {
        return (row || []).some(function (c) { return c && String(c).trim(); });
      });
    });
    if (usableTables.length) {
      html += '<div class="sec-label">' + esc(ui('tablesLabel')) + '</div>';
      usableTables.forEach(function (tb) {
        var cap = tb.cap || '';
        if (tb.no && cap.indexOf(tb.no) !== 0) cap = tb.no + ' — ' + cap;
        if (!cap) cap = tb.no || '';
        html += '<div class="table-card">' +
          '<div class="table-cap">' + esc(cap) +
          (tb.page ? ' · ' + esc(ui('pageShort').replace('{p}', tb.page)) : '') + '</div>' +
          renderTable(tb) + '</div>';
      });
    }

    // 交叉引用：这条引用到的条款能不能点过去
    if (item.refs && item.refs.length) {
      var usable = item.refs.filter(function (r) { return r.found; });
      var external = item.refs.length - usable.length;
      html += '<div class="sec-label">' + esc(ui('refsLabel')) +
        (external ? ' <span class="muted">(' + external + ' ' + esc(ui('refsExternal')) + ')</span>' : '') +
        '</div><div class="ref-list">' +
        item.refs.map(function (r) {
          if (r.found) {
            return '<button data-ref="' + r.chunk_id + '"><b>' + esc(r.sec) + '</b>' +
              esc(shortTitle(r.title)) + ' · ' + esc(ui('pageShort').replace('{p}', r.page)) +
              (r.reason === 'parent' ? ' <span class="muted">' + esc(ui('refParent')) + '</span>' : '') +
              '</button>';
          }
          return '<div class="ref-miss">' + esc(r.raw || r.sec) +
            ' <span class="muted">· ' + esc(r.reason === 'external' ? ui('refsExternal') : ui('refsMissing')) + '</span></div>';
        }).join('') + '</div>';
    }

    // 其他规范里的对应条款
    if (item.siblings && item.siblings.length) {
      html += '<div class="sec-label">' + esc(ui('siblingsLabel')) + '</div><div class="ref-list">' +
        item.siblings.map(function (s) {
          return '<button data-ref="' + s.chunk_id + '"><b>' + esc(s.section_no) + '</b>' +
            esc(shortTitle(s.title)) + ' · ' + esc(ui('pageShort').replace('{p}', s.page)) + '</button>';
        }).join('') + '</div>';
    }

    // 插图（桌面版从 PDF 裁出来的图，手机端看得到原件里的图）
    if (item.figures && item.figures.length) {
      html += '<div class="sec-label">' + esc(ui('figLabel')) + '</div><div class="fig-grid">' +
        item.figures.map(function (fg) {
          return '<button class="fig-item" data-fig="' + esc(fg.img) + '" data-figcap="' +
            esc((fg.no || '') + (fg.cap ? ' ' + fg.cap : '')) + '">' +
            '<img src="figures/' + esc(fg.img) + '" alt="" loading="lazy">' +
            '<span>' + esc(fg.no || '') + '</span></button>';
        }).join('') + '</div>';
    }

    // 同一条款被切到多个片段时，列出来便于对照阅读
    var same = sameSectionChunks(row, 4);
    if (same.length) {
      html += '<div class="sec-label">' + esc(ui('sameSection')) + '</div><div class="same-sec">' +
        same.map(function (r) {
          var t = SpecText.cleanPageText(r.text || '').replace(/\s+/g, ' ').slice(0, 64);
          return '<button data-same="' + r.id + '"><b>' + esc(r.sec || '') + '</b>' + esc(t) + '…</button>';
        }).join('') + '</div>';
    }
    if (pdfOf(row.docId)) {
      html += '<div class="source-row"><button data-act="source">' +
        esc(ui('viewSourcePage').replace('{p}', String(row.ps || 1))) + '</button></div>';
    }

    // 标准引用：给报告/邮件用的规范化写法
    if (window.SpecCite) {
      html += '<div class="sec-label">' + esc(ui('citeLabel')) + '</div>' +
        '<div class="cite-box" id="citeBox">' +
        esc(window.SpecCite.of(item, { page: false, lang: state.lang })) + '</div>' +
        '<div class="cite-actions">' +
        '<button data-act="cite">' + esc(ui('citeCopy')) + '</button>' +
        '<button data-act="cite-page">' + esc(ui('citeCopyPage')) + '</button>' +
        '</div>';
    }
    $('readerBody').innerHTML = html;
    $('readerBody').scrollTop = 0;

    $('prevBtn').disabled = state.reader.index <= 0;
    $('nextBtn').disabled = state.reader.index >= state.reader.list.length - 1;
    updateFavButton();
  }

  /** 把 {h:表头, r:行} 渲染成可横滑的表格（顺手丢掉整列都为空的列） */
  function renderTable(tb) {
    var head = (tb.h || []).slice();
    var rows = (tb.r || []).slice(0, 40);
    var width = head.length;
    for (var i = 0; i < rows.length; i++) width = Math.max(width, (rows[i] || []).length);

    var keep = [];
    for (var c = 0; c < width; c++) {
      var empty = true;
      for (var r = 0; r < rows.length && empty; r++) {
        var cell = (rows[r] || [])[c];
        if (cell && String(cell).trim()) empty = false;
      }
      if (!empty || (head[c] && String(head[c]).trim())) keep.push(c);
    }
    if (!keep.length) return '<div class="muted small">（未识别出表格内容）</div>';

    var headHtml = keep.map(function (c) {
      return '<th>' + esc(head[c] || '') + '</th>';
    }).join('');
    var bodyHtml = rows.map(function (row) {
      return '<tr>' + keep.map(function (c) {
        return '<td>' + esc((row || [])[c] || '') + '</td>';
      }).join('') + '</tr>';
    }).join('');
    if (!headHtml && !bodyHtml) return '<div class="muted small">（未识别出表格内容）</div>';
    return '<div class="table-wrap"><table class="spec-table">' +
      (headHtml ? '<thead><tr>' + headHtml + '</tr></thead>' : '') +
      '<tbody>' + bodyHtml + '</tbody></table></div>';
  }

  /** 同一本规范里、section_no 相同但不同片段的条款（长条款常被切成多块） */
  function sameSectionChunks(row, limit) {
    limit = limit || 4;
    if (!row.sec) return [];
    var out = [];
    var rows = SpecEngine.docChunks(row.docId);
    for (var i = 0; i < rows.length && out.length < limit; i++) {
      var r = rows[i];
      if (r.id === row.id) continue;
      if (r.sec !== row.sec) continue;
      out.push(r);
    }
    return out;
  }

  function stepReader(delta) {    if (!state.reader) return;
    var i = state.reader.index + delta;
    if (i < 0 || i >= state.reader.list.length) return;
    state.reader.index = i;
    state.reader.chunkId = state.reader.list[i];
    renderReader();
  }

  function closeReader() {
    var el = $('reader');
    el.classList.remove('show');
    setTimeout(function () { el.hidden = true; }, 220);
    state.reader = null;
  }

  /* ------------------------------------------------------------ 原文页 */

  function pdfUrlFor(docId, page) {
    var dpr = window.devicePixelRatio || 1;
    var w = Math.round(Math.min(2200, Math.max(640, window.innerWidth * dpr)));
    return nativeApi().pdfPageUrl(pdfLinkKey(docId), page, w);
  }

  function openPdfViewer(docId, page) {
    if (!pdfSupported()) { toast(ui('pdfOnlyApp')); return; }
    var link = pdfOf(docId);
    if (!link) { toast(ui('noPdf')); return; }

    var last = parseInt(sit('specai.pdfpage.' + docId) || '0', 10);
    var target = page || last || 1;
    state.pdf = {
      docId: String(docId),
      pages: link.pages,
      page: Math.max(1, Math.min(link.pages, target)),
      error: false
    };
    renderPdf();
    var el = $('pdfViewer');
    el.hidden = false;
    requestAnimationFrame(function () { el.classList.add('show'); });
  }

  function renderPdf() {
    var p = state.pdf;
    if (!p) return;
    var doc = SpecEngine.getDoc(parseInt(p.docId, 10));
    $('pdfDoc').textContent = doc ? doc.title : '';
    $('pdfPos').textContent = p.page + ' / ' + p.pages;
    $('pdfPageNum').textContent = p.page + ' / ' + p.pages;
    $('pdfPrev').textContent = ui('pdfPrev');
    $('pdfNext').textContent = ui('pdfNext');
    $('pdfPrev').disabled = p.page <= 1;
    $('pdfNext').disabled = p.page >= p.pages;

    var img = $('pdfImg');
    img.onerror = function () {
      $('pdfBody').innerHTML = '<div class="pdf-hint">' + esc(ui('noPdf')) + '</div>';
    };
    img.onload = function () {
      $('pdfBody').scrollTop = 0;
    };
    $('pdfBody').innerHTML = '';
    $('pdfBody').appendChild(img);
    img.src = pdfUrlFor(p.docId, p.page);
    sit('specai.pdfpage.' + p.docId, String(p.page));
  }

  function stepPdf(delta) {
    var p = state.pdf;
    if (!p) return;
    var next = p.page + delta;
    if (next < 1 || next > p.pages) return;
    p.page = next;
    renderPdf();
  }

  function closePdfViewer() {
    var el = $('pdfViewer');
    el.classList.remove('show');
    $('pdfBody').classList.remove('zoomed');
    setTimeout(function () { el.hidden = true; }, 220);
    state.pdf = null;
  }

  /* ------------------------------------------------------------ PDF 关联面板 */

  function renderPdfPanel() {
    if (!pdfSupported()) {
      $('pdfPanel').hidden = true;
      return;
    }
    $('pdfPanel').hidden = false;
    $('pdfHint').textContent = ui('pdfHint');

    var html = SpecEngine.listDocs().map(function (d) {
      var link = pdfOf(d.id);
      var key = d.key || String(d.id);      // 稳定 key：重导数据后 id 变了也不会丢关联
      var stClass = 'st';
      var stText;
      if (link) {
        stText = link.pages + ' ' + ui('pages') + ' · ' + (link.name || '');
        if (d.page_count && link.pages !== d.page_count) {
          stClass += ' warn';
          stText = '⚠ ' + stText + ' (' + ui('pdfMismatch') + ')';
        }
      } else {
        stText = d.page_count + ' ' + ui('pages');
      }
      return '<div class="pdf-row">' +
        '<div class="pdf-main">' +
        '<b>' + esc(shortTitle(d.title)) + '</b>' +
        '<span class="' + stClass + '">' + esc(stText) + '</span>' +
        '</div>' +
        '<div class="pdf-act">' +
        (link
          ? '<button data-pdf-pick="' + esc(key) + '" class="on">' + esc(ui('pdfChange')) + '</button>' +
            '<button data-pdf-clear="' + esc(key) + '" data-pdf-id="' + d.id + '">' + esc(ui('pdfClear')) + '</button>'
          : (((d.pdfParts || []).length ? '<button data-pdf-dl="' + esc(key) + '" data-size="' + esc(d.pdfName || '') + '">' +
                esc(ui('pdfDownload')) + '</button>' : '') +
             '<button data-pdf-pick="' + esc(key) + '">' + esc(ui('pdfPickFile')) + '</button>')) +
        '</div>' +
        '</div>';
    }).join('');

    $('pdfList').innerHTML = html;
  }

  function rerenderCards() {
    if (!state.lastResult || !state.lastResult.items) return;
    $('results').innerHTML = state.lastResult.items.map(renderCard).join('');
  }

  function openFigViewer(img, cap) {
    $('figImg').src = 'figures/' + img;
    $('figCap').textContent = cap || '';
    $('figTitle').textContent = state.reader
      ? (SpecEngine.getDoc(SpecEngine.getChunk(state.reader.chunkId).docId) || {}).title || ''
      : '';
    var el = $('figViewer');
    el.hidden = false;
    requestAnimationFrame(function () { el.classList.add('show'); });
  }

  function closeFigViewer() {
    var el = $('figViewer');
    el.classList.remove('show');
    setTimeout(function () { el.hidden = true; }, 200);
  }

  /* ------------------------------------------------------------ 语义检索面板 */

  function renderSemPanel() {
    var hint = $('semHint');
    var stateEl = $('semState');
    if (!hint) return;
    hint.textContent = ui('semHint');
    var btns = document.querySelectorAll('#semSeg button');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('on', (btns[i].getAttribute('data-sem') === '1') === !!state.semanticOn);
    }
    if (!state.semanticOn) { stateEl.textContent = ui('semOff') + ' · ' + ui('semIdle'); return; }
    if (!window.SpecSem) { stateEl.textContent = ui('semFailed'); return; }
    var st = SpecSem.status();
    var label = st === 'ready' ? ui('semReady') : (st === 'loading' ? ui('semLoading')
      : (st === 'failed' ? ui('semFailed') + ' · ' + (SpecSem.error() || '') : ui('semIdle')));
    stateEl.textContent = ui('semOn') + ' · ' + label;
  }

  function setSemanticEnabled(on) {
    state.semanticOn = !!on;
    sit('specai.semantic', on ? '1' : '0');
    renderSemPanel();
    if (on) maybeLoadSemantic();
  }

  /** 启动时把 IndexedDB 里的用户规范合并进内存索引 */
  function loadUserDocs() {
    if (!window.SpecUserStore) return;
    SpecUserStore.all().then(function (list) {
      if (!list || !list.length) return;
      list.sort(function (a, b) { return (a.docIndex || 0) - (b.docIndex || 0); });
      var maxIdx = 0;
      list.forEach(function (rec) {
        var id = SpecEngine.mergeUserDoc(rec);
        if (id) {
          state.imported.push(SpecEngine.getDoc(id));
          if ((rec.docIndex || 0) > maxIdx) maxIdx = rec.docIndex;
        }
      });
      state._userSeq = maxIdx;
      renderDocs();
      renderFilters();
      renderImportPanel();
      renderMe();
    }).catch(function () { });
  }

  function maybeLoadSemantic() {
    if (!state.semanticOn || !window.SpecSem) return;
    if (SpecSem.status() === 'ready' || SpecSem.status() === 'loading') return;
    SpecSem.load().then(function (st) {
      renderSemPanel();
      if (st === 'ready') toast(ui('semReadyToast'));
    });
  }

  /* ------------------------------------------------------------ 我的 */

  /** 与站点根目录的 version.json 比较构建时间，判断有没有新版本 */
  function checkUpdate() {
    var msg = $('updateMsg');
    if (window.SpecNative) { msg.textContent = ui('updateOffline'); return; }
    msg.textContent = '…';
    fetch('../version.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('no version.json');
      return r.json();
    }).then(function (v) {
      var here = (state.manifest && state.manifest.built) || '';
      if (v.built && here && v.built !== here) {
        msg.textContent = '';
        var b = document.createElement('button');
        b.className = 'link-btn';
        b.textContent = ui('updateNew');
        b.addEventListener('click', function () {
          if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
            navigator.serviceWorker.getRegistration().then(function (r) {
              if (r) { try { r.update(); } catch (e) {} }
            });
          }
          setTimeout(function () { location.reload(); }, 400);
        });
        msg.appendChild(b);
      } else {
        msg.textContent = ui('updateLatest');
      }
    }).catch(function () {
      msg.textContent = ui('updateOffline');
    });
  }

  function renderMe() {
    var s = SpecEngine.stats();
    var key = state.lang === 'zh' ? '全离线可用' : 'Fully offline';
    $('stats').innerHTML = [
      ['docs', SpecEngine.listDocs().length, state.lang === 'zh' ? '本规范' : 'standards'],
      ['chunks', s.chunks, state.lang === 'zh' ? '条条款' : 'clauses'],
      ['tokens', s.tokens.toLocaleString(), state.lang === 'zh' ? '检索词条' : 'index terms'],
      ['tr', s.translatedZh + '/' + s.translatedKo, state.lang === 'zh' ? '中/韩译文' : 'zh/ko translations']
    ].map(function (row) {
      return '<div class="stat"><b>' + esc(row[1]) + '</b><span>' + esc(row[2]) + '</span></div>';
    }).join('') + '<div class="stat" style="grid-column:1/-1"><b>✓</b><span>' + esc(key) + '</span></div>';
  }

  /* ------------------------------------------------------------ 启动 */

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (window.SpecNative) return;                 // APK 版资源已内置，不需要缓存层
    var host = location.hostname;
    var local = (host === 'localhost' || host === '127.0.0.1' || host === '');
    var force = /[?&]sw=1(&|$)/.test(location.search || '');
    // 只在真正部署的场景注册：https，或非本机地址；本机开发默认不注册（避免改了代码看不到效果），
    // 需要验证离线能力时加 ?sw=1
    if (location.protocol !== 'https:' && local && !force) return;
    if (location.protocol !== 'https:' && location.protocol !== 'http:') return;
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  // 供原生返回键调用
  window.SpecApp = {
    onBack: function () { return window.__back ? window.__back() : false; }
  };

  // 供原生回传「PDF 关联结果」
  window.SpecPdf = {
    onProgress: function (docKey, pct) {
      var btn = document.querySelector('[data-pdf-dl="' + docKey + '"]');
      if (btn) btn.textContent = ui('pdfDownloading').replace('{p}', String(pct));
    },
    onLinked: function (docKey, ok, pages, name, message) {
      refreshPdfLinks();
      renderPdfPanel();
      rerenderCards();
      if (state.reader) {
        updateFavButton();
      }
      if (ok) toast(ui('pdfLinked') + ' · ' + pages + ' ' + ui('pages'));
      else if (message) toast(message);
      else toast(ui('pdfCancel'));
    }
  };
})();
