#!/usr/bin/env node
/** 通过真实场景、视口和输入队列检查交互。只替换平台，保留固定步长和每帧绘制。 */
import table from '../src/render/table.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import main from '../src/main.js';
import mock from '../src/platform/mock.js';
import cards from '../src/scenes/cards.js';
import model from '../src/scenes/airplane-model.js';

const STEP = 1000 / 60;
const STARTING_HAND = { shield:0, cross:1, scan:1, skip:0, radar:0 };

function launch({ screen={width:1280,height:720,dpr:1}, saved } = {}) {
  const platform = mock.create({ screen });
  if (saved) platform.__store.set('mg:save', saved);
  // 模拟真机序列化，排除仅修改内存中的引用却没有实际写入的情形。
  let writes = 0;
  const set = platform.storage.set;
  platform.storage.set = (key, value) => {
    if (key === 'mg:save') writes++;
    return set(key, structuredClone(value));
  };
  const { app, g, logger } = main.boot({ platform, autoStart: false, logLevel: 'error' });
  // App 捕获了场景异常，测试中必须让这些错误直接暴露。
  logger.error = (...parts) => assert.fail(parts.join(' '));
  const debug = () => app.current.debug(g);
  function step(count = 1) {
    for (let i = 0; i < count; i++) {
      platform.__calls.length = 0;
      platform.__advance(STEP);
      app.frame(STEP);
    }
  }
  function until(ready, label) {
    for (let i = 0; i < 150 && !ready(); i++) step();
    assert.ok(ready(), label);
  }
  function touch(type, target) {
    const layout = debug().layout;
    let point = target;
    if (typeof target === 'number') {
      const { x, y, cell } = layout.board;
      point = app.currentName==='battle' ? table.center(layout.board,{x:target%10,y:Math.floor(target/10)}) :
        { x: x + (target % 10 + 0.5) * cell, y: y + (Math.floor(target / 10) + 0.5) * cell };
    } else if (typeof target === 'string') {
      assert.ok(layout[target], app.currentName + ' 缺少 ' + target + ' 热区');
      const { x, y, w, h } = layout[target];
      point = { x: x + w / 2, y: y + h / 2 };
    }
    const { x, y } = g.viewport.toScreen(point.x, point.y);
    platform.__touch(type, x, y);
    step();
  }
  function tap(target) {
    touch('start', target);
    touch('end', target);
  }
  step(2);
  assert.equal(app.currentName, 'home');
  writes = 0;
  return { app, g, platform, debug, step, until, touch, tap, writes: () => writes, saved: () => platform.__store.get('mg:save') };
}

function battle() {
  const ui = launch();
  // 此种子的 AI 前三次恰好命中三个机头，便于稳定覆盖胜负两条路径。
  ui.app.setScene('battle', { seed: 2436 });
  ui.step();
  return { ...ui, ...ui.debug() };
}

function finishTurn(state,tap,until) {
  until(()=>state.phase!=='ai','等待红狐落子');
  if (state.phase!=='chest') return;
  until(()=>state.chest.age>=400,'宝箱着陆');
  for (let i=0;i<3;i++) tap('chest');
  until(()=>state.chest.since>=650,'等待补给候选');
  tap('offer0');
  until(()=>state.phase==='player','公开展示后回到玩家回合');
}

function emptyCell(enemy) {
  return enemy.grid.findIndex((owner, i) => !owner && !enemy.shots[i]);
}

test('布阵拒绝越界、相交、未放满和取消手势，抓取机翼移动时保留相对位置', () => {
  const { app, debug, touch, tap, writes } = launch();
  tap('placement');
  const { state, layout } = debug();
  assert.equal(app.currentName, 'placement');
  tap(0);
  assert.equal(state.count, 0);
  assert.match(state.notice, /超出/);
  tap(2);
  tap(3);
  assert.match(state.notice, /重叠/);
  assert.equal(state.count, 1);
  touch('start', 10);
  touch('move', 11);
  assert.equal(state.preview.pose.x, 3);
  touch('cancel', 11);
  assert.equal(state.poses[0].x, 2);
  touch('start', 10);
  touch('end', 11);
  assert.deepEqual(state.poses[0], { x: 3, y: 0, dir: 1 });
  touch('start', 11);
  touch('end', 19);
  assert.equal(state.poses[0].x, 3);
  touch('start', 11);
  touch('end', { x: layout.board.x-20, y: layout.board.y });
  assert.equal(state.poses[0].x, 3);
  tap('confirm');
  assert.equal(app.currentName, 'placement');
  tap(3);
  tap('rotate');
  assert.equal(state.poses[0].dir, 1);
  tap('remove');
  assert.equal(state.count, 0);
  tap(44);
  tap(44);
  tap('rotate');
  assert.deepEqual(state.poses[0], { x: 4, y: 4, dir: 2 });
  tap('random');
  assert.ok(model.boardFromPlacements(state.poses));
  tap('clear');
  assert.equal(state.count, 0);
  assert.ok(!state.owners.some(Boolean));
  assert.equal(writes(), 0);
});

