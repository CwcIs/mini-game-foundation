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

var sea=['#15505A','#185964'];
var tile={
  m:['#D9D7C1','#B5AF95'], h:['#EB9A28','#B36412'],
  k:['#D94D35','#8A271C'], d:['#7D8881','#475453'],
  p:['#4191A3','#24596A'], n:['#155677','#113F58']
};

function face(c,b,x,y,type,fleet,nose) {
  var p=project(b,x+.5,y+.5);
  var n=b.row || b.cell, u=type==='u', blank=type==='m';
  var palette=fleet || tile[type];
  var side=u ? '#082B36' : palette[1];
  var top=u ? sea[(x+y)%2] : fleet && type==='n' ? palette[1] : palette[0];
  var depth=blank ? .018 : u ? .098 : .125;
  var pad=u || blank ? .026 : .022;
  var a=x+pad, d=y+pad, w=1-pad*2;
  quad(c,b,a,d,w,w,0,side);
  quad(c,b,a,d,w,w-depth,0,top);
  if (u) {
    quad(c,b,a,d,w,.038,0,'rgba(155,247,233,.33)');
    quad(c,b,a,d,.024,w-depth,0,'rgba(147,227,224,.19)');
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
    var size=Math.max(b.cell,b.row || 0)*10+112;
    var key=revision+':'+own+':'+reveal;
    if (cache.revision!==key) {
      var k=cache.canvas.width/size;
      cache.ctx.setTransform(k,0,0,k,0,0);
      cache.ctx.clearRect(0,0,size,size);
      surface(cache.ctx,{x:56,y:56,cell:b.cell,row:b.row},data,own,reveal);
      cache.revision=key;
    }
    c.drawImage(cache.canvas,b.x-56,b.y-56,size,size);
  } else surface(c,b,data,own,reveal);
}

// 黄铜轨道的反光在同一个平面上连续，暗部留给棋格接缝。
function frame(c,b) {
  var metal=brass;
  if (c.createLinearGradient) {
    metal=c.createLinearGradient(b.x,b.y,b.x+10*b.cell,b.y+220);
    var stops=['#804221','#F6BD63','#FFF1AF','#A75C28','#E29339','#FFE39B','#975326','#F7BA5A'];
    for (var j=0;j<stops.length;j++) metal.addColorStop(j/(stops.length-1),stops[j]);
  }
  function rim(w,z,color) { quad(c,b,-w,-w,10+2*w,10+2*w,z,color); }
  rim(.32,21,'rgba(0,7,13,.62)');
  rim(.3,14,'#251317');
  rim(.29,9,'#804521');
  rim(.28,4,'#451F15');
  rim(.28,0,metal);
  rim(.23,0,'#552C1B');
  rim(.20,0,'#13232B');
  rim(.095,0,metal);
  rim(.061,0,'#061D28');
  for (var i=0;i<10;i++) {
    for (var side=0;side<2;side++) {
      var x=side ? 10.115 : -.184;
      quad(c,b,x,i+.19,.069,.62,0,i===4 || i===5 ? '#FFCF69' : '#54918F');
    }
    quad(c,b,i+.18,10.12,.64,.065,0,'#A77440');
  }
}

// 航图丝印沿用棋格投影，中心和四个方向的刻度落在格线之间。
function chart(c,b) {
  c.save();
  c.strokeStyle='rgba(161,245,224,.23)';
  c.lineWidth=2;
  for (var r=1;r<=2;r++) {
    c.beginPath();
    for(var i=0;i<=64;i++) {
      var a=i*Math.PI/32;
      var p=project(b,5+2*r*Math.cos(a),5+2*r*Math.sin(a));
      if(i) c.lineTo(p.x,p.y); else c.moveTo(p.x,p.y);
    }
    c.stroke();
  }
  var tone='rgba(178,250,224,.43)';
  quad(c,b,4.987,0,.026,10,0,tone);
  quad(c,b,0,4.982,10,.036,0,tone);
  for (var k=1;k<10;k++) {
    quad(c,b,k-.016,4.9,.032,.2,0,cream);
    quad(c,b,4.92,k-.02,.16,.04,0,cream);
  }
  c.restore();
}

