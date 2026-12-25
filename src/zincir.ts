import type { Kat } from './kategoriler';

/**
 * Zincirlerin şubelerinde ortak olan çalışma saatleri. Tahmin değil sayımdır: 24 Aralık 2026'da İstanbul'daki
 * OpenStreetMap kayıtlarında o zincirin saati yazılmış şubelerinden çoğunun birebir aynı olduğu saatler (şube sayısı, yüzde).
 * Şubeleri birbirinden farklı çalışanlar (Migros, Starbucks, Mado, Burger King…) bilerek alınmadı.
 */
export interface Zincir { saat: string; sube: number; oran: number }
const Z: Partial<Record<Kat, Record<string, Zincir>>> = {
  market: {
    bim: { saat: 'Mo-Su 09:00-21:00', sube: 466, oran: 96 },
    a101: { saat: 'Mo-Su 09:00-21:30', sube: 524, oran: 90 },
    sok: { saat: 'Mo-Su 09:00-21:00', sube: 74, oran: 69 }
  },
  yakit: {
    shell: { saat: '24/7', sube: 40, oran: 95 }, opet: { saat: '24/7', sube: 27, oran: 100 },
    petrolofisi: { saat: '24/7', sube: 26, oran: 96 }, totalenergies: { saat: '24/7', sube: 16, oran: 100 }, bp: { saat: '24/7', sube: 10, oran: 100 }
  }
};
/** adOzu ile kısaltılmış ad: "bim", "a101yenidogansubesi" gibi. */
export function zincirBul(kat: Kat, oz: string): Zincir | undefined {
  const l = Z[kat];
  if (!l) return;
  if (l[oz]) return l[oz];
  // Şube adı eklenmiş olanlar. "Bimeks" gibi başka markalar karışmasın diye kısa adlarda yalnızca bilinen ekler kabul edilir.
  const k = Object.keys(l).find((z) => oz.startsWith(z) && (z.length >= 4 || /^(as|birlesik|\d|turkiye)/.test(oz.slice(z.length))));
  return k ? l[k] : undefined;
}
