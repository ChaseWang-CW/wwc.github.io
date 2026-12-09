/* aliases.js — 现场常用缩写的归一化表
 *
 * 桌面版术语表里没有这些缩写（SF6 / GIS / RMU / VCB…），而现场提问几乎都用缩写。
 * 这张表把缩写映射到术语表里的「规范中文词」，再交给 glossary 展开成中/英/韩三语，
 * 从而让「SF6 泄漏率」也能命中 sulfur hexafluoride 的原文。
 *
 * 只在"质量增强"模式下生效（SpecEngine extras），保证与桌面版的逐字一致性测试不受影响。
 */
(function (root) {
  'use strict';

  // 缩写（小写） -> 术语表里的规范中文词
  var MAP = {
    // 气体与设备
    'sf6': '六氟化硫', 'sf₆': '六氟化硫', 'sf 6': '六氟化硫', 'sulfur hexafluoride': '六氟化硫',
    'gis': '充气柜', 'c-gis': '充气柜', 'cgis': '充气柜', 'c gis': '充气柜',
    'his': '充气柜', 'rmu': '环网柜', 'rmus': '环网柜', 'ring main unit': '环网柜',
    'ais': '开关柜', 'switchboard': '开关柜', 'mvs': '开关柜',
    'switchgear': '开关设备', 'switchgear and controlgear': '开关设备和控制设备',
    'metal-enclosed': '金属封闭开关设备', 'metal enclosed': '金属封闭开关设备',

    // 元件
    'vcb': '真空断路器', 'gcbs': '断路器', 'cb': '断路器', 'circuit breaker': '断路器',
    'ds': '隔离开关', 'disconnector': '隔离开关', 'es': '接地开关', 'earthing switch': '接地开关',
    'ct': '电流互感器', 'current transformer': '电流互感器',
    'vt': '电压互感器', 'pt': '电压互感器', 'voltage transformer': '电压互感器',
    'la': '避雷器', 'sa': '避雷器', 'surge arrester': '避雷器',
    'bushing': '套管', 'insulator': '绝缘子', 'contactor': '接触器', 'fuse': '熔断器',

    // 参数与试验
    'pd': '局部放电', 'partial discharge': '局部放电',
    'ip': '防护等级', 'ip code': '防护等级', 'ip rating': '防护等级',
    'icl': '额定绝缘水平', 'insulation level': '额定绝缘水平',
    'li': '雷电冲击', 'lightning impulse': '雷电冲击', 'si': '操作冲击',
    'pf': '工频', 'power frequency': '工频',
    'tr': '温升', 'temperature rise': '温升', 'temp rise': '温升',
    'ir': '额定电流', 'rated current': '额定电流', 'ur': '额定电压', 'rated voltage': '额定电压',
    'ik': '短时耐受电流', 'short-time withstand current': '短时耐受电流',
    'ipc': '峰值耐受电流', 'peak withstand current': '峰值耐受电流',
    'ibo': '短路开断电流', 'short-circuit breaking current': '短路开断电流',
    'type test': '型式试验', 'routine test': '出厂试验', 'sample test': '抽样试验',
    'mechanical endurance': '机械寿命', 'electrical endurance': '电气寿命',
    'leakage rate': '泄漏率', 'gas pressure': '气体压力',
    'interlock': '联锁', 'mechanical interlock': '机械联锁',
    'internal arc': '内部电弧', 'arc': '电弧', 'arc fault': '内部电弧',

    // 结构与材料（偶发）
    'al': '铝合金', 'aluminium': '铝合金', 'aluminum': '铝合金',
    'ss': '钢结构', 'epdm': '密封', 'oring': '密封', 'o-ring': '密封',
  };

  // 只保留 [a-z0-9] 与连字符/空格，便于在提问里按词匹配
  var keys = Object.keys(MAP).sort(function (a, b) { return b.length - a.length; });

  /**
   * 在一段任意语言的问题里找缩写，返回对应的规范中文词（长词优先、不重复）。
   * 匹配时按词边界处理，避免 "cb" 命中 "pcb"、"gis" 命中 "logistics"。
   */
  function detect(text) {
    if (!text) return [];
    var low = ' ' + String(text).toLowerCase() + ' ';
    var out = [];
    var consumed = [];

    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var start = 0;
      while (true) {
        var idx = low.indexOf(k, start);
        if (idx < 0) break;
        start = idx + 1;

        var before = low.charAt(idx - 1);
        var after = low.charAt(idx + k.length);
        var okBefore = !/[a-z0-9]/.test(before);
        var okAfter = !/[a-z0-9]/.test(after);
        if (!okBefore || !okAfter) continue;

        var clash = false;
        for (var p = idx; p < idx + k.length; p++) {
          if (consumed[p]) { clash = true; break; }
        }
        if (clash) continue;
        for (var q = idx; q < idx + k.length; q++) consumed[q] = true;

        var zh = MAP[k];
        if (out.indexOf(zh) < 0) out.push(zh);
      }
    }
    return out;
  }

  root.SpecAliases = { map: MAP, detect: detect };
})(typeof globalThis !== 'undefined' ? globalThis : this);
