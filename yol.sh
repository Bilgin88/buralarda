curl -sfL --retry 5 --retry-all-errors --retry-delay 20 -o t.pbf https://download.geofabrik.de/europe/turkey-latest.osm.pbf; ls -la t.pbf
osmium tags-filter -o a.pbf t.pbf w/toll=yes n/barrier=toll_booth
osmium export a.pbf -f geojsonseq -x print_record_separator=false -a type,id > a.json; wc -l a.json
cat > s.mjs <<'X'
import {readFileSync} from 'node:fs'; const s={},d={}; let g=0;
for(const l of readFileSync('a.json','utf8').split('\n')){ if(!l) continue; const f=JSON.parse(l),t=f.properties; if(f.geometry.type==='Point'){ g++; const k='GISE '+(t.name||'-')+' '+(t.operator||''); d[k]=(d[k]||0)+1; continue;} const k=[t.highway,t.ref,t.name,t['bridge:name']||t['tunnel:name']||'',t.operator||''].join('|'); s[k]??=[0,0]; s[k][0]++; s[k][1]+=f.geometry.coordinates.length; }
console.log('gise',g); for(const [k,v] of Object.entries(s).sort((a,b)=>b[1][1]-a[1][1]).slice(0,90)) console.log(v.join('/'),k); console.log(Object.entries(d).sort((a,b)=>b[1]-a[1]).slice(0,40).map(x=>x.join(':')).join(' ; '));
X
node s.mjs
