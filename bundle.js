(function(){
"use strict";
var __registry = Object.create(null);
var __cache = Object.create(null);
function __require(id){
  if (__cache[id]) return __cache[id].exports;
  var factory = __registry[id];
  if (!factory) throw new Error("[bundle] module not found: " + id);
  var module = { exports: {} };
  __cache[id] = module;
  factory(module, module.exports, __require);
  return module.exports;
}
__registry["game.js"] = function(module, exports, require){
'use strict';

/**
 * 微信小游戏 / 抖音小游戏统一入口。SPEC-R1.2 R2.4
 * 平台识别与全部平台能力都在 src/platform/ 内完成，本文件只做启动。
 */

var main = require("src/main.js");

main.boot();

};
__registry["src/main.js"] = function(module, exports, require){
'use strict';

/**
 * 装配根：依赖注入 + 场景注册。SPEC-R2.1 R2.2
 * 业务代码只依赖这里产出的 g，不直接碰平台全局。
 */

/* 小游戏模块系统不支持目录 index 解析，必须写全路径 SPEC-R2.5 */
var createPlatform = require("src/platform/index.js").createPlatform;
var Logger = require("src/core/logger.js");
var Storage = require("src/core/storage.js");
var Viewport = require("src/core/viewport.js");
var Input = require("src/core/input.js");
var App = require("src/core/app.js");
var loadConfig = require("src/config.js").load;
var Request = require("src/services/request.js");
var Account = require("src/services/account.js");
var Ad = require("src/services/ad.js");
var Share = require("src/services/share.js");
var Audio = require("src/services/audio.js");
var Save = require("src/services/save.js");

var DESIGN = { width: 750, height: 1334 };

function boot(options) {
  var opts = options || {};
  var platform = opts.platform || createPlatform(opts.platformName);
  var config = loadConfig(platform.name);

  var logger = new Logger(platform, { level: opts.logLevel || 'info' });
  var viewport = new Viewport(platform, { design: DESIGN, landscape: config.game.deviceOrientation==='landscape' });
  var input = new Input(platform, viewport, logger);
  var storage = new Storage(platform, logger);

  var request = new Request(platform, logger, config.remote);
  var save = new Save({ storage: storage, logger: logger });
  var account = new Account({ platform: platform, logger: logger, storage: storage, request: request });
  var ad = new Ad({ platform: platform, logger: logger, ads: config.ads });
  var share = new Share({ platform: platform, logger: logger, config: config.share });
  var audio = new Audio({ platform: platform, logger: logger });

  var app = new App({ platform: platform, logger: logger, viewport: viewport, input: input });

  var g = {
    platform: platform,
    config: config,
    logger: logger,
    viewport: viewport,
    input: input,
    storage: storage,
    request: request,
    save: save,
    account: account,
    ad: ad,
    share: share,
    audio: audio,
    app: app,
    design: DESIGN,
    launch: platform.launchOptions()
  };

  app.orientationScreen = require("src/render/rotate.js");
  app.setContext(g);
  app.register('boot', require("src/scenes/boot.js"));
  app.register('home', require("src/scenes/home.js"));
  app.register('placement', require("src/scenes/placement.js"));
  app.register('battle', require("src/scenes/battle.js"));
  /* 占位场景保留为平台自检用例，不进入正常流程 */
  app.register('placeholder', require("src/scenes/placeholder.js"));

  /* 预留：接入自有错误上报接口后在此绑定 SPEC-R9.6 */
  logger.setReporter(null);

  if (opts.autoStart === false) {
    app.init('boot');
  } else {
    app.start('boot');
  }

  return { app: app, g: g, platform: platform, config: config, logger: logger };
}

module.exports = { boot: boot, DESIGN: DESIGN };

};
__registry["src/platform/index.js"] = function(module, exports, require){
'use strict';

/**
 * 平台识别与唯一出口。SPEC-R2.2 R2.3
 * 全工程只有本文件与 src/platform/* 允许接触 wx / tt 全局。
 */

function detect() {
  if (typeof tt !== 'undefined' && tt && typeof tt.createCanvas === 'function') return 'tt';
  if (typeof wx !== 'undefined' && wx && typeof wx.createCanvas === 'function') return 'wx';
  if (typeof document !== 'undefined' && document && typeof document.createElement === 'function') return 'h5';
  return null;
}

function createPlatform(forcedName) {
  var name = forcedName || detect();
  if (name === 'wx') return require("src/platform/wx.js").create();
  if (name === 'tt') return require("src/platform/tt.js").create();
  if (name === 'h5') return require("src/platform/h5.js").create();
  if (name === 'mock') return require("src/platform/mock.js").create();
  throw new Error('[platform] 无法识别运行环境：既无 wx/tt 全局，也不在浏览器中');
}

module.exports = {
  createPlatform: createPlatform,
  detect: detect
};

};
__registry["src/core/logger.js"] = function(module, exports, require){
'use strict';

/**
 * 统一日志。SPEC-R3.6
 * 禁止业务代码裸用 console；错误日志进环形缓冲，便于真机问题回捞。
 */

var LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
var MAX_BUFFER = 60;

function Logger(platform, options) {
  var opts = options || {};
  this.platform = platform;
  this.levelName = opts.level || 'info';
  this.level = LEVELS[this.levelName] || LEVELS.info;
  this.buffer = [];
  this.reporter = null;
}

Logger.prototype.setLevel = function (levelName) {
  if (LEVELS[levelName]) {
    this.levelName = levelName;
    this.level = LEVELS[levelName];
  }
};

/**
 * 注册错误上报通道（如后续接入自有接口）。
 * 上报本身必须静默失败，不得影响玩法。SPEC-R9.6
 */
Logger.prototype.setReporter = function (reporter) {
  this.reporter = typeof reporter === 'function' ? reporter : null;
};

Logger.prototype._write = function (levelName, args) {
  if (LEVELS[levelName] < this.level) return;
  var entry = { t: Date.now(), level: levelName, msg: Array.prototype.slice.call(args) };
  this.buffer.push(entry);
  if (this.buffer.length > MAX_BUFFER) this.buffer.shift();
  if (typeof console === 'undefined') return;
  var fn = console[levelName] || console.log;
  if (fn) fn.apply(console, ['[mg]'].concat(entry.msg));
};

Logger.prototype.debug = function () { this._write('debug', arguments); };
Logger.prototype.info = function () { this._write('info', arguments); };

Logger.prototype.warn = function () {
  this._write('warn', arguments);
};

Logger.prototype.error = function () {
  this._write('error', arguments);
  this.report('error', Array.prototype.slice.call(arguments).join(' '));
};

/**
 * 业务事件上报（埋点/异常）。失败静默。SPEC-R9.6
 */
Logger.prototype.report = function (event, payload) {
  if (!this.reporter) return;
  try {
    this.reporter({ event: event, payload: payload, platform: this.platform ? this.platform.name : 'unknown', t: Date.now() });
  } catch (err) {
    /* 上报失败不影响主流程 */
  }
};

Logger.prototype.tail = function (count) {
  var n = typeof count === 'number' ? count : 20;
  return this.buffer.slice(Math.max(0, this.buffer.length - n));
};

module.exports = Logger;

};
__registry["src/core/storage.js"] = function(module, exports, require){
'use strict';

/**
 * 本地存储唯一入口。SPEC-R8.1 R8.4 R8.5
 * 规则：mg: 前缀、扁平 key、JSON 序列化、读写容错、配额守卫。
 */

var PREFIX = 'mg:';
var MAX_BYTES_PER_KEY = 100 * 1024;

function Storage(platform, logger) {
  this.platform = platform;
  this.logger = logger;
  this._cache = {};
}

Storage.prototype.key = function (name) {
  return PREFIX + name;
};

Storage.prototype.read = function (name, fallback) {
  var key = this.key(name);
  if (Object.prototype.hasOwnProperty.call(this._cache, key)) return this._cache[key];
  var raw = null;
  try {
    raw = this.platform.storage.get(key);
  } catch (err) {
    this.logger.warn('storage.get 失败', name, err && err.message);
    return fallback;
  }
  if (raw === null || typeof raw === 'undefined') return fallback;
  var value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch (err) {
      this.logger.warn('storage 解析失败，按默认值处理', name);
      return fallback;
    }
  }
  this._cache[key] = value;
  return value;
};

Storage.prototype.write = function (name, value) {
  var key = this.key(name);
  var payload;
  try {
    payload = JSON.stringify(value);
  } catch (err) {
    this.logger.error('storage 序列化失败', name, err && err.message);
    return false;
  }
  if (payload && payload.length > MAX_BYTES_PER_KEY) {
    this.logger.error('storage 单 key 超限，已拒绝写入（SPEC-R8.5）', name, payload.length);
    return false;
  }
  var ok = false;
  try {
    /* 传对象，由适配层决定序列化方式（wx/tt 原生支持对象，h5 走 JSON）SPEC-R4.4 */
    ok = this.platform.storage.set(key, value);
  } catch (err) {
    this.logger.warn('storage.set 失败，降级为内存态', name, err && err.message);
  }
  if (ok) this._cache[key] = value;
  return !!ok;
};

Storage.prototype.remove = function (name) {
  var key = this.key(name);
  delete this._cache[key];
  try {
    return this.platform.storage.remove(key);
  } catch (err) {
    return false;
  }
};

/**
 * 带 schema 版本与迁移链的读取。SPEC-R8.3
 * @param {string} name
 * @param {{version:number, defaults:Object, migrations?:Object}} spec
 */
Storage.prototype.readVersioned = function (name, spec) {
  var wrapped = this.read(name, null);
  var defaults = spec.defaults || {};
  if (!wrapped || typeof wrapped !== 'object') {
    return { version: spec.version, data: defaults, migrated: false, fresh: true };
  }
  var version = typeof wrapped.v === 'number' ? wrapped.v : 0;
  var data = wrapped.data;
  if (!data || typeof data !== 'object') {
    return { version: spec.version, data: defaults, migrated: false, fresh: true };
  }
  if (version === spec.version) {
    return { version: version, data: data, migrated: false, fresh: false };
  }
  if (version > spec.version) {
    /* 未来版本：丢弃并用默认值，避免降级崩溃 SPEC-R8.3 */
    this.logger.warn('存档版本高于当前，已重置', name, version, spec.version);
    return { version: spec.version, data: defaults, migrated: false, fresh: true, reset: true };
  }
  var migrations = spec.migrations || {};
  var current = data;
  var cursor = version;
  while (cursor < spec.version) {
    var step = migrations[cursor];
    if (typeof step !== 'function') {
      this.logger.warn('缺少迁移函数，使用默认值', name, cursor);
      return { version: spec.version, data: defaults, migrated: false, fresh: true, reset: true };
    }
    try {
      current = step(current) || defaults;
    } catch (err) {
      this.logger.error('迁移失败，使用默认值', name, cursor, err && err.message);
      return { version: spec.version, data: defaults, migrated: false, fresh: true, reset: true };
    }
    cursor += 1;
  }
  return { version: spec.version, data: current, migrated: true, fresh: false };
};

Storage.prototype.writeVersioned = function (name, version, data) {
  return this.write(name, { v: version, data: data });
};

Storage.prototype.info = function () {
  try {
    return this.platform.storage.info();
  } catch (err) {
    return null;
  }
};

Storage.PREFIX = PREFIX;

module.exports = Storage;

};
__registry["src/core/viewport.js"] = function(module, exports, require){
'use strict';

/**
 * 屏幕适配：设计坐标系 ⇄ 屏幕坐标系。SPEC-R5.1 R5.2 R5.3
 * 业务代码只用设计坐标（以 375,667 为中心，横屏向两侧展开），不做任何 dpr 运算。
 */

function Viewport(platform, options) {
  var opts = options || {};
  this.platform = platform;
  this.landscape = !!opts.landscape;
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
  this.rotateRequired=this.landscape && this.screenWidth<=this.screenHeight;
  if (this.landscape && !this.rotateRequired) {
    // 先扣除刘海、系统胶囊和底部手势区，再按横屏内容区居中。
    var left=raw.left || 0, right=raw.right || 0;
    var upper=Math.max(raw.top || 0, capsule || info.statusBarHeight || 0);
    var lower=raw.bottom || 0;
    var w=this.screenWidth-left-right, h=this.screenHeight-upper-lower;
    this.scale=Math.min(w/1760,h/1334);
    this.playWidth=w/this.scale;
    this.offsetX=left+w/2-375*this.scale;
    this.offsetY=upper+h/2-667*this.scale;
    this.safeTop=42;
    this.safeBottom=38;
    this.insets={left:left/this.scale,right:right/this.scale,top:upper/this.scale,bottom:lower/this.scale};
    this.bounds={x:-this.offsetX/this.scale,y:-this.offsetY/this.scale,
      w:this.screenWidth/this.scale,h:this.screenHeight/this.scale};
  } else this.playWidth=1760;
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

};
__registry["src/core/input.js"] = function(module, exports, require){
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

};
__registry["src/core/app.js"] = function(module, exports, require){
'use strict';

/**
 * 应用壳：装配 Canvas / 视口 / 输入 / 循环 / 场景，并承接生命周期。SPEC-R6.3 R5.6
 *
 * 场景契约：
 *   enter(g, params) / update(dtMs, g) / render(g) / exit(g) / resize(g) / pause(g) / resume(g)
 */

var Loop = require("src/core/loop.js");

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

};
__registry["src/config.js"] = function(module, exports, require){
'use strict';

/**
 * 配置装配：config/ 是唯一配置源，代码里不出现任何魔法值。SPEC-R2.4 R10.1 R11.1
 * 小游戏运行时不能直接加载 JSON，数据由 tools/build.mjs 渲染成 src/config-data.js。
 */

var DATA = require("src/config-data.js");

function mergeShallow(target, patch) {
  var out = {};
  var key;
  for (key in target) {
    if (Object.prototype.hasOwnProperty.call(target, key)) out[key] = target[key];
  }
  for (key in patch) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) out[key] = patch[key];
  }
  return out;
}

function load(platformName) {
  var per = DATA.platform[platformName] || {};
  var share = DATA.share[platformName] || DATA.share.wx || {};
  return {
    platform: platformName,
    game: mergeShallow(DATA.gameBase, per.game || {}),
    project: per.projectConfig || {},
    ads: DATA.ads[platformName] || {},
    share: share,
    remote: DATA.remote
  };
}

module.exports = { load: load };

};
__registry["src/services/request.js"] = function(module, exports, require){
'use strict';

/**
 * 网络唯一出口：超时、重试、错误归一、GET 去重。SPEC-R9.1 R9.5
 * 无 baseUrl 时 status = disabled，调用方必须降级（不发起请求、不白屏）。
 */

var DEFAULT_TIMEOUT = 8000;
var DEFAULT_RETRIES = 2;

function Request(platform, logger, options) {
  var opts = options || {};
  this.platform = platform;
  this.logger = logger;
  this.baseUrl = (opts.baseUrl || '').replace(/\/+$/, '');
  this.timeout = opts.timeout || DEFAULT_TIMEOUT;
  this.retries = typeof opts.retries === 'number' ? opts.retries : DEFAULT_RETRIES;
  this.inflight = {};
}

Request.prototype.enabled = function () {
  return !!this.baseUrl;
};

Request.prototype.url = function (path, params) {
  var url = /^https?:\/\//.test(path) ? path : this.baseUrl + (path.charAt(0) === '/' ? path : '/' + path);
  if (!params) return url;
  var parts = [];
  for (var key in params) {
    if (Object.prototype.hasOwnProperty.call(params, key) && typeof params[key] !== 'undefined') {
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(params[key]));
    }
  }
  if (parts.length === 0) return url;
  return url + (url.indexOf('?') >= 0 ? '&' : '?') + parts.join('&');
};

Request.prototype.get = function (path, params) {
  return this.send('GET', path, params);
};

Request.prototype.post = function (path, body) {
  return this.send('POST', path, body);
};

Request.prototype.send = function (method, path, data) {
  var self = this;
  if (!this.enabled()) {
    return Promise.reject({ code: 'disabled', message: '未配置 baseUrl（SPEC-R9.4）' });
  }
  var isGet = method === 'GET';
  var url = this.url(path, isGet ? data : null);
  var dedupeKey = method + ' ' + url;

  if (isGet && this.inflight[dedupeKey]) return this.inflight[dedupeKey];

  var task = this._attempt(url, method, isGet ? null : data, this.retries).then(function (res) {
    delete self.inflight[dedupeKey];
    return res;
  }, function (err) {
    delete self.inflight[dedupeKey];
    throw err;
  });

  if (isGet) this.inflight[dedupeKey] = task;
  return task;
};

Request.prototype._attempt = function (url, method, data, left) {
  var self = this;
  return this.platform.request({
    url: url,
    method: method,
    data: data,
    timeout: this.timeout
  }).then(function (res) {
    if (res.statusCode >= 200 && res.statusCode < 300) return res.data;
    return Promise.reject({ code: 'http', status: res.statusCode, data: res.data, retryable: res.statusCode >= 500 });
  }, function (err) {
    return Promise.reject({
      code: 'network',
      message: err && (err.errMsg || err.message) ? (err.errMsg || err.message) : 'request failed',
      retryable: true
    });
  }).catch(function (err) {
    if (left > 0 && err && err.retryable) {
      self.logger.warn('请求重试', url, left);
      return self._attempt(url, method, data, left - 1);
    }
    throw err;
  });
};

module.exports = Request;

};
__registry["src/services/account.js"] = function(module, exports, require){
'use strict';

/**
 * 账号服务：code → 服务端换票 → 自有 token。SPEC-R9.2 R9.3 R9.4
 * 无后端 / 无登录能力 / 登录失败时一律降级为游客态，玩法继续可用。
 */

var SCHEMA_VERSION = 1;
var STORE_NAME = 'session';

function Account(deps) {
  this.platform = deps.platform;
  this.logger = deps.logger;
  this.storage = deps.storage;
  this.request = deps.request;
  this.state = 'idle';
  this.token = '';
  this.expiresAt = 0;
  this.reason = '';
  this._pending = null;
}

Account.prototype.snapshot = function () {
  return { state: this.state, token: this.token, expiresAt: this.expiresAt, reason: this.reason };
};

Account.prototype.isOnline = function () {
  return this.state === 'online' && !!this.token;
};

Account.prototype._restore = function () {
  var result = this.storage.readVersioned(STORE_NAME, { version: SCHEMA_VERSION, defaults: {}, migrations: {} });
  var data = result.data || {};
  if (data.token && data.expiresAt > Date.now()) {
    this.token = data.token;
    this.expiresAt = data.expiresAt;
    this.state = 'online';
    return true;
  }
  return false;
};

Account.prototype._persist = function () {
  this.storage.writeVersioned(STORE_NAME, SCHEMA_VERSION, { token: this.token, expiresAt: this.expiresAt });
};

Account.prototype._guest = function (reason) {
  this.state = 'guest';
  this.reason = reason;
  this.logger.info('账号降级为游客', reason);
  return this.snapshot();
};

Account.prototype.ensure = function () {
  var self = this;
  if (this.state === 'online' || this.state === 'guest') return Promise.resolve(this.snapshot());
  if (this._pending) return this._pending;
  if (this._restore()) return Promise.resolve(this.snapshot());

  if (!this.request.enabled()) {
    return Promise.resolve(this._guest('no-backend'));
  }
  if (!this.platform.capabilities.login) {
    return Promise.resolve(this._guest('login-unsupported'));
  }

  this._pending = this.platform.login().then(function (res) {
    if (!res || !res.code) {
      throw new Error('empty code');
    }
    return self.request.post('/auth/login', { code: res.code, platform: self.platform.name });
  }).then(function (data) {
    var payload = data && data.data ? data.data : data;
    if (!payload || !payload.token) {
      throw new Error('no token');
    }
    self.token = payload.token;
    var ttl = typeof payload.expiresIn === 'number' ? payload.expiresIn : 7200;
    self.expiresAt = Date.now() + ttl * 1000;
    self.state = 'online';
    self._persist();
    self.logger.info('登录成功');
    return self.snapshot();
  }).catch(function (err) {
    return self._guest('login-failed:' + (err && (err.message || err.code) ? (err.message || err.code) : 'unknown'));
  }).then(function (snapshot) {
    self._pending = null;
    return snapshot;
  });

  return this._pending;
};

Account.prototype.reset = function () {
  this.token = '';
  this.expiresAt = 0;
  this.state = 'idle';
  this.reason = '';
  this.storage.remove(STORE_NAME);
};

module.exports = Account;

};
__registry["src/services/ad.js"] = function(module, exports, require){
'use strict';

/**
 * 广告服务：单例缓存 + 预加载 + 失败重试 + 冷却 + 结果以 isEnded 为准。
 * SPEC-R10.1 R10.2 R10.3 R10.4 R10.6
 */

var COOLDOWN_MS = 3000;
var REWARD_TIMEOUT_MS = 30000;
var BANNER_MARGIN = 8;

function Ad(deps) {
  var opts = deps || {};
  this.platform = opts.platform;
  this.logger = opts.logger;
  this.config = opts.ads || {};
  this._rewarded = null;
  this._rewardedUnit = '';
  this._banner = null;
  this._interstitial = null;
  this._lastRewardedAt = 0;
}

Ad.prototype.unit = function (slot) {
  return this.config && this.config[slot] ? this.config[slot] : '';
};

Ad.prototype.available = function (slot) {
  if (!this.unit(slot)) return false;
  if (slot === 'rewarded') return !!this.platform.capabilities.rewardedAd;
  if (slot === 'banner') return !!this.platform.capabilities.bannerAd;
  if (slot === 'interstitial') return !!this.platform.capabilities.interstitialAd;
  return false;
};

Ad.prototype._on = function (raw, name, cb) {
  try {
    if (raw && typeof raw[name] === 'function') raw[name](cb);
  } catch (err) {
    this.logger.warn('广告事件注册失败', name, err && err.message);
  }
};

Ad.prototype._ensureRewarded = function (unitId) {
  if (this._rewarded && this._rewardedUnit === unitId) return this._rewarded;
  var raw = this.platform.createRewardedVideoAd({ adUnitId: unitId });
  if (!raw) return null;
  var self = this;
  var holder = { raw: raw, pending: null, loaded: false };
  this._on(raw, 'onLoad', function () {
    holder.loaded = true;
  });
  this._on(raw, 'onError', function (err) {
    self.logger.warn('激励视频错误', err && (err.errMsg || err.errCode));
    if (holder.pending) holder.pending.finish({ ok: false, reason: 'ad-error', error: err });
  });
  this._on(raw, 'onClose', function (res) {
    /* isEnded 是唯一发奖依据 SPEC-R10.2 */
    var ended = !!(res && res.isEnded === true);
    if (holder.pending) holder.pending.finish({ ok: ended, reason: ended ? 'ended' : 'aborted', res: res });
  });
  this._rewarded = holder;
  this._rewardedUnit = unitId;
  return holder;
};

Ad.prototype._attemptShow = function (holder) {
  var raw = holder.raw;
  var loaded;
  try {
    loaded = raw.load();
  } catch (err) {
    loaded = Promise.reject(err);
  }
  if (!loaded || typeof loaded.then !== 'function') loaded = Promise.resolve();
  return loaded.catch(function () {
    return null;
  }).then(function () {
    var shown;
    try {
      shown = raw.show();
    } catch (err) {
      shown = Promise.reject(err);
    }
    if (!shown || typeof shown.then !== 'function') shown = Promise.resolve();
    return shown;
  });
};

/**
 * @returns {Promise<{ok:boolean, reason:string}>} ok=true 表示完整观看，可发奖
 */
Ad.prototype.showRewarded = function () {
  var self = this;
  var unitId = this.unit('rewarded');
  if (!unitId) return Promise.resolve({ ok: false, reason: 'unconfigured' });
  if (!this.platform.capabilities.rewardedAd) return Promise.resolve({ ok: false, reason: 'unsupported' });

  var holder = this._ensureRewarded(unitId);
  if (!holder) return Promise.resolve({ ok: false, reason: 'create-failed' });
  if (holder.pending) return Promise.resolve({ ok: false, reason: 'busy' });

  var now = this.platform.now();
  if (this._lastRewardedAt && now - this._lastRewardedAt < COOLDOWN_MS) {
    return Promise.resolve({
      ok: false,
      reason: 'cooldown',
      retryAfterMs: Math.ceil(COOLDOWN_MS - (now - this._lastRewardedAt))
    });
  }

  return new Promise(function (resolve) {
    var done = false;
    var timer = setTimeout(function () {
      settle({ ok: false, reason: 'timeout' });
    }, REWARD_TIMEOUT_MS);

    function settle(result) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      holder.pending = null;
      self._lastRewardedAt = self.platform.now();
      self.logger.info('激励视频结束', result.reason, result.ok);
      resolve(result);
    }

    holder.pending = { finish: settle };

    self._attemptShow(holder).catch(function (err) {
      /* show 失败重试一次 SPEC-R10.3 */
      self.logger.warn('激励视频 show 失败，重试一次', err && (err.errMsg || err.message));
      return self._attemptShow(holder);
    }).catch(function (err) {
      settle({ ok: false, reason: 'show-failed', error: err });
    });
  });
};

Ad.prototype.showBanner = function () {
  var unitId = this.unit('banner');
  if (!unitId || !this.platform.capabilities.bannerAd) return false;
  var screen = this.platform.screen();
  if (this._banner) {
    this._banner.show();
    return true;
  }
  var width = Math.min(Math.round(screen.width * 0.9), 600);
  var raw = this.platform.createBannerAd({
    adUnitId: unitId,
    style: {
      left: Math.round((screen.width - width) / 2),
      top: Math.round(screen.height - 120),
      width: width
    }
  });
  if (!raw) return false;
  var self = this;
  this._on(raw, 'onError', function (err) {
    self.logger.warn('Banner 错误', err && (err.errMsg || err.errCode));
  });
  this._banner = raw;
  try {
    raw.show();
  } catch (err) {
    return false;
  }
  return true;
};

Ad.prototype.hideBanner = function () {
  if (!this._banner) return;
  try {
    this._banner.hide();
  } catch (err) {
    /* 忽略 */
  }
};

Ad.prototype.showInterstitial = function () {
  var unitId = this.unit('interstitial');
  if (!unitId || !this.platform.capabilities.interstitialAd) return Promise.resolve({ ok: false, reason: 'unavailable' });
  var self = this;
  if (!this._interstitial) {
    var raw = this.platform.createInterstitialAd({ adUnitId: unitId });
    if (!raw) return Promise.resolve({ ok: false, reason: 'create-failed' });
    this._on(raw, 'onError', function (err) {
      self.logger.warn('插屏广告错误', err && (err.errMsg || err.errCode));
    });
    this._interstitial = raw;
  }
  return Promise.resolve(this._interstitial.show()).then(function () {
    return { ok: true, reason: 'shown' };
  }, function (err) {
    return { ok: false, reason: 'show-failed', error: err };
  });
};

