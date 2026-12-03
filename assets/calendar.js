/* ============================================================
   小沉淀资料库 · 日历时间轴（原生 JS，零依赖）
   数据来源：data/calendar.js（CALENDAR_EVENTS / CALENDAR_PATHS / CALENDAR_META）
   不修改 data/data.js 与 data/professionals.js 的任何条目。

   一页三合（2026-12-02 老板定）：
     去掉「月 / 议程 / 倒计时」三个互斥 tab，改为同屏连续三块：
       1) 焦点条（倒计时常驻）：1 个主角大字 + 2 个次节点，点任一节点三处一起定位
       2) 月历定位器：格子内写「什么考试」；桌面整月，手机默认紧凑周条可展开
       3) 议程主体：本周/下周/本月/更远分组，每行带「还有 N 天」并分级着色
     共用同一份 85 条事件，focusOn() 统一联动：格子 / 周条 / 议程 / 焦点条选一次一起动。
     保留：类型筛选、关注、详情、键盘、移动端抽屉、ICS 导出、资料库双向打通。
     日历内零变现；变现只在页脚前的非阻断提示条，不作前置动作。
   ============================================================ */
(function () {
  'use strict';
  if (typeof CALENDAR_EVENTS === 'undefined') return;

  var EVENTS = CALENDAR_EVENTS.slice();
  var PATHS  = (typeof CALENDAR_PATHS !== 'undefined') ? CALENDAR_PATHS : {};
  var META   = (typeof CALENDAR_META !== 'undefined') ? CALENDAR_META : {};
  var MAX_MARKS = 2;
  var FOLLOW_KEY = 'xiaochendian:followedEvents';
  var TIP_KEY    = 'xiaochendian:tipClosed';

  var TYPE_LABEL = {
    exam: '考试', registration: '报名', result: '出分', internship: '求职',
    semester: '学期', competition: '竞赛', other: '其他'
  };
  var TYPE_MARK = {
    exam: 'dot', registration: 'ring', result: 'tri', internship: 'diamond',
    semester: 'band', competition: 'square', other: 'dash'
  };
  var FILTERS = [
    { k: 'all', label: '全部' }, { k: 'exam', label: '考试' },
    { k: 'registration', label: '报名' }, { k: 'result', label: '出分' },
    { k: 'internship', label: '求职' }, { k: 'semester', label: '学期' },
    { k: 'competition', label: '竞赛' }, { k: 'other', label: '其他' }
  ];
  var STATUS_RANK = { ongoing: 5, closing: 4, open: 3, upcoming: 2, ended: 1 };
  var CONF_LABEL  = { official: '官方日期', estimated: '参考往年', pending: '待官方公告' };
  var WEEK = ['一', '二', '三', '四', '五', '六', '日'];

  /* ---------- 日期工具（一律本地时间，避免 UTC 偏移） ---------- */
  function parseISO(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(y, m, d) { return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
  function today0() { var t = new Date(); t.setHours(0, 0, 0, 0); return t; }
  function diffDays(a, b) { return Math.ceil((a - b) / 86400000); }
  function dateKey(dt) { return iso(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()); }
  var TODAY = today0();
  var TODAY_KEY = dateKey(TODAY);

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function byId(id) {
    for (var i = 0; i < EVENTS.length; i++) if (EVENTS[i].id === id) return EVENTS[i];
    return null;
  }
  function isMobile() { return !!(window.matchMedia && window.matchMedia('(max-width: 860px)').matches); }

  /* ---------- 状态派生（1.3） ---------- */
  function deriveStatus(ev) {
    var d = diffDays(parseISO(ev.date), TODAY);
    var e = ev.endDate ? diffDays(parseISO(ev.endDate), TODAY) : d;
    if (e < 0) return 'ended';
    if (d <= 0 && e >= 0) {
      if (ev.type === 'exam' || ev.type === 'semester' || ev.type === 'competition') return 'ongoing';
      return 'open';
    }
    if (e <= 3) return 'closing';
    if (d <= 7) return 'open';
    return 'upcoming';
  }
  function statusLabel(ev, st) {
    if (st === 'open') return ev.type === 'registration' ? '报名中' : (ev.type === 'exam' ? '即将开考' : '进行中');
    if (st === 'closing') return '即将截止';
    if (st === 'ongoing') return '进行中';
    if (st === 'upcoming') return '即将开始';
    return '已结束';
  }
  function countdownText(ev) {
    if (ev.monthOnly) return '本月提示';
    var d = diffDays(parseISO(ev.date), TODAY);
    var e = ev.endDate ? diffDays(parseISO(ev.endDate), TODAY) : d;
    if (e < 0) return '已结束';
    if (d === 0) return '今天';
    if (d === 1) return '明天';
    if (d < 0) return ev.endDate ? ('距结束 ' + e + ' 天') : '进行中';
    return '还有 ' + d + ' 天';
  }
  function countdownBig(ev) {
    var d = diffDays(parseISO(ev.date), TODAY);
    var e = ev.endDate ? diffDays(parseISO(ev.endDate), TODAY) : d;
    if (d === 0) return '今天';
    if (d === 1) return '明天';
    if (d < 0 && e >= 0) return String(e);   // 区间进行中：显示距结束天数
    if (d < 0) return '进行中';
    return String(d);
  }
  function rank(ev) { return STATUS_RANK[deriveStatus(ev)] || 0; }
  function sortByStatus(a, b) {
    return (rank(b) - rank(a)) || a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  }
  /* 网格标记排序：报名窗口不可逆，同日优先占首槽；已结束沉底 */
  function markRank(ev) {
    var st = deriveStatus(ev);
    if (st === 'ended') return -100;
    if (ev.type === 'registration') return 50 + (STATUS_RANK[st] || 0);
    return STATUS_RANK[st] || 0;
  }
  function sortByMark(a, b) {
    return (markRank(b.ev) - markRank(a.ev)) || a.ev.date.localeCompare(b.ev.date);
  }
  function summaryScore(ev) {
    var s = 0;
    if (ev.confidence === 'official') s += 40;
    if (ev.type === 'exam') s += 30;
    if (ev.type === 'result') s += 20;
    if (/考研初试|四六级笔试|国家线|法考|国考|秋招补录/.test(ev.title)) s += 80;
    if (ev.monthOnly) s -= 40;
    if (ev.type === 'semester' || ev.type === 'other') s -= 20;
    return s;
  }

  /* ---------- 格子里的「什么考试」短名（2026-12-03 全量重写） ----------
     老板要求：格子里必须写清是什么考试，字要看得完、不截断、不丑。
     做法：85 条事件全部给精确短名（≤7 字），渲染层生成，不改 data/calendar.js。
     新增事件未命中映射时走通用规则（去括号/去年份/考试年份），不再硬截 9 字。 */
  var SHORT_MAP = {
    '四六级准考证打印开放':'四六级准考证', '艺术类省统考面试科目':'艺术省统考',
    '自主命题省份省考笔试':'省考笔试', 'JLPT 日本语能力测试（2026 第2次）':'JLPT 日语',
    '艺术类校考报名（多校陆续开放）':'艺术校考报名', 'TOPIK 第110届报名':'TOPIK 报名',
    '考研准考证下载打印':'考研准考证', '英语四六级笔试（CET4/CET6）':'四六级笔试',
    '2027 考研初试':'考研初试', '部分省份高校计算机等级考试':'计算机等级考试',
    '高校期末考试周（多数院校）':'期末考试', '秋招补录 / 次年春招预热':'秋招补录',
    '德福 TestDaF 3月场报名':'德福报名', '2027 上半年教资笔试报名':'教资报名',
    '多省联考公告发布':'联考公告', '2027 国考笔试成绩查询':'国考出分',
    '考研初试成绩公布':'考研出分', '春季开学周':'春季开学',
    '2027 上半年教资笔试':'教资笔试', '多省联考笔试':'联考笔试',
    '2027 上半年四六级报名':'四六级报名', '考研国家线公布':'考研国家线',
    '英语专业八级 TEM8':'专八考试', '公安院校公安专业联考':'公安联考',
    '考研调剂系统开放':'考研调剂', '教资面试报名':'教资面试报名',
    '蓝桥杯省赛（比赛月）':'蓝桥杯省赛', '毕业论文答辩季':'论文答辩',
    '教资面试考试':'教资面试', '英语专业四级 TEM4':'专四考试',
    'CATTI 翻译资格考试（口译/笔译）':'CATTI 考试', '保研夏令营报名与参营':'保研夏令营',
    'JLPT 2027 第1次':'JLPT 日语', 'CPA 专业阶段考试':'CPA 考试',
    '秋招正式批':'秋招正式批', '法考客观题':'法考客观题',
    '全国大学生数学建模竞赛':'数学建模国赛', '法考主观题':'法考主观题',
    '2028 考研正式报名':'考研报名', '2028 考研网上确认':'考研确认',
    '上半年四六级口试':'四六级口试', '下半年四六级口试':'四六级口试',
    '普通话水平测试（5 月批次）':'普通话测试', '普通话水平测试（11 月批次）':'普通话测试',
    '上半年 NCRE 计算机等级考试':'计算机等级考试', '下半年 NCRE 计算机等级考试':'计算机等级考试',
    '雅思 / 托福本月有考试（月度提示）':'雅思托福考试月', 'GRE / 托福本月有考试（月度提示）':'GRE托福考试月',
    '初级会计资格考试':'初级会计', '税务师职业资格考试':'税务师考试',
    '一级建造师资格考试':'一建考试', '二级建造师资格考试':'二建考试',
    '执业医师资格考试（综合笔试）':'执业医师', '护士执业资格考试':'护士资格',
    'CPA 专业阶段报名':'CPA 报名', '法考客观题报名':'法考报名',
    '保研预推免申请':'保研预推免', '推免服务系统开放（九推）':'九推系统',
    '留学申请截止高峰':'留学申请', '海外院校录取结果陆续发放':'海外录取',
    '暑假开始':'暑假开始', '暑假结束 / 返校':'返校', '寒假':'寒假',
    '秋招提前批':'秋招提前批', '春招启动':'春招启动', '春招笔面试高峰':'春招笔面试',
    '春招收尾':'春招收尾', '签约 / 三方协议节点':'签约三方', '秋招收尾':'秋招收尾',
    '秋招补录':'秋招补录', '挑战杯校赛 / 省赛':'挑战杯',
    '互联网+ 大赛报名截止':'互联网+ 报名', '全国大学生电子设计竞赛':'电子设计竞赛',
    '外研社杯英语演讲 / 写作大赛':'外研社杯', '数学建模校赛 / 省赛选拔':'数学建模校赛',
    '互联网+ 国赛':'互联网+ 国赛', '夏季期末考试周':'期末考试',
    '寒假结束 / 返校':'返校', '秋季开学周':'秋季开学', '暑期实习申请':'暑期实习',
    '转专业申请窗口':'转专业', '辅修 / 双学位报名':'辅修双学位', '奖助学金评定':'奖助学金'
  };
  function shortTitle(ev) {
    if (ev.short) return ev.short;
    var raw = String(ev.title || '');
    if (SHORT_MAP[raw]) return SHORT_MAP[raw];
    var s = raw.replace(/[（(][^）)]*[）)]/g, '')
      .replace(/\s*\/\s*.*$/, '')
      .replace(/^\s*\d{4}\s*年?\s*/, '')
      .replace(/\b20\d{2}\b/g, '')
      .replace(/^(上半年|下半年)\s*/, '')
      .replace(/^全国/, '')
      .replace(/第\s*\d+\s*届/g, '')
      .replace(/\s+/g, ' ').trim();
    return s || raw;
  }
  /* 事件类型 → 格底色调；给格子加淡彩底，与暖纸页面同色系 */
  function toneOf(ev) { return TYPE_MARK[ev.type] || 'dash'; }

  /* ---------- 索引：启动时建一次，之后 O(1) 查 ---------- */
  var BY_DATE = {};   // 'YYYY-MM-DD' -> [{ ev, role:'mark'|'band' }]
  var BY_PATH = {};   // path -> events[]（供资料库反向入口使用）
  function pushDate(k, ev, role) { (BY_DATE[k] = BY_DATE[k] || []).push({ ev: ev, role: role }); }
  function eachDay(start, end, fn) {
    var a = parseISO(start), b = parseISO(end), n = 0;
    while (a <= b && n < 400) {
      fn(dateKey(a));
      a.setDate(a.getDate() + 1); n++;
    }
  }
  function buildIndex() {
    EVENTS.forEach(function (ev) {
      var end = ev.endDate || ev.date;
      var span = Math.round((parseISO(end) - parseISO(ev.date)) / 86400000);
      if (ev.type === 'semester') {
        if (span <= 62) eachDay(ev.date, end, function (k) { pushDate(k, ev, 'band'); });
      } else if (end !== ev.date) {
        pushDate(ev.date, ev, 'mark');
        if (span <= 31) eachDay(ev.date, end, function (k) { if (k !== ev.date) pushDate(k, ev, 'band'); });
      } else {
        pushDate(ev.date, ev, 'mark');
      }
      (ev.paths || []).forEach(function (p) { (BY_PATH[p] = BY_PATH[p] || []).push(ev); });
    });
  }
  buildIndex();

  /* ---------- 日历 → 资料库（3.1） ---------- */
  function libraryURL(ev, singlePath) {
    var paths = singlePath ? [singlePath] : (ev.paths || []);
    if (!paths.length) return '';
    var meta = PATHS[paths[0]] || {};
    var q = [];
    if (meta.cat) q.push('cat=' + encodeURIComponent(meta.cat));
    if (meta.sub) q.push('sub=' + encodeURIComponent(meta.sub));
    paths.forEach(function (p) { q.push('path=' + encodeURIComponent(p)); });
    q.push('from=calendar');
    q.push('event=' + encodeURIComponent(ev.id));
    return 'library.html?' + q.join('&');
  }

  /* ---------- 关注（5.2） ---------- */
  function getFollowed() {
    try {
      var arr = JSON.parse(localStorage.getItem(FOLLOW_KEY) || '[]');
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (id) { return !!byId(id); });
    } catch (e) { return []; }
  }
  function saveFollowed(arr) {
    try { localStorage.setItem(FOLLOW_KEY, JSON.stringify(arr)); } catch (e) {}
  }
  function isFollowed(id) { return getFollowed().indexOf(id) >= 0; }
  function toggleFollow(id) {
    var arr = getFollowed(), i = arr.indexOf(id);
    if (i >= 0) arr.splice(i, 1); else arr.push(id);
    saveFollowed(arr);
  }
  function followBtn(ev) {
    var on = isFollowed(ev.id);
    return '<button type="button" class="btn mini' + (on ? '' : ' primary') + '" data-follow="' + esc(ev.id) + '"'
      + ' aria-pressed="' + (on ? 'true' : 'false') + '">' + (on ? '✓ 已关注 · 取消' : '＋ 关注') + '</button>';
  }

  /* ---------- 状态 ---------- */
  var state = {
    section: 'countdown',       // 当前锚点区块（只用于滚动定位，不再控制显示）
    y: TODAY.getFullYear(), m: TODAY.getMonth() + 1,
    types: {},          // 空 = 全部；否则 { exam:1, ... }
    agendaDays: 30,
    openDay: null,      // 当前展开的当日面板
    detailEv: null,     // 当前事件详情
    detailTrigger: null,
    drawerTrigger: null,
    focusId: null,      // 联动焦点事件（焦点条主角）
    focusDate: null,    // 联动焦点日期
    monthExpanded: true,        // 整月常显，不再提供周条切换
    monthTouched: true,         // 锁定，窗口尺寸变化不再改动
    weekAnchor: TODAY_KEY       // 保留字段，供旧链接兼容，不再渲染周条
  };
  function typeMatch(ev) {
    var ks = Object.keys(state.types);
    return !ks.length || !!state.types[ev.type];
  }
  function dimClass(ev) { return typeMatch(ev) ? '' : ' is-dim'; }

  /* ---------- DOM ---------- */
  var grid       = document.getElementById('calGrid');
  var panel      = document.getElementById('calDayPanel');
  var titleEl    = document.getElementById('calTitle');
  var summaryEl  = document.getElementById('calSummary');
  var views      = document.getElementById('calViews');
  var filtersEl  = document.getElementById('calFilters');
  var tipEl      = document.getElementById('calTodayTip');
  var monthWrap  = document.getElementById('calMonthWrap');
  var agendaWrap = document.getElementById('calAgendaWrap');
  var countWrap  = document.getElementById('calCountdownWrap');
  var detailEl   = document.getElementById('calEventDetail');
  var drawer     = document.getElementById('calDrawer');
  var drawerBody = document.getElementById('calDrawerBody');
  var monthScroll = document.getElementById('calMonthScroll');
  var weekStrip   = document.getElementById('calWeekStrip');
  var weekNav     = document.getElementById('calWsNav');
  var monthToggle = document.getElementById('calMonthToggle');
  var monthPicker = document.getElementById('calMonthPicker');
  /* 新版首页只有「日期分布」整月：月历是必需节点，其余（视图跳转/焦点条/议程/
     筛选/提醒/周条/工具栏按钮）都可缺失，脚本需照常工作。 */
  if (!grid || !panel) return;

  /* ---------- 事件标记 / 面板条目 ---------- */
  function markHTML(o) {
    var ev = o.ev, sh = shortTitle(ev);
    var lenClass = sh.length >= 7 ? ' mk-long' : (sh.length >= 5 ? ' mk-mid' : '');
    return '<span class="cal-mark mk-' + (TYPE_MARK[ev.type] || 'dash') + dimClass(ev) + lenClass + '"'
      + ' title="' + esc(ev.fullTitle || ev.title) + ' · ' + TYPE_LABEL[ev.type] + '">'
      + '<i class="mk-shape" aria-hidden="true"></i>'
      + '<span class="mk-label">' + esc(sh) + '</span>'
      + '</span>';
  }
  function pathLinks(ev) {
    return (ev.paths || []).map(function (p, i) {
      var meta = PATHS[p] || {};
      return '<a class="btn mini' + (i === 0 ? ' primary' : '') + '" href="' + esc(libraryURL(ev, p)) + '">'
        + esc(meta.label || p) + ' →</a>';
    }).join('');
  }
  function panelItemHTML(ev, inRange) {
    var st = deriveStatus(ev);
    var range = ev.dateLabel || (ev.date + (ev.endDate ? ' — ' + ev.endDate : ''));
    var lib = libraryURL(ev);
    var act = pathLinks(ev);
    if (ev.officialUrl) act += '<a class="btn mini" href="' + esc(ev.officialUrl) + '" target="_blank" rel="noopener">官方来源 ↗</a>';
    act += followBtn(ev);
    act += '<button type="button" class="btn mini" data-detail="' + esc(ev.id) + '">详情</button>';
    return '<div class="dp-item dp-st-' + st + dimClass(ev) + '">'
      + '<div class="dp-head">'
      +   '<span class="cal-mark is-bare mk-' + (TYPE_MARK[ev.type] || 'dash') + '"><i class="mk-shape" aria-hidden="true"></i></span>'
      +   '<div class="dp-name">' + esc(ev.fullTitle || ev.title) + '</div>'
      +   '<span class="dp-badge st-' + st + '">' + statusLabel(ev, st) + '</span>'
      + '</div>'
      + '<div class="dp-meta">'
      +   '<span>' + TYPE_LABEL[ev.type] + '</span>'
      +   '<span>' + esc(range) + '</span>'
      +   '<span class="conf conf-' + ev.confidence + '" title="' + CONF_LABEL[ev.confidence] + '">' + CONF_LABEL[ev.confidence] + '</span>'
      +   '<span>' + countdownText(ev) + '</span>'
      +   (inRange ? '<span class="dp-region">区间内</span>' : '')
      +   (ev.region ? '<span class="dp-region">' + esc(ev.region) + '</span>' : '')
      + '</div>'
      + '<div class="dp-note">' + esc(ev.note) + '</div>'
      + (act ? '<div class="dp-act">' + act + '</div>' : '')
      + '</div>';
  }

  /* ---------- 月视图 ---------- */
  function renderMonth(keepPanel) {
    if (titleEl) titleEl.textContent = state.y + ' 年 ' + state.m + ' 月';
    if (monthPicker) {
      var picked = state.y + '-' + String(state.m).padStart(2, '0');
      if (monthPicker.value !== picked) monthPicker.value = picked;
    }
    var first = new Date(state.y, state.m - 1, 1).getDay();
    var lead = (first + 6) % 7;
    var days = new Date(state.y, state.m, 0).getDate();
    var html = WEEK.map(function (w) { return '<div class="cal-weekday">' + w + '</div>'; }).join('');
    var i;
    for (i = 0; i < lead; i++) html += '<div class="cal-cell is-out" aria-hidden="true"></div>';
    for (var d = 1; d <= days; d++) {
      var key = iso(state.y, state.m, d);
      var entries = BY_DATE[key] || [];
      var marks = [], bands = [];
      entries.forEach(function (o) { (o.role === 'mark' ? marks : bands).push(o); });
      marks.sort(sortByMark);
      var shown = marks.slice(0, MAX_MARKS);
      var more = marks.length - shown.length;
      var bandTypes = [];
      bands.forEach(function (o) {
        var t = TYPE_MARK[o.ev.type] || 'dash';
        if (bandTypes.indexOf(t) < 0) bandTypes.push(t);
      });
      var isToday = key === TODAY_KEY;
      var isWeekend = ((lead + d - 1) % 7) >= 5;
      var names = marks.map(function (o) { return shortTitle(o.ev); }).join('、');
      var aria = state.m + '月' + d + '日，' + marks.length + ' 项事件' + (names ? '：' + names : '');
      var topTone = marks.length ? toneOf(shown[0].ev) : (bands.length ? toneOf(bands[0].ev) : '');
      html += '<div class="cal-cell tone-' + topTone + (isToday ? ' today' : '') + (marks.length ? ' has-event' : '')
        + (bands.length ? ' has-band' : '') + (isWeekend ? ' weekend' : '') + '"'
        + ' data-day="' + d + '" data-key="' + key + '" tabindex="0" role="gridcell" aria-label="' + esc(aria) + '">'
        + '<div class="cal-daynum">' + d + (isToday ? '<span class="td-badge">今天</span>' : '') + '</div>'
        + (bands.length ? '<div class="cal-band band-' + bandTypes.join(' band-') + '" aria-hidden="true"></div>' : '')
        + '<div class="cal-marks">' + shown.map(markHTML).join('')
        + (more > 0 ? '<span class="cal-plus">+' + more + '</span>' : '') + '</div>'
        + '</div>';
    }
    grid.innerHTML = html;
    if (!keepPanel) { panel.style.display = 'none'; state.openDay = null; }
    renderSummary();
  }

  function renderSummary() {
    if (!summaryEl) return;
    var prefix = iso(state.y, state.m, 1).slice(0, 7);
    var list = EVENTS.filter(function (ev) {
      return ev.date.slice(0, 7) === prefix && typeMatch(ev) && deriveStatus(ev) !== 'ended';
    }).sort(function (a, b) {
      return (summaryScore(b) - summaryScore(a)) || a.date.localeCompare(b.date);
    }).slice(0, 3);
    if (!list.length) {
      summaryEl.innerHTML = '<span class="cal-sum-empty">本月暂无匹配事件，试试关闭筛选或查看下个月</span>'
        + '<a class="cal-sum-all" href="#examList">查看全年关键节点 →</a>';
      return;
    }
    summaryEl.innerHTML = '<span class="cal-sum-label">' + state.m + ' 月：</span>'
      + list.map(function (ev) {
          return '<a class="cal-sum-link" href="#calendar" data-jump="' + esc(ev.date) + '">' + esc(shortTitle(ev)) + '</a>';
        }).join('<span class="cal-sum-sep"> · </span>');
  }

  function dayPanelHTML(d) {
    var key = iso(state.y, state.m, d);
    var entries = BY_DATE[key] || [];
    var seen = {}, list = [];
    entries.forEach(function (o) {
      if (!seen[o.ev.id]) { seen[o.ev.id] = 1; list.push(o.ev); }
    });
    list.sort(sortByStatus);
    if (!list.length) {
      return '<div class="dp-title">' + state.y + ' 年 ' + state.m + ' 月 ' + d + ' 日</div>'
        + '<div class="empty-state">这一天暂无事件</div>';
    }
    return '<div class="dp-title">' + state.y + ' 年 ' + state.m + ' 月 ' + d + ' 日 · 共 ' + list.length + ' 项</div>'
      + list.map(function (ev) { return panelItemHTML(ev, ev.date !== key); }).join('');
  }
  function showDay(d, quiet, trigger) {
    state.openDay = d;
    var html = dayPanelHTML(d);
    if (isMobile() && drawer && drawerBody) { openDrawer(html, trigger); return; }
    panel.style.display = 'block';
    panel.innerHTML = html;
    if (!quiet && panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function pulseDay(key) {
    var cell = grid.querySelector('.cal-cell[data-key="' + key + '"]');
    if (!cell) return;
    cell.classList.add('pulse');
    setTimeout(function () { cell.classList.remove('pulse'); }, 1600);
  }
  function jumpTo(dateStr) {
    focusOn(dateStr, null, { quiet: true, scrollAgenda: true, scrollSection: 'month' });
  }

  /* ---------- 议程视图（2.1B / 7.2） ---------- */
  function agendaGroup(dateStr) {
    var d = parseISO(dateStr);
    var dow = (TODAY.getDay() + 6) % 7;              // 0 = 周一
    var weekEnd = new Date(TODAY); weekEnd.setDate(TODAY.getDate() + (6 - dow));
    var nextEnd = new Date(weekEnd); nextEnd.setDate(weekEnd.getDate() + 7);
    if (d <= weekEnd) return '本周';
    if (d <= nextEnd) return '下周';
    if (d.getFullYear() === TODAY.getFullYear() && d.getMonth() === TODAY.getMonth()) return '本月';
    return '更远';
  }
  /* 议程左列窄，倒计时用短版，避免「距结束 6 天」在 52px 里断成两行 */
  function agendaCountdown(ev) {
    return countdownText(ev).replace('距结束 ', '剩 ').replace('还有 ', '').replace(' 天', '天');
  }
  /* 一页三合：倒计时按紧迫度分级着色（>7 天灰 / 末周橙 / 今天或已开考赤陶） */
  function countdownClass(ev) {
    var d = diffDays(parseISO(ev.date), TODAY);
    if (d <= 0) return 'cd-now';
    if (d <= 7) return 'cd-soon';
    return 'cd-far';
  }
  function agendaItemHTML(ev) {
    var st = deriveStatus(ev);
    var lib = libraryURL(ev);
    return '<div class="ag-item' + dimClass(ev) + '">'
      + '<div class="ag-date"><b>' + esc(ev.date.slice(5).replace('-', '/')) + '</b><span class="' + countdownClass(ev) + '">' + agendaCountdown(ev) + '</span></div>'
      + '<div class="ag-main">'
      +   '<div class="ag-head"><span class="cal-mark is-bare mk-' + (TYPE_MARK[ev.type] || 'dash') + '"><i class="mk-shape" aria-hidden="true"></i></span>'
      +     '<button type="button" class="ag-title" data-detail="' + esc(ev.id) + '">' + esc(ev.fullTitle || ev.title) + '</button>'
      +     '<span class="dp-badge st-' + st + '">' + statusLabel(ev, st) + '</span></div>'
      +   '<div class="ag-note">' + esc(ev.note) + '</div>'
      +   '<div class="ag-meta">'
      +     '<span>' + TYPE_LABEL[ev.type] + '</span>'
      +     '<span class="conf conf-' + ev.confidence + '">' + CONF_LABEL[ev.confidence] + '</span>'
      +     (ev.region ? '<span>' + esc(ev.region) + '</span>' : '')
      +   '</div>'
      +   '<div class="ag-act">'
      +     (lib ? '<a class="btn mini primary" href="' + esc(lib) + '">查看资料 →</a>' : '')
      +     followBtn(ev)
      +     '<button type="button" class="btn mini" data-detail="' + esc(ev.id) + '">详情</button>'
      +   '</div>'
      + '</div></div>';
  }
  function renderAgenda() {
    if (!agendaWrap) return;
    var limit = new Date(TODAY); limit.setDate(TODAY.getDate() + state.agendaDays);
    var limitKey = dateKey(limit);
    var all = EVENTS.filter(function (ev) {
      var endKey = ev.endDate || ev.date;
      return ev.date <= limitKey && endKey >= TODAY_KEY && typeMatch(ev);
    }).sort(function (a, b) { return a.date.localeCompare(b.date) || a.id.localeCompare(b.id); });
    var filtered = EVENTS.filter(function (ev) {
      var endKey = ev.endDate || ev.date;
      return ev.date <= limitKey && endKey >= TODAY_KEY && !typeMatch(ev);
    }).sort(function (a, b) { return a.date.localeCompare(b.date); });

    var groups = { '本周': [], '下周': [], '本月': [], '更远': [] };
    all.forEach(function (ev) { groups[agendaGroup(ev.date)].push(ev); });
    var html = '';
    Object.keys(groups).forEach(function (g) {
      if (!groups[g].length) return;
      html += '<div class="ag-group"><div class="ag-group-title">' + g
        + '<span>' + groups[g].length + ' 项</span></div>'
        + groups[g].map(agendaItemHTML).join('') + '</div>';
    });
    if (!html) html = '<div class="empty-state">未来 ' + state.agendaDays + ' 天暂无匹配事件，试试关闭类型筛选或加载更远</div>';
    if (all.length > 40) html = '<div class="ag-dense">本月事件密集，可按上方类型筛选</div>' + html;
    if (filtered.length) {
      html += '<details class="ag-filtered"><summary>已过滤 ' + filtered.length + ' 项（当前类型筛选未命中）▾</summary>'
        + '<div class="ag-filtered-body">' + filtered.slice(0, 20).map(agendaItemHTML).join('') + '</div></details>';
    }
    document.getElementById('agendaList').innerHTML = html;
    var more = document.getElementById('agendaMore');
    if (more) {
      more.disabled = state.agendaDays >= 365;
      more.textContent = state.agendaDays >= 365 ? '已展示未来 365 天' : '加载更远（+30 天）';
    }
  }

  /* ---------- 一页三合 · 焦点条（倒计时常驻：1 主角 + 2 次节点） ---------- */
  function renderCountdown() {
    var listEl = document.getElementById('countdownList');
    if (!listEl) return;
    var followed = getFollowed().map(byId).filter(Boolean);
    var list, emptyMsg, isDefault = false;
    if (followed.length) {
      list = followed.filter(function (ev) {
        var st = deriveStatus(ev);
        return (st === 'upcoming' || st === 'open' || st === 'closing') && typeMatch(ev);
      }).sort(function (a, b) { return a.date.localeCompare(b.date); });
      emptyMsg = '关注的事件都已结束，回到日历取消关注或关注新的节点。';
    } else {
      isDefault = true;
      /* 默认给「最近 3 个关键节点」：只取还没开始/报名中/即将截止的节点，
         优先大考试，按日期升序；不足 3 个用最近的普通事件补足。 */
      var KEY_RE = /考研初试|四六级笔试|考研国家线|考研初试成绩公布|法考客观题|法考主观题|多省联考笔试|英语专业八级|英语专业四级|国考笔试成绩查询|JLPT 日本语能力测试|教资笔试/;
      var pool = EVENTS.filter(function (ev) {
        var st = deriveStatus(ev);
        return (st === 'upcoming' || st === 'open' || st === 'closing') && typeMatch(ev);
      });
      list = pool.filter(function (ev) { return KEY_RE.test(ev.title); })
        .sort(function (a, b) { return a.date.localeCompare(b.date); }).slice(0, 3);
      if (list.length < 3) {
        var extra = pool.filter(function (ev) { return list.indexOf(ev) < 0; })
          .sort(function (a, b) { return a.date.localeCompare(b.date); })
          .slice(0, 3 - list.length);
        list = list.concat(extra).sort(function (a, b) { return a.date.localeCompare(b.date); });
      }
      emptyMsg = '暂无可显示的倒计时。';
    }
    /* 联动：把当前选中的事件置顶为主角（不在列表里就插进来） */
    if (state.focusId) {
      var f = byId(state.focusId);
      if (f && deriveStatus(f) !== 'ended') {
        var at = list.indexOf(f);
        if (at > 0) list.splice(at, 1);
        if (at !== 0) list.unshift(f);
      }
    }
    list = list.slice(0, 3);
    var head = '<div class="cd-head">'
      + (isDefault
        ? '还没关注节点，先看最近 3 个关键节点；关注后这里只显示你的倒计时。'
        : '已关注 ' + followed.length + ' 个节点，下面只显示还没结束的。')
      + '</div>';
    var cards;
    if (!list.length) {
      cards = '<div class="empty-state">' + emptyMsg + '</div>';
    } else {
      cards = '<div class="cd-focus">' + list.map(function (ev, i) {
        var st = deriveStatus(ev), lib = libraryURL(ev), big = countdownBig(ev);
        var unit = /^\d+$/.test(big) ? '<small>天</small>' : '';
        if (i === 0) {
          return '<div class="cd-card lead">'
            + '<div class="cd-num">' + big + unit + '</div>'
            + '<div class="cd-main">'
            +   '<div class="cd-name">' + esc(ev.fullTitle || ev.title) + '</div>'
            +   '<div class="cd-meta"><span>' + esc(ev.date) + (ev.endDate ? ' — ' + esc(ev.endDate) : '') + '</span>'
            +     '<span class="dp-badge st-' + st + '">' + statusLabel(ev, st) + '</span>'
            +     '<span class="conf conf-' + ev.confidence + '">' + CONF_LABEL[ev.confidence] + '</span></div>'
            +   '<div class="cd-note">' + esc(ev.note) + '</div>'
            +   '<div class="cd-act">'
            +     (lib ? '<a class="btn mini primary" href="' + esc(lib) + '">查看资料 →</a>' : '')
            +     followBtn(ev)
            +     '<button type="button" class="btn mini" data-detail="' + esc(ev.id) + '">详情</button>'
            +   '</div>'
            + '</div></div>';
        }
        return '<button type="button" class="cd-card side" data-cdfocus="' + esc(ev.id) + '">'
          + '<div class="cd-num">' + big + unit + '</div>'
          + '<div class="cd-name">' + esc(ev.fullTitle || ev.title) + '</div>'
          + '<div class="cd-go">点这里，三块一起定位 →</div>'
          + '</button>';
      }).join('') + '</div>';
    }
    listEl.innerHTML = head + cards
      + '<div class="cd-disclaimer">倒计时数据仅供参考，最终日期以官方公告为准。</div>';
  }

  /* ---------- 事件详情态（2.2.2 / 8.3） ---------- */
  function renderDetail() {
    if (!detailEl || !state.detailEv) return;
    var ev = state.detailEv, st = deriveStatus(ev);
    var range = ev.dateLabel || (ev.date + (ev.endDate ? ' — ' + ev.endDate : ''));
    var act = pathLinks(ev);
    if (ev.officialUrl) act += '<a class="btn mini" href="' + esc(ev.officialUrl) + '" target="_blank" rel="noopener">官方来源 ↗</a>';
    act += followBtn(ev);
    detailEl.innerHTML = '<div class="ed-card">'
      + '<button type="button" class="ed-close" data-close-detail aria-label="关闭事件详情">×</button>'
      + '<div class="ed-title">' + esc(ev.fullTitle || ev.title) + '</div>'
      + '<div class="ed-meta">'
      +   '<span class="cal-mark mk-' + (TYPE_MARK[ev.type] || 'dash') + '"><i class="mk-shape" aria-hidden="true"></i><span class="mk-label">' + TYPE_LABEL[ev.type] + '</span></span>'
      +   '<span>' + esc(range) + '</span>'
      +   '<span class="dp-badge st-' + st + '">' + statusLabel(ev, st) + '</span>'
      +   '<span class="conf conf-' + ev.confidence + '">' + CONF_LABEL[ev.confidence] + '</span>'
      +   '<span>' + countdownText(ev) + '</span>'
      +   (ev.region ? '<span class="dp-region">' + esc(ev.region) + '</span>' : '')
      + '</div>'
      + '<div class="ed-note">' + esc(ev.note) + '</div>'
      + '<div class="ed-source">日期来源：' + esc(ev.source || '—') + '</div>'
      + (act ? '<div class="ed-act">' + act + '</div>' : '')
      + '<div class="ed-feedback">这个日期对吗？有遗漏的节点？'
      +   '<a href="about.html#feedback">到「关于」页看反馈方式 →</a></div>'
      + '</div>';
    detailEl.style.display = 'block';
  }
  function openEventDetail(ev, trigger) {
    state.detailEv = ev;
    state.detailTrigger = trigger || null;
    renderDetail();
    if (detailEl && detailEl.scrollIntoView) detailEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    var c = detailEl && detailEl.querySelector('.ed-close');
    if (c) c.focus();
  }
  function closeEventDetail() {
    if (!detailEl) return;
    detailEl.style.display = 'none';
    detailEl.innerHTML = '';
    var t = state.detailTrigger;
    state.detailEv = null; state.detailTrigger = null;
    if (t && document.body.contains(t) && t.focus) t.focus();
  }

  /* ---------- 移动端底部抽屉（2.3） ---------- */
  function openDrawer(html, trigger) {
    if (!drawer || !drawerBody) return;
    drawerBody.innerHTML = html;
    drawer.style.display = 'block';
    document.body.classList.add('drawer-open');
    state.drawerTrigger = trigger || state.drawerTrigger;
    var btn = document.getElementById('calDrawerClose');
    if (btn) btn.focus();
  }
  function closeDrawer() {
    if (!drawer) return;
    drawer.style.display = 'none';
    document.body.classList.remove('drawer-open');
    var t = state.drawerTrigger;
    state.drawerTrigger = null;
    if (t && document.body.contains(t) && t.focus) t.focus();
  }

  /* ---------- 筛选 chips / 今日提醒 ---------- */
  function renderFilters() {
    if (!filtersEl) return;
    var any = Object.keys(state.types).length > 0;
    filtersEl.innerHTML = '<span class="cf-label">类型</span>'
      + FILTERS.map(function (f) {
          var on = f.k === 'all' ? !any : !!state.types[f.k];
          return '<button type="button" class="cf-chip' + (on ? ' active' : '') + '" data-ft="' + f.k + '"'
            + ' aria-pressed="' + (on ? 'true' : 'false') + '">' + f.label + '</button>';
        }).join('');
  }
  function renderTodayTip() {
    if (!tipEl) return;
    var closed = false;
    try { closed = sessionStorage.getItem(TIP_KEY + ':' + TODAY_KEY) === '1'; } catch (e) {}
    var list = EVENTS.filter(function (ev) {
      var st = deriveStatus(ev);
      return (st === 'closing' || st === 'ongoing') && typeMatch(ev);
    });
    if (closed || !list.length) { tipEl.style.display = 'none'; tipEl.innerHTML = ''; return; }
    var names = list.slice(0, 2).map(function (ev) { return shortTitle(ev); }).join('、');
    tipEl.style.display = 'block';
    tipEl.innerHTML = '<span class="ct-dot" aria-hidden="true"></span>'
      + '<span>今日提醒：' + list.length + ' 项节点正在进行或即将截止（' + esc(names)
      + (list.length > 2 ? ' 等' : '') + '），点开日历看具体日期。</span>'
      + '<button type="button" class="ct-close" id="calTipClose" aria-label="关闭今日提醒">×</button>';
  }

  /* ============================================================
     一页三合 · 统一联动
     focusOn(dateStr, evId, opts)：给一个日期或事件，三处一起动
       月历格子 / 手机周条 → is-linked + pulse；当日面板或抽屉 → showDay
       议程 → 扩窗口 + ag-focus 高亮 + 按需滚动；焦点条 → 该事件置顶为主角
     ============================================================ */
  function firstEventOn(key) {
    var seen = {}, out = [];
    (BY_DATE[key] || []).forEach(function (o) {
      /* 区间延续（band）不算「这天的节点」：点 12/12 应该联动到四六级笔试，
         而不是当天仍在进行的准考证打印窗口。当日面板仍会列出 band 事件。 */
      if (o.role === 'band') return;
      if (!seen[o.ev.id]) { seen[o.ev.id] = 1; out.push(o.ev); }
    });
    out.sort(sortByStatus);
    return out[0] || null;
  }
  function ensureAgendaWindow(dateStr) {
    var ahead = diffDays(parseISO(dateStr), TODAY);
    if (ahead > state.agendaDays) state.agendaDays = Math.min(365, Math.ceil((ahead + 1) / 30) * 30);
  }
  function markLinkedDay(key) {
    if (!grid) return;
    var old = grid.querySelectorAll('.cal-cell.is-linked');
    for (var i = 0; i < old.length; i++) old[i].classList.remove('is-linked');
    var c = grid.querySelector('.cal-cell[data-key="' + key + '"]');
    if (c && c.classList) c.classList.add('is-linked');
  }
  function highlightAgenda(evId, doScroll) {
    if (!agendaWrap) return;
    var old = agendaWrap.querySelectorAll('.ag-item.ag-focus');
    for (var i = 0; i < old.length; i++) old[i].classList.remove('ag-focus');
    if (!evId) return;
    var titles = agendaWrap.querySelectorAll('.ag-title[data-detail]');
    var target = null;
    for (var j = 0; j < titles.length; j++) {
      if (titles[j].getAttribute('data-detail') === evId && titles[j].closest) {
        target = titles[j].closest('.ag-item'); break;
      }
    }
    if (!target) return;
    target.classList.add('ag-focus');
    if (doScroll && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function renderWeekStrip() {
    if (!weekStrip) return;
    var anchor = parseISO(state.weekAnchor);
    var dow = (anchor.getDay() + 6) % 7;                 // 0 = 周一
    var monday = new Date(anchor); monday.setDate(anchor.getDate() - dow);
    var html = '';
    for (var i = 0; i < 7; i++) {
      var dt = new Date(monday); dt.setDate(monday.getDate() + i);
      var key = dateKey(dt);
      var seen = {}, names = [];
      (BY_DATE[key] || []).forEach(function (o) {
        if (o.role === 'mark' && !seen[o.ev.id]) { seen[o.ev.id] = 1; names.push(o.ev); }
      });
      names.sort(function (a, b) { return markRank(b) - markRank(a) || a.date.localeCompare(b.date); });
      var shown = names.slice(0, 2), more = names.length - shown.length;
      html += '<button type="button" class="ws-day'
        + (key === TODAY_KEY ? ' is-today' : '') + (key === state.focusDate ? ' is-focus' : '') + '"'
        + ' data-wsday="' + key + '">'
        + '<span class="ws-w">' + WEEK[i] + '</span>'
        + '<span class="ws-d">' + dt.getDate() + '</span>'
        + '<span class="ws-marks">' + shown.map(function (ev) {
            return '<i class="ws-chip">' + esc(shortTitle(ev)) + '</i>';
          }).join('')
        + (more > 0 ? '<span class="ws-more">+' + more + '</span>' : '') + '</span>'
        + '</button>';
    }
    weekStrip.innerHTML = html;
  }
  function shiftWeek(n) {
    var a = parseISO(state.weekAnchor); a.setDate(a.getDate() + n);
    state.weekAnchor = dateKey(a); renderWeekStrip();
  }
  function syncWeekStrip(key) { state.weekAnchor = key; renderWeekStrip(); }
  function applyMonthMode() {
    /* 只保留整月常显；周条、展开按钮一律隐藏（新页面已无这些节点，
       旧链接/旧缓存可能仍带节点，这里一并收掉）。 */
    if (monthScroll) monthScroll.style.display = '';
    if (weekStrip)   weekStrip.style.display   = 'none';
    if (weekNav)     weekNav.style.display     = 'none';
    if (monthToggle) monthToggle.style.display = 'none';
    var wsBar = document.querySelector('.ws-bar');
    if (wsBar) wsBar.style.display = 'none';
  }
  function scrollToSection(sec) {
    var map = { month: monthWrap, agenda: agendaWrap, countdown: countWrap };
    var el = map[sec];
    if (!el) return;
    if (el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (el.classList && el.classList.add) {
      el.classList.add('sec-flash');
      setTimeout(function () { el.classList.remove('sec-flash'); }, 1300);
    }
  }
  function focusOn(dateStr, evId, opts) {
    opts = opts || {};
    var ev = evId ? byId(evId) : null;
    var key = dateStr || (ev && ev.date);
    if (!key) return;
    if (!ev) ev = firstEventOn(key);
    state.focusId = ev ? ev.id : null;
    state.focusDate = key;
    var p = key.split('-');
    if (+p[0] !== state.y || +p[1] !== state.m) { state.y = +p[0]; state.m = +p[1]; state.openDay = null; }
    renderMonth(true);
    markLinkedDay(key);
    pulseDay(key);
    var pm = opts.panel || 'show';
    if (pm === 'show') showDay(+p[2], !!opts.quiet, opts.trigger);
    else if (pm === 'hide' && panel) { panel.style.display = 'none'; state.openDay = null; }
    if (ev) ensureAgendaWindow(ev.date);
    if (!opts.keepAgendaDOM) renderAgenda();
    if (ev) highlightAgenda(ev.id, !!opts.scrollAgenda);
    if (isMobile() && !state.monthExpanded) syncWeekStrip(key);
    renderCountdown();
    if (opts.scrollSection) scrollToSection(opts.scrollSection);
  }

  /* ---------- 区块锚点跳转 / 同屏全量刷新 ---------- */
  /* 三个区块始终同屏：这里只做「跳到该区块 + 刷新数据」，不再隐藏彼此 */
  function setView(v) {
    if (v) state.section = v;
    refresh();
    if (v) scrollToSection(v);
  }
  /* 筛选 / 关注等任何状态变化三块一起更新，联动焦点不丢 */
  function refresh() {
    renderFilters();
    renderMonth(state.openDay != null);
    if (state.openDay != null && !isMobile()) showDay(state.openDay, true);
    renderAgenda();
    renderCountdown();
    if (state.detailEv) renderDetail();
    applyMonthMode();
    renderWeekStrip();
    renderTodayTip();
    if (state.focusDate) markLinkedDay(state.focusDate);
    if (state.focusId) highlightAgenda(state.focusId, false);
  }

  /* ---------- ICS 导出（5.4，原生 Blob，无依赖） ---------- */
  function icsDate(s) { return s.replace(/-/g, ''); }
  function icsEscape(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  function exportICS() {
    var prefix = iso(state.y, state.m, 1).slice(0, 7);
    var list = EVENTS.filter(function (ev) {
      return ev.date.slice(0, 7) === prefix && typeMatch(ev);
    });
    if (!list.length) { if (window.showToast) window.showToast('本月没有可导出的事件'); return; }
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//xiaochendian//calendar//CN', 'CALSCALE:GREGORIAN'];
    list.forEach(function (ev) {
      var end = parseISO(ev.endDate || ev.date);
      end.setDate(end.getDate() + 1);
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + ev.id + '@xiaochendian');
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART;VALUE=DATE:' + icsDate(ev.date));
      lines.push('DTEND;VALUE=DATE:' + icsDate(dateKey(end)));
      lines.push('SUMMARY:' + icsEscape(ev.fullTitle || ev.title));
      lines.push('DESCRIPTION:' + icsEscape('[' + CONF_LABEL[ev.confidence] + '] ' + (ev.note || '') + ' 来源：' + (ev.source || '—')));
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    try {
      var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '小沉淀考试日历-' + prefix + '.ics';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    } catch (err) { /* 浏览器不支持 Blob 下载时静默跳过，不影响日历 */ }
  }

  /* ---------- 事件绑定 ---------- */
  grid.addEventListener('click', function (e) {
    var cell = e.target.closest('.cal-cell[data-day]');
    if (!cell) return;
    var d = parseInt(cell.getAttribute('data-day'), 10);
    /* 兜底：拿不到 data-key 时用当前年月拼出日期 */
    var key = cell.getAttribute('data-key') || iso(state.y, state.m, d);
    focusOn(key, null, { quiet: true, scrollAgenda: true, trigger: cell });
  });
  grid.addEventListener('keydown', function (e) {
    var cell = e.target.closest('.cal-cell[data-day]');
    if (!cell) return;
    var cells = Array.prototype.slice.call(grid.querySelectorAll('.cal-cell[data-day]'));
    var idx = cells.indexOf(cell), delta = 0;
    if (e.key === 'ArrowLeft') delta = -1;
    else if (e.key === 'ArrowRight') delta = 1;
    else if (e.key === 'ArrowUp') delta = -7;
    else if (e.key === 'ArrowDown') delta = 7;
    if (delta) {
      e.preventDefault();
      var n = cells[idx + delta];
      if (n) n.focus();
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      var d2 = parseInt(cell.getAttribute('data-day'), 10);
      var key2 = cell.getAttribute('data-key') || iso(state.y, state.m, d2);
      focusOn(key2, null, { quiet: true, scrollAgenda: true, trigger: cell });
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (drawer && drawer.style.display === 'block') closeDrawer();
    else if (detailEl && detailEl.style.display === 'block') closeEventDetail();
  });
  document.addEventListener('click', function (e) {
    var f = e.target.closest('[data-follow]');
    if (f) { e.preventDefault(); toggleFollow(f.getAttribute('data-follow')); refresh(); return; }
    var d = e.target.closest('[data-detail]');
    if (d) {
      e.preventDefault();
      var ev = byId(d.getAttribute('data-detail'));
      if (ev) {
        openEventDetail(ev, d);
        /* 点议程条目 / 焦点条主角：不重建议程 DOM，保住详情关闭后的焦点回退 */
        focusOn(null, ev.id, { panel: 'keep', keepAgendaDOM: true });
      }
      return;
    }
    var cf = e.target.closest('[data-cdfocus]');
    if (cf) {
      e.preventDefault();
      focusOn(null, cf.getAttribute('data-cdfocus'), { panel: 'hide', scrollSection: 'month' });
      return;
    }
    var wsd = e.target.closest('[data-wsday]');
    if (wsd) {
      e.preventDefault();
      focusOn(wsd.getAttribute('data-wsday'), null, { quiet: true, scrollAgenda: true, trigger: wsd });
      return;
    }
    if (e.target.closest('[data-close-detail]')) { e.preventDefault(); closeEventDetail(); return; }
    var ft = e.target.closest('[data-ft]');
    if (ft) {
      e.preventDefault();
      var k = ft.getAttribute('data-ft');
      if (k === 'all') state.types = {};
      else if (state.types[k]) delete state.types[k];
      else state.types[k] = 1;
      refresh();
      return;
    }
    if (e.target.closest('#calTipClose')) {
      e.preventDefault();
      try { sessionStorage.setItem(TIP_KEY + ':' + TODAY_KEY, '1'); } catch (err) {}
      renderTodayTip();
      return;
    }
    if (e.target.closest('#calDrawerClose') || e.target.closest('[data-drawer-close]')) { e.preventDefault(); closeDrawer(); return; }
  });

  if (monthPicker) monthPicker.addEventListener('change', function () {
    var v = String(monthPicker.value || '').split('-');
    if (v.length === 2 && /^\d{4}$/.test(v[0]) && /^\d{2}$/.test(v[1])) {
      state.y = +v[0]; state.m = +v[1]; state.openDay = null;
      renderMonth(false);
    }
  });
  var prevBtn = document.getElementById('calPrev');
  var nextBtn = document.getElementById('calNext');
  var todayBtn = document.getElementById('calToday');
  if (prevBtn) prevBtn.addEventListener('click', function () {
    state.m--; if (state.m < 1) { state.m = 12; state.y--; }
    state.openDay = null; renderMonth(false);
  });
  if (nextBtn) nextBtn.addEventListener('click', function () {
    state.m++; if (state.m > 12) { state.m = 1; state.y++; }
    state.openDay = null; renderMonth(false);
  });
  if (todayBtn) todayBtn.addEventListener('click', function () {
    focusOn(dateKey(today0()), null, { quiet: true, scrollSection: 'month' });
  });
  if (summaryEl) summaryEl.addEventListener('click', function (e) {
    var a = e.target.closest('.cal-sum-link[data-jump]');
    if (!a) return;
    e.preventDefault();
    jumpTo(a.getAttribute('data-jump'));
  });
  var moreBtn = document.getElementById('agendaMore');
  if (moreBtn) moreBtn.addEventListener('click', function () {
    state.agendaDays = Math.min(365, state.agendaDays + 30);
    renderAgenda();
  });
  var icsBtn = document.getElementById('calIcsBtn');
  if (icsBtn) icsBtn.addEventListener('click', exportICS);
  if (views) views.addEventListener('click', function (e) {
    var b = e.target.closest('.cv-btn');
    if (!b) return;
    setView(b.getAttribute('data-view'));
  });
  /* 手机周条：上一周 / 本周 / 下一周 / 展开整月（点某天走 document 委托） */
  var wsPrev = document.getElementById('calWsPrev');
  var wsNext = document.getElementById('calWsNext');
  var wsToday = document.getElementById('calWsToday');
  if (wsPrev)  wsPrev.addEventListener('click', function () { shiftWeek(-7); });
  if (wsNext)  wsNext.addEventListener('click', function () { shiftWeek(7); });
  if (wsToday) wsToday.addEventListener('click', function () { syncWeekStrip(TODAY_KEY); });
  if (monthToggle) monthToggle.addEventListener('click', function () {
    state.monthExpanded = !state.monthExpanded;
    state.monthTouched = true;
    applyMonthMode();
  });
  if (window.addEventListener) {
    window.addEventListener('resize', function () {
      if (state.monthTouched) return;
      var want = !isMobile();
      if (want !== state.monthExpanded) { state.monthExpanded = want; applyMonthMode(); }
    });
  }
  /* 筛选 chips、关注、详情、抽屉均走 document 上的统一事件委托 */

  /* ---------- 数据健康检查（8.1，仅手动调用，不自动运行） ---------- */
  window.CALENDAR_HEALTH = function () {
    var missingSource = EVENTS.filter(function (e) { return !e.source; }).length;
    var missingConf = EVENTS.filter(function (e) { return !e.confidence; }).length;
    var missingPath = EVENTS.filter(function (e) {
      return !Array.isArray(e.paths) || !e.paths.length ||
        e.paths.some(function (p) { return !PATHS[p]; });
    }).length;
    var badDate = EVENTS.filter(function (e) { return !/^\d{4}-\d{2}-\d{2}$/.test(e.date); }).length;
    var conf = {}, expired = 0, byMonth = {};
    EVENTS.forEach(function (e) {
      conf[e.confidence] = (conf[e.confidence] || 0) + 1;
      if (deriveStatus(e) === 'ended') expired++;
      var mk = e.date.slice(0, 7);
      byMonth[mk] = (byMonth[mk] || 0) + 1;
    });
    return {
      total: EVENTS.length, expired: expired, badDate: badDate,
      missingSource: missingSource, missingConfidence: missingConf,
      missingPathMapping: missingPath, confidence: conf,
      pathsRegistered: Object.keys(PATHS).length, byPathMapped: Object.keys(BY_PATH).length,
      byMonth: byMonth, lastUpdated: META.lastUpdated || '—',
      nextReview: META.nextReview || '—', followedEvents: getFollowed().length
    };
  };
  window.CALENDAR_BY_PATH = BY_PATH;
  window.CALENDAR_EVENTS_BY_ID = byId;

  /* ---------- 初始化：一页三合，三块同屏一次渲染 ---------- */
  applyMonthMode();
  refresh();

  /* 从资料库「相关节点」跳回：index.html?focus=<eventId>
     三处一起定位；手机不弹抽屉，直接把议程滚到该事件并高亮。 */
  try {
    var focus = new URLSearchParams(location.search).get('focus');
    if (focus) {
      var hit = byId(focus);
      if (hit) focusOn(hit.date, hit.id, { panel: 'keep', quiet: true, scrollAgenda: true });
    }
  } catch (err) { /* 无 URLSearchParams 支持时静默跳过 */ }
})();
