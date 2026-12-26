// Zincirlerin kendi şube listeleri (AllThePlaces, CC0). Şirketlerin sitelerinden her hafta toplanır; saat ve telefon da içerir.
import { cevir } from '../src/osm.js';
import { duzle } from '../src/ad.ts';
import { yerelCek } from './yerel.mjs';

/** toplayıcı adı → o zincirin başka kaynaklardaki adını tanıyan kalıp (sade harfle). Kalıp yoksa yalnızca şube eklenir. */
const LISTE = {
  migros_tr: /\bmigros|\bmacro ?center/, sok_tr: /^sok( market.*)?$/, a101_tr: /^a ?101\b/, gratis_tr: /^gratis\b/, rossmann_tr: /^rossmann\b/,
  burger_king_tr: /^burger king\b/, mcdonalds_tr: /^mc ?donald/, popeyes_tr: /^popeyes\b/, tavuk_dunyasi_tr: /^tavuk dunyasi\b/, usta_donerci_tr: /^usta donerci\b/,
  baydoner_tr: /^baydoner\b/, decathlon_tr: /^decathlon\b/, defacto_tr: /^defacto\b/, ikea_tr: /^ikea\b/, bauhaus_tr: /^bauhaus\b/, beymen_tr: null, carls_jr_tr: null, network_tr: null,
  arcelik_global_tr: null, erciyes_anadolu_holding_tr: null, ekomini_tr: null, kooperatifmarket_tr: null, turk_telekom_tr: null, vodafone_tr: null, mediamarkt_tr: null, desa_tr: null,
  bpet_tr: null, kadoil_tr: null, moil_tr: null, soil_tr: null, teco_tr: null, lukoil_tr: null, five_sarj_tr: null, hd_iskender_tr: null
};
/** Yerel zincirler: `kesin` adla eşleşip listede olmayan şube kapanmış sayılır; `ad` yalnızca `m` metre içindeki tekrarı ayıklar. */
const YEREL = {
  hakmar: { ad: /^hakmar\b/, kesin: /^hakmar e(x|k|ks)pres/, m: 100 },
  ozkuruslar: { ad: /\boz ?kuruslar\b/, m: 400 }
};
const YEREL_BICIM = 2;
const KOK = 'https://alltheplaces-data.openaddresses.io/runs/';
/** Migros listesinde cumartesi satırı toplayıcıda düşüyor ("Mo-Fr,Su"); düz saatlerde her gün aynıdır, karışık olanlar güvenilmez. */
export function saatDuzelt(kaynak, s) {
  if (!s || kaynak !== 'migros_tr') return s;
  const m = /^Mo-Fr,Su (\d\d:\d\d-\d\d:\d\d)$/.exec(s.trim());
  return m ? 'Mo-Su ' + m[1] : /\bSa\b|Mo-Su/.test(s) ? s : undefined;
}
const oz = (a) => duzle(a).replace(/[^a-z0-9]/g, '');
export function subeCevir(kaynak, ozellikler, ay) {
  const l = [];
  for (const f of ozellikler) {
    const t = { ...f.properties }, k = f.geometry?.type === 'Point' ? f.geometry.coordinates : null;
    if (!k || t.end_date || (t['addr:country'] && t['addr:country'] !== 'TR') || k[1] < 35.8 || k[1] > 42.2 || k[0] < 25.6 || k[0] > 44.9) continue;
    // Bazı listelerde ad yerine şubenin adresi yazar ("Halife Sancaktepe İstanbul" → A101); kişi marka adını arar.
    if (t.brand && t.name && !oz(t.name).includes(oz(t.brand))) { t.branch = t.name; t.name = t.brand; }
    if (t.branch && !t['addr:street'] && !t['addr:street_address'] && !t['addr:full']) t['addr:street'] = t.branch;
    t.opening_hours = saatDuzelt(kaynak, t.opening_hours);
    if (!t['addr:street']) t['addr:street'] = t['addr:street_address'] || t['addr:full'];
    delete t['addr:housenumber'];
    l.push({ type: 'z', id: `${kaynak.replace(/_tr$/, '')}-${String(t.ref ?? f.id).replace(/[^\w-]/g, '').slice(0, 40)}`, lat: k[1], lon: k[0], tags: t, z: ay });
  }
  return cevir(l);
}
async function json(u) { const y = await fetch(u, { signal: AbortSignal.timeout(120_000) }); if (!y.ok) throw new Error('HTTP ' + y.status); return y; }
const satirlar = (t) => { try { return JSON.parse(t).features || []; } catch { return t.trim().split('\n').flatMap((x) => { try { return [JSON.parse(x.replace(/,\s*$/, ''))]; } catch { return []; } }); } };

