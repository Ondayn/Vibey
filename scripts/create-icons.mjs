import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const assets = resolve(fileURLToPath(new URL("../assets/", import.meta.url)));
mkdirSync(assets, { recursive: true });

const palette = {
  backgroundStart: [19, 23, 49],
  backgroundEnd: [52, 23, 59],
  cyan: [131, 233, 255],
  lavender: [216, 154, 255],
  peach: [255, 207, 138],
  white: [255, 255, 255],
};
const star = Array.from({ length: 8 }, (_, index) => {
  const angle = -Math.PI / 2 + (index * Math.PI) / 4;
  const radius = index % 2 === 0 ? 140 : 32;
  return [256 + Math.cos(angle) * radius, 256 + Math.sin(angle) * radius];
});

function mix(left, right, amount) {
  return left.map((channel, index) => Math.round(channel + (right[index] - channel) * amount));
}

function blend(base, color, opacity) {
  return mix(base, color, Math.max(0, Math.min(1, opacity)));
}

function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    const crosses = (yi > y) !== (yj > y) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function samplePixel(x, y) {
  const cornerX = Math.abs(x - 256) - 144;
  const cornerY = Math.abs(y - 256) - 144;
  const outside = Math.hypot(Math.max(cornerX, 0), Math.max(cornerY, 0)) +
    Math.min(Math.max(cornerX, cornerY), 0) - 112;
  if (outside > 0) return [0, 0, 0, 0];

  const background = mix(palette.backgroundStart, palette.backgroundEnd, (x + y) / 1024);
  const centerGlow = Math.max(0, 1 - Math.hypot(x - 256, y - 256) / 230) * 0.12;
  let color = blend(background, palette.cyan, centerGlow);
  const ringDistance = Math.abs(Math.hypot(x - 256, y - 256) - 152);
  if (ringDistance < 4) color = blend(color, palette.lavender, 0.34);

  if (insidePolygon(x, y, star)) {
    const gradient = (x - 116) / 280;
    color = gradient < 0.5
      ? mix(palette.cyan, palette.lavender, gradient * 2)
      : mix(palette.lavender, palette.peach, (gradient - 0.5) * 2);
  }
  if (Math.hypot(x - 365, y - 153) < 13 || Math.hypot(x - 153, y - 356) < 9) {
    color = palette.white;
  }
  return [...color, 255];
}

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function createPng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const samples = 3;
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    for (let x = 0; x < size; x += 1) {
      const total = [0, 0, 0, 0];
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const pointX = ((x + (sx + 0.5) / samples) * 512) / size;
          const pointY = ((y + (sy + 0.5) / samples) * 512) / size;
          const pixel = samplePixel(pointX, pointY);
          for (let channel = 0; channel < 4; channel += 1) total[channel] += pixel[channel];
        }
      }
      const offset = row + 1 + x * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        raw[offset + channel] = Math.round(total[channel] / (samples * samples));
      }
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function createIco(png) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header[6] = 0;
  header[7] = 0;
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(header.length, 18);
  return Buffer.concat([header, png]);
}

const iconSizes = [
  [512, "icon.png"],
  [192, "icon-xxxhdpi.png"],
  [144, "icon-xxhdpi.png"],
  [96, "icon-xhdpi.png"],
  [72, "icon-hdpi.png"],
  [48, "icon-mdpi.png"],
  [36, "icon-ldpi.png"],
];
const generated = new Map(iconSizes.map(([size, name]) => [name, createPng(size)]));
for (const [name, png] of generated) writeFileSync(resolve(assets, name), png);
writeFileSync(resolve(assets, "icon.ico"), createIco(createPng(256)));
