/**
 * 把 config/*.json 渲染成 CommonJS 模块源码。
 * 小游戏运行时只加载 .js 模块，require('*.json') 会拼成 *.json.js 而报 module not defined，
 * 所以配置必须在构建期转成 JS；JSON 仍是唯一数据源（SPEC-R2.4）。
 */

import fs from 'node:fs';
import path from 'node:path';

const FILES = {
  gameBase: 'config/game.base.json',
  platform: 'config/platform.json',
  ads: 'config/ads.json',
  share: 'config/share.json',
  remote: 'config/remote.json'
};

export function renderConfigData(root) {
  const data = {};
  for (const key of Object.keys(FILES)) {
    const raw = fs.readFileSync(path.join(root, FILES[key]), 'utf8').replace(/^\uFEFF/, '');
    data[key] = JSON.parse(raw);
  }
  return "'use strict';\n\n"
    + '/* 自动生成：由 tools/build.mjs 从 config/*.json 渲染，请勿手改。改配置请改 JSON 后重新 build。 */\n\n'
    + 'module.exports = ' + JSON.stringify(data, null, 2) + ';\n';
}
