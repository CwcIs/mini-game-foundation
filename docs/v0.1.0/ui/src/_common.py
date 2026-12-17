"""v0.1.0 设计稿共享件：飞机几何、棋盘、状态单元。

几何口径（与 rules.md 一致）：
    机头 1 格 + 机身 3 格 = 4 格（沿朝向）
    机翼 5 格，垂直于机身，落在「机头后一格」（机身第 2 格）
    机尾 3 格，垂直于机身，落在机身第 4 格
    整机去重后 10 格；朝向 0=右 1=下 2=左 3=上
"""

INK = "#3B2A4F"
SUB = "#7A688E"
PINK = "#FF6FA5"
PINK_DEEP = "#E8508E"
PINK_SOFT = "#FFD9E7"
MANGO = "#FFC24D"
MANGO_DEEP = "#F0A020"
MINT = "#3ED6A3"
SKY = "#57B8FF"
LINE = "#F2DFE9"
SURFACE = "#FFFFFF"

DIRECTIONS = [(1, 0), (0, 1), (-1, 0), (0, -1)]
DIR_NAME = ["右", "下", "左", "上"]

CELL_STYLE = {
    "u": ("#FBF5F9", LINE),
    "m": ("#F1EAF0", None),
    "h": ("#FFE7C2", None),
    "k": ("#FF8FB0", "#FF7FA6"),
    "p": ("#FFB8D2", "#FF9DBB"),
    "n": ("#FF5F9C", "#FF5F9C"),
    "d": ("#D9CFE2", None),
}


def plane_cells(nose, direction):
    dx, dy = DIRECTIONS[direction]
    px, py = -dy, dx
    fx, fy = nose
    fuselage = [(fx + dx * i, fy + dy * i) for i in range(4)]
    wx, wy = fuselage[1]
    wings = [(wx + px * i, wy + py * i) for i in range(-2, 3)]
    tx, ty = fuselage[3]
    tail = [(tx + px * i, ty + py * i) for i in range(-1, 2)]
    cells = []
    for cell in fuselage + wings + tail:
        if cell not in cells:
            cells.append(cell)
    return {"nose": nose, "fuselage": fuselage, "wings": wings, "tail": tail, "cells": cells}


def fits(plane, board=10):
    return all(0 <= x < board and 0 <= y < board for x, y in plane["cells"])


def blank_board():
    return [["u"] * 10 for _ in range(10)]


def place(grid, plane, state="p", nose_state="n"):
    for x, y in plane["cells"]:
        grid[y][x] = state
    nx, ny = plane["nose"]
    grid[ny][nx] = nose_state


def _marker(c, state, cx, cy, cell):
    if state == "m":
        c.circle(cx, cy, cell * 0.10, "#C9B5C4")
    elif state == "h":
        c.star(cx, cy, cell * 0.30, MANGO_DEEP, 4, 0.32)
    elif state == "k":
        pass  # 击落整机用实色块展示轮廓，不再逐格画叉
    elif state == "d":
        half = cell * 0.18
        c.line(cx - half, cy - half, cx + half, cy + half, "#8E7AA0", 2)
        c.line(cx + half, cy - half, cx - half, cy + half, "#8E7AA0", 2)
    elif state == "n":
        c.circle(cx, cy, cell * 0.12, "#FFFFFF")


def draw_board(c, x, y, cell, grid, card=True, radius=34):
    if card:
        c.rect(x - 14, y - 14, cell * 10 + 28, cell * 10 + 28, fill=SURFACE, radius=radius,
               shadow={"blur": 30, "dy": 14, "color": "rgba(232,80,142,0.14)"})
    pad = max(2.0, cell * 0.055)
    for r in range(10):
        for col in range(10):
            state = grid[r][col]
            fill, border = CELL_STYLE.get(state, CELL_STYLE["u"])
            cx = x + col * cell
            cy = y + r * cell
            # 飞机格、击落格彼此贴紧：整机读成一块轮廓，而不是散点
            tight = state in ("p", "n", "k")
            if tight:
                pad = max(1.2, cell * 0.03)
            c.rect(cx + pad, cy + pad, cell - pad * 2, cell - pad * 2, fill=fill,
                   radius=cell * 0.20 if not tight else cell * 0.12, stroke=border, stroke_w=1)
            _marker(c, state, cx + cell / 2.0, cy + cell / 2.0, cell)
            pad = max(2.0, cell * 0.055)


def pip_row(c, x, y, total, lost, size=26, gap=12, align="left"):
    """击落进度小方块：实心=已损失。"""
    width = total * size + (total - 1) * gap
    start = x if align == "left" else (x - width if align == "right" else x - width / 2.0)
    for i in range(total):
        px = start + i * (size + gap)
        if i < lost:
            c.rect(px, y, size, size, fill=PINK, radius=size * 0.32)
        else:
            c.rect(px, y, size, size, fill="#FFFFFF", radius=size * 0.32, stroke=PINK_SOFT, stroke_w=3)
    return width
