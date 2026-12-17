'use strict';

/* 暂停、退出确认、玩法说明和结算共用一层互斥的模态状态。 */
var draw = require('../render/draw');
var ui = require('../render/ui');
var art = require('../render/icons');
var controls = require('./controls');
var guide = require('./guide');
var T = draw.THEME;
var label = ui.label;
var r = ui.rect;
var PAUSE = r(48,309,654,716);
var CONFIRM = r(48,421,654,492);
var RESULT = r(48,319,654,809);
var COLORS = ['#FF7182','#46B9ED','#FFD343','#4BDAB6','#BF8AFF'];

function layout(g,l) {
  guide.layout(l);
  controls.settingsLayout(g,l,578);
  l.resume = r(94,716,562,108);
  l.quit = r(94,866,562,94);
  l.cancel = r(100,635,550,100);
  l.confirm = r(100,772,550,90);
  l.restart = r(94,824,562,108);
  l.review = r(94,974,268,94);
  l.home = r(388,974,268,94);
}

function show(g,s,next) {
  s.modal = next;
  s.modalTime = 0;
  s.toastTtl = 0;
  s.aim = null;
  if (next === 'guide') s.guide = guide.open();
  g.input.reset();
}

function update(g,s,p,dt) {
  var l=s.layout;
  s.modalTime += dt;
  s.toastTtl -= dt;
  if (s.modal === 'guide') {
    if (guide.update(s.guide,l,dt,g,p)) show(g,s,'pause');
    return;
  }
  if (!p) return;
  var hit = function (rect) { return ui.clicked(rect,p); };
  if (s.modal === 'pause') {
    if (hit(l.resume)) show(g,s,null);
    else if (hit(l.quit)) show(g,s,'confirm');
    else if (hit(l.rules)) show(g,s,'guide');
    else {
      s.toast = controls.toggle(g,l,p);
      if (s.toast) s.toastTtl = 1050;
      return;
    }
  } else if (s.modal === 'confirm') {
    if (hit(l.cancel)) show(g,s,'pause');
    else if (hit(l.confirm)) g.app.setScene('home');
    else return;
  } else if (s.modal === 'result') {
    if (hit(l.restart)) g.app.setScene('battle',{ placements: s.placements });
    else if (hit(l.review)) show(g,s,'review');
    else if (hit(l.home)) g.app.setScene('home');
    else return;
  } else if (s.modal === 'review' && hit(l.back)) {
    show(g,s,'result');
  } else return;
  g.audio.cue('tap');
}

function pause(g,s) {
  var v=s.view, c=v.c, l=s.layout;
  ui.modal(v,PAUSE,s.modalTime);
  ui.heading(c,'对局暂停',399);
  label(c,'第 '+(s.clicks+(s.phase==='ai' ? 0 : 1))+' 回合    ·    '+ui.formatTime(s.elapsed),375,477,32,T.blue);
  label(c,'已击落 '+s.match.enemy.destroyed+' 架    /    损失 '+s.match.player.destroyed+' 架    ·    命中率 '+(s.clicks ? Math.round(s.hits*100/s.clicks)+'%' : '—'),375,527,26,T.sub);
  controls.settings(g,v,l);
  controls.toast(c,s.toast,397,s.toastTtl);
  ui.button(v,l.resume,'继续对战','main','play');
  ui.button(v,l.quit,'退出本局','light');
  c.restore();
}

function confirm(s) {
  var v=s.view, c=v.c, l=s.layout;
  ui.modal(v,CONFIRM,s.modalTime);
  ui.heading(c,'退出本局？',500);
  label(c,'退出后无法继续，本局不计入战绩。',375,570,28,T.sub,'normal');
  ui.button(v,l.cancel,'留在本局','blue');
  ui.button(v,l.confirm,'退出并返回首页','light');
  c.restore();
}

function confetti(v,t) {
  var b = v.bounds;
  if (t>2100) return;
  var c=v.c;
  c.globalAlpha = Math.min(1,(2100-t)/500);
  for (var i=0; i<48; i++) {
    var progress = (t-i%7*71)/1600;
    if (progress<0) continue;
    var x = (i*473)%910 - 80 + 45*Math.sin(t/287+i);
    var y = b.y + (b.h+150)*progress*(.7+i%5*.12);
    art.line(c,x,y,x+10*Math.sin(i+t/90),y+14*Math.cos(i+t/190),7,COLORS[i%5]);
  }
  c.globalAlpha = 1;
}

function metric(c,x,y,name,value) {
  label(c,name,x,y,25,T.sub,'normal');
  label(c,value,x,y+48,38);
}

function result(g,s) {
  var v=s.view, c=v.c, l=s.layout, data=s.result;
  ui.modal(v,RESULT,s.modalTime);
  var picture = g.illustrations && g.illustrations.pilot;
  if (picture && c.drawImage) c.drawImage(picture,247,121,256,256);
  else art.icon(c,s.win ? 'cup' : 'plane',375,282,124,T.blue);
  if (s.win) {
    art.star(c,191,330,33);
    art.star(c,559,330,33);
    art.spark(c,142,288,14,'#FFDA40','#FFF');
    art.spark(c,606,288,14,'#FFDA40','#FFF');
  }
  label(c,s.win ? '胜利！' : '惜败',375,422,68,s.win ? T.accentDeep : T.blue);
  var msg = s.win ? (data.best ? '击落全部敌机，刷新最快纪录！' : '成功击落全部 3 架敌机！')
    : '击落了 '+s.match.enemy.destroyed+' 架敌机，看看对方的布阵吧';
  label(c,msg,375,491,27,T.sub);
  draw.fillRoundRect(c,95,537,560,247,32,'#F5E3BC');
  draw.fillRoundRect(c,374,558,2,205,1,'#CFA164');
  draw.fillRoundRect(c,123,660,504,2,1,'#CFA164');
  metric(c,235,575,'用时',ui.formatTime(data.timeMs));
  metric(c,515,575,'开火次数',data.clicks);
  metric(c,235,698,'命中率',Math.round(data.accuracy*100)+'%');
  metric(c,515,698,'我方损失',data.lost+' 架');
  ui.button(v,l.restart,'再来一局','main','play');
  ui.button(v,l.review,'查看复盘','light');
  ui.button(v,l.home,'返回首页','light');
  c.restore();
  if (s.win) confetti(v,s.modalTime);
}

function render(g,s) {
  if (s.modal === 'pause') pause(g,s);
  if (s.modal === 'guide') guide.render(s.view,s.layout,s.guide);
  if (s.modal === 'confirm') confirm(s);
  if (s.modal === 'result') result(g,s);
}

module.exports = { layout: layout, show: show, update: update, render: render };
