const $ = id => document.getElementById(id);
const el = (tag, props={}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k!==null && k!==undefined && k!==false)); return n; };
const key = () => sessionStorage.getItem('studyKey') || localStorage.getItem('studyKey') || '';
async function api(path, body) {
  const response = await fetch('/api/'+path, {
    method: body===undefined?'GET':'POST',
    headers: {Authorization:'Bearer '+key(),'Content-Type':'application/json'},
    body: body===undefined?undefined:JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
const put = (node, ...kids) => node.replaceChildren(...kids.filter(k => k!==null && k!==undefined && k!==false));
const say = t => { $('status').textContent = t || ''; };
const btn = (text, fn, cls='') => { const b = el('button',{textContent:text, className:cls}); b.onclick = fn; return b; };
const shuffle = a => { a = [...a]; for (let i=a.length-1;i>0;i--) { const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]] = [a[j],a[i]]; } return a; };
const pad = n => String(n).padStart(2, '0');
const img = q => '/chem/'+q.y+'-'+pad(q.n)+'.png';

/* ---------- 資料（進度與作答沿用生物的雲端表，代號加 chem| 與 C 前綴） ---------- */
let D = null, prog = new Map(), last = new Map(), loaded = false;
const PK = c => 'chem|'+c;
const T = c => D.tmap.get(c);
const byTopic = c => D.questions.filter(q => q.c===c);
const QZ = ['','一','二','三','四','五','六','七','八','九','十','十一','十二','十三','十四','十五','十六','十七','十八','十九','二十'];
const qlab = q => q.quiz ? '隨堂'+q.quiz+'-'+q.n : q.y+'-'+q.n;
const yname = q => q.quiz ? '李鉌隨堂測驗（'+QZ[q.quiz]+'）第 '+q.n+' 題'+(q.src && q.src!=='—' ? '・原題 '+q.src : '') : q.y+' 年第 '+q.n+' 題';
async function load() {
  if (!D) {
    D = await (await fetch('/chem-data.json')).json();
    D.notes = await (await fetch('/chem-notes.json')).json();
    D.quiz = await (await fetch('/chem-quiz.json')).json();
    D.tmap = new Map(D.topics.map(([c, part, name, book]) => [c, {c, part, book, u:book.split(' ')[1], name:book.split(' ')[1]+' '+name}]));
    D.byId = new Map(D.questions.concat(D.quiz.questions).map(q => [q.id, q]));
    D.qrep = new Map();
    for (const [n, ids] of D.repeats) for (const i of ids) { if (!D.qrep.has(i)) D.qrep.set(i, []); D.qrep.get(i).push(n); }
    D.nrx = D.nr.r.map(([n, name, how, what, ex, note, inT, ch]) => { const qs = [...new Set(ex.map(([i]) => i))]; return {n, name, how, what, ex, note, inT, ch, k:'nr|'+n, qs, cnt:qs.length, ys:[...new Set(qs.map(i => +i.slice(0, 3)))].sort((a, b) => a-b)}; });
    D.nrn = new Map(D.nrx.map(r => [r.n, r]));
    D.fam = D.nr.fam.map(([k, label, expl, ns, ex, cx]) => ({k, label, expl, ns, ex, cx}));
    D.cyears = new Map(D.con.map(([n, ids]) => [n, [...new Set(ids.map(i => +i.slice(1, 4)))].sort((a, b) => a-b)]));
  }
  if (!loaded) {
    const st = await api('bio/state');
    prog = new Map(st.progress.filter(p => (p.sub.startsWith('chem|') || p.sub.startsWith('nr|'))).map(p => [p.sub, p]));
    last = new Map(st.last.filter(a => a.qid[0]==='C').map(a => [a.qid, a]));
    loaded = true;
  }
}
const grade = (q, L) => !q.a ? null : q.a==='*' ? true : (!!L && q.a.includes(L));
const ansText = a => a==='*' ? '送分（全部給分）' : a.split('').join(' 或 ');

/* ---------- 切換 ---------- */
let ctab = 'plan';
window.addEventListener('subject', e => { if (e.detail==='chem') cshow(ctab); });
$('ctabs').onclick = e => { const b = e.target.closest('button'); if (b) cshow(b.dataset.c); };
async function cshow(t) {
  ctab = t;
  for (const b of $('ctabs').children) b.classList.toggle('on', b.dataset.c===t);
  for (const x of ['plan','note','drill','wrong','nr','rule']) $('c-'+x).hidden = x!==t;
  try {
    say('載入中…'); await load(); say('');
    if (t==='plan') renderPlan();
    if (t==='drill') renderDrill();
    if (t==='wrong') renderWrong();
    if (t==='rule') renderRule();
    if (t==='nr') renderNR();
    if (t==='note') renderNote();
  } catch (error) { say(error.message); }
}

/* ---------- 計畫 ---------- */
function weekRange(w) {
  const yr = m => m>=7 ? 2026 : 2027;
  const [m1,d1] = w.from.split('/').map(Number), [m2,d2] = w.to.split('/').map(Number);
  return [new Date(yr(m1), m1-1, d1), new Date(yr(m2), m2-1, d2, 23, 59, 59)];
}
const currentWeek = () => (D.weeks.find(w => weekRange(w)[1] >= new Date()) || D.weeks[D.weeks.length-1]).w;
async function saveProg(c, field, value, input) {
  const k = PK(c), p = {...(prog.get(k) || {sub:k, rd:0, done:0})};
  p[field] = value ? 1 : 0;
  try { await api('bio/progress', {sub:k, rd:p.rd, done:p.done}); prog.set(k, p); renderPlanHead(); input.closest('.bsub')?.classList.toggle('ok', !!(p.rd && p.done)); }
  catch (error) { input.checked = !value; say(error.message); }
}
function topicRow(c) {
  const t = T(c), p = prog.get(PK(c)) || {rd:0, done:0}, qs = byTopic(c);
  const at = qs.filter(q => last.has(q.id)), ok = at.filter(q => last.get(q.id).correct);
  const cb = (label, field) => { const i = el('input',{type:'checkbox', checked:!!p[field]}); i.onchange = () => saveProg(c, field, i.checked, i); return el('label',{className:'chk'}, i, label); };
  return el('div',{className:'bsub'+(p.rd && p.done ? ' ok' : '')},
    el('div',{}, el('strong',{textContent:t.name}), el('small',{className:'muted', textContent:' '+t.part+' · 歷屆 '+qs.length+' 題 · 已做 '+at.length+(at.length ? '（對 '+ok.length+'）' : '')})),
    el('div',{className:'chks'}, cb('讀完','rd'), cb('寫完','done'), btn('刷題', () => startPractice(qs, t.name), 'secondary'), (n => n ? btn('人名 '+n, () => openNR('ch:'+c), 'secondary') : null)(D.nrx.filter(r => r.ch===c).length)));
}
function renderPlanHead() {
  const all = D.weeks.flatMap(w => w.g.concat(w.o));
  const rd = all.filter(c => prog.get(PK(c))?.rd).length, dn = all.filter(c => prog.get(PK(c))?.done).length;
  const done = D.questions.filter(q => last.has(q.id));
  put($('cplanHead'), el('div',{className:'stats'},
    el('div',{}, el('strong',{textContent:rd+'/'+all.length}), '單元讀完'),
    el('div',{}, el('strong',{textContent:dn+'/'+all.length}), '單元寫完'),
    el('div',{}, el('strong',{textContent:done.length+'/'+D.questions.length}), '歷屆已做')),
    el('p',{className:'guide', textContent:D.guide.intro}));
}
function themeQs(v) { const [k, i] = v.split('|'), t = D.themes.find(x => x[0]===k); return {list:(i==='*' ? t[3].flatMap(g => g[1]) : t[3][+i][1]).map(id => D.byId.get(id)).sort((a, b) => b.y-a.y || a.n-b.n), title:i==='*' ? t[1] : t[3][+i][0]}; }
function alsoBtn([label, kind, arg]) {
  let qs = null, title = label, go;
  if (kind==='theme') ({list:qs, title} = themeQs(arg));
  if (kind==='con') qs = D.con.find(c => c[0]===arg)[1].map(i => D.byId.get(i)).sort((a, b) => b.y-a.y || a.n-b.n);
  if (kind==='qs') qs = arg.map(i => D.byId.get(i));
  if (qs) go = () => startPractice(qs, title);
  if (kind==='nr') go = () => openNR(arg);
  if (kind==='tab') go = () => cshow(arg);
  const extra = qs ? '　'+qs.filter(q => last.has(q.id)).length+'/'+qs.length : kind==='nr' ? '　卡片' : '';
  return btn(label+extra, go, 'secondary also');
}
function renderPlan() {
  renderPlanHead();
  const cw = currentWeek(), box = $('cweeks');
  box.replaceChildren();
  for (const w of D.weeks) {
    const d = el('details',{className:'tcard week'+(w.w===cw ? ' now' : ''), open:w.w===cw});
    const codes = w.g.concat(w.o);
    const allDone = codes.length && codes.every(c => { const p = prog.get(PK(c)); return p?.rd && p?.done; });
    d.append(el('summary',{}, el('strong',{textContent:'第 '+w.w+' 週 · '+w.title}), el('small',{className:'muted', textContent:'  '+w.from+'–'+w.to+(w.w===cw ? ' · 本週' : '')+(allDone ? ' · ✓' : '')})));
    const G = D.guide.weeks[w.w] || {unit:{}, also:[]};
    if (D.notes[w.w]) d.append(btn('本週筆記', () => openNote(w.w), 'wide'));
    for (const z of D.quiz.quizzes.filter(z => z.week===w.w)) d.append(btn(z.title+'（'+D.quiz.questions.filter(q => q.quiz===z.no).length+' 題）', () => startPractice(D.quiz.questions.filter(q => q.quiz===z.no), z.title), 'wide secondary'));
    if (G.why) d.append(el('div',{className:'guide'}, el('strong',{textContent:'為什麼這樣排　'}), G.why));
    const unitRow = c => { const r = topicRow(c); if (G.unit[c]) r.append(el('p',{className:'unote', textContent:G.unit[c]})); return r; };
    if (w.gr!=='—') d.append(el('p',{className:'bread', textContent:'普化：'+w.gr}));
    for (const c of w.g) d.append(unitRow(c));
    if (w.or!=='—') d.append(el('p',{className:'bread', textContent:'有機：'+w.or}));
    for (const c of w.o) d.append(unitRow(c));
    if (G.also.length || G.note) d.append(el('div',{className:'alsobox'}, el('strong',{textContent:'順便做'}), G.note ? el('p',{className:'muted', textContent:G.note}) : null, ...G.also.map(alsoBtn)));
    if (!w.g.length && !w.mock.length && w.w<=13) d.append(btn('普化重複題型（'+repeatQs('普化').length+' 題）', () => startPractice(repeatQs('普化'), '普化重複題型'), 'wide secondary'));
    for (const y of w.mock) d.append(btn(y+' 年限時模擬'+(D.answered.includes(y) ? '' : '（無官方答案，交卷後自評）'), () => startPractice(D.questions.filter(q => q.y===y), y+' 年模擬考', 'mock'), 'wide'+(D.answered.includes(y) ? '' : ' secondary')));
    if (w.w===cw && cw>=2) d.append(btn('本週複習：從前幾週抽 12 題', () => startReview(12), 'wide secondary'));
    if (codes.length) d.append(btn('刷本週單元（'+codes.reduce((n, c) => n+byTopic(c).length, 0)+' 題）', () => startPractice(codes.flatMap(byTopic), '第 '+w.w+' 週'), 'wide'));
    box.append(d);
  }
}
const repeatQs = part => [...new Set(D.repeats.flatMap(([, ids]) => ids))].map(i => D.byId.get(i)).filter(q => T(q.c).part===part).sort((a, b) => b.y-a.y || a.n-b.n);

/* ---------- 間隔複習 ---------- */
const weekQs = w => { const wk = D.weeks.find(x => x.w===w); return wk ? wk.g.concat(wk.o).flatMap(byTopic) : []; };
function reviewSet(cw, n) {
  const picked = new Set(), out = [];
  const score = q => { const a = last.get(q.id); if (a && !a.correct) return 3; const rep = D.qrep.has(q.id) || D.cyears.get(q.k).length>=6; return rep ? (a ? 1.5 : 2) : (a ? 0.5 : 1); };
  const take = (qs, k) => { for (const q of shuffle(qs).sort((a, b) => score(b)-score(a))) { if (out.length>=n || k<=0) break; if (!picked.has(q.id)) { picked.add(q.id); out.push(q); k--; } } };
  for (const [lag, k] of [[1,4],[2,3],[4,3],[8,2]]) if (cw-lag>=1) take(weekQs(cw-lag), k);
  const past = []; for (let w=1; w<cw && w<=13; w++) past.push(...weekQs(w));
  take(past, n-out.length);
  return shuffle(out);
}
function startReview(n) {
  const cw = Math.min(currentWeek(), 14);
  if (cw<2) return say('第 2 週開始才有複習題：會從已經讀過的週次抽題。');
  startPractice(reviewSet(cw, n), '第 '+currentWeek()+' 週複習');
}

/* ---------- 刷題 ---------- */
let P = null, mode = 'topic', timer = 0;
function renderDrill() {
  if (P) { $('csetup').hidden = true; $('cq').hidden = false; return; }
  $('csetup').hidden = false; $('cq').hidden = true;
  put($('cmode'), ...[['topic','依單元'],['con','依考點'],['theme','跨章主題'],['rep','重複題型'],['year','依年度'],['week','依週次'],['mock','整年模擬考'],['review','本週複習'],['quiz','隨堂測驗']].map(([k,n]) => btn(n, () => { mode = k; renderDrill(); }, 'chip'+(k===mode ? ' on' : ''))));
  const sel = $('cpick'), was = sel.dataset.mode===mode ? sel.value : '';
  sel.dataset.mode = mode; sel.replaceChildren();
  if (mode==='topic') {
    for (const part of ['普化','有機']) sel.append(el('optgroup',{label:part}, ...D.topics.filter(t => t[1]===part).map(([c]) => new Option(T(c).name+'（'+byTopic(c).length+' 題）', c))));
  } else if (mode==='con') {
    for (const [lo, hi, lab] of [[8,99,'8 年以上都考'],[5,7,'考過 5–7 年'],[3,4,'考過 3–4 年'],[1,2,'考過 1–2 年']])
      sel.append(el('optgroup',{label:lab}, ...D.con.filter(([n]) => { const k = D.cyears.get(n).length; return k>=lo && k<=hi; }).map(([n, ids]) => new Option(n+' · '+D.cyears.get(n).map(y => y-100).join('/')+'（'+ids.length+' 題）', n))));
  } else if (mode==='theme') {
    for (const [k, label, , gs] of D.themes) sel.append(el('optgroup',{label}, new Option(label+' · 全部（'+gs.flatMap(g => g[1]).length+' 題）', k+'|*'), ...gs.map(([g, ids], i) => new Option(g+'（'+ids.length+' 題）', k+'|'+i))));
  } else if (mode==='rep') {
    sel.append(new Option('普化全部重複題型（'+repeatQs('普化').length+' 題）', '*普化'));
    sel.append(new Option('有機全部重複題型（'+repeatQs('有機').length+' 題）', '*有機'));
    for (const [n, ids] of D.repeats) sel.append(new Option(n+'（'+ids.length+' 題）', n));
  } else if (mode==='quiz') {
    for (const z of D.quiz.quizzes) sel.append(new Option(z.title+' · '+z.range+'（'+D.quiz.questions.filter(q => q.quiz===z.no).length+' 題）', z.no));
  } else if (mode==='review') {
    sel.append(new Option('12 題', '12')); sel.append(new Option('20 題', '20'));
  } else if (mode==='week') {
    for (const w of D.weeks) if (w.g.length || w.o.length) sel.append(new Option('第 '+w.w+' 週 · '+w.title, w.w));
    if (!was) sel.value = Math.min(currentWeek(), 13);
  } else {
    for (let y=115; y>=104; y--) sel.append(new Option(y+' 年 · '+(y<=109 ? '五選一' : '四選一、倒扣')+(D.answered.includes(y) ? '' : ' · 無官方答案（自評）'), y));
  }
  if (was && [...sel.options].some(o => o.value===was)) sel.value = was;
  $('copts').hidden = mode==='mock' || mode==='review';
  $('cnote').textContent = mode==='review' ? '從前幾週抽題，間隔逐漸拉長（上週、兩週前、四週前、八週前），優先抽答錯的題和重複題型。'
    : mode==='mock' ? '照題號作答，交卷後才對答案。110 年起四選一、答對 +2、答錯 −0.7；109 年以前五選一、不倒扣。沒有官方答案的年度，交卷後逐題自評。'
    : mode==='theme' ? (t => t ? t[2] : '')(D.themes.find(t => t[0]===($('cpick').value || '').split('|')[0]))
    : mode==='quiz' ? '李鉌老師的隨堂測驗，題目照講義抄成文字（有圖的題目附原圖或文字描述）。對應週次的計畫頁也有入口。'
    : mode==='rep' ? '同一種題型在不同年度重複出現的題目，依題型人工歸組。'
    : mode==='con' ? '依「考點」分組，後面數字是考過的年度。考過越多年的越要熟。' : '';
  $('cgo').textContent = mode==='mock' ? '開始模擬考' : '開始';
}
$('cpick').onchange = () => { if (mode==='theme') renderDrill(); };
$('cgo').onclick = () => {
  const v = $('cpick').value;
  let list, title;
  if (mode==='topic') { list = byTopic(v); title = T(v).name; }
  if (mode==='con') { list = D.con.find(c => c[0]===v)[1].map(i => D.byId.get(i)).sort((a, b) => b.y-a.y || a.n-b.n); title = v; }
  if (mode==='theme') ({list, title} = themeQs(v));
  if (mode==='rep') { if (v[0]==='*') { list = repeatQs(v.slice(1)); title = v.slice(1)+'重複題型'; } else { list = D.repeats.find(r => r[0]===v)[1].map(i => D.byId.get(i)).sort((a, b) => b.y-a.y || a.n-b.n); title = v; } }
  if (mode==='quiz') { const z = D.quiz.quizzes.find(x => String(x.no)===v); list = D.quiz.questions.filter(q => q.quiz===z.no); title = z.title; }
  if (mode==='week') { const w = D.weeks.find(x => String(x.w)===v); list = w.g.concat(w.o).flatMap(byTopic); title = '第 '+w.w+' 週'; }
  if (mode==='year' || mode==='mock') { list = D.questions.filter(q => String(q.y)===v); title = v+' 年'; }
  if (mode==='mock') return startPractice(list, v+' 年模擬考', 'mock');
  if (mode==='review') return startReview(+v);
  if ($('cfresh').checked) list = list.filter(q => !last.has(q.id));
  if ($('cshuffle').checked) list = shuffle(list);
  if (!list.length) return say('這個範圍的題目都做過了。');
  startPractice(list, title);
};
function startPractice(list, title, m='practice') {
  if (!list.length) return say('這個範圍沒有題目。');
  P = {list, i:0, mode:m, title, res:[], start:Date.now()};
  say('');
  if (ctab!=='drill') { ctab = 'drill'; for (const b of $('ctabs').children) b.classList.toggle('on', b.dataset.c==='drill'); for (const x of ['plan','note','drill','wrong','nr','rule']) $('c-'+x).hidden = x!=='drill'; }
  $('csetup').hidden = true; $('cq').hidden = false;
  clearInterval(timer);
  if (m==='mock') timer = setInterval(tick, 1000);
  renderQ();
  window.scrollTo({top: $('chem').offsetTop - 8});
}
const mmss = ms => { const s = Math.floor(ms/1000); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
function tick() { const t = $('ctimer'); if (t && P) t.textContent = '已用 '+mmss(Date.now()-P.start)+'（正式考試 80 分鐘）'; }
async function record(items, m) {
  try {
    await api('bio/answer', {items: items.map(({q, L, g}) => ({qid:q.id, choice:L, correct:g ? 1 : 0})), mode:m});
    for (const {q, L, g} of items) if (L) { const o = last.get(q.id); last.set(q.id, {qid:q.id, choice:L, correct:g ? 1 : 0, n:(o?.n || 0)+1}); }
  } catch (error) { say('作答沒有存到：'+error.message); }
}
function qimg(q) {
  if (q.t) return el('div',{className:'qtext'}, ...q.t.split('\n').map(l => el('p',{textContent:l})),
    q.v ? el('div',{className:'qv'}, el('b',{textContent:'單字'}), ...q.v.map(([e, z]) => el('span',{}, el('i',{textContent:e}), ' '+z))) : null,
    q.zh ? el('div',{className:'qzh'}, el('b',{textContent:'中譯　'}), ...q.zh.split('\n').map(l => el('p',{textContent:l}))) : null,
    q.fig ? Object.assign(el('div',{className:'cimgbox', title:'點圖放大／縮回'}, el('img',{className:'cimg', src:q.fig, alt:'題圖'})), {onclick(){ this.classList.toggle('zoom'); }}) : null,
    el('ol',{className:'qopts'}, ...q.opts.map((o, i) => el('li',{}, el('b',{textContent:'('+'ABCDE'[i]+') '}), o, q.zo ? el('span',{className:'qzo', textContent:q.zo[i]}) : null))));
  const box = el('div',{className:'cimgbox', title:'點圖放大／縮回'}, el('img',{className:'cimg', src:img(q), alt:yname(q)}));
  box.onclick = () => box.classList.toggle('zoom');
  return box;
}
function renderQ() {
  const q = P.list[P.i], box = $('cq'), mock = P.mode==='mock', prev = last.get(q.id);
  put(box,
    el('p',{className:'eyebrow', textContent:P.title+' · '+(P.i+1)+' / '+P.list.length}),
    mock ? el('p',{className:'muted', id:'ctimer', textContent:'已用 '+mmss(Date.now()-P.start)}) : null,
    el('p',{className:'muted', textContent:yname(q)+(mock ? '' : ' · '+T(q.c).part+' › '+T(q.c).name)+(!mock && prev ? ' · 上次'+(prev.correct ? '答對' : '答錯') : '')}),
    qimg(q));
  const opts = el('div',{className:'options bopts'}), fb = el('div',{className:'feedback'});
  if (q.o===4) opts.style.gridTemplateColumns = 'repeat(4,1fr)';
  for (const L of 'ABCDE'.slice(0, q.o)) opts.append(btn(L, () => answer(q, L, opts, fb)));
  box.append(opts, fb, el('div',{className:'actions'}, btn('不作答', () => answer(q, '', opts, fb), 'secondary'), btn(mock ? '交卷' : '結束', () => mock ? finishMock() : endPractice(), 'secondary')));
  const nx = P.list[P.i+1]; if (nx && !nx.t) new Image().src = img(nx);
}
function lock(opts, q, L, g) {
  for (const b of opts.children) {
    b.disabled = true;
    if (q.a && q.a!=='*' && q.a.includes(b.textContent)) b.classList.add('right');
    if (b.textContent===L && g===false) b.classList.add('wrong');
    if (b.textContent===L && g===null) b.classList.add('pick');
  }
}
function reveal(q, fb, verdict) {
  put(fb,
    verdict ? el('strong',{textContent:verdict}) : null,
    q.a ? el('div',{className:'ans', textContent:'正解：'+ansText(q.a)}) : null,
    q.ex ? el('div',{className:'qex'}, el('span',{className:'lb', textContent:'解析　'}), q.ex) : null,
    el('div',{}, el('span',{className:'lb', textContent:'考點　'}), q.k),
    el('div',{className:'muted', textContent:T(q.c).part+' › '+T(q.c).name+' · '+q.s.replace('・否定','（否定題）')}),
    el('div',{className:'recyc', textContent:(q.quiz ? '中國醫' : '這個考點')+'考過：'+D.cyears.get(q.k).join('、')+' 年'}),
    ...(D.qrep.get(q.id) || []).map(n => el('div',{className:'recyc', textContent:'重複題型「'+n+'」'})),
    btn(P.i+1<P.list.length ? '下一題' : '看結果', next, 'wide'));
}
function answer(q, L, opts, fb) {
  if (P.mode==='mock') { P.res[P.i] = {q, L}; return next(); }
  if (!L) return next();
  const g = grade(q, L);
  lock(opts, q, L, g);
  if (g!==null) { P.res.push({q, L, g}); record([{q, L, g}], 'practice'); return reveal(q, fb, g ? '答對' : '答錯'); }
  put(fb, el('p',{className:'muted', textContent:'這一年沒有官方答案，請對照詳解後自評：'}),
    el('div',{className:'actions two'},
      btn('我答對', () => { P.res.push({q, L, g:true}); record([{q, L, g:true}], 'practice'); reveal(q, fb, '答對（自評）'); }),
      btn('我答錯', () => { P.res.push({q, L, g:false}); record([{q, L, g:false}], 'practice'); reveal(q, fb, '答錯（自評）'); }, 'secondary')));
}
function next() {
  P.i++;
  if (P.i < P.list.length) { renderQ(); window.scrollTo({top: $('chem').offsetTop - 8}); return; }
  P.mode==='mock' ? finishMock() : endPractice();
}
function endPractice() {
  const r = P.res, ok = r.filter(x => x.g).length, wrong = r.filter(x => !x.g).map(x => x.q);
  put($('cq'), el('h3',{textContent:P.title+' · 練習結束'}),
    el('p',{textContent:r.length ? '作答 '+r.length+' 題，答對 '+ok+' 題（'+Math.round(ok/r.length*100)+'%）。' : '這次沒有作答。'}),
    wrong.length ? btn('重做這次答錯的 '+wrong.length+' 題', () => startPractice(wrong, P.title+' · 錯題')) : null,
    btn('回到選題', () => { P = null; clearInterval(timer); renderDrill(); }, 'secondary'));
}
function scoreBox(items, y, used) {
  const right = items.filter(x => x.g).length, blank = items.filter(x => !x.L).length, wrongN = items.length-right-blank;
  const pen = y>=110, score = pen ? Math.round((right*2 - wrongN*0.7)*10)/10 : right*2;
  const part = p => { const xs = items.filter(x => T(x.q.c).part===p); return xs.filter(x => x.g).length+' / '+xs.length; };
  return [el('div',{className:'stats small'}, el('div',{}, el('strong',{textContent:String(score)}), '分（滿分 100）'), el('div',{}, el('strong',{textContent:right+' / '+wrongN+' / '+blank}), '對 / 錯 / 未答'), el('div',{}, el('strong',{textContent:mmss(used)}), '作答時間')),
    el('p',{className:'muted', textContent:(pen ? '計分：答對 +2，答錯 −0.7，未答 0。' : '計分：109 年以前每題 2 分，不倒扣。')+'普化 '+part('普化')+'，有機 '+part('有機')+'。'})];
}
function finishMock() {
  clearInterval(timer);
  const used = Date.now()-P.start, y = P.list[0].y;
  const items = P.list.map((q, i) => { const L = P.res[i]?.L || ''; return {q, L, g:grade(q, L)}; });
  if (items[0].q.a) return showMock(items, y, used);
  // 沒有官方答案：逐題自評
  const box = $('cq');
  const rows = items.filter(x => x.L);
  put(box, el('h3',{textContent:P.title+' · 自評'}), el('p',{className:'muted', textContent:'這一年沒有官方答案。對照詳解，把答錯的題目勾起來，再按「算分」。未作答 '+(items.length-rows.length)+' 題。'}));
  const list = el('div',{});
  for (const x of rows) { const i = el('input',{type:'checkbox'}); x.box = i; list.append(el('label',{className:'chk wq'}, i, ' '+x.q.n+'. 你選 '+x.L+' · '+T(x.q.c).name)); }
  box.append(list, btn('算分', () => { for (const x of items) x.g = x.L ? !x.box.checked : false; showMock(items, y, used); }, 'wide'));
}
function showMock(items, y, used) {
  record(items, 'mock');
  const per = new Map(D.topics.map(t => [t[0], [0,0]]));
  for (const x of items) { const p = per.get(x.q.c); p[1]++; if (x.g) p[0]++; }
  const wrongQs = items.filter(x => !x.g).map(x => x.q);
  const tbl = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'單元'}), el('th',{textContent:'對 / 題'})),
    ...[...per].filter(([,p]) => p[1]).map(([c, p]) => el('tr',{}, el('td',{textContent:T(c).part+' · '+T(c).name}), el('td',{textContent:p[0]+' / '+p[1]}))));
  const list = el('div',{}, ...items.filter(x => !x.g).map(x => el('div',{className:'wq'}, el('span',{textContent:x.q.n+'. '+T(x.q.c).name}), el('small',{className:'muted', textContent:' 你選 '+(x.L || '—')+(x.q.a ? ' · 正解 '+ansText(x.q.a) : '')}))));
  put($('cq'), el('h3',{textContent:P.title+' · 成績'}), ...scoreBox(items, y, used), tbl,
    wrongQs.length ? el('h3',{textContent:'錯題與未答'}) : null, list,
    wrongQs.length ? btn('逐題重做', () => startPractice(wrongQs, P.title+' · 錯題'), 'wide') : null,
    btn('回到選題', () => { P = null; renderDrill(); }, 'secondary'));
}

