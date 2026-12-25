import { KARO, OVERPASS, cevir, isparkCevir, saatTemizle, sorgu } from './osm.js';
import { kacAy } from './overture.js';
import { adOzu } from './ad';
import { ilkYanit, sureli } from './yedek';
import type { Kat } from './kategoriler';

export interface Yer {
  id: string; ad: string; kat: Kat; lat: number; lon: number;
  saat?: string; tel?: string; web?: string; adres?: string; mutfak?: string; tur?: string; beri?: string;
  disari?: string; iceri?: string; wc?: string; engelli?: string; kontrol?: string; ucret?: string; kapasite?: string; musteri?: number; supheli?: number;
  /** Overture güven puanı (0-100); yalnızca Overture kayıtlarında bulunur. 60'ın altı doğrulanmamıştır. */
  g?: number;
  /** Zincirin kendi şube listesinde bulunmayan OpenStreetMap kaydı */
  listedeYok?: number;
  /** Kaynaktaki son güncelleme, "2026-12" */
  z?: string;
  /** Nöbetçi eczanenin nöbet başlangıcı ve bitişi (ms) */
  nobet?: [number, number];
}
export interface IsparkYer {
  id: string; ad: string; lat: number; lon: number; kapasite: number; bos: number | null;
  tur: string; saatler: string; ilce: string; ucretsizDk: number; acik: boolean | null;
}
export interface Nokta { lat: number; lon: number }
export type Kutu = [number, number, number, number];

const HUCRE = 0.02;
const yuklenen = new Set<string>();

function hucreler([g, b, k, d]: Kutu) {
  const liste: [number, number][] = [];
  for (let y = Math.floor(g / HUCRE); y <= Math.floor(k / HUCRE); y++)
    for (let x = Math.floor(b / HUCRE); x <= Math.floor(d / HUCRE); x++) liste.push([y, x]);
  return liste;
}
const eksikler = (kutu: Kutu) => hucreler(kutu).filter(([y, x]) => !yuklenen.has(y + ',' + x));
/** Kutunun tümüyle kapsadığı hücreler yeniden indirilmez. */
function hazirIsaretle([g, b, k, d]: Kutu) {
  const pay = 1e-9;
  for (const [y, x] of hucreler([g, b, k, d]))
    if (y * HUCRE >= g - pay && (y + 1) * HUCRE <= k + pay && x * HUCRE >= b - pay && (x + 1) * HUCRE <= d + pay)
      yuklenen.add(y + ',' + x);
}
/** Eğik haritada ufka doğru görünen uzak alanı atar, ortadaki yaklaşık 1 km'lik bölgeyi bırakır. */
export const ortaKutu = ([g, b, k, d]: Kutu, m: Nokta): Kutu =>
  [Math.max(g, m.lat - 0.005), Math.max(b, m.lon - 0.0065), Math.min(k, m.lat + 0.005), Math.min(d, m.lon + 0.0065)];

interface Dizin { karolar: Record<string, number>; tum?: boolean; zaman?: string; bloklar?: Record<string, string> }
let dizin: Dizin | null = null, dizinZamani = 0, dizinIstek: Promise<void> | null = null;
async function dizinOku(adres: string) {
  try {
    const y = await fetch(adres, { cache: 'no-cache' }), j = y.ok ? await y.json() : null;
    return j?.karolar ? j : null;
  } catch { return null; }
}
const HUCRE_KARO = Math.round(KARO / HUCRE);
const karoAdi = ([y, x]: [number, number]) => `${Math.floor(y / HUCRE_KARO)}_${Math.floor(x / HUCRE_KARO)}`;

export const yuklendi = (kutu: Kutu) => !eksikler(kutu).length;
/** Karodaki yer sayısı. Türkiye dosyası varsa listede olmayan karo boş demektir; yoksa bilinmiyordur. */
const karoSayi = (a: string) => dizin?.karolar[a] ?? (dizin?.tum && !bozuk.has(a) ? 0 : undefined);
const bozuk = new Set<string>();
export const veriTarihi = () => dizin?.zaman || Object.values(dizin?.bloklar || {}).sort()[0] || '';
/** Hazır dosyası olmayan ve henüz indirilmemiş bölge var mı? Varsa canlı sunucuya sormak gerekir. */
export const canliGerek = (kutu: Kutu) => eksikler(kutu).some((h) => karoSayi(karoAdi(h)) === undefined);