test('从机位拖入、回首页保留草稿，确认后实战和再来一局均采用本人阵型', () => {
  const { tap, touch, app, debug, until, writes } = launch();
  tap('placement');
  const { slots } = debug().layout;
  touch('start', { x: slots[0].x + 40, y: slots[0].y + 35 });
  touch('end', 2);
  tap(17);
  tap('rotate');
  tap(77);
  const poses = [{ x: 2, y: 0, dir: 1 }, { x: 7, y: 1, dir: 1 }, { x: 7, y: 7, dir: 2 }];
  assert.deepEqual(debug().state.poses, poses);
  tap('back');
  assert.equal(app.currentName, 'home');
  tap('placement');
  assert.deepEqual(debug().state.poses, poses);
  tap('confirm');
  assert.equal(app.currentName, 'battle');
  const { state } = debug();
  assert.deepEqual(model.placements(state.match.player), poses);
  for (const plane of state.match.enemy.planes) {
    tap(plane.nose);
    finishTurn(state,tap,until);
  }
  until(() => state.modal === 'result', '进入结算');
  tap('restart');
  assert.deepEqual(model.placements(debug().state.match.player), poses);
  assert.ok(!debug().state.match.player.shots.some(Boolean));
  assert.equal(writes(), 1);
  tap('pause');
  tap('quit');
  tap('confirm');
  tap('start');
  assert.equal(debug().state.placements, null);
});

test('格子最外沿短距离滑出同样取消，不能回落到按下位置', () => {
  const { touch, state, layout } = battle();
  const { x, y } = layout.board;
  touch('start', { x: x+2, y: y+20 });
  touch('end', { x: x-2, y: y+20 });
  assert.equal(state.clicks, 0);
});

test('暂停中试点练习棋盘，返回仍暂停且不消耗回合', () => {
  const { state, layout, tap, step, writes } = battle();
  tap('pause');
  const before = state.elapsed;
  tap('rules');
  const grid = layout.practice;
  tap({ x: grid.x+grid.w/2, y: grid.y+20 });
  assert.equal(state.guide.status, 1);
  step(20);
  tap('close');
  assert.equal(state.modal, 'pause');
  assert.equal(state.elapsed, before);
  assert.equal(state.clicks, 0);
  assert.equal(writes(), 0);
});

test('滑动选格只判定松手位置，滑出棋盘或系统取消不消耗回合', () => {
  const { touch, state, layout } = battle();
  const enemy = state.match.enemy;
  const target = emptyCell(enemy);
  const outside = { x: layout.board.x - 12, y: layout.board.y + 2 * layout.board.cell };
  touch('start', 99);
  touch('move', outside);
  touch('end', outside);
  touch('start', 99);
  touch('move', target);
  touch('cancel', target);
  assert.equal(state.clicks, 0);
  assert.equal(state.phase, 'player');
  touch('start', 99);
  touch('move', 55);
  touch('move', target);
  assert.equal(state.clicks, 0);
  touch('end', target);
  assert.equal(state.clicks, 1);
  assert.equal(state.phase, 'ai');
  assert.equal(enemy.shots[target], 1);
  assert.equal(enemy.shots.filter(Boolean).length, 1);
});

test('对手回合中点击、按住跨回合、重复点格都不会多下一步', () => {
  const { tap, touch, until, state } = battle();
  const first = emptyCell(state.match.enemy);
  tap(first);
  assert.equal(state.phase, 'ai');
  const next = emptyCell(state.match.enemy);
  tap(next);
  touch('start', next);
  finishTurn(state,tap,until);
  touch('end', next);
  tap(first);
  assert.equal(state.phase, 'player');
  assert.equal(state.clicks, 1);
  assert.equal(state.match.enemy.shots[next], 0);
  tap(next);
  assert.equal(state.clicks, 2);
});

test('暂停与离场确认冻结双方计时，取消后可继续，确认离场不记战绩', () => {
  const { state, tap, step, until, app, saved } = battle();
  tap(emptyCell(state.match.enemy));
  tap('pause');
  assert.equal(state.modal, 'pause');
  assert.ok(state.aiTimer > 0);
  const { aiTimer, elapsed } = state;
  step(50);
  tap('quit');
  assert.equal(state.modal, 'confirm');
  step(50);
  tap('cancel');
  assert.equal(state.modal, 'pause');
  assert.equal(state.elapsed, elapsed);
  assert.equal(state.aiTimer, aiTimer);
  assert.ok(!state.match.player.shots.some(Boolean));
  tap('resume');
  assert.equal(state.modal, null);
  finishTurn(state,tap,until);
  assert.ok(state.elapsed > elapsed && state.match.player.shots.some(Boolean));
  tap('pause');
  tap('quit');
  tap('confirm');
  assert.equal(app.currentName, 'home');
  assert.equal(saved().data.games, 0);
  assert.equal(saved().data.wins, 0);
});

test('音效开关立即生效，重新启动后保留设置', () => {
  const home = launch();
  const muted = home.g.audio.muted;
  home.tap('sound');
  assert.equal(home.g.audio.muted, !muted);
  assert.equal(home.g.save.data.muted, !muted);
  assert.equal(home.saved().data.muted, !muted);
  home.app.destroy();
  const next = launch({ saved: home.saved() });
  assert.equal(next.g.audio.muted, !muted);
  next.tap('sound');
  assert.equal(next.g.audio.muted, muted);
  assert.equal(next.saved().data.muted, muted);
});

