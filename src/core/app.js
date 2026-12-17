'use strict';

/**
 * 应用壳：装配 Canvas / 视口 / 输入 / 循环 / 场景，并承接生命周期。SPEC-R6.3 R5.6
 *
 * 场景契约：
 *   enter(g, params) / update(dtMs, g) / render(g) / exit(g) / resize(g) / pause(g) / resume(g)
 */

var Loop = require('./loop');

function App(deps) {
  this.platform = deps.platform;
  this.logger = deps.logger;
  this.viewport = deps.viewport;
  this.input = deps.input;
  this.loop = new Loop(this.platform, this.logger);
  this.scenes = {};
  this.current = null;
  this.currentName = null;
  this.canvas = null;
  this.ctx2d = null;
  this.g = null;
  this.paused = false;
  this._offs = [];
}

App.prototype.register = function (name, scene) {
  this.scenes[name] = scene;
  return this;
};

App.prototype.setContext = function (g) {
  this.g = g;
  return this;
};

/**
 * 装配但不启动循环，供测试使用。
 */
App.prototype.init = function (initialScene) {
  this.canvas = this.platform.canvas();
  if (!this.canvas) throw new Error('[app] 无法获取主屏 Canvas（SPEC-R1.1）');
  this.ctx2d = this.canvas.getContext('2d');
  if (!this.ctx2d) throw new Error('[app] 无法获取 2d 上下文');

  this.viewport.update();
  this.viewport.resizeCanvas(this.canvas);
  this.input.attach();

  var self = this;
  this._offs.push(this.platform.onHide(function (res) { self.pause(res); }));
  this._offs.push(this.platform.onShow(function (res) { self.resume(res); }));
  if (this.platform.capabilities.resize) {
    this._offs.push(this.platform.onResize(function () { self.handleResize(); }));
  }
  this._offs.push(this.platform.onError(function (err) {
    self.logger.error('平台异常', err && (err.message || err.errMsg || err));
  }));

  if (this.platform.capabilities.frameRate) this.platform.setFrameRate(60);
  if (this.platform.setKeepScreenOn) this.platform.setKeepScreenOn(true);

  if (initialScene) this.setScene(initialScene);
  return this;
};

/* 启动和恢复共用一条循环，逐步更新场景，追赶完成后只绘制一次。SPEC-R6.2 */
App.prototype._startLoop = function () {
  var self = this;
  this.loop.start(function (dt) {
    self._update(dt);
  }, function () {
    if (self.current && !self.paused) self.render();
  });
};

App.prototype.start = function (initialScene) {
  this.init(initialScene);
  this._startLoop();
  this.logger.info('启动完成', this.platform.name, this.viewport.describe().scale);
  return this;
};

App.prototype.setScene = function (name, params) {
  var next = this.scenes[name];
  if (!next) {
    this.logger.error('场景不存在', name);
    return false;
  }
  if (this.current && this.current.exit) {
    try {
      this.current.exit(this.g);
    } catch (err) {
      this.logger.error('场景 exit 异常', name, err && err.message);
    }
  }
  this.input.reset();
  this.current = next;
  this.currentName = name;
  if (next.enter) {
    try {
      next.enter(this.g, params || {});
    } catch (err) {
      this.logger.error('场景 enter 异常', name, err && err.message);
    }
  }
  return true;
};

App.prototype._update = function (dt) {
  if (!this.current) return;
  try {
    if (this.viewport.rotateRequired && this.currentName!=='boot') {
      this.input.reset();
      return;
    }
    if (this.current.update) this.current.update(dt, this.g);
  } catch (err) {
    this.logger.error('场景 update 异常', this.currentName, err && err.message);
  }
};

/* 快照与测试手动推进一帧时，仍执行一次更新和一次绘制。 */
App.prototype.frame = function (dt) {
  if (!this.current) return;
  this._update(dt);
  this.render();
};

App.prototype.render = function () {
  var ctx = this.ctx2d;
  /* 清屏必须按画布物理像素清：canvas.width = 逻辑宽 × dpr，用逻辑宽清会留下黑边 SPEC-R5.2 */
  var canvasW = this.canvas ? this.canvas.width : this.viewport.screenWidth * this.viewport.dpr;
  var canvasH = this.canvas ? this.canvas.height : this.viewport.screenHeight * this.viewport.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#aeeaff';
  ctx.fillRect(0, 0, canvasW, canvasH);
  this.viewport.apply(ctx);
  if (this.viewport.rotateRequired && this.orientationScreen) {
    this.orientationScreen(this.g);
    return;
  }
  if (this.current && this.current.render) {
    try {
      this.current.render(this.g);
    } catch (err) {
      this.logger.error('场景 render 异常', this.currentName, err && err.message);
    }
  }
};

App.prototype.pause = function (reason) {
  if (this.paused) return;
  this.paused = true;
  this.input.reset();
  this.loop.stop();
  if (this.g && this.g.audio) this.g.audio.pauseAll();
  if (this.current && this.current.pause) this.current.pause(this.g, reason);
  this.logger.info('进入后台');
};

App.prototype.resume = function (reason) {
  if (!this.paused) return;
  this.paused = false;
  this.input.reset();
  this.viewport.update();
  this.viewport.resizeCanvas(this.canvas);
  this._startLoop();
  if (this.current && this.current.resume) this.current.resume(this.g, reason);
  if (this.current) this.render();
  this.logger.info('回到前台');
};

App.prototype.handleResize = function () {
  this.input.reset();
  this.viewport.update();
  this.viewport.resizeCanvas(this.canvas);
  if (this.current && this.current.resize) {
    try {
      this.current.resize(this.g);
    } catch (err) {
      this.logger.error('场景 resize 异常', this.currentName, err && err.message);
    }
  }
  /* 重设画布尺寸会清空画布，直接绘制新布局，无需等到下一次逻辑更新。SPEC-R5.6 */
  if (this.current && !this.paused) this.render();
};

App.prototype.destroy = function () {
  this.loop.stop();
  this.input.detach();
  for (var i = 0; i < this._offs.length; i++) {
    if (typeof this._offs[i] === 'function') this._offs[i]();
  }
  this._offs = [];
};

module.exports = App;
