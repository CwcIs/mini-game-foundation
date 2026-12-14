'use strict';

/**
 * 纯绘制工具（无状态、无平台依赖）。SPEC-R2.4 R5.4
 * 不创建任何每帧新对象；渐变等昂贵对象由场景自行缓存。
 */

var THEME = {
  bg: '#AEEAFF',
  panel: '#FFFFFF',
  panelEdge: '#B5D8F3',
  text: '#29345F',
  sub: '#52658C',
  accent: '#FF5165',
  accentDeep: '#BA284F',
  accentSoft: '#FFE4E9',
  blue: '#1462B4',
  ice: '#E9F6FF',
  ok: '#10816F',
  warn: '#FFB427',
  danger: '#C33C50'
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

/* 字体只列确定存在的系统字族：-apple-system 这类专有 token 在部分端会被整串判无效 */
var FONT_STACK = '"PingFang SC", "Microsoft YaHei", "Helvetica Neue", sans-serif';

function fontOf(size, weight) {
  return (weight || 'normal') + ' ' + (size || 30) + 'px ' + FONT_STACK;
}

/**
 * 先设字体再量宽：measureText 用的是当前 ctx.font，量之前必须切到目标字号。
 */
function textWidth(ctx, content, size, weight) {
  ctx.font = fontOf(size, weight);
  return ctx.measureText(String(content)).width;
}

function text(ctx, content, x, y, options) {
  var opts = options || {};
  var size = opts.size || 30;
  ctx.font = fontOf(size, opts.weight);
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
  var width = textWidth(ctx, label, size) + padX * 2;
  fillRoundRect(ctx, x, y, width, h, h / 2, opts.fill || 'rgba(62,166,255,0.14)');
  text(ctx, label, x + width / 2, y + h / 2, { size: size, color: opts.color || THEME.accent, align: 'center' });
  return width;
}

module.exports = {
  THEME: THEME,
  fontOf: fontOf,
  pathRoundRect: pathRoundRect,
  fillRoundRect: fillRoundRect,
  strokeRoundRect: strokeRoundRect,
  text: text,
  textWidth: textWidth,
  badge: badge
};
