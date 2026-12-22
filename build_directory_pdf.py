#!/usr/bin/env python3
"""Build the printable Spokane Resource Bridge directory PDF from organizations.json."""

from __future__ import annotations

import json
import re
from pathlib import Path

from reportlab.lib.colors import Color, HexColor, white
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Flowable,
    Frame,
    HRFlowable,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT / "organizations.json"
OUT_PATH = ROOT / "Spokane_Resource_Bridge_Directory_2026-12-22.pdf"
AFH_PDF = "Spokane_Adult_Family_Homes_Directory_2026-12-19.pdf"
PRINT_DATE = "December 22, 2026"
PRINT_DATE_SHORT = "Dec 22, 2026"
EMAIL = "spokanerenewalresources@gmail.com"

NAVY = HexColor("#1e3a5f")
NAVY_DARK = HexColor("#16324f")
INK = HexColor("#1c1917")
MUTED = HexColor("#44403c")
LINE = HexColor("#d6d3d1")
CARD_BORDER = HexColor("#cbd5e1")
PILL_BG = HexColor("#eef2f6")
PILL_WARM = HexColor("#fff4d6")
PAGE_BG = white

pdfmetrics.registerFont(TTFont("DejaVu", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DejaVuBold", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))


def esc(value) -> str:
    text = "" if value is None else str(value)
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def is_cat_org(org) -> bool:
    org_id = str(org.get("id") or "")
    name = str(org.get("name") or "")
    return bool(re.match(r"^cat-", org_id) or re.search(r"\bCAT Spokane\b|Compassionate Addiction Treatment", name, re.I))


def sort_orgs(orgs):
    return sorted(
        orgs,
        key=lambda org: (0 if is_cat_org(org) else 1, str(org.get("name") or "").casefold()),
    )


def is_dv(org) -> bool:
    return org.get("category") == "dv" or "dv" in (org.get("alsoIn") or [])


def category_name(categories, cat_id) -> str:
    for cat in categories:
        if cat.get("id") == cat_id:
            return cat.get("name") or cat_id
    return cat_id


def orgs_in_category(orgs, cat_id):
    found = []
    for org in orgs:
        if org.get("category") == cat_id or cat_id in (org.get("alsoIn") or []):
            found.append(org)
    return sort_orgs(found)


def insurance_list(org):
    value = org.get("insurance")
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    if isinstance(value, str) and value.strip():
        return [value.strip()]
    return []


def website_label(url: str) -> str:
    text = str(url or "").strip()
    text = re.sub(r"^https?://", "", text, flags=re.I)
    return text.rstrip("/")


class CategoryMarker(Flowable):
    def __init__(self, cat_id):
        super().__init__()
        self.cat_id = cat_id
        self.width = 0
        self.height = 0

    def draw(self):
        return


class DirectoryDoc(BaseDocTemplate):
    def __init__(self, filename, page_count_hint=0):
        super().__init__(
            filename,
            pagesize=letter,
            title="Spokane Resource Bridge — Community Resource Directory",
            author="Spokane Resource Bridge",
        )
        self.page_count_hint = page_count_hint
        self.category_pages = {}
        cover_frame = Frame(0.6 * inch, 0.55 * inch, 7.3 * inch, 9.85 * inch, id="cover")
        body_frame = Frame(0.55 * inch, 0.55 * inch, 7.4 * inch, 9.55 * inch, id="body")
        self.addPageTemplates(
            [
                PageTemplate(id="cover", frames=[cover_frame], onPage=self.draw_cover_chrome),
                PageTemplate(id="body", frames=[body_frame], onPage=self.draw_body_chrome),
            ]
        )

    def draw_cover_chrome(self, canvas, doc):
        canvas.saveState()
        canvas.setFillColor(PAGE_BG)
        canvas.rect(0, 0, letter[0], letter[1], fill=1, stroke=0)
        self._footer(canvas, doc)
        canvas.restoreState()

    def draw_body_chrome(self, canvas, doc):
        canvas.saveState()
        canvas.setFillColor(PAGE_BG)
        canvas.rect(0, 0, letter[0], letter[1], fill=1, stroke=0)
        canvas.setFillColor(MUTED)
        canvas.setFont("DejaVu", 8)
        canvas.drawString(0.55 * inch, 10.55 * inch, f"Spokane Resource Bridge Directory · {PRINT_DATE_SHORT}")
        canvas.drawRightString(7.95 * inch, 10.55 * inch, "Free · Zero user data collected")
        canvas.setStrokeColor(LINE)
        canvas.setLineWidth(0.6)
        canvas.line(0.55 * inch, 10.45 * inch, 7.95 * inch, 10.45 * inch)
        self._footer(canvas, doc)
        canvas.restoreState()

    def _footer(self, canvas, doc):
        canvas.setFillColor(MUTED)
        canvas.setFont("DejaVu", 8)
        canvas.drawString(0.55 * inch, 0.32 * inch, EMAIL)
        total = self.page_count_hint or doc.page
        canvas.drawRightString(7.95 * inch, 0.32 * inch, f"Page {doc.page} of {total}")

    def afterFlowable(self, flowable):
        if isinstance(flowable, CategoryMarker):
            self.category_pages[flowable.cat_id] = self.page


def styles():
    return {
        "cover_title": ParagraphStyle(
            "cover_title",
            fontName="DejaVuBold",
            fontSize=14.5,
            leading=18,
            textColor=NAVY,
            spaceAfter=4,
        ),
        "cover_sub": ParagraphStyle(
            "cover_sub",
            fontName="DejaVu",
            fontSize=9,
            leading=12,
            textColor=MUTED,
            spaceAfter=10,
        ),
        "crisis_head": ParagraphStyle(
            "crisis_head",
            fontName="DejaVuBold",
            fontSize=10,
            leading=13,
            textColor=white,
        ),
        "crisis_num": ParagraphStyle(
            "crisis_num",
            fontName="DejaVuBold",
            fontSize=10,
            leading=13,
            textColor=NAVY,
        ),
        "crisis_text": ParagraphStyle(
            "crisis_text",
            fontName="DejaVu",
            fontSize=9,
            leading=12,
            textColor=INK,
        ),
        "note": ParagraphStyle(
            "note",
            fontName="DejaVu",
            fontSize=8.5,
            leading=11.5,
            textColor=INK,
            spaceBefore=6,
            spaceAfter=6,
        ),
        "toc_head": ParagraphStyle(
            "toc_head",
            fontName="DejaVuBold",
            fontSize=12,
            leading=15,
            textColor=NAVY,
            spaceBefore=8,
            spaceAfter=6,
        ),
        "toc_item": ParagraphStyle(
            "toc_item",
            fontName="DejaVu",
            fontSize=8,
            leading=11,
            textColor=INK,
        ),
        "toc_page": ParagraphStyle(
            "toc_page",
            fontName="DejaVuBold",
            fontSize=8,
            leading=11,
            textColor=NAVY,
            alignment=TA_RIGHT,
        ),
        "section": ParagraphStyle(
            "section",
            fontName="DejaVuBold",
            fontSize=11,
            leading=14,
            textColor=white,
        ),
        "section_count": ParagraphStyle(
            "section_count",
            fontName="DejaVu",
            fontSize=8.5,
            leading=11,
            textColor=white,
            alignment=TA_RIGHT,
        ),
        "org_name": ParagraphStyle(
            "org_name",
            fontName="DejaVuBold",
            fontSize=10,
            leading=13,
            textColor=NAVY,
        ),
        "org_phone": ParagraphStyle(
            "org_phone",
            fontName="DejaVuBold",
            fontSize=9.5,
            leading=12,
            textColor=INK,
            alignment=TA_RIGHT,
        ),
        "label": ParagraphStyle(
            "label",
            fontName="DejaVuBold",
            fontSize=8,
            leading=10.5,
            textColor=NAVY,
        ),
        "value": ParagraphStyle(
            "value",
            fontName="DejaVu",
            fontSize=8,
            leading=10.5,
            textColor=INK,
        ),
        "notes": ParagraphStyle(
            "notes",
            fontName="DejaVu",
            fontSize=8,
            leading=10.5,
            textColor=INK,
            spaceBefore=2,
        ),
        "also": ParagraphStyle(
            "also",
            fontName="DejaVu",
            fontSize=7.5,
            leading=10,
            textColor=MUTED,
            spaceBefore=2,
        ),
        "pill": ParagraphStyle(
            "pill",
            fontName="DejaVu",
            fontSize=7,
            leading=9,
            textColor=NAVY_DARK,
        ),
        "dv_note": ParagraphStyle(
            "dv_note",
            fontName="DejaVu",
            fontSize=8.5,
            leading=11.5,
            textColor=HexColor("#7f1d1d"),
            spaceAfter=8,
        ),
        "empty": ParagraphStyle(
            "empty",
            fontName="DejaVu",
            fontSize=9,
            leading=12,
            textColor=MUTED,
        ),
    }


def crisis_box(s):
    rows = [
        [Paragraph("Emergency &amp; Crisis Lines", s["crisis_head"]), ""],
        [Paragraph("911", s["crisis_num"]), Paragraph("Emergency — police, fire, medical", s["crisis_text"])],
        [Paragraph("988", s["crisis_num"]), Paragraph("Suicide &amp; Crisis Lifeline — Call or Text 24/7", s["crisis_text"])],
        [
            Paragraph("211", s["crisis_num"]),
            Paragraph('Spokane County Information &amp; Referral · Text "211WAOD" to 898211', s["crisis_text"]),
        ],
        [
            Paragraph("(509) 326-2255", s["crisis_num"]),
            Paragraph("YWCA Spokane 24/7 DV Helpline · Text (509) 220-3725", s["crisis_text"]),
        ],
    ]
    table = Table(rows, colWidths=[1.7 * inch, 5.4 * inch])
    table.setStyle(
        TableStyle(
            [
                ("SPAN", (0, 0), (-1, 0)),
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("BACKGROUND", (0, 1), (-1, -1), white),
                ("BOX", (0, 0), (-1, -1), 1.2, NAVY),
                ("LINEBELOW", (0, 1), (-1, -2), 0.4, LINE),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, 0), 6),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 6),
                ("TOPPADDING", (0, 1), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 1), (-1, -1), 5),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )
    return table


