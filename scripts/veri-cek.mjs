// İstanbul dükkanlarını ve İSPARK otoparklarını indirip public/data içine yazar.
// Çalıştırmak için: npm run veri   (son 20 saatte inen bloklar atlanır; yarıda kesilirse kaldığı yerden sürer)
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { BLOK, ISTANBUL, KARO, SURUM, cevir, isparkCevir, sorgu } from '../src/osm.js';

const klasor = new URL('../public/data/', import.meta.url);
await mkdir(new URL('k/', klasor), { recursive: true });
const UA = 'buralarda-harita/0.1 (site icin gunluk veri)';
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const yaz = async (ad, v) => { // yarım dosya okunmasın diye önce geçici ada yazılır
  await writeFile(new URL(ad + '.yeni', klasor), JSON.stringify(v));
  await rename(new URL(ad + '.yeni', klasor), new URL(ad, klasor));
};

async function ispark() {
  try {
    const y = await fetch('https://api.ibb.gov.tr/ispark/Park', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
    if (!y.ok) throw new Error('HTTP ' + y.status);
    const parklar = isparkCevir(await y.json());
    if (!parklar.length) throw new Error('Boş ya da beklenmeyen yanıt');
    await yaz('ispark.json', { zaman: new Date().toISOString(), parklar });
    console.log(`İSPARK: ${parklar.length} otopark yazıldı.`);
  } catch (e) {
    console.warn('İSPARK verisi alınamadı: ' + e.message);
  }
}

// Yalnızca tüm dünyayı içeren sunucular; bölgesel olanlar Türkiye için sessizce boş yanıt verir.
const SUNUCU = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const DENEME = [[0, 0], [0, 8000], [1, 0], [2, 0]];

async function indir(kutu) {
  let son;
  for (const [no, ara] of DENEME) {
    await bekle(ara);
    try {
      const y = await fetch(SUNUCU[no], {
        method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(sorgu(kutu)), signal: AbortSignal.timeout(90_000)
      });
      if (!y.ok) throw new Error('HTTP ' + y.status);
      const j = await y.json();
      if (j.remark) throw new Error(j.remark); // yarıda kalan yanıt eksik liste döner
      if (Date.now() - Date.parse(j.osm3s?.timestamp_osm_base) > 7 * 864e5) throw new Error('sunucunun verisi eski');
      return cevir(j.elements);
    } catch (e) { son = new URL(SUNUCU[no]).host + ': ' + e.message; }
  }
  throw new Error(son);
}

async function dukkanlar() {
  let dizin = {};
  try { dizin = JSON.parse(await readFile(new URL('dizin.json', klasor), 'utf8')); } catch { /* ilk çalıştırma */ }
  dizin.karolar ||= {}; dizin.bloklar ||= {};
  if (dizin.surum !== SURUM) { dizin.surum = SURUM; dizin.bloklar = {}; } // eski karolar yenisi gelene dek kullanılır
  const [by, bx] = BLOK, [g, b, k, d] = ISTANBUL, bloklar = [];
  for (let y = g; y < k; y += by) for (let x = b; x < d; x += bx) bloklar.push([y, x]);
  // Kadıköy'den dışa doğru: yarıda kalırsa en çok gereken yer hazır olur.
  const uzak = ([y, x]) => Math.hypot((y + by / 2) * KARO - 40.98, ((x + bx / 2) * KARO - 29.06) * 0.75);
  bloklar.sort((a, c) => uzak(a) - uzak(c));

  // [y, x] köşesinden boy x en karoluk alanı indirip yazar.
  async function alan(y, x, boy, en) {
    const yerler = await indir([y * KARO, x * KARO, (y + boy) * KARO, (x + en) * KARO]);
    const karo = new Map();
    for (const p of yerler) {
      const ky = Math.floor(p.lat / KARO + 1e-9), kx = Math.floor(p.lon / KARO + 1e-9);
      if (ky < y || ky >= y + boy || kx < x || kx >= x + en) continue; // merkezi komşu alanda
      const a = `${ky}_${kx}`;
      if (!karo.has(a)) karo.set(a, []);
      karo.get(a).push(p);
    }
    for (const [a, l] of karo) await yaz(`k/${a}.json`, l);
    for (let ky = y; ky < y + boy; ky++) for (let kx = x; kx < x + en; kx++) dizin.karolar[`${ky}_${kx}`] = karo.get(`${ky}_${kx}`)?.length || 0;
    await yaz('dizin.json', dizin);
    return yerler.length;
  }

  const taze = ([y, x]) => Date.now() - Date.parse(dizin.bloklar[`${y}_${x}`]) < 20 * 36e5;
  let kalan = bloklar.filter((a) => !taze(a));
  for (let tur = 1; kalan.length && tur <= 4; tur++) {
    const olmayan = [];
    for (const [y, x] of kalan) {
      try {
        let n = 0;
        // İkinci turdan sonra blok küçük parçalara bölünür; yoğun yerde büyük sorgu zaman aşımına uğrar.
        if (tur === 1) n = await alan(y, x, by, bx);
        else for (let ky = 0; ky < by; ky++) for (const [kx, en] of [[0, 2], [2, 3]]) { n += await alan(y + ky, x + kx, 1, en); await bekle(1000); }
        dizin.bloklar[`${y}_${x}`] = new Date().toISOString();
        await yaz('dizin.json', dizin);
        console.log(`İstanbul ${Object.keys(dizin.bloklar).length}/${bloklar.length}: ${n} yer`);
      } catch (e) {
        olmayan.push([y, x]);
        console.warn(`İstanbul ${y}_${x} bu turda alınamadı (${e.message}).`);
      }
      await bekle(1500); // ortak ve ücretsiz sunucuya nazik davranılır
    }
    kalan = olmayan;
  }
  const n = Object.values(dizin.karolar).reduce((a, c) => a + c, 0);
  console.log(`Bitti: İstanbul'da ${n} yer hazır${kalan.length ? `, ${kalan.length} blok alınamadı` : ''}.`);
  await rm(new URL('yerler.json', klasor), { force: true }); // önceki sürümün tek dosyası
  return n > 0;
}

await ispark();
if (!(await dukkanlar())) process.exitCode = 1;
