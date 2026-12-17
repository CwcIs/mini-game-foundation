'use strict';

/* 倾斜棋盘的中心投影。棋格、航标和输入使用相同的消失点及逆变换。 */
var art=require('./icons');
var ui=require('./ui');
var draw=require('./draw');
var board=require('./board');
var N=board.SIZE;
var FAR=.85;
var ink='#183F40', brass='#D0A260', cream='#FFF3D3', red='#CF3823';

function project(b,x,y) {
  var far=b.far || FAR;
  var scale=far/(1-(1-far)*y/N);
  return { x:b.x+b.cell*(5+(x-5)*scale), y:b.y+(b.row || b.cell)*y*scale };
}

function pick(b,x,y) {
  var far=b.far || FAR;
  var dy=(y-b.y)/(b.row || b.cell);
  var scale=far+(1-far)*dy/N;
  var row=Math.floor(dy/scale);
  var col=Math.floor(5+((x-b.x)/b.cell-5)/scale);
  if (dy<0 || dy>=N || col<0 || col>=N) return null;
  return {x:col,y:row};
}

function center(b,p) {
  return project(b,p.x+.5,p.y+.5);
}

function quad(c,b,x,y,w,h,offset,color) {
  var a=project(b,x,y), d=project(b,x,y+h);
  var r=project(b,x+w,y), q=project(b,x+w,y+h);
  c.beginPath();
  c.moveTo(a.x,a.y+offset);
  c.lineTo(r.x,r.y+offset);
  c.lineTo(q.x,q.y+offset);
  c.lineTo(d.x,d.y+offset);
  c.closePath();
  c.fillStyle=color;
  c.fill();
}

var sea=['#286269','#2A696F'];
var tile={
  m:['#D9D7C1','#B5AF95'], h:['#EB9A28','#B36412'],
  k:['#D94D35','#8A271C'], d:['#7D8881','#475453'],
  p:['#4191A3','#24596A'], n:['#155677','#113F58']
};

function face(c,b,x,y,type,fleet,nose) {
  var p=project(b,x+.5,y+.5);
  var n=b.row || b.cell, u=type==='u', blank=type==='m';
  var palette=fleet || tile[type];
  var side=u ? '#144951' : palette[1];
  var top=u ? sea[(x+y)%2] : fleet && type==='n' ? palette[1] : palette[0];
  var depth=blank ? .018 : u ? .043 : .125;
  var pad=u || blank ? .026 : .022;
  var a=x+pad, d=y+pad, w=1-pad*2;
  quad(c,b,a,d,w,w,0,side);
  quad(c,b,a,d,w,w-depth,0,top);
  if (u) {
    quad(c,b,a,d,w,.022,0,'rgba(206,255,241,.17)');
    return;
  }
  if (blank) {
    art.disk(c,p.x,p.y,n*.095,'#75847F');
    return;
  }
  quad(c,b,a+.017,d+.015,w-.034,.033,0,'rgba(255,253,213,.42)');
  var cy=p.y-n*depth*.5;
  if (type==='n' || (type==='k' && nose)) {
    art.disk(c,p.x,cy,n*.24,cream);
    art.disk(c,p.x,cy,n*.115,side);
  } else if (type==='h') {
    art.spark(c,p.x,cy,n*.31,cream,'#8D4618');
  } else if (type==='k' || type==='d') {
    var r=n*.145;
    art.line(c,p.x-r,cy-r,p.x+r,cy+r,n*.073,cream);
    art.line(c,p.x-r,cy+r,p.x+r,cy-r,n*.073,cream);
  }
}

/* 每架飞机以机头为原点，沿实际机身方向投影机翼、机舱和尾翼。
 * 只有本方或结算复盘允许绘制完整模型。 */
var wing=[-2.36,1.43,-2.36,1.02,-.27,.58,.27,.58,2.36,1.02,2.36,1.43,.24,1.21,-.24,1.21];
var tail=[-1.33,3.33,-1.33,2.96,-.15,2.64,.15,2.64,1.33,2.96,1.33,3.33,0,3.22];
var fuselage=[0,-.36,.21,-.25,.31,.2,.25,1.48,.11,3.14,0,3.4,-.11,3.14,-.25,1.48,-.31,.2,-.21,-.25];
var canopy=[0,.37,.16,.53,.15,1.09,0,1.41,-.15,1.09,-.16,.53];
var stripe=[1.38,.92,1.64,.98,1.64,1.34,1.38,1.31];
var fins=[0,1.74,.074,2.77,0,3.29,-.074,2.77];

