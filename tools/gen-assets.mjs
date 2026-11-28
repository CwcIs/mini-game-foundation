#!/usr/bin/env node
/**
 * 生成占位分享图（零依赖，纯 Node 写 PNG）。
 * 用途：让 config/share.json 引用的素材真实存在，避免真机分享取图失败。
 * 正式项目请替换为设计稿素材。
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = -1;
  for (let i = 0; i < buffer.length; i++) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

function chunk(type, payload) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(payload.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), payload]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function png(width, height, pixel) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixel(x, y, width, height);
      const offset = rowStart + 1 + x * 4;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      raw[offset + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function design(seed) {
  return (x, y, w, h) => {
    const t = y / h;
    const r = Math.round(18 + 40 * t + seed);
    const g = Math.round(48 + 90 * t);
    const b = Math.round(92 + 120 * t);
    /* 中间一个圆环，视觉上像个「游戏图标占位」 */
    const cx = w / 2;
    const cy = h / 2;
    const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
    const ring = d > 70 && d < 86;
    const dot = d < 26;
    if (ring || dot) return [62, 166, 255, 255];
    return [r, g, b, 255];
  };
}

const targets = [
  ['assets/share/wx-share.png', 500, 400, 0],
  ['assets/share/tt-share.png', 500, 400, 8]
];

for (const [relative, width, height, seed] of targets) {
  const full = path.join(ROOT, relative);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, png(width, height, design(seed)));
  console.log(`[assets] ${relative} (${width}×${height}, ${(fs.statSync(full).size / 1024).toFixed(1)} KB)`);
}
