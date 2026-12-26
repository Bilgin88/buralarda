// Kaynaklar türü sık sık yanlış ya da eksik verir ("Kral Çiğköfte" → kafe, "X Eczanesi" → doktor). Tabeladaki ad türü açıkça söylüyorsa ona uyulur.
import { duzle } from './ad.ts';

/** Yemek yerinin ne sattığı, adından. Sıra önemlidir: "Çiğ köfte" önce, "köfte" sonra. */
const YEMEK = [
  [/cig ?kofte|komagene|\boses\b/, 'cigkofte'], [/kokorec/, 'kokorec'], [/tantuni/, 'tantuni'], [/lahmacun/, 'lahmacun'], [/\bpide(ci|si)?\b/, 'pide'], [/\bdoner(ci|cisi)?\b/, 'doner'],
  [/kebap|kebab|ocakbasi/, 'kebab'], [/\bpizza/, 'pizza'], [/burger/, 'burger'], [/kofte/, 'kofte'], [/\bcorba/, 'soup'], [/\btavuk|\bpilic|chicken/, 'chicken'], [/\bbalik(ci|cisi)?\b/, 'fish'],
  [/kumpir/, 'kumpir'], [/\bmanti/, 'manti'], [/\bborek/, 'borek'], [/ev yemek|esnaf lokanta/, 'local']
];
export const yemekTuru = (ad) => { const a = duzle(ad); return YEMEK.find(([r]) => r.test(a))?.[1]; };

const YEMEKCI = /kebap|kebab|doner|lahmacun|\bpide|kokorec|tantuni|\bcorba|lokanta|restoran|restaurant|cig ?kofte|komagene|izgara|steak|ocakbasi|\bkofte/;
/** Yemek yeri diye verilmiş ama adı başka iş söyleyen firmalar ("X Isıtma ve Soğutma" → restoran) */
const YEMEK_DEGIL = /\b(isitma|sogutma|klima|kombi|tesisat|insaat|yapi|mobilya|aksesuar|tekstil|konfeksiyon|elektrik|elektronik|emlak|gayrimenkul|sigorta|bardak|bardaklari|ambalaj|matbaa|reklam|otomotiv|oto|lojistik|nakliyat|muhendislik|makine|makina|teknik|holding|duragi|okulu|dernegi|kirala)\b/;
const KAFE = /\b(cafe|kafe|coffee|kiraathane(si)?|kahve(si|ci|cisi|evi)?|cay (evi|bahcesi|ocagi))\b/;
/** Bu üst sınıflarda ad yanıltır: "Fırın Mahallesi Okulu", "Pastane Sokağı Parkı", "Kasaplar Camii" */
const BASKA = new Set(['education', 'lodging', 'geographic_entities', 'community_and_government', 'cultural_and_historic', 'health_care', 'sports_and_recreation']);

/**
 * @param {string} ad @param {string|null} kat kaynağın söylediği tür @param {string[]} h kaynağın sınıf yolu
 * @returns {{kat: string|null, tur?: string}} kat null ise gösterilmez
 */