for (const win of [true, false]) {
  test((win ? '胜利' : '惜败') + '只记一次战绩，复盘不改变棋盘和结算', () => {
    const { state, tap, step, until, app, debug, writes, saved } = battle();
    if (!win) foxOnly(state,null);
    const enemy = state.match.enemy;
    for (let round = 0; round < 3; round++) {
      assert.equal(state.phase, 'player');
      tap(win ? enemy.planes[round].nose : emptyCell(enemy));
      finishTurn(state,tap,until);
    }
    until(() => state.modal === 'result', '缺少结算弹窗');
    assert.equal(state.over, true);
    assert.equal(state.win, win);
    assert.equal(state.result.won, win);
    assert.equal(saved().data.games, 1);
    assert.equal(saved().data.wins, Number(win));
    assert.equal(writes(), 1);
    const snapshot = () => JSON.stringify([state.match, state.result, state.clicks, state.elapsed]);
    const before = snapshot();
    tap('review');
    assert.equal(state.modal, 'review');
    tap(emptyCell(enemy));
    step(45);
    assert.equal(state.modal, 'review');
    tap('back');
    assert.equal(state.modal, 'result');
    assert.equal(snapshot(), before);
    tap(win ? 'home' : 'restart');
    assert.equal(app.currentName, win ? 'home' : 'battle');
    if (!win) assert.equal(debug().state.clicks, 0);
    assert.equal(writes(), 1);
  });
}

test('不同宽高比下主要点击区位于安全区内，窗口变化后仍能点中边角格', () => {
  const tall = { width: 812, height: 375, dpr: 3, insets: { top: 0, bottom: 21,left:44,right:44 }, menu: { top: 8, height: 32, bottom: 40 } };
  const compact = { width: 568, height: 320, dpr: 2, insets: { top: 20, bottom: 0 } };
  const wide = { width: 1024, height: 768, dpr: 1, insets: { top: 20, bottom: 12 } };
  const { g, platform, app, debug, tap, step } = launch({ screen: tall });
  function check(screen, names) {
    platform.__setScreen(screen);
    platform.__resize();
    step();
    assert.equal(app.canvas.width, screen.width * screen.dpr);
    assert.equal(app.canvas.height, screen.height * screen.dpr);
    for (const name of names) {
      const box = debug().layout[name];
      const start = g.viewport.toScreen(box.x, box.y);
      const end = g.viewport.toScreen(box.x + (box.w || box.cell * 10), box.y + (box.h || box.cell * 10));
      const label = screen.width + '×' + screen.height + ' ' + name;
      const top = screen.menu ? screen.menu.bottom : screen.insets.top;
      assert.ok(start.x >= (screen.insets.left || 0) && end.x <= screen.width-(screen.insets.right || 0), label + ' 横向出界');
      assert.ok(start.y >= top - 0.01 && end.y <= screen.height - screen.insets.bottom + 0.01, label + ' 纵向出界');
    }
  }
  for (const screen of [tall, compact, wide]) check(screen, ['sound', 'start', 'rules', 'placement']);
  tap('placement');
  for (const screen of [tall, compact, wide]) check(screen, ['back', 'board', 'rotate', 'confirm']);
  tap('back');
  tap('start');
  assert.equal(app.currentName, 'battle');
  for (const screen of [wide, tall, compact]) check(screen, ['board', 'own', 'pause', ...Object.keys(STARTING_HAND), 'radarConfirm', 'radarCancel']);
  tap(99);
  assert.ok(debug().state.match.enemy.shots[99] > 0);
});

test('护航只抵消一次机头击落，AI 最后仍能击落该机', () => {
  const { state, tap, until } = battle();
  state.hand.counts.shield=1;
  const own = state.match.player;
  // 固定下一次公开选点，不影响布阵。
  const nose = own.planes[0].nose;
  state.match.rng = () => (nose + .5)/100;
  tap('shield');
  tap(nose);
  assert.equal(own.shields[0],nose);
  assert.equal(state.clicks,0);
  tap(emptyCell(state.match.enemy));
  until(() => state.phase === 'player','护航后交还回合');
  assert.equal(state.lastAi.state,'hit');
  assert.equal(own.destroyed,0);
  assert.equal(own.shots[nose],2);
  assert.equal(own.shields.length,0);
  assert.equal(own.retries[0],nose);
  own.shots.fill(1);
  own.shots[nose]=2;
  assert.equal(model.aiPick(own,()=>0),nose);
  assert.equal(model.fire(own,nose%10,Math.floor(nose/10)).state,'destroy');
  assert.equal(own.destroyed,1);
  assert.equal(own.retries.length,0);
});

test('侦察后不得追加十字，但能正常开火', () => {
  const { state,tap,until }=battle();
  const enemy=state.match.enemy, nose=enemy.planes[0].nose;
  tap('scan');
  tap(nose);
  assert.equal(state.hand.intel[0].type,'机头');
  assert.equal(state.hand.counts.scan,0);
  assert.equal(state.clicks,0);
  assert.ok(!enemy.shots.some(Boolean));
  tap('cross');
  tap(nose);
  assert.equal(state.hand.intel.length,0);
  assert.equal(state.hand.counts.cross,1);
  assert.equal(state.clicks,1);
  assert.equal(state.hits,1);
  assert.ok(!enemy.planes[0].alive);
  assert.match(state.notice,/击落/);
  finishTurn(state,tap,until);
  assert.equal(state.aiClicks,1);
});

