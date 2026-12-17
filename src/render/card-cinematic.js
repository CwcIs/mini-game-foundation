'use strict';

var art=require('./icons');
var ui=require('./ui');
var board=require('./board');
var table=require('./table');
var stamps=require('./card-view');
var cards=require('../scenes/cards');
var gold='#FFD27B', white='#FFF7DB', ink='#101E29';
var styles={
  shield:['护航就位','#086E68','#6AFFDF'],
  scan:['侦察报告','#184981','#74DEFF'],
  radar:['雷达扫描','#1E5B42','#B5FFBE'],
  cross:['十字扩散','#A63414','#FFAC40'],
  skip:['禁飞令','#602459','#FF97DC']
};
var tau=Math.PI*2;

function clamp(x) { return Math.max(0,Math.min(1,x)); }
function out(x) { return 1-Math.pow(1-clamp(x),3); }
function ring(c,x,y,r,width,color) {
  c.beginPath();
  c.arc(x,y,r,0,tau);
  c.strokeStyle=color;
  c.lineWidth=width;
  c.stroke();
}

// 让出目标所在半区。横幅、飞行徽章与落点共享一条时间线。
function ribbon(v,s,fx,t,style,below) {
  var c=v.c,b=s.layout.board, n=b.row || b.cell;
  var k=Math.min(b.cell/63,n/48);
  var y=b.y+n*(below ? 7.65 : 2.35);
  var entry=out(t/.19), exit=Math.pow(clamp((t-.73)/.27),2);
  var id=fx.id, detail=id==='shield' ? '我方保护' : id==='scan' ? s.hand.intel[s.hand.intel.length-1].type :
    id==='cross' ? '波及 '+fx.area.length+' 格' : '对手休战一轮';
  var index=cards.list.findIndex(function (card) { return card.id===id; });
  c.save();
  c.globalAlpha=clamp(t*10)*(1-exit);
  c.translate(375+(entry-1+exit)*540*k,y);
  c.scale(k,k);
  c.rotate(-.064);
  for (var i=0;i<9;i++) {
    var offset=((t*670+i*173)%560)-300;
    var h=(i%2 ? 1 : -1)*(68+i*3);
    art.line(c,offset-72,h,offset+33,h,2+i%3,i%2 ? style[2] : gold);
  }
  art.polygon(c,0,6,1,[-265,-66,278,-66,243,66,-295,66],'#1F1013');
  art.polygon(c,0,0,1,[-265,-66,278,-66,243,66,-295,66],ink,gold,4);
  art.polygon(c,0,0,1,[-255,-58,266,-58,235,58,-285,58],style[1]);
  art.polygon(c,0,0,1,[-60,-58,244,-58,210,58,-94,58],'rgba(0,0,0,.23)');
  c.save();
  c.translate(-174,0);
  c.rotate(-.08+.14*t);
  stamps.portrait(v,index,-111,-77,222,154,false);
  c.restore();
  ui.display(c,style[0],65,-19,48,white);
  var caption=id==='radar' ? fx.area.w+' × '+fx.area.h+' 格  ·  扫描完成' :
    board.coord(fx.cell)+'  ·  '+detail;
  ui.label(c,caption,65,30,25,style[2]);
  art.spark(c,212,-24,10+6*Math.sin(t*tau),gold);
  c.restore();
}

function seal(c,id,x,y,size,style) {
  art.disk(c,x,y,size+4,gold);
  art.disk(c,x,y,size,ink);
  art.disk(c,x,y,size-4,style[1]);
  stamps.emblem(c,id,x,y,size/46,style[1]);
}

function fly(c,from,to,t,id,style,size) {
  var u=1-Math.pow(1-t,2), x,y;
  for (var j=9;j>=0;j--) {
    var f=Math.max(0,u-j*.021);
    x=from.x+(to.x-from.x)*f;
    y=from.y+(to.y-from.y)*f-Math.sin(f*Math.PI)*96;
    if (j) art.disk(c,x,y,(10-j)*1.6,j%2 ? style[2] : gold);
  }
  seal(c,id,x,y,size*(.55+.55*Math.sin(t*Math.PI)),style);
}