export function adinaGore(ad, kat, h = []) {
  const a = duzle(ad).replace(/[^a-z0-9]+/g, ' ').trim(), var_ = (r) => r.test(a), ust = h[0], son = h.at(-1) || '';
  if (/^(atm|package_locker|hospital)$/.test(son)) return { kat };
  if (var_(/\beczane(si|sinin)?\b|\bpharmacy\b/) && !var_(/\b(depo|deposu|odasi|teknik|kozmetik|sokak|sokagi|durak|duragi|otopark|cafe|kafe)\b/)) return { kat: 'eczane' };
  // Eczane kaydı can yakar: adı eczaneye benzemeyen (medikal, sağlık ocağı, tarım ilacı) kayıt eczane diye gösterilmez.
  if (kat === 'eczane') return var_(/ecz|farma|pharma/) ? { kat } : var_(/medikal|medical|ortopedi|rossmann|gratis|kozmetik|optik/) ? { kat: 'magaza' } : { kat: null };
  if (kat === null && BASKA.has(ust)) return { kat };
  const yemekci = var_(YEMEKCI), kafe = var_(KAFE);
  if (var_(/cig ?kofte|komagene/)) return { kat: 'restoran' };
  if (['restoran', 'kafe', 'tatli', 'firin'].includes(kat) && !yemekci && !kafe && var_(YEMEK_DEGIL)) return { kat: null };
  if (kat === 'market' && var_(/\b(insaat|tesisat|kombi|klima|mobilya|mimarlik)\b/)) return { kat: null };
  if (kat === 'yakit' && var_(/\b(sarj|esarj|charging|zes|trugo)\b/)) return { kat: 'sarj' };
  if (kat === 'tatli' && var_(/\b(kebap|kebab|lahmacun|doner|pide)\b/) && !var_(/tatli|kunefe|baklava|pasta/)) return { kat: 'restoran' };
  const yeme = !kat || ['restoran', 'kafe', 'firin', 'tatli', 'market', 'magaza'].includes(kat);
  if (yeme && !yemekci && !kafe) {
    if (var_(/\b(firin|firini|firincilik|firincisi|unlu mamul(ler|leri)?|ekmek(ci|cisi)?|simit(ci|cisi)?)\b/) && !var_(/mobilya|elektrik|servis|makina|makine|endustri|sanayi|boya|oto|sokak|sokagi|duragi/)) return { kat: 'firin', tur: 'bakery' };
    if (var_(/\b(pastane|pastanesi|pastaneleri|pastacilik)\b/)) return { kat: 'tatli', tur: 'pastry' };
    if (var_(/\b(kasap|kasabi|kasaplik|et market)\b/)) return { kat: 'market', tur: 'butcher' };
    if (var_(/\b(manav|manavi)\b/)) return { kat: 'market', tur: 'greengrocer' };
    if (var_(/\b(kuruyemis|kuruyemisci|kuruyemiscilik)\b/)) return { kat: 'market', tur: 'nuts' };
    if (var_(/\btekel (bayi|bayii|shop|market)\b/)) return { kat: 'market', tur: 'alcohol' };
    if (var_(/\bbakkal(i|iye|iyesi)?\b/)) return { kat: 'market', tur: 'convenience' };
  }
  if (yeme || kat === 'nalbur') if (var_(/\b(nalbur|nalburiye|hirdavat|hirdavatci|yapi market(i)?)\b/)) return { kat: 'nalbur', tur: var_(/yapi market/) ? 'doityourself' : 'hardware' };
  if (!yemekci && !kafe && (!kat || ['restoran', 'kafe', 'magaza'].includes(kat)) && var_(/\b(market|marketi|supermarket|supermarketi|hipermarket|gross)\b/)
    && !var_(/elektr|mobil|hali|oto|telefon|\bpet\b|sanal|digital|dijital|boya|insaat|muzik|bilgisayar|perde|tekstil|giyim|kozmetik|aksesuar|spor|kirtasiye|oyuncak|\bai\b|ayakkabi|parfum|beyaz esya|iletisim|gsm|tasarim|reklam|ajans/)) return { kat: 'market', tur: 'supermarket' };
  if ((!kat || kat === 'magaza') && var_(/\b(kuafor|kuaforu|kuaforler|berber|berberi|hair|hairdresser|barber|guzellik (salonu|merkezi|stüdyosu|studyosu))\b/) && !var_(/\b(oto|car|pet|kopek|malzeme|malzemeleri|mobilya|kursu|akademi)\b/)) return { kat: 'kuafor' };
  if (!kat) {
    const belirsiz = !ust || ['food_and_drink', 'shopping'].includes(ust) || ust === 'arts_and_entertainment' || /professional_service|event_or_party|party_and_event/.test(son);
    if (belirsiz && yemekci) return { kat: 'restoran' };
    if (belirsiz && kafe && !var_(/internet|playstation|\bps\b|oyun/)) return { kat: 'kafe' };
    if (var_(/\b(cicekci|cicekcilik|cicekcisi|cicek evi)\b/)) return { kat: 'magaza', tur: 'florist' };
    if (var_(/\bterzi(si)?\b/) || /^tailor$|sewing_and_alterations/.test(son)) return { kat: 'magaza', tur: 'tailor' };
    if (var_(/\b(oto (tamir|servis|lastik|elektrik|yikama)|lastikci|oto kuafor)\w*/)) return { kat: 'magaza', tur: 'car_repair' };
  }
  if (kat === 'kafe' && yemekci && !kafe) return { kat: 'restoran' };
  if (kat === 'firin' && yemekci && !var_(/unlu|ekmek|pastane/)) return { kat: 'restoran' };
  return { kat };
}
/** Çeviriyle gelen adlar: "Karakas Pharmacy" → "Karakas Eczanesi" */
export const adDuzelt = (ad) => ad.replace(/^(.{2,}?)\s+Pharmacy$/i, '$1 Eczanesi');
