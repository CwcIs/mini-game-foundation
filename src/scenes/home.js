'use strict';

/* 《起飞吧！机长》首页。插画载入与本地存档、按钮响应互不阻塞。SPEC-R5.3 R5.4 */
var draw = require('../render/draw');
var ui = require('../render/ui');
var sky = require('../render/sky');
var art = require('../render/icons');
var controls = require('./controls');
var guide = require('./guide');
var T = draw.THEME;
var state = null;

function loadArt(g,key) {
  if (!g.platform.capabilities.image) return;
  try {
    var image = g.platform.createImage();
    if (!image) return;
    image.onload = function () { g.illustrations[key] = image; };
    image.onerror = function () { g.logger.warn('首页插画载入失败',key); };
    image.src = 'assets/' + key + '.png';
  } catch (err) {
    g.logger.warn('使用简版首页',err.message);
  }
}

function layout(g) {
  state.view = ui.view(g);
  var vp = g.viewport;
  var end = Math.min(1246,1334 - vp.safeBottom - 28);
  var top = Math.max(62,vp.safeTop + 6);
  var l = {
    title: ui.rect(32,top,686,686/3),
    start: ui.rect(94,end-244,562,112),
    stats: ui.rect(66,end-426,618,144)
  };
  var height = Math.min(409,(l.stats.y - 81) - (top + 218));
  l.pilot = ui.rect(375-height*.75,top+225,height*1.5,height);
  controls.settingsLayout(g,l,end-94,true);
  guide.layout(l);
  state.layout = l;
}

function enter(g) {
  var data = g.save.data || g.save.load();
  if (!g.illustrations) {
    g.illustrations = {};
    loadArt(g,'title');
    loadArt(g,'pilot');
  }
  state = {
    time: 0, boost: 0, rulesOpen: false, note: '', ttl: 0,
    stats: [
      ['plane','对战场次',String(data.games || 0),'#3686E1'],
      ['cup','胜率',data.games ? Math.round(data.wins*100/data.games)+'%' : '—','#F7A812'],
      ['clock','最快获胜',data.bestTimeMs ? ui.formatTime(data.bestTimeMs) : '—','#F05A78']
    ]
  };
  layout(g);
}

function update(dt,g) {
  var l = state.layout;
  var p = ui.action(g.input);
  state.ttl -= dt;
  if (state.rulesOpen) {
    if (guide.update(state.guide,l,dt,g,p)) {
      state.rulesOpen = false;
      g.input.reset();
    }
    return;
  }
  state.time += dt;
  state.boost = Math.max(0,state.boost-dt);
  if (!p) return;
  if (ui.clicked(l.start,p) || ui.clicked(l.placement,p)) {
    g.audio.cue('tap');
    g.app.setScene(ui.clicked(l.start,p) ? 'battle' : 'placement');
    return;
  }
  if (ui.clicked(l.rules,p)) {
    g.audio.cue('tap');
    state.rulesOpen = true;
    state.guide = guide.open();
    state.ttl = 0;
    g.input.reset();
  } else if (ui.clicked(l.pilot,p)) {
    state.boost = 550;
    g.audio.cue('hit');
  } else {
    state.note = controls.toggle(g,l,p);
    if (state.note) state.ttl = 1100;
  }
}

function graphics(g, c, l) {
  var time = state.time;
  var image = g.illustrations;
  var title = l.title;
  if (image.title && c.drawImage) c.drawImage(image.title,title.x,title.y,title.w,title.h);
  else ui.label(c,'起飞吧！机长',375,title.y+115,90,'#FFDD52','bold','center','#452556',19);
  var lift = Math.sin(Math.PI*state.boost/550);
  var y = l.pilot.y + Math.sin(time/610)*10 - lift*35;
  var x = l.pilot.x + lift*13;
  if (image.pilot && c.drawImage) c.drawImage(image.pilot,x,y,l.pilot.w,l.pilot.h);
  else {
    art.disk(c,375,y+l.pilot.h/2,132,'#FFF');
    art.icon(c,'plane',375,y+l.pilot.h/2,166,T.accent);
  }
  if (lift > 0) {
    art.star(c,110-lift*18,y+l.pilot.h*.5,19*lift);
    art.star(c,628+lift*28,y+32,28*lift);
    art.star(c,617+lift*28,y+l.pilot.h*.94,19*lift);
  }
}

function stats(c,l) {
  var r = l.stats;
  var y = r.y;
  ui.panel(c,r.x,y,r.w,r.h,42);
  for (var i=0; i<3; i++) {
    var col = state.stats[i];
    var x = r.x+(i+.5)*r.w/3;
    if (i) draw.fillRoundRect(c,x-104,y+34,3,76,2,'#DAEBF8');
    var width = col[1].length*25;
    art.icon(c,col[0],x-width/2-6,y+44,32,col[3]);
    ui.label(c,col[1],x+21,y+44,25,T.sub);
    ui.label(c,col[2],x,y+99,col[2].length > 6 ? 33 : 42);
  }
}

function render(g) {
  var v = state.view, c = v.c, l = state.layout;
  var y = l.stats.y-46;
  sky.environment(v,state.time);
  sky.glints(c,state.time);
  graphics(g,c,l);
  ui.label(c,'点中机头，先击落 3 架获胜',375,y,30,'#324471','bold','center','#FFFFFF',7);
  stats(c,l);
  ui.button(v,l.start,'开始对战','main','play',state.rulesOpen);
  controls.settings(g,v,l,state.rulesOpen);
  controls.toast(c,state.note,y,state.ttl);
  if (state.rulesOpen) guide.render(v,l,state.guide);
}

module.exports = {
  id: 'home', enter: enter, update: update, render: render,
  exit: function () { state = null; },
  resize: layout, resume: layout,
  debug: function () { return { state: state, layout: state.layout }; }
};
