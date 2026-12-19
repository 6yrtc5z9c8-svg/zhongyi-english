import {readWords} from './xlsx.js';
import {readReading} from './docx.js';
const $ = id => document.getElementById(id);
const el = (tag, props={}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
let key = sessionStorage.getItem('studyKey') || localStorage.getItem('studyKey') || '';
let busy = false;

async function api(path, body) {
  const response = await fetch('/api/'+path, {
    method: body===undefined?'GET':'POST',
    headers: {Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body: body===undefined?undefined:JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
async function run(action) {
  if (busy) return;
  busy = true;
  $('status').textContent = '處理中…';
  try { $('status').textContent = await action() || ''; }
  catch (error) { $('status').textContent = error.message; }
  finally { busy = false; }
}

/* ---------- 分類 ---------- */
const DOMAINS = ['性格・態度・情緒','論證・溝通・評價','權力・政治・法律・金錢','危害・困難','其他'];
const CN_SUBS = ['轉折・讓步','對比','因果','遞進・補充','舉例・說明','條件','總結・時序'];
const CATS = [
  ['all','全部'], ['wrong','答錯'],
  ['tier:S+','歷屆 S+'], ['tier:S','歷屆 S'], ['tier:A','歷屆 A'], ['tier:B','歷屆 B'],
  ['adv','GRE 進階'], ['S','GRE 考過'], ...DOMAINS.map(d => ['dom:'+d, 'GRE・'+d]),
  ['cat:片語','片語'], ['sub:慣用語','慣用語'], ['sub:片語動詞','片語動詞'],
  ['cat:轉折詞','轉折詞'], ...CN_SUBS.map(s => ['sub:'+s, '轉折・'+s.replace('轉折・','')]),
  ['cat:搭配詞','搭配詞'],
  ['cat:閱讀字','歷屆閱讀字'], ['sub:重複出現','閱讀字・重複出現'],
  ['cat:AWL','AWL 學術字'], ...[1,2,3,4,5,6,7,8,9,10].map(n => ['sub:AWL '+n, 'AWL・第 '+n+' 表'])
,
  ['cat:GRE 960','GRE 960'], ['cat:片語慣用語','片語慣用語'], ['cat:干擾字','歷屆干擾字'], ['sub:變成答案','干擾・後來變答案'], ['sub:多年干擾','干擾・兩年以上'], ['sub:一般干擾','干擾・其他']];
const catName = k => CATS.find(c => c[0]===k)?.[1] || k;
const GROUPS = [['全部',['all']],['答錯',['wrong']],['歷屆',['tier:S+','tier:S','tier:A','tier:B']],['GRE 960',['cat:GRE 960']],['GRE 進階',['adv','S',...DOMAINS.map(d=>'dom:'+d)]],
  ['片語',['cat:片語','sub:慣用語','sub:片語動詞','cat:片語慣用語']],['轉折詞',['cat:轉折詞',...CN_SUBS.map(s=>'sub:'+s)]],['搭配詞',['cat:搭配詞']],
  ['閱讀字',['cat:閱讀字','sub:重複出現']],['AWL',['cat:AWL',...[1,2,3,4,5,6,7,8,9,10].map(n=>'sub:AWL '+n)]],
  ['干擾字',['cat:干擾字','sub:變成答案','sub:多年干擾','sub:一般干擾']]];
const SUBNAME = k => k==='adv' ? '全部' : k.startsWith('cat:') ? '全部' : k==='S' ? '中國醫考過' : catName(k).replace(/^(GRE・|轉折・|歷屆 |閱讀字・|AWL・|干擾・)/,'');
// 字形常見、但 GRE 取的是冷僻義的字：文章裡不標 GRE 色，免得滿篇都是
const PLAIN = new Set('start afford check row flag dog fell stem wax raft tender summit resolve keen sage pine arch gall buck cow hound husband flush graft hail hedge beg champion moment qualify involved telling maintain obtain prevail divert compound frustrate degrade quail rash antic expansive forthcoming earnest resignation reservation wanting economical constraint constituent delegate censor liberate glut mar dispatch becoming cardinal ford inter kindle muted myriad melee foster latent explicit inherent discern invoke denote differentiate elaborate divine luminous'.split(' '));
let bank = null, wrongSet = new Set();
const T = {term:0, meaning:1, source:2, priority:3, tier:4, years:5, positions:6, domain:7, cats:8};
const MAIN = ['片語','轉折詞','搭配詞'];
const mainCat = r => r[T.cats].find(x => MAIN.includes(x[0])) || null;
const subOf = (r, c) => r[T.cats].find(x => x[0]===c)?.[1] || '';
function matches(r, k) {
  if (k==='all') return true;
  if (k==='wrong') return wrongSet.has(r[0].toLowerCase());
  if (k==='adv') return !!r[T.domain];
  if (k==='S') return !!r[T.domain] && r[T.years] && /^S/.test(r[T.tier]);
  const [kind, arg] = [k.slice(0,k.indexOf(':')), k.slice(k.indexOf(':')+1)];
  if (kind==='tier') return r[T.tier]===arg && !!r[T.years];
  if (kind==='dom') return r[T.domain]===arg;
  if (kind==='cat') return r[T.cats].some(x => x[0]===arg);
  if (kind==='sub') return r[T.cats].some(x => x[1]===arg);
  return false;
}
async function loadBank(force) {
  if (bank && !force) return bank;
  const data = await api('wordlist');
  const byTerm = new Map();
  for (const r of data.rows) byTerm.set(r[0].toLowerCase(), r);
  for (const r of data.rows) r[T.cats] = (r[T.cats]||'').split('|').filter(Boolean).map(x => [x.slice(0,x.indexOf(':')), x.slice(x.indexOf(':')+1)]);
  const phrases = data.rows.filter(r => mainCat(r) && r[0].includes(' ')).map(r => ({r, re: phraseRe(r[0], mainCat(r)[1])})).sort((a,b) => b.r[0].length-a.r[0].length);
  bank = {rows: data.rows.sort((a,b) => (b[T.priority]-a[T.priority]) || a[0].localeCompare(b[0])), byTerm, at: data.at, phrases};
  return bank;
}
const IRREG = {bring:'brought',catch:'caught',come:'came',run:'ran',stand:'stood',take:'took',give:'gave',hang:'hung',make:'made',see:'saw|seen',fall:'fell|fallen',get:'got|gotten',throw:'threw|thrown',hit:'hit',put:'put',beat:'beat|beaten',lose:'lost',stir:'stirred',call:'called',deal:'dealt',fire:'fired',kick:'kicked'};
function phraseRe(term, sub) {
  const esc = v => v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const toks = term.toLowerCase().replace(/[,]/g,'').split(/\s+/);
  const parts = toks.map((t, i) => {
    if (t==="one's") return "(?:one's|my|your|his|her|its|our|their|[a-z]+['’]s)";
    if (t==='sb' || t==='someone') return "[a-z]+";
    if (i===0 && (sub==='片語動詞' || sub==='慣用語') && /^[a-z]{3,}$/.test(t)) {
      const st = t.replace(/e$/,'');
      return '(?:'+esc(st)+'(?:e|es|s|ed|d|ing)?'+(IRREG[t] ? '|'+IRREG[t] : '')+')';
    }
    if (i===toks.length-1 && /^(conclusion|skill|norm)s?$/.test(t)) return esc(t.replace(/s$/,''))+'s?';
    return esc(t).replace("'","['’]");
  });
  const gap = sub==='片語動詞' ? '(?:\\s+(?:it|them|him|her|this|that|up))?' : '';
  return new RegExp('\\b'+parts[0]+gap+parts.slice(1).map(p => '\\s+'+p).join('')+'\\b','gi');
}
function findWord(word) {
  if (!bank) return null;
  const w = word.toLowerCase().replace(/’/g,"'").replace(/^[^a-z]+|[^a-z]+$/g,'');
  const c = [w];
  if (/(ies|ied)$/.test(w)) c.push(w.slice(0,-3)+'y');
  if (w.endsWith('es')) c.push(w.slice(0,-2));
  if (w.endsWith('s')) c.push(w.slice(0,-1));
  if (w.endsWith('ed')) c.push(w.slice(0,-2), w.slice(0,-1), w.slice(0,-3));
  if (w.endsWith('ing')) c.push(w.slice(0,-3), w.slice(0,-3)+'e', w.slice(0,-4));
  if (w.endsWith('ly')) c.push(w.slice(0,-2));
  for (const x of c) { const r = bank.byTerm.get(x); if (r) return r; }
  return null;
}
function labels(r) {
  const out = [];
  if (r[T.years]) out.push('歷屆 '+(r[T.tier]||'')+' · '+r[T.years]);
  if (r[T.domain]) out.push('GRE・'+r[T.domain]);
  for (const [c, s] of r[T.cats]) out.push(c+(s ? '・'+s : ''));
  return out;
}

/* ---------- 分頁 ---------- */
function show(tab) {
  for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.tab===tab);
  for (const t of ['today','read','list','quiz','set']) $('tab-'+t).hidden = t!==tab;
  if (tab==='list') run(renderList);
  if (tab==='today') renderToday();
}
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.tab); };

/* ---------- 狀態 ---------- */
let info0 = null;
function shortTitle(title) {
  if (['歷屆錯字本','GRE 960 單字本','中高階單字本','片語單字本','短文生字本','醫學術語本','AWL 單字本'].includes(title)) return title;
  const p = info0?.passages.find(x => x.title===title), [a, b=''] = title.split('｜');
  const name = (b.replace(/^[A-Za-z’' -]{12,}(?=[^\x00-\x7f])/,'') || b || a).trim();
  const n = title.startsWith('GRE') ? 'G'+(a.match(/\d+/)?.[0] || '') : title.startsWith('補充') ? (a.match(/R\d+/)?.[0] || '') : title.startsWith('真題風格') ? (a.match(/E\d+/)?.[0] || '') : p ? String(p.ord+1).padStart(2,'0') : '';
  return (n ? n+' ' : '')+name;
}
async function state(quiet) {
  const info = await api('state');
  info0 = info;
  $('dueCount').textContent = info.reading.due;
  $('readingExam').textContent = info.reading.exam;
  $('wrongCount').textContent = info.wrongTotal;
  $('bankInfo').textContent = '字庫共 '+info.words+' 筆';
  $('wrongWords').textContent = info.wrong.join('、') || '目前沒有答錯待加強的單字。';
  wrongSet = new Set(info.wrong.map(w => w.toLowerCase()));
  const ps = $('passage'), chosen = ps.value;
  ps.replaceChildren(...info.passages.map(p => new Option(shortTitle(p.title)+' · 今日 '+capDue(p.title, p.due), p.title)));
  if (info.passages.some(p => p.title===chosen)) ps.value = chosen;
  const sc = $('scope'), was = sc.value;
  const g1 = el('optgroup',{label:'閱讀複習（間隔重複）'}, new Option('全部文章 · 今日到期 '+info.reading.due, 'r:'),
    ...info.passages.map(p => new Option(shortTitle(p.title)+' · 今日 '+capDue(p.title, p.due), 'r:'+p.title)));
  const g2 = el('optgroup',{label:'分類加練（AI 克漏字）'}, ...CATS.map(([k,n]) => new Option(n, 'q:'+k)));
  sc.replaceChildren(g1, g2);
  sc.value = was && [...sc.options].some(o => o.value===was) ? was : 'r:';
  refreshStart();
  $('passageList').textContent = info.passages.length
    ? '已匯入 '+info.passages.length+' 篇、'+info.reading.words+' 個閱讀單字，其中 '+info.reading.exam+' 個在複習範圍。'
    : '尚未匯入閱讀檔。';
  $('study').hidden = false;
  $('login').hidden = true;
  if (!quiet && !$('tab-today').hidden) renderToday();
}
let aheadMode = false;
function refreshStart() {
  const v = $('scope').value;
  aheadMode = false;
  if (v.startsWith('r:')) {
    const t = v.slice(2), p = info0?.passages.find(x => x.title===t), due = p ? capDue(t, p.due) : Math.max(0, Math.min(info0?.reading.due || 0, (loadPlan().reviewCap || 60) - pcount(ALL_SCOPE)));
    aheadMode = !due && !(capped(t) && pcount(t)>=PER_PASSAGE);
    if (capped(t) && pcount(t)>=PER_PASSAGE) { $('start').textContent = '今天這篇完成了'; $('scopeNote').textContent = '每篇每天練 '+PER_PASSAGE+' 個字，明天再繼續。'; return; }
    $('start').textContent = due ? '複習 '+due+' 字' : '提前複習';
    $('scopeNote').textContent = due ? '' : '今天這個範圍沒有到期的字，可以提前複習。';
  } else {
    $('start').textContent = '出題';
    const k = v.slice(2), n = bank ? bank.rows.filter(r => matches(r, k)).length : null;
    $('scopeNote').textContent = n===null ? '' : catName(k)+'：'+n+' 筆';
  }
}
$('scope').onchange = refreshStart;
$('auth').onsubmit = event => {
  event.preventDefault();
  run(async () => {
    key = $('key').value.trim();
    await state();
    localStorage.setItem('studyKey',key);
    $('key').value = '';
    loadBank().then(refreshStart).catch(() => {});
  });
};
$('logout').onclick = () => {
  if (busy) return;
  localStorage.removeItem('studyKey');
  sessionStorage.removeItem('studyKey');
  location.reload();
};

/* ---------- 作答共用 ---------- */
function resultNodes(result) {
  const head = result.correct ? '答對了' : '答錯了，已加入待複習';
  if (!result.reading) return [[head+'　正解：'+result.answer, result.meaning, hideLocked(result.explanation)].join('\n')];
  const t = result.term, main = [], more = [];
  for (const line of hideLocked(result.explanation||'').split('\n')) (line.startsWith(t+' ')||line.startsWith(t+'：')||/^(中國醫考題字|GRE 目標字)：/.test(line) ? main : more).push(line);
  const box = el('div',{className:'ans'}); box.textContent = main.join('\n');
  const out = [head+'　正解：'+result.answer, box];
  if (result.glosses?.length) {
    out.push(el('div',{className:'gl'}, el('b',{textContent:'選項解析'}),
      ...result.glosses.map(g => el('div',{className:'glr'+(g.ok?' ok':g.opt===result.choice?' bad':'')},
        (g.ok?'✓ ':g.opt===result.choice?'✗ ':'・ '), el('span',{lang: g.zh?'zh-Hant':'en', textContent:g.opt}),
        el('span',{className:'glg', textContent: g.gloss ? (g.zh ? '　← '+g.gloss+' 的意思' : '　'+g.gloss) : '　（字庫裡沒有這個字的解釋）'})))));
  }
  if (more.length) {
    const d = el('details',{}, el('summary',{textContent:'整句翻譯・出處・近義詞'}), more.join('\n'));
    out.push(d);
  }
  return out;
}
function choices(container, feedback, id, options, after) {
  container.replaceChildren(...options.map(choice => {
    const button = el('button',{textContent:choice});
    button.onclick = () => run(async () => {
      const result = await api('answer',{id,choice});
      for (const option of container.children) {
        option.disabled = true;
        if (option.textContent===result.answer) option.classList.add('right');
        else if (option.textContent===result.choice) option.classList.add('wrong');
      }
      feedback.replaceChildren(...resultNodes(result));
      after?.(result);
      await state();
    });
    return button;
  }));
}
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function termPattern(term) {
  const word = "[\\w'’-]+";
  const parts = term.split(/\s+/).map(token => {
    if (/^[AB]$/.test(token)) return word+'(?:\\s+'+word+'){0,3}?';
    const lower = token.toLowerCase().replace(/’/g,"'");
    if (/^(one's|oneself|someone|something|sth|sb)$/.test(lower)) return word;
    if (lower==='be') return '(?:be|is|are|am|was|were|been|being)';
    let stem = lower;
    if (stem.length>=4) stem = stem.replace(/(e|y)$/,'');
    if (stem.length>=5) stem = stem.replace(/f$/,'');
    return escape(stem).replace("'","['’]")+"[a-z'’-]*";
  });
  return new RegExp('\\b('+parts.join('\\s+(?:'+word+'\\s+){0,2}?')+')','i');
}
function highlight(node, sentence, term) {
  const match = sentence.match(termPattern(term));
  if (!match) { node.textContent = sentence; return; }
  node.replaceChildren(sentence.slice(0,match.index), el('mark',{textContent:match[1]}), sentence.slice(match.index+match[1].length));
}
function blank(node, sentence) {
  const parts = sentence.split('____');
  node.replaceChildren(...parts.flatMap((part, i) => i===0 ? [part] : [el('span',{className:'gap', textContent:'＿＿＿＿'}), part]));
}
// 朗讀：用瀏覽器內建的英文語音（不需網路費用）；再按一次停止
let ttsVoice = null, ttsRun = 0;
function pickVoice() {
  const vs = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang));
  const score = v => (/natural|neural|online/i.test(v.name)?4:0) + (/en[-_]US/i.test(v.lang)?2:/en[-_]GB/i.test(v.lang)?1:0) + (/samantha|aria|jenny|google us/i.test(v.name)?3:0);
  return vs.sort((a, b) => score(b) - score(a))[0] || null;
}
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { ttsVoice = pickVoice(); };
// 預設用 Cloudflare 語音（較自然）；用 Web Audio 播放（iPhone 對 blob 音檔支援不穩）。失敗時改用瀏覽器內建語音
let actx = null, asrc = null;
const ttsMem = new Map();
function audioCtx() { actx ??= new (window.AudioContext || window.webkitAudioContext)(); return actx; }
async function cfAudio(text) {
  const t = text.replace(/\s+/g,' ').trim();
  if (ttsMem.has(t)) return ttsMem.get(t);
  const p = (async () => {
    const r = await fetch('/api/tts', {method:'POST', headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'}, body:JSON.stringify({text:t, voice:localStorage.getItem('ttsVoice')||'thalia'})});
    if (!r.ok) { let m = '語音失敗'; try { m = (await r.json()).error; } catch {} throw new Error(m); }
    const buf = await r.arrayBuffer();
    return await new Promise((ok, bad) => audioCtx().decodeAudioData(buf, ok, bad));
  })();
  ttsMem.set(t, p); p.catch(() => ttsMem.delete(t));
  return p;
}
// 放慢語速但不改變音高（WSOLA 時間伸縮）；結果快取，同一句只算一次
const stretchMem = new WeakMap();
function stretched(ab, rate) {
  const m = stretchMem.get(ab) || new Map(); stretchMem.set(ab, m);
  if (m.has(rate)) return m.get(rate);
  const sr = ab.sampleRate, x = ab.getChannelData(0), W = Math.round(sr*0.03), Hs = W>>1, tol = Math.round(sr*0.006), D = 4;
  const outLen = Math.ceil(x.length/rate) + W, y = new Float32Array(outLen), norm = new Float32Array(outLen);
  const win = new Float32Array(W); for (let i=0; i<W; i++) win[i] = 0.5 - 0.5*Math.cos(2*Math.PI*i/W);
  let prev = 0;
  for (let k=0, o=0; o+W<outLen; k++, o+=Hs) {
    const nominal = Math.round(o*rate);
    if (nominal+W+tol>=x.length) break;
    let best = nominal;
    if (k>0) {   // 找和上一段最接近的位置，避免接縫處的雜音
      const ref = prev+Hs; let bv = -Infinity;
      for (let d=-tol; d<=tol; d+=D) { const p = nominal+d; if (p<0) continue; let s = 0; for (let i=0; i<W; i+=D) s += x[p+i]*x[ref+i]; if (s>bv) { bv = s; best = p; } }
    }
    for (let i=0; i<W; i++) { y[o+i] += x[best+i]*win[i]; norm[o+i] += win[i]; }
    prev = best;
  }
  let n = outLen; while (n>0 && norm[n-1]===0) n--;
  for (let i=0; i<n; i++) if (norm[i]>1e-3) y[i] /= norm[i];
  const out = audioCtx().createBuffer(1, Math.max(n,1), sr); out.copyToChannel(y.subarray(0, Math.max(n,1)), 0);
  m.set(rate, out); return out;
}
function stopAudio() { try { asrc?.stop(); } catch {} asrc = null; }
function speakList(items, btn) {
  const run0 = ++ttsRun;
  stopAudio(); if ('speechSynthesis' in window) speechSynthesis.cancel();
  for (const x of document.querySelectorAll('.speaking')) x.classList.remove('speaking');
  if (btn?.dataset.on) { delete btn.dataset.on; btn.textContent = btn.dataset.label; return; }
  for (const b of document.querySelectorAll('button[data-on]')) { delete b.dataset.on; b.textContent = b.dataset.label; }
  if (btn) { btn.dataset.label ??= btn.textContent; btn.dataset.on = 1; btn.textContent = '■ 停止'; }
  let useCf = localStorage.getItem('ttsEngine')!=='browser';
  // iPhone：必須在按下按鈕的當下啟動音訊
  if (useCf) { try { const c = audioCtx(); c.resume(); const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); } catch { useCf = false; } }
  const rate = +(localStorage.getItem('ttsRate') || 1);
  let i = 0;
  const done = () => { for (const x of document.querySelectorAll('.speaking')) x.classList.remove('speaking'); if (btn) { delete btn.dataset.on; btn.textContent = btn.dataset.label; } };
  const browserSay = (it, then) => {
    if (!('speechSynthesis' in window)) { then(); return; }
    ttsVoice ??= pickVoice();
    const u = new SpeechSynthesisUtterance(it.text); u.lang = ttsVoice?.lang || 'en-US'; if (ttsVoice) u.voice = ttsVoice; u.rate = 0.92*rate;
    u.onend = then; u.onerror = then; speechSynthesis.speak(u);
  };
  const next = async () => {
    if (run0!==ttsRun) return;
    for (const x of document.querySelectorAll('.speaking')) x.classList.remove('speaking');
    if (i>=items.length) { done(); return; }
    const it = items[i++]; it.node?.classList.add('speaking');
    if (useCf) {
      try {
        const ab = await cfAudio(it.text);
        if (items[i]) cfAudio(items[i].text).catch(() => {});   // 先準備下一句
        if (run0!==ttsRun) return;
        const c = audioCtx(); await c.resume();
        const s = c.createBufferSource(); s.buffer = rate===1 ? ab : stretched(ab, rate); s.connect(c.destination);
        s.onended = () => { if (asrc===s) { asrc = null; rate<1 ? setTimeout(() => { if (run0===ttsRun) next(); }, Math.round(350/rate)) : next(); } };
        asrc = s; s.start(0); return;
      } catch (error) { useCf = false; $('status').textContent = 'Cloudflare 語音暫時不能用（'+(error?.message||error)+'），改用瀏覽器語音'; }
    }
    browserSay(it, next);
  };
  next();
}
function sayWord(w) { speakList([{text:w}]); }
function speakBtn(label, items) { const b = el('button',{className:'secondary tts', textContent:label}); b.onclick = e => { e.stopPropagation(); speakList(typeof items==='function' ? items() : items, b); }; return b; }
function wordify(node) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType===1) { wordify(child); continue; }
    if (child.nodeType!==3) continue;
    const parts = child.textContent.split(/([A-Za-z][A-Za-z'’-]*)/);
    child.replaceWith(...parts.map((part, i) => i%2===0 ? part : el('span',{className:'w', textContent:part})));
  }
}
function addButton(box, r, passage, en) {
  const b = el('button',{className:'secondary add', textContent:'＋ 加入複習'});
  b.onclick = async event => { event.stopPropagation(); b.disabled = true; try { const x = await api('reading/add',{passage, en, term:r.term, pos:r.pos||'', meaning:r.meaning}); b.textContent = x.already ? '已在複習範圍' : '已加入 ✓'; state(); } catch (error) { b.textContent = error.message; } };
  box.append(' ', b);
  // 已經在複習裡的字，一打開就顯示「已在複習範圍」，不能再加一次
  api('reading/add',{passage, en, term:r.term, pos:r.pos||'', meaning:r.meaning, check:true}).then(x => { if (x.already && !b.disabled) { b.disabled = true; b.textContent = '已在複習範圍'; } }).catch(() => {});
}
// 顯示一個字／片語的說明；local 是字庫裡的資料列
function glossInto(box, local, fallback, passage, en) {
  box.replaceChildren();
  if (local) {
    box.append(el('span',{lang:'en', textContent:local[0]}), speakBtn('🔊', [{text:local[0]}]), '：'+local[1]);
    const lb = labels(local);
    if (lb.length) box.append(el('div',{className:'lb', textContent:lb.join('　')}));
    if (local[T.positions]) box.append(el('div',{className:'pos', textContent:local[T.positions]}));
    if (passage && en && !local[0].includes(' ')) addButton(box, {term:local[0], meaning:local[1]}, passage, en);
    return;
  }
  box.textContent = fallback;
}

/* ---------- 文章 ---------- */
const reader = $('reader');
const SHOW = [['k','歷屆／複習字'],['g','GRE 進階'],['ph','片語'],['cn','轉折詞'],['co','搭配詞'],['aw','AWL']];
let hidden0 = new Set(JSON.parse(localStorage.getItem('hideCats') || '["aw"]'));
function markSentence(en, s) {
  const text = s.en, hits = [];
  for (const {r, re} of bank?.phrases || []) {
    re.lastIndex = 0;
    for (let m; (m = re.exec(text));) {
      const a = m.index, b = a+m[0].length;
      if (!hits.some(h => a<h.b && b>h.a)) hits.push({a, b, r});
    }
  }
  hits.sort((x, y) => x.a-y.a);
  let at = 0;
  const kids = [];
  for (const h of hits) {
    kids.push(text.slice(at, h.a));
    const m = mainCat(h.r)[0], c = m==='片語' ? 'ph' : m==='轉折詞' ? 'cn' : 'co';
    const span = el('span',{className:'p '+c, textContent:text.slice(h.a, h.b)}); span.dataset.t = h.r[0].toLowerCase();
    kids.push(span); at = h.b;
  }
  kids.push(text.slice(at));
  en.replaceChildren(...kids);
  wordify(en);
  for (const w of en.querySelectorAll('.w')) {
    if (w.closest('.p')) continue;
    const t = w.textContent.toLowerCase();
    if (s.keys.some(k => !k.includes(' ') && t.startsWith(k.toLowerCase().slice(0, Math.max(4, k.length-2))))) w.classList.add('k');
    const r = t.length>2 ? findWord(t) : null;
    if (r?.[T.domain] && !PLAIN.has(r[0].toLowerCase())) w.classList.add('g');
    else if (r && mainCat(r)?.[0]==='轉折詞') w.classList.add('cn');
    if (r && r[T.cats].some(x => x[0]==='AWL')) w.classList.add('aw');
  }
}
function applyHidden() { for (const [c] of SHOW) reader.classList.toggle('hide-'+c, hidden0.has(c)); }
$('readAll').onclick = () => run(async () => {
  const title = $('passage').value;
  if (!title) throw new Error('請先選一篇文章');
  if (!quietRead) markStep(title, 'read', 1);
  const [data] = await Promise.all([api('reading/passage',{title}), loadBank().catch(() => null)]);
  const all = el('button',{className:'secondary', textContent:'翻譯：關'});
  all.onclick = () => { const on = all.textContent==='翻譯：關'; all.textContent = on ? '翻譯：開' : '翻譯：關'; for (const z of reader.querySelectorAll('.zh')) z.hidden = !on; };
  const chips = el('div',{className:'chips legend'});
  for (const [c, n] of SHOW) {
    const b = el('button',{className:'chip '+c+(hidden0.has(c)?'':' on'), textContent:n});
    b.onclick = () => { hidden0.has(c) ? hidden0.delete(c) : hidden0.add(c); b.classList.toggle('on'); localStorage.setItem('hideCats', JSON.stringify([...hidden0])); applyHidden(); };
    chips.append(b);
  }
  const cz = await clozeFor(data);
  const modes = el('span');
  if (cz?.cloze?.length) { const b = el('button',{className:'secondary', textContent:'克漏字'}); b.onclick = () => renderCloze(data, cz, 'cloze'); modes.append(b); }
  if (cz?.insert) { const b = el('button',{className:'secondary', textContent:'篇章結構'}); b.onclick = () => renderCloze(data, cz, 'insert'); modes.append(b); }
  const readAloud = speakBtn('🔊 朗讀', () => [...reader.querySelectorAll('p.rs:not(.qq)')].filter(p => !p.closest('.src')).map(p => ({text:p.querySelector('.en').textContent, node:p})).filter(x => x.text.length>3 && !/^(Source|出處)/.test(x.text)));
  const nodes = [el('div',{className:'bar'}, el('strong',{textContent:shortTitle(data.title)}), el('span',{}, modes, readAloud, all)), chips,
    el('p',{className:'muted', textContent:'點字或片語看意思和歷屆出處，點句子空白處看翻譯。上方按鈕可以開關各類標示。'})];
  let para = null;
  for (const s of data.sentences) {
    if (s.para && s.para!==para) { para = s.para; nodes.push(el('h3',{textContent:para})); }
    const q = s.no>=100 && s.en.match(/^Q(\d+)\. (.*?) \(A\) (.*?) \(B\) (.*?) \(C\) (.*?) \(D\) (.*)$/);
    const line = el('p',{className:'rs'});
    if (q) {
      const part = (t, lead, cls) => { const en = el('span',{className:'en', lang:'en'}); markSentence(en, {...s, en:t}); return el('span',{className:cls}, lead, en); };
      line.classList.add('qq');
      line.append(part(q[2], el('b',{textContent:'Q'+q[1]+'　'}), 'qs'), ...['A','B','C','D'].map((k, i) => part(q[i+3], '('+k+') ', 'opt')), el('span',{className:'qhint', textContent:'點空白處看答案'}));
    } else {
      const en = el('span',{className:'en', lang:'en'});
      markSentence(en, s);
      if (s.no>0 && s.no<100 && data.title.startsWith('真題風格')) line.append(el('sup',{className:'sn', textContent:s.no}));
      line.append(en);
    }
    nodes.push(line, el('p',{className:'zh', textContent:s.zh, hidden:true}));
  }
  const back = el('button',{className:'wide', textContent:'讀完了，複習這篇的字'});
  back.onclick = () => startReview(title);
  nodes.push(el('p',{id:'rgloss'}), back);
  reader.replaceChildren(...nodes); reader.dataset.title = title;
  applyHidden();
  reader.hidden = false;
  reader.scrollIntoView({behavior:'smooth'});
});
/* ---------- 今日引導 ---------- */
const READ_ORDER = ["Passage 9｜維多利亞時代的憂鬱症", "Passage 10｜俄烏戰爭與歐洲戰略分歧", "Petra｜佩特拉古城", "Antarctic Ecosystem｜南極生態系統", "Passage 13｜Artificial Intelligence 人工智慧", "Passage 14｜Resuscitation 復甦術", "True War Stories｜真實的戰爭故事", "Google’s Antitrust Trial｜Google 反壟斷審判"];
function loadPlan() { let p; try { p = JSON.parse(localStorage.getItem('plan')) || {}; } catch { p = {}; } for (const [t, d] of Object.entries(p.done||{})) if (d.skip===1) delete p.done[t]; return p; }
let planTimer = null;
function savePlan(p) {
  try { localStorage.setItem('plan', JSON.stringify(p)); } catch {}
  clearTimeout(planTimer);
  planTimer = setTimeout(async () => {
    try {
      const r = await api('plan');
      const merged = mergePlan(loadPlan(), r.plan || {});
      localStorage.setItem('plan', JSON.stringify(merged));
      await api('plan', merged);
    } catch {}
  }, 600);
}
// 合併兩邊的進度：打勾取聯集、模考依年度合併、起始日取較早
function mergePlan(a, b) {
  const out = {...b, ...a};
  out.start = [a.start, b.start].filter(Boolean).sort()[0];
  out.base = a.base?.date ? a.base : b.base?.date ? b.base : (a.base || b.base);
  out.done = {...(b.done||{})};
  for (const [t, d] of Object.entries(a.done||{})) {
    const m = {...(out.done[t]||{})};
    for (const [k, v] of Object.entries(d)) if (!(k in m) || (k==='finishedOn' ? v<m[k] : true)) m[k] = v;
    out.done[t] = m;
  }
  const mk = new Map();
  for (const x of [...(b.mock||[]), ...(a.mock||[])]) mk.set(x.y, x);
  out.mock = [...mk.values()].sort((x, y) => x.date<y.date ? -1 : 1);
  for (const K of ['g960','mid','idiom','med','awl']) if (a[K] || b[K]) {
    const ga = a[K] || {}, gb = b[K] || {};
    out[K] = {...gb, ...ga, learned:[...new Set([...(gb.learned||[]), ...(ga.learned||[])])], known:[...new Set([...(gb.known||[]), ...(ga.known||[])])]};
    if (gb.today?.date && (!ga.today?.date || gb.today.date>ga.today.date || (gb.today.date===ga.today.date && gb.today.finished))) out[K].today = gb.today;
  }
  out.later = {...(b.later||{}), ...(a.later||{})};
  out.read = {...(b.read||{}), ...(a.read||{})};
  // 舊版「這篇先跳過」把文章標成完成（skip:1），清掉讓它們回到待讀
  for (const [t, d] of Object.entries(out.done)) if (d.skip===1) delete out.done[t];
  if (b.rev?.date && (!a.rev?.date || b.rev.date>a.rev.date)) out.rev = b.rev;
  else if (a.rev && b.rev && a.rev.date===b.rev.date) out.rev = {...a.rev, done:[...new Set([...(a.rev.done||[]), ...(b.rev.done||[])])]};
  // 文法：同一天以作答較多的那份為準（兩台裝置各自開的題組不會互相蓋掉）
  if (a.gram || b.gram) {
    const ga = a.gram || {}, gb = b.gram || {}, na = Object.keys(ga.ans||{}).length, nb = Object.keys(gb.ans||{}).length;
    const base = (ga.date||'') > (gb.date||'') ? ga : (gb.date||'') > (ga.date||'') ? gb : (nb > na ? gb : ga);
    const other = base===ga ? gb : ga;
    out.gram = {...base, seen:[...new Set([...(ga.seen||[]), ...(gb.seen||[])])], wrong:{...(other.wrong||{}), ...(base.wrong||{})}};
    if (other.date===base.date && JSON.stringify(other.ids)===JSON.stringify(base.ids)) out.gram.ans = {...(other.ans||{}), ...(base.ans||{})};
  }
  // 文章每天練了幾個字：取兩邊較大的
  if (a.pc || b.pc) {
    const pa = a.pc || {}, pb = b.pc || {};
    if ((pa.date||'') !== (pb.date||'')) out.pc = (pa.date||'') > (pb.date||'') ? pa : pb;
    else { const n = {...(pb.n||{})}; for (const [t, v] of Object.entries(pa.n||{})) n[t] = Math.max(v, n[t]||0); out.pc = {date:pa.date, n}; }
  }
  return out;
}
let planSynced = false;
async function syncPlan() {
  try {
    const r = await api('plan');
    const merged = mergePlan(loadPlan(), r.plan || {});
    localStorage.setItem('plan', JSON.stringify(merged));
    if (JSON.stringify(merged)!==JSON.stringify(r.plan||{})) await api('plan', merged);
    planSynced = true;
  } catch {}
}
function markStep(title, step, v) { const p = loadPlan(); p.done ??= {}; const d = (p.done[title] ??= {}); d[step] = v; if (!d.finishedOn && extra0 && stepsFor(title).every(([k]) => d[k])) d.finishedOn = today0(); savePlan(p); }
function rankOf(t) {
  const n = +(t.match(/\d+/)?.[0] || 0);
  if (t.startsWith('真題風格')) return n;
  if (t.startsWith('補充')) return 100+n;
  if (t.startsWith('GRE')) return 200+n;
  return -1;
}
// 還沒讀過的文章：不排進「今天的兩篇」，複習時也不拿它的句子出題（預設最新匯入的幾篇算沒讀）
const UNREAD_DEFAULT = /^(Passage 19|Passage 20|長文)/;
function isRead(t) { const r = loadPlan().read || {}; return t in r ? !!r[t] : !UNREAD_DEFAULT.test(t); }
function setRead(t, v) { const p = loadPlan(); (p.read ??= {})[t] = v ? 1 : 0; savePlan(p); }
function unreadList() { return (info0?.passages || []).map(x => x.title).filter(t => !isRead(t) && rankOf(t)<0); }
function planList() {
  return (info0?.passages || []).map(p => p.title).filter(t => rankOf(t)>=0).sort((a,b) => rankOf(a)-rankOf(b));
}
const today0 = () => new Date().toLocaleDateString('sv');
const MOCK_YEARS = [114,113,112,111,110,109,108,107,106,105,104,103,102,101,100];
// 保留卷：先鎖起來，到日期才能寫，用來檢驗程式有沒有用（不拿來練、不顯示在解析裡）
function holdDates() {
  const p = loadPlan();
  if (!p.hold) { const d = n => new Date(Date.now()+n*864e5).toLocaleDateString('sv'); p.hold = {'113': d(21), '115': d(49)}; savePlan(p); }
  return p.hold;
}
const isLocked = y => { const h = holdDates()[String(y)]; return !!h && today0() < h; };
const lockedYears = () => Object.keys(holdDates()).filter(isLocked);
function hideLocked(text) {
  const L = lockedYears(); if (!L.length || !text) return text;
  // 拿掉解析裡提到保留卷年份的地方（例如「104,115 年・115 Q18B」）
  return text.split('\n').map(line => {
    if (!L.some(y => line.includes(y))) return line;
    line = line.replace(/(\d{2,3}(?:\s*[,，、]\s*\d{2,3})*)\s*年/g, (m, ys) => { const k = ys.split(/\s*[,，、]\s*/).filter(y => !L.includes(y)); return k.length ? k.join(',')+' 年' : '（年份保留）'; });
    line = line.replace(new RegExp('(?:\\b('+L.join('|')+'))\\s*Q\\d+[A-D]?(?:題目)?','g'), '').replace(/[；;]\s*(?=[；;]|$)/g, '').replace(/(·|・)\s*$/,'').replace(/(·|・)\s*[；;]\s*/g, '$1 ').trim();
    return line;
  }).join('\n');
}
const pdf = y => extra0?.exams?.[y]?.src || '';
const SECN = {vocab:'單字', grammar:'文法', cloze:'克漏字', discourse:'篇章', reading:'閱讀'};
function stepsFor(title) {
  const c = extra0?.cloze || {}, cz = c[title];
  return [cz?.cloze?.length && ['cloze','克漏字','先不看原文，直接作答'], cz?.insert && ['insert','篇章結構','把抽掉的句子放回去'],
    ['read','精讀全文','點字看意思、點句子看翻譯；有題目的做完最後 5 題'], ['review','複習這篇的字','練這篇的 5 個重要字']].filter(Boolean);
}
let quietRead = false;
async function openPassage(title, then) {
  show('read'); $('passage').value = title;
  reader.dataset.title = '';
  quietRead = !!then;
  await new Promise(r => { const t0 = Date.now(); $('readAll').click(); const w = setInterval(() => { if (reader.dataset.title===title && !reader.hidden || Date.now()-t0>8000) { clearInterval(w); r(); } }, 150); });
  quietRead = false;
  if (then) { const b = [...reader.querySelectorAll('.bar button')].find(x => x.textContent===then); b?.click(); }
}
let viewSeq = 0;
async function renderToday() {
  const box = $('today'), my = ++viewSeq;
  if (!info0) return;
  await syncPlan();
  try { extra0 ??= await (await fetch('/extra.json')).json(); } catch {}
  const p = loadPlan();
  if (!p.start) { p.start = today0(); savePlan(p); }
  const day = Math.round((new Date(today0()) - new Date(p.start))/864e5)+1;
  const card = (title, ...kids) => el('div',{className:'tcard'}, el('h3',{textContent:title}), ...kids);
  const btn = (t, f, sec) => { const b = el('button',{className:sec?'secondary':'', textContent:t}); b.onclick = f; return b; };
  const nodes = [el('p',{className:'muted', textContent:'第 '+day+' 天。照順序由上往下做；進度'+(planSynced?'已同步到雲端，手機和電腦都看得到。':'暫存在這台裝置（目前連不上伺服器）。')})];
  // 四個月計畫：依週數決定階段與每日份量
  p.examDate ??= new Date(new Date(p.start).getTime()+120*864e5).toLocaleDateString('sv');
  const week = Math.floor((day-1)/7)+1, totalW = Math.max(1, Math.ceil((new Date(p.examDate)-new Date(p.start))/864e5/7));
  const daysLeft = Math.round((new Date(p.examDate)-new Date(today0()))/864e5);
  const left960 = (extra0?.g960||[]).filter(w => !(p.g960?.learned||[]).includes(w) && !(p.g960?.known||[]).includes(w)).length;
  const leftMid = (extra0?.mid||[]).filter(w => !(p.mid?.learned||[]).includes(w) && !(p.mid?.known||[]).includes(w)).length;
  const finalW = Math.max(3, Math.round(totalW*0.18));
  const phase = daysLeft <= finalW*7 ? 4 : (left960===0 && leftMid===0) || week>=10 ? 3 : (left960===0 || week>=5) ? 2 : 1;
  const PH = {
    1:['打底：背 960', '先複習（每天上限 60 字），再背 960 每天 25 個、醫學術語 10 個、AWL 10 個；中高階暫停新字；文章讀 E、R 系列；每週一份 100–112 年。', 25, 10],
    2:['補中高階字', '960 還沒背完的照常背完、背完就只剩複習；中高階每天 15 個；文章讀完 GRE 系列；每週一份 100–112 年。', 25, 15],
    3:['練題：文章與模考', '以複習為主（還沒背完的字每天少量補 15 個）；重做克漏字錯最多的文章；寫 113–115 年當真正的模考。', 0, 0],
    4:['考前總複習', '歷屆考過的字全部看一輪；重寫錯最多的模考；每天保持複習，不再加新東西。', 0, 0]};
  // 12/15 調整：960 每天 25 個、複習上限 60（只套用一次，之後可自己在卡片裡改）
  if (!p.adj1215) { p.g960 ??= {learned:[], known:[]}; p.g960.per = 25; p.reviewCap = 60; if (p.g960.today && !p.g960.today.finished) p.g960.today.date = ''; p.adj1215 = true; savePlan(p); }
  if (p.phaseApplied!==phase) {
    p.g960 ??= {learned:[], known:[]}; p.mid ??= {learned:[], known:[]};
    p.g960.per = PH[phase][2] || 25; p.mid.per = PH[phase][3] || 15;
    for (const K of ['g960','mid','idiom','med','awl']) if (p[K]?.today && !p[K].today.finished) p[K].today.date = '';
    p.phaseApplied = phase; savePlan(p);
  }
  // 複習清不完就自動少給新字
  const bookDue = t => info0.passages.find(x => x.title===t)?.due || 0;
  const heavy = bookDue('GRE 960 單字本') + bookDue('中高階單字本') + bookDue('片語單字本') + bookDue('醫學術語本') + bookDue('AWL 單字本') > 150;
  const bar = (n, total) => el('span',{className:'pbar'}, el('i',{style:'width:'+Math.round(100*n/Math.max(1,total))+'%'}));
  const dateIn = el('input',{type:'date', value:p.examDate}); dateIn.onchange = () => { if (dateIn.value) { p.examDate = dateIn.value; p.phaseApplied = 0; savePlan(p); renderToday(); } };
  const mocksDone = (p.mock||[]).length;
  nodes.push(card('第 '+week+' 週／共 '+totalW+' 週｜階段 '+phase+'：'+PH[phase][0],
    el('p',{textContent:PH[phase][1]}),
    el('div',{className:'prow'}, el('span',{textContent:'GRE 960'}), bar(954-left960, 954), el('small',{textContent:(954-left960)+'/954'})),
    el('div',{className:'prow'}, el('span',{textContent:'中高階'}), bar((extra0?.mid?.length||0)-leftMid, extra0?.mid?.length||1), el('small',{textContent:((extra0?.mid?.length||0)-leftMid)+'/'+(extra0?.mid?.length||0)})),
    el('div',{className:'prow'}, el('span',{textContent:'模考'}), bar(mocksDone, 8), el('small',{textContent:mocksDone+' 份'})),
    heavy ? el('p',{className:'warn', textContent:'單字本到期的字有點多，今天新字自動減少，先把複習清掉。'}) : '',
    el('p',{className:'muted'}, '考試日 ', dateIn, '（還有 '+daysLeft+' 天，可修改）')));
  // 0 摸底
  if (!p.base) {
    const ins = ['字彙','克漏字','閱讀'].map(n => el('input',{type:'number', min:0, placeholder:n+'錯幾題', inputMode:'numeric', style:'width:7.5em'}));
    nodes.push(card('第 0 步｜先摸底（只做一次）', el('p',{textContent:'限時寫完 115 年考卷、不查字典，對完答案把三部分各錯幾題填進來。'}),
      btn('線上寫 115 年（自動改）', () => renderExam(115, 'full', true)), el('p',{className:'muted', textContent:'或是用紙本寫，再把錯題數填在下面：'}), el('div',{}, ...ins),
      btn('記下摸底結果', () => { p.base = {date:today0(), v:+ins[0].value||0, c:+ins[1].value||0, r:+ins[2].value||0}; savePlan(p); renderToday(); }),
      btn('先跳過', () => { p.base = {skipped:true}; savePlan(p); renderToday(); }, true)));
  }
  // 每日上限：堆積的字攤平到之後幾天（背景處理）
  const cap = p.reviewCap || 60;
  if (info0.reading.due > cap + 30 && p.spreadOn!==today0()) {
    try { await api('reading/spread', {perDay:cap}); p.spreadOn = today0(); savePlan(p); await state(); } catch {}
  }
  const dueOf = t => info0.passages.find(x => x.title===t)?.due || 0;
  // 1 今天的兩篇：複習歷屆文章裡的重要單字（輪流）
  const pkey = t => { const m = t.match(/^Passage (\d+)/); return m ? +m[1] : 50 + (info0.passages.find(x => x.title===t)?.ord || 0); };
  const BOOKS = ['歷屆錯字本','GRE 960 單字本','中高階單字本','片語單字本','短文生字本','醫學術語本','AWL 單字本'];
  const allPass = info0.passages.map(x => x.title).filter(t => rankOf(t)<0 && !BOOKS.includes(t)).sort((a, b) => pkey(a) - pkey(b));
  const exPass = allPass.filter(isRead), notRead = allPass.filter(t => !isRead(t));
  if (exPass.length) {
    p.rev ??= {i:0};
    if (p.rev.date!==today0()) { p.rev = {date:today0(), i:(p.rev.date ? (p.rev.i + 2) % exPass.length : p.rev.i||0), done:[]}; savePlan(p); }
    const two = [exPass[p.rev.i % exPass.length], exPass[(p.rev.i+1) % exPass.length]].filter((t, k, a) => a.indexOf(t)===k);
    const rows = two.map(t => {
      const ok = p.rev.done.includes(t) && (pcount(t)>=PER_PASSAGE || !dueOf(t)), n = Math.min(dueOf(t), Math.max(0, PER_PASSAGE - pcount(t)));
      const go = ok ? el('span',{className:'muted', textContent:'今天完成'}) : btn('開始', () => { const q = loadPlan(); (q.rev ??= {done:[]}).done = [...new Set([...(q.rev.done||[]), t])]; savePlan(q); startReview(t); });
      const read = el('a',{href:'#', textContent:'看原文'}); read.onclick = e => { e.preventDefault(); openPassage(t); };
      const nr = el('a',{href:'#', textContent:'還沒讀'}); nr.onclick = e => { e.preventDefault(); setRead(t, 0); renderToday(); };
      return el('div',{className:'trow'+(ok?' ok':'')}, el('span',{textContent:(ok?'✓ ':'')+shortTitle(t)}), el('small',{className:'muted'}, (n ? '今天練 '+n+' 字・' : '')+'練這篇的考題字・', read, '・', nr), go);
    });
    // 第 0 步：先複習到期的字（每天上限，多的留到明天）
    { const doneAll = pcount(ALL_SCOPE), leftAll = Math.max(0, Math.min(info0.reading.due, cap - doneAll));
      if (info0.reading.due || doneAll) nodes.push(card('先複習｜到期的字'+(!leftAll ? ' ✓' : ''),
        el('p',{className:'muted', textContent: leftAll ? '今天先複習 '+leftAll+' 字（每天上限 '+cap+'，已做 '+doneAll+'）。到期的有 '+info0.reading.due+' 個，超過上限的留到明天。' : '今天的複習做完了（'+doneAll+' 字）。'}),
        leftAll ? btn('開始複習', () => startReview('')) : '')); }
    nodes.push(card('第 1 步｜今天的兩篇：複習文章裡的重要單字'+(two.every(t => p.rev.done.includes(t) && (pcount(t)>=PER_PASSAGE || !dueOf(t))) ? ' ✓' : ''), ...rows,
      el('p',{className:'muted', textContent:'每天輪兩篇讀過的文章（共 '+exPass.length+' 篇，約 '+Math.ceil(exPass.length/2)+' 天一輪），每篇只練 '+PER_PASSAGE+' 個對到考題的字。'}),
      notRead.length ? el('div',{className:'muted small'}, '還沒讀、先不複習：', ...notRead.flatMap((t, i) => { const b = el('a',{href:'#', textContent:shortTitle(t)+'（讀完了）'}); b.onclick = e => { e.preventDefault(); setRead(t, 1); renderToday(); }; return [i ? '、' : '', b]; })) : ''));
  }
  // 文法：每天 5 題（錯的 3 天後再出）
  if (extra0?.grammar?.items?.length) {
    const G = extra0.grammar, gp = p.gram ??= {seen:[], wrong:{}};
    gp.seen ??= []; gp.wrong ??= {};
    if (gp.date!==today0()) {
      const dueW = Object.entries(gp.wrong).filter(([, d]) => d<=today0()).map(([id]) => id);
      const fresh = G.items.filter(x => !gp.seen.includes(x.id)).map(x => x.id);
      // 依主題輪流出，避免一天全是同一類
      const byT = {}; for (const id of fresh) { const t = G.items.find(x => x.id===id).t; (byT[t] ??= []).push(id); }
      const rr = []; let k = 0; const ts = Object.keys(byT);
      while (rr.length < 5 && ts.some(t => byT[t].length)) { const t = ts[k++ % ts.length]; if (byT[t].length) rr.push(byT[t].shift()); }
      const pick = [...dueW.slice(0, 3), ...rr].slice(0, 5);
      const fill = pick.length < 5 ? G.items.map(x => x.id).filter(id => !pick.includes(id)).sort(() => Math.random()-.5).slice(0, 5-pick.length) : [];
      gp.date = today0(); gp.ids = [...pick, ...fill]; gp.ans = {}; savePlan(p);
    }
    const wrap = el('div');
    for (const id of gp.ids) {
      const x = G.items.find(i => i.id===id); if (!x) continue;
      const fb = el('div',{className:'feedback'}), opts = el('div',{className:'options'});
      const show = (pickI) => {
        for (const [i, b] of [...opts.children].entries()) { b.disabled = true; if (i===x.a) b.classList.add('right'); else if (i===pickI) b.classList.add('wrong'); }
        const rule = G.topics.find(t => t.name===x.t)?.rule || '';
        fb.replaceChildren(el('div',{textContent:(pickI===x.a?'✓ ':'✗ ')+x.w}), el('details',{}, el('summary',{textContent:'重點：'+x.t}), el('p',{className:'muted', textContent:rule})));
      };
      x.o.forEach((o, i) => {
        const b = el('button',{textContent:'('+'ABCD'[i]+') '+o});
        b.onclick = () => {
          const ok = i===x.a; gp.ans[id] = i;
          if (!gp.seen.includes(id)) gp.seen.push(id);
          if (ok) delete gp.wrong[id]; else gp.wrong[id] = new Date(Date.now()+3*864e5).toLocaleDateString('sv');
          savePlan(p); show(i);
          if (gp.ids.every(j => j in gp.ans)) renderToday();
        };
        opts.append(b);
      });
      if (id in gp.ans) show(gp.ans[id]);
      wrap.append(el('div',{className:'gq'}, el('small',{className:'muted', textContent:x.t}), el('p',{className:'gs', lang:'en', textContent:x.s}), opts, fb));
    }
    const doneG = gp.ids.every(j => j in gp.ans), right = gp.ids.filter(j => gp.ans[j]===G.items.find(x => x.id===j)?.a).length;
    const box = el('details',{className:'tcard', open: !doneG}, el('summary',{className:'gsum', textContent:'文法｜今天 5 題'+(doneG ? '（答對 '+right+'/5）✓' : '')}),
      el('p',{className:'muted', textContent:'依歷屆文法考點出題（固定搭配、分詞、關係子句、平行、倒裝最常考）。錯的題目 3 天後會再出現。已做 '+gp.seen.length+'/'+G.items.length+' 題。'}), wrap);
    nodes.push(box);
  }
  // 2、3 新字＋單字本複習
  if (!bank) { try { await loadBank(); } catch {} }
  const newCard = (key, step, label, order, book, def, tip, info) => {
    if (!order?.length || !bank) return;
    const look = w => { if (info) return info.get(w) ? [w, info.get(w).zh, info.get(w).ex] : null; const r = bank.byTerm.get(w); return r ? [r[0], r[1], ''] : null; };
    const g = p[key] ??= {learned:[], known:[]};
    g.learned ??= []; g.known ??= [];
    const seen = new Set([...g.learned, ...g.known]);
    const dueN = dueOf(book);
    const remain = order.filter(w => !seen.has(w)).length;
    // 第 1 階段先專心背 960 和醫學術語：中高階單字暫停新字（到期的照常複習），960 背完或第 5 週起再開始
    const paused = key==='mid' && phase===1;
    const perNow = paused ? 0 : phase===4 ? 0 : phase===3 ? (remain ? 15 : 0) : Math.max(10, (g.per || def) - (heavy ? 10 : 0));
    if (paused && g.today?.date===today0() && !g.today.finished && g.today.terms?.length) { g.today = {date:today0(), terms:[]}; savePlan(p); }
    if (g.today?.date!==today0()) {
      // 前一天背了但忘了按「這組背完了」：那組沒按「我會」的字自動補進複習（今天就到期），不會漏掉
      const prev = g.today;
      if (prev?.date && !prev.finished && prev.terms?.length) {
        const miss = prev.terms.filter(w => !g.known.includes(w) && !g.learned.includes(w) && look(w));
        if (miss.length) { g.learned.push(...miss); (async () => { for (const w of miss) { const r = look(w); try { await api('review/add', {book, term:r[0], meaning:r[1], line: (key==='med' ? '' : r[2]) || r[0]+'：'+r[1]}); } catch {} } toast('昨天'+label+'的 '+miss.length+' 字沒按「這組背完了」，已自動加進今天的複習'); state(true); })(); }
        for (const w of miss) seen.add(w);
      }
      g.today = {date:today0(), terms: order.filter(w => !seen.has(w) && look(w)).slice(0, perNow)}; savePlan(p);
    }
    if (!g.today.terms.length && !dueN && (phase>=3 || paused)) return;
    if (paused && !g.today.terms.length) { nodes.push(card(step+'｜'+label+'（暫停新字）', el('p',{className:'muted', textContent:'960 背完或第 5 週起再開始背新字，現在只複習到期的 '+dueN+' 個。'}), btn('複習 '+dueN+' 字', () => startReview(book)))); return; }
    const t = g.today, left = order.filter(w => !seen.has(w)).length;
    const list = el('div',{className:'nw'});
    for (const w of t.terms) {
      const r = look(w); if (!r) continue;
      const known = g.known.includes(w), done = g.learned.includes(w);
      const mean = el('span',{className:'nwm', hidden: !(known||done)}, r[1], r[2] ? el('i',{className:'nwx', lang: key==='med' ? 'zh-Hant' : 'en', textContent:r[2]}) : '');
      const row = el('div',{className:'nwr'+(known?' k':done?' d':'')}, el('b',{lang:'en', textContent:w}), mean);
      if (!known && !done) {
        const kb = el('button',{className:'secondary', textContent:'我會'});
        kb.onclick = e => { e.stopPropagation(); g.known.push(w); savePlan(p); row.classList.add('k'); mean.hidden = false; kb.remove(); };
        row.append(kb);
        row.onclick = () => { mean.hidden = !mean.hidden; };
      }
      list.append(row);
    }
    const fin = btn(t.finished ? '今天的新字完成 ✓' : '這組背完了，加進每日複習', () => run(async () => {
      // 以最新的進度為準（手機、電腦會互相同步），按「我會」的字不加；其餘全部送到複習（重複送也不會變成兩筆）
      const q = loadPlan(), gq = q[key] ??= {learned:[], known:[]}; gq.learned ??= []; gq.known ??= [];
      const todo = t.terms.filter(w => !gq.known.includes(w) && look(w));
      // 今天背的字明天才開始複習；按「我會」的字也抽幾個明天一起抽考
      const tmr = new Date(); tmr.setHours(24, 0, 0, 0);
      const kw = t.terms.filter(w => gq.known.includes(w) && look(w));
      // 960：今天整組（含「我會」的）明天全部再考一次；其他單字本只抽幾個
      const spot = key==='g960' ? kw : kw.sort(() => Math.random()-0.5).slice(0, Math.min(5, Math.ceil(kw.length/3)));
      let fresh = 0;
      for (const w of [...todo, ...spot]) { const r = look(w); await api('review/add', {book, term:r[0], meaning:r[1], line: (key==='med' ? '' : r[2]) || r[0]+'：'+r[1], due: tmr.getTime()}); if (todo.includes(w) && !gq.learned.includes(w)) { gq.learned.push(w); fresh++; } }
      gq.today = {...(gq.today||t), finished:true}; savePlan(q); await state(); renderToday();
      toast('已把 '+todo.length+' 字加進複習，明天開始考'+(spot.length ? (key==='g960' ? '；「我會」的 '+spot.length+' 字明天也一起考' : '；「我會」的字也抽 '+spot.length+' 個明天抽考') : '')); return '';
    }), !!t.finished);
    if (t.finished) fin.disabled = true;
    const per = el('select',{}, ...[10,15,25,35].map(n => new Option('每天 '+n+' 個新字', n)));
    per.value = g.per || def; per.onchange = () => { g.per = +per.value; if (!t.finished) t.date = ''; savePlan(p); renderToday(); };
    const revBtn = dueN ? btn('先複習之前背過的（'+dueN+' 字到期）', () => startReview(book), true) : null;
    // 把今天的字寫成短文：字放進文章裡一起記
    const storyBox = el('div',{className:'story'});
    const words0 = t.terms.filter(w => !g.known.includes(w)).map(w => look(w)).filter(Boolean);
    const zhOf = new Map(words0.map(x => [x[0].toLowerCase(), x[1]]));
    const showStories = stories => {
      const hint = el('p',{className:'muted', textContent:'粗體是今天的字，點一下看中文；其他不會的字也可以點，會依句意解釋。'});
      const showZh = el('button',{className:'secondary', textContent:'顯示全文翻譯'});
      const parts = [];
      for (const s of stories) {
        if (s.error) { parts.push(el('p',{className:'muted', textContent:'這一組（'+s.words.join('、')+'）沒寫成功，按「換一篇」再試。'})); continue; }
        const sp = [];
        parts.push(el('h4',{lang:'en', textContent:s.title}), s.title_zh ? el('p',{className:'muted', textContent:s.title_zh}) : '', speakBtn('🔊 朗讀這篇', () => sp.map(n => ({text:n.textContent.replace(/（[^）]*）/g,''), node:n}))));
        for (const para of s.paragraphs) {
          const pe = el('p',{lang:'en', className:'sten'}), gl = el('div',{className:'stgl', hidden:true}); sp.push(pe);
          for (const [i, seg] of para.en.split(/\[\[|\]\]/).entries()) {
            if (i%2===0) { const t = el('span',{textContent:seg}); wordify(t); pe.append(...t.childNodes); continue; }
            const key = [...zhOf.keys()].find(w => seg.toLowerCase().startsWith(w.slice(0, Math.max(4, w.length-2)))) || (s.words||[]).find(w => seg.toLowerCase().startsWith(w.slice(0, Math.max(4, w.length-2))));
            const b = el('b',{className:'stw', textContent:seg}); const tip = el('span',{className:'stz', hidden:true, textContent:'（'+(zhOf.get(key) || bank?.byTerm.get(key)?.[1] || '')+'）'});
            if (tip.textContent==='（）') { b.classList.add('w'); pe.append(b); continue; }
            b.onclick = () => { tip.hidden = !tip.hidden; sayWord(seg); }; pe.append(b, tip);
          }
          // 其他字：點了依這一句查意思，可加進「短文生字本」複習
          const plain = para.en.replace(/\[\[|\]\]/g, '');
          pe.onclick = async e => {
            const w = e.target.closest('.w'); if (!w) return;
            for (const x of storyBox.querySelectorAll('.w.on')) x.classList.remove('on'); w.classList.add('on');
            const sent = (plain.match(/[^.!?]+[.!?]+["”]?/g) || [plain]).find(x => x.includes(w.textContent)) || plain;
            gl.hidden = false; gl.textContent = w.textContent+'：查詢中…';
            try {
              const r = await api('lookup',{word:w.textContent, sentence:sent.trim()});
              gl.replaceChildren(el('span',{lang:'en', textContent:r.term}), speakBtn('🔊', [{text:r.term}]), (r.pos?' '+r.pos:'')+'：'+r.meaning+' ');
              const add = el('button',{className:'secondary add', textContent:'＋ 加入複習'});
              add.onclick = async ev => { ev.stopPropagation(); add.disabled = true; try { const x = await api('review/add',{book:'短文生字本', term:r.term, meaning:r.meaning, line:sent.trim()}); add.textContent = x.already ? '已在複習範圍' : '已加入 ✓'; state(true); } catch (error) { add.textContent = error.message; } };
              gl.append(add, ...noteEls(r));
            } catch (error) { gl.textContent = error.message; }
          };
          parts.push(pe, gl, el('p',{className:'stzh muted', hidden:true, textContent:para.zh}));
        }
        if (s.missing?.length) parts.push(el('p',{className:'muted', textContent:'這篇沒用到：'+s.missing.join('、')+'（請在上面的字表背）'}));
      }
      showZh.onclick = () => { const on = showZh.textContent.startsWith('顯示'); for (const x of storyBox.querySelectorAll('.stzh')) x.hidden = !on; showZh.textContent = on ? '隱藏翻譯' : '顯示全文翻譯'; };
      return [hint, ...parts, showZh];
    };
    // 先用預先寫好的短文（依 960 順序每 35 字兩篇）；沒有的話才請 AI 現寫
    // 只顯示今天這批字的短文：依重疊字數挑，重疊太少（多半是昨天的）就不顯示
    const ready = key!=='g960' ? [] : (() => {
      const cand = (extra0?.g960stories || []).map(s => ({s, n:s.words.filter(w => t.terms.includes(w)).length})).filter(x => x.n>=5).sort((a, b) => b.n - a.n);
      const left = new Set(t.terms), pick = [];
      for (const x of cand) { if (![...left].length || pick.length>=3) break; if (x.s.words.some(w => left.has(w))) { pick.push(x.s); for (const w of x.s.words) left.delete(w); } }
      return pick.sort((a, b) => a.b - b.b || a.part - b.part);
    })();
    const loadStory = force => run(async () => {
      if (ready.length && !force) { storyBox.replaceChildren(...showStories(ready)); return ''; }
      storyBox.replaceChildren(el('p',{className:'muted', textContent:'寫文章中，大約 20–40 秒…'}));
      const r = await api('story', {terms: words0.map(x => [x[0], x[1]]), force: !!force});
      g.today.story = true; savePlan(p);
      const again = el('button',{className:'secondary', textContent:'換一篇（AI 現寫）'}); again.onclick = () => loadStory(true);
      storyBox.replaceChildren(...showStories(r.stories), again);
      return '';
    });
    const storyBtn = words0.length && !ready.length ? btn('把今天的字寫成短文', () => loadStory(false), true) : null;
    const storyD = words0.length ? el('details',{className:'more'}, el('summary',{textContent: ready.length ? '讀短文記單字（今天的字寫成 '+ready.length+' 篇）' : '讀短文記單字（'+words0.length+' 字寫成 '+Math.ceil(words0.length/18)+' 篇）'}), storyBox) : null;
    if (storyD) { if (storyBtn) storyBox.append(storyBtn); if (storyOpen[key]===today0()) { storyD.open = true; } storyD.addEventListener('toggle', () => { storyOpen[key] = storyD.open ? today0() : ''; }); storyD.ontoggle = () => { if (storyD.open && (ready.length || g.today.story) && storyBox.children.length<=1) loadStory(false); }; }
    nodes.push(card(step+'｜'+label+(t.finished && !dueN ? ' ✓' : ''),
      el('p',{className:'muted', textContent: tip+'還剩 '+left+' 字沒背。'}), revBtn || '', storyD || '', key==='g960' ? confusablesBox(t.terms) : '', list, fin, el('details',{className:'adj'}, el('summary',{textContent:'調整份量（通常不用動，程式會依階段自動設定）'}), per)));
  };
  newCard('g960', '第 2 步', '背 GRE 960', extra0?.g960, 'GRE 960 單字本', 15, '單字題最常出自這份清單。先想意思再點開；會的按「我會」。');
  newCard('mid', '第 3 步', '中高階單字', extra0?.mid, '中高階單字本', 15, '歷屆閱讀與學術文章常見字，看懂克漏字和閱讀靠它們。');
  newCard('med', '第 3.2 步', '醫學術語', (extra0?.med||[]).map(x => x.t), '醫學術語本', 10,
    '科別、疾病、症狀、檢查和治療的英文，附字根拆解（-itis 發炎、-ectomy 切除、hepat- 肝）。慈濟、義守常考，中國醫閱讀也常出現。', new Map((extra0?.med||[]).map(x => [x.t, x])));
  newCard('awl', '第 3.3 步', 'AWL 學術字彙', extra0?.awl, 'AWL 單字本', 10,
    'AWL 裡不在 960 和中高階清單的字，依常用程度排序。前面多是常用字，會的直接按「我會」，不會進複習。');
  if (phase>=2 || left960===0) newCard('idiom', '第 3.5 步', '片語慣用語', (extra0?.idioms||[]).map(x => x.t), '片語單字本', 10,
    '慣用語、片語動詞和常見字的特殊意思（如 weigh、temper、yield）。背完 960 後單字題最常錯在這類。', new Map((extra0?.idioms||[]).map(x => [x.t, x])));
  const allDue = info0.reading.due;
  if (phase===4) nodes.push(card('考前｜歷屆考過的字總複習', el('p',{className:'muted', textContent:'每天選一級刷一輪，S+ → S → A → B，再刷「歷屆干擾字・後來變答案」。'}),
    ...[['tier:S+','歷屆 S+'],['tier:S','歷屆 S'],['tier:A','歷屆 A'],['sub:變成答案','干擾後來變答案']].map(([k,n]) => btn(n, () => { show('quiz'); $('scope').value = 'q:'+k; refreshStart(); $('start').click(); }, true))));
  // 2 今日文章
  const list = planList(), done = p.done || {};
  const finished = t => stepsFor(t).every(([k]) => done[t]?.[k]);
  const phaseList = phase===1 ? list.filter(t => !t.startsWith('GRE')) : list;
  const later = p.later || {};
  let cur = phaseList.find(t => !finished(t) && later[t]!==today0()) ?? phaseList.find(t => !finished(t));
  if (phase>=3) {
    // 重做克漏字分數最低的文章
    const sc = t => { const v = done[t]?.cloze; if (typeof v!=='string' || !v.includes('/')) return 2; const [a,b] = v.split('/').map(Number); return a/b; };
    const worst = list.filter(t => done[t]?.cloze && !done[t]?.redo).sort((a,b) => sc(a)-sc(b))[0];
    if (worst) {
      nodes.push(card('第 4 步｜重做克漏字錯最多的文章：'+shortTitle(worst), el('p',{className:'muted', textContent:'上次克漏字 '+done[worst].cloze+'。先不看原文重做，再對照原文找出卡住的地方。'}),
        btn('重做克漏字', () => { markStep(worst,'redo',today0()); openPassage(worst,'克漏字'); }), btn('篇章結構', () => openPassage(worst,'篇章結構'), true)));
      cur = null;
    }
  }
  if (cur) {
    const steps = stepsFor(cur), d = done[cur] || {};
    void 0;
    const rows = steps.map(([k, n, tip], i) => {
      const ok = d[k];
      const go = btn(ok ? '再做一次' : '開始', () => {
        if (k==='review') { startReview(cur); return; }
        openPassage(cur, k==='cloze' ? '克漏字' : k==='insert' ? '篇章結構' : null);
      }, !!ok);
      return el('div',{className:'trow'+(ok?' ok':'')}, el('span',{textContent:(ok?'✓ ':(i+1)+'. ')+n+(typeof ok==='string' ? '（'+ok+'）' : '')}), el('small',{className:'muted', textContent:tip}), go);
    });
    // 每天一篇：今天已經讀完一篇就打勾，下一篇收在「想多讀一篇」裡
    const doneToday = list.filter(t => done[t]?.finishedOn===today0());
    const later1 = btn('換一篇（這篇之後再讀）', () => { const q = loadPlan(); q.later = {...(q.later||{}), [cur]:today0()}; savePlan(q); renderToday(); }, true);
    if (doneToday.length) nodes.push(card('第 4 步｜我寫的文章 ✓',
      el('p',{textContent:'今天讀完了：'+doneToday.map(shortTitle).join('、')+'。明天會自動換下一篇。'}),
      el('details',{className:'more'}, el('summary',{textContent:'還想多讀一篇：'+shortTitle(cur)}), ...rows, later1)));
    else nodes.push(card('第 4 步｜我寫的文章：'+shortTitle(cur), ...rows,
      el('p',{className:'muted', textContent:'每天一篇，全部打勾就算完成，明天自動換下一篇。'}), later1));
  } else if (phase<3) nodes.push(card('第 4 步｜文章', el('p',{textContent:'這階段的文章都完成了！可以先重做克漏字錯最多的篇，或到「考單字」選分類加練。'})));
  // 3 每週模考（線上作答）
  const log = p.mock || [], last = log.at(-1), since = last ? Math.round((new Date(today0())-new Date(last.date))/864e5) : 99;
  const yearsNow = (phase>=3 ? [113,114,115,...MOCK_YEARS] : MOCK_YEARS.filter(y => y<=112)).filter(y => !isLocked(y));
  // 保留卷到期就優先寫（這才是真正的檢驗）
  const heldOpen = Object.keys(holdDates()).map(Number).find(y => !isLocked(y) && !log.some(m => m.y===y));
  let next = heldOpen || yearsNow.find(y => !log.some(m => m.y===y) && !(y===115 && p.base?.date));
  if (phase===4) {
    const worstM = [...log].sort((a,b) => (b.wrong?.length||0)-(a.wrong?.length||0))[0];
    if (worstM && !log.some(m => m.y===worstM.y && m.date>=new Date(Date.now()-21*864e5).toLocaleDateString('sv') && m!==worstM)) next = next || worstM.y;
  }
  const draftY = Object.keys(p.exam||{}).find(y => p.exam[y]?.ans && !p.exam[y].done);
  if (draftY) nodes.push(card('第 5 步｜'+draftY+' 年作答中', el('p',{textContent:'上次寫到一半，可以接著寫（計時也會接著算）。'}), btn('繼續作答', () => renderExam(+draftY))));
  else if (next && since>=7) nodes.push(card('第 5 步｜本週模考：'+next+' 年',
    el('p',{textContent:'這週找一段完整時間寫。題目看 PDF，答案在 app 裡點，交卷後自動改、記錄各大題錯幾題，錯的字可以一鍵加進複習。'}),
    btn('開始 '+next+' 年', () => renderExam(next))));
  const redo = log.filter(m => m.wrong?.length && !m.redone);
  if (redo.length) nodes.push(card('錯題重做（隔天做）', ...redo.map(m => el('div',{className:'trow'}, el('span',{textContent:m.y+' 年：'+m.wrong.length+' 題'}), el('small',{className:'muted', textContent:'只重做錯題和打問號的題，用檢討時的理由作答'}), btn('重做', () => renderExam(m.y, 'redo'), true)))));
  if (log.length || p.base?.date) {
    const rowsM = [p.base?.date && ['摸底 115', p.base], ...log.map(m => [m.y+' 年', m])].filter(Boolean);
    nodes.push(card('模考紀錄（錯題數）', ...rowsM.map(([n, m]) => el('div',{className:'trow'}, el('span',{textContent:n+'｜'+m.date+(m.mins?'｜'+m.mins+' 分鐘':'')}),
      el('small',{textContent: m.sec ? Object.entries(m.sec).map(([k,v]) => SECN[k]+' '+v[0]+'/'+v[1]).join('・') : '字彙 '+m.v+'・克漏字 '+m.c+'・閱讀 '+m.r})))));
  }
  nodes.push(el('details',{className:'tcard'}, el('summary',{textContent:'其他年度（自己選）'}),
    el('div',{}, ...Object.keys(extra0?.exams||{}).map(Number).sort((a,b)=>b-a).map(y => isLocked(y) ? el('button',{className:'secondary', disabled:true, textContent:y+' 🔒'}) : btn(y+(log.some(m=>m.y===y)?' ✓':''), () => renderExam(y), true))),
    el('div',{className:'hold'}, el('p',{className:'muted', textContent:'保留卷：先不看、不練，到日期才寫，用來檢驗分數有沒有進步。可以改開放日期：'}),
      ...Object.entries(holdDates()).map(([y, d]) => { const i = el('input',{type:'date', value:d}); i.onchange = () => { const q = loadPlan(); q.hold = {...holdDates(), [y]: i.value}; savePlan(q); renderToday(); }; return el('label',{className:'trow'}, el('span',{textContent:y+' 年'+(isLocked(y)?' 🔒':' 已開放')}), i); }))));
  // 進度
  const prog = el('details',{}, el('summary',{textContent:'文章進度 '+list.filter(finished).length+' / '+list.length}),
    ...list.map(t => { const a = el('a',{href:'#', textContent:(finished(t)?'✓ ':'　')+shortTitle(t)}); a.onclick = e => { e.preventDefault(); openPassage(t); }; return el('div',{}, a); }));
  nodes.push(card('全部進度', prog));
  // 今天要做：自動列出清單和下一步
  const tasks = nodes.filter(n => n.classList?.contains('tcard')).map(n => {
    const h = (n.querySelector('h3, summary')?.textContent || '').trim();
    const m = h.match(/^(第 [\d.]+ 步|文法|考前)/); if (!m) return null;
    return {n, name: h.replace(/^第 [\d.]+ 步｜/, '').replace(/[（(].*$/, '').replace(' ✓',''), done: h.includes('✓')};
  }).filter(Boolean);
  if (tasks.length) {
    const nextT = tasks.find(t => !t.done);
    const sum = el('div',{className:'tcard todo'}, el('h3',{textContent: nextT ? '今天要做（'+tasks.filter(t=>t.done).length+'/'+tasks.length+'）' : '今天的任務都完成了 ✓'}),
      ...tasks.map(t => el('div',{className:'todo-row'+(t.done?' ok':'')+(t===nextT?' next':'')}, (t.done?'✓ ':t===nextT?'▶ ':'○ ')+t.name)),
      nextT ? btn('下一步：'+nextT.name, () => { if (nextT.n.tagName==='DETAILS') nextT.n.open = true; nextT.n.scrollIntoView({behavior:'smooth', block:'start'}); }) : el('p',{className:'muted', textContent:'還有時間的話，可以點下面任一張卡片多練。'}));
    const at = nodes.findIndex(n => n.classList?.contains('tcard'));
    nodes.splice(at+1, 0, sum);
  }
  if (my===viewSeq) box.replaceChildren(...nodes);
}
/* ---------- 歷屆線上作答 ---------- */
let examTimer = null;
function renderExam(year, mode='full', isBase=false) {
  if (isLocked(year)) { toast(year+' 年是保留卷，'+holdDates()[String(year)]+' 才開放'); return; }
  const ex = extra0?.exams?.[year];
  const box = $('today');
  if (!ex) { box.replaceChildren(el('p',{textContent:'找不到這一年的資料。'})); return; }
  if ($('tab-today').hidden) show('today');
  viewSeq++;
  const p = loadPlan(); p.exam ??= {};
  const prevLog = (p.mock||[]).filter(m => m.y===year).at(-1);
  const only = mode==='redo' ? new Set(prevLog?.wrong || []) : null;
  let d = p.exam[year];
  if (!d || d.done || d.mode!==mode) d = p.exam[year] = {mode, ans:{}, flag:{}, start:Date.now(), base:isBase};
  savePlan(p);
  const save = () => { const q = loadPlan(); q.exam ??= {}; q.exam[year] = d; savePlan(q); };
  const L = year<=109 ? 'ABCDE' : 'ABCD';
  const qs = ex.q.filter(([n]) => !only || only.has(n));
  const clock = el('strong',{textContent:''});
  clearInterval(examTimer);
  const tick = () => { const s = Math.floor((Date.now()-d.start)/1000); clock.textContent = '⏱ '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
  tick(); examTimer = setInterval(() => { if (!document.body.contains(clock)) clearInterval(examTimer); else tick(); }, 1000);
  const back = el('button',{className:'secondary', textContent:'回今日'}); back.onclick = () => { clearInterval(examTimer); renderToday(); };
  const viewer = el('div',{className:'xpdf'}, el('p',{className:'muted', textContent:'試題載入中…'}));
  const pick = el('input',{type:'file', accept:'application/pdf'}); pick.hidden = true;
  pick.onchange = () => pick.files[0] && showPdf(viewer, pick.files[0].arrayBuffer(), 1);
  const pickBtn = el('button',{className:'secondary', textContent:'改用手機／電腦裡的 PDF'}); pickBtn.onclick = () => pick.click();
  const zoom = el('span',{}, ...[['－',-0.2],['＋',0.2]].map(([t,dz]) => { const b = el('button',{className:'secondary', textContent:t}); b.onclick = () => { pdfZoom = Math.min(2.5, Math.max(0.6, pdfZoom+dz)); viewer._rerender?.(); }; return b; }));
  const head = [el('div',{className:'bar'}, el('strong',{textContent:year+' 年'+(mode==='redo'?'｜錯題重做':'')}), clock, back),
    el('div',{className:'xtools'}, zoom, pickBtn, pick, ex.src ? el('a',{href:ex.src, target:'_blank', rel:'noopener', textContent:'另開 PDF'}) : '')];
  const page0 = +(ex.src.match(/#page=(\d+)/)?.[1] || 1);
  if (ex.src) showPdf(viewer, fetch('/api/exam/pdf?y='+year, {headers:{Authorization:'Bearer '+key}}).then(async r => { if (!r.ok) throw new Error((await r.json()).error); return r.arrayBuffer(); }), page0);
  else viewer.replaceChildren(el('p',{className:'muted', textContent:'這一年沒有線上試題檔，按「改用手機／電腦裡的 PDF」選你手上的檔案。'}));
  const sheet = el('div',{className:'xsheet'});
  const nodes = [];
  sheet.append(el('p',{className:'muted', textContent:'上面看題目、下面點答案；沒把握的按「？」，交卷後會一起列出來檢討。作答自動存，換裝置也能接著寫。'}));
  let sec = null;
  for (const [n, sc, opts] of qs) {
    if (sc!==sec) { sec = sc; nodes.push(el('h3',{textContent:SECN[sc]||sc})); }
    const row = el('div',{className:'xrow'});
    const bs = el('div',{className:'xopts'});
    [...L].forEach((c, i) => {
      const b = el('button',{className:'secondary'+(d.ans[n]===c?' on':''), textContent: opts[i] ? '('+c+') '+opts[i] : c});
      b.onclick = () => { d.ans[n] = c; for (const x of bs.children) x.classList.toggle('on', x===b); save(); };
      bs.append(b);
    });
    const f = el('button',{className:'secondary flag'+(d.flag[n]?' on':''), textContent:'？'});
    f.onclick = () => { d.flag[n] = !d.flag[n]; f.classList.toggle('on', d.flag[n]); save(); };
    row.append(el('b',{textContent:n}), bs, f);
    nodes.push(row);
  }
  const submit = el('button',{textContent:'交卷'});
  submit.onclick = () => {
    const blank = qs.filter(([n]) => !d.ans[n]).length;
    if (blank && !submit.dataset.sure) { submit.dataset.sure = 1; submit.textContent = '還有 '+blank+' 題沒答，再按一次交卷'; return; }
    clearInterval(examTimer); gradeExam(year, ex, qs, d, mode);
  };
  nodes.push(submit);
  sheet.append(...nodes);
  box.replaceChildren(...head, el('div',{className:'xsplit'}, viewer, sheet));
  window.scrollTo({top:0});
}
let pdfZoom = 1, pdfLib = null;
async function loadPdfLib() {
  if (pdfLib) return pdfLib;
  await new Promise((ok, bad) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; sc.onload = ok; sc.onerror = () => bad(new Error('PDF 檢視器載入失敗')); document.head.append(sc); });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  return pdfLib = window.pdfjsLib;
}
async function showPdf(viewer, bufPromise, page0) {
  try {
    const lib = await loadPdfLib();
    const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
    const doc = await lib.getDocument({data: new Uint8Array(await bufPromise), cMapUrl: CDN+'cmaps/', cMapPacked: true, standardFontDataUrl: CDN+'standard_fonts/', isEvalSupported: false}).promise;
    let seq = 0;
    const draw = async () => {
      const my = ++seq, keep = viewer.scrollTop / (viewer.scrollHeight || 1);
      viewer.replaceChildren();
      const w = viewer.clientWidth - 8;
      const order = [...Array(doc.numPages).keys()].map(i => i+1);
      const holders = order.map(n => { const c = el('canvas',{className:'xpage'}); c.dataset.n = n; viewer.append(c); return c; });
      // 先畫起始頁附近，再畫其他頁
      const pri = [...order].sort((a, b) => Math.abs(a-page0) - Math.abs(b-page0));
      for (const n of pri) {
        if (my!==seq) return;
        const pg = await doc.getPage(n);
        const v1 = pg.getViewport({scale:1}), scale = w / v1.width * pdfZoom, dpr = Math.min(2, window.devicePixelRatio || 1);
        const vp = pg.getViewport({scale: scale*dpr}), c = holders[n-1];
        c.width = vp.width; c.height = vp.height; c.style.width = (vp.width/dpr)+'px';
        await pg.render({canvasContext: c.getContext('2d'), viewport: vp}).promise;
        if (n===page0 && keep===0) holders[n-1].scrollIntoView({block:'start'});
      }
      if (keep) viewer.scrollTop = keep * viewer.scrollHeight;
    };
    viewer._rerender = draw;
    await draw();
  } catch (e) { viewer.replaceChildren(el('p',{className:'muted', textContent: e.message+'。可以按「改用手機／電腦裡的 PDF」或「另開 PDF」。'})); }
}
function gradeExam(year, ex, qs, d, mode) {
  const box = $('today');
  viewSeq++;
  const mins = Math.round((Date.now()-d.start)/60000);
  const per = {}, wrong = [], review = [];
  for (const [n, sc, opts] of qs) {
    const right = ex.key[n-1], mine = d.ans[n] || '';
    (per[sc] ??= [0,0])[1]++;
    if (mine!==right) { per[sc][0]++; wrong.push(n); }
    if (mine!==right || d.flag[n]) review.push([n, sc, opts, right, mine]);
  }
  d.done = true;
  const p = loadPlan(); p.exam ??= {}; p.exam[year] = d;
  if (mode==='redo') { const m = (p.mock||[]).filter(m => m.y===year).at(-1); if (m) { m.redone = today0(); m.redoWrong = wrong.length; } }
  else {
    const g = k => (per[k]?.[0]||0);
    const rec = {y:year, date:today0(), mins, sec:per, wrong:[...new Set([...wrong, ...qs.filter(([n]) => d.flag[n]).map(([n]) => n)])], v:g('vocab')+g('grammar'), c:g('cloze')+g('discourse'), r:g('reading')};
    if (d.base) p.base = {...rec, date:today0()};
    else (p.mock ??= []).push(rec);
  }
  savePlan(p);
  const total = qs.length, bad = wrong.length;
  const nodes = [el('div',{className:'bar'}, el('strong',{textContent:year+' 年'+(mode==='redo'?' 錯題重做':'')+'：答對 '+(total-bad)+' / '+total}), el('span',{textContent:'　用時 '+mins+' 分鐘'})),
    el('p',{}, Object.entries(per).map(([k,v]) => SECN[k]+' 錯 '+v[0]+'/'+v[1]).join('　')),
    el('p',{className:'muted', textContent: mode==='redo' ? '還錯的題目，代表理由還沒想通，回 PDF 再看一次。' : '接著逐題檢討：每一題說得出「正解為什麼對、每個錯的選項為什麼錯」才算會。不認得的字按「＋」加進複習。明天到今日頁做「錯題重做」。'})];
  let sec = null;
  for (const [n, sc, opts, right, mine] of review) {
    if (sc!==sec) { sec = sc; nodes.push(el('h3',{textContent:SECN[sc]||sc})); }
    const card = el('div',{className:'xrev'+(mine===right?' flagonly':'')});
    card.append(el('div',{}, el('b',{textContent:'Q'+n+'　'}), mine===right ? '答對，但你打了問號' : '你選 '+(mine||'（空白）')+'，正解 '+right));
    if (opts.length) {
      const line = year+' Q'+n+'：'+opts.map((o,i) => '('+'ABCDE'[i]+') '+o).join(' ');
      opts.forEach((o, i) => {
        const r = bank?.byTerm.get(o.toLowerCase());
        const c = 'ABCDE'[i], row = el('div',{className:'xo'+(c===right?' ok':c===mine?' bad':'')}, '('+c+') ', el('span',{lang:'en', textContent:o}), '　'+(r ? r[1] : ''));
        if (r && (c===right || c===mine)) {
          const b = el('button',{className:'secondary add', textContent:'＋'});
          b.onclick = async () => { b.disabled = true; try { const x = await api('exam/miss',{year, qno:n, line, term:r[0], meaning:r[1]}); b.textContent = x.already ? '已在複習' : '已加入 ✓'; } catch (e) { b.textContent = e.message; } };
          row.append(' ', b);
        }
        card.append(row);
      });
    } else card.append(el('div',{className:'muted', textContent: sc==='reading' ? '閱讀題：回 PDF 找出文章裡支持正解的那一句。' : '回 PDF 看這題。'}));
    nodes.push(card);
  }
  const back = el('button',{textContent:'回今日'}); back.onclick = () => renderToday();
  nodes.push(back);
  box.replaceChildren(...nodes);
  window.scrollTo({top:0});
}
/* ---------- 克漏字／篇章結構 ---------- */
let extra0 = null;
async function clozeFor(data) {
  try { extra0 ??= await (await fetch('/extra.json')).json(); } catch { return null; }
  const all = extra0.cloze || {};
  if (all[data.title]) return all[data.title];
  const ens = new Set(data.sentences.map(s => s.en.slice(0,60)));
  return Object.values(all).find(v => ens.has(v.sig)) || null;
}
function shuffled(list, seed) {
  const a = [...list]; let x = seed;
  for (let i=a.length-1;i>0;i--) { x = (x*9301+49297)%233280; const j = Math.floor(x/233280*(i+1)); [a[i],a[j]] = [a[j],a[i]]; }
  return a;
}
function renderCloze(data, cz, mode) {
  const body = data.sentences.filter(s => !/^(出處|閱讀測驗)/.test(s.para||'') && !(s.no>=100));
  const back = el('button',{className:'secondary', textContent:'回到原文'}); back.onclick = () => $('readAll').click();
  const score = el('strong',{textContent:''});
  const nodes = [el('div',{className:'bar'}, el('strong',{textContent:shortTitle(data.title)+'｜'+(mode==='cloze'?'克漏字':'篇章結構')}), back),
    el('p',{className:'muted', textContent: mode==='cloze' ? '照真題格式：讀完整篇再選，每格 4 選 1。題目由程式從文章自動挖空，偶爾會有兩個都說得通的選項，以原文為準。' : '從 A–D 中選出最適合放回每個空格的句子，其中一句用不到。'}), score];
  const qs = [];
  let para = null, n = 0;
  if (mode==='cloze') {
    const byK = new Map(cz.cloze.map(c => [c.k, c]));
    for (const s of body) {
      if (s.para && s.para!==para) { para = s.para; nodes.push(el('h3',{textContent:para})); }
      const c = byK.get(s.en.slice(0,60));
      if (c && s.en.slice(c.a, c.b)===c.ans) {
        const gap = el('span',{className:'cgap', textContent:'('+(++n)+')'});
        nodes.push(el('p',{className:'rs cz'}, s.en.slice(0,c.a), gap, s.en.slice(c.b)));
        qs.push({n, gap, ans:c.ans, opts:shuffled([c.ans,...c.opts], n*7+c.a), s, kind:c.kind});
      } else nodes.push(el('p',{className:'rs cz', textContent:s.en}));
    }
  } else {
    const ks = new Set(cz.insert.k), removed = [];
    for (const s of body) {
      if (s.para && s.para!==para) { para = s.para; nodes.push(el('h3',{textContent:para})); }
      if (ks.has(s.en.slice(0,60))) {
        const gap = el('span',{className:'cgap wide2', textContent:'('+(++n)+')'});
        nodes.push(el('p',{className:'rs cz'}, gap)); removed.push({n, gap, s});
      } else nodes.push(el('p',{className:'rs cz', textContent:s.en}));
    }
    const texts = shuffled([...removed.map(r => r.s.en), cz.insert.extra], removed.length*13+body.length);
    const L = 'ABCD';
    nodes.push(el('h3',{textContent:'選項'}), ...texts.map((t,i) => el('p',{className:'rs cz opt2'}, el('b',{textContent:'('+L[i]+') '}), t)));
    for (const r of removed) qs.push({n:r.n, gap:r.gap, ans:L[texts.indexOf(r.s.en)], opts:[...L.slice(0,texts.length)], texts, s:r.s, full:true});
  }
  // 作答面板固定在畫面下方：點文章裡的空格就換成那一格的選項，不用上下來回滑
  let done = 0, right = 0, cur = 0;
  const inline = mode!=='cloze', nodes2 = el('div');
  const upd = () => { score.textContent = done ? '已答 '+done+' / '+qs.length+'，答對 '+right : ''; };
  const head = el('strong'), slot = el('div'), panel = el('div',{className:'czpanel'});
  const prev = el('button',{className:'secondary', textContent:'‹ 上一格'}), next = el('button',{className:'secondary', textContent:'下一格 ›'});
  const fold = el('button',{className:'secondary', textContent:'收起'});
  fold.onclick = () => { panel.classList.toggle('min'); fold.textContent = panel.classList.contains('min') ? '展開' : '收起'; };
  panel.append(el('div',{className:'czbar'}, prev, head, next, fold), slot);
  const show = (i, scroll) => {
    cur = (i+qs.length)%qs.length; const q = qs[cur];
    for (const x of qs) x.gap.classList.toggle('cur', x===q);
    head.textContent = '('+q.n+') ／ '+qs.length;
    slot.replaceChildren(q.box); panel.classList.remove('min'); fold.textContent = '收起';
    if (scroll) q.gap.scrollIntoView({behavior:'smooth', block:'center'});
  };
  prev.onclick = () => show(cur-1, true); next.onclick = () => show(cur+1, true);
  for (const [i,q] of qs.entries()) {
    const fb = el('div',{className:'feedback'});
    const opts = el('div',{className:'options'});
    for (const o of q.opts) {
      const b = el('button',{textContent:o});
      b.onclick = () => {
        for (const x of opts.children) { x.disabled = true; if (x.dataset.o===q.ans) x.classList.add('right'); }
        const ok = o===q.ans; if (!ok) b.classList.add('wrong');
        done++; if (ok) right++; upd();
        q.gap.textContent = q.full ? q.s.en : q.ans; q.gap.classList.add(ok?'ok':'bad');
        fb.replaceChildren(el('div',{lang:'en', textContent:q.s.en}), el('div',{className:'muted', textContent:q.s.zh||''}));
        if (!ok && !q.full && q.kind!=='轉折詞' && !q.ans.includes(' ')) addButton(fb, {term:q.ans.toLowerCase(), meaning:q.kind}, data.title, q.s.en);
        q.pick = o; q.ok = ok;
        if (done===qs.length) { score.textContent = '完成：答對 '+right+' / '+qs.length; markStep(data.title, mode, right+'/'+qs.length); setTimeout(finish, ok ? 600 : 1500); }
        else if (inline) {} else { const nx = qs.findIndex((x,j) => j>i && !x.gap.classList.contains('ok') && !x.gap.classList.contains('bad')); if (ok && nx>=0) setTimeout(() => { if (cur===i) show(nx, true); }, 700); }
      };
      b.dataset.o = o; opts.append(b);
    }
    q.box = el('div',{className:'cq'}, opts, fb);
    if (!inline) q.gap.onclick = event => { event.stopPropagation(); show(i, false); };
  }
  // 全部答完：顯示成績和錯題，下一步直接回「今日」
  const finish = () => {
    const wrong = qs.filter(q => !q.ok);
    const toToday = el('button',{textContent:'回到今日，做下一項 →'}); toToday.onclick = () => { panel.remove(); $('tabs').querySelector('[data-tab=today]').click(); window.scrollTo(0,0); };
    const redo = el('button',{className:'secondary', textContent:'再做一次'}); redo.onclick = () => renderCloze(data, cz, mode);
    const list = wrong.map(q => el('div',{className:'czw'}, el('b',{textContent:'('+q.n+') '}), el('span',{className:'bad', textContent:q.full?q.pick:q.pick}), ' → ', el('span',{className:'ok', textContent:q.full?q.ans:q.ans}), q.kind&&!q.full?el('span',{className:'muted', textContent:'　'+q.kind}):''));
    const box = el('div',{className:'czdone'},
      el('div',{className:'czscore', textContent:right+' / '+qs.length}),
      el('p',{textContent: right===qs.length ? '全對！' : right>=qs.length*0.8 ? '很好，錯的看一下就好。' : right>=qs.length*0.6 ? '還可以，錯的字建議加入複習。' : '這篇有點難，錯的字建議都加入複習，過幾天再做一次。'}),
      ...(wrong.length ? [el('p',{className:'muted', textContent:'錯的題（你的選擇 → 正解）：'}), ...list] : []),
      el('div',{className:'actions two'}, redo, toToday));
    if (inline) { nodes2.replaceChildren(box); box.scrollIntoView({behavior:'smooth', block:'center'}); return; }
    head.textContent = '完成'; prev.hidden = next.hidden = fold.hidden = true;
    for (const x of qs) x.gap.classList.remove('cur');
    slot.replaceChildren(box); panel.classList.remove('min'); panel.classList.add('done');
  };
  if (inline) {
    nodes.push(el('h3',{textContent:'作答'}));
    for (const q of qs) { q.box.prepend(el('p',{className:'prompt', textContent:'('+q.n+')'})); nodes.push(q.box); }
    nodes.push(nodes2);
  } else {
    nodes.push(el('div',{className:'czspace'}));
    if (qs.length) { nodes.push(panel); show(0, false); }
  }
  reader.replaceChildren(...nodes); reader.hidden = false;
  reader.scrollIntoView({behavior:'smooth'});
}
let lookupSeq = 0;
reader.onclick = async event => {
  const span = event.target.closest('.w, .p');
  if (!span) {
    const line = event.target.closest('.rs');
    if (line && !line.classList.contains('cz')) line.nextElementSibling.hidden = !line.nextElementSibling.hidden;
    return;
  }
  const ph = event.target.closest('.p'), target = ph || span;
  for (const on of reader.querySelectorAll('.on:not(.chip)')) on.classList.remove('on');
  target.classList.add('on');
  const g = $('rgloss'), en = target.closest('.en').textContent, seq = ++lookupSeq;
  if (ph) { glossInto(g, bank.byTerm.get(ph.dataset.t), '', reader.dataset.title, en); return; }
  const local = findWord(span.textContent);
  if (local) {
    glossInto(g, local, '', reader.dataset.title, en);
    // 字庫只有一個意思：再依這一句確認，意思不同就改顯示本句的意思（例：content 內容／滿足的）
    if (!local[0].includes(' ')) api('lookup',{word:span.textContent, sentence:en}).then(r => {
      if (seq!==lookupSeq || r.source!=='本句') return;
      g.replaceChildren(el('span',{lang:'en', textContent:local[0]}), '：'+r.meaning+(r.pos?'（'+r.pos+'，本句）':'（本句）'),
        el('div',{className:'lb', textContent:'字庫裡的意思：'+r.bank+'（考題用的可能是這個）'}));
      if (local[T.positions]) g.append(el('div',{className:'pos', textContent:local[T.positions]}));
      addButton(g, {term:local[0], meaning:r.meaning}, reader.dataset.title, en);
    }).catch(() => {});
    return;
  }
  const word = span.textContent;
  g.textContent = word+'：查詢中…';
  try {
    const r = await api('lookup',{word, sentence:en});
    if (seq===lookupSeq) { g.textContent = r.term+(r.pos?' '+r.pos:'')+'：'+r.meaning+(r.source==='AI'?'（AI 依句意）':''); addButton(g, r, reader.dataset.title, en); g.append(...noteEls(r)); }
  } catch (error) { if (seq===lookupSeq) g.textContent = word+'：'+error.message; }
};
const noteEls = r => (r?.notes||[]).map(n => el('div',{className:'cnote', textContent:'辨析｜'+n}));
// GRE 960 易混字組：今天的字有出現在哪幾組，就列出來；也可以看全部
function confusablesBox(terms) {
  const C = extra0?.confusables || []; if (!C.length) return '';
  const groupEl = g => el('div',{className:'cfg'},
    el('div',{}, ...g.w.flatMap(([w, zh, in960], i) => [i ? el('span',{className:'muted', textContent:'　／　'}) : '',
      (() => { const b = el('b',{className:'cfw'+(terms.includes(w) ? ' today' : ''), lang:'en', textContent:w}); b.onclick = () => sayWord(w); return b; })(),
      el('span',{textContent:' '+zh}), in960 ? '' : el('small',{className:'muted', textContent:'（非 960）'})])),
    el('small',{className:'muted', textContent:g.tip}));
  const today = C.filter(g => g.w.some(([w]) => terms.includes(w)));
  const all = el('details',{className:'more'}, el('summary',{textContent:'全部易混字組（'+C.length+' 組）'}));
  all.addEventListener('toggle', () => { if (all.open && all.children.length===1) all.append(...C.map(groupEl)); }, {once:false});
  return el('div',{},
    today.length ? el('details',{className:'more', open:true}, el('summary',{textContent:'今天的易混字組（'+today.length+' 組）'}), ...today.map(groupEl)) : '',
    all);
}
let revFrom = '';
// 文章複習：每篇每天最多 5 個字（單字本不受限）
const ALL_SCOPE = '__all__', PER_PASSAGE = 5, BOOK_TITLES = ['歷屆錯字本','GRE 960 單字本','中高階單字本','片語單字本','短文生字本','醫學術語本','AWL 單字本'];
// 每篇今天練了幾個字：存在進度裡，手機和電腦會同步
const pcount = t => { const pc = loadPlan().pc; return pc?.date===today0() ? (pc.n?.[t] || 0) : 0; };
function pcInc(t) { const p = loadPlan(); if (p.pc?.date!==today0()) p.pc = {date:today0(), n:{}}; p.pc.n[t] = (p.pc.n[t] || 0) + 1; savePlan(p); }
const capped = t => t && !BOOK_TITLES.includes(t);
function capDue(t, due) { return capped(t) ? Math.min(due, Math.max(0, PER_PASSAGE - pcount(t))) : due; }
const storyOpen = {};   // 短文展開狀態：重畫今日頁時保持展開
function toast(msg) { const t = el('div',{className:'toast', textContent:msg}); document.body.append(t); setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3200); }
function startReview(title) {
  if (title) markStep(title, 'review', 1);
  // 記住從哪一頁來，複習完自動回去
  revFrom = ['today','read'].find(t => !$('tab-'+t).hidden) || '';
  show('quiz');
  $('scope').value = 'r:'+title;
  refreshStart();
  run(() => reading());
}
$('reviewThis').onclick = () => { const t = $('passage').value; if (t) startReview(t); };

/* ---------- 單字表 ---------- */
let listCat = 'all', listShown = 0, listRows = [];
function drawCats() {
  const g = GROUPS.find(([, ks]) => ks.includes(listCat));
  const top = GROUPS.map(([n, ks]) => { const b = el('button',{className:'chip'+(g[0]===n?' on':''), textContent:n}); b.dataset.k = ks[0]; return b; });
  const subs = g[1].length>1 ? g[1].map(k => { const b = el('button',{className:'chip sub'+(k===listCat?' on':''), textContent:SUBNAME(k)}); b.dataset.k = k; return b; }) : [];
  $('listCats').replaceChildren(el('div',{className:'chips'}, ...top), ...(subs.length ? [el('div',{className:'chips subs'}, ...subs)] : []));
}
drawCats();
$('listCats').onclick = e => { const b = e.target.closest('button'); if (!b) return; listCat = b.dataset.k; drawCats(); renderList(); };
let searchTimer;
$('search').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderList, 200); };
async function renderList() {
  await loadBank();
  const q = $('search').value.trim().toLowerCase();
  listRows = bank.rows.filter(r => matches(r, listCat) && (!q || r[0].toLowerCase().includes(q) || r[1].includes(q)));
  const lc = listCat.slice(4);
  if (listCat==='cat:閱讀字') listRows.sort((a,b) => (subOf(a,'閱讀字')==='重複出現'?0:1)-(subOf(b,'閱讀字')==='重複出現'?0:1) || b[T.years].split(',').length-a[T.years].split(',').length || a[0].localeCompare(b[0]));
  else if (listCat==='cat:AWL') listRows.sort((a,b) => parseInt(subOf(a,'AWL').slice(4))-parseInt(subOf(b,'AWL').slice(4)) || a[0].localeCompare(b[0]));
  else if (listCat.startsWith('cat:')) listRows.sort((a,b) => subOf(a,lc).localeCompare(subOf(b,lc)) || (b[T.years]?1:0)-(a[T.years]?1:0) || a[0].localeCompare(b[0]));
  $('listCount').textContent = catName(listCat)+'：'+listRows.length+' 筆';
  $('list').replaceChildren(); listShown = 0; moreRows();
  return '';
}
function moreRows() {
  const frag = listRows.slice(listShown, listShown+150).map(r => {
    const d = el('details',{className:'row'});
    const tag = r[T.years] ? el('span',{className:'tier', textContent:r[T.tier] || '歷屆'}) : r[T.domain] ? el('span',{className:'tier g', textContent:'GRE'}) : r[T.cats].length ? el('span',{className:'tier c', textContent:r[T.cats][0][0]}) : '';
    d.append(el('summary',{}, el('span',{className:'t', lang:'en', textContent:r[0]}), ' ', tag, el('span',{className:'m', textContent:r[1]})));
    d.ontoggle = () => {
      if (!d.open || d.dataset.done) return;
      d.dataset.done = 1;
      const body = el('div',{className:'body'});
      const lb = labels(r); if (lb.length) body.append(el('div',{className:'lb', textContent:lb.join('　')}));
      if (r[T.positions]) body.append(el('div',{className:'pos', textContent:'題號：'+r[T.positions]}));
      const at = bank.at[r[0].toLowerCase()] || [];
      if (at.length) {
        const box = el('div',{className:'at'}, '出現在：');
        for (const t of at) { const b = el('button',{className:'secondary add', textContent:shortTitle(t)}); b.onclick = () => { show('read'); $('passage').value = t; $('readAll').click(); }; box.append(b); }
        body.append(box);
      }
      body.append(el('div',{className:'muted src', textContent:'來源：'+r[T.source]}));
      d.append(body);
    };
    return d;
  });
  $('list').append(...frag);
  listShown += frag.length;
  $('more').hidden = listShown>=listRows.length;
}
$('more').onclick = moreRows;

/* ---------- 考單字 ---------- */
const stageNames = {1:'第 1 階 字義', 2:'第 2 階 原句填空', 3:'第 3 階 新句填空'};
let curTerm = '', curPassage = '', curItem = null, answered = true;
const gloss = el('p',{id:'gloss'});
document.querySelector('#reading .context').after(gloss);
document.querySelector('#reading .context').onclick = async event => {
  const span = event.target.closest('.w');
  if (!span) return;
  for (const on of document.querySelectorAll('.context .w.on')) on.classList.remove('on');
  span.classList.add('on');
  const word = span.textContent, stem = curTerm.toLowerCase().split(' ')[0];
  if (!answered && stem && word.toLowerCase().startsWith(stem.slice(0, Math.max(4, stem.length-2)))) { gloss.textContent = '這是本題要考的字，作答後再查'; return; }
  const seq = ++lookupSeq;
  gloss.textContent = word+'：查詢中…';
  // 題目句挖了空格：查字和加入複習都要用原句（第 3 階是新句子，不在文章裡，只查不加）
  const line = span.closest('#before, #target, #after'), inTarget = line?.id==='target';
  const sent = inTarget ? (curItem?.stage===3 || !curItem?.en ? (curItem?.sentence||'').replace('____', curItem?.term||'') : curItem.en) : line?.textContent || '';
  try {
    const r = await api('lookup',{word, sentence:sent});
    if (seq===lookupSeq) { gloss.textContent = r.term+(r.pos?' '+r.pos:'')+'：'+r.meaning+(r.source==='AI'?'（AI 依句意）':''); if (!(inTarget && curItem?.stage===3)) addButton(gloss, r, curPassage, sent); gloss.append(...noteEls(r)); }
  } catch (error) { if (seq===lookupSeq) gloss.textContent = word+'：'+error.message; }
};
let revDone = 0, revRight = 0, revScope = '';
async function reading() {
  const v = $('scope').value, passage = v.startsWith('r:') ? v.slice(2) : '';
  if (v!==revScope) { revScope = v; revDone = revRight = 0; }
  let item;
  try {
    // 提前複習一輪最多 20 字，做完就結束，不會一直出題
    if (aheadMode && revDone>=20) throw new Error('沒有到期');
    if (!passage && pcount(ALL_SCOPE) >= (loadPlan().reviewCap || 60)) {
      if (!revDone) { const from = revFrom || 'today'; revFrom = ''; $('reading').hidden = true; $('question').hidden = true; show(from); window.scrollTo(0,0); toast('今天的複習上限已經做完，剩下的明天再複習'); return ''; }
      throw new Error('沒有到期');
    }
    if (capped(passage) && pcount(passage)>=PER_PASSAGE) {
      if (!revDone) { const from = revFrom || 'today'; revFrom = ''; $('reading').hidden = true; $('question').hidden = true; show(from); window.scrollTo(0,0); toast(shortTitle(passage)+'｜今天的 '+PER_PASSAGE+' 個字已經練完了'); return ''; }
      throw new Error('沒有到期');
    }
    item = await api('reading/question',{passage:passage || null, ahead:aheadMode, unread: passage ? [] : unreadList()});
  }
  catch (error) {
    if (!/沒有到期/.test(error.message) || !revDone) throw error;
    if (revFrom) {
      const from = revFrom, msg = (passage ? shortTitle(passage)+'｜' : '')+'複習完了 ✓ 答對 '+revRight+' / '+revDone;
      revDone = revRight = 0; revScope = ''; revFrom = '';
      $('reading').hidden = true; $('question').hidden = true;
      show(from); window.scrollTo(0,0);
      if (from==='today') markStep(passage, 'review', 1);
      toast(msg);
      return '';
    }
    // 今天這篇到期的字都複習完了：顯示結果，下一步回「今日」
    const toToday = el('button',{textContent:'回到今日，做下一項 →'}); toToday.onclick = () => { show('today'); window.scrollTo(0,0); };
    $('reading').hidden = true; $('question').hidden = true;
    const box = el('article',{id:'revDone', className:'czdone'}, el('p',{className:'eyebrow', textContent:(passage ? shortTitle(passage)+'｜' : '')+'今天的字複習完了 ✓'}),
      el('div',{className:'czscore', textContent:revRight+' / '+revDone}), el('p',{className:'muted', textContent:'答錯的字過幾分鐘到幾天後會再出現，不用現在重做。'}), toToday);
    $('revDone')?.remove(); $('reading').after(box); box.scrollIntoView({behavior:'smooth', block:'center'});
    revDone = revRight = 0; revScope = '';
    return '';
  }
  $('revDone')?.remove();
  $('question').hidden = true;
  // 單字本沒有原句（只有「字：中文」），第 2 階其實是看中文選英文
  // 單字本的句子只有「字：中文」：問字義時只顯示英文字，不能把答案露出來
  if (item.mode!=='cloze' && /^[^：:]{1,80}[：:]/.test(item.sentence||'') && (item.sentence||'').split(/[：:]/)[0].trim().toLowerCase()===String(item.term||'').toLowerCase()) item.sentence = item.sentence.split(/[：:]/)[0].trim();
  const zh2en = item.mode==='cloze' && /^\s*____\s*[：:]/.test(item.sentence||'');
  if (zh2en) item.prompt = '看中文，選出對應的英文字';
  $('where').textContent = [zh2en ? '看中文選字' : stageNames[item.stage], shortTitle(item.passage), item.para, !zh2en && item.no ? '第 '+item.no+' 句' : '', item.tier && (item.tier==='GRE' ? 'GRE 字' : item.tier==='★' ? '筆記重點' : '中國醫 '+item.tier), item.star && '★'].filter(Boolean).join(' · ');
  // 單字本的前後句是別的字和它的中文，可能剛好是選項，所以不顯示
  const isBook = BOOK_TITLES.includes(item.passage);
  $('before').textContent = isBook ? '' : item.before;
  $('after').textContent = isBook ? '' : item.after;
  if (item.mode==='cloze') {
    blank($('target'), item.sentence);
    $('prompt').textContent = item.prompt;
  } else {
    highlight($('target'), item.sentence, item.term);
    $('prompt').replaceChildren(isBook ? '' : '文中 ', el('strong',{textContent:item.term, lang:'en'}), (item.pos?'（'+item.pos+'）':'')+(isBook ? ' 的意思是？' : ' 的意思最接近？'));
  }
  $('note').textContent = item.note || '';
  for (const id of ['before','target','after']) wordify($(id));
  curTerm = item.term; curPassage = item.passage; curItem = item; answered = false; gloss.textContent = '';
  $('readingFeedback').textContent = '';
  $('next').hidden = true;
  choices($('readingOptions'), $('readingFeedback'), item.id, item.options, r => { $('next').hidden = false; answered = true; revDone++; if (capped(passage)) pcInc(passage); else if (!passage) pcInc(ALL_SCOPE); if (r && (r.correct || r.answer===r.choice)) revRight++; });
  for (const button of $('readingOptions').children) button.lang = item.mode==='cloze' ? 'en' : 'zh-Hant';
  $('reading').hidden = false;
  $('reading').scrollIntoView({behavior:'smooth', block:'start'});
}
async function question() {
  const k = $('scope').value.slice(2);
  $('status').textContent = 'AI 出題中…';
  const item = k==='wrong' ? await api('question',{review:true}) : await api('question',{review:false, scope:k==='all' ? '' : k});
  $('reading').hidden = true;
  $('qwhere').textContent = '分類加練 · '+catName(k);
  $('sentence').textContent = item.sentence;
  $('feedback').textContent = '';
  $('qnext').hidden = true;
  choices($('options'), $('feedback'), item.id, item.options, () => { $('qnext').hidden = false; });
  for (const button of $('options').children) button.lang = 'en';
  $('question').hidden = false;
  $('question').scrollIntoView({behavior:'smooth', block:'start'});
}
$('start').onclick = () => run(() => $('scope').value.startsWith('r:') ? reading() : question());
$('next').onclick = () => run(reading);
$('qnext').onclick = () => run(question);

/* ---------- 匯入 ---------- */
async function upload(rows) {
  if (!rows.length) throw new Error('找不到可匯入的詞目與中文釋義');
  for (let i=0;i<rows.length;i+=100) {
    $('status').textContent = '正在匯入字庫 '+i+' / '+rows.length;
    await api('import',rows.slice(i,i+100));
  }
  const synonyms = rows.synonyms || [];
  for (let i=0;i<synonyms.length;i+=100) await api('synonyms',synonyms.slice(i,i+100));
  const options = rows.options || [];
  for (let i=0;i<options.length;i+=100) {
    $('status').textContent = '正在匯入考古題選項 '+i+' / '+options.length;
    await api('exam-options',options.slice(i,i+100));
  }
  $('status').textContent = '正在比對閱讀單字…';
  await api('reading/rematch',{});
  await state(); await loadBank(true);
  return '已處理 '+rows.length+' 筆詞彙'+(synonyms.length?'、'+synonyms.length+' 筆近義詞':'')+(options.length?'、'+options.length+' 筆考古題選項':'');
}
$('import').onclick = () => run(async () => {
  const file = $('file').files[0];
  if (!file) throw new Error('請先選取 Excel 檔案');
  return upload(await readWords(file));
});
$('importDocx').onclick = () => run(async () => {
  const file = $('docx').files[0];
  if (!file) throw new Error('請先選取 Word 檔案');
  const passages = await readReading(file);
  let sentences = 0;
  for (const [ord, passage] of passages.entries()) {
    $('status').textContent = '正在匯入第 '+(ord+1)+' / '+passages.length+' 篇：'+passage.title;
    sentences += (await api('reading/import',{title:passage.title, ord:passage.no ? passage.no-1 : ord, sentences:passage.sentences})).sentences;
  }
  const notes = passages.notes || [];
  for (let i=0;i<notes.length;i+=100) await api('contrasts', notes.slice(i,i+100));
  $('status').textContent = '正在比對中國醫考題字…';
  const {exam} = await api('reading/rematch',{});
  await state(); await loadBank(true);
  return '已匯入 '+passages.length+' 篇、'+sentences+' 句'+(notes.length?'、'+notes.length+' 條近義／易混辨析':'')+'；對到 '+exam+' 個中國醫考題字';
});
$('importExtra').onclick = () => run(async () => {
  const data = await (await fetch('/extra.json')).json();
  for (let i=0;i<data.words.length;i+=100) {
    $('status').textContent = '正在匯入字詞 '+i+' / '+data.words.length;
    await api('import', data.words.slice(i,i+100));
  }
  for (const [i, p] of data.passages.entries()) {
    $('status').textContent = '正在匯入文章 '+(i+1)+' / '+data.passages.length;
    await api('reading/import', p);
  }
  $('status').textContent = '正在比對閱讀單字…';
  await api('reading/rematch',{});
  await state(); await loadBank(true);
  return '已匯入 '+data.words.length+' 筆字詞、'+data.passages.length+' 篇補充文章';
});
if (key) run(async () => { await state(); loadBank().then(refreshStart).catch(() => {}); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && key && !$('study').hidden) run(state);
});

// 朗讀設定
for (const [id, def] of [['ttsEngine','cf'],['ttsVoice','thalia'],['ttsRate','1']]) {
  const s = $(id); if (!s) continue;
  s.value = localStorage.getItem(id) || def;
  if (s.selectedIndex<0) { const v = +localStorage.getItem(id); const o = [...s.options].sort((a, b) => Math.abs(a.value-v) - Math.abs(b.value-v))[0]; s.value = o.value; localStorage.setItem(id, o.value); }
  s.onchange = () => { localStorage.setItem(id, s.value); ttsMem.clear(); };
}
if ($('ttsTest')) $('ttsTest').onclick = e => speakList([{text:'The immune system is often described as an army that defends the body.'}], e.currentTarget);

// 回到這個 App 時重新同步（手機切回來就會看到電腦上做的進度）
let lastSync = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState!=='visible' || !info0 || Date.now()-lastSync < 20000) return;
  lastSync = Date.now();
  state().catch(() => {});
});
// 舊版把「今天練了幾個字」存在這台裝置：搬進進度裡一起同步
try {
  const pre = 'pc:'+today0()+':', p = loadPlan(); let moved = false;
  for (const k of Object.keys(localStorage)) if (k.startsWith('pc:')) {
    if (k.startsWith(pre)) { if (p.pc?.date!==today0()) p.pc = {date:today0(), n:{}}; const t = k.slice(pre.length); p.pc.n[t] = Math.max(p.pc.n[t]||0, +localStorage.getItem(k)||0); moved = true; }
    localStorage.removeItem(k);
  }
  if (moved) savePlan(p);
} catch {}
