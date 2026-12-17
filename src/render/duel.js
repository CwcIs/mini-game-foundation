'use strict';

var actors=require('./aviators');
var ui=require('./ui');
var draw=require('./draw');
var art=require('./icons');
var table=require('./table');
var fill=draw.fillRoundRect, edge=draw.strokeRoundRect;
var cream='#FFEDC8', brass='#E3AE60', dark='#161820';

function init(g,l) {
  if (!g.aviators) g.aviators=[actors.create(g),actors.create(g)];
  l.actors=g.aviators;
  return l;
}

function room(v,l,s) {
  var c=v.c, b=v.bounds, img=v.illustrations && v.illustrations.cabin;
  var y=l.seat;
  c.fillStyle='#062727';
  c.fillRect(b.x,b.y,b.w,b.h);
  if (img && c.drawImage) {
    var h=img.height*.625;
    var top=Math.min(b.y,y-b.w*.31);
    c.drawImage(img,0,0,img.width,h,b.x,top,b.w,y-top+1);
    c.drawImage(img,0,h,img.width,img.height-h,b.x,y,b.w,b.y+b.h-y);
  }
  c.fillStyle=ui.gradient(v,'shade',b.y,y-b.y,['rgba(8,5,12,.42)','rgba(15,6,8,.04)','rgba(3,23,23,.21)']);
  c.fillRect(b.x,b.y,b.w,y-b.y);
  if (s.match) {
    c.fillStyle='rgba(4,16,23,.39)';
    c.fillRect(b.x,b.y,b.w,y-b.y);
    c.fillStyle=ui.gradient(v,'felt',y,710,['rgba(0,10,13,.65)','rgba(7,56,53,.06)','rgba(0,10,17,.52)']);
    c.fillRect(b.x,y,b.w,b.y+b.h-y);
  }
  for (var i=0;i<22;i++) {
    var t=(i*.283+s.elapsed/6400)%1;
    var x=b.x+((i*.618)%1)*b.w+12*Math.sin(t*6);
    var a=y-(y-b.y)*t;
    c.save();
    c.globalAlpha=.66*Math.sin(t*Math.PI);
    art.disk(c,x,a,1+i%3,'#FFEAA8');
    c.restore();
  }
}

function plate(c,x,y,w,fox,active,loss) {
  var bright=fox ? '#FF9862' : '#6FF9E7';
  c.save();
  c.translate(x,y+23);
  c.scale(w/330,w/330);
  fill(c,-167,-30,334,67,31,'#0A1519');
  fill(c,-165,-33,330,60,30,active ? '#153B3D' : '#171F26');
  edge(c,-165,-33,330,60,30,active ? brass : '#735136',3);
  art.line(c,-34,-19,-34,13,2,'#956C42');
  ui.display(c,fox ? '红狐' : '白兔',-91,0,30,active ? cream : '#C1CCBF');
  for (var j=0;j<3;j++) art.icon(c,'plane',1+51*j,0,32,j<3-loss ? bright : '#4D5955');
  c.restore();
}

function pilot(v,s,l,fox,aim,active) {
  var c=v.c, idx=fox ? 1 : 0, tgt=l.actors[idx], ms=s.elapsed;
  var x=375+(fox ? 1 : -1)*l.distance;
  var width=l.actorWidth, height=width*368/336;
  var shot=fox ? s.lastPlayer : s.lastAi;
  var shock=shot && shot.state!=='miss' ? Math.max(0,1-(1600-shot.ttl)/420) : 0;
  var tick=Math.floor((ms+idx*53)/(aim || shock ? 50 : 106));
  var key=(aim ? Math.round(aim.x*3)+','+Math.round(aim.y*3) : '-')+':'+tick;
  var fallback=v.illustrations && v.illustrations.duel;
  var seat=l.seat;
  var left=x-width/2, top=seat-height;
  if (tgt && tgt.key!==key) {
    actors.pose(tgt,fox,ms,aim,shock);
    tgt.key=key;
  }
  c.save();
  c.translate(x,seat);
  c.scale(1,.14);
  art.disk(c,0,0,width*.52,'rgba(15,6,12,.46)');
  c.restore();
  if (tgt) c.drawImage(tgt.canvas,left,top,width,height);
  else if (fallback && c.drawImage) {
    var sw=fallback.width/2;
    c.drawImage(fallback,idx*sw,0,sw,fallback.height,left,top,width,height);
  }
  if (s.match) {
    var data=fox ? s.match.enemy : s.match.player;
    plate(c,x,seat+14,l.plate,fox,active,data.destroyed);
  }
  var tip=tgt ? tgt.tip : [fox ? 38 : 298,275];
  return {x:left+tip[0]*width/336,y:top+tip[1]*height/368};
}

