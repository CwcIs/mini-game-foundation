'use strict';

/**
 * 测试用内存适配器：在 Node 中模拟 wx/tt，验证玩法逻辑与降级路径。
 * 不属于发布产物，但必须与 wx/tt 契约一致。SPEC-R4.5
 */

function createContextStub(calls) {
  var ctx = {
    canvas: null,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    __calls: calls
  };
  var noop = function (name) {
    return function () {
      calls.push(name);
    };
  };
  var methods = ['setTransform', 'resetTransform', 'clearRect', 'fillRect', 'strokeRect', 'beginPath',
    'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'rect', 'fill', 'stroke', 'clip', 'save', 'restore',
    'translate', 'scale', 'rotate', 'fillText', 'strokeText', 'drawImage', 'setLineDash', 'quadraticCurveTo'];
  for (var i = 0; i < methods.length; i++) ctx[methods[i]] = noop(methods[i]);
  ctx.measureText = function (text) {
    calls.push('measureText');
    return { width: String(text).length * 8 };
  };
  ctx.createLinearGradient = function () {
    calls.push('createLinearGradient');
    return { addColorStop: function () {} };
  };
  ctx.getImageData = function () {
    return { data: [] };
  };
  return ctx;
}

function createFakeAd(kind) {
  var handlers = { close: [], error: [], load: [] };
  var ad = {
    kind: kind,
    loaded: false,
    shown: 0,
    load: function () {
      ad.loaded = true;
      return Promise.resolve();
    },
    show: function () {
      ad.shown += 1;
      return Promise.resolve();
    },
    hide: function () {
      return Promise.resolve();
    },
    destroy: function () {
      handlers = { close: [], error: [], load: [] };
    },
    onClose: function (cb) { handlers.close.push(cb); },
    offClose: function (cb) {
      handlers.close = handlers.close.filter(function (fn) { return fn !== cb; });
    },
    onError: function (cb) { handlers.error.push(cb); },
    offError: function (cb) {
      handlers.error = handlers.error.filter(function (fn) { return fn !== cb; });
    },
    onLoad: function (cb) { handlers.load.push(cb); },
    offLoad: function (cb) {
      handlers.load = handlers.load.filter(function (fn) { return fn !== cb; });
    },
    /* 测试夹具：模拟看完 / 中途关闭 / 出错 */
    __close: function (isEnded) {
      handlers.close.forEach(function (cb) { cb({ isEnded: !!isEnded }); });
    },
    __error: function (err) {
      handlers.error.forEach(function (cb) { cb(err || { errCode: 1004, errMsg: 'mock ad error' }); });
    },
    __loaded: function () {
      handlers.load.forEach(function (cb) { cb({}); });
    }
  };
  return ad;
}

