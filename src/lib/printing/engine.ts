import fontkit from "@pdf-lib/fontkit";
import {
  labels,
  round,
  type Point,
  type Box,
  type Profile,
  type Template,
  type Key,
} from "./defaults";
export const pt = (mm: number) => (mm * 72) / 25.4;
export const mm = (pt: number) => (pt * 25.4) / 72;
export const screenMm = (delta: number, pixels: number, width: number) =>
  (delta * width) / pixels;
export function rotate(
  { x, y }: Point,
  w: number,
  h: number,
  r: number,
): Point {
  switch (r) {
    case 90:
      return { x: h - y, y: x };
    case 180:
      return { x: w - x, y: h - y };
    case 270:
      return { x: y, y: w - x };
    default:
      return { x, y };
  }
}
export function origin(t: Template, p: Profile) {
  const swap = p.rotation % 180 !== 0,
    w = swap ? t.h : t.w,
    h = swap ? t.w : t.h;
  const x =
    p.alignment === 9
      ? p.x
      : p.left + ((p.w - p.left - p.right - w) * (p.alignment % 3)) / 2;
  const y =
    p.alignment === 9
      ? p.y
      : p.top +
        ((p.h - p.top - p.bottom - h) * Math.floor(p.alignment / 3)) / 2;
  return { x, y, w, h };
}
export function toPage(q: Point, t: Template, p: Profile) {
  const a = origin(t, p),
    b = rotate(q, t.w, t.h, p.rotation);
  return { x: a.x + b.x + p.dx, y: a.y + b.y + p.dy };
}
export function correct(p: Profile, right: number, down: number) {
  return { ...p, dx: round(p.dx - right), dy: round(p.dy - down) };
}
export function fonts(normal: Uint8Array, bold: Uint8Array) {
  return [normal, bold].map((bytes) => ({
    bytes,
    font: fontkit.create(bytes),
  }));
}
export type Fonts = ReturnType<typeof fonts>;
export type Line = Point & {
  id: Key;
  text: string;
  size: number;
  bold: boolean;
  angle: number;
  width: number;
};
export type Stroke = { from: Point; to: Point };
const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const outside = (a: Box, b: Box) =>
  a.x < b.x - 0.001 ||
  a.y < b.y - 0.001 ||
  a.x + a.w > b.x + b.w + 0.001 ||
  a.y + a.h > b.y + b.h + 0.001;
export function layout(
  t: Template,
  p: Profile,
  data: Record<Key, string>,
  faces: Fonts,
) {
  const lines: Line[] = [],
    strokes: Stroke[] = [],
    issues: string[] = [],
    used: Box[] = [];
  const paper = {
    x: p.left,
    y: p.top,
    w: p.w - p.left - p.right,
    h: p.h - p.top - p.bottom,
  };
  const doc = origin(t, p);
  if (outside(doc, paper))
    issues.push("Format incompatible avec les marges ou la rotation");
  if (p.w < p.minWidth || p.h < p.minHeight)
    issues.push("Format inférieur au minimum du bac");
  if (t.bank === "barid" && t.kind === "EFFET")
    issues.push("Fond Al Barid incorrect · effet à remplacer");
  for (const f of t.fields) {
    const text = data[f.id],
      label = labels[f.id];
    if (!text) continue;
    if (
      f.min < 6 ||
      f.min > f.size ||
      f.size > 60 ||
      f.w <= 0 ||
      f.h <= 0 ||
      f.lines < 1 ||
      f.leading <= 0
    ) {
      issues.push(label + " · paramètres invalides");
      continue;
    }
    if (!f.visible) {
      issues.push(label + " masqué");
      continue;
    }
    const a = rotate({ x: p.dx, y: p.dy }, 0, 0, (360 - p.rotation) % 360);
    const actual = { ...f, x: f.x + a.x, y: f.y + a.y };
    if (
      outside(f, { x: 0, y: 0, w: t.w, h: t.h - t.band }) ||
      outside(actual, { x: 0, y: 0, w: t.w, h: t.h - t.band })
    )
      issues.push(label + " hors document ou bande magnétique");
    if (used.some((b) => overlap(b, f)))
      issues.push(label + " en chevauchement");
    used.push(f);
    const swap = f.rotation % 180 !== 0,
      w = swap ? f.h : f.w,
      h = swap ? f.w : f.h;
    function local(x: number, y: number) {
      const q = rotate({ x, y }, w, h, f.rotation);
      return { x: f.x + q.x, y: f.y + q.y };
    }
    if (f.id === "cross") {
      if (h < 3 || w < 3) {
        issues.push("Barrement trop petit");
        continue;
      }
      for (const y of [0, 2])
        strokes.push({ from: local(0, h - 2 + y), to: local(w, y) });
      continue;
    }
    const { font } = faces[+f.bold];
    if ([...text].some((c) => !font.hasGlyphForCodePoint(c.codePointAt(0)!))) {
      issues.push(label + " · caractère non pris en charge");
      continue;
    }
    const widths = new Map<string, number>();
    function measure(s: string) {
      if (!widths.has(s))
        widths.set(
          s,
          font.layout(s).glyphs.reduce((n, g) => n + g.advanceWidth, 0) /
            font.unitsPerEm,
        );
      return widths.get(s)!;
    }
    let fit = false;
    for (let size = f.size; size >= f.min - 0.001; size = round(size - 0.1)) {
      const unit = mm(size),
        width = (s: string) => measure(s) * unit;
      const rows: string[] = [];
      for (const word of text.split(/\s+/)) {
        const last = rows.length - 1,
          joined = rows[last] + " " + word;
        if (last >= 0 && width(joined) <= w) rows[last] = joined;
        else rows.push(word);
      }
      const cap = (unit * font.capHeight) / font.unitsPerEm;
      const height = (rows.length - 1) * f.leading + cap;
      if (
        rows.length > f.lines ||
        height + unit * 0.22 > h ||
        rows.some((s) => width(s) > w) ||
        (rows.length > 1 && f.leading < unit * 0.96)
      )
        continue;
      rows.forEach((s, i) =>
        lines.push({
          ...local(
            ((w - width(s)) * f.align) / 2,
            ((h - height - unit * 0.22) * f.vertical) / 2 +
              unit * 0.11 +
              cap +
              i * f.leading,
          ),
          id: f.id,
          text: s,
          width: width(s),
          size,
          bold: f.bold,
          angle: f.rotation,
        }),
      );
      fit = true;
      break;
    }
    if (!fit) issues.push(label + " · débordement");
  }
  return { lines, strokes, issues };
}
export type Layout = ReturnType<typeof layout>;
