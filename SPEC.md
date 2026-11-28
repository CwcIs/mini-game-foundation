# 小游戏开发唯一基础规范（v1.0）

> **效力声明**：本文件是本项目**唯一的基础开发规范**。任何设计、编码、评审、提审都必须以本文件为准绳；
> 本文件之外的口头约定、个人习惯、第三方教程一律无效。本文件未覆盖的问题，先补规范再写代码。
>
> **唯一事实来源**（与本文冲突时，以官方文档为准，并回头修正本文）：
> 1. 微信小游戏开发指南 — <https://developers.weixin.qq.com/minigame/dev/guide/>
> 2. 抖音小游戏开发指南 — <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/dev-guide/>
>
> 规则编号形如 `R5.2`，代码注释中以 `SPEC-R5.2` 引用。**引用必须可解析**（由 `tools/check.mjs` 强制校验）。
> 等级：**MUST**（违反即阻断合并）／**SHOULD**（违反需在 PR 说明理由）／**MAY**（允许）。
>
> 版本：1.1 ｜ 生效：2026-11-28 ｜ 变更见附录 C。

---

## 0. 实施阶段

| 阶段 | 范围 | 状态 |
|---|---|---|
| **P0** | **微信小游戏**：工程骨架、平台适配层、规范自检、冒烟与版面校验 | **进行中（当前唯一验收目标）** |
| P1 | 抖音小游戏：先按附录 B 逐项核对差异，再接真机联调 | 待启动 |
| P2 | 变现与运营：广告位、分享、排行榜、留存与灰度 | 待定 |

原则：**架构按双端设计，交付按单端验收**。P0 阶段任何"抖音以后也要"的理由，都不构成微信侧质量豁免；抖音相关问题只记录进附录 B，不进入 P0 实现。

---

## 1. 平台事实基线

这一章是**不需要讨论的事实**，不是建议。任何"我记得可以"的判断都视为无效。

- **R1.1**（MUST）两端运行环境都没有 DOM/BOM：不存在 `window`、`document`、`localStorage`、`Image`、`XMLHttpRequest`。唯一绘制面是 `平台.createCanvas()` 返回的主屏 Canvas。禁止引入任何依赖 DOM 的库（含未做适配的 Web 引擎）。
- **R1.2**（MUST）两端入口文件名都是 `game.js`，配置文件名都是 `game.json`，工程根目录即代码包根目录。
- **R1.3**（MUST NOT）小游戏**没有** `App()` / `onLaunch` 生命周期。启动即执行 `game.js`；可用的生命周期只有 `onShow` / `onHide` / `onError`（以及 `getLaunchOptionsSync` 读启动参数）。
- **R1.4**（MUST）代码包预算取**双端交集**：

  | 项 | 微信 | 抖音 | 本项目采用 |
  |---|---|---|---|
  | 主包上限 | 4MB | 4MB | **≤ 4MB（硬）** |
  | 主包 + 分包 | 30MB | 20MB（开通虚拟支付 30MB） | **≤ 20MB（硬）** |
  | 单个普通分包 | 不单独限制 | 不单独限制 | 单个 ≤ 8MB（自设） |
  | 单个独立分包 | ≤ 4MB | ≤ 4MB | ≤ 4MB |

  依据：微信[分包加载](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/subPackage/useSubPackage.html)、抖音[代码包](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/introduction)。
- **R1.5**（MUST）网络只能走 HTTPS，域名必须先在**各自**平台后台配置为合法域名。同一个后端域名必须在两端都配好，否则一端必然线上失败。
- **R1.6**（MUST）广告、分享、登录、支付均由客户端原生或平台授权完成，**必然存在不可用场景**（未安装、审核中、无填充、用户拒绝）。所有调用必须可降级，不得让主流程崩。
- **R1.7**（MUST）平台 API 能力以**运行时特性探测**为准，不以文档记忆为准（两端版本差异真实存在）。见第 4 章与附录 B。

## 2. 架构与目录

- **R2.1**（MUST）分层与依赖方向单一，禁止反向依赖：

  ```
  scenes（玩法/界面） → services（登录/广告/分享/请求） → core（循环/输入/存储/视口/日志）
                                  ↘ platform（wx / tt / h5）↘
  ```

  `core` 不得 require `scenes`；`services` 不得 require `scenes`；`platform` 不得 require 任何上层。
