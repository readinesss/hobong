# 호봉 Core RSI1 합성·금액 대조 재현 기록

2026-12-04 KST, 운영 9dbb64fd. 공식 별표3 PDF 원문 텍스트/이미지에서 9급 전체와 1~8급 첫 값 전사, 실제 GitHub data/2026.json salary.table 읽고 비교. 연구용 JS이며 제품 코드 아님. 아래 table은 해당 커밋 파일을 JSON parse한 salary.table을 넘긴다.

```js
const official9=[2133000,2147600,2168000,2194000,2226100,2264600,2309900,2367500,2456700,2542700,2624400,2705900,2783900,2859800,2932300,3002300,3070800,3134500,3197300,3257000,3313400,3367600,3419200,3468800,3516000,3558700,3595600,3631000,3665100,3698400,3731100];
const first=[4656100,4191600,3781700,3241200,2896400,2389500,2317100,2162100];
function compare(table){
 const a=official9.map((v,i)=>[9,i+1,v,table["9"][i]])
 .concat(first.map((v,i)=>[i+1,1,v,table[String(i+1)][0]]));
 return {checks:a.length,fail:a.filter(x=>x[2]!==x[3])};
}
let minuteCases=0,minuteErrors=0,oldOver=0,newOver=0;
for(let whole=0;whole<=21;whole++)for(let remainder=0;remainder<480;remainder++){
 const carry=whole*480+remainder,remaining=21*480;
 const old=Math.max(0,21-Math.floor(carry/480));
 const now=Math.max(0,Math.floor((remaining-carry)/480));
 const oracle=Math.max(0,Math.trunc((remaining-carry)/480));
 minuteCases++;if(now!==oracle)minuteErrors++;
 if(old*480+carry>remaining&&carry<=remaining)oldOver++;
 if(now*480+carry>remaining&&carry<=remaining)newOver++;
}
console.log({minuteCases,minuteErrors,oldOver,newOver});
```

결과: 39/39 일치, minuteCases 10560, minuteErrors 0, oldOver 10059, newOver 0. 과거/현재 carry 산술 모형, 21일 고정 및 8시간제 가정. floor/trunc oracle은 음수 clamp 때문에 동일해지는 수식이므로 독립 규정 증명이 아님; over-allocation 직접 판정과 21일 경계 확인이 핵심. 전체 제품 계산/타 직종/업무지침 전수 아님.

## 알 상태 전이

```js
const events=["saved","stale","no-download","lock-failed","preview-A","preview-B","invalid","cancel","apply-A","apply-B"];
function model(trace,mutant="none"){
 let pending=null,look="default",initiations=0,applies=0,rewards=0;
 for(const e of trace){
  if(e==="saved"||(mutant==="stale"&&e==="stale"))initiations++;
  if(e.startsWith("preview-"))pending=e.at(-1);
  else if(e==="cancel"||e==="invalid"){if(mutant!=="cancel")pending=null}
  else if(e.startsWith("apply-")&&pending===e.at(-1)){
   look=pending;applies++;if(mutant!=="replay")pending=null;if(mutant==="reward")rewards++;
  }
 }
 return [initiations,look,applies,rewards];
}
function oracle(trace){
 let initiations=trace.filter(e=>e==="saved").length,look="default",applies=0;
 for(let i=0;i<trace.length;i++){
  let e=trace[i];if(!e.startsWith("apply-"))continue;
  const prefix=trace.slice(0,i);
  let k=prefix.findLastIndex(x=>x.startsWith("preview-")||x==="invalid"||x==="cancel");
  if(k<0||prefix[k]!=="preview-"+e.at(-1))continue;
  if(prefix.slice(k+1).includes(e))continue;
  look=e.at(-1);applies++;
 }
 return [initiations,look,applies,0];
}
let results=Object.fromEntries(["none","stale","cancel","replay","reward"].map(x=>[x,0]));
let traces=0;
for(let n=0;n<100000;n++){
 let q=n,t=[];for(let i=0;i<5;i++){t.push(events[q%10]);q=Math.floor(q/10)}
 traces++;let expect=JSON.stringify(oracle(t));
 for(let v of Object.keys(results))if(JSON.stringify(model(t,v))!==expect)results[v]++;
}
console.log({traces,events:traces*5,results});
```

| 정책 | 불일치 trace |
| --- | ---: |
| 기준 | 0 |
| stale도 산란 성공 표시 | 40951 |
| 취소/invalid 무효화 없음 | 2596 |
| 일회 소비 없음 | 1150 |
| 부화마다 보상 | 12090 |

100000 traces, 500000 events. 모형은 파일 다운로드 시작을 saved라고 부르며 파일 존재를 확인하지 않음. pending A/B는 타입만 보여주는 추상 ID, 동일 외형의 새로운 preview마다 실제 고유 ticket·세대가 필요. 마지막 상태 비교, 중간 렌더와 실제 비동기·저장 오류/ACL/파서·nonce 및 동일 외형 충돌/원자적 write는 미검증. 결과는 실제 취약점/발생확률 아님. 산란 1회 기념 보상과 여행 알 반복 적용으로 인사·게임 원장 변경 없음은 후속 실제 시험. 실제 구현/테스트 파일 추가 없음.