test('雷达双向框选最多 4×4，重选后只检测最终矩形，不落子或暴露机身', () => {
  const {state,tap,touch,writes}=battle();
  state.hand.counts.radar=1;
  const h=state.hand;
  const before=JSON.stringify(state.match);
  tap('radar');
  tap('radarConfirm');
  assert.equal(h.counts.radar,1);
  touch('start',99);
  touch('move',77);
  assert.deepEqual(h.preview,{x:7,y:7,w:3,h:3});
  assert.equal(h.report,null);
  touch('end',0);
  assert.deepEqual(h.region,{x:6,y:6,w:4,h:4});
  // 此种子下两端均为空，矩形内部有机身，没有机头。
  touch('start',53);
  touch('end',60);
  assert.deepEqual(h.region,{x:0,y:5,w:4,h:2});
  assert.equal(h.counts.radar,1);
  assert.equal(h.fx,null);
  tap('radarConfirm');
  assert.match(state.notice,/发现敌机/);
  assert.doesNotMatch(state.notice,/未发现|机头|机身/);
  assert.equal(h.counts.radar,0);
  assert.equal(h.selected,null);
  assert.equal(h.region,null);
  assert.deepEqual(h.intel,[]);
  assert.deepEqual(h.report,{region:{x:0,y:5,w:4,h:2},found:true});
  assert.equal(h.fx.cell,null);
  assert.equal(JSON.stringify(state.match),before);
  assert.equal(state.phase,'player');
  assert.equal(state.clicks,0);
  assert.equal(state.hits,0);
  assert.equal(writes(),0);
  tap(53);
  assert.equal(h.report,null);
  assert.equal(state.clicks,1);
  assert.equal(state.phase,'ai');
});

test('雷达边缘点选可分别微调宽高，暂停保留选区，取消或中断不消耗', () => {
  const {state,layout,tap,touch,step,platform}=battle();
  state.hand.counts.radar=1;
  const h=state.hand;
  function adjust(axis,delta) {
    const {box}=layout.radarSteps.find(b=>b.axis===axis && b.delta===delta);
    tap({x:box.x+box.w/2,y:box.y+box.h/2});
  }
  tap('radar');
  tap(99);
  for (let i=0;i<4;i++) adjust('w',1);
  assert.deepEqual(h.region,{x:6,y:9,w:4,h:1});
  adjust('h',1);
  adjust('w',-1);
  tap('pause');
  tap('resume');
  assert.deepEqual(h.region,{x:6,y:8,w:3,h:2});
  touch('start',12);
  touch('move',44);
  platform.__resize();
  step();
  touch('end',44);
  assert.equal(h.preview,null);
  assert.deepEqual(h.region,{x:6,y:8,w:3,h:2});
  tap('radarCancel');
  assert.equal(h.selected,null);
  assert.equal(h.region,null);
  assert.equal(h.counts.radar,1);
  assert.equal(state.clicks,0);
});

test('雷达选区支持取消和换牌，拖牌到空格只预选 1×1，确认后才扣牌', () => {
  const {state,layout,tap,touch}=battle();
  state.hand.counts.radar=1;
  const h=state.hand;
  tap('radar');
  touch('start',0);
  touch('move',33);
  touch('cancel',33);
  assert.equal(h.region,null);
  touch('start',33);
  touch('end',{x:layout.board.x-20,y:layout.board.y+50});
  assert.equal(h.region,null);
  tap(99);
  assert.deepEqual(h.region,{x:9,y:9,w:1,h:1});
  tap('radar');
  assert.equal(h.selected,null);
  assert.equal(h.region,null);
  tap('radar');
  tap(77);
  tap('scan');
  assert.equal(h.region,null);
  assert.equal(h.selected.id,'scan');
  touch('start','radar');
  touch('move',44);
  touch('end',0);
  assert.deepEqual(h.region,{x:0,y:0,w:1,h:1});
  assert.deepEqual(h.counts,{...STARTING_HAND,radar:1});
  tap('radarConfirm');
  assert.match(state.notice,/未发现敌机/);
  assert.equal(h.counts.radar,0);
  assert.deepEqual(h.intel,[]);
  assert.equal(state.clicks,0);
  assert.equal(state.phase,'player');
});

test('宝箱补给雷达可叠加，扫描已击落飞机不报敌情', () => {
  const {state,tap,until}=battle();
  state.hand.counts.radar=1;
  const nose=state.match.enemy.planes[0].nose;
  state.drawRng=()=>.95;
  tap(nose);
  finishTurn(state,tap,until);
  assert.equal(state.hand.counts.radar,2);
  tap('radar');
  tap(nose);
  tap('radarConfirm');
  assert.match(state.notice,/未发现敌机/);
  assert.equal(state.hand.counts.radar,1);
  assert.equal(state.clicks,1);
  assert.equal(state.aiClicks,1);
  assert.equal(state.phase,'player');
});

