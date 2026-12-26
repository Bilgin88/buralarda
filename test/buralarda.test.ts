import { describe, expect, it } from 'vitest';
import { cevir, isparkCevir, kategori, sorgu } from '../src/osm.js';
import { yerSaati, saatBilgisi, saatDen, saatE } from '../src/saat';
import { oneriler, vakit } from '../src/oneri';
import { ILLER } from '../src/iller';
import { mesafe, yuru, type Yer } from '../src/veri';

const an = (s: string) => new Date(s); // yerel saat
const saat = (h: number, m = 0) => new Date(2026, 11, 24, h, m);

describe('çalışma saati', () => {
  it('açık yer: ne zamandan beri ve ne zamana kadar', () => {
    const s = saatBilgisi('Mo-Su 09:00-23:00', an('2026-12-24T20:18:00'));
    expect(s.durum).toBe('acik');
    expect(s.uzun).toBe('09.00’dan beri açık, 23.00 kapanış');
    expect(s.kisa).toBe('23.00’e kadar açık');
    expect(s.aralik[0].sol).toBeCloseTo(37.5);
  });
  it('gece yarısını geçen saat', () => {
    const s = saatBilgisi('Mo-Su 12:00-01:00', an('2026-12-25T00:10:00'));
    expect(s.durum).toBe('kapaniyor');
    expect(s.kisa).toBe('50 dk sonra kapanır');
  });
  it('gün içinde iki vardiya', () => {
    expect(saatBilgisi('Mo-Su 11:00-15:00,18:00-23:00', an('2026-12-24T16:00:00')).kisa).toBe('Kapalı, 18.00');
  });
  it('yarın açılacak yer ve pazar kapalı', () => {
    expect(saatBilgisi('Mo-Sa 08:30-19:00', an('2026-12-24T20:00:00')).uzun).toBe('Kapalı, açılış yarın 08.30');
    expect(saatBilgisi('Mo-Fr 09:00-18:00', an('2026-12-25T20:00:00')).kisa).toBe('Kapalı, Pazartesi 09.00');
  });
  it('resmî tatilde kapalı (29 Ekim)', () => {
    expect(saatBilgisi('Mo-Su 09:00-18:00; PH off', an('2026-10-29T12:00:00')).durum).toBe('kapali');
  });
  it('PH içeren diğer yazımlar normal günde çalışır', () => {
    for (const m of ['Mo-Su,PH 09:00-18:00', 'Mo-Sa 09:00-18:00; PH,Su off', 'PH,Mo-Su 09:00-18:00', 'Mo-Su 09:00-18:00; PH 10:00-14:00', 'Mo-Su 09:00-18:00; SH off'])
      expect(saatBilgisi(m, an('2026-12-24T12:00:00')).durum, m).toBe('acik');
  });
  it('24 saat açık', () => expect(saatBilgisi('24/7', saat(3)).kisa).toBe('24 saat açık'));
  it('bilinmeyen ya da bozuk saatte "açık" demez', () => {
    expect(saatBilgisi(undefined, saat(12)).durum).toBe('bilinmiyor');
    expect(saatBilgisi('sabahtan akşama', saat(12)).durum).toBe('bilinmiyor');
  });
  it('Türkçe ekler', () => {
    expect([saat(0), saat(8), saat(20), saat(22), saat(21, 30), saat(10), saat(9)].map(saatE))
      .toEqual(['00.00’a', '08.00’e', '20.00’ye', '22.00’ye', '21.30’a', '10.00’a', '09.00’a']);
    expect([saat(5), saat(8), saat(12), saat(6), saat(8, 30)].map(saatDen))
      .toEqual(['05.00’ten', '08.00’den', '12.00’den', '06.00’dan', '08.30’dan']);
  });
});

