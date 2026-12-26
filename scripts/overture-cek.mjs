// Türkiye'nin tüm işletmelerini Overture Maps'ten indirip public/data-o içine yazar. Yeni sürüm yoksa hiçbir şey yapmaz.
// Çalıştırmak için: npm run veri:isletme
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { asyncBufferFromUrl, compressors, parquetMetadataAsync, parquetReadObjects } from './parquet.mjs';
import { BOLME, EN_AZ_ARAMA, EN_AZ_GUVEN, ESKI_AY, cevirOv, kacAy, karoNo, yiginAt } from '../src/overture.js';
import { KARO } from '../src/osm.js';
import { zincirCek, zincirDenetci } from './zincir.mjs';

const BICIM = 7; // çeviri kuralları değişince artırılır
const S3 = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/';
const hedef = new URL('../public/data-o/', import.meta.url);
const TURKIYE = [25.6, 35.8, 44.9, 42.2], ISTANBUL = [27.95, 40.79, 29.97, 41.61];
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
async function dene(is, kez = 5) {
  for (let i = 1; ; i++) try { return await is(); } catch (e) { if (i >= kez) throw e; await bekle(2000 * i); }
}
const oku = async (ad) => { try { return JSON.parse(await readFile(new URL(ad, hedef), 'utf8')); } catch { return null; } };

const surum = await dene(async () => { const y = await fetch('https://stac.overturemaps.org/catalog.json'); if (!y.ok) throw new Error('STAC ' + y.status); return (await y.json()).latest; });
if (!/^\d{4}-\d\d-\d\d\.\d+$/.test(surum || '')) throw new Error('Overture sürümü okunamadı');
const eski = await oku('dizin.json');
const zincir = await zincirCek(await oku('zincir.json'));
const denet = zincirDenetci(zincir), subeler = Object.values(zincir.zincir).flat();
console.log(`Zincirlerin resmî listeleri (${zincir.tur}): ${subeler.length} şube. ` + Object.entries(zincir.zincir).map(([a, l]) => `${a.replace('_tr', '')} ${l.length}`).join(', '));
if (eski?.surum === surum && eski.bicim === BICIM && eski.tum && eski.zincir === zincir.tur) { console.log(`İşletmeler güncel (Overture ${surum}).`); process.exit(0); }

const liste = await dene(async () => { const y = await fetch(`${S3}?list-type=2&prefix=release/${surum}/theme=places/type=place/`); if (!y.ok) throw new Error('S3 ' + y.status); return y.text(); });
const dosyalar = [...liste.matchAll(/<Key>([^<]+\.parquet)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>/g)].map((m) => ({ url: S3 + m[1], boy: +m[2] }));
if (!dosyalar.length) throw new Error('Overture dosyası bulunamadı');
console.log(`Overture ${surum}: Türkiye işletmeleri aranıyor…`);
const gruplar = [];
await Promise.all(dosyalar.map(async (d) => {
  d.dosya = await asyncBufferFromUrl({ url: d.url, byteLength: d.boy });
  d.meta = await dene(() => parquetMetadataAsync(d.dosya));
  let bas = 0;
  for (const g of d.meta.row_groups) {
    const n = Number(g.num_rows), st = (k) => g.columns.find((c) => c.meta_data.path_in_schema.join('.') === k)?.meta_data.statistics;
    gruplar.push({ d, bas, son: bas + n, k: [st('bbox.xmin')?.min_value, st('bbox.ymin')?.min_value, st('bbox.xmax')?.max_value, st('bbox.ymax')?.max_value] });
    bas += n;
  }
}));
const kesisir = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const KOLON = ['id', 'bbox', 'names', 'confidence', 'taxonomy', 'operating_status', 'addresses', 'phones', 'websites', 'brand', 'sources'];

