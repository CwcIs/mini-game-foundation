'use strict';

/* 手动布阵。选中编号、朝向和带白圈的机头一一对应。 */
var draw = require('./draw');
var ui = require('./ui');
var sky = require('./sky');
var art = require('./icons');
var board = require('./board');
var T = draw.THEME;
var fill = draw.fillRoundRect;
var edge = draw.strokeRoundRect;
var label = ui.label;
var r = ui.rect;
var FLEET = board.FLEET;
var BAD = ['#FF7D89','#BE224A','#FFE3E8'];
var DIRECTIONS = ['向左','向上','向右','向下'];

function layout(g) {
  var vp = g.viewport;
  var room = 1334-vp.safeTop-vp.safeBottom;
  var cell = Math.min(64,Math.floor((room-614)/10));
  var y = Math.round(vp.safeTop+(room-cell*10-586)/2);
  var deck = y+cell*10+248;
  return {
    top: y,
    back: r(32,y,88,88),
    board: { x: 395-5*cell, y: y+202, cell: cell },
    slots: [r(28,deck,218,102),r(266,deck,218,102),r(504,deck,218,102)],
    rotate: r(28,deck+128,158,88), remove: r(206,deck+128,158,88),
    random: r(386,deck+128,158,88), clear: r(564,deck+128,158,88),
    confirm: r(83,deck+241,584,96)
  };
}

function header(v,s,l) {
  var c=v.c, y=l.top+44;
  ui.button(v,l.back,'','light','back');
  label(c,'手动布阵',375,y+4,50,'#2052A1','bold','center','#2052A1',12);
  label(c,'手动布阵',375,y,50,'#FFF','bold','center','#2052A1',10);
  fill(c,551,y-30,171,60,30,'rgba(27,81,154,0.74)');
  label(c,'已放 '+s.count+' / 3',637,y,27,'#FFF');
}

function hint(v,s,l) {
  var c=v.c, y=l.top+146, p=s.preview;
  var i=p ? p.slot : s.selected;
  var color = FLEET[i];
  fill(c,59,y-25,202,50,23,color[2]);
  label(c,(i+1)+' 号机  ·  '+DIRECTIONS[s.dirs[i]],160,y,25,color[1]);
  var msg='点格子放机头，按住可预览';
  var fg=T.sub;
  if (s.poses[s.selected]) msg = '可拖动飞机，或点下方旋转';
  if (p && p.pose) {
    msg = p.reason || (board.coord(p.pose)+'  ·  '+(v.input.primary.down ? '松手放置' : '点击放置'));
    fg = p.reason ? T.accentDeep : T.ok;
  }
  if (s.ttl>0 && !v.input.primary.down) {
    msg=s.notice;
    fg=s.error ? T.accentDeep : T.ok;
  }
  label(c,msg,687,y,25,fg,'bold','right');
}

function planeCell(c,x,y,cell,colors,nose,selected) {
  var radius = cell*.13;
  fill(c,x+1.5,y+1.5,cell-3,cell-3,radius,nose ? colors[1] : colors[0]);
  if (selected) edge(c,x+2,y+2,cell-4,cell-4,radius,colors[1],3);
  if (nose) {
    art.disk(c,x+cell/2,y+cell/2,cell*.25,'#FFF');
    art.disk(c,x+cell/2,y+cell/2,cell*.117,colors[1]);
  }
}

function grid(v,s,b) {
  var c=v.c, p=s.preview, size=b.cell;
  var moving = p && p.pose;
  var selected = p ? p.slot : s.selected;
  board.axes(c,b,moving);
  for (var i=0; i<100; i++) {
    var col = i%10, row = Math.floor(i/10);
    var x=b.x+col*size, y=b.y+row*size;
    var slot = s.owners[i]-1;
    if (slot<0) board.drawCell(c,x,y,size,'u');
    else {
      var nose = s.poses[slot].x===col && s.poses[slot].y===row;
      if (moving && slot===selected && v.input.primary.down) c.globalAlpha = .26;
      planeCell(c,x,y,size,FLEET[slot],nose,slot===selected);
      c.globalAlpha = 1;
    }
  }
  if (!moving) return;
  var offsets = s.offsets[moving.dir];
  c.globalAlpha = v.input.primary.down ? .89 : .58;
  for (var j=0; j<offsets.length; j++) {
    var cx=moving.x+offsets[j].x, cy=moving.y+offsets[j].y;
    if (cx<0 || cx>=10 || cy<0 || cy>=10) continue;
    planeCell(c,b.x+cx*size,b.y+cy*size,size,p.reason ? BAD : FLEET[selected],j===0,true);
  }
  c.globalAlpha = 1;
}

function slot(v,s,i) {
  var box=s.layout.slots[i], c=v.c;
  var active = s.selected === i;
  var colors = FLEET[i];
  var x = box.x, y = box.y;
  var action = ui.interaction(v.input,box);
  fill(c,x,y+6,box.w,box.h,27,active ? colors[1] : '#AACBE8');
  y += action===2 ? 4 : action===1 ? -2 : 0;
  fill(c,x,y,box.w,box.h,27,active ? colors[2] : '#FFF');
  edge(c,x,y,box.w,box.h,27,active ? colors[1] : '#BDDDF7',active ? 4 : 2);
  var pose=s.poses[i], dir=s.dirs[i], offsets=s.offsets[dir];
  var ox=x+52+(dir===2 ? 21 : dir===0 ? -21 : 0);
  var oy=y+51+(dir===3 ? 21 : dir===1 ? -21 : 0);
  for (var j=0;j<offsets.length;j++) {
    var px=ox+offsets[j].x*14, py=oy+offsets[j].y*14;
    fill(c,px-6,py-6,12,12,3,j===0 ? colors[1] : colors[0]);
    if (!j) art.disk(c,px,py,3,'#FFF');
  }
  label(c,(i+1)+' 号机',x+147,y+34,27,colors[1]);
  label(c,pose ? board.coord(pose) : '待放置',x+147,y+70,24,T.sub,'normal');
}

function render(s) {
  var v=s.view, c=v.c, l=s.layout, b=l.board;
  sky.environment(v,s.time);
  header(v,s,l);
  ui.panel(c,26,l.top+110,698,110+10*b.cell,40);
  hint(v,s,l);
  grid(v,s,b);
  for (var i=0; i<3; i++) slot(v,s,i);
  ui.button(v,l.rotate,'旋转','light');
  ui.button(v,l.remove,'收回',s.poses[s.selected] ? 'light' : 'off');
  ui.button(v,l.random,'随机','light');
  ui.button(v,l.clear,'清空',s.count ? 'light' : 'off');
  if (s.count===3) {
    ui.button(v,l.confirm,'确认出战','main','play');
  } else {
    var a=l.confirm;
    fill(c,a.x,a.y+6,a.w,a.h,48,'#A5B9D3');
    fill(c,a.x,a.y,a.w,a.h,48,'#E9F3FD');
    edge(c,a.x,a.y,a.w,a.h,48,'#A5B9D3',3);
    label(c,'还需放置 '+(3-s.count)+' 架飞机',375,a.y+48,32,T.sub);
  }
}

module.exports = { layout: layout, render: render };
