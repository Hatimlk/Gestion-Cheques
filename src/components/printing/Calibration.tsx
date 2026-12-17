import { useState } from "react";
import { standard, type Template, type Profile } from "@/lib/printing/defaults";
import { correct } from "@/lib/printing/engine";
import { Num, Choice, angles } from "./Controls";
export type Settings = {
  p: Profile;
  t: Template;
  change: (p: Profile) => void;
  save: (validate: boolean) => void;
  test: (profile: Profile) => void;
};
export function Offsets({
  p,
  change,
  save,
  test,
  cancel,
}: Settings & { cancel: () => void }) {
  const [step, set] = useState(0.1);
  const shift = (right: number, down: number) =>
    change(correct(p, -right * step, -down * step));
  return (
    <details>
      <summary>Ajustement global de l’impression</summary>
      <div className="bar">
        <label>
          Pas
          <select value={step} onChange={(e) => set(+e.target.value)}>
            {[0.1, 0.5, 1, 5].map((v) => (
              <option key={v} value={v}>
                {v} mm
              </option>
            ))}
          </select>
        </label>
        {["Horizontal", "Vertical"].map((label, i) => (
          <div key={label} className="bar">
            <button onClick={() => shift(i - 1, -i)}>−</button>
            {label}{" "}
            {new Intl.NumberFormat("fr", {
              signDisplay: "always",
              minimumFractionDigits: 1,
            }).format(i ? p.dy : p.dx)}{" "}
            mm<button onClick={() => shift(1 - i, i)}>+</button>
          </div>
        ))}
        {["←", "→", "↑", "↓"].map((arrow, i) => (
          <button
            key={arrow}
            aria-label={["Gauche", "Droite", "Haut", "Bas"][i]}
            onClick={() => shift([-1, 1, 0, 0][i], [0, 0, -1, 1][i])}
          >
            {arrow}
          </button>
        ))}
      </div>
      <div className="bar">
        <button onClick={() => test(p)}>Tester</button>
        <button onClick={() => save(false)}>Enregistrer la correction</button>
        <button onClick={cancel}>Annuler les modifications</button>
        <button onClick={() => change({ ...p, dx: 0, dy: 0 })}>
          Réinitialiser les corrections
        </button>
      </div>
    </details>
  );
}
export const binding = (t: Template) => [t.id, t.version, t.w, t.h].join("/");
export function Calibration({ p, t, change, save, test }: Settings) {
  const [step, set] = useState(0),
    [measured, measure] = useState(100),
    [dx, x] = useState(0),
    [dy, y] = useState(0),
    [sx, X] = useState(0),
    [sy, Y] = useState(0);
  const patch = (a: Partial<Profile>) => change({ ...p, ...a });
  const exact = p.rotation % 180 ? { w: t.h, h: t.w } : { w: t.w, h: t.h };
  const a4 = { ...p, mode: "A4", w: 297, h: 210 };
  const custom = { ...p, mode: "custom", ...exact };
  const next = (i: number) => (
    <button className="main" onClick={() => set(i)}>
      Continuer
    </button>
  );
  return (
    <>
      <div className="bar">
        {["Configuration", "Impression test", "Correction", "Validation"].map(
          (name, i) => (
            <button
              key={i}
              disabled={i > step}
              aria-pressed={i === step}
              onClick={() => set(i)}
            >
              {i + 1}. {name}
            </button>
          ),
        )}
      </div>
      <p>
        {t.name} · {t.w} × {t.h} mm · {p.w >= p.h ? "Paysage" : "Portrait"} · X{" "}
        {p.dx} mm / Y {p.dy} mm
      </p>
      {step === 0 && (
        <>
          <div className="fields">
            {(
              [
                ["name", "Profil"],
                ["model", "Modèle d’imprimante"],
                ["tray", "Bac"],
              ] as const
            ).map(([k, l]) => (
              <label key={k}>
                {l}
                <input
                  value={p[k]}
                  onChange={(e) => patch({ [k]: e.target.value })}
                />
              </label>
            ))}
            <Choice
              label="Papier"
              options={["Standard A4 – Paysage", "Format personnalisé"]}
              value={p.mode === "A4" ? 0 : 1}
              on={(i) => change(i ? custom : a4)}
            />
            {p.mode === "custom" && (
              <>
                <Num
                  label="Largeur (mm)"
                  min={50}
                  value={p.w}
                  on={(w) => patch({ w })}
                />
                <Num
                  label="Hauteur (mm)"
                  min={30}
                  value={p.h}
                  on={(h) => patch({ h })}
                />
                <button onClick={() => patch({ w: p.h, h: p.w })}>
                  Inverser l’orientation
                </button>
                <button onClick={() => change(custom)}>
                  Taille du document
                </button>
              </>
            )}
            <Choice
              label="Rotation"
              options={angles}
              value={p.rotation / 90}
              on={(n) => patch({ rotation: n * 90 })}
            />
            <Choice
              label="Alignement"
              options={[
                "Haut gauche",
                "Haut centre",
                "Haut droite",
                "Centre gauche",
                "Centre",
                "Centre droite",
                "Bas gauche",
                "Bas centre",
                "Bas droite",
                "Personnalisé",
              ]}
              value={p.alignment}
              on={(alignment) => patch({ alignment })}
            />
            {p.alignment === 9 && (
              <>
                <Num label="X" value={p.x} on={(x) => patch({ x })} />
                <Num label="Y" value={p.y} on={(y) => patch({ y })} />
              </>
            )}
            {(
              [
                [
                  "feed",
                  "Bord introduit",
                  ["À vérifier", "Haut", "Bas", "Gauche", "Droite"],
                ],
                [
                  "face",
                  "Face imprimable",
                  ["À vérifier", "Vers le haut", "Vers le bas"],
                ],
              ] as const
            ).map(([k, l, opts]) => (
              <Choice
                key={k}
                label={l}
                options={opts}
                value={(opts as readonly string[]).indexOf(p[k])}
                on={(i) => patch({ [k]: opts[i] })}
              />
            ))}
            {(
              [
                ["left", "Marge gauche"],
                ["right", "Marge droite"],
                ["top", "Marge haute"],
                ["bottom", "Marge basse"],
                ["minWidth", "Largeur min. du bac"],
                ["minHeight", "Hauteur min. du bac"],
                ["dx", "Décalage X"],
                ["dy", "Décalage Y"],
              ] as const
            ).map(([k, l]) => (
              <Num
                key={k}
                label={l + " (mm)"}
                min={k.startsWith("d") ? -1000 : 0}
                value={p[k]}
                on={(v) => patch({ [k]: v })}
              />
            ))}
          </div>
          <div className="bar">
            <button
              onClick={() =>
                change({
                  ...standard,
                  id: crypto.randomUUID(),
                  name: "Nouvelle imprimante",
                })
              }
            >
              Nouveau profil
            </button>
            <button
              onClick={() =>
                patch({
                  id: crypto.randomUUID(),
                  version: 0,
                  name: p.name + " · Copie",
                })
              }
            >
              Dupliquer
            </button>
            <button onClick={() => patch({ active: !p.active })}>
              {p.active ? "Désactiver" : "Activer"}
            </button>
            <button onClick={() => save(false)}>Enregistrer le profil</button>
            {next(1)}
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <p>
            Utilisez une feuille vierge. Jamais un original. Vérifiez le format
            accepté par le bac avant le test d’alimentation.
          </p>
          <div className="bar">
            <button onClick={() => test(a4)}>Géométrie A4</button>
            <button onClick={() => test(custom)}>
              Alimentation au format du document
            </button>
            <button onClick={() => test(p)}>Tester le profil actuel</button>
            {next(2)}
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <div className="fields">
            <Num
              label="Règle de 100 mm mesurée (mm)"
              value={measured}
              on={measure}
            />
          </div>
          {measured !== 100 ? (
            <div className="warn">
              Vérifiez l’échelle 100 %, désactivez l’ajustement et refaites le
              test avant de déplacer le texte.
            </div>
          ) : (
            <>
              <p>
                Texte retourné ou incliné ? Vérifiez la rotation et les guides.
                Si l’écart varie entre les essais, contrôlez le bac et la prise
                du papier.
              </p>
              <div className="fields">
                <Choice
                  label="Horizontal"
                  value={sx}
                  on={X}
                  options={["Trop à droite", "Trop à gauche"]}
                />
                <Num label="Écart X (mm)" min={0} value={dx} on={x} />
                <Choice
                  label="Vertical"
                  value={sy}
                  on={Y}
                  options={["Trop bas", "Trop haut"]}
                />
                <Num label="Écart Y (mm)" min={0} value={dy} on={y} />
              </div>
              <button
                className="main"
                onClick={() => {
                  change(correct(p, sx ? -dx : dx, sy ? -dy : dy));
                  x(0);
                  y(0);
                  set(3);
                }}
              >
                Appliquer les écarts
              </button>
            </>
          )}
        </>
      )}
      {step === 3 && (
        <div className="bar">
          <button onClick={() => test(p)}>Refaire le test</button>
          <button onClick={() => set(2)}>Corriger à nouveau</button>
          <button
            onClick={() => {
              patch({ dx: 0, dy: 0 });
              set(0);
            }}
          >
            Recommencer
          </button>
          <button onClick={() => save(false)}>Enregistrer le profil</button>
          <button
            className="main"
            onClick={() => {
              if (
                confirm(
                  "Test physique réalisé avec ce profil, échelle et positions vérifiées ?",
                )
              )
                save(true);
            }}
          >
            Valider la calibration
          </button>
        </div>
      )}
    </>
  );
}
