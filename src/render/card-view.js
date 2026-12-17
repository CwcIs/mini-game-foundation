'use strict';

/* 航空纪念章：每张牌同时用轮廓、文字和颜色识别。 */
var ui = require('./ui');
var art = require('./icons');
var draw = require('./draw');
var cards = require('../scenes/cards').list;
var fill=draw.fillRoundRect, edge=draw.strokeRoundRect;
var ivory='#FFF3D6', gold='#E8BB71', ink='#10343A';
var colors=['#087D78','#BD4833','#285B87','#75436A','#88601B'];
var SHIELD=[-26,-23,0,-34,26,-23,24,6,17,20,0,33,-17,20,-24,6];
var ARROW=[0,-36,11,-20,5,-20,5,-8,-5,-8,-5,-20,-11,-20];
var WING=[-32,-10,-10,-10,-10,12,-25,6];

function emblem(c,id,x,y,k,color) {
  function line(a,b,u,v,w,col) { art.line(c,a,b,u,v,w,col || ivory); }
  function disk(a,b,r,col) { art.disk(c,a,b,r,col); }
  c.save();
  c.translate(x,y);
  c.scale(k,k);
  if (id==='shield') {
    art.polygon(c,0,0,1,SHIELD,ivory);
    art.polygon(c,0,0,.8,SHIELD,color);
    art.star(c,0,-3,15);
  } else if (id==='cross') {
    for (var i=0; i<4; i++) {
      art.polygon(c,0,0,1,ARROW,ivory);
      c.rotate(Math.PI/2);
    }
    disk(0,0,7,gold);
  } else if (id==='scan') {
    line(7,7,26,26,12);
    line(13,13,24,24,6,gold);
    disk(-6,-6,25,ivory);
    disk(-6,-6,20,color);
    art.spark(c,-6,-6,14,gold);
    line(-18,-13,-14,-17,3);
  } else if (id==='radar') {
    disk(0,0,32,ivory);
    disk(0,0,27,'#16493A');
    disk(0,0,18,'#A3F4B4');
    disk(0,0,15,'#16493A');
    line(-26,0,26,0,2,'#A3F4B4');
    line(0,-26,0,26,2,'#A3F4B4');
    art.polygon(c,0,0,1,[0,0,10,-24,20,-17,25,-7],'#B9FF70');
    disk(0,0,4,ivory);
  } else {
    for (var j=0;j<2;j++) {
      art.polygon(c,0,0,1,WING,gold);
      line(-22,11,-14,14,3,gold);
      c.scale(-1,1);
    }
    disk(0,-13,17,ivory);
    disk(0,-13,10,color);
    fill(c,-21,-9,42,34,6,ivory);
    disk(0,4,6,color);
    line(0,6,0,14,5,color);
  }
  c.restore();
}

// 原四张牌共用 2×2 图集，雷达使用独立牌面。加载期间用徽章兜底。
function portrait(v,i,x,y,w,h,used) {
  var single=cards[i].id==='radar';
  var c=v.c, atlas=v.illustrations && v.illustrations[single ? 'radar' : 'cards'];
  var tone=used ? '#435859' : colors[i];
  fill(c,x,y,w,h,9,tone);
  c.save();
  if (used) c.globalAlpha=.35;
  if (atlas && c.drawImage && atlas.width && atlas.height) {
    var sw=atlas.width/2, sh=atlas.height/2;
    // 避开拼图交界处的相邻色带。
    if (c.clip) {
      draw.pathRoundRect(c,x,y,w,h,9);
      c.clip();
    }
    if (single) c.drawImage(atlas,x,y,w,h);
    else c.drawImage(atlas,i%2*sw+1,Math.floor(i/2)*sh+1,sw-2,sh-2,x,y,w,h);
  } else {
    emblem(c,cards[i].id,x+w/2,y+h/2,h/100,tone);
  }
  c.restore();
  edge(c,x,y,w,h,9,used ? '#607878' : gold,2);
}

