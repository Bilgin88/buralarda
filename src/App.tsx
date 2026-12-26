import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DURUM_RENK, Harita, type Gorunum, type Hedef, type Numara } from './Harita';
import { duzle } from './ad';
import { aramaPuani, aramaSuz, kelimeler } from './ara';
import { Sayfa } from './Sayfa';
import { KAT, MENU, TUMU_IKON, YEMEKLER, mutfakListe, yerTuru, type Kat } from './kategoriler';
import { FAVORI_ESIGI, bekleyenleriGonder, bildir, bolgeFavorileri, tavsiyeGonder, herkesIcinKapali, ortakOku, ortakVar, yerEkle, type Sayi } from './ortak';
import { adOzu } from './ad';
import { googleKarti, googleVar } from './google';
import { ILLER } from './iller';
import { NOBET_YARICAP, nobetVakti, nobetciler } from './nobet';
import { yakinSokaklar } from './sokak';
import { oneriler } from './oneri';
import { SINIFLAR, YolPaneli, gunYaz, yolNoktasi, type Cizgi, type YolVerisi } from './Yollar';
import { gecerliTarife, paraYaz } from './otoyol.js';
import { saatYaz, yerSaati, type SaatBilgisi } from './saat';
import {
  aramaVerisi, canliGerek, canliVeri, depo, dogrulanmadi, ayYaz, isparkTarife, kacAy, yalnizArama, googleAra, googleYorum, hazirVeri, isletmeVar, isparkVeri, konumMu, mesafe, osmAdres, ortaKutu, tekrarsiz, uzaklariUnut, veriTarihi, yolTarifi, yuklendi, yuru, yuruKisa,
  type IsparkYer, type Kutu, type Nokta, type Yer
} from './veri';

type Mod = 'harita' | 'yakin' | 'park' | 'favori' | 'ekle' | 'yol';
type ParkSekme = 'ucretsiz' | 'ispark' | 'ozel';
interface Kart { y: Yer; s: SaatBilgisi }

/** Son konum yalnızca bu tarayıcıda ve yaklaşık 100 m'ye yuvarlanarak saklanır; açılışta 10-20 saniye beklememek içindir. */
interface SonKonum extends Nokta { z: number }
const sonKonum = () => { const s = depo.oku<SonKonum | null>('sonKonum', null); return konumMu(s) && Date.now() - s.z < 7 * 864e5 ? s : null; };
const acilisKonumu = () => (depo.oku('konum', false) && !location.hash ? sonKonum() : null);
/** Kişinin kendi gördükleri. Ortak veritabanı kurulana kadar yalnızca bu cihazda durur. */
type AcikOyu = { acik: boolean; z: number };
const MODA: Nokta = { lat: 40.9875, lon: 29.0268 };
/** Kişinin son 6 saatte gördüğü durum, kayıtlı ya da tahmini saatin önüne geçer. */
const NOBETCI_DEGIL: SaatBilgisi = { durum: 'kapali', kisa: 'Nöbet listesinde yok', uzun: 'Kapalı görünüyor, nöbet listesinde yok', aralik: [] };
const oyluSaat = (y: Yer, simdi: Date, oylar: Record<string, AcikOyu>, nobet: Nokta[] = []): SaatBilgisi => {
  let s = yerSaati(y, simdi);
  // Bölgenin nöbet listesi elimizdeyse listede olmayan eczane kapalı sayılır; liste eksik olabildiği için kesin konuşulmaz.
  if (y.kat === 'eczane' && s.durum === 'bilinmiyor' && nobetVakti(simdi) && nobet.some((n) => mesafe(n, y) < NOBET_YARICAP * 0.6)) s = NOBETCI_DEGIL;
  // Var olduğu doğrulanmamış yere "muhtemelen açık" denmez.
  if (dogrulanmadi(y) && s.durum === 'muhtemel') s = { durum: 'bilinmiyor', kisa: 'Doğrulanmadı', uzun: 'Açık olup olmadığı bilinmiyor', aralik: [] };
  const o = oylar[y.id];
  if (!o || simdi.getTime() - o.z > 6 * 36e5) return s;
  const uzun = `${o.acik ? 'Açık' : 'Kapalı'}, sen ${saatYaz(new Date(o.z))} itibarıyla işaretledin`;
  return { ...s, durum: o.acik ? 'acik' : 'kapali', kisa: o.acik ? 'Açık (sen gördün)' : 'Kapalı (sen gördün)', uzun, zincir: undefined };
};
const ARANIYOR = 'Konumun aranıyor, 20 saniye sürebilir…';
const YENILENIYOR = 'Son bilinen konumun gösteriliyor, yenisi aranıyor…';
const kucuk = (t: string) => t.toLocaleLowerCase('tr');
const Ikon = ({ yol, renk = '#fff', boy = 20 }: { yol: string; renk?: string; boy?: number }) => (
  <svg width={boy} height={boy} viewBox="0 0 24 24" fill="none" stroke={renk} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={yol} /></svg>
);
const Logo = () => (
  <div className="logo"><span><Ikon yol="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM9 10.5c1.7 1.8 4.3 1.8 6 0" renk="#10233F" boy={24} /></span>Buralarda</div>
);

function Cephe({ kat }: { kat: Kat }) {
  const { renk, ikon } = KAT[kat];
  return (
    <svg className="cephe" viewBox="0 0 360 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="360" height="210" fill="#CFEBF5" /><circle cx="318" cy="34" r="15" fill="#FFCB3D" />
      <path d="M0 78h34V52h40v26h20v110H0zM276 92h30V62h54v126h-84z" fill="#B7DCEB" />
      <rect y="186" width="360" height="24" fill="#E3E9EE" /><rect x="62" y="34" width="236" height="152" rx="6" fill="#FFF6E3" />
      <rect x="78" y="46" width="204" height="30" rx="6" fill={renk} />
      <path d="M94 61h172" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeDasharray="34 9 58 9 20 9" />
      <rect x="78" y="100" width="112" height="70" rx="4" fill="#8CC9DE" /><rect x="206" y="100" width="70" height="86" rx="4" fill="#10233F" /><rect x="214" y="108" width="54" height="52" rx="3" fill="#FFE39A" />
      <path d="M66 84h228l12 26H54z" fill="#fff" />
      <path d="M66 84h28.500l-9 26H54zM123 84h28.500l-3 26H117zM180 84h28.500l3 26H180zM237 84h28.500l9 26H243z" fill={renk} />
      <circle cx="134" cy="138" r="26" fill="#fff" />
      <g transform="translate(116 120) scale(1.5)" fill="none" stroke={renk} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ikon} /></g>
      <path d="M40 186v-22M322 186v-22" stroke="#7A4A2B" strokeWidth="5" /><circle cx="40" cy="154" r="17" fill="#69b872" /><circle cx="322" cy="154" r="17" fill="#69b872" />
    </svg>
  );
}

