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
  if (vp.bounds.w>=1700 && vp.safeBottom<110 && vp.safeTop<160) {
    var top=vp.safeTop+(room-1100)/2;
    return {
      wide:true, top:top,
      back:r(-448,top,86,86), board:{x:-421,y:top+234,cell:82,paper:true},
      slots:[r(516,288,625,164),r(516,476,625,164),r(516,664,625,164)],
      rotate:r(516,877,143,89), remove:r(677,877,143,89),
      random:r(838,877,143,89), clear:r(999,877,143,89),
      confirm:r(516,1010,625,112)
    };
  }
  var cell = Math.min(64,Math.floor((room-614)/10));
  var y = Math.round(vp.safeTop+(room-cell*10-586)/2);
  var deck = y+cell*10+248;
  return {
    top: y,
    back: r(32,y,88,88),
    board: { x: 395-5*cell, y: y+202, cell: cell, paper:true },
    slots: [r(28,deck,218,102),r(266,deck,218,102),r(504,deck,218,102)],
    rotate: r(28,deck+128,158,88), remove: r(206,deck+128,158,88),
    random: r(386,deck+128,158,88), clear: r(564,deck+128,158,88),
    confirm: r(83,deck+241,584,96)
  };
}

function header(v,s,l) {
  var c=v.c, y=l.top+44;
  ui.button(v,l.back,'','light','back');
  c.save();
  if (l.wide) c.translate(-410,0);
  ui.wings(c,375,y,116,.55);
  ui.display(c,'手动布阵',375,y,49,'#FFF1D2');
  label(c,'已放 '+s.count+' / 3',637,y,27,'#F2CE88');
  c.restore();
}

function hint(v,s,l) {
  var c=v.c, y=l.top+146, p=s.preview;
  var i=p ? p.slot : s.selected;
  var color = FLEET[i];
  fill(c,59,y-25,202,50,23,color[2]);
  label(c,(i+1)+' 号机  ·  '+DIRECTIONS[s.dirs[i]],160,y,25,color[1]);
  var msg='点格子放机头，按住可预览';
  var fg=T.sub;
  if (s.poses[s.selected]) msg = '可拖动飞机，或点旋转调整';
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
    if (slot<0) board.drawCell(c,x,y,size,'u',false,null,true);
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
  fill(c,x,y+6,box.w,box.h,14,active ? colors[1] : '#061F22');
  y += action===2 ? 4 : action===1 ? -2 : 0;
  fill(c,x,y,box.w,box.h,14,active ? '#FFE0A2' : '#FFF2D5');
  edge(c,x,y,box.w,box.h,14,active ? '#F4B340' : '#B58952',active ? 4 : 2);
  var pose=s.poses[i], dir=s.dirs[i], offsets=s.offsets[dir];
  var wide=s.layout.wide;
  if (wide) {
    var atlas=v.illustrations && v.illustrations.fleet;
    if (atlas && c.drawImage) {
      var sw=atlas.width/3;
      c.drawImage(atlas,i*sw+1,1,sw-2,atlas.height-2,x+11,y+10,144,144);
    }
    art.line(c,x+405,y+20,x+405,y+144,2,'#C79A5E');
    ui.display(c,(i+1)+' 号机',x+276,y+55,37,colors[1]);
    label(c,pose ? board.coord(pose)+' · '+DIRECTIONS[dir] : '待放置',x+276,y+109,29,T.sub);
    c.save();
    c.translate(x+432,y+7);
    c.scale(1.46,1.46);
    x=y=0;
  }
  var ox=x+52+(dir===2 ? 21 : dir===0 ? -21 : 0);
  var oy=y+51+(dir===3 ? 21 : dir===1 ? -21 : 0);
  for (var j=0;j<offsets.length;j++) {
    var px=ox+offsets[j].x*14, py=oy+offsets[j].y*14;
    fill(c,px-6,py-6,12,12,3,j===0 ? colors[1] : colors[0]);
    if (!j) art.disk(c,px,py,3,'#FFF');
  }
  if (wide) { c.restore(); return; }
  label(c,(i+1)+' 号机',x+147,y+34,27,colors[1]);
  label(c,pose ? board.coord(pose) : '待放置',x+147,y+70,24,T.sub,'normal');
}

function render(s) {
  var v=s.view, c=v.c, l=s.layout, b=l.board;
  sky.environment(v,s.time);
  header(v,s,l);
  if (l.wide) {
    ui.panel(c,-485,l.top+116,900,975);
    c.save();
    c.translate(-410,16);
    hint(v,s,l);
    c.restore();
    ui.wings(c,828,202,131,.85);
    ui.display(c,'出战机群',828,202,52,'#FFF2CF');
  } else {
    ui.panel(c,26,l.top+110,698,110+10*b.cell);
    hint(v,s,l);
  }
  grid(v,s,b);
  for (var i=0; i<3; i++) slot(v,s,i);
  ui.button(v,l.rotate,'旋转','light');
  ui.button(v,l.remove,'收回',s.poses[s.selected] ? 'light' : 'off');
  ui.button(v,l.random,'随机','light');
  ui.button(v,l.clear,'清空',s.count ? 'light' : 'off');
  if (s.count===3) {
    ui.button(v,l.confirm,'确认出战','main','play');
  } else {
    ui.button(v,l.confirm,'还需放置 '+(3-s.count)+' 架飞机','off',null,true);
  }
}

module.exports = { layout: layout, render: render };