Ad.prototype.destroy = function () {
  this.hideBanner();
  if (this._banner && typeof this._banner.destroy === 'function') {
    try {
      this._banner.destroy();
    } catch (err) {
      /* 忽略 */
    }
  }
  this._banner = null;
};

Ad.prototype.debugState = function () {
  return {
    rewardedUnit: this._rewardedUnit,
    rewardedLoaded: !!(this._rewarded && this._rewarded.loaded),
    cooldownLeftMs: Math.max(0, COOLDOWN_MS - (this.platform.now() - this._lastRewardedAt))
  };
};

Ad.BANNER_MARGIN = BANNER_MARGIN;

module.exports = Ad;

};
__registry["src/services/share.js"] = function(module, exports, require){
'use strict';

/**
 * 分享服务：文案与素材来自 config/share.json。SPEC-R11.1 R11.3
 * 分享结果不作为任何奖励条件（平台合规红线，SPEC-R11.2）。
 */

function Share(deps) {
  var opts = deps || {};
  this.platform = opts.platform;
  this.logger = opts.logger;
  this.config = opts.config || {};
  this.extraQuery = opts.extraQuery || '';
}

Share.prototype.payload = function (overrides) {
  var patch = overrides || {};
  var base = this.config || {};
  var query = patch.query || base.query || '';
  if (this.extraQuery) {
    query = query ? query + '&' + this.extraQuery : this.extraQuery;
  }
  return {
    title: patch.title || base.title || '',
    imageUrl: patch.imageUrl || base.imageUrl || '',
    query: query
  };
};

Share.prototype.share = function (overrides) {
  var payload = this.payload(overrides);
  var ok = false;
  try {
    ok = this.platform.share(payload);
  } catch (err) {
    this.logger.warn('分享调用失败', err && err.message);
    ok = false;
  }
  this.logger.info('分享触发', payload.title, ok);
  return !!ok;
};

Share.prototype.enableMenu = function (overrides) {
  var self = this;
  this.platform.showShareMenu({
    withShareTicket: true,
    onShare: function () {
      return self.payload(overrides);
    }
  });
};

module.exports = Share;

};
__registry["src/services/audio.js"] = function(module, exports, require){
'use strict';

/**
 * 音频单例管理：切后台全停，恢复不自动续播。增加可重触发的短音效。SPEC-R12.1 R12.2
 */

var CUES = ['tap', 'miss', 'hit', 'destroy', 'win', 'scan', 'shield', 'cross', 'skip'];

function Audio(deps) {
  var opts = deps || {};
  this.platform = opts.platform;
  this.logger = opts.logger;
  this.muted = false;
  this.registry = {};
  this.playing = {};
}

Audio.prototype._warn = function (name, err) {
  if (this.logger) this.logger.warn('音频不可用', name, err && (err.message || err.errMsg));
};

Audio.prototype._get = function (name, src) {
  if (this.registry[name]) return this.registry[name];
  if (!src || !this.platform.capabilities.audio) return null;
  var handle = this.platform.createAudio(src);
  if (!handle) return null;
  var self = this;
  function ended() {
    if (self.playing[name] === handle) delete self.playing[name];
  }
  if (handle.onEnded) handle.onEnded(ended);
  if (handle.onError) handle.onError(function (err) {
    ended();
    self._warn(name, err);
  });
  this.registry[name] = handle;
  return handle;
};

/* 复用每种音效的播放器，连点和从后台返回后均从头播放。SPEC-R12.3 */
Audio.prototype.cue = function (name) {
  if (CUES.indexOf(name) === -1) return false;
  return this.play('sfx-' + name, 'assets/sfx/' + name + '.wav', { volume: 0.58, restart: true });
};

Audio.prototype.play = function (name, src, options) {
  if (this.muted) return false;
  var opts = options || {};
  try {
    var handle = this._get(name, src);
    if (!handle) return false;
    if (opts.restart && this.playing[name] && handle.seek) handle.seek(0);
    if (typeof opts.loop === 'boolean') handle.setLoop(opts.loop);
    if (typeof opts.volume === 'number') handle.setVolume(opts.volume);
    this.playing[name] = handle;
    handle.play();
    return true;
  } catch (err) {
    delete this.playing[name];
    this._warn(name, err);
    return false;
  }
};

Audio.prototype._control = function (name, method) {
  var handle = this.registry[name];
  try {
    if (handle && handle[method]) handle[method]();
  } catch (err) {
    this._warn(name, err);
  }
};

Audio.prototype.stop = function (name) {
  this._control(name, 'stop');
  delete this.playing[name];
};

Audio.prototype.pauseAll = function () {
  for (var name in this.playing) {
    if (Object.prototype.hasOwnProperty.call(this.playing, name)) {
      this._control(name, 'pause');
    }
  }
  if (this.logger) this.logger.info('音频全部暂停');
};

Audio.prototype.stopAll = function () {
  for (var name in this.registry) {
    if (Object.prototype.hasOwnProperty.call(this.registry, name)) {
      this._control(name, 'stop');
    }
  }
  this.playing = {};
};

Audio.prototype.setMuted = function (muted) {
  this.muted = !!muted;
  if (this.muted) this.stopAll();
};

Audio.prototype.destroy = function () {
  for (var name in this.registry) {
    if (Object.prototype.hasOwnProperty.call(this.registry, name)) {
      this._control(name, 'destroy');
    }
  }
  this.registry = {};
  this.playing = {};
};

module.exports = Audio;

};
__registry["src/services/save.js"] = function(module, exports, require){
'use strict';

/**
 * 存档服务：schema 版本 + 迁移链 + 默认值兜底。SPEC-R8.3 R8.6
 * 本地存档只用于体验连续性，任何奖励判定必须服务端校验。
 */

var SCHEMA_VERSION = 2;
var STORE_NAME = 'save';

var DEFAULTS = {
  bestScore: 0,
  playCount: 0,
  totalScore: 0,
  rewardCount: 0,
  tutorialDone: false,
  muted: false,
  vibration: true,
  createdAt: 0,
  games: 0,
  wins: 0,
  bestTimeMs: 0,
  bestClicks: 0,
  bestAccuracy: 0
};

/* 版本 n 的函数：把 version n 的数据迁到 n+1 */
var MIGRATIONS = {
  /* v1 → v2：占位玩法 → 飞机棋，补对局统计字段 SPEC-R8.3 */
  1: function (old) {
    var data = old || {};
    if (typeof data.games !== 'number') data.games = data.playCount || 0;
    if (typeof data.wins !== 'number') data.wins = 0;
    if (typeof data.bestTimeMs !== 'number') data.bestTimeMs = 0;
    if (typeof data.bestClicks !== 'number') data.bestClicks = 0;
    if (typeof data.bestAccuracy !== 'number') data.bestAccuracy = 0;
    return data;
  }
};

function Save(deps) {
  var opts = deps || {};
  this.storage = opts.storage;
  this.logger = opts.logger;
  this.data = null;
  this.meta = null;
}

Save.prototype.load = function () {
  var defaults = {};
  for (var key in DEFAULTS) {
    if (Object.prototype.hasOwnProperty.call(DEFAULTS, key)) defaults[key] = DEFAULTS[key];
  }
  var result = this.storage.readVersioned(STORE_NAME, {
    version: SCHEMA_VERSION,
    defaults: defaults,
    migrations: MIGRATIONS
  });
  var data = {};
  for (var field in defaults) {
    if (Object.prototype.hasOwnProperty.call(defaults, field)) {
      data[field] = typeof result.data[field] === 'undefined' ? defaults[field] : result.data[field];
    }
  }
  if (!data.createdAt) data.createdAt = Date.now();
  this.data = data;
  this.meta = result;
  if (result.fresh || result.migrated || result.reset) this.persist();
  return this.data;
};

Save.prototype.persist = function () {
  return this.storage.writeVersioned(STORE_NAME, SCHEMA_VERSION, this.data);
};

Save.prototype.patch = function (patch) {
  if (!this.data) this.load();
  for (var key in patch) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) this.data[key] = patch[key];
  }
  this.persist();
  return this.data;
};

/**
 * @returns {{best:boolean, bestScore:number, firstClear:boolean}}
 */
Save.prototype.recordScore = function (score) {
  if (!this.data) this.load();
  var value = Math.max(0, Math.floor(score || 0));
  var best = value > this.data.bestScore;
  this.data.playCount += 1;
  this.data.totalScore += value;
  if (best) this.data.bestScore = value;
  this.persist();
  return { best: best, bestScore: this.data.bestScore };
};

Save.prototype.reset = function () {
  this.data = null;
  this.storage.remove(STORE_NAME);
  return this.load();
};

Save.prototype.snapshot = function () {
  var out = {};
  if (!this.data) this.load();
  for (var key in this.data) {
    if (Object.prototype.hasOwnProperty.call(this.data, key)) out[key] = this.data[key];
  }
  return out;
};

Save.SCHEMA_VERSION = SCHEMA_VERSION;

