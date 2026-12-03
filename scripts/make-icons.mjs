// Draws the app icons from the logo mark. Run: node scripts/make-icons.mjs
import sharp from "sharp";

const mark = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#004030"/>
  <g transform="translate(${pad} ${pad}) scale(${(512 - 2 * pad) / 40})">
    <path d="M20 2L36 11V29L20 38L4 29V11L20 2Z" fill="#004030" stroke="#FFF9E5" stroke-width="0.6"/>
    <rect x="11" y="12" width="18" height="3.5" rx="1.75" fill="#FFF9E5"/>
    <rect x="18.25" y="12" width="3.5" height="16" rx="1.75" fill="#FFF9E5"/>
    <circle cx="28" cy="28" r="5" fill="#4A9782"/>
    <path d="M26.5 28L27.5 29L29.5 27" stroke="#FFF9E5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

// "any" icons use a small margin; the maskable one keeps the mark inside the central 80% safe zone.
for (const [file, size, pad] of [["icon-192.png", 192, 40], ["icon-512.png", 512, 40], ["icon-maskable-512.png", 512, 90]]) {
  await sharp(Buffer.from(mark(pad))).resize(size, size).png().toFile(`public/icons/${file}`);
}
console.log("icons written");
