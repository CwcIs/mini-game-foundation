#!/usr/bin/env node
/**
 * 微信端适配层契约测试：用 wx 风格 API 打桩，验证 src/platform/wx.js 的真实代码路径。
 * 目的：在没有开发者工具的环境里，也能证明微信侧适配是可用的。
 */

import table from '../src/render/table.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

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

function makeContext() {
  return {
    setTransform() {},
    clearRect() {},
    fillRect() {},
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    closePath() {},
    fillText() {},
    measureText: (text) => ({ width: String(text).length * 8 }),
    save() {},
    restore() {}
  };
}

function makeWxMock() {
  const state = {
    store: {},
    touches: {},
    shows: [],
    hides: [],
    shares: [],
    shareMenu: null,
    frameRate: 0,
    clipboard: '',
    vibrated: 0,
    canvas: null,
    ad: null
  };

  const wx = {
    /* 刻意不实现 getWindowInfo，验证「老版本走 getSystemInfoSync」的降级链 SPEC-R4.3 */
    getSystemInfoSync() {
      return {
        windowWidth: 390,
        windowHeight: 844,
        pixelRatio: 3,
        safeArea: { top: 47, bottom: 810, left: 0, right: 390 },
        statusBarHeight: 47,
        platform: 'ios',
        system: 'iOS 17.2',
        brand: 'iPhone',
        model: 'iPhone 15'
      };
    },
    getMenuButtonBoundingClientRect() {
      return { top: 51, left: 296, right: 383, bottom: 83, width: 87, height: 32 };
    },
    createCanvas() {
      if (!state.canvas) {
        state.canvas = { width: 0, height: 0, getContext: () => makeContext() };
      }
      return state.canvas;
    },
    onTouchStart(cb) { state.touches.start = cb; },
    onTouchMove(cb) { state.touches.move = cb; },
    onTouchEnd(cb) { state.touches.end = cb; },
    onTouchCancel(cb) { state.touches.cancel = cb; },
    offTouchStart() {},
    offTouchMove() {},
    offTouchEnd() {},
    offTouchCancel() {},
    onShow(cb) { state.shows.push(cb); },
    onHide(cb) { state.hides.push(cb); },
    onError() {},
    onUnhandledRejection() {},
    onWindowResize() {},
    offWindowResize() {},
    login(options) {
      options.success({ code: 'wx-login-code', isLogin: true });
    },
    request(options) {
      state.lastRequest = options;
      options.success({ statusCode: 200, data: { ok: true }, header: { 'x-mock': '1' } });
    },
    getStorageSync(key) { return Object.prototype.hasOwnProperty.call(state.store, key) ? state.store[key] : ''; },
    setStorageSync(key, value) { state.store[key] = value; },
    removeStorageSync(key) { delete state.store[key]; },
    getStorageInfoSync() { return { currentSize: 1, limitSize: 10240 }; },
    createInnerAudioContext() {
      const audio = { src: '', play() {}, pause() {}, stop() {}, destroy() {}, seek() {} };
      return audio;
    },
    createRewardedVideoAd(options) {
      state.adOptions = options;
      state.ad = {
        load: () => Promise.resolve(),
        show: () => Promise.resolve(),
        onClose() {},
        onError() {},
        onLoad() {}
      };
      return state.ad;
    },
    createBannerAd() { return { show() {}, hide() {}, destroy() {}, onError() {} }; },
    createInterstitialAd() { return { show: () => Promise.resolve(), onError() {} }; },
    shareAppMessage(payload) { state.shares.push(payload); },
    showShareMenu(options) { state.shareMenu = options; },
    onShareAppMessage(cb) { state.onShare = cb; },
    vibrateShort() { state.vibrated += 1; },
    setPreferredFramesPerSecond(fps) { state.frameRate = fps; },
    setClipboardData(options) { state.clipboard = options.data; },
    getLaunchOptionsSync() { return { scene: 1008, query: { from: 'test' } }; },
    exitMiniProgram() {}
  };

  return { wx, state };
}

const { wx: wxMock, state } = makeWxMock();
globalThis.wx = wxMock;

const platformModule = require('../src/platform/wx.js');

console.log('\n微信适配层契约\n' + '='.repeat(60));

await test('识别为 wx，且不依赖 DOM', () => {
  const P = platformModule.create();
  assert.equal(P.name, 'wx');
  assert.equal(P.isWx, true);
  assert.equal(P.isH5, false);
  assert.equal(P.capabilities.canvas, true);
});

await test('屏幕信息：降级到 getSystemInfoSync，安全区换算正确', () => {
  const P = platformModule.create();
  const info = P.screen();
  assert.equal(info.width, 390);
  assert.equal(info.height, 844);
  assert.equal(info.dpr, 3);
  assert.equal(info.insets.top, 47);
  assert.equal(info.insets.bottom, 34);
  assert.equal(info.menu.top, 51);
  assert.equal(info.platform, 'ios');
});

