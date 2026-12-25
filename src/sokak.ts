import { mesafe, type IsparkYer, type Nokta } from './veri';

/** GeoJSON geometrisi; çizgi olmayanlar atlanır */
export interface Cizgi { type: string; coordinates?: unknown }

/** Haritanın sokak katmanından öğrenilen mahalle sokakları. Yalnızca haritada görülmüş bölge bilinir. */
interface Sokak { ad: string; cizgiler: Map<string, [number, number][]> }
const depo = new Map<string, Sokak>();

export function sokakEkle(ozellikler: { ad: string; geometri: Cizgi }[]) {
  for (const { ad, geometri: g } of ozellikler) {
    const l = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    for (const c of l as [number, number][][]) {
      if (c.length < 2) continue;
      // Aynı adlı sokak başka mahallede de olabilir; ad yaklaşık 1 km'lik kareyle birlikte tutulur.
      const k = `${ad}|${c[0][1].toFixed(2)}|${c[0][0].toFixed(2)}`;
      if (!depo.has(k)) depo.set(k, { ad, cizgiler: new Map() });
      depo.get(k)!.cizgiler.set(c[0].map((n) => n.toFixed(5)).join() + c.length, c);
    }
  }
}

function enYakinNokta(c: [number, number][], n: Nokta): Nokta {
  const kx = Math.cos((n.lat * Math.PI) / 180);
  let en = Infinity, s: Nokta = { lat: c[0][1], lon: c[0][0] };
  for (let i = 1; i < c.length; i++) {
    const ax = (c[i - 1][0] - n.lon) * kx, ay = c[i - 1][1] - n.lat, dx = (c[i][0] - c[i - 1][0]) * kx, dy = c[i][1] - c[i - 1][1];
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), x = ax + dx * t, y = ay + dy * t, d = x * x + y * y;
    if (d < en) { en = d; s = { lat: n.lat + y, lon: n.lon + x / kx }; }
  }
  return s;
}

export interface YakinSokak extends Nokta { id: string; ad: string; m: number }
/** En yakın mahalle sokakları. Yakınında yol üstü İSPARK bulunan (ücretli olabilecek) sokaklar alınmaz. */
export function yakinSokaklar(n: Nokta, ispark: IsparkYer[], enUzak = 700, kac = 8): YakinSokak[] {
  const yolUstu = ispark.filter((p) => /yol/i.test(p.tur) && mesafe(p, n) < enUzak + 500), ada = new Map<string, YakinSokak>();
  for (const s of depo.values()) for (const c of s.cizgiler.values()) {
    const p = enYakinNokta(c, n), m = mesafe(p, n);
    if (m > enUzak || (ada.get(s.ad)?.m ?? Infinity) <= m || yolUstu.some((i) => mesafe(i, p) < 150)) continue;
    ada.set(s.ad, { id: 's' + s.ad, ad: s.ad, lat: p.lat, lon: p.lon, m });
  }
  return [...ada.values()].sort((a, b) => a.m - b.m).slice(0, kac);
}
