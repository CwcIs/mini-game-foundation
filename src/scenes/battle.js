'use strict';

/* 对局只推进规则和交互，布局与棋盘渲染分离。SPEC-R6.5 R7.2 R8.4 */
var model = require('./airplane-model');
var board = require('../render/board');
var ui = require('../render/ui');
var view = require('../render/battle-view');
var controls = require('./controls');
var dialogs = require('./battle-dialogs');
var state = null;

function layout(g) {
  state.view = ui.view(g);
  state.layout = view.layout(g);
  state.aim = null;
  dialogs.layout(g,state.layout);
}

function enter(g,params) {
  var seed = (params && params.seed) || ((g.platform.now() | 0) ^ Math.floor(Math.random() * 0xffffffff));
  var match = model.createMatch(seed >>> 0);
  var custom = params && params.placements && model.boardFromPlacements(params.placements);
  if (custom) match.player = custom;
  state = {
    match: match, placements: custom ? model.placements(custom) : null,
    phase: 'player', elapsed: 0, aiTimer: 0, aiDuration: 0,
    clicks: 0, aiClicks: 0, hits: 0, lastPlayer: null, lastAi: null,
    aim: null, notice: '', noticeTtl: 0,
    modal: null, modalTime: 0, toastTtl: 0,
    over: false, win: false, overlayDelay: 0, result: null
  };
  layout(g);
  g.logger.info('对局开始','seed='+(seed >>> 0));
}

function endGame(g,win) {
  state.over = true;
  state.win = win;
  state.phase = 'over';
  state.overlayDelay = 700;
  var data = g.save.data || g.save.load();
  var ms = Math.round(state.elapsed);
  var accuracy = state.clicks ? state.hits/state.clicks : 0;
  var best = win && (!data.bestTimeMs || ms < data.bestTimeMs);
  state.result = {
    timeMs: ms, clicks: state.clicks, accuracy: accuracy,
    lost: state.match.player.destroyed, won: win, best: best && !!data.bestTimeMs
  };
  var patch = {
    games: (data.games || 0)+1,
    wins: (data.wins || 0)+(win ? 1 : 0),
    bestAccuracy: Math.max(data.bestAccuracy || 0,accuracy)
  };
  if (best) patch.bestTimeMs = ms;
  if (win && (!data.bestClicks || state.clicks<data.bestClicks)) patch.bestClicks = state.clicks;
  g.save.patch(patch);
  g.logger.info('对局结束',win ? 'win' : 'lose',ms);
}

function notice(text,ms) {
  state.notice = text;
  state.noticeTtl = ms;
}

function playerFire(g,p) {
  var res = model.fire(state.match.enemy,p.x,p.y);
  if (!res.ok) {
    if (res.reason === 'shot') notice(board.coord(p)+' 已点过，换个格子吧',950);
    return;
  }
  g.input.reset();
  state.aim = null;
  state.clicks++;
  state.lastPlayer = { x: p.x, y: p.y, state: res.state, ttl: 1600 };
  if (res.state !== 'miss') state.hits++;
  var down = res.state === 'destroy';
  var message = down ? '击落一架！' : (res.state === 'hit' ? '击中机身，继续找机头' : '未中');
  state.aiDuration = down ? 1200 : 650;
  notice(board.coord(p)+'  ·  '+message,state.aiDuration);
  g.audio.cue(res.state);
  if (res.state !== 'miss') controls.vibrate(g,down ? 'medium' : 'light');
  if (state.match.enemy.destroyed >= 3) {
    endGame(g,true);
    return;
  }
  state.phase = 'ai';
  state.aiTimer = state.aiDuration;
}

function aiFire(g) {
  /* AI 思考期间按下还未抬起的手指不能带到玩家回合。 */
  g.input.reset();
  var i = model.aiPick(state.match.player,state.match.rng);
  if (i < 0) {
    endGame(g,true);
    return;
  }
  var x=i%model.SIZE, y=Math.floor(i/model.SIZE);
  var res = model.fire(state.match.player,x,y);
  state.aiClicks++;
  state.lastAi = { x: x, y: y, state: res.state, ttl: 1600 };
  state.aiTimer = 0;
  state.noticeTtl = 0;
  if (res.state === 'destroy') {
    notice('我方损失一架飞机',1250);
    controls.vibrate(g,'medium');
  } else if (res.state === 'hit') notice('对手击中了我方飞机',850);
  if (state.match.player.destroyed >= 3) endGame(g,false);
  else state.phase = 'player';
}

function target(box,p) {
  if (!p) return null;
  if (p.startX !== undefined && !board.cellAt(box,p.startX,p.startY)) return null;
  return board.cellAt(box,p.x,p.y);
}

function update(dt,g) {
  var p = ui.action(g.input);
  if (state.modal) {
    dialogs.update(g,state,p,dt);
    return;
  }
  if (!state.over && ui.clicked(state.layout.pause,p)) {
    g.audio.cue('tap');
    dialogs.show(g,state,'pause');
    return;
  }
  if (state.noticeTtl > 0) state.noticeTtl -= dt;
  if (state.lastPlayer && state.lastPlayer.ttl > 0) state.lastPlayer.ttl -= dt;
  if (state.lastAi && state.lastAi.ttl > 0) state.lastAi.ttl -= dt;
  if (state.over) {
    state.overlayDelay -= dt;
    if (state.overlayDelay <= 0) {
      dialogs.show(g,state,'result');
      if (state.win) g.audio.cue('win');
    }
    return;
  }
  state.elapsed += dt;
  if (state.phase === 'ai') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) aiFire(g);
    return;
  }
  var box = state.layout.board;
  var pointer = g.input.primary.down ? g.input.primary : g.input.hover;
  state.aim = target(box,pointer);
  var cell = target(box,p);
  if (cell) playerFire(g,cell);
}

function render(g) {
  view.render(state);
  if (state.modal) dialogs.render(g,state);
}

module.exports = {
  id: 'battle', enter: enter, update: update, render: render,
  exit: function () { state = null; },
  resize: layout, resume: layout,
  debug: function () { return { state: state, layout: state.layout }; }
};
