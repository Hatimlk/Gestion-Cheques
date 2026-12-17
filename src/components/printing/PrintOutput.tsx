import { useEffect, useRef, useState } from "react";
import { Printer } from "lucide-react";
import { api } from "@/lib/api";

import { type Template, type Profile } from "@/lib/printing/defaults";
import type { Layout, Fonts } from "@/lib/printing/engine";
type Output = { url: string; job?: string; test: boolean; profile: Profile };
export function useOutput(
  t: Template,
  p: Profile,
  faces: Fonts | null,
  result: Layout,
  details: object,
  error: (m: string) => void,
  reset: () => void,
) {
  const [requested, mark] = useState(false);
  const [out, set] = useState<Output | null>(null),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  const lock = useRef(false),
    frame = useRef<HTMLIFrameElement>(null),
    cache = useRef<{ key: string; url: string } | null>(null);
  useEffect(
    () => () => {
      if (cache.current) URL.revokeObjectURL(cache.current.url);
    },
    [],
  );
  useEffect(() => {
    if (!out?.job) return;
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [out]);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    say("");
    error("");
    try {
      await fn();
    } catch (e) {
      const s = e instanceof Error ? e.message : "Erreur réseau";
      say(s);
      error(s);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const jobData = (profile: Profile) => ({
    id: crypto.randomUUID(),
    template: t.id,
    bank: t.bank,
    kind: t.kind,
    profile: profile.name,
    profileId: profile.id,
    profileVersion: profile.version,
    version: t.version,
  });
  function open(mode: "preview" | "print" | "download" | "test", profile = p) {
    return run(async () => {
      if (!faces) throw Error("Police indisponible");
      const test = mode === "test";
      const data = jobData(profile);
      if (mode === "download" || mode === "preview")
        await api.post("/print/authorize", { ...data, ...details });
      const key = JSON.stringify([t, profile, test ? null : result]);
      if (cache.current?.key !== key) {
        const { generate } = await import("@/lib/printing/pdf");
        const bytes = await generate(t, profile, faces, test ? null : result);
        if (cache.current) URL.revokeObjectURL(cache.current.url);
        cache.current = {
          key,
          url: URL.createObjectURL(
            new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
          ),
        };
      }
      const url = cache.current.url;
      if (mode === "download") {
        const a = document.createElement("a");
        a.download = "document.pdf";
        a.href = url;
        a.click();
        return;
      }
      if (test) await api.post("/print/jobs", { ...data, source: "test" });
      if (mode === "print")
        await api.post("/print/jobs", { ...data, ...details });
      mark(false);
      set({ url, profile, test, job: mode === "print" ? data.id : undefined });
    });
  }
  function launch() {
    mark(true);
    try {
      frame.current?.contentWindow?.print();
    } catch {
      say("Ouvrez le PDF dans un onglet pour imprimer.");
    }
  }
  function finish(action: string) {
    return run(async () => {
      await api.post("/print/jobs/" + out?.job + "/" + action, {});
      if (action === "retry") launch();
      else {
        set(null);
        if (action === "confirm") reset();
      }
    });
  }
  const dialog = out && (
    <div className="veil">
      <section role="dialog" aria-modal="true" aria-label="Document PDF">
        <div className="bar">
          <strong>
            {out.test ? "TEST · Papier vierge uniquement" : "Aperçu PDF"} ·{" "}
            {out.profile.w} × {out.profile.h} mm
          </strong>
          <a
            onClick={() => mark(true)}
            href={out.url}
            target="_blank"
            rel="noopener"
          >
            Ouvrir le PDF ↗
          </a>
          <a href={out.url} download={out.test ? "test.pdf" : "document.pdf"}>
            Télécharger
          </a>
          {!out.job && <button onClick={() => set(null)}>Fermer</button>}
          {((out.job && !requested) || out.test) && (
            <button className="main" disabled={busy} onClick={launch}>
              <Printer size={16} />
              Imprimer le PDF
            </button>
          )}
        </div>
        <iframe ref={frame} title="PDF vectoriel" src={out.url} />
        {message && <div className="warn">{message}</div>}
        {out.job && !requested && (
          <button onClick={() => finish("cancel")} disabled={busy}>
            Annuler
          </button>
        )}
        {out.job && requested && (
          <>
            <strong>L’impression a-t-elle été effectuée correctement ?</strong>
            <div className="bar">
              <button
                disabled={busy}
                className="main"
                onClick={() => finish("confirm")}
              >
                Oui, confirmer l’impression
              </button>
              <button disabled={busy} onClick={() => finish("retry")}>
                Non, réessayer
              </button>
              <button disabled={busy} onClick={() => finish("cancel")}>
                Annuler
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
  return { dialog, open, busy, run };
}
