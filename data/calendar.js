/* ============================================================
   小沉淀资料库 · 日历事件数据（独立于 data/data.js）
   本文件不修改任何资料条目；日历与资料通过 paths 路径标识符关联。

   LAST_UPDATED: 2026-12-27
   MAINTENANCE:  2026-12-27 补 2 个后续节点（国考面试、考研复试）；期末周 paths 增补 skill（对齐猴博士等技能类期末资料）
   NEXT_REVIEW:  2027-01-10（检查 1/8 教资报名、国考出分与面试公告、考研出分预告）

   DATA_SOURCES（按类别列出每个日期的时间来源，维护者逐条核对）：
     考研      教育部《全国硕士研究生招生工作管理规定》/ 研招网 yz.chsi.com.cn
     四六级    中国教育考试网 cet-bm.neea.edu.cn / neea.edu.cn
     法考      司法部当年公告 moj.gov.cn
     考公      国家公务员局 / 各省人事考试网
     教资      中国教育考试网 ntce.neea.edu.cn / 各省教育考试院
     财会      中国注册会计师协会 cicpa.org.cn
     语言      JLPT 官网 / 高校外语专业教学测试办公室 / TOPIK / 德福 / DELE / CATTI 官方考期
     艺考      各省教育招生考试院 / 各高校招生简章
     公安      公安部 / 各省公安厅招警公告
     技能      各省教育厅 / 本校教务通知（计算机等级考试）
     学业      各校教务日历与校历（学期节点，区间事件，estimated）
     竞赛      各赛事官网：蓝桥杯 dasai.lanqiao.cn / 数学建模 mcm.edu.cn 等（pending）
     求职      各企业校招官网与公众号（区间事件，estimated）
     保研留学  各高校研究生院 / 教务通知（estimated）

   字段口径：
     date      ISO YYYY-MM-DD，一律取现有 examDates.sort；模糊展示文本放 dateLabel
     status    数据里统一写 'scheduled'，真实状态由渲染层 deriveStatus() 派生
     paths     必填数组（可为空），用于跳资料库；为空时隐藏「查看资料」
     confidence official=精确官方日期 / estimated=参考往年 / pending=待官方公告
     note      一句话行动建议；estimated 与 pending 必须写具体「盯哪个官网」
   ============================================================ */

var CALENDAR_META = {
  lastUpdated: '2026-12-27',
  nextReview: '2027-01-10',
  reviewNote: '检查 1/8 教资报名、国考出分与面试公告、考研出分预告',
  batch: '第一批 40 条 + 第二批 45 条 + 第三批 2 条，共 87 条（12 个月全覆盖）'
};

/* 路径标识符 → 资料库筛选参数。3.1 跳 library.html 时查此表生成 cat / sub。 */
var CALENDAR_PATHS = {
  'cet':                 { label:'四六级',            cat:'cet' },
  'cet/真题':            { label:'四六级·真题',        cat:'cet',    sub:'真题' },
  'cet/全套':            { label:'四六级·全套',        cat:'cet',    sub:'全套' },
  'kaoyan':              { label:'考研',              cat:'kaoyan' },
  'kaoyan/冲刺·政治':    { label:'考研·政治冲刺',      cat:'kaoyan', sub:'冲刺·政治' },
  'kaoyan/冲刺·408':     { label:'考研·408 冲刺',      cat:'kaoyan', sub:'冲刺·408' },
  'kaoyan/冲刺·数学':    { label:'考研·数学冲刺',      cat:'kaoyan', sub:'冲刺·数学' },
  'fakao':               { label:'法考',              cat:'fakao' },
  'cert':                { label:'金融财会证书',      cat:'cert' },
  'cert/CPA':            { label:'金融财会·CPA',       cat:'cert',   sub:'CPA' },
  'skill':               { label:'计算机技能',        cat:'skill' },
  'basic':               { label:'本科公共课',        cat:'basic' },
  'major':               { label:'专业核心课',        cat:'major' },
  'paper':               { label:'论文与学术',        cat:'paper' },
  'job':                 { label:'求职与考公',        cat:'job' },
  'job/考公':            { label:'求职·考公',          cat:'job',    sub:'考公' },
  'tool':                { label:'效率模板',          cat:'tool' },
  'lang':                { label:'语言',              cat:'lang' },
  'lang/专八':           { label:'语言·专八',          cat:'lang',   sub:'专八' },
  'lang/雅思':           { label:'语言·雅思',          cat:'lang',   sub:'雅思' },
  'civil':               { label:'考公',              cat:'civil' },
  'teach':               { label:'教资与教招',        cat:'teach' },
  'police':              { label:'公安',              cat:'police' },
  'art':                 { label:'艺术',              cat:'art' }
};

