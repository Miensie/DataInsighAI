"use client";
import { useEffect, useState } from "react";
import { api, post, type ColumnProfile } from "@/lib/api";
import { FindingsView, type AutoResult } from "@/components/AutoAnalysis";
import Icon, { type IconName } from "@/components/Icons";
import { tr, trf } from "@/lib/i18n";

type Role = { key: string; label: string; kind: "numeric" | "category" | "date" | "number"; required: boolean; multiple: boolean };
type Template = { id: string; title: string; description: string; roles: Role[] };
type Value = string | string[];

const MAX_GROUPS = 12; // même limite que le serveur

/** Modèles par usage : l'utilisateur indique le rôle de ses colonnes, DataEasy enchaîne les analyses du métier. */
const TPL_ICON: Record<string, IconName> = { ventes: "cart", qualite: "flask", enquete: "chat", finances: "coins", rh: "people" };

export default function UsageTemplates({ datasetId, columns, onDone }: {
  datasetId: string; columns: ColumnProfile[]; onDone?: () => void;
}) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [tpl, setTpl] = useState<Template | null>(null);
  const [roles, setRoles] = useState<Record<string, Value>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<AutoResult | null>(null);

  useEffect(() => { api<Template[]>("/usage-templates").then(setTemplates).catch(() => {}); }, []);

  const numeric = columns.filter((c) => c.kind === "numeric" && !c.is_constant).map((c) => c.name);
  const dateLike = columns.filter((c) => c.kind !== "numeric" && c.kind !== "boolean").map((c) => c.name); // vérifié côté serveur
  const category = columns.filter((c) => c.kind !== "numeric" && c.kind !== "datetime" && c.n_unique >= 2 && c.n_unique <= MAX_GROUPS).map((c) => c.name);

  function choose(t: Template) { setTpl(t); setRoles({}); setRes(null); setError(null); }
  function set(key: string, v: Value) { setRoles((r) => ({ ...r, [key]: v })); }
  function toggle(key: string, col: string) {
    const cur = (roles[key] as string[] | undefined) ?? [];
    set(key, cur.includes(col) ? cur.filter((c) => c !== col) : [...cur, col]);
  }

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!tpl) return;
    setBusy(true); setError(null); setRes(null);
    try {
      setRes(await post<AutoResult>(`/datasets/${datasetId}/usage-templates/${tpl.id}`, { roles }));
      onDone?.();
    } catch (err) { setError(err instanceof Error ? err.message : tr("Analyse impossible")); }
    finally { setBusy(false); }
  }

  if (templates.length === 0) return null;
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-night">{tr("Ou suivez un parcours guidé par métier")}</h2>
        <p className="mt-1 text-sm text-gray-600">{tr("Choisissez votre métier, indiquez quelles colonnes jouent quel rôle : DataEasy enchaîne les analyses utiles et rédige les conclusions avec votre vocabulaire.")}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" role="radiogroup" aria-label={tr("Parcours guidés par métier")}>
        {templates.map((t) => (
          <button key={t.id} type="button" role="radio" aria-checked={tpl?.id === t.id} onClick={() => choose(t)}
                  className={`lift rounded-2xl border p-4 text-left ${tpl?.id === t.id ? "border-electric bg-electric/[.05] ring-2 ring-electric/15" : "border-gray-100 bg-white"}`}>
            <span className={`mb-3 grid h-10 w-10 place-items-center rounded-xl ${tpl?.id === t.id ? "bg-electric text-white" : "bg-electric/10 text-electric"}`}><Icon name={TPL_ICON[t.id] ?? "chart"} className="h-5 w-5" /></span>
            <span className="block text-sm font-bold text-night">{t.title}</span>
            <span className="mt-1 block text-xs leading-relaxed text-gray-600">{t.description}</span>
          </button>
        ))}
      </div>

      {tpl && (
        <form onSubmit={run} className="card anim-fade space-y-4">
          <h3 className="text-lg font-bold text-night">{tpl.title} {tr(": vos colonnes")}</h3>
          <div className="grid gap-4 md:grid-cols-2">
            {tpl.roles.map((r) => {
              // une colonne ne joue qu'un seul rôle : on retire celles déjà choisies ailleurs
              const taken = new Set(Object.entries(roles).filter(([k]) => k !== r.key).flatMap(([, v]) => (Array.isArray(v) ? v : [v])));
              const opts = (r.kind === "numeric" ? numeric : r.kind === "date" ? dateLike : category).filter((c) => !taken.has(c));
              const label = <span className="mb-1.5 block font-medium text-gray-700">{r.label}{r.required ? "" : " (facultatif)"}</span>;
              if (r.kind === "number") {
                return <label key={r.key} className="text-sm">{label}
                  <input className="input" inputMode="decimal" value={(roles[r.key] as string) ?? ""} onChange={(e) => set(r.key, e.target.value)} /></label>;
              }
              if (r.multiple) {
                return (
                  <fieldset key={r.key} className="text-sm"><legend className="mb-1.5 font-medium text-gray-700">{r.label}{r.required ? "" : " (facultatif)"}</legend>
                    {opts.length === 0 ? <p className="text-xs text-gray-500">{tr("Aucune colonne adaptée dans ce fichier.")}</p> : (
                      <div className="flex flex-wrap gap-2">
                        {opts.map((c) => {
                          const on = ((roles[r.key] as string[] | undefined) ?? []).includes(c);
                          return <button key={c} type="button" aria-pressed={on} onClick={() => toggle(r.key, c)}
                                         className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${on ? "border-electric bg-electric text-white" : "border-gray-200 bg-white text-gray-700 hover:border-electric/60"}`}>{on && <Icon name="check" className="h-3.5 w-3.5" />}{c}</button>;
                        })}
                      </div>
                    )}
                  </fieldset>
                );
              }
              return <label key={r.key} className="text-sm">{label}
                <select className="input" required={r.required} value={(roles[r.key] as string) ?? ""} onChange={(e) => set(r.key, e.target.value)}>
                  <option value="">{r.required ? tr("Choisir…") : tr("Aucune")}</option>{opts.map((c) => <option key={c} value={c}>{c}</option>)}
                </select></label>;
            })}
          </div>
          {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
          <button className="btn btn-primary rounded-full px-5" disabled={busy}>{busy ? tr("Analyse en cours…") : trf("Lancer l'analyse {0}", tpl.title.toLowerCase())}</button>
        </form>
      )}

      {res && <FindingsView r={res} />}
    </section>
  );
}
