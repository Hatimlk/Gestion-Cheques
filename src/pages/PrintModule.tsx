import { useState, useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CircleHelp, History as Clock, Printer } from "lucide-react";
import regular from "@expo-google-fonts/roboto/400Regular/Roboto_400Regular.ttf?url";
import bold from "@expo-google-fonts/roboto/700Bold/Roboto_700Bold.ttf?url";
import { useApp } from "@/lib/AppContext";
import { api } from "@/lib/api";
import { cents, decimal } from "@/lib/numberToLetters";
import {
  banks,
  base,
  standard,
  demo,
  values,
  type Template,
  type Profile,
  type Kind,
} from "@/lib/printing/defaults";
import { fonts, layout, type Fonts } from "@/lib/printing/engine";
import {
  Calibration,
  Offsets,
  binding,
} from "@/components/printing/Calibration";
import { PrintForm, type Form } from "@/components/printing/PrintForm";
import { Preview } from "@/components/printing/Preview";
import { TemplateEditor } from "@/components/printing/TemplateEditor";
import { History, Guide } from "@/components/printing/Extras";
import { useOutput } from "@/components/printing/PrintOutput";
import "@/components/printing/print.css";

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
function bankOf(name: string) {
  const key = normalize(name);
  const aliases: Record<string, string> = {
    awb: "awb",
    attijariwafa: "awb",
    bp: "bp",
    bmce: "boa",
    boa: "boa",
    cih: "cih",
    creditagricole: "cam",
    creditmaroc: "cdm",
    societegeneralemaroc: "sg",
    baridbank: "barid",
  };
  return banks.find((b) => normalize(b[1]) === key)?.[0] ?? aliases[key];
}
const defaultKey = "print.defaultProfile";
export function PrintModule() {
  const location = useLocation();
  return (
    <Workspace
      key={location.key}
      query={new URLSearchParams(location.search)}
    />
  );
}
function Workspace({ query }: { query: URLSearchParams }) {
  const { checks, instances, bankAccounts, currentUser, partnerList } =
      useApp(),
    navigate = useNavigate();
  const admin = currentUser?.role === "Administrateur";
  const check = checks.find((c) => c.id === query.get("check")),
    inst = instances.find((a) => String(a.id) === query.get("instance"));
  const source = query.has("check")
    ? "check"
    : query.has("instance")
      ? "instance"
      : "new";
  const account = bankAccounts.find((a) => a.id === check?.bankAccountId);
  const initialBank = account ? bankOf(account.bankName) : undefined;
  const initialKind =
    check?.type === "Effet" || inst?.mdp === "Effet" ? "EFFET" : "CHEQUE";
  const [d, form] = useState<Form>({
    amount: check || inst ? String(check?.amount ?? inst?.amount) : "",
    payee: check?.partnerName ?? inst?.partnerName ?? "",
    date:
      check?.emissionDate ??
      inst?.date ??
      new Date().toLocaleDateString("sv-SE"),
    dueDate: check?.dueDate ?? inst?.paymentDate ?? "",
    place: "Agadir",
    cause: inst?.facture ?? "",
    facture: check?.facture ?? inst?.facture ?? "",
    account: check?.bankAccountId ?? "",
    number: check?.number ?? "",
    reason: "",
    cross: false,
  });
  const [tab, show] = useState(0),
    [guide, help] = useState(false),
    [error, fail] = useState(""),
    [ready, loaded] = useState(false),
    [faces, load] = useState<Fonts | null>(null);
  const [templates, templatesSet] = useState<Template[]>([]),
    [profiles, profilesSet] = useState<Profile[]>([]);
  const [t, setT] = useState(() => base(initialBank || "awb", initialKind)),
    [p, setP] = useState(standard);
  const [hidden, hide] = useState(localStorage.getItem("print.hideHelp") || "");
  const [notice, tell] = useState("");
  const savedT = templates.find((a) => a.id === t.id) ?? base(t.bank, t.kind),
    savedP = profiles.find((a) => a.id === p.id) ?? standard;
  const dirtyT = JSON.stringify(t) !== JSON.stringify(savedT),
    dirtyP = JSON.stringify(p) !== JSON.stringify(savedP);
  const calibrated =
    p.validated && p.binding === binding(t) && !dirtyT && !dirtyP;
  const effect = t.kind === "EFFET",
    n = cents(d.amount);
  const accounts = bankAccounts.filter((a) => bankOf(a.bankName) === t.bank);
  const result = useMemo(
    () =>
      faces
        ? layout(
            t,
            p,
            values(
              t,
              tab === 1 ? { ...demo, cross: true } : tab === 2 ? demo : d,
            ),
            faces,
          )
        : { lines: [], strokes: [], issues: [] },
    [t, p, faces, tab, d],
  );
  const missing = !accounts.some((a) => a.id === d.account)
    ? "Sélectionnez un compte compatible."
    : !n || !d.payee.trim() || !d.place.trim() || !d.date
      ? "Complétez le montant, le bénéficiaire, la ville et la date."
      : source === "new" && !d.number.trim()
        ? "Indiquez le numéro préimprimé."
        : effect && (!d.cause.trim() || d.dueDate < d.date)
          ? "Vérifiez la cause et l’échéance."
          : "";
  const blocked =
    !!missing || !!result.issues.length || !p.active || dirtyT || dirtyP;
  const partner = partnerList.filter((a) => a.name === d.payee);
  const output = useOutput(
    t,
    p,
    faces,
    result,
    {
      source,
      sourceId: check?.id ?? (inst ? String(inst.id) : null),
      account: d.account,
      number: d.number.trim(),
      payee: d.payee.trim(),
      partnerId: partner.length === 1 ? String(partner[0].id) : null,
      date: d.date,
      dueDate: effect ? d.dueDate : d.date,
      amount: decimal(n ?? 0),
      cause: effect ? d.cause : "",
      facture: effect ? d.facture : "",
      reason: d.reason,
    },
    fail,
    () => {
      if (source === "new")
        form({
          ...d,
          number: "",
          amount: "",
          payee: "",
          facture: "",
          cause: "",
          dueDate: "",
          cross: false,
        });
      tell("Impression confirmée par l’utilisateur.");
    },
  );
  useEffect(() => {
    let active = true;
    async function init() {
      // Preserve legacy coordinates without copying historical payment data.
      for (const k of Object.keys(localStorage)) {
        if (
          (k.startsWith("positions_") || k === "printerGlobalOffset") &&
          !localStorage.getItem("print.backup." + k)
        ) {
          try {
            localStorage.setItem("print.backup." + k, localStorage.getItem(k)!);
          } catch {
            tell(
              "Stockage local saturé. Les réglages d’origine restent intacts.",
            );
          }
        }
      }
      const [ts, ps, ...bytes] = await Promise.all([
        api.get<Template[]>("/print/templates"),
        api.get<Profile[]>("/print/profiles"),
        ...[regular, bold].map(
          async (url) => new Uint8Array(await (await fetch(url)).arrayBuffer()),
        ),
      ] as const);
      if (!active) return;
      const ff = fonts(bytes[0], bytes[1]);
      await Promise.all(
        ff.map(async (f, i) => {
          const face = new FontFace("BankRoboto", new Uint8Array(f.bytes), {
            weight: i ? "700" : "400",
          });
          document.fonts.add(await face.load());
        }),
      );
      if (!active) return;
      templatesSet(ts);
      profilesSet(ps);
      setT(ts.find((a) => a.id === t.id) ?? t);
      setP(
        ps.find((a) => a.active && a.id === localStorage.getItem(defaultKey)) ??
          ps.find((a) => a.active && a.id === "standard") ??
          (ps.some((a) => a.id === "standard")
            ? (ps.find((a) => a.active) ?? ps.find((a) => a.id === "standard")!)
            : standard),
      );
      load(ff);
      loaded(true);
    }
    init().catch((e) => fail(e.message));
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!dirtyP && !dirtyT) return;
    const leave = (e: MouseEvent) => {
      if (
        e.target instanceof Element &&
        e.target.closest('a[href^="/"]') &&
        !confirm("Quitter et perdre les modifications non enregistrées ?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("click", leave, true);
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => {
      window.removeEventListener("beforeunload", guard);
      document.removeEventListener("click", leave, true);
    };
  }, [dirtyP, dirtyT]);
  const discard = () =>
    confirm("Abandonner les modifications non enregistrées ?");
  function switchDoc(bank: string, kind: Kind) {
    if (dirtyT && !discard()) return;
    const fresh = base(bank, kind);
    setT(templates.find((a) => a.id === fresh.id) ?? fresh);
    form({ ...d, account: t.bank === bank ? d.account : "", cross: false });
  }
  function saveProfile(calibrate: boolean) {
    output.run(async () => {
      if (calibrate && (dirtyT || result.issues.length || !p.active))
        throw Error(
          "Enregistrez le modèle et corrigez les alertes avant validation.",
        );
      const v = await api.post<Profile>("/print/profiles", {
        ...p,
        calibrate,
        binding: binding(t),
      });
      profilesSet([...profiles.filter((a) => a.id !== v.id), v]);
      setP(v);
      tell("Profil enregistré · v" + v.version);
    });
  }
  const settings = {
    p,
    t,
    save: saveProfile,
    change: (v: Profile) => {
      if (v.id === p.id || !dirtyP || discard())
        setP({ ...v, validated: "", validatedBy: 0 });
    },
    test: (v: Profile) => output.open("test", v),
  };
  const options = [
    savedT,
    ...templates.filter(
      (a) => a.bank === t.bank && a.kind === t.kind && a.id !== savedT.id,
    ),
  ];
  if (!options.some((a) => a.id === base(t.bank, t.kind).id))
    options.push(base(t.bank, t.kind));
  if (!ready) return <p>{error || "Chargement des modèles et des polices…"}</p>;
  if (
    (source === "check" && (!check || !initialBank)) ||
    (source === "instance" && (!inst || inst.mdp === "Virement")) ||
    (check && inst)
  )
    return (
      <div>
        Document introuvable ou banque incompatible.{" "}
        <button onClick={() => navigate("/impression")}>
          Nouvelle impression
        </button>
      </div>
    );
  return (
    <div className="printing max-w-7xl mx-auto">
      <header className="bar">
        <div className="mr-auto">
          <h1 className="text-lg font-bold tracking-tight">
            Impression des chèques et effets
          </h1>
          <p>Préparez et imprimez vos documents bancaires.</p>
        </div>
        {admin && (
          <button onClick={() => show(3)}>
            <Clock size={15} />
            Historique
          </button>
        )}
        <button onClick={() => help(!guide)}>
          <CircleHelp size={15} />
          Comment imprimer ?
        </button>
      </header>
      {guide && (
        <section>
          <Guide p={p} />
        </section>
      )}
      <nav className="bar">
        {(admin
          ? ["Impression", "Modèles et positions", "Calibration imprimante"]
          : ["Impression"]
        ).map((name, i) => (
          <button key={name} aria-pressed={tab === i} onClick={() => show(i)}>
            {name}
          </button>
        ))}
        {(dirtyT || dirtyP) && (
          <span className="warn">Modifications non enregistrées</span>
        )}
      </nav>
      {error && (
        <div className="warn" role="alert">
          {error}
        </div>
      )}
      {notice && <button onClick={() => tell("")}>{notice} ×</button>}
      {tab === 3 ? (
        <section>
          <History />
        </section>
      ) : (
        <>
          <section>
            <div className="fields">
              <div>
                <b>Type de document</b>
                <div className="flex gap-1">
                  {(["CHEQUE", "EFFET"] as Kind[]).map((k, i) => (
                    <button
                      key={k}
                      className="flex-1"
                      disabled={
                        !!check ||
                        (!!inst && ["Chèque", "Effet"].includes(inst.mdp))
                      }
                      aria-pressed={k === t.kind}
                      onClick={() => switchDoc(t.bank, k)}
                    >
                      {i ? "Effet" : "Chèque"}
                    </button>
                  ))}
                </div>
              </div>
              <label>
                Banque
                <select
                  value={t.bank}
                  disabled={!!check}
                  onChange={(e) => switchDoc(e.target.value, t.kind)}
                >
                  {banks.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {tab === 0 && (
                <label>
                  Compte bancaire
                  <select
                    value={d.account}
                    disabled={!!check}
                    onChange={(e) => form({ ...d, account: e.target.value })}
                  >
                    <option value="">Sélectionner</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.bankName} · {a.rib.slice(-6)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Profil d’imprimante
                <select
                  value={p.id}
                  onChange={(e) => {
                    if (!dirtyP || discard())
                      setP(
                        profiles.find((a) => a.id === e.target.value) ??
                          standard,
                      );
                  }}
                >
                  {![...profiles].some((a) => a.id === "standard") && (
                    <option value="standard">{standard.name}</option>
                  )}
                  {profiles
                    .filter((a) => a.active || admin)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                        {!a.active ? " · inactif" : ""}
                      </option>
                    ))}
                  {p.id !== savedP.id && <option value={p.id}>{p.name}</option>}
                </select>
              </label>
              {tab === 0 && (
                <PrintForm t={t} d={d} change={form} source={source} />
              )}
              {(tab !== 0 || options.length > 1) && (
                <label>
                  Version du modèle
                  <select
                    value={t.id}
                    onChange={(e) => {
                      if (!dirtyT || discard())
                        setT(options.find((a) => a.id === e.target.value)!);
                    }}
                  >
                    {options.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} · v{a.version}
                      </option>
                    ))}
                    {t.id !== savedT.id && (
                      <option value={t.id}>{t.name}</option>
                    )}
                  </select>
                </label>
              )}
            </div>
            <div className="bar">
              <span className={calibrated && t.verified ? "ok" : "status"}>
                {!p.active
                  ? "Profil inactif"
                  : calibrated
                    ? "Profil calibré · " +
                      new Date(p.validated).toLocaleDateString("fr")
                    : "Calibration nécessaire"}
                {!t.verified ? " · Modèle à vérifier" : ""}
              </span>
              {!dirtyP && p.active && (
                <button
                  onClick={() => {
                    localStorage.setItem(defaultKey, p.id);
                    tell("Profil par défaut sur ce poste.");
                  }}
                >
                  Par défaut sur ce poste
                </button>
              )}
              {tab === 0 && (
                <>
                  <span className="ml-auto">
                    {missing ||
                      (!blocked
                        ? calibrated && t.verified
                          ? "Prêt à imprimer"
                          : "Essai sur papier conseillé"
                        : "Vérifiez les réglages")}
                  </span>
                  <button
                    disabled={blocked || output.busy}
                    className="main"
                    onClick={() => {
                      if (
                        (calibrated && t.verified) ||
                        confirm(
                          "Réglages non vérifiés. Utilisez d’abord du papier vierge. Continuer avec les données saisies ?",
                        )
                      )
                        output.open("print");
                    }}
                  >
                    <Printer size={16} />
                    Imprimer
                  </button>
                </>
              )}
            </div>
          </section>
          <section>
            {tab === 1 ? (
              <TemplateEditor
                key={t.id + t.version}
                t={t}
                p={p}
                change={setT}
                result={result}
                test={() => settings.test(p)}
                save={() =>
                  output.run(async () => {
                    const v = await api.post<Template>("/print/templates", t);
                    templatesSet([
                      ...templates.filter((a) => a.id !== v.id),
                      v,
                    ]);
                    setT(v);
                    tell("Modèle enregistré · v" + v.version);
                  })
                }
              />
            ) : (
              <>
                {tab === 2 && (
                  <Calibration key={p.id + t.id + t.version} {...settings} />
                )}
                {tab === 0 && (
                  <div className="bar">
                    <button
                      disabled={blocked || output.busy}
                      onClick={() => output.open("preview")}
                    >
                      Aperçu PDF
                    </button>
                    <button
                      disabled={blocked || output.busy}
                      onClick={() => output.open("download")}
                    >
                      Télécharger PDF
                    </button>
                    <button onClick={() => settings.test(p)}>
                      Impression test
                    </button>
                    {admin && (
                      <button onClick={() => show(1)}>
                        Ajuster les positions
                      </button>
                    )}
                    <button
                      className="ml-auto"
                      onClick={() => {
                        if (!(dirtyT || dirtyP) || discard())
                          navigate("/impression", { replace: true });
                      }}
                    >
                      Réinitialiser le formulaire
                    </button>
                  </div>
                )}
                {(!calibrated || hidden !== p.id + p.version) && (
                  <p className="help">
                    Taille réelle 100 % · Désactiver « Ajuster à la page » et le
                    recto verso · {p.w} × {p.h} mm{" "}
                    {p.w >= p.h ? "paysage" : "portrait"} ·{" "}
                    {p.model || "Vérifier l’imprimante"} ·{" "}
                    {p.tray || "Vérifier le bac"} · Bord {p.feed} · Face{" "}
                    {p.face}
                    {calibrated && (
                      <button
                        onClick={() => {
                          hide(p.id + p.version);
                          localStorage.setItem(
                            "print.hideHelp",
                            p.id + p.version,
                          );
                        }}
                      >
                        Masquer
                      </button>
                    )}
                  </p>
                )}
                <Preview t={t} p={p} result={result} />
                {admin && <Offsets {...settings} cancel={() => setP(savedP)} />}
              </>
            )}
          </section>
        </>
      )}
      {output.dialog}
    </div>
  );
}
