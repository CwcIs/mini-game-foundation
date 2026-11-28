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
