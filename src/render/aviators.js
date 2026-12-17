'use strict';

var solid=require('./solid');
var ivory=[0xffefd4,8], fur=[0xfff7e4,6], orange=[0xff7623,9], pink=[0xf48278,4];
var black=[0x161019,19], eye=[0x190e10,42], white=[0xfffdec,5,.7], cocoa=[0x52271e,9];
var teal=[0x097588,18], navy=[0x102737,22], red=[0xcc261a,13], leather=[0x582d22,24];
var steel=[0x473536,60], brass=[0xf5a32d,119], gold=[0xffcc63,85], metal=[0x97602f,42];
var glass=[0x0b405c,98], gleam=[0x79ebff,69,.2], coal=[0x271d24,29];

function helmet(b,fox) {
  var body=fox ? leather : navy;
  b(0,-41,-7,108,78,92,body);
  b(0,-57,-7,7,64,93,metal);
  b(0,-61,32,106,32,55,coal);
  b(0,-57,90,28,11,9,brass);
  for (var i=-1;i<=1;i+=2) {
    b(i*96,-9,-4,22,62,48,body,i*.1);
    b(i*104,0,-7,22,46,44,brass);
    b(i*110,0,-7,21,38,39,coal);
    b(i*123,0,-7,12,30,28,fox ? leather : teal);
    b(i*132,0,-7,6,15,13,gold);
    b(i*132,0,-7,8,5,5,coal);
    var x=i*48;
    b(x,-63,70,48,42,26,cocoa,-i*.17);
    b(x,-65,80,44,39,22,brass,-i*.17);
    b(x,-65,86,39,34,21,gold,-i*.17);
    b(x,-65,91,36,31,19,coal,-i*.17);
    b(x,-65,95,32,27,19,glass,-i*.17);
    b(x-11,-74,111,13,4,2,gleam,-.63);
    b(x+15,-56,110,5,2,2,white,-.68);
    b(x+i*45,-65,56,8,14,11,gold,-i*.17);
  }
}

function ears(b,fox,sway) {
  for (var i=-1;i<=1;i+=2) {
    var a=i*.28+sway;
    if (!fox) {
      b(i*62,-124,-14,29,73,26,ivory,a);
      b(i*62,-128,1,20,61,15,pink,a);
      b(i*62,-127,7,14,51,10,[0xe86454,5],a);
    } else {
      b(i*82,-107,-7,38,74,32,orange,i*.48);
      b(i*105,-148,-9,20,39,20,cocoa,i*.43);
      b(i*84,-112,6,27,58,24,leather,i*.48);
      b(i*82,-111,12,21,50,21,pink,i*.48);
      b(i*80,-104,17,13,35,18,[0xea6940,4],i*.48);
    }
  }
}

function face(b,fox,blink,gaze) {
  b(0,0,12,102,88,85,fox ? orange : fur);
  for (var i=-1;i<=1;i+=2) {
    b(i*61,29,43,54,44,44,fox ? orange : fur,i*-.16);
    if (fox) {
      b(i*81,36,48,48,21,27,ivory,-i*.38);
      b(i*77,53,40,40,15,24,ivory,-i*.26);
      b(i*51,48,63,50,27,32,ivory,-i*.27);
    } else {
      b(i*71,33,85,17,9,4,[0xffaa91,3],-i*.15);
      for (var t=0;t<3;t++) b(i*(62+7*t),32+t%2*4,89,2,2,2,ivory);
    }
    var xx=i*43, slope=i*(fox ? -.38 : -.06);
    b(xx,-22,92,21,fox ? 6 : 4,6,fox ? cocoa : metal,slope);
    var size=Math.max(.07,1-blink);
    b(xx,6,92,15,22*size,11,eye);
    if (size>.28) {
      b(xx+gaze,7,101,10,16*size,5,black);
      b(xx-5+gaze,1,106,4.8,5.5*size,3,white);
      b(xx+5+gaze,14,106,2.1,2.1*size,2,white);
    }
  }
  b(0,57,67,38,24,29,ivory);
  b(0,45,96,17,10,6,cocoa);
  if (!fox) b(0,49,103,8,9,4,white);
  for (var j=-1;j<=1;j+=2) b(j*18,33,fox ? 99 : 94,26,19,21,fur,-j*.16);
  b(0,23,fox ? 118 : 112,fox ? 16 : 11,fox ? 11 : 8,10,fox ? black : cocoa);
  b(-4,20,fox ? 128 : 122,4,1.8,1,fox ? steel : pink);
}

