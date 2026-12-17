import { useState } from "react";
import { api } from "@/lib/api";
import {
  base,
  background,
  round,
  labels,
  type Field,
  type Template,
  type Profile,
  type Key,
} from "@/lib/printing/defaults";
import type { Layout } from "@/lib/printing/engine";
import { Num, Choice, Toggle, angles } from "./Controls";
import { Preview } from "./Preview";
export function TemplateEditor({
  t,
  p,
  result,
  change,
  save,
  test,
}: {
  t: Template;
  p: Profile;
  result: Layout;
  change: (a: Template) => void;
  save: () => void;
  test: () => void;
}) {
  const [selected, select] = useState<Key | null>("amountNumbers"),
    [past, setPast] = useState<Template[]>([]),
    [future, setFuture] = useState<Template[]>([]),
    [versions, setVersions] = useState<Template[]>([]);
  const f = t.fields.find((a) => a.id === selected);
  const original = base(t.bank, t.kind);
  const update = (patch: Partial<Template>, drag = false) => {
    if (!drag) setPast([...past.slice(-79), t]);
    setFuture([]);
    change({ ...t, verified: false, ...patch });
  };
  function move(field: Field, drag = false) {
    update(
      { fields: t.fields.map((a) => (a.id === field.id ? field : a)) },
      drag,
    );
  }
  const legacy =
    "positions_" +
    (
      background(t).split("/").pop()!.slice(0, -4) +
      " - " +
      (t.kind === "EFFET" ? "Effet" : "Chèque")
    ).replaceAll(" ", "_");
  const oldKey =
    "positions_" +
    ({
      bp: "BANQUE_POPULAIRE",
      cam: "CREDIT_AGRICOLE",
      barid: "AL_BARID_BANK",
      cih: "CIH_BANK",
      cdm: "CREDIT_DU_MAROC",
    }[t.bank as "bp" | "cam" | "barid" | "cih" | "cdm"] ??
      legacy.slice(10).split("_-_")[0]) +
    "_-_" +
    (t.kind === "EFFET" ? "Effet" : "Chèque");
  function migrate() {
    if (
      !confirm(
        "Confirmez les dimensions mesurées et l’ancien canevas 800 × 350 px. Import approximatif à vérifier avant enregistrement.",
      )
    )
      return;
    try {
      const old = JSON.parse(localStorage.getItem(oldKey)!),
        offset = JSON.parse(
          localStorage.getItem("printerGlobalOffset") || "null",
        );
      const fields = t.fields.map((a) => {
        const v = old?.[a.id];
        return Number.isFinite(v?.x) && Number.isFinite(v?.y)
          ? { ...a, x: round((v.x * t.w) / 800), y: round((v.y * t.h) / 350) }
          : a;
      });
      update({ fields });
      if (offset)
        alert(
          "Ancienne correction distincte (px) " +
            offset.x +
            " / " +
            offset.y +
            ". Recalibrez le profil en mm.",
        );
    } catch {
      alert("Sauvegarde illisible");
    }
  }
  return (
    <>
      <div className="fields">
        <label>
          Modèle
          <input
            value={t.name}
            onChange={(e) => update({ name: e.target.value })}
          />
        </label>
        <Num
          label="Largeur (mm)"
          value={t.w}
          min={50}
          on={(w) => update({ w })}
        />
        <Num
          label="Hauteur (mm)"
          value={t.h}
          min={30}
          on={(h) => update({ h })}
        />
        <Num
          label="Bande protégée (mm)"
          min={5}
          max={t.h}
          value={t.band}
          on={(band) => update({ band })}
        />
      </div>
      <div className="editor">
        <div className="min-w-0">
          <Preview
            t={t}
            p={p}
            result={result}
            edit={{
              selected,
              select,
              move,
              undo: () => {
                if (past.length) {
                  change(past.at(-1)!);
                  setPast(past.slice(0, -1));
                  setFuture([t, ...future]);
                }
              },
              redo: () => {
                if (future.length) {
                  change(future[0]);
                  setPast([...past, t]);
                  setFuture(future.slice(1));
                }
              },
            }}
          />
          <details>
            <summary>Recadrer le fond et formater les montants</summary>
            <div className="fields">
              {["Gauche", "Haut", "Droite", "Bas"].map((label, i) => (
                <Num
                  key={label}
                  label={label + " (%)"}
                  value={t.crop[i]}
                  min={0}
                  max={45}
                  on={(n) =>
                    update({ crop: t.crop.map((v, j) => (j === i ? n : v)) })
                  }
                />
              ))}
              <Choice
                label="Format"
                value={["US", "FR", "plain", "DH"].indexOf(t.format)}
                options={[
                  "#875,910.50#",
                  "#875 910,50#",
                  "875 910,50",
                  "875 910,50 DH",
                ]}
                on={(i) => update({ format: ["US", "FR", "plain", "DH"][i] })}
              />
              <Toggle value={t.digits} on={(digits) => update({ digits })}>
                Centimes en chiffres
              </Toggle>
            </div>
          </details>
          <div className="bar">
            <button
              onClick={() =>
                update({
                  ...original,
                  id: t.id,
                  name: t.name,
                  version: t.version,
                })
              }
            >
              Réinitialiser le modèle
            </button>
            <button
              onClick={() =>
                update({
                  id: crypto.randomUUID(),
                  name: t.name + " · Copie",
                  version: 0,
                })
              }
            >
              Dupliquer le modèle
            </button>
            {localStorage.getItem(oldKey) && (
              <button onClick={migrate}>
                Importer les anciennes positions
              </button>
            )}
            {t.version > 0 && (
              <button
                onClick={() =>
                  api
                    .get<Template[]>("/print/templates/" + t.id + "/versions")
                    .then(setVersions)
                    .catch((e) => alert(e.message))
                }
              >
                Versions
              </button>
            )}
            {versions.map((v) => (
              <button
                key={v.version}
                onClick={() =>
                  update({ ...v, version: t.version, verified: false })
                }
              >
                Restaurer v{v.version}
              </button>
            ))}
          </div>
          <Toggle value={t.verified} on={(verified) => update({ verified })}>
            Dimensions, bande et positions vérifiées sur papier
          </Toggle>
        </div>
        <aside key={selected}>
          <label>
            Champ
            <select
              value={selected ?? ""}
              onChange={(e) => select(e.target.value as Key)}
            >
              <option value="">Sélectionner</option>
              {t.fields.map((a) => (
                <option key={a.id} value={a.id}>
                  {labels[a.id]}
                </option>
              ))}
            </select>
          </label>
          {f && (
            <>
              <div className="bar">
                <Toggle
                  value={f.locked}
                  on={(locked) => move({ ...f, locked })}
                >
                  Verrouillé
                </Toggle>
                <Toggle
                  value={f.visible}
                  on={(visible) => move({ ...f, visible })}
                >
                  Visible
                </Toggle>
              </div>
              <fieldset disabled={f.locked} className="fields">
                {(
                  [
                    ["x", "X (mm)"],
                    ["y", "Y (mm)"],
                    ["w", "Largeur"],
                    ["h", "Hauteur"],
                    ["size", "Roboto (pt)"],
                    ["min", "Mini (pt)"],
                    ["leading", "Interligne"],
                    ["lines", "Lignes"],
                  ] as const
                ).map(([k, label]) => (
                  <Num
                    key={k}
                    label={label}
                    value={f[k]}
                    step={k === "lines" ? 1 : 0.1}
                    min={
                      k === "lines"
                        ? 1
                        : k === "x" || k === "y"
                          ? -1000
                          : k === "size" || k === "min"
                            ? 6
                            : 0.1
                    }
                    on={(v) => move({ ...f, [k]: v })}
                  />
                ))}
                <Choice
                  label="Horizontal"
                  value={f.align}
                  options={["Gauche", "Centre", "Droite"]}
                  on={(align) => move({ ...f, align })}
                />
                <Choice
                  label="Vertical"
                  value={f.vertical}
                  options={["Haut", "Milieu", "Bas"]}
                  on={(vertical) => move({ ...f, vertical })}
                />
                <Choice
                  label="Rotation"
                  value={f.rotation / 90}
                  options={angles}
                  on={(n) => move({ ...f, rotation: n * 90 })}
                />
                <Toggle value={f.bold} on={(bold) => move({ ...f, bold })}>
                  Gras
                </Toggle>
                <button
                  onClick={() =>
                    move(original.fields.find((a) => a.id === f.id)!)
                  }
                >
                  Réinitialiser
                </button>
              </fieldset>
            </>
          )}
        </aside>
      </div>
      <div className="bar">
        <button onClick={test}>Impression test</button>
        <button className="main" onClick={save}>
          Enregistrer les positions · v{t.version + 1}
        </button>
      </div>
    </>
  );
}
