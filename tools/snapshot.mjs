#!/usr/bin/env node
/**
 * 版面快照：用内存平台跑真实场景，把最后一帧的绘制指令录成 JSON，
 * 再由 tools/snapshot.py 用 Pillow 重放成 PNG（无浏览器也能确认版面）。
 *
 *   node tools/snapshot.mjs [输出json] [场景]
 *   node tools/snapshot.mjs                       # 默认 battle
 *   node tools/snapshot.mjs dist/home.json home
 *   场景：home / home-rules / placement / battle / pause / result / review / placeholder
 */

import table from '../src/render/table.js';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outJson = process.argv[2] || path.join(ROOT, 'dist', 'snapshot-ops.json');
const sceneName = process.argv[3] || 'battle';

function createRecorder() {
  const ops = [];
  const stack = [];
  let tf = { k: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
  function record(op, data) {
    ops.push({ op, tf, alpha: ctx.globalAlpha, ...data });
  }
  function recordText(text, x, y, stroke) {
    record('text', {
      text: String(text), x, y, font: ctx.font, align: ctx.textAlign, baseline: ctx.textBaseline,
      color: stroke ? ctx.strokeStyle : ctx.fillStyle, width: stroke ? ctx.lineWidth : 0
    });
  }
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
      tf = { k: a, b, c, d, tx: e, ty: f };
    },
    resetTransform() { ctx.setTransform(1, 0, 0, 1, 0, 0); },
    transform(a, b, c, d, e, f) {
      ctx.setTransform(
        tf.k * a + tf.c * b, tf.b * a + tf.d * b,
        tf.k * c + tf.c * d, tf.b * c + tf.d * d,
        tf.k * e + tf.c * f + tf.tx, tf.b * e + tf.d * f + tf.ty
      );
    },
    save() {
      const { fillStyle, strokeStyle, lineWidth, lineCap, font, textAlign, textBaseline, globalAlpha } = ctx;
      stack.push({ tf, styles: { fillStyle, strokeStyle, lineWidth, lineCap, font, textAlign, textBaseline, globalAlpha } });
    },
    restore() {
      if (!stack.length) return;
      const saved = stack.pop();
      tf = saved.tf;
      Object.assign(ctx, saved.styles);
    },
    translate(x, y) { ctx.transform(1, 0, 0, 1, x, y); },
    scale(x, y) { ctx.transform(x, 0, 0, y, 0, 0); },
    rotate(a) { ctx.transform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0); },

    beginPath() { ctx.path = []; },
    moveTo(x, y) { ctx.path.push(['M', x, y]); },
    lineTo(x, y) { ctx.path.push(['L', x, y]); },
    closePath() { ctx.path.push(['Z']); },
    arcTo(...args) { ctx.path.push(['C', ...args]); },
    arc(...args) { ctx.path.push(['A', ...args]); },
    quadraticCurveTo(...args) { ctx.path.push(['Q', ...args]); },
    rect(x, y, w, h) {
      ctx.path.push(['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']);
    },
    fill() {
      record('fill', { path: ctx.path.slice(), color: ctx.fillStyle });
    },
    stroke() {
      record('stroke', { path: ctx.path.slice(), color: ctx.strokeStyle, width: ctx.lineWidth, cap: ctx.lineCap });
    },
    fillRect(x, y, w, h) {
      record('rect', { x, y, w, h, color: ctx.fillStyle });
    },
    clearRect() {},
    fillText(text, x, y) { recordText(text, x, y, false); },
    strokeText(text, x, y) { recordText(text, x, y, true); },
    drawImage(image, ...args) {
      const crop = args.length === 8 ? args.splice(0, 4) : null;
      const [x, y, w = image.width, h = image.height] = args;
      record('image', { src: image.src, crop, x, y, w, h });
    },
    measureText(text) {
      const match = /([\d.]+)px/.exec(ctx.font || '');
      const size = match ? Number(match[1]) : 16;
      let width = 0;
      for (const char of String(text)) width += /[\u4e00-\u9fa5（）·×]/.test(char) ? size : size * 0.56;
      return { width };
    },
    createLinearGradient(x0, y0, x1, y1) {
      const stops = [];
      return { x0, y0, x1, y1, stops, addColorStop(at, color) { stops.push([at, color]); } };
    }
  };
  return ctx;
}