/* ---------- 錯題 ---------- */
function renderWrong() {
  const wrong = D.questions.concat(D.quiz.questions).filter(q => { const a = last.get(q.id); return a && a.choice && !a.correct; });
  const box = $('cwrong');
  box.replaceChildren();
  if (!wrong.length) return box.append(el('p',{className:'muted', textContent:'目前沒有錯題。最近一次答錯的題目會出現在這裡，重做答對就會移出。'}));
  box.append(el('p',{textContent:'共 '+wrong.length+' 題（以最近一次作答為準）。'}), btn('全部重做（打亂）', () => startPractice(shuffle(wrong), '錯題本'), 'wide'));
  for (const [c] of D.topics) {
    const qs = wrong.filter(q => q.c===c);
    if (!qs.length) continue;
    const d = el('details',{className:'tcard'}, el('summary',{}, el('strong',{textContent:T(c).name}), el('small',{className:'muted', textContent:'  '+T(c).part+' · '+qs.length+' 題'})));
    for (const q of qs.sort((a, b) => b.y-a.y || a.n-b.n)) d.append(el('div',{className:'wq'}, el('span',{textContent:qlab(q)}), btn('重做', () => startPractice([q], '錯題 '+qlab(q)), 'secondary')));
    d.append(btn('重做這個主題的錯題', () => startPractice(qs, T(c).name+' · 錯題')));
    box.append(d);
  }
}

