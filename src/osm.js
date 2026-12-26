// OpenStreetMap (Overpass) verisini uygulamanın kullandığı sade biçime çevirir.
import { yemekTuru } from './tur.js';
// Hem tarayıcı hem scripts/veri-cek.mjs bu dosyayı kullanır.

export const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

/** Hazır veri dosyaları 0,04 derecelik karolardır; karo numarası = taban(derece / KARO). */
export const KARO = 0.04;
/** İstanbul, karo numarasıyla: [güney, batı, kuzey, doğu]. 40.80-41.40 kuzey, 27.96-29.96 doğu. */
export const ISTANBUL = [1020, 699, 1035, 749];
/** Tek sorguda indirilen karo sayısı: [enlem, boylam] */
export const BLOK = [3, 5];
/** Veri biçimi değişince artırılır; eski dosyalar yeniden indirilir. */
export const SURUM = 6;

export const AMENITY =
  'restaurant|fast_food|food_court|cafe|ice_cream|pharmacy|fuel|toilets|charging_station|parking';

/** @param {number[]} kutu */
export function sorgu(kutu) {
  const b = kutu.map((n) => n.toFixed(5)).join(',');
  return `[out:json][timeout:60];(
nwr["amenity"~"^(${AMENITY})$"](${b});
nwr["shop"](${b});
way["highway"][~"^parking:(both|left|right)$"~"^(lane|street_side|on_kerb|half_on_kerb|shoulder)$"](${b});
);out center tags;`;
}

const TATLI = /waffle|dessert|cake|ice_cream|baklava|crepe|kunefe|künefe|chocolate|donut/i;
const NALBUR = new Set(['hardware', 'doityourself', 'paint', 'electrical', 'trade', 'locksmith']);
const MARKET = new Set(['supermarket', 'convenience', 'greengrocer', 'butcher', 'deli', 'seafood', 'spices', 'nuts']);
const TATLI_SHOP = new Set(['pastry', 'confectionery', 'chocolate']);
const YOK_SHOP = new Set(['no', 'vacant', 'disused']);

/** @param {Record<string,string>} t */
export function kategori(t) {
  const a = t.amenity;
  if (a === 'pharmacy') return 'eczane';
  if (a === 'fuel') return 'yakit';
  if (a === 'toilets') return 'tuvalet';
  if (a === 'charging_station') return 'sarj';
  if (a === 'parking') return 'otopark';
  if (a === 'ice_cream') return 'tatli';
  if (a === 'restaurant' || a === 'fast_food' || a === 'food_court' || a === 'cafe') {
    // Tek işi tatlı olan yerler tatlıcıdır; menüsünde tatlı da olan restoran restorandır.
    const mutfak = (t.cuisine || '').split(';').filter(Boolean);
    if (mutfak.length && mutfak.every((m) => TATLI.test(m))) return 'tatli';
    return a === 'cafe' ? 'kafe' : 'restoran';
  }
  const s = t.shop;
  if (s && !YOK_SHOP.has(s)) {
    if (s === 'bakery') return 'firin';
    if (TATLI_SHOP.has(s)) return 'tatli';
    if (s === 'coffee') return 'kafe';
    if (s === 'hairdresser' || s === 'beauty') return 'kuafor';
    if (NALBUR.has(s)) return 'nalbur';
    if (MARKET.has(s)) return 'market';
    return 'magaza';
  }
  if (t.highway && (t['parking:both'] || t['parking:left'] || t['parking:right'])) return 'sokak';
  return null;
}

const ADSIZ = { tuvalet: 'Umumi tuvalet', otopark: 'Otopark', sarj: 'Şarj istasyonu', sokak: 'Adsız sokak' };

/** @param {any[]} elements */
export function cevir(elements) {
  const sonuc = [];
  const gorulen = new Set();
  for (const e of elements || []) {
    const t = e.tags;
    if (!t) continue;
    const lat = e.lat ?? e.center?.lat;
    const lon = e.lon ?? e.center?.lon;
    if (lat == null || lon == null) continue;
    let kat = kategori(t);
    if (!kat) continue;
    if (/^(private|no)$/.test(t.access || '')) continue;
    const ad = t['name:tr'] || t.name || t.brand || ADSIZ[kat];
    if (!ad) continue;
    if (kat === 'kafe' && yemekTuru(ad) === 'cigkofte') kat = 'restoran';
    const id = e.type[0] + e.id;
    if (gorulen.has(id)) continue;
    gorulen.add(id);
    const p = { id, ad, kat, lat: +lat.toFixed(6), lon: +lon.toFixed(6) };
    const ekle = (k, v) => { if (v) p[k] = v; };
    ekle('z', e.z);
    ekle('saat', t.opening_hours);
    ekle('tel', t.phone || t['contact:phone'] || t['contact:mobile']);
    ekle('web', t.website || t['contact:website']);
    ekle('adres', [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' No: '));
    ekle('mutfak', t.cuisine);
    ekle('tur', t.shop || (kat === 'restoran' && yemekTuru(ad)));
    ekle('beri', t.start_date);
    ekle('disari', t.outdoor_seating);
    ekle('iceri', t.indoor_seating);
    ekle('wc', t.toilets);
    ekle('engelli', t.wheelchair);
    ekle('kontrol', t['check_date:opening_hours'] || t.check_date);
    if (kat === 'sokak') {
      const u = ['both', 'left', 'right'].map((y) => t[`parking:${y}:fee`]).filter(Boolean);
      const yasak = ['both', 'left', 'right'].map((y) => t[`parking:${y}:restriction`] || t[`parking:${y}:access`]).filter(Boolean);
      if (yasak.some((y) => /no_|private|residents|loading_only|charging_only/.test(y))) continue;
      if (u.length) p.ucret = u.every((x) => x === 'no') ? 'no' : 'yes';
    } else ekle('ucret', t.fee);
    if (kat === 'otopark' && t.access === 'customers') p.musteri = 1;
    ekle('kapasite', t.capacity);
    sonuc.push(p);
  }
  return tekrarSil(sonuc);
}