describe('OpenStreetMap çevirisi', () => {
  it('kategoriler', () => {
    expect(kategori({ amenity: 'cafe', cuisine: 'waffle' })).toBe('tatli');
    expect(kategori({ amenity: 'restaurant', cuisine: 'kebab;dessert' })).toBe('restoran');
    expect(kategori({ shop: 'hardware' })).toBe('nalbur');
    expect(kategori({ shop: 'vacant' })).toBeNull();
    expect(kategori({ amenity: 'bank' })).toBeNull();
  });
  it('adı olmayanı, özel ve park yasağı olanı almaz', () => {
    const y = cevir([
      { type: 'node', id: 1, lat: 41, lon: 29, tags: { amenity: 'cafe', name: 'A', opening_hours: '24/7' } },
      { type: 'node', id: 1, lat: 41, lon: 29, tags: { amenity: 'cafe', name: 'A' } },
      { type: 'node', id: 2, lat: 41, lon: 29, tags: { amenity: 'cafe' } },
      { type: 'way', id: 3, center: { lat: 41, lon: 29 }, tags: { amenity: 'parking', fee: 'no' } },
      { type: 'way', id: 4, center: { lat: 41, lon: 29 }, tags: { amenity: 'parking', access: 'private' } },
      { type: 'way', id: 5, center: { lat: 41, lon: 29 }, tags: { highway: 'residential', name: 'S', 'parking:both': 'lane', 'parking:both:fee': 'no' } },
      { type: 'way', id: 6, center: { lat: 41, lon: 29 }, tags: { highway: 'residential', name: 'T', 'parking:left': 'lane', 'parking:left:restriction': 'no_parking' } }
    ]);
    expect(y.map((x) => x.id)).toEqual(['n1', 'w3', 'w5']);
    expect(y[2]).toMatchObject({ kat: 'sokak', ucret: 'no' });
  });
  it('nokta ve bina olarak iki kez girilen dükkan bir kez görünür', () => {
    const t = { amenity: 'cafe', name: 'Kahve' };
    const y = cevir([
      { type: 'node', id: 1, lat: 41, lon: 29, tags: t },
      { type: 'way', id: 2, center: { lat: 41.0001, lon: 29 }, tags: { ...t, opening_hours: '24/7' } },
      { type: 'node', id: 3, lat: 41.01, lon: 29, tags: t }
    ]);
    expect(y.map((x) => x.id)).toEqual(['w2', 'n3']);
  });
  it('sorgu tek satır kutu içerir', () => expect(sorgu([1, 2, 3, 4])).toContain('(1.00000,2.00000,3.00000,4.00000)'));
  it('İSPARK: boş yer 0 ile bilinmeyen karışmaz', () => {
    const p = isparkCevir([
      { parkID: 1, parkName: 'X', lat: '40.99', lng: '29.02', capacity: 10, emptyCapacity: 0, isOpen: 1 },
      { parkID: 2, parkName: 'Y', lat: '40.99', lng: '29.02', capacity: 10, emptyCapacity: null, isOpen: 0 },
      { parkID: 3, parkName: 'Z', lat: '', lng: '' }
    ]);
    expect(p.map((x) => [x.bos, x.acik])).toEqual([[0, true], [null, false]]);
  });
});

describe('öneri', () => {
  const y = (id: string, kat: string, lat: number, s?: string) => ({ id, ad: id, kat, lat, lon: 29.02, saat: s }) as Yer;
  it('önce bilinen açıklar, sonra muhtemel açıklar; kapalı ve uzak olan hiç', () => {
    const l = [y('uzak', 'restoran', 41.2, '24/7'), y('b', 'restoran', 40.995, 'Mo-Su 09:00-23:00'), y('a', 'restoran', 40.991, 'Mo-Su 09:00-23:00'),
      y('kapali', 'restoran', 40.99, 'Mo-Su 09:00-15:00'), y('belirsiz', 'restoran', 40.99), y('kafe', 'kafe', 40.99, '24/7')];
    expect(oneriler(l, { lat: 40.99, lon: 29.02 }, saat(20)).map((x) => x.y.id)).toEqual(['a', 'b', 'kafe', 'belirsiz']);
  });
  it('hiçbirinin saati bilinmese de akşam öneri çıkar ve tahmin olduğu yazar', () => {
    const l = [y('kafe', 'kafe', 40.992), y('eczane', 'eczane', 40.9905), y('kuafor', 'kuafor', 40.9905)];
    expect(oneriler(l, { lat: 40.99, lon: 29.02 }, saat(22, 24))).toEqual([{ y: l[0], baslik: 'Muhtemelen açık' }]);
    expect(oneriler(l, { lat: 40.99, lon: 29.02 }, saat(3))).toEqual([]);
  });
  it('eczane: gündüz muhtemelen açık, gece nöbet uyarısı', () => { expect(yerSaati({ kat: 'eczane' }, saat(12)).durum).toBe('muhtemel'); expect(yerSaati({ kat: 'eczane' }, saat(22)).kisa).toContain('Nöbetçi'); });
  it('gece ve sabah başlıkları', () => { expect(vakit(22).katlar).toContain('tatli'); expect(vakit(7).katlar).toContain('firin'); });
});

it('81 il var ve hepsi Türkiye içinde', () => {
  expect(ILLER).toHaveLength(81);
  expect(ILLER[33].ad).toBe('İstanbul');
  expect(ILLER.every((i) => i.lat > 35.8 && i.lat < 42.2 && i.lon > 25.6 && i.lon < 44.9)).toBe(true);
});
it('mesafe ve yürüyüş', () => {
  expect(mesafe({ lat: 40.99, lon: 29.02 }, { lat: 40.999, lon: 29.02 })).toBeCloseTo(1000, -1);
  expect(yuru(400)).toBe('yaklaşık 7 dk yürüyüş');
});

