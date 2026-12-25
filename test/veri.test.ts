import { expect, it, vi } from 'vitest';
it('aynı anda gelen iki istek de hazır dosyayı kullanır, dış sunucuya gidilmez', async () => {
  const istek: string[] = [];
  vi.stubGlobal('fetch', async (u: string) => {
    istek.push(u);
    await new Promise((r) => setTimeout(r, 20));
    const v = u.includes('data-o/dizin') ? { klasor: 'x', tum: true, zaman: '', kutu: [25, 35, 45, 43], karolar: { '1025_730': 1 } }
      : u.includes('data/dizin') ? { karolar: { '1025_730': 1 } } : u.includes('data-o') ? [{ id: 'o1', ad: 'A', kat: 'kafe', lat: 41.01, lon: 29.21 }] : [{ id: 'n1', ad: 'B', kat: 'kafe', lat: 41.01, lon: 29.21 }];
    return { ok: true, json: async () => v };
  });
  const V = await import('../src/veri');
  const k: [number, number, number, number] = [41.005, 29.205, 41.012, 29.215];
  const [a, b] = await Promise.all([V.hazirVeri(k), V.hazirVeri(k)]);
  expect(new Set([...a, ...b].map((y) => y.id))).toEqual(new Set(['o1', 'n1']));
  expect(V.canliGerek(k)).toBe(false); expect(V.isletmeVar({ lat: 41, lon: 29.2 })).toBe(true);
  expect(istek.filter((u) => u.includes('dizin'))).toHaveLength(2); expect(istek.some((u) => u.includes('overpass'))).toBe(false);
  // Uzağa gidilince unutulan bölge, dönülünce dosyadan yeniden gelir.
  V.uzaklariUnut({ lat: 38, lon: 27 });
  expect((await V.hazirVeri(k)).length).toBe(2);
});
