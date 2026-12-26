import { KARO } from './osm.js';
import { depo, mesafe, type Nokta, type Yer } from './veri';
import type { Kat } from './kategoriler';

/** Ortak bildirim sunucusu (Cloudflare). Boşsa ekleme kapalıdır, "Kapanmış" yalnızca bu cihazda kalır. */
const ADRES: string = import.meta.env.VITE_ORTAK_URL ?? 'https://buralarda-ortak.bilgin88ster.workers.dev';
export const ortakVar = ADRES.startsWith('http');
/** Bu kadar farklı kişi "kapanmış" derse yer herkes için haritadan kalkar. */
export const KAPANMA_ESIGI = 3;
export type Sayi = [kapandi: number, yerinde: number];
export const herkesIcinKapali = (id: string, s?: Sayi) => !!s && s[0] - s[1] >= (id[0] === 'u' ? 2 : KAPANMA_ESIGI);

/** Bu kadar farklı kişi tavsiye etmeden hiçbir yere "favori" denmez. */
export const FAVORI_ESIGI = 5;
/** Kendi türünde 1 km çevresinin en çok tavsiye edileni. Beraberlikte kimse seçilmez. */
export function bolgeFavorileri<T extends Yer>(yerler: T[], tavsiye: Record<string, number>): T[] {
  const l = yerler.filter((y) => (tavsiye[y.id] || 0) >= 1);
  return l.filter((y) => tavsiye[y.id] >= FAVORI_ESIGI && !l.some((x) => x !== y && x.kat === y.kat && tavsiye[x.id] >= tavsiye[y.id] && mesafe(x, y) <= 1000));
}

let cihazNo = '';
/** Kişiyi tanıtmayan rastgele numara; aynı cihazın iki kez oy vermesini önler. */
const cihaz = () => {
  if (cihazNo) return cihazNo;
  cihazNo = depo.oku('cihaz', '');
  if (!/^[\w-]{16,64}$/.test(cihazNo)) { cihazNo = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join(''); depo.yaz('cihaz', cihazNo); }
  return cihazNo;
};
async function gonder(yol: string, govde: object) {
  const y = await fetch(ADRES + yol, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...govde, cihaz: cihaz() }), signal: AbortSignal.timeout(12_000) });
  const j = await y.json().catch(() => ({}));
  if (!y.ok) throw Object.assign(new Error(j.hata || 'Gönderilemedi. Biraz sonra yeniden dene.'), { kalici: y.status < 500 && y.status !== 429 });
  return j;
}

const okunan = new Map<string, number>();
/** Çevredeki kullanıcı bildirimleri. Yeni okunacak karo yoksa null. */
export async function ortakOku(n: Nokta, halka: number): Promise<{ yerler: Yer[]; bildirim: Record<string, Sayi>; tavsiye: Record<string, number>; karolar: string[] } | null> {
  if (!ortakVar) return null;
  const cy = Math.floor(n.lat / KARO), cx = Math.floor(n.lon / KARO), k: string[] = [], simdi = Date.now();
  for (let y = cy - halka; y <= cy + halka; y++) for (let x = cx - halka; x <= cx + halka; x++) if (simdi - (okunan.get(`${y}_${x}`) || 0) > 5 * 60_000) k.push(`${y}_${x}`);
  if (!k.length) return null;
  k.forEach((a) => okunan.set(a, simdi));
  try {
    const y = await fetch(`${ADRES}/alan?k=${k.join(',')}`, { signal: AbortSignal.timeout(10_000) });
    if (!y.ok) throw new Error();
    const j = await y.json();
    return { yerler: j.yerler.map(yerYap), bildirim: j.bildirim, tavsiye: j.tavsiye || {}, karolar: k };
  } catch {
    // Sunucu yanıt vermezse site aynen çalışır; bir dakika sonra yeniden denenir.
    k.forEach((a) => okunan.set(a, simdi - 4 * 60_000));
    return null;
  }
}
const yerYap = ({ zaman, ...y }: Yer & { zaman: number }): Yer => ({ ...y, z: new Date(zaman).toISOString().slice(0, 7) });

export async function yerEkle(y: { ad: string; kat: Kat; lat: number; lon: number; adres: string }): Promise<{ yer: Yer; vardi: boolean }> {
  const j = await gonder('/ekle', y);
  return { yer: yerYap(j.yer), vardi: !!j.vardi };
}
export async function tavsiyeGonder(y: Yer, tavsiye: boolean): Promise<number> {
  return (await gonder('/tavsiye', { yer: y.id, lat: y.lat, lon: y.lon, tavsiye })).sayi;
}
interface Bekleyen { yer: string; lat: number; lon: number; kapandi: 0 | 1 | null }
const bekleyenler = () => depo.oku<Bekleyen[]>('bekleyen', []);
/** Bildirimi gönderir. İnternet yoksa saklar, site bir daha açıldığında gönderir. */
export async function bildir(b: Bekleyen): Promise<Sayi | null> {
  if (!ortakVar) return null;
  const digerleri = () => bekleyenler().filter((x) => x.yer !== b.yer);
  try {
    const { sayi } = await gonder('/bildir', b);
    depo.yaz('bekleyen', digerleri());
    return sayi;
  } catch (e) {
    if (!(e as { kalici?: boolean }).kalici) depo.yaz('bekleyen', [...digerleri(), b].slice(-50));
    return null;
  }
}
export async function bekleyenleriGonder() { for (const b of bekleyenler()) if (!(await bildir(b))) return; }
