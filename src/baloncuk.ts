import { KAT, type Kat } from './kategoriler';
import type { Durum } from './saat';

export const DURUM_RENK: Record<Durum, string> = { acik: '#0A7A44', kapaniyor: '#A34A00', kapali: '#B3261E', bilinmiyor: '#52627A', muhtemel: '#1F5F8B' };
export const baloncukAdi = (kat: Kat, durum: Durum, ad: string, kisa: string) =>
  'b' + JSON.stringify([kat, durum, ad.length > 24 ? ad.slice(0, 23).trimEnd() + '…' : ad, kisa]);

/** Haritadaki beyaz baloncuğu çizer: renkli simge, ad ve açık/kapalı bilgisi. */
export function baloncukCiz(kimlik: string, oran: number): ImageData | null {
  let v: [Kat, Durum, string, string];
  try { v = JSON.parse(kimlik.slice(1)); } catch { return null; }
  const [kat, durum, ad, kisa] = v, k = KAT[kat];
  if (!k) return null;
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  const F1 = '700 13.5px Figtree, system-ui, sans-serif', F2 = '600 12px Figtree, system-ui, sans-serif';
  g.font = F1; const w1 = g.measureText(ad).width;
  g.font = F2; const w2 = g.measureText(kisa).width;
  const P = 6, H = 42, W = Math.ceil(5 + 32 + 8 + Math.max(w1, w2) + 14);
  c.width = Math.ceil((W + P * 2) * oran); c.height = Math.ceil((H + P * 2 + 7) * oran);
  g.scale(oran, oran); g.translate(P, P - 2);
  g.shadowColor = 'rgba(16,35,63,.32)'; g.shadowBlur = 5 * oran; g.shadowOffsetY = 2 * oran;
  g.fillStyle = '#fff';
  g.beginPath(); g.roundRect(0, 0, W, H, 21);
  g.moveTo(W / 2 - 8, H - 1); g.lineTo(W / 2, H + 7); g.lineTo(W / 2 + 8, H - 1); g.closePath(); g.fill();
  g.shadowColor = 'transparent';
  g.fillStyle = k.renk; g.beginPath(); g.arc(21, 21, 16, 0, Math.PI * 2); g.fill();
  g.save(); g.translate(12, 12); g.scale(0.75, 0.75);
  g.strokeStyle = '#fff'; g.lineWidth = 2.1; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(k.ikon)); g.restore();
  g.textBaseline = 'alphabetic';
  g.font = F1; g.fillStyle = '#10233F'; g.fillText(ad, 45, 18);
  g.font = F2; g.fillStyle = DURUM_RENK[durum]; g.fillText(kisa, 45, 33);
  return g.getImageData(0, 0, c.width, c.height);
}
