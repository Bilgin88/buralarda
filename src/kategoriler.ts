export type Kat =
  | 'restoran' | 'tatli' | 'kafe' | 'firin' | 'kuafor' | 'nalbur' | 'magaza' | 'market' | 'eczane'
  | 'yakit' | 'sarj' | 'tuvalet' | 'otopark' | 'sokak';

export interface KatBilgi { ad: string; tekil: string; renk: string; ikon: string }

/** İkonlar 24x24 çizgi yollarıdır. */
export const KAT: Record<Kat, KatBilgi> = {
  restoran: { ad: 'Restoranlar', tekil: 'Restoran', renk: '#D43D2A', ikon: 'M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 1-3 4-3 7h3v11' },
  tatli: { ad: 'Waffle ve tatlı', tekil: 'Tatlıcı', renk: '#B4560F', ikon: 'M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16' },
  kafe: { ad: 'Kafeler', tekil: 'Kafe', renk: '#7A4A2B', ikon: 'M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9h2a2.5 2.5 0 0 1 0 5h-2M8 2v3M12 2v3' },
  firin: { ad: 'Fırınlar', tekil: 'Fırın', renk: '#946000', ikon: 'M5 11a4 4 0 0 1 2-7h10a4 4 0 0 1 2 7v9H5zM10 9l-1 3M14 9l-1 3' },
  kuafor: { ad: 'Kuaförler', tekil: 'Kuaför ve güzellik', renk: '#C02672', ikon: 'M6 3a3 3 0 1 0 0 6a3 3 0 1 0 0-6M6 15a3 3 0 1 0 0 6a3 3 0 1 0 0-6M8.5 7.7L20 18M8.5 16.3L20 6' },
  nalbur: { ad: 'Nalburlar', tekil: 'Nalbur ve yapı', renk: '#3F5A78', ikon: 'M14 4l6 6-2.5 2.5-2-2L6 20l-3-3 9.5-9.5-2-2C12 4 13 3.5 14 4' },
  magaza: { ad: 'AVM ve mağaza', tekil: 'Mağaza', renk: '#6B4FD0', ikon: 'M5 8h14l1 13H4zM8.5 8V6.5a3.5 3.5 0 0 1 7 0V8' },
  market: { ad: 'Market ve manav', tekil: 'Market', renk: '#2F7D32', ikon: 'M3 4h2.5l2.5 11h10l2-8H6.5M9 19.5a1 1 0 1 0 .01 0M17 19.5a1 1 0 1 0 .01 0' },
  eczane: { ad: 'Eczaneler', tekil: 'Eczane', renk: '#0A7A52', ikon: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z' },
  yakit: { ad: 'Yakıt', tekil: 'Akaryakıt istasyonu', renk: '#A32020', ikon: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M7 7h4v4H7zM14 12h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3' },
  sarj: { ad: 'Şarj', tekil: 'Şarj istasyonu', renk: '#00718A', ikon: 'M13 2L5 14h6l-1 8 9-13h-6z' },
  tuvalet: { ad: 'Tuvaletler', tekil: 'Tuvalet', renk: '#2A62B8', ikon: 'M7 3a2 2 0 1 0 .01 0M17 3a2 2 0 1 0 .01 0M12 3v18M5 9h4v6H8v6H6v-6H5zM17 9l-2.5 7H16v5h2v-5h1.5z' },
  otopark: { ad: 'Otoparklar', tekil: 'Otopark', renk: '#1F4FB8', ikon: 'M8 20V4h5a4.5 4.5 0 0 1 0 9H8' },
  sokak: { ad: 'Sokakta park', tekil: 'Sokak kenarı park', renk: '#0A7A44', ikon: 'M8 20V4h5a4.5 4.5 0 0 1 0 9H8' }
};

/** Sol menüde görünen sıra. Otopark ve sokak parkı Park bölümündedir. */
export const MENU: Kat[] = ['restoran', 'tatli', 'kafe', 'firin', 'kuafor', 'nalbur', 'magaza', 'market', 'eczane', 'yakit', 'sarj', 'tuvalet'];
export const TUMU_IKON = 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z';

const MUTFAK: Record<string, string> = {
  turkish: 'Türk mutfağı', kebab: 'Kebap', pizza: 'Pizza', burger: 'Burger', fish: 'Balık', seafood: 'Deniz ürünleri',
  coffee_shop: 'Kahve', coffee: 'Kahve', ice_cream: 'Dondurma', dessert: 'Tatlı', cake: 'Pasta', waffle: 'Waffle', crepe: 'Krep',
  breakfast: 'Kahvaltı', italian: 'İtalyan mutfağı', sushi: 'Suşi', japanese: 'Japon mutfağı', asian: 'Asya mutfağı',
  chinese: 'Çin mutfağı', mexican: 'Meksika mutfağı', vegan: 'Vegan', vegetarian: 'Vejetaryen', chicken: 'Tavuk',
  sandwich: 'Sandviç', soup: 'Çorba', steak_house: 'Et', grill: 'Izgara', pide: 'Pide', lahmacun: 'Lahmacun',
  meatball: 'Köfte', kofte: 'Köfte', doner: 'Döner', döner: 'Döner', regional: 'Yöresel yemekler', pasta: 'Makarna',
  international: 'Dünya mutfağı', local: 'Ev yemekleri', baklava: 'Baklava', tea: 'Çay', meze: 'Meze', kumpir: 'Kumpir',
  american: 'Amerikan mutfağı', noodle: 'Noodle', börek: 'Börek', borek: 'Börek', bakery: 'Unlu mamuller', manti: 'Mantı'
};
export const mutfakListe = (m?: string) =>
  (m || '').split(';').map((x) => x.trim()).filter(Boolean)
    .map((x) => MUTFAK[x.toLowerCase()] || x.replace(/_/g, ' ').replace(/^./, (h) => h.toLocaleUpperCase('tr')));

const DUKKAN: Record<string, string> = {
  hairdresser: 'Kuaför', beauty: 'Güzellik salonu', hardware: 'Nalbur', doityourself: 'Yapı market', paint: 'Boyacı',
  electrical: 'Elektrikçi', locksmith: 'Anahtarcı', supermarket: 'Süpermarket', convenience: 'Bakkal', greengrocer: 'Manav',
  butcher: 'Kasap', deli: 'Şarküteri', seafood: 'Balıkçı', nuts: 'Kuruyemişçi', spices: 'Baharatçı', mall: 'AVM', clothes: 'Giyim',
  shoes: 'Ayakkabı', books: 'Kitapçı', stationery: 'Kırtasiye', electronics: 'Elektronik', mobile_phone: 'Telefoncu',
  jewelry: 'Kuyumcu', optician: 'Optik', florist: 'Çiçekçi', furniture: 'Mobilya', toys: 'Oyuncakçı', gift: 'Hediyelik',
  tailor: 'Terzi', dry_cleaning: 'Kuru temizleme', laundry: 'Çamaşırhane', pet: 'Petshop', cosmetics: 'Kozmetik',
  sports: 'Spor', bicycle: 'Bisikletçi', car_repair: 'Oto tamir', kiosk: 'Büfe', tobacco: 'Tekel', alcohol: 'Tekel',
  pastry: 'Pastane', confectionery: 'Şekerlemeci', chocolate: 'Çikolatacı', bakery: 'Fırın', coffee: 'Kahveci',
  cigkofte: 'Çiğ köfteci', doner: 'Dönerci', kebab: 'Kebapçı', pide: 'Pideci', lahmacun: 'Lahmacuncu', kofte: 'Köfteci', soup: 'Çorbacı', chicken: 'Tavukçu',
  fish: 'Balıkçı lokantası', kokorec: 'Kokoreççi', tantuni: 'Tantunici', burger: 'Burgerci', pizza: 'Pizzacı', kumpir: 'Kumpirci', manti: 'Mantıcı', borek: 'Börekçi', local: 'Ev yemekleri',
  department_store: 'Büyük mağaza', copyshop: 'Fotokopici', travel_agency: 'Seyahat acentesi', antiques: 'Antikacı',
  second_hand: 'İkinci el', houseware: 'Züccaciye', bag: 'Çanta', computer: 'Bilgisayar', music: 'Müzik', herbalist: 'Aktar'
};
export const yerTuru = (kat: Kat, tur?: string) => (tur && DUKKAN[tur]) || KAT[kat].tekil;

/** Restoran seçilince tek dokunuşla daraltan aramalar */
export const YEMEKLER = ['Çiğ köfte', 'Döner', 'Kebap', 'Pide', 'Lahmacun', 'Köfte', 'Burger', 'Pizza', 'Tavuk', 'Balık', 'Çorba', 'Ev yemekleri'];

/** Aramada kabul edilen gündelik karşılıklar */
export const ES_ANLAM: Partial<Record<Kat, string>> = {
  kuafor: 'berber saç', yakit: 'benzin benzinlik mazot motorin lpg petrol', sarj: 'elektrikli araç şarj', market: 'bakkal', tuvalet: 'wc lavabo',
  kafe: 'kahve kahveci çay', firin: 'ekmek pastane', nalbur: 'hırdavat boya yapı', eczane: 'ilaç', restoran: 'yemek lokanta', tatli: 'tatlıcı pastane dessert', magaza: 'dükkan'
};