function hand(v,s) {
  var c=v.c, h=s.hand;
  for (var i=0;i<cards.length;i++) {
    var card=cards[i], r=s.layout[card.id], count=h.counts[card.id], used=!count;
    var bonus=s.phase==='player' && h.supply && h.supply.card===card;
    var pulse=bonus ? Math.sin(Math.PI*Math.min(1,h.supply.age/860)) : 0;
    var active=(h.peek || h.drag || h.selected)===card;
    var hover=!used && !s.modal && s.phase==='player' && ui.interaction(v.input,r);
    var zoom=r.w/164;
    var w=164, height=r.h/zoom, mid=w/2, tone=used ? '#395656' : colors[i];
    var dealt=Math.max(0,1-(s.elapsed-i*45)/300);
    var lift=active ? 22 : hover ? 14 : 18*pulse;
    c.save();
    if (used) c.globalAlpha=.54;
    else if (s.phase==='ai' || h.used) c.globalAlpha=.65;
    c.translate(r.x+r.w/2,r.y+r.h/2-lift+Math.min(1,dealt)*Math.min(1,dealt)*36);
    c.scale(zoom,zoom);
    c.rotate(active ? 0 : (i-(cards.length-1)/2)*.05);
    c.translate(-mid,-height/2);
    fill(c,-5,9+lift*.66,w+10,height+6,18,'rgba(0,7,12,.38)');
    fill(c,0,9,w,height,14,'#2C1710');
    fill(c,0,5,w,height,14,used ? '#263437' : '#945823');
    if (active || pulse>0) {
      edge(c,-2,-2,w+4,height+4,16,'#FEC651',6);
      edge(c,-6,-6,w+12,height+12,20,'rgba(255,204,97,.29)',4);
    }
    fill(c,0,0,w,height,14,used ? '#536461' : '#E4B059');
    fill(c,3,3,w-6,height-6,12,used ? '#203B3B' : ivory);
    edge(c,7,7,w-14,height-14,9,used ? '#6B7F79' : '#B58644',1.7);
    var ph=height-58;
    portrait(v,i,9,9,w-18,ph,used);
    if (active && !used && c.clip) {
      // 选中的金箔反光只扫过画面，不降低文字对比度。
      var sweep=(s.elapsed%2200)/720;
      if (sweep<1) {
        c.save();
        draw.pathRoundRect(c,9,9,w-18,ph,9);
        c.clip();
        var dx=-48+sweep*(w+108);
        art.polygon(c,dx,9,1,[0,0,26,0,-9,ph,-35,ph],'rgba(255,255,225,.32)');
        art.polygon(c,dx+35,9,1,[0,0,7,0,-28,ph,-35,ph],'rgba(255,255,225,.24)');
        c.restore();
      }
    }
    if (count>1 || pulse>0) {
      art.disk(c,w-19,18,22,gold);
      art.disk(c,w-19,18,19,ink);
      ui.label(c,pulse>.1 ? '+1' : '×'+count,w-19,18,21,ivory);
    }
    if (!used && card.id==='skip' && s.lastPlayer && s.lastPlayer.skipped) {
      fill(c,10,ph-33,w-20,41,8,'rgba(31,14,37,.9)');
      ui.label(c,'冷却中',mid,ph-12,25,ivory);
    }
    ui.display(c,card.name,mid,height-27,28,used ? '#B7C5B9' : ink);
    c.restore();
  }
}

// 长按只查看，不改变已选的道具。图鉴浮在棋盘上方，手指不会遮住说明。
function inspect(v,s) {
  var c=v.c, h=s.hand, i=cards.indexOf(h.peek);
  if (i<0) return;
  var t=Math.min(1,(h.held-310)/130);
  var y=s.layout.board.y+(s.layout.board.row || s.layout.board.cell)*5;
  var bounds=v.bounds;
  c.save();
  c.fillStyle='rgba(3,22,25,.60)';
  c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h);
  c.translate(375,y+25*(1-t));
  var scale=.91+.09*(1-Math.pow(1-t,3));
  c.scale(scale,scale);
  ui.panel(c,-268,-318,536,636);
  var tone=colors[i];
  portrait(v,i,-245,-295,490,326,false);
  art.disk(c,0,31,37,gold);
  art.disk(c,0,31,33,tone);
  emblem(c,h.peek.id,0,31,.73,tone);
  ui.wings(c,0,112,82,.83,'#B6803B');
  ui.display(c,h.peek.name,0,112,56,ink);
  var lines=h.peek.hint.split(' · ');
  ui.label(c,lines[0],0,169,29,tone);
  ui.label(c,lines[1],0,213,28,ink);
  fill(c,-219,247,438,46,10,tone);
  ui.label(c,h.peek.id==='radar' ? '框选后确认  ·  仍可开火' : '拖到棋盘使用  ·  松手收起',0,271,24,ivory);
  c.restore();
}

module.exports = { hand:hand, inspect:inspect, emblem:emblem, portrait:portrait };
