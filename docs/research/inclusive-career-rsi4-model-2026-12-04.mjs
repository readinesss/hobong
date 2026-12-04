// Research-only model; node docs/research/inclusive-career-rsi4-model-2026-12-04.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const evidence=JSON.parse(readFileSync(new URL('./inclusive-career-rsi4-evidence-2026-12-04.json',import.meta.url),'utf8'));
let sourceRows=0;const keys=new Set();
for(const a of evidence.annexes)for(const r of a.rows)for(const j of r.jikryu){
 const key=[a.scope,r.kind,r.group,r.series,j].join('|');
 assert(!keys.has(key));keys.add(key);sourceRows++;
 assert(r.pages.every(p=>p>=1&&p<=a.pageCount));
}
// Interval arithmetic vs independent minute occupancy oracle. Half-open [start,end), offsets relative to shift start.
function subtract(start,end,breaks,mutant='none'){
 const segments=breaks.map(([a,b])=>[Math.max(start,a),Math.min(end,b)]).filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
 let covered=0,last=start;
 for(const [a,b] of segments){
  covered+=mutant==='double-break'?b-a:Math.max(0,b-Math.max(a,last));
  last=Math.max(last,b);
 }
 return end-start-covered;
}
function minuteOracle(start,end,breaks){
 let n=0;for(let m=start;m<end;m++)if(!breaks.some(([a,b])=>a<=m&&m<b))n++;
 return n;
}
let shiftCases=0,breakMut=0,midnightMut=0;
for(const start of [0,480,1080,1320])for(const duration of [60,240,480,720])for(const x of [-30,0,30,90,240,480])for(const y of [0,30,120,360])for(const len of [15,30,60]){
 const end=start+duration,bs=[[start+x,start+x+len],[start+y,start+y+len]];
 const want=minuteOracle(start,end,bs);
 assert.equal(subtract(start,end,bs),want);
 if(subtract(start,end,bs,'double-break')!==want)breakMut++;
 if(subtract(start,Math.min(end,1440),bs)!==want)midnightMut++;
 shiftCases++;
}
assert(breakMut>0&&midnightMut>0);
// A successful transition must keep pet and prior ledgers, change active episode exactly once,
// and reject stale/denied/failed writes. Simulated, no actual persistent IO.
const original={epoch:4,rev:9,active:'A',pet:{id:'pet-1',items:['leaf'],days:[1,2]},episodes:[{id:'A',leave:240}]};
function transition(s,c,mutant='none'){
 if(!c.confirmed||c.role!=='main'||(mutant!=='stale'&&(c.epoch!==s.epoch||c.rev!==s.rev))||!c.writeOK||s.episodes.some(x=>x.id===c.id))return s;
 return {...s,epoch:s.epoch+1,rev:s.rev+1,active:c.id,pet:mutant==='erase-pet'?{id:'pet-new',items:[],days:[]}:s.pet,episodes:[...s.episodes,{id:c.id,leave:mutant==='carry-leave'?s.episodes.at(-1).leave:0}]};
}
let transitions=0;const tm={stale:0,'erase-pet':0,'carry-leave':0};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
for(const confirmed of [false,true])for(const role of ['main','widget','foreign'])for(const epoch of [3,4,5])for(const rev of [8,9,10])for(const writeOK of [false,true])for(const id of ['A','B','C']){
 const c={confirmed,role,epoch,rev,writeOK,id};
 const yes=confirmed&&role==='main'&&epoch===4&&rev===9&&writeOK&&id!=='A';
 const s=transition(original,c);
 if(!yes)assert.equal(s,original);
 else {assert.equal(s.active,id);assert.equal(s.epoch,5);assert.equal(s.rev,10);assert(eq(s.pet,original.pet));assert(eq(s.episodes,[...original.episodes,{id,leave:0}]));assert.equal(transition(s,c),s);}
 for(const m of Object.keys(tm))if(!eq(transition(original,c,m),s))tm[m]++;
 transitions++;
}
for(const v of Object.values(tm))assert(v>0);
// Widget gate with host session + epoch + revision + privacy generation; stale always blank.
function view(context,msg,m='none'){
 if(!context.visible||context.mask)return null;
 if(m!=='session'&&context.session!==msg.session)return null;
 if(m!=='epoch'&&context.epoch!==msg.epoch)return null;
 if(m!=='revision'&&context.rev!==msg.rev)return null;
 if(m!=='privacy'&&context.privacy!==msg.privacy)return null;
 return msg.value;
}
let projections=0;const wm={session:0,epoch:0,revision:0,privacy:0};
for(const session of [1,2])for(const epoch of [1,2])for(const rev of [1,2])for(const privacy of [1,2])for(const visible of [false,true])for(const mask of [false,true])for(const ms of [1,2])for(const me of [1,2])for(const mr of [1,2])for(const mp of [1,2]){
 const c={session,epoch,rev,privacy,visible,mask},m={session:ms,epoch:me,rev:mr,privacy:mp,value:480};
 const expected=visible&&!mask&&session===ms&&epoch===me&&rev===mr&&privacy===mp?480:null;
 assert.equal(view(c,m),expected);
 for(const k of Object.keys(wm))if(view(c,m,k)!==expected)wm[k]++;
 projections++;
}
for(const v of Object.values(wm))assert(v>0);
// Fairness: equal choice budget regardless of tenure, schedule, disclosure, visibility, employment.
// Offline clock cannot be proven trusted; no currency or competition.
function token(events,mut='none'){
 return new Set(events.filter(e=>e.confirmed&&e.saved&&['care','rest','learn','play'].includes(e.action)&&(mut!=='no-shift'||e.shift==='day')&&(mut!=='require-details'||e.details)).map(e=>e.day)).size;
}
let fairness=0;const fm={'no-shift':0,'require-details':0};
for(const role of ['civil','worker','intern','retired','unknown'])for(const shift of ['day','night','flex','none'])for(const details of [false,true])for(const visible of [false,true])for(const action of ['care','rest','learn','play','skip'])for(const saved of [false,true])for(const n of [1,2,5]){
 const events=Array.from({length:n},()=>({day:'2026-12-04',confirmed:true,role,shift,details,visible,action,saved}));
 const want=saved&&action!=='skip'?1:0;
 assert.equal(token(events),want);
 for(const m of Object.keys(fm))if(token(events,m)!==want)fm[m]++;
 fairness++;
}
for(const v of Object.values(fm))assert(v>0);
console.log(JSON.stringify({sourceRows,shiftCases,breakMut,midnightMut,transitions,transitionMut:tm,projections,widgetMut:wm,fairness,fairnessMut:fm,total:shiftCases+transitions+projections+fairness}));