- **R2.2**（MUST）平台能力**唯一出口**：`src/platform/index.js` 导出的 `createPlatform()` 返回值 `P`。除此之外任何位置不得出现平台全局对象。
- **R2.3**（MUST NOT）业务代码中禁止出现 `wx.` / `tt.` 字面量调用（`src/platform/` 目录除外）。此规则由 `tools/check.mjs` 静态扫描强制。
- **R2.4**（MUST）目录结构固定如下，新增顶层目录需先改本节：

  ```
  game.js                 # 双端统一入口（只做 boot）
  game.json               # 构建产物，勿手改（源：config/）
  config/                 # 唯一配置源：game.base / wx / tt / ads / remote
  src/platform/           # 平台适配层（wx.js / tt.js / h5.js / mock.js）
  src/core/               # 与平台无关的基础设施
  src/services/           # 业务服务（账号、广告、分享、请求、音频）
  src/scenes/             # 场景：boot / 占位玩法（后续按玩法替换）
  src/render/             # 纯绘制工具（无状态）
  assets/                 # 进包资源（受 R1.4 预算约束）
  tools/                  # build / check / dev-server
  test/                   # Node 冒烟测试
  dist/                   # 构建产物，可随时重建，不入库
  ```

- **R2.5**（MUST）零第三方运行时依赖：`package.json` 的 `dependencies` 必须为空。允许在本机用工具链，但产物不得包含 `node_modules`。

## 3. 编码规范

- **R3.1**（MUST）模块格式统一 CommonJS：`require()` / `module.exports`。禁止 `import` / `export`（两端工程与零构建产物的一致性是前提）。
- **R3.2**（MUST）语法基线 **ES2018**。禁止 ES2020+ 语法：`?.`、`??`、`BigInt`、`import.meta`、类字段。理由：老版本 iOS JSCore 不支持且不做转译。
- **R3.3**（MUST NOT）禁止 `eval`、`new Function`、`with`、动态代码拼接（平台侧代码加固与安全审计会直接卡审）。
- **R3.4**（SHOULD）单文件 ≤ 400 行，单函数 ≤ 60 行，嵌套 ≤ 4 层。
- **R3.5**（MUST）所有平台异步 API 必须有失败分支：Promise 必须有 `catch`，回调式 API 必须传 `fail`。
- **R3.6**（MUST）日志统一走 `core/logger.js`，禁止裸 `console.log`（`platform/` 与 `logger.js` 自身除外）。
- **R3.7**（MUST）凡是为规避平台坑而写的代码，注释必须写 `SPEC-R<x.y>` 指向本规范条款，否则视为未记录的魔法代码。
- **R3.8**（SHOULD）命名：文件 `kebab-case`，类 `PascalCase`，函数/变量 `camelCase`，常量 `UPPER_SNAKE`。

## 4. 平台适配规范

- **R4.1**（MUST）调用任何非核心能力前，先读 `P.capabilities`（运行时探测结果），不得假设存在。
- **R4.2**（MUST）所有可选能力调用必须经 `platform` 层的 `safeCall()` 包裹：成功返回值，失败返回 `null` 并记日志，**永不抛错**。
- **R4.3**（MUST NOT）布局不得依赖可选信息存在。`menuButtonRect`、`safeArea`、`statusBarHeight` 都可能缺失或为 0，必须有兜底常量。
- **R4.4**（MUST）平台差异只允许收敛在 `src/platform/*` 与 `config/*` 中。`scenes/` 里出现 `if (platform.isWx)` 分支属于违规，应改为能力分支 `if (P.capabilities.x)`。
- **R4.5**（MUST）新增平台能力时，三端（wx / tt / h5）必须同时补齐实现或显式降级，并更新附录 A。

## 5. 渲染与屏幕适配

- **R5.1**（MUST）固定设计分辨率 **750 × 1334（竖屏）**，所有玩法坐标在设计坐标系内书写；屏幕换算只经 `core/viewport.js`。
- **R5.2**（MUST）DPR 处理：`canvas.width = 逻辑宽 × dpr`，绘制前统一 `setTransform(scale × dpr, 0, 0, scale × dpr, offsetX × dpr, offsetY × dpr)`。禁止在业务代码里乘 dpr。
- **R5.3**（MUST）关键 UI 必须避开顶部胶囊区与底部手势区：使用 `viewport.insets`（含兜底值）。
- **R5.4**（SHOULD）每帧不得新建 Canvas / Image / 渐变 / 路径对象；预创建并复用。
- **R5.5**（SHOULD）文字只用系统字体，不引入自定义字库（首包预算）。
- **R5.6**（MUST）窗口尺寸变化（`onResize`、折叠屏、PC 端拉伸）必须重算视口并重绘，不得依赖启动时尺寸。