import { ortaKutu } from '../src/veri';
it('eğik haritada yalnızca ortadaki bölge istenir', () => {
  const k = ortaKutu([40.97, 29.0, 41.05, 29.08], { lat: 40.9875, lon: 29.0268 });
  expect(k[2]).toBeCloseTo(40.9925); expect(k[1]).toBeCloseTo(29.0203);
  expect(ortaKutu([40.986, 29.026, 40.989, 29.028], { lat: 40.9875, lon: 29.0268 })).toEqual([40.986, 29.026, 40.989, 29.028]);
});

import { tekrarsiz } from '../src/veri';
import type { Yer as TamYer } from '../src/veri';
it('iki kez işlenmiş mekan teke iner, uzaktaki şube kalır', () => {
  const y = (id: string, lat: number, kat: string, saat?: string) => ({ id, ad: 'Deneme', kat, lat, lon: 29.02, saat }) as TamYer;
  expect(tekrarsiz([y('n1', 40.98, 'kafe'), y('n2', 40.9801, 'restoran', '24/7'), y('n3', 40.99, 'kafe'), y('n4', 40.98, 'market')]).map((x) => x.id)).toEqual(['n2', 'n3', 'n4']);
});

import { saatTemizle } from '../src/osm.js';
it('toplu girilmiş uydurma saatler silinir, eczanelerin ortak saati kalır', () => {
  const kat = ['magaza', 'market', 'kuafor', 'firin'];
  const uydurma = Array.from({ length: 100 }, (_, i) => ({ id: 'u' + i, kat: kat[i % 4], saat: 'Mo-Fr 07:00-13:30; Mo-Fr 17:00-20:00' }));
  const eczane = Array.from({ length: 80 }, (_, i) => ({ id: 'e' + i, kat: 'eczane', saat: 'Mo-Sa 09:00-19:00' }));
  expect(saatTemizle(uydurma).every((p) => !p.saat && p.supheli)).toBe(true);
  expect(saatTemizle(eczane).every((p) => p.saat)).toBe(true);
  expect(saatTemizle([{ kat: 'nalbur', saat: '24/7' }, { kat: 'yakit', saat: '24/7' }, { kat: 'kafe', saat: '24/7' }]).map((p) => !!p.saat)).toEqual([false, true, true]);
});

import { cevirOv, kategoriOv, yiginAt } from '../src/overture.js';
import { adOzu } from '../src/ad';
describe('Overture', () => {
  const r = (ek = {}) => ({ id: 'a1', confidence: 0.9, operating_status: null, bbox: { xmin: 29.26, xmax: 29.26, ymin: 40.97, ymax: 40.97 }, names: { primary: 'Şok' }, addresses: [{ country: 'TR', freeform: 'X  Cd.' }], phones: ['+90'], websites: null, taxonomy: { hierarchy: ['shopping', 'food_and_beverage_store', 'grocery_store'] }, ...ek });
  it('kategori eşler, ilgisiz işleri almaz', () => {
    expect(kategoriOv(['food_and_drink', 'casual_eatery', 'bakery'])).toBe('firin');
    expect(kategoriOv(['food_and_drink', 'casual_eatery', 'dessert_shop'])).toBe('tatli');
    expect(kategoriOv(['food_and_drink', 'casual_eatery', 'cafe'])).toBe('kafe');
    expect(kategoriOv(['food_and_drink', 'restaurant'])).toBe('restoran');
    expect(kategoriOv(['shopping', 'specialty_store', 'pharmacy_and_drug_store', 'pharmacy'])).toBe('eczane');
    expect(kategoriOv(['travel_and_transportation', 'fueling_station', 'gas_station'])).toBe('yakit');
    expect(kategoriOv(['services_and_business', 'professional_service'])).toBeNull();
  });
  it('güveni düşük, kapanmış ve yurt dışındaki kayıt alınmaz', () => {
    expect(cevirOv(r())).toMatchObject({ id: 'oa1', kat: 'market', g: 90, adres: 'X Cd.' });
    expect(cevirOv(r({ confidence: 0.45 }))).toBeNull();
    expect(cevirOv(r({ operating_status: 'permanently_closed' }))).toBeNull();
    expect(cevirOv(r({ addresses: [{ country: 'GR' }] }))).toBeNull();
  });
  it('aynı noktaya yığılanlar atılır', () => expect(yiginAt([...Array(5).fill({ lat: 1, lon: 1 }), { lat: 2, lon: 2 }])).toHaveLength(1));
  it('iki kaynaktaki aynı yer birleşir, telefon tamamlanır', () => {
    expect(adOzu('ŞOK Market')).toBe(adOzu('Şok')); expect(adOzu('Eczane Şifa')).toBe(adOzu('Şifa Eczanesi'));
    const s = tekrarsiz([{ id: 'n1', ad: 'Şok', kat: 'market', lat: 40.97, lon: 29.26 }, { ...cevirOv(r({ names: { primary: 'ŞOK Market' } }))! }] as TamYer[]);
    expect(s).toHaveLength(1); expect(s[0]).toMatchObject({ id: 'n1', tel: '+90' });
  });
});

