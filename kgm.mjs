import { execFileSync } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const K='https://www.kgm.gov.tr', al=async u=>{ for(let i=0;;i++) try{ return await fetch(u,{signal:AbortSignal.timeout(40000),headers:{'User-Agent':'Buralarda (+https://github.com/Bilgin88/buralarda)'}}); }catch(e){ if(i>1) throw e; } };
const r=await al(K+'/robots.txt'); console.log('ROBOTS',r.status,(await r.text()).slice(0,300).replace(/\n/g,' | '));
const h=await (await al(K+'/Sayfalar/KGM/SiteTr/Otoyollar/UcretlerYeni.aspx')).text();
const l=[...new Set([...h.matchAll(/href="([^"]*OtoyolKopruUcret[^"]*\.pdf)"/gi)].map(m=>m[1]))]; console.log('PDF',l.length);
for(const p of l){ const y=await al(new URL(p,K).href); const b=Buffer.from(await y.arrayBuffer()); writeFileSync('x.pdf',b); let t=''; try{ t=execFileSync('pdftotext',['-layout','x.pdf','-']).toString(); }catch(e){ t='HATA '+e.message }
 console.log('#### '+p+' '+y.status+' '+b.length+' '+t.length); console.log(t.split('\n').filter(s=>s.trim()).map(s=>s.replace(/\s{3,}/g,'  ')).slice(0,60).join('\n')); }