function create(overrides) {
  var opts = overrides || {};
  var clock = 0;
  var calls = [];
  var store = new Map();
  var touchHandler = null;
  var showHandlers = [];
  var hideHandlers = [];
  var errorHandlers = [];
  var resizeHandlers = [];
  var screenInfo = opts.screen || {
    width: 375,
    height: 667,
    dpr: 2,
    insets: { top: 20, bottom: 0, left: 0, right: 0 },
    statusBarHeight: 20,
    menu: null,
    platform: 'devtools',
    system: 'mock',
    brand: 'mock',
    model: 'mock'
  };

  var ctx = createContextStub(calls);
  var ads = [];

  function makeAd(kind) {
    if (kind === 'rewarded' && opts.rewardedAd === false) return null;
    var ad = createFakeAd(kind);
    ads.push(ad);
    return ad;
  }
  var canvasStub = {
    width: 750,
    height: 1334,
    getContext: function () { return ctx; },
    __calls: calls
  };
  ctx.canvas = canvasStub;

  function emitTouch(type, x, y) {
    if (!touchHandler) return;
    var point = { id: 0, x: x, y: y };
    touchHandler({ type: type, changed: [point], all: type === 'end' || type === 'cancel' ? [] : [point] });
  }

  var platform = {
    name: opts.name || 'mock',
    isWx: (opts.name || 'mock') === 'wx',
    isTt: (opts.name || 'mock') === 'tt',
    isH5: false,
    capabilities: {
      canvas: true,
      offscreenCanvas: true,
      image: true,
      touch: true,
      login: opts.login !== false,
      request: true,
      audio: true,
      rewardedAd: opts.rewardedAd !== false,
      bannerAd: true,
      interstitialAd: true,
      share: true,
      shareMenu: true,
      vibrate: true,
      frameRate: true,
      clipboard: true,
      menuButton: false,
      resize: true,
      exit: true,
      storage: true
    },
    now: function () { return clock; },
    canvas: function () { return canvasStub; },
    createCanvas: function () { return canvasStub; },
    createImage: function () { return { width: 0, height: 0, src: '' }; },
    screen: function () { return screenInfo; },
    onTouch: function (handler) {
      calls.push('onTouch');
      touchHandler = handler;
      return function () { touchHandler = null; };
    },
    onShow: function (handler) { showHandlers.push(handler); return function () {}; },
    onHide: function (handler) { hideHandlers.push(handler); return function () {}; },
    onResize: function (handler) { resizeHandlers.push(handler); return function () {}; },
    onError: function (handler) { errorHandlers.push(handler); return function () {}; },
    login: function () {
      calls.push('login');
      if (opts.login === false) return Promise.reject(new Error('login disabled'));
      return Promise.resolve({ code: 'mock-code-' + clock, anonymousCode: '', isLogin: false });
    },
    request: function (options) {
      calls.push('request:' + options.url);
      if (opts.failRequest) return Promise.reject(new Error('mock network down'));
      return Promise.resolve({ statusCode: 200, data: { ok: true }, header: {} });
    },
    storage: {
      get: function (key) { return store.has(key) ? store.get(key) : null; },
      set: function (key, value) { store.set(key, value); return true; },
      remove: function (key) { store.delete(key); return true; },
      info: function () { return { currentSize: store.size, limitSize: 10240 }; },
      __dump: function () { return store; }
    },
    createAudio: function () {      calls.push('createAudio');
      var handle = {
        id: 'mock-audio',
        played: 0,
        play: function () { handle.played += 1; },
        pause: function () {},
        stop: function () {},
        destroy: function () {},
        setLoop: function () {},
        setVolume: function () {},
        onEnded: function () {},
        onError: function () {},
        seek: function () {}
      };
      return handle;
    },
    createRewardedVideoAd: function () { return makeAd('rewarded'); },
    createBannerAd: function () { return makeAd('banner'); },
    createInterstitialAd: function () { return makeAd('interstitial'); },
    share: function (payload) {
      calls.push('share:' + (payload && payload.title));
      return true;
    },
    showShareMenu: function (shareOpts) {
      calls.push('showShareMenu');
      if (shareOpts && typeof shareOpts.onShare === 'function') shareOpts.onShare();
    },
    vibrate: function () { calls.push('vibrate'); },
    setFrameRate: function (fps) { calls.push('setFrameRate:' + fps); },
    setKeepScreenOn: function () { calls.push('setKeepScreenOn'); },
    clipboardWrite: function () { calls.push('clipboard'); },
    launchOptions: function () { return { scene: 1001, query: { from: 'mock' } }; },
    exit: function () { calls.push('exit'); return true; },
    raf: function (cb) { return setTimeout(function () { cb(clock); }, 16); },
    cancelRaf: function (id) { clearTimeout(id); },

    /* ---- 测试夹具 ---- */
    __calls: calls,
    __store: store,
    __ads: ads,
    __ctx: ctx,
    __touch: emitTouch,
    __advance: function (ms) { clock += ms; },
    __show: function () { for (var i = 0; i < showHandlers.length; i++) showHandlers[i]({}); },
    __hide: function () { for (var i = 0; i < hideHandlers.length; i++) hideHandlers[i]({}); },
    __resize: function () { for (var i = 0; i < resizeHandlers.length; i++) resizeHandlers[i]({}); },
    __error: function (err) { for (var i = 0; i < errorHandlers.length; i++) errorHandlers[i](err); },
    __setScreen: function (next) { screenInfo = next; }
  };

  return platform;
}

module.exports = { create: create };
