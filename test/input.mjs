#!/usr/bin/env node
/** 输入回归测试，覆盖触摸、H5 Pointer Events 和应用生命周期。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import App from '../src/core/app.js';
import Input from '../src/core/input.js';
import Viewport from '../src/core/viewport.js';
import mock from '../src/platform/mock.js';
import h5 from '../src/platform/h5.js';

function setup() {
  const platform = mock.create();
  const viewport = new Viewport(platform).update();
  const input = new Input(platform, viewport).attach();
  return { input, platform, viewport };
}

test('连续点击复用同一编号，每次都有按下态且只触发一次', () => {
  const { input, platform } = setup();
  for (let i = 1; i <= 3; i++) {
    platform.__touch('start', 50, 60);
    assert.equal(input.primary.down, true);
    assert.equal(input.primary.startX, 100);
    assert.equal(input.primary.startY, 120);
    platform.__advance(200);
    platform.__touch('end', 54, 60);
    platform.__touch('end', 54, 60);
    assert.equal(input.primary.id, null);
    assert.equal(input.isDown(), false);
    assert.deepEqual(input.consumeTaps(), [{ id: 0, x: 100, y: 120, endX: 108, endY: 120, t: i * 200 }]);
    assert.equal(input.consumeReleases(), null);
  }
  assert.equal(input.totalTaps(), 3);
});

test('滑动、长按和快速移出不重复计入点击，记录实际抬起位置', () => {
  const { input, platform } = setup();
  platform.__touch('start', 50, 60);
  platform.__touch('move', 100, 90);
  assert.equal(input.primary.startX, 100);
  assert.equal(input.primary.x, 200);
  assert.equal(input.primary.y, 180);
  platform.__touch('end', 50, 60); // 移出后回原点
  platform.__touch('start', 100, 90);
  platform.__advance(201);
  platform.__touch('end', 100, 90);
  platform.__touch('start', 30, 50);
  platform.__touch('end', 60, 90); // 不经过 move
  const releases = input.consumeReleases();
  assert.equal(releases.length, 3);
  assert.equal(releases[1].t - releases[1].downAt, 201);
  assert.deepEqual(releases[2], { id: 0, startX: 60, startY: 100, x: 120, y: 180, downAt: 201, t: 201 });
  assert.equal(input.consumeReleases(), null);
  assert.equal(input.consumeTaps(), null);
  for (let i = 0; i < 100; i++) {
    platform.__touch('start', 0, 0);
    platform.__touch('end', i + 10, 0);
  }
  const recent = input.consumeReleases();
  assert.ok(recent.length < 100);
  assert.equal(recent.at(-1).x, 218);
});

test('多指抬起只记录主手势，单指取消与整体取消都可恢复', () => {
  const { input } = setup();
  const points = [{ id: 4, x: 30, y: 40 }, { id: 8, x: 60, y: 70 }];
  input.handle({ type: 'start', changed: points });
  assert.equal(input.pointerCount(), 2);
  input.handle({ type: 'end', changed: points.map(p => ({ ...p, x: p.x + 20 })) });
  assert.deepEqual(input.consumeReleases().map(item => item.id), [4]);
  input.handle({ type: 'start', changed: points });
  input.handle({ type: 'cancel', changed: [points[0]] });
  assert.equal(input.primary.id, 8);
  assert.equal(input.pointerCount(), 1);
  input.handle({ type: 'cancel', changed: [] });
  input.handle({ type: 'end', changed: points });
  assert.equal(input.pointerCount(), 0);
  assert.equal(input.isDown(), false);
  assert.equal(input.consumeReleases(), null);
  assert.equal(input.consumeTaps(), null);
});

test('场景切换、缩放、退后台和恢复都丢弃跨界手势', () => {
  const game = setup();
  const { input, platform } = game;
  const app = new App({ ...game, logger: { info() {} } });
  app.register('a', {}).register('b', {}).init('a');
  for (const change of [() => app.setScene('b'), platform.__resize, platform.__hide, platform.__show]) {
    platform.__touch('start', 10, 15);
    platform.__touch('end', 10, 15);
    platform.__touch('start', 40, 50);
    platform.__touch('end', 120, 50);
    platform.__touch('start', 10, 15);
    change();
    app.loop.stop();
    assert.equal(input.isDown(), false);
    platform.__touch('end', 10, 15);
    assert.equal(input.consumeTaps(), null);
    assert.equal(input.consumeReleases(), null);
  }
  app.destroy();
});

test('H5 鼠标悬停、移出、右键、指针捕获及触摸事件', () => {
  const canvas = new EventTarget();
  canvas.style = {};
  const captures = [];
  canvas.setPointerCapture = id => captures.push(id);
  const emit = (type, extra) => canvas.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
    pointerId: 1, pointerType: 'mouse', button: 0, clientX: 75, clientY: 130, ...extra
  }));
  const oldDocument = globalThis.document;
  try {
    globalThis.document = { createElement: () => canvas, body: { style: {}, appendChild() {} } };
    const viewport = new Viewport(mock.create({ screen: { width: 375, height: 813, dpr: 3 } })).update();
    const input = new Input(h5.create(), viewport).attach();
    emit('pointermove');
    assert.deepEqual(input.hover, { x: 150, y: 114 });
    emit('pointerleave');
    assert.equal(input.hover, null);
    emit('pointerdown', { button: 2 });
    emit('pointerup', { button: 2 });
    assert.equal(input.consumeTaps(), null);
    emit('pointerdown');
    assert.deepEqual(captures, [1]);
    emit('pointerup');
    emit('lostpointercapture'); // 正常抬起后浏览器自动释放捕获
    assert.equal(input.consumeTaps().length, 1);
    assert.deepEqual(input.hover, { x: 150, y: 114 });
    emit('pointerdown');
    emit('lostpointercapture'); // 异常丢失捕获
    emit('pointerup');
    assert.equal(input.consumeTaps(), null);
    delete canvas.setPointerCapture;
    emit('pointerdown');
    emit('pointerleave');
    emit('pointerup', { clientX: -5 });
    assert.equal(input.hover, null);
    assert.equal(input.consumeReleases(), null);
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) emit(type, { pointerType: 'touch' });
    assert.equal(input.hover, null);
    assert.equal(input.consumeTaps().length, 1);
    input.detach();
    emit('pointermove');
    emit('pointerdown');
    assert.equal(input.hover, null);
    assert.equal(input.isDown(), false);
  } finally {
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  }
});