test('禁飞跳过一次，取消、无效点、暂停和对手回合不扣牌', () => {
  const { state,tap,until,step }=battle();
  state.hand.counts.skip=1;
  const enemy=state.match.enemy;
  tap('skip');
  tap('skip');
  assert.equal(state.hand.selected,null);
  const first=emptyCell(enemy);
  tap(first);
  tap('skip');
  assert.equal(state.hand.selected,null);
  finishTurn(state,tap,until);
  tap('skip');
  tap(first);
  assert.equal(state.hand.counts.skip,1);
  tap('pause');
  tap('rules');
  tap('guideTab');
  assert.equal(state.guide.showCards,true);
  tap('close');
  tap('resume');
  tap(emptyCell(enemy));
  step(80);
  assert.equal(state.phase,'player');
  assert.equal(state.aiClicks,1);
  assert.equal(state.hand.counts.skip,0);
  tap('skip');
  tap(emptyCell(enemy));
  assert.equal(state.phase,'ai');
  finishTurn(state,tap,until);
  assert.equal(state.aiClicks,2);
});

test('十字角落不跨行，无可用点时保留卡牌', () => {
  const {state,tap}=battle();
  const enemy=state.match.enemy;
  enemy.shots[99]=enemy.shots[89]=enemy.shots[98]=1;
  tap('cross');
  tap(99);
  assert.equal(state.clicks,0);
  assert.equal(state.hand.counts.cross,1);
  tap(0);
  assert.match(state.notice,/十字 3 格/);
  for (const i of [0,1,10]) assert.ok(enemy.shots[i]);
  assert.equal(enemy.shots[9],0);
});

test('十字同时击落最后两架时只结算一次，重新开局初始手牌恢复', () => {
  const {state,tap,until,writes,debug}=battle();
  const enemy=model.boardFromPlacements([{x:3,y:4,dir:2},{x:5,y:4,dir:0},{x:4,y:9,dir:3}]);
  assert.ok(enemy);
  state.match.enemy=enemy;
  model.fire(enemy,4,9);
  tap('cross');
  tap(44);
  assert.equal(enemy.destroyed,3);
  assert.equal(state.win,true);
  assert.equal(writes(),1);
  until(()=>state.modal==='result','展示结算');
  tap('restart');
  assert.deepEqual(debug().state.hand.counts,STARTING_HAND);
});

test('拖牌过程中预览，不落子；退出棋盘或系统中断时不消费', () => {
  const {state,touch,layout}=battle();
  state.hand.counts.shield=1;
  touch('start','shield');
  touch('move',28);
  assert.equal(state.hand.drag.id,'shield');
  assert.deepEqual(state.aim,{x:8,y:2});
  touch('cancel',28);
  assert.equal(state.hand.drag,null);
  assert.equal(state.match.player.shields.length,0);
  touch('start','scan');
  touch('move',33);
  touch('end',{x:layout.board.x-10,y:layout.board.y+40});
  assert.deepEqual(state.hand.counts,{...STARTING_HAND,shield:1});
  assert.equal(state.hand.intel.length,0);
  assert.equal(state.clicks,0);
});

test('拖护航后不能再拖侦察和十字，下一轮可拖十字', () => {
  const {state,touch,tap,until}=battle();
  state.hand.counts.shield=1;
  const nose=state.match.player.planes[0].nose;
  touch('start','shield');
  touch('end',nose);
  assert.equal(state.match.player.shields[0],nose);
  touch('start','scan');
  touch('move',3);
  touch('end',4);
  assert.equal(state.hand.intel.length,0);
  touch('start','cross');touch('end',44);
  assert.equal(state.clicks,0);
  tap(1);
  finishTurn(state,tap,until);
  touch('start','cross');
  touch('move',54);
  touch('end',44);
  assert.equal(state.hand.fx.area.length,5);
  for (const i of [44,43,45,34,54]) assert.ok(state.match.enemy.shots[i]);
  assert.equal(state.clicks,2);
  assert.equal(state.phase,'ai');
});

test('长按查看大图不会选牌或耗牌，预览后可继续拖动', () => {
  const {state,step,touch}=battle();
  touch('start','scan');
  step(25);
  assert.equal(state.hand.peek.id,'scan');
  touch('end','scan');
  assert.equal(state.hand.peek,null);
  assert.equal(state.hand.selected,null);
  assert.deepEqual(state.hand.counts,STARTING_HAND);
  state.hand.counts.skip=1;
  touch('start','skip');
  step(25);
  touch('move',17);
  assert.equal(state.hand.peek,null);
  assert.equal(state.hand.drag.id,'skip');
  touch('end',17);
  assert.equal(state.hand.counts.skip,0);
  assert.equal(state.phase,'player');
});

test('横屏使用三栏，手动布阵、机群和跨栏拖牌坐标一致', () => {
  const ui=launch({screen:{width:1280,height:720,dpr:1,insets:{top:0,bottom:0}}});
  ui.tap('placement');
  assert.equal(ui.debug().layout.wide,true);
  ui.tap(2);
  assert.equal(ui.debug().state.count,1);
  ui.tap('random');
  ui.tap('confirm');
  const {layout,state}=ui.debug();
  assert.ok(layout.board.y+layout.board.h < layout.shield.y);
  ui.touch('start','scan');
  ui.touch('move',36);
  ui.touch('end',36);
  assert.equal(state.hand.intel[0].x,6);
  assert.equal(state.hand.intel[0].y,3);
  ui.tap('pause');
  assert.equal(state.modal,'pause');
});

