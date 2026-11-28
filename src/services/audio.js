'use strict';

/**
 * 音频单例管理：切后台全停，恢复不自动续播。SPEC-R12.1 R12.2
 */

function Audio(deps) {
  var opts = deps || {};
  this.platform = opts.platform;
  this.logger = opts.logger;
  this.muted = false;
  this.registry = {};
  this.playing = {};
}

Audio.prototype._get = function (name, src) {
  if (this.registry[name]) return this.registry[name];
  if (!src) return null;
  var handle = this.platform.createAudio(src);
  if (!handle) return null;
  this.registry[name] = handle;
  return handle;
};

Audio.prototype.play = function (name, src, options) {
  if (this.muted) return false;
  var opts = options || {};
  var handle = this._get(name, src);
  if (!handle) return false;
  if (typeof opts.loop === 'boolean') handle.setLoop(opts.loop);
  if (typeof opts.volume === 'number') handle.setVolume(opts.volume);
  handle.play();
  this.playing[name] = handle;
  return true;
};

Audio.prototype.stop = function (name) {
  var handle = this.registry[name];
  if (handle && typeof handle.stop === 'function') handle.stop();
  delete this.playing[name];
};

Audio.prototype.pauseAll = function () {
  for (var name in this.playing) {
    if (Object.prototype.hasOwnProperty.call(this.playing, name)) {
      var handle = this.playing[name];
      if (handle && typeof handle.pause === 'function') handle.pause();
    }
  }
  this.logger.info('音频全部暂停');
};

Audio.prototype.stopAll = function () {
  for (var name in this.registry) {
    if (Object.prototype.hasOwnProperty.call(this.registry, name)) {
      var handle = this.registry[name];
      if (handle && typeof handle.stop === 'function') handle.stop();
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
      var handle = this.registry[name];
      if (handle && typeof handle.destroy === 'function') handle.destroy();
    }
  }
  this.registry = {};
  this.playing = {};
};

module.exports = Audio;
