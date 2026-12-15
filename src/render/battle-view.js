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
  var vp=g.viewport, bounds=vp.bounds;
  var menu=vp.screen && vp.screen.menu;
  var safe=Math.max(vp.insets.top,menu ? (menu.bottom || menu.top+menu.height)/vp.scale : 0);
  var top=vp.safeTop-Math.min(128,Math.max(0,-bounds.y-safe));
  var bottom=1334-vp.safeBottom+Math.min(135,Math.max(0,-bounds.y-vp.insets.bottom));
  var room=bottom-top;
  var wide=bounds.w>=1700 && room>1040;
  var l={wide:wide,top:top};
  var i, cell;
  if (wide) {
    var span=Math.min(2420,bounds.w);
    var size=Math.floor(Math.min(room-354,span*.391)/10)*10;
    var side=(span-size-194)/2;
    l.distance=(span-side-34)/2;
    l.plate=Math.min(395,side*.92);
    l.actorWidth=Math.min(side,room*.385);
    l.seat=top+room*.452;
    cell=size/10;
    l.board={x:375-size/2,y:top+room*.55-size/2,cell:cell};
    var cardWidth=Math.min((side-46)/2,room*.162);
    var cw=cardWidth+24, ch=cardWidth*1.19;
    var start=bottom-2*ch-39;
    for (i=0;i<4;i++) {
      l[cards.list[i].id]=ui.rect(375+l.distance-cw+12+i%2*cw,start+Math.floor(i/2)*(ch+19),cardWidth,ch);
    }
    var width=Math.min(side-58,room*.285);
    l.own={x:375-l.distance-width/2,y:start,cell:width/10,paper:true};
    l.line=start-44;
    l.foot=l.board.y+size+76;
  } else {
    var f=Math.min(1,Math.max(0,(room-1090)/400));
    var stage=235+f*105;
    var hand=181+f*42;
    var mini=94+f*36;
    cell=Math.min(64,Math.floor((room-stage-hand-mini-215)/10));
    l.seat=top+stage+(room-stage-hand-mini-215-10*cell)*.44;
    l.distance=203;
    l.plate=288;
    l.actorWidth=stage*.91;
    var width=Math.min(65,Math.round(cell*1.52));
    l.board={x:388-width*5,y:l.seat+96,cell:width,row:cell,h:10*cell};
    l.foot=l.board.y+10*cell+49;
    l.own={x:43,y:l.foot+36,cell:mini/10,paper:true};
    l.line=l.own.y+mini/2;
    for (i=0;i<4;i++) {
      l[cards.list[i].id]=ui.rect(26+i*178,bottom-hand-(i===0 || i===3 ? 10 : 18),164,hand);
    }
  }
  l.pause=ui.rect(wide ? 333-l.distance : 10,top,84,84);
  l.back=ui.rect(wide ? 285-l.distance : 4,top,176,70);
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

// 出牌效果锚定在棋格，不用整屏遮罩打断下一次操作。
function flare(c,s,b,own) {
  var fx=s.hand.fx;
  if (!fx || own!==(fx.id==='shield')) return;
  var t=(s.elapsed-fx.at)/560;
  if (t>=1) return;
  var n=b.cell, px=b.x+(fx.cell.x+.5)*n, py=b.y+(fx.cell.y+.5)*n;
  if (!own) {
    var origin=table.center(b,fx.cell);
    px=origin.x;
    py=origin.y;
  }
  var tone=fx.id==='cross' ? '#DB492C' : fx.id==='skip' ? '#913D71' : '#13827F';
  c.save();
  c.globalAlpha=1-t*t;
  c.beginPath();
  c.arc(px,py,n*(.16+.77*t),0,Math.PI*2);
  c.strokeStyle=own ? gold : tone;
  c.lineWidth=5*(1-t)+1;
  c.stroke();
  if (fx.area) {
    for (var k=0;k<fx.area.length;k++) {
      var p=fx.area[k];
      art.spark(c,px+(p.x-fx.cell.x)*n*t,py+(p.y-fx.cell.y)*n*t,15*(1-t)+3,'#FFF8BE',tone);
    }
  } else if (own || fx.id==='skip') {
    art.disk(c,px,py-18*t,17,tone);
    stamps.emblem(c,fx.id,px,py-18*t,.4,tone);
  }
  c.restore();
}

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
    if (!guard) flare(c,s,b,false);
  }
  footer(c,s,l.foot,review);
}

function fleet(v,s,l,review) {
  var c=v.c,b=l.own,data=s.match.player,w=b.cell*10;
  var h=s.hand, left=b.x+w+30;
  fill(c,b.x-6,b.y-6,w+12,w+12,6,'#0B2125');
  edge(c,b.x-5,b.y-5,w+10,w+10,6,gold,2);
  board.paint(c,b,data,true,false,s.aiClicks);
  if (!review) { board.pulse(c,b,s.lastAi); flare(c,s,b,true); }
  var a=data.shield;
  var shield=a>=0 ? '护航 '+board.coord({x:a%10,y:Math.floor(a/10)}) : '';
  if (a>=0) {
    var x=b.x+(a%10+.5)*b.cell, cy=b.y+(Math.floor(a/10)+.5)*b.cell;
    art.disk(c,x,cy,11,ink);
    stamps.emblem(c,'shield',x,cy,.27,ink);
  }
  var count=4-Object.keys(h.used).length;
  var stats='开火 '+s.clicks+' 次   ·   命中率 '+(s.clicks ? Math.round(s.hits*100/s.clicks)+'%' : '—');
  var hand=review ? '对局记录' : '道具卡   '+count+' / 4';
  var last=s.lastPlayer;
  var reply=last && last.skipped ? '禁飞跳过' : s.phase==='ai' && !s.aiPlan.fired ? '选点中' : s.lastAi ? board.coord(s.lastAi)+' '+outcome[s.lastAi.state] : '待命';
  var text=last ? '我方 '+board.coord(last)+' '+outcome[last.state]+'   ·   红狐 '+reply : '我方机群   '+(3-data.destroyed)+' / 3';
  if (l.wide) {
    var center=b.x+w/2;
    ui.display(c,'我方布阵',center,l.line,33,gold);
    ui.display(c,hand,375+l.distance,l.line,33,gold);
    label(c,shield || text,center,b.y+w+47,26,paper);
    label(c,stats,center,b.y+w+95,26,gold);
    if (review) label(c,text,375+l.distance,l.line+108,26,paper);
  } else {
    label(c,shield || text,left,l.line-21,24,paper,'bold','left');
    art.line(c,left,l.line,708,l.line,1,'#A88459');
    label(c,hand,left,l.line+25,24,gold,'bold','left');
    label(c,stats,708,l.line+25,22,paper,'bold','right');
  }
}

function render(s) {
  var v=s.view,l=s.layout,review=s.modal==='review';
  var card=s.hand.drag || s.hand.selected;
  var guard=!review && card && card.id==='shield';
  var track=review ? null : table.tracking(s);
  var aim=!s.modal && s.phase==='player' && s.aim;
  var tip=duel.stage(v,s,l,track,aim);
  duel.header(v,s,l,review,guard,track);
  mainBoard(v,s,l,review,guard,track,aim,tip);
  fleet(v,s,l,review);
  if (!review) {
    stamps.hand(v,s);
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