/* ---------- 筆記 ---------- */
let NW = null;
function openNote(w) { NW = w; cshow('note'); }
function inline(t) {
  // **粗體**、{104-26} 題號 chip
  const out = []; const re = /\*\*(.+?)\*\*|\{(1\d{2}|L\d{1,2})-(\d{1,2})\}|\[([^\]]+)\]\((\/[^)\s]+)\)/g; let m, i = 0;
  while ((m = re.exec(t))) {
    if (m.index>i) out.push(t.slice(i, m.index));
    if (m[1]) out.push(el('strong',{textContent:m[1]}));
    else if (m[4]) out.push(el('a',{className:'nlink', href:m[5], target:'_blank', rel:'noopener', textContent:m[4]}));
    else { const ref = m[2]+'-'+m[3], q = D.byId.get(m[2][0]==='L' ? ref : 'C'+ref); out.push(q ? Object.assign(el('button',{className:'qref'+(last.has(q.id) ? (last.get(q.id).correct ? ' ok' : ' bad') : ''), textContent:ref, title:'做這題'}), {onclick:() => startPractice([q], '筆記 · '+ref)}) : ref); }
    i = re.lastIndex;
  }
  if (i<t.length) out.push(t.slice(i));
  return out;
}
const CALLOUT = {'重點':'key','公式':'formula','陷阱':'trap','關聯':'link','重出':'repeat','提示':'tip','解題':'solve','為什麼':'why'};
function mdRender(md, w) {
  md = md.replace(/^---[\s\S]*?---\n/, '');
  const lines = md.split('\n'), root = el('div',{className:'note'});
  let sec = root, i = 0, ck = 0;
  const para = t => el('p',{}, ...inline(t));
  while (i<lines.length) {
    const L = lines[i];
    if (!L.trim()) { i++; continue; }
    if (L.startsWith('## ')) { sec = el('section',{className:'ncard'}, el('h3',{textContent:L.slice(3)})); root.append(sec); i++; continue; }
    if (L.startsWith('### ')) { sec.append(el('h4',{textContent:L.slice(4)})); i++; continue; }
    if (L.startsWith('#### ')) { sec.append(el('h5',{textContent:L.slice(5)})); i++; continue; }
    let m = L.match(/^!\[(.*?)\]\((.+?)\)/);
    if (m) { const box = el('div',{className:'cimgbox nimg'}, el('img',{className:'cimg', src:m[2], alt:m[1], loading:'lazy'})); box.onclick = () => box.classList.toggle('zoom'); sec.append(box); i++; continue; }
    if (L.startsWith('> ')) {
      const body = []; while (i<lines.length && lines[i].startsWith('> ')) body.push(lines[i++].slice(2));
      const h = body[0].match(/^\[!(.+?)\]\s*/); const kind = h ? h[1] : '重點'; if (h) body[0] = body[0].slice(h[0].length);
      sec.append(el('div',{className:'callout '+(CALLOUT[kind] || 'key')}, el('b',{className:'ctag', textContent:kind}), ...body.filter(Boolean).map(para)));
      continue;
    }
    if (L.startsWith('|')) {
      const rows = []; while (i<lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const head = cells(rows[0]), body = rows.slice(2).map(cells);
      sec.append(el('div',{className:'scroll'}, el('table',{className:'ntable'}, el('tr',{}, ...head.map(c => el('th',{}, ...inline(c)))), ...body.map(r => el('tr',{}, ...r.map(c => el('td',{}, ...inline(c))))))));
      continue;
    }
    if (/^- \[[ x]\] /.test(L)) {
      const ul = el('ul',{className:'nchk'});
      while (i<lines.length && /^- \[[ x]\] /.test(lines[i])) {
        const k = 'note|'+w+'|'+(ck++), on = !!prog.get(k)?.rd;
        const box = Object.assign(el('input',{type:'checkbox', checked:on}), {onchange:async e => { const p = {sub:k, rd:e.target.checked ? 1 : 0, done:0}; try { await api('bio/progress', p); prog.set(k, p); } catch (err) { say(err.message); } }});
        ul.append(el('li',{}, el('label',{}, box, ...inline(lines[i].slice(6))))); i++;
      }
      sec.append(ul); continue;
    }
    if (/^(- |\d+\. )/.test(L)) {
      const ord = /^\d+\. /.test(L), list = el(ord ? 'ol' : 'ul',{});
      while (i<lines.length && (ord ? /^\d+\. /.test(lines[i]) : /^- (?!\[)/.test(lines[i]))) { list.append(el('li',{}, ...inline(lines[i].replace(/^(- |\d+\. )/, '')))); i++; }
      sec.append(list); continue;
    }
    sec.append(para(L)); i++;
  }
  return root;
}
function renderNote() {
  const ws = Object.keys(D.notes).map(Number).sort((a, b) => a-b);
  if (NW == null || !D.notes[NW]) NW = ws.includes(Math.min(currentWeek(), 13)) ? Math.min(currentWeek(), 13) : ws.filter(w => w > 0).pop();
  const wk = NW === 0 ? {title:'必背常數與數值'} : D.weeks.find(x => x.w===NW);
  const pick = el('div',{className:'chips'}, ...(D.notes[0] ? [btn('必背', () => { NW = 0; renderNote(); }, (NW===0 ? '' : 'secondary ')+'chip')] : []), ...D.weeks.filter(w => w.w<=13).map(w => { const has = !!D.notes[w.w]; const b = btn('第 '+w.w+' 週', () => { NW = w.w; renderNote(); }, (w.w===NW ? '' : 'secondary ')+'chip'); b.disabled = !has; if (!has) b.title = '這週的筆記會在前一週週日做好'; return b; }));
  put($('cnotes'), pick,
    el('h2',{className:'ntitle', textContent:(NW===0 ? '' : '第 '+NW+' 週 · ')+wk.title}),
    el('p',{className:'muted', textContent:(NW===0 ? '' : wk.from+'–'+wk.to+'　')+'題號可以點，直接做那一題；綠色是答對過、紅色是答錯過。'}),
    mdRender(D.notes[NW], NW),
    btn('回到計畫頁', () => cshow('plan'), 'wide secondary'));
  window.scrollTo(0, 0);
}

/* ---------- 人名反應 ---------- */
let NG = 'hot', NF = null, NO = false;
const NGROUPS = [['hot','常考（3 題以上）', r => r.inT && r.cnt>=3], ['some','考過 1–2 題', r => r.inT && r.cnt>=1 && r.cnt<3], ['never','還沒考過', r => r.inT && !r.cnt], ['extra','表上沒有但考過', r => !r.inT], ['all','全部', () => true]];
const NCH = ['O4','O5','O6','O7','O8','O9','O10','O11','O12','O13','O14'];
const known = r => !!prog.get(r.k)?.rd;
const nrQ = id => D.byId.get('C'+id);
const nrShort = r => r.name.replace(/^鈀催化偶聯：/, '').split(/ (?=[^\x00-\x7F])| \(|（/)[0];
function nrSet(g) {
  if (g.startsWith('ch:')) { const c = g.slice(3); return {label:T(c).name, list:D.nrx.filter(r => r.ch===c).sort((a, b) => b.cnt-a.cnt || a.n-b.n)}; }
  if (g.startsWith('fam:')) { const f = D.fam.find(x => x.k===g.slice(4)); return {label:f.label, fam:f, list:f.ns.concat(f.cx).map(n => D.nrn.get(n))}; }
  const G = NGROUPS.find(x => x[0]===g); return {label:G[1], list:D.nrx.filter(G[2])};
}
function openNR(g) { NG = g; NF = null; cshow('nr'); }
async function markNR(r, ok) {
  const p = {sub:r.k, rd:ok ? 1 : 0, done:1};
  try { await api('bio/progress', p); prog.set(r.k, p); } catch (e) { say(e.message); }
}
function nrBack(r) {
  const box = el('div',{className:'cimgbox nrimg'}, el('img',{className:'cimg', src:'/nr/'+r.n+'.svg', alt:r.name+' 反應式', loading:'lazy'}));
  box.onclick = () => box.classList.toggle('zoom');
  return el('div',{className:'nrback'}, box,
    el('p',{}, el('strong',{textContent:'試劑／條件　'}), r.how),
    el('p',{}, el('strong',{textContent:'在做什麼　'}), r.what),
    r.cnt ? el('div',{}, el('strong',{textContent:'考過　'}), ...r.ex.map(([i, o]) => btn(i+(o ? ' ('+o+')' : ''), () => startPractice([nrQ(i)], nrShort(r)+' · '+i), 'secondary chip'))) : el('p',{className:'muted', textContent:'104–115 年中國醫還沒考過'}),
    el('p',{className:'muted', textContent:[T(r.ch).name, ...D.fam.filter(f => f.ns.includes(r.n)).map(f => f.label), ...D.fam.filter(f => f.cx.includes(r.n)).map(f => '「'+f.label+'」的對照組'), r.note].filter(Boolean).join(' · ')}));
}
function renderNR() {
  const S = nrSet(NG), L = S.list.filter(r => !NO || !known(r));
  const tested = D.nrx.filter(r => r.inT && r.cnt).length, inT = D.nrx.filter(r => r.inT).length, kn = D.nrx.filter(known).length;
  const chip = (g, label) => btn(label, () => { NG = g; NF = null; renderNR(); }, g===NG ? 'chip' : 'secondary chip');
  const by = el('select',{}, el('option',{value:'cnt', textContent:'依考過次數'}), el('option',{value:'ch', textContent:'依章節（讀到哪章刷哪章）'}), el('option',{value:'fam', textContent:'依共同特徵（對付辨識題）'}));
  const view = NG.startsWith('ch:') ? 'ch' : NG.startsWith('fam:') ? 'fam' : 'cnt';
  by.value = view;
  by.onchange = () => { NG = by.value==='ch' ? 'ch:O13' : by.value==='fam' ? 'fam:iso' : 'hot'; NF = null; renderNR(); };
  const chips = el('div',{className:'chips'}, ...(view==='ch' ? NCH.map(c => { const xs = D.nrx.filter(r => r.ch===c); return chip('ch:'+c, T(c).u+' '+T(c).name.split(' ')[1]+' '+xs.length); })
    : view==='fam' ? D.fam.map(f => chip('fam:'+f.k, f.label+' '+f.ns.length+(f.cx.length ? '+對照'+f.cx.length : '')))
    : NGROUPS.map(([k, label, f]) => chip(k, label+' '+D.nrx.filter(f).length))));
  const only = el('label',{className:'muted'}, Object.assign(el('input',{type:'checkbox', checked:NO}), {onchange:e => { NO = e.target.checked; NF = null; renderNR(); }}), ' 只看還不熟的');
  const famBox = S.fam ? el('div',{className:'ans'}, el('p',{textContent:S.fam.expl}), S.fam.ex.length ? el('div',{}, el('strong',{textContent:'考過這個特徵　'}), ...S.fam.ex.map(i => btn(i, () => startPractice([nrQ(i)], S.fam.label+' · '+i), 'secondary chip'))) : null) : null;
  let card = null;
  if (NF) {
    const r = NF.items[NF.i];
    if (!r) card = el('div',{className:'ans'}, '這一組刷完了：會 '+NF.ok+'、不熟 '+NF.bad+'。', btn('再刷一次', () => { NF = {items:shuffle(L), i:0, ok:0, bad:0, flip:false}; renderNR(); }));
    else card = el('div',{className:'nrcard'},
      el('small',{className:'muted', textContent:(NF.i+1)+' / '+NF.items.length+(r.inT ? '　表 #'+r.n : '　表上沒有')}),
      el('h3',{textContent:r.name}), S.fam?.cx.includes(r.n) ? el('small',{className:'muted', textContent:'對照組：常被拿來當「不是」的那個選項'}) : null,
      NF.flip ? nrBack(r) : el('p',{className:'muted', textContent:S.fam ? '先想：這個反應跟「'+S.fam.label+'」有什麼關係？試劑、產物是什麼？' : '先想試劑、條件和產物，再翻面。'}),
      el('div',{className:'row'}, ...(NF.flip
        ? [btn('不熟', async () => { await markNR(r, false); NF.bad++; NF.i++; NF.flip = false; renderNR(); }, 'secondary'), btn('會了', async () => { await markNR(r, true); NF.ok++; NF.i++; NF.flip = false; renderNR(); })]
        : [btn('翻面', () => { NF.flip = true; renderNR(); })])));
  }
  const rows = L.map(r => el('details',{className:'tcard'+(known(r) ? ' ok' : '')}, el('summary',{}, el('strong',{textContent:(r.inT ? r.n+'. ' : '')+r.name}), el('small',{className:'muted', textContent:'  '+(r.cnt ? r.ys.map(y => y-100).join('/')+' · '+r.cnt+' 題' : '未考')+(known(r) ? ' · 會' : '')})), nrBack(r)));
  put($('cnr'),
    el('p',{textContent:'對照李鉌《114~115 後中有機題庫》的人名反應表（'+inT+' 個，含 5 個鈀偶聯）和 104–115 年中國醫考題：'+tested+' 個考過，'+(inT-tested)+' 個還沒考過，另有 '+D.nrx.filter(r => !r.inT).length+' 個考過但表上沒有。已標「會」'+kn+' 個。'}),
    el('p',{className:'muted', textContent:'讀到某一章時用「依章節」刷那章的人名反應；章節讀完後用「依共同特徵」整理，對付「下列何者不會產生異氰酸酯」這類辨識題。'}),
    by, chips, famBox, only,
    card || (L.length ? btn('用卡片刷「'+S.label+'」（'+L.length+' 張）', () => { NF = {items:shuffle(L), i:0, ok:0, bad:0, flip:false}; renderNR(); }) : el('p',{className:'muted', textContent:'這組都會了。'})),
    NF ? btn('結束卡片', () => { NF = null; renderNR(); }, 'secondary') : null,
    el('h3',{textContent:'清單'}), ...rows);
}
function themeTrend() {
  const ys = [...Array(12)].map((_, i) => 115-i);
  const tbl = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'年'}), ...D.themes.map(t => el('th',{textContent:t[1]}))),
    ...ys.map(y => el('tr',{}, el('th',{textContent:String(y)}), ...D.themes.map(t => el('td',{textContent:String(t[3].flatMap(g => g[1]).filter(i => +i.slice(1, 4)===y).length)})))));
  return [el('h3',{textContent:'跨章主題'}),
    el('p',{textContent:'有些觀念不屬於單一單元，照目錄讀容易漏掉，所以另外整理成三個跨章主題，在「刷題 → 跨章主題」可以整組刷。'}),
    el('div',{className:'scroll'}, tbl),
    el('p',{textContent:'立體化學最多，12 年 53 題，115 年有 9 題。真正考 R/S、掌性中心的只有三分之一，更多是藏在反應題裡：syn／anti 加成、SN2 構型反轉、E2 需要反式共平面、Diels–Alder 與電環化的立體，連普化的錯合物異構物也算。'}),
    el('p',{textContent:'酸鹼強弱 24 題，普化和有機各出一份：普化從 Ka 推共軛鹼或鹽類 pH（113-17 和 114-41 幾乎是同一題），有機考 pKa 和胺的鹼性排序，幾乎每年都有。'}),
    el('p',{textContent:'試劑辨識 10 題，107 年一口氣出了 4 題（試劑 B、C、G、條件 M），之後每一兩年 1 題，選項常是同類試劑互相對照。'})];
}
function nrTrend() {
  const all = D.nrx.filter(r => r.cnt), years = [...Array(12)].map((_, i) => 104+i);
  const perY = years.map(y => [y, new Set(all.flatMap(r => r.qs.filter(i => +i.slice(0, 3)===y))).size, all.filter(r => r.ys.includes(y)).length, all.filter(r => r.ys[0]===y).length]);
  return [el('h3',{textContent:'人名反應'}),
    el('p',{textContent:'表上 '+D.nrx.filter(r => r.inT).length+' 個人名反應有 '+D.nrx.filter(r => r.inT && r.cnt).length+' 個考過。只考過 1 題的最多，中國醫每年都換幾個新的人名反應來考，112–114 年還常出「一題列四個人名反應」的辨識題（112-5、112-12、113-5、114-2、114-22），所以還沒考過的反應也要認得試劑和產物。'}),
    el('div',{className:'scroll'}, el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'年'}), el('th',{textContent:'涉及人名反應的題數'}), el('th',{textContent:'出現的反應數'}), el('th',{textContent:'第一次出現'})), ...perY.reverse().map(([y, q, r, f]) => el('tr',{}, el('th',{textContent:String(y)}), el('td',{textContent:String(q)}), el('td',{textContent:String(r)}), el('td',{textContent:String(f)}))))),
    el('p',{className:'muted', textContent:'題目只出現在選項裡也算。卡片和清單在「人名」分頁。'}),
    el('p',{textContent:'出在哪：Ch13 α-位與縮合 19 題有 16 題、Ch7 多烯類 17 題有 13 題用到人名反應，Ch9、Ch11 約一半；光譜只考過 McLafferty，生化只考過 Ninhydrin。112 年起有機排在前面，人名反應題集中在第 1–23 題。'}),
    el('p',{textContent:'怎麼考：辨識題會用一個共同特徵串四、五個反應，例如經過異氰酸酯（112-5）、起始物是酯（114-2）、產物是醛（113-5、114-3）、能形成六員環（104-37）、有自由基（106-4）、放出 CO₂（110-12）、鑑定試驗（114-22）、鈀偶聯（112-12）。115 年沒出辨識題，6 題全是寫產物的經典反應。'}),
    el('p',{textContent:'常一起出：Michael 與 Robinson（113-49）、Swern 與 Dess–Martin（107-16）、Aldol 與 Perkin（111-34）；Birch 常混在「何者正確／有誤」裡，搭 Clemmensen、Friedel–Crafts、Hofmann、Hunsdiecker。'}),
    btn('依共同特徵刷人名反應', () => openNR('fam:iso'), 'secondary')];
}

