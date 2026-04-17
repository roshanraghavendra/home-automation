const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const outDir = path.join(__dirname, '..', 'assets', 'images');

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) {
    c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4);
  const crc = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function writePng(filename, width, height, pixels) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    pixels.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;

  fs.writeFileSync(
    path.join(outDir, filename),
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', header),
      chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
}

function createImage(width, height, background) {
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const color = typeof background === 'function' ? background(x, y, width, height) : background;
      pixels[i] = color[0];
      pixels[i + 1] = color[1];
      pixels[i + 2] = color[2];
      pixels[i + 3] = color[3];
    }
  }
  return { width, height, pixels };
}

function blend(img, x, y, color, alpha = 1) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= img.width || py >= img.height) {
    return;
  }

  const i = (py * img.width + px) * 4;
  const a = Math.max(0, Math.min(1, (color[3] / 255) * alpha));
  const inv = 1 - a;
  img.pixels[i] = Math.round(color[0] * a + img.pixels[i] * inv);
  img.pixels[i + 1] = Math.round(color[1] * a + img.pixels[i + 1] * inv);
  img.pixels[i + 2] = Math.round(color[2] * a + img.pixels[i + 2] * inv);
  img.pixels[i + 3] = Math.round(255 * a + img.pixels[i + 3] * inv);
}

function rect(img, x, y, w, h, color) {
  for (let yy = y; yy < y + h; yy += 1) {
    for (let xx = x; xx < x + w; xx += 1) {
      blend(img, xx, yy, color);
    }
  }
}

function circle(img, cx, cy, radius, color, soft = 1) {
  const minX = Math.floor(cx - radius - soft);
  const maxX = Math.ceil(cx + radius + soft);
  const minY = Math.floor(cy - radius - soft);
  const maxY = Math.ceil(cy + radius + soft);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= radius + soft) {
        blend(img, x, y, color, Math.max(0, Math.min(1, (radius + soft - d) / soft)));
      }
    }
  }
}

function line(img, x1, y1, x2, y2, radius, color) {
  const minX = Math.floor(Math.min(x1, x2) - radius);
  const maxX = Math.ceil(Math.max(x1, x2) + radius);
  const minY = Math.floor(Math.min(y1, y2) - radius);
  const maxY = Math.ceil(Math.max(y1, y2) + radius);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lengthSq));
      const px = x1 + t * dx;
      const py = y1 + t * dy;
      if (Math.hypot(x - px, y - py) <= radius) {
        blend(img, x, y, color);
      }
    }
  }
}

function drawControllerMark(img, scale = 1, offsetX = 0, offsetY = 0, monochrome = false) {
  const s = scale;
  const colors = monochrome
    ? [
        [255, 255, 255, 255],
        [255, 255, 255, 255],
        [255, 255, 255, 255],
        [255, 255, 255, 255],
      ]
    : [
        [255, 44, 72, 255],
        [32, 224, 117, 255],
        [45, 112, 255, 255],
        [255, 212, 34, 255],
      ];

  line(img, offsetX + 250 * s, offsetY + 620 * s, offsetX + 775 * s, offsetY + 330 * s, 42 * s, [
    255,
    255,
    255,
    230,
  ]);
  line(img, offsetX + 250 * s, offsetY + 620 * s, offsetX + 775 * s, offsetY + 330 * s, 26 * s, [
    13,
    17,
    17,
    245,
  ]);

  const leds = [
    [300, 590],
    [410, 530],
    [520, 468],
    [630, 408],
    [740, 348],
  ];

  leds.forEach(([x, y], index) => {
    const color = colors[index % colors.length];
    circle(img, offsetX + x * s, offsetY + y * s, 78 * s, [color[0], color[1], color[2], 78], 28 * s);
    circle(img, offsetX + x * s, offsetY + y * s, 34 * s, color, 4 * s);
    circle(img, offsetX + (x - 9) * s, offsetY + (y - 10) * s, 9 * s, [255, 255, 255, 205], 3 * s);
  });

  circle(img, offsetX + 355 * s, offsetY + 310 * s, 118 * s, [215, 255, 246, 55], 34 * s);
  circle(img, offsetX + 355 * s, offsetY + 310 * s, 74 * s, [215, 255, 246, 255], 5 * s);
  circle(img, offsetX + 355 * s, offsetY + 310 * s, 40 * s, [16, 20, 20, 255], 4 * s);
}

function makeFullIcon(size) {
  const img = createImage(size, size, (x, y, w, h) => {
    const t = (x + y) / (w + h);
    return [12 + Math.round(10 * t), 19 + Math.round(17 * t), 20 + Math.round(15 * t), 255];
  });

  circle(img, size * 0.24, size * 0.22, size * 0.32, [46, 229, 157, 40], 80);
  circle(img, size * 0.86, size * 0.78, size * 0.36, [47, 107, 255, 34], 90);
  line(img, size * 0.12, size * 0.82, size * 0.88, size * 0.18, size * 0.018, [142, 209, 198, 95]);
  drawControllerMark(img, size / 1024);
  return img;
}

function makeForeground(size, monochrome = false) {
  const img = createImage(size, size, [0, 0, 0, 0]);
  drawControllerMark(img, size / 1024, 0, 0, monochrome);
  return img;
}

writePng('icon.png', 1024, 1024, makeFullIcon(1024).pixels);
writePng('splash-icon.png', 1024, 1024, makeFullIcon(1024).pixels);
writePng('android-icon-foreground.png', 512, 512, makeForeground(512).pixels);
writePng('android-icon-monochrome.png', 512, 512, makeForeground(512, true).pixels);
writePng('android-icon-background.png', 512, 512, createImage(512, 512, [13, 17, 17, 255]).pixels);
writePng('favicon.png', 64, 64, makeFullIcon(64).pixels);
