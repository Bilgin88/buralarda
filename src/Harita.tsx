import { useEffect, useRef, useState } from 'react';
import { AttributionControl, Map as MLMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import isciAdres from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { KAT } from './kategoriler';
import { HARITA_SAYISI, stilYukle } from './stil';
import { sokakEkle } from './sokak';
import { DURUM_RENK, baloncukAdi, baloncukCiz } from './baloncuk';
import type { Kutu, Nokta, Yer } from './veri';
import type { SaatBilgisi } from './saat';
import { TUR_RENK, type Cizgi } from './Yollar';

setWorkerUrl(isciAdres);

import { YARIM } from './Sayfa';
export interface Gorunum { kutu: Kutu; merkez: Nokta; zoom: number; elle: boolean }
export interface Numara extends Nokta { id: string; no: string; etiket: string; renk: string; yazi: string; sadeceNo?: boolean }
export interface Hedef extends Nokta { zoom?: number; sira: number }
interface Ozellik {
  yerler: { y: Yer; s: SaatBilgisi }[];
  numaralar: Numara[];
  secili: { y: Yer; s: SaatBilgisi } | null;
  konum: Nokta | null;
  araba: Nokta | null;
  hedef: Hedef;
  /** Yeni yer eklerken sürüklenebilen iğne */
  isaret: Nokta | null;
  onIsaret: (n: Nokta) => void;
  /** Kişi haritayı parmağıyla sürüklemeye başladı */
  onSurukle: () => void;
  /** Kadraja kişinin kendi konumu da girsin mi? */
  konumluKadraj: boolean;
  /** Değiştiğinde numaralı yerlerin tümü ekrana sığdırılır. */
  sigdir: string;
  gece: boolean;
  onSec: (id: string) => void;
  /** Ücretli otoyol çizgileri ve köprü, tünel etiketleri */
  yollar: Cizgi[];
  gecitler: { id: string; ad: string; fiyat: string; lat: number; lon: number }[];
  yolSecili: string | null;
  onYol: (id: string) => void;
  onHareket: (g: Gorunum) => void;
}

const SIRA = { acik: 0, kapaniyor: 1, muhtemel: 2, bilinmiyor: 3, kapali: 4 };
const ORAN = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));

function el(sinif: string, etiket?: string) {
  const e = document.createElement(etiket ? 'button' : 'div');
  e.className = sinif;
  if (etiket) { (e as HTMLButtonElement).type = 'button'; e.setAttribute('aria-label', etiket); }
  return e;
}
const simge = (yol: string, renk: string) =>
  `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="${renk}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${yol}"/></svg>`;