/** Her zincirin dolu olan en yeni listesini getirir. Bu hafta boş ya da çok eksik gelen zincir için önceki haftalara, o da yoksa saklanan listeye bakılır. */
export async function zincirCek(eski) {
  let turlar;
  try { turlar = (await (await json('https://data.alltheplaces.xyz/runs/history.json')).json()).map((x) => x.run_id).filter((x) => /^20\d\d-/.test(x)).sort().reverse().slice(0, 8); } catch { turlar = []; }
  if (!turlar.length) return eski || { tur: '', zincir: {} };
  if (eski?.tur === turlar[0] && eski.yerel === YEREL_BICIM) return eski;
  const zincir = {};
  await Promise.all(Object.keys(LISTE).map(async (ad) => {
    const once = eski?.zincir[ad]?.length || 0;
    for (const tur of turlar) {
      try {
        const l = subeCevir(ad, satirlar(await (await json(`${KOK}${tur}/output/${ad}.geojson`)).text()), tur.slice(0, 7));
        if (l.length >= 5 && l.length >= once * 0.7) { zincir[ad] = l; return; }
      } catch { /* önceki haftaya bakılır */ }
    }
    if (once) zincir[ad] = eski.zincir[ad];
  }));
  Object.assign(zincir, await yerelCek(eski?.zincir, turlar[0].slice(0, 7)));
  return { tur: turlar[0], yerel: YEREL_BICIM, zincir };
}

/** Zincir adı taşıyan başka kaynak kaydı: 'ayni' (resmî şube var, tekrar), 'yok' (resmî listede yok, kapanmış olabilir), null (zincir değil) */
export function zincirDenetci(veri) {
  const hepsi = [...Object.entries(LISTE).map(([ad, r]) => [ad, { ad: r, kesin: r, m: 400 }]), ...Object.entries(YEREL)];
  const kural = hepsi.filter(([ad, k]) => k.ad && (veri.zincir[ad]?.length || 0) >= 15).map(([ad, r]) => {
    const izgara = new Map();
    for (const y of veri.zincir[ad]) { const k = `${Math.floor(y.lat / 0.01)}_${Math.floor(y.lon / 0.01)}`; if (!izgara.has(k)) izgara.set(k, []); izgara.get(k).push(y); }
    return [r, izgara];
  });
  return (y) => {
    if (y.kat === 'otopark' || y.kat === 'sokak' || y.kat === 'tuvalet') return null;
    const ad = duzle(y.ad).replace(/[^a-z0-9]+/g, ' ').trim();
    for (const [r, izgara] of kural) if (r.ad.test(ad)) {
      const kesin = r.kesin?.test(ad), enCok = kesin ? 400 : r.m;
      const a = Math.floor(y.lat / 0.01), b = Math.floor(y.lon / 0.01);
      for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const x of izgara.get(`${a + i}_${b + k}`) || [])
        if (Math.hypot((x.lat - y.lat) * 111_200, (x.lon - y.lon) * 85_000) < enCok) return 'ayni';
      return kesin ? 'yok' : null;
    }
    return null;
  };
}