interface DizinO { zayif?: Record<string, number>; klasor: string; tum: boolean; zaman: string; kutu: Kutu; karolar: Record<string, number | number[]> }
let dizinO: DizinO | null = null, dizinOZamani = 0, dizinOIstek: Promise<void> | null = null;
const yuklenenO = new Set<string>();
/** Overture işletme dosyaları bu noktayı kapsıyor mu? */
export const isletmeVar = (n: Nokta) => !!dizinO && n.lon >= dizinO.kutu[0] && n.lat >= dizinO.kutu[1] && n.lon <= dizinO.kutu[2] && n.lat <= dizinO.kutu[3];

async function dizinOHazir() {
  if (!dizinO?.tum && Date.now() - dizinOZamani > 20_000) {
    dizinOZamani = Date.now();
    dizinOIstek = dizinOku('data-o/dizin.json').then((j) => { if (j?.klasor) dizinO = j; });
  }
  await dizinOIstek; // aynı anda gelen ikinci istek de dizini bekler, yoksa "veri yok" sanıp dış sunucuya gider
  return dizinO;
}
async function isletmeVerisi(kutu: Kutu): Promise<Yer[]> {
  if (!(await dizinOHazir()) || !dizinO) return [];
  const { klasor, karolar } = dizinO, dosyalar = new Map<string, string[]>();
  for (const h of hucreler(kutu)) {
    const a = karoAdi(h), n = karolar[a], [ky, kx] = a.split('_').map(Number);
    // Yoğun karolar dört hücreye bölünmüştür; yalnızca görünen dörtte bir indirilir.
    const parca = Array.isArray(n) ? (h[0] - ky * HUCRE_KARO) * 2 + (h[1] - kx * HUCRE_KARO) : -1;
    if (!n || (Array.isArray(n) && !n[parca])) continue;
    const ad = parca < 0 ? a : `${a}_${parca}`;
    if (!yuklenenO.has(ad)) dosyalar.set(ad, []);
  }
  const sonuc = await Promise.all([...dosyalar.keys()].map(async (ad) => {
    yuklenenO.add(ad);
    try {
      const y = await fetch(`data-o/${klasor}/${ad}.json`);
      if (!y.ok) throw new Error();
      return (await y.json()) as Yer[];
    } catch { yuklenenO.delete(ad); return []; }
  }));
  return sonuc.flat();
}

/** Siteyle birlikte gelen hazır dosyalardan (OpenStreetMap ve Overture) kutuya düşenleri yükler. Dış sunucuya gitmez, hata vermez. */
export async function hazirVeri(kutu: Kutu): Promise<Yer[]> {
  return (await Promise.all([osmVerisi(kutu), isletmeVerisi(kutu)])).flat().map(turDuzelt);
}

/** Adında waffle geçen yer kaynakta kafe ya da restoran yazsa da "Waffle ve tatlı" altında bulunsun. */
const turDuzelt = (y: Yer): Yer =>
  (y.kat === 'kafe' || y.kat === 'restoran') && /waff?le/i.test(y.ad) && !/pizza|pilav|burger|kebap|döner|köfte|sushi|restoran|restaurant/i.test(y.ad) ? { ...y, kat: 'tatli' } : y;
/** Kaynağın gerçekten var olduğundan emin olmadığı yer: haritada durmaz, yalnızca aranınca çıkar. */
export const dogrulanmadi = (y: Yer) => y.id[0] === 'u' || !!y.listedeYok || (y.g !== undefined ? y.g < 60 || kacAy(y.z) > 18 : ESKIR.includes(y.kat) && kacAy(y.z) > 72);
/** Kaynağında çok uzun süredir dokunulmamış OpenStreetMap dükkanı kapanmış olabilir. */
const ESKIR: Kat[] = ['restoran', 'tatli', 'kafe', 'firin', 'kuafor', 'nalbur', 'magaza', 'market'];
/** Haritada durmayacak kadar zayıf; yalnızca aranınca çıkar. */
export const yalnizArama = (y: Yer) => !!y.listedeYok || y.g !== undefined && (y.g < 50 || kacAy(y.z) > 18);
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const ayYaz = (z: string) => `${AYLAR[+z.slice(5, 7) - 1]} ${z.slice(0, 4)}`;
export { kacAy };
/** İSPARK ücret tarifesi (İBB'nin canlı servisi). Alınamazsa null. */
const tarifeler = new Map<string, Promise<{ dilim: [string, string][]; zaman: string } | null>>();
export function isparkTarife(id: string) {
  let t = tarifeler.get(id);
  if (!t) {
    t = fetch('https://api.ibb.gov.tr/ispark/ParkDetay?id=' + id.slice(1), { signal: AbortSignal.timeout(8000) }).then((y) => (y.ok ? y.json() : null)).then((j) => {
      const d = Array.isArray(j) ? j[0] : null, dilim = tarifeAyir(d?.tariff);
      return dilim.length ? { dilim, zaman: String(d.updateDate || '').slice(0, 10) } : null;
    }).catch(() => null);
    tarifeler.set(id, t);
    void t.then((s) => { if (!s) tarifeler.delete(id); });
  }
  return t;
}
/** "0-1 Saat : 110,00;Tam Gün : 370,00" */
export const tarifeAyir = (t: unknown): [string, string][] => String(t || '').split(';').map((x) => x.split(' : ').map((s) => s.trim())).filter((x) => x.length === 2 && /^\d+([.,]\d+)?$/.test(x[1])).map(([a, b]) => [a, b.replace(/[.,]00$/, '') + ' TL']);

