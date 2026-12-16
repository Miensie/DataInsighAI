"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/api";
import { ASSISTANT_ENABLED } from "@/lib/features";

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
    } catch (e) { setError(e instanceof Error ? e.message : "Analyse impossible"); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (autoStart && !started.current) { started.current = true; start(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  if (!res && !busy) {
    return (
      <section className="card flex flex-wrap items-center justify-between gap-4 border-electric/30 bg-gradient-to-r from-electric/[.06] to-transparent">
        <div className="max-w-2xl">
          <h2 className="font-semibold text-night">Analyser mon fichier en un clic</h2>
          <p className="mt-1 text-sm text-gray-600">DataEasy vérifie la qualité des données, décrit chaque colonne, cherche les liens et
            les différences entre groupes, puis vous résume ce qu&apos;il a trouvé. Aucune connaissance en statistiques n&apos;est nécessaire.</p>
          {error && <p role="alert" className="mt-2 text-sm text-alerte">{error}</p>}
        </div>
        <button className="btn btn-primary px-5 py-2.5" onClick={start}>Analyser mon fichier</button>
      </section>
    );
  }

  if (busy) {
    return (
      <section className="card flex items-center gap-4" aria-live="polite">
        <span className="compute-bars" aria-hidden="true"><span /><span /><span /></span>
        <p className="text-sm text-gray-700">Analyse en cours : qualité des données, descriptions, liens et comparaisons…</p>
      </section>
    );
  }

  return <FindingsView r={res!} onRerun={start} />;
}

/** Affichage commun des conclusions (analyse automatique et modèles par usage). */
export function FindingsView({ r, onRerun }: { r: AutoResult; onRerun?: () => void }) {
  return (
    <section className="card anim-fade space-y-6" aria-label="Résultats de l'analyse automatique">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-night">{r.title ? `${r.title} : ce que DataEasy a trouvé dans « ${r.dataset} »` : `Ce que DataEasy a trouvé dans « ${r.dataset} »`}</h2>
          <p className="mt-1 text-sm text-gray-600">
            {r.n_rows.toLocaleString("fr-FR")} lignes, {r.n_cols} colonnes : {r.numeric_columns.length} colonne(s) de nombres et{" "}
            {r.group_columns.length} colonne(s) de catégories analysées. {r.analyses_created} analyse(s) enregistrée(s) dans le projet.
          </p>
        </div>
        {onRerun && <button className="btn btn-ghost" onClick={onRerun}>Relancer</button>}
      </div>

      {r.key_findings.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-night">Points clés</h3>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {r.key_findings.map((f, i) => (
              <li key={i} className="rounded-xl border border-electric/25 bg-electric/[.04] p-4 text-sm leading-relaxed text-ink">{f.text}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rounded-xl bg-surface p-4 text-sm text-gray-700">Aucune différence ni relation nette n&apos;apparaît dans les analyses
          réalisées. C&apos;est aussi un résultat : vos groupes se ressemblent sur les colonnes étudiées.</p>
      )}

      {r.other_findings.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-night">Autres résultats</h3>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-gray-700">
            {r.other_findings.map((f, i) => <li key={i} className="border-l-2 border-trame pl-3">{f.text}</li>)}
          </ul>
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold text-night">Qualité des données</h3>
        <ul className="mt-3 space-y-2 text-sm leading-relaxed text-gray-700">
          {r.quality.map((t, i) => <li key={i} className="border-l-2 border-ambre/40 pl-3">{t}</li>)}
        </ul>
      </div>

      {r.locked.length > 0 && (
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-medium">Pour aller plus loin avec l&apos;offre {r.locked[0].needs} :</p>
          <ul className="mt-1 list-disc pl-5">{r.locked.slice(0, 5).map((l, i) => <li key={i}>{l.title}</li>)}</ul>
          <Link href="/billing" className="mt-2 inline-block font-medium text-electric underline-offset-2 hover:underline">Voir les offres</Link>
        </div>
      )}
      {r.quota_reached && (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Le quota mensuel d&apos;analyses est atteint : certaines analyses n&apos;ont
          pas été lancées. <Link href="/billing" className="font-medium text-electric hover:underline">Voir les offres</Link></p>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-gray-200 pt-4">
        <Link href="/reports" className="btn btn-night">Créer le rapport</Link>
        {ASSISTANT_ENABLED && <Link href="/ai-assistant" className="btn btn-ghost">Poser une question à l&apos;assistant</Link>}
        <p className="w-full text-xs text-gray-500">Plusieurs tests sont faits à la fois : un résultat de justesse (p entre 0,01 et 0,05) mérite
          d&apos;être confirmé. Le détail de chaque analyse (méthode, conditions, chiffres) figure dans l&apos;historique ci-dessous et dans les rapports.</p>
      </div>
    </section>
  );
}
