// Native, editable PowerPoint export of the pitch deck (pptxgenjs, loaded on demand).
import type { DeckData, DeckSlide, DeckTheme } from "@/lib/deck";

const IN = (px: number) => px / 96; // slides are designed on a 1280×720 px canvas = 13.33×7.5 in
const PT = (px: number) => Math.round(px * 0.75 * 10) / 10;
const HEX = (c: string) => c.replace("#", "").slice(0, 6).toUpperCase();
const LIGHT = "Calibri Light";
const REG = "Calibri";

async function svgToPng(dataUrl: string, size = 256): Promise<string | null> {
  try {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = size;
    c.getContext("2d")?.drawImage(img, 0, 0, size, size);
    return c.toDataURL("image/png");
  } catch {
    return null;
  }
}

export async function exportPptx(slides: DeckSlide[], data: DeckData, theme: DeckTheme, fileName: string) {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = `${data.name} — Investor presentation`;
  pptx.company = data.name;
  pptx.author = data.founder;
  const t = theme;
  const logo = data.logo ? await svgToPng(data.logo) : null;
  const visible = slides.filter((s) => !s.hidden);

  visible.forEach((slide, index) => {
    const s = pptx.addSlide();
    s.background = { color: HEX(t.bg) };
    // soft accent glow, top-right
    s.addShape(pptx.ShapeType.ellipse, { x: IN(760), y: IN(-320), w: IN(900), h: IN(700), fill: { color: HEX(t.accent), transparency: t.dark ? 88 : 93 }, line: { color: HEX(t.accent), transparency: 100 } });

    const text = (value: string, x: number, y: number, w: number, h: number, size: number, opts: Record<string, unknown> = {}) =>
      s.addText(value, { x: IN(x), y: IN(y), w: IN(w), h: IN(h), fontFace: LIGHT, fontSize: PT(size), color: HEX(t.fg), valign: "top", margin: 0, ...opts });
    const card = (x: number, y: number, w: number, h: number, fill = t.card, line = t.line) =>
      s.addShape(pptx.ShapeType.roundRect, { x: IN(x), y: IN(y), w: IN(w), h: IN(h), rectRadius: 0.18, fill: { color: HEX(fill) }, line: { color: HEX(line), width: 0.75 } });
    const kicker = (x = 80, y = 64) => text(slide.kicker.toUpperCase(), x, y, 900, 24, 15, { fontFace: REG, color: HEX(t.accent), charSpacing: 2, bold: true });
    const title = (size: number, w = 1100, x = 80, y = 100, h = 140) => text(slide.title, x, y, w, h, size, { color: HEX(t.fg) });
    const body = (size: number, w = 1000, x = 80, y = 240, h = 90) => slide.body && text(slide.body, x, y, w, h, size, { color: HEX(t.muted) });
    const footer = () => {
      text(data.name, 80, 676, 600, 20, 13, { fontFace: REG, color: HEX(t.muted) });
      text(`${String(index + 1).padStart(2, "0")} / ${String(visible.length).padStart(2, "0")}`, 1000, 676, 200, 20, 13, { fontFace: REG, color: HEX(t.muted), align: "right" });
    };
    const list = (items: string[], x: number, y: number, w: number, rowH: number, numbered = true) =>
      items.forEach((b, i) => {
        const top = y + i * (rowH + 16);
        card(x, top, w, rowH);
        s.addShape(pptx.ShapeType.roundRect, { x: IN(x + 24), y: IN(top + 22), w: IN(38), h: IN(38), rectRadius: 0.08, fill: { color: HEX(t.accent), transparency: 82 }, line: { color: HEX(t.accent), transparency: 100 } });
        text(numbered ? String(i + 1) : "↗", x + 24, top + 22, 38, 38, 17, { fontFace: REG, color: HEX(t.accent), align: "center", valign: "middle" });
        text(b, x + 84, top + 20, w - 110, rowH - 32, 19, { fontFace: REG, valign: "middle" });
      });
    const stats = (items: { label: string; value: string; sub?: string }[], x: number, y: number, cols: number, w: number, h: number, gap = 20) =>
      items.forEach((st, i) => {
        const cx = x + (i % cols) * (w + gap);
        const cy = y + Math.floor(i / cols) * (h + gap);
        card(cx, cy, w, h);
        text(st.label, cx + 24, cy + 18, w - 48, 20, 14, { fontFace: REG, color: HEX(t.muted) });
        text(st.value, cx + 24, cy + 40, w - 48, h > 110 ? 60 : 44, h > 110 ? 44 : 32, { color: HEX(t.fg) });
        if (st.sub && h > 110) text(st.sub, cx + 24, cy + 104, w - 48, 20, 13, { fontFace: REG, color: HEX(t.muted) });
      });

    switch (slide.id) {
      case "title":
        if (logo) s.addImage({ data: logo, x: IN(80), y: IN(64), w: IN(52), h: IN(52) });
        text(slide.kicker.toUpperCase(), logo ? 148 : 80, 80, 700, 24, 15, { fontFace: REG, color: HEX(t.muted), charSpacing: 2 });
        text(slide.title, 80, 230, 1120, 140, 110, { color: HEX(t.fg) });
        text(slide.body, 80, 380, 960, 110, 28, { color: HEX(t.muted) });
        s.addShape(pptx.ShapeType.line, { x: IN(80), y: IN(618), w: IN(1120), h: 0, line: { color: HEX(t.line), width: 0.75 } });
        text(`${data.founder} · Founder      ${data.city}      ${data.sector}`, 80, 636, 900, 24, 16, { fontFace: REG, color: HEX(t.muted) });
        text(data.date, 900, 636, 300, 24, 16, { fontFace: REG, color: HEX(t.muted), align: "right" });
        break;
      case "problem":
      case "whynow":
        kicker();
        title(46, 520, 80, 104, 200);
        if (slide.id === "whynow") {
          text(data.survival, 80, 360, 520, 120, 110, { color: HEX(t.accent) });
          text(slide.body, 80, 486, 480, 70, 18, { color: HEX(t.muted) });
        } else body(19, 500, 80, 320, 200);
        list(slide.bullets.slice(0, 4), 660, 150, 540, 100, slide.id === "problem");
        break;
      case "solution":
        kicker();
        title(54);
        body(22, 1000, 80, 250, 110);
        slide.bullets.slice(0, 4).forEach((b, i) => {
          const w = 250;
          card(80 + i * (w + 16), 400, w, 56, t.card);
          text(b, 104 + i * (w + 16), 400, w - 40, 56, 18, { fontFace: REG, valign: "middle" });
        });
        break;
      case "market": {
        kicker();
        title(44, 560, 80, 104, 150);
        body(18, 540, 80, 260, 70);
        slide.bullets.forEach((b, i) => text(`●  ${b}`, 80, 360 + i * 64, 560, 56, 16, { fontFace: REG, color: HEX(t.muted) }));
        const rings = [
          { k: "TAM", v: data.market.tam, size: 470, color: t.line, tr: 94 },
          { k: "SAM", v: data.market.sam, size: 320, color: t.accent2, tr: 85 },
          { k: "SOM", v: data.market.som, size: 180, color: t.accent, tr: 70 },
        ];
        rings.forEach((r, i) => {
          const x = 720 + (470 - r.size) / 2;
          const y = 160 + (470 - r.size);
          s.addShape(pptx.ShapeType.ellipse, { x: IN(x), y: IN(y), w: IN(r.size), h: IN(r.size), fill: { color: HEX(r.color), transparency: r.tr }, line: { color: HEX(r.color), width: 1.25 } });
          text(r.k, x, y + (i === 2 ? 50 : 24), r.size, 20, 13, { fontFace: REG, color: HEX(i === 0 ? t.muted : r.color), align: "center", charSpacing: 2 });
          text(r.v, x, y + (i === 2 ? 72 : 44), r.size, 40, i === 2 ? 32 : 26, { align: "center" });
        });
        break;
      }
      case "product": {
        kicker();
        title(50);
        body(20, 1000, 80, 230, 70);
        const n = Math.max(1, slide.bullets.length);
        const w = (1120 - (n - 1) * 22) / n;
        s.addShape(pptx.ShapeType.line, { x: IN(108), y: IN(387), w: IN(1060), h: 0, line: { color: HEX(t.accent), width: 1, transparency: 50 } });
        slide.bullets.forEach((b, i) => {
          const x = 80 + i * (w + 22);
          s.addShape(pptx.ShapeType.ellipse, { x: IN(x), y: IN(360), w: IN(56), h: IN(56), fill: { color: HEX(t.bg) }, line: { color: HEX(t.accent), width: 1.25 } });
          text(String(i + 1), x, 360, 56, 56, 21, { color: HEX(t.accent), align: "center", valign: "middle" });
          text(b, x, 438, w - 12, 140, 19, { fontFace: REG });
        });
        break;
      }
      case "model":
        kicker();
        title(50);
        body(19, 1080, 80, 230, 80);
        stats(data.modelStats, 80, 340, 3, 360, 140);
        break;
      case "gtm":
        kicker();
        title(46, 520, 80, 104, 150);
        body(18, 500, 80, 260, 80);
        stats(data.gtmStats, 80, 370, 1, 480, 76, 12);
        s.addShape(pptx.ShapeType.line, { x: IN(690), y: IN(150), w: 0, h: IN(440), line: { color: HEX(t.accent), width: 1.25 } });
        slide.bullets.slice(0, 4).forEach((b, i) => {
          const y = 150 + i * 110;
          s.addShape(pptx.ShapeType.ellipse, { x: IN(683), y: IN(y + 8), w: IN(14), h: IN(14), fill: { color: HEX(t.bg) }, line: { color: HEX(t.accent), width: 1.5 } });
          text(`STEP ${i + 1}`, 720, y, 480, 18, 13, { fontFace: REG, color: HEX(t.muted), charSpacing: 1.5 });
          text(b, 720, y + 22, 480, 70, 20, { fontFace: REG });
        });
        break;
      case "competition": {
        kicker();
        title(48);
        const list3 = data.competitors.slice(0, 3);
        const n = list3.length + 1;
        const w = (1120 - (n - 1) * 18) / n;
        list3.forEach((c, i) => {
          const x = 80 + i * (w + 18);
          card(x, 250, w, 360);
          text(c.name, x + 24, 274, w - 48, 30, 22, { fontFace: REG, bold: true });
          text("GOOD AT", x + 24, 330, w - 48, 18, 12, { fontFace: REG, color: HEX(t.muted), charSpacing: 1.5 });
          text(c.strength, x + 24, 352, w - 48, 100, 15, { fontFace: REG });
          text("LEAVES A GAP", x + 24, 480, w - 48, 18, 12, { fontFace: REG, color: HEX(t.muted), charSpacing: 1.5 });
          text(c.gap, x + 24, 502, w - 48, 90, 15, { fontFace: REG, color: HEX(t.muted) });
        });
        const x = 80 + list3.length * (w + 18);
        card(x, 250, w, 360, t.accent, t.accent);
        text(data.name, x + 24, 274, w - 48, 30, 22, { fontFace: REG, bold: true, color: "FFFFFF" });
        text("OUR EDGE", x + 24, 330, w - 48, 18, 12, { fontFace: REG, color: "FFFFFF", charSpacing: 1.5 });
        text(slide.body, x + 24, 352, w - 48, 240, 17, { fontFace: REG, color: "FFFFFF" });
        break;
      }
      case "financials": {
        kicker();
        title(48);
        body(18, 1100, 80, 220, 50);
        const p = data.projection;
        if (p.length) {
          s.addChart(
            pptx.ChartType.bar,
            [
              { name: "Revenue", labels: p.map((r) => `M${r.month}`), values: p.map((r) => r.revenue) },
            ],
            {
              x: IN(70), y: IN(290), w: IN(700), h: IN(360),
              barGapWidthPct: 40,
              chartColors: [HEX(t.accent)],
              catAxisLabelColor: HEX(t.muted), valAxisLabelColor: HEX(t.muted),
              catAxisLabelFontSize: 9, valAxisLabelFontSize: 9,
              valGridLine: { color: HEX(t.line), size: 0.5 },
              catGridLine: { style: "none" },
              showLegend: true, legendPos: "b", legendColor: HEX(t.muted), legendFontSize: 10,
              valAxisLabelFormatCode: "#,##0",
            }
          );
        }
        stats(data.finStats, 820, 290, 1, 380, 76, 12);
        break;
      }
      case "risks": {
        kicker();
        title(48);
        body(19, 1000, 80, 220, 50);
        const n = Math.max(1, data.risks.length);
        const w = (1120 - (n - 1) * 20) / n;
        data.risks.forEach((r, i) => {
          const x = 80 + i * (w + 20);
          card(x, 300, w, 300);
          text(`${r.severity.toUpperCase()} RISK`, x + 28, 326, w - 56, 18, 12, { fontFace: REG, color: /high|crit/i.test(r.severity) ? "FF6B5F" : /med/i.test(r.severity) ? "F5A524" : HEX(t.muted), charSpacing: 1.5 });
          text(r.title, x + 28, 352, w - 56, 70, 22, { fontFace: REG, bold: true });
          text(`Mitigation · ${r.mitigation}`, x + 28, 450, w - 56, 130, 15, { fontFace: REG, color: HEX(t.muted), valign: "bottom" });
        });
        break;
      }
      case "team": {
        kicker();
        title(50);
        body(20, 1000, 80, 230, 60);
        const n = Math.min(4, Math.max(1, slide.bullets.length));
        const w = (1120 - (n - 1) * 24) / n;
        slide.bullets.slice(0, 4).forEach((b, i) => {
          const x = 80 + i * (w + 24);
          card(x, 340, w, 220);
          const initials = b.split(/\s+[—–-]\s+/)[0].split(/\s+/).map((x2) => x2[0]).slice(0, 2).join("").toUpperCase();
          s.addShape(pptx.ShapeType.ellipse, { x: IN(x + 28), y: IN(368), w: IN(72), h: IN(72), fill: { color: HEX(t.accent) }, line: { color: HEX(t.accent) } });
          text(initials, x + 28, 368, 72, 72, 26, { fontFace: REG, color: "FFFFFF", align: "center", valign: "middle" });
          text(b, x + 28, 460, w - 56, 80, 19, { fontFace: REG });
        });
        break;
      }
      case "ask": {
        kicker();
        text(slide.title, 80, 100, 620, 200, 80);
        text(slide.body, 80, 300, 560, 100, 19, { color: HEX(t.muted) });
        const colors = [t.accent, t.accent2, t.muted, t.line];
        let x = 80;
        data.ask.uses.forEach((u, i) => {
          const w = (560 * u.pct) / 100;
          s.addShape(pptx.ShapeType.rect, { x: IN(x), y: IN(430), w: IN(Math.max(2, w - 3)), h: IN(14), fill: { color: HEX(colors[i]) }, line: { color: HEX(colors[i]) } });
          x += w;
          text(`${u.pct}%  ${u.label}`, 80 + (i % 2) * 290, 466 + Math.floor(i / 2) * 32, 280, 24, 15, { fontFace: REG, color: HEX(t.muted) });
        });
        text("MILESTONES THIS UNLOCKS", 720, 150, 480, 18, 13, { fontFace: REG, color: HEX(t.muted), charSpacing: 1.5 });
        slide.bullets.slice(0, 4).forEach((b, i) => {
          card(720, 184 + i * 96, 480, 80);
          s.addShape(pptx.ShapeType.ellipse, { x: IN(746), y: IN(219 + i * 96), w: IN(10), h: IN(10), fill: { color: HEX(t.accent) }, line: { color: HEX(t.accent) } });
          text(b, 774, 184 + i * 96, 410, 80, 19, { fontFace: REG, valign: "middle" });
        });
        break;
      }
    }
    if (slide.id !== "title") footer();
    if (slide.notes) s.addNotes(slide.notes);
  });

  await pptx.writeFile({ fileName });
}