test('每格的投影中心都能反选同一格，斜边外不触发点击', () => {
  for (const b of [{x:60,y:300,cell:64,row:42},{x:-120,y:110,cell:90}]) {
    for (let i=0;i<100;i++) {
      const cell={x:i%10,y:Math.floor(i/10)};
      const p=table.center(b,cell);
      assert.deepEqual(table.pick(b,p.x,p.y),cell);
    }
    assert.equal(table.pick(b,b.x+1,b.y+1),null);
    assert.equal(table.pick(b,b.x+5*b.cell,b.y+(b.row||b.cell)*10),null);
  }
});

test('红狐依次观察、锁定、落子，暂停期间冻结目标且不重新抽取', () => {
  const {state,tap,step,until}=battle();
  let draws=0;
  state.match.rng=()=>{draws++; return .63;};
  tap(emptyCell(state.match.enemy));
  const plan=state.aiPlan;
  assert.equal(plan.path.at(-1),plan.index);
  assert.equal(state.aiClicks,0);
  until(()=>state.aiTimer<1300,'开始观察');
  const move=table.tracking(state);
  assert.equal(move.lock,0);
  tap('pause');
  const paused=table.tracking(state);
  step(9);
  assert.deepEqual(table.tracking(state),paused);
  tap('resume');
  until(()=>state.aiTimer<600,'完成锁定');
  const lock=table.tracking(state);
  assert.equal(lock.lock,1);
  assert.deepEqual(lock.p,lock.point);
  assert.equal(lock.fired,false);
  assert.equal(state.match.player.shots[plan.index],0);
  until(()=>plan.fired,'实际落子');
  assert.equal(state.aiClicks,1);
  assert.equal(state.lastAi.y*10+state.lastAi.x,plan.index);
  finishTurn(state,tap,until);
  assert.equal(table.tracking(state),null);
  assert.equal(draws,1);
});

test('道具过场随暂停冻结，继续出牌可打断，十字收尾后红狐才开始瞄准',()=>{
  const {state,tap,step,until}=battle();
  state.hand.counts.shield=1;
  tap('shield');
  tap(1);
  step(10);
  tap('pause');
  const age=state.hand.fx.age;
  step(13);
  assert.equal(state.hand.fx.age,age);
  tap('resume');
  tap('scan');
  assert.equal(state.hand.fx,null);
  assert.equal(state.hand.selected,null);
  tap(32);
  finishTurn(state,tap,until);
  tap('cross');
  tap(44);
  step(43);
  assert.equal(state.hand.fx.id,'cross');
  assert.equal(table.tracking(state),null);
  until(()=>table.tracking(state),'对手瞄准');
  assert.equal(state.hand.fx,null);
  assert.equal(state.clicks,2);
});

test('竖屏启动只显示旋转提示，切回横屏后恢复原回合且不带入点击',()=>{
  const portrait={width:390,height:844,dpr:2};
  const landscape={width:844,height:390,dpr:2};
  const {platform,g,app,debug,tap,step,touch,until}=launch({screen:portrait});
  function resize(screen){
    platform.__setScreen(screen);
    platform.__resize();
    step();
  }
  assert.equal(g.viewport.rotateRequired,true);
  tap('start');
  assert.equal(app.currentName,'home');
  resize(landscape);
  tap('start');
  const {state}=debug();
  touch('start','scan');
  resize(portrait);
  touch('end',33);
  assert.equal(state.hand.intel.length,0);
  assert.equal(state.clicks,0);
  resize(landscape);
  tap('cross');
  tap(44);
  step(9);
  const before=[state.elapsed,state.aiTimer,state.hand.fx.age];
  resize(portrait);
  tap('pause');
  step(90);
  assert.deepEqual([state.elapsed,state.aiTimer,state.hand.fx.age],before);
  assert.equal(state.modal,null);
  assert.equal(state.aiClicks,0);
  resize(landscape);
  finishTurn(state,tap,until);
  assert.equal(state.aiClicks,1);
  assert.equal(state.clicks,1);
});

test('封面叠牌可点击提前展开，查看说明时暂停，不影响开局手牌',()=>{
  const {debug,step,tap}=launch();
  step(150);
  const before=debug().state.shuffle;
  tap('fan');
  assert.ok(debug().state.shuffle>before+400);
  tap('rules');
  const paused=debug().state.shuffle;
  step(20);
  assert.equal(debug().state.shuffle,paused);
  tap('close');
  tap('start');
  assert.deepEqual(debug().state.hand.counts,STARTING_HAND);
  assert.equal(debug().state.hand.selected,null);
});

test('补给权重覆盖完整区间，每次只抽一次',()=>{
  const totals={};
  for(let i=0;i<10000;i++){
    const card=cards.draw(()=>i/10000);
    totals[card.id]=(totals[card.id]||0)+1;
  }
  assert.deepEqual(totals,{shield:1500,cross:2000,scan:3000,skip:1000,radar:2500});
});

