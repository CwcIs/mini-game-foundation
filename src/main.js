'use strict';

/**
 * 装配根：依赖注入 + 场景注册。SPEC-R2.1 R2.2
 * 业务代码只依赖这里产出的 g，不直接碰平台全局。
 */

/* 小游戏模块系统不支持目录 index 解析，必须写全路径 SPEC-R2.5 */
var createPlatform = require('./platform/index.js').createPlatform;
var Logger = require('./core/logger');
var Storage = require('./core/storage');
var Viewport = require('./core/viewport');
var Input = require('./core/input');
var App = require('./core/app');
var loadConfig = require('./config').load;
var Request = require('./services/request');
var Account = require('./services/account');
var Ad = require('./services/ad');
var Share = require('./services/share');
var Audio = require('./services/audio');
var Save = require('./services/save');

var DESIGN = { width: 750, height: 1334 };

function boot(options) {
  var opts = options || {};
  var platform = opts.platform || createPlatform(opts.platformName);
  var config = loadConfig(platform.name);

  var logger = new Logger(platform, { level: opts.logLevel || 'info' });
  var viewport = new Viewport(platform, { design: DESIGN, landscape: config.game.deviceOrientation==='landscape' });
  var input = new Input(platform, viewport, logger);
  var storage = new Storage(platform, logger);

  var request = new Request(platform, logger, config.remote);
  var save = new Save({ storage: storage, logger: logger });
  var account = new Account({ platform: platform, logger: logger, storage: storage, request: request });
  var ad = new Ad({ platform: platform, logger: logger, ads: config.ads });
  var share = new Share({ platform: platform, logger: logger, config: config.share });
  var audio = new Audio({ platform: platform, logger: logger });

  var app = new App({ platform: platform, logger: logger, viewport: viewport, input: input });

  var g = {
    platform: platform,
    config: config,
    logger: logger,
    viewport: viewport,
    input: input,
    storage: storage,
    request: request,
    save: save,
    account: account,
    ad: ad,
    share: share,
    audio: audio,
    app: app,
    design: DESIGN,
    launch: platform.launchOptions()
  };

  app.orientationScreen = require('./render/rotate');
  app.setContext(g);
  app.register('boot', require('./scenes/boot'));
  app.register('home', require('./scenes/home'));
  app.register('placement', require('./scenes/placement'));
  app.register('battle', require('./scenes/battle'));
  /* 占位场景保留为平台自检用例，不进入正常流程 */
  app.register('placeholder', require('./scenes/placeholder'));

  /* 预留：接入自有错误上报接口后在此绑定 SPEC-R9.6 */
  logger.setReporter(null);

  if (opts.autoStart === false) {
    app.init('boot');
  } else {
    app.start('boot');
  }

  return { app: app, g: g, platform: platform, config: config, logger: logger };
}

module.exports = { boot: boot, DESIGN: DESIGN };