export function App() {
  const [yerler, setYerler] = useState<Map<string, Yer>>(new Map());
  const [yukleniyor, setYukleniyor] = useState(true);
  const [mesaj, setMesaj] = useState('');
  const [veriHatasi, setVeriHatasi] = useState(false);
  const [simdi, setSimdi] = useState(() => new Date());
  const [mod, setMod] = useState<Mod>('harita');
  const [kat, setKat] = useState<Kat | 'tumu'>('tumu');
  const [ara, setAra] = useState('');
  const [aramaTur, setAramaTur] = useState<{ durum: 'yok' | 'suruyor' | 'bitti' | 'hata'; no: number }>({ durum: 'yok', no: 0 });
  const [acikOlan, setAcikOlan] = useState(false);
  const [gece, setGece] = useState(() => depo.oku('gece', false));
  const [secId, setSecId] = useState<string | null>(null);
  const [konum, setKonum] = useState<Nokta | null>(null);
  const [konumAcik, setKonumAcik] = useState(false);
  const [izinYardim, setIzinYardim] = useState(false);
  const [gor, setGor] = useState<Gorunum | null>(null);
  // Konum kapalıyken "en yakın" bu noktaya göre sıralanır. Haritanın kendi kaymaları noktayı değiştirmez, yalnızca kullanıcı değiştirir.
  const [odak, setOdak] = useState<Nokta>(() => acilisKonumu() || MODA);
  /** Liste kişinin konumuna göre değil, haritada baktığı bölgeye göre mi? */
  const [bolgeMod, setBolgeMod] = useState(false);
  /** Liste açıkken harita elle kaydırıldı; harita artık kendiliğinden yer değiştirmez. */
  const [elleGezdi, setElleGezdi] = useState(false);
  const [kucult, setKucult] = useState(0), [kadrajNo, setKadrajNo] = useState(0);
  const listede = useRef(false);
  const hareket = useCallback((g: Gorunum) => { setGor(g); if (g.elle) { setOdak(g.merkez); if (listede.current) { setBolgeMod(true); setElleGezdi(true); } } }, []);
  const surukle = useCallback(() => { setKucult((n) => n + 1); setOneriNo(null); }, []);
  const [hedef, setHedef] = useState<Hedef>(() => { const n = acilisKonumu() || MODA; return { lat: n.lat, lon: n.lon, zoom: 16, sira: 0 }; });
  const [karsila, setKarsila] = useState(() => !depo.oku('tanitildi', false));
  const [acikOylari, setAcikOylari] = useState<Record<string, AcikOyu>>(() => depo.oku('acikOylari', {}));
  /** Kişinin "kapanmış" dediği yerler. Ortak veritabanı kurulana kadar yalnızca bu cihazda gizlenir. */
  const [kapandi, setKapandi] = useState<string[]>(() => depo.oku('kapandi', []));
  const [yerinde, setYerinde] = useState<string[]>(() => depo.oku('yerinde', []));
  /** Herkesin bildirimleri: yer → [kapanmış diyen, hâlâ yerinde diyen] */
  const [ortak, setOrtak] = useState<Record<string, Sayi>>({});
  /** Yer → kaç farklı kişi tavsiye etti */
  const [tavsiye, setTavsiye] = useState<Record<string, number>>({});
  const [tavsiyem, setTavsiyem] = useState<string[]>(() => depo.oku('tavsiyem', []));
  const [begenilen, setBegenilen] = useState(false);
  const tavsiyeEt = async (y: Yer) => {
    const ver = !tavsiyem.includes(y.id), yaz = (v: boolean) => setTavsiyem((e) => { const l = e.filter((x) => x !== y.id); if (v) l.push(y.id); depo.yaz('tavsiyem', l); return l; });
    yaz(ver);
    try { const n = await tavsiyeGonder(y, ver); setTavsiye((e) => ({ ...e, [y.id]: n })); }
    catch (e) { yaz(!ver); setMesaj(e instanceof TypeError || (e as Error).name === 'TimeoutError' ? 'Tavsiyen gönderilemedi. İnternetini kontrol et.' : (e as Error).message); }
  };
  const [isaret, setIsaret] = useState<Nokta | null>(null);
  const durumBildir = (y: Yer, durum: 'kapandi' | 'yerinde') => {
    const benim = durum === 'kapandi' ? kapandi : yerinde, geri = benim.includes(y.id);
    const yeniK = kapandi.filter((x) => x !== y.id), yeniY = yerinde.filter((x) => x !== y.id);
    if (!geri) (durum === 'kapandi' ? yeniK : yeniY).push(y.id);
    setKapandi(yeniK); depo.yaz('kapandi', yeniK); setYerinde(yeniY); depo.yaz('yerinde', yeniY);
    void bildir({ yer: y.id, lat: y.lat, lon: y.lon, kapandi: geri ? null : durum === 'kapandi' ? 1 : 0 }).then((s) => { if (s) setOrtak((e) => ({ ...e, [y.id]: s })); });
  };
  const [parkOylari, setParkOylari] = useState<Record<string, 'no' | 'yes'>>(() => depo.oku('parkOylari', {}));
  const [nobetMerkez, setNobetMerkez] = useState<Nokta[]>([]);
  const [iller, setIller] = useState(false);
  const [ilAra, setIlAra] = useState('');
  // Kaydedilen yer başka ilde olsa da listelenebilsin diye kaydın kendisi saklanır.
  const [favori, setFavori] = useState<Yer[]>(() => depo.oku<(Yer | string)[]>('favori', []).filter((y): y is Yer => konumMu(y) && !!(y as Yer).ad && !!KAT[(y as Yer).kat]));
  const [oneriNo, setOneriNo] = useState<number | null>(null);
  const [parkSekme, setParkSekme] = useState<ParkSekme>('ucretsiz');
  const [ispark, setIspark] = useState<Awaited<ReturnType<typeof isparkVeri>>>(null);
  const [parkSec, setParkSec] = useState<string | null>(null);
  const [araba, setAraba] = useState<Nokta | null>(() => { const n = depo.oku<Nokta | null>('araba', null); return konumMu(n) ? n : null; });

  const git = useCallback((n: Nokta, zoom?: number) => setHedef((h) => ({ lat: n.lat, lon: n.lon, zoom, sira: h.sira + 1 })), []);
  const ekle = useCallback((liste: Yer[]) => setYerler((e) => {
    if (liste.every((y) => e.get(y.id) === y)) return e; // değişen bir şey yoksa hiçbir şey yeniden hesaplanmaz
    let m = new Map(e);
    for (const y of liste) m.set(y.id, y);
    if (m.size > 30_000 && gorRef.current) { const kalsin = uzaklariUnut(gorRef.current.merkez); m = new Map([...m].filter(([, y]) => kalsin(y))); }
    return m;
  }), []);
  const ortakAl = useCallback(async (n: Nokta, halka: number) => {
    const s = await ortakOku(n, halka);
    if (!s) return;
    if (s.yerler.length) ekle(s.yerler);
    if (Object.keys(s.tavsiye).length) setTavsiye((e) => ({ ...e, ...s.tavsiye }));
    if (Object.keys(s.bildirim).length) setOrtak((e) => ({ ...e, ...s.bildirim }));
  }, [ekle]);
  useEffect(() => { void bekleyenleriGonder(); }, []);
  const gorRef = useRef<Gorunum | null>(null);
  gorRef.current = gor;

  const konumRef = useRef<Nokta | null>(null);
  konumRef.current = konum;
  const oneriBekliyor = useRef<Kutu | null>(null);
  const bolgeYukle = useCallback(async (kutu: Kutu) => {
    setYukleniyor(true); setMesaj(''); setVeriHatasi(false);
    try {
      ekle(await hazirVeri(kutu));
      if (canliGerek(kutu)) {
        // İşletme dosyası varsa ekran beklemez; OpenStreetMap ayrıntısı (saatler, park) arkadan gelir.
        if (isletmeVar({ lat: (kutu[0] + kutu[2]) / 2, lon: (kutu[1] + kutu[3]) / 2 })) canliVeri(kutu).then(ekle, () => {});
        else ekle(await canliVeri(kutu));
      }
      if (oneriBekliyor.current && (yuklendi(oneriBekliyor.current) || (konumRef.current && isletmeVar(konumRef.current)))) { oneriBekliyor.current = null; setOneriNo(0); }
      return true;
    } catch (e) {
      // İşletmeler zaten ekrandaysa yalnızca ek ayrıntı gelmemiştir; kişiyi hata yazısıyla durdurmayız.
      if (isletmeVar({ lat: (kutu[0] + kutu[2]) / 2, lon: (kutu[1] + kutu[3]) / 2 })) return true;
      setMesaj((e as Error).message); setVeriHatasi(true);
      return false;
    } finally {
      setYukleniyor(false);
    }
  }, [ekle]);
  const cevre = (n: Nokta, y = 0.009): Kutu => [n.lat - y, n.lon - y * 1.3, n.lat + y, n.lon + y * 1.3];

  useEffect(() => {
    (async () => {
      const paylasilan = /^#yer=([nwr]\d+|[et]-?\d+|o[\da-f-]+|[uz][\w-]+)(?:&k=([\d.]+),([\d.]+))?$/.exec(location.hash);
      const verilen = paylasilan?.[2] ? { lat: +paylasilan[2], lon: +paylasilan[3] } : null, ilk = konumMu(verilen) ? verilen : null;
      if (ilk) { git(ilk, 17); setOdak(ilk); }
      await bolgeYukle(cevre(ilk || acilisKonumu() || MODA, 0.004));
      if (paylasilan) { setSecId(paylasilan[1]); setKarsila(false); }
    })();
    const t = setInterval(() => setSimdi(new Date()), 30_000);
    return () => clearInterval(t);
  }, []); // eslint-disable-line

  const konumTuru = useRef(0);
  const konumAl = useCallback((oner: boolean, kendiliginden = false) => {
    setKarsila(false); depo.yaz('tanitildi', true);
    if (!navigator.geolocation) { setMesaj('Bu tarayıcı konum paylaşımını desteklemiyor.'); return; }
    setVeriHatasi(false); setOneriNo(null); setMesaj(ARANIYOR); setKonumAcik(true); depo.yaz('konum', true);
    const tur = ++konumTuru.current;
    let bulundu = false;
    const uygula = async (k: Nokta) => {
      setKonum(k); konumRef.current = k;
      oneriBekliyor.current = oner ? cevre(k) : null; // veri sonradan gelse de öneri açılır
      const tamam = await bolgeYukle(cevre(k)); // veri gelmediyse "yer yok" denmez, hata ve yeniden dene düğmesi görünür
      if (tamam) void hazirVeri(cevre(k, 0.023)).then(ekle);
      return tamam;
    };
    // Tarayıcının konumu bulması 20 saniyeyi bulabilir; o sırada son bilinen bölge gösterilir.
    const son = sonKonum();
    if (son) {
      const k = { lat: son.lat, lon: son.lon };
      git(k, 16.5);
      void uygula(k).then((t) => { if (t && !bulundu && tur === konumTuru.current) setMesaj(YENILENIYOR); });
    }
    const geldi = async (p: GeolocationPosition) => {
      if (tur !== konumTuru.current) return; // bu arada konum kapatıldı
      const k = { lat: p.coords.latitude, lon: p.coords.longitude };
      depo.yaz('sonKonum', { lat: +k.lat.toFixed(3), lon: +k.lon.toFixed(3), z: Date.now() });
      const uyari = p.coords.accuracy > 1000 ? `Konumun yaklaşık bulundu, ${Math.round(p.coords.accuracy / 1000)} km kadar yanılabilir.` : '';
      setIzinYardim(false);
      const ilk = !bulundu, oncekiyeYakin = !!konumRef.current && mesafe(konumRef.current, k) < 300;
      bulundu = true;
      // Yeri belirgin değişmediyse harita zıplamaz, açık öneri değişmez; yalnızca mavi nokta düzelir.
      if (oncekiyeYakin) { setKonum(k); konumRef.current = k; if (ilk) setMesaj(uyari); return; }
      setMesaj(''); setOneriNo(null); git(k, 16.5);
      if (await uygula(k) && uyari) setMesaj(uyari);
    };
    // Önce telefonun son bildiği yaklaşık konum gösterilir, ardından GPS ile kesinleşir.
    navigator.geolocation.getCurrentPosition((p) => { if (p.coords.accuracy < 3000) void geldi(p); }, () => {}, { maximumAge: 300_000, timeout: 15_000 });
    navigator.geolocation.getCurrentPosition((p) => void geldi(p), (h) => {
      if (bulundu || tur !== konumTuru.current) return;
      if (h.code !== 1 && son) { setMesaj('Yeni konumun bulunamadı, son bilinen bölgen gösteriliyor.'); return; }
      konumTuru.current++; // sürmekte olan "yenisi aranıyor" adımı artık ekrana yazmasın
      setKonum(null); setOneriNo(null); setKonumAcik(false); depo.yaz('konum', false);
      if (h.code === 1) { setMesaj(''); if (!kendiliginden) setIzinYardim(true); } else setMesaj('Konumun bulunamadı. Haritada elle gezinebilirsin.');
    }, { enableHighAccuracy: true, timeout: 40_000, maximumAge: 10_000 });
  }, [bolgeYukle, ekle, git]);

  const konumKapat = () => {
    konumTuru.current++; oneriBekliyor.current = null;
    if (konum) setOdak(konum);
    setKonum(null); setKonumAcik(false); setOneriNo(null); setMesaj(''); depo.yaz('konum', false); depo.yaz('sonKonum', null);
  };
  // Geçen sefer konumu açık bırakan kişi için konum açılışta kendiliğinden gelir.
  useEffect(() => { if (depo.oku('konum', false) && !location.hash) konumAl(true, true); }, []); // eslint-disable-line
  // Kişi izni tarayıcı ayarından verirse sayfayı yenilemesi gerekmez.
  useEffect(() => {
    if (!izinYardim || !navigator.permissions) return;
    let p: PermissionStatus | undefined;
    const f = () => { if (p?.state === 'granted') { setIzinYardim(false); konumAl(true); } };
    navigator.permissions.query({ name: 'geolocation' }).then((x) => { p = x; x.onchange = f; }, () => {});
    return () => { if (p) p.onchange = null; };
  }, [izinYardim, konumAl]);

  // Nöbetçi eczaneler: gece, pazar günü ya da eczane arandığında bölgenin listesi alınır.
  const eczaneIsteniyor = kat === 'eczane' || /eczane|nobet/.test(duzle(ara));
  const nobetYeri = konum || gor?.merkez;
  useEffect(() => {
    if (!nobetYeri || !(eczaneIsteniyor || nobetVakti(simdi))) return;
    let dur = false;
    for (const n of [konum, gor && gor.zoom > 11 ? gor.merkez : null]) if (n) void nobetciler(n).then((s) => {
      if (dur || !s) return;
      ekle(s.yerler);
      setNobetMerkez((e) => (e.some((x) => x.lat === s.merkez.lat && x.lon === s.merkez.lon) ? e : [...e, s.merkez]));
    });
    return () => { dur = true; };
  }, [konum, gor, eczaneIsteniyor, simdi, ekle]); // eslint-disable-line

  // Harita gezdirildikçe hazır dosyalar kendiliğinden gelir, düğmeye basmak gerekmez.
  useEffect(() => {
    if (!gor || gor.zoom < 13.5) return;
    const { merkez: m, kutu: [g, b, k, d] } = gor;
    void hazirVeri([Math.max(g, m.lat - 0.03), Math.max(b, m.lon - 0.04), Math.min(k, m.lat + 0.03), Math.min(d, m.lon + 0.04)]).then((l) => { if (l.length) ekle(l); });
    void ortakAl(m, 1);
  }, [gor, ekle, simdi, ortakAl]); // simdi: ilk indirme sürerken yeni gelen dosyalar da yakalanır

  useEffect(() => {
    if (mod !== 'park') return;
    let dur = false;
    const cek = async () => { const v = await isparkVeri(); if (!dur && v) setIspark(v); };
    cek();
    const t = setInterval(cek, 60_000);
    return () => { dur = true; clearInterval(t); };
  }, [mod]);

  // Saat hesabı pahalı olduğundan dakikada bir değil, 30 saniyede bir ve yalnızca gereken yerler için yapılır.
  const tekil = useMemo(() => tekrarsiz([...yerler.values()]), [yerler]);
  const tumKartlar = useMemo<Kart[]>(() => {
    const l: Kart[] = [];
    for (const y of tekil) if (y.kat !== 'otopark' && y.kat !== 'sokak' && !kapandi.includes(y.id) && !herkesIcinKapali(y.id, ortak[y.id])) l.push({ y, s: oyluSaat(y, simdi, acikOylari, nobetMerkez) });
    return l;
  }, [tekil, simdi, acikOylari, nobetMerkez, kapandi, ortak]);

  // Harita, hızlı yazarken her harfte yeniden çizilmesin.
  const aranan = useDeferredValue(ara);
  // Konum gibi bilgi mesajları kendiliğinden kapanır; veri hatası, yeniden denenene kadar kalır.
  useEffect(() => {
    if (!mesaj || veriHatasi || mesaj === ARANIYOR || mesaj === YENILENIYOR) return;
    const t = setTimeout(() => setMesaj(''), 8000);
    return () => clearTimeout(t);
  }, [mesaj, veriHatasi]);

  const uygun = useMemo(() => {
    const k = kelimeler(aranan), l = k.length ? tumKartlar : tumKartlar.filter(({ y }) => !yalnizArama(y));
    return aramaSuz(l, (x) => x.y, k).filter(({ s }) => !acikOlan || s.durum === 'acik' || s.durum === 'kapaniyor' || s.durum === 'muhtemel');
  }, [tumKartlar, aranan, acikOlan]);
  // Her küçük kaydırmada yeniden sayılmasın diye merkez yaklaşık 5 km'lik adımlara yuvarlanır.
  const sayimLat = Math.round((gor?.merkez || MODA).lat * 20) / 20, sayimLon = Math.round((gor?.merkez || MODA).lon * 20) / 20;
  const sayilar = useMemo(() => {
    const m = new Map<string, number>();
    // Başka illerde yüklenmiş yerler sayıya karışmasın.
    for (const { y } of uygun) if (Math.abs(y.lat - sayimLat) < 0.12 && Math.abs(y.lon - sayimLon) < 0.16) {
      m.set(y.kat, (m.get(y.kat) || 0) + 1); m.set('tumu', (m.get('tumu') || 0) + 1);
    }
    return m;
  }, [uygun, sayimLat, sayimLon]);
  const gosterilen = useMemo(() => (kat === 'tumu' ? uygun : uygun.filter((k) => k.y.kat === kat)).filter((k) => !begenilen || tavsiye[k.y.id] > 0), [uygun, kat, begenilen, tavsiye]);
  const favoriler = useMemo(() => new Set(bolgeFavorileri(tumKartlar.filter((k) => tavsiye[k.y.id] > 0).map((k) => k.y), tavsiye).map((y) => y.id)), [tumKartlar, tavsiye]);

  const merkez = konum && !bolgeMod ? konum : odak;
  listede.current = mod === 'yakin' || mod === 'park';
  /** Uzaklık her zaman kişiye göre yazılır; konum kapalıysa haritanın ortasına göre. */
  const uzaklik = (y: Nokta) => mesafe(konum || merkez, y);
  const banaGore = () => { setBolgeMod(false); setElleGezdi(false); setSecId(null); setKadrajNo((n) => n + 1); if (konum) git(konum, 16); };
  /** Liste açılırken harita başka bir yere bakıyorsa o bölge listelenir. */
  const bakilanaGore = () => { setElleGezdi(false); if (mod === 'harita' && gor) setBolgeMod(!!konum && mesafe(gor.merkez, konum) > Math.max(700, 600 * 2 ** (16 - gor.zoom))); };
  const yakin = useMemo(() => {
    if (mod === 'favori') return favori.map((y) => ({ y, s: oyluSaat(y, simdi, acikOylari, nobetMerkez), m: mesafe(merkez, y) })).sort((a, b) => a.m - b.m);
    if (mod !== 'yakin') return [];
    const k = kelimeler(aranan);
    // Aramada kapalı yerler de gösterilir; kişi belli bir yeri arıyordur.
    if (k.length) return gosterilen.map((x) => ({ ...x, mm: mesafe(merkez, x.y) })).filter((x) => x.mm < 25_000)
      .map((x) => ({ ...x, m: uzaklik(x.y), sira: x.mm + ((aramaPuani(x.y, k) ?? 2) === 2 ? 3000 : 0) + (dogrulanmadi(x.y) ? 700 : 0) + (x.s.durum === 'kapali' ? 1500 : 0) }))
      .sort((a, b) => a.sira - b.sira).slice(0, 15);
    // Beğenilenler tavsiye sayısına göre dizilir; kapalı olan da görünür.
    if (begenilen) return gosterilen.map((k) => ({ ...k, mm: mesafe(merkez, k.y), m: uzaklik(k.y) })).filter((k) => k.mm < 5000).sort((a, b) => tavsiye[b.y.id] - tavsiye[a.y.id] || a.mm - b.mm).slice(0, 15);
    return gosterilen.filter((k) => k.s.durum !== 'kapali' && !(k.y.kat === 'eczane' && k.s.durum === 'bilinmiyor')).map((k) => ({ ...k, sira: mesafe(merkez, k.y) + GUVEN[k.s.durum], m: uzaklik(k.y) }))
      .sort((a, b) => a.sira - b.sira).slice(0, 15);
  }, [mod, gosterilen, aranan, favori, begenilen, tavsiye, konum, merkez.lat, merkez.lon]); // eslint-disable-line

  interface ParkSatir extends Nokta { id: string; ad: string; alt: string; sag: string; sagAlt: string; renk: string; not: string }
  const parklar = useMemo<ParkSatir[]>(() => {
    if (mod !== 'park') return [];
    const sirala = <T extends Nokta>(l: T[], en = 10) => l.map((x) => ({ x, m: mesafe(merkez, x) }))
      .sort((a, b) => a.m - b.m).filter((p, i) => p.m <= 2000 || i < 3).slice(0, en);
    if (parkSekme === 'ispark')
      return sirala<IsparkYer>(ispark?.parklar || []).map(({ x }) => ({
        id: x.id, ad: x.ad, lat: x.lat, lon: x.lon, alt: [x.tur && kucuk(x.tur).replace(/^./, (h) => h.toLocaleUpperCase('tr')), yuruKisa(uzaklik(x))].filter(Boolean).join(', '),
        sag: x.acik === false ? 'Kapalı' : x.bos === null ? 'Bilinmiyor' : x.bos === 0 ? 'Dolu' : `${x.bos} boş`,
        sagAlt: x.kapasite ? `${x.kapasite} araçlık` : '', renk: x.bos === 0 || x.acik === false ? '#7C8BA0' : '#1F4FB8',
        not: [x.ucretsizDk > 0 && `İlk ${x.ucretsizDk} dakika ücretsiz.`, x.saatler && `Çalışma saati: ${x.saatler}.`].filter(Boolean).join(' ')
      }));
    const l = [...yerler.values()].filter((y) => {
      if (y.kat === 'sokak') return parkSekme === 'ucretsiz' && y.ucret !== 'yes';
      return y.kat === 'otopark' && !kucuk(y.ad).includes('spark') && (parkSekme === 'ucretsiz' ? y.ucret === 'no' : y.ucret !== 'no');
    });
    // Ücretsiz olduğu bilinenler her zaman ücreti bilinmeyen sokaklardan önce gelir.
    if (parkSekme === 'ucretsiz') {
      // Ücretsiz olduğu bilinen yer öne geçer: ücreti kesin olmayan sokak, 700 m daha uzaktaymış gibi sıralanır.
      const sokak = (id: string, ad: string, n: Nokta, m: number, kayitli: boolean) => {
        const oy = parkOylari[id];
        return { sira: m + (oy === 'no' ? 0 : 700), satir: {
          id, ad, lat: n.lat, lon: n.lon, alt: `Sokak kenarı, ${yuruKisa(uzaklik(n))}`, sag: oy === 'no' ? 'Ücretsiz' : 'Ücretli kaydı yok', sagAlt: oy === 'no' ? 'sen işaretledin' : 'tabelaya bak',
          renk: oy === 'no' ? '#0A7A44' : '#E8743B',
          not: (kayitli ? 'Bu sokakta kenara park edilebildiği kayıtlı. ' : 'Mahalle sokağı. Park yasağı olup olmadığı kayıtlı değil. ') + 'Boş yer bilgisi yok; tabelaya, garaj ve bina girişlerine dikkat et.'
        } as ParkSatir };
      };
      const adlar = new Set<string>(), hepsi: { sira: number; satir: ParkSatir }[] = [];
      for (const { x, m } of sirala(l, 60)) {
        if (m > 2000 || parkOylari['s' + x.ad] === 'yes') continue;
        if (x.kat === 'sokak') { if (!adlar.has(x.ad)) { adlar.add(x.ad); hepsi.push(sokak('s' + x.ad, x.ad, x, m, true)); } } else hepsi.push({ sira: m + (x.musteri ? 3000 : 0) + (kacAy(x.z) > 36 ? 500 : 0), satir: {
          id: x.id, ad: x.ad, lat: x.lat, lon: x.lon, alt: `Otopark, ${yuruKisa(uzaklik(x))}`, sag: x.musteri ? 'Müşteriye' : 'Ücretsiz', sagAlt: kacAy(x.z) > 36 ? 'eski bilgi' : x.kapasite ? `${x.kapasite} araçlık` : '',
          renk: x.musteri ? '#7C8BA0' : '#0A7A44', not: (x.musteri ? 'Yalnızca oranın müşterileri park edebilir. ' : '') + parkTarih(x) } });
      }
      for (const x of yakinSokaklar(merkez, ispark?.parklar || [], 700, 5)) if (!adlar.has(x.ad) && parkOylari[x.id] !== 'yes') hepsi.push(sokak(x.id, x.ad, x, x.m, false));
      return hepsi.sort((a, b) => a.sira - b.sira).slice(0, 10).map((x) => x.satir);
    }
    return sirala(l.filter((y) => mesafe(merkez, y) <= 2000)).map(({ x }) => ({
      id: x.id, ad: x.ad, lat: x.lat, lon: x.lon, alt: `Otopark, ${yuruKisa(uzaklik(x))}`,
      sag: x.musteri ? 'Müşteriye' : x.ucret ? 'Ücretli' : 'Belirsiz', sagAlt: x.kapasite ? `${x.kapasite} araçlık` : x.ucret ? '' : 'ücret bilinmiyor',
      renk: '#6B4FD0', not: (x.musteri ? 'Yalnızca oranın müşterileri park edebilir. ' : '') + parkTarih(x)
    }));
  }, [mod, parkSekme, ispark, yerler, parkOylari, konum, merkez.lat, merkez.lon]); // eslint-disable-line

  const numaralar = useMemo<Numara[]>(() => {
    if (mod === 'yakin' || mod === 'favori') return yakin.map((k, i) => {
      const r = { acik: ['#0A7A44', '#fff'], kapaniyor: ['#FFCB3D', '#10233F'], muhtemel: ['#1F5F8B', '#fff'], bilinmiyor: ['#7C8BA0', '#fff'], kapali: ['#B3261E', '#fff'] }[k.s.durum];
      return { id: k.y.id, lat: k.y.lat, lon: k.y.lon, no: String(i + 1), etiket: k.y.ad, sadeceNo: true, renk: r[0], yazi: r[1] };
    });
    if (mod === 'park') return parklar.map((p, i) => ({ id: p.id, lat: p.lat, lon: p.lon, no: String(i + 1), etiket: p.sag, sadeceNo: p.renk === '#E8743B', renk: p.renk, yazi: p.renk === '#E8743B' ? '#10233F' : '#fff' }));
    // Haritada her türün, çevresinde en çok tavsiye edileni yıldızla durur.
    return gosterilen.filter((k) => favoriler.has(k.y.id)).map((k) => ({ id: k.y.id, lat: k.y.lat, lon: k.y.lon, no: '★', etiket: k.y.ad, renk: '#FFCB3D', yazi: '#10233F' }));
  }, [mod, yakin, parklar, gosterilen, favoriler]);

  const secYer = useMemo(() => (secId ? tekil.find((y) => y.id === secId) || yerler.get(secId) || favori.find((y) => y.id === secId) : undefined), [secId, tekil, yerler, favori]);
  const secili = useMemo<Kart | null>(() => (secYer ? { y: secYer, s: oyluSaat(secYer, simdi, acikOylari, nobetMerkez) } : null), [secYer, simdi, acikOylari, nobetMerkez]);
  const oner = useMemo(() => (oneriNo !== null && konum ? oneriler(tekil.filter((y) => !dogrulanmadi(y) && !kapandi.includes(y.id) && !herkesIcinKapali(y.id, ortak[y.id]) && acikOylari[y.id]?.acik !== false), konum, simdi) : null), [oneriNo !== null, konum, tekil, simdi, acikOylari, kapandi, ortak]); // eslint-disable-line
  const oneriYer = oner?.length ? oner[(oneriNo || 0) % oner.length] : null;

  const yerAc = useCallback((id: string) => { const y = yerler.get(id) || favori.find((x) => x.id === id); setSecId(id); setOneriNo(null); if (y) git(y); }, [yerler, favori, git]);
  const pinSec = (id: string) => {
    if (mod === 'ekle') return; // haritaya dokunmak iğneyi taşır
    if (mod === 'park') { setParkSec(id); const p = parklar.find((x) => x.id === id); if (p) git(p); } else yerAc(id);
  };
  useEffect(() => {
    if (secYer) history.replaceState(history.state, '', `#yer=${secYer.id}&k=${secYer.lat},${secYer.lon}`);
    else if (location.hash && !yukleniyor) history.replaceState(history.state, '', location.pathname + location.search);
  }, [secYer, yukleniyor]);
  const ekleAc = () => { const n = konum || (mod === 'harita' && gor ? gor.merkez : odak); setSecId(null); setOneriNo(null); setMod('ekle'); setIsaret({ lat: n.lat, lon: n.lon }); git(n, 18); };
  const modSec = (m: Mod) => { setIsaret(null); if (m !== 'yakin' || mod === 'yakin') setBegenilen(false); if (m !== mod) bakilanaGore(); if (m !== mod && mod === 'harita' && gor) setOdak(gor.merkez); setMod(m); setSecId(null); setOneriNo(null); setParkSec(null); };
  // Yazmaya başlayınca sonuç listesi kendiliğinden açılır; seçili kategori aramayı daraltmaz.
  const araYaz = (t: string) => {
    if (t.trim() && !ara.trim()) { setKat('tumu'); setKarsila(false); }
    setAra(t); setSecId(null); setOneriNo(null); setIsaret(null); setBegenilen(false);
    if (t.trim().length >= 2 && !/^(oto)?park( yeri| yerleri)?$/.test(duzle(t.trim()))) { if (mod !== 'yakin') { bakilanaGore(); if (mod === 'harita' && gor) setOdak(gor.merkez); setMod('yakin'); } }
    else if (mod !== 'harita' && !(mod === 'yakin' && t.trim())) setMod('harita'); // metin değiştirilirken tek harfe düşünce liste kapanıp açılmaz
  };
  // Harita kaydırılınca o bölgenin dosyaları da gelir; uzaklaşmış haritada da çalışır.
  useEffect(() => { if (bolgeMod && (mod === 'yakin' || mod === 'park')) void hazirVeri(cevre(merkez, 0.02)).then(ekle); }, [bolgeMod, mod, merkez.lat, merkez.lon, ekle]); // eslint-disable-line
  const aramaVar = !!ara.trim() && mod === 'yakin';
  useEffect(() => {
    const k = kelimeler(ara);
    if (!aramaVar || ara.trim().length < 2 || !k.length) { setAramaTur((e) => (e.durum === 'yok' ? e : { ...e, durum: 'yok' })); return; }
    const iptal = new AbortController();
    setAramaTur((e) => ({ ...e, durum: 'suruyor' }));
    const t = setTimeout(async () => {
      void ortakAl(merkez, 3);
      const tamam = await aramaVerisi(merkez, (l) => aramaSuz(l, (y) => y, k), (l) => ekle(l.filter((y) => y.kat !== 'otopark' && y.kat !== 'sokak')), iptal.signal).catch(() => false);
      if (!iptal.signal.aborted) setAramaTur((e) => ({ durum: tamam ? 'bitti' : 'hata', no: e.no + 1 }));
    }, 300);
    return () => { clearTimeout(t); iptal.abort(); };
  }, [ara, aramaVar, merkez.lat, merkez.lon, ekle, ortakAl]); // eslint-disable-line
  // Gece eczane seçen kişi nöbetçiyi arıyordur; doğrudan yakından uzağa nöbetçi listesi açılır.
  // Telefonun geri tuşu (ve Esc) siteden çıkmaz; açık olan en üstteki pencereyi kapatır.
  const acikKatman = iller || izinYardim || !!secId || mod !== 'harita';
  const katmanKaydi = useRef(false), kendiGeri = useRef(0), [katmanTur, setKatmanTur] = useState(0);
  const ustuKapat = () => {
    if (izinYardim) setIzinYardim(false); else if (iller) setIller(false); else if (secId) setSecId(null); else if (mod !== 'harita') modSec('harita');
  };
  const ustuKapatRef = useRef(ustuKapat);
  ustuKapatRef.current = ustuKapat;
  useEffect(() => {
    if (acikKatman && !katmanKaydi.current) { history.pushState({ katman: 1 }, ''); katmanKaydi.current = true; }
    else if (!acikKatman && katmanKaydi.current) { katmanKaydi.current = false; kendiGeri.current++; history.back(); }
  }, [acikKatman, katmanTur]);
  useEffect(() => {
    const geri = () => {
      // Bizim çağırdığımız "geri" biraz geç gelir. O arada yeni pencere açıldıysa kapatılmaz, kaydı yeniden eklenir.
      if (kendiGeri.current) { kendiGeri.current--; if (katmanKaydi.current) { katmanKaydi.current = false; setKatmanTur((n) => n + 1); } return; }
      if (katmanKaydi.current) { katmanKaydi.current = false; ustuKapatRef.current(); setKatmanTur((n) => n + 1); }
      if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
    };
    const tus = (e: KeyboardEvent) => { if (e.key === 'Escape') ustuKapatRef.current(); };
    addEventListener('popstate', geri); addEventListener('keydown', tus);
    return () => { removeEventListener('popstate', geri); removeEventListener('keydown', tus); };
  }, []);

  const katSec = (k: Kat | 'tumu', m: Mod = k === 'eczane' && nobetVakti(simdi) ? 'yakin' : mod === 'yol' || mod === 'park' || mod === 'favori' || mod === 'ekle' ? 'harita' : mod) => { const kal = begenilen && mod === 'yakin' && m === 'yakin'; setKat(k); setAra(''); modSec(m); if (kal) setBegenilen(true); };
  const [yolVeri, setYolVeri] = useState<YolVerisi | null>(null), [cizgiler, setCizgiler] = useState<Cizgi[]>([]), [yolSec, setYolSec] = useState<string | null>(null);
  const [sinif, setSinif] = useState<number>(() => { const s = depo.oku('sinif', 0); return SINIFLAR[s] ? s : 0; });
  useEffect(() => {
    const al = (u: string) => fetch(import.meta.env.BASE_URL + u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    void al('tarife.json').then((j) => { if (Array.isArray(j?.gecisler)) setYolVeri(j); });
    // Çizgiler önce dükkanlar gelsin diye biraz sonra yüklenir.
    const t = setTimeout(() => void al('data/otoyol.json').then((j) => { if (Array.isArray(j)) setCizgiler(j); }), 1500);
    return () => clearTimeout(t);
  }, []);
  const bugun = gunYaz(simdi);
  const gecitler = useMemo(() => (yolVeri?.gecisler || []).flatMap((g) => { const u = gecerliTarife(g, bugun)!.ucret[sinif]; return g.konum && u != null ? [{ id: g.id, ad: g.ad, fiyat: paraYaz(u), lat: g.konum[0], lon: g.konum[1] }] : []; }), [yolVeri, sinif, bugun]);
  const yolAc = (id: string | null, gotur = false) => { if (mod === 'ekle') return; if (mod !== 'yol') modSec('yol'); setSecId(null); setYolSec(id); const g = gotur && yolVeri?.gecisler.find((x) => x.id === id), k = g && yolNoktasi(g, konum && !bolgeMod ? konum : merkez, cizgiler).n; if (g && k) git(k, g.konum ? 13 : 11); };
  const yolDugme = () => { if (mod === 'yol') modSec('harita'); else { setAra(''); yolAc(null); } };
  const begenilenAc = () => { if (begenilen) { modSec('harita'); return; } setAra(''); if (mod !== 'yakin') modSec('yakin'); setSecId(null); setBegenilen(true); };
  const paylas = async (y: Yer) => {
    const url = `${location.origin}${location.pathname}#yer=${y.id}&k=${y.lat},${y.lon}`;
    try {
      if (navigator.share) await navigator.share({ title: y.ad, url });
      else { await navigator.clipboard.writeText(url); setMesaj('Bağlantı kopyalandı.'); setTimeout(() => setMesaj(''), 2500); }
    } catch { /* paylaşım kapatıldı */ }
  };
  const favoriDegis = (y: Yer) => { const v = favori.some((x) => x.id === y.id) ? favori.filter((x) => x.id !== y.id) : [y, ...favori]; setFavori(v); depo.yaz('favori', v); if (!v.length && mod === 'favori') setMod('harita'); };
  const acikOyla = (id: string, acik: boolean) => setAcikOylari((e) => {
    const y = { ...Object.fromEntries(Object.entries(e).filter(([, o]) => Date.now() - o.z < 6 * 36e5)), [id]: { acik, z: Date.now() } };
    if (e[id]?.acik === acik) delete y[id];
    depo.yaz('acikOylari', y); return y;
  });
  const parkOyla = (id: string, u: 'no' | 'yes') => setParkOylari((e) => { const y = { ...e, [id]: u }; if (e[id] === u) delete y[id]; depo.yaz('parkOylari', y); return y; });
  const arabaKoy = (n: Nokta | null) => { setAraba(n); depo.yaz('araba', n); };

  const konumDugme = (sinif: string) => (
    <button className={'konum-anahtar ' + sinif} role="switch" aria-checked={konumAcik} onClick={() => (konumAcik ? konumKapat() : konumAl(true))}>
      <span>Konum {konumAcik ? 'açık' : 'kapalı'}</span><i aria-hidden="true" />
    </button>
  );
  // Seçilen türden yer ekranda yoksa sessiz kalınmaz: en yakını söylenir ve tek dokunuşla gidilir.
  const suzgecli = kat !== 'tumu' || !!ara.trim() || acikOlan;
  const uzaktaki = useMemo(() => {
    if (mod !== 'harita' || !gor || !suzgecli) return null;
    const ekran = 750 * 2 ** (16 - gor.zoom);
    let en: Kart | null = null, enM = Infinity;
    for (const k of gosterilen) {
      if (k.s.durum === 'kapali') continue;
      if (mesafe(gor.merkez, k.y) < ekran) return null;
      const m = mesafe(merkez, k.y);
      if (m < enM) { enM = m; en = k; }
    }
    return { k: en, m: enM };
  }, [mod, gor, suzgecli, gosterilen, merkez.lat, merkez.lon]); // eslint-disable-line
  // Ekranda yoksa yaklaşık 5 km çevrenin dosyaları da yüklenir ki "en yakın" gerçekten en yakın olsun.
  const genisGerek = !!uzaktaki;
  useEffect(() => { if (genisGerek) void hazirVeri(cevre(merkez, 0.045)).then(ekle); }, [genisGerek, merkez.lat, merkez.lon, ekle]); // eslint-disable-line
  const ekranBos = mod === 'harita' && !suzgecli && !!gor && !gosterilen.some(({ y }) => y.lat >= gor.kutu[0] && y.lat <= gor.kutu[2] && y.lon >= gor.kutu[1] && y.lon <= gor.kutu[3]);
  const turAdi = ara.trim() ? `“${ara.trim()}”` : kat === 'tumu' ? 'yer' : kucuk(KAT[kat].tekil);
  const bolge = gor && gor.zoom >= 14 ? ortaKutu(gor.kutu, gor.merkez) : null;
  const bolgeEksik = !!bolge && canliGerek(bolge) && !(gor && isletmeVar(gor.merkez));
  const seciliId = secili?.y.id;
  const haritaNumaralari = useMemo(() => (seciliId ? numaralar.filter((n) => n.id !== seciliId) : numaralar), [numaralar, seciliId]);
  // Yıldızlı yer kendi iğnesiyle durur, balonu ikinci kez çizilmez.
  const haritaYerleri = useMemo(() => (mod === 'harita' && favoriler.size ? gosterilen.filter((k) => !favoriler.has(k.y.id)) : mod === 'harita' || mod === 'ekle' || mod === 'yol' ? gosterilen : BOS), [mod, gosterilen, favoriler]);
  // Kişi haritayı kendisi kaydırdıysa kadraj ona bırakılır.
  const sonKadraj = useRef('');
  const kadraj = mod === 'harita' || mod === 'ekle' || mod === 'yol' || !numaralar.length ? '' : [mod === 'favori' ? 'favori' + favori.length : mod, mod === 'park' ? parkSekme : aramaVar ? `ara${aranan.trim()}${aramaTur.durum === 'suruyor' ? '' : aramaTur.no}` : kat + begenilen, kadrajNo].join('|');
  if (!elleGezdi) sonKadraj.current = kadraj;
  const bolgeNot = bolgeMod && konum ? <div className="bolge-not"><span>Haritada baktığın bölge</span><button onClick={banaGore}>Bana göre</button></div> : null;
  const parkSecili = parklar.find((p) => p.id === parkSec) || parklar[0];
  const parkAyrinti = parkSecili && <div className="park-ayrinti">
          {parkSecili.not && <p className="aciklama">{parkSecili.not}</p>}
          {parkSekme === 'ispark' && <Tarife key={parkSecili.id} id={parkSecili.id} />}
          {parkSecili.id[0] === 's' && <div className="oy"><span>{parkSecili.ad} nasıldı?</span><button aria-pressed={parkOylari[parkSecili.id] === 'no'} onClick={() => parkOyla(parkSecili.id, 'no')}>Ücretsiz</button><button onClick={() => { parkOyla(parkSecili.id, 'yes'); setParkSec(null); }}>Ücretli ya da yasak</button></div>}
          <div className="dugmeler"><a className="ana" href={yolTarifi(parkSecili, false)} target="_blank" rel="noreferrer">Yol tarifi</a>
            <button onClick={() => arabaKoy(konum || { lat: parkSecili.lat, lon: parkSecili.lon })}>Park ettim</button></div></div>;
  const panel: ReactNode = secili ? <YerKarti k={secili} konum={konum} favori={favori.some((x) => x.id === secili.y.id)} kapat={() => setSecId(null)} favoriDegis={favoriDegis} paylas={paylas} oy={acikOylari[secili.y.id]} oyla={acikOyla} kapandi={kapandi.includes(secili.y.id)} yerinde={yerinde.includes(secili.y.id)} sayi={ortak[secili.y.id]} durumBildir={durumBildir} tavsiyeSayi={tavsiye[secili.y.id] || 0} tavsiyem={tavsiyem.includes(secili.y.id)} favorisi={favoriler.has(secili.y.id)} tavsiyeEt={tavsiyeEt} />
    : mod === 'ekle' && isaret ? <EkleFormu ilkAd={ara.trim()} ilkKat={kat === 'tumu' ? '' : kat} isaret={isaret} yakindakiler={tekil} kapat={() => modSec('harita')} ac={(id) => { modSec('harita'); yerAc(id); }}
      eklendi={(y, vardi) => { ekle([y]); setAra(''); setKat('tumu'); modSec('harita'); setSecId(y.id); setMesaj(vardi ? 'Bu yer daha önce eklenmiş.' : 'Teşekkürler, eklendi. Artık herkes görebilir.'); }} />
    : mod === 'yol' ? <YolPaneli veri={yolVeri} cizgiler={cizgiler} merkez={konum && !bolgeMod ? konum : merkez} simdi={simdi} sinif={sinif} sinifSec={(n) => { setSinif(n); depo.yaz('sinif', n); }} secili={yolSec} sec={(id) => yolAc(id, true)} baslik={(t) => <Baslik kapat={() => modSec('harita')}>{t}</Baslik>} />
    : mod === 'yakin' || mod === 'favori' ? (
      <section className="kart liste-kart" aria-label="En yakın yerler">
        <Baslik kapat={() => modSec('harita')}>{mod === 'favori' ? 'Kaydettiklerim' : begenilen && !ara.trim() ? 'En çok tavsiye edilenler' : kat === 'eczane' && nobetVakti(simdi) ? 'Nöbetçi eczaneler' : ara.trim() ? `“${ara.trim()}” sonuçları` : kat === 'tumu' ? (bolgeMod ? 'Bu bölgedeki yerler' : 'Sana en yakın yerler') : `En yakın: ${kucuk(KAT[kat].ad)}`}</Baslik>
        {mod === 'yakin' && bolgeNot}
        {!(mod === 'yakin' && bolgeNot) && <p className="aciklama">{mod === 'favori' ? 'Yalnızca bu cihazda saklanır.' : aramaVar ? (aramaTur.durum === 'suruyor' ? 'Çevrende aranıyor…' : konum ? 'Yakından uzağa. Kesin olanlar öne alınır.' : 'Haritanın ortasına göre, yakından uzağa. Kesin olanlar öne alınır.') : begenilen ? 'Buralarda kullanıcılarının beğendikleri, çoktan aza.' : konum ? 'Yakından uzağa. Açık olduğu bilinenler öne alınır.' : 'Haritanın ortasına göre sıralandı. Konumunu açarsan sana göre sıralarız.'}</p>}
        {yakin.length ? <ol className="liste">{yakin.map((k, i) => (
          <li key={k.y.id}><button onClick={() => yerAc(k.y.id)}>
            <i style={{ background: numaralar[i]?.renk, color: numaralar[i]?.yazi }}>{i + 1}</i>
            <span><b>{k.y.ad}</b><small>{yerTuru(k.y.kat, k.y.tur)}{konum || aramaVar ? `, ${yuruKisa(k.m)}` : ''}{dogrulanmadi(k.y) && <><br />Gitmeden önce ara</>}{tavsiye[k.y.id] > 0 && <><br /><b className="yildiz">★ {tavsiye[k.y.id]} tavsiye{favoriler.has(k.y.id) ? ', çevrenin favorisi' : ''}</b></>}</small></span>
            <em style={{ color: DURUM_RENK[k.s.durum] }}>{k.s.kisa}</em>
          </button></li>))}</ol>
          : kat === 'eczane' && mod === 'yakin' && nobetVakti(simdi) ? <p className="bos">Yakında nöbetçi eczane bulamadık ya da nöbet listesi şu an yanıt vermiyor. Resmî listeye <a href="https://www.turkiye.gov.tr/saglik-titck-nobetci-eczane-sorgulama" target="_blank" rel="noreferrer">e-Devlet’ten</a> bakabilirsin. Acil durumda 112.</p>
          : begenilen && !aramaVar ? <div className="bos"><p>Bu bölgede henüz tavsiye yok.</p><p className="aciklama">Beğendiğin bir yerin kartında “Tavsiye et”e bas. {FAVORI_ESIGI} farklı kişi tavsiye edince çevrenin en beğenileni haritada yıldızla görünür.</p></div>
          : aramaVar && acikOlan && aramaTur.durum !== 'suruyor' ? <div className="bos">Şu an açık sonuç yok. <button className="baglanti" onClick={() => setAcikOlan(false)}>Kapalıları da göster</button></div>
          : aramaVar ? <p className="bos">{aramaTur.durum === 'suruyor' ? 'Aranıyor…' : aramaTur.durum === 'hata' ? 'Arama tamamlanamadı, internetini kontrol et.' : 'Yaklaşık 14 km içinde bu adla kayıtlı yer bulamadık.'}</p>
          : <p className="bos">{yukleniyor ? 'Dükkanlar yükleniyor…' : 'Bu bölgede uygun yer bulunamadı.'}</p>}
        {ortakVar && mod === 'yakin' && !begenilen && !(kat === 'eczane' && nobetVakti(simdi)) && <button className="ekle-dugme" onClick={ekleAc}>{ara.trim() ? `“${ara.trim()}” burada yok mu? Ekle` : 'Eksik yer ekle'}</button>}
        {begenilen && !aramaVar && <a className="ekle-dugme" href={googleAra(kat === 'tumu' ? 'restoran' : KAT[kat].tekil, merkez, 15)} target="_blank" rel="noreferrer">Google puanlarına bak</a>}
        {begenilen && !aramaVar ? <p className="dipnot">Yalnızca Buralarda kullanıcılarının tavsiyeleri sayılır. Reklam ya da ücretli sıralama yoktur.</p> : yakin.some((k) => k.y.nobet) ? <NobetKaynak iki={yakin.some((k) => k.y.id[0] === 't')} /> : aramaVar ? <p className="dipnot">Kaynaklarımızda her dükkan yok. Aradığını göremediysen <a href={googleAra(ara.trim(), merkez, 14)} target="_blank" rel="noreferrer">Google Haritalar’da ara</a>.</p> : <p className="dipnot">Fiyat ve puan için henüz verimiz yok, bu yüzden sıralamaya katmıyoruz.</p>}
      </section>
    ) : mod === 'park' ? (
      <section className="kart liste-kart" aria-label="Park yeri">
        <Baslik kapat={() => modSec('harita')}>Park yeri</Baslik>
        {bolgeNot}
        {araba && <div className="araba-kutu"><b>Aracının yeri kayıtlı</b><div className="dugmeler"><a className="ana" href={yolTarifi(araba)} target="_blank" rel="noreferrer">Arabama götür</a><button onClick={() => arabaKoy(null)}>Sil</button></div></div>}
        <div className="sekmeler">{([['ucretsiz', 'Ücretsiz'], ['ispark', 'İSPARK'], ['ozel', 'Özel']] as const).map(([k, t]) =>
          <button key={k} aria-pressed={parkSekme === k} onClick={() => { setParkSekme(k); setParkSec(null); }}>{t}</button>)}</div>
        {parkSekme === 'ispark' && ispark && <p className="aciklama">{ispark.canli ? `Canlı veri, saat ${saatYaz(ispark.zaman)}.` : `Canlı değil. Son güncelleme ${ispark.zaman.toLocaleDateString('tr-TR')} ${saatYaz(ispark.zaman)}.`}</p>}
        {!konum && parklar.length > 0 && <p className="aciklama">Uzaklıklar haritanın ortasına göre. Konumunu açarsan sana göre sıralarız.</p>}
        {parklar.length ? <ol className="liste">{parklar.map((p, i) => (
          <li key={p.id}><button aria-pressed={parkSecili?.id === p.id} onClick={() => { setParkSec(p.id); git(p); }}>
            <i style={{ background: p.renk, color: p.renk === '#E8743B' ? '#10233F' : '#fff' }}>{i + 1}</i>
            <span><b>{p.ad}</b><small>{p.alt}</small></span><em>{p.sag}{p.sagAlt && <small>{p.sagAlt}</small>}</em>
          </button>{parkSecili?.id === p.id && parkAyrinti}</li>))}</ol>
          : <p className="bos">{yukleniyor ? 'Yükleniyor…' : parkSekme === 'ispark' ? (ispark ? 'Yakında İSPARK bulunamadı.' : 'İSPARK verisi şu an alınamıyor.') : parkSekme === 'ucretsiz' ? 'Yakında ücretsiz park yeri bulunamadı. Haritayı yaklaştır ya da İSPARK sekmesine bak.' : '2 km içinde kayıtlı özel otopark yok.'}</p>}
      </section>
    ) : null;


  return (
    <div className={'uygulama' + (panel ? ' panel-acik' : '')}>
      <Harita yerler={haritaYerleri} numaralar={haritaNumaralari} secili={secili} konum={konum} araba={araba} hedef={hedef} isaret={isaret} onIsaret={setIsaret} onSurukle={surukle} konumluKadraj={!bolgeMod} sigdir={elleGezdi ? sonKadraj.current : kadraj} gece={gece} yollar={cizgiler} gecitler={gecitler} yolSecili={mod === 'yol' ? yolSec : null} onYol={(id) => yolAc(id)} onSec={pinSec} onHareket={hareket} />

      <nav className="menu" aria-label="Kategoriler">
        <Logo />
        {konumDugme('')}
        <button className="il" onClick={() => setIller(true)}>İl seç <span>81 il</span></button>
        <div className="menu-liste">
          <KatDugme ad="Tümü" yol={TUMU_IKON} renk="#10233F" sayi={sayilar.get('tumu') || 0} acik={kat === 'tumu' && mod !== 'park' && mod !== 'favori' && mod !== 'yol'} sec={() => katSec('tumu')} />
          {ortakVar && <KatDugme ad="Tavsiyeler" yol="M12 3l2.7 5.7 6.3 .8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z" renk="#9A6B00" sayi={Object.values(tavsiye).filter((n) => n > 0).length} acik={begenilen} sec={begenilenAc} />}
          {favori.length > 0 && <KatDugme ad="Kaydettiklerim" yol={KALP} renk="#C02672" sayi={favori.length} acik={mod === 'favori'} sec={() => modSec('favori')} />}
          <KatDugme ad="Ücretli yollar" yol="M8 3L4 21M16 3l4 18M12 4v3M12 11v3M12 18v3" renk="#B4480A" sayi={yolVeri?.gecisler.length || 0} acik={mod === 'yol'} sec={yolDugme} />
          {MENU.map((k) => <KatDugme key={k} ad={KAT[k].ad} yol={KAT[k].ikon} renk={KAT[k].renk} sayi={sayilar.get(k) || 0} acik={kat === k && mod !== 'park' && mod !== 'favori' && mod !== 'yol'} sec={() => katSec(k)} />)}
        </div>
        <div className="menu-alt"><button aria-pressed={mod === 'yakin' && !begenilen} onClick={() => modSec(mod === 'yakin' && !begenilen ? 'harita' : 'yakin')}>En yakın</button><button aria-pressed={mod === 'park'} onClick={() => modSec(mod === 'park' ? 'harita' : 'park')}>Park yeri</button></div>
      </nav>

      <header className="ust">
        <div className="ara-satir">
          <label className="ara"><Ikon yol="M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16.500 16.500L21 21" renk="#10233F" boy={21} />
            <input type="search" value={ara} enterKeyHint="search" onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); if (ara.trim().length >= 2 && mod === 'harita' && !/^(oto)?park/.test(duzle(ara))) araYaz(ara); } }} onChange={(e) => araYaz(e.target.value)} placeholder="Waffle, nalbur ara" aria-label="Haritada ara" /></label>
          <button className="hap" aria-pressed={acikOlan} onClick={() => setAcikOlan(!acikOlan)}>Şu an açık</button>
          <button className="hap yalniz-genis" onClick={() => { setGece(!gece); depo.yaz('gece', !gece); }}>{gece ? 'Gündüz' : 'Gece'}</button>
        </div>
        <div className="cipler">
          {konumDugme('cip')}
          <button className="sari" aria-pressed={mod === 'park'} onClick={() => modSec(mod === 'park' ? 'harita' : 'park')}>Park</button>
          <button className="sari" aria-pressed={mod === 'yakin' && !begenilen} onClick={() => modSec(mod === 'yakin' && !begenilen ? 'harita' : 'yakin')}>En yakın</button>
          {ortakVar && <button aria-pressed={begenilen} onClick={begenilenAc}>★ Tavsiyeler</button>}
          <button aria-pressed={mod === 'yol'} onClick={yolDugme}>Ücretli yollar</button>
          <button onClick={() => setIller(true)}>81 il</button>
          {favori.length > 0 && <button aria-pressed={mod === 'favori'} onClick={() => modSec(mod === 'favori' ? 'harita' : 'favori')}><Ikon yol={KALP} renk={mod === 'favori' ? '#FFCB3D' : '#C02672'} boy={19} />Kaydettiklerim</button>}
          {(['tumu', ...MENU] as const).map((k) => <button key={k} aria-pressed={kat === k && mod !== 'park' && mod !== 'favori' && mod !== 'yol'} onClick={() => katSec(k)}>
            <Ikon yol={k === 'tumu' ? TUMU_IKON : KAT[k].ikon} renk={kat === k && mod !== 'park' && mod !== 'favori' && mod !== 'yol' ? '#FFCB3D' : k === 'tumu' ? '#10233F' : KAT[k].renk} boy={19} />{k === 'tumu' ? 'Tümü' : KAT[k].ad}</button>)}
        </div>
        {(kat === 'restoran' && !ara.trim() || YEMEKLER.includes(ara)) && mod !== 'park' && mod !== 'favori' && mod !== 'yol' && mod !== 'ekle' && <div className="yemekler" role="group" aria-label="Ne yemek istersin?">
          {YEMEKLER.map((y) => <button key={y} aria-pressed={ara === y} onClick={() => { if (ara === y) { setAra(''); setKat('restoran'); } else araYaz(y); }}>{y}</button>)}</div>}
        <div className="bildirim" role="status">
          {mesaj ? <><span>{mesaj}</span>{veriHatasi && bolge && !yukleniyor && <button onClick={() => bolgeYukle(bolge)}>Yeniden dene</button>}</> : yukleniyor ? <span>Dükkanlar yükleniyor…</span>
            : bolgeEksik && !(mod === 'park' && parkSekme === 'ispark') ? <button onClick={() => bolge && bolgeYukle(bolge)}>Bu bölgedeki dükkanları göster</button>
              : ekranBos && gor && (gor.zoom < 13.5 || yuklendi(ortaKutu(gor.kutu, gor.merkez))) ? <span>{gor.zoom < 13.5 ? 'Dükkanları görmek için yaklaş' : 'Bu bölgede kayıtlı işletme yok'}</span>
                : mod === 'harita' && /^(oto)?park( yeri| yerleri)?$/.test(duzle(ara.trim())) ? <button onClick={() => { setAra(''); modSec('park'); }}>Park yerlerini göster</button>
                : uzaktaki ? <><span>{uzaktaki.k ? `Bu ekranda ${acikOlan ? 'açık ' : ''}${turAdi} yok. En yakını ${uzaktaki.k.y.ad}, ${yuruKisa(uzaktaki.m)}.` : `Yakında ${acikOlan ? 'açık ' : ''}${turAdi} bulunamadı.`}</span>
                  {uzaktaki.k && <button onClick={() => modSec('yakin')}>En yakınları göster</button>}</> : null}
        </div>
      </header>

      <button className="konum-dugme" onClick={() => (konum && listede.current ? banaGore() : konumAl(true))} aria-label="Konumuma git"><Ikon yol="M12 3v3M12 18v3M3 12h3M18 12h3M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10" renk="#10233F" boy={24} /></button>

      {panel && <Sayfa anahtar={secili ? secili.y.id : mod === 'ekle' && isaret ? `ekle${isaret.lat},${isaret.lon}` : [mod, kat, begenilen, parkSekme, parkSec, yolSec].join('|')} kucult={kucult}>{panel}</Sayfa>}

      {oneriNo !== null && !secili && mod === 'harita' && oner && !yukleniyor && (
        <section className="oneri" aria-label="Sana önerimiz">
          <h2>{oneriYer ? oneriYer.baslik : 'Şu an önerimiz yok'}</h2>
          {oneriYer && konum ? <>
            <p><b>{oneriYer.y.ad}</b><br />{yerSaati(oneriYer.y, simdi).uzun}. {yuru(mesafe(konum, oneriYer.y)).replace(/^./, (h) => h.toLocaleUpperCase('tr'))}.</p>
            <div className="dugmeler"><button className="ana" onClick={() => yerAc(oneriYer.y.id)}>Göster</button>
              {oner.length > 1 && <button onClick={() => setOneriNo((oneriNo + 1) % oner.length)}>Başka öner</button>}
              <button onClick={() => setOneriNo(null)}>Kapat</button></div></>
            : <><p>2,5 km içinde bu saatte açık görünen bir yeme içme yeri yok.</p><div className="dugmeler"><button className="ana" onClick={() => modSec('yakin')}>Yakındakileri göster</button><button onClick={() => setOneriNo(null)}>Kapat</button></div></>}
        </section>
      )}

      {karsila && (
        <div className="perde"><section className="karsila" role="dialog" aria-modal="true" aria-label="Hoş geldin">
          <Logo /><h1>Çevrende şu an ne açık?</h1>
          <p>Konumunu aç, yürüme mesafendeki dükkanları gösterelim. Konumun bize gelmez. Son bölgen yalnızca bu tarayıcıda hatırlanır.</p>
          <button className="ana" autoFocus onClick={() => konumAl(true)}>Konumumu kullan</button>
          <button className="duz" onClick={() => { setKarsila(false); depo.yaz('tanitildi', true); }}>Haritada kendim gezeceğim</button>
        </section></div>
      )}

      {izinYardim && (
        <div className="perde" onClick={(e) => { if (e.target === e.currentTarget) setIzinYardim(false); }}><section className="karsila" role="dialog" aria-modal="true" aria-label="Konum izni">
          <h1>Konum izni engelli</h1>
          <p>Bu siteye konum izni daha önce kapatılmış. Tarayıcı izin penceresini yeniden açmamıza izin vermiyor, bunu yalnızca sen açabilirsin:</p>
          <ol><li>Adres çubuğunun solundaki simgeye dokun.</li><li>“Konum” iznini aç.</li></ol>
          <p>Açtığında seni kendiliğinden buluruz.</p>
          <button className="ana" autoFocus onClick={() => { setIzinYardim(false); konumAl(true); }}>Yeniden dene</button>
          <button className="duz" onClick={() => setIzinYardim(false)}>Konumsuz devam et</button>
        </section></div>
      )}

      {iller && (
        <div className="perde" onClick={(e) => { if (e.target === e.currentTarget) setIller(false); }}>
          <section className="iller" role="dialog" aria-modal="true" aria-label="İl seç">
            <Baslik kapat={() => setIller(false)}>Nereyi geziyoruz?</Baslik>
            <input type="search" autoFocus value={ilAra} onChange={(e) => setIlAra(e.target.value)} placeholder="İl adı ya da plaka" aria-label="İl ara" />
            <div className="il-liste">{ILLER.filter((i) => duzle(i.ad).includes(duzle(ilAra.trim())) || i.plaka === ilAra.trim().padStart(2, '0')).map((i) =>
              <button key={i.plaka} onClick={() => { setIller(false); setIlAra(''); modSec('harita'); git(i, 16); void bolgeYukle(cevre(i)); }}><b>{i.plaka}</b>{i.ad}</button>)}</div>
          </section>
        </div>
      )}
    </div>
  );
}
const BOS: Kart[] = [];
const KALP = 'M12 20s-7-4.6-9-9a5 5 0 0 1 9-4.500a5 5 0 0 1 9 4.500c-2 4.400-9 9-9 9z';
/** Sıralamada saati kesin olmayan yer, bu kadar metre daha uzaktaymış gibi sayılır. */
const GUVEN = { acik: 0, kapaniyor: 0, muhtemel: 500, bilinmiyor: 3000, kapali: 9000 };