function stage(v,s,l,track,aim) {
  room(v,l,s);
  var a=pilot(v,s,l,false,aim,s.phase==='player');
  var b=pilot(v,s,l,true,track && !track.fired && track.p,s.phase==='ai');
  return track ? b : a;
}

// 指示笔光点只跟随已展示的候选位置，不提前显示最终选择。
function pointer(c,b,tip,p,enemy,time) {
  var end=table.center(b,p), dx=end.x-tip.x, dy=end.y-tip.y;
  var tone=enemy ? '#FF5031' : '#64FEEB';
  c.save();
  c.globalAlpha=.2;
  art.line(c,tip.x,tip.y,end.x,end.y,9,tone);
  c.globalAlpha=.83;
  art.line(c,tip.x,tip.y,end.x,end.y,2.6,tone);
  for (var i=0;i<3;i++) {
    var f=(i/3+time/860)%1;
    art.disk(c,tip.x+dx*f,tip.y+dy*f,3,cream);
  }
  c.globalAlpha=.24;
  art.disk(c,tip.x,tip.y,19,tone);
  c.globalAlpha=1;
  art.spark(c,tip.x,tip.y,12,cream);
  c.restore();
}

function header(v,s,l,review,guard,track) {
  var c=v.c, y=l.top+43, ai=s.phase==='ai';
  var text=s.chest ? (s.chest.shared ? (s.drop.tier===1 ? '双战术牌' : s.drop.tier===-1 ? '双情报牌' : '公共补给') : '战损补给') : review ? '对局复盘' : s.over ? '对局结束' : track ? track.fired ? '红狐落子' : '红狐选点' :
    ai ? '行动结算' : guard ? '部署护航' : '你的回合';
  var r=review ? l.back : l.pause;
  if (review) {
    fill(c,r.x,r.y,r.w,r.h,16,dark);
    ui.label(c,'返回结算',r.x+r.w/2,r.y+r.h/2,28,cream);
  } else {
    var px=r.x+r.w/2, py=r.y+r.h/2;
    art.disk(c,px,py+3,34,'#28171A');
    art.disk(c,px,py,34,brass);
    art.disk(c,px,py,30,ui.interaction(v.input,r) ? '#30605D' : dark);
    art.icon(c,'pause',px,py,32,cream);
  }
  c.save();
  c.translate(375,y);
  fill(c,-206,-46,412,92,46,'rgba(7,21,26,.88)');
  var msg=s.chest ? '双方可见' : review ? '战局回顾' : guard || track ? '我方空域' : '敌方空域';
  ui.display(c,text,-89,1,39,cream);
  art.line(c,11,-19,11,19,2,'#957C56');
  ui.label(c,msg,96,1,31,guard || track ? '#98EDDE' : '#FFB278');
  c.restore();
}

function lobby(v,l,time,boost,fox) {
  var s={elapsed:time};
  var aim=boost ? {x:fox ? 1 : 8,y:4} : null;
  room(v,l,s);
  pilot(v,s,l,false,!fox && aim,true);
  pilot(v,s,l,true,fox && aim,true);
  var c=v.c, r=v.bounds;
  c.fillStyle='#6B361C';
  c.fillRect(r.x,l.seat-3,r.w,12);
  c.fillStyle='#E8A054';
  c.fillRect(r.x,l.seat-3,r.w,2);
  c.fillStyle='#2B1718';
  c.fillRect(r.x,l.seat+6,r.w,7);
}

module.exports={lobby:lobby,init:init,stage:stage,header:header,pointer:pointer};