await test('主屏 Canvas 只创建一次', () => {
  const P = platformModule.create();
  const a = P.canvas();
  const b = P.canvas();
  assert.ok(a);
  assert.equal(a, b);
});

await test('存储读写删：对象透传、缺失返回 null', () => {
  const P = platformModule.create();
  assert.equal(P.storage.get('mg:none'), null);
  assert.equal(P.storage.set('mg:save', { v: 1, data: { coins: 3 } }), true);
  assert.deepEqual(P.storage.get('mg:save'), { v: 1, data: { coins: 3 } });
  P.storage.remove('mg:save');
  assert.equal(P.storage.get('mg:save'), null);
});

await test('登录返回 code，不把 code 当身份（SPEC-R9.2）', async () => {
  const P = platformModule.create();
  const res = await P.login();
  assert.equal(res.code, 'wx-login-code');
  assert.equal(res.isLogin, true);
});

await test('请求封装返回归一结构', async () => {
  const P = platformModule.create();
  const res = await P.request({ url: 'https://example.com/ping', method: 'GET' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.data.ok, true);
  assert.equal(state.lastRequest.url, 'https://example.com/ping');
});

await test('触摸事件归一为 {type, changed, all}', () => {
  const P = platformModule.create();
  const seen = [];
  const off = P.onTouch((event) => seen.push(event));
  state.touches.start({ changedTouches: [{ identifier: 0, clientX: 10, clientY: 20 }], touches: [{ identifier: 0, clientX: 10, clientY: 20 }] });
  state.touches.end({ changedTouches: [{ identifier: 0, clientX: 10, clientY: 20 }], touches: [] });
  assert.equal(seen.length, 2);
  assert.equal(seen[0].type, 'start');
  assert.deepEqual(seen[0].changed[0], { id: 0, x: 10, y: 20 });
  assert.equal(seen[1].all.length, 0);
  off();
});

await test('分享/震动/帧率/剪贴板落到真实 API', () => {
  const P = platformModule.create();
  P.share({ title: 't', imageUrl: 'i.png', query: 'a=1' });
  P.vibrate('light');
  P.setFrameRate(60);
  P.clipboardWrite('hello');
  assert.deepEqual(state.shares.pop(), { title: 't', imageUrl: 'i.png', query: 'a=1' });
  assert.equal(state.vibrated, 1);
  assert.equal(state.frameRate, 60);
  assert.equal(state.clipboard, 'hello');
});

await test('启动参数可读', () => {
  const P = platformModule.create();
  const options = P.launchOptions();
  assert.equal(options.scene, 1008);
  assert.equal(options.query.from, 'test');
});

await test('广告工厂只创建原生对象，参数透传（SPEC-R10.1）', () => {
  const P = platformModule.create();
  const ad = P.createRewardedVideoAd({ adUnitId: 'adunit-123' });
  assert.ok(ad);
  assert.equal(state.adOptions.adUnitId, 'adunit-123');
});

await test('能力探测是运行时特性探测，缺 API 即为 false（SPEC-R1.7）', () => {
  const P = platformModule.create();
  assert.equal(P.capabilities.frameRate, true);
  const saved = wxMock.setPreferredFramesPerSecond;
  delete wxMock.setPreferredFramesPerSecond;
  const P2 = platformModule.create();
  assert.equal(P2.capabilities.frameRate, false);
  P2.setFrameRate(30); /* 不应抛错 */
  wxMock.setPreferredFramesPerSecond = saved;
});

await test('可选 API 抛错时不崩溃（SPEC-R4.2）', () => {
  const original = wxMock.vibrateShort;
  wxMock.vibrateShort = () => { throw new Error('boom'); };
  const P = platformModule.create();
  P.vibrate('heavy');
  wxMock.vibrateShort = original;
});

await test('用 wx 打桩能启动到首页、进对局并完成一次开火', () => {
  const P = platformModule.create();
  const main = require('../src/main.js');
  const screen=P.screen();
  P.screen=()=>({...screen,width:844,height:390,insets:{top:0,bottom:21,left:47,right:47}});
  const game = main.boot({ platform: P, autoStart: false, logLevel: 'error' });
  game.app.frame(16.7);
  assert.equal(game.app.currentName, 'home');

  game.app.setScene('battle');
  game.app.frame(16.7);
  const dbg = game.app.current.debug(game.g);
  const nose = dbg.state.match.enemy.planes[0].nose;
  const box = dbg.layout.board;
  const center = table.center(box,{x:nose%10,y:Math.floor(nose/10)});
  const point = game.g.viewport.toScreen(center.x,center.y);
  const touch = { identifier: 0, clientX: point.x, clientY: point.y };
  state.touches.start({ changedTouches: [touch], touches: [touch] });
  state.touches.end({ changedTouches: [touch], touches: [] });
  game.app.frame(16.7);
  assert.equal(game.app.current.debug(game.g).state.match.enemy.destroyed, 1);
});

console.log('='.repeat(60));
console.log(`${passed} 通过，${failed} 失败`);

if (failed > 0) process.exit(1);
