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
  return c ? '' : '';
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
  '大物':   ['大物', '大学物理'],
  '国考':   ['国考', '国家公务员'],
  '省考':   ['省考', '省公务员'],
  '事业编': ['事业编', '事业单位'],
  '肖四':   ['肖四', '肖4', '肖秀荣'],
  '肖八':   ['肖八', '肖8', '肖秀荣'],
  '小学':   ['小学', '小学生'],
  '初中':   ['初中'],
  '高中':   ['高中'],
  '大学':   ['大学'],
  '一年级': ['一年级'], '二年级': ['二年级'], '三年级': ['三年级'],
  '四年级': ['四年级'], '五年级': ['五年级'], '六年级': ['六年级'],
  '语文':   ['语文'], '数学':   ['数学'], '英语':   ['英语'],
  '物理':   ['物理'], '化学':   ['化学'], '生物':   ['生物'],
  '政治':   ['政治'], '历史':   ['历史'], '地理':   ['地理'],
  '不挂科': ['不挂科', '挂科'],
  '马原':   ['马原', '马理论', '马克思主义'],
  '毛概':   ['毛概', '毛中特', '毛泽东思想'],
  '近代史': ['近代史', '史纲', '近现代史'],
  '思修':   ['思修', '思想道德'],
  '思政':   ['思政', '思想政治']
};

/* 口语里多打的虚词：匹配前先摘掉（仍保留原查询用于显示），
   例如「雅思考试真题」→「雅思真题」，避免因多打「考试」两字落空。 */
var SEARCH_FILLERS = ['考试', '资料', '免费', '电子版', '高清', '下载', '最新', '完整版', '大全', '资源'];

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
/* 关键词前的三种溯源标签要分开对待：
   「已核验」「精确」后面是这份资料自己的内容清单 → 去掉标签、保留正文；
   「合集兜底」指的是借用的公共合集，并不代表本条目的内容（数据里有把
   考研英语词汇书兜底到数学合集的情况），整段剔除，避免串味。 */