test('前两次被击落各补一张，重复叠加，最后一架不抽，暂停不重复结算',()=>{
  const {state,tap,step,until}=battle();
  foxOnly(state,null);
  let draws=0;
  state.drawRng=()=>{draws++;return .40;};
  for(let i=1;i<=3;i++){
    tap(emptyCell(state.match.enemy));
    until(()=>state.aiClicks===i,'红狐落子');
    if(i===1){tap('pause');step(25);tap('resume');}
    until(()=>state.phase!=='ai','回合结束');
    assert.equal(state.match.player.destroyed,i);
    if(i<3) {
      assert.equal(state.phase,'chest');
      tap('chest');
      assert.equal(state.chest.hits,0);
      step(30);
      tap('scan');tap(0);
      assert.equal(state.clicks,i);
      assert.equal(state.hand.selected,null);
      tap('chest');tap('chest');
      assert.equal(state.chest.hits,2);
      assert.equal(draws,2*(i-1));
      tap('pause');step(15);tap('resume');
      tap('chest');tap('chest');
      assert.equal(state.chest.card,null);
      assert.equal(state.chest.options.length,i+1);
      assert.equal(state.chest.options[0].id,'scan');
      assert.notEqual(state.chest.options[1].id,'scan');
      tap('offer1');
      assert.equal(state.chest.card,null);
      step(42);
      tap('offer0');tap('offer1');
      assert.equal(state.chest.card.id,'scan');
      assert.equal(state.hand.counts.scan,i);
      tap('pause');step(120);tap('resume');
      assert.equal(state.phase,'chest');
      until(()=>state.phase==='player','开箱完成');
      assert.equal(state.lastAi.reward.id,'scan');
    }
    assert.equal(draws,i===1 ? 2 : 5);
    assert.equal(state.hand.counts.scan,1+Math.min(2,i));
  }
  assert.ok(state.over);
  assert.equal(state.hand.supply,null);
});

test('护航拦截不抽牌，多点护航和侦察不会互相覆盖，重复点不耗牌',()=>{
  const {state,tap,until}=battle();
  const h=state.hand, own=state.match.player;
  h.counts.shield=3;
  h.counts.scan=2;
  const noses=own.planes.map(p=>p.nose);
  tap('shield');tap(noses[0]);tap('shield');
  assert.equal(cards.invalid(h,own,'shield',noses[0]),'已受保护');
  assert.equal(h.counts.shield,2);
  assert.equal(h.used,true);
  own.shields.push(noses[1]);
  assert.deepEqual(own.shields,noses.slice(0,2));
  h.intel=[22,23].map(i=>cards.inspect(state.match.enemy,{x:i%10,y:2}));
  assert.equal(cards.invalid(h,state.match.enemy,'scan',22),'已侦察');
  assert.equal(h.intel.length,2);
  state.match.rng=()=>(noses[0]+.5)/100;
  state.drawRng=()=>assert.fail('拦截不触发补给');
  tap(22);
  until(()=>state.phase==='player','护航后继续');
  assert.equal(h.intel.length,1);
  assert.equal(h.intel[0].x,3);
  assert.deepEqual(own.shields,[noses[1]]);
  assert.deepEqual(own.retries,[noses[0]]);
  assert.equal(model.fire(own,noses[1]%10,Math.floor(noses[1]/10)).state,'hit');
  assert.equal(own.retries.length,2);
  for (const n of noses.slice(0,2)) assert.equal(model.fire(own,n%10,Math.floor(n/10)).state,'destroy');
  assert.equal(own.retries.length,0);
});

test('连续禁飞不会绕过对方回合，也不消耗第二张',()=>{
  const {state,tap,until}=battle();
  state.hand.counts.skip=2;
  tap('skip');tap(1);tap('skip');tap(2);
  assert.equal(state.hand.counts.skip,1);
  assert.equal(state.clicks,1);
  tap('skip');tap(2);
  finishTurn(state,tap,until);
  tap('skip');tap(3);
  assert.equal(state.clicks,3);
  assert.equal(state.phase,'player');
  assert.equal(state.aiClicks,1);
});

test('战损补给候选不重复，选右牌只入手一次',()=>{
  const {state,tap,step,until}=battle();
  state.hand.counts.cross=0;
  let rolls=[.95,.3];state.drawRng=()=>rolls.shift();
  tap(emptyCell(state.match.enemy));
  until(()=>state.phase==='chest','进入补给');
  step(30);
  for(let i=0;i<3;i++) tap('chest');
  step(45);
  assert.deepEqual(state.chest.options.map(c=>c.id),['radar','cross']);
  tap('offer1');
  until(()=>state.phase==='player','领取右牌');
  assert.equal(state.hand.counts.cross,1);
  assert.equal(state.hand.counts.radar,0);
  assert.equal(state.lastAi.reward.id,'cross');
  assert.equal(state.clicks,1);
});

function foxOnly(s,id,n=1) {
  for(const key of Object.keys(s.fox.counts)) s.fox.counts[key]=key===id ? n : 0;
}

test('双方独立持牌，红狐雷达和侦察都会实际消耗，暂停不重复出牌',()=>{
  const {state:s,tap,step,until}=battle();
  assert.deepEqual(s.fox.counts,s.hand.counts);
  s.fox.counts.radar=1;
  tap(emptyCell(s.match.enemy));
  assert.equal(s.aiPlan.card.id,'radar');
  assert.equal(s.fox.counts.radar,0);
  assert.equal(s.hand.counts.radar,0);
  tap('pause');step(50);tap('resume');
  finishTurn(s,tap,until);
  tap(emptyCell(s.match.enemy));
  assert.equal(s.aiPlan.card.id,'scan');
  assert.equal(s.fox.counts.scan,0);
});

