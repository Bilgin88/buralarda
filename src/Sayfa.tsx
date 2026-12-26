import { useEffect, useRef, useState, type ReactNode } from 'react';

type Boy = 'kucuk' | 'yarim' | 'tam';
const KUCUK = 104, UST = 84;
/** Panel açılırken kapladığı yer; harita kadrajını buna göre ayarlar. */
export const YARIM = 0.46;
const dar = () => window.innerWidth < 860;

/**
 * Telefonda parmakla aşağı yukarı çekilen panel. Üç boyu var: yalnızca başlık, yarım ve tam.
 * Bilgisayarda sağda duran sabit paneldir; tutamaç görünmez.
 */
export function Sayfa({ anahtar, kucult, children }: { anahtar: string; kucult: number; children: ReactNode }) {
  const kutu = useRef<HTMLElement>(null);
  const [boy, setBoy] = useState<Boy>('yarim');
  const [klavye, setKlavye] = useState(0);
  const [ekran, setEkran] = useState(() => window.innerHeight);
  // Başka bir yer ya da bölüm açılınca panel yeniden yarım boya gelir; harita elle kaydırılınca küçülür.
  const [son, setSon] = useState({ anahtar, kucult });
  if (son.anahtar !== anahtar || son.kucult !== kucult) { setSon({ anahtar, kucult }); setBoy(son.anahtar !== anahtar ? 'yarim' : 'kucuk'); }

  useEffect(() => {
    const v = window.visualViewport;
    const olc = () => { setEkran(window.innerHeight); const k = v ? window.innerHeight - v.height - v.offsetTop : 0; setKlavye(k > 120 && (v?.scale ?? 1) < 1.05 ? Math.round(k) : 0); };
    olc();
    window.addEventListener('resize', olc); v?.addEventListener('resize', olc); v?.addEventListener('scroll', olc);
    return () => { window.removeEventListener('resize', olc); v?.removeEventListener('resize', olc); v?.removeEventListener('scroll', olc); };
  }, []);
  const enCok = Math.max(160, ekran - klavye - UST);
  const boylar: Record<Boy, number> = { kucuk: KUCUK, yarim: Math.min(Math.round(ekran * YARIM), enCok), tam: enCok };
  const durum = useRef({ boy, boylar });
  durum.current = { boy, boylar };
  // Küçükken liste başa döner ki başlık görünsün.
  useEffect(() => { if (boy === 'kucuk') kutu.current?.querySelector('.kart')?.scrollTo({ top: 0 }); }, [boy]);

  useEffect(() => {
    const e = kutu.current;
    if (!e) return;
    let bas: { x: number; y: number; h: number; tutamac: boolean; kart: Element | null; t: number } | null = null, surukle = false, h = 0, sonY = 0, sonT = 0, hiz = 0;
    const basla = (o: TouchEvent) => {
      if (!dar() || o.touches.length !== 1) { bas = null; return; }
      const hedef = o.target as Element, t = o.touches[0];
      surukle = false; hiz = 0; sonY = t.clientY; sonT = o.timeStamp;
      bas = { x: t.clientX, y: t.clientY, h: e.offsetHeight, tutamac: !!hedef.closest('.tutamac, .baslik, .cephe'), kart: e.querySelector('.kart'), t: o.timeStamp };
    };
    const oynat = (o: TouchEvent) => {
      if (!bas) return;
      const t = o.touches[0], dy = t.clientY - bas.y, dx = t.clientX - bas.x;
      if (!surukle) {
        if (Math.abs(dy) < 4 && Math.abs(dx) < 4) return;
        const { boy: b } = durum.current;
        // Liste kendi içinde kayabiliyorsa önce o kayar; en üstteyken aşağı çekmek paneli indirir.
        const olur = Math.abs(dy) > Math.abs(dx) && (bas.tutamac || b === 'kucuk' || (dy > 0 ? (bas.kart?.scrollTop ?? 0) <= 0 : b !== 'tam'));
        if (!olur) { bas = null; return; }
        surukle = true; e.classList.add('surukleniyor');
      }
      if (o.cancelable) o.preventDefault();
      const gecen = o.timeStamp - sonT;
      if (gecen > 0) hiz = 0.6 * hiz + 0.4 * ((t.clientY - sonY) / gecen);
      sonY = t.clientY; sonT = o.timeStamp;
      h = Math.max(KUCUK, Math.min(durum.current.boylar.tam, bas.h - dy));
      e.style.setProperty('--sayfa', h + 'px');
    };
    const bitir = () => {
      if (!bas || !surukle) { bas = null; return; }
      const ilk = bas.h;
      bas = null; surukle = false; e.classList.remove('surukleniyor');
      const { boylar: l } = durum.current, sira: Boy[] = ['kucuk', 'yarim', 'tam'];
      // 45 pikselden uzun çekiş her zaman çekilen yöndeki boya götürür, geri zıplamaz.
      const yon = sira.filter((b) => (h > ilk + 45 ? l[b] > ilk + 4 : h < ilk - 45 ? l[b] < ilk - 4 : Math.abs(l[b] - ilk) <= 4));
      let yeni = (yon.length ? yon : sira).reduce((a, b) => (Math.abs(l[b] - h) < Math.abs(l[a] - h) ? b : a));
      // Hızlı fiske, bir sonraki boya götürür.
      if (hiz > 0.45) yeni = [...sira].reverse().find((b) => l[b] < h - 2) ?? 'kucuk';
      else if (hiz < -0.45) yeni = sira.find((b) => l[b] > h + 2) ?? 'tam';
      e.style.setProperty('--sayfa', l[yeni] + 'px');
      setBoy(yeni);
    };
    e.addEventListener('touchstart', basla, { passive: true });
    e.addEventListener('touchmove', oynat, { passive: false });
    e.addEventListener('touchend', bitir); e.addEventListener('touchcancel', bitir);
    return () => { e.removeEventListener('touchstart', basla); e.removeEventListener('touchmove', oynat); e.removeEventListener('touchend', bitir); e.removeEventListener('touchcancel', bitir); };
  }, []);

  return (
    <aside ref={kutu} className={'panel ' + boy} style={{ '--sayfa': boylar[boy] + 'px', '--klavye': klavye + 'px' } as React.CSSProperties}
      onClick={(o) => { if (boy === 'kucuk' && dar() && (o.target as Element).closest('.baslik h1, .kart-ic h1')) setBoy('yarim'); }}>
      <button className="tutamac" aria-expanded={boy !== 'kucuk'} aria-label={boy === 'kucuk' ? 'Paneli büyüt' : 'Paneli küçült, haritayı göster'} onClick={() => setBoy(boy === 'kucuk' ? 'yarim' : 'kucuk')}><i /></button>
      {children}
    </aside>
  );
}
