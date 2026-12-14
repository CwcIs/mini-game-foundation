'use strict';

/* 远景延伸到视口边缘。所有云层和航迹都在设计坐标系中绘制。SPEC-R5.1 R5.4 */
var draw = require('./draw');
var ui = require('./ui');
var art = require('./icons');
var disk = art.disk;
var fill = draw.fillRoundRect;
var SKY = ['#459FFE','#66CAFF','#ACECFF','#FFECCD','#FFDBE2'];
var SEA = ['#FFFDF6','#FFEEF2','#C8E5FF'];
var RAY = ['rgba(255,255,255,0.05)','rgba(255,255,255,0.19)','rgba(255,255,255,0.02)'];
var GLIDER = [-46,-16, 44,-20, -18,21, -15,2];
var FOLD = [-15,2, 44,-20, -9,14, -18,21];
var WING = [-9,8, 44,-20, 9,26];

function cloud(c,x,y,s,paint) {
  fill(c,x-98*s,y-20*s,196*s,40*s,20*s,paint);
  disk(c,x-48*s,y-14*s,30*s,paint);
  disk(c,x-6*s,y-30*s,46*s,paint);
  disk(c,x+41*s,y-9*s,37*s,paint);
  fill(c,x-125*s,y+8*s,100*s,12*s,6*s,paint);
}

function balloon(c,x,y,s,red) {
  var color = red ? '#FF8279' : '#798AF7';
  var band = red ? '#FFD04F' : '#FFC477';
  var bottom = y+48*s;
  art.line(c,x-15*s,y+23*s,x-7*s,bottom,3*s,'#AD7274');
  art.line(c,x+15*s,y+23*s,x+7*s,bottom,3*s,'#AD7274');
  fill(c,x-10*s,bottom,20*s,14*s,4*s,'#B66958');
  fill(c,x-12*s,bottom-2*s,24*s,6*s,3*s,'#FFB341');
  disk(c,x,y,35*s,color);
  fill(c,x-20*s,y-35*s,40*s,70*s,20*s,'#FFF2CC');
  fill(c,x-9*s,y-35*s,18*s,70*s,9*s,color);
  fill(c,x-16*s,y+29*s,32*s,7*s,3*s,band);
  disk(c,x-19*s,y-17*s,6*s,'rgba(255,255,255,0.8)');
}

function plane(c,x,y,s) {
  for (var i=0; i < 29; i++) {
    var t = i / 29;
    var a = x + s * (-52 - t * 510);
    var b = y + s * (Math.sin(t * 6.8+.3) * 63 - 32 * t);
    disk(c,a,b,3.3*s,'rgba(255,255,255,0.9)');
  }
  art.polygon(c,x,y,s,GLIDER,'#FFF');
  art.polygon(c,x,y,s,FOLD,'#89B8E6');
  art.polygon(c,x,y,s,WING,'#E9F6FF');
}

function horizon(v) {
  var c = v.c, b = v.bounds;
  var bottom = b.y+b.h;
  var sea = ui.gradient(v,'sea',744,bottom-744,SEA);
  /* 大小错开的三道云海，横屏也延伸到视口两端。 */
  var count = Math.ceil(b.w/420) + 1;
  for (var i=-count; i<=count; i++) {
    var x = 375 + i*210;
    var y = 895 + 30*Math.cos(i*1.26);
    disk(c,x,y-86,161+30*Math.sin(i*3.4),'#E3FAFF');
  }
  for (var h=-count; h<=count; h++) disk(c,463+h*210,855+30*Math.cos(h*1.26),147,'#FFF');
  for (var j=-count; j<=count; j++) {
    var px = 375 + j*210;
    var py = 906 + 52*Math.cos(j*2.08);
    disk(c,px,py,179,sea);
    disk(c,px+94,py-92,62,sea);
  }
  c.fillStyle = sea;
  c.fillRect(b.x,939,b.w,bottom-939);
  for (var k=-count; k<=count; k++) {
    disk(c,375+k*221,bottom+34+74*Math.cos(k*2.4),130,'#EDF8FF');
    disk(c,360+k*221,bottom+72+74*Math.cos(k*2.4),134,'#FFFDF8');
  }
}

function rays(v) {
  var c = v.c;
  var reach = Math.max(v.bounds.w*.62, v.bounds.h*.76);
  c.fillStyle = ui.gradient(v,'rays',-240,970,RAY);
  c.beginPath();
  for (var i=0; i<22; i++) {
    var a = i * 2*Math.PI/22;
    c.moveTo(375,545);
    c.lineTo(375+reach*Math.cos(a),545+reach*Math.sin(a));
    c.lineTo(375+reach*Math.cos(a+.125),545+reach*Math.sin(a+.125));
    c.closePath();
  }
  c.fill();
}

function environment(v, time) {
  var c = v.c, b = v.bounds;
  c.fillStyle = ui.gradient(v,'sky',Math.min(-72,b.y),1220,SKY);
  c.fillRect(b.x,b.y,b.w,b.h);
  rays(v);
  var drift = Math.sin(time/4600)*22;
  cloud(c,25+drift,136,1.25,'#CEF1FF');
  cloud(c,712-drift,323,1.2,'#E4F9FF');
  cloud(c,61-drift,518,1.48,'#F6FDFF');
  cloud(c,705+drift,631,1.04,'#FFF');
  cloud(c,634+drift,27,.63,'#B9ECFF');
  if (b.x < -60) {
    for (var i=0; i < -b.x/880; i++) {
      var offset = i*880;
      cloud(c,-342-offset-drift,348,1.54,'#D7F6FF');
      cloud(c,-675-offset+drift,80,1.18,'#C5F1FF');
      cloud(c,-706-offset+drift,647,.92,'#FFF');
      cloud(c,1108+offset+drift,510,1.9,'#E5FCFF');
      cloud(c,1370+offset-drift,166,1.47,'#D3F1FF');
      balloon(c,-167-offset+drift,435+drift*.5,1.55,true);
      balloon(c,1240+offset-drift,215+drift*.5,1.12,false);
      plane(c,1020+offset+drift,326,1.12);
      plane(c,-408-offset+drift,580,.97);
    }
  }
  horizon(v);
}

var GEMS = [[88,101,11],[565,62,17],[708,231,12],[61,343,20],[658,404,26],[58,684,17],[669,715,12],[593,664,19],[131,293,9],[720,528,10]];
function glints(c,time) {
  for (var i=0; i<GEMS.length; i++) {
    var p=GEMS[i];
    var r=p[2]*(.92+.16*Math.sin(time/480+i));
    art.spark(c,p[0],p[1],r,i%3 === 0 ? '#FFF' : '#FFD451','#FFF');
    if (i%4 === 0) art.disk(c,p[0]+r,p[1]-r,3.5,'#FFF');
  }
}

module.exports = { environment: environment, glints: glints, balloon: balloon };
