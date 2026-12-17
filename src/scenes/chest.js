'use strict';

var ui=require('../render/ui');
var controls=require('./controls');
var cards=require('./cards');
var fall=400, taps=3, ready=620, show=720, flight=370;

function start(s,options,pick) {
  s.phase='chest';
  s.noticeTtl=0;
  s.chest={age:options ? fall+1 : 0,hits:options ? taps : 0,since:0,options:options || null,card:null,shared:!!options,pick:pick};
  slots(s);
}

function slots(s) {
  var count=s.chest.shared ? 2 : s.match.player.destroyed-s.boxes+1;
  for (var i=0;i<count;i++) s.layout['offer'+i]=slot(i,count);
}

function slot(i,count) {
  return ui.rect(155+(i-(count-1)/2)*(count===3 ? 462 : 518),265,440,610);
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
      if (b.shared) {
        if (cards.supply(s.fox,b.pick)) s.fox.loot={names:b.pick.name,age:0};
      } else s.lastAi.reward=b.card;
      s.chest=null;
      g.input.reset();
    }
    return;
  }
  if (b.options) {
    if (b.since<ready) return;
    if (b.since-dt<ready) {
      g.input.reset();
      return;
    }
    for (var i=0;i<b.options.length;i++) {
      if (!ui.clicked(s.layout['offer'+i],p)) continue;
      b.card=b.options[i];
      b.since=0;
      g.audio.cue('tap');
      controls.vibrate(g,'light');
      g.input.reset();
      break;
    }
    return;
  }
  if (!ui.clicked(s.layout.chest,p)) return;
  b.hits++;
  b.since=0;
  if (b.hits===taps) b.options=cards.offer(s.drawRng,s.match.player.destroyed-s.boxes);
  g.audio.cue(b.options ? 'shield' : 'tap');
  controls.vibrate(g,b.options ? 'medium' : 'light');
  g.input.reset();
}

module.exports={slots:slots,start:start,update:update,fall:fall,taps:taps,ready:ready,show:show,flight:flight};
