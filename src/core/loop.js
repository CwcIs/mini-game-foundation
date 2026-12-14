'use strict';

/**
 * 全局唯一主循环：固定步长 + 累加器 + 追赶上限，补帧只绘制最终状态。SPEC-R6.1 R6.2 R6.4
 * 场景不得自行 requestAnimationFrame。
 */

function Loop(platform, logger, options) {
  var opts = options || {};
  this.platform = platform;
  this.logger = logger;
  this.stepMs = opts.stepMs || 1000 / 60;
  this.maxCatchUp = opts.maxCatchUp || 5;
  this.dtClamp = opts.dtClamp || 250;
  this.acc = 0;
  this.last = null;
  this.running = false;
  this.onStep = null;
  this.onRender = null;
  this._rafId = null;
  this.stepCount = 0;
  this.fps = 0;
  this._fpsAt = 0;
  this._fpsFrames = 0;
}

Loop.prototype.start = function (onStep, onRender) {
  if (this.running) return this;
  this.onStep = onStep;
  this.onRender = onRender;
  this.running = true;
  this.resync();
  var self = this;
  var pump = function () {
    if (!self.running) return;
    self.tick(self.platform.now());
    if (self.running) self._rafId = self.platform.raf(pump);
  };
  this._rafId = this.platform.raf(pump);
  return this;
};

Loop.prototype.stop = function () {
  this.running = false;
  if (this._rafId !== null) {
    this.platform.cancelRaf(this._rafId);
    this._rafId = null;
  }
  return this;
};

/**
 * 重置时间基准：切前台必须调用，避免用旧时间差追赶。SPEC-R6.3
 */
Loop.prototype.resync = function () {
  this.last = this.platform.now();
  this.acc = 0;
  return this;
};

/**
 * 推进一帧。测试中直接调用它即可脱离 raf 驱动。
 * @returns {number} 本帧执行的逻辑步数
 */
Loop.prototype.tick = function (nowMs) {
  var now = typeof nowMs === 'number' ? nowMs : this.platform.now();
  if (this.last === null) this.last = now;
  var delta = now - this.last;
  this.last = now;
  if (delta < 0) delta = 0;
  if (delta > this.dtClamp) delta = this.dtClamp;
  this.acc += delta;

  var steps = 0;
  while (this.acc >= this.stepMs && steps < this.maxCatchUp) {
    this.acc -= this.stepMs;
    steps += 1;
    this.stepCount += 1;
    if (this.onStep) this.onStep(this.stepMs);
  }
  if (steps >= this.maxCatchUp) {
    this.acc = 0;
    if (this.logger) this.logger.warn('循环追赶达到上限，丢弃累积时间（SPEC-R6.2）');
  }
  /* 显示刷新快于逻辑更新时不重画相同的帧。SPEC-R13.4 */
  if (steps > 0 && this.onRender) this.onRender();

  this._fpsFrames += 1;
  if (!this._fpsAt) this._fpsAt = now;
  if (now - this._fpsAt >= 1000) {
    this.fps = Math.round((this._fpsFrames * 1000) / (now - this._fpsAt));
    this._fpsAt = now;
    this._fpsFrames = 0;
  }
  return steps;
};

module.exports = Loop;
