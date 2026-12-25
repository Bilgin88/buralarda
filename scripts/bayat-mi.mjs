// Yayından sonra çalışır. Veri uzun süredir yenilenemediyse işi kırmızıya düşürür; GitHub depo sahibine e-posta gönderir.
import { readFile } from 'node:fs/promises';
const oku = async (a) => JSON.parse(await readFile(new URL('../public/' + a, import.meta.url), 'utf8'));
const gun = (z) => Math.round((Date.now() - Date.parse(z)) / 864e5);
const osm = gun((await oku('data/dizin.json')).zaman), isletme = gun((await oku('data-o/dizin.json')).zaman);
console.log(`OpenStreetMap ${osm} günlük, işletme sürümü ${isletme} günlük.`);
if (!(osm <= 7) || !(isletme <= 75)) { console.log('::error::Veri uzun süredir yenilenemedi.'); process.exit(1); }
