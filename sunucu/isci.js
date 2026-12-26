// Buralarda ortak bildirimleri: "Eksik yer ekle" ve "Kapanmış". Cloudflare Worker + D1 (bağlantı adı: DB).
// IP adresi saklanmaz; yalnızca aynı yer için aynı bağlantıdan gelen tekrarları ayırt eden, geri çevrilemeyen bir özet tutulur.
const KATLAR = new Set(['restoran', 'tatli', 'kafe', 'firin', 'kuafor', 'nalbur', 'magaza', 'market', 'eczane', 'yakit', 'sarj', 'tuvalet']);
const KARO = 0.04, GUN = 864e5, OMUR = 365 * GUN;
const KOTU = /(^|\s)(amk|aq|amına|amina|orospu|orosbu|piç|pic|sikeyim|siktir|sik|yarrak|yarak|göt|got|ibne|kahpe|pezevenk|gavat|porno|escort|eskort|bahis|casino|kumar)(\s|$)/i;
const izinli = (o) => o === 'https://bilgin88.github.io' || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o || '');
const karoAdi = (y, x) => `${Math.floor(y / KARO + 1e-9)}_${Math.floor(x / KARO + 1e-9)}`;
const turkiye = (y, x) => Number.isFinite(y) && Number.isFinite(x) && y > 35.7 && y < 42.3 && x > 25.5 && x < 45;
const oz = (t) => t.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
let tuz;

async function ozet(env, metin) {
  tuz ??= (await env.DB.prepare("SELECT deger FROM ayar WHERE ad = 'tuz'").first('deger'));
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tuz + '|' + metin));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** Bir bağlantının günlük bildirim sınırı */
async function sinirda(env, ip, tur, enCok) {
  const gun = Math.floor(Date.now() / GUN), a = tur + (await ozet(env, gun + ip));
  const n = await env.DB.prepare('INSERT INTO sinir VALUES (?1, 1, ?2) ON CONFLICT (anahtar) DO UPDATE SET n = n + 1 RETURNING n').bind(a, gun).first('n');
  if (Math.random() < 0.02) await env.DB.batch([env.DB.prepare('DELETE FROM sinir WHERE gun < ?1').bind(gun - 1), env.DB.prepare('DELETE FROM bildirim WHERE zaman < ?1').bind(Date.now() - OMUR), env.DB.prepare('DELETE FROM tavsiye WHERE zaman < ?1').bind(Date.now() - OMUR)]);
  return n > enCok;
}

async function alan(env, karolar) {
  const k = [...new Set(karolar.split(','))].filter((a) => /^\d{3,4}_\d{3,4}$/.test(a)).slice(0, 60);
  if (!k.length) return { yerler: [], bildirim: {}, tavsiye: {} };
  const s = k.map((_, i) => '?' + (i + 1)).join(',');
  const [y, b, t] = await env.DB.batch([
    env.DB.prepare(`SELECT id, ad, kat, lat, lon, adres, zaman FROM yer WHERE karo IN (${s}) AND gizli = 0 LIMIT 2000`).bind(...k),
    env.DB.prepare(`SELECT yer, COUNT(DISTINCT CASE WHEN kapandi = 1 THEN ip END) AS k, COUNT(DISTINCT CASE WHEN kapandi = 0 THEN ip END) AS v FROM bildirim WHERE karo IN (${s}) GROUP BY yer LIMIT 5000`).bind(...k),
    env.DB.prepare(`SELECT yer, COUNT(DISTINCT ip) AS n FROM tavsiye WHERE karo IN (${s}) GROUP BY yer LIMIT 5000`).bind(...k)
  ]);
  return { yerler: y.results.map(({ adres, ...r }) => (adres ? { ...r, adres } : r)), bildirim: Object.fromEntries(b.results.map((r) => [r.yer, [r.k, r.v]])), tavsiye: Object.fromEntries(t.results.map((r) => [r.yer, r.n])) };
}

async function bildir(env, ip, g) {
  if (!/^[nwrouz][\w-]{1,60}$/.test(g.yer || '') || !/^[\w-]{16,64}$/.test(g.cihaz || '') || !turkiye(g.lat, g.lon) || ![0, 1, null].includes(g.kapandi)) return [400, 'Eksik bilgi'];
  if (await sinirda(env, ip, 'b', 60)) return [429, 'Bugünlük bildirim sınırına ulaştın'];
  if (g.kapandi === null) await env.DB.prepare('DELETE FROM bildirim WHERE yer = ?1 AND cihaz = ?2').bind(g.yer, g.cihaz).run();
  else await env.DB.prepare('INSERT INTO bildirim VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (yer, cihaz) DO UPDATE SET kapandi = ?5, ip = ?3, zaman = ?6')
    .bind(g.yer, g.cihaz, await ozet(env, g.yer + ip), karoAdi(g.lat, g.lon), g.kapandi, Date.now()).run();
  const r = await env.DB.prepare('SELECT COUNT(DISTINCT CASE WHEN kapandi = 1 THEN ip END) AS k, COUNT(DISTINCT CASE WHEN kapandi = 0 THEN ip END) AS v FROM bildirim WHERE yer = ?1').bind(g.yer).first();
  return [200, { sayi: [r.k, r.v] }];
}

