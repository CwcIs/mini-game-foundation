'use strict';

/* 不触碰真实棋局的可交互示范。机型与随机布阵使用同一几何。 */
var ui = require('../render/ui');
var board = require('../render/board');
var draw = require('../render/draw');
var art = require('../render/icons');
var model = require('./airplane-model');
var T = draw.THEME;
var NOSE = model.index(2,0);
var SHAPE = model.shape(2,0,1);
var CELL = 79;
var GRID = ui.rect(375-2.5*CELL,327,5*CELL,4*CELL);
var HINT = ['试试点一下蓝色机头','击中机头！整架飞机都会亮起','击中机身！继续找机头','未中，换一格再试试'];
var CUES = ['tap','destroy','hit','miss'];

function layout(l) {
  l.panel = ui.rect(48,150,654,1034);
  l.close = ui.rect(113,1034,524,100);
  l.dismiss = ui.rect(598,169,88,88);
  l.practice = GRID;
}

function open() {
  return { time: 0, selected: -1, status: 0, ttl: 0 };
}

function index(x,y) {
  return model.index(Math.floor((x-GRID.x)/CELL),Math.floor((y-GRID.y)/CELL));
}

function update(s,l,dt,g,p) {
  s.time += dt;
  s.ttl -= dt;
  if (s.ttl <= 0) s.status = 0;
  if (!p) return false;
  if (ui.clicked(l.close,p) || ui.clicked(l.dismiss,p) ||
    (!ui.contains(l.panel,p.x,p.y) && !ui.contains(l.panel,p.startX,p.startY))) {
    g.audio.cue('tap');
    return true;
  }
  if (ui.clicked(GRID,p)) {
    s.selected = index(p.x,p.y);
    s.status = s.selected === NOSE ? 1 : SHAPE.indexOf(s.selected) !== -1 ? 2 : 3;
    s.ttl = 1800;
    g.audio.cue(CUES[s.status]);
  }
  return false;
}

function demo(v,s) {
  var c = v.c;
  var pointer = v.input.primary.down ? v.input.primary : v.input.hover;
  var hovered = ui.clicked(GRID,pointer) ? index(pointer.x,pointer.y) : -1;
  for (var j=0; j<20; j++) {
    var i = model.index(j%5,Math.floor(j/5));
    var x = GRID.x + (j%5)*CELL;
    var y = GRID.y + Math.floor(j/5)*CELL;
    var occupied = SHAPE.indexOf(i) >= 0;
    var status = occupied ? (i === NOSE ? 'n' : 'p') : 'u';
    if (s.status === 1 && occupied) status = 'k';
    if (s.status === 2 && s.selected === i) status = 'h';
    if (s.status === 3 && s.selected === i) status = 'm';
    board.drawCell(c,x,y,CELL,status,i === NOSE);
    if (hovered === i) draw.strokeRoundRect(c,x+2,y+2,CELL-4,CELL-4,12,T.text,4);
  }
  art.line(c,427,363,473,363,4,T.blue);
  art.disk(c,427,363,5,T.blue);
  draw.fillRoundRect(c,469,338,98,52,22,T.blue);
  ui.label(c,'机头',518,364,26,'#FFF');
}

function rule(c,y,n,txt) {
  art.disk(c,122,y,21,T.ice);
  ui.label(c,n,122,y,25,T.blue);
  ui.label(c,txt,161,y,27,T.text,'normal','left');
}

function render(v,l,s) {
  var c = v.c;
  ui.modal(v,l.panel,s.time);
  ui.heading(c,'玩法说明',223);
  art.icon(c,'close',642,213,35,ui.interaction(v.input,l.dismiss) ? T.accentDeep : T.sub);
  ui.label(c,'每架飞机占 10 格，可以朝向上、下、左、右',375,286,25,T.sub,'normal');
  demo(v,s);
  draw.fillRoundRect(c,104,672,542,70,30,s.status === 1 ? T.accentSoft : T.ice);
  ui.label(c,HINT[s.status],375,707,27,s.status === 1 ? T.accentDeep : T.blue);
  rule(c,798,1,'双方各有 3 架飞机，你先行动。');
  rule(c,860,2,'轮流点一格，无论是否命中都换手。');
  rule(c,922,3,'先击落对方全部 3 架飞机就赢了。');
  ui.label(c,'按住滑动选格，松手开火，移出棋盘取消',375,985,25,T.sub);
  ui.button(v,l.close,'知道了','main');
  c.restore();
}

module.exports = { open: open, update: update, render: render, layout: layout };
