// Generates the app icons and iPhone launch screens as PNGs from a pixel grid. No dependencies.
// Run: npm run icons
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const C = {
  t: [0x00, 0x80, 0x80], k: [0, 0, 0], w: [255, 255, 255], s: [0xdf, 0xdf, 0xdf],
  g: [0xc0, 0xc0, 0xc0], d: [0x80, 0x80, 0x80], n: [0, 0, 0x80], y: [255, 255, 0],
};

const N = 24;
const grid = Array.from({ length: N }, () => Array(N).fill('t'));
const put = (x, y, ch) => { if (ch !== '.') grid[y][x] = ch; };
const rect = (x0, y0, x1, y1, ch) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, ch); };

// Bevelled window from (2,2) to (21,21)
rect(2, 2, 21, 21, 'g');
rect(2, 2, 21, 2, 'w'); rect(2, 2, 2, 21, 'w');
rect(2, 21, 21, 21, 'k'); rect(21, 2, 21, 21, 'k');
rect(3, 20, 20, 20, 'd'); rect(20, 3, 20, 20, 'd');
// Title bar with a close box
rect(4, 4, 19, 6, 'n');
rect(17, 4, 19, 6, 'g'); put(18, 5, 'k');

// Smiley in the window body
const face = [
  '....kkkkkk....',
  '..kkyyyyyykk..',
  '.kyyyyyyyyyyk.',
  '.kyyyyyyyyyyk.',
  'kyyykyyyykyyyk',
  'kyyykyyyykyyyk',
  'kyyyyyyyyyyyyk',
  'kyyyyyyyyyyyyk',
  'kyykyyyyyykyyk',
  'kyyykyyyykyyyk',
  '.kyyykkkkyyyk.',
  '.kyyyyyyyyyyk.',
  '..kkyyyyyykk..',
  '....kkkkkk....',
];
face.forEach((row, y) => row.split('').forEach((ch, x) => put(x + 5, y + 7, ch === 'y' || ch === 'k' ? ch : '.')));

/** Encodes a w×h RGB PNG; `pixel(x, y)` returns a palette key. */
function encode(w, h, pixel) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const off = y * (w * 3 + 1);
    raw[off] = 0; // no filter
    for (let x = 0; x < w; x++) {
      const [r, g, b] = C[pixel(x, y)];
      raw[off + 1 + x * 3] = r;
      raw[off + 2 + x * 3] = g;
      raw[off + 3 + x * 3] = b;
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Square icon: the grid scaled to fill `size`. */
const png = (size) => encode(size, size, (x, y) => grid[Math.floor((y * N) / size)][Math.floor((x * N) / size)]);

/** Launch screen: teal with the icon centred at a whole-number scale, so pixels stay crisp. */
function splash(w, h) {
  const scale = Math.max(1, Math.floor(Math.min(w, h) * 0.36 / N));
  const size = N * scale;
  const x0 = Math.floor((w - size) / 2);
  const y0 = Math.floor((h - size) / 2);
  return encode(w, h, (x, y) => {
    const gx = Math.floor((x - x0) / scale);
    const gy = Math.floor((y - y0) / scale);
    return gx >= 0 && gx < N && gy >= 0 && gy < N ? grid[gy][gx] : 't';
  });
}

const out = new URL('../public/', import.meta.url);
for (const [name, size] of [['apple-touch-icon.png', 192], ['icon-192.png', 192], ['icon-512.png', 512], ['favicon.png', 48]]) {
  writeFileSync(new URL(name, out), png(size));
}

// iPhone screen sizes in points, with pixel ratio. Portrait only.
const PHONES = [
  [440, 956, 3], // 16 Pro Max, 17 Pro Max
  [430, 932, 3], // 14 Pro Max, 15 Plus / Pro Max, 16 Plus
  [420, 912, 3], // Air
  [402, 874, 3], // 16 Pro, 17, 17 Pro
  [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [428, 926, 3], // 12 / 13 Pro Max, 14 Plus
  [390, 844, 3], // 12, 13, 14, 16e
  [375, 812, 3], // X, XS, 11 Pro, 12 / 13 mini
  [414, 896, 3], // XS Max, 11 Pro Max
  [414, 896, 2], // XR, 11
  [375, 667, 2], // SE (2nd / 3rd gen), 8
];
mkdirSync(new URL('splash/', out), { recursive: true });
const links = [];
for (const [w, h, r] of PHONES) {
  const name = `splash/${w * r}x${h * r}.png`;
  writeFileSync(new URL(name, out), splash(w * r, h * r));
  links.push(
    `<link rel="apple-touch-startup-image" href="${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" />`,
  );
}
// Keep index.html's launch-screen tags in step with the generated files.
const indexUrl = new URL('../index.html', out);
const html = readFileSync(indexUrl, 'utf8').replace(
  /<!-- splash:start -->[\s\S]*<!-- splash:end -->/,
  `<!-- splash:start -->\n    ${links.join('\n    ')}\n    <!-- splash:end -->`,
);
writeFileSync(indexUrl, html);
console.log(`icons and ${PHONES.length} launch screens written to public/`);
