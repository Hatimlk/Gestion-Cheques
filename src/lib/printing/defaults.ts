import { cents, words, figures } from "../numberToLetters";
export type Kind = "CHEQUE" | "EFFET";
export const labels = {
  amountNumbers: "Montant",
  amountLetters: "En lettres",
  payee: "Bénéficiaire",
  place: "Ville",
  date: "Date",
  dueDate: "Échéance",
  cause: "Cause",
  cross: "Barrement",
};
export type Key = keyof typeof labels;
export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };
export type Field = Box & {
  id: Key;
  size: number;
  min: number;
  bold: boolean;
  align: number;
  vertical: number;
  leading: number;
  lines: number;
  rotation: number;
  visible: boolean;
  locked: boolean;
};
export type Template = {
  id: string;
  name: string;
  version: number;
  bank: string;
  kind: Kind;
  w: number;
  h: number;
  band: number;
  fields: Field[];
  crop: number[];
  verified: boolean;
  format: string;
  digits: boolean;
};
export const standard = {
  id: "standard",
  name: "Standard A4 – Paysage",
  version: 0,
  model: "",
  mode: "A4",
  w: 297,
  h: 210,
  rotation: 0,
  alignment: 5,
  x: 0,
  y: 0,
  dx: 0,
  dy: 0,
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
  tray: "",
  feed: "À vérifier",
  face: "À vérifier",
  active: true,
  validated: "",
  validatedBy: 0,
  binding: "",
  minWidth: 0,
  minHeight: 0,
};
export type Profile = typeof standard;
// Centres relevés sur les scans normalisés à 498 unités de large.
// Chèques : montant X/Y, lettres Y, ordre Y, ville X, date X, ligne Y.
// Effets : échéance X/Y, montant Y, ordre X/Y, création X/Y, cause Y, lettres X/Y.
export const banks = [
  [
    "awb",
    "Attijariwafa Bank",
    "ATTIJARIWAFA BANK",
    1868,
    842,
    1748,
    900,
    [392, 34, 61, 89, 256, 397, 109],
    [426, 17, 41, 322, 69, 260, 91, 112, 416, 104],
  ],
  [
    "boa",
    "Bank of Africa",
    "BANK OF AFRICA",
    1874,
    839,
    1731,
    909,
    [397, 26, 63, 88, 282, 413, 103],
    [425, 91, 114, 332, 71, 270, 92, 115, 424, 145],
  ],
  [
    "bmci",
    "BMCI",
    "BMCI",
    1857,
    847,
    1740,
    904,
    [416, 33, 58, 81, 270, 415, 104],
    [439, 17, 44, 342, 79, 279, 103, 122, 430, 116],
  ],
  [
    "bp",
    "Banque Populaire",
    "BP",
    1855,
    848,
    2122,
    1061,
    [418, 18, 69, 94, 251, 407, 114],
    [436, 14, 39, 329, 65, 270, 88, 111, 425, 109],
  ],
  [
    "cih",
    "CIH Bank",
    "CIH",
    1852,
    849,
    2398,
    1152,
    [422, 18, 56, 81, 306, 430, 108],
    [427, 14, 34, 327, 63, 257, 80, 99, 416, 102],
  ],
  [
    "cdm",
    "Crédit du Maroc",
    "CREDIT DU MAROC",
    1852,
    849,
    2946,
    1404,
    [418, 24, 66, 95, 351, 437, 115],
    [441, 13, 34, 340, 60, 278, 83, 105, 432, 103],
  ],
  [
    "cam",
    "Crédit Agricole du Maroc",
    "CREDIT AGRICOLE",
    1855,
    848,
    1750,
    842,
    [426, 25, 64, 87, 273, 409, 103],
    [436, 14, 37, 334, 62, 273, 86, 107, 430, 105],
  ],
  [
    "barid",
    "Al Barid Bank",
    "BARID BANK",
    1853,
    849,
    1853,
    849,
    [407, 32, 71, 94, 316, 418, 115],
    [417, 18, 44, 330, 70, 265, 92, 114, 418, 109],
  ],
  [
    "sg",
    "Société Générale",
    "SOCIETE GENERALE",
    1828,
    860,
    1735,
    907,
    [399, 27, 57, 84, 252, 392, 105],
    [436, 18, 48, 332, 69, 272, 91, 114, 425, 114],
  ],
] as const;
export const round = (n: number) => Math.round(n * 10) / 10;
export function background(t: Template) {
  const b = banks.find((b) => b[0] === t.bank)!;
  return (
    (t.kind === "EFFET"
      ? "/effet/" + (t.bank === "cdm" ? "CREDIT MAROC" : b[2])
      : "/Checks/" + b[2]) + ".png"
  );
}
export function base(bank: string, kind: Kind): Template {
  const [, name, , cw, ch, ew, eh, c, e] = banks.find((b) => b[0] === bank)!;
  const effect = kind === "EFFET",
    w = effect ? 200 : 175,
    h = round(w * (effect ? eh / ew : ch / cw)),
    s = w / 498;
  const fields: Field[] = [];
  function add(
    id: Key,
    cx: number,
    cy: number,
    width: number,
    height = 5,
    size = 11,
    lines = 1,
  ) {
    fields.push({
      id,
      x: round(cx * s - width / 2),
      y: round(cy * s - height / 2),
      w: width,
      h: height,
      size,
      min: Math.min(size, 7.5),
      bold: id !== "cause",
      align: 1,
      vertical: 1,
      leading: 3.6,
      lines,
      rotation: 0,
      visible: true,
      locked: false,
    });
  }
  if (effect) {
    const [x, dy, ay, bx, by, px, py, cy, lx, ly] = e;
    add("dueDate", x, dy, 36);
    add("amountNumbers", x, ay, 39, 5.6, 12);
    add("payee", bx, by, 101, 5.4, 12);
    add("place", px - 42, py, 31);
    add("date", px + 42, py, 28);
    add("cause", px, cy, 61, 5, 10);
    add("amountLetters", lx, ly, bank === "awb" ? 46 : 47, 15, 9, 4);
    if (bank === "awb") {
      // Centres approximatifs sur la feuille de référence, ajustés aux cases du scan.
      // Convertir une fois à la création, avant toute personnalisation du modèle.
      const centers: Partial<Record<Key, [number, number]>> = {
        dueDate: [267, 61],
        amountNumbers: [267, 70.5],
        payee: [226, 82],
        place: [185, 90.5],
        date: [221, 90.5],
        cause: [201, 98.5],
      };
      for (const f of fields) {
        const center = centers[f.id];
        if (!center) continue;
        f.x = round(center[0] - (297 - w) - f.w / 2);
        f.y = round(center[1] - (210 - h) / 2 - f.h / 2);
      }
      const letters = fields.at(-1)!;
      letters.leading = 5.3;
      letters.lines = 3;
      letters.y = 32.7;
      letters.h = 15.2;
    }
  } else {
    const [x, y, l, p, v, d, row] = c;
    add("amountNumbers", x, y, 34, 5.4, 12);
    add("amountLetters", 254, l, 96, 10, 9, 2);
    fields[1].leading = 5.5;
    add("payee", 265, p, 122, 5, 12);
    add("place", v, row, 29);
    add("date", d, row, 28);
    add("cross", 40, 38, 22, 10);
  }
  return {
    id: bank + "-" + kind,
    bank,
    kind,
    name: name + " · Original",
    version: 0,
    w,
    h,
    band: round(h * 0.2),
    fields,
    crop: [0, 0, 0, 0],
    verified: false,
    format: "US",
    digits: effect,
  };
}
export const demo = {
  amount: "875910.50",
  payee: "HATIM",
  place: "CASABLANCA",
  date: "2026-04-13",
  dueDate: "2026-12-19",
  cause: "VENTE",
  cross: false,
};
export function values(t: Template, d: typeof demo): Record<Key, string> {
  const n = cents(d.amount),
    date = (v: string) => v.split("-").reverse().join("/");
  return {
    amountNumbers: n ? figures(n, t.format) : "",
    amountLetters: n ? words(n, t.digits) : "",
    payee: d.payee.trim().toUpperCase(),
    place: d.place.trim().toUpperCase(),
    date: date(d.date),
    dueDate: date(d.dueDate),
    cause: d.cause.trim().toUpperCase(),
    cross: d.cross ? "//" : "",
  };
}
