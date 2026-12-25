import OpeningHours from 'opening_hours';

import { adOzu } from './ad';
import type { Kat } from './kategoriler';
import { zincirBul, type Zincir } from './zincir';

/** muhtemel: saati kayıtlı değil, türünün alışılmış saatine göre büyük olasılıkla açık. */
export type Durum = 'acik' | 'kapaniyor' | 'kapali' | 'bilinmiyor' | 'muhtemel';
export interface SaatBilgisi {
  durum: Durum;
  /** Baloncukta görünen kısa metin */
  kisa: string;
  /** Yer kartında görünen uzun metin */
  uzun: string;
  /** Bugünün açık aralıkları, günün yüzdesi olarak */
  aralik: { sol: number; en: number }[];
  /** Saat bu şubeye değil zincirin geneline aitse */
  zincir?: Zincir;
}

const BIRLER = ['sıfır', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const ONLAR = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli'];
const E_EKI: Record<string, string> = {
  sıfır: 'a', bir: 'e', iki: 'ye', üç: 'e', dört: 'e', beş: 'e', altı: 'ya', yedi: 'ye', sekiz: 'e', dokuz: 'a',
  on: 'a', yirmi: 'ye', otuz: 'a', kırk: 'a', elli: 'ye'
};
const DEN_EKI: Record<string, string> = {
  sıfır: 'dan', bir: 'den', iki: 'den', üç: 'ten', dört: 'ten', beş: 'ten', altı: 'dan', yedi: 'den', sekiz: 'den', dokuz: 'dan',
  on: 'dan', yirmi: 'den', otuz: 'dan', kırk: 'tan', elli: 'den'
};

export const saatYaz = (d: Date) =>
  String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0');

function sonKelime(d: Date) {
  const n = d.getMinutes() || d.getHours();
  return n % 10 || n === 0 ? BIRLER[n % 10] : ONLAR[n / 10];
}
/** 23.00 → 23.00’e */
export const saatE = (d: Date) => `${saatYaz(d)}’${E_EKI[sonKelime(d)]}`;
/** 09.00 → 09.00’dan */
export const saatDen = (d: Date) => `${saatYaz(d)}’${DEN_EKI[sonKelime(d)]}`;

const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const gunBasi = (d: Date, ek = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + ek);

function neZaman(d: Date, simdi: Date) {
  const fark = Math.round((gunBasi(d).getTime() - gunBasi(simdi).getTime()) / 864e5);
  if (fark === 0) return saatYaz(d);
  if (fark === 1) return 'yarın ' + saatYaz(d);
  return GUNLER[d.getDay()] + ' ' + saatYaz(d);
}

const BILINMIYOR: SaatBilgisi = {
  durum: 'bilinmiyor', kisa: 'Saati bilinmiyor', uzun: 'Çalışma saati bilinmiyor', aralik: []
};
// Kütüphanede Türkiye tatilleri yok; "PH" yazan kural tümüyle hata verir. Sabit tarihli tatilleri
// kendimiz yazarız. Dinî bayramlar her yıl değiştiği için kapsanmaz.
const TATIL = 'Jan 01,Apr 23,May 01,May 19,Jul 15,Aug 30,Oct 29';
export const tatilleriYaz = (metin: string) =>
  metin.split(';').map((k) => {
    const kural = k.trim();
    if (/^PH\b(?!\s*,)/.test(kural)) return kural.replace(/^PH\b/, TATIL);
    // "Mo-Su,PH 09:00-18:00" gibi kurallarda gün listesi zaten yeterlidir.
    return kural.replace(/,\s*(PH|SH)\b/g, '').replace(/\b(PH|SH)\s*,\s*/g, '');
  }).filter((k) => !/^SH\b/.test(k)).join('; ');

const SABIT_TATIL = new Set(['1-1', '4-23', '5-1', '5-19', '7-15', '8-30', '10-29']);
/** Dinî bayramların ilk günü ve süresi. 2027 Diyanet takvimindendir; sonraki yıllar hicrî takvimden hesaplanır (Diyanet'ten bir gün sapabilir). */
const BILINEN: Record<number, [string, number][]> = { 2027: [['2027-03-09', 3], ['2027-05-16', 4]] };
const bayramlar = new Map<number, [string, number][]>();
function bayramBul(yil: number): [string, number][] {
  if (BILINEN[yil]) return BILINEN[yil];
  let l = bayramlar.get(yil);
  if (!l) {
    l = [];
    try {
      const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
      for (let t = Date.UTC(yil, 0, 1); t < Date.UTC(yil + 1, 0, 1); t += 864e5) {
        const p = f.formatToParts(t), ay = p.find((x) => x.type === 'month')?.value, gun = p.find((x) => x.type === 'day')?.value;
        if (ay === '10' && gun === '1') l.push([new Date(t).toISOString().slice(0, 10), 3]);
        if (ay === '12' && gun === '10') l.push([new Date(t).toISOString().slice(0, 10), 4]);
      }
    } catch { /* takvim desteklenmiyorsa bayram bilinmez */ }
    bayramlar.set(yil, l);
  }
  return l;
}
/** 'bayram1': dinî bayramın ilk günü (zincir marketler de çoğunlukla kapalı); 'tatil': öteki resmî tatiller ve arife öğleden sonrası. */
export function resmiTatil(d: Date): 'bayram1' | 'tatil' | null {
  for (const [ilk, gun] of bayramBul(d.getFullYear())) {
    const [y, a, g] = ilk.split('-').map(Number), n = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(y, a - 1, g).getTime()) / 864e5);
    if (n === 0) return 'bayram1';
    if ((n > 0 && n < gun) || (n === -1 && d.getHours() >= 13)) return 'tatil';
  }
  return SABIT_TATIL.has(`${d.getMonth() + 1}-${d.getDate()}`) ? 'tatil' : null;
}
const BAYRAMDA: SaatBilgisi = { durum: 'bilinmiyor', kisa: 'Bayramda kapalı olabilir', uzun: 'Bayramın ilk günü, kapalı olabilir', aralik: [] };

