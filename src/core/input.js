'use strict';

/**
 * 输入统一抽象：触摸 → 设计坐标下的 tap / pointer 状态。SPEC-R7.1 R7.2 R7.3 R7.4
 */

var TAP_MOVE_LIMIT = 8;   /* 设计像素 */
var TAP_TIME_LIMIT = 200; /* 毫秒 */

function Input(platform, viewport, logger) {
  this.platform = platform;
  this.viewport = viewport;
  this.logger = logger;
  this.taps = [];
  this.pointers = {};
  this.primary = { id: null, x: 0, y: 0, down: false };
  this._off = null;
  this._tapsCount = 0;
}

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
};

Input.prototype.handle = function (event) {
  if (!event || !event.changed) return;
  var type = event.type;
  var now = this.platform.now();
  var i;
  var point;

  if (type === 'start') {
    for (i = 0; i < event.changed.length; i++) {
      point = event.changed[i];
      var local = this.viewport.toDesign(point.x, point.y);
      this.pointers[point.id] = { id: point.id, x: local.x, y: local.y, startX: local.x, startY: local.y, moved: 0, downAt: now };
      if (this.primary.id === null) {
        this.primary = { id: point.id, x: local.x, y: local.y, down: true };
      }
    }
    return;
  }

  if (type === 'move') {
    for (i = 0; i < event.changed.length; i++) {
      var moved = event.changed[i];
      var tracked = this.pointers[moved.id];
      if (!tracked) continue;
      var current = this.viewport.toDesign(moved.x, moved.y);
      tracked.moved = Math.max(tracked.moved, Math.abs(current.x - tracked.startX) + Math.abs(current.y - tracked.startY));
      tracked.x = current.x;
      tracked.y = current.y;
      if (this.primary.id === tracked.id) {
        this.primary.x = current.x;
        this.primary.y = current.y;
      }
    }
    return;
  }

  /* end / cancel 统一释放，cancel 永不产生 tap SPEC-R7.4 */
  for (i = 0; i < event.changed.length; i++) {
    point = event.changed[i];
    var pointer = this.pointers[point.id];
    if (!pointer) continue;
    delete this.pointers[point.id];
    if (this.primary.id === pointer.id) this.primary.down = false;
    if (type === 'end' && pointer.moved <= TAP_MOVE_LIMIT && now - pointer.downAt <= TAP_TIME_LIMIT) {
      this.taps.push({ x: pointer.startX, y: pointer.startY, id: pointer.id, t: now });
      this._tapsCount += 1;
    }
  }
  if (type === 'cancel') {
    this.pointers = {};
    this.primary.down = false;
    if (this.primary.id !== null) this.primary.id = null;
  }
};

Input.prototype.consumeTaps = function () {
  if (this.taps.length === 0) return null;
  var list = this.taps;
  this.taps = [];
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
