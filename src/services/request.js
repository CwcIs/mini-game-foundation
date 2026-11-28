'use strict';

/**
 * 网络唯一出口：超时、重试、错误归一、GET 去重。SPEC-R9.1 R9.5
 * 无 baseUrl 时 status = disabled，调用方必须降级（不发起请求、不白屏）。
 */

var DEFAULT_TIMEOUT = 8000;
var DEFAULT_RETRIES = 2;

function Request(platform, logger, options) {
  var opts = options || {};
  this.platform = platform;
  this.logger = logger;
  this.baseUrl = (opts.baseUrl || '').replace(/\/+$/, '');
  this.timeout = opts.timeout || DEFAULT_TIMEOUT;
  this.retries = typeof opts.retries === 'number' ? opts.retries : DEFAULT_RETRIES;
  this.inflight = {};
}

Request.prototype.enabled = function () {
  return !!this.baseUrl;
};

Request.prototype.url = function (path, params) {
  var url = /^https?:\/\//.test(path) ? path : this.baseUrl + (path.charAt(0) === '/' ? path : '/' + path);
  if (!params) return url;
  var parts = [];
  for (var key in params) {
    if (Object.prototype.hasOwnProperty.call(params, key) && typeof params[key] !== 'undefined') {
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(params[key]));
    }
  }
  if (parts.length === 0) return url;
  return url + (url.indexOf('?') >= 0 ? '&' : '?') + parts.join('&');
};

Request.prototype.get = function (path, params) {
  return this.send('GET', path, params);
};

Request.prototype.post = function (path, body) {
  return this.send('POST', path, body);
};

Request.prototype.send = function (method, path, data) {
  var self = this;
  if (!this.enabled()) {
    return Promise.reject({ code: 'disabled', message: '未配置 baseUrl（SPEC-R9.4）' });
  }
  var isGet = method === 'GET';
  var url = this.url(path, isGet ? data : null);
  var dedupeKey = method + ' ' + url;

  if (isGet && this.inflight[dedupeKey]) return this.inflight[dedupeKey];

  var task = this._attempt(url, method, isGet ? null : data, this.retries).then(function (res) {
    delete self.inflight[dedupeKey];
    return res;
  }, function (err) {
    delete self.inflight[dedupeKey];
    throw err;
  });

  if (isGet) this.inflight[dedupeKey] = task;
  return task;
};

Request.prototype._attempt = function (url, method, data, left) {
  var self = this;
  return this.platform.request({
    url: url,
    method: method,
    data: data,
    timeout: this.timeout
  }).then(function (res) {
    if (res.statusCode >= 200 && res.statusCode < 300) return res.data;
    return Promise.reject({ code: 'http', status: res.statusCode, data: res.data, retryable: res.statusCode >= 500 });
  }, function (err) {
    return Promise.reject({
      code: 'network',
      message: err && (err.errMsg || err.message) ? (err.errMsg || err.message) : 'request failed',
      retryable: true
    });
  }).catch(function (err) {
    if (left > 0 && err && err.retryable) {
      self.logger.warn('请求重试', url, left);
      return self._attempt(url, method, data, left - 1);
    }
    throw err;
  });
};

module.exports = Request;
