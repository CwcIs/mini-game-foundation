# 《起飞吧！机长》横屏客户端架构

项目使用 CommonJS、ES2018 和 Canvas 2D。微信、抖音与 H5 共用一套离线对局逻辑。运行时没有第三方依赖。下文的代码路径相对于仓库根目录。

## 从启动到第一局

```text
game.js → src/main.js → src/core/app.js
                         └─ boot → home ─┬─→ battle
                                        └─→ placement → battle
```

| 入口 | 职责 |
|---|---|
| [平台适配](../src/platform/index.js) | 选择微信、抖音、H5 适配器。测试可注入 mock。场景通过平台接口使用画布、触控和生命周期事件。 |
| [应用装配](../src/main.js) | 加载平台配置，创建视口、输入、存储、日志和服务，将它们装入共享上下文 `g`，注册场景。 |
| [应用生命周期](../src/core/app.js) | 创建主画布，接入输入和[固定步长循环](../src/core/loop.js)。切场景依次调用旧场景的 `exit`、清空输入、调用新场景的 `enter`。 |
| [启动场景](../src/scenes/boot.js) | 读取本地设置、启用分享菜单、异步初始化账号。首个逻辑步进入首页，登录不阻塞开局。 |
| [首页](../src/scenes/home.js) | 加载插画到 `g.illustrations`，显示战绩，提供直接开局和[手动布阵](../src/scenes/placement.js)两个入口。 |

每个逻辑步约 16.67 毫秒，一帧最多追赶 5 步，只绘制最后的状态。切后台时应用清空输入、停止循环并暂停音频。恢复前台或改变窗口尺寸时重算视口与场景布局。局内暂停由[对局弹窗](../src/scenes/battle-dialogs.js)接管输入，主循环继续绘制，回合计时和 AI 行动冻结。

## 输入与棋盘

1. [视口](../src/core/viewport.js)在横屏安全区内按 1760 × 1334 的最小内容范围缩放，中心为设计坐标 `(375, 667)`，左右可扩展。布局使用 `playWidth`，背景使用 `bounds`。竖屏时显示旋转提示，暂停首页和对局等场景的更新。
2. [输入层](../src/core/input.js)把屏幕坐标转换为设计坐标。`primary` 和 `hover` 用于预览，[ui.action](../src/render/ui.js)提供一次已完成手势的起点与终点。系统取消不会生成抬手操作。
3. 对局主棋盘有透视变换，选格用 [table.pick](../src/render/table.js)，定位格心用 `table.center`。手动布阵用平面棋盘的 [board.cellAt](../src/render/board.js)。两种棋盘的坐标换算不可混用。
4. [battle-view](../src/render/battle-view.js)组合机舱、双方机长、主棋盘、我方缩略图和手牌。棋盘底图可以离屏缓存，选区、指针和临时情报在底图上叠画。

## 对局状态与信息边界

[规则模型](../src/scenes/airplane-model.js)创建双方各 10 × 10 的棋盘，每方 3 架飞机。格索引为 `y * SIZE + x`。每局状态由 [battle.js](../src/scenes/battle.js) 持有。

| 字段 | 含义 |
|---|---|
| `match.player`、`match.enemy` | 我方和敌方棋盘。每块棋盘的 `grid[i]` 为 0 表示空格，正值对应 `planes[grid[i] - 1]`。 |
| `nose`、`planes` | 机头标记和整机数据。击落后 `grid` 仍保留机体占位，判断存活须读 `plane.alive`。 |
| `shots` | 已公开的射击记录。0 未射击，1 未中，2 击中，3 已击落。AI 根据这些记录和护航拦截后的可重试格选点。 |
| `hand` | 当前局的库存、选牌、拖动、长按预览、侦察情报、出牌和补给动画。新局由 `cards.hand()` 重建。 |

正常对局只显示敌方已公开的信息。[board.stateOf](../src/render/board.js)控制棋格可见性。查询类道具应在规则层计算结果，界面只接收允许披露的内容。区域查询只需选区边界与有无敌机的布尔值，不能把命中格写入单格侦察记录，也不能为显示结果改动 `shots`。

