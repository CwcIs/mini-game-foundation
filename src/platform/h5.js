'use strict';

/**
 * 浏览器（H5）适配器：仅用于本地预览与调试，不参与小程序发布。
 * 与 wx/tt 保持完全相同的契约，任何一端新增方法必须在此补齐或显式降级。SPEC-R4.5
 */

var tryCall = require('./safe').tryCall;
var safeProbe;
function safeInsets() {
  if (!safeProbe) {
    safeProbe=document.createElement('div');
    safeProbe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(safeProbe);
  }
  var style=window.getComputedStyle(safeProbe);
  return {top:parseFloat(style.paddingTop)||0,left:parseFloat(style.paddingLeft)||0,
    right:parseFloat(style.paddingRight)||0,bottom:parseFloat(style.paddingBottom)||0};
}

function create() {
  var canvasEl = null;

  var capabilities = {
    canvas: true,
    offscreenCanvas: true,
    image: typeof Image === 'function',
    touch: true,
    login: false,
    request: typeof fetch === 'function',
    audio: typeof Audio === 'function',
    rewardedAd: false,
    bannerAd: false,
    interstitialAd: false,
    share: true,
    shareMenu: false,
    vibrate: !!(typeof navigator !== 'undefined' && navigator.vibrate),
    frameRate: false,
    clipboard: !!(typeof navigator !== 'undefined' && navigator.clipboard),
    menuButton: false,
    resize: true,
    exit: false,
    storage: true
  };

  function now() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  function ensureCanvas() {
    if (canvasEl) return canvasEl;
    canvasEl = document.createElement('canvas');
    canvasEl.style.display = 'block';
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    canvasEl.style.touchAction = 'none';
    document.body.style.margin = '0';
    document.body.style.background = '#082D31';
    document.body.appendChild(canvasEl);
    return canvasEl;
  }

  function canvas() {
    return ensureCanvas();
  }

  function screen() {
    var width = window.innerWidth || 375;
    var height = window.innerHeight || 667;
    return {
      width: width,
      height: height,
      dpr: window.devicePixelRatio || 1,
      insets: safeInsets(),
      statusBarHeight: 0,
      menu: null,
      platform: 'h5',
      system: navigator.userAgent || '',
      brand: '',
      model: 'browser'
    };
  }

  /* 统一指针/触摸为共享的事件结构 SPEC-R7.1 */
  function toEvent(e, type) {
    var point = { id: typeof e.pointerId === 'number' ? e.pointerId : 0, x: e.clientX, y: e.clientY };
    return { type: type, changed: [point], all: [point], mouse: e.pointerType === 'mouse' };
  }

  function onTouch(handler) {
    var el = ensureCanvas();
    var events = {
      pointerdown: function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        /* 拖出画布也能收到抬起。缺少指针捕获时，离开画布即取消。SPEC-R7.4 */
        if (typeof el.setPointerCapture === 'function') {
          tryCall(function () { el.setPointerCapture(e.pointerId); }, 'setPointerCapture');
        }
        handler(toEvent(e, 'start'));
      },
      pointermove: function (e) { handler(toEvent(e, 'move')); },
      pointerup: function (e) { handler(toEvent(e, e.button === 0 ? 'end' : 'cancel')); },
      pointercancel: function (e) { handler(toEvent(e, 'cancel')); },
      lostpointercapture: function (e) { handler(toEvent(e, 'cancel')); },
      pointerleave: function (e) { handler(toEvent(e, 'leave')); },
      contextmenu: function (e) { e.preventDefault(); }
    };
    var names = Object.keys(events);
    names.forEach(function (name) { el.addEventListener(name, events[name]); });
    return function () {
      names.forEach(function (name) { el.removeEventListener(name, events[name]); });
    };
  }

  function subscribeEvent(target, name, handler) {
    var wrapped = function (e) {
      try {
        handler(e);
      } catch (err) {
        if (console.warn) console.warn('[platform:h5] ' + name + ' handler', err);
      }
    };
    target.addEventListener(name, wrapped);
    return function () {
      target.removeEventListener(name, wrapped);
    };
  }

  function onShow(handler) {
    var offVisible = subscribeEvent(document, 'visibilitychange', function () {
      if (!document.hidden) handler({});
    });
    var offFocus = subscribeEvent(window, 'focus', function () { handler({}); });
    return function () {
      offVisible();
      offFocus();
    };
  }

  function onHide(handler) {
    var offVisible = subscribeEvent(document, 'visibilitychange', function () {
      if (document.hidden) handler({});
    });
    var offBlur = subscribeEvent(window, 'blur', function () { handler({}); });
    return function () {
      offVisible();
      offBlur();
    };
  }

  function onResize(handler) {
    return subscribeEvent(window, 'resize', function (e) { handler(e); });
  }

  function onError(handler) {
    var offError = subscribeEvent(window, 'error', function (e) { handler(e); });
    var offReject = subscribeEvent(window, 'unhandledrejection', function (e) { handler(e); });
    return function () {
      offError();
      offReject();
    };
  }

  var storage = {
    get: function (key) {
      try {
        var raw = window.localStorage.getItem(key);
        return raw === null ? null : JSON.parse(raw);
      } catch (err) {
        return null;
      }
    },
    set: function (key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (err) {
        return false;
      }
    },
    remove: function (key) {
      try {
        window.localStorage.removeItem(key);
        return true;
      } catch (err) {
        return false;
      }
    },
    info: function () {
      return null;
    }
  };

  function createAudio(src) {
    if (!capabilities.audio) return null;
    var el = new Audio(src);
    return {
      id: 'audio-h5',
      play: function () {
        var played = el.play();
        if (played && played.catch) played.catch(function () {});
      },
      pause: function () { el.pause(); },
      stop: function () { el.pause(); el.currentTime = 0; },
      destroy: function () { el.pause(); el.src = ''; },
      setLoop: function (loop) { el.loop = !!loop; },
      setVolume: function (volume) { el.volume = Math.max(0, Math.min(1, volume)); },
      onEnded: function (cb) { el.addEventListener('ended', cb); },
      onError: function (cb) { el.addEventListener('error', cb); },
      seek: function (time) { el.currentTime = time; }
    };
  }

  function request(options) {
    var opts = options || {};
    if (!capabilities.request) return Promise.reject(new Error('request unsupported'));
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, opts.timeout || 8000) : null;
    return fetch(opts.url, {
      method: opts.method || 'GET',
      headers: opts.header || {},
      body: opts.data && (opts.method || 'GET').toUpperCase() !== 'GET' ? JSON.stringify(opts.data) : undefined,
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      return res.text().then(function (text) {
        var data = text;
        try {
          data = JSON.parse(text);
        } catch (err) {
          /* 保留原文 */
        }
        return { statusCode: res.status, data: data, header: {} };
      });
    }).catch(function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  /* 浏览器无原生广告能力，一律降级（SPEC-R10.6） */
  function unsupportedAd() {
    return null;
  }

  function share(options) {
    var opts = options || {};
    var text = (opts.title || '') + ' ' + (opts.query ? '?' + opts.query : '');
    try {
      if (navigator.share) {
        navigator.share({ title: opts.title || '', text: text }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(text).catch(function () {});
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  return {
    name: 'h5',
    isWx: false,
    isTt: false,
    isH5: true,
    capabilities: capabilities,
    now: now,
    canvas: canvas,
    createCanvas: function () { return document.createElement('canvas'); },
    coverImages: typeof __coverImages==='undefined' ? null : __coverImages,
    createImage: function () { return new Image(); },
    screen: screen,
    onTouch: onTouch,
    onShow: onShow,
    onHide: onHide,
    onResize: onResize,
    onError: onError,
    login: function () { return Promise.reject(new Error('login unsupported in h5')); },
    request: request,
    storage: storage,
    createAudio: createAudio,
    createRewardedVideoAd: unsupportedAd,
    createBannerAd: unsupportedAd,
    createInterstitialAd: unsupportedAd,
    share: share,
    showShareMenu: function () {
      if (console.info) console.info('[platform:h5] 分享菜单仅在小游戏环境可用');
    },
    vibrate: function () {
      if (capabilities.vibrate) navigator.vibrate(15);
    },
    setFrameRate: function () {},
    setKeepScreenOn: function () {},
    clipboardWrite: function (text) {
      if (navigator.clipboard) navigator.clipboard.writeText(String(text)).catch(function () {});
    },
    launchOptions: function () { return { scene: 0, query: {} }; },
    exit: function () { return false; },
    raf: function (cb) { return requestAnimationFrame(cb); },
    cancelRaf: function (id) { cancelAnimationFrame(id); }
  };
}

module.exports = { create: create };
