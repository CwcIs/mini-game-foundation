'use strict';

var ui=require('./ui'), art=require('./icons'), draw=require('./draw');
var stamps=require('./card-view'), cards=require('../scenes/cards').list;
var clock=require('../scenes/chest');
var fill=draw.fillRoundRect, edge=draw.strokeRoundRect;
var ink='#321B18', gold='#FFBE4E', light='#FFF0AC';
var cx=375, floor=843, zoom=1.68;

function clamp(t) { return Math.max(0,Math.min(1,t)); }
function ease(t) { return 1-Math.pow(1-clamp(t),3); }
function layout() {
  // 机翼和下方提示也可以点按。
  return ui.rect(cx-224*zoom,floor-280*zoom,448*zoom,280*zoom+140);
}

// 渐变以原点为中心，复用同一视口的画笔。
function glow(v,x,y,w,h,opacity,shadow) {
  var c=v.c, key=shadow ? 'crateShade' : 'crateLight';
  if (!c.createRadialGradient || opacity<=0) return;
  if (!v.paints[key]) {
    var g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,shadow ? '#000A0D' : '#FFFBD1');
    g.addColorStop(.4,shadow ? 'rgba(0,7,9,.8)' : 'rgba(255,181,49,.62)');
    g.addColorStop(1,shadow ? 'rgba(0,5,8,0)' : 'rgba(255,125,13,0)');
    v.paints[key]=g;
  }
  c.save();
  c.translate(x,y);
  c.scale(w,h);
  c.globalAlpha*=opacity;
  c.fillStyle=v.paints[key];
  c.fillRect(-1,-1,2,2);
  c.restore();
}

function lights(v,b) {
  var c=v.c;
  for (var i=0;i<clock.taps;i++) {
    var x=(i-1)*31, lit=i<b.hits;
    var pulse=lit && i===b.hits-1 ? 1-clamp(b.since/320) : 0;
    art.disk(c,x,-194,12,'#381909');
    art.disk(c,x,-195,11,gold);
    art.disk(c,x,-195,9,'#072628');
    if (lit) {
      glow(v,x,-195,24+pulse*25,24+pulse*25,.9);
      art.disk(c,x,-195,8,'#FF9A19');
      art.star(c,x,-195,7+pulse*4);
    } else {
      art.disk(c,x-2,-198,2,'#4E8986');
    }
  }
}

// 图集 448 × 672。两帧的箱底分别在第 269、657 行，翻盖绕第 456 行的合页展开。
function shell(v,b,open) {
  var c=v.c, img=v.illustrations && v.illustrations.chest;
  if (img && img.width && img.height && c.drawImage) {
    if (!open) {
      c.drawImage(img,0,0,448,280,-224,-269,448,280);
    } else {
      var h=176*(.34+.66*open);
      c.drawImage(img,0,280,448,176,-224,-201-h,448,h);
      c.drawImage(img,0,456,448,216,-224,-201,448,216);
    }
  } else {
    // 插画还没解码时也保留开箱进度。
    fill(c,-165,-255-85*open,330,244+85*open,26,'#0D5A5A');
    edge(c,-165,-255-85*open,330,244+85*open,26,gold,10);
    fill(c,-165,-155-36*open,330,12+36*open,6,open ? light : gold);
    ui.wings(c,0,-83,42,1.3,gold);
    art.star(c,0,-83,38);
  }
  if (open) {
    glow(v,0,-157,225,98,open);
    glow(v,0,-157,141,28,open);
  } else {
    lights(v,b);
    var shine=Math.pow(Math.max(0,Math.cos(b.age/300)),6);
    art.spark(c,156,-156,shine*15,light);
    art.spark(c,-148,-218,(1-shine)*10,light);
  }
}

function crate(v,s,b,open,retreat) {
  var c=v.c, fall=clamp(b.age/clock.fall);
  var bounce=Math.sin(Math.PI*clamp((b.age-clock.fall)/235));
  var hit=b.hits ? 1-clamp(b.since/230) : 0;
  var kick=hit*Math.sin(hit*Math.PI*2);
  var pressed=!b.options && ui.interaction(v.input,s.layout.chest)===2;
  var scale=zoom*(1+kick*.055-retreat*.28-(pressed ? .032 : 0));
  var y=floor-950*(1-fall*fall)-bounce*52+retreat*156;
  c.save();
  c.globalAlpha*=1-retreat;
  glow(v,cx,floor,392,66,fall,true);
  c.translate(cx,y);
  c.rotate(kick*.064*(b.hits===2 ? -1 : 1));
  c.scale(scale,scale);
  shell(v,b,open);
  c.restore();
}