## 6. 主循环与时间

- **R6.1**（MUST）全局唯一循环：`core/loop.js`。禁止在场景内自建 `requestAnimationFrame` 递归。
- **R6.2**（MUST）固定步长 `1/60s` 累加器；单帧最多补 5 步（防后台恢复后的"死亡螺旋"）；`dt` 上限 250ms。
- **R6.3**（MUST）`onHide` 必须停循环并暂停全部音频；`onShow` 必须重置累加器与时间基准，不得用旧 `now`。
- **R6.4**（MUST）时间基准统一 `P.now()`（`performance.now()` 优先），禁止 `new Date()` 计算帧间隔。
- **R6.5**（MUST）禁止用 `setTimeout` / `setInterval` 驱动游戏逻辑（工具函数外的计时一律走循环内计时器）。
- **R6.6**（SHOULD）真机帧率优先 60；低端机型或发热降频时通过 `P.setFrameRate(30)` 降档，而非降低逻辑步长。

## 7. 输入

- **R7.1**（MUST）输入只经 `core/input.js`，统一 `pointer` 抽象（两端触摸事件签名不同，`h5` 走 Pointer/Touch 混合）。
- **R7.2**（MUST）命中判定必须在**设计坐标**下进行；屏幕坐标只在适配层出现。
- **R7.3**（SHOULD）`tap` 判定：位移 ≤ 8（设计像素）、时长 ≤ 200ms。
- **R7.4**（MUST）多指触控必须支持，且 `touchCancel` 必须释放按下态（否则切后台会卡住按钮）。

## 8. 存储与存档

- **R8.1**（MUST）所有本地读写经 `core/storage.js`，禁止直接调用平台存储 API。
- **R8.2**（MUST）key 规则：`mg:` 前缀 + 扁平命名空间，如 `mg:profile`、`mg:save`。禁止嵌套 key 或动态拼接 key。
- **R8.3**（MUST）存档必须带 `schemaVersion` 与迁移函数链；读到旧版本必须迁移，读到未来版本必须丢弃并重建（不得崩）。
- **R8.4**（MUST）读写必须 try/catch：读失败返回默认值，写失败（配额满/隐私模式）静默降级并上报。
- **R8.5**（MUST）单 key ≤ 100KB、总占用 ≤ 2MB（平台上限内留余量）。
- **R8.6**（MUST）任何影响经济/进度的数值，本地存档**不得作为最终依据**（见 R14.4）。

## 9. 网络与账号

- **R9.1**（MUST）请求只经 `services/request.js`：统一超时（默认 8s）、最多 2 次重试（仅幂等 GET/重试安全接口）、错误码归一。
- **R9.2**（MUST）登录流程：`P.login()` 取 `code` → 服务端换取 `openid/session` → 下发自有 token。**禁止**把 `code` 当身份、禁止本地存 `code`。
- **R9.3**（MUST）token 存本地并校验过期；401 时静默重登一次，失败才降级为游客态。
- **R9.4**（MUST）所有请求失败必须有降级路径（缓存数据、离线玩法、重试提示），不得白屏。
- **R9.5**（SHOULD）并发请求数 ≤ 4；相同 URL 的并发请求必须合并（防抖去重）。
- **R9.6**（MUST）上报/埋点必须失败静默，不得阻塞玩法和退出。

## 10. 变现（广告）

- **R10.1**（MUST）广告位 ID 只能来自 `config/ads.json`，禁止硬编码在代码里；空值表示"该端未开通"。
- **R10.2**（MUST）激励视频结果只认 `onClose(res => res.isEnded)`：`isEnded === true` 才发奖；`res` 缺失按未完成处理。
- **R10.3**（MUST）激励视频必须：提前 `load()` 预加载 → `show()` 失败重试 1 次 → 失败后走降级；同一广告位冷却 ≥ 3s。
- **R10.4**（MUST）广告对象是全局单例（两端均如此），创建一次缓存复用；切后台必须释放/暂停相关资源。
- **R10.5**（MUST NOT）禁止：强制观看才能继续、遮挡关闭按钮、诱导点击、伪造曝光/点击、自点广告。
- **R10.6**（MUST）广告不可用（无填充、审核中、超时）必须有非广告兜底路径，玩法不得死锁。
- **R10.7**（MUST）发奖必须在服务端校验（看完事件由服务端回调或客户端上报 + 服务端反作弊），见 R14.4。

## 11. 分享

