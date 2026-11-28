'use strict';

/**
 * 配置装配：config/ 是唯一配置源，代码里不出现任何魔法值。SPEC-R2.4 R10.1 R11.1
 */

var baseGame = require('../config/game.base.json');
var platformTable = require('../config/platform.json');
var adsTable = require('../config/ads.json');
var shareTable = require('../config/share.json');
var remote = require('../config/remote.json');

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
  var per = platformTable[platformName] || {};
  var share = shareTable[platformName] || shareTable.wx || {};
  return {
    platform: platformName,
    game: mergeShallow(baseGame, per.game || {}),
    project: per.projectConfig || {},
    ads: adsTable[platformName] || {},
    share: share,
    remote: remote
  };
}

module.exports = { load: load };
