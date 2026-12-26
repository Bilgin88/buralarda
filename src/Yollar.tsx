import type { ReactNode } from 'react';
import { gecerliTarife, paraYaz, zamBekleniyor } from './otoyol.js';
import { mesafe, type Nokta } from './veri';

export interface Gecis { id: string; ad: string; tur: 'kopru' | 'tunel' | 'otoyol'; kesim: string; tarife: { gecerli: string; ucret: (number | null)[] }[]; kaynak: string; konum?: [number, number]; not?: string }
export interface YolVerisi { kontrol: string; beklenen: string; resmi: string; gecisler: Gecis[] }
export type Cizgi = { k: string; c: [number, number][][] };
export const SINIFLAR = ['Otomobil', 'Minibüs, kamyonet, otobüs', '3 akslı araç', '4 ve 5 akslı araç', '6 ve üstü akslı araç', 'Motosiklet'];
export const TUR_RENK = { kopru: '#B4480A', tunel: '#B4480A', otoyol: '#B4480A' };
export const gunYaz = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(d);
const tarih = (g: string) => new Date(g + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Yolun bakılan noktaya en yakın yeri; liste buna göre sıralanır. */
export function yolNoktasi(g: Gecis, n: Nokta, cizgiler: Cizgi[]): { m: number; n: Nokta | null } {
  if (g.konum) { const k = { lat: g.konum[0], lon: g.konum[1] }; return { m: mesafe(n, k), n: k }; }
  let en = Infinity, yer: Nokta | null = null;
  for (const z of cizgiler) if (z.k === g.id) for (const p of z.c) for (const [lon, lat] of p) { const m = mesafe(n, { lat, lon }); if (m < en) { en = m; yer = { lat, lon }; } }
  return { m: en, n: yer };
}

export function YolPaneli({ veri, cizgiler, merkez, simdi, sinif, sinifSec, secili, sec, baslik }: {
  veri: YolVerisi | null; cizgiler: Cizgi[]; merkez: Nokta; simdi: Date; sinif: number; sinifSec: (n: number) => void; secili: string | null; sec: (id: string | null) => void; baslik: (t: string) => ReactNode;
}) {
  if (!veri) return <section className="kart liste-kart">{baslik('Ücretli yollar')}<p className="bos">Ücret listesi yüklenemedi. İnternetini kontrol edip sayfayı yenile.</p></section>;
  const gun = gunYaz(simdi), eski = zamBekleniyor(veri, gun);
  const uyari = eski && <p className="yol-uyari">{tarih(veri.beklenen)} tarihinde zam gelmiş olabilir. Yeni tarife henüz işlenmedi, <a href={veri.resmi} target="_blank" rel="noreferrer">resmî listeye bak</a>.</p>;
  const g = veri.gecisler.find((x) => x.id === secili);
  if (g) {
    const t = gecerliTarife(g, gun)!;
    return (
      <section key={g.id} className="kart liste-kart" aria-label={g.ad}>
        {baslik(g.ad)}
        <p className="aciklama">{g.kesim}</p>
        {uyari}
        <p className="yol-ucret"><b>{t.ucret[sinif] === null ? 'Giremez' : paraYaz(t.ucret[sinif]!)}</b><span>{SINIFLAR[sinif]}{g.tur === 'otoyol' ? ', baştan sona' : ', tek geçiş'}</span></p>
        {g.tur === 'otoyol' && <p className="aciklama">Arada bir gişeden girer ya da çıkarsan daha az ödersin. Gişe gişe ücretler resmî tabloda.</p>}
        {g.not && <p className="aciklama">{g.not}</p>}
        <table className="yol-tablo"><tbody>{t.ucret.map((u: number | null, i: number) => <tr key={i} className={i === sinif ? 'secili' : ''}><th scope="row">{SINIFLAR[i]}</th><td>{u === null ? 'Giremez' : paraYaz(u)}</td></tr>)}</tbody></table>
        <div className="dugmeler"><a className="ana" href={g.kaynak} target="_blank" rel="noreferrer">Resmî tablo</a><button onClick={() => sec(null)}>Tüm yollar</button></div>
        <p className="dipnot">{tarih(t.gecerli)} tarifesi, KDV dahil. Son kontrol {tarih(veri.kontrol)}.</p>
      </section>);
  }
  const l = veri.gecisler.map((x) => ({ x, m: yolNoktasi(x, merkez, cizgiler).m })).sort((a, b) => a.m - b.m);
  return (
    <section key="liste" className="kart liste-kart" aria-label="Ücretli yollar">
      {baslik('Ücretli yollar')}
      <div className="sekmeler">{([[0, 'Otomobil'], [1, 'Minibüs'], [5, 'Motosiklet']] as const).map(([n, ad]) => <button key={n} aria-pressed={sinif === n} onClick={() => sinifSec(n)}>{ad}</button>)}</div>
      {uyari}
      <ol className="liste yol-liste">{l.map(({ x, m }) => { const u = gecerliTarife(x, gun)!.ucret[sinif]; return (
        <li key={x.id}><button onClick={() => sec(x.id)}><span><b>{x.ad}</b><small>{x.kesim}{Number.isFinite(m) ? `, ${m < 1000 ? 'yakınında' : Math.round(m / 1000).toLocaleString('tr-TR') + ' km uzakta'}` : ''}</small></span><em>{u === null ? 'Giremez' : paraYaz(u)}</em></button></li>); })}</ol>
      <p className="dipnot">Otoyol ücretleri baştan sona gidiş içindir. Kaynak: <a href={veri.resmi} target="_blank" rel="noreferrer">Karayolları Genel Müdürlüğü</a>, son kontrol {tarih(veri.kontrol)}.</p>
    </section>);
}
