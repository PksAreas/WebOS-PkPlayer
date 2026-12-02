import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createTvIconPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = size / 2;
  const cy = size / 2;
  const pad = size * 0.16;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      // Dark navy gradient background (#0f172a -> #1e3a8a)
      const t = (x + y) / (2 * size);
      let r = Math.round(14 + t * 18);
      let g = Math.round(23 + t * 38);
      let b = Math.round(42 + t * 88);
      let a = 255;

      // Inner rounded TV screen border
      const inBox = x >= pad && x <= size - pad && y >= pad * 1.15 && y <= size - pad * 1.15;
      const onBorder =
        inBox &&
        (x < pad + 3 || x > size - pad - 3 || y < pad * 1.15 + 3 || y > size - pad * 1.15 - 3);

      // Play triangle inside center
      const dx = x - (cx - size * 0.08);
      const dy = Math.abs(y - cy);
      const triWidth = size * 0.22;
      const inPlay = dx >= 0 && dx <= triWidth && dy <= (triWidth - dx) * 0.72;

      if (inPlay) {
        r = 56;
        g = 189;
        b = 248;
      } else if (onBorder) {
        r = 43;
        g = 144;
        b = 255;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const publicDir = path.resolve(process.cwd(), 'public');
const distDir = path.resolve(process.cwd(), 'dist');

for (const dir of [publicDir, distDir]) {
  if (dir === distDir && !fs.existsSync(distDir)) continue;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'icon.png'), createTvIconPng(80));
  fs.writeFileSync(path.join(dir, 'largeIcon.png'), createTvIconPng(130));
  if (dir === publicDir) {
    fs.writeFileSync(path.join(dir, 'icon160.png'), createTvIconPng(160));
  }
}

console.log('Generated webOS icon.png (80x80), largeIcon.png (130x130) and public/icon160.png (160x160)');