function suit(b,fox,reach,swing) {
  var jacket=fox ? leather : navy, scarf=fox ? red : teal;
  var tip;
  var side=fox ? -1 : 1, paw=fox ? cocoa : fur;
  b(0,0,-4,93,92,64,jacket);
  b(0,14,59,4,73,4,metal);
  for (var i=-1;i<=1;i+=2) {
    b(i*49,-18,41,19,63,20,ivory,i*.73);
    b(i*57,-19,49,14,58,17,jacket,i*.73);
    b(i*21,12,64,6,6,6,brass);
    b(i*21,37,60,6,6,6,brass);
    b(i*92,7,1,32,67,34,jacket,-i*.48);
    var active=side===i;
    var dx=active ? reach*5 : 0;
    var y=active ? 25-45*reach : 26;
    var x=i*(88+dx);
    b(x,y+4,41,35,32,62,jacket);
    b(x,y+2,71,37,29,18,brass);
    b(x,y+2,78,36,28,17,jacket);
    b(x,y,99,36,29,37,paw);
    for (var t=-1;t<=1;t++) b(x+t*17,y+7,124-4*Math.abs(t),14,17,17,paw);
    b(x-i*27,y-5,119,13,17,16,paw,i*.54);
    if (active) {
      b(x-i*7,y+1,143,17,10,10,paw,i*.24);
      b(x-i*6,y+15,141,14,8,9,paw,i*.24);
      tip=b.point(x+i*28,y-60,137);
      var angle=side*(.38+swing*.14);
      b(x+i*11,y-14,136,6,42,7,brass,angle);
      b(x+i*23,y-47,137,9,17,9,gold,angle);
      b(x+i*28,y-60,137,12,12,12,fox ? red : teal);
      b(x+i*26,y-63,147,5,4,3,white);
    }
  }
  b(0,-49,14,84,33,70,scarf);
  b(0,-41,38,72,24,49,scarf);
  b(-side*46,-17,78,16,48,12,scarf,-side*.54);
  b(-side*31,-36,86,24,20,18,scarf);
  b(side*44,-8,80,22,4,5,gold);
  b(side*44,-3,80,15,4,5,gold);
  b(side*44,-6,83,8,8,4,brass);
  return tip;
}

function pose(target,fox,ms,aim,shock) {
  var clock=ms+(fox ? 1740 : 0), side=fox ? -1 : 1;
  var look=aim ? (aim.x-4.5)/4.5 : 0;
  var breath=Math.sin(clock*.003);
  var yaw=side*(aim ? .32 : .4)+look*.29+.048*Math.sin(clock*.0019);
  var pitch=aim ? .12+.022*aim.y : .035+.04*breath;
  var blink=Math.max(shock,Math.max(0,1-Math.abs(clock%3500-2310)/110));
  var nod=aim ? 6 : 0;
  solid.begin(target);
  var body=solid.group(target,168,309+breath*2,0,side*.11,0,0);
  var tip=suit(body,fox,aim ? 1 : 0,look);
  var head=solid.group(target,168+side*nod,198+breath*3+nod-shock*12,39,yaw,pitch-shock*.19,side*(.055+shock*.12+.04*Math.cos(clock*.002)));
  ears(head,fox,breath*.055);
  helmet(head,fox);
  face(head,fox,blink,look*3);
  solid.finish(target);
  target.tip=tip;
}
module.exports={create:solid.create,pose:pose};
