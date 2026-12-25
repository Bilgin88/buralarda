import { expect, it, vi } from 'vitest';
import { ilkYanit } from '../src/yedek';
import { nobetCevir2 } from '../src/nobet';
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));
it('ilk kaynak çalışıyorsa ikinciye hiç gidilmez', async () => {
  const iki = vi.fn(async () => 'iki');
  expect(await ilkYanit([async () => 'bir', iki], 50)).toEqual({ deger: 'bir', no: 0 });
  await bekle(80); expect(iki).not.toHaveBeenCalled();
});
it('hata veren kaynak beklenmeden sıradakine geçilir', async () => {
  const t = Date.now();
  expect(await ilkYanit([async () => { throw new Error(); }, async () => 'iki'], 5000)).toEqual({ deger: 'iki', no: 1 });
  expect(Date.now() - t).toBeLessThan(500);
});
it('yavaş kalan kaynağın yanında ikincisi başlar, geç kalan kesilir', async () => {
  let kesildi = false;
  const r = await ilkYanit([(i) => new Promise<string>((ok, h) => { i.addEventListener('abort', () => { kesildi = true; h(new Error()); }); setTimeout(() => ok('geç'), 2000); }), async () => 'hızlı'], 30);
  expect(r.deger).toBe('hızlı'); expect(kesildi).toBe(true);
});
it('hiçbiri yanıt vermezse hata verir', async () => { await expect(ilkYanit([async () => { throw 1; }, async () => { throw 2; }], 10)).rejects.toThrow(); });
it('ikinci nöbet kaynağı çevrilir', () => {
  const [y] = nobetCevir2([{ id: 7, name: 'DEFNE ECZANESI', lat: 41.01, lon: 29.2, phone: '2166227216', workdate: '2026-12-24 19:00:00', shiftend: '2026-12-25 09:00:00', address: 'MECLIS MAH NO/5' }]);
  expect(y).toMatchObject({ id: 't7', ad: 'Defne Eczanesi', adres: 'Meclis Mah No/5', tel: '+902166227216', nobet: [Date.parse('2026-12-24T16:00:00Z'), Date.parse('2026-12-25T06:00:00Z')] });
});
it('Türkçe harfli ad doğru yazılır', () => expect(nobetCevir2([{ id: 8, name: 'ALİ BERK', lat: 36.9, lon: 30.7, workdate: '2026-12-24 19:00:00', shiftend: '2026-12-25 09:00:00' }])[0].ad).toBe('Ali Berk Eczanesi'));
it('iki nöbet kaynağı da kapalıysa cihazdaki son liste, yalnızca süresi dolmamış kayıtlarla kullanılır', async () => {
  const d = new Map<string, string>(), simdi = Date.now();
  vi.stubGlobal('localStorage', { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => d.set(k, v) });
  const y = (id: string, bit: number) => ({ id, ad: id, kat: 'eczane', lat: 41, lon: 29.25, nobet: [simdi - 1e6, bit] });
  d.set('buralarda.nobetSon', JSON.stringify({ merkez: { lat: 41, lon: 29.25 }, z: simdi, yerler: [y('e1', simdi + 1e6), y('e2', simdi - 1)] }));
  vi.stubGlobal('fetch', async () => { throw new Error('kapalı'); });
  const { nobetciler } = await import('../src/nobet');
  expect((await nobetciler({ lat: 41, lon: 29.24 }))?.yerler.map((x) => x.id)).toEqual(['e1']);
  expect(await nobetciler({ lat: 36.9, lon: 30.7 })).toBeNull(); // başka ilin listesi gösterilmez
  vi.unstubAllGlobals();
});
