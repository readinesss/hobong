import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const runs=[];
const url=new URL('../dist-spike/spike.html',import.meta.url).href;
try {
  for(const mode of ['base','half','enhanced','enhanced','base','half','half','enhanced','base']){
    const context=await browser.newContext({viewport:{width:960,height:540},deviceScaleFactor:1,offline:true});
    try {
      const page=await context.newPage();
      const errors=[];const external=[];
      page.on('pageerror',error=>errors.push(String(error)));
      page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
      page.on('request',req=>{if(/^https?:/i.test(req.url()))external.push(req.url())});
      await page.goto(url+'?engine='+mode);
      const result=page.locator('#world-bench-result');
      await result.filter({hasText:/"status"/}).waitFor({timeout:45000});
      const row=JSON.parse(await result.textContent());
      if(row.status!=='ok'||!row.timing||row.visual?.opaque<20||!row.visual||errors.length||external.length)
        throw Error(JSON.stringify({mode,row:{...row,visual:row.visual?.opaque},errors,external}));
      runs.push({...row,mode});
      console.log('SAMPLE '+JSON.stringify({...row,visual:{opaque:row.visual.opaque}}));
    } finally {await context.close()}
  }
} finally {await browser.close()}
const compare=(a,b)=>{
 const x=Buffer.from(a.visual.pixels,'base64'),y=Buffer.from(b.visual.pixels,'base64');
 if(x.length!==y.length)throw Error('different sample size');
 let sum=0,different=0,max=0;
 for(let i=0;i<x.length;i++){const d=Math.abs(x[i]-y[i]);sum+=d;max=Math.max(max,d);if(d>2)different++;}
 return {meanAbsoluteChannelError:sum/x.length,channelFractionOver2:different/x.length,max};
};
const summary={};
for(const mode of ['base','half','enhanced']){
 const rows=runs.filter(r=>r.mode===mode);
 const p=rows.map(r=>r.timing.p95);
 summary[mode]={medianP95:[...p].sort((a,b)=>a-b)[1],p95Spread:(Math.max(...p)-Math.min(...p))/Math.min(...p),fps:rows.map(r=>r.timing.fps)};
}
const size=statSync(fileURLToPath(new URL('../dist-spike/spike.html',import.meta.url))).size;
const html=readFileSync(new URL('../dist-spike/spike.html',import.meta.url),'utf8');
const networkTokens=['fetch','XMLHttpRequest','WebSocket','Worker','importScripts'].filter(token=>new RegExp('\\b'+token+'\\b').test(html));
const out={commit,softwareRendering:true,scene:'river-v1',order:runs.map(r=>r.mode),summary,visualChange:runs.filter(r=>r.mode==='enhanced').map(r=>compare(runs[0],r)),spikeBytes:size,networkTokens,runs:runs.map(({visual,...r})=>({...r,opaqueSamples:visual.opaque}))};
console.log('QUALITY_JSON '+JSON.stringify(out));
