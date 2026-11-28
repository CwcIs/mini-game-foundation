'use strict';

/**
 * 广告服务：单例缓存 + 预加载 + 失败重试 + 冷却 + 结果以 isEnded 为准。
 * SPEC-R10.1 R10.2 R10.3 R10.4 R10.6
 */

var COOLDOWN_MS = 3000;
var REWARD_TIMEOUT_MS = 30000;
var BANNER_MARGIN = 8;

function Ad(deps) {
  var opts = deps || {};
  this.platform = opts.platform;
  this.logger = opts.logger;
  this.config = opts.ads || {};
  this._rewarded = null;
  this._rewardedUnit = '';
  this._banner = null;
  this._interstitial = null;
  this._lastRewardedAt = 0;
}

Ad.prototype.unit = function (slot) {
  return this.config && this.config[slot] ? this.config[slot] : '';
};

Ad.prototype.available = function (slot) {
  if (!this.unit(slot)) return false;
  if (slot === 'rewarded') return !!this.platform.capabilities.rewardedAd;
  if (slot === 'banner') return !!this.platform.capabilities.bannerAd;
  if (slot === 'interstitial') return !!this.platform.capabilities.interstitialAd;
  return false;
};

Ad.prototype._on = function (raw, name, cb) {
  try {
    if (raw && typeof raw[name] === 'function') raw[name](cb);
  } catch (err) {
    this.logger.warn('广告事件注册失败', name, err && err.message);
  }
};

Ad.prototype._ensureRewarded = function (unitId) {
  if (this._rewarded && this._rewardedUnit === unitId) return this._rewarded;
  var raw = this.platform.createRewardedVideoAd({ adUnitId: unitId });
  if (!raw) return null;
  var self = this;
  var holder = { raw: raw, pending: null, loaded: false };
  this._on(raw, 'onLoad', function () {
    holder.loaded = true;
  });
  this._on(raw, 'onError', function (err) {
    self.logger.warn('激励视频错误', err && (err.errMsg || err.errCode));
    if (holder.pending) holder.pending.finish({ ok: false, reason: 'ad-error', error: err });
  });
  this._on(raw, 'onClose', function (res) {
    /* isEnded 是唯一发奖依据 SPEC-R10.2 */
    var ended = !!(res && res.isEnded === true);
    if (holder.pending) holder.pending.finish({ ok: ended, reason: ended ? 'ended' : 'aborted', res: res });
  });
  this._rewarded = holder;
  this._rewardedUnit = unitId;
  return holder;
};

Ad.prototype._attemptShow = function (holder) {
  var raw = holder.raw;
  var loaded;
  try {
    loaded = raw.load();
  } catch (err) {
    loaded = Promise.reject(err);
  }
  if (!loaded || typeof loaded.then !== 'function') loaded = Promise.resolve();
  return loaded.catch(function () {
    return null;
  }).then(function () {
    var shown;
    try {
      shown = raw.show();
    } catch (err) {
      shown = Promise.reject(err);
    }
    if (!shown || typeof shown.then !== 'function') shown = Promise.resolve();
    return shown;
  });
};

/**
 * @returns {Promise<{ok:boolean, reason:string}>} ok=true 表示完整观看，可发奖
 */
Ad.prototype.showRewarded = function () {
  var self = this;
  var unitId = this.unit('rewarded');
  if (!unitId) return Promise.resolve({ ok: false, reason: 'unconfigured' });
  if (!this.platform.capabilities.rewardedAd) return Promise.resolve({ ok: false, reason: 'unsupported' });

  var holder = this._ensureRewarded(unitId);
  if (!holder) return Promise.resolve({ ok: false, reason: 'create-failed' });
  if (holder.pending) return Promise.resolve({ ok: false, reason: 'busy' });

  var now = this.platform.now();
  if (this._lastRewardedAt && now - this._lastRewardedAt < COOLDOWN_MS) {
    return Promise.resolve({
      ok: false,
      reason: 'cooldown',
      retryAfterMs: Math.ceil(COOLDOWN_MS - (now - this._lastRewardedAt))
    });
  }

  return new Promise(function (resolve) {
    var done = false;
    var timer = setTimeout(function () {
      settle({ ok: false, reason: 'timeout' });
    }, REWARD_TIMEOUT_MS);

    function settle(result) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      holder.pending = null;
      self._lastRewardedAt = self.platform.now();
      self.logger.info('激励视频结束', result.reason, result.ok);
      resolve(result);
    }

    holder.pending = { finish: settle };

    self._attemptShow(holder).catch(function (err) {
      /* show 失败重试一次 SPEC-R10.3 */
      self.logger.warn('激励视频 show 失败，重试一次', err && (err.errMsg || err.message));
      return self._attemptShow(holder);
    }).catch(function (err) {
      settle({ ok: false, reason: 'show-failed', error: err });
    });
  });
};

Ad.prototype.showBanner = function () {
  var unitId = this.unit('banner');
  if (!unitId || !this.platform.capabilities.bannerAd) return false;
  var screen = this.platform.screen();
  if (this._banner) {
    this._banner.show();
    return true;
  }
  var width = Math.min(Math.round(screen.width * 0.9), 600);
  var raw = this.platform.createBannerAd({
    adUnitId: unitId,
    style: {
      left: Math.round((screen.width - width) / 2),
      top: Math.round(screen.height - 120),
      width: width
    }
  });
  if (!raw) return false;
  var self = this;
  this._on(raw, 'onError', function (err) {
    self.logger.warn('Banner 错误', err && (err.errMsg || err.errCode));
  });
  this._banner = raw;
  try {
    raw.show();
  } catch (err) {
    return false;
  }
  return true;
};

Ad.prototype.hideBanner = function () {
  if (!this._banner) return;
  try {
    this._banner.hide();
  } catch (err) {
    /* 忽略 */
  }
};

Ad.prototype.showInterstitial = function () {
  var unitId = this.unit('interstitial');
  if (!unitId || !this.platform.capabilities.interstitialAd) return Promise.resolve({ ok: false, reason: 'unavailable' });
  var self = this;
  if (!this._interstitial) {
    var raw = this.platform.createInterstitialAd({ adUnitId: unitId });
    if (!raw) return Promise.resolve({ ok: false, reason: 'create-failed' });
    this._on(raw, 'onError', function (err) {
      self.logger.warn('插屏广告错误', err && (err.errMsg || err.errCode));
    });
    this._interstitial = raw;
  }
  return Promise.resolve(this._interstitial.show()).then(function () {
    return { ok: true, reason: 'shown' };
  }, function (err) {
    return { ok: false, reason: 'show-failed', error: err };
  });
};

Ad.prototype.destroy = function () {
  this.hideBanner();
  if (this._banner && typeof this._banner.destroy === 'function') {
    try {
      this._banner.destroy();
    } catch (err) {
      /* 忽略 */
    }
  }
  this._banner = null;
};

Ad.prototype.debugState = function () {
  return {
    rewardedUnit: this._rewardedUnit,
    rewardedLoaded: !!(this._rewarded && this._rewarded.loaded),
    cooldownLeftMs: Math.max(0, COOLDOWN_MS - (this.platform.now() - this._lastRewardedAt))
  };
};

Ad.BANNER_MARGIN = BANNER_MARGIN;

module.exports = Ad;