def toc_table(categories, counts, pages, s):
    items = []
    for cat in categories:
        page = pages.get(cat["id"], "—")
        items.append(
            (
                Paragraph(f"{esc(cat['name'])} ({counts[cat['id']]})", s["toc_item"]),
                Paragraph(f"p. {page}", s["toc_page"]),
            )
        )
    mid = (len(items) + 1) // 2
    left = items[:mid]
    right = items[mid:]
    while len(right) < len(left):
        right.append((Paragraph("", s["toc_item"]), Paragraph("", s["toc_page"])))
    rows = []
    for left_item, right_item in zip(left, right):
        rows.append([left_item[0], left_item[1], right_item[0], right_item[1]])
    table = Table(rows, colWidths=[2.85 * inch, 0.55 * inch, 2.85 * inch, 0.55 * inch])
    table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 2),
                ("RIGHTPADDING", (0, 0), (-1, -1), 2),
                ("TOPPADDING", (0, 0), (-1, -1), 1.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
                ("LINEBELOW", (0, 0), (-1, -2), 0.2, LINE),
            ]
        )
    )
    return table


def section_banner(name, count, s):
    table = Table(
        [[Paragraph(esc(name), s["section"]), Paragraph(f"{count} listings", s["section_count"])]],
        colWidths=[5.7 * inch, 1.7 * inch],
    )
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), NAVY),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )
    table.category_marker = None
    return table


