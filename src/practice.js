
const el=id=>document.getElementById(id);
el('key').value=sessionStorage.getItem('studyKey')||localStorage.getItem('studyKey')||'';
el('login').open=!el('key').value;
let busy=false,done=false;
async function run(path,data,show){
 if(busy)return;
 if(!el('key').value){el('login').open=true;el('key').focus();return}
 busy=true;
 el('status').textContent='處理中…';
 document.querySelectorAll('button,select').forEach(b=>b.disabled=true);
 try{
  const res=await fetch('/api/practice'+path,{method:'POST',headers:{Authorization:'Bearer '+el('key').value.trim(),'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(res.status===401)el('login').open=true;
  const obj=await res.json();
  if(!res.ok)throw Error(obj.error||'請稍後再試');
  el('status').textContent='';
  show(obj);
 }catch(e){el('status').textContent=e.message;el('status').scrollIntoView({block:'center'})}
 finally{busy=false;document.querySelectorAll('button,select').forEach(b=>b.disabled=done&&b.parentNode===el('choices'))}
}
function next(review){
 run('',{review,bank:el('bank').value,mode:el('mode').value},q=>{
  done=false;
  el('card').hidden=false;
  el('tag').textContent=(review?'錯題重練 · ':'')+({pair:'固定搭配詞',context:'上下文辨析',logic:'轉折與邏輯',grammar:'文法結構'}[q.mode]||q.mode);
  el('sentence').textContent=q.sentence;
  el('choices').replaceChildren();
  el('result').textContent='';
  el('again').hidden=true;
  q.options.forEach((choice,i)=>{
   const b=document.createElement('button');
   b.textContent='ABCD'[i]+'　'+choice;
   b.value=choice;
   b.onclick=()=>run('/answer',{id:q.id,choice},a=>{
    done=true;
    for(const x of el('choices').children)x.className=x.value===a.answer?'yes':x.value===a.choice?'no':'';
    el('result').textContent=[a.correct?'答對了':'正解為 '+a.answer,a.target+'　'+a.meaning,a.explanation,a.toReview?'→ '+a.target+' 已排進明天的複習':''].filter(Boolean).join('\n');
    el('again').hidden=false;
    el('again').onclick=()=>next(review);
    el('result').scrollIntoView({block:'nearest'});
   });
   el('choices').append(b);
  });
  el('card').scrollIntoView({block:'start'});
 });
}
el('next').onclick=()=>next(false);
el('review').onclick=()=>next(true);
