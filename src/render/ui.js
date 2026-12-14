'use strict';

/* 首页、棋盘与弹窗共用的按钮、文字及面板。SPEC-R5.4 R7.2 */
var draw = require('./draw');
var art = require('./icons');
var T = draw.THEME;
var fill = draw.fillRoundRect;
var edge = draw.strokeRoundRect;

function rect(x, y, w, h) {
  return { x: x, y: y, w: w, h: h };
}

function contains(r, x, y) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

function clicked(r, p) {
  return p && contains(r, p.x, p.y) &&
    (p.startX === undefined || contains(r, p.startX, p.startY));
}

/* 一帧只接受一个操作，长按按钮也可在原按钮内松开。 */
function action(input) {
  var taps = input.consumeTaps();
  var released = input.consumeReleases();
  if (!taps) return released && released[0];
  var tap = taps[0];
  return { x: tap.endX, y: tap.endY, startX: tap.x, startY: tap.y };
}

function interaction(input, r) {
  if (!input) return 0;
  if (input.primary.down) return clicked(r, input.primary) ? 2 : 0;
  return clicked(r, input.hover) ? 1 : 0;
}

function view(g) {
  return { c: g.app.ctx2d, input: g.input, bounds: g.viewport.bounds, paints: Object.create(null) };
}

/* 缓存只随视口/场景重建；动效通过位置和透明度实现，不创建逐帧渐变。 */
function gradient(v, key, y, h, colors) {
  if (v.paints[key]) return v.paints[key];
  if (!v.c.createLinearGradient) return colors[0];
  var paint = v.c.createLinearGradient(0, y, 0, y + h);
  for (var i = 0; i < colors.length; i++) paint.addColorStop(i / (colors.length - 1), colors[i]);
  v.paints[key] = paint;
  return paint;
}

function label(c, str, x, y, size, color, weight, align, outline, thickness) {
  c.font = draw.fontOf(size, weight || 'bold');
  c.textAlign = align || 'center';
  c.textBaseline = 'middle';
  if (outline && c.strokeText) {
    c.strokeStyle = outline;
    c.lineJoin = 'round';
    c.lineWidth = thickness || 5;
    c.strokeText(String(str), x, y);
  }
  c.fillStyle = color || T.text;
  c.fillText(String(str), x, y);
}

function panel(c, x, y, w, h, radius) {
  var r = radius || 36;
  fill(c, x, y + 13, w, h, r, 'rgba(45,93,160,0.13)');
  fill(c, x, y + 7, w, h, r, '#A3C9ED');
  fill(c, x, y, w, h, r, '#FFFFFF');
  edge(c, x + 3, y + 3, w - 6, h - 6, r-3, '#E7F6FF', 5);
}

var RED = ['#FF917E','#FF5C6C','#F63660'];
var BLUE = ['#60C3FF','#318AFF','#3067E1'];
var WHITE = ['#FFFFFF','#FFFFFF','#E4F4FF'];
function button(v, r, text, kind, icon, locked) {
  var c = v.c;
  var primary = kind === 'main';
  var blue = kind === 'blue';
  var raised = primary || blue;
  var state = locked ? 0 : interaction(v.input, r);
  var x = r.x, w = r.w, h = r.h;
  var radius = h * .5;
  var depth = raised ? 11 : 7;
  var y = r.y + (state === 2 ? depth - 1 : state === 1 ? -3 : 0);
  var color = raised ? '#FFF' : (kind === 'off' ? '#68789A' : '#28578F');
  var bg = gradient(v, String(kind) + r.y, r.y, h, primary ? RED : blue ? BLUE : WHITE);
  fill(c,x-2,r.y+depth+6,w+4,h+2,radius+2,'rgba(49,78,140,0.14)');
  fill(c,x,r.y+depth,w,h,radius,primary ? '#C02152' : blue ? '#1559B8' : '#91BEE6');
  fill(c,x,y,w,h,radius,bg);
  edge(c,x,y,w,h,radius,primary ? '#C1214B' : blue ? '#186DC7' : '#7EB5E8', raised ? 4 : 3);
  edge(c,x+5,y+5,w-10,h-10,radius-5,raised ? 'rgba(255,255,255,0.49)' : '#FFF',4);
  if (raised) {
    fill(c,x+h*.39,y+11,w-h*.78,h*.31,h*.2,'rgba(255,255,255,0.12)');
    art.line(c,x+29,y+31,x+39,y+25,8,'rgba(255,255,255,0.8)');
    art.disk(c,x+51,y+21,3,'#FFF');
  }
  var size = primary ? (h >= 110 ? 50 : 42) : blue ? 38 : (w < 215 ? 28 : w < 300 ? 30 : 34);
  var center = x + w/2;
  if (text) {
    if (icon) center += size*.68;
    var shade = primary ? '#C62B4F' : '#1D64C6';
    if (raised) label(c,text,center,y+radius+5,size,shade);
    label(c,text,center,y+radius+1,size,color,'bold','center',raised ? shade : null,raised ? 3 : 0);
    if (icon) art.icon(c,icon,center - size*(text.length/2+.88),y+radius,size*.98,color);
  } else if (icon) art.icon(c,icon,center,y+radius,42,color);
}

function modal(v, r, time) {
  var c = v.c, b = v.bounds;
  var t = Math.min(1, time / 175);
  c.fillStyle = 'rgba(19,33,78,' + (t * .55).toFixed(3) + ')';
  c.fillRect(b.x, b.y, b.w, b.h);
  c.save();
  if (t < 1 && c.translate) c.translate(0, 36 * (1-t) * (1-t));
  panel(c, r.x, r.y, r.w, r.h, 48);
}

function heading(c, title, y) {
  var side = title.length * 25 + 38;
  art.spark(c,375-side,y,16,'#FFBC22','#EE941B');
  art.spark(c,375+side,y,16,'#FFBC22','#EE941B');
  label(c,title,375,y,48);
}

function formatTime(ms) {
  var total = Math.max(0, Math.round(ms / 1000));
  var m = Math.floor(total / 60);
  var s = total % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

module.exports = {
  rect: rect, contains: contains, clicked: clicked, action: action, interaction: interaction,
  view: view, gradient: gradient, label: label, panel: panel, button: button, modal: modal,
  heading: heading, formatTime: formatTime
};
