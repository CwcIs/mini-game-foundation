#!/usr/bin/env node
/** 手动派发刷新回调，确定性验证固定步长、补帧绘制和生命周期。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import App from '../src/core/app.js';
import Input from '../src/core/input.js';
import Loop from '../src/core/loop.js';
import Viewport from '../src/core/viewport.js';
import mock from '../src/platform/mock.js';

function makePlatform() {
  const platform = mock.create();
  let next = null;
  platform.raf = callback => {
    assert.equal(next, null, '只允许一条刷新循环');
    next = callback;
    return callback;
  };
  platform.cancelRaf = id => {
    if (id === next) next = null;
  };
  platform.pump = ms => {
    platform.__advance(ms);
    const callback = next;
    next = null;
    if (callback) callback();
  };
  return platform;
}

function makeApp() {
  const platform = makePlatform();
  const viewport = new Viewport(platform);
  const input = new Input(platform, viewport);
  const logger = { info() {}, warn() {}, error(...args) { assert.fail(args.join(' ')); } };
  const app = new App({ platform, viewport, input, logger });
  const calls = [];
  app.register('a', {
    update(dt) { calls.push(dt); },
    resize() { calls.push('resize'); },
    resume() { calls.push('resume'); },
    render() { calls.push('render'); }
  }).start('a');
  return { app, platform, calls };
}

test('tick 仍返回逻辑步数，支持零起始时钟和仅传 onStep 的旧用法', () => {
  const loop = new Loop(makePlatform(), null, { stepMs: 10 });
  const calls = [];
  loop.start(dt => calls.push(dt));
  assert.equal(loop.tick(9), 0);
  assert.equal(loop.tick(33), 3);
  assert.deepEqual(calls, [10, 10, 10]);
  assert.equal(loop.acc, 3);
  loop.stop();
});

test('补帧达到五步上限时只画一次，输入不足一步时不重画，手动 frame 保持原有行为', () => {
  const { app, platform, calls } = makeApp();
  platform.pump(500);
  assert.deepEqual(calls, [...Array(5).fill(1000 / 60), 'render']);
  assert.equal(app.loop.acc, 0);
  calls.length = 0;
  platform.pump(8);
  assert.deepEqual(calls, []);
  app.frame(12);
  assert.deepEqual(calls, [12, 'render']);
  app.destroy();
});

test('补帧期间切到新场景时立即切换逻辑，只绘制最终场景', () => {
  const { app, platform, calls } = makeApp();
  app.register('b', {
    update() { calls.push('b'); },
    render() { calls.push('render b'); }
  });
  app.current.update = () => { calls.push('a'); app.setScene('b'); };
  platform.pump(52);
  assert.deepEqual(calls, ['a', 'b', 'b', 'render b']);
  app.destroy();
});

test('缩放与恢复同步重画，后台不补算，恢复后依旧按刷新批次绘制', () => {
  const { app, platform, calls } = makeApp();
  platform.__setScreen({ width: 390, height: 844, dpr: 3 });
  platform.__resize();
  assert.equal(app.canvas.width, 1170);
  assert.deepEqual(calls, ['resize', 'render']);
  calls.length = 0;
  platform.__hide();
  platform.pump(30000);
  assert.deepEqual(calls, []);
  platform.__setScreen({ width: 375, height: 812, dpr: 2 });
  platform.__show();
  platform.__show();
  assert.equal(app.canvas.height, 1624);
  assert.deepEqual(calls, ['resume', 'render']);
  calls.length = 0;
  platform.pump(34);
  assert.deepEqual(calls, [1000 / 60, 1000 / 60, 'render']);
  app.destroy();
});