/** Aynı dükkan bazen hem nokta hem bina olarak girilir. 40 m içindeki aynı adlılardan bilgisi çok olan kalır. */
function tekrarSil(liste) {
  const gruplar = new Map();
  for (const y of liste) {
    const k = y.kat + '|' + y.ad.toLocaleLowerCase('tr');
    if (!gruplar.has(k)) gruplar.set(k, []);
    gruplar.get(k).push(y);
  }
  const silinen = new Set();
  for (const [k, g] of gruplar) {
    if (g.length < 2 || /^(sokak|otopark|tuvalet|sarj)\|/.test(k)) continue;
    g.sort((a, b) => Object.keys(b).length - Object.keys(a).length);
    for (let i = 0; i < g.length; i++)
      for (let j = i + 1; j < g.length; j++) {
        if (silinen.has(g[i].id)) break;
        const dy = (g[i].lat - g[j].lat) * 111320, dx = (g[i].lon - g[j].lon) * 84000;
        if (dx * dx + dy * dy < 1600) silinen.add(g[j].id);
      }
  }
  return silinen.size ? liste.filter((y) => !silinen.has(y.id)) : liste;
}

/** @param {any[]} liste */
export function isparkCevir(liste) {
  return (Array.isArray(liste) ? liste : [])
    .map((p) => ({
      id: 'i' + p.parkID,
      ad: String(p.parkName || '').trim(),
      lat: Number(p.lat),
      lon: Number(p.lng),
      kapasite: Number(p.capacity) || 0,
      bos: Number.isFinite(Number(p.emptyCapacity)) && p.emptyCapacity !== null ? Number(p.emptyCapacity) : null,
      tur: p.parkType || '',
      saatler: p.workHours || '',
      ilce: p.district || '',
      ucretsizDk: Number(p.freeTime) || 0,
      acik: p.isOpen === undefined ? null : Number(p.isOpen) === 1
    }))
    .filter((p) => p.ad && p.lat > 35 && p.lat < 43 && p.lon > 25 && p.lon < 46);
}

const HEP_ACIK = /^(24\/7|(Mo-Su\s+)?00:00-24:00)$/i;
const GECE_GUNDUZ = new Set(['yakit', 'sarj', 'tuvalet', 'otopark']);
const HIC_24 = new Set(['magaza', 'nalbur', 'kuafor', 'eczane']);

/**
 * Toplu girilmiş, gerçeğe uymayan çalışma saatlerini siler (Sultanbeyli'de 957 farklı dükkanda birebir aynı saat var).
 * Aynı saat metni bir karoda çok sayıda ve birbirinden farklı türde dükkanda geçiyorsa güvenilmez sayılır.
 * @param {any[]} yerler
 */
export function saatTemizle(yerler) {
  const saatli = yerler.filter((p) => p.saat), say = new Map();
  for (const p of saatli) {
    const k = p.saat.trim();
    if (!say.has(k)) say.set(k, { n: 0, kat: new Map() });
    const s = say.get(k);
    s.n++; s.kat.set(p.kat, (s.kat.get(p.kat) || 0) + 1);
  }
  const uydurma = new Set();
  for (const [k, s] of say)
    if (!HEP_ACIK.test(k) && s.n >= 60 && s.n > saatli.length * 0.3 && Math.max(...s.kat.values()) < s.n * 0.8) uydurma.add(k);
  let hep = 0;
  for (const [k, s] of say) if (HEP_ACIK.test(k)) for (const [kat, n] of s.kat) if (!GECE_GUNDUZ.has(kat)) hep += n;
  const cok24 = hep >= 20 && hep > saatli.length * 0.08;
  // Toplu girişin olduğu karoda, o girişin parçalarını taşıyan ya da birçok türe yayılmış saatler de aynı elden çıkmıştır.
  const supheli = (k, kat) => {
    if (HEP_ACIK.test(k)) return !GECE_GUNDUZ.has(kat) && (HIC_24.has(kat) || cok24);
    if (uydurma.has(k)) return true;
    if (!uydurma.size) return false;
    const s = say.get(k);
    return [...uydurma].some((u) => k.includes(u)) || /Su 09:00-02:00/.test(k) || (s.n >= 15 && s.kat.size >= 3);
  };
  return yerler.map((p) => {
    if (!p.saat || !supheli(p.saat.trim(), p.kat)) return p;
    const { saat, ...kalan } = p;
    return { ...kalan, supheli: 1 };
  });
}
