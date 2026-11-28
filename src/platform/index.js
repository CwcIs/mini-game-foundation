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
  if (name === 'wx') return require('./wx').create();
  if (name === 'tt') return require('./tt').create();
  if (name === 'h5') return require('./h5').create();
  if (name === 'mock') return require('./mock').create();
  throw new Error('[platform] 无法识别运行环境：既无 wx/tt 全局，也不在浏览器中');
}

module.exports = {
  createPlatform: createPlatform,
  detect: detect
};