const onbellek = new Map<string, OpeningHours | null>();

function cozumle(metin: string) {
  let oh = onbellek.get(metin);
  if (oh === undefined) {
    try {
      oh = new OpeningHours(geceyiKoru(tatilleriYaz(metin)), { lat: 40.99, lon: 29.03, address: { country_code: 'tr', state: 'İstanbul' } } as never);
    } catch {
      oh = null;
    }
    onbellek.set(metin, oh);
  }
  return oh;
}

/** Aynı saat metni birçok yerde geçer; sonuç dakika boyunca saklanır. */
let dakika = 0;
const sonuclar = new Map<string, SaatBilgisi>();

export function saatBilgisi(metin: string | undefined, simdi: Date): SaatBilgisi {
  if (!metin) return BILINMIYOR;
  const d = Math.floor(simdi.getTime() / 6e4);
  if (d !== dakika) { dakika = d; sonuclar.clear(); }
  let s = sonuclar.get(metin);
  if (!s) sonuclar.set(metin, (s = hesapla(metin, simdi)));
  return s;
}

/**
 * Türkiye'de o tür yerlerin çoğunun açık olduğu dar saat aralığı: [açılış, kapanış, pazar günü de geçerli mi].
 * Bunlar bizim tahminimizdir ve ekranda hep "muhtemelen" diye yazılır. Eczane ve tuvalet için tahmin yapılmaz.
 */
const ALISILMIS: Partial<Record<Kat, [number, number, boolean]>> = {
  restoran: [11, 23, true], kafe: [9.5, 24, true], tatli: [10, 23.5, true], firin: [6, 20, true],
  market: [9, 21, true], magaza: [10, 19, false], kuafor: [10, 19.5, false], nalbur: [9, 18, false],
  yakit: [0, 24, true], sarj: [0, 24, true]
};
const BAKKAL: [number, number, boolean] = [8, 23, true];
const MUHTEMEL: SaatBilgisi = {
  durum: 'muhtemel', kisa: 'Muhtemelen açık', uzun: 'Muhtemelen açık, saati doğrulanmadı', aralik: []
};

const GENELDE_KAPALI: SaatBilgisi = {
  durum: 'bilinmiyor', kisa: 'Genelde kapalı', uzun: 'Bu saatte genelde kapalı, saati doğrulanmadı', aralik: []
};
// İstanbul'daki eczane kayıtlarının büyük çoğunluğu bu saatte; dışında yalnızca nöbetçiler açıktır.
const ECZANE = 'Mo-Sa 09:00-19:00';
const NOBET: SaatBilgisi = { durum: 'bilinmiyor', kisa: 'Nöbetçi değilse kapalı', uzun: 'Nöbetçi değilse şu an kapalı', aralik: [] };

