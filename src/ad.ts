const HARF: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u', é: 'e' };
/** Küçük harfe çevirir ve Türkçe harfleri sadeleştirir: "Künefe" ile "kunefe" aynı bulunur. */
export const duzle = (t: string) => t.toLocaleLowerCase('tr').replace(/[^\x00-\x7f]/g, (h) => HARF[h] ?? h);

const GENEL = /\b(cafe|kafe|coffee|restaurant|restoran|lokantasi|market|marketi|supermarket|eczane|eczanesi|kuafor|kuaforu|magazasi|subesi|ltd|sti|the|ve)\b/g;
const ozler = new Map<string, string>();
/** "ŞOK Market" ile "Şok", "Eczane Şifa" ile "Şifa Eczanesi" aynı sayılsın diye adın özü. */
export const adOzu = (ad: string) => {
  let s = ozler.get(ad);
  if (s === undefined) {
    // "MM Migros", "MMM Migros" ve "5M Migros" aynı şubenin farklı yazımlarıdır.
    const t = duzle(ad).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(m{1,3}|[1-5]m) (?=migros)/, '');
    const oz = t.replace(GENEL, '').replace(/\s+/g, '');
    if (ozler.size > 60_000) ozler.clear();
    ozler.set(ad, (s = oz.length >= 2 ? oz : t.replace(/\s+/g, '')));
  }
  return s;
};
