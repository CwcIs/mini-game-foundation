"""90 · 链路图：冷启动 → 首页 → 布阵 → 回合循环 → 胜负 → 结算 → 再来一局。"""

import _common as K

BOX_X, BOX_W = 48, 400


def box(c, y, title, lines, accent, height=72):
    c.rect(BOX_X, y, BOX_W, height, fill=K.SURFACE, radius=26,
           shadow={"blur": 18, "dy": 8, "color": "rgba(59,42,79,0.10)"})
    c.rect(BOX_X + 14, y + 14, 8, height - 28, fill=accent, radius=4)
    c.text(title, BOX_X + 42, y + 30, 26, K.INK, True, "lm")
    for i, line in enumerate(lines):
        c.text(line, BOX_X + 42, y + 60 + i * 30, 19, K.SUB, False, "lm")


def arrow(c, x, y1, y2, color="#C9B5C4"):
    c.line(x, y1, x, y2 - 16, color, 3)
    c.draw.polygon([(c.px(x - 9), c.px(y2 - 18)), (c.px(x + 9), c.px(y2 - 18)), (c.px(x), c.px(y2))],
                   fill=color)


def draw(c):
    t = c.tokens["color"]
    c.background(t["bgTop"], t["bgBottom"])
    c.blob(700, 60, 240, "rgba(255,111,165,0.10)")
    c.blob(30, 1300, 280, "rgba(155,123,255,0.10)")

    c.text("对局链路", 48, 118, 48, K.INK, True, "lm")
    c.text("v0.1.0 · 冷启动 → 首页 → 对局 → 结算 → 再来一局", 48, 168, 22, K.SUB, False, "lm")

    box(c, 200, "冷启动 · 初始化", ["平台装配 / 读存档 / 静默登录 / 开菜单分享"], K.SKY)
    box(c, 312, "首页", ["开始对战 · 玩法说明 · 历史战绩"], K.PINK)
    box(c, 424, "随机布阵", ["双方各 3 架 · 每架 10 格 · 不重叠不出界"], K.MANGO)
    box(c, 536, "回合循环", [
        "玩家：点 1 格 → 判定",
        "未中 / 击中 → 换手；机头 → 击落",
        "AI：思考 0.6s → 点 1 格 → 判定",
    ], "#9B7BFF", height=160)
    box(c, 736, "胜负判定", ["任一方击落 3 架？未满 → 回到回合循环"], K.PINK_DEEP)
    box(c, 848, "结算", ["用时 / 开火 / 命中率 / 损失 · 胜或负"], K.MINT)
    box(c, 960, "行动", ["再来一局 → 重新布阵；分享战绩 / 返回首页"], K.INK)

    arrow(c, 248, 272, 312)
    arrow(c, 248, 384, 424)
    arrow(c, 248, 496, 536)
    arrow(c, 248, 696, 736)
    arrow(c, 248, 808, 848)
    arrow(c, 248, 920, 960)

    for y, label in [(292, "初始化完成"), (404, "点「开始对战」"), (516, "布阵完成 · 玩家先手"),
                     (716, "每次判定后检查"), (828, "任一方满 3 架"), (940, "胜利 / 惜败")]:
        c.text(label, 480, y, 20, K.SUB, False, "lm")

    c.text("降级与边界", 48, 1074, 24, K.INK, True, "lm")
    notes = [
        "切后台暂停 AI 计时，回前台继续（SPEC-R6.3）",
        "分享 / 广告不可用不阻塞结算（SPEC-R11.3 R10.6）",
        "对局不跨会话保存；战绩、最佳用时写本地存档（SPEC-R8.4）",
    ]
    for i, note in enumerate(notes):
        c.text("· " + note, 48, 1112 + i * 38, 20, K.SUB, False, "lm")

    c.text("设计坐标 750×1334 · 点击热区 ≥ 88", 375, 1296, 20, K.SUB, False, "mm")


SHEETS = [{"id": "90-flow", "height": 1334, "draw": draw}]
