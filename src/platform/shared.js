'use strict';

/**
 * wx / tt 共用适配器实现。
 * 两端 API 命名高度一致，差异以「数据」形式注入（spec.quirks），不写平台分支。
 * SPEC-R2.2 R4.4 R4.5
 */

var safe = require('./safe');
var tryCall = safe.tryCall;

var FALLBACK_INSET_TOP = 44;
var FALLBACK_INSET_BOTTOM = 34;

function pickNumber(value, fallback) {
  return typeof value === 'number' && isFinite(value) ? value : fallback;
}

function normalizeTouches(list) {
  var out = [];
  if (!list) return out;
  for (var i = 0; i < list.length; i++) {
    var t = list[i] || {};
    out.push({
      id: typeof t.identifier === 'number' ? t.identifier : i,
      x: pickNumber(t.clientX, pickNumber(t.x, 0)),
      y: pickNumber(t.clientY, pickNumber(t.y, 0))
    });
  }
  return out;
}

function createAdapter(spec) {
  var api = spec.api || null;
  var name = spec.name;
  var quirks = spec.quirks || {};

  var mainCanvas = null;
  var audioSerial = 0;

  function has(fnName) {
    return !!api && typeof api[fnName] === 'function';
  }

  function call(fnName, args, label) {
    if (!has(fnName)) return null;
    return tryCall(function () {
      return api[fnName].apply(api, args || []);
    }, label || fnName);
  }

  var capabilities = {
    canvas: has('createCanvas'),
    offscreenCanvas: has('createCanvas'),
    image: has('createImage'),
    touch: has('onTouchStart'),
    login: has('login'),
    request: has('request'),
    audio: has('createInnerAudioContext'),
    rewardedAd: has('createRewardedVideoAd'),
    bannerAd: has('createBannerAd'),
    interstitialAd: has('createInterstitialAd'),
    share: has('shareAppMessage'),
    shareMenu: has('showShareMenu'),
    vibrate: has('vibrateShort'),
    frameRate: has('setPreferredFramesPerSecond'),
    clipboard: has('setClipboardData'),
    menuButton: has('getMenuButtonBoundingClientRect'),
    resize: has('onWindowResize'),
    exit: has('exitMiniProgram'),
    storage: has('getStorageSync') && has('setStorageSync')
  };

  function now() {
    if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function canvas() {
    if (mainCanvas) return mainCanvas;
    mainCanvas = call('createCanvas', [], 'createCanvas');
    return mainCanvas;
  }

  function screen() {
    var info = null;
    if (has('getWindowInfo')) info = call('getWindowInfo', [], 'getWindowInfo');
    if (!info) info = call('getSystemInfoSync', [], 'getSystemInfoSync');
    if (!info) info = {};
    /* 统一取「可绘制窗口」尺寸；老版本只有 screenWidth，按降级链兜底 SPEC-R4.3 */
    var width = pickNumber(info.windowWidth, pickNumber(info.screenWidth, 375));
    var height = pickNumber(info.windowHeight, pickNumber(info.screenHeight, 667));
    var dpr = pickNumber(info.pixelRatio, 1);
    var safeArea = info.safeArea && typeof info.safeArea === 'object' ? info.safeArea : null;

    var insets = {
      top: safeArea ? pickNumber(safeArea.top, FALLBACK_INSET_TOP) : FALLBACK_INSET_TOP,
      bottom: safeArea ? pickNumber(height - pickNumber(safeArea.bottom, height), FALLBACK_INSET_BOTTOM) : FALLBACK_INSET_BOTTOM,
      left: safeArea ? pickNumber(safeArea.left, 0) : 0,
      right: safeArea ? pickNumber(width - pickNumber(safeArea.right, width), 0) : 0
    };

    var menu = null;
    if (capabilities.menuButton) {
      var rect = call('getMenuButtonBoundingClientRect', [], 'getMenuButtonBoundingClientRect');
      if (rect && typeof rect.top === 'number') menu = rect;
    }

    return {
      width: width,
      height: height,
      dpr: dpr,
      insets: insets,
      statusBarHeight: pickNumber(info.statusBarHeight, insets.top),
      menu: menu,
      platform: info.platform || 'unknown',
      system: info.system || '',
      brand: info.brand || '',
      model: info.model || ''
    };
  }

  function onTouch(handler) {
    if (!capabilities.touch) return function () {};
    var down = function (e) { handler({ type: 'start', changed: normalizeTouches(e && e.changedTouches), all: normalizeTouches(e && e.touches) }); };
    var move = function (e) { handler({ type: 'move', changed: normalizeTouches(e && e.changedTouches), all: normalizeTouches(e && e.touches) }); };
    var end = function (e) { handler({ type: 'end', changed: normalizeTouches(e && e.changedTouches), all: normalizeTouches(e && e.touches) }); };
    var cancel = function (e) { handler({ type: 'cancel', changed: normalizeTouches(e && e.changedTouches), all: [] }); };
    call('onTouchStart', [down], 'onTouchStart');
    call('onTouchMove', [move], 'onTouchMove');
    call('onTouchEnd', [end], 'onTouchEnd');
    call('onTouchCancel', [cancel], 'onTouchCancel');
    return function () {
      call('offTouchStart', [down], 'offTouchStart');
      call('offTouchMove', [move], 'offTouchMove');
      call('offTouchEnd', [end], 'offTouchEnd');
      call('offTouchCancel', [cancel], 'offTouchCancel');
    };
  }

  function subscribe(fnName, handler) {
    if (!has(fnName)) return function () {};
    var wrapped = function (res) {
      try {
        handler(res);
      } catch (err) {
        safe.warn(fnName + ' handler', err);
      }
    };
    call(fnName, [wrapped], fnName);
    var offName = 'off' + fnName.slice(2);
    return function () {
      call(offName, [wrapped], offName);
    };
  }

  function onShow(handler) { return subscribe('onShow', handler); }
  function onHide(handler) { return subscribe('onHide', handler); }
  function onResize(handler) { return subscribe('onWindowResize', handler); }

  function onError(handler) {
    var offs = [];
    if (has('onError')) offs.push(subscribe('onError', handler));
    if (has('onUnhandledRejection')) offs.push(subscribe('onUnhandledRejection', handler));
    return function () {
      for (var i = 0; i < offs.length; i++) offs[i]();
    };
  }

  function login() {
    if (!capabilities.login) return Promise.reject(new Error('login unsupported'));
    return new Promise(function (resolve, reject) {
      api.login({
        success: function (res) {
          resolve({
            code: res && res.code ? res.code : '',
            anonymousCode: res && res.anonymousCode ? res.anonymousCode : '',
            isLogin: !!(res && res.isLogin)
          });
        },
        fail: function (err) { reject(err || new Error('login fail')); }
      });
    });
  }

  function request(options) {
    if (!capabilities.request) return Promise.reject(new Error('request unsupported'));
    var opts = options || {};
    return new Promise(function (resolve, reject) {
      var timer = null;
      var settled = false;
      var finish = function (fn, payload) {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        fn(payload);
      };
      api.request({
        url: opts.url,
        method: opts.method || 'GET',
        data: opts.data,
        header: opts.header || {},
        dataType: opts.dataType || 'json',
        timeout: opts.timeout || 8000,
        success: function (res) {
          finish(resolve, { statusCode: res.statusCode, data: res.data, header: res.header || {} });
        },
        fail: function (err) {
          finish(reject, err || new Error('request fail'));
        }
      });
      /* 平台 timeout 在低版本不生效，自行兜底 SPEC-R9.1 */
      timer = setTimeout(function () {
        finish(reject, new Error('request timeout'));
      }, (opts.timeout || 8000) + 500);
    });
  }

  var storage = {
    get: function (key) {
      var value = call('getStorageSync', [key], 'getStorageSync');
      if (value === '' || typeof value === 'undefined' || value === null) return null;
      return value;
    },
    set: function (key, value) {
      if (!capabilities.storage) return false;
      var ok = tryCall(function () {
        api.setStorageSync(key, value);
        return true;
      }, 'setStorageSync');
      return ok === true;
    },
    remove: function (key) {
      return call('removeStorageSync', [key], 'removeStorageSync') !== null;
    },
    info: function () {
      var info = call('getStorageInfoSync', [], 'getStorageInfoSync');
      if (!info) return null;
      return { currentSize: pickNumber(info.currentSize, 0), limitSize: pickNumber(info.limitSize, 10240) };
    }
  };

  /**
   * 广告工厂：只负责创建原生对象，业务时序在 services/ad.js。SPEC-R10.1
   * 任何一端缺失能力时返回 null，由上层降级。
   */
  function createRewardedVideoAd(options) {
    return call('createRewardedVideoAd', [options || {}], 'createRewardedVideoAd');
  }

  function createBannerAd(options) {
    return call('createBannerAd', [options || {}], 'createBannerAd');
  }

  function createInterstitialAd(options) {
    return call('createInterstitialAd', [options || {}], 'createInterstitialAd');
  }

  function createAudio(src) {    if (!capabilities.audio) return null;
    var raw = call('createInnerAudioContext', [], 'createInnerAudioContext');
    if (!raw) return null;
    audioSerial += 1;
    tryCall(function () { raw.src = src; }, 'audio.src');
    return {
      id: 'audio-' + audioSerial,
      play: function () { tryCall(function () { raw.play(); }, 'audio.play'); },
      pause: function () { tryCall(function () { raw.pause(); }, 'audio.pause'); },
      stop: function () { tryCall(function () { raw.stop(); }, 'audio.stop'); },
      destroy: function () { tryCall(function () { raw.destroy(); }, 'audio.destroy'); },
      setLoop: function (loop) { tryCall(function () { raw.loop = !!loop; }, 'audio.loop'); },
      setVolume: function (volume) { tryCall(function () { raw.volume = volume; }, 'audio.volume'); },
      onEnded: function (cb) {
        if (typeof raw.onEnded === 'function') tryCall(function () { raw.onEnded(cb); }, 'audio.onEnded');
      },
      onError: function (cb) {
        if (typeof raw.onError === 'function') tryCall(function () { raw.onError(cb); }, 'audio.onError');
      },
      seek: function (time) { tryCall(function () { raw.seek(time); }, 'audio.seek'); }
    };
  }

  function share(options) {
    var opts = options || {};
    var payload = { title: opts.title || '', imageUrl: opts.imageUrl || '', query: opts.query || '' };
    if (quirks.shareExtra) {
      for (var key in quirks.shareExtra) {
        if (Object.prototype.hasOwnProperty.call(quirks.shareExtra, key)) payload[key] = quirks.shareExtra[key];
      }
    }
    return call('shareAppMessage', [payload], 'shareAppMessage') !== null;
  }

  function showShareMenu(options) {
    var opts = options || {};
    call('showShareMenu', [{ withShareTicket: !!opts.withShareTicket, menus: opts.menus }], 'showShareMenu');
    if (typeof opts.onShare === 'function') {
      call('onShareAppMessage', [opts.onShare], 'onShareAppMessage');
    }
  }

  function vibrate(type) {
    call('vibrateShort', [{ type: type || 'medium' }], 'vibrateShort');
  }

  function setFrameRate(fps) {
    call('setPreferredFramesPerSecond', [fps], 'setPreferredFramesPerSecond');
  }

  function setKeepScreenOn(on) {
    call('setKeepScreenOn', [{ keepScreenOn: !!on }], 'setKeepScreenOn');
  }

  function clipboardWrite(text) {
    call('setClipboardData', [{ data: String(text) }], 'setClipboardData');
  }

  function launchOptions() {
    var opts = call('getLaunchOptionsSync', [], 'getLaunchOptionsSync');
    if (!opts) return { scene: 0, query: {} };
    return { scene: pickNumber(opts.scene, 0), query: opts.query || {} };
  }

  function exit() {
    if (!capabilities.exit) return false;
    return call('exitMiniProgram', [{}], 'exitMiniProgram') !== null;
  }

  function raf(callback) {
    if (typeof requestAnimationFrame === 'function') {
      return requestAnimationFrame(callback);
    }
    /* 仅适配层允许 setTimeout SPEC-R6.5 */
    return setTimeout(function () { callback(now()); }, 16);
  }

  return {
    name: name,
    isWx: name === 'wx',
    isTt: name === 'tt',
    isH5: false,
    capabilities: capabilities,
    now: now,
    canvas: canvas,
    createCanvas: function () { return call('createCanvas', [], 'createCanvas'); },
    createImage: function () { return call('createImage', [], 'createImage'); },
    screen: screen,
    onTouch: onTouch,
    onShow: onShow,
    onHide: onHide,
    onResize: onResize,
    onError: onError,
    login: login,
    request: request,
    storage: storage,
    createAudio: createAudio,
    createRewardedVideoAd: createRewardedVideoAd,
    createBannerAd: createBannerAd,
    createInterstitialAd: createInterstitialAd,
    share: share,
    showShareMenu: showShareMenu,
    vibrate: vibrate,
    setFrameRate: setFrameRate,
    setKeepScreenOn: setKeepScreenOn,
    clipboardWrite: clipboardWrite,
    launchOptions: launchOptions,
    exit: exit,
    raf: raf,
    cancelRaf: function (id) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
      else clearTimeout(id);
    }
  };
}

module.exports = { createAdapter: createAdapter };
