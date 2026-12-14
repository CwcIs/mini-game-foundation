"""糖果风 UI 图渲染工具（Pillow，零浏览器依赖）。

设计坐标固定 750×1334，内部按 scale 放大输出（默认 2x）。
只做设计稿渲染，不进游戏包，故允许使用 numpy / Pillow。
"""

import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_REG = r"C:\Windows\Fonts\msyh.ttc"
FONT_FALLBACKS = [
    r"C:\Windows\Fonts\msyh.ttc",
    "/System/Library/Fonts/PingFang.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]

_fonts = {}


def font(size, bold=True):
    key = (int(size), bool(bold))
    if key in _fonts:
        return _fonts[key]
    candidates = ([FONT_BOLD, FONT_REG] if bold else [FONT_REG, FONT_BOLD]) + FONT_FALLBACKS
    loaded = None
    for path in candidates:
        try:
            loaded = ImageFont.truetype(path, max(int(size), 6))
            break
        except Exception:
            continue
    if loaded is None:
        loaded = ImageFont.load_default()
    _fonts[key] = loaded
    return loaded


def color(value):
    """#RGB / #RRGGBB / #RRGGBBAA / rgb() / rgba() -> RGBA tuple。"""
    if value is None:
        return None
    if isinstance(value, tuple):
        return value
    text = str(value).strip()
    if text.startswith("#"):
        hexv = text[1:]
        if len(hexv) == 3:
            hexv = "".join(ch * 2 for ch in hexv)
        if len(hexv) == 8:
            return (int(hexv[0:2], 16), int(hexv[2:4], 16), int(hexv[4:6], 16), int(hexv[6:8], 16))
        return (int(hexv[0:2], 16), int(hexv[2:4], 16), int(hexv[4:6], 16), 255)
    if text.startswith("rgb"):
        nums = [float(p.strip()) for p in text[text.index("(") + 1 : text.rindex(")")].split(",")]
        alpha = nums[3] if len(nums) > 3 else 1.0
        return (int(nums[0]), int(nums[1]), int(nums[2]), int(round(alpha * 255)))
    raise ValueError("无法解析颜色: %r" % (value,))


def _gradient_image(w, h, c1, c2, angle=90):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rad = math.radians(angle)
    proj = xx * math.cos(rad) + yy * math.sin(rad)
    span = float(proj.max() - proj.min())
    t = (proj - proj.min()) / (span if span else 1.0)
    rgb = np.zeros((h, w, 3), np.float32)
    for i in range(3):
        rgb[:, :, i] = c1[i] + (c2[i] - c1[i]) * t
    rgba = np.dstack([rgb, np.full((h, w), 255, np.float32)]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


class Canvas(object):
    """设计坐标系画布：所有入参都是设计像素（750×1334）。"""

    def __init__(self, tokens, width=None, height=None):
        design = tokens["meta"]["design"]
        self.tokens = tokens
        self.w = int(width or design["width"])
        self.h = int(height or design["height"])
        self.scale = float(design.get("scale", 2))
        self.img = Image.new("RGBA", (int(self.w * self.scale), int(self.h * self.scale)), (255, 255, 255, 255))
        self.draw = ImageDraw.Draw(self.img)

    # ---------- 基础 ----------

    def px(self, value):
        return int(round(value * self.scale))

    def box(self, x, y, w, h):
        return [self.px(x), self.px(y), self.px(x + w), self.px(y + h)]

    def background(self, top, bottom, angle=90):
        self.gradient(0, 0, self.w, self.h, top, bottom, 0, angle)

    def gradient(self, x, y, w, h, c1, c2, radius=0, angle=90):
        pw, ph = self.px(w), self.px(h)
        if pw <= 0 or ph <= 0:
            return
        image = _gradient_image(pw, ph, color(c1)[:3], color(c2)[:3], angle)
        if radius:
            mask = Image.new("L", (pw, ph), 0)
            ImageDraw.Draw(mask).rounded_rectangle([0, 0, pw - 1, ph - 1], self.px(radius), fill=255)
            image.putalpha(mask)
        self.img.paste(image, (self.px(x), self.px(y)), image)

    def rect(self, x, y, w, h, fill=None, radius=0, stroke=None, stroke_w=2, shadow=None):
        if shadow:
            self._shadow(x, y, w, h, radius, shadow)
        if fill is not None:
            self.draw.rounded_rectangle(self.box(x, y, w, h), self.px(radius), fill=color(fill))
        if stroke is not None:
            self.draw.rounded_rectangle(
                self.box(x, y, w, h), self.px(radius), outline=color(stroke), width=max(1, self.px(stroke_w))
            )

    def circle(self, cx, cy, r, fill, stroke=None, stroke_w=4):
        self.draw.ellipse(
            [self.px(cx - r), self.px(cy - r), self.px(cx + r), self.px(cy + r)],
            fill=color(fill),
            outline=color(stroke) if stroke else None,
            width=max(1, self.px(stroke_w)) if stroke else 0,
        )

    def blob(self, cx, cy, r, fill):
        """半透明装饰圆：必须走独立图层做 alpha 混合。"""
        size = self.px(r * 2)
        if size <= 0:
            return
        layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        ImageDraw.Draw(layer).ellipse([0, 0, size - 1, size - 1], fill=color(fill))
        self._composite(layer, self.px(cx - r), self.px(cy - r))

    def line(self, x1, y1, x2, y2, fill, width=2):
        self.draw.line([self.px(x1), self.px(y1), self.px(x2), self.px(y2)], fill=color(fill), width=max(1, self.px(width)))

    # ---------- 文本 ----------

    def text_width(self, text, size, bold=True, tracking=0):
        f = font(self.px(size), bold)
        return f.getlength(str(text)) / self.scale + tracking * max(len(str(text)) - 1, 0)

    def text(self, text, x, y, size, fill=None, bold=True, anchor="lm", tracking=0, opacity=1.0):
        text = str(text)
        f = font(self.px(size), bold)
        col = color(fill or self.tokens["color"]["ink"])
        if opacity < 1.0:
            col = (col[0], col[1], col[2], int(col[3] * opacity))
        if not tracking:
            self.draw.text((self.px(x), self.px(y)), text, font=f, fill=col, anchor=anchor)
            return
        width = f.getlength(text) + self.px(tracking) * max(len(text) - 1, 0)
        start = self.px(x)
        if anchor[0] == "m":
            start -= width / 2
        elif anchor[0] == "r":
            start -= width
        cursor = start
        for ch in text:
            self.draw.text((cursor, self.px(y)), ch, font=f, fill=col, anchor="l" + anchor[1])
            cursor += f.getlength(ch) + self.px(tracking)

    # ---------- 组件 ----------

    def pill(self, x, y, w, h, label, top, bottom, depth_color, text_size=40, text_color="#ffffff", shadow=None, depth=10):
        if shadow:
            self._shadow(x, y, w, h + depth, h / 2.0, shadow)
        radius = h / 2.0
        self.draw.rounded_rectangle(self.box(x, y + depth, w, h), self.px(radius), fill=color(depth_color))
        self.gradient(x, y, w, h, top, bottom, radius)
        self.text(label, x + w / 2.0, y + h / 2.0, text_size, text_color, anchor="mm")

    def chip(self, x, y, label, fill, text_color, size=24, pad_x=22, height=52, bold=True):
        width = self.text_width(label, size, bold) + pad_x * 2
        self.rect(x, y, width, height, fill, height / 2.0)
        self.text(label, x + width / 2.0, y + height / 2.0, size, text_color, bold, "mm")
        return width

    def star(self, cx, cy, r, fill, points=5, inner=0.45, rotation=-90):
        verts = []
        for i in range(points * 2):
            radius = r if i % 2 == 0 else r * inner
            angle = math.radians(rotation + i * 180.0 / points)
            verts.append((self.px(cx + math.cos(angle) * radius), self.px(cy + math.sin(angle) * radius)))
        self.draw.polygon(verts, fill=color(fill))

    def sparkle(self, cx, cy, r, fill):
        k = 0.22 * r
        verts = [(cx, cy - r), (cx + k, cy - k), (cx + r, cy), (cx + k, cy + k), (cx, cy + r), (cx - k, cy + k), (cx - r, cy), (cx - k, cy - k)]
        self.draw.polygon([(self.px(p[0]), self.px(p[1])) for p in verts], fill=color(fill))

    def confetti(self, seed, x, y, w, h, colors, count=26, size_min=8, size_max=18):
        rnd = random.Random(seed)
        for _ in range(count):
            cx = x + rnd.random() * w
            cy = y + rnd.random() * h
            s = rnd.uniform(size_min, size_max)
            c = colors[rnd.randrange(len(colors))]
            if rnd.random() < 0.45:
                self.sparkle(cx, cy, s, c)
            else:
                self.circle(cx, cy, s * 0.62, c)

    # ---------- 阴影 / 合成 ----------

    def _shadow(self, x, y, w, h, radius, spec):
        blur = self.px(spec.get("blur", 24))
        dx = self.px(spec.get("dx", 0))
        dy = self.px(spec.get("dy", 10))
        col = color(spec.get("color", "rgba(232,80,142,0.18)"))
        pad = int(blur * 2.4) + 2
        left, top = self.px(x) + dx - pad, self.px(y) + dy - pad
        size = (self.px(w) + pad * 2, self.px(h) + pad * 2)
        layer = Image.new("RGBA", size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).rounded_rectangle(
            [pad, pad, pad + self.px(w), pad + self.px(h)], self.px(radius), fill=col
        )
        layer = layer.filter(ImageFilter.GaussianBlur(blur))
        self._composite(layer, left, top)

    def _composite(self, layer, left, top):
        x0, y0 = max(left, 0), max(top, 0)
        x1 = min(left + layer.width, self.img.width)
        y1 = min(top + layer.height, self.img.height)
        if x1 <= x0 or y1 <= y0:
            return
        cropped = layer.crop((x0 - left, y0 - top, x1 - left, y1 - top))
        self.img.alpha_composite(cropped, (x0, y0))

    # ---------- 输出 ----------

    def save(self, path):
        folder = os.path.dirname(os.path.abspath(path))
        if folder:
            os.makedirs(folder, exist_ok=True)
        self.img.convert("RGB").save(path, "PNG", optimize=True)
        return path
