'use strict';

/* 《起飞吧！机长》首页。插画载入与本地存档、按钮响应互不阻塞。SPEC-R5.3 R5.4 */
var draw = require('../render/draw');
var ui = require('../render/ui');
var duel = require('../render/duel');
var stamps = require('../render/card-view');
var art = require('../render/icons');
var controls = require('./controls');
var guide = require('./guide');
var state = null;

function loadArt(g,key) {
  if (!g.platform.capabilities.image) return;
  try {
    var image = g.platform.createImage();
    if (!image) return;
    image.onload = function () { g.illustrations[key] = image; };
    image.onerror = function () { g.logger.warn('首页插画载入失败',key); };
    image.src = 'assets/' + key + (key==='cabin' ? '.jpg' : '.png');
  } catch (err) {
    g.logger.warn('使用简版首页',err.message);
  }
}

function layout(g) {
  state.view = ui.view(g);
  var vp = g.viewport;
  var top=vp.safeTop-Math.min(90,Math.max(0,-vp.bounds.y-vp.insets.top));
  var end=1334-vp.safeBottom+Math.min(104,Math.max(0,-vp.bounds.y-vp.insets.bottom))-36;
  var wide=vp.bounds.w>=1540;
  var room=end-top;
  var seat=end-(wide ? 471 : 493);
  var width=wide ? Math.min(600,(vp.bounds.w-570)/2,room*.46) : Math.min(373,(seat-top-154)*.9);
  var gap=wide ? Math.min(765,(vp.bounds.w-width)/2-30) : 185;
  var logo=wide ? 960 : 720;
  var l={
    seat:seat, wide:wide, distance:gap, actorWidth:width,
    title:ui.rect(389-logo/2,top+50,logo,logo/4.5),
    start:ui.rect(112,end-244,526,112),
    stats:ui.rect(63,end-403,624,128),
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
    loadArt(g,'fleet');
    loadArt(g,'cabin');
    loadArt(g,'duel');
  }
  state = {
    time: 0, boost: 0, rulesOpen: false, note: '', ttl: 0,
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
    state.fox=p.x>375;
    g.audio.cue('hit');
  } else {
    state.note = controls.toggle(g,l,p);
    if (state.note) state.ttl = 1100;
  }
}

function graphics(g, c, l) {
  var image = g.illustrations;
  var title = l.title;
  var gold='#F2C678';
  var ey=title.y-13;
  c.save();
  ui.wings(c,375,ey,35,1.08,gold);
  art.star(c,375,ey,27);
  art.line(c,124,ey,253,ey,1.6,gold);
  art.line(c,497,ey,626,ey,1.6,gold);
  c.restore();
  if (image.title && c.drawImage) c.drawImage(image.title,title.x,title.y,title.w,title.h);
  else ui.label(c,'起飞吧！机长',375,title.y+76,94,'#FFF2CE','bold','center','#10363A',9);
  var lift=Math.sin(Math.PI*state.boost/550);
  c.save();
  c.translate(375,l.seat+(l.wide ? -128 : 7));
  var k=l.wide ? 1.47 : .82;
  c.scale(k,k);
  for (var i=0;i<4;i++) {
    c.save();
    var side=i-1.5;
    var w=116;
    c.translate(side*86,side*side*12-lift*(4-i)*10);
    c.rotate(side*(.18+.05*lift));
    draw.fillRoundRect(c,-w/2,-85,w,141,10,'#482418');
    draw.fillRoundRect(c,-w/2,-91,w,141,10,'#FFE5A2');
    draw.strokeRoundRect(c,-w/2+4,-87,w-8,133,7,'#A35224',2);
    stamps.portrait(state.view,i,-w/2+8,-82,w-16,94,false);
    var id=['shield','cross','scan','skip'][i];
    var tone=['#087D78','#BD4833','#285B87','#75436A'][i];
    art.disk(c,0,26,18,tone);
    stamps.emblem(c,id,0,26,.41,tone);
    c.restore();
  }
  c.restore();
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
  graphics(g,c,l);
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
