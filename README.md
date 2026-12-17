# 起飞吧！机长

[![verify](https://github.com/CwcIs/mini-game-foundation/actions/workflows/ci.yml/badge.svg)](https://github.com/CwcIs/mini-game-foundation/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

一款可以离线与 AI 对战的横屏飞机棋小游戏。你和对手各有一张 10×10 棋盘，各藏 3 架飞机。你先行动，默认每次开火后换手。**点中机头就能击落整架飞机，先击落对方 3 架即可获胜。**

![横屏对局中框选 4×3 格，右侧可微调雷达扫描范围](docs/captain-radar.jpg)

## 开一局

- **开始对战**会随机布置双方飞机，直接进入第一回合。
- **手动布阵**可以自己安排 3 架飞机。点击空格放置机头，拖动飞机调整位置，选中后可以旋转或收回。飞机不能重叠或越界。你也可以随机生成一组位置后微调，或清空重摆。放满 3 架后确认开局。
- **玩法说明**里有一张练习棋盘。试着点机头、机身和空格，熟悉三种反馈。练习不计入战绩。

对局中轻点中央棋盘即可选格。可以按住滑动，跟随高亮行列瞄准，松手开火。移到棋盘外再松手即可取消。重复点同一格不会消耗回合。

左上角可暂停对局，查看玩法或调整音效和振动。退出前会再次确认，中途退出不计入战绩。

结算时点「查看复盘」可看清对手的完整布阵。点「再来一局」会重新随机布置敌机。我方若选择了手动布阵，就沿用上一局的阵型，否则也重新随机布置。

### 道具与雷达

开局各发一张道具卡，长按查看说明。前两次损失飞机时各有一次宝箱补给，点三次开箱，同类卡可叠加。补给概率为护航 10%、十字 15%、侦察 30%、禁飞 30%、雷达 15%。

1. 点手牌中的「雷达」，在敌方棋盘上从任意方向拖动框选。宽、高各限 1 至 4 格，超过上限时从起点截取。也可以点一格或把牌拖到一格，再用右侧加减按钮调整宽高。
2. 松手后可以重新框选。点「取消」或再次点雷达卡可退出。只有点「确认扫描」才消耗一张牌。
3. 雷达只报告「发现敌机」或「未发现敌机」。未被击落飞机的任意部位进入选区都算，已击落的残骸不计。扫描后仍能开火。要区分机头、机身和空域，请使用单格「侦察」。

## 工程概览

项目基于小游戏基础工程，微信小游戏为首要目标，抖音保留适配层与构建目标。启动、输入、对局和补给流程见 [项目架构](docs/architecture.md)。开发规范见 [SPEC.md](SPEC.md)，界面说明及历史设计稿见 [文档索引](docs/README.md)。

- 采用 CommonJS 和 ES2018，运行时零第三方依赖，可直接在微信开发者工具中运行。
- 平台能力集中在 `src/platform/`。`tools/check.mjs` 校验平台调用边界、语法、规范编号和包体预算。
- 许可证为 [Apache-2.0](LICENSE)，附 [NOTICE](NOTICE)。

---

## 0. 拿到仓库先跑一遍

```bash
git clone https://github.com/CwcIs/mini-game-foundation.git
cd mini-game-foundation
node tools/build.mjs    # 生成 game.json / project.config.json
npm run verify          # 规范自检与全部自动化测试
```

构建和测试只需 Node ≥ 18，无需 `npm install`。[CI](.github/workflows/ci.yml) 在 Ubuntu 与 Windows 上检查并构建。要在浏览器里试玩，运行 `npm run preview` 后打开 [本地预览](http://127.0.0.1:5173)。

## 1. 三分钟上手（微信）

1. 运行 `npm run build:wx`，在微信开发者工具中导入 `dist/wx`。这个目录只包含运行文件和微信项目配置。日常开发也可以直接导入仓库根目录。
2. 填入自己的小游戏 AppID，没有就选「测试号」。也可以设置环境变量 `MG_WX_APPID` 后重新运行 `node tools/build.mjs`。构建时会保留已有 AppID。
3. 编译后进入「起飞吧！机长」首页。点「开始对战」随机开局，或选「手动布阵」先摆好自己的机群。

离线对战无需配置后端。接入网络服务前请按 SPEC-R1.5 配置 HTTPS 合法域名。

## 2. 常用命令

```bash
node tools/build.mjs            # 生成/刷新微信根配置 game.json + project.config.json
node tools/build.mjs --wx       # 额外产出 dist/wx（微信小游戏独立导入目录）
node tools/build.mjs --tt       # 额外产出 dist/tt（抖音小游戏代码包）
node tools/build.mjs --h5       # 额外产出 dist/h5（浏览器预览）
node tools/dev-server.mjs       # 起本地预览服务器（默认 http://127.0.0.1:5173）
npm run preview                 # 一次完成 H5 构建与本地预览服务启动

node tools/check.mjs            # 规范自检（越层调用/语法/包体/引用完整性）
node test/smoke.mjs             # 冒烟：平台链路 + 飞机棋布阵/判定/AI + 完整一局
node test/platform-wx.mjs       # 微信适配层契约测试（wx 风格 API 打桩）

node tools/snapshot.mjs                        # 默认录制 battle 场景 → dist/snapshot-ops.json
python tools/snapshot.py                       # 用 Pillow 重放成 dist/snapshot.png
node tools/snapshot.mjs dist/ops.json home     # 录制首页，更多场景见 docs/README.md
python tools/snapshot.py dist/ops.json dist/home.png

npm run verify                  # 自检、冒烟、微信契约、音效、输入、布阵、界面交互与主循环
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
src/scenes/             启动、首页、布阵、对局、暂停、结算、复盘、玩法演示与规则模型
src/render/             棋盘、天空背景、图标、按钮与布局绘制
assets/                 标题、飞行员插画、音效和分享图片（受 4MB 主包预算约束）
tools/                  build / check / dev-server / gen-assets / snapshot
test/                   Node 规则、交互、平台契约与回归测试
docs/                   当前界面预览和按版本归档的设计文档
dist/                   构建产物（可随时重建，不入库）
```

## 4. 上线前的配置检查

| 位置 | 改什么 | 对应规范 |
|---|---|---|
| `project.config.json` | `appid`（或用环境变量 `MG_WX_APPID` 注入） | R1.2 |
| `config/ads.json` | 按需填写 `wx.rewarded` / `banner` / `interstitial` 广告位 ID，留空即降级 | R10.1 |
| `config/share.json` | 分享标题、图片（替换 `assets/share/*.png`）、query | R11.1 |
| `config/remote.json` | `baseUrl` 填后端地址后才启用登录与网络，留空自动进入游客模式 | R9.4 |

## 5. 玩法结构（换玩法从这里下手）

```
src/scenes/airplane-model.js   飞机形状、随机布阵、手动布阵校验、开火判定与 AI 选点
src/scenes/home.js             首页插画、战绩和开局入口
src/scenes/placement.js        手动放置、拖动、旋转与确认布阵
src/scenes/guide.js            可交互的玩法演示
src/scenes/battle.js           输入判定、回合推进与战绩写入
src/scenes/cards.js            道具定义、补给权重、雷达选区与探测判定
src/scenes/battle-dialogs.js   暂停、退出确认、结算与复盘切换
src/render/placement-view.js   布阵界面与放置预览
src/render/battle-view.js      对局布局、回合提示与机群状态
src/render/radar.js            雷达选区投影、扫描动画和宽高调整面板
src/render/board.js            棋格绘制、坐标、瞄准反馈与离屏缓存
src/render/sky.js              天空背景与装饰动效
src/render/ui.js               按钮、文字、卡片与弹层
src/render/draw.js             基础绘制与主题色 THEME
```

两种开局方式共用飞机形状、命中判定和 AI 策略。场景按下面的生命周期运行。

```js
module.exports = {
  enter(g, params) {},     // 进入时初始化
  update(dtMs, g) {},      // 固定步长推进（禁用 setTimeout，SPEC-R6.5）
  render(g) {},            // 只画设计坐标（750×1334）
  exit(g) {},              // 离开时释放
  pause(g) {}, resume(g) {}, resize(g) {}  // 生命周期
};
```

`g` 提供 `platform / logger / viewport / input / save / account / ad / share / audio / request / app`。业务层统一使用适配层，新增能力时按 SPEC-R4.5 补齐三端实现或显式降级。

| 想改什么 | 改哪里 |
|---|---|
| 棋盘大小 / 飞机数量 | 从 `airplane-model.js` 的 `SIZE` 和布阵函数入手，同步核对布局、说明与测试 |
| 先手、回合规则、连击 | `battle.js` 的 `playerFire` / `aiFire` |
| AI 强度 | `airplane-model.js` 的 `aiPick` |
| 配色 / 字号 | `src/render/draw.js` 的 `THEME`、`board.js` 的 `CELL` 和各界面的文字绘制参数 |

## 6. 规范怎么用

- 每条规则有编号（`R5.2`），代码注释写 `SPEC-R5.2` 就能追溯到条款。`tools/check.mjs` 会校验引用是否存在。
- 不可机器判定的条款（真机手感、合规、提审）走 [SPEC.md](SPEC.md) 第 16 章清单。
- 未从官方文档核实的平台行为全部记在 [SPEC.md](SPEC.md) 附录 B，实现必须特性探测 + 降级，不许当确定行为用。

## 7. 抖音侧（P1，暂不阻塞）

`src/platform/tt.js` 与 `dist/tt` 已就绪，但需先核对 SPEC 附录 B 的 8 项差异（胶囊按钮、帧率设置、插屏、退出、`game.json` 字段等），再开抖音真机联调。

## 8. 已知边界

- 浏览器预览（`--h5`）没有原生广告与登录，会走降级路径，这是预期行为。
- 隐私弹窗、实名、内容安全（SPEC 第 14 章）是**上线硬门槛**，当前骨架未接入，提审前必须补。
- 排行榜开放数据域（微信独有）未封装，需要时新增 `src/services/opendata.js` 并更新附录 A。
- 支持离屏 Canvas 时，棋盘缓存会在棋局或显示模式变化后刷新。设备缺少该能力时使用直接绘制。
- 游戏保留 750×1334 设计坐标，天空背景延展至屏幕边缘，内容按胶囊和手势安全区调整。不同设备仍需真机核验。
- 战绩及音效、振动偏好保存在本地。对局仅驻留内存，彻底关闭后无法恢复。设备缺少音效或振动能力时隐藏对应开关。
- `src/scenes/placeholder.js` 保留为平台自检场景，不在启动流程里（冒烟测试会显式切过去）。
- 离线快照依赖 Pillow 和本机字体。建议安装中文字体，字形、抗锯齿与真机显示可能略有差异。旧版快照见 [preview-wx.png](docs/preview-wx.png)。

## 9. 上传到 GitHub

```bash
git init -b main
git add -A
git commit -m "feat: 小游戏基础工程（SPEC + 微信骨架）"
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

`dist/`、`node_modules/`、`project.private.config.json` 和 `.env*` 已被忽略。AppID 建议用环境变量注入，提交前检查配置中是否含有个人 AppID 或密钥。

一键发布脚本会校验地址格式、拒绝带 token 的地址，并拦截未提交的改动。

```powershell
# 本仓库已推到 GitHub，日常提交后直接：
git push

# 换机器/换仓库地址时：
powershell -ExecutionPolicy Bypass -File tools/publish.ps1 -RepoUrl https://github.com/CwcIs/mini-game-foundation.git
```

脚本会添加远程仓库、确认分支与提交数，然后推送到 `main`。失败时会给出排查提示。加 `-DryRun` 可先看它打算执行什么。

## 10. 许可证

[Apache-2.0](LICENSE)，附 [NOTICE](NOTICE)。使用或分发时请保留版权与许可声明，修改过的文件需标注改动（Apache-2.0 第 4 条）。

本仓库与微信、抖音官方无关，非官方代码，规范文档中的平台事实以官方文档为准。
