'use strict';

/**
 * 占位场景：骨架自检用，验证「输入 → 循环 → 存档 → 广告 → 分享 → 震动」全链路。
 * 玩法由后续实际需求替换本文件（保持场景契约不变即可）。SPEC-R2.1 R2.4
 */

var draw = require('../render/draw');
var THEME = draw.THEME;

var state = null;

function layout(g) {
  var vp = g.viewport;
  var W = vp.design.width;
  var margin = 48;
  var innerW = W - margin * 2;
  var half = (innerW - 24) / 2;
  var top = vp.insets.top + 24;
  return {
    W: W,
    H: vp.design.height,
    margin: margin,
    title: { x: W / 2, y: top + 30 },
    sub: { x: W / 2, y: top + 80 },
    panel: { x: margin, y: top + 120, w: innerW, h: 150 },
    circle: { cx: W / 2, cy: top + 490, r: 165 },
    message: { x: W / 2, y: top + 700 },
    adBtn: { x: margin, y: top + 760, w: half, h: 96 },
    shareBtn: { x: margin + half + 24, y: top + 760, w: half, h: 96 },
    resetBtn: { x: margin, y: top + 876, w: innerW, h: 76 },
    footer: { x: W / 2, y: top + 1000 },
    fps: { x: W - margin, y: top + 1000 }
  };
}

function inRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function reasonText(reason) {
  var table = {
    unconfigured: '未配置广告位',
    unsupported: '当前端不支持',
    cooldown: '冷却中',
    aborted: '提前关闭，未发奖',
    timeout: '超时未完成',
    'ad-error': '广告加载失败',
    'show-failed': '广告展示失败',
    busy: '请稍候',
    'create-failed': '广告创建失败'
  };
  return table[reason] || String(reason);
}

function setMessage(text, duration) {
  state.message = text;
  state.messageLeft = typeof duration === 'number' ? duration : 2600;
}

function commitScore(g) {
  if (!state) return;
  if (state.score > state.best) {
    state.best = state.score;
    g.save.patch({ bestScore: state.best, playCount: g.save.data.playCount + 1 });
  }
}

function hitCircle(g, x, y) {
  var c = layout(g).circle;
  var dx = x - c.cx;
  var dy = y - c.cy;
  return dx * dx + dy * dy <= c.r * c.r;
}

function requestReward(g) {
  if (state.busyAd) return;
  state.busyAd = true;
  setMessage('正在拉取激励视频...', 4000);
  g.ad.showRewarded().then(function (res) {
    state.busyAd = false;
    if (res.ok) {
      state.score += 5;
      state.rewardCount = (state.rewardCount || 0) + 1;
      g.save.patch({ rewardCount: g.save.data.rewardCount + 1 });
      setMessage('完整观看 · +5 分', 3000);
      commitScore(g);
    } else {
      setMessage('未发奖 · ' + reasonText(res.reason), 3200);
    }
  });
}

function doShare(g) {
  g.share.share({ query: 'from=placeholder&score=' + state.score });
  setMessage('已触发分享 · 不影响发奖', 2600);
}

function doReset(g) {
  g.save.reset();
  state.best = 0;
  state.score = 0;
  state.combo = 0;
  setMessage('本地存档已重置', 2600);
}