- **R11.1**（SHOULD）分享文案、图片、路径集中在 `config/share.json`，禁止散落硬编码。
- **R11.2**（MUST NOT）不得以"分享成功"作为发奖前置条件（两端均判为诱导分享，直接违规）。
- **R11.3**（MUST）分享失败/取消不得影响主流程，不得弹二次诱导。
- **R11.4**（MUST）分享图尺寸与格式按各端要求（建议 5:4 / 1:1，≤ 128KB），且**两端口径分开配置**。

## 12. 音频

- **R12.1**（MUST）音频统一经 `services/audio.js` 单例管理，禁止场景内散落创建。
- **R12.2**（MUST）切后台必须暂停全部音频；恢复时不自动续播（需玩法显式恢复）。
- **R12.3**（SHOULD）单个音频 ≤ 100KB；首包内音频 ≤ 5 个；BGM 用循环而非长文件。

## 13. 性能红线

- **R13.1**（MUST）中端机冷启动到首帧 ≤ 2s；首包 ≤ 4MB（硬，R1.4），目标 ≤ 2MB。
- **R13.2**（MUST）稳态 60fps，掉帧率 < 5%（真机 3 分钟连续游戏）。
- **R13.3**（MUST）运行时内存 ≤ 200MB，且连续 10 分钟不得持续增长（GC 后回落）。
- **R13.4**（MUST）每帧 JS 执行 ≤ 8ms（中端机），超时必须做对象池/降频。
- **R13.5**（MUST）包体、帧率、内存三项在每次发版前由 `tools/check.mjs` + 真机工具留档（附录 D 记录）。

## 14. 合规与安全

- **R14.1**（MUST）用户隐私：首次进入、任何信息采集前，必须展示隐私政策并取得明示同意；拒绝后仍可离线游玩。
- **R14.2**（MUST）实名与未成年人保护按两端平台要求接入，不得绕过。
- **R14.3**（MUST）用户可输入/上传的内容必须过平台内容安全接口（文本/图片），不过审不得展示。
- **R14.4**（MUST）一切奖励、货币、排行榜成绩必须服务端校验，客户端只做表现。
- **R14.5**（MUST NOT）不得使用破坏性手段对抗外挂（如攻击客户端、篡改系统），反作弊只能做数据校验与风险上报。
- **R14.6**（MUST）不得抓取、存储平台未授权的用户数据；`openid` 等标识不得外泄到第三方。

## 15. 发布与提审

- **R15.1**（MUST）双端必须分别构建（`dist/wx`、`dist/tt`）并各自真机自测；不得"一端过了就算过"。
- **R15.2**（MUST）每次提审必须完成第 16 章验收清单，并在 `CHANGELOG.md` 记录版本、包体、改动。
- **R15.3**（MUST）线上必须有灰度或可回滚方案；服务端接口保持向后兼容至少一个大版本。
- **R15.4**（SHOULD）版本号语义化 `MAJOR.MINOR.PATCH`，与 `game.json`/后台版本一一对应。

## 16. 验收清单（DoD）

提交前逐项打勾，缺一不可：

- [ ] `node tools/check.mjs` 全绿（规则扫描 + 包体预算 + 配置合法性）
- [ ] `node test/smoke.mjs` 全绿（双端 mock 冒烟）
- [ ] `dist/wx`、`dist/tt` 均能在对应开发者工具中启动，无报错
- [ ] iOS + Android 各一台真机跑通核心玩法 3 分钟
- [ ] 切后台 / 回前台 / 来电中断 / 弱网 四个场景验证通过
- [ ] 激励视频：看完、中途关闭、无填充 三种情况均正确
- [ ] 分享：成功、取消、失败 三种情况均不阻塞
- [ ] 存档：新装、旧版本升级迁移、清缓存后重进 三种情况均正常
- [ ] 包体达标（R1.4）、帧率达标（R13.2）、内存达标（R13.3）
- [ ] 隐私弹窗、实名、内容安全已接入（R14）
- [ ] 无 `wx.`/`tt.` 越层调用、无 console 裸打印、无硬编码广告位

---

## 附录 A：双端 API 对照表

`✅` 已在本项目适配层封装；`⚠` 存在版本差异或待核对（见附录 B），代码中性能探测后降级。

