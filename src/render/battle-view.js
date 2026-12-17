'use strict';

/* 航空档案桌：主棋盘、机群与道具牌共用设计坐标。 */
var draw = require('./draw');
var ui = require('./ui');
var art = require('./icons');
var board = require('./board');
var cards = require('../scenes/cards');
var table=require('./table');
var stamps = require('./card-view');
var radar = require('./radar');
var label = ui.label, fill = draw.fillRoundRect, edge=draw.strokeRoundRect;
var ink='#103D41', red='#B63727', gold='#EBC17D', paper='#FFF3D9';
var outcome={ hit:'击中', miss:'未中', destroy:'击落' };

var chest=require('./chest');
var duel=require('./duel');
function layout(g) {
  var vp=g.viewport, top=vp.safeTop;
  var span=Math.min(2460,vp.playWidth);
  var size=Math.floor(span*.407/10)*10;
  var side=(span-size-160)/2;
  var dist=(span-side-44)/2;
  var l={wide:true,top:top,distance:dist,seat:614,plate:Math.min(420,side*.95),
    actorWidth:Math.min(425,side*.9),line:788,foot:953};
  l.board={x:375-size/2,y:186,cell:size/10,row:70,h:700};
  var width=Math.min(side-92,292);
  l.own={x:375-dist-width/2,y:850,cell:width/10,paper:true};
  var count=cards.list.length, cw=Math.min(194,(size+100)/count);
  for (var i=0;i<count;i++) {
    var dx=i-(count-1)/2;
    l[cards.list[i].id]=ui.rect(375+dx*(cw+14)-cw/2,1008+dx*dx*8,cw,cw*1.24);
  }
  radar.layout(l);
  l.chest=chest.layout();
  l.pause=ui.rect(395-span/2,top,110,110);
  l.back=ui.rect(285-dist,top,176,70);
  l.own.cache=board.makeCache(g,l.own);
  l.board.cache=board.makeCache(g,l.board);
  return duel.init(g,l);
}

function footer(c,s,y,review) {
  var card=s.hand.drag || s.hand.selected;
  var region=s.hand.preview || s.hand.region;
  if (!review && card && card.id==='radar' && region) {
    label(c,region.w+' × '+region.h+' 格  ·  拖动重选，确认后仍可开火',375,y,29,'#FFDA91');
    return;
  }
  var text=review ? '机头  ●     机身  ▰     未中  ·     击中  ✦     击落  ×' :
    card && (s.hand.drag || !s.noticeTtl) ? card.hint :
    s.noticeTtl>0 ? s.notice : '';
  if (!text) return;
  label(c,text,375,y,29,s.noticeTtl || card ? '#FFDA91' : paper);
}

var cinematic=require('./card-cinematic');

function overlays(v,s,b,aim,guard) {
  var c=v.c, h=s.hand, n=b.row || b.cell;
  for (var j=0;!guard && j<h.intel.length;j++) {
    var intel=h.intel[j];
    var origin=table.center(b,intel), x=origin.x, y=origin.y;
    fill(c,x-n/2+2,y-n/2+2,n-4,n-4,6,'#285B87');
    label(c,intel.type,x,y,Math.floor(n*.39),paper);
  }
  var card=h.drag || h.selected;
  if (card && card.id==='radar') {
    var region=h.preview || h.region;
    if (region) radar.outline(c,b,region);
    return;
  }
  if (!card && h.report) {
    radar.outline(c,b,h.report.region,h.report,h.fx);
    if (!aim) return;
  }
  if (!aim) {
    if (!guard && s.lastPlayer && !s.lastPlayer.cross && s.lastPlayer.ttl>0) {
      var last=table.center(b,s.lastPlayer);
      board.pulse(c,{x:last.x-n*(s.lastPlayer.x+.5),y:last.y-n*(s.lastPlayer.y+.5),cell:n},s.lastPlayer);
    }
    return;
  }
  var target=guard ? s.match.player : s.match.enemy;
  var used=target.shots[aim.y*10+aim.x];
  if (card) {
    var at=table.center(b,aim),cx=at.x,cy=at.y;
    var tone=guard ? '#07635C' : card.id==='scan' ? '#1B5884' : card.id==='skip' ? '#713B66' : red;
    var cross=card.id==='cross';
    var points=cross ? cards.area(target,aim) : [aim];
    var valid=cross ? points.length>0 : !cards.invalid(h,target,card.id,aim.y*10+aim.x);
    for (var j=0;j<points.length;j++) {
      var point=points[j];
      if (valid) table.highlight(c,b,point,tone);
      else table.cursor(c,b,point,true,1);
    }
    if (v.input.primary.down) {
      var tx=Math.max(148,Math.min(602,cx));
      var ty=cy-n*(cross && aim.y>0 ? 1.5 : .5)-44;
      if (ty<b.y) ty=cy+n*(cross ? 1.5 : .5)+44;
      fill(c,tx-116,ty-32,232,64,15,valid ? tone : red);
      edge(c,tx-116,ty-32,232,64,15,gold,2);
      stamps.emblem(c,card.id,tx-81,ty,.64,tone);
      label(c,board.coord(aim)+'  '+(valid ? cross ? points.length+' 格' : card.name : '无效'),tx+24,ty,26,paper);
    }
  } else {
    table.cursor(c,b,aim,false,v.input.primary.down ? 1 : 0);
    if (v.input.primary.down) {
      var pos=table.center(b,aim);
      var ax=Math.max(133,Math.min(617,pos.x));
      var text=board.coord(aim)+(used ? ' 已点过' : '');
      var width=used ? 176 : 96;
      var tipY=pos.y+(aim.y===0 ? 86 : -86);
      fill(c,ax-width/2,tipY-26,width,52,12,ink);
      label(c,text,ax,tipY,26,paper);
    }
  }
}