module.exports = {
  id: 'placeholder',

  enter: function (g) {
    var data = g.save.data || g.save.load();
    state = {
      score: 0,
      best: data.bestScore || 0,
      combo: 0,
      taps: 0,
      rewardCount: 0,
      busyAd: false,
      message: '点中间圆 +1 分 · 看完整广告 +5 分',
      messageLeft: 4200,
      fps: 0
    };
    g.logger.info('placeholder 进入', 'best=' + state.best);
  },

  update: function (dt, g) {
    if (state.messageLeft > 0) {
      state.messageLeft -= dt;
      if (state.messageLeft <= 0) state.message = '';
    }

    var taps = g.input.consumeTaps();
    if (taps) {
      for (var i = 0; i < taps.length; i++) {
        var tap = taps[i];
        var L = layout(g);
        state.taps += 1;
        if (hitCircle(g, tap.x, tap.y)) {
          state.score += 1;
          state.combo += 1;
          g.platform.vibrate('light');
          setMessage('+1  连击 ×' + state.combo, 1200);
          commitScore(g);
        } else if (inRect(tap.x, tap.y, L.adBtn)) {
          requestReward(g);
        } else if (inRect(tap.x, tap.y, L.shareBtn)) {
          doShare(g);
        } else if (inRect(tap.x, tap.y, L.resetBtn)) {
          doReset(g);
        }
      }
    }
    state.fps = g.app.loop.fps;
  },

  render: function (g) {
    var ctx = g.app.ctx2d;
    var L = layout(g);
    var caps = g.platform.capabilities;

    draw.text(ctx, '骨架自检 · 占位玩法', L.title.x, L.title.y, { size: 44, weight: 'bold', align: 'center' });
    draw.text(ctx, '玩法待定，工程与规范已就位', L.sub.x, L.sub.y, { size: 24, color: THEME.sub, align: 'center' });

    /* 分数面板 */
    draw.fillRoundRect(ctx, L.panel.x, L.panel.y, L.panel.w, L.panel.h, 24, THEME.panel);
    draw.strokeRoundRect(ctx, L.panel.x, L.panel.y, L.panel.w, L.panel.h, 24, THEME.panelEdge, 2);
    draw.text(ctx, '得分', L.panel.x + 32, L.panel.y + 42, { size: 24, color: THEME.sub });
    draw.text(ctx, String(state.score), L.panel.x + 32, L.panel.y + 98, { size: 76, weight: 'bold' });
    draw.text(ctx, '最佳 ' + state.best, L.panel.x + L.panel.w - 32, L.panel.y + 42, { size: 26, color: THEME.sub, align: 'right' });
    draw.text(ctx, '连击 ×' + state.combo, L.panel.x + L.panel.w - 32, L.panel.y + 104, { size: 30, color: THEME.accent, align: 'right' });

    /* 点击圆 */
    ctx.beginPath();
    ctx.arc(L.circle.cx, L.circle.cy, L.circle.r, 0, Math.PI * 2);
    ctx.fillStyle = '#17315a';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = THEME.accent;
    ctx.stroke();
    draw.text(ctx, '点我', L.circle.cx, L.circle.cy - 14, { size: 52, weight: 'bold', align: 'center' });
    draw.text(ctx, '+1', L.circle.cx, L.circle.cy + 48, { size: 32, color: THEME.sub, align: 'center' });

    /* 提示条 */
    if (state.message) {
      draw.text(ctx, state.message, L.message.x, L.message.y, { size: 26, color: THEME.warn, align: 'center' });
    }

    /* 按钮 */
    var adColor = g.ad.available('rewarded') ? THEME.accentDeep : '#2a3550';
    draw.fillRoundRect(ctx, L.adBtn.x, L.adBtn.y, L.adBtn.w, L.adBtn.h, 20, adColor);
    draw.text(ctx, '看广告 +5', L.adBtn.x + L.adBtn.w / 2, L.adBtn.y + L.adBtn.h / 2, { size: 30, weight: 'bold', align: 'center' });

    draw.fillRoundRect(ctx, L.shareBtn.x, L.shareBtn.y, L.shareBtn.w, L.shareBtn.h, 20, '#2a3550');
    draw.text(ctx, '分享', L.shareBtn.x + L.shareBtn.w / 2, L.shareBtn.y + L.shareBtn.h / 2, { size: 30, align: 'center' });

    draw.fillRoundRect(ctx, L.resetBtn.x, L.resetBtn.y, L.resetBtn.w, L.resetBtn.h, 18, 'transparent');
    draw.strokeRoundRect(ctx, L.resetBtn.x, L.resetBtn.y, L.resetBtn.w, L.resetBtn.h, 18, '#33405c', 2);
    draw.text(ctx, '重置本地存档', L.resetBtn.x + L.resetBtn.w / 2, L.resetBtn.y + L.resetBtn.h / 2, { size: 26, color: THEME.sub, align: 'center' });

    /* 能力自检徽标 */
    var badgeY = L.footer.y + 40;
    var badgeX = L.margin;
    badgeX += draw.badge(ctx, '广告 ' + (caps.rewardedAd ? (g.ad.available('rewarded') ? '就绪' : '缺ID') : '不支持'), badgeX, badgeY, {
      color: g.ad.available('rewarded') ? THEME.ok : THEME.sub
    }) + 12;
    badgeX += draw.badge(ctx, '登录 ' + (caps.login ? '可用' : '不支持'), badgeX, badgeY, { color: THEME.sub }) + 12;
    draw.badge(ctx, '存储 ' + (caps.storage ? '可用' : '不支持'), badgeX, badgeY, { color: THEME.sub });

    draw.text(ctx, g.platform.name + ' · ' + g.platform.screen().model, L.footer.x, L.footer.y, {
      size: 22,
      color: THEME.sub,
      align: 'center'
    });
    draw.text(ctx, (state.fps || 0) + ' fps', L.fps.x, L.fps.y, { size: 22, color: THEME.sub, align: 'right' });
  },

  exit: function (g) {
    commitScore(g);
  },

  pause: function (g) {
    setMessage('已暂停 · 已在后台', 0);
  },

  resume: function (g) {
    setMessage('已回到前台', 2000);
  },

  resize: function (g) {
    /* 布局完全由 layout(g) 依视口计算，无需缓存重算 SPEC-R5.6 */
    g.logger.info('占位场景重算布局', g.viewport.describe().scale);
  },

  /* 仅测试/调试用：暴露内部状态与布局，便于自动化断言 */
  debug: function (g) {
    return { state: state, layout: layout(g) };
  }
};
