/* ============================================================
   小沉淀资料库 · 日历时间轴（原生 JS，零依赖）
   数据来源：data/calendar.js（CALENDAR_EVENTS / CALENDAR_PATHS / CALENDAR_META）
   不修改 data/data.js 与 data/professionals.js 的任何条目。

   阶段四完整版：
     1) 月视图：格子内直接写「什么考试」的短名（形状仍保留，不只靠颜色）
     2) 议程视图：未来 30 天起，分组「本周 / 下周 / 本月 / 更远」，可加载更远
     3) 倒计时视图：关注机制（localStorage），无关注时给默认 3 个关键节点
     4) 交互：类型筛选、事件详情态、键盘导航、移动端底部抽屉、今日提醒
     5) 任务五/八：关注、倒计时、ICS 导出、数据健康检查
     6) 任务九：日历内零变现，变现只在页脚前的非阻断提示条，不作前置动作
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

  /* ---------- 格子里的「什么考试」短名（本次新增） ----------
     老板要求：格子里只放形状太丑，也看不出是什么考试，必须写简短事件名。
     短名在渲染层生成，不改 data/calendar.js 任何条目；新增事件未命中覆盖表时
     自动走「去括号/去年份/截断」的通用规则，仍会显示文字而不是空白。 */
  var SHORT_PREFIX = [
    [/^英语四六级笔试/, '四六级笔试'],
    [/^四六级准考证打印开放/, '四六级准考证'],
    [/^艺术类省统考面试科目/, '艺术省统考'],
    [/^自主命题省份省考笔试/, '省考·自主命题'],
    [/^部分省份高校计算机等级考试/, '计算机等级考'],
    [/^JLPT 日本语能力测试/, 'JLPT 日语考'],
    [/^JLPT 2027/, 'JLPT 7 月考'],
    [/^英语专业八级/, '专八考试'],
    [/^英语专业四级/, '专四考试'],
    [/^CATTI 翻译资格考试/, 'CATTI 考试'],
    [/^上半年 NCRE/, 'NCRE 上半年'],
    [/^下半年 NCRE/, 'NCRE 下半年'],
    [/^CPA 专业阶段考试/, 'CPA 考试'],
    [/^CPA 专业阶段报名/, 'CPA 报名'],
    [/^德福 TestDaF/, '德福报名'],
    [/^雅思 \/ 托福本月有考试/, '雅思/托福考试月'],
    [/^GRE \/ 托福本月有考试/, 'GRE/托福考试月'],
    [/^全国大学生数学建模竞赛/, '数学建模国赛'],
    [/^全国大学生电子设计竞赛/, '电子设计竞赛'],
    [/^互联网\+ 大赛报名截止/, '互联网+ 报名'],
    [/^公安院校公安专业联考/, '公安联考'],
    [/^考研初试成绩公布/, '考研出分'],
    [/^保研夏令营报名与参营/, '保研夏令营'],
    [/^海外院校录取结果/, '海外录取发放'],
    [/^签约 \/ 三方协议节点/, '签约 / 三方'],
    [/^辅修 \/ 双学位报名/, '辅修/双学位'],
    [/^挑战杯校赛/, '挑战杯校赛'],
    [/^数学建模校赛/, '数学建模校赛'],
    [/^秋招补录 \/ 次年春招预热/, '秋招补录'],
    [/^TOPIK 第/, 'TOPIK 报名']
  ];
  function shortTitle(ev) {
    if (ev.short) return ev.short;
    var raw = String(ev.title || '');
    for (var i = 0; i < SHORT_PREFIX.length; i++) {
      if (SHORT_PREFIX[i][0].test(raw)) return SHORT_PREFIX[i][1];
    }
    var s = raw.replace(/[（(][^）)]*[）)]/g, '')
      .replace(/\s*\/\s*.*$/, '')
      .replace(/^\s*\d{4}\s*年?\s*/, '')
      .replace(/\b20\d{2}\b/g, '')
      .replace(/^(上半年|下半年)\s*/, '')
      .replace(/^全国/, '')
      .replace(/第\s*\d+\s*届/g, '')
      .replace(/\s+/g, ' ').trim();
    if (!s) s = raw.slice(0, 9);
    if (s.length > 9) s = s.slice(0, 9) + '…';
    return s;
  }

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
    view: isMobile() ? 'agenda' : 'month', y: TODAY.getFullYear(), m: TODAY.getMonth() + 1,
    types: {},          // 空 = 全部；否则 { exam:1, ... }
    agendaDays: 30,
    openDay: null,      // 当前展开的当日面板
    detailEv: null,     // 当前事件详情
    detailTrigger: null,
    drawerTrigger: null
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
  if (!grid || !panel || !titleEl || !views) return;

  /* ---------- 事件标记 / 面板条目 ---------- */
  function markHTML(o) {
    var ev = o.ev, sh = shortTitle(ev);
    return '<span class="cal-mark mk-' + (TYPE_MARK[ev.type] || 'dash') + dimClass(ev) + '"'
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
    titleEl.textContent = state.y + ' 年 ' + state.m + ' 月';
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
      html += '<div class="cal-cell' + (isToday ? ' today' : '') + (marks.length ? ' has-event' : '')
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
    var p = dateStr.split('-');
    var y = +p[0], m = +p[1];
    if (y !== state.y || m !== state.m) {
      state.y = y; state.m = m; state.openDay = null;
      setView('month');
    }
    pulseDay(dateStr);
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
  function agendaItemHTML(ev) {
    var st = deriveStatus(ev);
    var lib = libraryURL(ev);
    return '<div class="ag-item' + dimClass(ev) + '">'
      + '<div class="ag-date"><b>' + esc(ev.date.slice(5).replace('-', '/')) + '</b><span>' + agendaCountdown(ev) + '</span></div>'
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

  /* ---------- 倒计时视图（2.1C / 5.2） ---------- */
  function renderCountdown() {
    if (!countWrap) return;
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
         优先大考试，按日期升序；不足 3 个用最近的普通事件补足。
         不把「进行中」的区间事件或明年秋天的大考试混进默认倒计时。 */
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
    var head = '<div class="cd-head">'
      + (isDefault
        ? '还没关注任何节点，先给你看最近 3 个全站关键节点。关注你关心的考试，这里会只显示你的倒计时。'
        : '已关注 ' + followed.length + ' 个节点，下面只显示还没结束的。')
      + '</div>';
    var cards = list.length ? list.map(function (ev) {
      var st = deriveStatus(ev), lib = libraryURL(ev), big = countdownBig(ev);
      var unit = /^\d+$/.test(big) ? '<small>天</small>' : '';
      return '<div class="cd-card">'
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
    }).join('') : '<div class="empty-state">' + emptyMsg + '</div>';
    document.getElementById('countdownList').innerHTML = head + cards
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

  /* ---------- 视图切换 ---------- */
  function setView(v) {
    state.view = v;
    views.querySelectorAll('.cv-btn').forEach(function (x) {
      x.classList.toggle('active', x.getAttribute('data-view') === v);
      x.setAttribute('aria-pressed', x.getAttribute('data-view') === v ? 'true' : 'false');
    });
    if (monthWrap)  monthWrap.style.display  = v === 'month' ? '' : 'none';
    if (agendaWrap) agendaWrap.style.display = v === 'agenda' ? '' : 'none';
    if (countWrap)  countWrap.style.display  = v === 'countdown' ? '' : 'none';
    if (v === 'month') renderMonth(state.openDay != null);
    if (v === 'agenda') renderAgenda();
    if (v === 'countdown') renderCountdown();
    renderTodayTip();
  }
  function refresh() {
    renderFilters();
    if (state.view === 'month') {
      renderMonth(state.openDay != null);
      if (state.openDay != null) showDay(state.openDay, true);
    } else if (state.view === 'agenda') renderAgenda();
    else renderCountdown();
    if (state.detailEv) renderDetail();
    renderTodayTip();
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
    if (cell) showDay(parseInt(cell.getAttribute('data-day'), 10), false, cell);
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
      showDay(parseInt(cell.getAttribute('data-day'), 10), false, cell);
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
    if (d) { e.preventDefault(); var ev = byId(d.getAttribute('data-detail')); if (ev) openEventDetail(ev, d); return; }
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
    var t = today0(); state.y = t.getFullYear(); state.m = t.getMonth() + 1;
    state.openDay = null;
    setView('month');
    pulseDay(TODAY_KEY);
  });
  if (summaryEl) summaryEl.addEventListener('click', function (e) {
    var a = e.target.closest('.cal-sum-link[data-jump]');
    if (!a) return;
    e.preventDefault();
    jumpTo(a.getAttribute('data-jump'));
    var cell = grid.querySelector('.cal-cell[data-key="' + a.getAttribute('data-jump') + '"]');
    if (cell) {
      showDay(parseInt(cell.getAttribute('data-day'), 10), true);
      if (cell.scrollIntoView) cell.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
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

  /* ---------- 初始化 ---------- */
  renderFilters();
  /* 默认视图（老板 2026-12-02 定）：≤860px 手机/平板直接上议程视图，桌面仍为月视图。
     议程按时间顺序平铺，手机上不必横向滑月历就能一眼看到「接下来什么考试」。 */
  setView(state.view);

  /* 从资料库「相关节点」跳回时定位：index.html?focus=<eventId> */
  try {
    var focus = new URLSearchParams(location.search).get('focus');
    if (focus) {
      var hit = byId(focus);
      if (hit) {
        var p = hit.date.split('-');
        state.y = +p[0]; state.m = +p[1]; state.openDay = null;
        if (state.view === 'agenda') {
          /* 手机默认议程：把展示窗口扩到该事件所在范围，滚动并高亮对应卡片 */
          var ahead = diffDays(parseISO(hit.date), TODAY);
          if (ahead > state.agendaDays) state.agendaDays = Math.min(365, Math.ceil((ahead + 1) / 30) * 30);
          setView('agenda');
          var title = agendaWrap ? agendaWrap.querySelector('.ag-title[data-detail="' + focus + '"]') : null;
          var item = title ? title.closest('.ag-item') : null;
          if (item) {
            item.classList.add('ag-focus');
            if (item.scrollIntoView) item.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        } else {
          setView('month');
          showDay(+p[2], true);
          pulseDay(hit.date);
          var cell = grid.querySelector('.cal-cell[data-key="' + hit.date + '"]');
          if (cell && cell.scrollIntoView) cell.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }
  } catch (err) { /* 无 URLSearchParams 支持时静默跳过 */ }
})();
