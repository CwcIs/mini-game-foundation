'use strict';

/* 正交相机。用二次曲面的解析交点绘制小型角色，所有部件共用深度缓冲。
 * 局部坐标向右、向下、向镜头为正。仅在角色姿态变化时刷新离屏画布。 */
var W=336, H=368;
function create(g) {
  if (!g.platform.capabilities.offscreenCanvas) return null;
  try {
    var canvas=g.platform.createCanvas();
    if (!canvas || canvas===g.app.canvas) return null;
    canvas.width=W;
    canvas.height=H;
    var ctx=canvas.getContext('2d');
    if (!ctx || !ctx.putImageData || !ctx.createImageData) return null;
    var frame=ctx.createImageData(W,H);
    return {canvas:canvas,ctx:ctx,frame:frame,depth:new Float32Array(W*H),pixels:frame.data};
  } catch (e) {
    return null;
  }
}

function begin(target) {
  target.depth.fill(-1000);
  target.pixels.fill(0);
}

function group(target,x,y,z,yaw,pitch,roll) {
  var a=Math.cos(yaw), b=Math.sin(yaw), c=Math.cos(pitch), d=Math.sin(pitch);
  var e=Math.cos(roll), f=Math.sin(roll);
  var u=e*a+f*d*b,v=-f*c,w=e*b-f*d*a;
  var l=f*a-e*d*b,m=e*c,n=f*b+e*d*a;
  var j=-c*b,k=-d,h=c*a;
  function point(px,py,pz) {
    return [x+u*px+v*py+w*pz,y+l*px+m*py+n*pz,z+j*px+k*py+h*pz];
  }
  function ball(px,py,pz,rx,ry,rz,material,tilt) {
    var q=point(px,py,pz);
    var r=Math.cos(tilt || 0),s=Math.sin(tilt || 0);
    var ax=rx*(u*r+v*s), ay=rx*(l*r+m*s), az=rx*(j*r+k*s);
    var bx=ry*(v*r-u*s), by=ry*(m*r-l*s), bz=ry*(k*r-j*s);
    var cx=w*rz,cy=n*rz,cz=h*rz;
    // 投影椭圆的协方差与前表面的深度梯度。
    var xx=ax*ax+bx*bx+cx*cx, yy=ay*ay+by*by+cy*cy, xy=ax*ay+bx*by+cx*cy;
    var xz=ax*az+bx*bz+cx*cz, yz=ay*az+by*bz+cy*cz;
    var det=xx*yy-xy*xy, ix=yy/det, iy=xx/det, ixy=-xy/det;
    var dx=ix*xz+ixy*yz, dy=iy*yz+ixy*xz;
    var height=rx*ry*rz/Math.sqrt(det);
    var start=Math.max(0,Math.ceil(q[1]-Math.sqrt(yy)));
    var stop=Math.min(H-1,Math.floor(q[1]+Math.sqrt(yy)));
    var depth=target.depth, pixels=target.pixels;
    var color=material[0],baseR=color>>16,baseG=color>>8&255,baseB=color&255;
    var shine=material[1], emission=material[2] || 0;
    for (var sy=start;sy<=stop;sy++) {
      var t=sy-q[1], mid=q[0]+t*xy/yy, span=Math.sqrt(Math.max(0,(1-t*t/yy)/ix));
      var first=Math.max(0,Math.ceil(mid-span)), end=Math.min(W-1,Math.floor(mid+span));
      for (var sx=first;sx<=end;sx++) {
        var p=sx-q[0], index=sy*W+sx;
        var root=Math.sqrt(Math.max(0,1-ix*p*p-2*ixy*p*t-iy*t*t));
        var front=q[2]+dx*p+dy*t+height*root;
        if (depth[index]>front) continue;
        depth[index]=front;
        var nx=height*(ix*p+ixy*t)-dx*root, ny=height*(iy*t+ixy*p)-dy*root, nz=root;
        var inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz);
        nx*=inv; ny*=inv; nz*=inv;
        var key=Math.max(0,-.51*nx-.71*ny+.49*nz);
        var rim=Math.max(0,.68*nx-.61*ny-.4*nz);
        var side=Math.max(0,-.81*nx-.48*nz);
        var glint=Math.max(0,-.32*nx-.42*ny+.845*nz);
        glint*=glint; glint*=glint; glint*=glint;
        var spec=shine*(glint*glint*glint+.23*glint);
        var ambient=.53-.13*ny+emission;
        var edge=rim*rim*218+side*side*118;
        var offset=index*4;
        pixels[offset]=baseR*(ambient+.64*key)+spec+edge;
        pixels[offset+1]=baseG*(ambient+.55*key)+spec+edge*.61+side*14;
        pixels[offset+2]=baseB*(ambient+.45*key+.16*ny)+spec+edge*.24+side*32+5;
        pixels[offset+3]=255;
      }
    }
  }
  ball.point=point;
  return ball;
}

var taps=[-4,4,-W*4,W*4,-W*8-6,-W*8+6,W*8-6,W*8+6];
function finish(target) {
  var z=target.depth, a=target.pixels;
  // 屏幕空间接触阴影，让护目镜、耳罩、衣领贴合头和身体。
  for (var i=W*9;i<z.length-W*9;i++) {
    if (z[i]===-1000) continue;
    var light=1;
    for (var j=0;j<taps.length;j++) {
      var delta=z[i+taps[j]]-z[i];
      if (delta>6 && delta<86) light-=(1-delta/95)*(j===2 ? .16 : .086);
    }
    var o=i*4;
    a[o]*=light;
    a[o+1]*=light;
    a[o+2]*=light;
  }
  target.ctx.putImageData(target.frame,0,0);
}

module.exports={create:create,begin:begin,group:group,finish:finish,width:W,height:H};