| 能力 | 微信 `wx` | 抖音 `tt` | 适配层方法 | 状态 |
|---|---|---|---|---|
| 主屏 Canvas | `wx.createCanvas()` | `tt.createCanvas()` | `P.canvas()` | ✅ |
| 离屏 Canvas | `wx.createCanvas()`（非首次） | 同 | `P.createCanvas()` | ✅ |
| 触摸 | `wx.onTouchStart/Move/End/Cancel` | `tt.onTouchStart/...` | `P.onTouch()` | ✅ |
| 前后台 | `wx.onShow/onHide` | `tt.onShow/onHide` | `P.onShow/P.onHide` | ✅ |
| 异常 | `wx.onError`、`wx.onUnhandledRejection` | `tt.onError` | `P.onError()` | ✅ |
| 系统信息 | `wx.getWindowInfo`、`wx.getSystemInfoSync` | `tt.getSystemInfoSync` | `P.screen()` | ✅ |
| 胶囊按钮 | `wx.getMenuButtonBoundingClientRect()` | 同名 ⚠ | `screen().menu` | ⚠ |
| 本地存储 | `*StorageSync` | 同名 | `P.storage.*` | ✅ |
| 登录 | `wx.login` | `tt.login` | `P.login()` | ✅ |
| 请求 | `wx.request` | `tt.request` | `P.request()` | ✅ |
| 音频 | `wx.createInnerAudioContext` | `tt.createInnerAudioContext` | `P.createAudio()` | ✅ |
| 激励视频 | `wx.createRewardedVideoAd` | `tt.createRewardedVideoAd` | `services/ad` | ✅ |
| Banner | `wx.createBannerAd` | `tt.createBannerAd` | `services/ad` | ✅ |
| 插屏 | `wx.createInterstitialAd` | `tt.createInterstitialAd` ⚠ | `services/ad` | ⚠ |
| 主动分享 | `wx.shareAppMessage` | `tt.shareAppMessage` | `P.share()` | ✅ |
| 菜单分享回调 | `wx.onShareAppMessage` | `tt.onShareAppMessage` | `P.showShareMenu()` | ✅ |
| 震动 | `wx.vibrateShort` | `tt.vibrateShort` | `P.vibrate()` | ✅ |
| 帧率设置 | `wx.setPreferredFramesPerSecond` | 同名 ⚠ | `P.setFrameRate()` | ⚠ |
| 剪贴板 | `wx.setClipboardData` | `tt.setClipboardData` | `P.clipboardWrite()` | ✅ |
| 启动参数 | `wx.getLaunchOptionsSync` | `tt.getLaunchOptionsSync` | `P.launchOptions()` | ✅ |
| 退出 | `wx.exitMiniProgram` 1) | `tt.exitMiniProgram` ⚠ | `P.exit()` | ⚠ |
| 开放数据域 | 有（排行榜） | 无等价能力 | 未封装 | — |

1) 微信 `exitMiniProgram` 仅特定场景可用，不可作为常规退出手段。

## 附录 B：待核对清单（未核对项不得写入实现）

以下事实**尚未从官方文档逐条确认**，实现必须走特性探测 + 降级，禁止当成确定行为：

1. 抖音 `tt.getMenuButtonBoundingClientRect` 是否存在、返回字段名。
2. 抖音 `tt.setPreferredFramesPerSecond` 是否存在及其生效条件。
3. 抖音插屏广告 `tt.createInterstitialAd` 的创建参数与展示约束。
4. 抖音 `tt.exitMiniProgram` 的可用性与限制。
5. 两端 `game.json` 支持的字段差异（`showStatusBar`、`networkTimeout`、`subpackages`、`workers`、`openDataContext`）。
6. 两端分包总容量在开通虚拟支付后的准确上限（微信 30MB / 抖音 30MB 均为文档口径，需按后台实际校验）。
7. 抖音分享 `channel` 参数取值与分享图规则的最新要求。
8. 两端在 PC 端（微信 PC / 抖音 PC）的触摸与键鼠事件差异。

处理规则：**每条核对完成后，更新附录 A 的⚠标记与本清单，并在 CHANGELOG 记录**。

## 附录 C：变更记录

| 版本 | 日期 | 变更 |
|---|---|---|
| 1.1 | 2026-11-28 | 明确实施阶段（P0 微信先行）；骨架落地并通过自检/冒烟/版面快照；新增 `tools/snapshot.*` 版面校验 |
| 1.0 | 2026-11-28 | 首版：确立双端统一架构、平台适配唯一出口、包体预算（4MB/20MB 交集）、规则编号体系与自动校验 |

## 附录 D：发版记录模板

| 版本 | 日期 | 平台 | 包体(主/总) | 首帧(ms) | 帧率 | 内存峰值 | 结论 |
|---|---|---|---|---|---|---|---|
| | | wx / tt | | | | | |
