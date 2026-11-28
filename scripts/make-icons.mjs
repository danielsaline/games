// Generates the app icons as PNGs from a pixel grid. No dependencies.
// Run: npm run icons
import { writeFileSync } from 'node:fs';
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

function png(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    const off = y * (size * 3 + 1);
    raw[off] = 0; // no filter
    for (let x = 0; x < size; x++) {
      const ch = grid[Math.floor((y * N) / size)][Math.floor((x * N) / size)];
      const [r, g, b] = C[ch];
      raw.set([r, g, b], off + 1 + x * 3);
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
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../public/', import.meta.url);
for (const [name, size] of [['apple-touch-icon.png', 192], ['icon-192.png', 192], ['icon-512.png', 512], ['favicon.png', 48]]) {
  writeFileSync(new URL(name, out), png(size));
}
console.log('icons written to public/');