const platform = require('../src/platform/mock.js').create({
  screen: {
    width: 812,
    height: 375,
    dpr: 2,
    insets: { top: 0, bottom: 21, left: 44, right: 44 },
    statusBarHeight: 0,
    menu: { top: 8, left: 716, right: 801, bottom: 40, width: 85, height: 32 },
    platform: 'ios',
    system: 'iOS 17',
    brand: 'iPhone',
    model: 'iPhone 15 Pro'
  }
});

const recorder = createRecorder();
/* 读取项目内 PNG 和机舱背景的尺寸，像素留给 Pillow 解码；同步完成加载以便确定性地取帧。 */
platform.createImage = () => ({
  set src(value) {
    const src = path.posix.normalize(value.replace(/^\//, ''));
    if (!/^assets\/[\w./-]+\.(png|jpg)$/i.test(src) || !fs.existsSync(path.join(ROOT, src))) {
      if (this.onerror) this.onerror(new Error('资源不存在 ' + src));
      return;
    }
    const data = fs.readFileSync(path.join(ROOT, src));
    this._src = src;
    const jpg = { 'assets/cabin.jpg': [1440,810], 'assets/radar.jpg': [384,256] }[src];
    this.width = jpg ? jpg[0] : data.readUInt32BE(16);
    this.height = jpg ? jpg[1] : data.readUInt32BE(20);
    if (this.onload) this.onload();
  },
  get src() { return this._src; }
});
const canvas = platform.canvas();
canvas.width = 1624;
canvas.height = 750;
canvas.getContext = () => recorder;

const game = require('../src/main.js').boot({ platform, autoStart: false, logLevel: 'error' });
const app = game.app;

function frames(count) {
  for (let i = 0; i < count; i++) {
    recorder.__ops.length = 0;
    platform.__advance(16.7);
    app.frame(16.7);
    const error = game.logger.tail(1)[0];
    if (error && error.level === 'error') throw new Error(error.msg.join(' '));
  }
}

function tap(x, y) {
  const point = game.g.viewport.toScreen(x, y);
  platform.__touch('start', point.x, point.y);
  platform.__touch('end', point.x, point.y);
  frames(1);
}

function tapButton(box) {
  tap(box.x + box.w / 2, box.y + box.h / 2);
  frames(40);
}

const alias = { 'home-rules': 'home', pause: 'battle', result: 'battle', review: 'battle' };
const baseScene = alias[sceneName] || sceneName;
frames(2); // 经过正常启动，结算等场景才能与实际游戏共享首页资源。
if (!app.setScene(baseScene, { seed: 20261128 })) throw new Error('未知场景 ' + sceneName);
frames(48);

if (sceneName === 'home-rules') tapButton(app.current.debug(game.g).layout.rules);
if (sceneName === 'placement') {
  const { layout } = app.current.debug(game.g);
  const box = layout.board;
  const place = (x, y) => tap(box.x + (x + .5) * box.cell, box.y + (y + .5) * box.cell);
  place(2, 0);
  place(7, 1);
  tapButton(layout.rotate);
  place(7, 7);
  frames(12);
}
if (baseScene === 'battle') {
  const { state, layout } = app.current.debug(game.g);
  const box = layout.board;
  const planes = state.match.enemy.planes;
  /* 对局展示击落、击中两种反馈，结算则直接打完三架。 */
  const targets = ['result', 'review'].includes(sceneName) ? planes.map(p => p.nose) : [planes[0].nose, planes[1].cells[2]];
  for (const i of targets) {
    const center=table.center(box,{x:i%10,y:Math.floor(i/10)});
    tap(center.x,center.y);
    frames(Math.ceil(state.aiDuration/16.7)+2);
  }
  if (sceneName === 'pause') tapButton(layout.pause);
  if (sceneName === 'review') tapButton(layout.review);
  if (sceneName === 'battle') frames(28);
}

const ops = recorder.__ops;
fs.mkdirSync(path.dirname(outJson), { recursive: true });
fs.writeFileSync(outJson, JSON.stringify({
  width: 1624,
  height: 750,
  background: '#AEEAFF',
  ops
}, null, 0));

console.log(`[snapshot] ${sceneName} · 录制 ${ops.length} 条绘制指令 -> ${path.relative(ROOT, outJson)}`);
