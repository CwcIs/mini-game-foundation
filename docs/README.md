# 起飞吧！机长 · 界面与设计档案

## 当前界面

当前版本采用横屏布局，见[雷达选区浏览器截图](captain-radar.jpg)和[项目架构](architecture.md)。下表中的三张竖屏截图保留作历史对照。

| 画面 | 入口和操作 |
|---|---|
| [首页](captain-home.png) | 「开始对战」随机布置双方飞机，直接进入对局。「手动布阵」可以自选阵型。「玩法说明」可试点机头、机身和空格。 |
| [手动布阵](captain-placement.png) | 点格放置机头，拖动飞机调整位置，旋转改变朝向。可以随机布置或清空重摆。放满 3 架且不重叠、不越界后确认开局。 |
| [对局](captain-battle.png) | 点格开火，或按住滑动预览坐标，松手选定，移出棋盘后松手取消。底部为手牌，右侧可调整雷达选区并确认扫描。 |

手动布阵时，可拖动机身、机翼或机尾调整位置，也可以选中后收回单架。退回首页再进入布阵界面，仍可编辑本次运行期间的草稿。

结算后可查看复盘，核对敌机位置与自己的选格记录。选择「再来一局」时，随机开局会重新布置双方飞机，手动开局则保留我方阵型，只重新随机布置对手的飞机。

### 画面与反馈

- 标题与飞行员使用本地插画，天空背景延展到屏幕边缘。核心内容使用 750×1334 设计坐标，按顶部胶囊和底部手势区调整布局。
- 棋盘用行列高亮辅助选格。灰点表示未中，金色星形表示击中，红色连块表示整架击落。命中机身后仍需在后续回合找出机头。
- 暂停菜单能查看玩法、调整设备支持的音效与振动。暂停期间计时与 AI 行动一起停止。中途退出需再次确认，本局不计入战绩。
- 可在仓库根目录运行 `npm run preview` 体验动画、选格和拖拽。运行 `npm run verify` 检查规范、规则、平台契约、输入、音效、布阵、界面交互与主循环。

### 生成当前界面快照

在仓库根目录运行以下命令。Node 录制当前场景的绘制指令，Python 使用 Pillow 重放为 PNG。调试输出写入 `dist/`，不会覆盖归档图片。

```bash
node tools/snapshot.mjs dist/home.json home
python tools/snapshot.py dist/home.json dist/home.png
node tools/snapshot.mjs dist/placement.json placement
python tools/snapshot.py dist/placement.json dist/placement.png
node tools/snapshot.mjs dist/battle.json battle
python tools/snapshot.py dist/battle.json dist/battle.png
```

另可录制 `home-rules`、`pause`、`result`、`review` 和 `placeholder`。离线快照模拟 375×812、2 倍像素密度的屏幕，适合检查版面。字体和动画手感仍以真机为准。

## 历史设计档

[v0.1.0](v0.1.0/README.md) 保存初版糖果风设计及[基础规则](v0.1.0/rules.md)。当前玩法保留初版飞机形状、开火判定、胜负条件和 AI 策略，新增了手动布阵。旧稿的配色、尺寸和交互流程仅用于历史对照。[preview-wx.png](preview-wx.png) 是早期对局快照。

项目开发规范见 [SPEC.md](../SPEC.md)，当前运行和构建方式见 [项目说明](../README.md)。

### 归档目录

```
docs/
  README.md              版本索引（本文件）
  captain-*.png          当前首页、手动布阵与对局预览
  preview-wx.png         历史对局快照
  vX.Y.Z/                一个版本一个目录，版本号与 package.json / CHANGELOG 对齐
    README.md            本版设计范围、已交付 / 待补、变更记录
    rules.md             玩法规则规格：几何、布阵、判定、AI、待确认清单
    design-system.md     设计规范：token 用法、尺寸、状态、落地注意
    tokens.json          对应版本设计稿的颜色、字号、尺寸等变量
    flow.md              整体链路：界面状态机、跳转条件、平台能力挂点
    ui/
      *.png              设计图（交付物，2x 输出）
      src/*.py           渲染源（可复现，改完重跑即可）
```

### 设计图编号

| 前缀 | 用途 |
|---|---|
| `0x` | 设计规范 / 组件库 |
| `1x` | 首页、大厅、入口 |
| `2x` | 核心玩法与交互态 |
| `3x` | 结算、奖励、弹窗 |
| `4x` | 排行、设置、其他二级页 |
| `9x` | 链路图（状态机） |

### 重新生成历史设计稿

```bash
python tools/ui/render.py --ver v0.1.0     # 渲染指定版本全部设计图
python tools/ui/render.py --only 00        # 只渲染 id 前缀命中的
python tools/ui/render.py --list           # 只列清单
```

- 使用 Python 3、Pillow 和 NumPy。当前界面快照只需要 Python 的 Pillow 库。
- 设计稿统一 750×1334 设计坐标，按 `tokens.meta.design.scale`（默认 2）输出 PNG。
- 历史设计图由代码生成。调整对应版本的 `ui/src/*.py` 或 `tokens.json` 后重跑即可。

### 初版设计稿约定

1. **设计坐标 750×1334 竖屏**，稿面只画内容区。刘海、胶囊、手势条由视口换算（SPEC-R5.3）。
2. **颜色、圆角、字号取自 `tokens.json`**，修改变量后重新生成图片。
3. **按钮热区 ≥ 88**，主按钮 112 高，圆角 40 起。棋格尺寸另见对应版本的设计规范。
4. **只用系统字体**（SPEC-R5.5），字重只有常规 / 粗体两档。
5. **每张图须能用 Canvas 绘制**。阴影可用近似绘制或预烘焙图。
6. **动效单独用文字描述**在 `flow.md`，不靠多张静帧猜。

### 版本索引

| 版本 | 日期 | 主题 | 设计图 | 链路 | 状态 |
|---|---|---|---|---|---|
| [v0.1.0](v0.1.0/README.md) | 2026-11-28 | 飞机棋玩法首版 | 00 设计系统 / 01 组件 / 10 首页 / 20 对局 / 30 结算 / 90 链路 | [初版流程](v0.1.0/flow.md) | 已归档 |