const Baslik = ({ children, kapat }: { children: ReactNode; kapat: () => void }) => (
  <div className="baslik"><h1>{children}</h1><button onClick={kapat} aria-label="Kapat"><Ikon yol="M6 6l12 12M18 6L6 18" renk="#10233F" boy={22} /></button></div>
);
function EkleFormu({ ilkAd, ilkKat, isaret, yakindakiler, kapat, ac, eklendi }: {
  ilkAd: string; ilkKat: Kat | ''; isaret: Nokta; yakindakiler: Yer[]; kapat: () => void; ac: (id: string) => void; eklendi: (y: Yer, vardi: boolean) => void;
}) {
  const [ad, setAd] = useState(ilkAd), [kat, setKat] = useState<Kat | ''>(ilkKat), [adres, setAdres] = useState('');
  const [hata, setHata] = useState(''), [suruyor, setSuruyor] = useState(false);
  const benzer = useMemo(() => {
    const o = adOzu(ad.trim() || ' ');
    return o.length < 3 ? undefined : yakindakiler.find((y) => Math.abs(y.lat - isaret.lat) < 0.003 && mesafe(y, isaret) < 200 && adOzu(y.ad) === o);
  }, [ad, isaret, yakindakiler]);
  const yolla = async () => {
    if (ad.trim().length < 2) { setHata('Dükkanın adını yaz.'); return; }
    if (!kat) { setHata('Bir tür seç.'); return; }
    setHata(''); setSuruyor(true);
    try { const s = await yerEkle({ ad: ad.trim(), kat, lat: isaret.lat, lon: isaret.lon, adres: adres.trim() }); eklendi(s.yer, s.vardi); }
    catch (e) { setHata(e instanceof TypeError || (e as Error).name === 'TimeoutError' ? 'Gönderilemedi. İnternetini kontrol edip yeniden dene.' : (e as Error).message); setSuruyor(false); }
  };
  return (
    <section className="kart liste-kart" aria-label="Eksik yer ekle">
      <Baslik kapat={kapat}>Eksik yer ekle</Baslik>
      <p className="aciklama">Pembe iğneyi dükkanın tam üstüne sürükle ya da haritada oraya dokun.</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void yolla(); }}>
        <label>Dükkanın adı<input value={ad} maxLength={60} onChange={(e) => setAd(e.target.value)} placeholder="Tabeladaki adı" autoComplete="off" /></label>
        <label>Türü<select value={kat} onChange={(e) => setKat(e.target.value as Kat)}><option value="" disabled>Seç</option>{MENU.map((k) => <option key={k} value={k}>{KAT[k].tekil}</option>)}</select></label>
        <label>Cadde, no (istersen)<input value={adres} maxLength={100} onChange={(e) => setAdres(e.target.value)} placeholder="Sevenler Cd. No: 12" autoComplete="off" /></label>
        {benzer && <p className="aciklama"><b>{benzer.ad}</b> zaten haritada. <button type="button" className="baglanti" onClick={() => ac(benzer.id)}>Göster</button></p>}
        {hata && <p className="hata" role="alert">{hata}</p>}
        <div className="dugmeler"><button className="ana" type="submit" disabled={suruyor}>{suruyor ? 'Ekleniyor…' : 'Ekle'}</button></div>
      </form>
      <p className="dipnot">Eklediğin yer “Doğrulanmadı” notuyla herkese görünür. Senden ad ya da telefon istemeyiz; tekrarları ayırmak için bağlantının geri çevrilemeyen bir özeti tutulur.</p>
    </section>
  );
}
const parkTarih = (y: Yer) => (y.z ? `Kaynak: OpenStreetMap, son güncelleme ${ayYaz(y.z)}.${kacAy(y.z) > 36 ? ' Bilgi eski, değişmiş olabilir; tabelaya bak.' : ''}` : 'Kaynak: OpenStreetMap.');
function Tarife({ id }: { id: string }) {
  const [t, setT] = useState<Awaited<ReturnType<typeof isparkTarife>> | undefined>(undefined);
  useEffect(() => { let dur = false; void isparkTarife(id).then((x) => { if (!dur) setT(x); }); return () => { dur = true; }; }, [id]);
  if (t === undefined) return <p className="aciklama">Ücretler alınıyor…</p>;
  if (!t) return <p className="aciklama">Ücret bilgisi şu an alınamadı.</p>;
  return <div className="tarife"><b>Ücretler</b><ul>{t.dilim.map(([a, b]) => <li key={a}><span>{a}</span><b>{b}</b></li>)}</ul><small>Kaynak: İBB{t.zaman && `, ${t.zaman}`}</small></div>;
}
const NobetKaynak = ({ iki }: { iki?: boolean }) => (
  <p className="dipnot">{iki ? <>Nöbet verisi: <a href="https://api.teknikzeka.net/eczane" target="_blank" rel="noreferrer nofollow">teknikzeka.net</a> (yedek kaynak).</> : <>Nöbet listesi e-Devlet / TİTCK kaynaklıdır. Veri: <a href="https://eczaneadresi.com" target="_blank" rel="noreferrer nofollow">Eczane Adresi</a>.</>} Gitmeden önce telefonla ara; acil durumda 112.</p>
);
const KatDugme = ({ ad, yol, renk, sayi, acik, sec }: { ad: string; yol: string; renk: string; sayi: number; acik: boolean; sec: () => void }) => (
  <button aria-pressed={acik} onClick={sec}><i style={{ background: renk }}><Ikon yol={yol} /></i><span>{ad}</span><small>{sayi.toLocaleString('tr-TR')}</small></button>
);