const aramaDosyalari = new Map<string, Promise<Yer[]>>();
function aramaDosyasi(adres: string, osm: boolean) {
  let d = aramaDosyalari.get(adres);
  if (!d) {
    d = fetch(adres).then(async (y) => { if (!y.ok) throw new Error(); const l = await y.json() as Yer[]; return (osm ? saatTemizle(l) as Yer[] : l).map(turDuzelt); });
    d.catch(() => aramaDosyalari.delete(adres));
    aramaDosyalari.set(adres, d);
    // Bellek şişmesin: en eski okunan dosyalar bırakılır.
    if (aramaDosyalari.size > 90) aramaDosyalari.delete(aramaDosyalari.keys().next().value!);
  }
  return d;
}
/**
 * Arama: çevredeki dosyaları yakından uzağa, halka halka tarar (yaklaşık 14 km'ye kadar) ve yalnızca uyanları döndürür.
 * Yeterince sonuç bulununca durur. Doğrulanmamış kayıtlar da buradan gelir.
 */
export async function aramaVerisi(n: Nokta, suz: (l: Yer[]) => Yer[], geldi: (l: Yer[]) => void, iptal: AbortSignal): Promise<boolean> {
  await Promise.all([dizinOHazir(), osmVerisi([n.lat, n.lon, n.lat, n.lon])]);
  const cy = Math.floor(n.lat / KARO), cx = Math.floor(n.lon / KARO), bulunan = new Set<string>();
  let hata = false;
  for (const [ic, dis] of [[0, 1], [2, 2], [3, 3]]) {
    const isler: Promise<Yer[]>[] = [];
    for (let y = cy - dis; y <= cy + dis; y++) for (let x = cx - dis; x <= cx + dis; x++) {
      if (Math.max(Math.abs(y - cy), Math.abs(x - cx)) < ic) continue;
      const a = `${y}_${x}`, k = dizinO?.karolar[a];
      if (dizinO && k) for (const ad of Array.isArray(k) ? k.map((s, i) => (s ? `${a}_${i}` : '')).filter(Boolean) : [a]) isler.push(aramaDosyasi(`data-o/${dizinO.klasor}/${ad}.json`, false));
      if (dizinO?.zayif?.[a]) isler.push(aramaDosyasi(`data-o/${dizinO.klasor}/z_${a}.json`, false));
      if (dizin?.karolar[a]) isler.push(aramaDosyasi(`data/k/${a}.json`, true));
    }
    const parca = await Promise.allSettled(isler);
    if (iptal.aborted) return true;
    if (parca.some((p) => p.status === 'rejected')) hata = true;
    const uygun = suz(parca.flatMap((p) => (p.status === 'fulfilled' ? p.value : [])));
    for (const y of uygun) bulunan.add(y.id);
    if (uygun.length) geldi(uygun);
    if (bulunan.size >= 12) break;
  }
  return !hata;
}

async function osmVerisi(kutu: Kutu): Promise<Yer[]> {
  let eksik = eksikler(kutu);
  if (!eksik.length) return [];
  // İlk indirme arka planda sürerken dizin büyür; eksik kalan bölge için ara sıra yeniden bakılır.
  if (Date.now() - dizinZamani > 20_000 && canliGerek(kutu)) {
    dizinZamani = Date.now();
    dizinIstek = dizinOku('data/dizin.json').then((j) => { if (j) dizin = j; });
  }
  if (dizinIstek) {
    await dizinIstek;
    eksik = eksikler(kutu);
  }
  const adlar = [...new Set(eksik.map(karoAdi))].filter((a) => karoSayi(a) !== undefined);
  const parca = await Promise.all(adlar.map(async (a) => {
    try {
      const l: Yer[] = [];
      if (karoSayi(a)) {
        const y = await fetch(`data/k/${a}.json`, { cache: 'no-cache' });
        if (!y.ok) throw new Error();
        l.push(...(saatTemizle(await y.json()) as Yer[]));
      }
      const [ky, kx] = a.split('_').map(Number);
      for (let i = 0; i < HUCRE_KARO; i++) for (let k = 0; k < HUCRE_KARO; k++) yuklenen.add(`${ky * HUCRE_KARO + i},${kx * HUCRE_KARO + k}`);
      return l;
    } catch {
      delete dizin?.karolar[a]; bozuk.add(a); // bozuk ya da eksik dosya: bu bölge canlı istenir
      return [];
    }
  }));
  return parca.flat();
}

