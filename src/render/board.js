'use strict';

/* 棋格以色彩、轮廓和记号同时区分。未揭晓格只读取对局的 shots。SPEC-R5.4 */
var draw = require('./draw');
var art = require('./icons');
var ui = require('./ui');
var T = draw.THEME;
var fill = draw.fillRoundRect;
var SIZE = 10;
var FLEET = [
  ['#499FFF','#195ABA','#E2F2FF'],
  ['#24B9A5','#086E6A','#DDF9F2'],
  ['#9C80F3','#6541AF','#F1E8FF']
];
var CELL = {
  u: ['#D9EFFF','#A8CFEE'],
  m: ['#EBF1F8','#EBF1F8'],
  h: ['#FFCD56','#F69C24'],
  k: ['#FF7582','#E54262'],
  p: ['#68B9FB','#3994E4'],
  n: ['#2673DB','#1750B0'],
  d: ['#CFD5E4','#B1BBD2']
};

var PAPER = {
  u:['#9CBFB1','#638F84'], m:['#E5E2CF','#E5E2CF'],
  h:['#FFC259','#CD8118'], k:['#D84D39','#9D3428'],
  p:['#4C98A7','#24596A'], n:['#155677','#113F58'], d:['#BFC1B6','#999D92']
};

function stateOf(board,i,own,reveal) {
  var shot = board.shots[i];
  if (shot === 3) return own ? 'd' : 'k';
  if (shot === 2) return 'h';
  if (shot === 1) return 'm';
  if (own || reveal) {
    if (board.nose[i]) return 'n';
    if (board.grid[i]) return 'p';
  }
  return 'u';
}

function drawCell(c,x,y,s,state,nose,fleet,paper) {
  var palette = fleet || (paper ? PAPER : CELL)[state];
  var tight = state === 'p' || state === 'k' || state === 'n' || state === 'd';
  var gap = s * (tight ? .02 : .043);
  var w = s - gap * 2;
  var depth = s < 28 || state === 'm' ? 0 : s*.066;
  var radius = s*(paper ? .09 : tight ? .13 : .19);
  var cx = x+s/2, cy = y+(s-depth)/2;
  if (depth) fill(c,x+gap,y+gap,w,w,radius,palette[1]);
  fill(c,x+gap,y+gap,w,w-depth,radius,fleet && state === 'n' ? palette[1] : palette[0]);
  if (paper && state==='u' && s>36) {
    c.fillStyle='rgba(255,255,225,.26)';
    c.fillRect(x+gap+3,y+gap+1,w-6,2);
    c.fillStyle='rgba(22,81,75,.24)';
    c.fillRect(cx-1.6,cy-1.6,3.2,3.2);
  }
  if (state === 'm') {
    art.disk(c,cx,cy,s*.12,'#8195B5');
  } else if (state === 'h') {
    art.spark(c,cx,cy,s*.3,'#F98410','#A5491A');
    art.spark(c,cx,cy,s*.21,'#FFF8DE');
  } else if (state === 'n' || (state === 'k' && nose)) {
    art.disk(c,cx,cy,s*.23,'#FFF');
    art.disk(c,cx,cy,s*.105,palette[1]);
  } else if (state === 'd' || state === 'k') {
    var r = s*.14, ink = state === 'k' ? '#FFF3F5' : '#677696';
    art.line(c,cx-r,cy-r,cx+r,cy+r,s*.076,ink);
    art.line(c,cx-r,cy+r,cx+r,cy-r,s*.076,ink);
  }
}

function drawBoard(c,x,y,cell,board,own,reveal,paper) {
  for (var i=0; i<SIZE*SIZE; i++) {
    var type = stateOf(board,i,own,reveal);
    var fleet = own && (type === 'p' || type === 'n') ? FLEET[board.grid[i]-1] : null;
    drawCell(c,x+i%SIZE*cell,y+Math.floor(i/SIZE)*cell,cell,type,type === 'k' && board.nose[i],fleet,paper);
  }
}

/* 只在棋局改变后重新栅格化，离屏能力不可用时走同一套直接绘制。SPEC-R4.1 R13.4 */
function makeCache(g,box) {
  if (!g.platform.capabilities.offscreenCanvas || !g.app.ctx2d.drawImage) return null;
  try {
    var canvas = g.platform.createCanvas();
    if (!canvas || canvas === g.app.canvas) return null;
    var ctx = canvas.getContext('2d');
    if (!ctx || !ctx.setTransform || !ctx.clearRect) return null;
    canvas.width = canvas.height = Math.ceil(box.cell*SIZE*1.5);
    return { canvas: canvas, ctx: ctx, revision: null };
  } catch (err) {
    g.logger.warn('棋盘使用直接绘制',err.message);
    return null;
  }
}

