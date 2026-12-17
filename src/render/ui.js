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
  return { c: g.app.ctx2d, input: g.input, illustrations: g.illustrations, bounds: g.viewport.bounds, paints: Object.create(null) };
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

var gold='#E8BC75', cream='#FFF1D1';

function display(c,text,x,y,size,color,align) {
  c.font='bold '+size+'px "STZhongsong", "Songti SC", "SimSun", Georgia, serif';
  c.textAlign=align || 'center';
  c.textBaseline='middle';
  c.fillStyle=color;
  c.fillText(text,x,y);
}

// 徽章两翼及短金线
function wings(c,x,y,gap,size,color) {
  for (var side=-1;side<=1;side+=2) {
    c.save();
    c.translate(x+side*gap,y);
    c.scale(side*size,size);
    for (var i=0;i<3;i++) {
      var end=70-i*14;
      art.polygon(c,0,i*12-14,1,[0,0,end,0,end-7,7,4,7],color || gold);
    }
    c.restore();
  }
}

function panel(c,x,y,w,h) {
  fill(c,x,y+9,w,h,25,'rgba(0,12,18,.45)');
  fill(c,x,y+4,w,h,25,'#9A6637');
  fill(c,x,y,w,h,25,T.panel);
  edge(c,x+2,y+2,w-4,h-4,24,'#E9BB6B',3);
  edge(c,x+9,y+9,w-18,h-18,17,'#B8874B',1.7);
  for (var i=0;i<4;i++) {
    var a=x+(i%2 ? w-16 : 16), b=y+(i<2 ? 16 : h-16);
    art.spark(c,a,b,6,'#B78042');
  }
}

var RED=['#E85B37','#C33D26','#A6261A'];
var GREEN=['#226161','#124B4D','#0B3439'];
var MUTED=['#506862','#304F4E'];
function button(v,r,text,kind,icon,locked) {
  var c=v.c, primary=kind==='main', off=kind==='off';
  var state=locked ? 0 : interaction(v.input,r);
  var x=r.x, w=r.w, h=r.h, mid=x+w/2;
  var y=r.y+(state===2 ? 5 : state===1 ? -3 : 0);
  var depth=state===2 ? 1 : 6;
  var color=off ? '#CFD6C8' : cream;
  var radius=!text ? h/2 : 15;
  var paint=gradient(v,kind+r.y+'-'+h,r.y,h,primary ? RED : off ? MUTED : GREEN);
  fill(c,x,y+depth+3,w,h,radius,'rgba(0,12,16,.38)');
  fill(c,x,y+depth,w,h,radius,primary ? '#64201D' : '#091F24');
  fill(c,x,y,w,h,radius,paint);
  edge(c,x+1,y+1,w-2,h-2,radius,state ? '#FFF3BC' : off ? '#819588' : gold,primary ? 4 : 2.6);
  if (text) {
    edge(c,x+7,y+7,w-14,h-14,radius-5,primary ? '#FFB06C' : '#518076',1.6);
    var size=primary ? (h>=110 ? 51 : 43) : kind==='blue' ? 38 : w<215 ? 28 : w<300 ? 30 : 33;
    var center=mid+(icon ? size*.64 : 0);
    if (primary) {
      display(c,text,center,y+h/2+4,size,'#821F17');
      display(c,text,center,y+h/2,size,color);
      art.spark(c,x+33,y+h/2,8,gold);
      art.spark(c,x+w-33,y+h/2,8,gold);
    } else label(c,text,center,y+h/2,size,color);
    if (icon) art.icon(c,icon,center-size*(text.length/2+.87),y+h/2,size*.92,primary ? cream : gold);
  } else if (icon) art.icon(c,icon,mid,y+h/2,42,off ? color : gold);
}

function modal(v, r, time) {
  var c = v.c, b = v.bounds;
  var t = Math.min(1, time / 175);
  c.fillStyle = 'rgba(0,16,17,' + (t * .72).toFixed(3) + ')';
  c.fillRect(b.x, b.y, b.w, b.h);
  c.save();
  if (t < 1 && c.translate) c.translate(0, 36 * (1-t) * (1-t));
  panel(c, r.x, r.y, r.w, r.h, 48);
}

function heading(c, title, y) {
  wings(c,375,y,title.length*24+19,.59,'#B58240');
  display(c,title,375,y,48,T.text);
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
  display: display, wings: wings, heading: heading, formatTime: formatTime
};
