import type { StyleSpecification } from 'maplibre-gl';
import { ilkYanit } from './yedek';


const GUNDUZ = {
  zemin: '#f4f6f8', su: '#8ed3ea', park: '#c3e8b7', orman: '#abdc9f', kum: '#fbeecb', yapi: '#e4eaf0',
  yol: '#ffffff', kenar: '#dfe6ec', ana: '#ffe08f', yaya: '#eef1f4', yazi: '#33445e', hale: '#ffffff',
  bina: ['#ebf0f6', '#dde6f0', '#fbd3c2', '#fdebc0', '#d3dfec', '#f6c4ae', '#eef2f6']
};
const GECE = {
  zemin: '#26344f', su: '#12305a', park: '#23564f', orman: '#1f4d47', kum: '#3a4560', yapi: '#2e3f5e',
  yol: '#3f5276', kenar: '#2b3b58', ana: '#586d95', yaya: '#33446a', yazi: '#d5deee', hale: '#1a2740',
  bina: ['#43557a', '#4b5d84', '#5a5276', '#4f618a', '#3d4f74', '#61587e', '#475a81']
};

/** OpenFreeMap'in "liberty" stilini uygulamanın renklerine çevirir, hazır dükkan simgelerini gizler. */
function stilDuzenle(ham: StyleSpecification, gece: boolean): StyleSpecification {
  const r = gece ? GECE : GUNDUZ;
  const s = structuredClone(ham);
  s.layers = s.layers.filter((l) => l.type !== 'raster' && !l.id.startsWith('poi_')).map((l) => {
    const k: any = l, kaynak: string = k['source-layer'] || '';
    k.paint = { ...k.paint };
    const boya = (ad: string, renk: unknown) => { delete k.paint['fill-pattern']; k.paint[ad] = renk; };
    if (k.type === 'background') boya('background-color', r.zemin);
    else if (k.type === 'fill') {
      if (kaynak === 'water') boya('fill-color', r.su);
      else if (kaynak === 'park' || /grass|pitch|track|cemetery/.test(k.id)) boya('fill-color', r.park);
      else if (/wood|wetland/.test(k.id)) boya('fill-color', r.orman);
      else if (/sand/.test(k.id)) boya('fill-color', r.kum);
      else if (kaynak === 'building') boya('fill-color', r.yapi);
      else if (kaynak === 'transportation') boya('fill-color', r.yaya);
      else if (kaynak === 'landuse') boya('fill-color', r.zemin);
      delete k.paint['fill-outline-color'];
    } else if (k.type === 'line') {
      if (kaynak === 'waterway') k.paint['line-color'] = r.su;
      else if (kaynak === 'park') k.paint['line-color'] = r.orman;
      else if (kaynak === 'transportation' && !/rail/.test(k.id))
        k.paint['line-color'] = /casing/.test(k.id) ? r.kenar : /motorway|trunk|primary/.test(k.id) ? r.ana : /path/.test(k.id) ? r.kenar : r.yol;
    } else if (k.type === 'fill-extrusion') {
      const renkler = r.bina.flatMap((c, i) => (i ? [i, c] : [])) as (string | number)[];
      k.paint['fill-extrusion-color'] = ['match', ['%', ['to-number', ['id'], 0], r.bina.length], ...renkler, r.bina[0]];
      k.paint['fill-extrusion-opacity'] = 0.95;
      k.paint['fill-extrusion-vertical-gradient'] = true;
    } else if (k.type === 'symbol') {
      k.layout = { ...k.layout };
      // Yer adları İngilizce değil Türkçe görünsün.
      if (/name_en|name:latin/.test(JSON.stringify(k.layout['text-field'] ?? '')))
        k.layout['text-field'] = ['coalesce', ['get', 'name:tr'], ['get', 'name']];
      if (!/shield/.test(k.id)) {
        k.paint['text-color'] = r.yazi;
        k.paint['text-halo-color'] = r.hale;
        k.paint['text-halo-width'] = 1.4;
      }
    }
    return k;
  });
  return s;
}

/** Yedek harita: VersaTiles. Kendi renkleriyle gelir; dükkan simgeleri kaldırılır, binalara yükseklik verilir. */
function yedekDuzenle(ham: StyleSpecification, gece: boolean): StyleSpecification {
  const s = structuredClone(ham), r = gece ? GECE : GUNDUZ;
  s.layers = s.layers.filter((l) => !/^(poi-|symbol-transit|label-address|marking-)/.test(l.id) && !(l as any)['source-layer']?.startsWith('pois'));
  const kaynak = Object.keys(s.sources).find((k) => /shortbread/.test(k));
  const ilkYazi = s.layers.findIndex((l) => l.type === 'symbol');
  if (kaynak) s.layers.splice(ilkYazi < 0 ? s.layers.length : ilkYazi, 0, {
    id: 'bina-3d', type: 'fill-extrusion', source: kaynak, 'source-layer': 'buildings', minzoom: 14.5, filter: ['!=', ['get', 'hide_3d'], true],
    paint: { 'fill-extrusion-color': r.bina[0], 'fill-extrusion-height': ['to-number', ['get', 'height'], 6], 'fill-extrusion-base': ['to-number', ['get', 'min_height'], 0], 'fill-extrusion-opacity': 0.9 }
  });
  return s;
}

const OFM = 'https://tiles.openfreemap.org/styles/liberty', VT = 'https://tiles.versatiles.org/assets/styles/';
const hamlar = new Map<string, Promise<StyleSpecification>>();
function hamAl(adres: string) {
  let h = hamlar.get(adres);
  if (!h) {
    h = fetch(adres, { signal: AbortSignal.timeout(12_000) }).then((y) => { if (!y.ok) throw new Error(); return y.json(); });
    h.catch(() => hamlar.delete(adres));
    hamlar.set(adres, h);
  }
  return h;
}
const SAGLAYICI = [
  async (gece: boolean) => stilDuzenle(await hamAl(OFM), gece),
  async (gece: boolean) => yedekDuzenle(await hamAl(VT + (gece ? 'eclipse' : 'colorful') + '/style.json'), gece)
];
export const HARITA_SAYISI = SAGLAYICI.length;
/** `ilk` numaralı haritadan başlayıp yanıt veren ilk ücretsiz haritanın stilini getirir. */
export async function stilYukle(ilk: number, gece: boolean): Promise<{ stil: StyleSpecification; no: number }> {
  const sira = SAGLAYICI.map((_, i) => (ilk + i) % SAGLAYICI.length);
  const { deger, no } = await ilkYanit(sira.map((i) => () => SAGLAYICI[i](gece)), 5000);
  return { stil: deger, no: sira[no] };
}
