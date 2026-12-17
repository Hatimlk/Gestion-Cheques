import { useRef, useState } from "react";
import {
  background,
  labels,
  round,
  type Template,
  type Profile,
  type Field,
  type Key,
} from "@/lib/printing/defaults";
import {
  mm,
  origin,
  rotate,
  screenMm,
  type Layout,
} from "@/lib/printing/engine";
import { Toggle } from "./Controls";
export type Editor = {
  selected: Key | null;
  select: (key: Key | null) => void;
  move: (f: Field, drag?: boolean) => void;
  undo: () => void;
  redo: () => void;
};
export function Preview({
  t,
  p,
  result,
  edit,
}: {
  t: Template;
  p: Profile;
  result: Layout;
  edit?: Editor;
}) {
  const [page, setPage] = useState(false),
    [border, setBorder] = useState(false),
    [ghost, setGhost] = useState(false),
    [zoom, setZoom] = useState(100),
    [grid, setGrid] = useState(false),
    [ruler, setRuler] = useState(false),
    [snap, setSnap] = useState(false),
    [locked, setLock] = useState(false),
    [bg, setBg] = useState(true);
  const sheet = page && !edit,
    box = origin(t, p),
    angle = sheet ? p.rotation : 0;
  const shift = rotate({ x: 0, y: 0 }, t.w, t.h, angle);
  const offset = rotate({ x: p.dx, y: p.dy }, 0, 0, (360 - p.rotation) % 360);
  const [left, top, right, bottom] = t.crop;
  const drag = useRef<{
    field: Field;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const size = sheet ? p : t;
  const transform = sheet
    ? "translate(" +
      (box.x + shift.x) +
      " " +
      (box.y + shift.y) +
      ") rotate(" +
      angle +
      ")"
    : "";
  const f = t.fields.find((a) => a.id === edit?.selected);
  return (
    <div className="min-w-0">
      <div className="bar">
        {edit ? (
          <>
            <button onClick={edit.undo}>Annuler</button>
            <button onClick={edit.redo}>Rétablir</button>
            <Toggle value={bg} on={setBg}>
              Fond
            </Toggle>
            <Toggle value={grid} on={setGrid}>
              Grille
            </Toggle>
            <Toggle value={ruler} on={setRuler}>
              Règles
            </Toggle>
            <Toggle value={snap} on={setSnap}>
              Aimant 1 mm
            </Toggle>
            <Toggle value={locked} on={setLock}>
              Verrouiller
            </Toggle>
          </>
        ) : (
          <>
            <button aria-pressed={!sheet} onClick={() => setPage(false)}>
              Document bancaire
            </button>
            <button aria-pressed={sheet} onClick={() => setPage(true)}>
              Feuille d’impression
            </button>
            {sheet && (
              <>
                <Toggle value={border} on={setBorder}>
                  Afficher les limites du document
                </Toggle>
                <Toggle value={ghost} on={setGhost}>
                  Fond translucide
                </Toggle>
              </>
            )}
          </>
        )}
        <select
          aria-label="Zoom"
          className="ml-auto"
          value={zoom}
          onChange={(e) => setZoom(+e.target.value)}
        >
          {[50, 75, 100, 125, 150, 200].map((z) => (
            <option key={z} value={z}>
              {z === 100 ? "Ajuster · " : ""}
              {z} %
            </option>
          ))}
        </select>
      </div>
      <div className="canvas">
        <svg
          role="img"
          aria-label="Aperçu en millimètres"
          tabIndex={edit ? 0 : undefined}
          style={{ width: zoom + "%", touchAction: edit ? "none" : "auto" }}
          viewBox={"0 0 " + size.w + " " + size.h}
          onKeyDown={(e) => {
            if (!edit) return;
            if (e.ctrlKey && ["z", "y"].includes(e.key)) {
              e.preventDefault();
              e.key === "z" ? edit.undo() : edit.redo();
            }
            if (e.key === "Escape") edit.select(null);
            if (!f || f.locked || locked || !e.key.startsWith("Arrow")) return;
            e.preventDefault();
            const d = e.shiftKey ? 1 : 0.1;
            edit.move({
              ...f,
              x: round(
                f.x +
                  (e.key === "ArrowRight" ? d : e.key === "ArrowLeft" ? -d : 0),
              ),
              y: round(
                f.y +
                  (e.key === "ArrowDown" ? d : e.key === "ArrowUp" ? -d : 0),
              ),
            });
          }}
          onPointerMove={(e) => {
            const a = drag.current;
            if (!a || !edit) return;
            const scale = (d: number) =>
              screenMm(d, e.currentTarget.getBoundingClientRect().width, t.w);
            const adjust = snap ? Math.round : round;
            edit.move(
              {
                ...a.field,
                x: adjust(a.field.x + scale(e.clientX - a.x)),
                y: adjust(a.field.y + scale(e.clientY - a.y)),
              },
              a.moved,
            );
            a.moved = true;
          }}
          onLostPointerCapture={() => (drag.current = null)}
        >
          <g transform={transform}>
            {((!sheet && (!edit || bg)) || (sheet && ghost)) &&
              !(t.kind === "EFFET" && t.bank === "barid") && (
                <svg width={t.w} height={t.h} overflow="hidden">
                  <image
                    href={background(t)}
                    x={(-left * t.w) / (100 - left - right)}
                    y={(-top * t.h) / (100 - top - bottom)}
                    width={(100 * t.w) / (100 - left - right)}
                    height={(100 * t.h) / (100 - top - bottom)}
                    opacity={sheet ? 0.24 : 1}
                    preserveAspectRatio="xMidYMid meet"
                  />
                </svg>
              )}
            {sheet && border && (
              <rect
                width={t.w}
                height={t.h}
                stroke="#64748b"
                strokeWidth=".25"
                strokeDasharray="2 1"
                fill="none"
              />
            )}
            {edit && (
              <>
                <rect
                  y={t.h - t.band}
                  width={t.w}
                  height={t.band}
                  fill="#e11d4820"
                />
                {grid && (
                  <>
                    <defs>
                      <pattern
                        id="gridMM"
                        width="5"
                        height="5"
                        patternUnits="userSpaceOnUse"
                      >
                        <path
                          d="M0 5V0H5"
                          stroke="#2563eb"
                          strokeWidth=".15"
                          fill="none"
                        />
                      </pattern>
                    </defs>
                    <rect width={t.w} height={t.h} fill="url(#gridMM)" />
                  </>
                )}
                {ruler &&
                  [0, 1].map((axis) => (
                    <g key={axis} fontSize="2.4" fill="#204c91">
                      {Array.from(
                        { length: Math.floor((axis ? t.h : t.w) / 10) },
                        (_, i) => (
                          <text
                            key={i}
                            x={axis ? 0.4 : i * 10}
                            y={axis ? i * 10 : 2.5}
                          >
                            {i * 10}
                          </text>
                        ),
                      )}
                    </g>
                  ))}
              </>
            )}
            <g
              transform={
                edit ? "" : "translate(" + offset.x + " " + offset.y + ")"
              }
              fill="black"
              fontFamily="BankRoboto"
              style={{ fontKerning: "none" }}
            >
              {result.lines.map((l, i) => (
                <text
                  key={i}
                  transform={
                    "translate(" + l.x + " " + l.y + ") rotate(" + l.angle + ")"
                  }
                  fontSize={mm(l.size)}
                  fontWeight={l.bold ? 700 : 400}
                  textLength={l.width}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {l.text}
                </text>
              ))}
              {result.strokes.map((s, i) => (
                <line
                  key={i}
                  x1={s.from.x}
                  y1={s.from.y}
                  x2={s.to.x}
                  y2={s.to.y}
                  stroke="black"
                  strokeWidth={mm(1)}
                />
              ))}
            </g>
            {edit &&
              t.fields.map((a) => (
                <rect
                  key={a.id}
                  x={a.x}
                  y={a.y}
                  width={a.w}
                  height={a.h}
                  fill={a.id === edit.selected ? "#2563eb33" : "#2563eb08"}
                  stroke={a.locked ? "gray" : "#2563eb"}
                  strokeWidth={a.id === edit.selected ? 0.45 : 0.18}
                  cursor={locked || a.locked ? "pointer" : "move"}
                  onPointerDown={(e) => {
                    const svg = e.currentTarget.ownerSVGElement!;
                    svg.focus();
                    edit.select(a.id);
                    if (!locked && !a.locked) {
                      svg.setPointerCapture(e.pointerId);
                      drag.current = {
                        field: a,
                        x: e.clientX,
                        y: e.clientY,
                        moved: false,
                      };
                    }
                  }}
                >
                  <title>{labels[a.id]}</title>
                </rect>
              ))}
          </g>
        </svg>
      </div>
      <div className="bar text-slate-500">
        <span>
          {size.w} × {size.h} mm · {sheet ? p.name : t.name}
        </span>
        {edit && <span>Flèches ±0,1 mm · Maj ±1 mm · Ctrl Z / Y · Échap</span>}
      </div>
      {result.issues.length > 0 && (
        <div className="warn" role="alert">
          {result.issues.join(" · ")}
        </div>
      )}
    </div>
  );
}
