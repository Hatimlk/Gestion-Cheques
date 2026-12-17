import { useState, useEffect } from "react";
import {
  FileCheck2,
  FlipVertical,
  Inbox,
  MoveHorizontal,
  MoveUp,
  Printer,
  FileOutput,
  ScanLine,
} from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/lib/AppContext";
import { banks, type Profile } from "@/lib/printing/defaults";
export function Guide({ p }: { p: Profile }) {
  return (
    <div className="fields guide">
      {[
        FileCheck2,
        FlipVertical,
        Inbox,
        MoveHorizontal,
        MoveUp,
        Printer,
        FileOutput,
        ScanLine,
      ].map((Icon, i) => (
        <div key={i}>
          <svg viewBox="0 0 110 55" width="110" aria-hidden>
            <rect x="12" y="7" width="86" height="41" rx="5" fill="#eef5ff" />
            <path
              d="M20 19h16m-16 6h12m42 6h16m-16 6h12"
              stroke="#93b7e6"
              strokeWidth="2"
            />
            <Icon
              x={43}
              y={15}
              color="#2c518f"
              style={{
                transformOrigin: "center",
                transform:
                  i === 4
                    ? "rotate(" +
                      ({ Bas: 180, Gauche: -90, Droite: 90 }[
                        p.feed as "Bas" | "Gauche" | "Droite"
                      ] || 0) +
                      "deg)"
                    : undefined,
              }}
            />
          </svg>
          {i + 1}.{" "}
          {
            [
              "Préparer le document",
              "Face · " + p.face,
              "Bac · " + (p.tray || "à vérifier"),
              "Ajuster les guides",
              "Bord introduit · " + p.feed,
              "Choisir " + (p.model || "l’imprimante"),
              "Imprimer à 100 %",
              "Contrôler avant de confirmer",
            ][i]
          }
        </div>
      ))}
    </div>
  );
}
type Row = {
  created_at: string;
  name: string;
  bank: string;
  kind: string;
  reference: string;
  profile: string;
  template: string;
  version: number;
  status: string;
  attempts: number;
  source: string;
  reason: string;
};
const statuses: Record<string, string> = {
  TEST: "Test",
  PRINT_REQUESTED: "En attente",
  CONFIRMED: "Confirmée par l’utilisateur",
  CANCELLED: "Annulée",
};
export function History() {
  const { users } = useApp();
  const [rows, set] = useState<Row[]>([]),
    [error, fail] = useState(""),
    [query, filter] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    api
      .get<Row[]>("/print/history?" + new URLSearchParams(query))
      .then((data) => {
        if (active) {
          set(data);
          fail("");
        }
      })
      .catch((e) => fail(e.message));
    return () => {
      active = false;
    };
  }, [query]);
  return (
    <>
      <div className="bar">
        {["from", "until"].map((k) => (
          <label key={k}>
            {k === "from" ? "Depuis" : "Avant le"}
            <input
              type="date"
              onChange={(e) =>
                filter({
                  ...query,
                  [k]: e.target.value
                    ? new Date(e.target.value + "T00:00:00").toISOString()
                    : "",
                })
              }
            />
          </label>
        ))}
        {Object.entries({
          bank: banks.map((b) => [b[0], b[1]]),
          kind: [
            ["CHEQUE", "Chèque"],
            ["EFFET", "Effet"],
          ],
          user: users.map((u) => [String(u.id), u.name]),
          status: Object.entries(statuses),
        }).map(([k, opts]) => (
          <label key={k}>
            {
              {
                bank: "Banque",
                kind: "Type",
                user: "Utilisateur",
                status: "Statut",
              }[k]
            }
            <select onChange={(e) => filter({ ...query, [k]: e.target.value })}>
              <option value="">Tous</option>
              {opts.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {error}
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {[
                "Date",
                "Utilisateur",
                "Banque",
                "Type",
                "Référence",
                "Profil",
                "Modèle",
                "Demande",
                "Statut",
                "Essais",
                "Motif",
              ].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {[
                  new Date(r.created_at).toLocaleString("fr"),
                  r.name,
                  banks.find((b) => b[0] === r.bank)?.[1],
                  r.kind,
                  r.reference,
                  r.profile,
                  r.template + " v" + r.version,
                  (
                    {
                      new: "Initiale",
                      test: "Test",
                      instance: "Instance",
                      check: "Réimpression",
                    } as Record<string, string>
                  )[r.source],
                  statuses[r.status],
                  r.attempts,
                  r.reason,
                ].map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        500 dernières demandes correspondant aux filtres. La confirmation est
        manuelle.
      </p>
    </>
  );
}