/* 扁平事件数组。新增事件只需 push 一条，渲染逻辑无需改动。 */
var CALENDAR_EVENTS = [
  { id:'2026-12-01-registration-cet-print', date:'2026-12-01', endDate:'2026-12-12', title:'四六级准考证打印开放', type:'registration', status:'scheduled', paths:['cet'], audience:['大一','大二','大三','大四'], confidence:'official', source:'中国教育考试网 cet-bm.neea.edu.cn', officialUrl:'https://www.neea.edu.cn/', note:'打印窗口开到 12/12 笔试当天，核对身份证、耳机与 2B 笔，电子版存手机备用。' },
  { id:'2026-12-01-exam-art-province', date:'2026-12-01', endDate:'2026-12-08', title:'艺术类省统考面试科目', type:'exam', status:'scheduled', paths:['art'], audience:['高三','大一'], confidence:'official', source:'山东省教育招生考试院等各省考试院', region:'各省不同', note:'山东 12/1—8、广西 12/4—11，先按本省公告确认自己那一档，别按邻省时间订行程。' },
  { id:'2026-12-01-exam-shengkao-zizhu', date:'2026-12-01', endDate:'2026-12-10', title:'自主命题省份省考笔试', type:'exam', status:'scheduled', paths:['civil'], audience:['大三','大四','研二','研三'], confidence:'estimated', source:'各省人事考试网', dateLabel:'2026-12 上旬', region:'各省不同', note:'江苏/浙江/广东/山东等自行命题省份按往年在 12 月上旬，今天查本省人事考试网公告，别套联考时间。' },
  { id:'2026-12-06-exam-jlpt', date:'2026-12-06', title:'JLPT 日本语能力测试（2026 第2次）', type:'exam', status:'scheduled', paths:['lang'], audience:['大一','大二','大三','大四'], confidence:'official', source:'JLPT 官网', note:'N1—N5 上午开考，确认考点是否只开 7 月或 12 月场，别跑错城市。' },
  { id:'2026-12-06-registration-art-school', date:'2026-12-06', endDate:'2027-04-30', title:'艺术类校考报名（多校陆续开放）', type:'registration', status:'scheduled', paths:['art'], audience:['高三','大一'], confidence:'pending', source:'各高校招生简章 / 阳光高考平台', note:'须先过省统考合格线，本月起逐个盯目标院校招生简章，校考集中在 2027 年 2—4 月。' },
  { id:'2026-12-08-registration-topik', date:'2026-12-08', endDate:'2026-12-14', title:'TOPIK 第110届报名', type:'registration', status:'scheduled', paths:['lang'], audience:['大一','大二','大三','大四'], confidence:'pending', source:'TOPIK 官网 / 教育部考试中心海外考试报名信息网', note:'窗口只有 7 天且各考点名额不同，今天上 TOPIK 官网与教育部考试中心海外考试报名信息网先注册账号，开放当天直接抢位。' },
  { id:'2026-12-10-registration-kaoyan-print', date:'2026-12-10', endDate:'2026-12-19', title:'考研准考证下载打印', type:'registration', status:'scheduled', paths:['kaoyan'], audience:['大三','大四'], confidence:'pending', source:'研招网 yz.chsi.com.cn', officialUrl:'https://yz.chsi.com.cn/', note:'考前十天左右开放，下载后立刻多打两份并存 PDF，别等考前一天系统拥堵。' },
  { id:'2026-12-12-exam-cet', date:'2026-12-12', title:'英语四六级笔试（CET4/CET6）', fullTitle:'2026 年下半年全国大学英语四、六级考试笔试', type:'exam', status:'scheduled', paths:['cet','cet/真题','cet/全套'], audience:['大一','大二','大三','大四'], confidence:'official', source:'中国教育考试网', officialUrl:'https://www.neea.edu.cn/', note:'四级 9:00—11:20、六级 15:00—17:25，提前 30 分钟到场试音，考完不对答案直接转期末。' },
  { id:'2026-12-19-exam-kaoyan', date:'2026-12-19', endDate:'2026-12-20', title:'2027 考研初试', fullTitle:'2027 年全国硕士研究生招生考试初试', type:'exam', status:'scheduled', paths:['kaoyan','kaoyan/冲刺·政治','kaoyan/冲刺·数学','kaoyan/冲刺·408'], audience:['大三','大四'], confidence:'official', source:'教育部《2027 年全国硕士研究生招生工作管理规定》', officialUrl:'https://www.moe.gov.cn/', note:'19 日上午政治/管理类综合、下午外语，20 日业务课；按两天分装文具，考后关注 2 月出分与 3 月国家线。' },
  { id:'2026-12-21-exam-ncre-province', date:'2026-12-21', endDate:'2026-12-26', title:'部分省份高校计算机等级考试', type:'exam', status:'scheduled', paths:['skill'], audience:['大一','大二','大三'], confidence:'pending', source:'各省教育厅 / 本校教务通知', region:'各省不同', note:'云南等地 12 月开考一级、二级 C/Java/Python，非全国统考，以本校教务通知为准。' },
  { id:'2026-12-26-semester-final', date:'2026-12-26', endDate:'2027-01-05', title:'高校期末考试周（多数院校）', type:'semester', status:'scheduled', paths:['basic','skill','tool'], audience:['大一','大二','大三','大四','研一','研二'], confidence:'estimated', source:'各校教务处官网 / 教务系统校历', note:'查本校教务处官网发布的校历排复习表，考研生如需缓考今天交申请，别拖到考前。' },
  { id:'2026-12-28-internship-qiuzhao', date:'2026-12-28', endDate:'2027-01-20', title:'秋招补录 / 次年春招预热', type:'internship', status:'scheduled', paths:['job'], audience:['大四','研二','研三'], confidence:'estimated', source:'各企业校招公众号', note:'补录岗位少但流程快，关注目标企业招聘公众号、别等官网更新，简历先按岗位改 3 版。' },
  { id:'2027-01-07-registration-testdaf', date:'2027-01-07', endDate:'2027-01-26', title:'德福 TestDaF 3月场报名', type:'registration', status:'scheduled', paths:['lang'], audience:['大二','大三','大四'], confidence:'pending', source:'教育部考试中心德福考试网 / testdaf.de', note:'对应 3/27 考试、5/8 出分，窗口 20 天，今天上教育部考试中心德福考试网确认考位再排复习。' },
  { id:'2027-01-08-registration-teach', date:'2027-01-08', endDate:'2027-01-14', title:'2027 上半年教资笔试报名', type:'registration', status:'scheduled', paths:['teach'], audience:['大二','大三','大四'], confidence:'estimated', source:'各省教育考试院 / 中国教育考试网 ntce.neea.edu.cn', officialUrl:'https://ntce.neea.edu.cn/', note:'参考往年 1 月上旬开放、窗口约一周，今天起每天看一次本省考试院公告，错过不补。' },
  { id:'2027-01-26-registration-liankao', date:'2027-01-26', endDate:'2027-01-31', title:'多省联考公告发布', type:'registration', status:'scheduled', paths:['civil','job/考公'], audience:['大三','大四','研二','研三'], confidence:'estimated', source:'各省人事考试网', region:'各省不同', note:'20 余省份统一命题但报名系统各自独立，公告出来先记本省报名起止，别只记笔试日。' },
  { id:'2027-01-01-result-guokao', date:'2027-01-01', endDate:'2027-01-31', title:'2027 国考笔试成绩查询', type:'result', status:'scheduled', paths:['civil','job/考公'], audience:['大四','研二','研三'], confidence:'pending', source:'国家公务员局 2027 国考公告', dateLabel:'2027-01（具体日待公布）', monthOnly:true, note:'官方只明确 1 月可查、具体日另行通知，盯国家公务员局官网，同时先备面试素材。' },
  { id:'2027-02-01-exam-guokao-interview', date:'2027-02-01', endDate:'2027-03-31', title:'2027 国考面试（各招录机关组织）', type:'exam', status:'scheduled', paths:['civil','job/考公'], audience:['大四','研二','研三'], confidence:'estimated', source:'国家公务员局 / 各招录机关面试公告', officialUrl:'https://www.scs.gov.cn/', note:'成绩公布后各机关陆续发面试公告，1—2 月就备结构化与无领导，今天先把面试题库过一遍、按岗位整理答题素材。' },
  { id:'2027-02-20-result-kaoyan', date:'2027-02-20', endDate:'2027-02-28', title:'考研初试成绩公布', type:'result', status:'scheduled', paths:['kaoyan'], audience:['大三','大四'], confidence:'estimated', source:'研招网 yz.chsi.com.cn / 各省教育考试院', officialUrl:'https://yz.chsi.com.cn/', dateLabel:'2027-02 中下旬', note:'参考往年 2 月下旬、各省不同，今天上研招网 yz.chsi.com.cn 与各省教育考试院查出分安排，提前存好准考证号，出分当天直接算排名。' },
  { id:'2027-02-28-semester-start', date:'2027-02-28', endDate:'2027-03-05', title:'春季开学周', type:'semester', status:'scheduled', paths:['tool'], audience:['大一','大二','大三','大四'], confidence:'estimated', source:'各校教务处官网 / 教务系统校历', note:'开学前查本校教务处官网的校历与补考通知，把本学期考试月抄进计划表。' },
  { id:'2027-03-07-exam-teach', date:'2027-03-07', title:'2027 上半年教资笔试', type:'exam', status:'scheduled', paths:['teach'], audience:['大二','大三','大四'], confidence:'estimated', source:'中国教育考试网 ntce.neea.edu.cn', officialUrl:'https://ntce.neea.edu.cn/', dateLabel:'2027-03 上旬', note:'2026 上半年为 3/7、2027 具体日待公告，本月只做整套真题限时练，别再铺新资料。' },
  { id:'2027-03-13-exam-shengkao', date:'2027-03-13', endDate:'2027-03-14', title:'多省联考笔试', type:'exam', status:'scheduled', paths:['civil','job/考公'], audience:['大三','大四','研二','研三'], confidence:'estimated', source:'各省人事考试网', note:'参考往年 3 月中旬周末、上午行测下午申论，今天上本省人事考试网确认是否参加联考并打印准考证。' },
  { id:'2027-03-15-registration-cet', date:'2027-03-15', endDate:'2027-03-31', title:'2027 上半年四六级报名', type:'registration', status:'scheduled', paths:['cet'], audience:['大一','大二','大三','大四'], confidence:'estimated', source:'中国教育考试网 cet-bm.neea.edu.cn', officialUrl:'https://www.neea.edu.cn/', note:'参考往年 3 月中下旬分批开放、窗口仅 7—10 天，从 2 月底起每天看一次本校教务处通知。' },
  { id:'2027-03-15-result-kaoyan-line', date:'2027-03-15', title:'考研国家线公布', type:'result', status:'scheduled', paths:['kaoyan'], audience:['大三','大四'], confidence:'estimated', source:'教育部 / 研招网', officialUrl:'https://yz.chsi.com.cn/', note:'参考往年 3 月中旬，出线当天同步看目标院校复试线，过线立刻联系导师并订复试材料。' },
  { id:'2027-03-20-exam-kaoyan-fushi', date:'2027-03-20', endDate:'2027-04-30', title:'2027 考研复试 / 调剂', type:'exam', status:'scheduled', paths:['kaoyan'], audience:['大四'], confidence:'estimated', source:'各招生单位研究生院官网 / 研招网', officialUrl:'https://yz.chsi.com.cn/', note:'国家线公布后各校自主划线，三月底至四月集中复试；今天先按目标院校研究生院官网往年复试细则备材料、练口语与专业课问答。' },
  { id:'2027-03-20-exam-tem8', date:'2027-03-20', title:'英语专业八级 TEM8', type:'exam', status:'scheduled', paths:['lang','lang/专八'], audience:['大四'], confidence:'official', source:'高校外语专业教学测试办公室', note:'8:30 开考、150 分钟，本周末只做整套限时模考，别再背新词。' },
  { id:'2027-03-01-exam-police', date:'2027-03-01', endDate:'2027-04-30', title:'公安院校公安专业联考', type:'exam', status:'scheduled', paths:['police'], audience:['大三','大四'], confidence:'estimated', source:'公安部 / 各省公安厅招警公告', region:'各省不同', note:'按往年在 3—4 月，招警与辅警各地时间不一，今天先确认本省公告口径再排体测。' },
  { id:'2027-04-01-registration-kaoyan-tiaoji', date:'2027-04-01', endDate:'2027-04-30', title:'考研调剂系统开放', type:'registration', status:'scheduled', paths:['kaoyan'], audience:['大三','大四'], confidence:'pending', source:'研招网调剂系统 yz.chsi.com.cn', officialUrl:'https://yz.chsi.com.cn/', dateLabel:'2027-04 下旬起', note:'具体开放日以研招网公告为准，本月先把 3 所备选院校的调剂办法存好，开放当天直接填。' },
  { id:'2027-04-15-registration-teach-interview', date:'2027-04-15', endDate:'2027-04-19', title:'教资面试报名', type:'registration', status:'scheduled', paths:['teach'], audience:['大二','大三','大四'], confidence:'estimated', source:'各省教育考试院 / 中国教育考试网', note:'笔试成绩公布后开放、窗口约 4 天，今天上中国教育考试网 ntce.neea.edu.cn 查本省报名公告，出分当天就去报名，别等短信提醒。' },
  { id:'2027-04-18-competition-lanqiao', date:'2027-04-18', title:'蓝桥杯省赛（比赛月）', type:'competition', status:'scheduled', paths:['skill','major'], audience:['大一','大二','大三'], confidence:'pending', source:'蓝桥杯大赛官网 dasai.lanqiao.cn', note:'以官方通知为准，赛前两周把常用算法模板打印成册，别在赛场现查。' },
  { id:'2027-05-15-semester-thesis', date:'2027-05-15', endDate:'2027-05-31', title:'毕业论文答辩季', type:'semester', status:'scheduled', paths:['paper'], audience:['大四','研二','研三'], confidence:'estimated', source:'各校教务通知', note:'参考往年 5 月中下旬，今天上本校教务处官网下载答辩模板，先跑一遍查重和格式，别等终稿才排目录。' },
  { id:'2027-05-16-exam-teach-interview', date:'2027-05-16', title:'教资面试考试', type:'exam', status:'scheduled', paths:['teach'], audience:['大二','大三','大四'], confidence:'estimated', source:'中国教育考试网 ntce.neea.edu.cn', note:'结构化问答＋试讲＋答辩，按往年在 5 月中旬，今天上中国教育考试网 ntce.neea.edu.cn 确认面试日，本周对着计时器练 3 轮完整试讲。' },
  { id:'2027-06-13-exam-tem4', date:'2027-06-13', title:'英语专业四级 TEM4', type:'exam', status:'scheduled', paths:['lang'], audience:['大二','大三'], confidence:'official', source:'高校外语专业教学测试办公室', note:'8:30 开考、130 分钟，考前一周固定听写节奏，别临时改作息。' },
  { id:'2027-06-27-exam-catti', date:'2027-06-27', endDate:'2027-06-28', title:'CATTI 翻译资格考试（口译/笔译）', type:'exam', status:'scheduled', paths:['lang'], audience:['大三','大四','研一','研二'], confidence:'pending', source:'中国外文局 CATTI 考评中心 catticenter.com', note:'口译 27 日、笔译 28 日，报名在 4 月中上旬，今天上 CATTI 考评中心官网 catticenter.com 确认自己报哪一类再练。' },
  { id:'2027-06-01-other-baoyan', date:'2027-06-01', endDate:'2027-08-31', title:'保研夏令营报名与参营', type:'other', status:'scheduled', paths:['major'], audience:['大三'], confidence:'estimated', source:'各高校研究生院 / 教务通知', note:'6—8 月各校陆续开营，本月把成绩单、排名证明和简历打包，看到通知当天就投。' },
  { id:'2027-07-01-exam-jlpt', date:'2027-07-01', endDate:'2027-07-31', title:'JLPT 2027 第1次', type:'exam', status:'scheduled', paths:['lang'], audience:['大一','大二','大三','大四'], confidence:'pending', source:'JLPT 官网 jlpt.jp', dateLabel:'2027-07（具体日待公布）', monthOnly:true, note:'官方只明确 7 月与 12 月各一次、具体日未公布，今天上 JLPT 官网 jlpt.jp 抢考位再排复习，别等日期出来才报名。' },
  { id:'2027-08-25-exam-cpa', date:'2027-08-25', endDate:'2027-08-31', title:'CPA 专业阶段考试', type:'exam', status:'scheduled', paths:['cert','cert/CPA'], audience:['大三','大四','研一','研二'], confidence:'pending', source:'中国注册会计师协会 cicpa.org.cn', officialUrl:'https://www.cicpa.org.cn/', dateLabel:'2027-08（具体日待公布）', note:'通常为 8 月下旬周末但当年公告未出，盯中注协报名系统，本月完成最后一轮真题模考。' },
  { id:'2027-09-01-internship-qiuzhao', date:'2027-09-01', endDate:'2027-10-31', title:'秋招正式批', type:'internship', status:'scheduled', paths:['job'], audience:['大四','研二','研三'], confidence:'estimated', source:'各企业校招官网与公众号', note:'9—10 月是投递高峰，今天上各企业校招官网与公众号按冲刺/稳妥/保底三档列 30 家企业，每天固定投 5 家别攒着。' },
  { id:'2027-09-12-exam-fakao', date:'2027-09-01', endDate:'2027-09-20', title:'法考客观题', type:'exam', status:'scheduled', paths:['fakao'], audience:['大三','大四'], confidence:'pending', source:'司法部当年公告 moj.gov.cn', officialUrl:'https://www.moj.gov.cn/', dateLabel:'2027-09（具体日待公布）', note:'官方通常在 9 月上中旬周末、具体日待公告，盯司法部公告并同步备 10 月主观题素材。' },
  { id:'2027-09-01-competition-shumo', date:'2027-09-01', endDate:'2027-09-30', title:'全国大学生数学建模竞赛', type:'competition', status:'scheduled', paths:['major','skill'], audience:['大二','大三'], confidence:'pending', source:'全国大学生数学建模竞赛官网 mcm.edu.cn', note:'以官方通知为准，赛前把论文模板和常用模型代码整理成一份，别比赛现写。' },
  { id:'2027-10-15-exam-fakao2', date:'2027-10-01', endDate:'2027-10-20', title:'法考主观题', type:'exam', status:'scheduled', paths:['fakao'], audience:['大三','大四'], confidence:'pending', source:'司法部当年公告 moj.gov.cn', officialUrl:'https://www.moj.gov.cn/', dateLabel:'2027-10（具体日待公布）', note:'客观题出分后立即转入主观题，按官方公告订机考模拟，别等成绩才动手。' },
  { id:'2027-10-01-registration-kaoyan', date:'2027-10-01', endDate:'2027-10-31', title:'2028 考研正式报名', type:'registration', status:'scheduled', paths:['kaoyan'], audience:['大三','大四'], confidence:'estimated', source:'研招网 yz.chsi.com.cn', officialUrl:'https://yz.chsi.com.cn/', note:'按往年 10 月开放，先在研招网填好学历学籍信息，报考点一开放就提交，别卡最后一天。' },
  { id:'2027-11-01-registration-kaoyan-confirm', date:'2027-11-01', endDate:'2027-11-15', title:'2028 考研网上确认', type:'registration', status:'scheduled', paths:['kaoyan'], audience:['大三','大四'], confidence:'estimated', source:'各报考点公告 / 研招网', officialUrl:'https://yz.chsi.com.cn/', note:'按往年 11 月上旬，各报考点要求不同，今天备好证件照与学历材料，通知出来当天上传。' },

  /* ---- 第二批 45 条（#41—#85）：补齐 12 个月密度、职业资格、学期、竞赛、求职、保研留学 ---- */
  { id:'2027-05-20-exam-cet-oral', date:'2027-05-20', title:'上半年四六级口试', type:'exam', status:'scheduled', paths:['cet'], audience:['大一','大二','大三','大四'], confidence:'estimated', source:'中国教育考试网 cet-bm.neea.edu.cn', officialUrl:'https://www.neea.edu.cn/', note:'口试与笔试分开报名，今天上中国教育考试网 cet-bm.neea.edu.cn 确认本省口试考点与报名状态，别漏报。' },
  { id:'2027-11-18-exam-cet-oral2', date:'2027-11-18', title:'下半年四六级口试', type:'exam', status:'scheduled', paths:['cet'], audience:['大一','大二','大三','大四'], confidence:'estimated', source:'中国教育考试网 cet-bm.neea.edu.cn / 本校教务处通知', officialUrl:'https://www.neea.edu.cn/', note:'先在中国教育考试网 cet-bm.neea.edu.cn 查口试报名，再按本校教务处通知确认考点，别只报了笔试。' },
  { id:'2027-05-01-exam-putonghua-may', date:'2027-05-01', endDate:'2027-05-31', title:'普通话水平测试（5 月批次）', type:'exam', status:'scheduled', paths:['lang'], audience:['大一','大二','大三','大四'], confidence:'pending', source:'国家普通话水平测试在线报名系统 bm.cltt.org / 各测试站', region:'各省不同', note:'各省批次不同，今天到国家普通话水平测试在线报名系统 bm.cltt.org 查本省测试站的 5 月场次再报名。' },
  { id:'2027-11-01-exam-putonghua-nov', date:'2027-11-01', endDate:'2027-11-30', title:'普通话水平测试（11 月批次）', type:'exam', status:'scheduled', paths:['lang'], audience:['大一','大二','大三','大四'], confidence:'pending', source:'国家普通话水平测试在线报名系统 bm.cltt.org / 各测试站', region:'各省不同', note:'教资认定要用普通话证，今天上国家普通话水平测试在线报名系统 bm.cltt.org 查本省 11 月测试站名额，别等认定前才考。' },
  { id:'2027-03-20-exam-ncre-spring', date:'2027-03-20', endDate:'2027-03-31', title:'上半年 NCRE 计算机等级考试', type:'exam', status:'scheduled', paths:['skill'], audience:['大一','大二','大三'], confidence:'estimated', source:'中国教育考试网 ncre.neea.edu.cn', officialUrl:'https://ncre.neea.edu.cn/', note:'按往年 3 月下旬开考、报名在前一年 12 月，今天上中国教育考试网 ncre.neea.edu.cn 确认本次考期，别只记考试日。' },
  { id:'2027-09-20-exam-ncre-autumn', date:'2027-09-20', endDate:'2027-09-30', title:'下半年 NCRE 计算机等级考试', type:'exam', status:'scheduled', paths:['skill'], audience:['大一','大二','大三'], confidence:'pending', source:'中国教育考试网 ncre.neea.edu.cn', officialUrl:'https://ncre.neea.edu.cn/', note:'以当次报名公告为准，今天上中国教育考试网 ncre.neea.edu.cn 查 9 月考期和开考级别。' },
  { id:'2027-01-01-exam-ielts-monthly', date:'2027-01-01', title:'雅思 / 托福本月有考试（月度提示）', type:'exam', status:'scheduled', paths:['lang/雅思'], audience:['大二','大三','大四'], confidence:'estimated', source:'雅思报名 ielts.neea.cn / 托福 toefl.neea.cn', dateLabel:'2027-01（本月有考试）', monthOnly:true, note:'考位按月放、由考生自选，今天上雅思报名官网 ielts.neea.cn 或托福官网 toefl.neea.cn 先抢 1—2 月考位再排复习。' },
  { id:'2027-04-01-exam-gre-monthly', date:'2027-04-01', title:'GRE / 托福本月有考试（月度提示）', type:'exam', status:'scheduled', paths:['lang'], audience:['大三','大四','研一'], confidence:'pending', source:'ETS 中国 / gre.neea.cn', dateLabel:'2027-04（本月有考试）', monthOnly:true, note:'以考点考位表为准，今天上 ETS 中国 GRE 报名官网 gre.neea.cn 查 4 月场次并按申请截止倒推订考位。' },
  { id:'2027-07-01-exam-ielts-monthly', date:'2027-07-01', title:'雅思 / 托福本月有考试（月度提示）', type:'exam', status:'scheduled', paths:['lang/雅思'], audience:['大二','大三','大四'], confidence:'estimated', source:'雅思报名 ielts.neea.cn / 托福 toefl.neea.cn', dateLabel:'2027-07（本月有考试）', monthOnly:true, note:'暑期考位紧，今天上雅思报名官网 ielts.neea.cn 或托福官网 toefl.neea.cn 提前 2 个月订位，别等出分才抢。' },
  { id:'2027-10-01-exam-ielts-monthly2', date:'2027-10-01', title:'雅思 / 托福本月有考试（月度提示）', type:'exam', status:'scheduled', paths:['lang/雅思'], audience:['大三','大四'], confidence:'estimated', source:'雅思报名 ielts.neea.cn / 托福 toefl.neea.cn', dateLabel:'2027-10（本月有考试）', monthOnly:true, note:'配合 12 月—1 月留学截止倒推，今天上雅思报名官网 ielts.neea.cn 确认 10 月考位与出分日是否赶得上。' },
  { id:'2027-05-15-exam-chuji-kuaiji', date:'2027-05-15', endDate:'2027-05-22', title:'初级会计资格考试', type:'exam', status:'scheduled', paths:['cert'], audience:['大一','大二','大三','大四'], confidence:'estimated', source:'全国会计资格评价网 kzp.mof.gov.cn', dateLabel:'2027-05 中旬', note:'参考往年 5 月中旬，今天上全国会计资格评价网 kzp.mof.gov.cn 确认当年考期与准考证打印时间。' },
  { id:'2027-11-05-exam-shuishi', date:'2027-11-05', endDate:'2027-11-12', title:'税务师职业资格考试', type:'exam', status:'scheduled', paths:['cert'], audience:['大三','大四','研一','研二'], confidence:'estimated', source:'中国注册税务师协会 cctaa.cn', dateLabel:'2027-11 上旬', note:'参考往年 11 月上旬，今天上中国注册税务师协会官网 cctaa.cn 查当年考试安排与报名补报通知。' },
  { id:'2027-09-05-exam-yijian', date:'2027-09-05', endDate:'2027-09-10', title:'一级建造师资格考试', type:'exam', status:'scheduled', paths:['major'], audience:['大四','研二','研三'], confidence:'estimated', source:'中国人事考试网 cpta.com.cn', dateLabel:'2027-09 上旬', note:'以当年度考试计划为准，今天上中国人事考试网 cpta.com.cn 查报名条件与工作年限口径再决定报不报。' },
  { id:'2027-05-25-exam-erjian', date:'2027-05-25', endDate:'2027-05-30', title:'二级建造师资格考试', type:'exam', status:'scheduled', paths:['major'], audience:['大四','研二','研三'], confidence:'estimated', source:'各省人事考试网', region:'各省不同', dateLabel:'2027-05 下旬', note:'各省时间不同，今天先查本省人事考试网公告确认是否机考与具体日，别套邻省时间。' },
  { id:'2027-08-20-exam-zhiye-yishi', date:'2027-08-20', endDate:'2027-08-31', title:'执业医师资格考试（综合笔试）', type:'exam', status:'scheduled', paths:['major'], audience:['大五','研二','研三'], confidence:'pending', source:'国家医学考试网 nmec.org.cn / 国家卫健委公告', dateLabel:'2027-08 下旬', note:'具体以卫健委公告为准，今天上国家医学考试网 nmec.org.cn 查当年笔试安排，别按往年日历订复习表。' },
  { id:'2027-05-10-exam-hushi', date:'2027-05-10', endDate:'2027-05-15', title:'护士执业资格考试', type:'exam', status:'scheduled', paths:['major'], audience:['大四','研一'], confidence:'pending', source:'中国卫生人才网 21wecan.com / 国家卫健委公告', dateLabel:'2027-05 上旬', note:'具体以卫健委公告为准，今天上中国卫生人才网 21wecan.com 确认当年考期与准考证打印。' },
  { id:'2027-04-01-registration-cpa', date:'2027-04-01', endDate:'2027-04-30', title:'CPA 专业阶段报名', type:'registration', status:'scheduled', paths:['cert/CPA'], audience:['大三','大四','研一','研二'], confidence:'estimated', source:'中国注册会计师协会 cicpa.org.cn', officialUrl:'https://www.cicpa.org.cn/', note:'报名与 8 月考试分开记，今天上中注协官网 cicpa.org.cn 确认报名窗口，先完成学历认证再填科目。' },
  { id:'2027-06-15-registration-fakao', date:'2027-06-15', endDate:'2027-06-30', title:'法考客观题报名', type:'registration', status:'scheduled', paths:['fakao'], audience:['大三','大四'], confidence:'estimated', source:'司法部 moj.gov.cn', officialUrl:'https://www.moj.gov.cn/', note:'按往年 6 月中下旬开放，今天上司法部官网 moj.gov.cn 看公告，先确认学历与放宽政策材料再报。' },
  { id:'2027-09-01-other-baoyan-yu', date:'2027-09-01', endDate:'2027-09-20', title:'保研预推免申请', type:'other', status:'scheduled', paths:['major'], audience:['大四'], confidence:'estimated', source:'各高校研究生院官网 / 教务通知', note:'夏令营没中的现在补投，今天逐个查目标院校研究生院官网的预推免通知，材料别重做。' },
  { id:'2027-09-28-other-baoyan-jiu', date:'2027-09-28', endDate:'2027-10-20', title:'推免服务系统开放（九推）', type:'other', status:'scheduled', paths:['major'], audience:['大四'], confidence:'estimated', source:'研招网推免系统 yz.chsi.com.cn/tm', officialUrl:'https://yz.chsi.com.cn/tm/', note:'开放当天就填志愿，今天上研招网推免系统 yz.chsi.com.cn/tm 确认开放时间，别等补录。' },
  { id:'2027-12-01-other-liuxue-deadline', date:'2027-12-01', endDate:'2028-01-31', title:'留学申请截止高峰', type:'other', status:'scheduled', paths:['major','lang/雅思'], audience:['大四','研三'], confidence:'estimated', source:'各校研究生院官网 / 申请系统', note:'12 月—1 月多数项目截止，本月上各校研究生院官网逐个核对 deadline，把成绩单和语言分寄齐，别卡最后一周。' },
  { id:'2027-03-01-other-liuxue-offer', date:'2027-03-01', endDate:'2027-04-30', title:'海外院校录取结果陆续发放', type:'other', status:'scheduled', paths:['major'], audience:['大四'], confidence:'estimated', source:'各校申请系统 / 研究生院官网', note:'出结果当天回复占位，今天把各校申请系统账号和研究生院官网通知页整理成一张表，别漏看邮件。' },
  { id:'2027-07-01-semester-summer-start', date:'2027-07-01', endDate:'2027-08-31', title:'暑假开始', type:'semester', status:'scheduled', paths:['tool'], audience:['大一','大二','大三'], confidence:'estimated', source:'各校教务处官网校历', note:'查本校教务处官网的校历把实习、竞赛和秋招提前批排进同一张表，别让三件事撞车。' },
  { id:'2027-08-25-semester-summer-end', date:'2027-08-25', endDate:'2027-09-05', title:'暑假结束 / 返校', type:'semester', status:'scheduled', paths:['tool'], audience:['大一','大二','大三','大四'], confidence:'estimated', source:'各校教务处官网校历 / 返校通知', note:'返校前上本校教务处官网确认补考与注册时间，顺手把秋招投递表更新一版。' },
  { id:'2027-01-15-semester-winter', date:'2027-01-15', endDate:'2027-02-25', title:'寒假', type:'semester', status:'scheduled', paths:['tool'], audience:['大一','大二','大三','大四'], confidence:'estimated', source:'各校教务处官网校历', note:'按本校教务处官网校历确定放假区间，考研出分前这段空窗先备复试材料而不是等成绩。' },
  { id:'2027-07-01-internship-qiuzhao-ti', date:'2027-07-01', endDate:'2027-08-15', title:'秋招提前批', type:'internship', status:'scheduled', paths:['job'], audience:['大四','研二','研三'], confidence:'estimated', source:'各企业校招官网与公众号', note:'提前批多免笔试，今天起每天刷目标企业校招官网与公众号，别等 9 月正式批才投。' },
  { id:'2027-03-01-internship-chunzhao', date:'2027-03-01', endDate:'2027-03-31', title:'春招启动', type:'internship', status:'scheduled', paths:['job'], audience:['大四','研二','研三'], confidence:'estimated', source:'各企业校招官网与公众号', note:'按秋招名单重投一遍更新版简历，今天把各企业校招官网的春招入口整理进投递表。' },
  { id:'2027-04-01-internship-chunzhao-peak', date:'2027-04-01', endDate:'2027-04-30', title:'春招笔面试高峰', type:'internship', status:'scheduled', paths:['job'], audience:['大四','研二','研三'], confidence:'estimated', source:'各企业校招官网与公众号', note:'把笔试题库按岗位分组限时刷，今天按各企业校招官网的面试通知排一张时间表，别撞场。' },
  { id:'2027-05-01-internship-chunzhao-end', date:'2027-05-01', endDate:'2027-05-31', title:'春招收尾', type:'internship', status:'scheduled', paths:['job'], audience:['大四','研二','研三'], confidence:'estimated', source:'各企业校招官网与公众号', note:'补录岗位流程快，今天起盯各企业校招公众号的补录推文，看到当天就投别攒着。' },
  { id:'2027-06-01-internship-sign', date:'2027-06-01', endDate:'2027-06-30', title:'签约 / 三方协议节点', type:'internship', status:'scheduled', paths:['job'], audience:['大四','研二','研三'], confidence:'estimated', source:'本校就业指导中心官网', note:'先上本校就业指导中心官网确认派遣与档案口径，再和 HR 签三方，别先签后查。' },
  { id:'2027-11-15-internship-qiuzhao-end', date:'2027-11-15', endDate:'2027-11-30', title:'秋招收尾', type:'internship', status:'scheduled', paths:['job'], audience:['大四','研二','研三'], confidence:'estimated', source:'各企业校招官网与公众号', note:'未落定的转春招预热，今天把各企业校招官网的补录与春招预告页存好，别空等。' },
  { id:'2027-10-01-internship-qiuzhao-bulu', date:'2027-10-01', endDate:'2027-10-31', title:'秋招补录', type:'internship', status:'scheduled', paths:['job'], audience:['大四','研二','研三'], confidence:'estimated', source:'各企业校招官网与公众号', note:'岗位少但流程快，今天起盯各企业校招公众号的补录信息，别等官网统一更新。' },
  { id:'2027-03-01-competition-tiaozhanbei', date:'2027-03-01', endDate:'2027-04-30', title:'挑战杯校赛 / 省赛', type:'competition', status:'scheduled', paths:['major'], audience:['大一','大二','大三'], confidence:'pending', source:'挑战杯官网 tiaozhanbei.net / 本校团委通知', note:'以官方通知为准，今天上挑战杯官网 tiaozhanbei.net 查赛道，先定指导老师再组队。' },
  { id:'2027-06-01-competition-hulianwang', date:'2027-06-01', endDate:'2027-06-30', title:'互联网+ 大赛报名截止', type:'competition', status:'scheduled', paths:['major'], audience:['大一','大二','大三','大四'], confidence:'pending', source:'全国大学生创业服务网 cy.ncss.cn', note:'以官方通知为准，今天上全国大学生创业服务网 cy.ncss.cn 确认截止日，商业计划书先成稿再报。' },
  { id:'2027-08-01-competition-dianzi', date:'2027-08-01', endDate:'2027-08-10', title:'全国大学生电子设计竞赛', type:'competition', status:'scheduled', paths:['major','skill'], audience:['大二','大三'], confidence:'pending', source:'全国大学生电子设计竞赛官网 / 本校教务处通知', note:'以官方通知为准，赛前上竞赛官网确认赛题方向与器件清单，提前调好仪器与板卡。' },
  { id:'2027-10-01-competition-waiyanshe', date:'2027-10-01', endDate:'2027-10-31', title:'外研社杯英语演讲 / 写作大赛', type:'competition', status:'scheduled', paths:['lang'], audience:['大一','大二','大三','大四'], confidence:'pending', source:'外研社杯官网 uchallenge.unipus.cn / 本校教务处通知', note:'以官方通知为准，校赛先在教务处报名，今天上外研社杯官网 uchallenge.unipus.cn 查赛题与校赛截止。' },
  { id:'2027-05-01-competition-shumo-xiao', date:'2027-05-01', endDate:'2027-05-31', title:'数学建模校赛 / 省赛选拔', type:'competition', status:'scheduled', paths:['major','skill'], audience:['大一','大二','大三'], confidence:'pending', source:'各校教务处官网 / 数学建模竞赛官网 mcm.edu.cn', note:'以官方通知为准，今天查本校教务处官网的选拔通知，先组队再练题别等人齐。' },
  { id:'2027-09-01-competition-hulianwang-guo', date:'2027-09-01', endDate:'2027-09-30', title:'互联网+ 国赛', type:'competition', status:'scheduled', paths:['major'], audience:['大二','大三','大四'], confidence:'pending', source:'全国大学生创业服务网 cy.ncss.cn', note:'以官方通知为准，今天上全国大学生创业服务网 cy.ncss.cn 确认国赛时间，路演稿提前定版。' },
  { id:'2027-06-20-semester-final-summer', date:'2027-06-20', endDate:'2027-06-30', title:'夏季期末考试周', type:'semester', status:'scheduled', paths:['basic','tool'], audience:['大一','大二','大三'], confidence:'estimated', source:'各校教务处官网校历', note:'查本校教务处官网校历排考试顺序，按学分高低分配复习时间，别平均用力。' },
  { id:'2027-02-25-semester-winter-end', date:'2027-02-25', endDate:'2027-02-28', title:'寒假结束 / 返校', type:'semester', status:'scheduled', paths:['tool'], audience:['大一','大二','大三','大四'], confidence:'estimated', source:'各校教务处官网校历 / 返校通知', note:'返校当天上本校教务处官网确认补考名单与注册时间，别错过补考报名。' },
  { id:'2027-09-01-semester-autumn-start', date:'2027-09-01', endDate:'2027-09-07', title:'秋季开学周', type:'semester', status:'scheduled', paths:['tool'], audience:['大一','大二','大三','大四'], confidence:'estimated', source:'各校教务处官网校历', note:'按本校教务处官网校历把秋招与期末考试月同时标进计划表，开学第一周就定好节奏。' },
  { id:'2027-05-01-internship-summer-apply', date:'2027-05-01', endDate:'2027-06-15', title:'暑期实习申请', type:'internship', status:'scheduled', paths:['job'], audience:['大三','研一','研二'], confidence:'estimated', source:'各企业校招官网 / 本校就业指导中心官网', note:'大三这段最值钱，今天上各企业校招官网与本校就业指导中心官网找实习岗，别等放暑假才投。' },
  { id:'2027-03-01-other-zhuanye', date:'2027-03-01', endDate:'2027-03-31', title:'转专业申请窗口', type:'other', status:'scheduled', paths:['major'], audience:['大一','大二'], confidence:'estimated', source:'本校教务处官网', note:'窗口通常只有几天，今天上本校教务处官网查转专业办法，先备成绩单与申请表。' },
  { id:'2027-04-01-other-fuxiu', date:'2027-04-01', endDate:'2027-04-30', title:'辅修 / 双学位报名', type:'other', status:'scheduled', paths:['major'], audience:['大一','大二','大三'], confidence:'estimated', source:'本校教务处官网', note:'今天上本校教务处官网查辅修通知，先确认与主修课程是否撞课再交申请。' },
  { id:'2027-10-01-other-jianzhuxue', date:'2027-10-01', endDate:'2027-10-31', title:'奖助学金评定', type:'other', status:'scheduled', paths:['tool'], audience:['大一','大二','大三','大四'], confidence:'estimated', source:'本校学生资助管理中心官网', note:'材料按通知清单一次交齐，今天上本校学生资助管理中心官网下载申请表，别等班级催。' }
];