function mainBoard(v,s,l,review,guard,track,aim,tip) {
  var c=v.c,b=l.board;
  var own=guard || !!track;
  var data=own ? s.match.player : s.match.enemy;
  var surface=track ? {x:b.x,y:b.y,cell:b.cell,row:b.row,far:track.far} : b;
  table.deck(c,surface,data,own,review,own ? s.aiClicks : s.clicks);
  table.axes(c,surface,track && track.lock>0 ? track.point : aim);
  if (track) {
    if (!track.fired) duel.pointer(c,surface,tip,track.p,true,s.elapsed);
    var message=table.defense(c,surface,s,track);
    label(c,message,375,l.foot,l.wide ? 34 : 27,'#FFBD8C');
    return;
  }
  if (!review) {
    if (aim) duel.pointer(c,b,tip,aim,false,s.elapsed);
    overlays(v,s,b,aim,guard);
  }
  footer(c,s,l.foot,review);
}

function fleet(v,s,l,review) {
  var c=v.c,b=l.own,data=s.match.player,w=b.cell*10;
  fill(c,b.x-6,b.y-6,w+12,w+12,6,'#0B2125');
  edge(c,b.x-5,b.y-5,w+10,w+10,6,gold,2);
  board.paint(c,b,data,true,false,s.aiClicks);
  if (!review) board.pulse(c,b,s.lastAi);
  var shield=data.shields.length ? '护航 '+data.shields.map(function (i) {
    return board.coord({x:i%10,y:Math.floor(i/10)});
  }).join(' ') : '';
  for (var k=0;k<data.shields.length;k++) {
    var a=data.shields[k];
    var x=b.x+(a%10+.5)*b.cell, cy=b.y+(Math.floor(a/10)+.5)*b.cell;
    art.disk(c,x,cy,11,ink);
    stamps.emblem(c,'shield',x,cy,.27,ink);
  }
  var last=s.lastPlayer, center=b.x+w/2, right=375+l.distance;
  label(c,shield || '我方布阵',center,l.line,30,shield ? gold : '#C1D8CE');
  var selected=s.hand.drag || s.hand.selected;
  if (!review && selected && selected.id==='radar') {
    radar.panel(v,l,s.hand.preview || s.hand.region);
    return;
  }
  if (!review && !selected && s.hand.report) {
    radar.panel(v,l,s.hand.report.region,s.hand.report);
    return;
  }
  if (selected && !review) {
    stamps.emblem(c,selected.id,right,874,.95,ink);
    ui.display(c,selected.name,right,965,39,gold);
    label(c,'再点手牌取消',right,1040,29,'#B5CEC6');
    return;
  }
  if (s.lastAi && s.lastAi.reward && !last.skipped && s.phase!=='ai') {
    label(c,'白兔获得「'+s.lastAi.reward.name+'」',right,1120,30,gold);
  }
  if (!last) {
    label(c,'击落三架敌机',right,889,35,paper);
    label(c,'点选棋格寻找机头',right,957,29,'#B5CEC6');
    label(c,'长按看牌 · 拖动使用',right,1007,29,'#B5CEC6');
    return;
  }
  var waiting=s.phase==='ai' && !s.aiPlan.fired;
  var reply=last.skipped ? '跳过' : waiting ? '选点中' : s.lastAi ? board.coord(s.lastAi)+'   '+outcome[s.lastAi.state] : '—';
  label(c,'最近行动',right,l.line,30,'#C1D8CE');
  var lines=[board.coord(last)+'   '+outcome[last.state],reply];
  for (var j=0;j<2;j++) {
    var y=913+j*99;
    label(c,j ? '红狐' : '白兔',right-102,y,32,j ? '#FFAE7F' : '#71E9D5');
    label(c,lines[j],right+55,y,33,paper);
  }
  art.line(c,right-136,962,right+136,962,2,'rgba(226,208,174,.29)');
  if (review) ui.display(c,'开火 '+s.clicks+' 次   ·   命中率 '+Math.round(s.hits*100/s.clicks)+'%',375,1120,42,gold);
}

function render(s) {
  var v=s.view,l=s.layout,review=s.modal==='review';
  var card=s.hand.drag || s.hand.selected;
  var guard=!review && card && card.id==='shield';
  var track=review ? null : table.tracking(s);
  var aim=!s.modal && !s.hand.fx && s.phase==='player' && s.aim;
  var tip=duel.stage(v,s,l,track,aim);
  if (!s.chest) duel.header(v,s,l,review,guard,track);
  mainBoard(v,s,l,review,guard,track,aim,tip);
  fleet(v,s,l,review);
  if (!review) {
    stamps.hand(v,s);
    cinematic.render(v,s);
    if (s.chest) {
      chest.render(v,s);
      duel.header(v,s,l,review,guard,track);
    }
    if (s.hand.peek) stamps.inspect(v,s);
    if (s.hand.drag && !s.aim && !s.hand.preview) {
      var pointer=v.input.primary;
      var xx=Math.min(v.bounds.x+v.bounds.w-79,Math.max(v.bounds.x+79,pointer.x));
      var yy=pointer.y-85;
      fill(v.c,xx-76,yy-52,152,104,10,paper);
      stamps.portrait(v,cards.list.indexOf(s.hand.drag),xx-72,yy-48,144,96,false);
    }
  }
}

module.exports={layout:layout,render:render};