import { geceyiKoru } from '../src/saat';
import { zincirBul } from '../src/zincir';
import { sokakEkle, yakinSokaklar } from '../src/sokak';
it('zincirin ortak saati kullanılır, benzer adlı marka karışmaz', () => {
  expect(yerSaati({ kat: 'market', ad: 'BİM' }, saat(19))).toMatchObject({ durum: 'acik', kisa: '21.00’e kadar açık', zincir: { sube: 466 } });
  expect(yerSaati({ kat: 'market', ad: 'BİM' }, saat(22)).durum).toBe('kapali');
  expect(yerSaati({ kat: 'market', ad: 'A101 Yenidoğan' }, saat(21, 10)).durum).toBe('kapaniyor');
  expect(zincirBul('market', 'bimeks')).toBeUndefined(); expect(yerSaati({ kat: 'yakit', ad: 'Opet' }, saat(3)).kisa).toBe('24 saat açık');
  expect(yerSaati({ kat: 'market', ad: 'Şok', saat: 'Mo-Su 08:00-23:00' }, saat(22, 30)).durum).toBe('kapaniyor');
});
it('gece yarısını geçen saat ertesi günün kuralıyla kesilmez', () => {
  const k = 'Mo-Th 07:00-01:00; Fr-Sa 07:00-02:00; Su 07:00-01:00';
  expect(saatBilgisi(k, an('2026-12-25T00:30:00')).durum).toBe('kapaniyor'); // perşembeyi cumaya bağlayan gece
  expect(saatBilgisi(k, an('2026-12-25T03:00:00')).durum).toBe('kapali');
  expect(geceyiKoru('Mo-Su 09:00-02:00; Su off')).toBe('Mo-Su 09:00-02:00; Su off');
});
it('yakın sokaklar uzaklığa göre gelir, yol üstü İSPARK yanındaki sokak alınmaz', () => {
  const cizgi = (ad: string, lat: number) => ({ ad, geometri: { type: 'LineString', coordinates: [[29.26, lat], [29.264, lat]] } });
  sokakEkle([cizgi('Uzak Sokağı', 40.975), cizgi('Yakın Sokağı', 40.9701), cizgi('Paralı Sokağı', 40.972)]);
  const park = [{ tur: 'YOL ÜSTÜ', lat: 40.972, lon: 29.262 }] as never;
  expect(yakinSokaklar({ lat: 40.97, lon: 29.262 }, park).map((x) => x.ad)).toEqual(['Yakın Sokağı', 'Uzak Sokağı']);
});

import { nobetCevir, nobetVakti } from '../src/nobet';
describe('nöbetçi eczane', () => {
  const p = { id: -5, name: 'Mineral', lat: 41.0058, lng: 29.216, coordPrecision: 'exact', dutyStart: '2026-12-24T16:00:00+00:00', dutyEnd: '2026-12-25T06:00:00+00:00', phoneE164: '+902166220289' };
  it('nöbet süresince açık, bitince değil', () => {
    const [y] = nobetCevir([p]);
    expect(y).toMatchObject({ id: 'e-5', ad: 'Mineral Eczanesi', kat: 'eczane', tel: '+902166220289' });
    expect(yerSaati(y, new Date('2026-12-24T20:10:00Z')).durum).toBe('acik');
    expect(yerSaati(y, new Date('2026-12-25T18:00:00Z')).durum).not.toBe('acik');
  });
  it('saati ya da konumu kesin olmayan kayıt gösterilmez', () => expect(nobetCevir([{ ...p, dutyEnd: null }, { ...p, coordPrecision: 'district' }, { ...p, lat: null }])).toEqual([]));
  it('haritadaki aynı eczaneyle birleşir, nöbet bilgisi kalır', () => {
    const s = tekrarsiz([{ id: 'n1', ad: 'Eczane Mineral', kat: 'eczane', lat: 41.0065, lon: 29.2165, web: 'x.com' }, ...nobetCevir([p])] as TamYer[]);
    expect(s).toHaveLength(1); expect(s[0].nobet).toBeTruthy(); expect(s[0].web).toBe('x.com');
  });
  it('gece ve pazar nöbet vaktidir', () => { expect(nobetVakti(saat(23))).toBe(true); expect(nobetVakti(saat(12))).toBe(false); expect(nobetVakti(new Date(2026, 11, 27, 12))).toBe(true); });
});

import { duzle } from '../src/ad';
it('Türkçe harfsiz yazılan arama da bulur', () => { expect(duzle('Künefeci ŞİŞ DÖNER Iğdır')).toBe('kunefeci sis doner igdir'); });

