// Research-only. From repo: node docs/research/pixel-scene-rsi-model-2026-12-04.mjs
// Optional --preview generates pixel-scene-preview.html (untracked, offline, no JS/network).
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const bodies=read('src/assets/sprites/char-bodies.txt'),eyes=read('src/assets/sprites/char-eyes.txt'),rules=JSON.parse(read('data/character.json'));
const W=160,H=112,P=255;
const art=(text,name)=>{
 const block=text.split('@name '+name+'\n')[1]?.split(/\n@name /)[0];
 assert(block);
 const lines=block.split('\n').map(x=>x.trim()).filter(x=>/^[.0-9a-f]+$/.test(x));
 assert(lines.length&&lines.every(x=>x.length===lines[0].length));
 return {w:lines[0].length,h:lines.length,p:Uint8Array.from(lines.join(''),c=>c==='.'?P:parseInt(c,16))};
};
const body=art(bodies,'body-chick'),eye=art(eyes,'eyes-open');
assert.equal(body.w,48);assert.equal(body.h,48);
const palette=rules.palette.concat(['#e5d7bd','#ccb79a','#9b7f60','#765d49','#f5e8c9','#aec8c1','#799b9a','#47656d','#30384c','#3e485d','#586175','#9a8c77','#b89b72','#7b8a66','#a2ae80','#c8aa7f']);
const rect=(a,x,y,w,h,c)=>{
 for(let j=Math.max(0,y);j<Math.min(H,y+h);j++)for(let i=Math.max(0,x);i<Math.min(W,x+w);i++)a[j*W+i]=c;
};
function blit(a,s,x,y,clip=[0,0,W,H]){
 for(let j=0;j<s.h;j++)for(let i=0;i<s.w;i++){
  const u=x+i,v=y+j,k=s.p[j*s.w+i];
  if(k!==P&&u>=clip[0]&&u<clip[2]&&v>=clip[1]&&v<clip[3]&&u>=0&&u<W&&v>=0&&v<H)a[v*W+u]=k;
 }
}
function room(night){
 const bg=new Uint8Array(W*H),fg=new Uint8Array(W*H).fill(P);
 rect(bg,0,0,W,H,night?25:16);
 // Floor tile grid, offset plank joins, pixel grain and wall seams.
 for(let y=0;y<80;y+=16)for(let x=0;x<W;x+=16){
  rect(bg,x,y,16,1,night?24:17);
  if((x+y)%32===0){rect(bg,x+2,y+3,1,1,night?26:20);rect(bg,x+3,y+4,1,1,night?26:20);}
 }
 rect(bg,0,77,W,3,19);
 for(let y=80;y<H;y+=8)for(let x=-16;x<W;x+=16){
  const z=x+((y/8)%2)*8;rect(bg,z,y,16,8,(x+y)%32===0?18:28);
  rect(bg,z,y,16,1,19);rect(bg,z,y,1,8,19);rect(bg,z+3,y+4,5,1,30);
 }
 // Pixel window: stepped cloud, hill silhouette, frame.
 rect(bg,8,9,57,44,19);rect(bg,11,12,51,38,night?8:10);
 if(night){for(const [x,y] of [[16,16],[27,22],[40,17],[56,29]])rect(bg,x,y,1,1,12);
  rect(bg,48,16,6,7,20);rect(bg,51,15,5,5,8);}
 else {rect(bg,47,15,7,7,4);rect(bg,20,24,11,3,12);rect(bg,23,21,6,3,12);}
 for(let i=0;i<51;i++){const h=6+Math.floor(6*Math.abs(Math.sin(i/9)));rect(bg,11+i,50-h,1,h,night?23:22);}
 rect(bg,34,12,3,38,19);rect(bg,11,30,51,2,19);rect(bg,6,52,61,3,18);
 // Desk, monitor, books, cup: all integer pixels, no smooth geometry.
 rect(bg,8,66,59,4,19);rect(bg,9,63,57,3,28);rect(bg,12,70,4,24,19);rect(bg,58,70,4,24,19);
 rect(bg,18,44,29,18,0);rect(bg,20,46,25,14,night?8:21);rect(bg,23,49,12,1,night?11:23);rect(bg,23,52,8,1,night?11:23);
 rect(bg,31,62,4,3,15);rect(bg,27,64,12,1,15);rect(bg,50,58,7,5,20);rect(bg,57,59,2,3,20);
 // Bookcase and tiled shelf.
 rect(bg,112,10,39,62,19);rect(bg,115,13,33,55,night?24:17);
 for(let y=31;y<=64;y+=16)rect(bg,114,y,35,3,18);
 for(let i=0;i<6;i++){const h=10+(i%3);rect(bg,117+i*5,31-h,4,h,[6,3,13,9,4,7][i]);rect(bg,118+i*5,31-h+2,2,1,12);}
 rect(bg,123,52,8,11,28);rect(bg,121,49,12,4,29);rect(bg,124,45,6,7,6);
 // Nest foreground occludes character, with pixel rim.
 rect(fg,113,94,35,9,19);rect(fg,110,96,41,5,28);rect(fg,115,92,30,3,30);
 rect(fg,116,102,29,2,18);
 for(let x=114;x<149;x+=5)rect(fg,x,98,3,1,30);
 return {bg,fg};
}
function character(a,x,y,clip){
 blit(a,body,x,y,clip);blit(a,eye,x+17,y+23,clip);
}
function full(sc,x,y){
 const a=sc.bg.slice();character(a,x,y);blit(a,{w:W,h:H,p:sc.fg},0,0);return a;
}
const box=(x,y)=>[Math.max(0,x),Math.max(0,y),Math.min(W,x+48),Math.min(H,y+48)];
function update(a,sc,oldX,oldY,x,y,mut='none'){
 const o=box(oldX,oldY),n=box(x,y),b=mut==='no-old'?n:[Math.min(o[0],n[0]),Math.min(o[1],n[1]),Math.max(o[2],n[2]),Math.max(o[3],n[3])];
 for(let v=b[1];v<b[3];v++)a.set(sc.bg.subarray(v*W+b[0],v*W+b[2]),v*W+b[0]);
 character(a,x,y,b);
 if(mut!=='no-foreground')blit(a,{w:W,h:H,p:sc.fg},0,0,b);
 return Math.max(0,b[2]-b[0])*Math.max(0,b[3]-b[1]);
}
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
let cases=0,oldMut=0,fgMut=0,dirtyPixels=0;
for(const night of [false,true])for(const x of [0,24,64,96,126])for(const y of [0,36,64,88])for(const dx of [-12,-1,0,1,12])for(const dy of [-8,0,8]){
 const sc=room(night),a=full(sc,x,y),expect=full(sc,x+dx,y+dy);
 dirtyPixels+=update(a,sc,x,y,x+dx,y+dy);
 assert(eq(a,expect));
 const b=full(sc,x,y);update(b,sc,x,y,x+dx,y+dy,'no-old');if(!eq(b,expect))oldMut++;
 const c=full(sc,x,y);update(c,sc,x,y,x+dx,y+dy,'no-foreground');if(!eq(c,expect))fgMut++;
 cases++;
}
assert(oldMut>0&&fgMut>0);
let scaleCases=0;
for(const dpr of [1,1.25,1.5,2,3])for(const maxCss of [160,240,320,480,640,960]){
 const physical=Math.floor(maxCss*dpr),scale=Math.floor(physical/W);
 assert(scale>=1&&W*scale<=physical);assert(Number.isInteger(scale));scaleCases++;
}
const metrics={cases,oldMut,fgMut,scaleCases,fullPixels:cases*W*H,dirtyPixels,sceneRgbaBytes:W*H*4,petRgbaBytes:48*48*4,assetPalette:palette.length};
console.log(JSON.stringify(metrics));
// Optional preview encoder: valid RGB PNG (filter 0, compressed IDAT), no runtime drawing.
// For preview only, not part of production build.
if(process.argv.includes('--preview')){
 const crc32=b=>{let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
 const chunk=(name,data)=>{const t=Buffer.from(name),h=Buffer.alloc(4),c=Buffer.alloc(4);h.writeUInt32BE(data.length);c.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([h,t,data,c]);};
 const png=px=>{const raw=Buffer.alloc(H*(W*3+1)),head=Buffer.alloc(13);head.writeUInt32BE(W,0);head.writeUInt32BE(H,4);head[8]=8;head[9]=2;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=parseInt(palette[px[y*W+x]].slice(1),16),i=y*(W*3+1)+1+x*3;raw[i]=v>>16;raw[i+1]=v>>8;raw[i+2]=v;}
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);};
 const imgs=[false,true].map(n=>png(full(room(n),61,61)));
 const html='<!doctype html><html lang="ko"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';img-src data:;style-src \'unsafe-inline\'"><title>호봉이 픽셀 공간 연구</title><style>body{font:16px system-ui;background:#282b38;color:#eee;text-align:center}img{width:min(480px,100%);height:auto;image-rendering:pixelated;margin:12px}figure{margin:0}</style><h1>픽셀 공간 연구 · 낮과 밤</h1>'+imgs.map((p,i)=>'<figure><img alt="'+(i?'밤':'낮')+' 픽셀 방" src="data:image/png;base64,'+p.toString('base64')+'"><figcaption>'+(i?'밤':'낮')+'</figcaption></figure>').join('')+'<p>연구 시제품 · 실제 앱과 별개</p>';
 writeFileSync('pixel-scene-preview.html',html);console.log('preview PNG bytes',imgs.map(b=>b.length));
}
