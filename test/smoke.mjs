#!/usr/bin/env node
/**
 * 冒烟测试：在 Node 里用内存平台跑通「启动 → 输入 → 存档 → 广告 → 分享」。
 * 不属于发布产物，但每次改动都必须跑过（SPEC 第 16 章 DoD）。
 */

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
  const platform = createMock(overrides || {});
  const ctx = main.boot({ platform, autoStart: false, logLevel: 'error' });
  return Object.assign({ platform }, ctx);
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

await test('启动后进入占位场景，画布尺寸按 dpr 放大', () => {
  const game = makeGame();
  assert.equal(game.app.currentName, 'boot');
  frames(game.app, game.platform, 2);
  assert.equal(game.app.currentName, 'placeholder');
  const vp = game.g.viewport;
  assert.equal(vp.scale, 0.5);
  assert.equal(game.app.canvas.width, 750);
  assert.equal(game.app.canvas.height, 1334);
  assert.ok(game.platform.__ctx.__calls.includes('fillRect'), '应发生实际绘制');
});

await test('点击圆心得分并落盘最佳分', () => {
  const game = makeGame();
  frames(game.app, game.platform, 2);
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
  assert.equal(saved.v, 1);
});

await test('位移超过阈值的触摸不算点击（SPEC-R7.3）', () => {
  const game = makeGame();
  frames(game.app, game.platform, 2);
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

console.log('='.repeat(60));
console.log(`${passed} 通过，${failed} 失败`);

if (failed > 0) process.exit(1);
