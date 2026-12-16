'use strict';

/* 航空档案桌：主棋盘、机群与四张道具牌共用设计坐标。 */
var draw = require('./draw');
var ui = require('./ui');
var art = require('./icons');
var board = require('./board');
var cards = require('../scenes/cards');
var table=require('./table');
var stamps = require('./card-view');
var label = ui.label, fill = draw.fillRoundRect, edge=draw.strokeRoundRect;
var ink='#103D41', red='#B63727', gold='#EBC17D', paper='#FFF3D9';
var outcome={ hit:'击中', miss:'未中', destroy:'击落' };

var duel=require('./duel');
function layout(g) {
  var vp=g.viewport, top=vp.safeTop;
  var span=Math.min(2460,vp.playWidth);
  var size=Math.floor(span*.407/10)*10;
  var side=(span-size-160)/2;
  var dist=(span-side-44)/2;
  var l={wide:true,top:top,distance:dist,seat:614,plate:Math.min(420,side*.95),
    actorWidth:Math.min(492,side),line:737,foot:967};
  l.board={x:375-size/2,y:244,cell:size/10,row:66,h:660};
  var width=Math.min(side-48,368);
  l.own={x:375-dist-width/2,y:796,cell:width/10,paper:true};
  var cw=Math.min(198,(size+14)/4);
  for (var i=0;i<4;i++) {
    var dx=i-1.5;
    l[cards.list[i].id]=ui.rect(375+dx*(cw+14)-cw/2,1004+dx*dx*11,cw,243);
  }
  l.pause=ui.rect(333-dist,top,84,84);
  l.back=ui.rect(285-dist,top,176,70);
  l.own.cache=board.makeCache(g,l.own);
  l.board.cache=board.makeCache(g,l.board);
  return duel.init(g,l);
}

function footer(c,s,y,review) {
  var card=s.hand.drag || s.hand.selected;
  var text=review ? '机头  ●     机身  ▰     未中  ·     击中  ✦     击落  ×' :
    card && (s.hand.drag || !s.noticeTtl) ? card.hint :
    s.noticeTtl>0 ? s.notice : '点选敌方坐标   ·   长按看牌，拖至棋盘使用';
  label(c,text,375,y,26,s.noticeTtl || card ? '#FFDA91' : paper);
}

var cinematic=require('./card-cinematic');

function overlays(v,s,b,aim,guard) {
  var c=v.c, h=s.hand, intel=h.intel, n=b.row || b.cell;
  if (intel && !guard) {
    var origin=table.center(b,intel), x=origin.x, y=origin.y;
    fill(c,x-n/2+2,y-n/2+2,n-4,n-4,6,'#285B87');
    label(c,intel.type,x,y,Math.floor(n*.39),paper);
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
  var card=h.drag || h.selected;
  if (card) {
    var at=table.center(b,aim),cx=at.x,cy=at.y;
    var tone=guard ? '#07635C' : card.id==='scan' ? '#1B5884' : card.id==='skip' ? '#713B66' : red;
    var cross=card.id==='cross';
    var points=cross ? cards.area(target,aim) : [aim];
    var valid=cross ? points.length>0 : !used;
    for (var j=0;j<points.length;j++) {
      var point=points[j];
      if (valid) table.highlight(c,b,point,tone);
      else table.cursor(c,b,point,true,1);
    }
    if (v.input.primary.down) {
      var tx=Math.max(148,Math.min(602,cx));
      var ty=cy-n*(cross && aim.y>0 ? 1.5 : .5)-44;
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
      fill(c,ax-width/2,pos.y-112,width,52,12,ink);
      label(c,text,ax,pos.y-86,26,paper);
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
  var h=s.hand;
  fill(c,b.x-6,b.y-6,w+12,w+12,6,'#0B2125');
  edge(c,b.x-5,b.y-5,w+10,w+10,6,gold,2);
  board.paint(c,b,data,true,false,s.aiClicks);
  if (!review) board.pulse(c,b,s.lastAi);
  var a=data.shield;
  var shield=a>=0 ? '护航 '+board.coord({x:a%10,y:Math.floor(a/10)}) : '';
  if (a>=0) {
    var x=b.x+(a%10+.5)*b.cell, cy=b.y+(Math.floor(a/10)+.5)*b.cell;
    art.disk(c,x,cy,11,ink);
    stamps.emblem(c,'shield',x,cy,.27,ink);
  }
  var count=4-Object.keys(h.used).length;
  var stats='开火 '+s.clicks+' 次   ·   命中率 '+(s.clicks ? Math.round(s.hits*100/s.clicks)+'%' : '—');
  var last=s.lastPlayer;
  var reply=last && last.skipped ? '禁飞跳过' : s.phase==='ai' && !s.aiPlan.fired ? '选点中' :
    s.lastAi ? board.coord(s.lastAi)+'  '+outcome[s.lastAi.state] : '待命';
  var center=b.x+w/2, right=375+l.distance;
  ui.display(c,'我方布阵',center,l.line,36,gold);
  label(c,shield || '剩余飞机   '+(3-data.destroyed)+' / 3',center,b.y+w+54,32,paper);
  ui.display(c,'行动记录',right,l.line,36,gold);
  var lines=[last ? board.coord(last)+'  '+outcome[last.state] : '待命',reply];
  var names=['白兔','红狐'];
  for (var j=0;j<2;j++) {
    var y=841+j*93;
    fill(c,right-178,y-39,356,78,15,'rgba(3,16,22,.68)');
    label(c,names[j],right-113,y,32,j ? '#FFAE7F' : '#71E9D5');
    label(c,lines[j],right+49,y,32,paper);
  }
  label(c,stats,right,1040,27,gold);
  art.line(c,right-144,1099,right+144,1099,2,'#93744D');
  label(c,review ? '对局复盘' : '剩余道具   '+count+' / 4',right,1169,31,paper);
  if (review) ui.display(c,stats,375,1120,42,gold);
}

function render(s) {
  var v=s.view,l=s.layout,review=s.modal==='review';
  var card=s.hand.drag || s.hand.selected;
  var guard=!review && card && card.id==='shield';
  var track=review ? null : table.tracking(s);
  var aim=!s.modal && !s.hand.fx && s.phase==='player' && s.aim;
  var tip=duel.stage(v,s,l,track,aim);
  duel.header(v,s,l,review,guard,track);
  mainBoard(v,s,l,review,guard,track,aim,tip);
  fleet(v,s,l,review);
  if (!review) {
    stamps.hand(v,s);
    cinematic.render(v,s);
    if (s.hand.peek) stamps.inspect(v,s);
    if (s.hand.drag && !s.aim) {
      var pointer=v.input.primary;
      var xx=Math.min(v.bounds.x+v.bounds.w-79,Math.max(v.bounds.x+79,pointer.x));
      var yy=pointer.y-85;
      fill(v.c,xx-76,yy-52,152,104,10,paper);
      stamps.portrait(v,cards.list.indexOf(s.hand.drag),xx-72,yy-48,144,96,false);
    }
  }
}

module.exports={layout:layout,render:render};
