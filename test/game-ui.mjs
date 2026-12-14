#!/usr/bin/env node
/** 通过真实场景、视口和输入队列检查交互。只替换平台，保留固定步长和每帧绘制。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import main from '../src/main.js';
import mock from '../src/platform/mock.js';
import model from '../src/scenes/airplane-model.js';

const STEP = 1000 / 60;

function launch({ screen, saved } = {}) {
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
    for (let i = 0; i < 120 && !ready(); i++) step();
    assert.ok(ready(), label);
  }
  function touch(type, target) {
    const layout = debug().layout;
    let point = target;
    if (typeof target === 'number') {
      const { x, y, cell } = layout.board;
      point = { x: x + (target % 10 + 0.5) * cell, y: y + (Math.floor(target / 10) + 0.5) * cell };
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
    until(() => state.phase !== 'ai', '交还回合');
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
  until(() => state.phase === 'player', '未交还玩家回合');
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
  until(() => state.phase === 'player', '继续后 AI 未行动');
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
    const enemy = state.match.enemy;
    for (let round = 0; round < 3; round++) {
      assert.equal(state.phase, 'player');
      tap(win ? enemy.planes[round].nose : emptyCell(enemy));
      until(() => state.phase !== 'ai', '对手行动超时');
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
  const tall = { width: 375, height: 812, dpr: 3, insets: { top: 44, bottom: 34 }, menu: { top: 52, height: 32, bottom: 84 } };
  const compact = { width: 320, height: 568, dpr: 2, insets: { top: 20, bottom: 0 } };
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
      assert.ok(start.x >= 0 && end.x <= screen.width, label + ' 横向出界');
      assert.ok(start.y >= top - 0.01 && end.y <= screen.height - screen.insets.bottom + 0.01, label + ' 纵向出界');
    }
  }
  for (const screen of [tall, compact, wide]) check(screen, ['sound', 'start', 'rules', 'placement']);
  tap('placement');
  for (const screen of [tall, compact, wide]) check(screen, ['back', 'board', 'rotate', 'confirm']);
  tap('back');
  tap('start');
  assert.equal(app.currentName, 'battle');
  for (const screen of [wide, tall, compact]) check(screen, ['board', 'own', 'pause']);
  tap(99);
  assert.ok(debug().state.match.enemy.shots[99] > 0);
});
