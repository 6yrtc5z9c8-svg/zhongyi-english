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

/* ---------- 資料 ---------- */
let D = null, prog = new Map(), last = new Map(), loaded = false;
const SHORT = {'動物生理':'動生','生化代謝':'生化','分子':'分子','細胞':'細胞','遺傳':'遺傳','演化':'演化','植物':'植物','免疫':'免疫','微生物':'微生','生態':'生態'};
const FAM = {E:'E 型：演化・生態・遺傳・植物', P:'P 型：生理・分子・生化・細胞', M:'M 型：微生物大量', '混合':'混合'};
const subKey = (c, s) => c+'|'+s;
const bySub = (c, s) => D.questions.filter(q => q.c===c && q.s===s);
const bySubP = (c, s) => D.extra.filter(q => q.c===c && q.s===s);
const yname = q => (q.src ? '私醫 ' : '')+q.y+' 年第 '+q.n+' 題';
async function load() {
  if (!D) { D = await (await fetch('/bio-data.json')).json(); D.all = D.questions.concat(D.extra); D.byId = new Map(D.all.map(q => [q.id, q])); D.notes = await (await fetch('/bio-notes.json')).json(); D.qcon = new Map(); D.cyears = new Map(); for (const [n, ids] of D.con) { D.cyears.set(n, [...new Set(ids.map(i => +i.slice(0,3)))].sort((a,b) => a-b)); for (const i of ids) { if (!D.qcon.has(i)) D.qcon.set(i, []); D.qcon.get(i).push(n); } } }
  if (!loaded) {
    const st = await api('bio/state');
    prog = new Map(st.progress.map(p => [p.sub, p]));
    last = new Map(st.last.map(a => [a.qid, a]));
    loaded = true;
  }
}
function grade(q, L) {
  if (!q.a) return null;
  if (q.a==='*') return true;
  return !!L && q.a.includes(L);
}
const ansText = a => a==='*' ? '送分（全部給分）' : a.split('').join(' 或 ');

/* ---------- 科目切換 ---------- */
let subject = 'en', btab = 'plan';
const EN_TABS = ['today','read','list','quiz','set'];
function setSubject(s) {
  subject = s;
  try { localStorage.setItem('subject', s); } catch {}
  for (const b of $('subj').children) b.classList.toggle('on', b.dataset.s===s);
  const en = s==='en';
  $('tabs').hidden = !en;
  if (!en) for (const t of EN_TABS) $('tab-'+t).hidden = true;
  $('bio').hidden = s!=='bio';
  $('chem').hidden = s!=='chem';
  $('eyebrow').textContent = '中國醫優先 · '+({en:'英文', bio:'生物', chem:'化學'}[s] || '英文')+'備考';
  if (en) document.querySelector('#tabs .on')?.click();
  else if (s==='bio') bshow(btab);
  window.dispatchEvent(new CustomEvent('subject', {detail:s}));
}
$('subj').onclick = e => { const b = e.target.closest('button'); if (b) setSubject(b.dataset.s); };
$('btabs').onclick = e => { const b = e.target.closest('button'); if (b) bshow(b.dataset.b); };
new MutationObserver(() => {
  const saved = localStorage.getItem('subject');
  if (!$('study').hidden && (saved==='bio' || saved==='chem') && subject!==saved) setSubject(saved);
}).observe($('study'), {attributes:true, attributeFilter:['hidden']});

async function bshow(t) {
  btab = t;
  for (const b of $('btabs').children) b.classList.toggle('on', b.dataset.b===t);
  for (const x of ['plan','note','drill','wrong','rule']) $('b-'+x).hidden = x!==t;
  try {
    say('載入中…');
    await load();
    say('');
    if (t==='plan') renderPlan();
    if (t==='note') renderNote();
    if (t==='drill') renderDrill();
    if (t==='wrong') renderWrong();
    if (t==='rule') renderRule();
  } catch (error) { say(error.message); }
}

