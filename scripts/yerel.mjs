// AllThePlaces'te bulunmayan yerel zincirler. Şube konumları şirketin kendi mağaza sayfasındaki harita bağlantılarından okunur (haftada bir).
const KIM = { 'User-Agent': 'Buralarda (+https://github.com/Bilgin88/buralarda)' };
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const coz = (h) => h.replace(/\\u0026|&amp;/g, '&').replace(/\\u003d/g, '=').replace(/%2C/gi, ',').replace(/%40/g, '@').replace(/%21/g, '!').replace(/\\\//g, '/');
const metre = (a, b) => Math.hypot((a[0] - b[0]) * 111_200, (a[1] - b[1]) * 84_000);

/** Sayfadaki harita bağlantılarının gösterdiği noktalar. İşaretin kendi yeri (!3d!4d) varsa o, yoksa bağlantıdaki konum. */
export function konumlar(html) {
  const l = [];
  for (const [b] of coz(html).matchAll(/https?:\/\/(?:www\.)?(?:google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)[^"'<>\s\\]*/g)) {
    const m = /!3d(\d\d\.\d+)!4d(\d\d\.\d+)/.exec(b) || /[?&]q=(\d\d\.\d+),\s*(\d\d\.\d+)/.exec(b) || /@(\d\d\.\d+),(\d\d\.\d+)/.exec(b);
    if (!m) continue;
    const y = +m[1], x = +m[2];
    if (y > 35.8 && y < 42.2 && x > 25.6 && x < 44.9 && !l.some((k) => metre(k, [y, x]) < 5)) l.push([y, x]);
  }
  return l;
}
export const yerYap = (zincir, ad, web, ay, [lat, lon], tel, adres) => ({
  id: `z${zincir}-${Math.round(lat * 1e4)}-${Math.round(lon * 1e4)}`, ad, kat: 'market', lat, lon, z: ay, ...(tel && { tel: '+90' + tel }), web, ...(adres && { adres }), tur: 'supermarket'
});

async function sayfa(u) {
  for (let i = 1; ; i++) try {
    const y = await fetch(u, { headers: KIM, signal: AbortSignal.timeout(40_000) });
    if (!y.ok) throw new Error('HTTP ' + y.status);
    return await y.text();
  } catch (e) { if (i >= 3) throw e; await bekle(3000 * i); }
}

async function hakmar(ay) {
  const u = 'https://hakmarexpress.com.tr/magazalar', l = [];
  let toplam = 0;
  for (let n = 1, bos = 0; n <= 80 && bos < 2; n++) {
    const h = await sayfa(`${u}?page=${n}`);
    toplam ||= +(/(\d{3,4})(?:<!--.*?-->|<[^>]+>|\s)*Mağaza/.exec(h)?.[1] || 0);
    const yeni = konumlar(h).filter((k) => !l.some((x) => metre(x, k) < 5));
    l.push(...yeni); bos = yeni.length ? 0 : bos + 1;
    await bekle(400);
  }
  console.log(`Hakmar Express: ${l.length} konum (sitede yazan: ${toplam || '?'})`);
  // Liste yarım okunduysa kullanılmaz; yoksa açık mağazalar "listede yok" sayılırdı.
  if (l.length < Math.max(500, toplam * 0.9)) throw new Error('liste eksik');
  return l.map((k) => yerYap('hakmar', 'Hakmar Express', u, ay, k, '8507555858'));
}

/** Özkuruşlar'ın sayfasından okunan adres ve telefonlar (26 Aralık 2026). Konumlar her hafta sayfayla karşılaştırılır. */
export const OZKURUSLAR = [
  [40.93633, 29.12234, '2163050351', 'Feyzullah Mah. Bağdat Cad. No: 234/A-D, Maltepe'], [40.97957, 29.11532, '2164697104', 'Küçükbakkalköy Mah. Fevzipaşa Cad. No: 22A, Ataşehir'],
  [41.01568, 29.19008, '2166420929', 'Çamlık Mah. Şahinbey Cad. No: 2/2A, Çekmeköy'], [40.9268, 29.15506, '2164270034', 'Gülsuyu Mah. Fevzi Çakmak Cad. No: 20-22A, Maltepe'],
  [41.00847, 29.21217, '2166214438', 'Sarıgazi Mah. Atatürk Cad. No: 104A, Sancaktepe'], [40.96231, 29.08339, '2163806438', 'Suadiye Mah. Ayşeçavuş Cad. No: 19C, Kadıköy'],
  [41.0219, 29.11384, '2163163757', 'Atakent Mah. Mithatpaşa Cad. No: 116B, Ümraniye'], [40.92082, 29.2243, '2164520507', 'Yakacık Yeni Mah. Samandıra Cad. No: 20, Kartal'],
  [41.02564, 29.02033, '2165534600', 'Sultantepe Mah. Selmanıpaşa Cad. No: 63H, Üsküdar'], [41.01063, 29.03427, '2164740325', 'Barbaros Mah. Bekir Sıtkı Sezgin Sok. No: 18C, Üsküdar'],
  [40.98445, 29.05509, '2165662526', 'Feneryolu Mah. Camtepe Sok. No: 1B, Kadıköy'], [40.89149, 29.21937, '2163064030', 'Yalı Mah. Gökhan Yavuz Sok. No: 8A, Kartal'],
  [40.99761, 29.13841, '2163655595', 'Tatlısu Mah. Çetin Cad. No: 74/1, Ümraniye'], [40.93627, 29.2187, '2164758500', 'Uğur Mumcu Mah. Şeyh Şamil Cad. No: 4A, Kartal'],
  [40.9761, 29.11164, '2165746994', 'İçerenköy Mah. Küçükbakkalköy Yolu Cad. No: 33/1, Ataşehir'], [41.00816, 29.2383, '2165613910', 'Merve Mah. Atatürk Cad. No: 270/A-B, Sancaktepe'],
  [41.01036, 29.1931, '2164202074', 'Meclis Mah. Barbaros Cad. No: 3, Sancaktepe'], [40.98682, 29.23179, '2165613057', 'Osmangazi Mah. Atayolu Cad. No: 14/1-6, Sancaktepe'],
  [40.9815, 29.2573, '2165921500', 'Adil Mah. Polonez Cad. No: 14-18/1, Sultanbeyli'], [41.07617, 29.06823, '2163320766', 'Göksu Mah. Sadri Alışık Cad. No: 67, Beykoz'],
  [40.92439, 29.30452, '2164825253', 'Yenişehir Mah. Akkaya Sok. No: 11-18, Pendik'], [40.96057, 29.0924, '2163614142', 'Bostancı Mah. Ardıç Sok. No: 16A-16B, Kadıköy'],
  [40.98907, 29.14656, '2163130288', 'Mevlana Mah. Kıbrıs Cad. No: 2, Ataşehir'], [40.8884, 29.22316, '2165061312', 'Yeni Mah. Şehit Miralay Nazım Bey Cad. No: 30A, Pendik'],
  [41.01908, 29.13225, '2166124900', 'Ihlamurkuyu Mah. Alemdağ Cad. No: 241, Ümraniye'], [41.39565, 33.7857, '3662222611', 'Mehmet Akif Ersoy Mah. Rauf Denktaş Cad. No: 24/A, Kastamonu'],
  [40.97333, 29.07233, '2167551146', 'Erenköy Mah. Ethemefendi Cad. No: 67A, Kadıköy'], [40.93773, 29.29262, '', 'Yenişehir Mah. Eşref Bitlis Blv. No: 15J/1, Pendik'],
  [41.00991, 29.17159, '2167845082', 'Esenşehir Mah. Kürkçüler Cad. Blok 51G, Ümraniye'], [41.04822, 29.2432, '', 'Çatalmeşe Mah. Saray Cad. No: 251-257AC, Çekmeköy'],
  [40.93376, 29.13309, '', 'Altayçeşme Mah. Varna Sok. No: 11B, Maltepe'], [41.02609, 29.18116, '2164206758', 'Mimarsinan Mah. Ulubatlı Hasan Cad. No: 75A-B, Çekmeköy']
];
/** Sayfadan kalkan şube bizden de kalkar, yeni şube adressiz eklenir. Sayfanın çoğu okunamadıysa bilinen liste kalır. */
export function ozkurusBirlestir(bulunan, ay) {
  const web = 'https://www.ozkuruslar.com.tr/magazalar', yap = ([y, x, tel, adres]) => yerYap('ozkuruslar', 'Özkuruşlar', web, ay, [y, x], tel, adres);
  const duran = OZKURUSLAR.filter((s) => bulunan.some((k) => metre(k, s) < 250));
  if (duran.length < OZKURUSLAR.length * 0.7) return { l: OZKURUSLAR.map((s) => ({ ...yap(s), z: '2026-12' })), okundu: false };
  return { l: [...duran.map(yap), ...bulunan.filter((k) => !OZKURUSLAR.some((s) => metre(k, s) < 250)).map(yap)], okundu: true };
}
async function ozkuruslar(ay) {
  let k = [];
  try { k = konumlar(await sayfa('https://www.ozkuruslar.com.tr/magazalar')); } catch (e) { console.log('Özkuruşlar sayfası okunamadı: ' + e.message); }
  const { l, okundu } = ozkurusBirlestir(k, ay);
  console.log(`Özkuruşlar: sayfada ${k.length} konum, ${l.length} şube${okundu ? '' : ' (bilinen liste)'}`);
  return l;
}

export async function yerelCek(eski, ay) {
  const s = {};
  for (const [ad, is] of Object.entries({ hakmar, ozkuruslar })) {
    try { s[ad] = await is(ay); } catch (e) { console.log(`${ad}: ${e.message}, önceki liste kullanılıyor.`); if (eski?.[ad]) s[ad] = eski[ad]; }
  }
  return s;
}
