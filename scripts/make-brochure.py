"""One-off brochure generator. Run with: python scripts/make-brochure.py
Outputs public/brochure/strot-school-brochure.pdf and .png
"""
from PIL import Image, ImageDraw, ImageFont
import textwrap
import os

# ---- canvas: A4 @ 150dpi ----
W, H = 1240, 1754
BG = (245, 245, 241)
GREEN = (12, 122, 68)
GREEN_DARK = (10, 86, 54)
GREEN_SOFT = (225, 242, 232)
ACCENT = (31, 168, 85)
INK = (27, 38, 36)
INK_SOFT = (78, 95, 89)
INK_FAINT = (124, 139, 132)
WHITE = (255, 255, 255)
LINE = (215, 220, 209)

FONTS = "C:/Windows/Fonts/"
def F(name, size):
    return ImageFont.truetype(FONTS + name, size)

f_tagline = F("segoeuib.ttf", 15)
f_h1 = F("georgiab.ttf", 46)
f_body = F("segoeui.ttf", 22)
f_body_sm = F("segoeui.ttf", 19)
f_bold = F("segoeuib.ttf", 22)
f_label = F("segoeuib.ttf", 17)
f_qr_label = F("segoeuib.ttf", 20)
f_footer = F("segoeui.ttf", 18)
f_footer_b = F("segoeuib.ttf", 18)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

def wrap_text(text, font, max_width, draw):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if draw.textlength(trial, font=font) <= max_width:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines

def draw_wrapped(draw, xy, text, font, max_width, fill, line_height):
    x, y = xy
    for line in wrap_text(text, font, max_width, draw):
        draw.text((x, y), line, font=font, fill=fill)
        y += line_height
    return y

MARGIN = 90

# ---- header band ----
HEADER_H = 210
d.rectangle([0, 0, W, HEADER_H], fill=GREEN_DARK)
logo = Image.open("public/images/logo-icon.png").convert("RGBA").resize((110, 110), Image.LANCZOS)
img.paste(logo, (MARGIN, 50), logo)
d.text((MARGIN + 130, 62), "STROT", font=F("georgiab.ttf", 44), fill=WHITE)
d.text((MARGIN + 132, 122), "FROM SOURCES TO RESOURCES", font=f_tagline, fill=(191, 232, 210))
d.text((W - MARGIN, 80), "For Schools & Teachers", font=F("segoeuib.ttf", 22), fill=WHITE, anchor="ra")
d.text((W - MARGIN, 112), "strotindia.org", font=f_body_sm, fill=(191, 232, 210), anchor="ra")

y = HEADER_H + 60

# ---- headline ----
y = draw_wrapped(d, (MARGIN, y), "Help the Right Books Reach the Right Students", f_h1, W - 2 * MARGIN, GREEN_DARK, 54)
y += 20

# ---- intro ----
intro = (
    "Every year, valuable academic books, reference material and coaching modules go unused "
    "after students complete Classes 9–12 and competitive examinations. At the same time, "
    "other capable, motivated students may find some of these resources difficult to access. "
    "STROT is a community initiative connecting useful academic resources with learners who "
    "can benefit from them — through thoughtful matching, not indiscriminate collection."
)
y = draw_wrapped(d, (MARGIN, y), intro, f_body, W - 2 * MARGIN, INK_SOFT, 32)
y += 30

d.line([(MARGIN, y), (W - MARGIN, y)], fill=LINE, width=2)
y += 35

# ---- what we ask ----
d.text((MARGIN, y), "How your school can help", font=F("georgiab.ttf", 28), fill=GREEN_DARK)
y += 48
asks = [
    "Nominate a teacher or coordinator as our point of contact",
    "Help identify genuine student resource requirements",
    "Support students in submitting requests",
    "Help coordinate handovers when a match is found",
]
for a in asks:
    d.ellipse([MARGIN, y + 6, MARGIN + 10, y + 16], fill=ACCENT)
    y = draw_wrapped(d, (MARGIN + 26, y), a, f_body_sm, W - 2 * MARGIN - 26, INK, 28) + 6
y += 10

d.text((MARGIN, y), "No fee. No large administrative burden. Resources are free for students.",
       font=F("segoeuii.ttf", 19), fill=INK_FAINT)
y += 55

d.line([(MARGIN, y), (W - MARGIN, y)], fill=LINE, width=2)
y += 40

# ---- QR codes ----
d.text((MARGIN, y), "Get started — scan to open the form", font=F("georgiab.ttf", 28), fill=GREEN_DARK)
y += 50

qr_size = 260
gap = 60
box_w = (W - 2 * MARGIN - gap) // 2

def qr_block(x, top, qr_path, title, subtitle):
    d.rounded_rectangle([x, top, x + box_w, top + qr_size + 110], radius=14, outline=LINE, width=2, fill=WHITE)
    qr = Image.open(qr_path).convert("RGB").resize((qr_size, qr_size), Image.LANCZOS)
    qx = x + (box_w - qr_size) // 2
    img.paste(qr, (qx, top + 16))
    d.text((x + box_w // 2, top + qr_size + 34), title, font=f_qr_label, fill=GREEN_DARK, anchor="ma")
    d.text((x + box_w // 2, top + qr_size + 64), subtitle, font=f_body_sm, fill=INK_SOFT, anchor="ma")

qr_block(MARGIN, y, "public/qr/schools.png", "Register Your School", "Partner with STROT")
qr_block(MARGIN + box_w + gap, y, "public/qr/request-books.png", "Request Resources", "For your students")
y += qr_size + 110 + 45

# ---- coordinator fill-in ----
d.rounded_rectangle([MARGIN, y, W - MARGIN, y + 130], radius=14, fill=GREEN_SOFT)
d.text((MARGIN + 30, y + 22), "Our STROT Coordinator", font=f_label, fill=GREEN_DARK)
d.text((MARGIN + 30, y + 58), "Name: ______________________________", font=f_body_sm, fill=INK)
d.text((MARGIN + 30, y + 92), "Contact: ______________________________", font=f_body_sm, fill=INK)
d.text((W - MARGIN - 30, y + 58), "Once filled in, share this on your", font=f_footer, fill=INK_SOFT, anchor="ra")
d.text((W - MARGIN - 30, y + 84), "notice board and WhatsApp groups.", font=f_footer, fill=INK_SOFT, anchor="ra")
y += 130 + 40

# ---- footer ----
FOOTER_TOP = H - 130
d.line([(MARGIN, FOOTER_TOP), (W - MARGIN, FOOTER_TOP)], fill=LINE, width=2)
d.text((MARGIN, FOOTER_TOP + 25), "support@strotindia.org", font=f_footer_b, fill=GREEN_DARK)
d.text((MARGIN, FOOTER_TOP + 55), "WhatsApp: +91 95996 92405", font=f_footer, fill=INK_SOFT)
d.text((W - MARGIN, FOOTER_TOP + 25), "Pune · Pimpri-Chinchwad pilot", font=f_footer, fill=INK_SOFT, anchor="ra")
d.text((W - MARGIN, FOOTER_TOP + 55), "“Your journey with a resource may be complete. Its journey may not be.”",
       font=F("segoeuii.ttf", 17), fill=INK_FAINT, anchor="ra")

os.makedirs("public/brochure", exist_ok=True)
img.save("public/brochure/strot-school-brochure.png", optimize=True)
img.save("public/brochure/strot-school-brochure.pdf", "PDF", resolution=150.0)
print("done")
