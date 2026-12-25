import type { Yer } from './veri';

/**
 * Google puanı ve yorumları, Google'ın hazır "Places UI Kit" bileşeniyle gösterilir.
 * Bu bileşen Google dışındaki haritaların yanında kullanılabilir; içeriği Google çizer.
 * Yorumları kendimiz okuyup saklamak ya da puanlarını sıralamada kullanmak şartlara aykırıdır.
 */
const ANAHTAR = (import.meta.env.VITE_GOOGLE_KEY || '').trim();
export const googleVar = !!ANAHTAR;

let yukleme: Promise<any> | null = null;
function kutuphane(): Promise<any> {
  return (yukleme ??= new Promise((tamam, olmadi) => {
    const w = window as any;
    w.gm_authFailure = () => { yukleme = null; olmadi(new Error('anahtar')); document.dispatchEvent(new Event('google-anahtar')); };
    w.__googleHazir = () => w.google.maps.importLibrary('places').then(tamam, olmadi);
    const s = document.createElement('script');
    s.src = 'https://maps.googleapis.com/maps/api/js?' + new URLSearchParams({
      key: ANAHTAR, v: 'weekly', loading: 'async', libraries: 'places', language: 'tr', region: 'TR', callback: '__googleHazir'
    });
    s.async = true;
    s.onerror = () => { yukleme = null; s.remove(); olmadi(new Error('ag')); };
    document.head.append(s);
  }));
}

const kimlikler = new Map<string, string | null>();

/** Aynı adı 100 metre içinde arar. Yalnızca kimlik istendiği için bu arama ücretsizdir. */
async function kimlikBul(y: Yer) {
  if (kimlikler.has(y.id)) return kimlikler.get(y.id)!;
  const { Place } = await kutuphane();
  const p = 0.0009, q = p / Math.cos((y.lat * Math.PI) / 180);
  const { places } = await Place.searchByText({
    textQuery: y.ad, fields: ['id'], maxResultCount: 1, language: 'tr', region: 'tr',
    locationRestriction: { south: y.lat - p, north: y.lat + p, west: y.lon - q, east: y.lon + q }
  });
  const id: string | null = places?.[0]?.id ?? null;
  kimlikler.set(y.id, id);
  return id;
}

/** Google kartını kutuya yerleştirir. Eşleşen yer yoksa false döner. */
export async function googleKarti(kutu: HTMLElement, y: Yer) {
  const id = await kimlikBul(y);
  if (!id) return false;
  const kart = document.createElement('gmp-place-details');
  const istek = document.createElement('gmp-place-details-place-request');
  istek.setAttribute('place', id);
  kart.append(istek);
  for (const ad of ['media', 'name', 'address', 'rating', 'price', 'opening-hours', 'popular-times', 'reviews', 'attribution']) {
    const e = document.createElement('gmp-place-' + ad);
    if (ad === 'media') e.setAttribute('lightbox-preferred', '');
    kart.append(e);
  }
  await new Promise<void>((tamam, olmadi) => {
    const sure = setTimeout(() => olmadi(new Error('sure')), 15_000);
    kart.addEventListener('gmp-load', () => { clearTimeout(sure); tamam(); });
    kart.addEventListener('gmp-error', () => { clearTimeout(sure); olmadi(new Error('istek')); });
    kutu.replaceChildren(kart);
  });
  return true;
}
