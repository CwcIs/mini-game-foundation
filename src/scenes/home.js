'use strict';

/* 《起飞吧！机长》首页。插画载入与本地存档、按钮响应互不阻塞。SPEC-R5.3 R5.4 */
var hand = require('../render/home-hand');
var ui = require('../render/ui');
var duel = require('../render/duel');
var art = require('../render/icons');
var flightTitle = require('../render/flight-title');
var controls = require('./controls');
var guide = require('./guide');
var state = null;

function loadArt(g,key) {
  var cached=g.platform.coverImages;
  if (cached && cached[key]) {
    g.illustrations[key]=cached[key];
    return;
  }
  if (!g.platform.capabilities.image) return;
  try {
    var image = g.platform.createImage();
    if (!image) return;
    image.onload = function () { g.illustrations[key] = image; };
    image.onerror = function () { g.logger.warn('首页插画载入失败',key); };
    image.src = 'assets/' + key + (key==='cabin' || key==='radar' ? '.jpg' : '.png');
  } catch (err) {
    g.logger.warn('使用简版首页',err.message);
  }
}

function layout(g) {
  state.view = ui.view(g);
  var vp = g.viewport;
  var top=vp.safeTop;
  var end=1334-vp.safeBottom-36;
  var room=end-top;
  var seat=end-471;
  var width=Math.min(560,(vp.playWidth-790)/2,room*.46);
  var gap=Math.min(849,(vp.playWidth-width)/2-18);
  var l={
    fan:hand.layout(vp,seat),
    seat:seat, wide:true, distance:gap, actorWidth:width,
    titleY:top+110,
    start:ui.rect(112,end-244,526,112),
    stats:ui.rect(63,end-380,624,128),
    pilot:ui.rect(375-gap-width/2,seat-width*1.1,2*gap+width,width*1.1)
  };
  duel.init(g,l);
  controls.settingsLayout(g,l,end-94,true);
  guide.layout(l);
  state.layout = l;
}

function enter(g) {
  var data = g.save.data || g.save.load();
  if (!g.illustrations) {
    g.illustrations = {};
    loadArt(g,'sky');
    loadArt(g,'panorama');
    loadArt(g,'title');
    loadArt(g,'cards');
    loadArt(g,'radar');
    loadArt(g,'fleet');
    loadArt(g,'cabin');
    loadArt(g,'duel');
    loadArt(g,'chest');
  }
  state = {
    time: 0, shuffle:hand.period-420, boost: 0, rulesOpen: false, note: '', ttl: 0,
    stats: [
      ['对战场次',String(data.games || 0)],
      ['胜率',data.games ? Math.round(data.wins*100/data.games)+'%' : '—'],
      ['最快获胜',data.bestTimeMs ? ui.formatTime(data.bestTimeMs) : '—']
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
  state.shuffle+=dt;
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
  } else if (ui.clicked(l.fan,p)) {
    // 叠好后点牌可直接展开。
    var phase=state.shuffle%hand.period;
    if (phase>=hand.ready) {
      state.shuffle+=hand.period-phase;
      g.audio.cue('tap');
    }
  } else if (ui.clicked(l.pilot,p)) {
    state.boost = 550;
    state.fox=p.x>375;
    g.audio.cue('hit');
  } else {
    state.note = controls.toggle(g,l,p);
    if (state.note) state.ttl = 1100;
  }
}

function graphics(l) {
  flightTitle(state.view,l,state.time);
  hand.render(state.view,l.fan,state.shuffle);
}

function stats(c,l) {
  var r=l.stats;
  var y=r.y;
  for (var i=0; i<3; i++) {
    var col=state.stats[i];
    var x=r.x+(i+.5)*r.w/3;
    if (i) {
      art.line(c,x-104,y+17,x-104,y+105,1.5,'#BD9355');
      art.spark(c,x-104,y+61,6,'#EBC17D');
    }
    ui.label(c,col[0],x,y+23,28,'#F5CE8D');
    ui.display(c,col[1],x,y+82,col[1].length>6 ? 36 : 50,'#FFF3D7');
  }
}

function render(g) {
  var v = state.view, c = v.c, l = state.layout;
  var y = l.stats.y-46;
  duel.lobby(v,l,state.time,state.boost,state.fox);
  graphics(l);
  ui.wings(c,l.start.x+l.start.w/2,l.start.y+56,268,1.05);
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
