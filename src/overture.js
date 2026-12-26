// Overture Maps yer kayıtlarını (Meta, Microsoft, Foursquare ve başkaları) uygulamanın biçimine çevirir.
import { KARO } from './osm.js';
import { adDuzelt, adinaGore, yemekTuru } from './tur.js';

/** 0,6 altı "Doğrulanmadı" diye gösterilir; bu puanın altındakiler haritada hiç durmaz. */
export const EN_AZ_GUVEN = 0.5;
/** Kaynağında bu kadar aydır güncellenmeyen kayıt kapanmış olabilir; yalnızca aramada çıkar. */
export const ESKI_AY = 18;
/** Bu puana kadar olanlar haritada durmaz; yalnızca adıyla arandığında "doğrulanmadı" notuyla çıkar. */
export const EN_AZ_ARAMA = 0.2;
/** Bundan çok yeri olan karo dörde bölünür. */
export const BOLME = 3000;

const TUR = {
  furniture_store: 'furniture', shoe_store: 'shoes', bookstore: 'books', electronics_store: 'electronics', mobile_phone_store: 'mobile_phone',
  jewelry_store: 'jewelry', eyewear_store: 'optician', florist: 'florist', flowers_and_gifts_store: 'gift', gift_shop: 'gift', pet_store: 'pet', toy_store: 'toys',
  butcher_shop: 'butcher', produce_store: 'greengrocer', convenience_store: 'convenience', grocery_store: 'supermarket', supermarket: 'supermarket',
  shopping_mall: 'mall', department_store: 'department_store', sporting_goods_store: 'sports', bicycle_shop: 'bicycle', antique_store: 'antiques',
  second_hand_store: 'second_hand', hardware_store: 'hardware', home_improvement_store: 'doityourself', building_supply_store: 'doityourself', paint_store: 'paint',
  hair_salon: 'hairdresser', barber: 'hairdresser', beauty_salon: 'beauty', nail_salon: 'beauty', bakery: 'bakery', delicatessen: 'deli', home_goods_store: 'houseware',
  cosmetics_and_fragrance_store: 'cosmetics', beauty_supply_store: 'cosmetics', stationery_store: 'stationery', office_supply_store: 'stationery',
  dry_cleaner: 'dry_cleaning', laundromat: 'laundry', locksmith: 'locksmith', tobacco_shop: 'tobacco', liquor_store: 'alcohol'
};
const MUTFAK = [
  [/pizza/, 'pizza'], [/burger/, 'burger'], [/kebab/, 'kebab'], [/turkish/, 'turkish'], [/seafood|fish/, 'fish'], [/italian/, 'italian'], [/sushi/, 'sushi'],
  [/breakfast/, 'breakfast'], [/chicken/, 'chicken'], [/steak/, 'steak_house'], [/ice_cream/, 'ice_cream'], [/soup/, 'soup']
];

const YEMEK_ADI = /waff?le|kumpir|kafe|cafe|coffee|kahve|restoran|restaurant|lokanta|pastane|kebap|döner|pide|köfte|börek|künefe/i;

/** @param {string[]} h Overture sınıf yolu, genelden özele */
export function kategoriOv(h, ad = '') {
  const ust = h[0], son = h.at(-1) || '', var_ = (...a) => a.some((x) => h.includes(x));
  if (ust === 'food_and_drink') {
    if (h.length < 2) return null;
    if (var_('bakery')) return 'firin';
    if (/dessert|ice_cream|frozen_yogurt|cupcake|donut|chocolat|candy|patisserie|cake|waffle/.test(son)) return 'tatli';
    if (var_('cafe', 'coffee_shop', 'tea_room', 'non_alcoholic_beverage_venue')) return 'kafe';
    if (var_('delicatessen')) return 'market';
    return 'restoran';
  }
  if (ust === 'shopping') {
    if (var_('vehicle_dealer', 'online_shop', 'wholesale_store') || h.length < 2) return null;
    if (var_('pharmacy')) return 'eczane';
    if (/chocolat|candy|patisserie|dessert/.test(son)) return 'tatli';
    if (var_('hardware_store', 'home_improvement_store', 'building_supply_store', 'paint_store', 'lumber_store')) return 'nalbur';
    if (var_('food_and_beverage_store', 'convenience_store', 'superstore', 'grocery_store')) return 'market';
    return 'magaza';
  }
  if (ust === 'lifestyle_services') return var_('hair_salon', 'barber', 'beauty_salon', 'nail_salon') ? 'kuafor' : null;
  if (ust === 'travel_and_transportation') {
    if (var_('gas_station', 'fueling_station')) return 'yakit';
    if (/ev_charging|charging_station/.test(son)) return 'sarj';
    if (/^parking|parking_(lot|garage)/.test(son)) return 'otopark';
    if (/automotive_repair|tire_dealer|car_wash/.test(h.join(' '))) return 'magaza';
    return null;
  }
  // Şubesi olan bazı yeme içme yerleri kaynakta "ikram hizmeti" diye geçer; adı açıkça yemek yeriyse alınır.
  if (son === 'caterer') return YEMEK_ADI.test(ad) ? 'restoran' : null;
  if (ust === 'services_and_business') return /^(locksmith|dry_cleaner|laundromat)$/.test(son) ? (son === 'locksmith' ? 'nalbur' : 'magaza') : null;
  return null;
}

