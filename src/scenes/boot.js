'use strict';

/**
 * 启动场景：完成一次性初始化后立即进入玩法。SPEC-R2.1 R6.3
 * 真实项目可在此加载远程配置、热更检测、隐私弹窗。
 */

var draw = require('../render/draw');

var frames = 0;

module.exports = {
  id: 'boot',

  enter: function (g) {
    frames = 0;
    g.logger.info('boot 场景进入', g.platform.name);
    g.save.load();
    g.share.enableMenu();
    /* 账号初始化不阻塞进入玩法 SPEC-R9.4 */
    g.account.ensure().then(function (snapshot) {
      g.logger.info('账号状态', snapshot.state, snapshot.reason);
    });
  },

  update: function (dt, g) {
    frames += 1;
    if (frames >= 1) g.app.setScene('placeholder');
  },

  render: function (g) {
    var ctx = g.app.ctx2d;
    var vp = g.viewport;
    draw.text(ctx, '初始化中…', vp.design.width / 2, vp.design.height / 2, {
      size: 34,
      color: draw.THEME.sub,
      align: 'center'
    });
    draw.text(ctx, 'platform: ' + g.platform.name, vp.design.width / 2, vp.design.height / 2 + 60, {
      size: 24,
      color: draw.THEME.sub,
      align: 'center'
    });
  },

  exit: function () {
    frames = 0;
  }
};