const yaz = async (kl, ad, v) => writeFile(new URL(ad, kl), JSON.stringify(v));
async function hazirla(kutu, tum) {
  const is = gruplar.filter((g) => kesisir(g.k, kutu)), karolar = new Map(), zayif = new Map();
  let biten = 0, ham = 0, tekrar = 0, listedeYok = 0;
  const koy = (m, p) => { const a = karoNo(p).join('_'); if (!m.has(a)) m.set(a, []); m.get(a).push(p); };
  for (const y of subeler) if (y.lon >= kutu[0] && y.lon <= kutu[2] && y.lat >= kutu[1] && y.lat <= kutu[3]) koy(karolar, y);
  const isci = async () => {
    for (let g; (g = is.pop());) {
      const l = await dene(() => parquetReadObjects({ file: g.d.dosya, metadata: g.d.meta, compressors, rowStart: g.bas, rowEnd: g.son, columns: KOLON }));
      for (const r of l) {
        const { xmin: x, ymin: y } = r.bbox;
        if (x < kutu[0] || x > kutu[2] || y < kutu[1] || y > kutu[3]) continue;
        ham++;
        const p = cevirOv(r, EN_AZ_ARAMA);
        if (!p) continue;
        // Zincirin kendi listesi varsa o esas alınır: listede olan tekrar, listede olmayan şube kapanmış olabilir.
        const d = denet(p);
        if (d === 'ayni') { tekrar++; continue; }
        if (d === 'yok') { listedeYok++; p.g = Math.min(p.g, 45); }
        const m = d !== 'yok' && r.confidence >= EN_AZ_GUVEN && kacAy(p.z) <= ESKI_AY ? karolar : zayif;
        koy(m, p);
      }
      if (++biten % 10 === 0) console.log(`İşletmeler: ${biten}/${biten + is.length} parça`);
    }
  };
  await Promise.all([isci(), isci(), isci(), isci()]);
  // Her sürüm kendi klasörüne yazılır; dizin en son değişir, site hiçbir an yarım veri görmez.
  const klasor = `${surum}-${BICIM}-${tum ? 'tr' : 'ist'}-${zincir.tur || 'yok'}`, yeni = new URL(klasor + '/', hedef);
  await rm(yeni, { recursive: true, force: true }); await mkdir(yeni, { recursive: true });
  const dizin = { surum, klasor, bicim: BICIM, zincir: zincir.tur, tum, zaman: surum.slice(0, 10), kutu, karolar: {}, zayif: {} };
  let toplam = 0;
  for (const [ad, h] of karolar) {
    const l = yiginAt(h);
    if (!l.length) continue;
    toplam += l.length;
    if (l.length <= BOLME) { await yaz(yeni, ad + '.json', l); dizin.karolar[ad] = l.length; continue; }
    const [ky, kx] = ad.split('_').map(Number), d = [[], [], [], []];
    for (const p of l) d[(p.lat >= (ky + 0.5) * KARO ? 2 : 0) + (p.lon >= (kx + 0.5) * KARO ? 1 : 0)].push(p);
    for (let i = 0; i < 4; i++) await yaz(yeni, `${ad}_${i}.json`, d[i]);
    dizin.karolar[ad] = d.map((x) => x.length);
  }
  // Doğrulanmamış kayıtlar ayrı dosyada durur, yalnızca aramada okunur.
  let zayifToplam = 0;
  for (const [ad, h] of zayif) {
    const l = yiginAt(h);
    if (!l.length) continue;
    zayifToplam += l.length; dizin.zayif[ad] = l.length;
    await yaz(yeni, `z_${ad}.json`, l);
  }
  if (toplam < (tum ? 200_000 : 30_000)) throw new Error(`Beklenenden az işletme: ${toplam}`);
  if (tum && eski?.tum) {
    const once = Object.values(eski.karolar).flat().reduce((a, c) => a + c, 0);
    if (eski.bicim === BICIM && toplam < once * 0.8) throw new Error(`İşletme sayısı çok azaldı: ${once} → ${toplam}`);
  }
  await yaz(hedef, 'zincir.json', zincir);
  await yaz(hedef, 'dizin.yeni', dizin);
  await rename(new URL('dizin.yeni', hedef), new URL('dizin.json', hedef));
  for (const a of await readdir(hedef)) if (a !== klasor && a !== 'dizin.json' && a !== 'zincir.json' && a !== 'durum.json' && a !== 'degisim.json') await rm(new URL(a, hedef), { recursive: true, force: true }).catch(() => {});
  console.log(`${tum ? 'Türkiye' : 'İstanbul'}: ${toplam} işletme hazır (${ham} kayıttan), ayrıca ${zayifToplam} doğrulanmamış kayıt yalnızca aramada. Resmî listesi olan zincirlerde ${tekrar} tekrar atıldı, ${listedeYok} kayıt listede yok.`);
}
if (!eski && !process.env.CI) await hazirla(ISTANBUL, false); // ilk açılışta önce İstanbul hemen görünsün
await hazirla(TURKIYE, true);
