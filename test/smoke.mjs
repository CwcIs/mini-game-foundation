#!/usr/bin/env node
/**
 * 冒烟测试：在 Node 里用内存平台跑通「启动 → 输入 → 存档 → 广告 → 分享」。
 * 不属于发布产物，但每次改动都必须跑过（SPEC 第 16 章 DoD）。
 */

import table from '../src/render/table.js';
import chest from '../src/scenes/chest.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const createMock = require('../src/platform/mock.js').create;
const main = require('../src/main.js');
const Viewport = require('../src/core/viewport.js');
const Storage = require('../src/core/storage.js');
const Logger = require('../src/core/logger.js');
const Input = require('../src/core/input.js');
const Loop = require('../src/core/loop.js');
const Ad = require('../src/services/ad.js');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log('  ✓ ' + name);
  } catch (err) {
    failed += 1;
    console.error('  ✗ ' + name);
    console.error('    ' + (err && err.stack ? err.stack.split('\n').slice(0, 4).join('\n    ') : err));
  }
}

function makeGame(overrides) {
  const platform = createMock({screen:{width:1186,height:667,dpr:2},...overrides});
  const ctx = main.boot({ platform, autoStart: false, logLevel: 'error' });
  return Object.assign({ platform }, ctx);
}

function openSupplyIfNeeded(game, scene) {
  const {state, layout} = scene.debug(game.g);
  if (state.phase !== 'chest') return;
  const box = layout.chest;
  const p = game.g.viewport.toScreen(box.x + box.w/2, box.y + box.h/2);
  frames(game.app, game.platform, Math.ceil(chest.fall/16)+1);
  for (let i=0; i<chest.taps; i++) {
    game.platform.__touch('start', p.x, p.y);
    game.platform.__touch('end', p.x, p.y);
    frames(game.app, game.platform, 1);
  }
  frames(game.app, game.platform, Math.ceil(chest.ready/16)+1);
  const left=layout.offer0;
  const pick=game.g.viewport.toScreen(left.x+left.w/2,left.y+left.h/2);
  game.platform.__touch('start',pick.x,pick.y);
  game.platform.__touch('end',pick.x,pick.y);
  frames(game.app,game.platform,1);
  frames(game.app, game.platform, Math.ceil((chest.show+chest.flight)/16)+1);
  assert.equal(state.phase, 'player');
}

