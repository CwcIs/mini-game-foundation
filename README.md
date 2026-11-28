# 小游戏基础工程（P0 微信 / P1 抖音）

[![verify](https://github.com/CwcIs/mini-game-foundation/actions/workflows/ci.yml/badge.svg)](https://github.com/CwcIs/mini-game-foundation/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

一个仓库出两端，**唯一开发规范是 [SPEC.md](SPEC.md)**。当前阶段先跑通微信小游戏，抖音侧只保留构建目标与适配层，不阻塞主线。

- 语言：CommonJS + ES2018（不转译、不打包也能在微信开发者工具里跑）
- 依赖：运行时零第三方依赖
- 平台能力：全部收敛在 `src/platform/`，业务代码里查不到 `wx.` / `tt.`（由 `tools/check.mjs` 强制）
- 自检：规则编号 → 自动校验，改代码不遵守规范会直接报错
- 许可证：[Apache-2.0](LICENSE)（含 [NOTICE](NOTICE)）

![占位玩法版面快照](docs/preview-wx.png)

> 上图由 `tools/snapshot.mjs` 录制真实场景绘制指令、`tools/snapshot.py` 重放生成，不是手绘稿——它就是当前 `src/scenes/placeholder.js` 在 iPhone 15 Pro（375×812 @2x）下的实际版面。

---

## 0. 拿到仓库先跑一遍

```bash
git clone https://github.com/CwcIs/mini-game-foundation.git
cd mini-game-foundation
node tools/build.mjs    # 生成 game.json / project.config.json
npm run verify          # 规范自检 + 冒烟 + 微信适配层契约，全绿再动手
```

只要求 Node ≥ 18，无需 `npm install`（零运行时依赖）。CI（[.github/workflows/ci.yml](.github/workflows/ci.yml)）在 Ubuntu 与 Windows 双平台跑同一套命令。

## 1. 三分钟上手（微信）

1. 打开「微信开发者工具」→ **导入项目** → 目录选**本仓库根目录**（克隆下来的那个目录）。
2. AppID：填你自己的小游戏 AppID；没有就选「测试号」。也可以设环境变量 `MG_WX_APPID` 后重新 `node tools/build.mjs` 注入，`project.config.json` 里已有的 appid 不会被清空。
3. 编译。首屏应看到「骨架自检 · 占位玩法」：中间一个圆，点一下 +1 分，下面三个按钮分别验证广告、分享、存档。

打开项目后建议在「本地设置」里勾选 **不校验合法域名**（仅开发期；上线前必须在后台配置合法域名，SPEC-R1.5）。

## 2. 常用命令

```bash
node tools/build.mjs            # 生成/刷新微信根配置 game.json + project.config.json
node tools/build.mjs --tt       # 额外产出 dist/tt（抖音小游戏代码包）
node tools/build.mjs --h5       # 额外产出 dist/h5（浏览器预览）
node tools/dev-server.mjs       # 起本地预览服务器（默认 http://127.0.0.1:5173）

node tools/check.mjs            # 规范自检（越层调用/语法/包体/引用完整性）
node test/smoke.mjs             # 骨架冒烟（内存平台跑通启动→点击→存档→广告→分享）
node test/platform-wx.mjs       # 微信适配层契约测试（wx 风格 API 打桩）

node tools/snapshot.mjs         # 录制真实场景的绘制指令（生成 dist/snapshot-ops.json）
python tools/snapshot.py        # 用 Pillow 重放成 PNG，无浏览器也能确认版面

npm run verify                  # check + 两套测试一次跑完
```

## 3. 目录

```
game.js                 双端统一入口（只 boot）
game.json               微信小游戏配置（由 config/ 生成，勿手改）
project.config.json     微信工程配置（由 config/ 生成，appid 会被保留）
config/                 唯一配置源：游戏配置 / 平台差异 / 广告位 / 分享 / 后端
src/platform/           平台适配层：wx.js、tt.js、h5.js、mock.js（唯一出口 index.js）
src/core/               循环、输入、视口、存储、日志、应用壳
src/services/           账号、广告、分享、请求、音频、存档
src/scenes/             boot（初始化）、placeholder（占位玩法，后续替换）
src/render/             纯绘制工具与主题色
assets/                 进包资源（受 4MB 主包预算约束）
tools/                  build / check / dev-server / gen-assets / snapshot
test/                   Node 冒烟与契约测试
docs/                   版面快照产物（preview-wx.png）
dist/                   构建产物（可随时重建，不入库）
```

## 4. 上线前必须改的四处

| 位置 | 改什么 | 对应规范 |
|---|---|---|
| `project.config.json` | `appid`（或用环境变量 `MG_WX_APPID` 注入） | R1.2 |
| `config/ads.json` | `wx.rewarded` / `banner` / `interstitial` 广告位 ID；留空即降级 | R10.1 |
| `config/share.json` | 分享标题、图片（替换 `assets/share/*.png`）、query | R11.1 |
| `config/remote.json` | `baseUrl` 填后端地址后才启用登录与网络；留空自动游客态 | R9.4 |

## 5. 替换玩法

`src/scenes/placeholder.js` 是占位实现，删掉重写即可，只要保持场景契约：

```js
module.exports = {
  enter(g, params) {},     // 进入时初始化
  update(dtMs, g) {},      // 固定步长推进（禁用 setTimeout，SPEC-R6.5）
  render(g) {},            // 只画设计坐标（750×1334）
  exit(g) {},              // 离开时释放
  pause(g) {}, resume(g) {}, resize(g) {}  // 生命周期
};
```

`g` 里已经装好：`platform / logger / viewport / input / save / account / ad / share / audio / request / app`。
规则：**不直接碰 `wx` / `tt`**；需要新能力时先加适配层方法（三端补齐或显式降级，SPEC-R4.5）。

## 6. 规范怎么用

- 每条规则有编号（`R5.2`），代码注释写 `SPEC-R5.2` 就能追溯到条款；`tools/check.mjs` 会校验引用是否存在。
- 不可机器判定的条款（真机手感、合规、提审）走 [SPEC.md](SPEC.md) 第 16 章清单。
- 未从官方文档核实的平台行为全部记在 [SPEC.md](SPEC.md) 附录 B，实现必须特性探测 + 降级，不许当确定行为用。

## 7. 抖音侧（P1，暂不阻塞）

`src/platform/tt.js` 与 `dist/tt` 已就绪，但需先核对 SPEC 附录 B 的 8 项差异（胶囊按钮、帧率设置、插屏、退出、`game.json` 字段等），再开抖音真机联调。

## 8. 已知边界

- 浏览器预览（`--h5`）没有原生广告与登录，会走降级路径，这是预期行为。
- 隐私弹窗、实名、内容安全（SPEC 第 14 章）是**上线硬门槛**，当前骨架未接入，提审前必须补。
- 排行榜开放数据域（微信独有）未封装，需要时新增 `src/services/opendata.js` 并更新附录 A。
- `tools/snapshot.py` 依赖本机中文字体（默认读 `C:\Windows\Fonts\msyh*.ttc`），非 Windows 环境会回退到默认字体、字形不准，但版面校验不受影响。

## 9. 上传到 GitHub

```bash
git init -b main
git add -A
git commit -m "feat: 小游戏基础工程（SPEC + 微信骨架）"
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

仓库里**不含** AppID、密钥、图片素材版权内容；`dist/`、`node_modules/`、`project.private.config.json`、`.env*` 已被忽略。AppID 建议用环境变量注入，不要写进提交。

也可以用一键脚本（会校验地址格式、拒绝带 token 的地址、拦截脏工作区）：

```powershell
# 本仓库已推到 GitHub，日常提交后直接：
git push

# 换机器/换仓库地址时：
powershell -ExecutionPolicy Bypass -File tools/publish.ps1 -RepoUrl https://github.com/CwcIs/mini-game-foundation.git
```

脚本只做三件事：`git remote add origin` → 确认分支与提交数 → `git push -u origin main`，失败时按「没登录 / 仓库不存在 / SSH 未配」给排查提示。加 `-DryRun` 可先看它打算执行什么。

## 10. 许可证

[Apache-2.0](LICENSE)，附 [NOTICE](NOTICE)。使用或分发时请保留版权与许可声明；修改过的文件需标注改动（Apache-2.0 第 4 条）。

本仓库与微信、抖音官方无关，非官方代码，规范文档中的平台事实以官方文档为准。