### 雷达的选区与判定

- 拖动时 `cards.radarRegion` 将起止格转换为左上角和宽高，临时保存在 `hand.preview`。棋盘上松手后写入 `hand.region`。重新拖选时若在棋盘外松手或触摸被取消，保留上一次选区。
- [雷达面板](../src/render/radar.js)支持宽、高分别增减到 1 至 4 格。靠近右边或下边时，扩大选区会把整个矩形向棋盘内平移。四角与扫线通过 `table.project` 绘制。
- 确认时 `battle.useRadar` 调用 `cards.detect`。无效选区返回 `null`，合法选区返回布尔值。只在合法确认后消耗一张牌，复用侦察音效。报告 `hand.report` 只保存选区和结果，选牌或有效开火时清除。扫描不调用 `model.fire`，不修改回合、战绩或 AI 随机序列。
- [雷达牌面](../assets/radar.jpg)独立于原有 2×2 图集。首页加载、H5 预载、对局手牌、说明和宝箱共用此文件。缺图时绘制雷达徽章。

玩家开火后通常从 `player` 进入 `ai`，由 `aiPlan` 一次确定目标和展示路径。AI 开火后交还玩家回合。若我方损失飞机且仍有飞机存活，则先进入 `chest`。任一方损失全部飞机即进入 `over`，写入战绩，再显示结算。复盘读取本局棋盘，重开只沿用手动阵型。对局和布阵草稿驻留内存，[存档服务](../src/services/save.js)通过版本化本地存储保存战绩与设置。

## 新增或调整道具

| 环节 | 需要同步的代码和行为 |
|---|---|
| 定义与抽取 | [cards.js](../src/scenes/cards.js) 的 `list` 定义标识、名称、简述、提示和权重。开局按列表发牌。公开概率与抽取区间应一致，权重合计 100。 |
| 出牌 | [battle.js](../src/scenes/battle.js) 处理选牌、拖牌、目标校验和扣牌。分别检查点击、拖动、长按和取消路径，明确是否开火、记入命中率或交给 AI。 |
| 反馈 | [手牌](../src/render/card-view.js)负责插画、备用徽章和长按大图，[出牌动画](../src/render/card-cinematic.js)负责过场。检查[首页扇形牌组](../src/render/home-hand.js)、[玩法说明](../src/scenes/guide.js)、对局热区和[宝箱揭牌](../src/render/chest.js)能否正确显示新增卡牌。 |
| 补给 | [chest.js](../src/scenes/chest.js) 在第 3 次有效点击时调用 `cards.draw`，展示和飞入动画结束后才调用 `cards.supply`。抽牌使用独立的 `drawRng`，不改变 AI 随机序列。 |
| 资源 | 新增独立牌图时检查首页加载、H5 首屏预载和缺图回退。新音效需核对 [音频服务](../src/services/audio.js)的允许列表与 `assets/sfx/` 下的文件。 |

## 构建与验证

- 配置源是 `config/*.json`。[构建脚本](../tools/build.mjs)会更新根目录的 `game.json`、`project.config.json` 和运行时的 `src/config-data.js`。
- `npm run verify` 执行工程自检、冒烟、微信接口契约和 Node 回归测试。[交互测试](../test/game-ui.mjs)注入模拟平台，用固定种子和 `app.frame()` 复现回合，可单独运行 `node --test test/game-ui.mjs`。
- `node tools/build.mjs --wx --tt --h5` 生成 `dist/wx`、`dist/tt`、`dist/h5`。[包体检查](../tools/check.mjs)汇总 `game.js`、`game.json`、`src/`、`config/` 和整个 `assets/`，主包预算为 4 MiB。
- `npm run preview` 启动本地 H5 预览。检查牌面裁切、选区透视和动画遮挡，再在目标设备上核验触控、旋转与前后台切换。
