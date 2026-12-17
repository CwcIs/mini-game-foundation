'use strict';

/**
 * 音频单例管理：切后台全停，恢复不自动续播。增加可重触发的短音效。SPEC-R12.1 R12.2
 */

var CUES = ['tap', 'miss', 'hit', 'destroy', 'win', 'scan', 'shield', 'cross', 'skip'];

function Audio(deps) {
  var opts = deps || {};
  this.platform = opts.platform;
  this.logger = opts.logger;
  this.muted = false;
  this.registry = {};
  this.playing = {};
}

Audio.prototype._warn = function (name, err) {
  if (this.logger) this.logger.warn('音频不可用', name, err && (err.message || err.errMsg));
};

Audio.prototype._get = function (name, src) {
  if (this.registry[name]) return this.registry[name];
  if (!src || !this.platform.capabilities.audio) return null;
  var handle = this.platform.createAudio(src);
  if (!handle) return null;
  var self = this;
  function ended() {
    if (self.playing[name] === handle) delete self.playing[name];
  }
  if (handle.onEnded) handle.onEnded(ended);
  if (handle.onError) handle.onError(function (err) {
    ended();
    self._warn(name, err);
  });
  this.registry[name] = handle;
  return handle;
};

/* 复用每种音效的播放器，连点和从后台返回后均从头播放。SPEC-R12.3 */
Audio.prototype.cue = function (name) {
  if (CUES.indexOf(name) === -1) return false;
  return this.play('sfx-' + name, 'assets/sfx/' + name + '.wav', { volume: 0.58, restart: true });
};

Audio.prototype.play = function (name, src, options) {
  if (this.muted) return false;
  var opts = options || {};
  try {
    var handle = this._get(name, src);
    if (!handle) return false;
    if (opts.restart && this.playing[name] && handle.seek) handle.seek(0);
    if (typeof opts.loop === 'boolean') handle.setLoop(opts.loop);
    if (typeof opts.volume === 'number') handle.setVolume(opts.volume);
    this.playing[name] = handle;
    handle.play();
    return true;
  } catch (err) {
    delete this.playing[name];
    this._warn(name, err);
    return false;
  }
};

Audio.prototype._control = function (name, method) {
  var handle = this.registry[name];
  try {
    if (handle && handle[method]) handle[method]();
  } catch (err) {
    this._warn(name, err);
  }
};

Audio.prototype.stop = function (name) {
  this._control(name, 'stop');
  delete this.playing[name];
};

Audio.prototype.pauseAll = function () {
  for (var name in this.playing) {
    if (Object.prototype.hasOwnProperty.call(this.playing, name)) {
      this._control(name, 'pause');
    }
  }
  if (this.logger) this.logger.info('音频全部暂停');
};

Audio.prototype.stopAll = function () {
  for (var name in this.registry) {
    if (Object.prototype.hasOwnProperty.call(this.registry, name)) {
      this._control(name, 'stop');
    }
  }
  this.playing = {};
};

Audio.prototype.setMuted = function (muted) {
  this.muted = !!muted;
  if (this.muted) this.stopAll();
};

Audio.prototype.destroy = function () {
  for (var name in this.registry) {
    if (Object.prototype.hasOwnProperty.call(this.registry, name)) {
      this._control(name, 'destroy');
    }
  }
  this.registry = {};
  this.playing = {};
};

module.exports = Audio;
