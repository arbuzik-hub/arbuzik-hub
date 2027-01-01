import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return crc >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const output = Buffer.alloc(12 + data.length);
  output.writeUInt32BE(data.length, 0);
  name.copy(output, 4);
  data.copy(output, 8);
  output.writeUInt32BE(crc32(Buffer.concat([name, data])), 8 + data.length);
  return output;
}

function encodePng(size, pixels) {
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;

  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function createIcon(size, maskable) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size / 512;

  function setPixel(x, y, color) {
    if (x < 0 || y < 0 || x >= size || y >= size) {
      return;
    }
    const offset = (y * size + x) * 4;
    pixels[offset] = color[0];
    pixels[offset + 1] = color[1];
    pixels[offset + 2] = color[2];
    pixels[offset + 3] = color[3];
  }

  function fillRect(x, y, width, height, color) {
    const startX = Math.round(x * scale);
    const startY = Math.round(y * scale);
    const endX = Math.round((x + width) * scale);
    const endY = Math.round((y + height) * scale);
    for (let py = startY; py < endY; py += 1) {
      for (let px = startX; px < endX; px += 1) {
        setPixel(px, py, color);
      }
    }
  }

  function fillCircle(cx, cy, radius, color) {
    const centerX = cx * scale;
    const centerY = cy * scale;
    const r = radius * scale;
    for (let py = Math.floor(centerY - r); py <= Math.ceil(centerY + r); py += 1) {
      for (let px = Math.floor(centerX - r); px <= Math.ceil(centerX + r); px += 1) {
        if ((px - centerX) ** 2 + (py - centerY) ** 2 <= r * r) {
          setPixel(px, py, color);
        }
      }
    }
  }

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const progress = y / size;
      setPixel(x, y, [7 + progress * 5, 11 + progress * 7, 24 + progress * 12, 255]);
    }
  }

  if (!maskable) {
    fillRect(20, 20, 472, 10, [34, 211, 238, 255]);
    fillRect(20, 482, 472, 10, [129, 140, 248, 255]);
    fillRect(20, 20, 10, 472, [34, 211, 238, 255]);
    fillRect(482, 20, 10, 472, [129, 140, 248, 255]);
  }

  const colors = [
    [34, 211, 238, 255],
    [167, 139, 250, 255],
    [244, 114, 182, 255],
  ];
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      fillRect(86 + column * 90, 116 + row * 58, 70, 42, colors[row]);
    }
  }

  fillCircle(256, 344, 30, [34, 211, 238, 255]);
  fillCircle(256, 344, 20, [248, 250, 252, 255]);
  fillRect(146, 408, 220, 30, [34, 211, 238, 255]);
  fillRect(146, 408, 220, 7, [165, 243, 252, 255]);

  return encodePng(size, pixels);
}

const output = join(root, 'icons');
mkdirSync(output, { recursive: true });
writeFileSync(join(output, 'icon-192.png'), createIcon(192, false));
writeFileSync(join(output, 'icon-512.png'), createIcon(512, false));
writeFileSync(join(output, 'maskable-512.png'), createIcon(512, true));
console.log('Generated Breakout Arena icons in icons/.');
