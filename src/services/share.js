'use strict';

/**
 * 分享服务：文案与素材来自 config/share.json。SPEC-R11.1 R11.3
 * 分享结果不作为任何奖励条件（平台合规红线，SPEC-R11.2）。
 */

function Share(deps) {
  var opts = deps || {};
  this.platform = opts.platform;
  this.logger = opts.logger;
  this.config = opts.config || {};
  this.extraQuery = opts.extraQuery || '';
}

Share.prototype.payload = function (overrides) {
  var patch = overrides || {};
  var base = this.config || {};
  var query = patch.query || base.query || '';
  if (this.extraQuery) {
    query = query ? query + '&' + this.extraQuery : this.extraQuery;
  }
  return {
    title: patch.title || base.title || '',
    imageUrl: patch.imageUrl || base.imageUrl || '',
    query: query
  };
};

Share.prototype.share = function (overrides) {
  var payload = this.payload(overrides);
  var ok = false;
  try {
    ok = this.platform.share(payload);
  } catch (err) {
    this.logger.warn('分享调用失败', err && err.message);
    ok = false;
  }
  this.logger.info('分享触发', payload.title, ok);
  return !!ok;
};

Share.prototype.enableMenu = function (overrides) {
  var self = this;
  this.platform.showShareMenu({
    withShareTicket: true,
    onShare: function () {
      return self.payload(overrides);
    }
  });
};

module.exports = Share;
