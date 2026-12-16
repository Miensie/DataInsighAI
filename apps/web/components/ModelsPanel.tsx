"use client";
import { useCallback, useEffect, useState } from "react";
import { api, post, type Dataset } from "@/lib/api";
import Icon from "@/components/Icons";
import { tr, trf, nf } from "@/lib/i18n";

/* eslint-disable @typescript-eslint/no-explicit-any */
type SavedModel = {
  id: string; name: string; task: "regression" | "classification"; algorithm: string; target: string;
  features: string[]; metrics: any; dataset_id: string; created_at: string;
};
type Prediction = { columns: string[]; rows: Record<string, unknown>[]; info: any; dataset_name: string };

const ALGO: Record<string, string> = { linear: tr("Régression linéaire"), logistic: tr("Régression logistique"), random_forest: tr("Random Forest"), decision_tree: tr("Arbre de décision") };
const f = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toPrecision(4)).toLocaleString(nf()) : v == null ? "-" : String(v));

function headline(m: SavedModel) {
  const t = m.metrics?.metrics ?? {};
  return m.task === "regression" ? `R² test ${f(t.r2)} · RMSE ${f(t.rmse)}` : trf("Exactitude test {0} · F1 {1}", f(t.accuracy), f(t.f1));
}

/** Enregistre le modèle configuré sur la page ML, puis l'applique à un autre jeu de données du projet. */
export default function ModelsPanel(props: {
  projectId: string; datasetId: string; datasets: Dataset[]; task: "ml_regression" | "ml_classification";
  algorithm: string; target: string; features: string[]; cvFolds: number; allowed?: boolean;
}) {
  const { projectId, datasetId, datasets, task, algorithm, target, features, cvFolds, allowed = true } = props;
  const [models, setModels] = useState<SavedModel[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>("");
  const [newData, setNewData] = useState("");
  const [pred, setPred] = useState<Prediction | null>(null);

  const load = useCallback(() => {
    if (!projectId) { setModels([]); return; }
    api<SavedModel[]>(`/projects/${projectId}/models`).then((l) => { setModels(l); setSelected((s) => s || l[0]?.id || ""); }).catch(() => {});
  }, [projectId]);
  useEffect(() => { setSelected(""); setPred(null); load(); }, [load]);

  const canSave = datasetId && target && features.length > 0 && algorithm !== "compare" && name.trim();

  // L'entraînement tourne en arrière-plan côté serveur : on interroge la tâche toutes les 2 secondes.
  async function save() {
    setError(null); setBusy(true); setElapsed(0);
    try {
      const { job_id } = await post<{ job_id: string }>(`/datasets/${datasetId}/models`, {
        name: name.trim(), task: task === "ml_regression" ? "regression" : "classification", target, features, algorithm, cv_folds: cvFolds,
      });
      const started = Date.now();
      for (;;) {
        await new Promise((r) => setTimeout(r, 2000));
        setElapsed(Math.round((Date.now() - started) / 1000));
        const j = await api<{ status: string; model?: SavedModel; error?: string }>(`/model-jobs/${job_id}`);
        if (j.status === "done" && j.model) { setName(""); setSelected(j.model.id); load(); break; }
        if (j.status === "error") throw new Error(j.error || tr("Entraînement impossible"));
        if (Date.now() - started > 20 * 60 * 1000) throw new Error("L'entraînement dure plus de 20 minutes. Réessayez avec moins de lignes ou un modèle plus simple.");
      }
    } catch (e) { setError(e instanceof Error ? e.message : tr("Erreur pendant l'enregistrement")); }
    finally { setBusy(false); }
  }

  async function runPrediction() {
    setError(null); setPred(null); setBusy(true);
    try { setPred(await post<Prediction>(`/models/${selected}/predict`, { dataset_id: newData })); }
    catch (e) { setError(e instanceof Error ? e.message : tr("Erreur pendant la prédiction")); }
    finally { setBusy(false); }
  }

  async function remove(id: string) {
    await api(`/models/${id}`, { method: "DELETE" }).catch(() => {});
    if (selected === id) { setSelected(""); setPred(null); }
    load();
  }

  const model = models.find((m) => m.id === selected);

  return (
    <section className="card space-y-5 p-6" aria-labelledby="models-title">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-signal/10 text-signal"><Icon name="cpu" className="h-5 w-5" /></span>
        <div><h2 id="models-title" className="font-bold text-night">{tr("Prédire sur de nouvelles données")}</h2>
        <p className="text-sm text-gray-600">{tr("Enregistrez un modèle, importez un nouveau fichier dans le même projet avec les mêmes colonnes explicatives, puis obtenez une prédiction pour chaque ligne.")}</p></div>
      </div>

      <div className="grid items-end gap-3 md:grid-cols-[1fr_auto]">
        <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Nom du modèle")}</span>
          <input className="input" value={name} maxLength={200} placeholder={tr("Ex. Rendement - Random Forest")} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn btn-primary rounded-full px-5 py-2.5" disabled={!canSave || busy || !allowed} onClick={save}>{busy ? trf("Entraînement… {0}", elapsed ? `${elapsed} s` : "") : tr("Entraîner et enregistrer")}</button>
      </div>
      {algorithm === "compare" && <p className="text-xs text-gray-500">{tr("Choisissez un algorithme précis (pas « Comparer ») pour enregistrer un modèle.")}</p>}
      <p className="text-xs text-gray-500">{tr("Le modèle est évalué sur un échantillon de test, puis ré-entraîné sur toutes les lignes. Si vous venez de cliquer sur « Entraîner le modèle » avec les mêmes réglages, cette évaluation est réutilisée et ne compte pas une seconde fois dans votre quota. Sur un gros fichier, l'entraînement peut prendre plusieurs minutes : vous pouvez rester sur la page.")}</p>

      {models.length > 0 && (
        <div className="space-y-4 border-t border-gray-100 pt-5">
          <ul className="space-y-1.5 text-sm">
            {models.map((m) => (
              <li key={m.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${selected === m.id ? "border-electric/40 bg-electric/[.05]" : "border-gray-100"}`}>
                <label className="flex cursor-pointer items-start gap-2">
                  <input type="radio" name="model" className="mt-1 accent-electric" checked={selected === m.id} onChange={() => { setSelected(m.id); setPred(null); }} />
                  <span><strong className="text-ink">{m.name}</strong> <span className="text-gray-500">| {ALGO[m.algorithm] ?? m.algorithm}{trf(" · cible « {0} »", m.target)} · {headline(m)}</span>
                    <span className="block text-xs text-gray-500">{tr("Colonnes attendues :")} {m.features.join(", ")}</span></span>
                </label>
                <button className="btn btn-ghost rounded-full px-3 py-1 text-xs" onClick={() => remove(m.id)}>{tr("Supprimer")}</button>
              </li>
            ))}
          </ul>

          {model && (
            <div className="grid items-end gap-3 md:grid-cols-[1fr_auto]">
              <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Nouveau jeu de données")}</span>
                <select className="input" value={newData} onChange={(e) => { setNewData(e.target.value); setPred(null); }}>
                  <option value="">{tr("Choisir…")}</option>
                  {datasets.map((d) => <option key={d.id} value={d.id}>{d.name}{d.id === model.dataset_id ? tr(" (jeu d'entraînement)") : ""}</option>)}
                </select>
              </label>
              <button className="btn btn-primary rounded-full px-5 py-2.5" disabled={!newData || busy || !allowed} onClick={runPrediction}>{busy ? tr("Calcul…") : tr("Lancer la prédiction")}</button>
            </div>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-alerte">{error}</p>}

      {pred && model && (
        <div className="panel-in space-y-3 border-t border-gray-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm"><strong>{f(pred.info.n_rows)}</strong> {trf("ligne(s) prédite(s) pour « {0} »", pred.dataset_name)}
              {pred.info.rows_with_imputed_values > 0 && <span className="text-amber-700"> · {pred.info.rows_with_imputed_values} {tr("ligne(s) avec valeurs manquantes complétées automatiquement")}</span>}</p>
            <a className="btn btn-ghost rounded-full" href={`/api/models/${model.id}/predict.csv?dataset_id=${encodeURIComponent(newData)}`} download>{tr("Télécharger le CSV complet")}</a>
          </div>
          {pred.info.prediction_summary && <p className="text-sm text-gray-600">{tr("Prédictions : moyenne")} {f(pred.info.prediction_summary.mean)}{tr(", min ")}{f(pred.info.prediction_summary.min)}{tr(", max ")}{f(pred.info.prediction_summary.max)}</p>}
          {pred.info.predicted_counts && <p className="text-sm text-gray-600">{tr("Répartition prédite :")} {Object.entries(pred.info.predicted_counts).map(([k, v]) => `${k} : ${v}`).join(" · ")}</p>}
          <div className="max-h-96 overflow-auto rounded-2xl border border-gray-100">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="sticky top-0 bg-surface"><tr className="border-b border-gray-100 text-xs font-semibold text-gray-500">{pred.columns.map((c) => <th key={c} className="px-3 py-2.5">{c === "prediction" ? tr("Prédiction") : c === "probabilite_max" ? tr("Confiance") : c.startsWith("proba_") ? `P(${c.slice(6)})` : c}</th>)}</tr></thead>
              <tbody>{pred.rows.map((r, i) => (
                <tr key={i} className="border-b border-gray-100 last:border-0">{pred.columns.map((c) => <td key={c} className={`px-3 py-2 ${c === "prediction" ? "font-semibold text-night" : ""}`}>{f(r[c])}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>
          {pred.info.n_rows > pred.rows.length && <p className="text-xs text-gray-500">{tr("Aperçu des")} {pred.rows.length} {tr("premières lignes. Le CSV contient toutes les lignes et toutes vos colonnes.")}</p>}
          <p className="text-xs text-gray-500">{tr("Une prédiction n'est fiable que si les nouvelles données ressemblent à celles de l'entraînement (mêmes unités, mêmes plages de valeurs, mêmes transformations).")}</p>
        </div>
      )}
    </section>
  );
}
