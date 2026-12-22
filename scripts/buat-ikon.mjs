import fs from 'node:fs';
import sharp from 'sharp';

const BG = '#17B5C9';
const art = `
<mask id="sabit">
  <rect width="108" height="108" fill="black"/>
  <circle cx="51" cy="44" r="18" fill="white"/>
  <circle cx="60" cy="38" r="15.5" fill="black"/>
</mask>
<rect width="108" height="108" fill="#FFC93C" mask="url(#sabit)"/>
<path fill="#FFC93C" d="M64 34l2.1 4.9 5.3.5-4 3.5 1.2 5.2-4.6-2.8-4.6 2.8 1.2-5.2-4-3.5 5.3-.5z"/>
<path fill="#FFFFFF" d="M53 69c-6-4.5-13-5-21-3v12c8-2 15-1.500 21 3zM55 69c6-4.5 13-5 21-3v12c-8-2-15-1.500-21 3z"/>`;

const svg = (viewBox, latar) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="${viewBox}">${latar}${art}</svg>`);

const depan = svg('0 0 108 108', '');
const kotak = svg('18 18 72 72', `<rect x="18" y="18" width="72" height="72" rx="16" fill="${BG}"/>`);
const bulat = svg('18 18 72 72', `<circle cx="54" cy="54" r="36" fill="${BG}"/>`);

const res = 'android/app/src/main/res';
const ukuran = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const simpan = (gambar, px, file) => sharp(gambar).resize(px, px).png().toFile(file);

for (const [nama, skala] of Object.entries(ukuran)) {
  const dir = `${res}/mipmap-${nama}`;
  await simpan(depan, 108 * skala, `${dir}/ic_launcher_foreground.png`);
  await simpan(kotak, 48 * skala, `${dir}/ic_launcher.png`);
  await simpan(bulat, 48 * skala, `${dir}/ic_launcher_round.png`);
}

fs.writeFileSync(
  `${res}/values/ic_launcher_background.xml`,
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`
);

// Pratinjau besar, juga bisa dipakai untuk Play Store
await simpan(svg('18 18 72 72', `<rect x="18" y="18" width="72" height="72" fill="${BG}"/>`), 512, 'scripts/pratinjau-ikon.png');
console.log('Ikon selesai dibuat');
