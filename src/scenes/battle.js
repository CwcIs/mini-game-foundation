'use strict';

/* 对局只推进规则和交互，布局与棋盘渲染分离。SPEC-R6.5 R7.2 R8.4 */
var model = require('./airplane-model');
var board = require('../render/board');
var ui = require('../render/ui');
var table = require('../render/table');
var view = require('../render/battle-view');
var controls = require('./controls');
var dialogs = require('./battle-dialogs');
var cards = require('./cards');
var chest=require('./chest');
var fox=require('./fox');
var state = null;

function layout(g) {
  state.view = ui.view(g);
  state.layout = view.layout(g);
  if (state.chest) chest.slots(state);
  state.aim = null;
  state.hand.drag = null;
  state.hand.preview = null;
  state.hand.peek = null;
  state.hand.held = 0;
  dialogs.layout(g,state.layout);
}

function enter(g,params) {
  var seed = (params && params.seed) || ((g.platform.now() | 0) ^ Math.floor(Math.random() * 0xffffffff));
  var match = model.createMatch(seed >>> 0);
  var custom = params && params.placements && model.boardFromPlacements(params.placements);
  if (custom) match.player = custom;
  state = {
    match: match, placements: custom ? model.placements(custom) : null,
    foxDraw:model.createRng(seed ^ 0xd4a55a18), publicRng:model.createRng(seed ^ 0x387cb574),
    fox:cards.hand(), foxRng:model.createRng(seed ^ 0x4e46786f), extra:false, boxes:0,
    hand: cards.hand(), drawRng: model.createRng(seed ^ 0xd4a55a18),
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
  state.overlayDelay = state.hand.fx ? cards.duration+100 : 700;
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

function selectCard(g,p) {
  if (!p) return false;
  var hand=state.hand;
  for (var i=0; i<cards.list.length; i++) {
    var card=cards.list[i];
    if (!ui.clicked(state.layout[card.id],p)) continue;
    state.noticeTtl=0;
    state.aim=null;
    hand.region=null;
    hand.report=null;
    if (hand.used) {
      notice('本回合已用牌 · 请选择开火点',1200);
    } else if (!hand.counts[card.id]) {
      hand.selected=null;
      notice(card.name+'暂无库存',850);
    }
    else {
      hand.selected=hand.selected===card ? null : card;
      g.audio.cue('tap');
    }
    g.input.reset();
    return true;
  }
  return false;
}

// 在手指抬起前，拖牌只改变预览。取消、切换场景或失去焦点都不花牌。
function draggedCard(pointer) {
  if (state.hand.used || !pointer || pointer.startX===undefined) return null;
  for (var i=0;i<cards.list.length;i++) {
    var card=cards.list[i];
    if (state.hand.counts[card.id]>0 && ui.contains(state.layout[card.id],pointer.startX,pointer.startY)) return card;
  }
  return null;
}

function consume(g,id,p,area) {
  state.hand.fx={id:id,cell:p,area:area,age:0};
  g.audio.cue(id==='radar' ? 'scan' : id);
  if (id==='shield' || id==='scan' || id==='radar') controls.vibrate(g,'light');
  state.hand.used=true;
  state.hand.counts[id]--;
  state.hand.selected=null;
  state.aim=null;
  g.input.reset();
}

function selection(box,p,fromCard) {
  var end=table.pick(box,p.x,p.y);
  var start=fromCard ? end : table.pick(box,p.startX,p.startY);
  return start && end ? cards.radarRegion(start,end) : null;
}

// 预览、重选和微调都只使用公开坐标。确认按钮是唯一读取敌方布局的入口。
function useRadar(g,p) {
  var h=state.hand, l=state.layout, r=h.region;
  if (ui.clicked(l.radarCancel,p)) {
    h.selected=null;
    h.region=null;
  } else if (ui.clicked(l.radarConfirm,p)) {
    var found=cards.detect(state.match.enemy,r);
    if (found===null) return;
    h.report={region:r,found:found};
    h.region=null;
    notice((found ? '发现敌机' : '未发现敌机')+'  ·  可继续开火',2600);
    consume(g,'radar',null,r);
    return;
  } else {
    var region=selection(l.board,p,false);
    if (region) h.region=region;
    else {
      if (!r) return;
      var step=l.radarSteps.find(function (button) { return ui.clicked(button.box,p); });
      if (!step) return;
      var size=r[step.axis]+step.delta;
      if (size<1 || size>cards.radarLimit) return;
      r[step.axis]=size;
      r.x=Math.min(r.x,model.SIZE-r.w);
      r.y=Math.min(r.y,model.SIZE-r.h);
    }
  }
  g.audio.cue('tap');
  g.input.reset();
}

function playCell(g,p) {
  var hand=state.hand, id=hand.selected && hand.selected.id;
  var enemy=state.match.enemy, own=state.match.player;
  var i=model.index(p.x,p.y);
  var targetBoard=id==='shield' ? own : enemy;
  if (id==='skip' && state.lastPlayer && state.lastPlayer.skipped) {
    notice('禁飞不能连续使用，请先正常开火',1350);
    return;
  }
  var invalid=cards.invalid(hand,targetBoard,id,i);
  if (invalid) {
    notice(board.coord(p)+' '+invalid,950);
    return;
  }
  hand.report=null;
  if (id==='shield' || id==='scan') {
    if (id==='shield') {
      own.shields.push(i);
      notice('护航生效  ·  我方 '+board.coord(p)+' 已保护',1800);
    } else {
      var intel=cards.inspect(enemy,p);
      hand.intel.push(intel);
      notice('侦察  ·  '+board.coord(p)+' 是'+intel.type+'，可继续开火',2100);
    }
    consume(g,id,p);
    return;
  }

  var cross=id==='cross';
  var area=cross ? cards.area(enemy,p) : null;
  var res=cross ? cards.spread(enemy,p) : model.fire(enemy,p.x,p.y);
  if (cross && !res.count) {
    notice('范围内已无新目标，请重新选点',1000);
    return;
  }
  if (id) consume(g,id,p,area);
  else {
    g.input.reset();
    state.aim=null;
  }
  hand.intel=hand.intel.filter(function (point) { return !enemy.shots[model.index(point.x,point.y)]; });
  state.clicks++;
  state.lastPlayer = { x:p.x, y:p.y, state:res.state, ttl:1600, cross:cross, skipped:id==='skip' };
  if (res.state !== 'miss') state.hits++;
  var down = res.state === 'destroy';
  var message = down ? '击落一架！' : (res.state === 'hit' ? '击中机身，继续找机头' : '未中');
  if (!cross && enemy.retries.indexOf(i)>=0) message='护航拦截 · 可再次射击该格';
  if (cross) message='十字 '+res.count+' 格 · 击中 '+res.hits+' 格 · 击落 '+res.down+' 架';
  state.aiDuration = cross ? cards.duration+1420 : down ? 1930 : 1780;
  notice(board.coord(p)+'  ·  '+message,state.aiDuration);
  g.audio.cue(res.state);
  if (res.state !== 'miss') controls.vibrate(g,down ? 'medium' : 'light');
  if (state.match.enemy.destroyed >= 3) {
    endGame(g,true);
    return;
  }
  if (down) fox.loot(state,res.down || 1);
  state.toFox=id!=='skip';
  if (id==='skip') {
    notice('禁飞生效 · 对手跳过一次，请继续开火',1800);
  }
  nextTurn(g);
}

function beginFox(g) {
  state.toFox=false;
  state.extra=false;
  state.aiPlan=fox.prepare(state);
  if (!state.aiPlan) {
    endGame(g,true);
    return;
  }
  state.phase = 'ai';
  state.aiTimer = state.aiDuration;
}

function aiFire(g) {
  /* AI 思考期间按下还未抬起的手指不能带到玩家回合。 */
  g.input.reset();
  var i=state.aiPlan.index;
  state.aiPlan.fired=true;
  var x=i%model.SIZE, y=Math.floor(i/model.SIZE);
  var card=state.aiPlan.card, cross=card && card.id==='cross';
  var res=cross ? cards.spread(state.match.player,{x:x,y:y}) : model.fire(state.match.player,x,y);
  state.extra=!!card && card.id==='skip';
  state.aiClicks++;
  state.lastAi = { skipped:state.extra,card:card,x: x, y: y, state: res.state, ttl: 1600 };
  g.audio.cue(res.state);
  notice('对手选择 '+board.coord(state.lastAi)+' · 未中',1050);
  if (res.state === 'destroy') {
    state.boxes=res.down || 1;
    notice('我方损失 '+state.boxes+' 架飞机',1250);
    controls.vibrate(g,'medium');
  } else if (state.match.player.retries.indexOf(i)>=0) {
    notice('护航拦截 · 机头被击中，飞机仍存活',1900);
  } else if (res.state === 'hit') notice('对手击中了我方飞机',850);
  if (state.match.player.destroyed >= 3) endGame(g,false);

}

function nextTurn(g) {
  while (state.boxes>0) {
    state.boxes--;
    if (cards.total(state.hand)<4) {
      chest.start(state);
      return;
    }
    cards.offer(state.drawRng,state.match.player.destroyed-state.boxes);
    notice('手牌已满 · 本次无法补给',1600);
  }
  var shots=state.clicks+state.aiClicks;
  if (!cards.untilDrop(shots) && shots!==state.droppedAt) {
    state.droppedAt=shots;
    state.drop=cards.airDrop(state.publicRng,state.drop);
    var pick=fox.choose(state,state.drop.options);
    if (cards.total(state.hand)<4) {
      chest.start(state,state.drop.options,pick);
      return;
    }
    if (cards.supply(state.fox,pick)) state.fox.loot={names:pick.name,age:0};
    notice('手牌已满 · 跳过公共补给',1600);
  }
  if (state.toFox) beginFox(g);
  else if (state.extra) {
    state.aiDuration=2050;
    notice('红狐使用禁飞 · 跳过我方回合',1300);
    beginFox(g);
  } else {
    state.hand.used=false;
    state.phase='player';
  }
}

function target(box,p) {
  if (!p) return null;
  if (p.startX !== undefined && !table.pick(box,p.startX,p.startY)) return null;
  return table.pick(box,p.x,p.y);
}

function update(dt,g) {
  var p = ui.action(g.input);
  var hand=state.hand;
  var reading=hand.peek;
  hand.drag=null;
  hand.preview=null;
  hand.peek=null;
  if (!g.input.primary.down) hand.held=0;
  if (state.modal) {
    dialogs.update(g,state,p,dt);
    return;
  }
  if (!state.over && ui.clicked(state.layout.pause,p)) {
    g.audio.cue('tap');
    dialogs.show(g,state,'pause');
    return;
  }
  // 胜负已定后 elapsed 停止计时，过场仍需播完。暂停则两者同时冻结。
  if (hand.fx) {
    hand.fx.age+=dt;
    var pressed=g.input.primary;
    var nextAction=p || (pressed.down && !ui.contains(state.layout.pause,pressed.startX,pressed.startY));
    if (Math.round(hand.fx.age)>=cards.duration || (state.phase==='player' && nextAction)) hand.fx=null;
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
  if (state.fox.loot && (state.fox.loot.age+=dt)>1850) state.fox.loot=null;
  if (state.phase==='chest') {
    chest.update(g,state,p,dt);
    if (!state.chest) nextTurn(g);
    return;
  }
  state.elapsed += dt;
  if (state.phase === 'ai') {
    state.aiTimer -= dt;
    if (state.aiTimer<=1420 && state.aiPlan.card && !state.aiPlan.announced) {
      state.aiPlan.announced=true;
      g.audio.cue(state.aiPlan.card.id==='radar' ? 'scan' : state.aiPlan.card.id);
    }
    if (state.aiTimer<=440 && !state.aiPlan.fired) aiFire(g);
    if (state.aiTimer<=0 && !state.over) {
      g.input.reset();
      state.aiPlan=null;
      nextTurn(g);
    }
    return;
  }
  if (hand.supply) {
    hand.supply.age+=dt;
    if (hand.supply.age>=1250 || p || g.input.primary.down) hand.supply=null;
  }
  updatePlayer(dt,g,p,reading);
}

function updatePlayer(dt,g,p,reading) {
  var hand=state.hand;
  if (reading && ui.clicked(state.layout[reading.id],p)) return;
  if (selectCard(g,p)) return;
  var box = state.layout.board;
  var pointer = g.input.primary.down ? g.input.primary : g.input.hover;
  var held=g.input.primary.down && draggedCard(pointer);
  if (held && ui.contains(state.layout[held.id],pointer.x,pointer.y)) {
    hand.held+=dt;
    if (hand.held>=310) hand.peek=held;
  } else {
    hand.held=0;
    if (held) hand.drag=held;
  }
  var card=hand.drag || hand.selected;
  if (card && card.id==='radar') {
    state.aim=null;
    if (g.input.primary.down) hand.preview=selection(box,pointer,hand.drag);
  } else state.aim=hand.drag ? table.pick(box,pointer.x,pointer.y) : target(box,pointer);
  var dragged=draggedCard(p);
  if (dragged) {
    var drop=table.pick(box,p.x,p.y);
    if (drop) {
      hand.selected=dragged;
      hand.region=null;
      hand.report=null;
      state.noticeTtl=0;
      if (dragged.id==='radar') {
        hand.region=cards.radarRegion(drop,drop);
        g.audio.cue('tap');
        g.input.reset();
      } else playCell(g,drop);
    }
    return;
  }
  if (hand.selected && hand.selected.id==='radar') {
    // 拖动时忽略另一根手指的确认，避免按旧选区扣牌。SPEC-R7.4
    if (p && !g.input.primary.down) useRadar(g,p);
    return;
  }
  var cell = target(box,p);
  if (cell) playCell(g,cell);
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