function surface(c,b,data,own,reveal) {
  frame(c,b);
  for (var i=0;i<100;i++) {
    var type=board.stateOf(data,i,own,reveal);
    var fleet=own && (type==='p' || type==='n') ? board.FLEET[data.grid[i]-1] : null;
    face(c,b,i%10,Math.floor(i/10),type,fleet,type==='k' && data.nose[i]);
  }
  if (!own && !reveal) chart(c,b);
  // 整块棋盘共享一道柔光，避免每格重复高光。
  if (c.createLinearGradient) {
    var light=c.createLinearGradient(b.x,b.y,b.x+b.cell*3,b.y+(b.row || b.cell)*10);
    light.addColorStop(0,'rgba(137,244,228,.26)');
    light.addColorStop(.48,'rgba(83,167,161,.03)');
    light.addColorStop(1,'rgba(0,17,30,.34)');
    quad(c,b,0,0,10,10,0,light);
  }
  for (var r=0;r<4;r++) {
    var corner=project(b,r%2 ? 10.13 : -.13,r<2 ? -.13 : 10.13);
    art.disk(c,corner.x,corner.y,12,'#402317');
    art.disk(c,corner.x,corner.y,9,'#EFAE51');
    art.line(c,corner.x-4,corner.y+4,corner.x+4,corner.y-4,3,'#683B26');
  }
  if (own || reveal) {
    for (var k=0;k<data.planes.length;k++) miniature(c,b,data,data.planes[k]);
  }
}

function axes(c,b,aim) {
  for (var i=0;i<N;i++) {
    var x=project(b,i+.5,0),y=project(b,0,i+.5);
    ui.label(c,String.fromCharCode(65+i),x.x,x.y-35,28,aim && aim.x===i ? '#FF7953' : cream,'bold','center','#2F211C',5);
    ui.label(c,i+1,y.x-48,y.y,28,aim && aim.y===i ? '#FF7953' : cream,'bold','center','#2F211C',5);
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

// 弹着以实际格心为原点。空弹只有水纹，命中有火星，击落再加一层烟团。
function impact(c,b,shot) {
  var down=shot.state==='destroy', miss=shot.state==='miss';
  var t=(1600-shot.ttl)/(down ? 640 : 420);
  if (t>=1 || t<0) return;
  var p=center(b,shot), size=(b.row || b.cell)*(down ? 1.45 : 1);
  var radius=size*(.15+.96*(1-Math.pow(1-t,3)));
  c.save();
  c.translate(p.x,p.y);
  c.globalAlpha=1-t;
  c.save();
  c.scale(1,.75);
  ring(c,0,0,radius,miss ? '#A1F7FF' : '#FFD582');
  if (miss) ring(c,0,0,radius*.57,cream);
  c.restore();
  if (!miss) {
    for(var j=0;j<(down ? 15 : 9);j++) {
      var a=2.4*j, dx=Math.cos(a),dy=Math.sin(a);
      var len=radius*(.7+.21*(j%4));
      if (down && j<6) {
        art.disk(c,dx*radius*.45,dy*radius*.34-size*t*.75,size*(.12+.17*t),'rgba(58,40,39,.68)');
      }
      art.line(c,dx*len*.7,dy*len*.7,dx*len,dy*len,4,j%2 ? cream : '#FF971E');
    }
    art.spark(c,0,0,size*(1-t)*.84,'#FF8D17','#BD3B12');
    art.spark(c,0,0,size*(1-t)*.6,'#FFF8C9');
  }
  c.restore();
}

function defense(c,b,s,track) {
  var p=track.point, n=b.row || b.cell;
  var shields=s.match.player.shields;
  for (var i=0;i<shields.length;i++) {
    var a=center(b,fromIndex(shields[i]));
    ring(c,a.x,a.y,n*.4,'#FFD26D');
    art.spark(c,a.x+n*.28,a.y-n*.28,8,'#FFD26D',ink);
  }
  if (!track.fired) cursor(c,b,track.p,true,track.lock);
  else impact(c,b,s.lastAi);
  var result=track.fired ? (s.lastAi.state==='miss' ? '未中' : s.lastAi.state==='hit' ? '击中' : '击落') : '锁定';
  var text=track.lock>0 ? '对手'+result+'  '+board.coord(p) : '对手正在选点…';
  if (track.fired && s.match.player.retries.indexOf(s.aiPlan.index)>=0) text='护航生效 · 仅击中  '+board.coord(p);
  return text;
}

module.exports={project:project,center:center,pick:pick,deck:deck,axes:axes,cursor:cursor,highlight:highlight,
  impact:impact,tracking:tracking,defense:defense};
