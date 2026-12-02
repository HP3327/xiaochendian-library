/* ============================================================
   公共逻辑：红包访问闸门、导航、一键复制、检索工具、近期节点
   ============================================================ */

/* ---------- 当前月份 ---------- */
function currentMonth() { return new Date().getMonth() + 1; }
function monthLabel(m) { return m + '月'; }

/* ---------- 分类名 ---------- */
function categoryName(id) {
  const c = SITE_DATA.categories.find(x => x.id === id);
  return c ? c.name : id;
}
function categoryIcon(id) {
  const c = SITE_DATA.categories.find(x => x.id === id);
  return c ? c.icon : '📄';
}
function categoryRank(id) {
  const i = SITE_DATA.categories.findIndex(x => x.id === id);
  return i < 0 ? 99 : i;
}

/* ---------- 子分类显示顺序（每个类别自己的排列，按常用程度从高到低） ---------- */
var SUB_ORDER = {
  cet:    ['全套', '真题', '词汇', '听力', '阅读', '写作', '翻译', '辅助工具'],
  kaoyan: ['政治', '英语', '数学', '408', '专业课', '决策规划', '冲刺·政治', '冲刺·英语', '冲刺·数学', '冲刺·408', '冲刺·专业课'],
  fakao:  ['客观题', '主观题', '笔记', '流程'],
  cert:   ['CPA', 'CFA', 'FRM', '基金从业', '证券从业', '初级会计', '银行从业', '期货保险', '税务师'],
  skill:  ['计算机二级', '软考', '编程语言', '效率技巧'],
  basic:  ['数学', '理科', '计算机'],
  major:  ['计算机', '经管', '法学', '工科', '医学', '师范', '文史'],
  paper:  ['检索', '文献管理', '格式', '学术规范', '答辩'],
  job:    ['求职', '笔试', '面试', '考公', '行测', '申论', '笔记'],
  tool:   ['计划', '笔记', '卡组', '打卡'],
  lang:   ['雅思', '托福', '专四', '专八', '日语', '韩语', '法语', '德语', '西语', '意语'],
  civil:  ['行测', '申论', '省考', '面试', '事业编'],
  teach:  ['笔试', '面试', '教招'],
  police: ['公安招警'],
  art:    ['艺术设计']
};
function subRank(cat, sub) {
  const arr = SUB_ORDER[cat] || [];
  const i = arr.indexOf(sub);
  return i < 0 ? 50 : i;
}

/* 同义词：只有「查询里包含左侧词」才展开成右侧词，避免搜「六级」把四级、专八一起带出来 */
var SEARCH_ALIAS = {
  '四六级': ['四六级', 'cet'],
  '四级':   ['四级', 'cet4'],
  '六级':   ['六级', 'cet6'],
  '专四':   ['专四', 'tem4'],
  '专八':   ['专八', 'tem8'],
  '考研':   ['考研', 'kaoyan'],
  '法考':   ['法考', '法律职业资格'],
  '教资':   ['教资', '教师资格'],
  '考公':   ['考公', '公务员', '国考', '省考'],
  'CPA':    ['cpa', '注会', '注册会计师'],
  '雅思':   ['雅思', 'ielts'],
  '托福':   ['托福', 'toefl'],
  '计算机二级': ['计算机二级', 'ncre'],
  '高数':   ['高数', '高等数学'],
  '线代':   ['线代', '线性代数'],
  '概率':   ['概率', '概率论'],
  '大物':   ['大物', '大学物理']
};

/* 分类别名：只给「一整类都是同一场考试」的分类开整类命中。
   语言类、求职类、技能类内容太杂，不走整类，靠标题关键词精准匹配。 */
