// Research only. Run: node docs/research/inclusive-career-model-2026-12-04.mjs
// Synthetic proposals, not actual pay/leave engine or validated UX.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const data=JSON.parse(readFileSync(new URL('../../data/series.json',import.meta.url),'utf8'));
const pairs=new Set();
const counts={national:{series:0,rows:0},local:{series:0,rows:0}};
for(const g of data.groups) for(const s of g.series){
  const key=g.scope+'|'+s.name;
  assert(!pairs.has(key));pairs.add(key);
  assert.equal(new Set(s.jikryu).size,s.jikryu.length);
  counts[g.scope].series++;
  counts[g.scope].rows+=s.jikryu.length;
}
assert.equal(counts.national.series,52);
assert.equal(counts.national.rows,126);
assert.equal(counts.local.series,46);
assert.equal(counts.local.rows,105);
assert(data.finder.common.some(x=>x.say.includes('경찰행정')));
console.log('current catalog',counts);

const roles=['national','local','police','research','militaryCivil','publicWorker','intern','fixedTerm','unknown'];
const actions=['care','rest','learn','play','none'];
const days=[0,1,7,14,30,60,365];
function commonGrowth(events){
  const earned=new Set(events.filter(e=>actions.slice(0,4).includes(e.kind)).map(e=>e.day));
  const n=earned.size;
  return {n,forms:[0,7,14,30,60].filter(x=>n>=x).length,features:['nest','collection','games','widget','customize']};
}
function makeEvents(n,kind,repeat){
  return Array.from({length:n},(_,day)=>Array.from({length:repeat},()=>({day,kind}))).flat();
}
let equal=0;
for(const role of roles) for(const n of days) for(const kind of actions) for(const repeat of [1,2,5]){
  const events=makeEvents(n,kind,repeat);
  const got=commonGrowth(events);
  const want=commonGrowth(makeEvents(n,kind,1));
  assert.deepEqual(got,want);
  assert.equal(got.n,kind==='none'?0:n);
  // The account's occupation is not an argument to commonGrowth.
  assert.deepEqual(got,commonGrowth(events.map(e=>({...e,role}))));
  equal++;
}
console.log('role-invariant growth cases',equal);

// Rule gate must never infer official entitlement from label or identity.
function entitlement({role,proof,kind}){
  if(kind==='game')return 'common';
  if(!proof)return 'unknown';
  if(role==='publicWorker'||role==='intern'||role==='fixedTerm')return 'contract-or-labor-rule';
  if(role==='unknown')return 'unknown';
  return 'verified-civil-rule';
}
let gate=0;
for(const role of roles) for(const proof of [false,true]) for(const kind of ['game','salary','leave','rank']) {
  const v=entitlement({role,proof,kind});
  if(kind==='game')assert.equal(v,'common');
  else if(!proof||role==='unknown')assert.equal(v,'unknown');
  else if(['publicWorker','intern','fixedTerm'].includes(role))assert.equal(v,'contract-or-labor-rule');
  else assert.equal(v,'verified-civil-rule');
  gate++;
}
console.log('entitlement-gate cases',gate);