/** Tavsiye: aynı bağlantıdan gelenler bir sayılır, tavsiye bir yıl geçerlidir. */
async function tavsiyeEt(env, ip, g) {
  if (!/^[nwrouz][\w-]{1,60}$/.test(g.yer || '') || !/^[\w-]{16,64}$/.test(g.cihaz || '') || !turkiye(g.lat, g.lon) || typeof g.tavsiye !== 'boolean') return [400, 'Eksik bilgi'];
  if (await sinirda(env, ip, 't', 30)) return [429, 'Bugünlük tavsiye sınırına ulaştın'];
  if (!g.tavsiye) await env.DB.prepare('DELETE FROM tavsiye WHERE yer = ?1 AND cihaz = ?2').bind(g.yer, g.cihaz).run();
  else await env.DB.prepare('INSERT INTO tavsiye VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (yer, cihaz) DO UPDATE SET ip = ?3, zaman = ?5').bind(g.yer, g.cihaz, await ozet(env, g.yer + ip), karoAdi(g.lat, g.lon), Date.now()).run();
  return [200, { sayi: await env.DB.prepare('SELECT COUNT(DISTINCT ip) AS n FROM tavsiye WHERE yer = ?1').bind(g.yer).first('n') }];
}

async function ekle(env, ip, g) {
  const temiz = (t, n) => String(t || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const ad = temiz(g.ad, 60), adres = temiz(g.adres, 100), hepsi = ad + ' ' + adres;
  if (ad.length < 2 || !/\p{L}/u.test(ad)) return [400, 'Dükkanın adını yaz'];
  if (!KATLAR.has(g.kat)) return [400, 'Bir tür seç'];
  if (!turkiye(g.lat, g.lon)) return [400, 'Konum Türkiye dışında görünüyor'];
  if (/https?:|www\.|@|\d{7,}/i.test(hepsi) || KOTU.test(hepsi)) return [400, 'Ad ya da adres uygun değil. Telefon, bağlantı ve kaba söz yazılamaz'];
  // Aynı yer daha önce eklendiyse yenisi açılmaz.
  const o = oz(ad), y = +g.lat.toFixed(5), x = +g.lon.toFixed(5);
  const var_ = await env.DB.prepare('SELECT id, ad, kat, lat, lon, zaman FROM yer WHERE oz = ?1 AND karo IN (?2, ?3, ?4, ?5) AND gizli = 0 AND abs(lat - ?6) < 0.0015 AND abs(lon - ?7) < 0.002 LIMIT 1')
    .bind(o, karoAdi(y - 0.0015, x - 0.002), karoAdi(y - 0.0015, x + 0.002), karoAdi(y + 0.0015, x - 0.002), karoAdi(y + 0.0015, x + 0.002), y, x).first();
  if (var_) return [200, { yer: var_, vardi: true }];
  if (await sinirda(env, ip, 'e', 15)) return [429, 'Bugünlük ekleme sınırına ulaştın'];
  const yer = { id: 'u' + crypto.randomUUID().replaceAll('-', '').slice(0, 16), ad, kat: g.kat, lat: y, lon: x, zaman: Date.now(), ...(adres && { adres }) };
  await env.DB.prepare('INSERT INTO yer (id, ad, oz, kat, lat, lon, karo, adres, ip, zaman) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)').bind(yer.id, ad, o, g.kat, y, x, karoAdi(y, x), adres || null, await ozet(env, yer.id + ip), yer.zaman).run();
  return [200, { yer }];
}

const ISLER = { '/ekle': ekle, '/bildir': bildir, '/tavsiye': tavsiyeEt };

export default {
  async fetch(istek, env) {
    const o = istek.headers.get('Origin'), u = new URL(istek.url);
    const bas = { 'Access-Control-Allow-Origin': izinli(o) ? o : 'https://bilgin88.github.io', Vary: 'Origin', 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' };
    const yanit = (d, kod = 200, ek = {}) => new Response(JSON.stringify(d), { status: kod, headers: { ...bas, ...ek } });
    if (istek.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...bas, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    try {
      if (istek.method === 'GET' && u.pathname === '/alan') return yanit(await alan(env, (u.searchParams.get('k') || '').slice(0, 800)), 200, { 'Cache-Control': 'public, max-age=30' });
      if (istek.method === 'POST' && ISLER[u.pathname]) {
        if (!izinli(o)) return yanit({ hata: 'İzin yok' }, 403);
        const metin = await istek.text();
        if (metin.length > 2000) return yanit({ hata: 'Çok uzun' }, 413);
        let g; try { g = JSON.parse(metin); } catch { return yanit({ hata: 'Bozuk istek' }, 400); }
        if (!g || typeof g !== 'object') return yanit({ hata: 'Bozuk istek' }, 400);
        const [kod, d] = await ISLER[u.pathname](env, istek.headers.get('CF-Connecting-IP') || '-', g);
        return yanit(typeof d === 'string' ? { hata: d } : d, kod);
      }
      return yanit({ hata: 'Bulunamadı' }, 404);
    } catch (e) {
      console.error(e);
      return yanit({ hata: 'Sunucu şu an yanıt veremiyor' }, 503);
    }
  }
};