/* ---------- 計畫 ---------- */
function weekRange(w) {
  const yr = m => m>=7 ? 2026 : 2027;
  const [m1,d1] = w.from.split('/').map(Number), [m2,d2] = w.to.split('/').map(Number);
  return [new Date(yr(m1), m1-1, d1), new Date(yr(m2), m2-1, d2, 23, 59, 59)];
}
function currentWeek() {
  const now = new Date();
  return (D.weeks.find(w => weekRange(w)[1] >= now) || D.weeks[D.weeks.length-1]).w;
}
async function saveProg(k, field, value, input) {
  const p = {...(prog.get(k) || {sub:k, rd:0, done:0})};
  p[field] = value ? 1 : 0;
  try { await api('bio/progress', {sub:k, rd:p.rd, done:p.done}); prog.set(k, p); renderPlanHead(); input.closest('.bsub')?.classList.toggle('ok', !!(p.rd && (p.done || input.closest('.bsub').classList.contains('light')))); }
  catch (error) { input.checked = !value; say(error.message); }
}
function subRow(c, s, light) {
  const k = subKey(c, s), p = prog.get(k) || {rd:0, done:0}, qs = bySub(c, s);
  const at = qs.filter(q => last.has(q.id)), ok = at.filter(q => last.get(q.id).correct);
  const cb = (label, field) => { const i = el('input',{type:'checkbox', checked:!!p[field]}); i.onchange = () => saveProg(k, field, i.checked, i); return el('label',{className:'chk'}, i, label); };
  return el('div',{className:'bsub'+(p.rd && (p.done || light) ? ' ok' : '')+(light ? ' light' : '')},
    el('div',{}, el('strong',{textContent:s}), light ? el('span',{className:'tag', textContent:'略讀'}) : null, el('small',{className:'muted', textContent:' '+c+' · 歷屆 '+qs.length+' 題 · 已做 '+at.length+(at.length ? '（對 '+ok.length+'）' : '')})),
    el('div',{className:'chks'}, cb(light ? '看過' : '讀完','rd'), light ? null : cb('寫完','done'), btn('刷題', () => startPractice(qs, s), 'secondary'), bySubP(c, s).length ? btn('私醫 '+bySubP(c, s).length, () => startPractice(bySubP(c, s), s+' · 私醫聯招'), 'secondary') : null));
}
function renderPlanHead() {
  const all = D.weeks.flatMap(w => w.subs).filter(x => !x.l);
  const rd = all.filter(x => prog.get(subKey(x.c,x.s))?.rd).length, dn = all.filter(x => prog.get(subKey(x.c,x.s))?.done).length;
  const done = D.questions.filter(q => last.has(q.id));
  put($('bplanHead'), el('div',{className:'stats'},
    el('div',{}, el('strong',{textContent:rd+'/'+all.length}), '主力子題讀完'),
    el('div',{}, el('strong',{textContent:dn+'/'+all.length}), '主力子題寫完'),
    el('div',{}, el('strong',{textContent:done.length+'/'+D.questions.length}), '歷屆已做')));
}
function renderPlan() {
  renderPlanHead();
  const cw = currentWeek(), box = $('bweeks');
  box.replaceChildren();
  const [s0] = weekRange(D.weeks[0]);
  if (new Date() < s0) box.append(el('p',{className:'muted', textContent:'計畫從 '+D.weeks[0].from+' 開始，下面先標出第 1 週。'}));
  for (const w of D.weeks) {
    const d = el('details',{className:'tcard week'+(w.w===cw ? ' now' : ''), open:w.w===cw});
    const subsDone = w.subs.length && w.subs.every(x => { const p = prog.get(subKey(x.c,x.s)); return p?.rd && (p?.done || x.l); });
    d.append(el('summary',{}, el('strong',{textContent:'第 '+w.w+' 週 · '+w.title}), el('small',{className:'muted', textContent:'  '+w.from+'–'+w.to+(w.w===cw ? ' · 本週' : '')+(subsDone ? ' · ✓' : '')})));
    if (w.read && w.read!=='—') d.append(el('p',{className:'bread', textContent:'講義：'+w.read}));
    if (w.pages && w.pages!=='—') d.append(el('p',{className:'muted', textContent:w.pages}));
    for (const x of w.subs) d.append(subRow(x.c, x.s, x.l));
    const wk = new Set(w.subs.map(x => subKey(x.c, x.s)));
    const hot = D.con.filter(([n, ids]) => D.cyears.get(n).length>=3 && ids.some(i => { const q = D.byId.get(i); return wk.has(subKey(q.c, q.s)); }));
    if (hot.length) { const r = el('div',{className:'hot'}, el('span',{className:'lb', textContent:'本週回收考點：'})); for (const [n, ids] of hot) r.append(btn(n+' '+D.cyears.get(n).map(y => y-100).join('/'), () => startPractice(ids.map(i => D.byId.get(i)), n), 'chip')); d.append(r); }
    if (w.w===cw && cw>=2) d.append(btn('本週複習：從前幾週抽 12 題', () => startReview(12), 'wide secondary'));
    if (D.notes[w.w]) d.append(btn('本週筆記', () => openNote(w.w), 'wide'));
    const main = w.subs.filter(x => !x.l);
    if (main.length) d.append(btn('刷本週主力子題（'+main.reduce((n,x) => n+bySub(x.c,x.s).length, 0)+' 題）', () => startPractice(main.flatMap(x => bySub(x.c,x.s)), '第 '+w.w+' 週'), 'wide'));
    box.append(d);
  }
}

