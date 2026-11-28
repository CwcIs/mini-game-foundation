'use strict';

/**
 * 抖音小游戏适配器。SPEC-R2.2
 * 抖音在分享渠道、广告位参数上与微信存在差异，差异只允许写在这里或 config/ 中。
 */

var createAdapter = require('./shared').createAdapter;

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