test('红狐护航只挡一次，玩家可以原格重击，红狐自动领取补给',()=>{
  const {state:s,tap,until}=battle();
  foxOnly(s,'shield');
  tap(emptyCell(s.match.enemy));
  finishTurn(s,tap,until);
  const enemy=s.match.enemy, i=enemy.shields[0];
  assert.equal(enemy.nose[i],1);
  tap(i);
  assert.equal(enemy.destroyed,0);
  assert.equal(s.fox.loot,undefined);
  finishTurn(s,tap,until);
  tap(i);
  assert.equal(enemy.destroyed,1);
  assert.ok(s.fox.loot.names);
  assert.equal(Object.values(s.fox.counts).reduce((a,b)=>a+b,0),s.aiPlan.card ? 0 : 1);
});

test('红狐禁飞在玩家开箱后追加一次射击，不能连续禁飞',()=>{
  const {state:s,tap,until,step}=battle();
  foxOnly(s,'skip',2);
  tap(emptyCell(s.match.enemy));
  until(()=>s.phase==='chest','禁飞击落');
  step(30);
  for(let j=0;j<3;j++) tap('chest');
  step(45);tap('offer0');
  until(()=>s.phase==='ai','禁飞后仍是红狐回合');
  assert.equal(s.aiPlan.card,undefined);
  assert.equal(s.fox.counts.skip,1);
  finishTurn(s,tap,until);
  assert.equal(s.aiClicks,2);
  assert.equal(s.phase,'player');
});

test('红狐十字同击两机，玩家可依次领取两个补给',()=>{
  const {state:s,tap,until,step}=battle();
  foxOnly(s,'cross');
  s.match.player=model.boardFromPlacements([{x:3,y:4,dir:2},{x:5,y:4,dir:0},{x:4,y:9,dir:3}]);
  s.match.rng=()=>.445;
  tap(emptyCell(s.match.enemy));
  until(()=>s.phase==='chest','十字击落');
  assert.equal(s.match.player.destroyed,2);
  for(let i=0;i<2;i++){
    step(30);
    for(let j=0;j<3;j++) tap('chest');
    step(45);tap('offer0');
    const old=s.chest;
    until(()=>s.chest!==old,'领取完成');
  }
  assert.equal(s.phase,'player');
  assert.equal(Object.values(s.hand.counts).reduce((a,b)=>a+b,0),4);
});

test('公共补给十次公平抽样的全部组合，极端组合不会连续',()=>{
  const buckets=Array(11).fill(0);
  for (let bits=0;bits<1024;bits++) {
    let i=0;
    const d=cards.airDrop(()=>bits&(1<<i++) ? .1 : .9);
    buckets[d.score]++;
    assert.notEqual(d.options[0],d.options[1]);
    if(d.tier) assert.equal(cards.airDrop(()=>0,d).tier,0);
  }
  assert.deepEqual(buckets,[1,10,45,120,210,252,210,120,45,10,1]);
});

test('第七次开火触发同池独立选择，红狐只能在玩家确认后领取',()=>{
  const {state:s,tap,until,step}=battle();
  s.clicks=3;s.aiClicks=3;
  s.publicRng=()=>.9;
  foxOnly(s,null);
  const safe=emptyCell(s.match.player);
  s.match.rng=()=>(safe+.5)/100;
  tap(emptyCell(s.match.enemy));
  until(()=>s.phase==='chest','开始公共补给');
  assert.equal(s.chest.shared,true);
  const pick=s.chest.pick;
  assert.ok(s.chest.options.includes(pick));
  assert.equal(cards.total(s.fox),0);
  step(45);
  tap('offer1');
  until(()=>s.phase==='ai','选择后轮到红狐');
  assert.equal(s.fox.counts[pick.id]+Number(s.aiPlan.card===pick),1);
  finishTurn(s,tap,until);
  assert.equal(cards.total(s.hand),3);
  assert.equal(s.droppedAt,7);
  assert.equal(cards.untilDrop(8),9);
  assert.equal(cards.untilDrop(17),0);
});

test('满手不超过四张，双方同序号战损得到相同候选',()=>{
  const a=model.createRng(45),b=model.createRng(45),h=cards.hand();
  for(let i=1;i<=2;i++){
    const offer=cards.offer(a,i);
    assert.deepEqual(offer,cards.offer(b,i));
    assert.equal(new Set(offer).size,i+1);
    cards.supply(h,offer[0]);
  }
  assert.equal(cards.supply(h,cards.list[1]),null);
  assert.equal(cards.total(h),4);
});

test('公共补给常规战术牌按护航、禁飞、十字轮转，异常轮次后恢复常规',()=>{
  let d;
  for(const name of ['shield','skip','cross','shield']){
    let i=0;
    d=cards.airDrop(()=>i++<5?.1:.9,d);
    assert.equal(d.tier,0);
    assert.equal(d.options[1].id,name);
  }
});