/* ---------- 間隔複習 ---------- */
const weekQs = w => { const wk = D.weeks.find(x => x.w===w); return wk ? wk.subs.filter(x => !x.l).flatMap(x => bySub(x.c, x.s)) : []; };
function reviewSet(cw, n) {
  const picked = new Set(), out = [];
  const score = q => { const a = last.get(q.id); if (a && !a.correct) return 3; const hot = (D.qcon.get(q.id) || []).some(c => D.cyears.get(c).length>=3); return hot ? (a ? 1.5 : 2) : (a ? 0.5 : 1); };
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
let P = null, mode = 'sub', timer = 0;
function renderDrill() {
  if (P) { $('bsetup').hidden = true; $('bq').hidden = false; return; }
  $('bsetup').hidden = false; $('bq').hidden = true;
  const chips = $('bmode');
  put(chips, ...[['sub','依子題'],['con','回收考點'],['nobel','諾貝爾獎'],['year','依年度'],['week','依週次'],['mock','整年模擬考'],['smu','私醫聯招'],['review','本週複習']].map(([k,n]) => { const b = btn(n, () => { mode = k; renderDrill(); }, 'chip'+(k===mode ? ' on' : '')); return b; }));
  const sel = $('bpick'), was = sel.dataset.mode===mode ? sel.value : '';
  sel.dataset.mode = mode;
  sel.replaceChildren();
  if (mode==='sub') {
    for (const c of D.chapters) {
      const subs = [...new Set(D.questions.filter(q => q.c===c).map(q => q.s))];
      sel.append(el('optgroup',{label:c}, ...subs.map(s => new Option(s+'（'+bySub(c,s).length+' 題）', subKey(c,s)))));
    }
  } else if (mode==='con') {
    const cs = [...D.con].sort((a, b) => D.cyears.get(b[0]).length-D.cyears.get(a[0]).length || Math.max(...D.cyears.get(b[0]))-Math.max(...D.cyears.get(a[0])));
    sel.append(new Option('全部回收考點：出現 4 年以上（'+cs.filter(c => D.cyears.get(c[0]).length>=4).reduce((n, c) => n+c[1].length, 0)+' 題）', '*4'));
    sel.append(new Option('113–115 考過、且出現 3 年以上', '*r'));
    for (const n of [4,3,2]) sel.append(el('optgroup',{label:n===4 ? '出現 4 年以上' : '出現 '+n+' 年'}, ...cs.filter(([c]) => n===4 ? D.cyears.get(c).length>=4 : D.cyears.get(c).length===n).map(([c, ids]) => new Option(c+' · '+D.cyears.get(c).map(y => y-100).join('/')+'（'+ids.length+' 題）', c))));
  } else if (mode==='nobel') {
    const all = [...new Set([...D.nobel.flatMap(n => n[2]), ...D.nobelq])];
    sel.append(new Option('全部諾貝爾獎相關題（'+all.length+' 題）', '*'));
    for (const [y, t, ids] of D.nobel) if (ids.length) sel.append(new Option(y+' '+t+'（'+ids.length+' 題）', String(y)));
  } else if (mode==='review') {
    sel.append(new Option('12 題', '12')); sel.append(new Option('20 題', '20'));
  } else if (mode==='smu') {
    for (let y=114; y>=109; y--) { sel.append(new Option('私醫 '+y+' 年 · 練習', 'p'+y)); sel.append(new Option('私醫 '+y+' 年 · 模擬考', 'm'+y)); }
    sel.append(new Option('私醫 109–114 全部（依子題排序）', 'all'));
  } else if (mode==='week') {
    for (const w of D.weeks) if (w.subs.some(x => !x.l)) sel.append(new Option('第 '+w.w+' 週 · '+w.title+'（主力子題）', w.w));
    if (!was) sel.value = currentWeek();
  } else {
    for (let y=115; y>=104; y--) {
      const has = D.answered.includes(y);
      if (mode==='mock' && !has) continue;
      sel.append(new Option(y+' 年 · '+(y<=109 ? '五選一' : '四選一')+' · '+(D.family[y] || '')+' 型'+(has ? '' : ' · 無官方答案（自評）'), y));
    }
  }
  if (was && [...sel.options].some(o => o.value===was)) sel.value = was;
  $('bopts').hidden = mode==='mock' || mode==='review'; $('bsmuL').hidden = !(mode==='sub' || mode==='week');
  $('bnote').textContent = mode==='review' ? '從前幾週抽題，間隔逐漸拉長（上週、兩週前、四週前、八週前），優先抽答錯的題目和回收考點。每週至少做一次。' : mode==='smu' ? '私醫聯招轉學生考試，109–114 年，四選一、答錯 −0.7。只用來加練題量，不列入中國醫的統計與規律。' : mode==='mock' ? '照題號作答，交卷後才對答案。110 年起答對 +2、答錯 −0.7；109 年以前不倒扣。只列有官方答案的年度。' : '';
  $('bgo').textContent = (mode==='mock' || (mode==='smu' && $('bpick').value[0]==='m')) ? '開始模擬考' : '開始';
}
$('bgo').onclick = () => {
  const v = $('bpick').value;
  let list, title;
  if (mode==='sub') { const [c, s] = v.split('|'); list = bySub(c, s); title = s; }
  if (mode==='con') {
    const pick = v==='*4' ? D.con.filter(([c]) => D.cyears.get(c).length>=4) : v==='*r' ? D.con.filter(([c]) => D.cyears.get(c).length>=3 && Math.max(...D.cyears.get(c))>=113) : D.con.filter(([c]) => c===v);
    list = [...new Set(pick.flatMap(([, ids]) => ids))].map(i => D.byId.get(i)).sort((a, b) => b.y-a.y || a.n-b.n);
    title = v==='*4' ? '回收考點（4 年以上）' : v==='*r' ? '近年回收考點' : v;
  }
  if (mode==='nobel') {
    const ids = v==='*' ? [...new Set([...D.nobel.flatMap(n => n[2]), ...D.nobelq])] : D.nobel.find(n => String(n[0])===v)[2];
    list = ids.map(i => D.byId.get(i)).sort((a, b) => b.y-a.y || a.n-b.n); title = v==='*' ? '諾貝爾獎' : v+' 諾貝爾獎';
  }
  if (mode==='week') { const w = D.weeks.find(x => String(x.w)===v); list = w.subs.filter(x => !x.l).flatMap(x => bySub(x.c, x.s)); title = '第 '+w.w+' 週'; }
  if (mode==='year' || mode==='mock') { list = D.questions.filter(q => String(q.y)===v); title = v+' 年'; }
  if (mode==='mock') return startPractice(list, v+' 年模擬考', 'mock');
  if (mode==='review') return startReview(+v);
  if (mode==='smu') {
    if (v==='all') { list = [...D.extra].sort((a, b) => D.chapters.indexOf(a.c)-D.chapters.indexOf(b.c) || a.s.localeCompare(b.s)); title = '私醫聯招'; }
    else { list = D.extra.filter(q => String(q.y)===v.slice(1)); title = '私醫 '+v.slice(1)+' 年'; if (v[0]==='m') return startPractice(list, title+'模擬考', 'mock'); }
  }
  if ($('bsmu').checked && (mode==='sub' || mode==='week')) { const keys = new Set(list.map(q => subKey(q.c, q.s))); list = list.concat(D.extra.filter(q => keys.has(subKey(q.c, q.s)))); }
  if ($('bfresh').checked) list = list.filter(q => !last.has(q.id));
  if ($('bshuffle').checked) list = shuffle(list);
  if (!list.length) return say('這個範圍的題目都做過了。');
  startPractice(list, title);
};
function startPractice(list, title, m='practice') {
  if (!list.length) return say('這個範圍沒有題目。');
  P = {list, i:0, mode:m, title, res:[], start:Date.now()};
  say('');
  if (btab!=='drill') { btab = 'drill'; for (const b of $('btabs').children) b.classList.toggle('on', b.dataset.b==='drill'); for (const x of ['plan','note','drill','wrong','rule']) $('b-'+x).hidden = x!=='drill'; }
  $('bsetup').hidden = true; $('bq').hidden = false;
  clearInterval(timer);
  if (m==='mock') timer = setInterval(tick, 1000);
  renderQ();
  window.scrollTo({top: $('bio').offsetTop - 8});
}
const mmss = ms => { const s = Math.floor(ms/1000); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
function tick() { const t = $('btimer'); if (t && P) t.textContent = '已用 '+mmss(Date.now()-P.start); }
async function record(items, m) {
  try {
    await api('bio/answer', {items: items.map(({q, L, g}) => ({qid:q.id, choice:L, correct:g ? 1 : 0})), mode:m});
    for (const {q, L, g} of items) if (L) { const o = last.get(q.id); last.set(q.id, {qid:q.id, choice:L, correct:g ? 1 : 0, n:(o?.n || 0)+1}); }
  } catch (error) { say('作答沒有存到：'+error.message); }
}
function renderQ() {
  const q = P.list[P.i], box = $('bq'), mock = P.mode==='mock';
  const prev = last.get(q.id);
  put(box, 
    el('p',{className:'eyebrow', textContent:P.title+' · '+(P.i+1)+' / '+P.list.length}),
    mock ? el('p',{className:'muted', id:'btimer', textContent:'已用 '+mmss(Date.now()-P.start)}) : null,
    el('p',{className:'muted', textContent:yname(q)+(mock ? '' : ' · '+q.c+' › '+q.s)+(!mock && prev ? ' · 上次'+(prev.correct ? '答對' : '答錯') : '')}),
    q.f ? el('p',{className:'figwarn', textContent:'本題有圖或表，請對照紙本試卷'+yname(q)+'。'}) : null,
    el('div',{className:'qtext', textContent:q.t}));
  const opts = el('div',{className:'options bopts'}), fb = el('div',{className:'feedback'});
  for (const L of 'ABCDE'.slice(0, q.o)) opts.append(btn(L, () => answer(q, L, opts, fb)));
  const acts = el('div',{className:'actions'}, btn('不作答', () => answer(q, '', opts, fb), 'secondary'), btn(mock ? '交卷' : '結束', () => mock ? finishMock() : endPractice(), 'secondary'));
  box.append(opts, fb, acts);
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
    el('div',{}, el('span',{className:'lb', textContent:'考點　'}), q.k),
    el('div',{className:'muted', textContent:q.c+' › '+q.s+(q.g ? ' · '+q.g : '')}),
    ...(D.qcon.get(q.id) || []).map(n => el('div',{className:'recyc', textContent:'回收考點「'+n+'」：'+D.cyears.get(n).join('、')+' 年'})),
    btn(P.i+1<P.list.length ? '下一題' : '看結果', next, 'wide'));
}
function answer(q, L, opts, fb) {
  if (P.mode==='mock') { P.res[P.i] = {q, L}; return next(); }
  if (!L) return next();
  const g = grade(q, L);
  lock(opts, q, L, g);
  if (g!==null) { P.res.push({q, L, g}); record([{q, L, g}], 'practice'); return reveal(q, fb, g ? '答對' : '答錯'); }
  put(fb, el('p',{className:'muted', textContent:'這一年沒有官方答案，請對照解答後自評：'}),
    el('div',{className:'actions two'},
      btn('我答對', () => { P.res.push({q, L, g:true}); record([{q, L, g:true}], 'practice'); reveal(q, fb, '答對（自評）'); }),
      btn('我答錯', () => { P.res.push({q, L, g:false}); record([{q, L, g:false}], 'practice'); reveal(q, fb, '答錯（自評）'); }, 'secondary')));
}
function next() {
  P.i++;
  if (P.i < P.list.length) { renderQ(); window.scrollTo({top: $('bio').offsetTop - 8}); return; }
  P.mode==='mock' ? finishMock() : endPractice();
}
function endPractice() {
  const r = P.res, ok = r.filter(x => x.g).length, wrong = r.filter(x => !x.g).map(x => x.q);
  const box = $('bq');
  put(box, el('h3',{textContent:P.title+' · 練習結束'}),
    el('p',{textContent:r.length ? '作答 '+r.length+' 題，答對 '+ok+' 題（'+Math.round(ok/r.length*100)+'%）。' : '這次沒有作答。'}),
    wrong.length ? btn('重做這次答錯的 '+wrong.length+' 題', () => startPractice(wrong, P.title+' · 錯題')) : null,
    btn('回到選題', () => { P = null; clearInterval(timer); renderDrill(); }, 'secondary'));
}
function finishMock() {
  clearInterval(timer);
  const used = Date.now()-P.start, items = P.list.map((q, i) => { const L = P.res[i]?.L || ''; return {q, L, g:grade(q, L)}; });
  record(items, 'mock');
  const y = P.list[0].y, right = items.filter(x => x.g).length, blank = items.filter(x => !x.L && !x.g).length, wrongN = items.length-right-blank;
  const pen = !!P.list[0].src || y>=110;
  const score = !pen ? right*2 : Math.round((right*2 - wrongN*0.7)*10)/10;
  const per = new Map(D.chapters.map(c => [c, [0,0]]));
  for (const x of items) { const p = per.get(x.q.c); p[1]++; if (x.g) p[0]++; }
  const wrongQs = items.filter(x => !x.g).map(x => x.q);
  const tbl = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'章'}), el('th',{textContent:'對 / 題'})),
    ...[...per].filter(([,p]) => p[1]).map(([c, p]) => el('tr',{}, el('td',{textContent:c}), el('td',{textContent:p[0]+' / '+p[1]}))));
  const list = el('div',{}, ...items.filter(x => !x.g).map(x => el('div',{className:'wq'},
    el('span',{textContent:x.q.n+'. '+x.q.c+' › '+x.q.s}), el('small',{className:'muted', textContent:' 你選 '+(x.L || '—')+' · 正解 '+ansText(x.q.a)}))));
  put($('bq'), el('h3',{textContent:P.title+' · 成績'}),
    el('div',{className:'stats small'}, el('div',{}, el('strong',{textContent:String(score)}), '分（滿分 100）'), el('div',{}, el('strong',{textContent:right+' / '+wrongN+' / '+blank}), '對 / 錯 / 未答'), el('div',{}, el('strong',{textContent:mmss(used)}), '作答時間')),
    pen ? el('p',{className:'muted', textContent:'計分：答對 +2，答錯 −0.7，未答 0。'}) : el('p',{className:'muted', textContent:'計分：109 年以前每題 2 分，不倒扣。'}),
    tbl, wrongQs.length ? el('h3',{textContent:'錯題與未答'}) : null, list,
    wrongQs.length ? btn('逐題重做（看詳解與考點）', () => startPractice(wrongQs, P.title+' · 錯題'), 'wide') : null,
    btn('回到選題', () => { P = null; renderDrill(); }, 'secondary'));
}

