'use strict';

/**
 * 微信小游戏 / 抖音小游戏统一入口。SPEC-R1.2 R2.4
 * 平台识别与全部平台能力都在 src/platform/ 内完成，本文件只做启动。
 */

var main = require('./src/main');

main.boot();
