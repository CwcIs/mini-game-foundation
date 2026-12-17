'use strict';

var art=require('./icons');
var ui=require('./ui');
var navy='#122734', shadow='#321A19', gold='#FFC569', ivory='#FFF4CC', red='#CF3C22';

// 两侧的翼梁与旋转桨毂采用相同的局部坐标，机翼缩短时不压缩字标。
function wing(c,side,time) {
  c.save();
  c.scale(side,1);
  c.translate(374,0);
  var outline=[0,-49,293,-108,263,-47,236,-39,215,2,184,9,163,42,0,76];
  art.polygon(c,0,9,1,outline,shadow,shadow,11);
  art.polygon(c,0,0,1,outline,navy,gold,6);
  for (var i=0;i<3;i++) {
    var y=-33+i*38, length=271-i*50, tip=y-length*.204;
    art.polygon(c,0,0,1,[0,y,length,tip,length-14,tip+29,0,y+26],i===0 ? ivory : gold);
    art.line(c,0,y,length,tip,4,ivory);
    art.polygon(c,0,0,1,[length-52,tip+11,length-25,tip+5,length-39,tip+34,length-66,tip+40],red);
  }
  c.translate(88,0);
  art.disk(c,0,7,61,shadow);
  art.disk(c,0,0,61,gold);
  art.disk(c,0,0,55,navy);
  art.disk(c,0,0,46,'#365567');
  c.save();
  c.rotate(time*.00145+.46);
  for (var j=0;j<3;j++) {
    c.rotate(2*Math.PI/3);
    art.polygon(c,0,0,1,[-7,-10,-12,-40,-6,-76,4,-88,12,-84,14,-62,6,-13],ivory,shadow,3);
    art.polygon(c,0,0,1,[-7,-70,-2,-81,5,-86,11,-81,12,-68],red);
  }
  c.restore();
  art.disk(c,0,0,23,shadow);
  art.disk(c,0,-2,20,gold);
  art.disk(c,0,-2,14,red);
  art.disk(c,-4,-7,5,ivory);
  c.restore();
}

function render(v,l,time) {
  var c=v.c, title=v.illustrations && v.illustrations.title;
  c.save();
  c.translate(375,l.titleY);
  c.scale(.96,.94);
  wing(c,-1,time);
  wing(c,1,time);
  var body=[-416,-70,-388,-96,-100,-108,0,-132,100,-108,388,-96,416,-70,
    400,60,366,86,100,97,0,127,-100,97,-366,86,-400,60];
  art.polygon(c,0,10,1,body,shadow,shadow,13);
  art.polygon(c,0,0,1,body,'#A4642A',ivory,6);
  art.polygon(c,0,-1,.976,body,navy,gold,5);
  art.polygon(c,0,-2,.941,body,'#103C44','#54837B',3);
  for (var side=-1;side<=1;side+=2) {
    c.save();
    c.scale(side,1);
    for (var i=0;i<8;i++) {
      var x=74+36*i;
      art.line(c,x,81-x*.045,x+20,80-x*.045,3,gold);
    }
    art.line(c,45,-88,324,-78,3,gold);
    art.disk(c,381,-67,6,gold);
    art.disk(c,368,57,5,gold);
    c.restore();
  }
  art.star(c,0,-97,22);
  art.disk(c,0,91,34,shadow);
  art.disk(c,0,88,32,gold);
  art.disk(c,0,88,27,red);
  art.icon(c,'plane',0,87,43,ivory);
  if (title && c.drawImage) c.drawImage(title,-428,-106,896,199);
  else ui.label(c,'起飞吧！机长',0,-3,100,ivory,'bold','center',shadow,8);
  c.restore();
}
module.exports=render;
