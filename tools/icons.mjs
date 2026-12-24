// Liar's Dice custom icon: pine-green field with warm cream die (5 pips, crimson center pip for wild ace).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function insideRoundedRect(x, y, cx, cy, halfW, halfH, r) {
  const dx = Math.max(Math.abs(x - cx) - (halfW - r), 0);
  const dy = Math.max(Math.abs(y - cy) - (halfH - r), 0);
  return dx * dx + dy * dy <= r * r;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const c = n / 2;
  const dieHalf = n * 0.34;
  const dieRad = n * 0.085;
  const pipR = n * 0.068;
  const off = n * 0.165;
  const pips = [
    [c - off, c - off, 0x2c2a26],
    [c + off, c - off, 0x2c2a26],
    [c - off, c + off, 0x2c2a26],
    [c + off, c + off, 0x2c2a26],
    [c, c, 0xb84032]
  ];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let color = 0x38574a; // pine green background
      if (insideRoundedRect(x + 0.5, y + 0.5, c, c, dieHalf, dieHalf, dieRad)) {
        color = 0xf4f1e8; // warm cream die face
        for (const [px, py, pc] of pips) {
          const dx = x + 0.5 - px;
          const dy = y + 0.5 - py;
          if (dx * dx + dy * dy <= pipR * pipR) {
            color = pc;
            break;
          }
        }
      }
      data.writeUIntBE(color, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
