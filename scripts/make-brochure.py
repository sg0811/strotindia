"""School outreach brochure generator — English, Hindi, Marathi.
Run with: python scripts/make-brochure.py
Outputs public/brochure/strot-school-brochure-{en,hi,mr}.{pdf,png}
"""
from PIL import Image, ImageDraw, ImageFont
import os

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
MARGIN = 90

FONTS = "C:/Windows/Fonts/"

LATIN = {
    "h1": ("georgiab.ttf", None), "h2": ("georgiab.ttf", None),
    "body": ("segoeui.ttf", None), "body_sm": ("segoeui.ttf", None),
    "bold": ("segoeuib.ttf", None), "label": ("segoeuib.ttf", None),
    "italic": ("segoeuii.ttf", None), "tagline": ("segoeuib.ttf", None),
}
DEVANAGARI = {
    "h1": ("Nirmala.ttc", 1), "h2": ("Nirmala.ttc", 1),
    "body": ("Nirmala.ttc", 0), "body_sm": ("Nirmala.ttc", 0),
    "bold": ("Nirmala.ttc", 1), "label": ("Nirmala.ttc", 1),
    "italic": ("Nirmala.ttc", 0), "tagline": ("Nirmala.ttc", 1),
}

def font_for(lang, role, size):
    table = LATIN if lang == "en" else DEVANAGARI
    fname, index = table[role]
    if index is None:
        return ImageFont.truetype(FONTS + fname, size)
    return ImageFont.truetype(FONTS + fname, size, index=index)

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


EN = dict(
    eyebrow="For Schools & Teachers",
    headline="Help the Right Books Reach the Right Students",
    intro=(
        "Every year, valuable academic books, reference material and coaching modules go unused "
        "after students complete Classes 9-12 and competitive examinations. At the same time, "
        "other capable, motivated students may find some of these resources difficult to access. "
        "STROT is a community initiative connecting useful academic resources with learners who "
        "can benefit from them - through thoughtful matching, not indiscriminate collection."
    ),
    how_heading="How your school can help",
    asks=[
        "Nominate a teacher or coordinator as our point of contact",
        "Help identify genuine student resource requirements",
        "Support students in submitting requests",
        "Help coordinate handovers when a match is found",
    ],
    handover_note=(
        "Once you know which students need which resources, let us know - we'll arrange a "
        "slot to hand over the books directly to them."
    ),
    fee_note="No fee. No large administrative burden. Resources are free for students.",
    qr_heading="Get started - scan to open the form",
    qr1_title="Register Your School", qr1_sub="Partner with STROT",
    qr2_title="Request Resources", qr2_sub="For your students",
    coordinator_label="Our STROT Coordinator",
    name_label="Name: ______________________________",
    contact_label="Contact: ______________________________",
    share_note="Once filled in, share this on your\nnotice board and WhatsApp groups.",
    pilot_note="Pune - Pimpri-Chinchwad pilot",
    quote="“Your journey with a resource may be complete. Its journey may not be.”",
)

HI = dict(
    eyebrow="स्कूलों और शिक्षकों के लिए",
    headline="सही किताबें, सही विद्यार्थियों तक पहुंचाने में मदद करें",
    intro=(
        "हर साल, कक्षा 9-12 और प्रतियोगी परीक्षाएं पूरी करने वाले विद्यार्थियों की उपयोगी किताबें, "
        "संदर्भ सामग्री और कोचिंग मॉड्यूल अप्रयुक्त रह जाते हैं। वहीं, कुछ योग्य "
        "और मेहनती विद्यार्थियों को यह संसाधन प्राप्त करना मुश्किल हो सकता है। STROT एक सामुदायिक "
        "पहल है जो उपयोगी शैक्षिक संसाधनों को उन विद्यार्थियों से जोड़ती है जिन्हें उनकी वास्तव "
        "आवश्यकता है - सोच-समझकर मिलान के ज़रिए, न कि बिना सोचे-समझे संग्रह के ज़रिए।"
    ),
    how_heading="आपका विद्यालय कैसे मदद कर सकता है",
    asks=[
        "एक शिक्षक या समन्वयक को हमारे संपर्क बिंदु के रूप में नामांकित करें",
        "विद्यार्थियों की वास्तविक आवश्यकताओं की पहचान में मदद करें",
        "विद्यार्थियों को अनुरोध सबमिट करने में सहायता करें",
        "मिलान होने पर हैंडओवर समन्वयित करने में मदद करें",
    ],
    handover_note=(
        "एक बार जब आपको पता चल जाए कि किन विद्यार्थियों को किन संसाधनों की आवश्यकता है, "
        "तो हमें बताएं - हम विद्यार्थियों को सीधे किताबें सौंपने के लिए एक समय तय करेंगे।"
    ),
    fee_note="कोई शुल्क नहीं। कोई बड़ा प्रशासनिक बोझ नहीं। विद्यार्थियों के लिए संसाधन निःशुल्क हैं।",
    qr_heading="शुरू करें - फॉर्म खोलने के लिए स्कैन करें",
    qr1_title="अपना विद्यालय पंजीकृत करें", qr1_sub="STROT से जुड़ें",
    qr2_title="संसाधनों का अनुरोध करें", qr2_sub="अपने विद्यार्थियों के लिए",
    coordinator_label="हमारा STROT समन्वयक",
    name_label="नाम: ______________________________",
    contact_label="संपर्क: ______________________________",
    share_note="भरने के बाद, इसे अपने सूचना पट्ट और\nWhatsApp समूहों पर साझा करें।",
    pilot_note="पुणे - पिंपरी-चिंचवड़ पायलट",
    quote="“आपकी संसाधन यात्रा पूर्ण हो सकती है। इसकी यात्रा पूर्ण नहीं हुई हो।”",
)

