'use strict';

/**
 * 存档服务：schema 版本 + 迁移链 + 默认值兜底。SPEC-R8.3 R8.6
 * 本地存档只用于体验连续性，任何奖励判定必须服务端校验。
 */

var SCHEMA_VERSION = 1;
var STORE_NAME = 'save';

var DEFAULTS = {
  bestScore: 0,
  playCount: 0,
  totalScore: 0,
  rewardCount: 0,
  tutorialDone: false,
  createdAt: 0
};

/* 版本 n 的函数：把 version n 的数据迁到 n+1 */
var MIGRATIONS = {};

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