def field_row(label, value, s):
    return [
        Paragraph(esc(label), s["label"]),
        Paragraph(esc(value), s["value"]),
    ]


def org_card(org, categories, section_id, s):
    cross = org.get("category") != section_id
    title = org.get("name") or "Listing"
    if cross:
        title = f"{title} (also shown here)"
    phone = str(org.get("phone") or "").strip()
    header = Table(
        [[Paragraph(esc(title), s["org_name"]), Paragraph(esc(phone), s["org_phone"])]],
        colWidths=[5.3 * inch, 1.9 * inch],
    )
    header.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    rows = []
    hide_address = is_dv(org)
    address = str(org.get("address") or "").strip()
    if address and not hide_address:
        rows.append(field_row("Address", address, s))
    if org.get("hours"):
        rows.append(field_row("Hours", org.get("hours"), s))
    if org.get("website"):
        rows.append(field_row("Website", website_label(org.get("website")), s))
    if org.get("email"):
        rows.append(field_row("Email", org.get("email"), s))
    if org.get("services"):
        rows.append(field_row("Services", org.get("services"), s))
    body = [header]
    if rows:
        fields = Table(rows, colWidths=[0.85 * inch, 6.35 * inch])
        fields.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                    ("TOPPADDING", (0, 0), (-1, -1), 1),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
                ]
            )
        )
        body.append(fields)
    if org.get("notes"):
        body.append(Paragraph(esc(org.get("notes")), s["notes"]))
    pills = []
    if org.get("callFirst"):
        pills.append("Call first")
    pills.extend(insurance_list(org))
    pills.extend([str(tag).strip() for tag in (org.get("tags") or []) if str(tag).strip()])
    if pills:
        pill_text = "   ".join(esc(pill) for pill in pills)
        body.append(Spacer(1, 3))
        body.append(Paragraph(pill_text, s["pill"]))
    also = []
    primary = org.get("category")
    if primary and primary != section_id:
        also.append(category_name(categories, primary))
    for extra in org.get("alsoIn") or []:
        if extra != section_id:
            also.append(category_name(categories, extra))
    if also:
        body.append(Paragraph("Also listed under: " + esc(" · ".join(also)), s["also"]))
    inner = Table([[body]], colWidths=[7.2 * inch])
    inner.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (-1, -1), 0.8, CARD_BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("BACKGROUND", (0, 0), (-1, -1), white),
                ("LINEBEFORE", (0, 0), (0, 0), 3, NAVY),
            ]
        )
    )
    return KeepTogether([inner, Spacer(1, 7)])