/** Görünen bölgeyi OpenStreetMap'ten canlı indirir. */
export async function canliVeri(kutu: Kutu): Promise<Yer[]> {
  const eksik = eksikler(kutu);
  if (!eksik.length) return [];
  if (eksik.length > 12) throw new Error('Bölge çok geniş. Haritayı biraz yaklaştır.');
  const ys = eksik.map((h) => h[0]), xs = eksik.map((h) => h[1]);
  const alan = [Math.min(...ys), Math.min(...xs), Math.max(...ys) + 1, Math.max(...xs) + 1].map((n) => n * HUCRE);
  const sor = (adres: string) => async (iptal: AbortSignal) => {
    const y = await fetch(adres, { method: 'POST', body: new URLSearchParams({ data: sorgu(alan) }), signal: sureli(iptal, 30_000) });
    if (!y.ok) throw new Error();
    const j = await y.json();
    // Yarıda kalan ya da haftalarca eski yanıt kabul edilmez, sıradaki sunucuya geçilir.
    if (j.remark || Date.now() - Date.parse(j.osm3s?.timestamp_osm_base) > 14 * 864e5) throw new Error();
    return j.elements;
  };
  try {
    const { deger } = await ilkYanit([...OVERPASS, OVERPASS[0]].map(sor), 5000);
    hazirIsaretle(alan as Kutu);
    return saatTemizle(cevir(deger)) as Yer[];
  } catch { /* hiçbiri yanıt vermedi */ }
  throw new Error('Dükkan verisi şu an alınamadı. Biraz sonra yeniden dene.');
}

let canliKapali = 0;
/** İSPARK: önce canlı servis, tarayıcı izin vermezse günlük dosya. */
export async function isparkVeri(): Promise<{ parklar: IsparkYer[]; zaman: Date; canli: boolean } | null> {
  if (Date.now() > canliKapali) {
    try {
      const y = await fetch('https://api.ibb.gov.tr/ispark/Park', { signal: AbortSignal.timeout(8000) });
      const parklar = y.ok ? isparkCevir(await y.json()) : [];
      if (parklar.length) return { parklar, zaman: new Date(), canli: true };
    } catch { /* aşağıda dosyaya geçilir */ }
    canliKapali = Date.now() + 3 * 60_000; // üç dakika sonra canlı servis yeniden denenir
  }
  try {
    const y = await fetch('data/ispark.json', { cache: 'no-cache' });
    if (!y.ok) return null;
    const j = await y.json();
    return j.parklar?.length ? { parklar: j.parklar, zaman: new Date(j.zaman), canli: false } : null;
  } catch {
    return null;
  }
}

export function mesafe(a: Nokta, b: Nokta) {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
}
/** Kuş uçuşu mesafeden yaklaşık yürüyüş süresi (sokaklar için %30 pay, dakikada 80 m). */
export const yuru = (m: number) => {
  const dk = Math.max(1, Math.round((m * 1.3) / 80));
  return dk <= 45 ? `yaklaşık ${dk} dk yürüyüş` : `${(m / 1000).toFixed(1).replace('.', ',')} km uzakta`;
};
export const yuruKisa = (m: number) => yuru(m).replace('yaklaşık ', '');
export const yolTarifi = (n: Nokta, yuruyerek = true) =>
  `https://www.google.com/maps/dir/?api=1&destination=${n.lat},${n.lon}&travelmode=${yuruyerek ? 'walking' : 'driving'}`;
/** Ad aranır, konum yalnızca haritanın ortasıdır. Adla koordinat aynı metinde yazılırsa iPhone'daki uygulama "sonuç yok" der. */
export const googleAra = (metin: string, n: Nokta, zoom: number) =>
  `https://www.google.com/maps?q=${encodeURIComponent(metin)}&ll=${n.lat.toFixed(5)},${n.lon.toFixed(5)}&z=${zoom}`;
