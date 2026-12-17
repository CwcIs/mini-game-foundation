'use strict';

/* 同一张旅行海报延伸至安全区外，横屏时仍保留中央取景。 */
var ui = require('./ui');
var art = require('./icons');

function environment(v) {
  var c=v.c, b=v.bounds, image=v.illustrations && v.illustrations.sky;
  if (!image || !c.drawImage) {
    c.fillStyle=ui.gradient(v,'felt',b.y,b.h,['#082930','#164C4B','#082A30']);
    c.fillRect(b.x,b.y,b.w,b.h);
    return;
  }
  var panorama=v.illustrations.panorama;
  if (b.w/b.h>1 && panorama) {
    var scale=Math.max(b.w/panorama.width,b.h/panorama.height);
    var pw=panorama.width*scale, ph=panorama.height*scale;
    c.drawImage(panorama,375-pw/2,667-ph/2,pw,ph);
    return;
  }
  var w=Math.max(750,b.h*image.width/image.height);
  // 桌面宽屏镜像延展山脉，保留顶端云海和中央阅读区域。
  var count=Math.ceil((b.w-w)/(w*2));
  for (var i=-count;i<=count;i++) {
    c.save();
    c.translate(375+i*w,b.y);
    if (i%2) c.scale(-1,1);
    c.drawImage(image,-w/2,0,w,b.h);
    c.restore();
  }
}

var STARS=[[37,354,10],[694,368,14],[52,653,9],[685,741,11],[605,833,8],[88,816,6]];
function glints(c,t) {
  for (var i=0;i<STARS.length;i++) {
    var s=STARS[i];
    art.spark(c,s[0],s[1],s[2]*(.8+.3*Math.sin(t/420+i*4)),'#FFE3A1');
  }
}

module.exports = { environment:environment, glints:glints };