def build_story(data, pages, s):
    categories = data["categories"]
    orgs = data["organizations"]
    counts = {cat["id"]: len(orgs_in_category(orgs, cat["id"])) for cat in categories}
    story = [
        Paragraph("Spokane Resource Bridge — Community Resource Directory", s["cover_title"]),
        Paragraph(
            f"Free Spokane County Help Directory · Updated {PRINT_DATE} · {len(orgs)} Verified Listings",
            s["cover_sub"],
        ),
        crisis_box(s),
        Spacer(1, 8),
        Paragraph(
            f"Spokane Resource Bridge collects zero user data. For corrections or suggestions: {EMAIL}",
            s["note"],
        ),
        Paragraph(
            "This directory is informational only. It does not give medical, legal, or benefits advice. "
            "Call ahead to confirm hours, eligibility, and availability.",
            s["note"],
        ),
        Paragraph(
            "Listings are grouped by category. Compassionate Addiction Treatment listings are pinned first "
            "in each section where they appear; every other organization is listed A–Z. Some organizations "
            "offer several kinds of help and appear in more than one category; those listings show an "
            "“Also listed under” line. Listings marked (also shown here) are cross-listed from another category.",
            s["note"],
        ),
        Paragraph(
            f"Adult family homes are not listed one by one in this directory. A separate printable list, "
            f"{AFH_PDF}, covers licensed Spokane and Spokane Valley adult family homes.",
            s["note"],
        ),
        Paragraph("Contents", s["toc_head"]),
        HRFlowable(width="100%", thickness=1, color=NAVY, spaceAfter=6),
        toc_table(categories, counts, pages, s),
        NextPageTemplate("body"),
        PageBreak(),
    ]
    for cat in categories:
        section_orgs = orgs_in_category(orgs, cat["id"])
        banner = section_banner(cat["name"], len(section_orgs), s)
        block = [banner, Spacer(1, 8)]
        if cat["id"] == "dv":
            block.append(
                Paragraph(
                    "For your safety, domestic violence locations are confidential. No street addresses are listed here — "
                    "call the phone number to reach services or arrange shelter.",
                    s["dv_note"],
                )
            )
        if not section_orgs:
            block.append(Paragraph("No listings are currently filed in this category.", s["empty"]))
        story.append(CategoryMarker(cat["id"]))
        story.append(KeepTogether(block))
        if section_orgs:
            story.append(org_card(section_orgs[0], categories, cat["id"], s))
            for org in section_orgs[1:]:
                story.append(org_card(org, categories, cat["id"], s))
        story.append(Spacer(1, 6))
    story.append(
        Paragraph(
            f"Adult family homes are listed separately in {AFH_PDF}. "
            "This directory does not guarantee that every listing is current. Call ahead when you can.",
            s["note"],
        )
    )
    return story


def build(path: Path, pages, page_count_hint):
    data = json.loads(DATA_PATH.read_text())
    doc = DirectoryDoc(str(path), page_count_hint=page_count_hint)
    doc.build(build_story(data, pages, styles()))
    return doc.category_pages, doc.page


def main():
    pages = {}
    page_count = 0
    tmp = OUT_PATH.with_suffix(".tmp.pdf")
    for _ in range(4):
        pages, page_count = build(tmp, pages, page_count)
    pages, page_count = build(OUT_PATH, pages, page_count)
    if tmp.exists():
        tmp.unlink()
    print(f"Wrote {OUT_PATH} ({page_count} pages)")
    for cat_id, page in pages.items():
        print(f"  {cat_id}: p. {page}")


if __name__ == "__main__":
    main()