export function Harita(o: Ozellik) {
  const kutu = useRef<HTMLDivElement>(null);
  const harita = useRef<MLMap | null>(null);
  const son = useRef(o);
  son.current = o;
  const [hazir, setHazir] = useState(0);
  const [hata, setHata] = useState(false);
  const sonIz = useRef({ iz: 0, hazir: -1 });
  const saglayici = useRef(0);

  useEffect(() => {
    let iptal = false;
    let m: MLMap | undefined;
    (async () => {
      let stil: StyleSpecification;
      try {
        const s = await stilYukle(0, son.current.gece);
        stil = s.stil; saglayici.current = s.no;
      } catch {
        if (!iptal) setHata(true);
        return;
      }
      await Promise.all([document.fonts?.load('700 13.5px Figtree'), document.fonts?.load('600 12px Figtree')]).catch(() => {});
      if (iptal || !kutu.current) return;
      const h = son.current.hedef;
      try {
        m = new MLMap({
          container: kutu.current, style: stil,
          center: [h.lon, h.lat], zoom: h.zoom ?? 16, pitch: 50, bearing: -18, maxPitch: 65, attributionControl: false
        });
      } catch { setHata(true); return; } // cihaz harita çizimini (WebGL) desteklemiyor
      harita.current = m;
      // Harita servisi yolda bozulursa (karolar art arda gelmezse) öteki ücretsiz haritaya geçilir.
      let hatali = 0, denenen = 1, geciliyor = false;
      m.on('data', (e: any) => { if (e.tile && e.sourceId !== 'yerler' && e.tile.state === 'loaded') hatali = 0; });
      m.on('error', (e: any) => {
        if (!e.sourceId || e.sourceId === 'yerler' || geciliyor || !navigator.onLine || ++hatali < 6 || denenen >= HARITA_SAYISI) return;
        geciliyor = true; denenen++; hatali = 0;
        stilYukle((saglayici.current + 1) % HARITA_SAYISI, son.current.gece)
          .then((s) => { if (!iptal) { saglayici.current = s.no; m!.setStyle(s.stil, { diff: false }); } }, () => {})
          .finally(() => { geciliyor = false; });
      });
      if (import.meta.env.DEV) (window as any).__harita = m;
      m.addControl(new AttributionControl({ compact: true, customAttribution: 'İşletmeler © OpenStreetMap katkıcıları, Overture Maps Foundation' }), 'bottom-left');
      m.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right');
      m.setMissingStyleImageResolver((id) => {
        if (!id.startsWith('b[') || m!.hasImage(id)) return;
        const r = baloncukCiz(id, ORAN);
        if (r) m!.addImage(id, r, { pixelRatio: ORAN });
      });
      const bildir = (olay?: { originalEvent?: unknown }) => {
        // Telefonda panel haritanın alt yarısını örter; orta nokta görünen kısma göre alınır.
        const { clientWidth: g, clientHeight: y } = m!.getContainer();
        const b = m!.getBounds(), c = g < 860 && document.querySelector('.panel') ? m!.unproject([g / 2, y * 0.31]) : m!.getCenter();
        son.current.onHareket({
          kutu: [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()], merkez: { lat: c.lat, lon: c.lng }, zoom: m!.getZoom(),
          elle: !!olay?.originalEvent
        });
      };
      m.on('style.load', () => {
        m!.addSource('yerler', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterMaxZoom: 14, clusterRadius: 60 });
        m!.addSource('otoyol', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        const kalin = (a: number, b: number, c: number) => ['interpolate', ['linear'], ['zoom'], 5, a, 10, b, 16, c] as any;
        m!.addLayer({ id: 'otoyol-kenar', type: 'line', source: 'otoyol', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': kalin(3, 6, 13), 'line-opacity': 0.8 } });
        m!.addLayer({ id: 'otoyol', type: 'line', source: 'otoyol', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': TUR_RENK.otoyol, 'line-width': kalin(1.6, 3.5, 8), 'line-opacity': 0.85 } });
        m!.addLayer({ id: 'otoyol-dokun', type: 'line', source: 'otoyol', paint: { 'line-color': '#000', 'line-width': 24, 'line-opacity': 0 } });
        m!.addLayer({
          id: 'otoyol-yazi', type: 'symbol', source: 'otoyol', minzoom: 9,
          layout: { 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': 'Ücretli', 'text-font': [saglayici.current ? 'noto_sans_bold' : 'Noto Sans Bold'], 'text-size': 13 },
          paint: { 'text-color': '#7A2E00', 'text-halo-color': '#fff', 'text-halo-width': 2 }
        });
        m!.addLayer({
          id: 'kume', type: 'circle', source: 'yerler', filter: ['has', 'point_count'],
          paint: { 'circle-color': '#10233F', 'circle-radius': ['step', ['get', 'point_count'], 18, 50, 24, 300, 31], 'circle-stroke-width': 3, 'circle-stroke-color': '#FFCB3D' }
        });
        m!.addLayer({
          id: 'kume-sayi', type: 'symbol', source: 'yerler', filter: ['has', 'point_count'],
          layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': [saglayici.current ? 'noto_sans_bold' : 'Noto Sans Bold'], 'text-size': 14, 'text-allow-overlap': true },
          paint: { 'text-color': '#fff' }
        });
        m!.addLayer({
          id: 'nokta', type: 'circle', source: 'yerler', filter: ['!', ['has', 'point_count']],
          paint: { 'circle-color': ['get', 'renk'], 'circle-radius': 5.5, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff', 'circle-pitch-alignment': 'viewport' }
        });
        for (const [id, one, minzoom] of [['baloncuk2', false, 17], ['baloncuk', true, 14]] as const) m!.addLayer({
          id, type: 'symbol', source: 'yerler', minzoom, filter: ['==', ['get', 'one'], one],
          layout: { 'icon-image': ['get', 'resim'], 'icon-anchor': 'bottom', 'icon-padding': 0, 'symbol-sort-key': ['get', 'sira'] }
        });
        setHazir((n) => n + 1);
      });
      // Mahalle sokaklarının adları ve çizgileri harita karolarında hazır gelir; park önerisi bunları kullanır.
      // Gezildikçe biriken etiket resimleri temizlenir; ekrandaki karolarda geçenler kalır.
      let temizlik: ReturnType<typeof setTimeout> | undefined;
      m.on('moveend', () => {
        clearTimeout(temizlik);
        temizlik = setTimeout(() => {
          if (iptal || !m!.getSource('yerler')) return;
          const resimler = m!.listImages().filter((x) => x.startsWith('b['));
          if (resimler.length < 400) return;
          const kalan = new Set(m!.querySourceFeatures('yerler').map((f) => f.properties.resim));
          for (const x of resimler) if (!kalan.has(x)) m!.removeImage(x);
        }, 1500);
      });
      m.on('idle', () => {
        if (m!.getZoom() < 14.5) return;
        const [kaynak, katman, alan, turler] = m!.getSource('openmaptiles') ? ['openmaptiles', 'transportation_name', 'class', ['minor']] : ['versatiles-shortbread', 'street_labels', 'kind', ['residential', 'living_street', 'unclassified']];
        if (!m!.getSource(kaynak as string)) return;
        sokakEkle(m!.querySourceFeatures(kaynak as string, { sourceLayer: katman as string, filter: ['in', ['get', alan as string], ['literal', turler]] as any })
          .filter((f) => f.properties.name).map((f) => ({ ad: String(f.properties['name:tr'] || f.properties.name), geometri: f.geometry })));
      });
      m.on('load', () => bildir());
      m.on('moveend', bildir);
      m.on('dragstart', (e) => { if ((e as { originalEvent?: Event }).originalEvent) son.current.onSurukle(); });
      m.on('click', (e) => { if (son.current.isaret) son.current.onIsaret({ lat: e.lngLat.lat, lon: e.lngLat.lng }); });
      m.on('click', 'otoyol-dokun', (e) => {
        // Yolun üstündeki dükkana dokunulduysa dükkan açılır.
        if (son.current.isaret || m!.queryRenderedFeatures(e.point, { layers: ['nokta', 'baloncuk', 'baloncuk2', 'kume'] }).length) return;
        const f = e.features?.[0]; if (f) son.current.onYol(String(f.properties.k));
      });
      m.on('mouseenter', 'otoyol-dokun', () => { m!.getCanvas().style.cursor = 'pointer'; });
      m.on('mouseleave', 'otoyol-dokun', () => { m!.getCanvas().style.cursor = ''; });
      for (const k of ['nokta', 'baloncuk', 'baloncuk2']) m.on('click', k, (e) => { const f = e.features?.[0]; if (f) son.current.onSec(String(f.properties.id)); });
      m.on('click', 'kume', async (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const z = await (m!.getSource('yerler') as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id);
        m!.easeTo({ center: (f.geometry as any).coordinates, zoom: Math.max(z, 15.2) });
      });
      for (const k of ['nokta', 'baloncuk', 'baloncuk2', 'kume']) {
        m.on('mouseenter', k, () => { m!.getCanvas().style.cursor = 'pointer'; });
        m.on('mouseleave', k, () => { m!.getCanvas().style.cursor = ''; });
      }
    })();
    return () => { iptal = true; m?.remove(); harita.current = null; };
  }, []);

  const ilkGece = useRef(o.gece);
  useEffect(() => {
    if (ilkGece.current === o.gece) return;
    ilkGece.current = o.gece;
    let iptal = false;
    if (harita.current) stilYukle(saglayici.current, o.gece).then((s) => { if (!iptal) { saglayici.current = s.no; harita.current?.setStyle(s.stil, { diff: false }); } }, () => {});
    return () => { iptal = true; };
  }, [o.gece]);

  useEffect(() => {
    if (!hazir) return;
    const g = harita.current?.getSource('yerler') as GeoJSONSource | undefined;
    if (!g) return;
    // Etiket resmi yalnızca görünebilecek yere hazırlanır: her küçük karede önce açık olan. Ötekiler yakınlaşınca gelir.
    const liste = o.yerler.filter(({ y }) => y.id !== o.secili?.y.id), kare = new Map<string, string>();
    for (const { y, s } of liste) {
      const k = `${Math.floor(y.lat / 0.0007)}_${Math.floor(y.lon / 0.0012)}`, once = kare.get(k);
      if (once === undefined || SIRA[s.durum] < Number(once[0])) kare.set(k, SIRA[s.durum] + y.id);
    }
    const one = new Set([...kare.values()].map((x) => x.slice(1)));
    // Dakika ilerlese de görünen hiçbir şey değişmediyse harita yeniden çizilmez.
    let iz = liste.length;
    for (const { y, s } of liste) for (const m of [y.id, s.kisa]) for (let i = 0; i < m.length; i++) iz = (Math.imul(iz, 31) + m.charCodeAt(i)) | 0;
    if (sonIz.current.iz === iz && sonIz.current.hazir === hazir) return;
    sonIz.current = { iz, hazir };
    g.setData({
      type: 'FeatureCollection',
      features: liste.map(({ y, s }) => ({
        type: 'Feature', geometry: { type: 'Point', coordinates: [y.lon, y.lat] },
        properties: { id: y.id, renk: KAT[y.kat].renk, sira: SIRA[s.durum], one: one.has(y.id), resim: baloncukAdi(y.kat, s.durum, y.ad, s.kisa) }
      }))
    });
  }, [o.yerler, o.secili?.y.id, hazir]);

  useEffect(() => {
    const g = hazir ? harita.current?.getSource('otoyol') as GeoJSONSource | undefined : undefined;
    g?.setData({ type: 'FeatureCollection', features: o.yollar.map((y) => ({ type: 'Feature', geometry: { type: 'MultiLineString', coordinates: y.c }, properties: { k: y.k } })) });
  }, [o.yollar, hazir]);

  useEffect(() => {
    const m = harita.current;
    if (!m || !hazir || !m.getLayer('otoyol')) return;
    m.setPaintProperty('otoyol', 'line-color', ['case', ['==', ['get', 'k'], o.yolSecili || ''], '#10233F', TUR_RENK.otoyol]);
  }, [o.yolSecili, hazir]);

  useEffect(() => {
    const m = harita.current;
    if (!m || !hazir) return;
    const liste = o.gecitler.map((g) => {
      const e = el('gecit-pin' + (g.id === o.yolSecili ? ' secili' : ''), `${g.ad}, geçiş ücreti ${g.fiyat}`);
      e.textContent = g.fiyat;
      e.addEventListener('click', (ev) => { ev.stopPropagation(); son.current.onYol(g.id); });
      return new Marker({ element: e, anchor: 'center' }).setLngLat([g.lon, g.lat]).addTo(m);
    });
    // Uzaktan bakınca etiketler üst üste binmesin.
    const goster = () => liste.forEach((x) => { x.getElement().style.display = m.getZoom() < 8.5 ? 'none' : ''; });
    goster(); m.on('zoom', goster);
    return () => { m.off('zoom', goster); liste.forEach((x) => x.remove()); };
  }, [o.gecitler, o.yolSecili, hazir]);

  useEffect(() => {
    const m = harita.current;
    if (!m || !hazir || !o.secili) return;
    const { y, s } = o.secili, e = el('secili-pin');
    const ic = el('secili-simge'), yazi = el('secili-yazi'), ad = document.createElement('b'), alt = document.createElement('span');
    ic.innerHTML = simge(KAT[y.kat].ikon, '#10233F');
    ad.textContent = y.ad; alt.textContent = s.kisa;
    yazi.append(ad, alt); e.append(ic, yazi);
    const mk = new Marker({ element: e, anchor: 'bottom', offset: [0, -7] }).setLngLat([y.lon, y.lat]).addTo(m);
    return () => { mk.remove(); };
  }, [o.secili, hazir]);

  useEffect(() => {
    const m = harita.current;
    if (!m || !hazir) return;
    const liste = o.numaralar.map((n) => {
      const e = el('numara-pin' + (n.sadeceNo ? ' yalin' : ''), `${n.no}. ${n.etiket}`), d = document.createElement('i'), t = document.createElement('span');
      d.textContent = n.no; d.style.background = n.renk; d.style.color = n.yazi; t.textContent = n.etiket;
      e.style.zIndex = String(20 - Number(n.no));
      e.append(d);
      if (n.sadeceNo) e.title = n.etiket; else e.append(t);
      e.addEventListener('click', (ev) => { ev.stopPropagation(); son.current.onSec(n.id); });
      return new Marker({ element: e, anchor: 'bottom' }).setLngLat([n.lon, n.lat]).addTo(m);
    });
    return () => liste.forEach((x) => x.remove());
  }, [o.numaralar, hazir]);

  useEffect(() => {
    const m = harita.current;
    if (!m || !hazir || !o.sigdir) return;
    // En yakındakiler kadraja alınır; uzaktakiler haritayı küçültüp iğneleri üst üste bindirmesin.
    const l = [...son.current.numaralar.slice(0, o.sigdir.startsWith('favori') ? undefined : o.sigdir.startsWith('park') ? 5 : 8), ...(son.current.konum && son.current.konumluKadraj ? [son.current.konum] : [])];
    if (l.length < 2) return;
    const lon = l.map((n) => n.lon), lat = l.map((n) => n.lat), dar = window.innerWidth < 860;
    m.fitBounds([[Math.min(...lon), Math.min(...lat)], [Math.max(...lon), Math.max(...lat)]], {
      padding: dar ? { top: 175, bottom: window.innerHeight * YARIM + 28, left: 40, right: 40 } : { top: 130, bottom: 60, left: 430, right: 470 },
      maxZoom: 17.5, pitch: 35, bearing: m.getBearing(), duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900
    });
  }, [o.sigdir, hazir]);

  useEffect(() => {
    const m = harita.current;
    if (!m || !hazir || !o.konum) return;
    const mk = new Marker({ element: el('konum-pin') }).setLngLat([o.konum.lon, o.konum.lat]).addTo(m);
    return () => { mk.remove(); };
  }, [o.konum, hazir]);

  useEffect(() => {
    const m = harita.current;
    if (!m || !hazir || !o.araba) return;
    const e = el('araba-pin');
    e.textContent = 'Araban';
    const mk = new Marker({ element: e, anchor: 'bottom' }).setLngLat([o.araba.lon, o.araba.lat]).addTo(m);
    return () => { mk.remove(); };
  }, [o.araba, hazir]);

  useEffect(() => {
    const m = harita.current;
    if (!m || !hazir || !o.isaret) return;
    const mk = new Marker({ element: el('isaret-pin'), anchor: 'bottom', draggable: true }).setLngLat([o.isaret.lon, o.isaret.lat]).addTo(m);
    mk.on('dragend', () => { const n = mk.getLngLat(); son.current.onIsaret({ lat: n.lat, lon: n.lng }); });
    return () => { mk.remove(); };
  }, [o.isaret, hazir]);

  const ilkHedef = useRef(o.hedef.sira);
  useEffect(() => {
    const m = harita.current;
    if (!m || !hazir || ilkHedef.current === o.hedef.sira) return;
    ilkHedef.current = o.hedef.sira;
    const dar = window.innerWidth < 860;
    const secenek = {
      center: [o.hedef.lon, o.hedef.lat] as [number, number], zoom: o.hedef.zoom ?? Math.max(m.getZoom(), 16),
      // Sabit "padding" haritada kalıcı olur; kayma payı yalnızca bu hareket için geçerlidir.
      offset: [0, dar ? -(window.innerHeight * YARIM - 130) / 2 : 0] as [number, number]
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) m.jumpTo(secenek);
    else m.flyTo({ ...secenek, duration: 1100 });
  }, [o.hedef, hazir]);

  return (
    <>
      <div ref={kutu} className="harita" role="region" aria-label="Harita" />
      {hata && <div className="harita-hata" role="alert">Harita bu cihazda açılamadı. İnternetini kontrol edip sayfayı yenile. Arama ve listeler yine de çalışır.</div>}
    </>
  );
}
export { DURUM_RENK };
