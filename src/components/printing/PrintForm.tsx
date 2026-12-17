import { useApp } from "@/lib/AppContext";
import {
  values,
  type Template,
  type demo,
} from "@/lib/printing/defaults";
import { cents } from "@/lib/numberToLetters";
import { Toggle } from "./Controls";
export type Form = typeof demo & {
  account: string;
  number: string;
  facture: string;
  reason: string;
};
export function PrintForm({
  t,
  d,
  change,
  source,
}: {
  t: Template;
  d: Form;
  change: (form: Form) => void;
  source: string;
}) {
  const { partnerList } = useApp();
  const effect = t.kind === "EFFET",
    existing = source !== "new",
    check = source === "check";
  function input(
    k: Exclude<keyof Form, "cross" | "account">,
    name: string,
    max = 100,
  ) {
    return (
      <label>
        {name}
        <input
          value={d[k]}
          maxLength={max}
          disabled={
            (existing && ["amount", "payee"].includes(k)) ||
            (check && ["date", "dueDate", "number", "facture"].includes(k))
          }
          list={k === "payee" ? "payees" : undefined}
          inputMode={k === "amount" ? "decimal" : undefined}
          type={k === "date" || k === "dueDate" ? "date" : "text"}
          onChange={(e) => change({ ...d, [k]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <>
      {input("amount", "Montant en MAD", 22)}
      {input("payee", "Bénéficiaire", 200)}
      <datalist id="payees">
        {partnerList.map((a) => (
          <option key={a.id} value={a.name} />
        ))}
      </datalist>
      {input("place", effect ? "Lieu de création" : "Ville")}
      {input("date", effect ? "Date de création" : "Date d’émission")}
      {source !== "instance" &&
        input("number", effect ? "N° de l’effet" : "N° du chèque", 50)}
      {effect ? (
        <>
          {input("dueDate", "Échéance")}
          {input("cause", "Cause")}
          {input("facture", "Facture (facultatif)")}
        </>
      ) : (
        <Toggle value={d.cross} on={(cross) => change({ ...d, cross })}>
          {d.cross ? "Chèque barré" : "Chèque normal"}
        </Toggle>
      )}
      {existing && input("reason", "Motif (facultatif)", 250)}
      {d.amount && (
        <div className="col-span-full text-primary font-semibold">
          {cents(d.amount)
            ? values(t, d).amountLetters
            : "Saisissez un montant positif, par exemple 1 250,50."}
        </div>
      )}
    </>
  );
}