function frames(app, platform, count, ms) {
  const step = ms || 16.7;
  for (let i = 0; i < count; i++) {
    platform.__advance(step);
    app.frame(step);
  }
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

console.log('\n冒烟测试（内存平台）\n' + '='.repeat(60));

await test('启动后进入首页，画布尺寸按 dpr 放大', () => {
  const game = makeGame();
  assert.equal(game.app.currentName, 'boot');
  frames(game.app, game.platform, 2);
  assert.equal(game.app.currentName, 'home');
  const vp = game.g.viewport;
  assert.equal(vp.scale, 0.5);
  assert.equal(game.app.canvas.width, 2372);
  assert.equal(game.app.canvas.height, 1334);
  assert.ok(game.platform.__ctx.__calls.includes('fillRect'), '应发生实际绘制');
});

await test('点击圆心得分并落盘最佳分（占位自检场景）', () => {
  const game = makeGame();
  frames(game.app, game.platform, 2);
  game.app.setScene('placeholder');
  frames(game.app, game.platform, 1);
  const scene = game.app.current;
  const debug = scene.debug(game.g);
  const center = game.g.viewport.toScreen(debug.layout.circle.cx, debug.layout.circle.cy);
  game.platform.__touch('start', center.x, center.y);
  game.platform.__touch('end', center.x, center.y);
  frames(game.app, game.platform, 1);
  assert.equal(scene.debug(game.g).state.score, 1);
  assert.equal(game.platform.__store.get('mg:save') !== undefined, true);
  const saved = JSON.parse(JSON.stringify(game.platform.__store.get('mg:save')));
  assert.equal(saved.data.bestScore, 1);
  assert.equal(saved.v, 2);
});

await test('位移超过阈值的触摸不算点击（SPEC-R7.3）', () => {
  const game = makeGame();
  frames(game.app, game.platform, 2);
  game.app.setScene('placeholder');
  frames(game.app, game.platform, 1);
  const center = game.g.viewport.toScreen(375, 554);
  game.platform.__touch('start', center.x, center.y);
  game.platform.__touch('move', center.x + 40, center.y + 40);
  game.platform.__touch('end', center.x + 40, center.y + 40);
  frames(game.app, game.platform, 1);
  assert.equal(game.app.current.debug(game.g).state.score, 0);
});

await test('广告位未配置时降级：不阻断玩法且给出原因', async () => {
  const game = makeGame();
  frames(game.app, game.platform, 2);
  game.app.setScene('placeholder');
  frames(game.app, game.platform, 1);
  const debug = game.app.current.debug(game.g);
  const btn = debug.layout.adBtn;
  const point = game.g.viewport.toScreen(btn.x + btn.w / 2, btn.y + btn.h / 2);
  game.platform.__touch('start', point.x, point.y);
  game.platform.__touch('end', point.x, point.y);
  frames(game.app, game.platform, 1);
  await flush();
  const state = game.app.current.debug(game.g).state;
  assert.match(state.message, /未配置广告位/);
  assert.equal(state.busyAd, false);
});

await test('分享按钮触发平台分享，且不发奖（SPEC-R11.2）', () => {
  const game = makeGame();
  frames(game.app, game.platform, 2);
  game.app.setScene('placeholder');
  frames(game.app, game.platform, 1);
  const btn = game.app.current.debug(game.g).layout.shareBtn;
  const point = game.g.viewport.toScreen(btn.x + btn.w / 2, btn.y + btn.h / 2);
  const before = game.app.current.debug(game.g).state.score;
  game.platform.__touch('start', point.x, point.y);
  game.platform.__touch('end', point.x, point.y);
  frames(game.app, game.platform, 1);
  assert.ok(game.platform.__calls.some((call) => call.startsWith('share:')));
  assert.equal(game.app.current.debug(game.g).state.score, before);
});

await test('切后台停循环、回前台重置时间基准（SPEC-R6.3）', () => {
  const game = makeGame();
  frames(game.app, game.platform, 2);
  game.platform.__hide();
  assert.equal(game.app.paused, true);
  assert.equal(game.app.loop.running, false);
  game.platform.__advance(30000);
  game.platform.__show();
  assert.equal(game.app.paused, false);
  assert.equal(game.app.loop.acc, 0);
  game.app.loop.stop();
});

await test('循环追赶有上限，不会死亡螺旋（SPEC-R6.2）', () => {
  const platform = createMock();
  const loop = new Loop(platform, new Logger(platform, { level: 'error' }));
  const steps = loop.tick(5000);
  assert.ok(steps <= 5, `单帧最多补 5 步，实际 ${steps}`);
});

await test('视口安全区按 scale 换算为设计像素（SPEC-R5.3）', () => {
  const platform = createMock({
    screen: {
      width: 375,
      height: 812,
      dpr: 3,
      insets: { top: 44, bottom: 34, left: 0, right: 0 },
      statusBarHeight: 44,
      menu: null,
      platform: 'ios',
      system: '',
      brand: '',
      model: ''
    }
  });
  const vp = new Viewport(platform, { design: { width: 750, height: 1334 } });
  vp.update();
  assert.ok(Math.abs(vp.insets.top - 44 / vp.scale) < 1e-6);
  assert.ok(vp.insets.top > 44);
});

await test('存档迁移：旧版本自动升级，未来版本丢弃重建（SPEC-R8.3）', () => {
  const platform = createMock();
  const logger = new Logger(platform, { level: 'error' });
  const storage = new Storage(platform, logger);

  storage.write('save', { v: 0, data: { coins: 10 } });
  const migrated = storage.readVersioned('save', {
    version: 1,
    defaults: { coins: 0, level: 1 },
    migrations: { 0: (old) => ({ coins: old.coins * 2, level: 1 }) }
  });
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.data.coins, 20);

  storage.write('save', { v: 99, data: { coins: 1 } });
  const reset = storage.readVersioned('save', { version: 1, defaults: { coins: 0 } });
  assert.equal(reset.reset, true);
  assert.equal(reset.data.coins, 0);
});

