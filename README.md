# Buralarda

**Canlı site:** https://bilgin88.github.io/buralarda/

Çevrendeki dükkanları, şu an açık olanları ve park yerlerini gösteren üç boyutlu harita. React ile yazıldı, sunucu gerektirmez. GitHub Pages ve Cloudflare Pages üzerinde çalışır.

## Bilgisayarında çalıştır

[Node.js](https://nodejs.org) 22.12 veya üstü gerekir. Klasörde bir terminal aç:

```
npm install
npm run veri
npm run dev
```

Terminalde yazan adresi (genellikle http://localhost:5173) tarayıcıda aç. Veriler ilk açılışta arka planda kendiliğinden iner: Türkiye'nin tüm işletmeleri (Overture, yaklaşık 2 dakika) ve İstanbul'un çalışma saatleri ile park yerleri (OpenStreetMap, daha uzun). Elle yenilemek için `npm run veri`.

## GitHub Pages'te yayınla

1. `yayinla.yml` dosyasının `.github/workflows` klasöründe olduğundan emin ol. GitHub'da boş bir depo aç ve bu klasörü `main` dalına gönder.
2. Depoda **Settings > Pages > Source** için **GitHub Actions** seç.
3. **Actions** sekmesinden "GitHub Pages'e yayınla" işini çalıştır.

Sonraki her gönderimde site kendiliğinden yenilenir. Dükkan verisi de her gün tazelenir.

## Google yorumlarını aç (isteğe bağlı)

Yer kartında Google puanı, yorumları ve fotoğrafları gösterilebilir. Anahtar yoksa bu bölüm görünmez, geri kalan her şey çalışır.

1. [Google Cloud](https://console.cloud.google.com)'da proje aç, faturalandırmayı etkinleştir.
2. **Maps JavaScript API**, **Places API (New)** ve listede varsa **Places UI Kit** hizmetlerini aç.
3. Bir API anahtarı oluştur. **Website restrictions** bölümüne site adresini (`https://KULLANICI.github.io/*`) ve `http://localhost:5173/*` ekle. **API restrictions** bölümünde yalnızca bu hizmetleri seç.
4. **Quotas** ve **Budgets** bölümünden günlük sınır ve bütçe uyarısı koy.
5. Bilgisayarında: `.env.local` dosyasına `VITE_GOOGLE_KEY=anahtar` yaz.
6. GitHub'da: **Settings > Secrets and variables > Actions > Variables** altında `GOOGLE_MAPS_KEY` ekle.

Bu anahtar tarayıcıya gider ve görülebilir. Onu koruyan şey 3. adımdaki site kısıtlamasıdır; atlama. Yayına açık sitede Google'ın istediği kullanım şartları ve gizlilik sayfaları da bulunmalı.

## Cloudflare Pages'e taşı

Derleme komutu `npm run veri; npm run build`, çıktı klasörü `dist`. Ücretsiz planda site başına 20.000 dosya sınırı var.

## Veri

| Ne | Kaynak | Not |
|---|---|---|
| İşletmeler (tüm Türkiye) | Overture Maps (CDLA-Permissive 2.0) | Güven puanı 60'ın altındakiler alınmaz |
| Çalışma saatleri, sokak parkı, otoparklar | OpenStreetMap (ODbL) | Kaynak yazısı haritada kalmalı |
| Zincir şubeleri | AllThePlaces (CC0) | Zincirlerin kendi listeleri, haftalık; saat ve telefon içerir |
| Eklenen ve kapanan yerler | Kullanıcı bildirimleri | `sunucu/` klasörü: Cloudflare Worker + D1 |
| Nöbetçi eczaneler | Eczane Adresi (CC BY 4.0), yedeği teknikzeka.net | Asıl kaynak e-Devlet / TİTCK |
| İSPARK doluluğu | İBB Açık Veri | Tarayıcı engellerse günlük dosya kullanılır, ekranda "Canlı değil" yazar |
| Harita | OpenFreeMap, yedeği VersaTiles | Anahtar istemez |

Saati kayıtlı olmayan yer için "açık" denmez; türüne göre "Muhtemelen açık" ya da "Genelde kapalı" yazılır. Resmî tatiller ve bayramlar hesaba katılır.

## Dosyalar

- `src/App.tsx`: ekranlar
- `src/Harita.tsx`, `src/stil.ts`, `src/baloncuk.ts`: harita, renkler, baloncuklar
- `src/saat.ts`: açık/kapalı hesabı
- `src/oneri.ts`: otomatik öneri
- `src/osm.js`, `src/veri.ts`: veri
- `test/`: testler (`npm test`)

Veritabanı şifresi gibi gizli bilgileri bu projeye yazma. Tarayıcıya giden her şeyi herkes görebilir.
