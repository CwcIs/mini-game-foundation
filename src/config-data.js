'use strict';

/* 自动生成：由 tools/build.mjs 从 config/*.json 渲染，请勿手改。改配置请改 JSON 后重新 build。 */

module.exports = {
  "gameBase": {
    "deviceOrientation": "landscape",
    "showStatusBar": false,
    "networkTimeout": {
      "request": 8000,
      "connectSocket": 8000,
      "uploadFile": 15000,
      "downloadFile": 15000
    }
  },
  "platform": {
    "wx": {
      "game": {},
      "projectConfig": {
        "appid": "",
        "compileType": "game",
        "projectname": "起飞吧！机长",
        "description": "起飞吧！机长 · 飞机棋（微信）",
        "setting": {
          "urlCheck": true,
          "es6": true,
          "postcss": false,
          "minified": true
        }
      }
    },
    "tt": {
      "game": {},
      "projectConfig": {
        "appid": "",
        "compileType": "game",
        "projectname": "起飞吧！机长",
        "description": "起飞吧！机长 · 飞机棋（抖音）",
        "setting": {
          "urlCheck": true,
          "es6": true,
          "minified": true
        }
      }
    }
  },
  "ads": {
    "_comment": "广告位 ID 唯一来源（SPEC-R10.1）。留空表示该端未开通，服务层会返回 unconfigured 并走降级。",
    "wx": {
      "rewarded": "",
      "banner": "",
      "interstitial": ""
    },
    "tt": {
      "rewarded": "",
      "banner": "",
      "interstitial": ""
    }
  },
  "share": {
    "_comment": "分享文案与素材唯一来源（SPEC-R11.1）。两端分享口径分开配置。",
    "wx": {
      "title": "起飞吧！机长",
      "imageUrl": "assets/share/wx-share.png",
      "query": "from=share"
    },
    "tt": {
      "title": "起飞吧！机长",
      "imageUrl": "assets/share/tt-share.png",
      "query": "from=share"
    },
    "h5": {
      "title": "起飞吧！机长",
      "imageUrl": "",
      "query": "from=share"
    }
  },
  "remote": {
    "_comment": "后端接入点。baseUrl 留空 = 无后端，账号服务自动降级为游客态（SPEC-R9.4）。",
    "baseUrl": "",
    "timeout": 8000,
    "retries": 2,
    "maxConcurrent": 4
  }
};
