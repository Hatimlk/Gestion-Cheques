import { PDFDocument, degrees, type PDFPage, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {
  type Template,
  type Profile,
  type Point,
  demo,
  values,
} from "./defaults";
import { pt, layout, toPage, type Fonts, type Layout, origin } from "./engine";

function marks(page: PDFPage, p: Profile, font: PDFFont, t: Template) {
  const line = (x: number, y: number, u: number, v: number) =>
    page.drawLine({
      start: { x: pt(x), y: pt(p.h - y) },
      end: { x: pt(u), y: pt(p.h - v) },
      thickness: 0.5,
    });
  const label = (text: string, x: number, y: number, size = 8) =>
    page.drawText(text, { x: pt(x), y: pt(p.h - y), font, size });
  const box = origin(t, p);
  const x = box.x + p.dx,
    y = box.y + p.dy;
  for (const a of [x + 4, x + box.w - 4])
    for (const b of [y + 4, y + box.h - 4]) {
      line(a - 3, b, a + 3, b);
      line(a, b - 3, a, b + 3);
    }
  label("TEST   /   HAUT", 9, 7, 10);
  label("BAS", 9, p.h - 4);
  const [dx, dy] =
    p.feed === "Gauche"
      ? [-1, 0]
      : p.feed === "Droite"
        ? [1, 0]
        : p.feed === "Bas"
          ? [0, 1]
          : [0, -1];
  line(40, 6, 40 + dx * 4, 6 + dy * 4);
  for (const d of [-2, 2])
    line(40 + dx * 4, 6 + dy * 4, 40 + dx * 2 + dy * d, 6 + dy * 2 + dx * d);
  if (p.w >= 100) label("Entrée : " + p.feed, 46, 7);
  const length = Math.min(100, Math.floor(p.w - 20));
  const baseline = p.h - 13;
  line(10, baseline, 10 + length, baseline);
  for (let i = 0; i <= length; i++) {
    line(10 + i, baseline, 10 + i, baseline - (i % 10 ? (i % 5 ? 1 : 2) : 3));
    if (i % 10 === 0) label(String(i), 9 + i, baseline + 4, 7);
  }
  label("mm", length + 15, baseline + 4);
  for (let i = 0; i <= Math.min(100, p.h - 32); i++)
    line(5, 14 + i, i % 10 ? 6 : 8, 14 + i);
}
export async function generate(
  t: Template,
  p: Profile,
  faces: Fonts,
  real: Layout | null,
) {
  // Calibration takes no user values.
  const result = real ?? layout(t, p, values(t, demo), faces);
  if (real && result.issues.length) throw Error(result.issues.join(" · "));
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const page = doc.addPage([pt(p.w), pt(p.h)]);
  const embedded = await Promise.all(
    faces.map((f) => doc.embedFont(f.bytes, { subset: true })),
  );
  const point = (q: Point) => {
    const a = toPage(q, t, p);
    return { x: pt(a.x), y: pt(p.h - a.y) };
  };
  for (const l of result.lines)
    page.drawText(l.text, {
      ...point(l),
      font: embedded[+l.bold],
      size: l.size,
      rotate: degrees(-((p.rotation + l.angle) % 360)),
    });
  for (const s of result.strokes)
    page.drawLine({ start: point(s.from), end: point(s.to), thickness: 1 });
  if (!real) marks(page, p, embedded[0], t);
  return doc.save({ useObjectStreams: false });
}
