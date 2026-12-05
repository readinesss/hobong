// Research only: node docs/research/inclusive-career-rsi2-model-2026-12-04.mjs
import assert from 'node:assert/strict';
const routes=[
 ['police-general-unit','general','national-open','police-unit','police','행정관'],
 ['general-then-police','general','national-open','general-unit','police','주무관'],
 ['police-administration-career','police','police-career','police-administration','police','경찰관'],
 ['police-open','police','police-open','constable','police','경찰관'],
 ['agency-general-career','general','agency-career','general-career','police','행정관'],
 ['unknown',null,null,null,'police',null],
];
const engine=r=>r.legal==='general'?'general':r.legal==='police'?'police':'unknown';
let route=0;
for(const [id,legal,exam,unit,originalAgency,title] of routes)for(const agency of ['police','other',null])for(const label of ['경찰행정직','일반행정직','행정관',null]){
 const record={id,legal,exam,unit,originalAgency,agency,title,label};
 assert.equal(engine(record),legal??'unknown');
 assert.equal(record.unit,unit);assert.equal(record.exam,exam);route++;
}
assert.equal(new Set(routes.slice(0,4).map(r=>r[2]+'/'+r[3])).size,4);
function layers(legal,recorded,scenario){
 return {legal,recorded,scenario,actual:recorded??null,estimate:legal??null,warning:legal!==null&&recorded!==null&&recorded<legal};
}
let layer=0;
for(const legal of [null,0,240,480,720])for(const recorded of [null,0,240,480,720])for(const scenario of [null,0,240,480,720]){
 const x=layers(legal,recorded,scenario);
 assert.equal(x.actual,recorded);assert.equal(x.estimate,legal);assert.equal(x.scenario,scenario);
 assert.equal(x.warning,legal!==null&&recorded!==null&&recorded<legal);layer++;
}
function at(history,day){
 const active=history.filter(x=>x.start<=day).sort((a,b)=>b.start-a.start);
 if(active.length>1&&active[0].start===active[1].start)return 'conflict';
 return active[0]?.value??null;
}
const history=[{start:10,value:480},{start:20,value:240},{start:30,value:0}];
let dates=0;
for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]])for(let day=0;day<=40;day++){
 assert.equal(at(order.map(i=>history[i]),day),day<10?null:day<20?480:day<30?240:0);dates++;
}
assert.equal(at([...history,{start:20,value:600}],25),'conflict');dates++;
const roles=['civil-general','civil-police','worker','intern','unknown'];
function welcome(events){return new Set(events.filter(e=>e.kind==='welcome'&&e.confirmed).map(e=>e.petId)).size;}
let fairness=0;
for(const role of roles)for(const mode of ['quick','talk','form'])for(const disclosed of [0,1,5,20])for(const days of [0,1,30,60])for(const retries of [1,2,5]){
 const events=Array.from({length:retries},()=>({kind:'welcome',confirmed:true,petId:'pet-1',role,mode,disclosed,days}));
 assert.equal(welcome(events),1);
 assert.equal(welcome(events.map(e=>({...e,confirmed:false}))),0);
 fairness++;
}
console.log(JSON.stringify({route,layer,dates,fairness,total:route+layer+dates+fairness}));