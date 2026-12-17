'use strict';

var ui = require('../render/ui');
var fill = require('../render/draw').fillRoundRect;

/* 未提供短震动的设备不显示空开关。SPEC-R4.1 R8.4 */
function settingsLayout(g, layout, y, manual) {
  var sound = g.platform.capabilities.audio;
  var vibration = g.platform.capabilities.vibrate;
  var left = manual ? 54 : 94;
  var right = 750-left;
  layout.sound = sound ? ui.rect(left,y,94,94) : null;
  layout.vibration = vibration ? ui.rect(right-94,y,94,94) : null;
  if (sound) left += 112;
  if (vibration) right -= 112;
  if (manual) {
    layout.placement = ui.rect(left,y,(right-left-18)/2,94);
    left += layout.placement.w+18;
  }
  layout.rules = ui.rect(left,y,right-left,94);
}

function settings(g,v,l,locked) {
  var muted = g.audio.muted;
  var buzz = g.save.data.vibration;
  if (l.sound) ui.button(v,l.sound,'',muted ? 'off' : 'light',muted ? 'muted' : 'sound',locked);
  if (l.placement) ui.button(v,l.placement,'手动布阵','light','grid',locked);
  ui.button(v,l.rules,'玩法说明','light','book',locked);
  if (l.vibration) ui.button(v,l.vibration,'',buzz ? 'light' : 'off',buzz ? 'vibrate' : 'still',locked);
}

function toggle(g,l,p) {
  if (l.sound && ui.clicked(l.sound,p)) {
    g.audio.setMuted(!g.audio.muted);
    g.save.patch({ muted: g.audio.muted });
    g.audio.cue('tap');
    return g.audio.muted ? '音效已关闭' : '音效已开启';
  }
  if (l.vibration && ui.clicked(l.vibration,p)) {
    var enabled = !g.save.data.vibration;
    g.save.patch({ vibration: enabled });
    if (enabled) vibrate(g,'light');
    g.audio.cue('tap');
    return enabled ? '振动已开启' : '振动已关闭';
  }
  return '';
}

function vibrate(g, kind) {
  if (g.platform.capabilities.vibrate && g.save.data.vibration) g.platform.vibrate(kind);
}

function toast(c, text, y, ttl) {
  if (ttl <= 0) return;
  c.globalAlpha = Math.min(1, ttl/170);
  fill(c,249,y-31,252,62,31,'#145554');
  ui.label(c,text,375,y,26,'#FFF');
  c.globalAlpha = 1;
}

module.exports = { settingsLayout: settingsLayout, settings: settings, toggle: toggle, vibrate: vibrate, toast: toast };