/* ---------- 錯題 ---------- */
function renderWrong() {
  const wrong = D.all.filter(q => { const a = last.get(q.id); return a && a.choice && !a.correct; });
  const box = $('bwrong');
  box.replaceChildren();
  if (!wrong.length) return box.append(el('p',{className:'muted', textContent:'目前沒有錯題。最近一次答錯的題目會出現在這裡，重做答對就會移出。'}));
  box.append(el('p',{textContent:'共 '+wrong.length+' 題（以最近一次作答為準）。'}), btn('全部重做（打亂）', () => startPractice(shuffle(wrong), '錯題本'), 'wide'));
  const groups = new Map();
  for (const q of wrong) { const k = subKey(q.c, q.s); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); }
  const order = k => D.chapters.indexOf(k.split('|')[0]);
  for (const [k, qs] of [...groups].sort((a, b) => order(a[0])-order(b[0]) || b[1].length-a[1].length)) {
    const [c, s] = k.split('|');
    const d = el('details',{className:'tcard'}, el('summary',{}, el('strong',{textContent:s}), el('small',{className:'muted', textContent:'  '+c+' · '+qs.length+' 題'})));
    for (const q of qs.sort((a, b) => (a.src ? 1 : 0)-(b.src ? 1 : 0) || b.y-a.y || a.n-b.n)) {
      const r = el('div',{className:'wq'}, el('span',{textContent:(q.src ? '私醫 ' : '')+q.y+'-'+q.n+'　'+q.k}));
      r.append(btn('重做', () => startPractice([q], '錯題 '+(q.src ? '私醫 ' : '')+q.y+'-'+q.n), 'secondary'));
      d.append(r);
    }
    d.append(btn('重做這個子題的錯題', () => startPractice(qs, s+' · 錯題')));
    box.append(d);
  }
}