var CAT_ALIAS = {
  cet:    ['四六级', '四级', '六级', 'cet'],
  kaoyan: ['考研', '研究生入学'],
  fakao:  ['法考', '司法考试', '司考'],
  cert:   ['CPA', '注会', '注册会计师'],
  major:  ['专业课', '专业核心课'],
  paper:  ['论文'],
  civil:  ['考公', '国考', '省考', '事业编', '公务员'],
  teach:  ['教资', '教师资格', '教师招聘'],
  police: ['公安', '招警', '辅警', '警察'],
  art:    ['艺术', '美术']
};
function catsMatchingQuery(q) {
  const base = normText(q);
  if (!base || base.length < 2) return [];
  return Object.keys(CAT_ALIAS).filter(c =>
    CAT_ALIAS[c].some(a => {
      const na = normText(a);
      return base.indexOf(na) >= 0 || na.indexOf(base) >= 0;
    })
  );
}
function normText(t) {
  return String(t == null ? '' : t).toLowerCase().replace(/[\s\-_·・、，,。:：()（）【】\[\]/]/g, '');
}
function expandQuery(q) {
  const base = normText(q);
  if (!base) return [];
  const out = [base];
  Object.keys(SEARCH_ALIAS).forEach(k => {
    const nk = normText(k);
    if (!nk || base.indexOf(nk) < 0) return;
    SEARCH_ALIAS[k].forEach(v => {
      const nv = normText(v);
      if (nv && out.indexOf(nv) < 0) out.push(nv);
    });
  });
  // 搜专业类名（如「计算机类」）时，把该专业类下的专业名一并作为检索词
  if (base.length >= 3 && typeof PROFESSIONS !== 'undefined') {
    PROFESSIONS.gates.forEach(g => {
      g.subs.forEach(s => {
        const ns = normText(s.name);
        if (base.indexOf(ns) >= 0 || ns.indexOf(base) >= 0) {
          s.majors.slice(0, 10).forEach(m => {
            const nm = normText(m);
            if (nm && out.indexOf(nm) < 0) out.push(nm);
          });
        }
      });
    });
  }
  return out;
}
/* 关键词里混了「合集兜底：xxx」「精确：xxx」「已核验：xxx」这类溯源备注，
   直接拿来搜会串味（搜 CPA 出「基金从业」）。检索前先剥掉。 */
