'use strict';

/**
 * 微信小游戏适配器。SPEC-R2.2
 * 只做「绑定全局对象 + 注入平台差异」，实现全部在 shared.js。
 */

var createAdapter = require('./shared').createAdapter;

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