/* ---------- 規律 ---------- */
function renderRule() {
  const box = $('brule'), years = Object.keys(D.family).map(Number).sort((a, b) => a-b);
  const seenBy = (q, lo) => (D.qcon.get(q.id) || []).some(n => D.cyears.get(n).some(y => y<q.y && y>=lo));
  const rec = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'年'}), el('th',{textContent:'考過的觀念'}), el('th',{textContent:'前 3 年內考過'})));
  for (let y=115; y>=106; y--) { const qs = D.questions.filter(q => q.y===y); rec.append(el('tr',{}, el('th',{textContent:String(y)}), el('td',{textContent:qs.filter(q => seenBy(q, 0)).length+' / 50'}), el('td',{textContent:String(qs.filter(q => seenBy(q, y-3)).length)}))); }
  const gaps = {};
  for (const ys of D.cyears.values()) for (let i=1;i<ys.length;i++) { const g = Math.min(ys[i]-ys[i-1], 5); gaps[g] = (gaps[g] || 0)+1; }
  const top = [...D.con].filter(([c]) => D.cyears.get(c).length>=4).sort((a, b) => D.cyears.get(b[0]).length-D.cyears.get(a[0]).length);
  const conRow = ([c, ids]) => { const qs = ids.map(i => D.byId.get(i)), done = qs.filter(q => last.has(q.id)), ok = done.filter(q => last.get(q.id).correct).length;
    return el('div',{className:'wq'}, el('span',{}, el('strong',{textContent:c}), el('small',{className:'muted', textContent:'  '+D.cyears.get(c).join('、')+(done.length ? ' · 已做 '+done.length+'/'+qs.length+'，對 '+ok : '')})), btn('刷 '+qs.length+' 題', () => startPractice(qs.sort((a, b) => b.y-a.y || a.n-b.n), c), 'secondary')); };
  const both = D.con.filter(([c]) => D.cyears.get(c).includes(114) && D.cyears.get(c).includes(115));
  const avg = D.chapters.map((c, i) => { const v = years.filter(y => D.counts[y]).map(y => D.counts[y][i]); return [c, v.reduce((a, b) => a+b, 0)/v.length, Math.min(...v), Math.max(...v)]; }).sort((a, b) => b[1]-a[1]);
  const avgT = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'章'}), el('th',{textContent:'平均'}), el('th',{textContent:'最少–最多'})), ...avg.map(([c, m, lo, hi]) => el('tr',{}, el('td',{textContent:c}), el('td',{textContent:m.toFixed(1)}), el('td',{textContent:lo+'–'+hi}))));
  const max = Math.max(...years.flatMap(y => D.counts[y] || []));
  const heat = el('table',{className:'heat grid'}, el('tr',{}, el('th',{textContent:'年'}), ...D.chapters.map(c => el('th',{textContent:SHORT[c] || c}))));
  for (const y of [...years].reverse()) {
    if (!D.counts[y]) continue;
    const tr = el('tr',{}, el('th',{textContent:y+' '+D.family[y]}));
    for (const v of D.counts[y]) { const td = el('td',{textContent:v || ''}); td.style.setProperty('background', 'rgba(33,78,61,'+(v/max*0.85).toFixed(2)+')'); if (v/max>0.45) td.style.setProperty('color', '#fff'); tr.append(td); }
    heat.append(tr);
  }
  const mineT = el('table',{className:'heat'}, el('tr',{}, el('th',{textContent:'章'}), el('th',{textContent:'已做'}), el('th',{textContent:'答對率'})),
    ...D.chapters.map(c => { const all = D.questions.filter(q => q.c===c), qs = all.filter(q => last.has(q.id)), ok = qs.filter(q => last.get(q.id).correct).length; return el('tr',{}, el('td',{textContent:c}), el('td',{textContent:qs.length+' / '+all.length}), el('td',{textContent:qs.length ? Math.round(ok/qs.length*100)+'%' : '—'})); }));
  put(box,
    el('h3',{textContent:'考點回收'}),
    el('p',{textContent:'把 104–115 年的題目依「同一個具體觀念」歸成 '+D.con.length+' 組。近年大半題目考的是以前考過的觀念，而且越近的年份越容易再考。'}),
    rec,
    el('p',{className:'muted', textContent:'同一觀念兩次出現的間隔：隔 1 年 '+gaps[1]+' 次、2 年 '+gaps[2]+' 次、3 年 '+gaps[3]+' 次、4 年 '+gaps[4]+' 次、5 年以上 '+gaps[5]+' 次。'}),
    el('div',{className:'ans', textContent:'最值得寫熟：113–115 年的題目，以及下面出現 4 年以上的觀念。'}),
    el('h3',{textContent:'出現 4 年以上的觀念（'+top.length+' 個）'}), ...top.map(conRow),
    el('h3',{textContent:'114、115 連續兩年都考'}), ...both.map(conRow),
    el('p',{className:'muted', textContent:'觀念分組是依考點人工判斷，邊界有主觀成分。刷題的「回收考點」可以選任一觀念或全部。'}),
    el('h3',{textContent:'諾貝爾生理醫學獎'}),
    el('p',{textContent:'歷屆常考諾貝爾獎主題，115 年就有 11 題，連考前半年才頒的 2025 年獎（調節性 T 細胞）都考了。116 年要特別準備 2026 年的光遺傳學，以及還沒考過的幾屆。'}),
    el('div',{}, ...[...D.nobel].reverse().map(([y, t, ids]) => el('div',{className:'wq'+(ids.length ? '' : ' fresh')}, el('span',{}, el('strong',{textContent:y+' '}), t, el('small',{className:'muted', textContent:ids.length ? '  考過：'+[...new Set(ids.map(i => i.slice(0,3)))].join('、') : '  還沒考過'})), ids.length ? btn('刷 '+ids.length+' 題', () => startPractice(ids.map(i => D.byId.get(i)), y+' 諾貝爾獎'), 'secondary') : null))),
    el('h3',{textContent:'各章平均題數（99–115）'}),
    el('p',{className:'muted', textContent:'每章都有過爆量的年份，讀書時間按平均分配，但每章都要能拿分。'}), avgT,
    el('h3',{textContent:'各年各章題數'}), el('div',{className:'scroll'}, heat),
    el('h3',{textContent:'年型（僅供參考）'}),
    el('p',{className:'muted', textContent:'E 型偏演化・生態・遺傳・植物，P 型偏生理・分子・生化・細胞，M 型微生物大量。年型是依題數分的，樣本只有 17 年，P 型不連續、P 後多接 E 都可能只是巧合，不建議據此押題。'}),
    el('div',{className:'fseq'}, ...years.map(y => el('span',{className:'fam f'+(D.family[y]==='混合' ? 'X' : D.family[y]), textContent:y+' '+D.family[y]}))),
    el('h3',{textContent:'我的各章答對率'}), mineT);
}
$('bpick').onchange = () => { if (mode==='smu') $('bgo').textContent = $('bpick').value[0]==='m' ? '開始模擬考' : '開始'; };