import { resmiTatil } from '../src/saat';
describe('resmî tatil', () => {
  const g = (y: number, a: number, d: number, s = 12) => new Date(y, a - 1, d, s);
  it('sabit günler, dinî bayramlar ve arife', () => {
    expect(resmiTatil(g(2027, 1, 1))).toBe('tatil'); expect(resmiTatil(g(2027, 1, 2))).toBeNull();
    expect(resmiTatil(g(2027, 3, 8, 10))).toBeNull(); expect(resmiTatil(g(2027, 3, 8, 14))).toBe('tatil');
    expect(resmiTatil(g(2027, 3, 9))).toBe('bayram1'); expect(resmiTatil(g(2027, 3, 11))).toBe('tatil'); expect(resmiTatil(g(2027, 3, 12))).toBeNull();
    expect(resmiTatil(g(2027, 5, 16))).toBe('bayram1'); expect(resmiTatil(g(2028, 2, 26))).toBe('bayram1');
  });
  it('tatilde eczane, kayıtlı saati olsa da açık görünmez', () => {
    expect(yerSaati({ kat: 'eczane', saat: 'Mo-Sa 09:00-19:00' }, g(2027, 1, 1)).kisa).toContain('Nöbetçi');
    expect(yerSaati({ kat: 'kuafor' }, g(2027, 1, 1)).kisa).toBe('Genelde kapalı');
    expect(yerSaati({ kat: 'market', ad: 'BİM' }, g(2027, 3, 9)).durum).toBe('bilinmiyor');
    expect(nobetVakti(g(2027, 1, 1))).toBe(true);
  });
});

import { aramaPuani, aramaSuz, birHarf, kelimeler } from '../src/ara';
import { EN_AZ_ARAMA } from '../src/overture.js';
describe('arama', () => {
  const y = (ad: string, kat: string, ek = {}) => ({ id: ad, ad, kat, lat: 41, lon: 29.2, ...ek }) as TamYer;
  const l = [y('Always Waffle', 'tatli'), y('AlwaysWaffleSultanbeyli', 'tatli', { g: 22 }), y('Helvacı Ali', 'tatli'), y('Gaziantep Baklava', 'tatli'), y('Elite Kumpir', 'kafe', { mutfak: 'waffle' }), y('Köşe Kasap', 'market', { tur: 'butcher' }), y('Şok', 'market'), y('Shell', 'yakit'), y('Uğrak Eczanesi', 'eczane')];
  const bul = (t: string) => aramaSuz(l, (x) => x, kelimeler(t)).map((x) => x.ad);
  it('waffle araması yalnızca waffle satan yerleri bulur, bütün tatlıcıları değil', () => expect(bul('waffle')).toEqual(['Always Waffle', 'AlwaysWaffleSultanbeyli', 'Elite Kumpir']));
  it('bitişik ve ayrı yazım aynı yeri bulur', () => { expect(bul('always waffle')).toHaveLength(2); expect(bul('ALWAYSWAFFLE')).toHaveLength(2); });
  it('yanlış yazım hoş görülür', () => { for (const t of ['wafle', 'vafle', 'waffel', 'allways waffle']) expect(bul(t)).toContain('Always Waffle'); expect(bul('eczanne')).toEqual(['Uğrak Eczanesi']); });
  it('tür ve gündelik karşılıklar', () => { expect(bul('tatlı')).toHaveLength(4); expect(bul('kasap')).toEqual(['Köşe Kasap']); expect(bul('benzin')).toEqual(['Shell']); expect(bul('sok')).toEqual(['Şok']); expect(bul('zzzz')).toEqual([]); });
  it('adında geçen, türünden önce gelir', () => { expect(aramaPuani(l[0], ['waffle'])).toBe(0); expect(aramaPuani(l[4], ['waffle'])).toBe(1); expect(birHarf('waffle', 'wafle')).toBe(true); expect(birHarf('waffle', 'kebap')).toBe(false); });
  it('düşük güvenli kayıt yalnızca arama sınırıyla alınır', () => {
    const r = { id: 'z', bbox: { xmin: 29.25, xmax: 29.25, ymin: 40.98, ymax: 40.98 }, names: { primary: 'AlwaysWaffleSultanbeyli' }, confidence: 0.22, taxonomy: { hierarchy: ['food_and_drink', 'casual_eatery', 'dessert_shop'] } };
    expect(cevirOv(r)).toBeNull(); expect(cevirOv(r, EN_AZ_ARAMA)).toMatchObject({ kat: 'tatli', g: 22 });
    expect(kategoriOv(['services_and_business', 'event_or_party_service', 'caterer'], 'Waffle Works')).toBe('restoran');
  });
});

