'use strict';

/**
 * 配置装配：config/ 是唯一配置源，代码里不出现任何魔法值。SPEC-R2.4 R10.1 R11.1
 * 小游戏运行时不能直接加载 JSON，数据由 tools/build.mjs 渲染成 src/config-data.js。
 */

var DATA = require('./config-data');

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