await test('激励视频：看完发奖 / 中途关闭不发奖 / 冷却生效（SPEC-R10.2 R10.3）', async () => {
  const platform = createMock();
  const logger = new Logger(platform, { level: 'error' });
  const ad = new Ad({ platform, logger, ads: { rewarded: 'unit-test' } });
  assert.equal(ad.available('rewarded'), true);

  const pending = ad.showRewarded();
  platform.__advance(100);
  await flush();
  platform.__ads[0].__close(true);
  const ended = await pending;
  assert.equal(ended.ok, true);
  assert.equal(ended.reason, 'ended');

  platform.__advance(100);
  const cooling = await ad.showRewarded();
  assert.equal(cooling.ok, false);
  assert.equal(cooling.reason, 'cooldown');

  platform.__advance(5000);
  const pending2 = ad.showRewarded();
  platform.__advance(100);
  await flush();
  platform.__ads[0].__close(false);
  const aborted = await pending2;
  assert.equal(aborted.ok, false);
  assert.equal(aborted.reason, 'aborted');
});

await test('广告能力缺失时降级为 unsupported（SPEC-R10.6）', async () => {
  const platform = createMock({ rewardedAd: false });
  platform.capabilities.rewardedAd = false;
  const logger = new Logger(platform, { level: 'error' });
  const ad = new Ad({ platform, logger, ads: { rewarded: 'unit-test' } });
  const result = await ad.showRewarded();
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'unsupported');
});

await test('无后端时账号降级游客态（SPEC-R9.4）', async () => {
  const game = makeGame();
  await flush();
  const snapshot = await game.g.account.ensure();
  assert.equal(snapshot.state, 'guest');
  assert.equal(snapshot.reason, 'no-backend');
});

await test('输入层支持多指并正确处理 cancel（SPEC-R7.4）', () => {
  const platform = createMock();
  const logger = new Logger(platform, { level: 'error' });
  const vp = new Viewport(platform, { design: { width: 750, height: 1334 } });
  vp.update();
  const input = new Input(platform, vp, logger);
  input.attach();
  platform.__touch('start', 100, 100);
  assert.equal(input.isDown(), true);
  platform.__touch('cancel', 0, 0);
  assert.equal(input.isDown(), false);
  assert.equal(input.consumeTaps(), null);
});

await test('存档 recordScore 只在刷新最佳分时返回 best', () => {
  const platform = createMock();
  const logger = new Logger(platform, { level: 'error' });
  const storage = new Storage(platform, logger);
  const Save = require('../src/services/save.js');
  const save = new Save({ storage, logger });
  save.load();
  assert.equal(save.recordScore(5).best, true);
  assert.equal(save.recordScore(3).best, false);
  assert.equal(save.data.playCount, 2);
});

await test('存档 v1 迁移到 v2：补对局统计字段（SPEC-R8.3）', () => {
  const platform = createMock();
  const logger = new Logger(platform, { level: 'error' });
  const storage = new Storage(platform, logger);
  storage.write('save', {
    v: 1,
    data: { bestScore: 7, playCount: 5, totalScore: 12, rewardCount: 1, tutorialDone: true, createdAt: 1 }
  });
  const Save = require('../src/services/save.js');
  const save = new Save({ storage, logger });
  save.load();
  assert.equal(save.data.games, 5);
  assert.equal(save.data.wins, 0);
  assert.equal(save.data.bestTimeMs, 0);
  const raw = JSON.parse(JSON.stringify(platform.__store.get('mg:save')));
  assert.equal(raw.v, 2);
});

await test('飞机棋布阵：3 架 × 10 格、不重叠、不出界（200 个种子）', () => {
  const model = require('../src/scenes/airplane-model.js');
  for (let seed = 1; seed <= 200; seed++) {
    const b = model.createBoard(model.createRng(seed));
    assert.equal(b.planes.length, 3, '种子 ' + seed + ' 未摆满 3 架');
    const used = new Set();
    for (const plane of b.planes) {
      assert.equal(plane.cells.length, 10);
      for (const cell of plane.cells) {
        assert.ok(cell >= 0 && cell < 100);
        assert.equal(used.has(cell), false, '种子 ' + seed + ' 格子重叠');
        used.add(cell);
        assert.ok(b.grid[cell] > 0);
      }
      assert.equal(b.nose[plane.nose], 1);
    }
    assert.equal(used.size, 30);
  }
});

