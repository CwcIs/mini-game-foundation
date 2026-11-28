'use strict';

/**
 * 纯绘制工具（无状态、无平台依赖）。SPEC-R2.4 R5.4
 * 不创建任何每帧新对象；渐变等昂贵对象由场景自行缓存。
 */

var THEME = {
  bg: '#0b1220',
  panel: '#151f33',
  panelEdge: '#22304d',
  text: '#e8eefc',
  sub: '#8ba0c4',
  accent: '#3ea6ff',
  accentDeep: '#1f6fd0',
  ok: '#35d07f',
  warn: '#ffb020',
  danger: '#ff5c5c'
};

function pathRoundRect(ctx, x, y, w, h, r) {
  var radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, w, h, r, fill) {
  pathRoundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRoundRect(ctx, x, y, w, h, r, stroke, lineWidth) {
  pathRoundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth || 2;
  ctx.stroke();
}

function text(ctx, content, x, y, options) {
  var opts = options || {};
  var size = opts.size || 30;
  var weight = opts.weight || 'normal';
  ctx.font = weight + ' ' + size + 'px -apple-system, "PingFang SC", "Helvetica Neue", sans-serif';
  ctx.fillStyle = opts.color || THEME.text;
  ctx.textAlign = opts.align || 'left';
  ctx.textBaseline = opts.baseline || 'middle';
  ctx.fillText(String(content), x, y);
}

function badge(ctx, label, x, y, options) {
  var opts = options || {};
  var size = opts.size || 22;
  var padX = 18;
  var h = size + 20;
  ctx.font = 'normal ' + size + 'px -apple-system, "PingFang SC", sans-serif';
  var width = ctx.measureText(label).width + padX * 2;
  fillRoundRect(ctx, x, y, width, h, h / 2, opts.fill || 'rgba(62,166,255,0.14)');
  text(ctx, label, x + width / 2, y + h / 2, { size: size, color: opts.color || THEME.accent, align: 'center' });
  return width;
}

module.exports = {
  THEME: THEME,
  pathRoundRect: pathRoundRect,
  fillRoundRect: fillRoundRect,
  strokeRoundRect: strokeRoundRect,
  text: text,
  badge: badge
};