MR = dict(
    eyebrow="शाळा आणि शिक्षकांसाठी",
    headline="योग्य पुस्तके योग्य विद्यार्थ्यांपर्यंत पोहोचवण्यास मदत करा",
    intro=(
        "दरवर्षी, इयत्ता 9-12 आणि स्पर्धा परीक्षा पूर्ण करणार्या विद्यार्थ्यांची उपयुक्त पुस्तके, "
        "संदर्भ साहित्य आणि कोचिंग मॉड्युल्स वापरली न जाता तशीच राहतात. "
        "त्याचवेळी, इतर सक्षम आणि मेहनती विद्यार्थ्यांना ही संसाधने मिळवणे कठीण जाऊ "
        "शकते. STROT ही एक सामुदायिक उपक्रम आहे जी उपयुक्त शैक्षणिक संसाधने खर्या गरजू "
        "विद्यार्थ्यांशी जोडते - विचारपूर्वक जुळणी करून, अंधाधुंद संकलनाद्वारे नव्हे."
    ),
    how_heading="तुमची शाळा कशी मदत करू शकते",
    asks=[
        "आमच्या संपर्कासाठी एक शिक्षक किंवा समन्वयक नेमा",
        "विद्यार्थ्यांच्या खर्या गरजा ओळखण्यास मदत करा",
        "विद्यार्थ्यांना विनंती सादर करण्यास मदत करा",
        "जुळणी केल्यानंतर हस्तांतरण समन्वयित करण्यास मदत करा",
    ],
    handover_note=(
        "एकदा तुम्हाला कळले की कोणत्या विद्यार्थ्यांना कोणती संसाधने हवी आहेत, आम्हाला कळवा - "
        "आम्ही विद्यार्थ्यांना थेट पुस्तके सुपूर्द करण्यासाठी वेळ ठरवू."
    ),
    fee_note="कोणतेही शुल्क नाही. मोठा प्रशासकीय भार नाही. विद्यार्थ्यांसाठी संसाधने मोफत आहेत.",
    qr_heading="सुरुवात करा - फॉर्म उघडण्यासाठी स्कॅन करा",
    qr1_title="तुमची शाळा नोंदणी करा", qr1_sub="STROT सोबत भागीदारी",
    qr2_title="संसाधनांची विनंती करा", qr2_sub="तुमच्या विद्यार्थ्यांसाठी",
    coordinator_label="आमचा STROT समन्वयक",
    name_label="नाव: ______________________________",
    contact_label="संपर्क: ______________________________",
    share_note="भरल्यानंतर, हे तुमच्या सूचना फलकावर आणि\nWhatsApp गटांवर शेअर करा.",
    pilot_note="पुणे - पिंपरी-चिंचवड पायलट",
    quote="“तुमचा संसाधनासोबतीचा प्रवास पूर्ण झाला असेल. त्याचा प्रवास पूर्ण झाला नसेल.”",
)

CONTENT = {"en": EN, "hi": HI, "mr": MR}