await test('开火判定：击中 / 机头击落 / 重复点无效', () => {
  const model = require('../src/scenes/airplane-model.js');
  const b = model.createBoard(model.createRng(42));
  const plane = b.planes[0];
  const body = plane.cells.find((cell) => cell !== plane.nose);
  const bodyHit = model.fire(b, body % 10, Math.floor(body / 10));
  assert.equal(bodyHit.state, 'hit');
  assert.equal(b.destroyed, 0);

  const noseHit = model.fire(b, plane.nose % 10, Math.floor(plane.nose / 10));
  assert.equal(noseHit.state, 'destroy');
  assert.equal(b.destroyed, 1);
  assert.equal(b.planes[0].alive, false);
  for (const cell of plane.cells) assert.equal(b.shots[cell], 3);

  const again = model.fire(b, plane.nose % 10, Math.floor(plane.nose / 10));
  assert.equal(again.ok, false);

  const empty = b.grid.findIndex((v) => v === 0);
  const miss = model.fire(b, empty % 10, Math.floor(empty / 10));
  assert.equal(miss.state, 'miss');
});

await test('雷达遍历全部合法矩形，结果只取决于选区是否与存活飞机相交', () => {
  const model = require('../src/scenes/airplane-model.js');
  const cards = require('../src/scenes/cards.js');
  const b = model.createBoard(model.createRng(42));
  const wreck = b.planes[0].nose;
  const hit = b.planes[1].cells[1];
  model.fire(b, wreck % 10, Math.floor(wreck / 10));
  model.fire(b, hit % 10, Math.floor(hit / 10));
  const live = b.planes.filter(p => p.alive).flatMap(p => p.cells);
  const before = structuredClone(b);
  for (let w = 1; w <= 4; w++) for (let h = 1; h <= 4; h++) {
    for (let y = 0; y <= 10-h; y++) for (let x = 0; x <= 10-w; x++) {
      const region = { x, y, w, h };
      const near = { x, y }, far = { x:x+w-1, y:y+h-1 };
      assert.deepEqual(cards.radarRegion(near,far), region);
      assert.deepEqual(cards.radarRegion(far,near), region);
      const expected = live.some(i => i%10 >= x && i%10 < x+w && i >= y*10 && i < (y+h)*10);
      assert.equal(cards.detect(b,region), expected);
    }
  }
  for (const invalid of [{x:-1}, {x:9}, {y:8}, {w:0}, {h:1.5}, {w:5}, {h:5}]) {
    assert.equal(cards.detect(b,{x:0,y:0,w:4,h:4,...invalid}), null);
  }
  assert.deepEqual(b,before);
});

await test('AI 只点未打过的格，命中后优先补刀四邻', () => {
  const model = require('../src/scenes/airplane-model.js');
  const b = model.createBoard(model.createRng(9));
  const plane = b.planes[0];
  const body = plane.cells.find((cell) => cell !== plane.nose);
  model.fire(b, body % 10, Math.floor(body / 10));
  const pick = model.aiPick(b, model.createRng(3));
  assert.equal(b.shots[pick], 0);
  const bx = body % 10;
  const by = Math.floor(body / 10);
  const px = pick % 10;
  const py = Math.floor(pick / 10);
  assert.equal(Math.abs(px - bx) + Math.abs(py - by), 1, '应优先点命中格四邻');
});

await test('击落 3 架即结束（模型层）', () => {
  const model = require('../src/scenes/airplane-model.js');
  const match = model.createMatch(7);
  for (const plane of match.enemy.planes) {
    model.fire(match.enemy, plane.nose % 10, Math.floor(plane.nose / 10));
  }
  assert.equal(match.enemy.destroyed, 3);
  assert.equal(match.enemy.planes.every((plane) => !plane.alive), true);
});