/* ---------- 規律 ---------- */
function renderRule() {
  const years = Object.keys(D.counts).map(Number).sort((a, b) => a-b);
  const idx = c => D.topics.findIndex(t => t[0]===c);
  const partN = (y, p) => D.topics.reduce((n, t, i) => n+(t[1]===p ? D.counts[y][i] : 0), 0);
  const split = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'年'}), el('th',{textContent:'普化'}), el('th',{textContent:'有機'}), el('th',{textContent:'前 25 題'}), el('th',{textContent:'題型'})));
  for (const y of [...years].reverse()) {
    const first = D.questions.filter(q => q.y===y && q.n<=25), o = first.filter(q => T(q.c).part==='有機').length;
    split.append(el('tr',{}, el('th',{textContent:String(y)}), el('td',{textContent:String(partN(y,'普化'))}), el('td',{textContent:String(partN(y,'有機'))}), el('td',{textContent:o>=18 ? '有機為主' : o<=7 ? '普化為主' : '混合'}), el('td',{textContent:y<=109 ? '五選一' : '四選一・倒扣'})));
  }
  const avg = D.topics.map(([c, p]) => { const n = T(c).name; const v = years.map(y => D.counts[y][idx(c)]); return [p, n, v.reduce((a, b) => a+b, 0)/v.length, Math.min(...v), Math.max(...v), v.slice(-3).reduce((a, b) => a+b, 0)/3]; }).sort((a, b) => b[2]-a[2]);
  const avgT = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'單元'}), el('th',{textContent:'平均'}), el('th',{textContent:'最少–最多'}), el('th',{textContent:'113–115'})),
    ...avg.map(([p, n, m, lo, hi, r]) => el('tr',{className:r>=m+1 ? 'up' : ''}, el('td',{textContent:p+' '+n}), el('td',{textContent:m.toFixed(1)}), el('td',{textContent:lo+'–'+hi}), el('td',{textContent:r.toFixed(1)}))));
  const max = Math.max(...years.flatMap(y => D.counts[y]));
  const heat = el('table',{className:'heat grid'}, el('tr',{}, el('th',{textContent:'年'}), ...D.topics.map(t => el('th',{textContent:T(t[0]).u}))));
  for (const y of [...years].reverse()) {
    const tr = el('tr',{}, el('th',{textContent:String(y)}));
    for (const v of D.counts[y]) { const td = el('td',{textContent:v || ''}); td.style.setProperty('background', 'rgba(33,78,61,'+(v/max*0.85).toFixed(2)+')'); if (v/max>0.45) td.style.setProperty('color', '#fff'); tr.append(td); }
    heat.append(tr);
  }
  const repRow = ([n, ids]) => { const qs = ids.map(i => D.byId.get(i)), done = qs.filter(q => last.has(q.id)), ok = done.filter(q => last.get(q.id).correct).length;
    return el('div',{className:'wq'}, el('span',{}, el('strong',{textContent:n}), el('small',{className:'muted', textContent:'  '+[...new Set(qs.map(q => q.y))].sort().join('、')+(done.length ? ' · 已做 '+done.length+'/'+qs.length+'，對 '+ok : '')})), btn('刷 '+qs.length+' 題', () => startPractice(qs.sort((a, b) => b.y-a.y || a.n-b.n), n), 'secondary')); };
  const mineT = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'單元'}), el('th',{textContent:'已做'}), el('th',{textContent:'答對率'})),
    ...D.topics.map(([c, p]) => { const n = T(c).name, all = byTopic(c), qs = all.filter(q => last.has(q.id)), ok = qs.filter(q => last.get(q.id).correct).length; return el('tr',{}, el('td',{textContent:p+' · '+n}), el('td',{textContent:qs.length+' / '+all.length}), el('td',{textContent:qs.length ? Math.round(ok/qs.length*100)+'%' : '—'})); }));
  // 考點回收
  const seen = (q, lo) => D.cyears.get(q.k).some(y => y<q.y && y>=lo);
  const rec = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'年'}), el('th',{textContent:'考過的考點'}), el('th',{textContent:'前 3 年內考過'}), el('th',{textContent:'普化'}), el('th',{textContent:'有機'})));
  for (let y=115; y>=106; y--) { const Y = D.questions.filter(q => q.y===y), g = Y.filter(q => q.c[0]==='G'), o = Y.filter(q => q.c[0]==='O');
    rec.append(el('tr',{}, el('th',{textContent:String(y)}), el('td',{textContent:Y.filter(q => seen(q, 0)).length+' / 50'}), el('td',{textContent:String(Y.filter(q => seen(q, y-3)).length)}), el('td',{textContent:g.filter(q => seen(q, 0)).length+' / '+g.length}), el('td',{textContent:o.filter(q => seen(q, 0)).length+' / '+o.length}))); }
  const gaps = {}; for (const ys of D.cyears.values()) for (let i=1; i<ys.length; i++) { const g = Math.min(ys[i]-ys[i-1], 5); gaps[g] = (gaps[g] || 0)+1; }
  const conRow = ([n, ids]) => { const qs = ids.map(i => D.byId.get(i)), done = qs.filter(q => last.has(q.id)), ok = done.filter(q => last.get(q.id).correct).length;
    return el('div',{className:'wq'}, el('span',{}, el('strong',{textContent:n}), el('small',{className:'muted', textContent:'  '+D.cyears.get(n).map(y => y-100).join('/')+(done.length ? ' · 已做 '+done.length+'/'+qs.length+'，對 '+ok : '')})), btn('刷 '+qs.length+' 題', () => startPractice(qs.sort((a, b) => b.y-a.y || a.n-b.n), n), 'secondary')); };
  const many = D.con.filter(([n]) => D.cyears.get(n).length>=6);
  const quiet = D.con.filter(([n]) => { const ys = D.cyears.get(n); return ys.length>=3 && Math.max(...ys)<=111; });
  const fresh = D.con.filter(([n]) => Math.min(...D.cyears.get(n))>=113);
  // 題型
  const ST = ['計算','概念判斷','比較排序','反應／產物','光譜','計數'];
  const sty = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'年'}), ...ST.map(x => el('th',{textContent:x})), el('th',{textContent:'否定題'}), el('th',{textContent:'普化計算'})));
  for (let y=115; y>=104; y--) { const Y = D.questions.filter(q => q.y===y);
    sty.append(el('tr',{}, el('th',{textContent:String(y)}), ...ST.map(x => el('td',{textContent:String(Y.filter(q => q.s.split('・')[0]===x).length)})), el('td',{textContent:String(Y.filter(q => q.s.includes('否定')).length)}), el('td',{textContent:Y.filter(q => q.c[0]==='G' && q.s.startsWith('計算')).length+' / '+Y.filter(q => q.c[0]==='G').length}))); }
  put($('crule'),
    el('h3',{textContent:'考點回收'}),
    el('p',{textContent:'把 104–115 年 600 題依具體考點歸成 '+D.con.length+' 組。從 110 年起，每年有 46–49 題考的是以前考過的考點，其中 38–42 題在前 3 年內就考過。'}),
    rec,
    el('p',{className:'muted', textContent:'同一考點兩次出現的間隔：隔 1 年 '+gaps[1]+' 次、2 年 '+gaps[2]+' 次、3 年 '+gaps[3]+' 次、4 年 '+gaps[4]+' 次、5 年以上 '+gaps[5]+' 次。大部分考點幾乎每年都考，所以前 3 年的題目最值得寫熟。'}),
    el('div',{className:'ans', textContent:'考點分得比較粗（例如「VSEPR 形狀、鍵角、混成」算一組），回收率因此偏高。它說明的是範圍很固定，不代表會出原題。'}),
    el('h3',{textContent:'考過 6 年以上的考點（'+many.length+' 個）'}), ...many.map(conRow),
    el('h3',{textContent:'以前常考、112 年後沒再出現'}),
    el('p',{className:'muted', textContent:'這些考點近 4 年都沒出，可能退燒，也可能回鍋。生物也看過隔 4–5 年再考的例子，不要整個放掉。'}), ...quiet.map(conRow),
    el('h3',{textContent:'113–115 年才出現的考點'}), ...fresh.map(conRow),
    el('h3',{textContent:'題型變化'}),
    el('p',{textContent:'105 年有 22 題是「何者有誤」這類否定題，110 年起每年最多 3 題。普化計算題在 111 年最多（25 題普化有 18 題），114、115 年降到 6、7 題，改成概念判斷為主。「反應／產物」題每年 6–24 題，是有機的主力。'}),
    el('div',{className:'scroll'}, sty),
    el('p',{className:'muted', textContent:'題型是依題幹用詞自動判斷，邊界不精確，看趨勢就好。'}),
    ...themeTrend(),
    ...nrTrend(),
    el('h3',{textContent:'寒轉與後中醫'}),
    el('p',{textContent:'比對 110–114 年中國醫寒假轉學考「普通化學」和後中醫 104–115 年化學。兩邊共用同一批題目：寒轉會重出後中醫舊題，後中醫也會重出寒轉考過的題。重疊幾乎都在普化，寒轉每年只有最後 4–7 題是有機，而且只考命名、異構物、醣類、蛋白質、核酸、聚合物這類基礎題，沒有反應題。'}),
    el('div',{className:'ans', textContent:'最直接的訊號：112 年寒轉（2024 年 1 月）第 38 題，兩個多月後原題出現在 113 年後中醫第 23 題；第 34 題也換個金屬變成 113 年第 18 題。116 年後中醫之前的是 115 年寒轉，2027 年 1 月才考，公布後要第一時間拿來研究。'}),
    ...D.hz.map(([h, id, what, dir]) => { const q = D.byId.get(id); return el('div',{className:'wq'}, el('span',{}, el('strong',{textContent:h+' ↔ 後中醫 '+q.y+'-'+q.n}), el('small',{className:'muted', textContent:'  '+what+' · '+dir})), btn('做這題', () => startPractice([q], '後中醫 '+q.y+'-'+q.n), 'secondary')); }),
    el('h3',{textContent:'普化與有機'}),
    el('p',{textContent:'104–115 年共 600 題，普化 287 題、有機 313 題，大致各半。107 年（有機 35 題）和 115 年（有機 31 題）偏有機。112 年起試卷都是有機排在前面，114、115 年前 25 題幾乎全是有機。'}),
    split,
    el('h3',{textContent:'各單元平均題數（104–115）'}),
    el('p',{className:'muted', textContent:'單元對照兩本書的目錄。綠底是 113–115 年平均比 12 年平均多 1 題以上的單元。普化以 U4 化學鍵 II 與分子間作用力最多（平均 4.7 題），有機以 Ch8 芳香族最多（平均 3.1 題）。'}), avgT,
    el('h3',{textContent:'幾乎原題重出的題組'}),
    el('p',{textContent:'同一種題型常隔幾年再考，有時幾乎原題重出，例如 108-20 和 110-31 是同一題熔點計算，112-45 和 115-45 都考 NH3 沸點反常。'}),
    ...D.repeats.map(repRow),
    el('h3',{textContent:'各年各主題題數'}), el('div',{className:'scroll'}, heat),
    el('p',{className:'muted', textContent:'每題依題目內容人工歸到一個單元，跨章的有機題歸 Ch15 跨章綜合題型。'}),
    el('h3',{textContent:'我的各單元答對率'}), mineT);
}
