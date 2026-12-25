/**
 * Aynı işi yapan ücretsiz servisleri sırayla dener; ilk geçerli yanıt kazanır.
 * Bir servis hata verirse hemen, yavaş kalırsa `sabir` ms sonra sıradaki de başlatılır. Hiçbiri yanıt vermezse hata fırlatır.
 */
export function ilkYanit<T>(servisler: ((iptal: AbortSignal) => Promise<T>)[], sabir: number): Promise<{ deger: T; no: number }> {
  return new Promise((tamam, olmadi) => {
    const kesiciler: AbortController[] = [];
    let sira = 0, suren = 0, bitti = false, zaman: ReturnType<typeof setTimeout> | undefined;
    const sonraki = () => {
      clearTimeout(zaman);
      if (bitti) return;
      if (sira >= servisler.length) { if (!suren) { bitti = true; olmadi(new Error('hiçbir kaynak yanıt vermedi')); } return; }
      const no = sira++, k = new AbortController();
      kesiciler.push(k); suren++;
      if (sira < servisler.length) zaman = setTimeout(sonraki, sabir);
      servisler[no](k.signal).then((deger) => {
        if (bitti) return;
        bitti = true; clearTimeout(zaman);
        kesiciler.forEach((x, i) => { if (i !== no) x.abort(); });
        tamam({ deger, no });
      }, () => { suren--; if (!bitti) sonraki(); });
    };
    sonraki();
  });
}
/** Hem süre dolunca hem de başka servis kazanınca kesilen istek */
export const sureli = (iptal: AbortSignal, ms: number) => AbortSignal.any ? AbortSignal.any([iptal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);
