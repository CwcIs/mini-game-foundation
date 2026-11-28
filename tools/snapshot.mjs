#!/usr/bin/env node
/**
 * 版面校验快照：用内存平台跑真实场景，把每次绘制指令录成 JSON，
 * 再由 tools/snapshot.py 用 Pillow 重放成 PNG。
 *
 * 目的：在没有浏览器/开发者工具的环境里也能肉眼确认布局（尤其是安全区、字号、按钮位置）。
 *
 *   node tools/snapshot.mjs [输出json路径]
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outJson = process.argv[2] || path.join(ROOT, 'dist', 'snapshot-ops.json');

const mockFactory = require('../src/platform/mock.js').create;
const main = require('../src/main.js');

function createRecorder() {
  const ops = [];
  let transform = { k: 1, tx: 0, ty: 0 };
  const ctx = {
    __ops: ops,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'middle',
    globalAlpha: 1,
    path: [],

    /* 记录变换矩阵，Python 侧据此把设计坐标映射到像素 SPEC-R5.2 */
    setTransform(a, b, c, d, e, f) {
      transform = { k: a || 1, tx: e || 0, ty: f || 0 };
    },
    resetTransform() {
      transform = { k: 1, tx: 0, ty: 0 };
    },
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},

    beginPath() { ctx.path = []; },
    moveTo(x, y) { ctx.path.push(['M', x, y]); },
    lineTo(x, y) { ctx.path.push(['L', x, y]); },
    closePath() { ctx.path.push(['Z']); },
    arcTo(x1, y1, x2, y2) { ctx.path.push(['C', x1, y1, x2, y2]); },
    arc(cx, cy, r) { ctx.path.push(['A', cx, cy, r]); },
    rect(x, y, w, h) {
      ctx.path.push(['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']);
    },
    fill() {
      ops.push({ op: 'fill', path: ctx.path.slice(), color: ctx.fillStyle, tf: Object.assign({}, transform) });
    },
    stroke() {
      ops.push({ op: 'stroke', path: ctx.path.slice(), color: ctx.strokeStyle, width: ctx.lineWidth, tf: Object.assign({}, transform) });
    },
    fillRect(x, y, w, h) {
      ops.push({ op: 'rect', x, y, w, h, color: ctx.fillStyle, tf: Object.assign({}, transform) });
    },
    clearRect() {},
    fillText(text, x, y) {
      ops.push({ op: 'text', text, x, y, color: ctx.fillStyle, font: ctx.font, align: ctx.textAlign, tf: Object.assign({}, transform) });
    },
    strokeText() {},
    measureText(text) {
      const match = /([\d.]+)px/.exec(ctx.font || '');
      const size = match ? Number(match[1]) : 16;
      let width = 0;
      for (const char of String(text)) width += /[\u4e00-\u9fa5（）·×]/.test(char) ? size : size * 0.56;
      return { width };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    }
  };
  return ctx;
}

const platform = mockFactory({
  screen: {
    width: 375,
    height: 812,
    dpr: 2,
    insets: { top: 44, bottom: 34, left: 0, right: 0 },
    statusBarHeight: 44,
    menu: { top: 48, left: 281, right: 366, bottom: 80, width: 85, height: 32 },
    platform: 'ios',
    system: 'iOS 17',
    brand: 'iPhone',
    model: 'iPhone 15 Pro'
  }
});

const recorder = createRecorder();
const canvas = platform.canvas();
canvas.width = 750;
canvas.height = 1624;
canvas.getContext = () => recorder;

const ctx = main.boot({ platform, autoStart: false, logLevel: 'error' });

/* 推进到占位场景，并制造一点分数，检查动态文案 */
for (let i = 0; i < 2; i++) {
  platform.__advance(16.7);
  ctx.app.frame(16.7);
}

const scene = ctx.app.current;
const debug = scene.debug(ctx.g);
const circle = ctx.g.viewport.toScreen(debug.layout.circle.cx, debug.layout.circle.cy);
for (let i = 0; i < 3; i++) {
  platform.__touch('start', circle.x, circle.y);
  platform.__touch('end', circle.x, circle.y);
  platform.__advance(16.7);
  ctx.app.frame(16.7);
}

const ops = recorder.__ops;
/* 只保留最后一帧的绘制，避免多帧叠加（画面校验只需静态版面） */
ops.length = 0;
ctx.app.frame(16.7);
fs.mkdirSync(path.dirname(outJson), { recursive: true });
fs.writeFileSync(outJson, JSON.stringify({
  width: 750,
  height: 1624,
  background: '#0b1220',
  ops
}, null, 0));

console.log(`[snapshot] 录制 ${ops.length} 条绘制指令 -> ${path.relative(ROOT, outJson)}`);
console.log(`[snapshot] 场景=${ctx.app.currentName} 分数=${debug.state.score} 视口scale=${ctx.g.viewport.scale}`);