function miniature(c,b,data,plane) {
  if (!plane.alive) return;
  var nose=plane.nose, step=plane.cells[1]-nose;
  var dx=Math.abs(step)===1 ? step : 0, dy=dx ? 0 : step/10;
  var x=nose%10+.5, y=Math.floor(nose/10)+.5;
  var paint=board.FLEET[plane.id-1], n=b.cell;
  function part(points,z,color,border,mirror) {
    c.beginPath();
    for (var i=0;i<points.length;i+=2) {
      var a=mirror ? -points[i] : points[i], d=points[i+1];
      var pt=project(b,x+dy*a+dx*d,y-dx*a+dy*d);
      if (i) c.lineTo(pt.x,pt.y-z*n);
      else c.moveTo(pt.x,pt.y-z*n);
    }
    c.closePath();
    c.fillStyle=color;
    c.fill();
    if (border) {
      c.strokeStyle=border;
      c.lineWidth=n*.033;
      c.lineJoin='round';
      c.stroke();
    }
  }
  var shade='rgba(8,25,34,.42)';
  part(wing,-.055,shade);
  part(tail,-.055,shade);
  part(fuselage,-.055,shade);
  part(wing,.065,paint[1],ink);
  part(tail,.065,paint[1],ink);
  part(wing,.115,paint[2],ink);
  part(tail,.115,paint[2],ink);
  part(stripe,.12,paint[1]);
  part(stripe,.12,paint[1],null,true);
  part(fuselage,.145,cream,ink);
  part(canopy,.18,'#245675',ink);
  part(fins,.19,paint[1]);
  var p=project(b,x,y);
  art.disk(c,p.x,p.y-n*.11,n*.26,ink);
  art.disk(c,p.x,p.y-n*.14,n*.228,cream);
  art.disk(c,p.x,p.y-n*.14,n*.125,paint[1]);
  for (var k=0;k<plane.cells.length;k++) {
    var id=plane.cells[k];
    if (data.shots[id]!==2) continue;
    var hit=center(b,fromIndex(id));
    art.disk(c,hit.x,hit.y-n*.09,n*.27,'#AC421A');
    art.spark(c,hit.x,hit.y-n*.09,n*.24,'#FFDF64');
  }
}

function deck(c,b,data,own,reveal,revision) {
  var cache=b.cache;
  if (cache) {
    var size=b.cell*10+60;
    var key=revision+':'+own+':'+reveal;
    if (cache.revision!==key) {
      var k=cache.canvas.width/size;
      cache.ctx.setTransform(k,0,0,k,0,0);
      cache.ctx.clearRect(0,0,size,size);
      surface(cache.ctx,{x:30,y:30,cell:b.cell,row:b.row},data,own,reveal);
      cache.revision=key;
    }
    c.drawImage(cache.canvas,b.x-30,b.y-30,size,size);
  } else surface(c,b,data,own,reveal);
}

function surface(c,b,data,own,reveal) {
  // 三层木质底座、黄铜包边和内嵌槽。
  quad(c,b,-.24,-.24,10.48,10.48,17,'rgba(3,9,17,.57)');
  quad(c,b,-.2,-.2,10.4,10.4,13,'#391F1C');
  quad(c,b,-.2,-.2,10.4,10.4,8,'#885032');
  quad(c,b,-.2,-.2,10.4,10.4,3,'#391F1C');
  quad(c,b,-.2,-.2,10.4,10.4,0,'#C98442');
  quad(c,b,-.18,-.18,10.36,10.36,0,'#512D21');
  quad(c,b,-.12,-.12,10.24,10.24,0,'#734925');
  quad(c,b,-.09,-.09,10.18,10.18,0,'#EECC89');
  quad(c,b,-.04,-.04,10.08,10.08,0,ink);
  for (var i=0;i<100;i++) {
    var type=board.stateOf(data,i,own,reveal);
    var fleet=own && (type==='p' || type==='n') ? board.FLEET[data.grid[i]-1] : null;
    face(c,b,i%10,Math.floor(i/10),type,fleet,type==='k' && data.nose[i]);
  }
  // 整块棋盘共享一道柔光，避免每格重复高光。
  if (c.createLinearGradient) {
    var light=c.createLinearGradient(b.x,b.y,b.x+b.cell*3,b.y+(b.row || b.cell)*10);
    light.addColorStop(0,'rgba(154,231,214,.18)');
    light.addColorStop(.48,'rgba(88,161,159,.04)');
    light.addColorStop(1,'rgba(0,21,28,.17)');
    quad(c,b,0,0,10,10,0,light);
  }
  for (var r=0;r<4;r++) {
    var corner=project(b,r%2 ? 10.13 : -.13,r<2 ? -.13 : 10.13);
    art.disk(c,corner.x,corner.y,b.cell*.064,brass);
    art.disk(c,corner.x,corner.y,b.cell*.029,ink);
  }
  if (own || reveal) {
    for (var k=0;k<data.planes.length;k++) miniature(c,b,data,data.planes[k]);
  }
}

