'use strict';

/**
 * 输入统一抽象：触摸 → 设计坐标下的 tap / pointer 状态。SPEC-R7.1 R7.2 R7.3 R7.4
 */

var TAP_MOVE_LIMIT = 8;   /* 设计像素 */
var TAP_TIME_LIMIT = 200; /* 毫秒 */
var MAX_RELEASES = 8;     /* 部分场景只消费 tap，限制未取出的滑动记录 */

function idlePointer() {
  return { id: null, x: 0, y: 0, startX: 0, startY: 0, down: false };
}

function Input(platform, viewport, logger) {
  this.platform = platform;
  this.viewport = viewport;
  this.logger = logger;
  this._off = null;
  this._tapsCount = 0;
  this.reset();
}

/* 在切换场景、坐标系或交互层时丢弃旧手势。保留累计点击计数。 */
Input.prototype.reset = function () {
  this.taps = [];
  this.releases = [];
  this.pointers = Object.create(null);
  this.primary = idlePointer();
  this.hover = null;
};

Input.prototype.attach = function () {
  var self = this;
  this.detach();
  this._off = this.platform.onTouch(function (event) {
    self.handle(event);
  });
  return this;
};

Input.prototype.detach = function () {
  if (this._off) {
    this._off();
    this._off = null;
  }
  this.reset();
};

Input.prototype._finish = function (pointer, now) {
  if (pointer.moved <= TAP_MOVE_LIMIT && now - pointer.downAt <= TAP_TIME_LIMIT) {
    this.taps.push({
      x: pointer.startX, y: pointer.startY, id: pointer.id, t: now,
      endX: pointer.x, endY: pointer.y
    });
    this._tapsCount += 1;
  } else if (pointer === this.primary) {
    if (this.releases.length >= MAX_RELEASES) this.releases.shift();
    this.releases.push({
      id: pointer.id, startX: pointer.startX, startY: pointer.startY,
      x: pointer.x, y: pointer.y, downAt: pointer.downAt, t: now
    });
  }
};

Input.prototype.handle = function (event) {
  if (!event || !event.changed) return;
  var type = event.type;
  var now = this.platform.now();
  if (type === 'cancel' && !event.changed.length) {
    this.reset();
    return;
  }
  if (type === 'leave' || type === 'start') this.hover = null;

  for (var i = 0; i < event.changed.length; i++) {
    var point = event.changed[i];
    var pointer = this.pointers[point.id];
    if (type === 'cancel' || type === 'leave') {
      /* 浏览器正常抬起也会丢失指针捕获，不得吃掉已经完成的点击。SPEC-R7.4 */
      if (pointer) {
        this.hover = null;
        pointer.down = false;
        delete this.pointers[point.id];
      }
      continue;
    }
    var local = this.viewport.toDesign(point.x, point.y);
    if (type === 'start') {
      if (pointer) continue;
      pointer = {
        id: point.id, x: local.x, y: local.y, startX: local.x, startY: local.y,
        down: true, moved: 0, downAt: now
      };
      this.pointers[point.id] = pointer;
      if (!this.primary.down) this.primary = pointer;
      continue;
    }
    if (event.mouse && type === 'move' && !this.primary.down) this.hover = local;
    if (!pointer) continue;
    /* 快速滑动可能只有起点和终点，抬起时也要更新位移。SPEC-R7.3 */
    pointer.x = local.x;
    pointer.y = local.y;
    pointer.moved = Math.max(pointer.moved, Math.abs(local.x - pointer.startX) + Math.abs(local.y - pointer.startY));
    if (type === 'end') {
      if (event.mouse && pointer === this.primary) this.hover = local;
      this._finish(pointer, now);
      pointer.down = false;
      delete this.pointers[point.id];
    }
  }
  /* 整批结束后再选主指，避免一次多指抬起触发多个滑动。 */
  if (!this.primary.down && this.primary.id !== null) {
    this.primary = this.pointers[Object.keys(this.pointers)[0]] || idlePointer();
  }
};

Input.prototype.consumeTaps = function () {
  if (this.taps.length === 0) return null;
  var list = this.taps;
  this.taps = [];
  return list;
};

/* 正常结束的主指长按或滑动，与 tap 互斥。取消、失焦、离场都不会生成手势。 */
Input.prototype.consumeReleases = function () {
  if (!this.releases.length) return null;
  var list = this.releases;
  this.releases = [];
  return list;
};

Input.prototype.isDown = function () {
  return this.primary.down;
};

Input.prototype.pointerCount = function () {
  var count = 0;
  for (var key in this.pointers) {
    if (Object.prototype.hasOwnProperty.call(this.pointers, key)) count += 1;
  }
  return count;
};

Input.prototype.totalTaps = function () {
  return this._tapsCount;
};

module.exports = Input;