function cleanKeywords(k) {
  var s = String(k == null ? '' : k);
  s = s.replace(/合集兜底\s*[:：][\s\S]*?(?=(合集兜底|精确|已核验)\s*[:：]|$)/g, ' ');
  s = s.replace(/(已核验|精确)\s*[:：]/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}
/* 检索文本统一小写去标点：标题 + 关键词正文 + 子类 + 人群 + 格式 + 来源 + 节点。
   刻意不含分类名（搜「六级」会把整类带出来靠 CAT_ALIAS 单独处理）。 */
function searchText(it) {
  if (it.__st != null) return it.__st;
  it.__st = normText([it.title, cleanKeywords(it.keywords), it.subcategory,
    (it.audience || []).join(' '), it.format, it.source, it.node].join(' '));
  return it.__st;
}
function itemCore(it) { return searchText(it); }
function itemHay(it) {
  return normText([it.title, it.keywords, it.subcategory, categoryName(it.category),
    (it.audience || []).join(' '), it.node, it.format, it.source].join(' '));
}

/* ---------- 三级递进检索 ----------
   第 1 级 整句命中：整串出现在标题(100) / 任意字段(85)
   第 2 级 分词命中：按空格拆词，每个词都要有落点——正文整词、同义词或分类别名(60+)
   第 3 级 近似命中：前两级都没结果时才用，按二字片段覆盖率打分(30–55)
   第 3 级只在严格结果为空时启用，日常查询的精度不受影响。 */
function expandToken(tok) {
  var out = [tok];
  Object.keys(SEARCH_ALIAS).forEach(function (k) {
    if (normText(k) !== tok) return;
    SEARCH_ALIAS[k].forEach(function (v) {
      var nv = normText(v);
      if (nv && out.indexOf(nv) < 0) out.push(nv);
    });
  });
  return out;
}
var _catAliasIdx = null;
function catAliasIndex() {
  if (_catAliasIdx) return _catAliasIdx;
  var idx = {};
  Object.keys(CAT_ALIAS).forEach(function (cat) {
    CAT_ALIAS[cat].forEach(function (a) {
      var na = normText(a);
      if (!na) return;
      if (!idx[na]) idx[na] = [];
      if (idx[na].indexOf(cat) < 0) idx[na].push(cat);
    });
  });
  _catAliasIdx = idx;
  return idx;
}
var _aliasKeys = null;
function aliasKeys() {
  if (_aliasKeys) return _aliasKeys;
  var ks = Object.keys(SEARCH_ALIAS).map(normText).filter(Boolean);
  ks.sort(function (a, b) { return b.length - a.length; });
  _aliasKeys = ks;
  return ks;
}
/* 按同义词表把连写的词拆开：「四级真题」→ 四级｜真题，「雅思真题」→ 雅思｜真题。
   拆开后每个词各自找落点（可走分类别名），比整串当一词匹配宽松得多。 */
function splitByAlias(s) {
  var keys = aliasKeys(), out = [], buf = '', i = 0;
  while (i < s.length) {
    var hit = null;
    for (var k = 0; k < keys.length; k++) {
      if (s.substr(i, keys[k].length) === keys[k]) { hit = keys[k]; break; }
    }
    if (hit) {
      if (buf) { out.push(buf); buf = ''; }
      out.push(hit);
      i += hit.length;
    } else {
      buf += s.charAt(i); i++;
    }
  }
  if (buf) out.push(buf);
  return out;
}
var _qCache = { key: null, val: null };
function parseQuery(str) {
  var aliasIdx = catAliasIndex();
  var seen = {}, toks = [];
  function addToken(t) {
    if (!t || seen[t]) return;
    seen[t] = 1;
    toks.push({ t: t, alts: expandToken(t), cats: aliasIdx[t] || null });
  }
  String(str || '').split(/[\s,，、;；:：|/\\+]+/).forEach(function (raw) {
    var t = normText(raw);
    if (!t) return;
    var parts = splitByAlias(t);
    if (parts.length <= 1) { addToken(t); return; }
    parts.forEach(function (p) { if (p.length > 1) addToken(p); });
  });
  return { whole: normText(str), toks: toks };
}
/* 日期不是资料特征：「2024年6月六级」这类带年月的查询先按原句搜，
   搜不到再把年月摘掉兜底（六级 → 整类），避免因为一个年月把结果清空。 */
function stripDateWords(q) {
  return String(q || '')
    .replace(/\d{4}\s*年/g, ' ')
    .replace(/\d{4}(?=\D|$)/g, ' ')
    .replace(/\d{1,2}\s*月/g, ' ')
    .replace(/\d{1,2}\s*日/g, ' ')
    .trim();
}
function searchQuery(q) {
  var key = String(q == null ? '' : q);
  if (_qCache.key === key) return _qCache.val;
  var stripped = key;
  SEARCH_FILLERS.forEach(function (f) { stripped = stripped.split(f).join(' '); });
  if (!normText(stripped)) stripped = key;   // 整句都是虚词时退回原句
  var val = parseQuery(stripped);
  var dless = stripDateWords(stripped);
  if (normText(dless) && normText(dless) !== val.whole) {
    var alt = parseQuery(dless);
    if (alt.whole && alt.whole !== val.whole) val.alt = alt;
  }
  _qCache = { key: key, val: val };
  return val;
}
/* 二字片段覆盖率。没命中的相邻片段只有满足「孤立的单字接缝」才算桥接，不扣分：
   ① 两头字符都被别的命中片段盖住；② 与它相邻的片段都命中了（连续两段以上没命中就是缺词）；
   ③ 两端都是汉字（数字、字母片段一律不放行，避免「2026」这类年份把不相关条目捞进来）。
   这样「国考+面试」之间断开的「考面」不扣分，而「四级真题2026」里缺掉的「四级」仍然扣分。 */
var RE_CJK = /[\u4e00-\u9fa5]/;
/* 二字片段覆盖率，按稀有度加权：同一个片段在越少条目里出现，权重越高。
   这样「四级真题2026」里缺掉的高权重「四级」会显著拉低分数，
   而「2026」这种满地都有的数字片段权重很低，不会把无关条目捞进来。 */
var _gramDf = null;
function gramDf() {
  if (_gramDf) return _gramDf;
  var df = Object.create(null);
  SITE_DATA.items.forEach(function (it) {
    var st = searchText(it), seen = Object.create(null);
    for (var i = 0; i < st.length - 1; i++) {
      var g = st.substr(i, 2);
      if (seen[g]) continue;
      seen[g] = 1;
      df[g] = (df[g] || 0) + 1;
    }
  });
  _gramDf = df;
  return df;
}
function gramCover(text, token) {
  var n = token.length - 1;
  if (n < 1) return 0;
  var df = gramDf(), N = SITE_DATA.items.length;
  var hit = [], covered = {}, i, g, wt;
  var wTotal = 0, wHit = 0;
  for (i = 0; i < n; i++) {
    g = token.substr(i, 2);
    wt = Math.log(1 + N / ((df[g] || 0) + 1));
    wTotal += wt;
    if (text.indexOf(g) >= 0) {
      hit[i] = 1;
      covered[token.charAt(i)] = 1;
      covered[token.charAt(i + 1)] = 1;
    }
  }
  for (i = 0; i < n; i++) {
    g = token.substr(i, 2);
    wt = Math.log(1 + N / ((df[g] || 0) + 1));
    if (hit[i]) { wHit += wt; continue; }
    var c1 = token.charAt(i), c2 = token.charAt(i + 1);
    var prevHit = i === 0 ? true : !!hit[i - 1];
    var nextHit = i === n - 1 ? true : !!hit[i + 1];
    if (prevHit && nextHit && covered[c1] && covered[c2] && RE_CJK.test(c1) && RE_CJK.test(c2)) wHit += wt;
  }
  return wTotal ? wHit / wTotal : 0;
}
function computeScore(it, q) {
  var sq = searchQuery(q);
  if (!sq.whole) return 100;
  var sc = scoreFor(it, sq);
  if (sq.alt) {
    var alt = scoreFor(it, sq.alt);
    if (alt > sc) sc = alt;
  }
  return sc;
}
function scoreFor(it, sq) {
  var title = normText(it.title), st = searchText(it);
  if (title.indexOf(sq.whole) >= 0) return 100;
  if (st.indexOf(sq.whole) >= 0) return 85;

  var allOk = true, anyFuzzy = false, titleHits = 0, covSum = 0;
  for (var i = 0; i < sq.toks.length; i++) {
    var tk = sq.toks[i], hit = false;
    for (var j = 0; j < tk.alts.length; j++) {
      if (st.indexOf(tk.alts[j]) >= 0) { hit = true; break; }
    }
    if (!hit && tk.cats && tk.cats.indexOf(it.category) >= 0) hit = true;
    if (!hit) {
      if (tk.t.length >= 2) {
        var cov = gramCover(st, tk.t);
        if (cov >= 0.7) { hit = true; anyFuzzy = true; covSum += cov; }
      }
      if (!hit) { allOk = false; break; }
    }
    if (title.indexOf(tk.t) >= 0) titleHits++;
  }
  if (allOk) {
    if (!anyFuzzy) return 60 + Math.min(8, titleHits * 2);
    return 40 + Math.round(Math.min(1, covSum / sq.toks.length) * 15);
  }
  if (sq.whole.length >= 3) {
    var c = gramCover(st, sq.whole);
    if (c >= 0.6) return Math.round(c * 50);
  }
  return 0;
}
function searchScore(it, q) {
  if (it.__sq === q) return it.__sc;
  var v = computeScore(it, q);
  it.__sq = q; it.__sc = v;
  return v;
}
function matchQuery(it, q, terms) {
  return searchScore(it, q) >= 60;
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

/* ---------- 展示层查重：有全套合集就不再铺同范围拆条 ----------
   规则只写在展示层，不改动 data/data.js 任何条目；
   每条规则声明某个 bundle 覆盖的分类/子类，拆条与重复合集一并隐藏。 */
var BUNDLE_RULES = [
  { id: 'res-003', cover: [{ cat: 'cet' }] },                         // 四六级全套覆盖整个四六级
  { id: 'res-016', cover: [{ cat: 'lang', sub: '专八' }] },            // 专八全套覆盖专八拆条
  { id: 'res-008', cover: [{ cat: 'cert', sub: 'CPA' }] },             // CPA 全科（保留热度高的一份）
  { id: 'res-009', cover: [{ cat: 'cert', sub: 'CPA' }] },             // CPA 总合集：与上面重复，隐藏
  { id: 'res-015', cover: [{ cat: 'fakao', sub: '笔记' }] },
  { id: 'res-017', cover: [{ cat: 'job', sub: '考公' }] },
  { id: 'pol-01',  cover: [{ cat: 'police', sub: '公安招警' }] },
  { id: 'res-005', cover: [{ cat: 'kaoyan', sub: '冲刺·政治' }] }
];
function ruleOf(id) {
  for (var i = 0; i < BUNDLE_RULES.length; i++) if (BUNDLE_RULES[i].id === id) return BUNDLE_RULES[i];
  return null;
}
function sameCover(a, b) {
  if (!a || !b || a.cover.length !== b.cover.length) return false;
  return a.cover.every(function (c) {
    return b.cover.some(function (m) { return m.cat === c.cat && (m.sub || '') === (c.sub || ''); });
  });
}
/* 判断一条资料是否应被全集取代：
   普通拆条 → 被任一 bundle 覆盖即隐藏；
   bundle 自身 → 仅当同范围有更热的另一份 bundle 时隐藏（保留一份）。 */
function isSupersededByBundle(it) {
  var all = (typeof SITE_DATA !== 'undefined' && SITE_DATA.items) || [];
  if (it.bundle) {
    var mine = ruleOf(it.id);
    if (!mine) return false;
    return all.some(function (b) {
      if (b === it || !b.bundle) return false;
      return sameCover(mine, ruleOf(b.id)) && (b.hot || 0) > (it.hot || 0);
    });
  }
  return all.some(function (b) {
    if (!b.bundle) return false;
    var rule = ruleOf(b.id);
    if (!rule) return false;
    return rule.cover.some(function (c) {
      return c.cat === it.category && (!c.sub || c.sub === it.subcategory);
    });
  });
}
window.isSupersededByBundle = isSupersededByBundle;
/* 判断某份 bundle 是否覆盖某条资料（供检索结果集内实时去重） */
function bundleCovers(bundle, it) {
  if (!bundle || !bundle.bundle || !it || it.bundle) return false;
  var rule = ruleOf(bundle.id);
  if (!rule) return false;
  return rule.cover.some(function (c) {
    return c.cat === it.category && (!c.sub || c.sub === it.subcategory);
  });
}
window.bundleCovers = bundleCovers;

/* ---------- 非阻断领券条（决策 2A：日历第一、无前置拦截） ----------
   旧版是全屏遮罩 + 3-2-1 倒计时，会拦住日历首屏，已废弃。
   现在只在页面底部（页脚之前、普通文档流）放一条轻量提示条：
   不遮挡内容、不锁 body、不倒计时、不要求任何前置动作，点 × 可关闭。
   文案沿用老板自写版；换成「领券才能使用」这类限制语是禁止的（9.3）。
   链接仍配置在 SITE_DATA.meta.rewardUrl，换链接只改数据文件一处。 */
var GATE_HOURS = 24;
var GATE_KEY = 'xd_gate_ts';
var BAR_KEY = 'xd_reward_bar_closed';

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
  var url = (SITE_DATA.meta && SITE_DATA.meta.rewardUrl) || '';
  if (!url || document.getElementById('rewardBar')) return;
  /* 首页搜索框下方已有同文案提示条，页脚前不再重复插入 */
  if (document.querySelector('.hero-note')) return;
  var closed = false;
  try { closed = localStorage.getItem(BAR_KEY) === '1'; } catch (e) {}
  if (closed) return;

  var bar = document.createElement('div');
  bar.id = 'rewardBar';
  bar.className = 'reward-bar';
  bar.innerHTML =
      '<div class="rb-text">资料收集不易，平时打车外卖可以菜单栏日常红包领券，权当支持创作者。</div>'
    + '<a class="btn primary rb-btn" id="rewardBarBtn" href="' + url + '" target="_blank" rel="noopener">领券 ↗</a>'
    + '<button class="rb-close" id="rewardBarClose" type="button" aria-label="关闭领券提示">×</button>';
  var footer = document.querySelector('.site-footer');
  if (footer && footer.parentNode) footer.parentNode.insertBefore(bar, footer);
  else document.body.appendChild(bar);

  document.getElementById('rewardBarBtn').addEventListener('click', function () { gateMark(); });
  document.getElementById('rewardBarClose').addEventListener('click', function () {
    try { localStorage.setItem(BAR_KEY, '1'); } catch (e) {}
    bar.style.display = 'none';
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