const zincirler = new WeakMap<object, Zincir | null>();
/** Yerin çalışma saati. Kayıtlı değilse önce zincirinin ortak saati, o da yoksa türüne göre tahmin. */
export function yerSaati(y: { kat: Kat; ad?: string; saat?: string; tur?: string; nobet?: [number, number] }, simdi: Date): SaatBilgisi {
  if (y.nobet && simdi.getTime() >= y.nobet[0] && simdi.getTime() < y.nobet[1]) {
    const b = new Date(y.nobet[1]);
    return { durum: 'acik', kisa: `Nöbetçi, ${saatE(b)} kadar`, uzun: `Nöbetçi, ${neZaman(b, simdi)} saatine kadar açık`, aralik: [] };
  }
  const s = saatBilgisi(y.saat, simdi), tatil = resmiTatil(simdi);
  // Eczaneler resmî tatilde kapalıdır, yalnızca nöbetçiler açıktır; kayıtlı hafta içi saati o gün geçmez.
  if (y.kat === 'eczane' && tatil && !/24\/7/.test(y.saat || '')) return NOBET;
  if (s.durum !== 'bilinmiyor') return s;
  let z = zincirler.get(y);
  if (z === undefined) zincirler.set(y, (z = (y.ad && zincirBul(y.kat, adOzu(y.ad))) || null));
  if (z && tatil === 'bayram1' && y.kat === 'market') return BAYRAMDA;
  if (z) return { ...saatBilgisi(z.saat, simdi), zincir: z };
  if (y.kat === 'eczane') return saatBilgisi(ECZANE, simdi).durum === 'kapali' ? NOBET : MUHTEMEL;
  const a = y.tur === 'convenience' ? BAKKAL : ALISILMIS[y.kat], h = simdi.getHours() + simdi.getMinutes() / 60;
  if (!a) return s;
  return h >= a[0] && h < a[1] && (a[2] || (simdi.getDay() !== 0 && !tatil)) ? MUHTEMEL : GENELDE_KAPALI;
}

const GUN = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
function gunler(m: string): number[] | null {
  const l: number[] = [];
  for (const p of m.split(',')) {
    const [a, b] = p.trim().split('-').map((g) => GUN.indexOf(g));
    if (a < 0 || (b !== undefined && b < 0)) return null;
    if (b === undefined) l.push(a); else for (let i = a; ; i = (i + 1) % 7) { l.push(i); if (i === b) break; }
  }
  return l;
}
/**
 * "Mo-Th 07:00-01:00; Fr-Sa 07:00-02:00": noktalı virgül ertesi günün kuralını öne geçirir ve geceyi 00.00'da keser.
 * Günler çakışmıyorsa kurallar birbirine eklenir, gece yarısından sonrası korunur.
 */
export function geceyiKoru(metin: string): string {
  const k = metin.split(';').map((x) => x.trim()).filter(Boolean);
  if (k.length < 2) return metin;
  const gorulen = new Set<number>();
  let gece = false;
  for (const x of k) {
    const e = /^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*[-,]\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))*)\s+(\d\d:\d\d\s*-\s*\d\d:\d\d)$/.exec(x), g = e && gunler(e[1].replace(/\s/g, ''));
    if (!e || !g || g.some((n) => gorulen.has(n))) return metin;
    g.forEach((n) => gorulen.add(n));
    const [a, b] = e[2].replace(/\s/g, '').split('-');
    if (b < a) gece = true;
  }
  return gece ? k.join(', ') : metin;
}

function hesapla(metin: string, simdi: Date): SaatBilgisi {
  const oh = cozumle(metin);
  if (!oh) return BILINMIYOR;
  try {
    if (oh.getUnknown(simdi)) return BILINMIYOR;
    const bas = gunBasi(simdi), son = gunBasi(simdi, 1), uzunluk = son.getTime() - bas.getTime();
    const aralik = oh.getOpenIntervals(bas, son).filter((a) => !a[2]).map(([a, b]) => ({
      sol: ((a.getTime() - bas.getTime()) / uzunluk) * 100,
      en: ((b.getTime() - a.getTime()) / uzunluk) * 100
    }));
    const degisim = oh.getNextChange(simdi);
    if (oh.getState(simdi)) {
      if (!degisim || degisim.getTime() - simdi.getTime() > 7 * 864e5)
        return { durum: 'acik', kisa: '24 saat açık', uzun: '24 saat açık', aralik };
      const dk = Math.ceil((degisim.getTime() - simdi.getTime()) / 6e4);
      if (dk <= 60)
        return { durum: 'kapaniyor', kisa: `${dk} dk sonra kapanır`, uzun: `${dk} dakika sonra kapanır`, aralik };
      const onceki = oh.getOpenIntervals(new Date(simdi.getTime() - 2 * 864e5), new Date(simdi.getTime() + 1000));
      const basladi = onceki.at(-1)?.[0];
      const beri = basladi && simdi.getTime() - basladi.getTime() < 864e5 ? `${saatDen(basladi)} beri açık` : 'Şu an açık';
      const kadar = dk < 24 * 60 ? `${saatE(degisim)} kadar açık` : 'Şu an açık';
      return { durum: 'acik', kisa: kadar, uzun: dk < 24 * 60 ? `${beri}, ${saatYaz(degisim)} kapanış` : beri, aralik };
    }
    if (!degisim) return { durum: 'kapali', kisa: 'Kapalı', uzun: 'Kapalı', aralik };
    const a = neZaman(degisim, simdi);
    return { durum: 'kapali', kisa: `Kapalı, ${a}`, uzun: `Kapalı, açılış ${a}`, aralik };
  } catch {
    return BILINMIYOR;
  }
}
