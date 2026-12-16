"use client";

import { useEffect, useState } from "react";
import { api, post, type Dataset, type Project, type ColumnProfile } from "@/lib/api";
import ModelsPanel from "@/components/ModelsPanel";
import PageHeader from "@/components/PageHeader";
import PlanNotice from "@/components/PlanNotice";
import Chips from "@/components/Chips";
import { tr, trf } from "@/lib/i18n";

type Profile = { columns: ColumnProfile[] };
type CVMetric = { mean: number; std: number };
type ModelResult = {
  algorithm: string;
  metrics: Record<string, number | null>;
  cross_validation: { folds: number; metrics: Record<string, CVMetric> };
  feature_importance: { name: string; importance: number }[];
};
type MLResult = {
  algorithm: string;
  n_train: number;
  n_test: number;
  models?: ModelResult[];
} & Partial<ModelResult>;

export default function MachineLearningPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [datasetId, setDatasetId] = useState("");
  const [columns, setColumns] = useState<ColumnProfile[]>([]);
  const [target, setTarget] = useState("");
  const [features, setFeatures] = useState<string[]>([]);
  const [task, setTask] = useState<"ml_regression" | "ml_classification">("ml_regression");
  const [algorithm, setAlgorithm] = useState("random_forest");
  const [cvFolds, setCvFolds] = useState(3);
  const [result, setResult] = useState<MLResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<Project[]>("/projects").then(setProjects).catch(() => {}); }, []);
  // Le Machine Learning dépend de l'offre : null = inconnu (chargement), false = non inclus
  const [mlAllowed, setMlAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    api<{ kind: string; available_in_plan: boolean }[]>("/analyses/kinds")
      .then((l) => setMlAllowed(l.some((k) => k.kind === "ml_regression" && k.available_in_plan)))
      .catch(() => setMlAllowed(null));
  }, []);

  useEffect(() => {
    setDatasets([]); setDatasetId(""); setColumns([]); setTarget(""); setFeatures([]);
    if (projectId) api<Dataset[]>(`/projects/${projectId}/datasets`).then(setDatasets).catch(() => {});
  }, [projectId]);

  useEffect(() => {
    setColumns([]); setTarget(""); setFeatures([]);
    if (datasetId) api<Profile>(`/datasets/${datasetId}/profile`).then((p) => setColumns(p.columns)).catch(() => {});
  }, [datasetId]);

  useEffect(() => {
    setAlgorithm(task === "ml_regression" ? "random_forest" : "random_forest");
  }, [task]);

  async function train() {
    setError(null); setResult(null); setBusy(true);
    try {
      const r = await post<{ result: MLResult }>(`/datasets/${datasetId}/analyses`, {
        kind: task,
        params: { target, features, algorithm, test_size: 0.2, random_state: 42, cv_folds: cvFolds },
      });
      setResult(r.result);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Erreur pendant l'entraînement"));
    } finally {
      setBusy(false);
    }
  }

  const algorithms = task === "ml_regression"
    ? [["compare", tr("Comparer les 3 modèles")], ["linear", tr("Régression linéaire")], ["random_forest", tr("Random Forest")], ["decision_tree", tr("Arbre de décision")]]
    : [["compare", tr("Comparer les 3 modèles")], ["logistic", tr("Régression logistique")], ["random_forest", tr("Random Forest")], ["decision_tree", tr("Arbre de décision")]];
  const modelResults = result
    ? result.algorithm === "compare" ? result.models ?? [] : [result as ModelResult]
    : [];
  const metricNames = Object.keys(modelResults[0]?.metrics ?? {});
  const cvMetricNames = Object.keys(modelResults[0]?.cross_validation.metrics ?? {});
  const formatMetric = (value: number | null | undefined) =>
    typeof value === "number" && Number.isFinite(value) ? value.toFixed(4).replace(".", ",") : "-";

  return (
    <div className="space-y-6">
      <PageHeader icon="brain" title={tr("Machine Learning supervisé")}
        lede={tr("Entraînez et comparez des modèles de régression ou de classification sur vos données, puis utilisez le meilleur pour prédire sur un nouveau fichier.")} />
      {mlAllowed === false && (
        <PlanNotice>{tr("Le Machine Learning et les prédictions sont disponibles à partir de l'offre Professional.")}</PlanNotice>
      )}
      <section className="card grid gap-4 md:grid-cols-2">
        <label className="text-sm">{tr("Projet")}<select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">{tr("Choisir…")}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="text-sm">{tr("Jeu de données")}<select className="input" value={datasetId} onChange={(e) => setDatasetId(e.target.value)} disabled={!projectId}>
            <option value="">{tr("Choisir…")}</option>{datasets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="text-sm">{tr("Type de modèle")}<select className="input" value={task} onChange={(e) => setTask(e.target.value as typeof task)}>
            <option value="ml_regression">{tr("Régression")}</option>
            <option value="ml_classification">{tr("Classification")}</option>
          </select>
        </label>
        <label className="text-sm">{tr("Algorithme")}<select className="input" value={algorithm} onChange={(e) => setAlgorithm(e.target.value)}>
            {algorithms.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-sm">{tr("Plis de validation croisée")}<select className="input" value={cvFolds} onChange={(e) => setCvFolds(Number(e.target.value))}>
            {[3, 5, 10].map((folds) => <option key={folds} value={folds}>{folds}{tr(" plis")}</option>)}
          </select>
        </label>
        <label className="text-sm">{tr("Variable cible")}<select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">{tr("Choisir…")}</option>{columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
        </label>
        <div className="text-sm md:col-span-2">{tr("Variables explicatives")}<Chips label={tr("Variables explicatives")} options={columns.filter((c) => c.name !== target).map((c) => c.name)} value={features} onChange={setFeatures} />
        </div>
        <button className="btn btn-primary rounded-full py-2.5 md:col-span-2" disabled={!datasetId || !target || features.length === 0 || busy || mlAllowed === false}
                onClick={train}>{busy ? tr("Entraînement…") : tr("Entraîner le modèle")}</button>
      </section>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {result && (
        <section className="card space-y-4">
          <h2 className="font-medium">{result.algorithm === "compare" ? tr("Comparaison des modèles") : trf("Résultats - {0}", result.algorithm)}</h2>
          <p className="text-sm text-gray-500">{result.n_train} {tr("lignes d'entraînement ·")} {result.n_test} {tr("lignes de test")}</p>
          <p className="text-xs text-gray-500">{tr("Les métriques de test utilisent le même jeu tenu à l'écart. La validation croisée est calculée sur les données d'entraînement ; aucun modèle n'est sélectionné automatiquement.")}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b text-gray-500">
                <th className="py-2 pr-4">{tr("Modèle")}</th>
                {metricNames.map((name) => <th key={`test-${name}`} className="px-2 py-2">{tr("Test · ")}{name}</th>)}
                {cvMetricNames.map((name) => <th key={`cv-${name}`} className="px-2 py-2">CV · {name}</th>)}
              </tr></thead>
              <tbody>{modelResults.map((model) => (
                <tr key={model.algorithm} className="border-b last:border-0">
                  <th className="py-2 pr-4 font-medium">{model.algorithm}</th>
                  {metricNames.map((name) => <td key={`test-${name}`} className="px-2 py-2">{formatMetric(model.metrics[name])}</td>)}
                  {cvMetricNames.map((name) => {
                    const value = model.cross_validation.metrics[name];
                    return <td key={`cv-${name}`} className="px-2 py-2">
                      {formatMetric(value?.mean)} ± {formatMetric(value?.std)}
                    </td>;
                  })}
                </tr>
              ))}</tbody>
            </table>
          </div>
          {result.algorithm !== "compare" && result.feature_importance && result.feature_importance.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium">{tr("Importance des variables")}</h3>
              <div className="space-y-2">
                {result.feature_importance.slice(0, 15).map((item) => (
                  <div key={item.name} className="grid grid-cols-[180px_1fr] items-center gap-3 text-sm">
                    <span className="truncate">{item.name}</span>
                    <div className="h-2 rounded bg-gray-100"><div className="h-2 rounded bg-electric"
                      style={{ width: `${Math.round(item.importance * 100)}%` }} /></div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
      {projectId && <ModelsPanel allowed={mlAllowed !== false} projectId={projectId} datasetId={datasetId} datasets={datasets} task={task}
                                 algorithm={algorithm} target={target} features={features} cvFolds={cvFolds} />}
    </div>
  );
}