import { dogrulanmadi, tarifeAyir, yalnizArama } from '../src/veri';
import { kacAy } from '../src/overture.js';
describe('güncellik', () => {
  const y = (e: object) => ({ id: 'x', ad: 'X', kat: 'kafe', lat: 41, lon: 29, ...e }) as TamYer;
  const ay = (n: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  it('ay hesabı', () => { expect(kacAy('2025-12', new Date(2026, 11, 25))).toBe(12); expect(kacAy(undefined)).toBe(0); });
  it('eski ve zayıf kayıt ayrılır', () => {
    expect(dogrulanmadi(y({ g: 90, z: ay(1) }))).toBe(false); expect(dogrulanmadi(y({ g: 55, z: ay(1) }))).toBe(true); expect(yalnizArama(y({ g: 55, z: ay(1) }))).toBe(false);
    expect(yalnizArama(y({ g: 90, z: ay(30) }))).toBe(true); expect(dogrulanmadi(y({ z: ay(100) }))).toBe(true); expect(dogrulanmadi(y({ z: ay(20) }))).toBe(false);
  });
  it('eski kaydı güncel ikinci kaynak doğrular', () => {
    const [s] = tekrarsiz([y({ id: 'n1', ad: 'Moda Kafe', z: ay(100) }), y({ id: 'o1', ad: 'Moda Kafe', g: 90, z: ay(1) })]);
    expect(s.id).toBe('n1'); expect(dogrulanmadi(s)).toBe(false);
  });
  it('marka adı adresin yerine geçer, İSPARK ücreti okunur', () => {
    const r = { id: 'z', bbox: { xmin: 29.25, xmax: 29.25, ymin: 40.98, ymax: 40.98 }, names: { primary: 'Sevenler Cad Sancaktepe' }, brand: { names: { primary: 'A101' } }, sources: [{ dataset: 'AllThePlaces', update_time: '2026-12-01T00:00:00Z' }], confidence: 0.8, taxonomy: { hierarchy: ['shopping', 'food_and_beverage_store', 'grocery_store'] } };
    expect(cevirOv(r)).toMatchObject({ ad: 'A101', z: '2026-12' });
    expect(tarifeAyir('0-1 Saat : 110,00;Tam Gün : 370,50')).toEqual([['0-1 Saat', '110 TL'], ['Tam Gün', '370,50 TL']]); expect(tarifeAyir(null)).toEqual([]);
  });
});

import { saatDuzelt, subeCevir, zincirDenetci } from '../scripts/zincir.mjs';
import { herkesIcinKapali } from '../src/ortak';
describe('zincirlerin resmî listesi ve bildirimler', () => {
  const f = (ref: string, lat: number, ek = {}) => ({ geometry: { type: 'Point', coordinates: [29.2331, lat] }, properties: { ref, shop: 'supermarket', brand: 'Migros Jet', 'addr:country': 'TR', 'addr:street_address': 'Atatürk Cd. No:232A', phone: '+90 850 282 5229', opening_hours: 'Mo-Fr,Su 08:30-21:30', ...ek } });
  it('şube okunur, düşen cumartesi düzeltilir', () => {
    const [y] = subeCevir('migros_tr', [f('7', 41.0087), f('8', 41.1, { end_date: '2026-01-01' })], '2026-12');
    expect(y).toMatchObject({ id: 'zmigros-7', ad: 'Migros Jet', kat: 'market', saat: 'Mo-Su 08:30-21:30', adres: 'Atatürk Cd. No:232A', z: '2026-12' });
    expect(saatDuzelt('migros_tr', 'Mo 08:30-23:00; Tu 08:30-20:00; Su 09:00-22:00')).toBeUndefined(); expect(saatDuzelt('gratis_tr', 'Mo-Fr 09:00-21:00')).toBe('Mo-Fr 09:00-21:00');
  });
  it('listede olan tekrar, olmayan şüpheli sayılır', () => {
    const d = zincirDenetci({ zincir: { migros_tr: subeCevir('migros_tr', Array.from({ length: 20 }, (_, i) => f(String(i), 41 + i * 0.02)), '2026-12') } });
    const y = (ad: string, lat: number) => ({ ad, kat: 'market', lat, lon: 29.2331 });
    expect(d(y('MM MİGROS', 41.001))).toBe('ayni'); expect(d(y('Migros', 41.01))).toBe('yok'); expect(d(y('Şok', 41.01))).toBeNull(); expect(d(y('Çamlık Market', 41))).toBeNull();
  });
  it('kapandı eşiği', () => { expect(herkesIcinKapali('o1', [2, 0])).toBe(false); expect(herkesIcinKapali('o1', [3, 0])).toBe(true); expect(herkesIcinKapali('o1', [4, 2])).toBe(false); expect(herkesIcinKapali('u1', [2, 0])).toBe(true); expect(herkesIcinKapali('o1', undefined)).toBe(false); });
});

import { adDuzelt, adinaGore, yemekTuru } from '../src/tur.js';
describe('ada göre tür', () => {
  const k = (ad: string, kat: string | null, h: string[] = []) => adinaGore(ad, kat, h).kat;
  it('çiğ köfteci her yazımda bulunur ve adıyla gösterilir', () => {
    for (const ad of ['Has Çiğköfte Dünyası', 'ÇİĞ KÖFTECİ ÖMER', 'Komagene']) { expect(k(ad, 'kafe', ['food_and_drink', 'cafe'])).toBe('restoran'); expect(yemekTuru(ad)).toBe('cigkofte'); }
    const y = (id: string, ad: string, tur: string) => ({ id, ad, kat: 'restoran', tur, lat: 41, lon: 29 }) as TamYer, l = [y('1', 'Komagene', 'cigkofte'), y('2', 'Köfteci Ali', 'kofte')];
    expect(aramaSuz(l, (x) => x, kelimeler('çiğ köfte')).map((x) => x.id)).toEqual(['1']); expect(aramaSuz(l, (x) => x, kelimeler('köfte')).map((x) => x.id)).toEqual(['2']);
  });
  it('eczane', () => {
    expect(k('Şifa Eczanesi', null, ['health_care', 'doctors_office'])).toBe('eczane'); expect(k('Merkez Aile Sağlığı', 'eczane')).toBeNull(); expect(k('Kardelen Medikal', 'eczane')).toBe('magaza'); expect(k('Eczane Durağı', null)).toBeNull();
    expect(adDuzelt('Karakaş Pharmacy')).toBe('Karakaş Eczanesi');
  });
  it('fırın, pastane, kasap, manav, market, kuaför', () => {
    expect(k('Halk Ekmek Fırını', null, ['shopping'])).toBe('firin'); expect(k('Divan Pastanesi', 'firin')).toBe('tatli'); expect(k('Köşe Kasap', 'restoran')).toBe('market'); expect(k('Kasap Döner', 'restoran')).toBe('restoran');
    expect(k('Manavgat Kebap', 'restoran')).toBe('restoran'); expect(k('Elektro Market', 'magaza')).toBe('magaza'); expect(k('Yıldız Kuaför', null, ['lifestyle_services', 'spa'])).toBe('kuafor'); expect(k('Pastane Sokak Parkı', null, ['sports_and_recreation', 'park'])).toBeNull();
    expect(kategoriOv(['travel_and_transportation', 'fueling_station'])).toBe('yakit');
  });
});

import { bolgeFavorileri } from '../src/ortak';
describe('tavsiye', () => {
  const y = (id: string, lat: number, kat = 'restoran') => ({ id, ad: id, kat, lat, lon: 29 }) as TamYer;
  const l = [y('a', 41), y('b', 41.004), y('c', 41.05), y('d', 41.001, 'kafe')], f = (t: Record<string, number>) => bolgeFavorileri(l, t).map((x) => x.id);
  it('az tavsiyeyle favori denmez', () => expect(f({ a: 4, b: 1 })).toEqual([]));
  it('kendi türünde çevrenin birincisi seçilir', () => { expect(f({ a: 9, b: 6, c: 5, d: 5 })).toEqual(['a', 'c', 'd']); expect(f({ a: 7, b: 7 })).toEqual([]); });
});

import { OZKURUSLAR, konumlar, ozkurusBirlestir, yerYap } from '../scripts/yerel.mjs';
describe('yerel zincirler', () => {
  it('harita bağlantılarından konum okur', () => {
    expect(konumlar('<a href="https://www.google.com/maps?q=39.9166,30.0156&amp;hl=tr;z=14"><iframe src="https://www.google.com/maps?q=39.9166,30.0156&hl=tr">')).toEqual([[39.9166, 30.0156]]);
    expect(konumlar('"https://www.google.com/maps/place/X/@41.00816,29.2383,17z/data=!3m1!3d41.0081!4d29.2391" "https://www.google.com/maps/@41.02,29.1,17z" "https://www.google.com/maps?q=0,0"')).toEqual([[41.0081, 29.2391], [41.02, 29.1]]);
  });
  it('sayfadan kalkan şube silinir, yeni şube eklenir, sayfa okunamazsa bilinen liste kalır', () => {
    const k = OZKURUSLAR.slice(1).map((s) => [s[0], s[1]] as [number, number]);
    const { l, okundu } = ozkurusBirlestir([...k, [41.2, 29.5]], '2027-01');
    expect(okundu).toBe(true); expect(l).toHaveLength(OZKURUSLAR.length); expect(l.some((y) => y.lat === OZKURUSLAR[0][0])).toBe(false);
    expect(ozkurusBirlestir([], '2027-01').l).toHaveLength(OZKURUSLAR.length);
    expect(new Set(l.map((y) => y.id)).size).toBe(l.length);
  });
  it('Hakmar Express listede yoksa zayıf, düz Hakmar yalnızca aynı yerdeyse tekrar', () => {
    const d = zincirDenetci({ zincir: { hakmar: Array.from({ length: 20 }, (_, i) => yerYap('hakmar', 'Hakmar Express', '', '2026-12', [41 + i * 0.02, 29], '')) } });
    const y = (ad: string, lat: number) => ({ id: 'n1', kat: 'market', ad, lat, lon: 29 });
    expect(d(y('Hakmar Ekspres', 41.003))).toBe('ayni'); expect(d(y('Hakmar Express', 41.01))).toBe('yok');
    expect(d(y('Hakmar', 41.0005))).toBe('ayni'); expect(d(y('Hakmar', 41.003))).toBeNull();
  });
});

import { readFileSync } from 'node:fs';
import { gecerliTarife, kesim, paraYaz, sadelestir, zamBekleniyor } from '../src/otoyol.js';
import { fark } from '../scripts/durum.mjs';
describe('ücretli yollar', () => {
  const v = JSON.parse(readFileSync('public/tarife.json', 'utf8')), t = { highway: 'motorway', toll: 'yes' };
  it('tarife dosyası tam ve tutarlı', () => {
    expect(v.gecisler).toHaveLength(23); expect(new Set(v.gecisler.map((g: any) => g.id)).size).toBe(23);
    for (const g of v.gecisler) for (const x of g.tarife) { expect(x.gecerli).toMatch(/^20\d\d-\d\d-\d\d$/); expect(x.ucret).toHaveLength(6); const u = x.ucret.slice(0, 5).filter((n: any) => n !== null); expect([...u].sort((a: number, b: number) => a - b)).toEqual(u); expect(x.ucret[5]).toBeLessThan(x.ucret[0]); }
  });
  it('yeni tarife gününde kendiliğinden geçer', () => {
    const g = { tarife: [{ gecerli: '2026-07-01', ucret: [1] }, { gecerli: '2027-01-01', ucret: [2] }] };
    expect(gecerliTarife(g, '2026-12-31').ucret[0]).toBe(1); expect(gecerliTarife(g, '2027-01-01').ucret[0]).toBe(2);
    expect(zamBekleniyor(v, '2026-12-31')).toBe(false); expect(zamBekleniyor({ kontrol: '2026-12-26', beklenen: '2027-01-01' }, '2027-01-01')).toBe(true);
    expect(paraYaz(1170)).toBe('1.170 TL'); expect(paraYaz(257.4)).toBe('257,40 TL');
  });
  it('yol doğru tarife kesimine girer', () => {
    expect(kesim({ ...t, ref: 'O-7' }, 41.1, 29.2)).toBe('kuzeycevre'); expect(kesim({ ...t, ref: 'O-21' }, 39, 33)).toBe('ankaranigde'); expect(kesim({ ...t, ref: 'O-32;E881' }, 38.3, 26.7)).toBe('izmircesme');
    expect(kesim({ highway: 'motorway', ref: 'O-4' }, 41, 29)).toBeNull(); expect(kesim({ ...t, ref: 'O-31', name: 'Aydın-Denizli Otoyolu' }, 37.9, 28.5)).toBe('aydindenizli');
    for (const [a, o] of [[41, 28.3], [41, 29.2], [40.8, 30]]) expect(v.gecisler.some((g: any) => g.id === kesim({ ...t, ref: 'O-7' }, a, o))).toBe(true);
    expect(sadelestir([[0, 0], [1, 0.00001], [2, 0]])).toEqual([[0, 0], [2, 0]]); expect(sadelestir([[0, 0], [1, 1], [2, 0]])).toHaveLength(3);
  });
  it('kaynağı değişen aynı dükkan yeni sayılmaz', () => {
    const f = fark(new Map([['a', ['Şok', 'market', 41, 29]], ['b', ['X', 'kafe', 41, 29]]]), new Map([['z', ['ŞOK', 'market', 41, 29]], ['c', ['Y', 'kafe', 41, 29]]]));
    expect(f.eklenen.map((y: any) => y[0])).toEqual(['Y']); expect(f.kalkan.map((y: any) => y[0])).toEqual(['X']);
  });
});

it('A101 şubesi adresiyle değil adıyla görünür; ilgisiz firma yemek yeri sayılmaz', () => {
  const f = (p: any) => ({ id: 'x1', geometry: { type: 'Point', coordinates: [29.23, 41] }, properties: { shop: 'supermarket', ref: '1', ...p } });
  expect(subeCevir('a101_tr', [f({ name: 'Halife Sancaktepe İstanbul', brand: 'A101' })], '2026-12')[0]).toMatchObject({ ad: 'A101', adres: 'Halife Sancaktepe İstanbul' });
  expect(subeCevir('sok_tr', [f({ name: 'Şok Mini', brand: 'Şok' })], '2026-12')[0].ad).toBe('Şok Mini');
  expect(adinaGore('Vg keleş ısıtma ve soğutma', 'restoran', ['food_and_drink', 'restaurant']).kat).toBeNull();
  expect(adinaGore('Yapı Kebap', 'restoran', ['food_and_drink', 'restaurant']).kat).toBe('restoran');
  expect(adinaGore('Eşarj Charging Station', 'yakit', ['travel_and_transportation', 'fueling_station']).kat).toBe('sarj');
  expect(adinaGore('Gözde Kebap', 'tatli', ['food_and_drink', 'dessert_shop']).kat).toBe('restoran');
});