function radar(c,p,n,t,tone) {
  c.save();
  c.translate(p.x,p.y);
  var r=n*(1.1-.65*out(t));
  ring(c,0,0,r,3,tone);
  ring(c,0,0,r*1.32,1.5,white);
  c.rotate(t*tau*1.6);
  for (var j=0;j<12;j++) {
    c.rotate(.09);
    art.line(c,0,0,r,0,3,j===11 ? white : 'rgba(100,231,255,.32)');
  }
  c.restore();
}

function burst(c,fx,b,p,n,t) {
  var f=out(t*1.7);
  for (var j=0;j<fx.area.length;j++) {
    var q=table.center(b,fx.area[j]);
    var x=p.x+(q.x-p.x)*f, y=p.y+(q.y-p.y)*f;
    art.line(c,p.x,p.y,x,y,n*.24,'rgba(255,93,9,.72)');
    art.line(c,p.x,p.y,x,y,n*.073,white);
    art.spark(c,x,y,n*(.12+.39*Math.sin(Math.PI*t)),white,'#FF7E1C');
    if (t>.28) ring(c,x,y,n*.58*out((t-.28)*2),3,gold);
  }
}

function render(v,s) {
  var fx=s.hand.fx;
  if (!fx || s.modal) return;
  var c=v.c,l=s.layout,b=l.board, id=fx.id, style=styles[id];
  var t=clamp(fx.age/cards.duration), n=b.row || b.cell;
  // 雷达只在整片选区上扫过，不能让飞行徽章落在某个棋格。
  if (id==='radar') {
    ribbon(v,s,fx,t,style,fx.area.y+fx.area.h/2<5);
    return;
  }
  var p=table.center(b,fx.cell), r=l[id], from={x:r.x+r.w/2,y:r.y+r.h/2};
  if (id==='shield') {
    p={x:l.own.x+l.own.cell*(fx.cell.x+.5),y:l.own.y+l.own.cell*(fx.cell.y+.5)};
  }
  var below=id==='skip' || (id!=='shield' && fx.cell.y<5);
  c.save();
  c.globalAlpha=.28*clamp(t*6)*clamp((1-t)*4);
  c.fillStyle=ink;
  c.fillRect(b.x,b.y,b.cell*10,n*10);
  c.restore();
  ribbon(v,s,fx,t,style,below);
  c.save();
  c.globalAlpha=clamp((1-t)*5);
  if (t<.32) {
    fly(c,from,p,t/.32,id,style,n*.78);
  } else {
    var u=(t-.32)/.68;
    ring(c,p.x,p.y,n*(.22+out(u)*1.28),1+5*(1-u),style[2]);
    for (var i=0;i<12;i++) {
      var angle=i*tau/12+u*.25;
      var radius=n*(.22+out(u)*(1.22+i%3*.27));
      art.spark(c,p.x+Math.cos(angle)*radius,p.y+Math.sin(angle)*radius,n*.15*(1-u),i%2 ? style[2] : gold);
    }
    if (id==='cross') burst(c,fx,b,p,n,u);
    if (id==='scan') radar(c,p,n,u,style[2]);
    if (id==='shield') {
      seal(c,id,p.x,p.y,n*(.72-.34*u),style);
      ring(c,p.x,p.y,n*(1.33-.72*out(u)),4,white);
    }
    if (id==='skip') {
      var fox={x:375+l.distance,y:l.seat-l.actorWidth*.16};
      if (u<.42) fly(c,p,fox,u/.42,id,style,n*.73);
      else {
        var lock=out((u-.42)*6);
        for (var j=-5;j<=5;j++) {
          ring(c,fox.x+j*n*.32*lock,fox.y-Math.abs(j)*4,n*.19,5,gold);
        }
        seal(c,id,fox.x,fox.y,n*(1.1-.39*lock),style);
      }
    }
  }
  c.restore();
}

module.exports={render:render};