def make_brochure(lang):
    c = CONTENT[lang]
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)

    f_h1 = font_for(lang, "h1", 42 if lang != "en" else 46)
    f_h2 = font_for(lang, "h2", 26 if lang != "en" else 28)
    f_body = font_for(lang, "body", 21 if lang != "en" else 22)
    f_body_sm = font_for(lang, "body_sm", 18 if lang != "en" else 19)
    f_label = font_for(lang, "label", 17)
    f_qr_label = font_for(lang, "bold", 19 if lang != "en" else 20)
    f_footer = font_for(lang, "body_sm", 17 if lang != "en" else 18)
    f_footer_b = font_for(lang, "bold", 17 if lang != "en" else 18)
    f_italic = font_for(lang, "italic", 16)
    f_eyebrow = font_for(lang, "bold", 20 if lang != "en" else 22)
    f_header_small = font_for(lang, "body_sm", 17 if lang != "en" else 18)

    HEADER_H = 210
    d.rectangle([0, 0, W, HEADER_H], fill=GREEN_DARK)
    logo = Image.open("public/images/logo-icon.png").convert("RGBA").resize((110, 110), Image.LANCZOS)
    img.paste(logo, (MARGIN, 50), logo)
    d.text((MARGIN + 130, 62), "STROT", font=font_for("en", "h1", 44), fill=WHITE)
    d.text((MARGIN + 132, 122), "FROM SOURCES TO RESOURCES", font=font_for("en", "tagline", 15), fill=(191, 232, 210))
    d.text((W - MARGIN, 80), c["eyebrow"], font=f_eyebrow, fill=WHITE, anchor="ra")
    d.text((W - MARGIN, 116), "strotindia.org", font=f_header_small, fill=(191, 232, 210), anchor="ra")

    y = HEADER_H + 55
    y = draw_wrapped(d, (MARGIN, y), c["headline"], f_h1, W - 2 * MARGIN, GREEN_DARK, 52 if lang != "en" else 54)
    y += 18

    y = draw_wrapped(d, (MARGIN, y), c["intro"], f_body, W - 2 * MARGIN, INK_SOFT, 32)
    y += 28

    d.line([(MARGIN, y), (W - MARGIN, y)], fill=LINE, width=2)
    y += 32

    d.text((MARGIN, y), c["how_heading"], font=f_h2, fill=GREEN_DARK)
    y += 46
    for a in c["asks"]:
        d.ellipse([MARGIN, y + 6, MARGIN + 10, y + 16], fill=ACCENT)
        y = draw_wrapped(d, (MARGIN + 26, y), a, f_body_sm, W - 2 * MARGIN - 26, INK, 27) + 5
    y += 8

    y = draw_wrapped(d, (MARGIN, y), c["handover_note"], f_italic, W - 2 * MARGIN, GREEN_DARK, 25)
    y += 12
    y = draw_wrapped(d, (MARGIN, y), c["fee_note"], f_italic, W - 2 * MARGIN, INK_FAINT, 24)
    y += 30

    d.line([(MARGIN, y), (W - MARGIN, y)], fill=LINE, width=2)
    y += 35

    d.text((MARGIN, y), c["qr_heading"], font=f_h2, fill=GREEN_DARK)
    y += 48

    qr_size = 250
    gap = 60
    box_w = (W - 2 * MARGIN - gap) // 2

    def qr_block(x, top, qr_path, title, subtitle):
        d.rounded_rectangle([x, top, x + box_w, top + qr_size + 110], radius=14, outline=LINE, width=2, fill=WHITE)
        qr = Image.open(qr_path).convert("RGB").resize((qr_size, qr_size), Image.LANCZOS)
        qx = x + (box_w - qr_size) // 2
        img.paste(qr, (qx, top + 16))
        d.text((x + box_w // 2, top + qr_size + 32), title, font=f_qr_label, fill=GREEN_DARK, anchor="ma")
        d.text((x + box_w // 2, top + qr_size + 64), subtitle, font=f_body_sm, fill=INK_SOFT, anchor="ma")

    qr_block(MARGIN, y, "public/qr/schools.png", c["qr1_title"], c["qr1_sub"])
    qr_block(MARGIN + box_w + gap, y, "public/qr/request-books.png", c["qr2_title"], c["qr2_sub"])
    y += qr_size + 110 + 40

    box_h = 140
    d.rounded_rectangle([MARGIN, y, W - MARGIN, y + box_h], radius=14, fill=GREEN_SOFT)
    d.text((MARGIN + 30, y + 20), c["coordinator_label"], font=f_label, fill=GREEN_DARK)
    d.text((MARGIN + 30, y + 56), c["name_label"], font=f_body_sm, fill=INK)
    d.text((MARGIN + 30, y + 94), c["contact_label"], font=f_body_sm, fill=INK)
    share_lines = c["share_note"].split("\n")
    sy = y + 40
    for line in share_lines:
        d.text((W - MARGIN - 30, sy), line, font=f_footer, fill=INK_SOFT, anchor="ra")
        sy += 28

    FOOTER_TOP = H - 130
    d.line([(MARGIN, FOOTER_TOP), (W - MARGIN, FOOTER_TOP)], fill=LINE, width=2)
    d.text((MARGIN, FOOTER_TOP + 25), "support@strotindia.org", font=f_footer_b, fill=GREEN_DARK)
    d.text((MARGIN, FOOTER_TOP + 55), "WhatsApp: +91 95996 92405", font=f_footer, fill=INK_SOFT)
    d.text((W - MARGIN, FOOTER_TOP + 25), c["pilot_note"], font=f_footer, fill=INK_SOFT, anchor="ra")
    d.text((W - MARGIN, FOOTER_TOP + 55), c["quote"], font=f_italic, fill=INK_FAINT, anchor="ra")

    os.makedirs("public/brochure", exist_ok=True)
    img.save(f"public/brochure/strot-school-brochure-{lang}.png", optimize=True)
    img.save(f"public/brochure/strot-school-brochure-{lang}.pdf", "PDF", resolution=150.0)


for lang in ("en", "hi", "mr"):
    make_brochure(lang)
    print(f"{lang} done")
