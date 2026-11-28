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