function sparkle(v,b,open) {
  var c=v.c, t=b.age;
  var burst=b.card ? 1 : b.options ? clamp((b.since-88)/530) : 0;
  var y=605-open*102;
  glow(v,cx,y,540,423,.45+b.hits*.1);
  c.save();
  c.translate(cx,y);
  c.rotate(t/7100);
  for (var i=0;i<20;i++) {
    c.rotate(Math.PI/10);
    var wave=.5+.5*Math.sin(i*13+t/310);
    var r=(i%2 ? 306 : 387)+wave*39+100*burst;
    if (open) art.polygon(c,0,0,1,[-10,0,-25,-r,15,-r,10,0],'rgba(255,188,65,.10)');
    art.spark(c,0,-r,3+wave*8,light);
  }
  c.restore();
  if (b.card || !b.hits || b.since>480) return;
  var u=clamp(b.since/480);
  c.save();
  c.globalAlpha*=1-u;
  for (var j=0;j<16;j++) {
    var a=j*2.4, d=(90+24*(j%5))*ease(u);
    var x=cx+Math.cos(a)*(d+185);
    art.spark(c,x,548+Math.sin(a)*d-85*u,6+j%7,j%2 ? gold : light);
  }
  c.restore();
}

function reveal(v,s,b,f,retreat,i) {
  var card=b.options[i], box=s.layout['offer'+i];
  var chosen=!!b.card, win=b.card===card;
  var move=chosen ? ease(b.since/310) : 0;
  if (chosen && !win && move>=1) return;
  var c=v.c, r=s.layout[card.id], t=chosen ? 1 : ease((b.since-185)/430);
  var hover=!chosen && b.since>=clock.ready && ui.interaction(v.input,box);
  var x=cx+(box.x+box.w/2-cx)*t*(win ? 1-move : 1);
  var y=614-118*t-92*Math.sin(t*Math.PI)-(hover ? 14 : 0);
  if (win) {
    x+=(r.x+r.w/2-cx)*f;
    y+=(r.y+r.h/2-496)*f-58*Math.sin(f*Math.PI);
  }
  var scale=(.04+.96*t+(win ? move*.1 : 0))*(1-f)+f*r.w/360;
  c.save();
  if (chosen && !win) c.globalAlpha*=1-move;
  // 箱口前沿随箱体一起后退，在卡牌升出前遮住它的下半部分。
  if (retreat<1 && c.clip) {
    c.beginPath();
    c.rect(cx-330,0,660,floor+156*retreat-146*zoom*(1-.28*retreat));
    c.clip();
  }
  c.translate(x,y);
  c.scale(scale,scale);
  c.rotate(-.16*(1-t));
  fill(c,-184,-224,368,458,30,ink);
  fill(c,-180,-225,360,450,26,gold);
  fill(c,-173,-218,346,436,22,'#FFF3D6');
  edge(c,-164,-209,328,418,16,'#AA692D',3);
  stamps.portrait(v,cards.indexOf(card),-153,-197,306,306,false);
  ui.display(c,card.name,0,160,57,ink);
  if (hover) edge(c,-185,-230,370,460,30,light,6);
  if (!win && t>.8) {
    var count=s.hand.counts[card.id];
    fill(c,-212,251,424,120,22,'#09252A');
    edge(c,-212,251,424,120,22,hover ? light : '#AB7943',3);
    ui.label(c,card.effect,0,287,38,light);
    ui.label(c,count ? '已有 '+count+' 张' : '暂无 · 可补充',0,337,33,count ? '#CBDBD6' : '#72F4D1');
  }
  c.restore();
}

function render(v,s) {
  var c=v.c,b=s.chest,r=v.bounds;
  var open=b.card ? 1 : b.options ? ease((b.since-88)/185) : 0;
  var retreat=b.card ? 1 : b.options ? clamp((b.since-290)/300) : 0;
  var f=b.card ? ease((b.since-clock.show)/clock.flight) : 0;
  c.save();
  c.globalAlpha=clamp(b.age/240)*(1-f);
  c.fillStyle='rgba(2,14,19,.79)';
  c.fillRect(r.x,r.y,r.w,r.h);
  if (b.age>=clock.fall) sparkle(v,b,open);
  if (retreat<1) crate(v,s,b,open,retreat);
  if (!b.options && b.age>=clock.fall) {
    var left=clock.taps-b.hits;
    var prompt=b.hits ? '再点 '+left+' 次' : '点击宝箱 '+left+' 次';
    ui.wings(c,cx,931,b.hits ? 118 : 162,1.06,gold);
    ui.label(c,prompt,cx,931,46,light,'bold','center',ink,6);
  }
  if (b.card) {
    c.globalAlpha*=clamp((b.since-100)/170);
    ui.wings(c,cx,846,161,.95,gold);
    ui.display(c,'白兔获得补给',cx,846,45,light);
    ui.label(c,b.card.effect,cx,917,35,'#FFF4D5');
  } else if (b.options && b.since>=clock.ready) {
    ui.wings(c,cx,941,b.shared ? 282 : 221,1,gold);
    ui.display(c,b.shared ? '公共补给 · 各选一张' : '选择一张加入手牌',cx,941,46,light);
  }
  if (b.options && (b.card || b.since>185)) {
    c.globalAlpha=1;
    for (var i=0;i<b.options.length;i++) reveal(v,s,b,f,retreat,i);
  }
  c.restore();
}

module.exports={layout:layout,render:render};
