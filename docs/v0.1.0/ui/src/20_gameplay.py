"""20 · 对局：敌方棋盘（主交互）+ 我方舰队（状态）+ 回合提示。

坐标与 src/scenes/battle.js 的 LAYOUT 保持一致：
HUD 168、棋盘 284/58、横幅 896、我方棋盘 1010/27、右栏 360。
"""

import _common as K

ENEMY_PLANES = [
    K.plane_cells((3, 2), 1),   # 一号机 朝下：已中 3 格
    K.plane_cells((7, 7), 2),   # 二号机 朝左：机头被点，已击落
    K.plane_cells((7, 1), 1),   # 三号机 朝下：未发现
]
OWN_PLANES = [
    K.plane_cells((1, 2), 0),   # 一号机 朝右：受损
    K.plane_cells((3, 6), 1),   # 二号机 朝下：已击落
    K.plane_cells((5, 4), 0),   # 三号机 朝右：完好
]

PLAYER_HITS = {(3, 3), (3, 4), (1, 3)}
PLAYER_MISSES = {(0, 0), (1, 1), (2, 7), (5, 5), (8, 8), (9, 0), (0, 6), (9, 9)}
AI_HITS = {(2, 3), (3, 2)}
AI_MISSES = {(0, 9), (9, 0), (7, 5), (8, 6), (6, 9), (0, 6)}


def enemy_grid():
    grid = K.blank_board()
    for cell in ENEMY_PLANES[1]["cells"]:
        grid[cell[1]][cell[0]] = "k"
    for x, y in PLAYER_HITS:
        grid[y][x] = "h"
    for x, y in PLAYER_MISSES:
        grid[y][x] = "m"
    return grid


def own_grid():
    grid = K.blank_board()
    K.place(grid, OWN_PLANES[0], "p", "n")
    K.place(grid, OWN_PLANES[2], "p", "n")
    for cell in OWN_PLANES[1]["cells"]:
        grid[cell[1]][cell[0]] = "d"
    for x, y in AI_HITS:
        grid[y][x] = "h"
    for x, y in AI_MISSES:
        grid[y][x] = "m"
    return grid


def legend(c, x, y, state, label, cell=26):
    fill, border = K.CELL_STYLE[state]
    c.rect(x, y, cell, cell, fill=fill, radius=7, stroke=border, stroke_w=1)
    K._marker(c, state, x + cell / 2.0, y + cell / 2.0, cell)
    c.text(label, x + cell + 10, y + cell / 2.0, 20, K.SUB, False, "lm")


def draw(c):
    t = c.tokens["color"]
    c.background(t["bgTop"], t["bgBottom"])
    c.blob(710, 60, 220, "rgba(255,111,165,0.10)")
    c.blob(30, 1320, 260, "rgba(87,184,255,0.08)")

    # 顶部战况
    c.rect(48, 168, 654, 96, fill=K.SURFACE, radius=40, shadow={"blur": 24, "dy": 10, "color": "rgba(232,80,142,0.12)"})
    c.text("我方损失", 84, 200, 20, K.SUB, False, "lm")
    K.pip_row(c, 84, 220, 3, 1, size=22, gap=10)
    c.text("已击落", 666, 200, 20, K.SUB, False, "rm")
    K.pip_row(c, 666, 220, 3, 1, size=22, gap=10, align="right")
    c.chip(297, 194, "你的回合", K.PINK_SOFT, K.PINK_DEEP, 24, 26, 50)

    # 敌方棋盘
    K.draw_board(c, 85, 284, 58, enemy_grid())

    # 回合提示
    c.rect(48, 896, 654, 64, fill=K.PINK_SOFT, radius=32)
    c.circle(92, 928, 9, K.PINK)
    c.text("轮到你 · 点击敌方棋盘开火", 116, 928, 26, K.PINK_DEEP, True, "lm")

    # 我方舰队
    c.text("我的舰队", 48, 988, 26, K.INK, True, "lm")
    K.draw_board(c, 48, 1010, 27, own_grid(), radius=26)

    # 舰队状态
    c.text("舰队状态", 360, 988, 24, K.INK, True, "lm")
    rows = [("01 号机", "受损", K.MANGO_DEEP, "#FFE7C2"), ("02 号机", "击落", K.PINK_DEEP, K.PINK_SOFT), ("03 号机", "完好", "#1F9E74", "#D8F7EC")]
    y = 1018
    for name, state, fg, bg in rows:
        c.text(name, 360, y + 18, 24, K.INK, True, "lm")
        c.chip(565, y, state, bg, fg, 20, 18, 40)
        y += 46

    # 图例
    c.text("图例", 360, 1164, 24, K.INK, True, "lm")
    legend(c, 360, 1188, "u", "未探明")
    legend(c, 530, 1188, "m", "未中")
    legend(c, 360, 1242, "h", "击中")
    legend(c, 530, 1242, "k", "击落")

    c.text("已开火 12 次 · 命中 4 次 · 用时 01:37", 375, 1312, 20, K.SUB, False, "mm")


SHEETS = [{"id": "20-gameplay", "height": 1334, "draw": draw}]
