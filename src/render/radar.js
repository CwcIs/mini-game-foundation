'use strict';

/* 只接收玩家所选的矩形和有无敌机的结果。描边和扫线按棋盘透视投影。 */
var draw=require('./draw');
var table=require('./table');
var art=require('./icons');
var ui=require('./ui');
var stamps=require('./card-view');
var cards=require('../scenes/cards');
var gold='#FFD686', paper='#FFF3D9', mint='#ACFFBF', ink='#103434';

function layout(l) {
  var x=375+l.distance;
  l.radarSteps=[];
  for (var i=0;i<4;i++) {
    l.radarSteps.push({
      axis:i<2 ? 'w' : 'h', delta:i%2 ? 1 : -1,
      box:ui.rect(x+(i%2 ? 62 : -150),810+Math.floor(i/2)*100,88,88)
    });
  }
  l.radarConfirm=ui.rect(x-150,1020,300,100);
  l.radarCancel=ui.rect(x-150,1144,300,88);
}

function outline(c,b,r,report,fx) {
  var left=r.x, right=r.x+r.w, top=r.y, bottom=r.y+r.h;
  var a=table.project(b,left,top), d=table.project(b,left,bottom);
  var e=table.project(b,right,top), f=table.project(b,right,bottom);
  var points=[a.x,a.y,e.x,e.y,f.x,f.y,d.x,d.y];
  var color=report ? (report.found ? '#FFAF61' : mint) : gold;
  var shade=report && !report.found ? 'rgba(109,255,185,.15)' : 'rgba(255,193,66,.2)';
  art.polygon(c,0,0,1,points,shade,'#143031',8);
  art.polygon(c,0,0,1,points,null,color,4);
  if (fx && fx.id==='radar') {
    var y=top+r.h*Math.min(1,fx.age/cards.duration);
    var start=table.project(b,left,y), end=table.project(b,right,y);
    art.line(c,start.x,start.y,end.x,end.y,14,'rgba(123,255,162,.45)');
    art.line(c,start.x,start.y,end.x,end.y,5,'#EAFFCF');
  }
  for (var i=0;i<points.length;i+=2) {
    art.disk(c,points[i],points[i+1],8,ink);
    art.disk(c,points[i],points[i+1],5,paper);
  }
}

function panel(v,l,r,report) {
  var c=v.c, x=375+l.distance;
  var h=report ? 270 : 560;
  draw.fillRoundRect(c,x-172,701,344,h,23,'rgba(7,30,31,.91)');
  draw.strokeRoundRect(c,x-172,701,344,h,23,'#B78C53',3);
  stamps.emblem(c,'radar',x-99,757,.85,ink);
  ui.display(c,report ? '雷达报告' : '雷达选区',x+30,757,38,gold);
  if (report) {
    ui.label(c,report.found ? '发现敌机' : '未发现敌机',x,845,44,report.found ? '#FFB273' : mint);
    ui.label(c,r.w+' × '+r.h+' 格   ·   可继续开火',x,918,26,paper);
    return;
  }
  if (r) {
    for (var i=0;i<l.radarSteps.length;i++) {
      var step=l.radarSteps[i], size=r[step.axis];
      var off=size+step.delta<1 || size+step.delta>cards.radarLimit;
      ui.button(v,step.box,step.delta>0 ? '＋' : '－',off ? 'off' : 'blue',null,off);
    }
    ui.label(c,'宽 '+r.w+' 格',x,855,32,paper);
    ui.label(c,'高 '+r.h+' 格',x,955,32,paper);
    ui.button(v,l.radarConfirm,'确认扫描','main');
  } else {
    ui.label(c,'在棋盘上拖动框选',x,869,33,paper);
    ui.label(c,'也可点一格再调宽高',x,936,27,'#C1D8CE');
    ui.button(v,l.radarConfirm,'确认扫描','off',null,true);
  }
  ui.button(v,l.radarCancel,'取消','light');
}

module.exports={layout:layout,outline:outline,panel:panel};