function cleanKeywords(k) {
  var s = String(k || '');
  s = s.replace(/(合集兜底|精确|已核验)\s*[:：][\s\S]*?(?=(合集兜底|精确|已核验)\s*[:：]|$)/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}
function itemCore(it) {
  // 同义词只在「标题 / 关键词 / 子类 / 人群 / 格式 / 来源」里匹配。
  // 刻意不含分类名和考试节点（节点都是「12月四六级」这种，会把同分类全带出来），
  // 避免搜「六级」既拉进四级资料又拉进专八。
  return normText([it.title, cleanKeywords(it.keywords), it.subcategory,
    (it.audience || []).join(' '), it.format, it.source].join(' '));
}
function itemHay(it) {
  return normText([it.title, it.keywords, it.subcategory, categoryName(it.category),
    (it.audience || []).join(' '), it.node, it.format, it.source].join(' '));
}
function matchQuery(it, q, terms) {
  if (!terms || !terms.length) return true;
  return terms.some(t => itemCore(it).indexOf(t) >= 0);
}

/* ---------- 统一排序：有链接优先 → 热度 → P0 优先 ---------- */
function sortItems(a, b) {
  const ha = (a.link || a.kouling) ? 1 : 0, hb = (b.link || b.kouling) ? 1 : 0;
  if (ha !== hb) return hb - ha;
  const pa = a.priority === 'P0' ? 2 : a.priority === 'P1' ? 1 : 0;
  const pb = b.priority === 'P0' ? 2 : b.priority === 'P1' ? 1 : 0;
  if ((b.hot || 0) !== (a.hot || 0)) return (b.hot || 0) - (a.hot || 0);
  return pb - pa;
}

/* ---------- 按「分类 → 子类」分组 ---------- */
function groupByCategory(list) {
  const map = {}, order = [];
  list.forEach(it => {
    const c = it.category;
    if (!map[c]) { map[c] = { cat: c, subs: {}, subOrder: [], count: 0 }; order.push(c); }
    const g = map[c];
    g.count += 1;
    const s = it.subcategory || '其他';
    if (!g.subs[s]) { g.subs[s] = []; g.subOrder.push(s); }
    g.subs[s].push(it);
  });
  order.sort((a, b) => categoryRank(a) - categoryRank(b));
  order.forEach(c => map[c].subOrder.sort((a, b) => subRank(c, a) - subRank(c, b)));
  return { map: map, order: order };
}

/* ---------- 近期精确节点（从当前月起，按真实日期排序） ---------- */
function getUpcomingExamDates(limit) {
  const now = new Date();
  const from = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-01';
  return (SITE_DATA.examDates || [])
    .filter(x => x.sort >= from)
    .sort((a, b) => a.sort.localeCompare(b.sort))
    .slice(0, limit || 12);
}

/* ---------- 热门检索资料（对外展示：节点近 + 优先级高的可复制资料） ---------- */
function getPopularItems(limit) {
  const now = currentMonth();
  return SITE_DATA.items
    .filter(it => it.link || it.kouling)
    .slice()
    .sort((a, b) => {
      const sa = (a.hot || 0) * 10 + (a.priority === 'P0' ? 30 : a.priority === 'P1' ? 15 : 5);
      const sb = (b.hot || 0) * 10 + (b.priority === 'P0' ? 30 : b.priority === 'P1' ? 15 : 5);
      return sb - sa;
    })
    .slice(0, limit || 10);
}

/* ---------- 标签 HTML ---------- */
function tagHTML(item) {
  const tags = [];
  tags.push('<span class="tag ' + (item.priority || '').toLowerCase() + '">' + (item.priority || 'P2') + '</span>');
  if (item.source === '自制') tags.push('<span class="tag self">自制</span>');
  if (item.risk === '高') tags.push('<span class="tag risk-high">高风险·需核验</span>');
  else if (item.risk === '中') tags.push('<span class="tag risk-mid">中风险</span>');
  if (!item.link && !item.kouling) tags.push('<span class="tag nolink">待补链接</span>');
  (item.audience || []).forEach(a => tags.push('<span class="tag">' + a + '</span>'));
  if (item.format) tags.push('<span class="tag">' + item.format + '</span>');
  return tags.join('');
}

/* ---------- 复制文本 ---------- */
function buildCopyText(item) {
  if (!item.link && !item.kouling) return null;
  let text = '【' + item.title + '】\n';
  if (item.kouling) text += '百度网盘口令：' + item.kouling + '\n';
  else {
    text += item.link + '\n';
    if (item.pwd) text += '提取码：' + item.pwd + '\n';
  }
  text += '资料来源于网络整理，如有侵权请联系我删除。';
  return text;
}

function copyText(text) {
  return new Promise((resolve, reject) => {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(resolve).catch(() => fallbackCopy(text, resolve, reject));
    } else fallbackCopy(text, resolve, reject);
  });
}
function fallbackCopy(text, resolve, reject) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try {
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    ok ? resolve() : reject(new Error('copy failed'));
  } catch (e) { document.body.removeChild(ta); reject(e); }
}

function showToast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 1800);
}

function bindCopyButtons(scope) {
  const root = scope || document;
  root.querySelectorAll('[data-copy-id]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const item = SITE_DATA.items.find(x => x.id === btn.getAttribute('data-copy-id'));
      if (!item) return;
      const text = buildCopyText(item);
      if (!text) { showToast('该资料尚未补链接'); return; }
      copyText(text).then(() => showToast('已复制：' + item.title.slice(0, 14)))
        .catch(() => showToast('复制失败，请手动复制'));
    });
  });
}

/* ---------- 导航高亮 ---------- */
function markActiveNav(page) {
  document.querySelectorAll('.nav a').forEach(a => {
    if (a.getAttribute('data-page') === page) a.classList.add('active');
  });
}

/* ---------- 红包访问闸门 ----------
   流程：进入网站 → 点「一键领取红包」（新标签打开淘宝闪购）→ 3-2-1 倒计时 → 自动进入。
   领过一次就不再拦：写入带时间戳的标记，多存储兜底（localStorage → sessionStorage → cookie），
   默认 24 小时内打开本站都不再弹（含新开标签、站内切换）。改时长调整 GATE_HOURS。
   链接配置在 SITE_DATA.meta.rewardUrl，换链接只改数据文件一处。 */
var GATE_HOURS = 24;
var GATE_KEY = 'xd_gate_ts';

