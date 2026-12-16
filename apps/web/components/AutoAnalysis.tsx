"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/api";
import { ASSISTANT_ENABLED } from "@/lib/features";
import Icon from "@/components/Icons";
import { tr, trf, nf } from "@/lib/i18n";

export type Finding = { title: string; text: string; analysis_id: string | null; kind: string; key: boolean };
export type AutoResult = {
  title?: string | null; dataset: string; n_rows: number; n_cols: number; numeric_columns: string[]; group_columns: string[];
  quality: string[]; key_findings: Finding[]; other_findings: Finding[];
  locked: { title: string; needs: string }[]; quota_reached: boolean; analyses_created: number;
};

/**
 * « Analyser mon fichier » : un clic, et le serveur choisit puis exécute les analyses adaptées (règles fixes, sans IA).
 * Les phrases affichées sont construites uniquement à partir des résultats calculés.
 */
export default function AutoAnalysis({ datasetId, autoStart = false, onDone }: {
  datasetId: string; autoStart?: boolean; onDone?: () => void;
}) {
  const [res, setRes] = useState<AutoResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  async function start() {
    setBusy(true); setError(null); setRes(null);
    try {
      setRes(await post<AutoResult>(`/datasets/${datasetId}/auto-analysis`, {}));
      onDone?.();
    } catch (e) { setError(e instanceof Error ? e.message : tr("Analyse impossible")); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (autoStart && !started.current) { started.current = true; start(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  if (!res && !busy) {
    return (
      <section className="card relative flex flex-wrap items-center justify-between gap-4 overflow-hidden border-electric/25 bg-gradient-to-r from-electric/10 via-white to-white p-6">
        <div aria-hidden="true" className="blob blob-a -right-16 -top-20 h-48 w-48 bg-electric/15" />
        <div className="relative flex max-w-2xl gap-4">
          <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-electric to-[#5b8cff] text-white shadow-[0_14px_30px_-12px_rgba(47,107,255,.8)]"><Icon name="wand" className="h-6 w-6" /></span>
          <div>
          <h2 className="text-lg font-bold text-night">{tr("Analyser mon fichier en un clic")}</h2>
          <p className="mt-1 text-sm text-gray-600">{tr("DataEasy vérifie la qualité des données, décrit chaque colonne, cherche les liens et les différences entre groupes, puis vous résume ce qu'il a trouvé. Aucune connaissance en statistiques n'est nécessaire.")}</p>
          {error && <p role="alert" className="mt-2 text-sm text-alerte">{error}</p>}
          </div>
        </div>
        <button className="btn btn-primary relative rounded-full px-6 py-3 shadow-[0_14px_30px_-12px_rgba(47,107,255,.85)]" onClick={start}><Icon name="wand" className="h-4 w-4" />{tr("Analyser mon fichier")}</button>
      </section>
    );
  }

  if (busy) {
    return (
      <section className="card flex items-center gap-4 p-6" aria-live="polite">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-electric/10"><span className="compute-bars" aria-hidden="true"><span /><span /><span /></span></span>
        <div><p className="font-bold text-night">{tr("Analyse en cours…")}</p><p className="text-sm text-gray-600">{tr("Qualité des données, descriptions, liens et comparaisons.")}</p></div>
      </section>
    );
  }

  return <FindingsView r={res!} onRerun={start} />;
}

/** Affichage commun des conclusions (analyse automatique et modèles par usage). */
export function FindingsView({ r, onRerun }: { r: AutoResult; onRerun?: () => void }) {
  return (
    <section className="card anim-fade space-y-6 p-6" aria-label={tr("Résultats de l'analyse automatique")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-night">{r.title ? trf("{0} : ce que DataEasy a trouvé dans « {1} »", r.title, r.dataset) : trf("Ce que DataEasy a trouvé dans « {0} »", r.dataset)}</h2>
          <p className="mt-1 text-sm text-gray-600">
            {r.n_rows.toLocaleString(nf())}{tr(" lignes, ")}{r.n_cols}{tr(" colonnes : ")}{r.numeric_columns.length} {tr("colonne(s) de nombres et")}{" "}
            {r.group_columns.length} {tr("colonne(s) de catégories analysées.")} {r.analyses_created} {tr("analyse(s) enregistrée(s) dans le projet.")}</p>
        </div>
        {onRerun && <button className="btn btn-ghost rounded-full" onClick={onRerun}><Icon name="undo" className="h-4 w-4" />{tr("Relancer")}</button>}
      </div>

      {r.key_findings.length > 0 ? (
        <div>
          <h3 className="flex items-center gap-2 font-bold text-night"><span className="grid h-6 w-6 place-items-center rounded-lg bg-electric/10 text-electric"><Icon name="search" className="h-3.5 w-3.5" /></span>{tr("Points clés")}</h3>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {r.key_findings.map((f, i) => (
              <li key={i} className="lift flex gap-3 rounded-2xl border border-electric/20 bg-gradient-to-br from-electric/[.06] to-white p-4 text-sm leading-relaxed text-ink">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-electric text-xs font-bold text-white">{i + 1}</span><span>{f.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rounded-2xl bg-surface p-4 text-sm text-gray-700">{tr("Aucune différence ni relation nette n'apparaît dans les analyses réalisées. C'est aussi un résultat : vos groupes se ressemblent sur les colonnes étudiées.")}</p>
      )}

      {r.other_findings.length > 0 && (
        <div>
          <h3 className="flex items-center gap-2 font-bold text-night"><span className="grid h-6 w-6 place-items-center rounded-lg bg-[#7c5cff]/10 text-[#7c5cff]"><Icon name="chart" className="h-3.5 w-3.5" /></span>{tr("Autres résultats")}</h3>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-gray-700">
            {r.other_findings.map((f, i) => <li key={i} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7c5cff]" />{f.text}</li>)}
          </ul>
        </div>
      )}

      <div>
        <h3 className="flex items-center gap-2 font-bold text-night"><span className="grid h-6 w-6 place-items-center rounded-lg bg-signal/10 text-signal"><Icon name="check" className="h-3.5 w-3.5" /></span>{tr("Qualité des données")}</h3>
        <ul className="mt-3 space-y-2 rounded-2xl bg-surface p-4 text-sm leading-relaxed text-gray-700">
          {r.quality.map((t, i) => <li key={i} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-signal" />{t}</li>)}
        </ul>
      </div>

      {r.locked.length > 0 && (
        <div className="rounded-2xl border border-ambre/25 bg-gradient-to-r from-ambre/10 to-white p-5 text-sm text-gray-700">
          <p className="font-bold text-night">{tr("Pour aller plus loin avec l'offre")} {r.locked[0].needs} :</p>
          <ul className="mt-2 space-y-1">{r.locked.slice(0, 5).map((l, i) => <li key={i} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ambre" />{l.title}</li>)}</ul>
          <Link href="/billing" className="btn btn-primary mt-4 rounded-full px-4">{tr("Voir les offres")}</Link>
        </div>
      )}
      {r.quota_reached && (
        <p className="rounded-2xl border border-ambre/25 bg-ambre/[.07] p-4 text-sm text-gray-800">{tr("Le quota mensuel d'analyses est atteint : certaines analyses n'ont pas été lancées.")} <Link href="/billing" className="font-medium text-electric hover:underline">{tr("Voir les offres")}</Link></p>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-5">
        <Link href="/reports" className="btn btn-night rounded-full px-5"><Icon name="file" className="h-4 w-4" />{tr("Créer le rapport")}</Link>
        {ASSISTANT_ENABLED && <Link href="/ai-assistant" className="btn btn-ghost">{tr("Poser une question à l'assistant")}</Link>}
        <p className="w-full text-xs text-gray-500">{tr("Plusieurs tests sont faits à la fois : un résultat de justesse (p entre 0,01 et 0,05) mérite d'être confirmé. Le détail de chaque analyse (méthode, conditions, chiffres) figure dans l'historique ci-dessous et dans les rapports.")}</p>
      </div>
    </section>
  );
}
