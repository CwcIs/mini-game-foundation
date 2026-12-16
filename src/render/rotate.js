'use strict';

var ui=require('./ui');
var art=require('./icons');
var draw=require('./draw');

module.exports=function (g) {
  var v=g.viewport,c=g.app.ctx2d,b=v.bounds;
  var img=g.illustrations && g.illustrations.cabin;
  c.save();
  c.fillStyle='#072A2D';
  c.fillRect(b.x,b.y,b.w,b.h);
  if (img && c.drawImage) {
    var w=b.h*img.width/img.height;
    c.drawImage(img,375-w/2,b.y,w,b.h);
  }
  c.fillStyle='rgba(6,15,24,.57)';
  c.fillRect(b.x,b.y,b.w,b.h);
  draw.fillRoundRect(c,69,380,612,574,40,'rgba(9,31,35,.94)');
  draw.strokeRoundRect(c,78,389,594,556,34,'#DAAD63',3);
  ui.wings(c,375,427,36,.86);
  art.star(c,375,427,24);
  c.translate(375,632);
  c.rotate(-.12);
  draw.strokeRoundRect(c,-128,-73,256,146,24,'#FFECC6',9);
  art.icon(c,'plane',0,0,81,'#81E6CB');
  art.disk(c,106,0,6,'#FFECC6');
  c.beginPath();
  c.arc(0,0,166,-1.81,-.34);
  c.lineWidth=7;
  c.strokeStyle='#F7C267';
  c.stroke();
  art.polygon(c,159,-46,1,[-25,-13,12,-24,2,12],'#F7C267');
  c.restore();
  ui.display(c,'请横屏游玩',375,782,57,'#FFF2D4');
  ui.label(c,g.app.currentName==='battle' ? '对局已暂停，横屏后继续' : '旋转设备或将窗口拉宽',375,866,30,'#F4C680');
};
