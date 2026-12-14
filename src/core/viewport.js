'use strict';

/**
 * 屏幕适配：设计坐标系 ⇄ 屏幕坐标系。SPEC-R5.1 R5.2 R5.3
 * 业务代码只用设计坐标（750 × 1334 竖屏），不做任何 dpr 运算。
 */

function Viewport(platform, options) {
  var opts = options || {};
  this.platform = platform;
  this.design = opts.design || { width: 750, height: 1334 };
  this.scale = 1;
  this.offsetX = 0;
  this.offsetY = 0;
  this.dpr = 1;
  this.screenWidth = 375;
  this.screenHeight = 667;
  this.insets = { top: 0, bottom: 0, left: 0, right: 0 };
  this.screen = null;
}

Viewport.prototype.update = function () {
  var info = this.platform.screen();
  this.screen = info;
  this.screenWidth = info.width > 0 ? info.width : 375;
  this.screenHeight = info.height > 0 ? info.height : 667;
  this.dpr = info.dpr > 0 ? info.dpr : 1;

  var scaleX = this.screenWidth / this.design.width;
  var scaleY = this.screenHeight / this.design.height;
  var scale = Math.min(scaleX, scaleY);
  this.scale = scale > 0 ? scale : 1;

  this.offsetX = (this.screenWidth - this.design.width * this.scale) / 2;
  this.offsetY = (this.screenHeight - this.design.height * this.scale) / 2;

  var raw = info.insets || { top: 0, bottom: 0, left: 0, right: 0 };
  this.insets = {
    top: (raw.top || 0) / this.scale,
    bottom: (raw.bottom || 0) / this.scale,
    left: (raw.left || 0) / this.scale,
    right: (raw.right || 0) / this.scale
  };
  /* 用设计坐标延展背景。黑边已经吸收的安全区不再从内容区扣除。SPEC-R5.1 R5.3 */
  var dx = this.offsetX / this.scale;
  var dy = this.offsetY / this.scale;
  this.bounds = { x: -dx, y: -dy, w: this.design.width + 2 * dx, h: this.design.height + 2 * dy };
  var capsule = info.menu && (info.menu.bottom || (info.menu.top + info.menu.height));
  var top = Math.max(this.insets.top, (capsule || info.statusBarHeight || 0) / this.scale);
  this.safeTop = Math.max(0, (top || 88) - dy);
  this.safeBottom = Math.max(0, (this.insets.bottom || 48) - dy);
  return this;
};

/**
 * 主屏 Canvas 物理像素尺寸 = 逻辑尺寸 × dpr。SPEC-R5.2
 */
Viewport.prototype.resizeCanvas = function (canvas) {
  if (!canvas) return this;
  var w = Math.round(this.screenWidth * this.dpr);
  var h = Math.round(this.screenHeight * this.dpr);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  return this;
};

/**
 * 每帧绘制前调用；此后所有绘制都用设计坐标。SPEC-R5.2
 */
Viewport.prototype.apply = function (ctx) {
  var k = this.scale * this.dpr;
  ctx.setTransform(k, 0, 0, k, this.offsetX * this.dpr, this.offsetY * this.dpr);
};

Viewport.prototype.toDesign = function (x, y) {
  return {
    x: (x - this.offsetX) / this.scale,
    y: (y - this.offsetY) / this.scale
  };
};

Viewport.prototype.toScreen = function (x, y) {
  return {
    x: x * this.scale + this.offsetX,
    y: y * this.scale + this.offsetY
  };
};

Viewport.prototype.describe = function () {
  return {
    design: this.design,
    screen: { width: this.screenWidth, height: this.screenHeight, dpr: this.dpr },
    scale: Number(this.scale.toFixed(4)),
    offset: [this.offsetX, this.offsetY]
  };
};

module.exports = Viewport;