module.exports = Save;

};
__registry["src/render/rotate.js"] = function(module, exports, require){
'use strict';

var ui=require("src/render/ui.js");
var art=require("src/render/icons.js");
var draw=require("src/render/draw.js");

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

};
__registry["src/scenes/boot.js"] = function(module, exports, require){
'use strict';

/**
 * 启动场景：完成一次性初始化后立即进入玩法。SPEC-R2.1 R6.3
 * 真实项目可在此加载远程配置、热更检测、隐私弹窗。
 */

var draw = require("src/render/draw.js");

var frames = 0;

module.exports = {
  id: 'boot',

  enter: function (g) {
    frames = 0;
    g.logger.info('boot 场景进入', g.platform.name);
    g.audio.setMuted(g.save.load().muted);
    g.share.enableMenu();
    /* 账号初始化不阻塞进入玩法 SPEC-R9.4 */
    g.account.ensure().then(function (snapshot) {
      g.logger.info('账号状态', snapshot.state, snapshot.reason);
    });
  },

  update: function (dt, g) {
    frames += 1;
    if (frames >= 1) g.app.setScene('home');
  },

  render: function (g) {
    var ctx = g.app.ctx2d;
    var vp = g.viewport;
    draw.text(ctx, '起飞吧！机长', vp.design.width / 2, vp.design.height / 2, {
      size: 34,
      color: draw.THEME.sub,
      align: 'center'
    });
    draw.text(ctx, '正在准备起飞…', vp.design.width / 2, vp.design.height / 2 + 60, {
      size: 24,
      color: draw.THEME.sub,
      align: 'center'
    });
  },

  exit: function () {
    frames = 0;
  }
};

};
__registry["src/scenes/home.js"] = function(module, exports, require){
'use strict';

/* 《起飞吧！机长》首页。插画载入与本地存档、按钮响应互不阻塞。SPEC-R5.3 R5.4 */
var hand = require("src/render/home-hand.js");
var ui = require("src/render/ui.js");
var duel = require("src/render/duel.js");
var art = require("src/render/icons.js");
var flightTitle = require("src/render/flight-title.js");
var controls = require("src/scenes/controls.js");
var guide = require("src/scenes/guide.js");
var state = null;

function loadArt(g,key) {
  if (!g.platform.capabilities.image) return;
  try {
    var image = g.platform.createImage();
    if (!image) return;
    image.onload = function () { g.illustrations[key] = image; };
    image.onerror = function () { g.logger.warn('首页插画载入失败',key); };
    image.src = 'assets/' + key + (key==='cabin' ? '.jpg' : '.png');
  } catch (err) {
    g.logger.warn('使用简版首页',err.message);
  }
}

function layout(g) {
  state.view = ui.view(g);
  var vp = g.viewport;
  var top=vp.safeTop;
  var end=1334-vp.safeBottom-36;
  var room=end-top;
  var seat=end-471;
  var width=Math.min(560,(vp.playWidth-790)/2,room*.46);
  var gap=Math.min(849,(vp.playWidth-width)/2-18);
  var l={
    fan:hand.layout(vp,seat),
    seat:seat, wide:true, distance:gap, actorWidth:width,
    titleY:top+110,
    start:ui.rect(112,end-244,526,112),
    stats:ui.rect(63,end-380,624,128),
    pilot:ui.rect(375-gap-width/2,seat-width*1.1,2*gap+width,width*1.1)
  };
  duel.init(g,l);
  controls.settingsLayout(g,l,end-94,true);
  guide.layout(l);
  state.layout = l;
}

function enter(g) {
  var data = g.save.data || g.save.load();
  if (!g.illustrations) {
    g.illustrations = {};
    loadArt(g,'sky');
    loadArt(g,'panorama');
    loadArt(g,'title');
    loadArt(g,'cards');
    loadArt(g,'fleet');
    loadArt(g,'cabin');
    loadArt(g,'duel');
  }
  state = {
    time: 0, shuffle:hand.period-420, boost: 0, rulesOpen: false, note: '', ttl: 0,
    stats: [
      ['对战场次',String(data.games || 0)],
      ['胜率',data.games ? Math.round(data.wins*100/data.games)+'%' : '—'],
      ['最快获胜',data.bestTimeMs ? ui.formatTime(data.bestTimeMs) : '—']
    ]
  };
  layout(g);
}

function update(dt,g) {
  var l = state.layout;
  var p = ui.action(g.input);
  state.ttl -= dt;
  if (state.rulesOpen) {
    if (guide.update(state.guide,l,dt,g,p)) {
      state.rulesOpen = false;
      g.input.reset();
    }
    return;
  }
  state.time += dt;
  state.shuffle+=dt;
  state.boost = Math.max(0,state.boost-dt);
  if (!p) return;
  if (ui.clicked(l.start,p) || ui.clicked(l.placement,p)) {
    g.audio.cue('tap');
    g.app.setScene(ui.clicked(l.start,p) ? 'battle' : 'placement');
    return;
  }
  if (ui.clicked(l.rules,p)) {
    g.audio.cue('tap');
    state.rulesOpen = true;
    state.guide = guide.open();
    state.ttl = 0;
    g.input.reset();
  } else if (ui.clicked(l.fan,p)) {
    // 叠好后点牌可直接展开。
    var phase=state.shuffle%hand.period;
    if (phase>=hand.ready) {
      state.shuffle+=hand.period-phase;
      g.audio.cue('tap');
    }
  } else if (ui.clicked(l.pilot,p)) {
    state.boost = 550;
    state.fox=p.x>375;
    g.audio.cue('hit');
  } else {
    state.note = controls.toggle(g,l,p);
    if (state.note) state.ttl = 1100;
  }
}

function graphics(l) {
  flightTitle(state.view,l,state.time);
  hand.render(state.view,l.fan,state.shuffle);
}

function stats(c,l) {
  var r=l.stats;
  var y=r.y;
  for (var i=0; i<3; i++) {
    var col=state.stats[i];
    var x=r.x+(i+.5)*r.w/3;
    if (i) {
      art.line(c,x-104,y+17,x-104,y+105,1.5,'#BD9355');
      art.spark(c,x-104,y+61,6,'#EBC17D');
    }
    ui.label(c,col[0],x,y+23,28,'#F5CE8D');
    ui.display(c,col[1],x,y+82,col[1].length>6 ? 36 : 50,'#FFF3D7');
  }
}

function render(g) {
  var v = state.view, c = v.c, l = state.layout;
  var y = l.stats.y-46;
  duel.lobby(v,l,state.time,state.boost,state.fox);
  graphics(l);
  ui.wings(c,l.start.x+l.start.w/2,l.start.y+56,268,1.05);
  stats(c,l);
  ui.button(v,l.start,'开始对战','main','play',state.rulesOpen);
  controls.settings(g,v,l,state.rulesOpen);
  controls.toast(c,state.note,y,state.ttl);
  if (state.rulesOpen) guide.render(v,l,state.guide);
}

module.exports = {
  id: 'home', enter: enter, update: update, render: render,
  exit: function () { state = null; },
  resize: layout, resume: layout,
  debug: function () { return { state: state, layout: state.layout }; }
};

};
__registry["src/scenes/placement.js"] = function(module, exports, require){
'use strict';

/* 手动布阵。拖动只改预览，松手并通过边界、重叠检查才改草稿。SPEC-R7.2 R7.4 */
var model = require("src/scenes/airplane-model.js");
var board = require("src/render/board.js");
var ui = require("src/render/ui.js");
var view = require("src/render/placement-view.js");
var controls = require("src/scenes/controls.js");
var state = null;

/* 用规则模型产生四套相对于机头的偏移，越界时仍能标红棋盘内的部分。 */
var OFFSETS = [0,1,2,3].map(function (dir) {
  return model.shape(4,4,dir).map(function (i) {
    return { x: i%10-4, y: Math.floor(i/10)-4 };
  });
});

function rebuild() {
  state.owners.fill(0);
  state.count = 0;
  state.poses.forEach(function (p,i) {
    if (!p) return;
    state.count++;
    state.dirs[i] = p.dir;
    model.shape(p.x,p.y,p.dir).forEach(function (cell) { state.owners[cell] = i+1; });
  });
}

function layout(g) {
  state.view = ui.view(g);
  state.layout = view.layout(g);
  state.preview = null;
}

function enter(g) {
  state = {
    poses: g.draft ? g.draft.slice() : [null,null,null],
    dirs: [1,1,1], owners: new Uint8Array(100), offsets: OFFSETS,
    selected: 0, count: 0, time: 0, preview: null, notice: '', ttl: 0
  };
  rebuild();
  state.selected = Math.max(0,state.poses.indexOf(null));
  layout(g);
}

function note(text,error) {
  state.notice = text;
  state.error = !!error;
  state.ttl = 1400;
}

function owner(p) {
  return p ? state.owners[model.index(p.x,p.y)]-1 : -1;
}

function slotAt(x,y) {
  var slots = state.layout.slots;
  for (var i=0; i<slots.length; i++) {
    if (ui.contains(slots[i],x,y)) return i;
  }
  return -1;
}

function validate(slot,p) {
  var cells = model.shape(p.x,p.y,p.dir);
  if (!cells) return '飞机超出棋盘';
  for (var i=0; i<cells.length; i++) {
    var id = state.owners[cells[i]];
    if (id && id !== slot+1) return '飞机不能重叠';
  }
  return '';
}

function candidate(pointer) {
  if (!pointer) return null;
  var box = state.layout.board;
  var end = board.cellAt(box,pointer.x,pointer.y);
  if (!end) return null;
  var x = pointer.startX === undefined ? pointer.x : pointer.startX;
  var y = pointer.startY === undefined ? pointer.y : pointer.startY;
  var start = board.cellAt(box,x,y);
  var slot = slotAt(x,y);
  if (!start && slot < 0) return null;
  var from = owner(start);
  if (from >= 0) {
    if (end.x === start.x && end.y === start.y) return { slot: from, select: true };
    slot = from;
    /* 抓住机翼或尾部移动时保持指尖在原来的部位。 */
    end.x += state.poses[slot].x-start.x;
    end.y += state.poses[slot].y-start.y;
  }
  if (slot < 0) slot = state.selected;
  end.dir = state.dirs[slot];
  return { slot: slot, pose: end, reason: validate(slot,end) };
}

function place(g,slot,pose) {
  var reason = validate(slot,pose);
  if (reason) {
    note(reason,true);
    return;
  }
  state.poses[slot] = pose;
  rebuild();
  state.selected = state.count < 3 ? state.poses.indexOf(null) : slot;
  state.ttl = 0;
  g.audio.cue('hit');
  controls.vibrate(g,'light');
}

function rotate() {
  var i = state.selected;
  var pose = state.poses[i];
  var dir = (state.dirs[i]+1)%4;
  if (pose) {
    var next = { x: pose.x, y: pose.y, dir: dir };
    var error = validate(i,next);
    if (error) {
      note(error+'，请先移动或收回',true);
      return;
    }
    state.poses[i] = next;
    rebuild();
  }
  state.dirs[i] = dir;
}

function handle(g,p) {
  var l=state.layout, i=state.selected;
  var hit = function (b) { return ui.clicked(b,p); };
  state.ttl = 0;
  if (hit(l.back)) {
    g.draft = state.poses.slice();
    g.app.setScene('home');
  } else if (hit(l.confirm)) {
    if (state.count !== 3) {
      note('请先放好 3 架飞机',true);
      return;
    }
    g.draft = state.poses.slice();
    g.app.setScene('battle',{ placements: state.poses });
  } else if (hit(l.rotate)) {
    rotate();
  } else if (hit(l.remove)) {
    if (!state.poses[i]) note('请先选中已放置的飞机',true);
    else state.poses[i] = null;
    rebuild();
  } else if (hit(l.clear)) {
    state.poses = [null,null,null];
    state.dirs = [1,1,1];
    state.selected = 0;
    rebuild();
  } else if (hit(l.random)) {
    state.poses = model.placements(model.createBoard(model.createRng(Math.floor(Math.random()*0xffffffff))));
    state.selected = 0;
    rebuild();
    note('已随机布阵，可继续调整');
  } else {
    var slot = slotAt(p.x,p.y);
    if (slot >= 0 && hit(l.slots[slot])) state.selected = slot;
    else {
      var choice = candidate(p);
      if (!choice) return;
      if (choice.select) state.selected = choice.slot;
      else {
        place(g,choice.slot,choice.pose);
        return;
      }
    }
  }
  g.audio.cue('tap');
}

function update(dt,g) {
  state.time += dt;
  state.ttl -= dt;
  var action = ui.action(g.input);
  if (action) {
    state.preview = null;
    handle(g,action);
    return;
  }
  state.preview = candidate(g.input.primary.down ? g.input.primary : g.input.hover);
}

module.exports = {
  id: 'placement', enter: enter, update: update, resize: layout, resume: layout,
  render: function () { view.render(state); },
  exit: function () { state = null; },
  debug: function () { return { state: state, layout: state.layout }; }
};

};
__registry["src/scenes/battle.js"] = function(module, exports, require){
'use strict';

/* 对局只推进规则和交互，布局与棋盘渲染分离。SPEC-R6.5 R7.2 R8.4 */
var model = require("src/scenes/airplane-model.js");
var board = require("src/render/board.js");
var ui = require("src/render/ui.js");
var table = require("src/render/table.js");
var view = require("src/render/battle-view.js");
var controls = require("src/scenes/controls.js");
var dialogs = require("src/scenes/battle-dialogs.js");
var cards = require("src/scenes/cards.js");
var state = null;

function layout(g) {
  state.view = ui.view(g);
  state.layout = view.layout(g);
  state.aim = null;
  state.hand.drag = null;
  state.hand.peek = null;
  state.hand.held = 0;
  dialogs.layout(g,state.layout);
}

function enter(g,params) {
  var seed = (params && params.seed) || ((g.platform.now() | 0) ^ Math.floor(Math.random() * 0xffffffff));
  var match = model.createMatch(seed >>> 0);
  var custom = params && params.placements && model.boardFromPlacements(params.placements);
  if (custom) match.player = custom;
  state = {
    match: match, placements: custom ? model.placements(custom) : null,
    hand: cards.hand(),
    phase: 'player', elapsed: 0, aiTimer: 0, aiDuration: 0,
    clicks: 0, aiClicks: 0, hits: 0, lastPlayer: null, lastAi: null,
    aim: null, notice: '', noticeTtl: 0,
    modal: null, modalTime: 0, toastTtl: 0,
    over: false, win: false, overlayDelay: 0, result: null
  };
  layout(g);
  g.logger.info('对局开始','seed='+(seed >>> 0));
}

function endGame(g,win) {
  state.over = true;
  state.win = win;
  state.phase = 'over';
  state.overlayDelay = state.hand.fx ? cards.duration+100 : 700;
  var data = g.save.data || g.save.load();
  var ms = Math.round(state.elapsed);
  var accuracy = state.clicks ? state.hits/state.clicks : 0;
  var best = win && (!data.bestTimeMs || ms < data.bestTimeMs);
  state.result = {
    timeMs: ms, clicks: state.clicks, accuracy: accuracy,
    lost: state.match.player.destroyed, won: win, best: best && !!data.bestTimeMs
  };
  var patch = {
    games: (data.games || 0)+1,
    wins: (data.wins || 0)+(win ? 1 : 0),
    bestAccuracy: Math.max(data.bestAccuracy || 0,accuracy)
  };
  if (best) patch.bestTimeMs = ms;
  if (win && (!data.bestClicks || state.clicks<data.bestClicks)) patch.bestClicks = state.clicks;
  g.save.patch(patch);
  g.logger.info('对局结束',win ? 'win' : 'lose',ms);
}

function notice(text,ms) {
  state.notice = text;
  state.noticeTtl = ms;
}

function selectCard(g,p) {
  if (!p) return false;
  var hand=state.hand;
  for (var i=0; i<cards.list.length; i++) {
    var card=cards.list[i];
    if (!ui.clicked(state.layout[card.id],p)) continue;
    state.noticeTtl=0;
    state.aim=null;
    if (hand.used[card.id]) {
      hand.selected=null;
      notice(card.name+'本局已使用',850);
    }
    else {
      hand.selected=hand.selected===card ? null : card;
      g.audio.cue('tap');
    }
    g.input.reset();
    return true;
  }
  return false;
}

// 在手指抬起前，拖牌只改变预览。取消、切换场景或失去焦点都不花牌。
function draggedCard(pointer) {
  if (!pointer || pointer.startX===undefined) return null;
  for (var i=0;i<cards.list.length;i++) {
    var card=cards.list[i];
    if (!state.hand.used[card.id] && ui.contains(state.layout[card.id],pointer.startX,pointer.startY)) return card;
  }
  return null;
}

function consume(g,id,p,area) {
  state.hand.fx={id:id,cell:p,area:area,age:0};
  g.audio.cue(id);
  if (id==='shield' || id==='scan') controls.vibrate(g,'light');
  state.hand.used[id]=true;
  state.hand.selected=null;
  state.aim=null;
  g.input.reset();
}

function playCell(g,p) {
  var hand=state.hand, id=hand.selected && hand.selected.id;
  var enemy=state.match.enemy, own=state.match.player;
  var i=model.index(p.x,p.y);
  var targetBoard=id==='shield' ? own : enemy;
  if (id!=='cross' && targetBoard.shots[i]) {
    notice(board.coord(p)+' 已点过，换个格子吧',950);
    return;
  }
  if (id==='shield' || id==='scan') {
    if (id==='shield') {
      own.shield=i;
      notice('护航生效  ·  我方 '+board.coord(p)+' 已保护',1800);
    } else {
      hand.intel=cards.inspect(enemy,p);
      notice('侦察  ·  '+board.coord(p)+' 是'+hand.intel.type+'，可继续开火',2100);
    }
    consume(g,id,p);
    return;
  }

  var cross=id==='cross';
  var area=cross ? cards.area(enemy,p) : null;
  var res=cross ? cards.spread(enemy,p) : model.fire(enemy,p.x,p.y);
  if (cross && !res.count) {
    notice('范围内已无新目标，请重新选点',1000);
    return;
  }
  if (id) consume(g,id,p,area);
  else {
    g.input.reset();
    state.aim=null;
  }
  if (hand.intel && enemy.shots[model.index(hand.intel.x,hand.intel.y)]) hand.intel=null;
  state.clicks++;
  state.lastPlayer = { x:p.x, y:p.y, state:res.state, ttl:1600, cross:cross, skipped:id==='skip' };
  if (res.state !== 'miss') state.hits++;
  var down = res.state === 'destroy';
  var message = down ? '击落一架！' : (res.state === 'hit' ? '击中机身，继续找机头' : '未中');
  if (cross) message='十字 '+res.count+' 格 · 击中 '+res.hits+' 格 · 击落 '+res.down+' 架';
  state.aiDuration = cross ? cards.duration+1420 : down ? 1930 : 1780;
  notice(board.coord(p)+'  ·  '+message,state.aiDuration);
  g.audio.cue(res.state);
  if (res.state !== 'miss') controls.vibrate(g,down ? 'medium' : 'light');
  if (state.match.enemy.destroyed >= 3) {
    endGame(g,true);
    return;
  }
  if (id==='skip') {
    notice('禁飞生效 · 对手跳过一次，请继续开火',1800);
    return;
  }
  state.aiPlan=model.aiPlan(own,state.match.rng);
  if (!state.aiPlan) {
    endGame(g,true);
    return;
  }
  state.phase = 'ai';
  state.aiTimer = state.aiDuration;
}

function aiFire(g) {
  /* AI 思考期间按下还未抬起的手指不能带到玩家回合。 */
  g.input.reset();
  var i=state.aiPlan.index;
  state.aiPlan.fired=true;
  var x=i%model.SIZE, y=Math.floor(i/model.SIZE);
  var res = model.fire(state.match.player,x,y);
  state.aiClicks++;
  state.lastAi = { x: x, y: y, state: res.state, ttl: 1600 };
  g.audio.cue(res.state);
  notice('对手选择 '+board.coord(state.lastAi)+' · 未中',1050);
  if (res.state === 'destroy') {
    notice('我方损失一架飞机',1250);
    controls.vibrate(g,'medium');
  } else if (state.match.player.retry===i) {
    notice('护航拦截 · 机头被击中，飞机仍存活',1900);
  } else if (res.state === 'hit') notice('对手击中了我方飞机',850);
  if (state.match.player.destroyed >= 3) endGame(g,false);

}

function target(box,p) {
  if (!p) return null;
  if (p.startX !== undefined && !table.pick(box,p.startX,p.startY)) return null;
  return table.pick(box,p.x,p.y);
}

function update(dt,g) {
  var p = ui.action(g.input);
  var hand=state.hand;
  var reading=hand.peek;
  hand.drag=null;
  hand.peek=null;
  if (!g.input.primary.down) hand.held=0;
  if (state.modal) {
    dialogs.update(g,state,p,dt);
    return;
  }
  if (!state.over && ui.clicked(state.layout.pause,p)) {
    g.audio.cue('tap');
    dialogs.show(g,state,'pause');
    return;
  }
  // 胜负已定后 elapsed 停止计时，过场仍需播完。暂停则两者同时冻结。
  if (hand.fx) {
    hand.fx.age+=dt;
    var pressed=g.input.primary;
    var nextAction=p || (pressed.down && !ui.contains(state.layout.pause,pressed.startX,pressed.startY));
    if (Math.round(hand.fx.age)>=cards.duration || (state.phase==='player' && nextAction)) hand.fx=null;
  }
  if (state.noticeTtl > 0) state.noticeTtl -= dt;
  if (state.lastPlayer && state.lastPlayer.ttl > 0) state.lastPlayer.ttl -= dt;
  if (state.lastAi && state.lastAi.ttl > 0) state.lastAi.ttl -= dt;
  if (state.over) {
    state.overlayDelay -= dt;
    if (state.overlayDelay <= 0) {
      dialogs.show(g,state,'result');
      if (state.win) g.audio.cue('win');
    }
    return;
  }
  state.elapsed += dt;
  if (state.phase === 'ai') {
    state.aiTimer -= dt;
    if (state.aiTimer<=440 && !state.aiPlan.fired) aiFire(g);
    if (state.aiTimer<=0 && !state.over) {
      g.input.reset();
      state.aiPlan=null;
      state.phase='player';
    }
    return;
  }
  if (reading && ui.clicked(state.layout[reading.id],p)) return;
  if (selectCard(g,p)) return;
  var box = state.layout.board;
  var pointer = g.input.primary.down ? g.input.primary : g.input.hover;
  var held=g.input.primary.down && draggedCard(pointer);
  if (held && ui.contains(state.layout[held.id],pointer.x,pointer.y)) {
    hand.held+=dt;
    if (hand.held>=310) hand.peek=held;
  } else {
    hand.held=0;
    if (held) hand.drag=held;
  }
  state.aim=state.hand.drag ? table.pick(box,pointer.x,pointer.y) : target(box,pointer);
  var dragged=draggedCard(p);
  if (dragged) {
    var drop=table.pick(box,p.x,p.y);
    if (drop) {
      state.hand.selected=dragged;
      state.noticeTtl=0;
      playCell(g,drop);
    }
    return;
  }
  var cell = target(box,p);
  if (cell) playCell(g,cell);
}

function render(g) {
  view.render(state);
  if (state.modal) dialogs.render(g,state);
}

module.exports = {
  id: 'battle', enter: enter, update: update, render: render,
  exit: function () { state = null; },
  resize: layout, resume: layout,
  debug: function () { return { state: state, layout: state.layout }; }
};

};
__registry["src/scenes/placeholder.js"] = function(module, exports, require){
'use strict';

/**
 * 占位场景：骨架自检用，验证「输入 → 循环 → 存档 → 广告 → 分享 → 震动」全链路。
 * 玩法由后续实际需求替换本文件（保持场景契约不变即可）。SPEC-R2.1 R2.4
 */

var draw = require("src/render/draw.js");
var THEME = draw.THEME;

var state = null;

function layout(g) {
  var vp = g.viewport;
  var W = vp.design.width;
  var margin = 48;
  var innerW = W - margin * 2;
  var half = (innerW - 24) / 2;
  var top = vp.insets.top + 24;
  return {
    W: W,
    H: vp.design.height,
    margin: margin,
    title: { x: W / 2, y: top + 30 },
    sub: { x: W / 2, y: top + 80 },
    panel: { x: margin, y: top + 120, w: innerW, h: 150 },
    circle: { cx: W / 2, cy: top + 490, r: 165 },
    message: { x: W / 2, y: top + 700 },
    adBtn: { x: margin, y: top + 760, w: half, h: 96 },
    shareBtn: { x: margin + half + 24, y: top + 760, w: half, h: 96 },
    resetBtn: { x: margin, y: top + 876, w: innerW, h: 76 },
    footer: { x: W / 2, y: top + 1000 },
    fps: { x: W - margin, y: top + 1000 }
  };
}

function inRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function reasonText(reason) {
  var table = {
    unconfigured: '未配置广告位',
    unsupported: '当前端不支持',
    cooldown: '冷却中',
    aborted: '提前关闭，未发奖',
    timeout: '超时未完成',
    'ad-error': '广告加载失败',
    'show-failed': '广告展示失败',
    busy: '请稍候',
    'create-failed': '广告创建失败'
  };
  return table[reason] || String(reason);
}

function setMessage(text, duration) {
  state.message = text;
  state.messageLeft = typeof duration === 'number' ? duration : 2600;
}

function commitScore(g) {
  if (!state) return;
  if (state.score > state.best) {
    state.best = state.score;
    g.save.patch({ bestScore: state.best, playCount: g.save.data.playCount + 1 });
  }
}

function hitCircle(g, x, y) {
  var c = layout(g).circle;
  var dx = x - c.cx;
  var dy = y - c.cy;
  return dx * dx + dy * dy <= c.r * c.r;
}

function requestReward(g) {
  if (state.busyAd) return;
  state.busyAd = true;
  setMessage('正在拉取激励视频...', 4000);
  g.ad.showRewarded().then(function (res) {
    state.busyAd = false;
    if (res.ok) {
      state.score += 5;
      state.rewardCount = (state.rewardCount || 0) + 1;
      g.save.patch({ rewardCount: g.save.data.rewardCount + 1 });
      setMessage('完整观看 · +5 分', 3000);
      commitScore(g);
    } else {
      setMessage('未发奖 · ' + reasonText(res.reason), 3200);
    }
  });
}

function doShare(g) {
  g.share.share({ query: 'from=placeholder&score=' + state.score });
  setMessage('已触发分享 · 不影响发奖', 2600);
}

function doReset(g) {
  g.save.reset();
  state.best = 0;
  state.score = 0;
  state.combo = 0;
  setMessage('本地存档已重置', 2600);
}

module.exports = {
  id: 'placeholder',

  enter: function (g) {
    var data = g.save.data || g.save.load();
    state = {
      score: 0,
      best: data.bestScore || 0,
      combo: 0,
      taps: 0,
      rewardCount: 0,
      busyAd: false,
      message: '点中间圆 +1 分 · 看完整广告 +5 分',
      messageLeft: 4200,
      fps: 0
    };
    g.logger.info('placeholder 进入', 'best=' + state.best);
  },

  update: function (dt, g) {
    if (state.messageLeft > 0) {
      state.messageLeft -= dt;
      if (state.messageLeft <= 0) state.message = '';
    }

    var taps = g.input.consumeTaps();
    if (taps) {
      for (var i = 0; i < taps.length; i++) {
        var tap = taps[i];
        var L = layout(g);
        state.taps += 1;
        if (hitCircle(g, tap.x, tap.y)) {
          state.score += 1;
          state.combo += 1;
          g.platform.vibrate('light');
          setMessage('+1  连击 ×' + state.combo, 1200);
          commitScore(g);
        } else if (inRect(tap.x, tap.y, L.adBtn)) {
          requestReward(g);
        } else if (inRect(tap.x, tap.y, L.shareBtn)) {
          doShare(g);
        } else if (inRect(tap.x, tap.y, L.resetBtn)) {
          doReset(g);
        }
      }
    }
    state.fps = g.app.loop.fps;
  },

  render: function (g) {
    var ctx = g.app.ctx2d;
    var L = layout(g);
    var caps = g.platform.capabilities;

    draw.text(ctx, '骨架自检 · 占位玩法', L.title.x, L.title.y, { size: 44, weight: 'bold', align: 'center' });
    draw.text(ctx, '玩法待定，工程与规范已就位', L.sub.x, L.sub.y, { size: 24, color: THEME.sub, align: 'center' });

    /* 分数面板 */
    draw.fillRoundRect(ctx, L.panel.x, L.panel.y, L.panel.w, L.panel.h, 24, THEME.panel);
    draw.strokeRoundRect(ctx, L.panel.x, L.panel.y, L.panel.w, L.panel.h, 24, THEME.panelEdge, 2);
    draw.text(ctx, '得分', L.panel.x + 32, L.panel.y + 42, { size: 24, color: THEME.sub });
    draw.text(ctx, String(state.score), L.panel.x + 32, L.panel.y + 98, { size: 76, weight: 'bold' });
    draw.text(ctx, '最佳 ' + state.best, L.panel.x + L.panel.w - 32, L.panel.y + 42, { size: 26, color: THEME.sub, align: 'right' });
    draw.text(ctx, '连击 ×' + state.combo, L.panel.x + L.panel.w - 32, L.panel.y + 104, { size: 30, color: THEME.accent, align: 'right' });

    /* 点击圆 */
    ctx.beginPath();
    ctx.arc(L.circle.cx, L.circle.cy, L.circle.r, 0, Math.PI * 2);
    ctx.fillStyle = '#17315a';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = THEME.accent;
    ctx.stroke();
    draw.text(ctx, '点我', L.circle.cx, L.circle.cy - 14, { size: 52, weight: 'bold', align: 'center' });
    draw.text(ctx, '+1', L.circle.cx, L.circle.cy + 48, { size: 32, color: THEME.sub, align: 'center' });

    /* 提示条 */
    if (state.message) {
      draw.text(ctx, state.message, L.message.x, L.message.y, { size: 26, color: THEME.warn, align: 'center' });
    }

    /* 按钮 */
    var adColor = g.ad.available('rewarded') ? THEME.accentDeep : '#2a3550';
    draw.fillRoundRect(ctx, L.adBtn.x, L.adBtn.y, L.adBtn.w, L.adBtn.h, 20, adColor);
    draw.text(ctx, '看广告 +5', L.adBtn.x + L.adBtn.w / 2, L.adBtn.y + L.adBtn.h / 2, { size: 30, weight: 'bold', align: 'center' });

    draw.fillRoundRect(ctx, L.shareBtn.x, L.shareBtn.y, L.shareBtn.w, L.shareBtn.h, 20, '#2a3550');
    draw.text(ctx, '分享', L.shareBtn.x + L.shareBtn.w / 2, L.shareBtn.y + L.shareBtn.h / 2, { size: 30, align: 'center' });

    draw.fillRoundRect(ctx, L.resetBtn.x, L.resetBtn.y, L.resetBtn.w, L.resetBtn.h, 18, 'transparent');
    draw.strokeRoundRect(ctx, L.resetBtn.x, L.resetBtn.y, L.resetBtn.w, L.resetBtn.h, 18, '#33405c', 2);
    draw.text(ctx, '重置本地存档', L.resetBtn.x + L.resetBtn.w / 2, L.resetBtn.y + L.resetBtn.h / 2, { size: 26, color: THEME.sub, align: 'center' });

    /* 能力自检徽标 */
    var badgeY = L.footer.y + 40;
    var badgeX = L.margin;
    badgeX += draw.badge(ctx, '广告 ' + (caps.rewardedAd ? (g.ad.available('rewarded') ? '就绪' : '缺ID') : '不支持'), badgeX, badgeY, {
      color: g.ad.available('rewarded') ? THEME.ok : THEME.sub
    }) + 12;
    badgeX += draw.badge(ctx, '登录 ' + (caps.login ? '可用' : '不支持'), badgeX, badgeY, { color: THEME.sub }) + 12;
    draw.badge(ctx, '存储 ' + (caps.storage ? '可用' : '不支持'), badgeX, badgeY, { color: THEME.sub });

    draw.text(ctx, g.platform.name + ' · ' + g.platform.screen().model, L.footer.x, L.footer.y, {
      size: 22,
      color: THEME.sub,
      align: 'center'
    });
    draw.text(ctx, (state.fps || 0) + ' fps', L.fps.x, L.fps.y, { size: 22, color: THEME.sub, align: 'right' });
  },

  exit: function (g) {
    commitScore(g);
  },

  pause: function (g) {
    setMessage('已暂停 · 已在后台', 0);
  },

  resume: function (g) {
    setMessage('已回到前台', 2000);
  },

  resize: function (g) {
    /* 布局完全由 layout(g) 依视口计算，无需缓存重算 SPEC-R5.6 */
    g.logger.info('占位场景重算布局', g.viewport.describe().scale);
  },

  /* 仅测试/调试用：暴露内部状态与布局，便于自动化断言 */
  debug: function (g) {
    return { state: state, layout: layout(g) };
  }
};

};
__registry["src/platform/wx.js"] = function(module, exports, require){
'use strict';

/**
 * 微信小游戏适配器。SPEC-R2.2
 * 只做「绑定全局对象 + 注入平台差异」，实现全部在 shared.js。
 */

var createAdapter = require("src/platform/shared.js").createAdapter;

module.exports.create = function create() {
  var api = typeof wx !== 'undefined' ? wx : null;
  return createAdapter({
    name: 'wx',
    api: api,
    quirks: {
      /* 微信分享支持 imageUrlId（后台素材）等扩展字段，按需在此追加 */
      shareExtra: null
    }
  });
};

};
__registry["src/platform/tt.js"] = function(module, exports, require){
'use strict';

/**
 * 抖音小游戏适配器。SPEC-R2.2
 * 抖音在分享渠道、广告位参数上与微信存在差异，差异只允许写在这里或 config/ 中。
 */

var createAdapter = require("src/platform/shared.js").createAdapter;

module.exports.create = function create() {
  var api = typeof tt !== 'undefined' ? tt : null;
  return createAdapter({
    name: 'tt',
    api: api,
    quirks: {
      /* 抖音分享需要显式 channel（视频/图文），默认走默认渠道，调用方可覆盖 */
      shareExtra: null
    }
  });
};

};
__registry["src/platform/h5.js"] = function(module, exports, require){
'use strict';

/**
 * 浏览器（H5）适配器：仅用于本地预览与调试，不参与小程序发布。
 * 与 wx/tt 保持完全相同的契约，任何一端新增方法必须在此补齐或显式降级。SPEC-R4.5
 */

var tryCall = require("src/platform/safe.js").tryCall;
var safeProbe;
function safeInsets() {
  if (!safeProbe) {
    safeProbe=document.createElement('div');
    safeProbe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(safeProbe);
  }
  var style=window.getComputedStyle(safeProbe);
  return {top:parseFloat(style.paddingTop)||0,left:parseFloat(style.paddingLeft)||0,
    right:parseFloat(style.paddingRight)||0,bottom:parseFloat(style.paddingBottom)||0};
}

function create() {
  var canvasEl = null;

  var capabilities = {
    canvas: true,
    offscreenCanvas: true,
    image: typeof Image === 'function',
    touch: true,
    login: false,
    request: typeof fetch === 'function',
    audio: typeof Audio === 'function',
    rewardedAd: false,
    bannerAd: false,
    interstitialAd: false,
    share: true,
    shareMenu: false,
    vibrate: !!(typeof navigator !== 'undefined' && navigator.vibrate),
    frameRate: false,
    clipboard: !!(typeof navigator !== 'undefined' && navigator.clipboard),
    menuButton: false,
    resize: true,
    exit: false,
    storage: true
  };

  function now() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  function ensureCanvas() {
    if (canvasEl) return canvasEl;
    canvasEl = document.createElement('canvas');
    canvasEl.style.display = 'block';
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    canvasEl.style.touchAction = 'none';
    document.body.style.margin = '0';
    document.body.style.background = '#082D31';
    document.body.appendChild(canvasEl);
    return canvasEl;
  }

  function canvas() {
    return ensureCanvas();
  }

  function screen() {
    var width = window.innerWidth || 375;
    var height = window.innerHeight || 667;
    return {
      width: width,
      height: height,
      dpr: window.devicePixelRatio || 1,
      insets: safeInsets(),
      statusBarHeight: 0,
      menu: null,
      platform: 'h5',
      system: navigator.userAgent || '',
      brand: '',
      model: 'browser'
    };
  }

  /* 统一指针/触摸为共享的事件结构 SPEC-R7.1 */
  function toEvent(e, type) {
    var point = { id: typeof e.pointerId === 'number' ? e.pointerId : 0, x: e.clientX, y: e.clientY };
    return { type: type, changed: [point], all: [point], mouse: e.pointerType === 'mouse' };
  }

  function onTouch(handler) {
    var el = ensureCanvas();
    var events = {
      pointerdown: function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        /* 拖出画布也能收到抬起。缺少指针捕获时，离开画布即取消。SPEC-R7.4 */
        if (typeof el.setPointerCapture === 'function') {
          tryCall(function () { el.setPointerCapture(e.pointerId); }, 'setPointerCapture');
        }
        handler(toEvent(e, 'start'));
      },
      pointermove: function (e) { handler(toEvent(e, 'move')); },
      pointerup: function (e) { handler(toEvent(e, e.button === 0 ? 'end' : 'cancel')); },
      pointercancel: function (e) { handler(toEvent(e, 'cancel')); },
      lostpointercapture: function (e) { handler(toEvent(e, 'cancel')); },
      pointerleave: function (e) { handler(toEvent(e, 'leave')); },
      contextmenu: function (e) { e.preventDefault(); }
    };
    var names = Object.keys(events);
    names.forEach(function (name) { el.addEventListener(name, events[name]); });
    return function () {
      names.forEach(function (name) { el.removeEventListener(name, events[name]); });
    };
  }

  function subscribeEvent(target, name, handler) {
    var wrapped = function (e) {
      try {
        handler(e);
      } catch (err) {
        if (console.warn) console.warn('[platform:h5] ' + name + ' handler', err);
      }
    };
    target.addEventListener(name, wrapped);
    return function () {
      target.removeEventListener(name, wrapped);
    };
  }

  function onShow(handler) {
    var offVisible = subscribeEvent(document, 'visibilitychange', function () {
      if (!document.hidden) handler({});
    });
    var offFocus = subscribeEvent(window, 'focus', function () { handler({}); });
    return function () {
      offVisible();
      offFocus();
    };
  }

  function onHide(handler) {
    var offVisible = subscribeEvent(document, 'visibilitychange', function () {
      if (document.hidden) handler({});
    });
    var offBlur = subscribeEvent(window, 'blur', function () { handler({}); });
    return function () {
      offVisible();
      offBlur();
    };
  }

  function onResize(handler) {
    return subscribeEvent(window, 'resize', function (e) { handler(e); });
  }

  function onError(handler) {
    var offError = subscribeEvent(window, 'error', function (e) { handler(e); });
    var offReject = subscribeEvent(window, 'unhandledrejection', function (e) { handler(e); });
    return function () {
      offError();
      offReject();
    };
  }

  var storage = {
    get: function (key) {
      try {
        var raw = window.localStorage.getItem(key);
        return raw === null ? null : JSON.parse(raw);
      } catch (err) {
        return null;
      }
    },
    set: function (key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (err) {
        return false;
      }
    },
    remove: function (key) {
      try {
        window.localStorage.removeItem(key);
        return true;
      } catch (err) {
        return false;
      }
    },
    info: function () {
      return null;
    }
  };

  function createAudio(src) {
    if (!capabilities.audio) return null;
    var el = new Audio(src);
    return {
      id: 'audio-h5',
      play: function () {
        var played = el.play();
        if (played && played.catch) played.catch(function () {});
      },
      pause: function () { el.pause(); },
      stop: function () { el.pause(); el.currentTime = 0; },
      destroy: function () { el.pause(); el.src = ''; },
      setLoop: function (loop) { el.loop = !!loop; },
      setVolume: function (volume) { el.volume = Math.max(0, Math.min(1, volume)); },
      onEnded: function (cb) { el.addEventListener('ended', cb); },
      onError: function (cb) { el.addEventListener('error', cb); },
      seek: function (time) { el.currentTime = time; }
    };
  }

  function request(options) {
    var opts = options || {};
    if (!capabilities.request) return Promise.reject(new Error('request unsupported'));
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, opts.timeout || 8000) : null;
    return fetch(opts.url, {
      method: opts.method || 'GET',
      headers: opts.header || {},
      body: opts.data && (opts.method || 'GET').toUpperCase() !== 'GET' ? JSON.stringify(opts.data) : undefined,
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      return res.text().then(function (text) {
        var data = text;
        try {
          data = JSON.parse(text);
        } catch (err) {
          /* 保留原文 */
        }
        return { statusCode: res.status, data: data, header: {} };
      });
    }).catch(function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  /* 浏览器无原生广告能力，一律降级（SPEC-R10.6） */
  function unsupportedAd() {
    return null;
  }

  function share(options) {
    var opts = options || {};
    var text = (opts.title || '') + ' ' + (opts.query ? '?' + opts.query : '');
    try {
      if (navigator.share) {
        navigator.share({ title: opts.title || '', text: text }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(text).catch(function () {});
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  return {
    name: 'h5',
    isWx: false,
    isTt: false,
    isH5: true,
    capabilities: capabilities,
    now: now,
    canvas: canvas,
    createCanvas: function () { return document.createElement('canvas'); },
    createImage: function () { return new Image(); },
    screen: screen,
    onTouch: onTouch,
    onShow: onShow,
    onHide: onHide,
    onResize: onResize,
    onError: onError,
    login: function () { return Promise.reject(new Error('login unsupported in h5')); },
    request: request,
    storage: storage,
    createAudio: createAudio,
    createRewardedVideoAd: unsupportedAd,
    createBannerAd: unsupportedAd,
    createInterstitialAd: unsupportedAd,
    share: share,
    showShareMenu: function () {
      if (console.info) console.info('[platform:h5] 分享菜单仅在小游戏环境可用');
    },
    vibrate: function () {
      if (capabilities.vibrate) navigator.vibrate(15);
    },
    setFrameRate: function () {},
    setKeepScreenOn: function () {},
    clipboardWrite: function (text) {
      if (navigator.clipboard) navigator.clipboard.writeText(String(text)).catch(function () {});
    },
    launchOptions: function () { return { scene: 0, query: {} }; },
    exit: function () { return false; },
    raf: function (cb) { return requestAnimationFrame(cb); },
    cancelRaf: function (id) { cancelAnimationFrame(id); }
  };
}

module.exports = { create: create };

};
__registry["src/platform/mock.js"] = function(module, exports, require){
'use strict';

/**
 * 测试用内存适配器：在 Node 中模拟 wx/tt，验证玩法逻辑与降级路径。
 * 不属于发布产物，但必须与 wx/tt 契约一致。SPEC-R4.5
 */

function createContextStub(calls) {
  var ctx = {
    canvas: null,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    __calls: calls
  };
  var noop = function (name) {
    return function () {
      calls.push(name);
    };
  };
  var methods = ['setTransform', 'resetTransform', 'clearRect', 'fillRect', 'strokeRect', 'beginPath',
    'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'rect', 'fill', 'stroke', 'clip', 'save', 'restore',
    'translate', 'scale', 'rotate', 'fillText', 'strokeText', 'drawImage', 'setLineDash', 'quadraticCurveTo'];
  for (var i = 0; i < methods.length; i++) ctx[methods[i]] = noop(methods[i]);
  ctx.measureText = function (text) {
    calls.push('measureText');
    return { width: String(text).length * 8 };
  };
  ctx.createLinearGradient = function () {
    calls.push('createLinearGradient');
    return { addColorStop: function () {} };
  };
  ctx.getImageData = function () {
    return { data: [] };
  };
  return ctx;
}

function createFakeAd(kind) {
  var handlers = { close: [], error: [], load: [] };
  var ad = {
    kind: kind,
    loaded: false,
    shown: 0,
    load: function () {
      ad.loaded = true;
      return Promise.resolve();
    },
    show: function () {
      ad.shown += 1;
      return Promise.resolve();
    },
    hide: function () {
      return Promise.resolve();
    },
    destroy: function () {
      handlers = { close: [], error: [], load: [] };
    },
    onClose: function (cb) { handlers.close.push(cb); },
    offClose: function (cb) {
      handlers.close = handlers.close.filter(function (fn) { return fn !== cb; });
    },
    onError: function (cb) { handlers.error.push(cb); },
    offError: function (cb) {
      handlers.error = handlers.error.filter(function (fn) { return fn !== cb; });
    },
    onLoad: function (cb) { handlers.load.push(cb); },
    offLoad: function (cb) {
      handlers.load = handlers.load.filter(function (fn) { return fn !== cb; });
    },
    /* 测试夹具：模拟看完 / 中途关闭 / 出错 */
    __close: function (isEnded) {
      handlers.close.forEach(function (cb) { cb({ isEnded: !!isEnded }); });
    },
    __error: function (err) {
      handlers.error.forEach(function (cb) { cb(err || { errCode: 1004, errMsg: 'mock ad error' }); });
    },
    __loaded: function () {
      handlers.load.forEach(function (cb) { cb({}); });
    }
  };
  return ad;
}

function create(overrides) {
  var opts = overrides || {};
  var clock = 0;
  var calls = [];
  var store = new Map();
  var touchHandler = null;
  var showHandlers = [];
  var hideHandlers = [];
  var errorHandlers = [];
  var resizeHandlers = [];
  var screenInfo = opts.screen || {
    width: 375,
    height: 667,
    dpr: 2,
    insets: { top: 20, bottom: 0, left: 0, right: 0 },
    statusBarHeight: 20,
    menu: null,
    platform: 'devtools',
    system: 'mock',
    brand: 'mock',
    model: 'mock'
  };

  var ctx = createContextStub(calls);
  var ads = [];

  function makeAd(kind) {
    if (kind === 'rewarded' && opts.rewardedAd === false) return null;
    var ad = createFakeAd(kind);
    ads.push(ad);
    return ad;
  }
  var canvasStub = {
    width: 750,
    height: 1334,
    getContext: function () { return ctx; },
    __calls: calls
  };
  ctx.canvas = canvasStub;

  function emitTouch(type, x, y) {
    if (!touchHandler) return;
    var point = { id: 0, x: x, y: y };
    touchHandler({ type: type, changed: [point], all: type === 'end' || type === 'cancel' ? [] : [point] });
  }

  var platform = {
    name: opts.name || 'mock',
    isWx: (opts.name || 'mock') === 'wx',
    isTt: (opts.name || 'mock') === 'tt',
    isH5: false,
    capabilities: {
      canvas: true,
      offscreenCanvas: true,
      image: true,
      touch: true,
      login: opts.login !== false,
      request: true,
      audio: true,
      rewardedAd: opts.rewardedAd !== false,
      bannerAd: true,
      interstitialAd: true,
      share: true,
      shareMenu: true,
      vibrate: true,
      frameRate: true,
      clipboard: true,
      menuButton: false,
      resize: true,
      exit: true,
      storage: true
    },
    now: function () { return clock; },
    canvas: function () { return canvasStub; },
    createCanvas: function () { return canvasStub; },
    createImage: function () { return { width: 0, height: 0, src: '' }; },
    screen: function () { return screenInfo; },
    onTouch: function (handler) {
      calls.push('onTouch');
      touchHandler = handler;
      return function () { touchHandler = null; };
    },
    onShow: function (handler) { showHandlers.push(handler); return function () {}; },
    onHide: function (handler) { hideHandlers.push(handler); return function () {}; },
    onResize: function (handler) { resizeHandlers.push(handler); return function () {}; },
    onError: function (handler) { errorHandlers.push(handler); return function () {}; },
    login: function () {
      calls.push('login');
      if (opts.login === false) return Promise.reject(new Error('login disabled'));
      return Promise.resolve({ code: 'mock-code-' + clock, anonymousCode: '', isLogin: false });
    },
    request: function (options) {
      calls.push('request:' + options.url);
      if (opts.failRequest) return Promise.reject(new Error('mock network down'));
      return Promise.resolve({ statusCode: 200, data: { ok: true }, header: {} });
    },
    storage: {
      get: function (key) { return store.has(key) ? store.get(key) : null; },
      set: function (key, value) { store.set(key, value); return true; },
      remove: function (key) { store.delete(key); return true; },
      info: function () { return { currentSize: store.size, limitSize: 10240 }; },
      __dump: function () { return store; }
    },
    createAudio: function () {      calls.push('createAudio');
      var handle = {
        id: 'mock-audio',
        played: 0,
        play: function () { handle.played += 1; },
        pause: function () {},
        stop: function () {},
        destroy: function () {},
        setLoop: function () {},
        setVolume: function () {},
        onEnded: function () {},
        onError: function () {},
        seek: function () {}
      };
      return handle;
    },
    createRewardedVideoAd: function () { return makeAd('rewarded'); },
    createBannerAd: function () { return makeAd('banner'); },
    createInterstitialAd: function () { return makeAd('interstitial'); },
    share: function (payload) {
      calls.push('share:' + (payload && payload.title));
      return true;
    },
    showShareMenu: function (shareOpts) {
      calls.push('showShareMenu');
      if (shareOpts && typeof shareOpts.onShare === 'function') shareOpts.onShare();
    },
    vibrate: function () { calls.push('vibrate'); },
    setFrameRate: function (fps) { calls.push('setFrameRate:' + fps); },
    setKeepScreenOn: function () { calls.push('setKeepScreenOn'); },
    clipboardWrite: function () { calls.push('clipboard'); },
    launchOptions: function () { return { scene: 1001, query: { from: 'mock' } }; },
    exit: function () { calls.push('exit'); return true; },
    raf: function (cb) { return setTimeout(function () { cb(clock); }, 16); },
    cancelRaf: function (id) { clearTimeout(id); },

    /* ---- 测试夹具 ---- */
    __calls: calls,
    __store: store,
    __ads: ads,
    __ctx: ctx,
    __touch: emitTouch,
    __advance: function (ms) { clock += ms; },
    __show: function () { for (var i = 0; i < showHandlers.length; i++) showHandlers[i]({}); },
    __hide: function () { for (var i = 0; i < hideHandlers.length; i++) hideHandlers[i]({}); },
    __resize: function () { for (var i = 0; i < resizeHandlers.length; i++) resizeHandlers[i]({}); },
    __error: function (err) { for (var i = 0; i < errorHandlers.length; i++) errorHandlers[i](err); },
    __setScreen: function (next) { screenInfo = next; }
  };

  return platform;
}

module.exports = { create: create };

};
__registry["src/core/loop.js"] = function(module, exports, require){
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

};
__registry["src/config-data.js"] = function(module, exports, require){
'use strict';

/* 自动生成：由 tools/build.mjs 从 config/*.json 渲染，请勿手改。改配置请改 JSON 后重新 build。 */

module.exports = {
  "gameBase": {
    "deviceOrientation": "landscape",
    "showStatusBar": false,
    "networkTimeout": {
      "request": 8000,
      "connectSocket": 8000,
      "uploadFile": 15000,
      "downloadFile": 15000
    }
  },
  "platform": {
    "wx": {
      "game": {},
      "projectConfig": {
        "appid": "",
        "compileType": "game",
        "projectname": "起飞吧！机长",
        "description": "起飞吧！机长 · 飞机棋（微信）",
        "setting": {
          "urlCheck": true,
          "es6": true,
          "postcss": false,
          "minified": true
        }
      }
    },
    "tt": {
      "game": {},
      "projectConfig": {
        "appid": "",
        "compileType": "game",
        "projectname": "起飞吧！机长",
        "description": "起飞吧！机长 · 飞机棋（抖音）",
        "setting": {
          "urlCheck": true,
          "es6": true,
          "minified": true
        }
      }
    }
  },
  "ads": {
    "_comment": "广告位 ID 唯一来源（SPEC-R10.1）。留空表示该端未开通，服务层会返回 unconfigured 并走降级。",
    "wx": {
      "rewarded": "",
      "banner": "",
      "interstitial": ""
    },
    "tt": {
      "rewarded": "",
      "banner": "",
      "interstitial": ""
    }
  },
  "share": {
    "_comment": "分享文案与素材唯一来源（SPEC-R11.1）。两端分享口径分开配置。",
    "wx": {
      "title": "起飞吧！机长",
      "imageUrl": "assets/share/wx-share.png",
      "query": "from=share"
    },
    "tt": {
      "title": "起飞吧！机长",
      "imageUrl": "assets/share/tt-share.png",
      "query": "from=share"
    },
    "h5": {
      "title": "起飞吧！机长",
      "imageUrl": "",
      "query": "from=share"
    }
  },
  "remote": {
    "_comment": "后端接入点。baseUrl 留空 = 无后端，账号服务自动降级为游客态（SPEC-R9.4）。",
    "baseUrl": "",
    "timeout": 8000,
    "retries": 2,
    "maxConcurrent": 4
  }
};

};
__registry["src/render/ui.js"] = function(module, exports, require){
'use strict';

/* 首页、棋盘与弹窗共用的按钮、文字及面板。SPEC-R5.4 R7.2 */
var draw = require("src/render/draw.js");
var art = require("src/render/icons.js");
var T = draw.THEME;
var fill = draw.fillRoundRect;
var edge = draw.strokeRoundRect;

function rect(x, y, w, h) {
  return { x: x, y: y, w: w, h: h };
}

function contains(r, x, y) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

function clicked(r, p) {
  return p && contains(r, p.x, p.y) &&
    (p.startX === undefined || contains(r, p.startX, p.startY));
}

/* 一帧只接受一个操作，长按按钮也可在原按钮内松开。 */
function action(input) {
  var taps = input.consumeTaps();
  var released = input.consumeReleases();
  if (!taps) return released && released[0];
  var tap = taps[0];
  return { x: tap.endX, y: tap.endY, startX: tap.x, startY: tap.y };
}

function interaction(input, r) {
  if (!input) return 0;
  if (input.primary.down) return clicked(r, input.primary) ? 2 : 0;
  return clicked(r, input.hover) ? 1 : 0;
}

function view(g) {
  return { c: g.app.ctx2d, input: g.input, illustrations: g.illustrations, bounds: g.viewport.bounds, paints: Object.create(null) };
}

/* 缓存只随视口/场景重建；动效通过位置和透明度实现，不创建逐帧渐变。 */
function gradient(v, key, y, h, colors) {
  if (v.paints[key]) return v.paints[key];
  if (!v.c.createLinearGradient) return colors[0];
  var paint = v.c.createLinearGradient(0, y, 0, y + h);
  for (var i = 0; i < colors.length; i++) paint.addColorStop(i / (colors.length - 1), colors[i]);
  v.paints[key] = paint;
  return paint;
}

function label(c, str, x, y, size, color, weight, align, outline, thickness) {
  c.font = draw.fontOf(size, weight || 'bold');
  c.textAlign = align || 'center';
  c.textBaseline = 'middle';
  if (outline && c.strokeText) {
    c.strokeStyle = outline;
    c.lineJoin = 'round';
    c.lineWidth = thickness || 5;
    c.strokeText(String(str), x, y);
  }
  c.fillStyle = color || T.text;
  c.fillText(String(str), x, y);
}

var gold='#E8BC75', cream='#FFF1D1';

function display(c,text,x,y,size,color,align) {
  c.font='bold '+size+'px "STZhongsong", "Songti SC", "SimSun", Georgia, serif';
  c.textAlign=align || 'center';
  c.textBaseline='middle';
  c.fillStyle=color;
  c.fillText(text,x,y);
}

// 徽章两翼及短金线
function wings(c,x,y,gap,size,color) {
  for (var side=-1;side<=1;side+=2) {
    c.save();
    c.translate(x+side*gap,y);
    c.scale(side*size,size);
    for (var i=0;i<3;i++) {
      var end=70-i*14;
      art.polygon(c,0,i*12-14,1,[0,0,end,0,end-7,7,4,7],color || gold);
    }
    c.restore();
  }
}

function panel(c,x,y,w,h) {
  fill(c,x,y+9,w,h,25,'rgba(0,12,18,.45)');
  fill(c,x,y+4,w,h,25,'#9A6637');
  fill(c,x,y,w,h,25,T.panel);
  edge(c,x+2,y+2,w-4,h-4,24,'#E9BB6B',3);
  edge(c,x+9,y+9,w-18,h-18,17,'#B8874B',1.7);
  for (var i=0;i<4;i++) {
    var a=x+(i%2 ? w-16 : 16), b=y+(i<2 ? 16 : h-16);
    art.spark(c,a,b,6,'#B78042');
  }
}

var RED=['#E85B37','#C33D26','#A6261A'];
var GREEN=['#226161','#124B4D','#0B3439'];
var MUTED=['#506862','#304F4E'];
function button(v,r,text,kind,icon,locked) {
  var c=v.c, primary=kind==='main', off=kind==='off';
  var state=locked ? 0 : interaction(v.input,r);
  var x=r.x, w=r.w, h=r.h, mid=x+w/2;
  var y=r.y+(state===2 ? 5 : state===1 ? -3 : 0);
  var depth=state===2 ? 1 : 6;
  var color=off ? '#CFD6C8' : cream;
  var radius=!text ? h/2 : 15;
  var paint=gradient(v,kind+r.y+'-'+h,r.y,h,primary ? RED : off ? MUTED : GREEN);
  fill(c,x,y+depth+3,w,h,radius,'rgba(0,12,16,.38)');
  fill(c,x,y+depth,w,h,radius,primary ? '#64201D' : '#091F24');
  fill(c,x,y,w,h,radius,paint);
  edge(c,x+1,y+1,w-2,h-2,radius,state ? '#FFF3BC' : off ? '#819588' : gold,primary ? 4 : 2.6);
  if (text) {
    edge(c,x+7,y+7,w-14,h-14,radius-5,primary ? '#FFB06C' : '#518076',1.6);
    var size=primary ? (h>=110 ? 51 : 43) : kind==='blue' ? 38 : w<215 ? 28 : w<300 ? 30 : 33;
    var center=mid+(icon ? size*.64 : 0);
    if (primary) {
      display(c,text,center,y+h/2+4,size,'#821F17');
      display(c,text,center,y+h/2,size,color);
      art.spark(c,x+33,y+h/2,8,gold);
      art.spark(c,x+w-33,y+h/2,8,gold);
    } else label(c,text,center,y+h/2,size,color);
    if (icon) art.icon(c,icon,center-size*(text.length/2+.87),y+h/2,size*.92,primary ? cream : gold);
  } else if (icon) art.icon(c,icon,mid,y+h/2,42,off ? color : gold);
}

function modal(v, r, time) {
  var c = v.c, b = v.bounds;
  var t = Math.min(1, time / 175);
  c.fillStyle = 'rgba(0,16,17,' + (t * .72).toFixed(3) + ')';
  c.fillRect(b.x, b.y, b.w, b.h);
  c.save();
  if (t < 1 && c.translate) c.translate(0, 36 * (1-t) * (1-t));
  panel(c, r.x, r.y, r.w, r.h, 48);
}

function heading(c, title, y) {
  wings(c,375,y,title.length*24+19,.59,'#B58240');
  display(c,title,375,y,48,T.text);
}

function formatTime(ms) {
  var total = Math.max(0, Math.round(ms / 1000));
  var m = Math.floor(total / 60);
  var s = total % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

module.exports = {
  rect: rect, contains: contains, clicked: clicked, action: action, interaction: interaction,
  view: view, gradient: gradient, label: label, panel: panel, button: button, modal: modal,
  display: display, wings: wings, heading: heading, formatTime: formatTime
};

};
__registry["src/render/icons.js"] = function(module, exports, require){
'use strict';

/* 原生 Canvas 图标，尺寸按外接框指定，避免各平台 emoji 字形差异。 */
var draw = require("src/render/draw.js");
var round = draw.fillRoundRect;

function disk(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fillStyle = color;
  c.fill();
}

function line(c, x, y, tx, ty, width, color) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(tx, ty);
  c.lineWidth = width;
  c.lineCap = 'round';
  c.strokeStyle = color;
  c.stroke();
}

function polygon(c, x, y, scale, points, fill, stroke, width) {
  c.beginPath();
  c.moveTo(x + points[0] * scale, y + points[1] * scale);
  for (var i = 2; i < points.length; i += 2) {
    c.lineTo(x + points[i] * scale, y + points[i + 1] * scale);
  }
  c.closePath();
  c.lineJoin = 'round';
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

var SPARK = [0,-1, .28,-.29, 1,0, .28,.29, 0,1, -.28,.29, -1,0, -.28,-.29];
var STAR = [0,-1, .34,-.36, 1,-.24, .52,.26, .64,.94, 0,.61, -.64,.94, -.52,.26, -1,-.24, -.34,-.36];
var PLANE = [0,-10, 1.5,-8, 1.5,-3, 9,1, 9,3, 1.5,1.4, 1.3,6, 4,8, 4,9, 0,8.4, -4,9, -4,8, -1.3,6, -1.5,1.4, -9,3, -9,1, -1.5,-3, -1.5,-8];
var PLAY = [-6,-9, 9,0, -6,9];
var SPEAKER = [-9,-3, -5,-3, 0,-8, 0,8, -5,3, -9,3];
var CUP = [-6,-7, 6,-7, 5,0, 3,3, 0,4, -3,3, -5,0];
var BOOK = [-9,-7, -4,-7, 0,-5, 4,-7, 9,-7, 9,6, 4,6, 0,8, -4,6, -9,6];

function spark(c, x, y, r, color, border) {
  polygon(c, x, y, r, SPARK, color, border, r * 0.14);
}

function star(c, x, y, r) {
  polygon(c, x, y + r * .12, r, STAR, '#E77B29', '#D16D31', r * .16);
  polygon(c, x, y, r, STAR, '#FFD040', '#FFF8C6', r * .12);
  disk(c, x - r * .22, y - r * .21, r * .14, '#FFF');
}

function icon(c, name, x, y, size, color) {
  var k = size / 20;
  var fg = color || draw.THEME.text;
  function bar(a, b, d, e, w, col) {
    line(c, x + a*k, y + b*k, x + d*k, y + e*k, w*k, col || fg);
  }
  function box(a, b, w, h, r, col) {
    round(c, x + a*k, y + b*k, w*k, h*k, r*k, col || fg);
  }
  if (name === 'back') {
    bar(4,-8,-5,0,3.4);
    bar(-5,0,4,8,3.4);
  } else if (name === 'grid') {
    box(-9,-9,8,8,2);
    box(-9,1,8,8,2);
    box(1,1,8,8,2);
    box(1,-9,8,8,2,'#FFAE20');
  } else if (name === 'plane') {
    polygon(c, x, y, k, PLANE, fg, fg, 1.4*k);
  } else if (name === 'play') {
    polygon(c, x, y, .85*k, PLAY, fg, fg, 2.6*k);
  } else if (name === 'pause') {
    box(-7,-8,5,16,2);
    box(2,-8,5,16,2);
  } else if (name === 'close') {
    bar(-6,-6,6,6,3);
    bar(6,-6,-6,6,3);
  } else if (name === 'clock') {
    disk(c, x, y, 9*k, fg);
    disk(c, x, y, 6.5*k, '#FFF');
    bar(0,-4,0,.3,1.9);
    bar(0,.3,3,2,1.9);
  } else if (name === 'cup') {
    draw.strokeRoundRect(c, x - 9*k, y - 6*k, 18*k, 7*k, 3*k, '#E99016', 2*k);
    bar(0,3,0,8,3,'#E99016');
    box(-5,7,10,2.8,1,'#C36A22');
    polygon(c, x, y, k, CUP, '#FFBB28', '#E99016', 1.3*k);
    box(-7,-9,14,2.5,1,'#FFD455');
    spark(c,x,y-2*k,3.6*k,'#FFFDE6');
  } else if (name === 'target') {
    c.beginPath();
    c.arc(x,y,8*k,0,Math.PI*2);
    c.strokeStyle = fg;
    c.lineWidth = 2*k;
    c.stroke();
    disk(c,x,y,3.3*k,fg);
    bar(0,0,8,-8,1.6);
    bar(5,-8,5,-5,1.8);
    bar(5,-5,8,-5,1.8);
  } else if (name === 'book') {
    polygon(c, x, y, k, BOOK, '#154849', fg, 1.8*k);
    bar(0,-5,0,7,1.8);
    bar(-6,-3,-3,-2,1.4);
    bar(3,-2,6,-3,1.4);
    bar(-6,1,-3,2,1.4);
    bar(3,2,6,1,1.4);
  } else if (name === 'sound' || name === 'muted') {
    polygon(c, x, y, k, SPEAKER, fg, fg, 1.5*k);
    if (name === 'muted') {
      bar(4,-3,9,3,2.2);
      bar(9,-3,4,3,2.2);
    } else {
      for (var j = 0; j < 2; j++) {
        c.beginPath();
        c.arc(x, y, (4 + j*4.4)*k, -.88, .88);
        c.lineCap = 'round';
        c.strokeStyle = fg;
        c.lineWidth = 2*k;
        c.stroke();
      }
    }
  } else if (name === 'vibrate' || name === 'still') {
    draw.strokeRoundRect(c, x-5*k, y-8*k, 10*k, 16*k, 2*k, fg, 2*k);
    disk(c, x, y+5*k, k, fg);
    if (name === 'still') bar(-8,-8,8,8,2.3);
    else {
      bar(-9,-3,-9,3,2);
      bar(9,-3,9,3,2);
    }
  }
}

module.exports = { disk: disk, line: line, polygon: polygon, spark: spark, star: star, icon: icon };

};
__registry["src/render/draw.js"] = function(module, exports, require){
'use strict';

/**
 * 纯绘制工具（无状态、无平台依赖）。SPEC-R2.4 R5.4
 * 不创建任何每帧新对象；渐变等昂贵对象由场景自行缓存。
 */

var THEME = {
  bg: '#072C33',
  panel: '#FFF2D5',
  panelEdge: '#B88542',
  text: '#103537',
  sub: '#46605B',
  accent: '#CE452D',
  accentDeep: '#A32E23',
  accentSoft: '#F6D9B7',
  blue: '#126263',
  ice: '#D6E3CE',
  ok: '#09665C',
  warn: '#FFB427',
  danger: '#A32E23'
};

function pathRoundRect(ctx, x, y, w, h, r) {
  var radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, w, h, r, fill) {
  pathRoundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRoundRect(ctx, x, y, w, h, r, stroke, lineWidth) {
  pathRoundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth || 2;
  ctx.stroke();
}

/* 字体只列确定存在的系统字族：-apple-system 这类专有 token 在部分端会被整串判无效 */
var FONT_STACK = '"PingFang SC", "Microsoft YaHei", "Helvetica Neue", sans-serif';

function fontOf(size, weight) {
  return (weight || 'normal') + ' ' + (size || 30) + 'px ' + FONT_STACK;
}

/**
 * 先设字体再量宽：measureText 用的是当前 ctx.font，量之前必须切到目标字号。
 */
function textWidth(ctx, content, size, weight) {
  ctx.font = fontOf(size, weight);
  return ctx.measureText(String(content)).width;
}

function text(ctx, content, x, y, options) {
  var opts = options || {};
  var size = opts.size || 30;
  ctx.font = fontOf(size, opts.weight);
  ctx.fillStyle = opts.color || THEME.text;
  ctx.textAlign = opts.align || 'left';
  ctx.textBaseline = opts.baseline || 'middle';
  ctx.fillText(String(content), x, y);
}

function badge(ctx, label, x, y, options) {
  var opts = options || {};
  var size = opts.size || 22;
  var padX = 18;
  var h = size + 20;
  var width = textWidth(ctx, label, size) + padX * 2;
  fillRoundRect(ctx, x, y, width, h, h / 2, opts.fill || 'rgba(62,166,255,0.14)');
  text(ctx, label, x + width / 2, y + h / 2, { size: size, color: opts.color || THEME.accent, align: 'center' });
  return width;
}

module.exports = {
  THEME: THEME,
  fontOf: fontOf,
  pathRoundRect: pathRoundRect,
  fillRoundRect: fillRoundRect,
  strokeRoundRect: strokeRoundRect,
  text: text,
  textWidth: textWidth,
  badge: badge
};

};
__registry["src/render/home-hand.js"] = function(module, exports, require){
'use strict';

var draw=require("src/render/draw.js");
var art=require("src/render/icons.js");
var stamps=require("src/render/card-view.js");
var cards=require("src/scenes/cards.js").list;
var tones=['#087D78','#B53E26','#265787','#713261'];
var gold='#FFCF74';
var period=3000;
var spread=620, hold=960, close=310;
var ready=spread+hold+close;

function smooth(t) {
  t=Math.max(0,Math.min(1,t));
  return t*t*t*(10+t*(6*t-15));
}

function layout(vp,seat) {
  var k=Math.min(1.56,(vp.playWidth-825)/855);
  var y=seat-240;
  return {x:375-380*k,y:y-173*k,w:760*k,h:385*k,scale:k,cy:y};
}

function card(v,i,shine) {
  var c=v.c, tone=tones[i], item=cards[i];
  c.save();
  draw.fillRoundRect(c,-104,-126,220,266,19,'rgba(8,6,15,.43)');
  draw.fillRoundRect(c,-108,-129,216,264,16,'#703318');
  draw.fillRoundRect(c,-108,-133,216,264,16,'#FFEDC6');
  draw.strokeRoundRect(c,-107,-132,214,262,16,gold,3);
  draw.strokeRoundRect(c,-100,-125,200,248,11,tone,3);
  // 只露出插画左上角的专属徽章，保留整幅道具牌面。
  c.save();
  if (c.clip) {
    draw.pathRoundRect(c,-94,-118,188,234,9);
    c.clip();
    stamps.portrait(v,i,-132,-118,264,234,false);
  } else stamps.portrait(v,i,-94,-118,188,234,false);
  c.restore();
  art.disk(c,-71,-90,33,gold);
  art.disk(c,-71,-90,29,tone);
  stamps.emblem(c,item.id,-71,-90,.68,tone);
  if (shine>0 && shine<1 && c.clip) {
    draw.pathRoundRect(c,-106,-131,212,260,15);
    c.clip();
    var dx=-146+shine*418;
    art.polygon(c,dx,-134,1,[0,0,34,0,-60,270,-94,270],'rgba(255,251,210,.27)');
    art.polygon(c,dx+44,-134,1,[0,0,7,0,-87,270,-94,270],'rgba(255,255,255,.38)');
  }
  c.restore();
}

function render(v,box,time) {
  var ms=time%period;
  var fan=smooth(ms/spread)-smooth((ms-spread-hold)/close);
  var c=v.c;
  c.save();
  c.translate(375,box.cy-28*fan);
  var scale=box.scale*(1+.12*(1-fan));
  c.scale(scale,scale);
  // 绕同一个虚拟握点旋转，始终保持牌序。展开、收牌和循环接缝都以零速度衔接。
  var radius=514;
  c.translate(0,radius);
  for (var i=0;i<cards.length;i++) {
    var angle=(i-1.5)*(.119+.173*fan);
    c.save();
    c.rotate(angle);
    c.translate(0,-radius);
    card(v,i,(ms-spread-70-i*120)/410);
    c.restore();
  }
  c.restore();
}

module.exports={layout:layout,render:render,period:period,ready:ready};

};
__registry["src/render/duel.js"] = function(module, exports, require){
'use strict';

var actors=require("src/render/aviators.js");
var ui=require("src/render/ui.js");
var draw=require("src/render/draw.js");
var art=require("src/render/icons.js");
var table=require("src/render/table.js");
var fill=draw.fillRoundRect, edge=draw.strokeRoundRect;
var cream='#FFEDC8', brass='#E3AE60', dark='#161820';

function init(g,l) {
  if (!g.aviators) g.aviators=[actors.create(g),actors.create(g)];
  l.actors=g.aviators;
  return l;
}

function room(v,l,s) {
  var c=v.c, b=v.bounds, img=v.illustrations && v.illustrations.cabin;
  var y=l.seat;
  c.fillStyle='#062727';
  c.fillRect(b.x,b.y,b.w,b.h);
  if (img && c.drawImage) {
    var h=img.height*.625;
    var top=Math.min(b.y,y-b.w*.31);
    c.drawImage(img,0,0,img.width,h,b.x,top,b.w,y-top+1);
    c.drawImage(img,0,h,img.width,img.height-h,b.x,y,b.w,b.y+b.h-y);
  }
  c.fillStyle=ui.gradient(v,'shade',b.y,y-b.y,['rgba(8,5,12,.42)','rgba(15,6,8,.04)','rgba(3,23,23,.21)']);
  c.fillRect(b.x,b.y,b.w,y-b.y);
  for (var i=0;i<22;i++) {
    var t=(i*.283+s.elapsed/6400)%1;
    var x=b.x+((i*.618)%1)*b.w+12*Math.sin(t*6);
    var a=y-(y-b.y)*t;
    c.save();
    c.globalAlpha=.66*Math.sin(t*Math.PI);
    art.disk(c,x,a,1+i%3,'#FFEAA8');
    c.restore();
  }
}

function plate(c,x,y,w,fox,active,loss) {
  var bright=fox ? '#FF9862' : '#6FF9E7';
  var panel=fox ? '#66251B' : '#07525A';
  var k=w/305;
  c.save();
  c.translate(x,y);
  c.scale(k,k);
  fill(c,-151,-23,302,58,14,'#1F1012');
  fill(c,-151,-27,302,56,14,active ? panel : '#292326');
  edge(c,-150,-26,300,54,13,active ? brass : '#936545',3);
  if (active) {
    fill(c,-69,-28,138,4,2,bright);
    art.spark(c,-126,0,10,bright);
  } else art.disk(c,-126,0,5,brass);
  ui.display(c,fox ? '红狐' : '白兔',-78,1,29,cream);
  art.line(c,-24,-14,-24,14,2,'#A8855C');
  for (var j=0;j<3;j++) art.icon(c,'plane',12+49*j,0,34,j<3-loss ? bright : '#75524B');
  c.restore();
}

function pilot(v,s,l,fox,aim,active) {
  var c=v.c, idx=fox ? 1 : 0, tgt=l.actors[idx], ms=s.elapsed;
  var x=375+(fox ? 1 : -1)*l.distance;
  var width=l.actorWidth, height=width*368/336;
  var shot=fox ? s.lastPlayer : s.lastAi;
  var shock=shot && shot.state!=='miss' ? Math.max(0,1-(1600-shot.ttl)/420) : 0;
  var tick=Math.floor((ms+idx*53)/(aim || shock ? 50 : 106));
  var key=(aim ? Math.round(aim.x*3)+','+Math.round(aim.y*3) : '-')+':'+tick;
  var fallback=v.illustrations && v.illustrations.duel;
  var seat=l.seat;
  var left=x-width/2, top=seat-height;
  if (tgt && tgt.key!==key) {
    actors.pose(tgt,fox,ms,aim,shock);
    tgt.key=key;
  }
  c.save();
  c.translate(x,seat);
  c.scale(1,.14);
  art.disk(c,0,0,width*.52,'rgba(15,6,12,.46)');
  c.restore();
  if (tgt) c.drawImage(tgt.canvas,left,top,width,height);
  else if (fallback && c.drawImage) {
    var sw=fallback.width/2;
    c.drawImage(fallback,idx*sw,0,sw,fallback.height,left,top,width,height);
  }
  if (s.match) {
    var data=fox ? s.match.enemy : s.match.player;
    plate(c,x,seat+14,l.plate,fox,active,data.destroyed);
  }
  var tip=tgt ? tgt.tip : [fox ? 38 : 298,275];
  return {x:left+tip[0]*width/336,y:top+tip[1]*height/368};
}

function stage(v,s,l,track,aim) {
  room(v,l,s);
  var a=pilot(v,s,l,false,aim,s.phase==='player');
  var b=pilot(v,s,l,true,track && !track.fired && track.p,s.phase==='ai');
  return track ? b : a;
}

// 指示笔光点只跟随已展示的候选位置，不提前显示最终选择。
function pointer(c,b,tip,p,enemy,time) {
  var end=table.center(b,p), dx=end.x-tip.x, dy=end.y-tip.y;
  var tone=enemy ? '#FF5031' : '#64FEEB';
  c.save();
  c.globalAlpha=.2;
  art.line(c,tip.x,tip.y,end.x,end.y,9,tone);
  c.globalAlpha=.83;
  art.line(c,tip.x,tip.y,end.x,end.y,2.6,tone);
  for (var i=0;i<3;i++) {
    var f=(i/3+time/860)%1;
    art.disk(c,tip.x+dx*f,tip.y+dy*f,3,cream);
  }
  c.globalAlpha=.24;
  art.disk(c,tip.x,tip.y,19,tone);
  c.globalAlpha=1;
  art.spark(c,tip.x,tip.y,12,cream);
  c.restore();
}

function header(v,s,l,review,guard,track) {
  var c=v.c, y=l.top+43, ai=s.phase==='ai';
  var text=review ? '对局复盘' : s.over ? '对局结束' : track ? track.fired ? '红狐落子' : '红狐选点' :
    ai ? '行动结算' : guard ? '部署护航' : '你的回合';
  var r=review ? l.back : l.pause;
  if (review) {
    fill(c,r.x,r.y,r.w,r.h,16,dark);
    ui.label(c,'返回结算',r.x+r.w/2,r.y+r.h/2,28,cream);
  } else {
    var px=r.x+r.w/2, py=r.y+r.h/2;
    art.disk(c,px,py+3,34,'#28171A');
    art.disk(c,px,py,34,brass);
    art.disk(c,px,py,30,ui.interaction(v.input,r) ? '#30605D' : dark);
    art.icon(c,'pause',px,py,32,cream);
  }
  c.save();
  c.translate(375,y);
  var k=l.wide ? 1.32 : .9;
  c.scale(k,k);
  fill(c,-113,-34,226,118,26,'rgba(26,12,13,.85)');
  edge(c,-111,-32,222,114,24,brass,2);
  ui.display(c,text,0,7,40,cream);
  var msg=review ? '战局回顾' : guard || track ? '我方空域' : '敌方空域';
  ui.label(c,msg,0,54,25,guard || track ? '#98EDDE' : '#FFB278');
  if (ai) fill(c,-80,79,160*(1-s.aiTimer/s.aiDuration),5,2,brass);
  c.restore();
  var clockX=l.wide ? 375+l.distance : 375;
  if (!l.wide) y+=117;
  fill(c,clockX-63,y-22,126,45,22,'rgba(20,11,14,.84)');
  ui.label(c,ui.formatTime(s.elapsed),clockX,y,27,cream);
}

function lobby(v,l,time,boost,fox) {
  var s={elapsed:time};
  var aim=boost ? {x:fox ? 1 : 8,y:4} : null;
  room(v,l,s);
  pilot(v,s,l,false,!fox && aim,true);
  pilot(v,s,l,true,fox && aim,true);
  var c=v.c, r=v.bounds;
  c.fillStyle='#6B361C';
  c.fillRect(r.x,l.seat-3,r.w,12);
  c.fillStyle='#E8A054';
  c.fillRect(r.x,l.seat-3,r.w,2);
  c.fillStyle='#2B1718';
  c.fillRect(r.x,l.seat+6,r.w,7);
}

module.exports={lobby:lobby,init:init,stage:stage,header:header,pointer:pointer};

};
__registry["src/render/flight-title.js"] = function(module, exports, require){
'use strict';

var art=require("src/render/icons.js");
var ui=require("src/render/ui.js");
var navy='#122734', shadow='#321A19', gold='#FFC569', ivory='#FFF4CC', red='#CF3C22';

// 两侧的翼梁与旋转桨毂采用相同的局部坐标，机翼缩短时不压缩字标。
function wing(c,side,time) {
  c.save();
  c.scale(side,1);
  c.translate(374,0);
  var outline=[0,-49,293,-108,263,-47,236,-39,215,2,184,9,163,42,0,76];
  art.polygon(c,0,9,1,outline,shadow,shadow,11);
  art.polygon(c,0,0,1,outline,navy,gold,6);
  for (var i=0;i<3;i++) {
    var y=-33+i*38, length=271-i*50, tip=y-length*.204;
    art.polygon(c,0,0,1,[0,y,length,tip,length-14,tip+29,0,y+26],i===0 ? ivory : gold);
    art.line(c,0,y,length,tip,4,ivory);
    art.polygon(c,0,0,1,[length-52,tip+11,length-25,tip+5,length-39,tip+34,length-66,tip+40],red);
  }
  c.translate(88,0);
  art.disk(c,0,7,61,shadow);
  art.disk(c,0,0,61,gold);
  art.disk(c,0,0,55,navy);
  art.disk(c,0,0,46,'#365567');
  c.save();
  c.rotate(time*.00145+.46);
  for (var j=0;j<3;j++) {
    c.rotate(2*Math.PI/3);
    art.polygon(c,0,0,1,[-7,-10,-12,-40,-6,-76,4,-88,12,-84,14,-62,6,-13],ivory,shadow,3);
    art.polygon(c,0,0,1,[-7,-70,-2,-81,5,-86,11,-81,12,-68],red);
  }
  c.restore();
  art.disk(c,0,0,23,shadow);
  art.disk(c,0,-2,20,gold);
  art.disk(c,0,-2,14,red);
  art.disk(c,-4,-7,5,ivory);
  c.restore();
}

function render(v,l,time) {
  var c=v.c, title=v.illustrations && v.illustrations.title;
  c.save();
  c.translate(375,l.titleY);
  c.scale(.96,.94);
  wing(c,-1,time);
  wing(c,1,time);
  var body=[-416,-70,-388,-96,-100,-108,0,-132,100,-108,388,-96,416,-70,
    400,60,366,86,100,97,0,127,-100,97,-366,86,-400,60];
  art.polygon(c,0,10,1,body,shadow,shadow,13);
  art.polygon(c,0,0,1,body,'#A4642A',ivory,6);
  art.polygon(c,0,-1,.976,body,navy,gold,5);
  art.polygon(c,0,-2,.941,body,'#103C44','#54837B',3);
  for (var side=-1;side<=1;side+=2) {
    c.save();
    c.scale(side,1);
    for (var i=0;i<8;i++) {
      var x=74+36*i;
      art.line(c,x,81-x*.045,x+20,80-x*.045,3,gold);
    }
    art.line(c,45,-88,324,-78,3,gold);
    art.disk(c,381,-67,6,gold);
    art.disk(c,368,57,5,gold);
    c.restore();
  }
  art.star(c,0,-97,22);
  art.disk(c,0,91,34,shadow);
  art.disk(c,0,88,32,gold);
  art.disk(c,0,88,27,red);
  art.icon(c,'plane',0,87,43,ivory);
  if (title && c.drawImage) c.drawImage(title,-428,-106,896,199);
  else ui.label(c,'起飞吧！机长',0,-3,100,ivory,'bold','center',shadow,8);
  c.restore();
}
module.exports=render;

};
__registry["src/scenes/controls.js"] = function(module, exports, require){
'use strict';

var ui = require("src/render/ui.js");
var fill = require("src/render/draw.js").fillRoundRect;

/* 未提供短震动的设备不显示空开关。SPEC-R4.1 R8.4 */
function settingsLayout(g, layout, y, manual) {
  var sound = g.platform.capabilities.audio;
  var vibration = g.platform.capabilities.vibrate;
  var left = manual ? 54 : 94;
  var right = 750-left;
  layout.sound = sound ? ui.rect(left,y,94,94) : null;
  layout.vibration = vibration ? ui.rect(right-94,y,94,94) : null;
  if (sound) left += 112;
  if (vibration) right -= 112;
  if (manual) {
    layout.placement = ui.rect(left,y,(right-left-18)/2,94);
    left += layout.placement.w+18;
  }
  layout.rules = ui.rect(left,y,right-left,94);
}

function settings(g,v,l,locked) {
  var muted = g.audio.muted;
  var buzz = g.save.data.vibration;
  if (l.sound) ui.button(v,l.sound,'',muted ? 'off' : 'light',muted ? 'muted' : 'sound',locked);
  if (l.placement) ui.button(v,l.placement,'手动布阵','light','grid',locked);
  ui.button(v,l.rules,'玩法说明','light','book',locked);
  if (l.vibration) ui.button(v,l.vibration,'',buzz ? 'light' : 'off',buzz ? 'vibrate' : 'still',locked);
}

function toggle(g,l,p) {
  if (l.sound && ui.clicked(l.sound,p)) {
    g.audio.setMuted(!g.audio.muted);
    g.save.patch({ muted: g.audio.muted });
    g.audio.cue('tap');
    return g.audio.muted ? '音效已关闭' : '音效已开启';
  }
  if (l.vibration && ui.clicked(l.vibration,p)) {
    var enabled = !g.save.data.vibration;
    g.save.patch({ vibration: enabled });
    if (enabled) vibrate(g,'light');
    g.audio.cue('tap');
    return enabled ? '振动已开启' : '振动已关闭';
  }
  return '';
}

function vibrate(g, kind) {
  if (g.platform.capabilities.vibrate && g.save.data.vibration) g.platform.vibrate(kind);
}

function toast(c, text, y, ttl) {
  if (ttl <= 0) return;
  c.globalAlpha = Math.min(1, ttl/170);
  fill(c,249,y-31,252,62,31,'#145554');
  ui.label(c,text,375,y,26,'#FFF');
  c.globalAlpha = 1;
}

module.exports = { settingsLayout: settingsLayout, settings: settings, toggle: toggle, vibrate: vibrate, toast: toast };

};
__registry["src/scenes/guide.js"] = function(module, exports, require){
'use strict';

/* 不触碰真实棋局的可交互示范。机型与随机布阵使用同一几何。 */
var ui = require("src/render/ui.js");
var board = require("src/render/board.js");
var draw = require("src/render/draw.js");
var art = require("src/render/icons.js");
var model = require("src/scenes/airplane-model.js");
var cards = require("src/scenes/cards.js").list;
var stamps = require("src/render/card-view.js");
var T = draw.THEME;
var NOSE = model.index(2,0);
var SHAPE = model.shape(2,0,1);
var CELL = 79;
var GRID = ui.rect(375-2.5*CELL,327,5*CELL,4*CELL);
var HINT = ['试试点一下蓝色机头','击中机头！整架飞机都会亮起','击中机身！继续找机头','未中，换一格再试试'];
var CUES = ['tap','destroy','hit','miss'];

function layout(l) {
  l.panel = ui.rect(48,150,654,1034);
  l.close = ui.rect(386,1034,253,100);
  l.guideTab = ui.rect(111,1034,253,100);
  l.dismiss = ui.rect(598,169,88,88);
  l.practice = GRID;
}

function open() {
  return { time: 0, selected: -1, status: 0, ttl: 0 };
}

function index(x,y) {
  return model.index(Math.floor((x-GRID.x)/CELL),Math.floor((y-GRID.y)/CELL));
}

function update(s,l,dt,g,p) {
  s.time += dt;
  s.ttl -= dt;
  if (s.ttl <= 0) s.status = 0;
  if (!p) return false;
  if (ui.clicked(l.close,p) || ui.clicked(l.dismiss,p) ||
    (!ui.contains(l.panel,p.x,p.y) && !ui.contains(l.panel,p.startX,p.startY))) {
    g.audio.cue('tap');
    return true;
  }
  if (ui.clicked(l.guideTab,p)) {
    s.showCards=!s.showCards;
    g.audio.cue('tap');
    g.input.reset();
  } else if (!s.showCards && ui.clicked(GRID,p)) {
    s.selected = index(p.x,p.y);
    s.status = s.selected === NOSE ? 1 : SHAPE.indexOf(s.selected) !== -1 ? 2 : 3;
    s.ttl = 1800;
    g.audio.cue(CUES[s.status]);
  }
  return false;
}

function demo(v,s) {
  var c = v.c;
  var pointer = v.input.primary.down ? v.input.primary : v.input.hover;
  var hovered = ui.clicked(GRID,pointer) ? index(pointer.x,pointer.y) : -1;
  for (var j=0; j<20; j++) {
    var i = model.index(j%5,Math.floor(j/5));
    var x = GRID.x + (j%5)*CELL;
    var y = GRID.y + Math.floor(j/5)*CELL;
    var occupied = SHAPE.indexOf(i) >= 0;
    var status = occupied ? (i === NOSE ? 'n' : 'p') : 'u';
    if (s.status === 1 && occupied) status = 'k';
    if (s.status === 2 && s.selected === i) status = 'h';
    if (s.status === 3 && s.selected === i) status = 'm';
    board.drawCell(c,x,y,CELL,status,i === NOSE,null,true);
    if (hovered === i) draw.strokeRoundRect(c,x+2,y+2,CELL-4,CELL-4,12,T.text,4);
  }
  art.line(c,427,363,473,363,4,T.blue);
  art.disk(c,427,363,5,T.blue);
  draw.fillRoundRect(c,469,338,98,52,22,T.blue);
  ui.label(c,'机头',518,364,26,'#FFF');
}

function rule(c,y,n,txt) {
  art.disk(c,122,y,21,T.ice);
  ui.label(c,n,122,y,25,T.blue);
  ui.label(c,txt,161,y,27,T.text,'normal','left');
}

function render(v,l,s) {
  var c = v.c;
  ui.modal(v,l.panel,s.time);
  ui.heading(c,s.showCards ? '道具卡' : '玩法说明',223);
  art.icon(c,'close',642,213,35,ui.interaction(v.input,l.dismiss) ? T.accentDeep : T.sub);
  ui.button(v,l.guideTab,s.showCards ? '基础玩法' : '道具卡','light');
  ui.button(v,l.close,'知道了','main');
  if (s.showCards) {
    ui.label(c,'每张限用一次。长按看牌，点选或拖到棋盘使用',375,297,24,T.sub);
    for (var i=0;i<cards.length;i++) {
      var y=400+i*158;
      draw.fillRoundRect(c,78,y-65,594,130,18,'#103D41');
      stamps.portrait(v,i,90,y-50,150,100,false);
      ui.label(c,cards[i].name,257,y-24,30,'#EBC17D','bold','left');
      ui.label(c,cards[i].hint,257,y+23,22,'#FFF3D9','normal','left');
    }
    ui.label(c,'护航和侦察不占开火机会，十字只算一次开火',375,972,24,T.sub);
    c.restore();
    return;
  }
  ui.label(c,'每架飞机占 10 格，可以朝向上、下、左、右',375,286,25,T.sub,'normal');
  demo(v,s);
  draw.fillRoundRect(c,104,672,542,70,30,s.status === 1 ? T.accentSoft : T.ice);
  ui.label(c,HINT[s.status],375,707,27,s.status === 1 ? T.accentDeep : T.blue);
  rule(c,798,1,'双方各有 3 架飞机，你先行动。');
  rule(c,860,2,'通常轮流开火，也能用道具改变战局。');
  rule(c,922,3,'先击落对方全部 3 架飞机就赢了。');
  ui.label(c,'按住滑动选格，松手开火，移出棋盘取消',375,985,25,T.sub);
  c.restore();
}

module.exports = { open: open, update: update, render: render, layout: layout };

};
__registry["src/scenes/airplane-model.js"] = function(module, exports, require){
'use strict';

/**
 * 飞机棋规则模型：纯逻辑、零平台依赖，可直接在 Node 里单测。
 * 几何口径见 docs/v0.1.0/rules.md：
 *   机身 4 格（含机头）、机翼 5 格（机头后一格、垂直机身）、机尾 3 格（机身末端），整机 10 格。
 * 坐标：0..9，索引 = y * 10 + x。SPEC-R2.1
 */

var SIZE = 10;
var TOTAL = SIZE * SIZE;
var DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
var POSES = null;

function index(x, y) {
  return y * SIZE + x;
}

/**
 * 线性同余随机源：可注入种子，测试可复现。
 */
function createRng(seed) {
  var state = (seed >>> 0) || 0x9e3779b9;
  return function () {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * 按「机头 + 朝向」生成 10 格；出界返回 null。
 * @param {number} noseX 0..9
 * @param {number} noseY 0..9
 * @param {number} dir 从机头到机尾：0 右 / 1 下 / 2 左 / 3 上
 * @returns {number[]|null}
 */
function shape(noseX, noseY, dir) {
  if (!Number.isInteger(noseX) || !Number.isInteger(noseY) ||
      !Number.isInteger(dir) || dir < 0 || dir >= DIRS.length) return null;
  var d = DIRS[dir];
  var px = -d[1];
  var py = d[0];
  var cells = [];
  var seen = {};
  var i;
  var cx;
  var cy;
  var key;

  function add(x, y) {
    if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return false;
    key = y * SIZE + x;
    if (seen[key]) return true;
    seen[key] = 1;
    cells.push(key);
    return true;
  }

  for (i = 0; i < 4; i++) {
    if (!add(noseX + d[0] * i, noseY + d[1] * i)) return null;
  }
  cx = noseX + d[0];
  cy = noseY + d[1];
  for (i = -2; i <= 2; i++) {
    if (!add(cx + px * i, cy + py * i)) return null;
  }
  cx = noseX + d[0] * 3;
  cy = noseY + d[1] * 3;
  for (i = -1; i <= 1; i++) {
    if (!add(cx + px * i, cy + py * i)) return null;
  }
  return cells.length === 10 ? cells : null;
}

function allPoses() {
  if (POSES) return POSES;
  POSES = [];
  for (var dir = 0; dir < 4; dir++) {
    for (var y = 0; y < SIZE; y++) {
      for (var x = 0; x < SIZE; x++) {
        var cells = shape(x, y, dir);
        if (cells) POSES.push({ nose: index(x, y), cells: cells });
      }
    }
  }
  return POSES;
}

function shuffle(list, rng) {
  for (var i = list.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1));
    var tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

function overlaps(grid, cells) {
  for (var i = 0; i < cells.length; i++) {
    if (grid[cells[i]]) return true;
  }
  return false;
}

function newBoard() {
  return {
    grid: new Uint8Array(TOTAL),
    nose: new Uint8Array(TOTAL),
    shots: new Uint8Array(TOTAL),
    planes: [],
    shield: -1, retry: -1,
    destroyed: 0
  };
}

function placePlane(board, nose, cells) {
  if (overlaps(board.grid, cells)) return false;
  var id = board.planes.length + 1;
  for (var k = 0; k < cells.length; k++) board.grid[cells[k]] = id;
  board.nose[nose] = 1;
  board.planes.push({ id: id, nose: nose, cells: cells, alive: true });
  return true;
}

/* shape 最先沿机身顺序写入四格，前两格的偏移即机头到机尾的方向。 */
function placements(board) {
  return board.planes.map(function (plane) {
    var step = plane.cells[1] - plane.nose;
    var dir = DIRS.findIndex(function (d) { return index(d[0], d[1]) === step; });
    return { x: plane.nose % SIZE, y: Math.floor(plane.nose / SIZE), dir: dir };
  });
}

/* 每次从坐标重建，编辑中的数据及上一局的命中记录都不进入新棋盘。 */
function boardFromPlacements(poses) {
  try {
    if (!Array.isArray(poses) || poses.length !== 3) return null;
    var board = newBoard();
    for (var i = 0; i < 3; i++) {
      var pose = poses[i];
      if (!pose || typeof pose !== 'object' || Array.isArray(pose)) return null;
      var cells = shape(pose.x, pose.y, pose.dir);
      if (!cells || !placePlane(board, cells[0], cells)) return null;
    }
    return board;
  } catch (err) {
    /* 输入对象的字段可能无法读取，拒绝整组布阵。 */
    return null;
  }
}

/**
 * 随机摆放 3 架：洗牌全部合法姿态，逐个放，冲突跳过。
 */
function createBoard(rng) {
  var board = newBoard();
  var attempts = 0;
  while (board.planes.length < 3 && attempts < 80) {
    attempts += 1;
    board = newBoard();
    var poses = shuffle(allPoses().slice(), rng);
    for (var i = 0; i < poses.length && board.planes.length < 3; i++) {
      var pose = poses[i];
      placePlane(board, pose.nose, pose.cells);
    }
  }
  return board;
}

/**
 * 开火：0 未开火 / 1 未中 / 2 击中 / 3 击落（整机 10 格一并标记）。
 * @returns {{ok:boolean, state?:string, plane?:number, reason?:string}}
 */
function fire(board, x, y) {
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return { ok: false, reason: 'bounds' };
  var i = index(x, y);
  if (board.shots[i] && board.retry !== i) return { ok: false, reason: 'shot' };
  var guarded = board.shield === i;
  if (guarded) board.shield = -1;
  if (board.retry === i) board.retry = -1;
  // 受保护的机头首次只记作击中，之后仍是合法目标。
  if (guarded && board.nose[i]) board.retry = i;
  var owner = board.grid[i];
  if (!owner) {
    board.shots[i] = 1;
    return { ok: true, state: 'miss' };
  }
  var plane = board.planes[owner - 1];
  if (!board.nose[i] || guarded) {
    board.shots[i] = 2;
    return { ok: true, state: 'hit', plane: owner - 1 };
  }
  for (var k = 0; k < plane.cells.length; k++) {
    if (board.shield === plane.cells[k]) board.shield = -1;
    board.shots[plane.cells[k]] = 3;
  }
  plane.alive = false;
  board.destroyed += 1;
  return { ok: true, state: 'destroy', plane: owner - 1 };
}

function addNeighbor(cand, seen, board, x, y) {
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return;
  var i = index(x, y);
  if (seen[i] || board.shots[i]) return;
  seen[i] = 1;
  cand.push(i);
}

/**
 * AI 选点：优先补刀已击中格的四邻，否则在未打过的格里随机。
 * 仅使用已公开的射击记录和可重试标记。
 */
function aiCandidates(board) {
  var cand = [];
  var seen = {};
  var i;
  for (i = 0; i < TOTAL; i++) {
    if (board.shots[i] !== 2) continue;
    var x = i % SIZE;
    var y = (i - x) / SIZE;
    addNeighbor(cand, seen, board, x + 1, y);
    addNeighbor(cand, seen, board, x - 1, y);
    addNeighbor(cand, seen, board, x, y + 1);
    addNeighbor(cand, seen, board, x, y - 1);
  }
  if (cand.length) return cand;
  var pool = [];
  for (i = 0; i < TOTAL; i++) {
    if (board.shots[i] === 0 || board.retry === i) pool.push(i);
  }
  return pool;
}

// 镜头只展示真实可选点。只抽一次随机数，暂停和渲染不影响局势。
function aiPlan(board,rng) {
  var pool=aiCandidates(board);
  if (!pool.length) return null;
  var n=pool.length, key=Math.floor(rng()*n);
  var path=[];
  if (n>2) path.push(pool[(key+Math.floor(n*.37))%n]);
  if (n>1) path.push(pool[(key+Math.floor(n*.67))%n]);
  path.push(pool[key]);
  return { path:path, index:pool[key], fired:false };
}

function aiPick(board,rng) {
  var plan=aiPlan(board,rng);
  return plan ? plan.index : -1;
}

function createMatch(seed) {
  var rng = createRng(seed);
  return { rng: rng, player: createBoard(rng), enemy: createBoard(rng) };
}

module.exports = {
  SIZE: SIZE,
  index: index,
  createRng: createRng,
  shape: shape,
  placements: placements,
  boardFromPlacements: boardFromPlacements,
  createBoard: createBoard,
  fire: fire,
  aiPick: aiPick,
  aiPlan: aiPlan,
  createMatch: createMatch
};

};
__registry["src/render/board.js"] = function(module, exports, require){
'use strict';

/* 棋格以色彩、轮廓和记号同时区分。未揭晓格只读取对局的 shots。SPEC-R5.4 */
var draw = require("src/render/draw.js");
var art = require("src/render/icons.js");
var ui = require("src/render/ui.js");
var T = draw.THEME;
var fill = draw.fillRoundRect;
var SIZE = 10;
var FLEET = [
  ['#499FFF','#195ABA','#E2F2FF'],
  ['#24B9A5','#086E6A','#DDF9F2'],
  ['#9C80F3','#6541AF','#F1E8FF']
];
var CELL = {
  u: ['#D9EFFF','#A8CFEE'],
  m: ['#EBF1F8','#EBF1F8'],
  h: ['#FFCD56','#F69C24'],
  k: ['#FF7582','#E54262'],
  p: ['#68B9FB','#3994E4'],
  n: ['#2673DB','#1750B0'],
  d: ['#CFD5E4','#B1BBD2']
};

var PAPER = {
  u:['#9CBFB1','#638F84'], m:['#E5E2CF','#E5E2CF'],
  h:['#FFC259','#CD8118'], k:['#D84D39','#9D3428'],
  p:['#4C98A7','#24596A'], n:['#155677','#113F58'], d:['#BFC1B6','#999D92']
};

function stateOf(board,i,own,reveal) {
  var shot = board.shots[i];
  if (shot === 3) return own ? 'd' : 'k';
  if (shot === 2) return 'h';
  if (shot === 1) return 'm';
  if (own || reveal) {
    if (board.nose[i]) return 'n';
    if (board.grid[i]) return 'p';
  }
  return 'u';
}

function drawCell(c,x,y,s,state,nose,fleet,paper) {
  var palette = fleet || (paper ? PAPER : CELL)[state];
  var tight = state === 'p' || state === 'k' || state === 'n' || state === 'd';
  var gap = s * (tight ? .02 : .043);
  var w = s - gap * 2;
  var depth = s < 28 || state === 'm' ? 0 : s*.066;
  var radius = s*(paper ? .09 : tight ? .13 : .19);
  var cx = x+s/2, cy = y+(s-depth)/2;
  if (depth) fill(c,x+gap,y+gap,w,w,radius,palette[1]);
  fill(c,x+gap,y+gap,w,w-depth,radius,fleet && state === 'n' ? palette[1] : palette[0]);
  if (paper && state==='u' && s>36) {
    c.fillStyle='rgba(255,255,225,.26)';
    c.fillRect(x+gap+3,y+gap+1,w-6,2);
    c.fillStyle='rgba(22,81,75,.24)';
    c.fillRect(cx-1.6,cy-1.6,3.2,3.2);
  }
  if (state === 'm') {
    art.disk(c,cx,cy,s*.12,'#8195B5');
  } else if (state === 'h') {
    art.spark(c,cx,cy,s*.3,'#F98410','#A5491A');
    art.spark(c,cx,cy,s*.21,'#FFF8DE');
  } else if (state === 'n' || (state === 'k' && nose)) {
    art.disk(c,cx,cy,s*.23,'#FFF');
    art.disk(c,cx,cy,s*.105,palette[1]);
  } else if (state === 'd' || state === 'k') {
    var r = s*.14, ink = state === 'k' ? '#FFF3F5' : '#677696';
    art.line(c,cx-r,cy-r,cx+r,cy+r,s*.076,ink);
    art.line(c,cx-r,cy+r,cx+r,cy-r,s*.076,ink);
  }
}

function drawBoard(c,x,y,cell,board,own,reveal,paper) {
  for (var i=0; i<SIZE*SIZE; i++) {
    var type = stateOf(board,i,own,reveal);
    var fleet = own && (type === 'p' || type === 'n') ? FLEET[board.grid[i]-1] : null;
    drawCell(c,x+i%SIZE*cell,y+Math.floor(i/SIZE)*cell,cell,type,type === 'k' && board.nose[i],fleet,paper);
  }
}

/* 只在棋局改变后重新栅格化，离屏能力不可用时走同一套直接绘制。SPEC-R4.1 R13.4 */
function makeCache(g,box) {
  if (!g.platform.capabilities.offscreenCanvas || !g.app.ctx2d.drawImage) return null;
  try {
    var canvas = g.platform.createCanvas();
    if (!canvas || canvas === g.app.canvas) return null;
    var ctx = canvas.getContext('2d');
    if (!ctx || !ctx.setTransform || !ctx.clearRect) return null;
    canvas.width = canvas.height = Math.ceil(box.cell*SIZE*1.5);
    return { canvas: canvas, ctx: ctx, revision: null };
  } catch (err) {
    g.logger.warn('棋盘使用直接绘制',err.message);
    return null;
  }
}

function paint(c,box,board,own,reveal,revision) {
  var cache = box.cache;
  if (cache) {
    try {
      var width = box.cell*SIZE;
      if (cache.revision !== revision || cache.reveal !== reveal) {
        var k = cache.canvas.width / width;
        cache.ctx.setTransform(k,0,0,k,0,0);
        cache.ctx.clearRect(0,0,width,width);
        drawBoard(cache.ctx,0,0,box.cell,board,own,reveal,box.paper);
        cache.revision = revision;
        cache.reveal = reveal;
      }
      c.drawImage(cache.canvas,box.x,box.y,width,width);
      return;
    } catch (err) {
      box.cache = null;
    }
  }
  drawBoard(c,box.x,box.y,box.cell,board,own,reveal,box.paper);
}

function cellAt(box,x,y) {
  var col = Math.floor((x-box.x)/box.cell);
  var row = Math.floor((y-box.y)/box.cell);
  if (col<0 || col>=SIZE || row<0 || row>=SIZE) return null;
  return { x: col, y: row };
}

function coord(p) {
  return String.fromCharCode(65+p.x) + (p.y+1);
}

function axes(c,b,aim) {
  var fg=b.paper ? '#35595A' : T.sub;
  for (var i=0; i<SIZE; i++) {
    var x = b.x+(i+.5)*b.cell, y = b.y+(i+.5)*b.cell;
    var col = aim && aim.x === i;
    var row = aim && aim.y === i;
    ui.label(c,String.fromCharCode(65+i),x,b.y-19,col ? 29 : 24,col ? T.accentDeep : fg);
    ui.label(c,i+1,b.x-24,y,row ? 28 : 23,row ? T.accentDeep : fg);
  }
}

function aimAt(c,b,target,used,held) {
  var s = b.cell, w = s*SIZE, x=b.x+s*target.x, y=b.y+s*target.y;
  var color = used ? T.sub : held ? T.accentDeep : T.blue;
  c.fillStyle = held ? 'rgba(253,77,118,0.10)' : 'rgba(34,128,255,0.12)';
  c.fillRect(x,b.y,s,w);
  c.fillRect(b.x,y,w,s);
  if (!used) fill(c,x+4,y+4,s-8,s-8,11,held ? '#FF8798' : '#86C9FF');
  draw.strokeRoundRect(c,x+3,y+3,s-6,s-6,11,color,4);
  if (!used) art.icon(c,'target',x+s/2,y+s/2,33,'#FFF');
  if (!held) return;
  var text = coord(target)+(used ? ' 已点过' : '');
  var bw = used ? 173 : 97;
  var bx = Math.max(110,Math.min(635,x+s/2));
  fill(c,bx-bw/2,y-107,bw,57,20,color);
  ui.label(c,text,bx,y-78,28,'#FFF');
}

function pulse(c,b,p) {
  if (!p || p.ttl <= 0) return;
  var s = b.cell, x = b.x+p.x*s, y = b.y+p.y*s;
  var progress = 1-p.ttl/1600;
  var tint = p.state === 'destroy' ? T.accentDeep : p.state === 'hit' ? '#BD610A' : T.blue;
  c.globalAlpha = Math.min(1,p.ttl/340);
  draw.strokeRoundRect(c,x+1,y+1,s-2,s-2,s*.21,tint,3);
  if (progress < .31) {
    var d = progress/.31;
    c.globalAlpha = 1-d;
    var r = s*(.18+d*.64);
    c.beginPath();
    c.arc(x+s/2,y+s/2,r,0,2*Math.PI);
    c.strokeStyle = tint;
    c.lineWidth = 4;
    c.stroke();
    if (p.state !== 'miss') {
      for (var i=0; i<7; i++) {
        art.spark(c,x+s/2+r*Math.cos(i*.9),y+s/2+r*Math.sin(i*.9),s*.16,'#FFCB35','#FFF');
      }
    }
  }
  c.globalAlpha = 1;
}

module.exports = {
  SIZE: SIZE, FLEET: FLEET, stateOf: stateOf, drawCell: drawCell, drawBoard: drawBoard,
  cellAt: cellAt, coord: coord, axes: axes, aimAt: aimAt, pulse: pulse, paint: paint, makeCache: makeCache
};

};
__registry["src/render/placement-view.js"] = function(module, exports, require){
'use strict';

/* 手动布阵。选中编号、朝向和带白圈的机头一一对应。 */
var draw = require("src/render/draw.js");
var ui = require("src/render/ui.js");
var sky = require("src/render/sky.js");
var art = require("src/render/icons.js");
var board = require("src/render/board.js");
var T = draw.THEME;
var fill = draw.fillRoundRect;
var edge = draw.strokeRoundRect;
var label = ui.label;
var r = ui.rect;
var FLEET = board.FLEET;
var BAD = ['#FF7D89','#BE224A','#FFE3E8'];
var DIRECTIONS = ['向左','向上','向右','向下'];

function layout(g) {
  var vp = g.viewport;
  var room = 1334-vp.safeTop-vp.safeBottom;
  var top=vp.safeTop+(room-1100)/2;
  return {
    wide:true, top:top,
    back:r(-448,top,86,86), board:{x:-421,y:top+234,cell:82,paper:true},
    slots:[r(516,288,625,164),r(516,476,625,164),r(516,664,625,164)],
    rotate:r(516,877,143,89), remove:r(677,877,143,89),
    random:r(838,877,143,89), clear:r(999,877,143,89),
    confirm:r(516,1010,625,112)
  };
}

function header(v,s,l) {
  var c=v.c, y=l.top+44;
  ui.button(v,l.back,'','light','back');
  c.save();
  if (l.wide) c.translate(-410,0);
  ui.wings(c,375,y,116,.55);
  ui.display(c,'手动布阵',375,y,49,'#FFF1D2');
  label(c,'已放 '+s.count+' / 3',637,y,27,'#F2CE88');
  c.restore();
}

function hint(v,s,l) {
  var c=v.c, y=l.top+146, p=s.preview;
  var i=p ? p.slot : s.selected;
  var color = FLEET[i];
  fill(c,59,y-25,202,50,23,color[2]);
  label(c,(i+1)+' 号机  ·  '+DIRECTIONS[s.dirs[i]],160,y,25,color[1]);
  var msg='点格子放机头，按住可预览';
  var fg=T.sub;
  if (s.poses[s.selected]) msg = '可拖动飞机，或点旋转调整';
  if (p && p.pose) {
    msg = p.reason || (board.coord(p.pose)+'  ·  '+(v.input.primary.down ? '松手放置' : '点击放置'));
    fg = p.reason ? T.accentDeep : T.ok;
  }
  if (s.ttl>0 && !v.input.primary.down) {
    msg=s.notice;
    fg=s.error ? T.accentDeep : T.ok;
  }
  label(c,msg,687,y,25,fg,'bold','right');
}

function planeCell(c,x,y,cell,colors,nose,selected) {
  var radius = cell*.13;
  fill(c,x+1.5,y+1.5,cell-3,cell-3,radius,nose ? colors[1] : colors[0]);
  if (selected) edge(c,x+2,y+2,cell-4,cell-4,radius,colors[1],3);
  if (nose) {
    art.disk(c,x+cell/2,y+cell/2,cell*.25,'#FFF');
    art.disk(c,x+cell/2,y+cell/2,cell*.117,colors[1]);
  }
}

function grid(v,s,b) {
  var c=v.c, p=s.preview, size=b.cell;
  var moving = p && p.pose;
  var selected = p ? p.slot : s.selected;
  board.axes(c,b,moving);
  for (var i=0; i<100; i++) {
    var col = i%10, row = Math.floor(i/10);
    var x=b.x+col*size, y=b.y+row*size;
    var slot = s.owners[i]-1;
    if (slot<0) board.drawCell(c,x,y,size,'u',false,null,true);
    else {
      var nose = s.poses[slot].x===col && s.poses[slot].y===row;
      if (moving && slot===selected && v.input.primary.down) c.globalAlpha = .26;
      planeCell(c,x,y,size,FLEET[slot],nose,slot===selected);
      c.globalAlpha = 1;
    }
  }
  if (!moving) return;
  var offsets = s.offsets[moving.dir];
  c.globalAlpha = v.input.primary.down ? .89 : .58;
  for (var j=0; j<offsets.length; j++) {
    var cx=moving.x+offsets[j].x, cy=moving.y+offsets[j].y;
    if (cx<0 || cx>=10 || cy<0 || cy>=10) continue;
    planeCell(c,b.x+cx*size,b.y+cy*size,size,p.reason ? BAD : FLEET[selected],j===0,true);
  }
  c.globalAlpha = 1;
}

function slot(v,s,i) {
  var box=s.layout.slots[i], c=v.c;
  var active = s.selected === i;
  var colors = FLEET[i];
  var x = box.x, y = box.y;
  var action = ui.interaction(v.input,box);
  fill(c,x,y+6,box.w,box.h,14,active ? colors[1] : '#061F22');
  y += action===2 ? 4 : action===1 ? -2 : 0;
  fill(c,x,y,box.w,box.h,14,active ? '#FFE0A2' : '#FFF2D5');
  edge(c,x,y,box.w,box.h,14,active ? '#F4B340' : '#B58952',active ? 4 : 2);
  var pose=s.poses[i], dir=s.dirs[i], offsets=s.offsets[dir];
  var wide=s.layout.wide;
  if (wide) {
    var atlas=v.illustrations && v.illustrations.fleet;
    if (atlas && c.drawImage) {
      var sw=atlas.width/3;
      c.drawImage(atlas,i*sw+1,1,sw-2,atlas.height-2,x+11,y+10,144,144);
    }
    art.line(c,x+405,y+20,x+405,y+144,2,'#C79A5E');
    ui.display(c,(i+1)+' 号机',x+276,y+55,37,colors[1]);
    label(c,pose ? board.coord(pose)+' · '+DIRECTIONS[dir] : '待放置',x+276,y+109,29,T.sub);
    c.save();
    c.translate(x+432,y+7);
    c.scale(1.46,1.46);
    x=y=0;
  }
  var ox=x+52+(dir===2 ? 21 : dir===0 ? -21 : 0);
  var oy=y+51+(dir===3 ? 21 : dir===1 ? -21 : 0);
  for (var j=0;j<offsets.length;j++) {
    var px=ox+offsets[j].x*14, py=oy+offsets[j].y*14;
    fill(c,px-6,py-6,12,12,3,j===0 ? colors[1] : colors[0]);
    if (!j) art.disk(c,px,py,3,'#FFF');
  }
  if (wide) { c.restore(); return; }
  label(c,(i+1)+' 号机',x+147,y+34,27,colors[1]);
  label(c,pose ? board.coord(pose) : '待放置',x+147,y+70,24,T.sub,'normal');
}

function render(s) {
  var v=s.view, c=v.c, l=s.layout, b=l.board;
  sky.environment(v,s.time);
  header(v,s,l);
  if (l.wide) {
    ui.panel(c,-485,l.top+116,900,975);
    c.save();
    c.translate(-410,16);
    hint(v,s,l);
    c.restore();
    ui.wings(c,828,202,131,.85);
    ui.display(c,'出战机群',828,202,52,'#FFF2CF');
  } else {
    ui.panel(c,26,l.top+110,698,110+10*b.cell);
    hint(v,s,l);
  }
  grid(v,s,b);
  for (var i=0; i<3; i++) slot(v,s,i);
  ui.button(v,l.rotate,'旋转','light');
  ui.button(v,l.remove,'收回',s.poses[s.selected] ? 'light' : 'off');
  ui.button(v,l.random,'随机','light');
  ui.button(v,l.clear,'清空',s.count ? 'light' : 'off');
  if (s.count===3) {
    ui.button(v,l.confirm,'确认出战','main','play');
  } else {
    ui.button(v,l.confirm,'还需放置 '+(3-s.count)+' 架飞机','off',null,true);
  }
}

module.exports = { layout: layout, render: render };

};
__registry["src/render/table.js"] = function(module, exports, require){
'use strict';

/* 倾斜棋盘的中心投影。棋格、航标和输入使用相同的消失点及逆变换。 */
var art=require("src/render/icons.js");
var ui=require("src/render/ui.js");
var draw=require("src/render/draw.js");
var board=require("src/render/board.js");
var N=board.SIZE;
var FAR=.85;
var ink='#183F40', brass='#D0A260', cream='#FFF3D3', red='#CF3823';

function project(b,x,y) {
  var far=b.far || FAR;
  var scale=far/(1-(1-far)*y/N);
  return { x:b.x+b.cell*(5+(x-5)*scale), y:b.y+(b.row || b.cell)*y*scale };
}

function pick(b,x,y) {
  var far=b.far || FAR;
  var dy=(y-b.y)/(b.row || b.cell);
  var scale=far+(1-far)*dy/N;
  var row=Math.floor(dy/scale);
  var col=Math.floor(5+((x-b.x)/b.cell-5)/scale);
  if (dy<0 || dy>=N || col<0 || col>=N) return null;
  return {x:col,y:row};
}

function center(b,p) {
  return project(b,p.x+.5,p.y+.5);
}

function quad(c,b,x,y,w,h,offset,color) {
  var a=project(b,x,y), d=project(b,x,y+h);
  var r=project(b,x+w,y), q=project(b,x+w,y+h);
  c.beginPath();
  c.moveTo(a.x,a.y+offset);
  c.lineTo(r.x,r.y+offset);
  c.lineTo(q.x,q.y+offset);
  c.lineTo(d.x,d.y+offset);
  c.closePath();
  c.fillStyle=color;
  c.fill();
}

var sea=['#1C616B','#25727A'];
var tile={
  m:['#D9D7C1','#B5AF95'], h:['#EB9A28','#B36412'],
  k:['#D94D35','#8A271C'], d:['#7D8881','#475453'],
  p:['#4191A3','#24596A'], n:['#155677','#113F58']
};

function face(c,b,x,y,type,fleet,nose) {
  var p=project(b,x+.5,y+.5);
  var n=b.row || b.cell, u=type==='u', blank=type==='m';
  var palette=fleet || tile[type];
  var side=u ? '#144951' : palette[1];
  var top=u ? sea[(x+y)%2] : fleet && type==='n' ? palette[1] : palette[0];
  var depth=blank ? .018 : u ? .083 : .125;
  var pad=u || blank ? .04 : .022;
  var a=x+pad, d=y+pad, w=1-pad*2;
  quad(c,b,a,d,w,w,0,side);
  quad(c,b,a,d,w,w-depth,0,top);
  if (u && c.createLinearGradient) {
    var light=c.createLinearGradient(p.x-n*.3,p.y-n*.48,p.x+n*.18,p.y+n*.38);
    light.addColorStop(0,'rgba(178,247,226,.27)');
    light.addColorStop(.4,'rgba(137,221,221,.10)');
    light.addColorStop(1,'rgba(4,27,40,.18)');
    quad(c,b,a+.014,d+.014,w-.028,w-depth-.028,0,light);
  }
  if (blank) {
    art.disk(c,p.x,p.y,n*.095,'#75847F');
    return;
  }
  quad(c,b,a+.017,d+.015,w-.034,.033,0,'rgba(255,253,213,.42)');
  var cy=p.y-n*depth*.5;
  if (u) {
    art.disk(c,p.x,cy,n*.029,'rgba(237,249,212,.39)');
  } else if (type==='n' || (type==='k' && nose)) {
    art.disk(c,p.x,cy,n*.24,cream);
    art.disk(c,p.x,cy,n*.115,side);
  } else if (type==='h') {
    art.spark(c,p.x,cy,n*.31,cream,'#8D4618');
  } else if (type==='k' || type==='d') {
    var r=n*.145;
    art.line(c,p.x-r,cy-r,p.x+r,cy+r,n*.073,cream);
    art.line(c,p.x-r,cy+r,p.x+r,cy-r,n*.073,cream);
  }
}

/* 每架飞机以机头为原点，沿实际机身方向投影机翼、机舱和尾翼。
 * 只有本方或结算复盘允许绘制完整模型。 */
var wing=[-2.36,1.43,-2.36,1.02,-.27,.58,.27,.58,2.36,1.02,2.36,1.43,.24,1.21,-.24,1.21];
var tail=[-1.33,3.33,-1.33,2.96,-.15,2.64,.15,2.64,1.33,2.96,1.33,3.33,0,3.22];
var fuselage=[0,-.36,.21,-.25,.31,.2,.25,1.48,.11,3.14,0,3.4,-.11,3.14,-.25,1.48,-.31,.2,-.21,-.25];
var canopy=[0,.37,.16,.53,.15,1.09,0,1.41,-.15,1.09,-.16,.53];
var stripe=[1.38,.92,1.64,.98,1.64,1.34,1.38,1.31];
var fins=[0,1.74,.074,2.77,0,3.29,-.074,2.77];

function miniature(c,b,data,plane) {
  if (!plane.alive) return;
  var nose=plane.nose, step=plane.cells[1]-nose;
  var dx=Math.abs(step)===1 ? step : 0, dy=dx ? 0 : step/10;
  var x=nose%10+.5, y=Math.floor(nose/10)+.5;
  var paint=board.FLEET[plane.id-1], n=b.cell;
  function part(points,z,color,border,mirror) {
    c.beginPath();
    for (var i=0;i<points.length;i+=2) {
      var a=mirror ? -points[i] : points[i], d=points[i+1];
      var pt=project(b,x+dy*a+dx*d,y-dx*a+dy*d);
      if (i) c.lineTo(pt.x,pt.y-z*n);
      else c.moveTo(pt.x,pt.y-z*n);
    }
    c.closePath();
    c.fillStyle=color;
    c.fill();
    if (border) {
      c.strokeStyle=border;
      c.lineWidth=n*.033;
      c.lineJoin='round';
      c.stroke();
    }
  }
  var shade='rgba(8,25,34,.42)';
  part(wing,-.055,shade);
  part(tail,-.055,shade);
  part(fuselage,-.055,shade);
  part(wing,.065,paint[1],ink);
  part(tail,.065,paint[1],ink);
  part(wing,.115,paint[2],ink);
  part(tail,.115,paint[2],ink);
  part(stripe,.12,paint[1]);
  part(stripe,.12,paint[1],null,true);
  part(fuselage,.145,cream,ink);
  part(canopy,.18,'#245675',ink);
  part(fins,.19,paint[1]);
  var p=project(b,x,y);
  art.disk(c,p.x,p.y-n*.11,n*.26,ink);
  art.disk(c,p.x,p.y-n*.14,n*.228,cream);
  art.disk(c,p.x,p.y-n*.14,n*.125,paint[1]);
  for (var k=0;k<plane.cells.length;k++) {
    var id=plane.cells[k];
    if (data.shots[id]!==2) continue;
    var hit=center(b,fromIndex(id));
    art.disk(c,hit.x,hit.y-n*.09,n*.27,'#AC421A');
    art.spark(c,hit.x,hit.y-n*.09,n*.24,'#FFDF64');
  }
}

function deck(c,b,data,own,reveal,revision) {
  var cache=b.cache;
  if (cache) {
    var size=b.cell*10+60;
    var key=revision+':'+own+':'+reveal;
    if (cache.revision!==key) {
      var k=cache.canvas.width/size;
      cache.ctx.setTransform(k,0,0,k,0,0);
      cache.ctx.clearRect(0,0,size,size);
      surface(cache.ctx,{x:30,y:30,cell:b.cell,row:b.row},data,own,reveal);
      cache.revision=key;
    }
    c.drawImage(cache.canvas,b.x-30,b.y-30,size,size);
  } else surface(c,b,data,own,reveal);
}

function surface(c,b,data,own,reveal) {
  // 三层木质底座、黄铜包边和内嵌槽。
  quad(c,b,-.24,-.24,10.48,10.48,17,'rgba(3,9,17,.57)');
  quad(c,b,-.2,-.2,10.4,10.4,13,'#391F1C');
  quad(c,b,-.2,-.2,10.4,10.4,8,'#885032');
  quad(c,b,-.2,-.2,10.4,10.4,3,'#391F1C');
  quad(c,b,-.2,-.2,10.4,10.4,0,'#C98442');
  quad(c,b,-.18,-.18,10.36,10.36,0,'#512D21');
  quad(c,b,-.12,-.12,10.24,10.24,0,'#734925');
  quad(c,b,-.09,-.09,10.18,10.18,0,'#EECC89');
  quad(c,b,-.04,-.04,10.08,10.08,0,ink);
  for (var i=0;i<100;i++) {
    var type=board.stateOf(data,i,own,reveal);
    var fleet=own && (type==='p' || type==='n') ? board.FLEET[data.grid[i]-1] : null;
    face(c,b,i%10,Math.floor(i/10),type,fleet,type==='k' && data.nose[i]);
  }
  for (var r=0;r<4;r++) {
    var corner=project(b,r%2 ? 10.13 : -.13,r<2 ? -.13 : 10.13);
    art.disk(c,corner.x,corner.y,b.cell*.064,brass);
    art.disk(c,corner.x,corner.y,b.cell*.029,ink);
  }
  if (own || reveal) {
    for (var k=0;k<data.planes.length;k++) miniature(c,b,data,data.planes[k]);
  }
}

function axes(c,b,aim) {
  for (var i=0;i<N;i++) {
    var x=project(b,i+.5,0),y=project(b,0,i+.5);
    ui.label(c,String.fromCharCode(65+i),x.x,x.y-24,24,aim && aim.x===i ? '#FF7953' : cream,'bold','center','#2F211C',5);
    ui.label(c,i+1,y.x-30,y.y,23,aim && aim.y===i ? '#FF7953' : cream,'bold','center','#2F211C',5);
  }
}

function highlight(c,b,p,tone) {
  quad(c,b,p.x+.01,p.y+.01,.98,.98,0,tone);
  quad(c,b,p.x+.075,p.y+.075,.85,.85,-2,'#FFE1A1');
  var pt=center(b,p);
  art.spark(c,pt.x,pt.y-2,b.cell*.18,tone);
}

function ring(c,x,y,r,col) {
  c.beginPath();
  c.arc(x,y,r,0,Math.PI*2);
  c.strokeStyle=col;
  c.lineWidth=3;
  c.stroke();
}

function cursor(c,b,p,enemy,lock) {
  var m=center(b,p), n=b.row || b.cell;
  var tone=enemy ? red : '#075E6B';
  var tint=enemy ? 'rgba(233,76,33,.27)' : 'rgba(255,229,139,.38)';
  quad(c,b,p.x,0,1,N,0,tint);
  quad(c,b,0,p.y,N,1,0,tint);
  var r=n*(.45-lock*.14);
  c.save();
  c.translate(m.x,m.y-3);
  c.scale(1,.84);
  ring(c,0,0,r+2,cream);
  ring(c,0,0,r,tone);
  for (var i=0;i<4;i++) {
    c.rotate(Math.PI/2);
    art.line(c,0,r*.66,0,r*1.48,7,cream);
    art.line(c,0,r*.66,0,r*1.48,4,tone);
  }
  art.disk(c,0,0,5,tone);
  c.restore();
  if (enemy) {
    var h=n*(1.16-.5*lock);
    art.polygon(c,m.x,m.y-h,1,[-14,-23,14,-23,0,0],red,cream,2);
  }
}

function fromIndex(i) {
  return {x:i%N,y:Math.floor(i/N)};
}

function ease(t) {
  t=Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
}

// 轨迹只在本次实际候选之间移动，落点仅在锁定后显示。
function tracking(s) {
  if (!s.aiPlan || (s.phase!=='ai' && !s.over) || s.aiTimer>1420) return null;
  var path=s.aiPlan.path, left=s.aiTimer;
  var f=Math.min(1,(1420-left)/580)*(path.length-1);
  var j=Math.floor(f), a=fromIndex(path[j]), z=fromIndex(path[Math.min(path.length-1,j+1)]);
  var t=ease(f-j);
  var p={x:a.x+(z.x-a.x)*t,y:a.y+(z.y-a.y)*t};
  return {p:p,lock:ease((840-left)/225),fired:s.aiPlan.fired,
    point:fromIndex(s.aiPlan.index), far:.74+(FAR-.74)*(1-ease((1420-left)/185)+ease((155-left)/155))};
}

function defense(c,b,s,track) {
  var p=track.point, m=center(b,p), n=b.row || b.cell;
  var shield=s.match.player.shield;
  if (shield>=0) {
    var a=center(b,fromIndex(shield));
    ring(c,a.x,a.y,n*.4,'#FFD26D');
    art.spark(c,a.x+n*.28,a.y-n*.28,8,'#FFD26D',ink);
  }
  if (!track.fired) cursor(c,b,track.p,true,track.lock);
  else {
    var t=ease((440-s.aiTimer)/440);
    c.save();
    c.globalAlpha=1-t*.85;
    ring(c,m.x,m.y,n*(.22+.67*t),s.lastAi.state==='miss' ? '#FFFFFF' : red);
    c.restore();
  }
  var result=track.fired ? (s.lastAi.state==='miss' ? '未中' : s.lastAi.state==='hit' ? '击中' : '击落') : '锁定';
  var text=track.lock>0 ? '对手'+result+'  '+board.coord(p) : '对手正在选点…';
  if (track.fired && s.match.player.retry===s.aiPlan.index) text='护航生效 · 仅击中  '+board.coord(p);
  return text;
}

module.exports={center:center,pick:pick,deck:deck,axes:axes,cursor:cursor,highlight:highlight,
  tracking:tracking,defense:defense};

};
__registry["src/render/battle-view.js"] = function(module, exports, require){
'use strict';

/* 航空档案桌：主棋盘、机群与四张道具牌共用设计坐标。 */
var draw = require("src/render/draw.js");
var ui = require("src/render/ui.js");
var art = require("src/render/icons.js");
var board = require("src/render/board.js");
var cards = require("src/scenes/cards.js");
var table=require("src/render/table.js");
var stamps = require("src/render/card-view.js");
var label = ui.label, fill = draw.fillRoundRect, edge=draw.strokeRoundRect;
var ink='#103D41', red='#B63727', gold='#EBC17D', paper='#FFF3D9';
var outcome={ hit:'击中', miss:'未中', destroy:'击落' };

var duel=require("src/render/duel.js");
function layout(g) {
  var vp=g.viewport, top=vp.safeTop;
  var span=Math.min(2460,vp.playWidth);
  var size=Math.floor(span*.407/10)*10;
  var side=(span-size-160)/2;
  var dist=(span-side-44)/2;
  var l={wide:true,top:top,distance:dist,seat:614,plate:Math.min(420,side*.95),
    actorWidth:Math.min(492,side),line:737,foot:967};
  l.board={x:375-size/2,y:244,cell:size/10,row:66,h:660};
  var width=Math.min(side-48,368);
  l.own={x:375-dist-width/2,y:796,cell:width/10,paper:true};
  var cw=Math.min(198,(size+14)/4);
  for (var i=0;i<4;i++) {
    var dx=i-1.5;
    l[cards.list[i].id]=ui.rect(375+dx*(cw+14)-cw/2,1004+dx*dx*11,cw,243);
  }
  l.pause=ui.rect(333-dist,top,84,84);
  l.back=ui.rect(285-dist,top,176,70);
  l.own.cache=board.makeCache(g,l.own);
  l.board.cache=board.makeCache(g,l.board);
  return duel.init(g,l);
}

function footer(c,s,y,review) {
  var card=s.hand.drag || s.hand.selected;
  var text=review ? '机头  ●     机身  ▰     未中  ·     击中  ✦     击落  ×' :
    card && (s.hand.drag || !s.noticeTtl) ? card.hint :
    s.noticeTtl>0 ? s.notice : '点选敌方坐标   ·   长按看牌，拖至棋盘使用';
  label(c,text,375,y,26,s.noticeTtl || card ? '#FFDA91' : paper);
}

var cinematic=require("src/render/card-cinematic.js");

function overlays(v,s,b,aim,guard) {
  var c=v.c, h=s.hand, intel=h.intel, n=b.row || b.cell;
  if (intel && !guard) {
    var origin=table.center(b,intel), x=origin.x, y=origin.y;
    fill(c,x-n/2+2,y-n/2+2,n-4,n-4,6,'#285B87');
    label(c,intel.type,x,y,Math.floor(n*.39),paper);
  }
  if (!aim) {
    if (!guard && s.lastPlayer && !s.lastPlayer.cross && s.lastPlayer.ttl>0) {
      var last=table.center(b,s.lastPlayer);
      board.pulse(c,{x:last.x-n*(s.lastPlayer.x+.5),y:last.y-n*(s.lastPlayer.y+.5),cell:n},s.lastPlayer);
    }
    return;
  }
  var target=guard ? s.match.player : s.match.enemy;
  var used=target.shots[aim.y*10+aim.x];
  var card=h.drag || h.selected;
  if (card) {
    var at=table.center(b,aim),cx=at.x,cy=at.y;
    var tone=guard ? '#07635C' : card.id==='scan' ? '#1B5884' : card.id==='skip' ? '#713B66' : red;
    var cross=card.id==='cross';
    var points=cross ? cards.area(target,aim) : [aim];
    var valid=cross ? points.length>0 : !used;
    for (var j=0;j<points.length;j++) {
      var point=points[j];
      if (valid) table.highlight(c,b,point,tone);
      else table.cursor(c,b,point,true,1);
    }
    if (v.input.primary.down) {
      var tx=Math.max(148,Math.min(602,cx));
      var ty=cy-n*(cross && aim.y>0 ? 1.5 : .5)-44;
      fill(c,tx-116,ty-32,232,64,15,valid ? tone : red);
      edge(c,tx-116,ty-32,232,64,15,gold,2);
      stamps.emblem(c,card.id,tx-81,ty,.64,tone);
      label(c,board.coord(aim)+'  '+(valid ? cross ? points.length+' 格' : card.name : '无效'),tx+24,ty,26,paper);
    }
  } else {
    table.cursor(c,b,aim,false,v.input.primary.down ? 1 : 0);
    if (v.input.primary.down) {
      var pos=table.center(b,aim);
      var ax=Math.max(133,Math.min(617,pos.x));
      var text=board.coord(aim)+(used ? ' 已点过' : '');
      var width=used ? 176 : 96;
      fill(c,ax-width/2,pos.y-112,width,52,12,ink);
      label(c,text,ax,pos.y-86,26,paper);
    }
  }
}

function mainBoard(v,s,l,review,guard,track,aim,tip) {
  var c=v.c,b=l.board;
  var own=guard || !!track;
  var data=own ? s.match.player : s.match.enemy;
  var surface=track ? {x:b.x,y:b.y,cell:b.cell,row:b.row,far:track.far} : b;
  table.deck(c,surface,data,own,review,own ? s.aiClicks : s.clicks);
  table.axes(c,surface,track && track.lock>0 ? track.point : aim);
  if (track) {
    if (!track.fired) duel.pointer(c,surface,tip,track.p,true,s.elapsed);
    var message=table.defense(c,surface,s,track);
    label(c,message,375,l.foot,l.wide ? 34 : 27,'#FFBD8C');
    return;
  }
  if (!review) {
    if (aim) duel.pointer(c,b,tip,aim,false,s.elapsed);
    overlays(v,s,b,aim,guard);
  }
  footer(c,s,l.foot,review);
}

function fleet(v,s,l,review) {
  var c=v.c,b=l.own,data=s.match.player,w=b.cell*10;
  var h=s.hand;
  fill(c,b.x-6,b.y-6,w+12,w+12,6,'#0B2125');
  edge(c,b.x-5,b.y-5,w+10,w+10,6,gold,2);
  board.paint(c,b,data,true,false,s.aiClicks);
  if (!review) board.pulse(c,b,s.lastAi);
  var a=data.shield;
  var shield=a>=0 ? '护航 '+board.coord({x:a%10,y:Math.floor(a/10)}) : '';
  if (a>=0) {
    var x=b.x+(a%10+.5)*b.cell, cy=b.y+(Math.floor(a/10)+.5)*b.cell;
    art.disk(c,x,cy,11,ink);
    stamps.emblem(c,'shield',x,cy,.27,ink);
  }
  var count=4-Object.keys(h.used).length;
  var stats='开火 '+s.clicks+' 次   ·   命中率 '+(s.clicks ? Math.round(s.hits*100/s.clicks)+'%' : '—');
  var last=s.lastPlayer;
  var reply=last && last.skipped ? '禁飞跳过' : s.phase==='ai' && !s.aiPlan.fired ? '选点中' :
    s.lastAi ? board.coord(s.lastAi)+'  '+outcome[s.lastAi.state] : '待命';
  var center=b.x+w/2, right=375+l.distance;
  ui.display(c,'我方布阵',center,l.line,36,gold);
  label(c,shield || '剩余飞机   '+(3-data.destroyed)+' / 3',center,b.y+w+54,32,paper);
  ui.display(c,'行动记录',right,l.line,36,gold);
  var lines=[last ? board.coord(last)+'  '+outcome[last.state] : '待命',reply];
  var names=['白兔','红狐'];
  for (var j=0;j<2;j++) {
    var y=841+j*93;
    fill(c,right-178,y-39,356,78,15,'rgba(3,16,22,.68)');
    label(c,names[j],right-113,y,32,j ? '#FFAE7F' : '#71E9D5');
    label(c,lines[j],right+49,y,32,paper);
  }
  label(c,stats,right,1040,27,gold);
  art.line(c,right-144,1099,right+144,1099,2,'#93744D');
  label(c,review ? '对局复盘' : '剩余道具   '+count+' / 4',right,1169,31,paper);
  if (review) ui.display(c,stats,375,1120,42,gold);
}

function render(s) {
  var v=s.view,l=s.layout,review=s.modal==='review';
  var card=s.hand.drag || s.hand.selected;
  var guard=!review && card && card.id==='shield';
  var track=review ? null : table.tracking(s);
  var aim=!s.modal && !s.hand.fx && s.phase==='player' && s.aim;
  var tip=duel.stage(v,s,l,track,aim);
  duel.header(v,s,l,review,guard,track);
  mainBoard(v,s,l,review,guard,track,aim,tip);
  fleet(v,s,l,review);
  if (!review) {
    stamps.hand(v,s);
    cinematic.render(v,s);
    if (s.hand.peek) stamps.inspect(v,s);
    if (s.hand.drag && !s.aim) {
      var pointer=v.input.primary;
      var xx=Math.min(v.bounds.x+v.bounds.w-79,Math.max(v.bounds.x+79,pointer.x));
      var yy=pointer.y-85;
      fill(v.c,xx-76,yy-52,152,104,10,paper);
      stamps.portrait(v,cards.list.indexOf(s.hand.drag),xx-72,yy-48,144,96,false);
    }
  }
}

module.exports={layout:layout,render:render};

};
__registry["src/scenes/battle-dialogs.js"] = function(module, exports, require){
'use strict';

/* 暂停、退出确认、玩法说明和结算共用一层互斥的模态状态。 */
var draw = require("src/render/draw.js");
var ui = require("src/render/ui.js");
var art = require("src/render/icons.js");
var controls = require("src/scenes/controls.js");
var guide = require("src/scenes/guide.js");
var T = draw.THEME;
var label = ui.label;
var r = ui.rect;
var PAUSE = r(48,309,654,716);
var CONFIRM = r(48,421,654,492);
var RESULT = r(48,319,654,809);
var COLORS = ['#FF7182','#46B9ED','#FFD343','#4BDAB6','#BF8AFF'];

function layout(g,l) {
  guide.layout(l);
  controls.settingsLayout(g,l,578);
  l.resume = r(94,716,562,108);
  l.quit = r(94,866,562,94);
  l.cancel = r(100,635,550,100);
  l.confirm = r(100,772,550,90);
  l.restart = r(94,824,562,108);
  l.review = r(94,974,268,94);
  l.home = r(388,974,268,94);
}

function show(g,s,next) {
  s.modal = next;
  s.modalTime = 0;
  s.toastTtl = 0;
  s.aim = null;
  if (next === 'guide') s.guide = guide.open();
  g.input.reset();
}

function update(g,s,p,dt) {
  var l=s.layout;
  s.modalTime += dt;
  s.toastTtl -= dt;
  if (s.modal === 'guide') {
    if (guide.update(s.guide,l,dt,g,p)) show(g,s,'pause');
    return;
  }
  if (!p) return;
  var hit = function (rect) { return ui.clicked(rect,p); };
  if (s.modal === 'pause') {
    if (hit(l.resume)) show(g,s,null);
    else if (hit(l.quit)) show(g,s,'confirm');
    else if (hit(l.rules)) show(g,s,'guide');
    else {
      s.toast = controls.toggle(g,l,p);
      if (s.toast) s.toastTtl = 1050;
      return;
    }
  } else if (s.modal === 'confirm') {
    if (hit(l.cancel)) show(g,s,'pause');
    else if (hit(l.confirm)) g.app.setScene('home');
    else return;
  } else if (s.modal === 'result') {
    if (hit(l.restart)) g.app.setScene('battle',{ placements: s.placements });
    else if (hit(l.review)) show(g,s,'review');
    else if (hit(l.home)) g.app.setScene('home');
    else return;
  } else if (s.modal === 'review' && hit(l.back)) {
    show(g,s,'result');
  } else return;
  g.audio.cue('tap');
}

function pause(g,s) {
  var v=s.view, c=v.c, l=s.layout;
  ui.modal(v,PAUSE,s.modalTime);
  ui.heading(c,'对局暂停',399);
  label(c,'第 '+(s.clicks+(s.phase==='ai' ? 0 : 1))+' 回合    ·    '+ui.formatTime(s.elapsed),375,477,32,T.blue);
  label(c,'已击落 '+s.match.enemy.destroyed+' 架    /    损失 '+s.match.player.destroyed+' 架',375,527,26,T.sub);
  controls.settings(g,v,l);
  controls.toast(c,s.toast,397,s.toastTtl);
  ui.button(v,l.resume,'继续对战','main','play');
  ui.button(v,l.quit,'退出本局','light');
  c.restore();
}

function confirm(s) {
  var v=s.view, c=v.c, l=s.layout;
  ui.modal(v,CONFIRM,s.modalTime);
  ui.heading(c,'退出本局？',500);
  label(c,'退出后无法继续，本局不计入战绩。',375,570,28,T.sub,'normal');
  ui.button(v,l.cancel,'留在本局','blue');
  ui.button(v,l.confirm,'退出并返回首页','light');
  c.restore();
}

function confetti(v,t) {
  var b = v.bounds;
  if (t>2100) return;
  var c=v.c;
  c.globalAlpha = Math.min(1,(2100-t)/500);
  for (var i=0; i<48; i++) {
    var progress = (t-i%7*71)/1600;
    if (progress<0) continue;
    var x = (i*473)%910 - 80 + 45*Math.sin(t/287+i);
    var y = b.y + (b.h+150)*progress*(.7+i%5*.12);
    art.line(c,x,y,x+10*Math.sin(i+t/90),y+14*Math.cos(i+t/190),7,COLORS[i%5]);
  }
  c.globalAlpha = 1;
}

function metric(c,x,y,name,value) {
  label(c,name,x,y,25,T.sub,'normal');
  label(c,value,x,y+48,38);
}

function result(g,s) {
  var v=s.view, c=v.c, l=s.layout, data=s.result;
  ui.modal(v,RESULT,s.modalTime);
  var picture = g.illustrations && g.illustrations.pilot;
  if (picture && c.drawImage) c.drawImage(picture,247,121,256,256);
  else art.icon(c,s.win ? 'cup' : 'plane',375,282,124,T.blue);
  if (s.win) {
    art.star(c,191,330,33);
    art.star(c,559,330,33);
    art.spark(c,142,288,14,'#FFDA40','#FFF');
    art.spark(c,606,288,14,'#FFDA40','#FFF');
  }
  label(c,s.win ? '胜利！' : '惜败',375,422,68,s.win ? T.accentDeep : T.blue);
  var msg = s.win ? (data.best ? '击落全部敌机，刷新最快纪录！' : '成功击落全部 3 架敌机！')
    : '击落了 '+s.match.enemy.destroyed+' 架敌机，看看对方的布阵吧';
  label(c,msg,375,491,27,T.sub);
  draw.fillRoundRect(c,95,537,560,247,32,'#F5E3BC');
  draw.fillRoundRect(c,374,558,2,205,1,'#CFA164');
  draw.fillRoundRect(c,123,660,504,2,1,'#CFA164');
  metric(c,235,575,'用时',ui.formatTime(data.timeMs));
  metric(c,515,575,'开火次数',data.clicks);
  metric(c,235,698,'命中率',Math.round(data.accuracy*100)+'%');
  metric(c,515,698,'我方损失',data.lost+' 架');
  ui.button(v,l.restart,'再来一局','main','play');
  ui.button(v,l.review,'查看复盘','light');
  ui.button(v,l.home,'返回首页','light');
  c.restore();
  if (s.win) confetti(v,s.modalTime);
}

function render(g,s) {
  if (s.modal === 'pause') pause(g,s);
  if (s.modal === 'guide') guide.render(s.view,s.layout,s.guide);
  if (s.modal === 'confirm') confirm(s);
  if (s.modal === 'result') result(g,s);
}

module.exports = { layout: layout, show: show, update: update, render: render };

};
__registry["src/scenes/cards.js"] = function(module, exports, require){
'use strict';

var model = require("src/scenes/airplane-model.js");
var N = model.SIZE;
var cards = [
  { id:'shield', name:'护航', effect:'抵挡击落', hint:'选我方一格 · 机头首次被击只算击中' },
  { id:'cross', name:'十字', effect:'扩散五格', hint:'选敌方中心格 · 同时攻击上下左右' },
  { id:'scan', name:'侦察', effect:'查看一格', hint:'选敌方一格 · 查看后仍可开火' },
  { id:'skip', name:'禁飞', effect:'跳过对手', hint:'选择开火点 · 对手跳过下一回合' }
];

function hand() {
  return { used: {}, selected: null, drag: null, peek: null, held: 0, intel: null, fx: null };
}

function inspect(board, cell) {
  var i = model.index(cell.x,cell.y);
  return { x:cell.x, y:cell.y, type:board.nose[i] ? '机头' : board.grid[i] ? '机身' : '空域' };
}

var STEPS = [[0,0],[0,-1],[0,1],[-1,0],[1,0]];
function area(board,cell) {
  var cells = [];
  for (var i=0; i<STEPS.length; i++) {
    var x=cell.x+STEPS[i][0], y=cell.y+STEPS[i][1];
    if (x<0 || y<0 || x>=N || y>=N || board.shots[model.index(x,y)]) continue;
    cells.push({ x:x, y:y });
  }
  return cells;
}

// 同时结算：先记所有机身命中，再标记击落，避免机头吞掉同一轮的其余落点。
function spread(board,cell) {
  var cells = area(board,cell);
  var hits=0, down=0;
  for (var pass=0; pass<2; pass++) {
    for (var i=0; i<cells.length; i++) {
      var p=cells[i];
      if (board.nose[model.index(p.x,p.y)] !== pass) continue;
      var result=model.fire(board,p.x,p.y);
      if (result.state !== 'miss') hits++;
      if (result.state === 'destroy') down++;
    }
  }
  return { count:cells.length, hits:hits, down:down,
    state:down ? 'destroy' : hits ? 'hit' : 'miss' };
}

module.exports = { duration:850, list:cards, hand:hand, inspect:inspect, area:area, spread:spread };

};
__registry["src/platform/shared.js"] = function(module, exports, require){
'use strict';

/**
 * wx / tt 共用适配器实现。
 * 两端 API 命名高度一致，差异以「数据」形式注入（spec.quirks），不写平台分支。
 * SPEC-R2.2 R4.4 R4.5
 */

var safe = require("src/platform/safe.js");
var tryCall = safe.tryCall;

var FALLBACK_INSET_TOP = 44;
var FALLBACK_INSET_BOTTOM = 34;

function pickNumber(value, fallback) {
  return typeof value === 'number' && isFinite(value) ? value : fallback;
}

function normalizeTouches(list) {
  var out = [];
  if (!list) return out;
  for (var i = 0; i < list.length; i++) {
    var t = list[i] || {};
    out.push({
      id: typeof t.identifier === 'number' ? t.identifier : i,
      x: pickNumber(t.clientX, pickNumber(t.x, 0)),
      y: pickNumber(t.clientY, pickNumber(t.y, 0))
    });
  }
  return out;
}

function createAdapter(spec) {
  var api = spec.api || null;
  var name = spec.name;
  var quirks = spec.quirks || {};

  var mainCanvas = null;
  var audioSerial = 0;

  function has(fnName) {
    return !!api && typeof api[fnName] === 'function';
  }

  function call(fnName, args, label) {
    if (!has(fnName)) return null;
    return tryCall(function () {
      return api[fnName].apply(api, args || []);
    }, label || fnName);
  }

  var capabilities = {
    canvas: has('createCanvas'),
    offscreenCanvas: has('createCanvas'),
    image: has('createImage'),
    touch: has('onTouchStart'),
    login: has('login'),
    request: has('request'),
    audio: has('createInnerAudioContext'),
    rewardedAd: has('createRewardedVideoAd'),
    bannerAd: has('createBannerAd'),
    interstitialAd: has('createInterstitialAd'),
    share: has('shareAppMessage'),
    shareMenu: has('showShareMenu'),
    vibrate: has('vibrateShort'),
    frameRate: has('setPreferredFramesPerSecond'),
    clipboard: has('setClipboardData'),
    menuButton: has('getMenuButtonBoundingClientRect'),
    resize: has('onWindowResize'),
    exit: has('exitMiniProgram'),
    storage: has('getStorageSync') && has('setStorageSync')
  };

  function now() {
    if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function canvas() {
    if (mainCanvas) return mainCanvas;
    mainCanvas = call('createCanvas', [], 'createCanvas');
    return mainCanvas;
  }

  function screen() {
    var info = null;
    if (has('getWindowInfo')) info = call('getWindowInfo', [], 'getWindowInfo');
    if (!info) info = call('getSystemInfoSync', [], 'getSystemInfoSync');
    if (!info) info = {};
    /* 统一取「可绘制窗口」尺寸；老版本只有 screenWidth，按降级链兜底 SPEC-R4.3 */
    var width = pickNumber(info.windowWidth, pickNumber(info.screenWidth, 375));
    var height = pickNumber(info.windowHeight, pickNumber(info.screenHeight, 667));
    var dpr = pickNumber(info.pixelRatio, 1);
    var safeArea = info.safeArea && typeof info.safeArea === 'object' ? info.safeArea : null;

    var insets = {
      top: safeArea ? pickNumber(safeArea.top, FALLBACK_INSET_TOP) : FALLBACK_INSET_TOP,
      bottom: safeArea ? pickNumber(height - pickNumber(safeArea.bottom, height), FALLBACK_INSET_BOTTOM) : FALLBACK_INSET_BOTTOM,
      left: safeArea ? pickNumber(safeArea.left, 0) : 0,
      right: safeArea ? pickNumber(width - pickNumber(safeArea.right, width), 0) : 0
    };

    var menu = null;
    if (capabilities.menuButton) {
      var rect = call('getMenuButtonBoundingClientRect', [], 'getMenuButtonBoundingClientRect');
      if (rect && typeof rect.top === 'number') menu = rect;
    }

    return {
      width: width,
      height: height,
      dpr: dpr,
      insets: insets,
      statusBarHeight: pickNumber(info.statusBarHeight, insets.top),
      menu: menu,
      platform: info.platform || 'unknown',
      system: info.system || '',
      brand: info.brand || '',
      model: info.model || ''
    };
  }

  function onTouch(handler) {
    if (!capabilities.touch) return function () {};
    var down = function (e) { handler({ type: 'start', changed: normalizeTouches(e && e.changedTouches), all: normalizeTouches(e && e.touches) }); };
    var move = function (e) { handler({ type: 'move', changed: normalizeTouches(e && e.changedTouches), all: normalizeTouches(e && e.touches) }); };
    var end = function (e) { handler({ type: 'end', changed: normalizeTouches(e && e.changedTouches), all: normalizeTouches(e && e.touches) }); };
    var cancel = function (e) { handler({ type: 'cancel', changed: normalizeTouches(e && e.changedTouches), all: [] }); };
    call('onTouchStart', [down], 'onTouchStart');
    call('onTouchMove', [move], 'onTouchMove');
    call('onTouchEnd', [end], 'onTouchEnd');
    call('onTouchCancel', [cancel], 'onTouchCancel');
    return function () {
      call('offTouchStart', [down], 'offTouchStart');
      call('offTouchMove', [move], 'offTouchMove');
      call('offTouchEnd', [end], 'offTouchEnd');
      call('offTouchCancel', [cancel], 'offTouchCancel');
    };
  }

  function subscribe(fnName, handler) {
    if (!has(fnName)) return function () {};
    var wrapped = function (res) {
      try {
        handler(res);
      } catch (err) {
        safe.warn(fnName + ' handler', err);
      }
    };
    call(fnName, [wrapped], fnName);
    var offName = 'off' + fnName.slice(2);
    return function () {
      call(offName, [wrapped], offName);
    };
  }

  function onShow(handler) { return subscribe('onShow', handler); }
  function onHide(handler) { return subscribe('onHide', handler); }
  function onResize(handler) { return subscribe('onWindowResize', handler); }

  function onError(handler) {
    var offs = [];
    if (has('onError')) offs.push(subscribe('onError', handler));
    if (has('onUnhandledRejection')) offs.push(subscribe('onUnhandledRejection', handler));
    return function () {
      for (var i = 0; i < offs.length; i++) offs[i]();
    };
  }

  function login() {
    if (!capabilities.login) return Promise.reject(new Error('login unsupported'));
    return new Promise(function (resolve, reject) {
      api.login({
        success: function (res) {
          resolve({
            code: res && res.code ? res.code : '',
            anonymousCode: res && res.anonymousCode ? res.anonymousCode : '',
            isLogin: !!(res && res.isLogin)
          });
        },
        fail: function (err) { reject(err || new Error('login fail')); }
      });
    });
  }

  function request(options) {
    if (!capabilities.request) return Promise.reject(new Error('request unsupported'));
    var opts = options || {};
    return new Promise(function (resolve, reject) {
      var timer = null;
      var settled = false;
      var finish = function (fn, payload) {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        fn(payload);
      };
      api.request({
        url: opts.url,
        method: opts.method || 'GET',
        data: opts.data,
        header: opts.header || {},
        dataType: opts.dataType || 'json',
        timeout: opts.timeout || 8000,
        success: function (res) {
          finish(resolve, { statusCode: res.statusCode, data: res.data, header: res.header || {} });
        },
        fail: function (err) {
          finish(reject, err || new Error('request fail'));
        }
      });
      /* 平台 timeout 在低版本不生效，自行兜底 SPEC-R9.1 */
      timer = setTimeout(function () {
        finish(reject, new Error('request timeout'));
      }, (opts.timeout || 8000) + 500);
    });
  }

  var storage = {
    get: function (key) {
      var value = call('getStorageSync', [key], 'getStorageSync');
      if (value === '' || typeof value === 'undefined' || value === null) return null;
      return value;
    },
    set: function (key, value) {
      if (!capabilities.storage) return false;
      var ok = tryCall(function () {
        api.setStorageSync(key, value);
        return true;
      }, 'setStorageSync');
      return ok === true;
    },
    remove: function (key) {
      return call('removeStorageSync', [key], 'removeStorageSync') !== null;
    },
    info: function () {
      var info = call('getStorageInfoSync', [], 'getStorageInfoSync');
      if (!info) return null;
      return { currentSize: pickNumber(info.currentSize, 0), limitSize: pickNumber(info.limitSize, 10240) };
    }
  };

  /**
   * 广告工厂：只负责创建原生对象，业务时序在 services/ad.js。SPEC-R10.1
   * 任何一端缺失能力时返回 null，由上层降级。
   */
  function createRewardedVideoAd(options) {
    return call('createRewardedVideoAd', [options || {}], 'createRewardedVideoAd');
  }

  function createBannerAd(options) {
    return call('createBannerAd', [options || {}], 'createBannerAd');
  }

  function createInterstitialAd(options) {
    return call('createInterstitialAd', [options || {}], 'createInterstitialAd');
  }

  function createAudio(src) {    if (!capabilities.audio) return null;
    var raw = call('createInnerAudioContext', [], 'createInnerAudioContext');
    if (!raw) return null;
    audioSerial += 1;
    tryCall(function () { raw.src = src; }, 'audio.src');
    return {
      id: 'audio-' + audioSerial,
      play: function () { tryCall(function () { raw.play(); }, 'audio.play'); },
      pause: function () { tryCall(function () { raw.pause(); }, 'audio.pause'); },
      stop: function () { tryCall(function () { raw.stop(); }, 'audio.stop'); },
      destroy: function () { tryCall(function () { raw.destroy(); }, 'audio.destroy'); },
      setLoop: function (loop) { tryCall(function () { raw.loop = !!loop; }, 'audio.loop'); },
      setVolume: function (volume) { tryCall(function () { raw.volume = volume; }, 'audio.volume'); },
      onEnded: function (cb) {
        if (typeof raw.onEnded === 'function') tryCall(function () { raw.onEnded(cb); }, 'audio.onEnded');
      },
      onError: function (cb) {
        if (typeof raw.onError === 'function') tryCall(function () { raw.onError(cb); }, 'audio.onError');
      },
      seek: function (time) { tryCall(function () { raw.seek(time); }, 'audio.seek'); }
    };
  }

  function share(options) {
    var opts = options || {};
    var payload = { title: opts.title || '', imageUrl: opts.imageUrl || '', query: opts.query || '' };
    if (quirks.shareExtra) {
      for (var key in quirks.shareExtra) {
        if (Object.prototype.hasOwnProperty.call(quirks.shareExtra, key)) payload[key] = quirks.shareExtra[key];
      }
    }
    return call('shareAppMessage', [payload], 'shareAppMessage') !== null;
  }

  function showShareMenu(options) {
    var opts = options || {};
    call('showShareMenu', [{ withShareTicket: !!opts.withShareTicket, menus: opts.menus }], 'showShareMenu');
    if (typeof opts.onShare === 'function') {
      call('onShareAppMessage', [opts.onShare], 'onShareAppMessage');
    }
  }

  function vibrate(type) {
    call('vibrateShort', [{ type: type || 'medium' }], 'vibrateShort');
  }

  function setFrameRate(fps) {
    call('setPreferredFramesPerSecond', [fps], 'setPreferredFramesPerSecond');
  }

  function setKeepScreenOn(on) {
    call('setKeepScreenOn', [{ keepScreenOn: !!on }], 'setKeepScreenOn');
  }

  function clipboardWrite(text) {
    call('setClipboardData', [{ data: String(text) }], 'setClipboardData');
  }

  function launchOptions() {
    var opts = call('getLaunchOptionsSync', [], 'getLaunchOptionsSync');
    if (!opts) return { scene: 0, query: {} };
    return { scene: pickNumber(opts.scene, 0), query: opts.query || {} };
  }

  function exit() {
    if (!capabilities.exit) return false;
    return call('exitMiniProgram', [{}], 'exitMiniProgram') !== null;
  }

  function raf(callback) {
    if (typeof requestAnimationFrame === 'function') {
      return requestAnimationFrame(callback);
    }
    /* 仅适配层允许 setTimeout SPEC-R6.5 */
    return setTimeout(function () { callback(now()); }, 16);
  }

  return {
    name: name,
    isWx: name === 'wx',
    isTt: name === 'tt',
    isH5: false,
    capabilities: capabilities,
    now: now,
    canvas: canvas,
    createCanvas: function () { return call('createCanvas', [], 'createCanvas'); },
    createImage: function () { return call('createImage', [], 'createImage'); },
    screen: screen,
    onTouch: onTouch,
    onShow: onShow,
    onHide: onHide,
    onResize: onResize,
    onError: onError,
    login: login,
    request: request,
    storage: storage,
    createAudio: createAudio,
    createRewardedVideoAd: createRewardedVideoAd,
    createBannerAd: createBannerAd,
    createInterstitialAd: createInterstitialAd,
    share: share,
    showShareMenu: showShareMenu,
    vibrate: vibrate,
    setFrameRate: setFrameRate,
    setKeepScreenOn: setKeepScreenOn,
    clipboardWrite: clipboardWrite,
    launchOptions: launchOptions,
    exit: exit,
    raf: raf,
    cancelRaf: function (id) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
      else clearTimeout(id);
    }
  };
}

module.exports = { createAdapter: createAdapter };

};
__registry["src/platform/safe.js"] = function(module, exports, require){
'use strict';

/**
 * 平台层安全调用工具。SPEC-R4.2
 * 所有可选平台 API 必须经此包裹：成功返回结果，失败返回 null 并告警，永不抛错。
 */

function warn(label, err) {
  var msg = err && err.message ? err.message : String(err);
  if (typeof console !== 'undefined' && console.warn) {
    console.warn('[platform] ' + label + ' 调用失败: ' + msg);
  }
}

function tryCall(fn, label) {
  try {
    return fn();
  } catch (err) {
    warn(label, err);
    return null;
  }
}

module.exports = { tryCall: tryCall, warn: warn };

};
__registry["src/render/card-view.js"] = function(module, exports, require){
'use strict';

/* 航空纪念章：每张牌同时用轮廓、文字和颜色识别。 */
var ui = require("src/render/ui.js");
var art = require("src/render/icons.js");
var draw = require("src/render/draw.js");
var cards = require("src/scenes/cards.js").list;
var fill=draw.fillRoundRect, edge=draw.strokeRoundRect;
var ivory='#FFF3D6', gold='#E8BB71', ink='#10343A';
var colors=['#087D78','#BD4833','#285B87','#75436A'];
var SHIELD=[-26,-23,0,-34,26,-23,24,6,17,20,0,33,-17,20,-24,6];
var ARROW=[0,-36,11,-20,5,-20,5,-8,-5,-8,-5,-20,-11,-20];
var WING=[-32,-10,-10,-10,-10,12,-25,6];

function emblem(c,id,x,y,k,color) {
  function line(a,b,u,v,w,col) { art.line(c,a,b,u,v,w,col || ivory); }
  function disk(a,b,r,col) { art.disk(c,a,b,r,col); }
  c.save();
  c.translate(x,y);
  c.scale(k,k);
  if (id==='shield') {
    art.polygon(c,0,0,1,SHIELD,ivory);
    art.polygon(c,0,0,.8,SHIELD,color);
    art.star(c,0,-3,15);
  } else if (id==='cross') {
    for (var i=0; i<4; i++) {
      art.polygon(c,0,0,1,ARROW,ivory);
      c.rotate(Math.PI/2);
    }
    disk(0,0,7,gold);
  } else if (id==='scan') {
    line(7,7,26,26,12);
    line(13,13,24,24,6,gold);
    disk(-6,-6,25,ivory);
    disk(-6,-6,20,color);
    art.spark(c,-6,-6,14,gold);
    line(-18,-13,-14,-17,3);
  } else {
    for (var j=0;j<2;j++) {
      art.polygon(c,0,0,1,WING,gold);
      line(-22,11,-14,14,3,gold);
      c.scale(-1,1);
    }
    disk(0,-13,17,ivory);
    disk(0,-13,10,color);
    fill(c,-21,-9,42,34,6,ivory);
    disk(0,4,6,color);
    line(0,6,0,14,5,color);
  }
  c.restore();
}

// 图集顺序与 cards.list 一致。原图加载期间用绘制的徽章兜底。
function portrait(v,i,x,y,w,h,used) {
  var c=v.c, atlas=v.illustrations && v.illustrations.cards;
  var tone=used ? '#435859' : colors[i];
  fill(c,x,y,w,h,9,tone);
  c.save();
  if (used) c.globalAlpha=.35;
  if (atlas && c.drawImage && atlas.width && atlas.height) {
    var sw=atlas.width/2, sh=atlas.height/2;
    // 避开拼图交界处的相邻色带。
    if (c.clip) {
      draw.pathRoundRect(c,x,y,w,h,9);
      c.clip();
    }
    c.drawImage(atlas,i%2*sw+1,Math.floor(i/2)*sh+1,sw-2,sh-2,x,y,w,h);
  } else {
    emblem(c,cards[i].id,x+w/2,y+h/2,h/100,tone);
  }
  c.restore();
  edge(c,x,y,w,h,9,used ? '#607878' : gold,2);
}

var numbers=['I','II','III','IV'];
function hand(v,s) {
  var c=v.c, h=s.hand;
  for (var i=0;i<cards.length;i++) {
    var card=cards[i], r=s.layout[card.id], used=h.used[card.id];
    var active=(h.peek || h.drag || h.selected)===card;
    var hover=!used && !s.modal && s.phase==='player' && ui.interaction(v.input,r);
    var zoom=r.w/164;
    var w=164, height=r.h/zoom, mid=w/2, tone=used ? '#395656' : colors[i];
    var dealt=Math.max(0,1-(s.elapsed-i*45)/300);
    var lift=active ? 22 : hover ? 14 : 0;
    c.save();
    if (s.phase==='ai') c.globalAlpha=.65;
    c.translate(r.x+r.w/2,r.y+r.h/2-lift+Math.min(1,dealt)*Math.min(1,dealt)*36);
    c.scale(zoom,zoom);
    c.rotate(active ? 0 : (i-1.5)*.067);
    c.translate(-mid,-height/2);
    fill(c,0,7,w,height,14,'rgba(0,11,14,.65)');
    if (active) {
      edge(c,-2,-2,w+4,height+4,16,'#FEC651',6);
      edge(c,-6,-6,w+12,height+12,20,'rgba(255,204,97,.29)',4);
    }
    fill(c,0,0,w,height,14,used ? '#536461' : '#E4B059');
    fill(c,3,3,w-6,height-6,12,used ? '#203B3B' : ivory);
    edge(c,7,7,w-14,height-14,9,used ? '#6B7F79' : '#B58644',1.7);
    var ph=Math.min(108,height-87);
    portrait(v,i,9,9,w-18,ph,used);
    if (active && !used && c.clip) {
      // 选中的金箔反光只扫过画面，不降低文字对比度。
      var sweep=(s.elapsed%2200)/720;
      if (sweep<1) {
        c.save();
        draw.pathRoundRect(c,9,9,w-18,ph,9);
        c.clip();
        var dx=-48+sweep*(w+108);
        art.polygon(c,dx,9,1,[0,0,26,0,-9,ph,-35,ph],'rgba(255,255,225,.32)');
        art.polygon(c,dx+35,9,1,[0,0,7,0,-28,ph,-35,ph],'rgba(255,255,225,.24)');
        c.restore();
      }
    }
    var line=9+ph;
    // 牌序压印放在画框下沿，避免遮挡兔子面部。
    if (height>=204) {
      art.disk(c,mid,line,17,gold);
      art.disk(c,mid,line,14,tone);
      ui.display(c,numbers[i],mid,line,17,ivory);
      art.line(c,20,line+12,mid-23,line+12,1.5,gold);
      art.line(c,mid+23,line+12,w-20,line+12,1.5,gold);
    }
    if (height<204) {
      art.disk(c,19,19,17,gold);
      art.disk(c,19,19,15,tone);
      ui.display(c,numbers[i],19,19,17,ivory);
    }
    var ty=height>=204 ? line+18+(height-line-58)/2 : line+(height-line-42)/2;
    ui.display(c,card.name,mid,ty,height<204 ? 28 : 32,used ? '#ADBEB3' : ink);
    art.spark(c,26,ty,5,used ? '#708784' : gold);
    art.spark(c,w-26,ty,5,used ? '#708784' : gold);
    fill(c,11,height-42,w-22,32,7,tone);
    ui.label(c,used ? '已使用' : active && !h.drag && !h.peek ? '点击取消' : card.effect,mid,height-26,22,used ? '#B7C5B9' : ivory);
    c.restore();
  }
}

// 长按只查看，不改变已选的道具。图鉴浮在棋盘上方，手指不会遮住说明。
function inspect(v,s) {
  var c=v.c, h=s.hand, i=cards.indexOf(h.peek);
  if (i<0) return;
  var t=Math.min(1,(h.held-310)/130);
  var y=s.layout.board.y+(s.layout.board.row || s.layout.board.cell)*5;
  var bounds=v.bounds;
  c.save();
  c.fillStyle='rgba(3,22,25,.60)';
  c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h);
  c.translate(375,y+25*(1-t));
  var scale=.91+.09*(1-Math.pow(1-t,3));
  c.scale(scale,scale);
  ui.panel(c,-268,-318,536,636);
  var tone=colors[i];
  portrait(v,i,-245,-295,490,326,false);
  art.disk(c,0,31,37,gold);
  art.disk(c,0,31,33,tone);
  emblem(c,h.peek.id,0,31,.73,tone);
  ui.wings(c,0,112,82,.83,'#B6803B');
  ui.display(c,h.peek.name,0,112,56,ink);
  var lines=h.peek.hint.split(' · ');
  ui.label(c,lines[0],0,169,29,tone);
  ui.label(c,lines[1],0,213,28,ink);
  fill(c,-219,247,438,46,10,tone);
  ui.label(c,'拖到棋盘使用  ·  松手收起',0,271,24,ivory);
  c.restore();
}

module.exports = { hand:hand, inspect:inspect, emblem:emblem, portrait:portrait };

};
__registry["src/render/aviators.js"] = function(module, exports, require){
'use strict';

var solid=require("src/render/solid.js");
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

};
__registry["src/render/sky.js"] = function(module, exports, require){
'use strict';

/* 同一张旅行海报延伸至安全区外，横屏时仍保留中央取景。 */
var ui = require("src/render/ui.js");
var art = require("src/render/icons.js");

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

};
__registry["src/render/card-cinematic.js"] = function(module, exports, require){
'use strict';

var art=require("src/render/icons.js");
var ui=require("src/render/ui.js");
var board=require("src/render/board.js");
var table=require("src/render/table.js");
var stamps=require("src/render/card-view.js");
var cards=require("src/scenes/cards.js");
var gold='#FFD27B', white='#FFF7DB', ink='#101E29';
var styles={
  shield:['护航就位','#086E68','#6AFFDF'],
  scan:['侦察报告','#184981','#74DEFF'],
  cross:['十字扩散','#A63414','#FFAC40'],
  skip:['禁飞令','#602459','#FF97DC']
};
var tau=Math.PI*2;

function clamp(x) { return Math.max(0,Math.min(1,x)); }
function out(x) { return 1-Math.pow(1-clamp(x),3); }
function ring(c,x,y,r,width,color) {
  c.beginPath();
  c.arc(x,y,r,0,tau);
  c.strokeStyle=color;
  c.lineWidth=width;
  c.stroke();
}

// 让出目标所在半区。横幅、飞行徽章与落点共享一条时间线。
function ribbon(v,s,fx,t,style,below) {
  var c=v.c,b=s.layout.board, n=b.row || b.cell;
  var k=Math.min(b.cell/63,n/48);
  var y=b.y+n*(below ? 7.65 : 2.35);
  var entry=out(t/.19), exit=Math.pow(clamp((t-.73)/.27),2);
  var id=fx.id, detail=id==='shield' ? '我方保护' : id==='scan' ? s.hand.intel.type :
    id==='cross' ? '波及 '+fx.area.length+' 格' : '对手休战一轮';
  var index=cards.list.findIndex(function (card) { return card.id===id; });
  c.save();
  c.globalAlpha=clamp(t*10)*(1-exit);
  c.translate(375+(entry-1+exit)*540*k,y);
  c.scale(k,k);
  c.rotate(-.064);
  for (var i=0;i<9;i++) {
    var offset=((t*670+i*173)%560)-300;
    var h=(i%2 ? 1 : -1)*(68+i*3);
    art.line(c,offset-72,h,offset+33,h,2+i%3,i%2 ? style[2] : gold);
  }
  art.polygon(c,0,6,1,[-265,-66,278,-66,243,66,-295,66],'#1F1013');
  art.polygon(c,0,0,1,[-265,-66,278,-66,243,66,-295,66],ink,gold,4);
  art.polygon(c,0,0,1,[-255,-58,266,-58,235,58,-285,58],style[1]);
  art.polygon(c,0,0,1,[-60,-58,244,-58,210,58,-94,58],'rgba(0,0,0,.23)');
  c.save();
  c.translate(-174,0);
  c.rotate(-.08+.14*t);
  stamps.portrait(v,index,-111,-77,222,154,false);
  c.restore();
  ui.display(c,style[0],65,-19,48,white);
  ui.label(c,board.coord(fx.cell)+'  ·  '+detail,65,30,25,style[2]);
  art.spark(c,212,-24,10+6*Math.sin(t*tau),gold);
  c.restore();
}

function seal(c,id,x,y,size,style) {
  art.disk(c,x,y,size+4,gold);
  art.disk(c,x,y,size,ink);
  art.disk(c,x,y,size-4,style[1]);
  stamps.emblem(c,id,x,y,size/46,style[1]);
}

function fly(c,from,to,t,id,style,size) {
  var u=1-Math.pow(1-t,2), x,y;
  for (var j=9;j>=0;j--) {
    var f=Math.max(0,u-j*.021);
    x=from.x+(to.x-from.x)*f;
    y=from.y+(to.y-from.y)*f-Math.sin(f*Math.PI)*96;
    if (j) art.disk(c,x,y,(10-j)*1.6,j%2 ? style[2] : gold);
  }
  seal(c,id,x,y,size*(.55+.55*Math.sin(t*Math.PI)),style);
}

function radar(c,p,n,t,tone) {
  c.save();
  c.translate(p.x,p.y);
  var r=n*(1.1-.65*out(t));
  ring(c,0,0,r,3,tone);
  ring(c,0,0,r*1.32,1.5,white);
  c.rotate(t*tau*1.6);
  for (var j=0;j<12;j++) {
    c.rotate(.09);
    art.line(c,0,0,r,0,3,j===11 ? white : 'rgba(100,231,255,.32)');
  }
  c.restore();
}

function burst(c,fx,b,p,n,t) {
  var f=out(t*1.7);
  for (var j=0;j<fx.area.length;j++) {
    var q=table.center(b,fx.area[j]);
    var x=p.x+(q.x-p.x)*f, y=p.y+(q.y-p.y)*f;
    art.line(c,p.x,p.y,x,y,n*.24,'rgba(255,93,9,.72)');
    art.line(c,p.x,p.y,x,y,n*.073,white);
    art.spark(c,x,y,n*(.12+.39*Math.sin(Math.PI*t)),white,'#FF7E1C');
    if (t>.28) ring(c,x,y,n*.58*out((t-.28)*2),3,gold);
  }
}

function render(v,s) {
  var fx=s.hand.fx;
  if (!fx || s.modal) return;
  var c=v.c,l=s.layout,b=l.board, id=fx.id, style=styles[id];
  var t=clamp(fx.age/cards.duration), n=b.row || b.cell;
  var p=table.center(b,fx.cell), r=l[id], from={x:r.x+r.w/2,y:r.y+r.h/2};
  if (id==='shield') {
    p={x:l.own.x+l.own.cell*(fx.cell.x+.5),y:l.own.y+l.own.cell*(fx.cell.y+.5)};
  }
  var below=id==='skip' || (id!=='shield' && fx.cell.y<5);
  c.save();
  c.globalAlpha=.28*clamp(t*6)*clamp((1-t)*4);
  c.fillStyle=ink;
  c.fillRect(b.x,b.y,b.cell*10,n*10);
  c.restore();
  ribbon(v,s,fx,t,style,below);
  c.save();
  c.globalAlpha=clamp((1-t)*5);
  if (t<.32) {
    fly(c,from,p,t/.32,id,style,n*.78);
  } else {
    var u=(t-.32)/.68;
    ring(c,p.x,p.y,n*(.22+out(u)*1.28),1+5*(1-u),style[2]);
    for (var i=0;i<12;i++) {
      var angle=i*tau/12+u*.25;
      var radius=n*(.22+out(u)*(1.22+i%3*.27));
      art.spark(c,p.x+Math.cos(angle)*radius,p.y+Math.sin(angle)*radius,n*.15*(1-u),i%2 ? style[2] : gold);
    }
    if (id==='cross') burst(c,fx,b,p,n,u);
    if (id==='scan') radar(c,p,n,u,style[2]);
    if (id==='shield') {
      seal(c,id,p.x,p.y,n*(.72-.34*u),style);
      ring(c,p.x,p.y,n*(1.33-.72*out(u)),4,white);
    }
    if (id==='skip') {
      var fox={x:375+l.distance,y:l.seat-l.actorWidth*.16};
      if (u<.42) fly(c,p,fox,u/.42,id,style,n*.73);
      else {
        var lock=out((u-.42)*6);
        for (var j=-5;j<=5;j++) {
          ring(c,fox.x+j*n*.32*lock,fox.y-Math.abs(j)*4,n*.19,5,gold);
        }
        seal(c,id,fox.x,fox.y,n*(1.1-.39*lock),style);
      }
    }
  }
  c.restore();
}

module.exports={render:render};

};
__registry["src/render/solid.js"] = function(module, exports, require){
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

};
__require("game.js");
})();