function axes(c,b,aim) {
  for (var i=0;i<N;i++) {
    var x=project(b,i+.5,0),y=project(b,0,i+.5);
    ui.label(c,String.fromCharCode(65+i),x.x,x.y-24,24,aim && aim.x===i ? '#FF7953' : cream,'bold','center','#2F211C',5);
    ui.label(c,i+1,y.x-30,y.y,23,aim && aim.y===i ? '#FF7953' : cream,'bold','center','#2F211C',5);
  }
}

function highlight(c,b,p,tone) {
  quad(c,b,p.x+.01,p.y+.01,.98,.98,0,tone);
  quad(c,b,p.x+.075,p.y+.075,.85,.85,-2,'#FFE1A1');
  var pt=center(b,p);
  art.spark(c,pt.x,pt.y-2,b.cell*.18,tone);
}

function ring(c,x,y,r,col) {
  c.beginPath();
  c.arc(x,y,r,0,Math.PI*2);
  c.strokeStyle=col;
  c.lineWidth=3;
  c.stroke();
}

function cursor(c,b,p,enemy,lock) {
  var m=center(b,p), n=b.row || b.cell;
  var tone=enemy ? red : '#075E6B';
  var tint=enemy ? 'rgba(233,76,33,.27)' : 'rgba(255,229,139,.38)';
  quad(c,b,p.x,0,1,N,0,tint);
  quad(c,b,0,p.y,N,1,0,tint);
  var r=n*(.45-lock*.14);
  c.save();
  c.translate(m.x,m.y-3);
  c.scale(1,.84);
  ring(c,0,0,r+2,cream);
  ring(c,0,0,r,tone);
  for (var i=0;i<4;i++) {
    c.rotate(Math.PI/2);
    art.line(c,0,r*.66,0,r*1.48,7,cream);
    art.line(c,0,r*.66,0,r*1.48,4,tone);
  }
  art.disk(c,0,0,5,tone);
  c.restore();
  if (enemy) {
    var h=n*(1.16-.5*lock);
    art.polygon(c,m.x,m.y-h,1,[-14,-23,14,-23,0,0],red,cream,2);
  }
}

function fromIndex(i) {
  return {x:i%N,y:Math.floor(i/N)};
}

function ease(t) {
  t=Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
}

// 轨迹只在本次实际候选之间移动，落点仅在锁定后显示。
function tracking(s) {
  if (!s.aiPlan || (s.phase!=='ai' && !s.over) || s.aiTimer>1420) return null;
  var path=s.aiPlan.path, left=s.aiTimer;
  var f=Math.min(1,(1420-left)/580)*(path.length-1);
  var j=Math.floor(f), a=fromIndex(path[j]), z=fromIndex(path[Math.min(path.length-1,j+1)]);
  var t=ease(f-j);
  var p={x:a.x+(z.x-a.x)*t,y:a.y+(z.y-a.y)*t};
  return {p:p,lock:ease((840-left)/225),fired:s.aiPlan.fired,
    point:fromIndex(s.aiPlan.index), far:.74+(FAR-.74)*(1-ease((1420-left)/185)+ease((155-left)/155))};
}

function defense(c,b,s,track) {
  var p=track.point, m=center(b,p), n=b.row || b.cell;
  var shields=s.match.player.shields;
  for (var i=0;i<shields.length;i++) {
    var a=center(b,fromIndex(shields[i]));
    ring(c,a.x,a.y,n*.4,'#FFD26D');
    art.spark(c,a.x+n*.28,a.y-n*.28,8,'#FFD26D',ink);
  }
  if (!track.fired) cursor(c,b,track.p,true,track.lock);
  else {
    var t=ease((440-s.aiTimer)/440);
    c.save();
    c.globalAlpha=1-t*.85;
    ring(c,m.x,m.y,n*(.22+.67*t),s.lastAi.state==='miss' ? '#FFFFFF' : red);
    c.restore();
  }
  var result=track.fired ? (s.lastAi.state==='miss' ? '未中' : s.lastAi.state==='hit' ? '击中' : '击落') : '锁定';
  var text=track.lock>0 ? '对手'+result+'  '+board.coord(p) : '对手正在选点…';
  if (track.fired && s.match.player.retries.indexOf(s.aiPlan.index)>=0) text='护航生效 · 仅击中  '+board.coord(p);
  return text;
}

module.exports={project:project,center:center,pick:pick,deck:deck,axes:axes,cursor:cursor,highlight:highlight,
  tracking:tracking,defense:defense};
