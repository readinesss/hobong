// Research-only; node docs/research/inclusive-career-rsi5-model-2026-12-04.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const evidence=JSON.parse(readFileSync(new URL('./inclusive-career-rsi5-evidence-2026-12-04.json',import.meta.url),'utf8'));
let series=0,jikryu=0,na=0;const keys=new Set();
for(const a of evidence.annexes){
 let s=0,j=0;
 for(const r of a.rows){const k=a.scope+'|'+r.group+'|'+r.series;assert(!keys.has(k));keys.add(k);s++;assert(r.pages.every(p=>p>=1&&p<=a.pages));
 if(r.jikryu===null){assert.equal(a.scope,'militaryCivil');na++;}
 else{assert.equal(new Set(r.jikryu).size,r.jikryu.length);j+=r.jikryu.length;}}
 assert.equal(s,a.counts.series);assert.equal(j,a.counts.jikryu);series+=s;jikryu+=j;
}
// Atomic migration abstraction: durable commit pointer is sole visibility boundary.
// Prior source remains intact; a torn/invalid new slot must not displace old snapshot.
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const old={schema:8,profile:{track:'general',step:5,series:'전산'},ledger:[{minutes:480}],prefs:{nest:{egg:'leaf'},items:['star']}};
const candidate={schema:9,episodes:[{original:old.profile,ledger:old.ledger}],pet:{nest:old.prefs.nest,items:old.prefs.items}};
function migrate(c,m='none'){
 let state={old,slot:null,pointer:'old',ack:false};
 if(c.consent&&c.version===8&&c.valid&&c.lease&&c.cut>=1){
  state.slot=candidate;
  if(m==='early-pointer')state.pointer='new';
  if(c.cut>=2&&c.slotOK){
   if(c.cut>=3&&c.commitOK){state.pointer='new';state.ack=true;if(m==='erase-old')state.old=null;}
  }
 } 
 if(m==='premature-ack'&&state.slot)state.ack=true;
 const recovered=state.pointer==='new'&&state.slot?state.slot:state.old;
 return {recovered,old:state.old,ack:state.ack};
}
let migration=0;const mm={'early-pointer':0,'erase-old':0,'premature-ack':0};
for(const consent of [false,true])for(const version of [7,8,9,99])for(const valid of [false,true])for(const lease of [false,true])for(const cut of [0,1,2,3])for(const slotOK of [false,true])for(const commitOK of [false,true]){
 const c={consent,version,valid,lease,cut,slotOK,commitOK};
 const success=consent&&version===8&&valid&&lease&&cut===3&&slotOK&&commitOK;
 const expected={recovered:success?candidate:old,old,ack:success};
 assert(eq(migrate(c),expected));
 for(const k of Object.keys(mm))if(!eq(migrate(c,k),expected))mm[k]++;
 migration++;
}
for(const x of Object.values(mm))assert(x>0);
// Correction vs hypothetical change; ledger minutes frozen; explicit 0 differs from unknown.
function resolve(events,day,scope,mut='none'){
 const eligible=events.filter(e=>e.at<=day&&e.scope===scope&&(mut==='scenario-leak'||e.kind==='recorded')).sort((a,b)=>b.at-a.at);
 if(eligible.length>1&&eligible[0].at===eligible[1].at)return 'conflict';
 const v=eligible[0]?.value??null;return mut==='zero-lost'?(v||null):v;
}
let conditions=0;const cm={'scenario-leak':0,'zero-lost':0};
for(const value of [null,0,240,480])for(const proposed of [0,240,480])for(const day of [0,1,2,3])for(const scope of ['A','B'])for(const duplicate of [false,true]){
 const events=[{kind:'recorded',scope:'A',at:1,value},{kind:'scenario',scope:'A',at:2,value:proposed}];
 if(duplicate)events.push({kind:'recorded',scope:'A',at:1,value:480});
 const want=scope==='B'||day===0?null:duplicate?'conflict':value;
 assert.equal(resolve(events,day,scope),want);
 for(const m of Object.keys(cm))if(resolve(events,day,scope,m)!==want)cm[m]++;
 conditions++;
}
for(const v of Object.values(cm))assert(v>0);
// Equal common progress, historic earned forms remain; story is not competitive reward.
function growth(s,mut='none'){
 const valid=s.events.filter(e=>e.saved&&e.explicit&&['care','rest','play','learn'].includes(e.kind));
 const days=new Set(valid.map(e=>e.day)).size;
 const points=days+(mut==='rank-bonus'&&s.role==='civil'?1:0)+(mut==='desktop-bonus'&&s.host==='desktop'?1:0);
 const common=['base',...(points>=2?['leaf']:[]),...(points>=3?['star']:[])];
 return {common,legacy:mut==='erase-legacy'?[]:s.legacy,points};
}
let fairness=0;const fm={'rank-bonus':0,'desktop-bonus':0,'erase-legacy':0};
for(const role of ['civil','worker','intern','retired','unknown'])for(const host of ['web','desktop','offline-html'])for(const legacy of [[],['phoenix']])for(const n of [0,1,2,3,90])for(const saved of [false,true])for(const explicit of [false,true])for(const kind of ['care','rest','play','learn','skip']){
 const s={role,host,legacy,events:Array.from({length:n},(_,i)=>({day:i,kind,saved,explicit}))};
 const p=saved&&explicit&&kind!=='skip'?n:0;const expected={common:['base',...(p>=2?['leaf']:[]),...(p>=3?['star']:[])],legacy,points:p};
 assert(eq(growth(s),expected));for(const m of Object.keys(fm))if(!eq(growth(s,m),expected))fm[m]++;fairness++;
}
for(const v of Object.values(fm))assert(v>0);
// Host visibility is an independent barrier even if stale renderer says it hid itself.
function display(c,m='none'){
 const auth=c.session===c.msgSession&&c.rev===c.msgRev&&c.privacy===c.msgPrivacy&&!c.mask;
 return auth&&(m==='trust-ack'?c.rendererAck:c.hostVisible&&c.rendererAck)?'visible':'blank';
}
let widget=0,wm=0;
for(const session of [1,2])for(const msgSession of [1,2])for(const rev of [1,2])for(const msgRev of [1,2])for(const privacy of [1,2])for(const msgPrivacy of [1,2])for(const mask of [false,true])for(const hostVisible of [false,true])for(const rendererAck of [false,true]){
 const c={session,msgSession,rev,msgRev,privacy,msgPrivacy,mask,hostVisible,rendererAck};
 const expected=session===msgSession&&rev===msgRev&&privacy===msgPrivacy&&!mask&&hostVisible&&rendererAck?'visible':'blank';
 assert.equal(display(c),expected);if(display(c,'trust-ack')!==expected)wm++;widget++;
}
assert(wm>0);
console.log(JSON.stringify({series,jikryu,na,migration,migrationMut:mm,conditions,conditionMut:cm,fairness,fairnessMut:fm,widget,widgetMut:wm,total:migration+conditions+fairness+widget}));
