'use strict';

/**
 * 账号服务：code → 服务端换票 → 自有 token。SPEC-R9.2 R9.3 R9.4
 * 无后端 / 无登录能力 / 登录失败时一律降级为游客态，玩法继续可用。
 */

var SCHEMA_VERSION = 1;
var STORE_NAME = 'session';

function Account(deps) {
  this.platform = deps.platform;
  this.logger = deps.logger;
  this.storage = deps.storage;
  this.request = deps.request;
  this.state = 'idle';
  this.token = '';
  this.expiresAt = 0;
  this.reason = '';
  this._pending = null;
}

Account.prototype.snapshot = function () {
  return { state: this.state, token: this.token, expiresAt: this.expiresAt, reason: this.reason };
};

Account.prototype.isOnline = function () {
  return this.state === 'online' && !!this.token;
};

Account.prototype._restore = function () {
  var result = this.storage.readVersioned(STORE_NAME, { version: SCHEMA_VERSION, defaults: {}, migrations: {} });
  var data = result.data || {};
  if (data.token && data.expiresAt > Date.now()) {
    this.token = data.token;
    this.expiresAt = data.expiresAt;
    this.state = 'online';
    return true;
  }
  return false;
};

Account.prototype._persist = function () {
  this.storage.writeVersioned(STORE_NAME, SCHEMA_VERSION, { token: this.token, expiresAt: this.expiresAt });
};

Account.prototype._guest = function (reason) {
  this.state = 'guest';
  this.reason = reason;
  this.logger.info('账号降级为游客', reason);
  return this.snapshot();
};

Account.prototype.ensure = function () {
  var self = this;
  if (this.state === 'online' || this.state === 'guest') return Promise.resolve(this.snapshot());
  if (this._pending) return this._pending;
  if (this._restore()) return Promise.resolve(this.snapshot());

  if (!this.request.enabled()) {
    return Promise.resolve(this._guest('no-backend'));
  }
  if (!this.platform.capabilities.login) {
    return Promise.resolve(this._guest('login-unsupported'));
  }

  this._pending = this.platform.login().then(function (res) {
    if (!res || !res.code) {
      throw new Error('empty code');
    }
    return self.request.post('/auth/login', { code: res.code, platform: self.platform.name });
  }).then(function (data) {
    var payload = data && data.data ? data.data : data;
    if (!payload || !payload.token) {
      throw new Error('no token');
    }
    self.token = payload.token;
    var ttl = typeof payload.expiresIn === 'number' ? payload.expiresIn : 7200;
    self.expiresAt = Date.now() + ttl * 1000;
    self.state = 'online';
    self._persist();
    self.logger.info('登录成功');
    return self.snapshot();
  }).catch(function (err) {
    return self._guest('login-failed:' + (err && (err.message || err.code) ? (err.message || err.code) : 'unknown'));
  }).then(function (snapshot) {
    self._pending = null;
    return snapshot;
  });

  return this._pending;
};

Account.prototype.reset = function () {
  this.token = '';
  this.expiresAt = 0;
  this.state = 'idle';
  this.reason = '';
  this.storage.remove(STORE_NAME);
};

module.exports = Account;
