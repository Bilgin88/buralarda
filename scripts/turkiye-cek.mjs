// Türkiye'nin tüm dükkan ve park yerlerini tek dosyadan (Geofabrik'in günlük OpenStreetMap özeti) hazırlar.
// GitHub Actions her gece çalıştırır. Elle çalıştırmak için osmium-tool gerekir: npm run veri:turkiye
// Veri şüpheliyse (belirgin azalmışsa ya da bir il boşsa) eski dosyalara dokunmadan hata verir.
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { AMENITY, KARO, SURUM, cevir, isparkCevir } from '../src/osm.js';
import { kesim, sadelestir } from '../src/otoyol.js';
import { ILLER } from '../src/iller.ts';
import { zincirDenetci } from './zincir.mjs';

const ADRES = 'https://download.geofabrik.de/europe/turkey-latest.osm.pbf';
const veri = new URL('../public/data/', import.meta.url), yeni = new URL('../public/data-yeni/', import.meta.url);
const gecici = await mkdtemp(join(tmpdir(), 'buralarda-'));
const osmium = (...a) => execFileSync('osmium', a, { stdio: 'inherit' });

let ham = process.argv[2]; // sınama için hazır dosya verilebilir
// Önceki yayından saklanan veri: 12 saatten yeniyse yeniden inmez, indirme başarısız olursa o kullanılır.
let onceki = null;
if (!ham) try { const d = JSON.parse(await readFile(new URL('dizin.json', veri), 'utf8')); if (d.tum && d.surum === SURUM) onceki = d; } catch { /* ilk çalıştırma */ }
if (onceki && Date.now() - Date.parse(onceki.zaman) < 12 * 36e5) { console.log(`Türkiye verisi güncel (${onceki.zaman}).`); process.exit(0); }
async function indir() {
  for (let i = 1; ; i++) try {
    const y = await fetch(ADRES, { signal: AbortSignal.timeout(20 * 60_000) });
    if (!y.ok) throw new Error('Geofabrik HTTP ' + y.status);
    await pipeline(Readable.fromWeb(y.body), createWriteStream(ham));
    return;
  } catch (e) {
    console.warn(`İndirme ${i}. denemede olmadı: ${e.cause?.code || e.message}`);
    if (i >= 5) {
      if (!onceki) throw e;
      console.log(`::warning::OpenStreetMap verisi alınamadı, ${onceki.zaman} tarihli veri kullanılıyor.`);
      process.exit(0);
    }
    await new Promise((r) => setTimeout(r, 30_000 * i));
  }
}
if (!ham) {
  ham = join(gecici, 'tr.osm.pbf');
  console.log('Türkiye verisi indiriliyor…');
  await indir();
}
const suzulmus = join(gecici, 's.osm.pbf');
osmium('tags-filter', '-o', suzulmus, ham, 'nwr/amenity=' + AMENITY.replaceAll('|', ','), 'nwr/shop', 'w/parking:both,parking:left,parking:right');

const kutu = (k, s = [Infinity, Infinity, -Infinity, -Infinity]) => {
  if (typeof k[0] === 'number') { s[0] = Math.min(s[0], k[0]); s[1] = Math.min(s[1], k[1]); s[2] = Math.max(s[2], k[0]); s[3] = Math.max(s[3], k[1]); } else for (const x of k) kutu(x, s);
  return s;
};
const karolar = new Map();
const is = spawn('osmium', ['export', suzulmus, '-f', 'geojsonseq', '-x', 'print_record_separator=false', '-a', 'type,id,timestamp'], { stdio: ['ignore', 'pipe', 'inherit'] });
const bitti = new Promise((ok, h) => is.on('close', (k) => (k ? h(new Error('osmium export ' + k)) : ok())));
for await (const satir of createInterface({ input: is.stdout })) {
  if (!satir) continue;
  const { geometry: g, properties: { '@type': type, '@id': id, '@timestamp': zaman, ...tags } } = JSON.parse(satir);
  const [b, a, d, c] = kutu(g.coordinates), lat = (a + c) / 2, lon = (b + d) / 2;
  const ad = `${Math.floor(lat / KARO + 1e-9)}_${Math.floor(lon / KARO + 1e-9)}`;
  if (!karolar.has(ad)) karolar.set(ad, []);
  karolar.get(ad).push({ type, id, lat, lon, tags, z: zaman ? new Date(typeof zaman === 'number' ? zaman * 1000 : zaman).toISOString().slice(0, 7) : undefined });
}
await bitti;

