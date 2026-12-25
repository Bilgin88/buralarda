import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { spawn } from 'node:child_process';
import { readFile, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SURUM } from './src/osm.js';

/** Site bilgisayarda açılırken İstanbul verisi yoksa, yarımsa ya da 3 günden eskiyse arka planda indirir. Site bu sırada çalışır. */
const veriTazele: Plugin = {
  name: 'veri-tazele',
  apply: 'serve',
  config: () => ({ server: { watch: { ignored: ['**/public/data/**', '**/public/data-o/**'] } } }),
  configureServer(sunucu) {
    if (process.env.VITEST) return;
    // On binlerce veri dosyasını izlemek yerine istek geldikçe diskten okunur.
    sunucu.middlewares.use((istek, yanit, sonraki) => {
      const yol = /^\/(data(?:-o)?(?:\/[\w.-]+)+\.json)(?:\?|$)/.exec(istek.url || '')?.[1];
      if (!yol || yol.includes('..')) return sonraki();
      readFile(new URL('./public/' + yol, import.meta.url), (h, v) => {
        yanit.statusCode = h ? 404 : 200;
        yanit.setHeader('Content-Type', 'application/json');
        yanit.setHeader('Cache-Control', 'no-cache');
        yanit.end(h ? '{}' : v);
      });
    });
    const isler = new Set<ReturnType<typeof spawn>>();
    const calistir = (ad: string) => {
      const is = spawn(process.execPath, ['--experimental-strip-types', fileURLToPath(new URL('./scripts/' + ad, import.meta.url))], { stdio: 'inherit' });
      isler.add(is); is.on('close', () => isler.delete(is));
    };
    sunucu.httpServer?.once('close', () => isler.forEach((i) => i.kill()));
    calistir('overture-cek.mjs'); // yeni sürüm yoksa hemen çıkar
    try {
      const { bloklar, surum, tum, zaman } = JSON.parse(readFileSync(new URL('./public/data/dizin.json', import.meta.url), 'utf8'));
      const zamanlar = tum ? [Date.parse(zaman)] : Object.values<string>(bloklar).map((z) => Date.parse(z));
      if (surum === SURUM && (tum || zamanlar.length >= 50) && Date.now() - Math.min(...zamanlar) < 3 * 864e5) return;
    } catch { /* henüz veri yok */ }
    calistir('veri-cek.mjs');
  }
};
export default defineConfig({
  plugins: [react(), veriTazele],
  // Göreli yol: GitHub Pages'in /depo-adi/ altında da, Cloudflare'in kökünde de çalışır.
  base: './',
  worker: { format: 'es' },
  build: {
    chunkSizeWarningLimit: 1600,
    // Büyük kütüphaneler ayrı dosyada durur; site güncellenince yeniden indirilmez.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'harita', test: /maplibre-gl/ }, { name: 'saat', test: /opening_hours/ }] } } }
  }
});