function paint(c,box,board,own,reveal,revision) {
  var cache = box.cache;
  if (cache) {
    try {
      var width = box.cell*SIZE;
      if (cache.revision !== revision || cache.reveal !== reveal) {
        var k = cache.canvas.width / width;
        cache.ctx.setTransform(k,0,0,k,0,0);
        cache.ctx.clearRect(0,0,width,width);
        drawBoard(cache.ctx,0,0,box.cell,board,own,reveal,box.paper);
        cache.revision = revision;
        cache.reveal = reveal;
      }
      c.drawImage(cache.canvas,box.x,box.y,width,width);
      return;
    } catch (err) {
      box.cache = null;
    }
  }
  drawBoard(c,box.x,box.y,box.cell,board,own,reveal,box.paper);
}

function cellAt(box,x,y) {
  var col = Math.floor((x-box.x)/box.cell);
  var row = Math.floor((y-box.y)/box.cell);
  if (col<0 || col>=SIZE || row<0 || row>=SIZE) return null;
  return { x: col, y: row };
}

function coord(p) {
  return String.fromCharCode(65+p.x) + (p.y+1);
}

function axes(c,b,aim) {
  var fg=b.paper ? '#35595A' : T.sub;
  for (var i=0; i<SIZE; i++) {
    var x = b.x+(i+.5)*b.cell, y = b.y+(i+.5)*b.cell;
    var col = aim && aim.x === i;
    var row = aim && aim.y === i;
    ui.label(c,String.fromCharCode(65+i),x,b.y-19,col ? 29 : 24,col ? T.accentDeep : fg);
    ui.label(c,i+1,b.x-24,y,row ? 28 : 23,row ? T.accentDeep : fg);
  }
}

function aimAt(c,b,target,used,held) {
  var s = b.cell, w = s*SIZE, x=b.x+s*target.x, y=b.y+s*target.y;
  var color = used ? T.sub : held ? T.accentDeep : T.blue;
  c.fillStyle = held ? 'rgba(253,77,118,0.10)' : 'rgba(34,128,255,0.12)';
  c.fillRect(x,b.y,s,w);
  c.fillRect(b.x,y,w,s);
  if (!used) fill(c,x+4,y+4,s-8,s-8,11,held ? '#FF8798' : '#86C9FF');
  draw.strokeRoundRect(c,x+3,y+3,s-6,s-6,11,color,4);
  if (!used) art.icon(c,'target',x+s/2,y+s/2,33,'#FFF');
  if (!held) return;
  var text = coord(target)+(used ? ' 已点过' : '');
  var bw = used ? 173 : 97;
  var bx = Math.max(110,Math.min(635,x+s/2));
  fill(c,bx-bw/2,y-107,bw,57,20,color);
  ui.label(c,text,bx,y-78,28,'#FFF');
}

function pulse(c,b,p) {
  if (!p || p.ttl <= 0) return;
  var s = b.cell, x = b.x+p.x*s, y = b.y+p.y*s;
  var progress = 1-p.ttl/1600;
  var tint = p.state === 'destroy' ? T.accentDeep : p.state === 'hit' ? '#BD610A' : T.blue;
  c.globalAlpha = Math.min(1,p.ttl/340);
  draw.strokeRoundRect(c,x+1,y+1,s-2,s-2,s*.21,tint,3);
  if (progress < .31) {
    var d = progress/.31;
    c.globalAlpha = 1-d;
    var r = s*(.18+d*.64);
    c.beginPath();
    c.arc(x+s/2,y+s/2,r,0,2*Math.PI);
    c.strokeStyle = tint;
    c.lineWidth = 4;
    c.stroke();
    if (p.state !== 'miss') {
      for (var i=0; i<7; i++) {
        art.spark(c,x+s/2+r*Math.cos(i*.9),y+s/2+r*Math.sin(i*.9),s*.16,'#FFCB35','#FFF');
      }
    }
  }
  c.globalAlpha = 1;
}

module.exports = {
  SIZE: SIZE, FLEET: FLEET, stateOf: stateOf, drawCell: drawCell, drawBoard: drawBoard,
  cellAt: cellAt, coord: coord, axes: axes, aimAt: aimAt, pulse: pulse, paint: paint, makeCache: makeCache
};
