#!/usr/bin/env node
/**
 * 本地预览服务器（零依赖）：把 dist/h5 跑到浏览器里，用于不打开开发者工具时快速看画面。
 *   node tools/build.mjs --h5 && node tools/dev-server.mjs
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOC_ROOT = path.join(ROOT, 'dist', 'h5');
const PORT = Number(process.env.MG_PORT || 5173);
const HOST = process.env.MG_HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};

if (!fs.existsSync(path.join(DOC_ROOT, 'index.html'))) {
  console.error('[dev] 未找到 dist/h5，请先执行：node tools/build.mjs --h5');
  process.exit(1);
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const target = url === '/' ? '/index.html' : url;
  const filePath = path.join(DOC_ROOT, path.normalize(target).replace(/^([/\\])+/, ''));
  if (!filePath.startsWith(DOC_ROOT)) {
    res.writeHead(403);
    res.end('forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('404 ' + target);
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[dev] 预览地址 http://${HOST}:${PORT}`);
  console.log('[dev] 手机上预览：把 HOST 设为 0.0.0.0 后用局域网 IP 访问');
});