await test('首页 → 对局 → 点机头击落 → AI 回手', () => {
  const game = makeGame();
  frames(game.app, game.platform, 2);
  assert.equal(game.app.currentName, 'home');

  const start = game.app.current.debug(game.g).layout.start;
  const begin = game.g.viewport.toScreen(start.x + start.w / 2, start.y + start.h / 2);
  game.platform.__touch('start', begin.x, begin.y);
  game.platform.__touch('end', begin.x, begin.y);
  frames(game.app, game.platform, 1);
  assert.equal(game.app.currentName, 'battle');

  const scene = game.app.current;
  const dbg = scene.debug(game.g);
  const nose = dbg.state.match.enemy.planes[0].nose;
  const box = dbg.layout.board;
  const center = table.center(box,{x:nose%10,y:Math.floor(nose/10)});
  const point = game.g.viewport.toScreen(center.x,center.y);
  game.platform.__touch('start', point.x, point.y);
  game.platform.__touch('end', point.x, point.y);
  frames(game.app, game.platform, 1);

  const afterShot = scene.debug(game.g).state;
  assert.equal(afterShot.match.enemy.destroyed, 1);
  assert.equal(afterShot.phase, 'ai');

  frames(game.app, game.platform, Math.ceil(afterShot.aiDuration/16.7)+2, 16.7);
  const afterAi = scene.debug(game.g).state;
  const shots = afterAi.match.player.shots.reduce((sum, v) => sum + v, 0);
  assert.ok(shots >= 1, 'AI 应在我方棋盘落子');
  openSupplyIfNeeded(game, scene);
  assert.equal(afterAi.phase, 'player');
});

await test('首页玩法说明浮层：打开、关闭、不误入对局', () => {
  const game = makeGame();
  frames(game.app, game.platform, 2);
  const home = game.app.current;
  const rules = home.debug(game.g).layout.rules;
  let point = game.g.viewport.toScreen(rules.x + rules.w / 2, rules.y + rules.h / 2);
  game.platform.__touch('start', point.x, point.y);
  game.platform.__touch('end', point.x, point.y);
  frames(game.app, game.platform, 1);
  assert.equal(game.app.currentName, 'home');
  assert.equal(home.debug(game.g).state.rulesOpen, true);

  const close = home.debug(game.g).layout.close;
  point = game.g.viewport.toScreen(close.x + close.w / 2, close.y + close.h / 2);
  game.platform.__touch('start', point.x, point.y);
  game.platform.__touch('end', point.x, point.y);
  frames(game.app, game.platform, 1);
  assert.equal(home.debug(game.g).state.rulesOpen, false);
});

await test('打满 3 架进入结算，再来一局重开', () => {
  const game = makeGame();
  frames(game.app, game.platform, 2);
  const start = game.app.current.debug(game.g).layout.start;
  let point = game.g.viewport.toScreen(start.x + start.w / 2, start.y + start.h / 2);
  game.platform.__touch('start', point.x, point.y);
  game.platform.__touch('end', point.x, point.y);
  frames(game.app, game.platform, 1);

  const scene = game.app.current;
  for (let round = 0; round < 3; round++) {
    const state = scene.debug(game.g).state;
    const alive = state.match.enemy.planes.find((plane) => plane.alive);
    const box = scene.debug(game.g).layout.board;
    const center = table.center(box,{x:alive.nose%10,y:Math.floor(alive.nose/10)});
    point = game.g.viewport.toScreen(center.x,center.y);
    game.platform.__touch('start', point.x, point.y);
    game.platform.__touch('end', point.x, point.y);
    frames(game.app, game.platform, 1);
    frames(game.app, game.platform, Math.ceil(state.aiDuration/16)+2);
    openSupplyIfNeeded(game, scene);
  }

  const over = scene.debug(game.g).state;
  assert.equal(over.over, true);
  assert.equal(over.win, true);
  frames(game.app, game.platform, 50);

  const restart = scene.debug(game.g).layout.restart;
  point = game.g.viewport.toScreen(restart.x + restart.w / 2, restart.y + restart.h / 2);
  game.platform.__touch('start', point.x, point.y);
  game.platform.__touch('end', point.x, point.y);
  frames(game.app, game.platform, 1);

  const fresh = game.app.current.debug(game.g).state;
  assert.equal(fresh.over, false);
  assert.equal(fresh.match.enemy.destroyed, 0);
  const saved = JSON.parse(JSON.stringify(game.platform.__store.get('mg:save')));
  assert.equal(saved.data.games, 1);
  assert.equal(saved.data.wins, 1);
});

console.log('='.repeat(60));
console.log(`${passed} 通过，${failed} 失败`);

if (failed > 0) process.exit(1);
