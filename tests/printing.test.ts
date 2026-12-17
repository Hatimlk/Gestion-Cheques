import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import {
  base,
  banks,
  standard,
  demo,
  values,
  background,
} from "../src/lib/printing/defaults";
import {
  fonts,
  layout,
  pt,
  mm,
  origin,
  correct,
  toPage,
  screenMm,
} from "../src/lib/printing/engine";
import { generate } from "../src/lib/printing/pdf";
import { cents, words, figures } from "../src/lib/numberToLetters";
const read = (name: string) =>
  readFileSync(
    "node_modules/@expo-google-fonts/roboto/" +
      name +
      "/Roboto_" +
      name +
      ".ttf",
  );
const faces = fonts(read("400Regular"), read("700Bold"));
const t = base("awb", "EFFET"),
  p = standard;
test("millimètres, rotations, marges et corrections cumulées", () => {
  assert.equal(mm(pt(297)), 297);
  assert.deepEqual(origin(t, p), { x: 97, y: (210 - t.h) / 2, w: 200, h: t.h });
  for (const zoom of [0.8, 1, 1.25, 1.5])
    assert.equal(screenMm(40 * zoom, 800 * zoom, 200), 10);
  const fixed = correct(
    correct({ ...p, alignment: 9, x: 1, y: 2 }, 3, -4),
    -2,
    5,
  );
  for (const [i, [x, y]] of [
    [3, 6],
    [t.h - 5, 4],
    [197, t.h - 4],
    [5, 198],
  ].entries())
    assert.deepEqual(
      toPage({ x: 3, y: 5 }, t, { ...fixed, rotation: i * 90 }),
      { x, y },
    );
});
test("MAD", () => {
  for (const raw of [
    "1.000",
    "3,345",
    "-1",
    "1e2",
    "12 00",
    "1 00.01",
    "",
    "1,2.3",
  ])
    assert.equal(cents(raw), null);
  assert.equal(cents("9 999 999 999 999,99"), 999999999999999);
  assert.equal(words(100), "UN DIRHAM");
  assert.equal(words(1050), "DIX DIRHAMS ET CINQUANTE CENTIMES");
  assert.equal(words(125000), "MILLE DEUX CENT CINQUANTE DIRHAMS");
  assert.equal(
    words(1234567),
    "DOUZE MILLE TROIS CENT QUARANTE-CINQ DIRHAMS ET SOIXANTE-SEPT CENTIMES",
  );
  assert.equal(words(100000000), "UN MILLION DE DIRHAMS");
  assert.equal(figures(87591050, "US"), "#875,910.50#");
  assert.equal(
    words(87591050, true),
    "HUIT CENT SOIXANTE-QUINZE MILLE NEUF CENT DIX DIRHAMS ET 50 CENTIMES",
  );
});
for (const [bank] of banks)
  for (const kind of ["CHEQUE", "EFFET"] as const)
    test(bank + " " + kind, () => {
      const template = base(bank, kind);
      assert.ok(readFileSync("public" + background(template)).length);
      const l = layout(template, p, values(template, demo), faces);
      if (bank === "barid" && kind === "EFFET")
        assert.match(l.issues.join(), /incorrect/);
      else assert.deepEqual(l.issues, []);
    });
test("débordement, bande et chevauchement", () => {
  const d = values(t, {
    ...demo,
    payee: "W".repeat(200),
    cause: "M".repeat(100),
  });
  const l = layout(t, { ...p, dy: 60 }, d, faces);
  assert.equal(l.issues.filter((i) => i.includes("débordement")).length, 2);
  assert.ok(l.issues.some((i) => i.includes("magnétique")));
  const copy = structuredClone(t);
  copy.fields[0].y = copy.fields[1].y;
  assert.ok(
    layout(copy, p, d, faces).issues.some((i) => i.includes("chevauchement")),
  );
});
for (const [file, template, calibration, custom] of [
  ["test-effet-attijariwafa", t, false, false],
  ["test-cheque-attijariwafa", base("awb", "CHEQUE"), false, false],
  ["calibration-a4-paysage", t, true, false],
  ["calibration-format-personnalise", t, true, true],
] as const)
  test(file, async () => {
    const profile = custom ? { ...p, mode: "custom", w: t.w, h: t.h } : p;
    const result = layout(template, profile, values(template, demo), faces);
    const bytes = await generate(
      template,
      profile,
      faces,
      calibration ? null : result,
    );
    const doc = await PDFDocument.load(bytes);
    assert.equal(doc.getPageCount(), 1);
    const box = doc.getPage(0).getMediaBox();
    assert.ok(
      Math.abs(mm(box.width) - profile.w) < 0.001 &&
        Math.abs(mm(box.height) - profile.h) < 0.001,
    );
    assert.ok(!Buffer.from(bytes).includes(Buffer.from("/Subtype /Image")));
    assert.ok(Buffer.from(bytes).includes(Buffer.from("/FontFile2")));
    mkdirSync("output/pdf", { recursive: true });
    writeFileSync("output/pdf/" + file + ".pdf", bytes);
  });
