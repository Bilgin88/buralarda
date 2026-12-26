import { duzle } from './ad';
import { ES_ANLAM, KAT, mutfakListe, yerTuru } from './kategoriler';
import type { Yer } from './veri';

/** Sık görülen yazımlar */
const YAZIM: Record<string, string> = {
  wafle: 'waffle', wafel: 'waffle', waffel: 'waffle', vafle: 'waffle', vaffle: 'waffle', vafil: 'waffle', vafel: 'waffle', waffil: 'waffle', wafıl: 'waffle',
  kuafur: 'kuafor', eczahane: 'eczane', eczna: 'eczane', restorant: 'restoran', restaurant: 'restoran', cafe: 'kafe', kafeterya: 'kafe'
};
export const kelimeler = (t: string) => duzle(t).replace(/[^\p{L}\p{N}/]+/gu, ' ').trim().split(/\s+/).filter(Boolean);

interface Metin { ad: string[]; bitisik: string; etiket: string[] }
const metinler = new WeakMap<Yer, Metin>();
const metin = (y: Yer): Metin => {
  let m = metinler.get(y);
  if (!m) {
    const ad = kelimeler(y.ad);
    // "Waffle ve tatlı" menü adıdır; künefeci ya da baklavacı waffle aramasında çıkmasın diye yalnızca "tatlı" kısmı aranır.
    const etiket = kelimeler([y.kat === 'tatli' ? 'Tatlı' : KAT[y.kat].ad, yerTuru(y.kat, y.tur), ES_ANLAM[y.kat] || '', y.nobet ? 'nöbetçi' : '', ...mutfakListe(y.mutfak)].join(' '));
    metinler.set(y, (m = { ad, bitisik: ad.join(''), etiket }));
  }
  return m;
};

/** İki kelime arasında en çok bir harf farkı var mı? (eksik, fazla, yanlış ya da yer değiştirmiş harf) */
export function birHarf(a: string, b: string) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/** 0: adında geçiyor, 1: türü uyuyor, 2: adının ortasında geçiyor, null: uymuyor. Küçük olan daha iyi. */
export function aramaPuani(y: Yer, aranan: string[], esnek = false): number | null {
  const m = metin(y);
  let puan = 0;
  for (const p of aranan) {
    const q = YAZIM[p] || p;
    const bas = (l: string[]) => l.some((k) => k.startsWith(p) || k.startsWith(q));
    if (bas(m.ad) || (p.length >= 4 && m.bitisik.startsWith(p))) continue;
    if (bas(m.etiket)) { puan = Math.max(puan, 1); continue; }
    if (p.length >= 3 && (m.bitisik.includes(p) || m.bitisik.includes(q))) { puan = 2; continue; }
    if (esnek && p.length >= 4 && [...m.ad, ...m.etiket].some((k) => birHarf(p, k) || birHarf(p, k.slice(0, p.length)))) { puan = 2; continue; }
    return null;
  }
  return puan;
}
/** Aynı aramada uygun yerler; tam eşleşen hiç yoksa bir harflik yazım yanlışı hoş görülür. */
export function aramaSuz<T>(liste: T[], yer: (t: T) => Yer, aranan: string[]): T[] {
  if (!aranan.length) return liste;
  // "Köfte" arayan ızgara köfte arıyordur; çiğ köfteciler ayrı aranır.
  if (aranan.some((k) => k.startsWith('kofte')) && !aranan.some((k) => k.startsWith('cig'))) liste = liste.filter((t) => yer(t).tur !== 'cigkofte');
  const tam = liste.filter((t) => aramaPuani(yer(t), aranan) !== null);
  return tam.length ? tam : liste.filter((t) => aramaPuani(yer(t), aranan, true) !== null);
}
