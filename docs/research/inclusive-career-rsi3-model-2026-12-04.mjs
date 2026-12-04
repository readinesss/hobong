// Research only; node docs/research/inclusive-career-rsi3-model-2026-12-04.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const evidence=JSON.parse(readFileSync(new URL('./inclusive-career-rsi3-evidence-2026-12-04.json',import.meta.url),'utf8'));
const annexKeys=new Set();let annexRows=0;
for(const a of evidence.annexes)for(const g of a.groups)for(const s of g.series)for(const j of s.jikryu){
 const k=[a.scope,g.group,s.name,j].join('|');assert(!annexKeys.has(k));annexKeys.add(k);annexRows++;
}
const events=['care','play','rest','learn','skip','jobChange','clockBack','failedSave'];
const daily=['care','play','rest','learn'];
function step(s,e,mutant='none'){
 const next={...s,days:new Set(s.days),items:new Set(s.items)};
 if(daily.includes(e.kind)&&e.saved&&e.day>=0){
  next.days.add(e.day);
  if(next.days.size>=2)next.items.add('leaf');
  if(next.days.size>=3)next.items.add('star');
 }
 if(mutant==='reset-on-job'&&e.kind==='jobChange'){next.days.clear();next.items.clear();}
 if(mutant==='reward-skip'&&e.kind==='skip')next.days.add(e.day);
 if(mutant==='unsaved'&&e.kind==='failedSave')next.days.add(e.day);
 if(mutant==='clock-erase'&&e.kind==='clockBack')next.days.delete(e.day);
 return next;
}
function oracle(trace){
 const days=new Set(trace.filter(e=>e.saved&&daily.includes(e.kind)&&e.day>=0).map(e=>e.day));
 return {days:[...days].sort(),items:['leaf','star'].filter((_,i)=>days.size>=i+2)};
}
function actual(trace,m){
 let s={days:new Set(),items:new Set()};
 for(const e of trace)s=step(s,e,m);
 return {days:[...s.days].sort(),items:[...s.items].sort()};
}
function eq(a,b){return JSON.stringify(a)===JSON.stringify(b);}
let traces=0,mismatches=0;const mutants={'reset-on-job':0,'reward-skip':0,unsaved:0,'clock-erase':0};
for(const a of events)for(const b of events)for(const c of events)for(const d of events){
 const trace=[a,b,c,d].map((kind,i)=>({kind,day:kind==='clockBack'?0:Math.floor(i/2),saved:kind!=='failedSave'}));
 const want=oracle(trace);if(!eq(actual(trace,'none'),want))mismatches++;
 for(const m of Object.keys(mutants))if(!eq(actual(trace,m),want))mutants[m]++;
 traces++;
}
assert.equal(mismatches,0);for(const n of Object.values(mutants))assert(n>0);
function projection(current,msg,privacy,mutant='none'){
 if(mutant!=='epoch'&&msg.epoch!==current.epoch)return {display:'hidden'};
 if(mutant!=='revision'&&msg.rev!==current.rev)return {display:'hidden'};
 if(privacy&&mutant!=='mask')return {display:'hidden'};
 return {display:'value',value:msg.value};
}
let widget=0;const widgetMut={epoch:0,revision:0,mask:0};
for(const epoch of [1,2])for(const rev of [0,1,2])for(const me of [1,2])for(const mr of [0,1,2])for(const privacy of [false,true])for(const value of [0,null,480]){
 const current={epoch,rev},msg={epoch:me,rev:mr,value};
 const expected=epoch===me&&rev===mr&&!privacy?{display:'value',value}:{display:'hidden'};
 assert(eq(projection(current,msg,privacy),expected));
 for(const m of Object.keys(widgetMut))if(!eq(projection(current,msg,privacy,m),expected))widgetMut[m]++;
 widget++;
}
for(const n of Object.values(widgetMut))assert(n>0);
function balance(records,episode,day){
 const relevant=records.filter(r=>r.episode===episode&&r.day<=day);
 return relevant.reduce((sum,r)=>sum+(r.kind==='grant'?r.minutes:-r.minutes),0);
}
let ledger=0,ledgerMut=0;
for(const grant of [0,240,480,960])for(const used of [0,30,120,480])for(const nextGrant of [0,240,480,960])for(const day of [0,1,2,3]){
 const rs=[{episode:'A',day:0,kind:'grant',minutes:grant},{episode:'A',day:1,kind:'use',minutes:used},{episode:'B',day:2,kind:'grant',minutes:nextGrant}];
 const want=day===0?grant:grant-used;
 assert.equal(balance(rs,'A',day),want);
 assert.equal(balance(rs,'B',day),day<2?0:nextGrant);
 if(rs.filter(r=>r.day<=day).reduce((s,r)=>s+(r.kind==='grant'?r.minutes:-r.minutes),0)!==want)ledgerMut++;
 ledger++;
}
assert(ledgerMut>0);
console.log(JSON.stringify({annexRows,traces,mismatches,mutants,widget,widgetMut,ledger,ledgerMut,total:traces+widget+ledger}));
