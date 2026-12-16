"use client";
import { useCallback, useEffect, useState } from "react";
import { api, post, type Dataset } from "@/lib/api";

/* eslint-disable @typescript-eslint/no-explicit-any */
type SavedModel = {
  id: string; name: string; task: "regression" | "classification"; algorithm: string; target: string;
  features: string[]; metrics: any; dataset_id: string; created_at: string;
};
type Prediction = { columns: string[]; rows: Record<string, unknown>[]; info: any; dataset_name: string };

const ALGO: Record<string, string> = { linear: "Régression linéaire", logistic: "Régression logistique", random_forest: "Random Forest", decision_tree: "Arbre de décision" };
const f = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toPrecision(4)).toLocaleString("fr-FR") : v == null ? "-" : String(v));

function headline(m: SavedModel) {
  const t = m.metrics?.metrics ?? {};
  return m.task === "regression" ? `R² test ${f(t.r2)} · RMSE ${f(t.rmse)}` : `Exactitude test ${f(t.accuracy)} · F1 ${f(t.f1)}`;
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

  async function save() {
    setError(null); setBusy(true);
    try {
      const m = await post<SavedModel>(`/datasets/${datasetId}/models`, {
        name: name.trim(), task: task === "ml_regression" ? "regression" : "classification", target, features, algorithm, cv_folds: cvFolds,
      });
      setName(""); setSelected(m.id); load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur pendant l'enregistrement"); }
    finally { setBusy(false); }
  }

  async function runPrediction() {
    setError(null); setPred(null); setBusy(true);
    try { setPred(await post<Prediction>(`/models/${selected}/predict`, { dataset_id: newData })); }
    catch (e) { setError(e instanceof Error ? e.message : "Erreur pendant la prédiction"); }
    finally { setBusy(false); }
  }

  async function remove(id: string) {
    await api(`/models/${id}`, { method: "DELETE" }).catch(() => {});
    if (selected === id) { setSelected(""); setPred(null); }
    load();
  }

  const model = models.find((m) => m.id === selected);

  return (
    <section className="card space-y-5" aria-labelledby="models-title">
      <div>
        <h2 id="models-title" className="font-bold text-night">Prédire sur de nouvelles données</h2>
        <p className="text-sm text-gray-600">Enregistrez un modèle, importez un nouveau fichier dans le même projet avec les mêmes colonnes explicatives, puis obtenez une prédiction pour chaque ligne.</p>
      </div>

      <div className="grid items-end gap-3 md:grid-cols-[1fr_auto]">
        <label className="text-sm">Nom du modèle
          <input className="input" value={name} maxLength={200} placeholder="Ex. Rendement - Random Forest" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn btn-primary" disabled={!canSave || busy || !allowed} onClick={save}>{busy ? "Entraînement…" : "Entraîner et enregistrer"}</button>
      </div>
      {algorithm === "compare" && <p className="text-xs text-gray-500">Choisissez un algorithme précis (pas « Comparer ») pour enregistrer un modèle.</p>}
      <p className="text-xs text-gray-500">Le modèle est évalué sur un échantillon de test, puis ré-entraîné sur toutes les lignes. L&apos;entraînement compte comme une analyse dans votre quota mensuel.</p>

      {models.length > 0 && (
        <div className="space-y-4 border-t pt-4">
          <ul className="divide-y text-sm">
            {models.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <label className="flex cursor-pointer items-start gap-2">
                  <input type="radio" name="model" className="mt-1" checked={selected === m.id} onChange={() => { setSelected(m.id); setPred(null); }} />
                  <span><strong>{m.name}</strong> <span className="text-gray-500">· {ALGO[m.algorithm] ?? m.algorithm} · cible « {m.target} » · {headline(m)}</span>
                    <span className="block text-xs text-gray-500">Colonnes attendues : {m.features.join(", ")}</span></span>
                </label>
                <button className="btn btn-ghost px-2 py-1 text-xs" onClick={() => remove(m.id)}>Supprimer</button>
              </li>
            ))}
          </ul>

          {model && (
            <div className="grid items-end gap-3 md:grid-cols-[1fr_auto]">
              <label className="text-sm">Nouveau jeu de données
                <select className="input" value={newData} onChange={(e) => { setNewData(e.target.value); setPred(null); }}>
                  <option value="">Choisir…</option>
                  {datasets.map((d) => <option key={d.id} value={d.id}>{d.name}{d.id === model.dataset_id ? " (jeu d'entraînement)" : ""}</option>)}
                </select>
              </label>
              <button className="btn btn-primary" disabled={!newData || busy || !allowed} onClick={runPrediction}>{busy ? "Calcul…" : "Lancer la prédiction"}</button>
            </div>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {pred && model && (
        <div className="space-y-3 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm"><strong>{f(pred.info.n_rows)}</strong> ligne(s) prédite(s) pour « {pred.dataset_name} »
              {pred.info.rows_with_imputed_values > 0 && <span className="text-amber-700"> · {pred.info.rows_with_imputed_values} ligne(s) avec valeurs manquantes complétées automatiquement</span>}</p>
            <a className="btn btn-ghost" href={`/api/models/${model.id}/predict.csv?dataset_id=${encodeURIComponent(newData)}`} download>Télécharger le CSV complet</a>
          </div>
          {pred.info.prediction_summary && <p className="text-sm text-gray-600">Prédictions : moyenne {f(pred.info.prediction_summary.mean)}, min {f(pred.info.prediction_summary.min)}, max {f(pred.info.prediction_summary.max)}</p>}
          {pred.info.predicted_counts && <p className="text-sm text-gray-600">Répartition prédite : {Object.entries(pred.info.predicted_counts).map(([k, v]) => `${k} : ${v}`).join(" · ")}</p>}
          <div className="max-h-96 overflow-auto rounded-lg border">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="sticky top-0 bg-white"><tr className="border-b text-gray-500">{pred.columns.map((c) => <th key={c} className="px-2 py-1">{c === "prediction" ? "Prédiction" : c === "probabilite_max" ? "Confiance" : c.startsWith("proba_") ? `P(${c.slice(6)})` : c}</th>)}</tr></thead>
              <tbody>{pred.rows.map((r, i) => (
                <tr key={i} className="border-b last:border-0">{pred.columns.map((c) => <td key={c} className={`px-2 py-1 ${c === "prediction" ? "font-semibold text-night" : ""}`}>{f(r[c])}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>
          {pred.info.n_rows > pred.rows.length && <p className="text-xs text-gray-500">Aperçu des {pred.rows.length} premières lignes. Le CSV contient toutes les lignes et toutes vos colonnes.</p>}
          <p className="text-xs text-gray-500">Une prédiction n&apos;est fiable que si les nouvelles données ressemblent à celles de l&apos;entraînement (mêmes unités, mêmes plages de valeurs, mêmes transformations).</p>
        </div>
      )}
    </section>
  );
}