function gateStamp() {
  var v = 0;
  try { var a = localStorage.getItem(GATE_KEY); if (a) v = parseInt(a, 10) || 0; } catch (e) {}
  if (!v) { try { var b = sessionStorage.getItem(GATE_KEY); if (b) v = parseInt(b, 10) || 0; } catch (e) {} }
  if (!v) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + GATE_KEY + '=(\\d+)'));
    if (m) v = parseInt(m[1], 10) || 0;
  }
  return v;
}
function gatePassed() {
  var t = gateStamp();
  return t > 0 && (Date.now() - t) < GATE_HOURS * 3600 * 1000;
}
function gateMark() {
  var t = String(Date.now());
  try { localStorage.setItem(GATE_KEY, t); } catch (e) {}
  try { sessionStorage.setItem(GATE_KEY, t); } catch (e) {}
  try { document.cookie = GATE_KEY + '=' + t + '; path=/; max-age=' + (60 * 60 * GATE_HOURS); } catch (e) {}
}

function initRewardGate() {
  if (gatePassed()) return;
  if (document.getElementById('rewardGate')) return;

  const url = (SITE_DATA.meta && SITE_DATA.meta.rewardUrl) || '';

  const mask = document.createElement('div');
  mask.id = 'rewardGate';
  mask.className = 'gate-mask';
  mask.innerHTML =
    '<div class="gate-card">' +
      '<div class="gate-icon">🧧</div>' +
      '<div class="gate-title">先领红包，再查资料</div>' +
      '<div class="gate-desc">本站资料免费检索、一键复制。点下面按钮领一张淘宝闪购红包，权当支持创作者。领一次就够，之后直接进站。</div>' +
      '<a class="btn primary gate-reward" id="gateRewardBtn" href="' + (url || '#') + '" target="_blank" rel="noopener">一键领取淘宝闪购红包</a>' +
      '<button class="btn gate-enter" id="gateEnterBtn" disabled>领完自动进入</button>' +
      '<div class="gate-count" id="gateCount" style="display:none">' +
        '<span class="gc-num" id="gateNum">3</span>' +
        '<span class="gc-tip">领券成功，即将进入</span>' +
      '</div>' +
      '<div class="gate-foot">资料来源于网络整理，如有侵权请联系我删除。</div>' +
    '</div>';
  document.body.appendChild(mask);
  document.body.style.overflow = 'hidden';

  const rewardBtn = document.getElementById('gateRewardBtn');
  const enterBtn = document.getElementById('gateEnterBtn');
  const countBox = document.getElementById('gateCount');
  const numEl = document.getElementById('gateNum');
  let claimed = false, timer = null;

  function finish() {
    gateMark();
    mask.style.display = 'none';
    document.body.style.overflow = '';
    clearInterval(timer);
  }

  function startCountdown() {
    countBox.style.display = 'block';
    let n = 3;
    numEl.textContent = n;
    clearInterval(timer);
    timer = setInterval(() => {
      n -= 1;
      if (n > 0) { numEl.textContent = n; return; }
      clearInterval(timer);
      finish();
    }, 1000);
  }

  // 未配置链接时直接放行，避免把访客挡在外面
  if (!url) {
    rewardBtn.style.display = 'none';
    enterBtn.disabled = false;
    enterBtn.textContent = '进入网站';
    enterBtn.addEventListener('click', finish);
    document.body.style.overflow = '';
    return;
  }

  // 点「领券」：立刻记下已领（防止倒计时中途刷新又被拦），同时开倒计时
  rewardBtn.addEventListener('click', () => {
    if (claimed) return;
    claimed = true;
    gateMark();
    rewardBtn.classList.add('done');
    rewardBtn.textContent = '红包页面已打开（可再点一次）';
    enterBtn.disabled = false;
    enterBtn.textContent = '立即进入 →';
    startCountdown();
  });

  enterBtn.addEventListener('click', () => {
    if (!claimed) { showToast('先点上面的按钮领一下红包'); return; }
    finish();
  });
}

/* ---------- 月历网格（首页与日历页共用） ----------
   conf: { grid, panel, title, prevBtn, nextBtn, todayBtn, maxLabels, compact }
   日期格子做法：7 列网格，有考试的日期标事项与三档颜色圆点，点日期出当天详情。 */
