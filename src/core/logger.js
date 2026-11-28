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