function YerKarti({ k: { y, s }, konum, favori, kapat, favoriDegis, paylas, oy, oyla, kapandi, yerinde, sayi, durumBildir, tavsiyeSayi, tavsiyem, favorisi, tavsiyeEt }: {
  k: Kart; konum: Nokta | null; favori: boolean; kapat: () => void; favoriDegis: (y: Yer) => void; paylas: (y: Yer) => void;
  oy?: AcikOyu; oyla: (id: string, acik: boolean) => void; kapandi: boolean; yerinde: boolean; sayi?: Sayi; durumBildir: (y: Yer, d: 'kapandi' | 'yerinde') => void;
  tavsiyeSayi: number; tavsiyem: boolean; favorisi: boolean; tavsiyeEt: (y: Yer) => void;
}) {
  const simdi = new Date();
  const yil = /^\d{4}/.exec(y.beri || '')?.[0];
  const mutfak = mutfakListe(y.mutfak);
  const oturma = [y.disari === 'yes' && 'Dışarıda oturma', y.disari === 'garden' && 'Bahçe', y.disari === 'terrace' && 'Teras', y.iceri === 'yes' && 'İçeride oturma'].filter(Boolean) as string[];
  const bilgi = [...oturma, y.wc === 'yes' && 'Tuvalet var', y.engelli === 'yes' && 'Tekerlekli sandalyeye uygun', y.ucret === 'no' && 'Ücretsiz', y.ucret === 'yes' && 'Ücretli'].filter(Boolean) as string[];
  const web = y.web && (/^https?:\/\//i.test(y.web) ? y.web : 'https://' + y.web);
  return (
    <section className="kart yer-kart" aria-label={y.ad}>
      <button className="kapat" onClick={kapat} aria-label="Kapat"><Ikon yol="M6 6l12 12M18 6L6 18" renk="#10233F" boy={22} /></button>
      <Cephe kat={y.kat} />
      <div className="kart-ic">
        <div><h1>{y.ad}</h1><p className="alt">{yerTuru(y.kat, y.tur)}{konum ? `, ${yuru(mesafe(konum, y))}` : ''}</p>{favorisi && <p className="favorisi">★ Çevrenin en çok tavsiye edileni</p>}</div>
        {ortakVar && /^[nwrouz]/.test(y.id) && <div className="tavsiye"><button aria-pressed={tavsiyem} onClick={() => tavsiyeEt(y)}>{tavsiyem ? '★ Tavsiye ettin' : '☆ Tavsiye et'}</button><small>{tavsiyeSayi ? `${tavsiyeSayi} kişi tavsiye ediyor` : 'Gittin ve beğendin mi?'}</small></div>}
        <div className="saat">
          <b style={{ color: DURUM_RENK[s.durum] }}>{s.uzun}</b>
          {s.aralik.length > 0 && <div className="cubuk" aria-hidden="true">{s.aralik.map((a, i) => <i key={i} style={{ left: a.sol + '%', width: a.en + '%' }} />)}<u style={{ left: ((simdi.getHours() * 60 + simdi.getMinutes()) / 1440) * 100 + '%' }} /></div>}
          {(s.durum === 'muhtemel' || s.durum === 'bilinmiyor') && <small>{y.supheli ? 'Kaynaktaki saat güvenilir görünmediği için göstermiyoruz.' : 'Bu yerin saati kayıtlı değil.'} Gitmeden önce arayabilir ya da aşağıdan Google Haritalar’a bakabilirsin.</small>}
          {s.zincir && <small>Bu saat zincirin geneli: saati bilinen {s.zincir.sube} İstanbul şubesinin %{s.zincir.oran} kadarı böyle. Bu şube farklı olabilir.</small>}
          <div className="oy"><span>Oradaysan: şu an açık mı?</span><button aria-pressed={!!oy?.acik} onClick={() => oyla(y.id, true)}>Açık</button><button aria-pressed={oy ? !oy.acik : false} onClick={() => oyla(y.id, false)}>Kapalı</button></div>
          {!!sayi && sayi[0] > 0 && !kapandi && <small><b>{sayi[0]} kişi buranın kapandığını bildirdi.</b>{sayi[1] > 0 && ` ${sayi[1]} kişi yerinde dedi.`}</small>}
          <div className="oy"><span>{kapandi ? `Kapanmış dedin.${ortakVar ? ' Başkaları da bildirince herkes için kalkar.' : ' Bu cihazda haritadan kaldırıldı.'}` : 'Bu dükkan hâlâ burada mı?'}</span>
            {!kapandi && ortakVar && <button aria-pressed={yerinde} onClick={() => durumBildir(y, 'yerinde')}>Burada</button>}
            <button aria-pressed={kapandi} onClick={() => durumBildir(y, 'kapandi')}>{kapandi ? 'Geri al' : 'Kapanmış'}</button></div>
          {y.kontrol && <small>Son kontrol: {y.kontrol}</small>}
        </div>
        <div className="dugmeler"><a className="ana" href={yolTarifi(y)} target="_blank" rel="noreferrer">Yol tarifi</a>{y.kat === 'eczane' && y.tel && <a href={'tel:' + y.tel.split(';')[0].replace(/[^\d+]/g, '')}>Ara</a>}<button aria-pressed={favori} onClick={() => favoriDegis(y)}>{favori ? 'Kaydedildi' : 'Kaydet'}</button></div>
        {mutfak.length > 0 && <div><h2>Burada ne var?</h2><ul className="etiketler">{mutfak.map((m) => <li key={m}>{m}</li>)}</ul></div>}
        {bilgi.length > 0 && <div><h2>Bilinenler</h2><ul className="etiketler">{bilgi.map((m) => <li key={m}>{m}</li>)}</ul></div>}
        {(yil || y.adres || y.tel || web) && <div className="satirlar">
          {yil && <span>{yil} yılından beri açık</span>}
          {y.adres && <span>{y.adres}</span>}
          {y.tel && <a href={'tel:' + y.tel.split(';')[0].replace(/[^\d+]/g, '')}>{y.tel.split(';')[0]}</a>}
          {web && <a href={web} target="_blank" rel="noreferrer">Web sitesi</a>}
        </div>}
        <GoogleBolumu key={y.id} y={y} />
        <div className="dugmeler ince"><a href={googleYorum(y)} target="_blank" rel="noreferrer">Google Haritalar</a><button onClick={() => paylas(y)}>Paylaş</button></div>
        {y.nobet && <NobetKaynak iki={y.id[0] === 't'} />}
        {y.id[0] === 'u' && <p className="dipnot">Bu yeri bir kullanıcı ekledi{y.z && `, ${ayYaz(y.z)}`}. Doğrulanmadı.</p>}
        {y.id[0] === 'z' && <p className="dipnot">Kaynak: zincirin kendi şube listesi{/^z(hakmar|ozkuruslar)-/.test(y.id) ? '' : ' (AllThePlaces)'}{y.z && `, ${ayYaz(y.z)}`}.</p>}
        {!/^[etuz]/.test(y.id) && <p className="dipnot">{y.z && `Son güncelleme: ${ayYaz(y.z)}. `}{y.g === undefined && dogrulanmadi(y) && 'Uzun süredir güncellenmemiş, kapanmış olabilir. '}{y.g !== undefined ? <>Kaynak: Overture Maps (Meta, Microsoft, Foursquare). {dogrulanmadi(y) ? 'Bu yer doğrulanmadı; taşınmış ya da kapanmış olabilir.' : `Bu yerin var olma güveni %${y.g}.`}</> : <>Kaynak: OpenStreetMap{veriTarihi() && `, ${new Date(veriTarihi()).toLocaleDateString('tr-TR')}`}. Bilgi yanlışsa <a href={osmAdres(y.id)} target="_blank" rel="noreferrer">buradan düzeltebilirsin</a>.</>}</p>}
      </div>
    </section>
  );
}

function GoogleBolumu({ y }: { y: Yer }) {
  const kutu = useRef<HTMLDivElement>(null);
  const [durum, setDurum] = useState<'kapali' | 'yukleniyor' | 'hazir' | 'yok' | 'hata'>('kapali');
  useEffect(() => {
    const f = () => setDurum('hata');
    document.addEventListener('google-anahtar', f);
    return () => document.removeEventListener('google-anahtar', f);
  }, []);
  if (!googleVar) return null;
  const ac = async () => {
    setDurum('yukleniyor');
    try { setDurum((await googleKarti(kutu.current!, y)) ? 'hazir' : 'yok'); } catch { setDurum('hata'); }
  };
  return (
    <div className="google">
      {durum === 'kapali' && <button className="google-ac" onClick={ac}>Google puanı, yorumları ve fotoğrafları</button>}
      {durum === 'yukleniyor' && <p className="aciklama" role="status">Google’dan yükleniyor…</p>}
      {durum === 'yok' && <p className="aciklama">Bu yer Google’da aynı adla bulunamadı.</p>}
      {durum === 'hata' && <p className="aciklama">Google yorumları şu an açılamıyor.</p>}
      {durum === 'hazir' && <p className="aciklama">Aşağıdaki bilgiler Google’dan gelir.</p>}
      <div ref={kutu} hidden={durum !== 'hazir' && durum !== 'yukleniyor'} />
    </div>
  );
}
