// Yönetim sayfası için günlük özet: tür tür kaç yer var, son çalışmadan beri ne eklendi, ne kalktı, hangi kaynak ne zaman yenilendi.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';

const kok = new URL('../public/', import.meta.url), gizli = new URL('../.onceki/', import.meta.url);
const oku = async (u) => { try { return JSON.parse(await readFile(new URL(u, kok), 'utf8')); } catch { return null; } };
const EN_COK = 3000;

/** @param {Map<string, any[]>} once @param {Map<string, any[]>} simdi */
export function fark(once, simdi) {
  const ek = [], cik = [], ad = (y) => y[0].toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]/gu, '') + Math.round(y[2] * 1000) + '_' + Math.round(y[3] * 1000);
  for (const [id, y] of simdi) if (!once.has(id)) ek.push(y);
  for (const [id, y] of once) if (!simdi.has(id)) cik.push(y);
  // Kaynağı değişen aynı dükkan (aynı ad, aynı yer) ne eklendi ne kalktı sayılır.
  const e = new Set(ek.map(ad)), c = new Set(cik.map(ad));
  return { eklenen: ek.filter((y) => !c.has(ad(y))), kalkan: cik.filter((y) => !e.has(ad(y))) };
}

if (process.argv[1]?.endsWith('durum.mjs')) {
  const di = await oku('data-o/dizin.json'), dk = await oku('data/dizin.json'), zincir = await oku('data-o/zincir.json'), tarife = await oku('tarife.json');
  if (!di || !dk) throw new Error('Veri yok');
  const simdi = new Map(), kat = {};
  const al = async (u) => { for (const y of (await oku(u)) || []) { if (y.kat === 'sokak') continue; simdi.set(y.id, [y.ad, y.kat, +y.lat.toFixed(4), +y.lon.toFixed(4)]); kat[y.kat] = (kat[y.kat] || 0) + 1; } };
  for (const [a, n] of Object.entries(di.karolar)) if (Array.isArray(n)) for (let i = 0; i < 4; i++) await al(`data-o/${di.klasor}/${a}_${i}.json`); else await al(`data-o/${di.klasor}/${a}.json`);
  for (const a of Object.keys(dk.karolar)) await al(`data/k/${a}.json`);

  let once = null;
  try { once = new Map(JSON.parse(gunzipSync(await readFile(new URL('idler.json.gz', gizli))).toString())); } catch { /* ilk çalışma */ }
  const eski = await oku('data-o/durum.json'), f = once ? fark(once, simdi) : null, zaman = new Date().toISOString();
  const zincirler = {};
  for (const [a, l] of Object.entries(zincir?.zincir || {})) zincirler[a.replace(/_tr$/, '')] = [l.length, l[0]?.z || ''];
  const gecmis = [{ zaman, toplam: simdi.size, ...(f && { eklenen: f.eklenen.length, kalkan: f.kalkan.length }) }, ...(eski?.gecmis || [])].slice(0, 120);
  await writeFile(new URL('data-o/durum.json', kok), JSON.stringify({
    zaman, toplam: simdi.size, zayif: Object.values(di.zayif).reduce((a, c) => a + c, 0), kat, zincirler, gecmis,
    kaynaklar: { overture: di.surum, zincir: zincir?.tur?.slice(0, 10) || '', osm: dk.zaman, tarife: tarife?.kontrol || '', tarifeBeklenen: tarife?.beklenen || '' }
  }));
  // Değişim olmayan çalışmada son değişim listesi durur.
  if (f && (f.eklenen.length || f.kalkan.length)) await writeFile(new URL('data-o/degisim.json', kok), JSON.stringify({ zaman, eklenen: f.eklenen.slice(0, EN_COK), kalkan: f.kalkan.slice(0, EN_COK) }));
  await mkdir(gizli, { recursive: true });
  await writeFile(new URL('idler.json.gz', gizli), gzipSync(JSON.stringify([...simdi])));
  console.log(`Durum: ${simdi.size} yer${f ? `, ${f.eklenen.length} eklendi, ${f.kalkan.length} kalktı` : ', ilk özet'}. ${JSON.stringify(kat)}`);
}