await rm(yeni, { recursive: true, force: true });
await mkdir(new URL('k/', yeni), { recursive: true });
const dizin = { surum: SURUM, tum: true, zaman: new Date().toISOString(), karolar: {}, bloklar: {} };
let toplam = 0;
// Resmî şube listesi olan zincirlerde o liste esastır (overture-cek.mjs hazırlar).
let denet = () => null;
try { denet = zincirDenetci(JSON.parse(await readFile(new URL('../public/data-o/zincir.json', import.meta.url), 'utf8'))); } catch { /* liste yoksa denetlenmez */ }
for (const [ad, l] of karolar) {
  const yerler = cevir(l).flatMap((y) => { const d = denet(y); return d === 'ayni' ? [] : d === 'yok' ? [{ ...y, listedeYok: 1 }] : [y]; });
  if (!yerler.length) continue;
  await writeFile(new URL(`k/${ad}.json`, yeni), JSON.stringify(yerler));
  dizin.karolar[ad] = yerler.length; toplam += yerler.length;
}
await writeFile(new URL('dizin.json', yeni), JSON.stringify(dizin));

// Ücretli otoyolların çizgileri. Çizilemezse dünkü dosya kalır, dükkan verisini durdurmaz.
try {
  const yol = join(gecici, 'yol.osm.pbf'), cizgi = new Map();
  osmium('tags-filter', '-o', yol, ham, 'w/toll=yes');
  for (const s of execFileSync('osmium', ['export', yol, '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--geometry-types=linestring'], { maxBuffer: 1 << 28 }).toString().split('\n')) {
    if (!s) continue;
    const { geometry: g, properties: t } = JSON.parse(s), o = g.coordinates[g.coordinates.length >> 1], k = kesim(t, o[1], o[0]);
    if (!k) continue;
    if (!cizgi.has(k)) cizgi.set(k, []);
    cizgi.get(k).push(sadelestir(g.coordinates).map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)]));
  }
  if (cizgi.size < 12) throw new Error(`yalnızca ${cizgi.size} kesim bulundu`);
  await writeFile(new URL('otoyol.json', yeni), JSON.stringify([...cizgi].map(([k, c]) => ({ k, c }))));
  console.log('Ücretli yollar: ' + [...cizgi].map(([k, c]) => `${k} ${c.length}`).join(', '));
} catch (e) {
  console.log('::warning::Ücretli yollar hazırlanamadı: ' + e.message);
  await copyFile(new URL('otoyol.json', veri), new URL('otoyol.json', yeni)).catch(() => {});
}

// Yayından önce sağlama: bozuk ya da yarım veri canlıya çıkmasın.
if (!process.argv[2]) {
  const bos = ILLER.filter((i) => {
    const y = Math.floor(i.lat / KARO), x = Math.floor(i.lon / KARO);
    let n = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) n += dizin.karolar[`${y + a}_${x + b}`] || 0;
    return n < 10;
  });
  if (bos.length > 3) throw new Error('Bu il merkezlerinde veri yok denecek kadar az: ' + bos.map((i) => i.ad).join(', '));
  let once = 0;
  try { const d = JSON.parse(await readFile(new URL('dizin.json', veri), 'utf8')); if (d.tum) once = Object.values(d.karolar).reduce((a, c) => a + c, 0); } catch { /* ilk yayın */ }
  if (toplam < Math.max(100_000, once * 0.9)) throw new Error(`Yer sayısı beklenenden az: ${toplam} (önceki ${once})`);
}
try {
  const y = await fetch('https://api.ibb.gov.tr/ispark/Park', { signal: AbortSignal.timeout(30_000) });
  const parklar = isparkCevir(await y.json());
  if (parklar.length) await writeFile(new URL('ispark.json', yeni), JSON.stringify({ zaman: new Date().toISOString(), parklar }));
} catch (e) { console.warn('İSPARK alınamadı, site canlı servise sorar: ' + e.message); }
await rm(veri, { recursive: true, force: true });
await rename(yeni, veri);
await rm(gecici, { recursive: true, force: true });
console.log(`Türkiye: ${toplam} yer, ${Object.keys(dizin.karolar).length} karo hazır.`);