function createMonthCalendar(conf) {
  const grid = conf.grid;
  const panel = conf.panel;
  const titleEl = conf.title;
  const maxLabels = conf.maxLabels || 2;
  const lvClass = { '官方确定': 'ok', '待核验': 'warn', '我的推断': 'guess' };
  const week = ['日', '一', '二', '三', '四', '五', '六'];
  const now = new Date();
  let viewY = now.getFullYear(), viewM = now.getMonth() + 1;

  function keyOf(y, m, d) {
    return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  function nodesOn(y, m, d) {
    const k = keyOf(y, m, d);
    return (SITE_DATA.examDates || []).filter(x => x.sort === k);
  }

  function render() {
    if (titleEl) titleEl.textContent = viewY + ' 年 ' + viewM + ' 月';
    const first = new Date(viewY, viewM - 1, 1).getDay();
    const days = new Date(viewY, viewM, 0).getDate();
    const todayKey = keyOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
    let html = week.map(w => '<div class="cal-weekday">' + w + '</div>').join('');
    for (let i = 0; i < first; i++) html += '<div class="cal-cell empty"></div>';
    for (let d = 1; d <= days; d++) {
      const ns = nodesOn(viewY, viewM, d);
      const isToday = keyOf(viewY, viewM, d) === todayKey;
      // 格子里直接写事项名（允许换行），超出条数才折叠
      const labels = ns.slice(0, maxLabels).map(n =>
        '<div class="cal-ev ' + (lvClass[n.level] || 'guess') + '">' + n.name + '</div>').join('');
      const more = ns.length > maxLabels ? '<div class="cal-more">还有 ' + (ns.length - maxLabels) + ' 项</div>' : '';
      const tip = ns.map(n => n.name).join('；');
      html += '<div class="cal-cell' + (isToday ? ' today' : '') + (ns.length ? ' has-event' : '') +
        '" data-day="' + d + '"' + (tip ? ' title="' + tip.replace(/"/g, '') + '"' : '') + '>' +
        '<div class="cal-daynum">' + d + (isToday ? '<span class="td-badge">今天</span>' : '') + '</div>' +
        labels + more + '</div>';
    }
    grid.innerHTML = html;
    if (panel) panel.style.display = 'none';
  }

  function showDay(d) {
    if (!panel) return;
    const ns = nodesOn(viewY, viewM, d);
    if (!ns.length) { panel.style.display = 'none'; return; }
    panel.style.display = 'block';
    const body = ns.map(n =>
      '<div class="dp-item"><div class="dp-name">' + n.name + '</div>' +
      '<div class="dp-tags"><span class="tag">' + n.cat + '</span>' +
      '<span class="level ' + (lvClass[n.level] || 'guess') + '">' + n.level + '</span></div>' +
      '<div class="dp-note">' + (n.note || '') + '</div>' +
      '<div class="dp-act"><a class="btn mini primary" href="library.html?q=' + encodeURIComponent(n.name) + '">找资料</a>' +
      '<span class="dp-verify">核验：' + (n.verify || '—') + '</span></div></div>').join('');
    panel.innerHTML = '<div class="dp-title">' + viewY + '年' + viewM + '月' + d + '日 · 共 ' + ns.length + ' 项</div>' + body;
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  grid.addEventListener('click', (e) => {
    const cell = e.target.closest('.cal-cell[data-day]');
    if (cell) showDay(parseInt(cell.getAttribute('data-day'), 10));
  });
  if (conf.prevBtn) conf.prevBtn.addEventListener('click', () => {
    viewM--; if (viewM < 1) { viewM = 12; viewY--; } render();
  });
  if (conf.nextBtn) conf.nextBtn.addEventListener('click', () => {
    viewM++; if (viewM > 12) { viewM = 1; viewY++; } render();
  });
  if (conf.todayBtn) conf.todayBtn.addEventListener('click', () => {
    const t = new Date(); viewY = t.getFullYear(); viewM = t.getMonth() + 1; render();
  });

  render();
  return { render: render, showDay: showDay };
}

document.addEventListener('DOMContentLoaded', () => {
  const page = document.body.getAttribute('data-page') || '';
  markActiveNav(page);
  bindCopyButtons(document);
  initRewardGate();
});
