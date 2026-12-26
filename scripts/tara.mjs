import { asyncBufferFromUrl, compressors, parquetMetadataAsync, parquetReadObjects } from './parquet.mjs';
import { cevirOv, kategoriOv } from '../src/overture.js';
import { duzle } from '../src/ad.ts';
const P=[41.005,29.234],K=[25.6,35.8,44.9,42.2],S3='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/',surum='2026-12-16.0';
const liste=await(await fetch(`${S3}?list-type=2&prefix=release/${surum}/theme=places/type=place/`)).text();
const f=[...liste.matchAll(/<Key>([^<]+\.parquet)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>/g)].map(m=>({url:S3+m[1],boy:+m[2]}));const is=[];
await Promise.all(f.map(async d=>{d.dosya=await asyncBufferFromUrl({url:d.url,byteLength:d.boy});d.meta=await parquetMetadataAsync(d.dosya);let b=0;for(const g of d.meta.row_groups){const n=Number(g.num_rows),st=k=>g.columns.find(c=>c.meta_data.path_in_schema.join('.')===k)?.meta_data.statistics;const k=[st('bbox.xmin')?.min_value,st('bbox.ymin')?.min_value,st('bbox.xmax')?.max_value,st('bbox.ymax')?.max_value];if(k[0]<=K[2]&&k[2]>=K[0]&&k[1]<=K[3]&&k[3]>=K[1])is.push({d,b,s:b+n});b+=n}}));
const G={cigkofte:/cig ?kof/,eczane:/eczane/,firin:/\bfirin|unlu mamul|ekmek/,lokanta:/restoran|restaurant|lokanta/,kebap:/kebap|doner|pide|lahmacun|kokorec|tantuni|corba/,kafe:/\bkafe|\bcafe|coffee|kahve|kiraathane|cay (evi|bahce|ocagi)/,kuafor:/kuafor|berber|hair/,market:/\bmarket|bakkal|\bbufe/,kasap:/kasap/,manav:/manav/,pastane:/pastane|tatlici|baklava|dondurma/,nalbur:/nalbur|hirdavat/,tekel:/\btekel/,kuruyemis:/kuruyemis/,ototamir:/oto (tamir|servis|lastik)|lastikci/,terzi:/terzi/,cicek:/cicek/};
const mat={},nul={},eczGarip={},eczAd=[],dus={},yak=[];
await Promise.all([0,1,2,3].map(async()=>{for(let g;g=is.pop();){const l=await parquetReadObjects({file:g.d.dosya,metadata:g.d.meta,compressors,rowStart:g.b,rowEnd:g.s,columns:['id','bbox','names','confidence','taxonomy','operating_status','addresses','brand','sources']});for(const r of l){const x=r.bbox.xmin,y=r.bbox.ymin;if(x<K[0]||x>K[2]||y<K[1]||y>K[3])continue;if(r.addresses?.[0]?.country&&r.addresses[0].country!=='TR')continue;
const ad=r.names?.primary||'',a=duzle(ad),h=r.taxonomy?.hierarchy||[],k=kategoriOv(h,ad)||'YOK',c=r.confidence;
if(k==='YOK'&&c>=.5){const q=h.join('>')||'bos';dus[q]=(dus[q]||0)+1}
for(const [n,re] of Object.entries(G))if(re.test(a)){const t=n+':'+k+(c>=.5?'':' z');mat[t]=(mat[t]||0)+1;if(k==='YOK'&&c>=.5){const q=n+' '+(h.join('>')||'bos');nul[q]=(nul[q]||0)+1}}
if(k==='eczane'&&!/ecza/.test(a)&&c>=.5){eczGarip.n=(eczGarip.n||0)+1;if(Math.random()<.01)eczAd.push(ad)}
const m=Math.hypot((y-P[0])*111.2,(x-P[1])*83.9);if(m<2&&(/cig ?kof|cigkof|komagene|oses|adiyaman/.test(a)))yak.push([m,ad,k,c?.toFixed(2),h.at(-1),r.sources?.[0]?.dataset,String(r.sources?.[0]?.update_time?.toISOString?.()||r.sources?.[0]?.update_time).slice(0,7)]);}}}));
const sir=(o,n)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,n).map(([a,b])=>a+'='+b).join(' | ');
console.log('MAT',Object.entries(mat).sort().map(([a,b])=>a+'='+b).join(' | '));console.log('NUL',sir(nul,70));console.log('ECZ',JSON.stringify(eczGarip),eczAd.slice(0,40).join(' ; '));console.log('DUS',sir(dus,130));
for(const y of yak.sort((a,b)=>a[0]-b[0]))console.log('CK|'+y[0].toFixed(2)+'|'+y.slice(1).join('|'));
