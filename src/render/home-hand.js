'use strict';

var draw=require('./draw');
var art=require('./icons');
var stamps=require('./card-view');
var cards=require('../scenes/cards').list;
var tones=['#087D78','#B53E26','#265787','#713261','#88601B'];
var gold='#FFCF74';
var period=3000;
var spread=620, hold=960, close=310;
var ready=spread+hold+close;

function smooth(t) {
  t=Math.max(0,Math.min(1,t));
  return t*t*t*(10+t*(6*t-15));
}

function layout(vp,seat) {
  var k=Math.min(1.56,(vp.playWidth-825)/855);
  var y=seat-240;
  return {x:375-380*k,y:y-173*k,w:760*k,h:385*k,scale:k,cy:y};
}

function card(v,i,shine) {
  var c=v.c, tone=tones[i], item=cards[i];
  c.save();
  draw.fillRoundRect(c,-104,-126,220,266,19,'rgba(8,6,15,.43)');
  draw.fillRoundRect(c,-108,-129,216,264,16,'#703318');
  draw.fillRoundRect(c,-108,-133,216,264,16,'#FFEDC6');
  draw.strokeRoundRect(c,-107,-132,214,262,16,gold,3);
  draw.strokeRoundRect(c,-100,-125,200,248,11,tone,3);
  // 只露出插画左上角的专属徽章，保留整幅道具牌面。
  c.save();
  if (c.clip) {
    draw.pathRoundRect(c,-94,-118,188,234,9);
    c.clip();
    stamps.portrait(v,i,-132,-118,264,234,false);
  } else stamps.portrait(v,i,-94,-118,188,234,false);
  c.restore();
  art.disk(c,-71,-90,33,gold);
  art.disk(c,-71,-90,29,tone);
  stamps.emblem(c,item.id,-71,-90,.68,tone);
  if (shine>0 && shine<1 && c.clip) {
    draw.pathRoundRect(c,-106,-131,212,260,15);
    c.clip();
    var dx=-146+shine*418;
    art.polygon(c,dx,-134,1,[0,0,34,0,-60,270,-94,270],'rgba(255,251,210,.27)');
    art.polygon(c,dx+44,-134,1,[0,0,7,0,-87,270,-94,270],'rgba(255,255,255,.38)');
  }
  c.restore();
}

function render(v,box,time) {
  var ms=time%period;
  var fan=smooth(ms/spread)-smooth((ms-spread-hold)/close);
  var c=v.c;
  c.save();
  c.translate(375,box.cy-28*fan);
  var scale=box.scale*(1+.12*(1-fan));
  c.scale(scale,scale);
  // 绕同一个虚拟握点旋转，始终保持牌序。展开、收牌和循环接缝都以零速度衔接。
  var radius=514;
  c.translate(0,radius);
  for (var i=0;i<cards.length;i++) {
    var angle=(i/(cards.length-1)-.5)*(.357+.519*fan);
    c.save();
    c.rotate(angle);
    c.translate(0,-radius);
    card(v,i,(ms-spread-70-i*120)/410);
    c.restore();
  }
  c.restore();
}

module.exports={layout:layout,render:render,period:period,ready:ready};
