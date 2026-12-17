'use strict';

var ui=require('../render/ui');
var controls=require('./controls');
var cards=require('./cards');
var fall=400, taps=3, show=1470, flight=370;

function start(s) {
  s.phase='chest';
  s.noticeTtl=0;
  s.chest={age:0,hits:0,since:0,card:null};
}

function update(g,s,p,dt) {
  var b=s.chest;
  b.age+=dt;
  b.since+=dt;
  if (b.age<fall) return;
  if (b.age-dt<fall) {
    g.audio.cue('tap');
    controls.vibrate(g,'light');
    g.input.reset();
    return;
  }
  if (b.card) {
    if (b.since>=show+flight) {
      cards.supply(s.hand,b.card);
      s.lastAi.reward=b.card;
      s.chest=null;
      s.phase='player';
      g.input.reset();
    }
    return;
  }
  if (!ui.clicked(s.layout.chest,p)) return;
  b.hits++;
  b.since=0;
  if (b.hits===taps) b.card=cards.draw(s.drawRng);
  g.audio.cue(b.card ? 'shield' : 'tap');
  controls.vibrate(g,b.card ? 'medium' : 'light');
  g.input.reset();
}

module.exports={start:start,update:update,fall:fall,taps:taps,show:show,flight:flight};