export const googleYorum = (y: Yer) => googleAra(y.ad, y, 17);
export const osmAdres = (id: string) =>
  `https://www.openstreetmap.org/${{ n: 'node', w: 'way', r: 'relation' }[id[0]]}/${id.slice(1)}`;

/** Tarayıcı depolaması kapalıysa uygulama yine çalışır, yalnızca hatırlamaz. */
export const konumMu = (n: any): n is Nokta => !!n && Number.isFinite(n.lat) && Number.isFinite(n.lon) && Math.abs(n.lat) <= 85 && Math.abs(n.lon) <= 180;
export const depo = {
  oku<T>(k: string, yok: T): T {
    try {
      const v = JSON.parse(localStorage.getItem('buralarda.' + k) ?? 'null');
      // Bozulmuş ya da eski biçimdeki kayıt uygulamayı durdurmasın.
      if (v === null || (yok !== null && (typeof v !== typeof yok || Array.isArray(v) !== Array.isArray(yok)))) return yok;
      return v as T;
    } catch { return yok; }
  },
  yaz(k: string, v: unknown) {
    try { localStorage.setItem('buralarda.' + k, JSON.stringify(v)); } catch { /* yoksay */ }
  }
};

const YEME: Kat[] = ['restoran', 'kafe', 'tatli', 'firin'];
/**
 * Aynı yer iki kaynakta ya da iki kez kayıtlıysa bire indirir. OpenStreetMap kaydı öne geçer (konumu elle işaretlenmiştir),
 * eksik telefon, site ve adres öteki kayıttan tamamlanır.
 */
export function tekrarsiz(l: Yer[]): Yer[] {
  const ada = new Map<string, Yer[]>(), at = new Set<string>(), ek = new Map<string, Yer>();
  const puan = (y: Yer) => (y.nobet ? 500 : 0) + (y.id[0] === 'z' ? 300 : y.id[0] === 'u' ? 10 : 0) + (y.id[0] === 'u' ? 0 : y.g === undefined ? 200 : y.g) + (y.saat ? 50 : 0);
  for (const y of [...l].sort((a, b) => puan(b) - puan(a))) {
    if (y.kat === 'sokak' || y.kat === 'otopark' || y.kat === 'tuvalet' || y.kat === 'sarj') continue;
    const k = (YEME.includes(y.kat) ? 'yeme' : y.kat) + adOzu(y.ad), ayni = ada.get(k);
    if (!ayni) { ada.set(k, [y]); continue; }
    const es = ayni.find((x) => mesafe(x, y) < (x.nobet || y.nobet ? 500 : x.g === undefined && y.g === undefined ? 40 : 150));
    if (!es) { ayni.push(y); continue; }
    at.add(y.id);
    const e = ek.get(es.id) || es;
    // Eski OpenStreetMap kaydını güncel ikinci kaynak da doğruluyorsa eski sayılmaz.
    if (e.g === undefined && y.z && !dogrulanmadi(y) && (e.z || '') < y.z) ek.set(es.id, { ...e, z: y.z, tel: e.tel || y.tel, web: e.web || y.web, adres: e.adres || y.adres });
    else if ((!e.tel && y.tel) || (!e.web && y.web) || (!e.adres && y.adres)) ek.set(es.id, { ...e, tel: e.tel || y.tel, web: e.web || y.web, adres: e.adres || y.adres });
  }
  return at.size ? l.filter((y) => !at.has(y.id)).map((y) => ek.get(y.id) || y) : l;
}

/** Çok gezildiğinde bellek şişmesin: merkezden uzak hücreler unutulur, dönülürse dosyadan yeniden okunur. */
export function uzaklariUnut(n: Nokta, derece = 0.2) {
  const uzak = (lat: number, lon: number) => Math.abs(lat - n.lat) > derece || Math.abs(lon - n.lon) > derece * 1.3;
  for (const a of yuklenen) { const [y, x] = a.split(',').map(Number); if (uzak(y * HUCRE, x * HUCRE)) yuklenen.delete(a); }
  for (const a of yuklenenO) { const [y, x] = a.split('_').map(Number); if (uzak(y * KARO, x * KARO)) yuklenenO.delete(a); }
  // Silinen yerler hücreden biraz daha uzakta başlar ki yüklü sayılan hücrede eksik kalmasın.
  return (y: Yer) => Math.abs(y.lat - n.lat) <= derece + KARO && Math.abs(y.lon - n.lon) <= derece * 1.3 + KARO;
}