/** Tek kayıt. Gösterilmeyecekse null. */
export function cevirOv(r, enAz = EN_AZ_GUVEN) {
  if (!(r.confidence >= enAz) || /closed/.test(r.operating_status || '')) return null;
  if (r.addresses?.[0]?.country && r.addresses[0].country !== 'TR') return null;
  // Bazı zincirlerde ad yerine şube adresi yazar ("Sevenler Cad Sancaktepe"); marka adı kullanılır.
  const kaynak = r.sources?.[0] || {}, marka = r.brand?.names?.primary;
  const ad = adDuzelt(kaynak.dataset === 'AllThePlaces' && marka ? marka : r.names?.primary || '').replace(/\s+/g, ' ').trim();
  if (ad.length < 2 || ad.length > 70 || !/\p{L}/u.test(ad)) return null;
  const h = r.taxonomy?.hierarchy || [], { kat, tur: adTur } = adinaGore(ad, kategoriOv(h, ad), h);
  if (!kat) return null;
  const son = h.at(-1), p = { id: 'o' + r.id, ad, kat, lat: +((r.bbox.ymin + r.bbox.ymax) / 2).toFixed(5), lon: +((r.bbox.xmin + r.bbox.xmax) / 2).toFixed(5) };
  const ekle = (k, v) => { if (v) p[k] = v; };
  ekle('tel', r.phones?.[0]);
  ekle('web', r.websites?.[0]?.slice(0, 200));
  ekle('adres', r.addresses?.[0]?.freeform?.replace(/\s+/g, ' ').trim().slice(0, 120));
  ekle('tur', adTur || (kat === 'restoran' && yemekTuru(ad)) || TUR[son] || (h.includes('clothing_store') ? 'clothes' : /automotive_repair|tire_dealer/.test(h.join(' ')) ? 'car_repair' : undefined));
  if (kat === 'restoran' || kat === 'tatli') ekle('mutfak', MUTFAK.find(([d]) => d.test(son))?.[1]);
  p.g = Math.round(r.confidence * 100);
  const z = kaynak.update_time ? new Date(kaynak.update_time) : null;
  if (z && z.getTime() > 0) p.z = z.toISOString().slice(0, 7);
  return p;
}

/** Konumu bilinmediği için mahalle ya da ilçe ortasına konmuş kayıtlar aynı noktada yığılır; yanlış yer göstermemek için atılır. */
export function yiginAt(yerler) {
  const n = new Map(), a = (p) => p.lat.toFixed(4) + ',' + p.lon.toFixed(4) + ',' + p.lat + ',' + p.lon;
  for (const p of yerler) n.set(a(p), (n.get(a(p)) || 0) + 1);
  return yerler.filter((p) => n.get(a(p)) <= 4);
}
/** @param {string|undefined} z "2026-12" biçiminde son güncelleme */
export const kacAy = (z, simdi = new Date()) => (z ? (simdi.getFullYear() - +z.slice(0, 4)) * 12 + simdi.getMonth() + 1 - +z.slice(5, 7) : 0);
export const karoNo = (p) => [Math.floor(p.lat / KARO + 1e-9), Math.floor(p.lon / KARO + 1e-9)];