/* ---------- 筆記 ---------- */
let NW = null;
function openNote(w) { NW = w; bshow('note'); }
function inline(t) {
  // **粗體**、{104-26} 中國醫題號、{P112-7} 私醫題號
  const out = []; const re = /\*\*(.+?)\*\*|\{(P?1\d{2}-\d{1,2})\}/g; let m, i = 0;
  while ((m = re.exec(t))) {
    if (m.index>i) out.push(t.slice(i, m.index));
    if (m[1]) out.push(el('strong',{textContent:m[1]}));
    else { const ref = m[2], q = D.byId.get(ref); out.push(q ? Object.assign(el('button',{className:'qref'+(last.has(q.id) ? (last.get(q.id).correct ? ' ok' : ' bad') : ''), textContent:(q.src ? '私醫 '+ref.slice(1) : ref), title:'做這題'}), {onclick:() => startPractice([q], '筆記 · '+ref)}) : ref); }
    i = re.lastIndex;
  }
  if (i<t.length) out.push(t.slice(i));
  return out;
}
const CALLOUT = {'重點':'key','公式':'formula','陷阱':'trap','關聯':'link','重出':'repeat','提示':'tip'};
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
        const k = 'bnote|'+w+'|'+(ck++), on = !!prog.get(k)?.rd;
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
  if (!ws.length) return put($('bnotes'), el('p',{className:'muted', textContent:'筆記還沒做好。'}));
  if (!NW || !D.notes[NW]) NW = ws.includes(Math.min(currentWeek(), 13)) ? Math.min(currentWeek(), 13) : ws[ws.length-1];
  const wk = D.weeks.find(x => x.w===NW);
  const pick = el('div',{className:'chips'}, ...D.weeks.filter(w => w.w<=13).map(w => { const has = !!D.notes[w.w]; const b = btn('第 '+w.w+' 週', () => { NW = w.w; renderNote(); }, (w.w===NW ? '' : 'secondary ')+'chip'); b.disabled = !has; if (!has) b.title = '這週的筆記會在前一週週日做好'; return b; }));
  put($('bnotes'), pick,
    el('h2',{className:'ntitle', textContent:'第 '+NW+' 週 · '+wk.title}),
    el('p',{className:'muted', textContent:wk.from+'–'+wk.to+'　題號可以點，直接做那一題；綠色是答對過、紅色是答錯過。'}),
    mdRender(D.notes[NW], NW),
    btn('回到計畫頁', () => bshow('plan'), 'wide secondary'));
  window.scrollTo(0, 0);
}
