import { depo, mesafe, type Nokta, type Yer } from './veri';
import { resmiTatil } from './saat';
import { ilkYanit, sureli } from './yedek';

/**
 * Nöbetçi eczaneler. 1) Eczane Adresi (eczaneadresi.com, CC BY 4.0), asıl kaynağı e-Devlet / TİTCK nöbet listesi.
 * 2) Yanıt vermezse teknikzeka.net (24 Aralık 2026'da İstanbul'da 123 kaydın 117'si, Ankara ve Rize'de hepsi aynıydı).
 * 3) O da olmazsa cihazda kalan son liste, yalnızca nöbet süresi dolmamış kayıtlarıyla.
 * Kişinin kesin konumu gönderilmez; yaklaşık 5 km'lik kareye yuvarlanmış bölge sorulur.
 */
const ADRES = 'https://eczaneadresi.com/api/public/v1/nearest-pharmacies';
const ADRES2 = 'https://api.teknikzeka.net/eczane/api.php?islem=enyakin';
const KARE = 0.05, TAZE = 10 * 60_000;
export const NOBET_YARICAP = 12_000;

export interface NobetSonuc { merkez: Nokta; yerler: Yer[]; z: number }
const bellek = new Map<string, Promise<NobetSonuc | null>>();

interface Ham {
  id: number; name: string; lat: number | null; lng: number | null; address?: string | null; phoneE164?: string | null;
  dutyStart?: string | null; dutyEnd?: string | null; isOnDutyNow?: boolean | null; coordPrecision?: string;
}
export function nobetCevir(liste: Ham[]): Yer[] {
  return (Array.isArray(liste) ? liste : []).flatMap((p) => {
    const bas = Date.parse(p.dutyStart || ''), bit = Date.parse(p.dutyEnd || '');
    // Saati ya da konumu kesin olmayan kayıt gösterilmez: gece yanlış kapıya gitmek, listede eksik olmaktan kötüdür.
    if (!p.name || p.lat == null || p.lng == null || !(bit > bas) || (p.coordPrecision && p.coordPrecision !== 'exact')) return [];
    const y: Yer = { id: 'e' + p.id, ad: /eczane/i.test(p.name) ? p.name : p.name + ' Eczanesi', kat: 'eczane', lat: p.lat, lon: p.lng, nobet: [bas, bit] };
    if (p.phoneE164) y.tel = p.phoneE164;
    if (p.address) y.adres = p.address.replace(/\s+/g, ' ').trim();
    return [y];
  });
}

interface Ham2 { id: number; name: string; lat: number; lon: number; address?: string; phone?: string; workdate?: string; shiftend?: string }
/** Türkçe harf içeren metin Türkçe kurala, içermeyen (ECZANESI gibi) düz kurala göre küçültülür. */
const basHarf = (t: string) => {
  const dil = /[İĞŞÇÖÜ]/.test(t) ? 'tr' : 'en';
  return t.toLocaleLowerCase(dil).replace(/(^|[\s/(.-])(\p{L})/gu, (_, a, h) => a + h.toLocaleUpperCase(dil));
};
/** İkinci kaynak adları büyük harfle, saatleri Türkiye saatiyle verir. */
export function nobetCevir2(liste: Ham2[]): Yer[] {
  const an = (t?: string) => Date.parse((t || '').replace(' ', 'T') + '+03:00');
  return (Array.isArray(liste) ? liste : []).flatMap((p) => {
    const bas = an(p.workdate), bit = an(p.shiftend), tel = (p.phone || '').replace(/\D/g, '').replace(/^(90|0)/, '');
    if (!p.name || !(p.lat > 35 && p.lon > 25) || !(bit > bas)) return [];
    const y: Yer = { id: 't' + p.id, ad: /ECZANE/i.test(p.name) ? basHarf(p.name) : basHarf(p.name) + ' Eczanesi', kat: 'eczane', lat: p.lat, lon: p.lon, nobet: [bas, bit] };
    if (tel.length === 10) y.tel = '+90' + tel;
    if (p.address) y.adres = basHarf(p.address.replace(/\s+/g, ' ').trim());
    return [y];
  });
}

export function nobetciler(n: Nokta): Promise<NobetSonuc | null> {
  const merkez = { lat: +(Math.round(n.lat / KARE) * KARE).toFixed(2), lon: +(Math.round(n.lon / KARE) * KARE).toFixed(2) };
  const k = `${merkez.lat},${merkez.lon},${Math.floor(Date.now() / TAZE)}`;
  let s = bellek.get(k);
  if (!s) {
    const al = async (adres: string, iptal: AbortSignal, cevirici: (j: any) => Yer[]) => {
      const y = await fetch(adres, { signal: sureli(iptal, 12_000) });
      if (!y.ok) throw new Error();
      const l = cevirici(await y.json());
      if (!l.length) throw new Error(); // boş liste de "yanıt yok" sayılır, öteki kaynağa bakılır
      return l;
    };
    s = ilkYanit<Yer[]>([
      (i) => al(`${ADRES}?lat=${merkez.lat}&lng=${merkez.lon}&radius=${NOBET_YARICAP}&limit=25`, i, (j) => nobetCevir(j.pharmacies)),
      (i) => al(`${ADRES2}&lat=${merkez.lat}&lon=${merkez.lon}`, i, (j) => nobetCevir2(j.nobetci).slice(0, 25))
    ], 3500).then(({ deger }) => {
      const yeni = { merkez, yerler: deger, z: Date.now() };
      depo.yaz('nobetSon', yeni);
      return yeni;
    }, () => {
      bellek.delete(k);
      const son = depo.oku<NobetSonuc | null>('nobetSon', null), gecerli = (Array.isArray(son?.yerler) ? son.yerler : []).filter((y) => y.nobet && y.nobet[1] > Date.now());
      return son && gecerli.length && mesafe(son.merkez, merkez) < NOBET_YARICAP / 2 ? { ...son, yerler: gecerli } : null;
    });
    bellek.set(k, s);
  }
  return s;
}
/** Eczanelerin olağan çalışma saati dışında mıyız (gece, pazar, resmî tatil)? */
export const nobetVakti = (d: Date) => d.getDay() === 0 || !!resmiTatil(d) || d.getHours() < 9 || d.getHours() >= 19;
