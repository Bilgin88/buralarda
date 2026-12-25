import type { Kat } from './kategoriler';
import { mesafe, type Nokta, type Yer } from './veri';
import { yerSaati, type Durum } from './saat';

/** Saate göre ne önerilir? */
export function vakit(saat: number): { baslik: string; katlar: Kat[] } {
  if (saat >= 6 && saat < 11) return { baslik: 'Kahvaltı vakti', katlar: ['firin', 'kafe'] };
  if (saat >= 11 && saat < 14) return { baslik: 'Öğle yemeği vakti', katlar: ['restoran'] };
  if (saat >= 14 && saat < 17) return { baslik: 'Bir kahve molası', katlar: ['kafe', 'tatli'] };
  if (saat >= 17 && saat < 21) return { baslik: 'Akşam yemeği vakti', katlar: ['restoran'] };
  if (saat >= 21) return { baslik: 'Canın tatlı mı çekti?', katlar: ['tatli', 'kafe'] };
  return { baslik: 'Bu saatte açık', katlar: ['restoran', 'tatli', 'kafe', 'firin'] };
}

const YEME: Kat[] = ['restoran', 'tatli', 'kafe', 'firin'];

export interface Oneri { y: Yer; baslik: string }

/**
 * Önce yürüme mesafesinde açık olduğu bilinenler, sonra çok yakındaki muhtemel açıklar, sonra daha uzaktakiler.
 * Saati kayıtlı olmayan yer hep "Muhtemelen açık" başlığıyla çıkar. Kapalı ya da kapanmak üzere olan önerilmez.
 */
export function oneriler(yerler: Yer[], konum: Nokta, simdi: Date): Oneri[] {
  const { baslik, katlar } = vakit(simdi.getHours());
  const yakin = yerler.map((y) => ({ y, m: mesafe(konum, y) })).filter((x) => x.m < 2500).sort((a, b) => a.m - b.m);
  const sonuc: Oneri[] = [];
  const topla = (k: Kat[], durum: Durum, enUzak: number, ad: string) => {
    for (const { y, m } of yakin) {
      if (sonuc.length >= 8 || m > enUzak) return;
      if (k.includes(y.kat) && !sonuc.some((x) => x.y.id === y.id) && yerSaati(y, simdi).durum === durum) sonuc.push({ y, baslik: ad });
    }
  };
  topla(katlar, 'acik', 800, baslik);
  topla(YEME, 'acik', 1200, 'Şu an açık');
  topla(katlar, 'muhtemel', 800, 'Muhtemelen açık');
  topla(YEME, 'acik', 2500, 'Şu an açık');
  topla([...YEME, 'market'], 'muhtemel', 2500, 'Muhtemelen açık');
  return sonuc;
}
