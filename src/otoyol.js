// Ücretli yollar: çizgiler OpenStreetMap'ten (her gün), ücretler public/tarife.json dosyasından (Karayolları'nın resmî tarifesi) gelir.

/** OpenStreetMap yolunun hangi tarife kesimine girdiği. Kesim sınırları gişelerin yeridir. */
export function kesim(t, lat, lon) {
  if (t.highway !== 'motorway' || t.toll !== 'yes') return null;
  const ad = t.name || '';
  switch ((t.ref || '').split(';')[0].replace(/\s/g, '')) {
    case 'O-3': return 'avrupa';
    case 'O-4': return 'anadolu';
    case 'O-5': return lat > 40.26 ? 'gebzebursa' : 'bursaizmir';
    case 'O-6': return lat > 40.0 && lat < 41.05 && lon < 27.3 ? 'malkara' : null;
    case 'O-7': return lon < 28.75 ? 'kmoavrupa' : lon < 29.36 ? 'kuzeycevre' : 'kmoanadolu';
    case 'O-21': return lat > 38.1 ? 'ankaranigde' : 'nigdemersin';
    case 'O-31': return /denizli/i.test(ad) || lon > 27.87 ? 'aydindenizli' : 'izmiraydin';
    case 'O-32': return 'izmircesme';
    case 'O-33': return 'candarli';
    case 'O-51': return lon < 34.5 ? 'kizkalesi' : 'nigdemersin';
    case 'O-52': return lon < 37.38 ? 'adanagaziantep' : 'gaziantepurfa';
    case 'O-53': return 'adanagaziantep';
    default: return null;
  }
}
/** Çizgiyi sadeleştirir (Douglas–Peucker), harita uzaktan bakınca aynı görünür. */
export function sadelestir(c, e = 0.0003) {
  if (c.length < 3) return c;
  const [ax, ay] = c[0], [bx, by] = c.at(-1), dx = bx - ax, dy = by - ay, u = Math.hypot(dx, dy) || 1e-9;
  let en = 0, no = 0;
  for (let i = 1; i < c.length - 1; i++) {
    const [x, y] = c[i], m = Math.hypot(bx - ax, by - ay) < 1e-9 ? Math.hypot(x - ax, y - ay) : Math.abs(dy * x - dx * y + bx * ay - by * ax) / u;
    if (m > en) { en = m; no = i; }
  }
  return en > e ? [...sadelestir(c.slice(0, no + 1), e).slice(0, -1), ...sadelestir(c.slice(no), e)] : [c[0], c.at(-1)];
}
/** Bugün geçerli tarife: başlangıcı gelmiş olanların en yenisi. */
export const gecerliTarife = (g, gun) => g.tarife.filter((t) => t.gecerli <= gun).sort((a, b) => b.gecerli.localeCompare(a.gecerli))[0] || g.tarife[0];
/** Beklenen zam günü geldi ama tarife o günden sonra kontrol edilmediyse ücret eski olabilir. */
export const zamBekleniyor = (veri, gun) => !!veri.beklenen && gun >= veri.beklenen && veri.kontrol < veri.beklenen;
export const paraYaz = (n) => n.toLocaleString('tr-TR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' TL';
