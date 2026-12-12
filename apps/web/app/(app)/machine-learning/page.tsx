"use client";

import { useEffect, useState } from "react";
import { api, post, type Dataset, type Project, type ColumnProfile } from "@/lib/api";

type Profile = { columns: ColumnProfile[] };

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
  const [result, setResult] = useState<Record<string, any> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<Project[]>("/projects").then(setProjects).catch(() => {}); }, []);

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
      const r = await post<{ result: Record<string, any> }>(`/datasets/${datasetId}/analyses`, {
        kind: task,
        params: { target, features, algorithm, test_size: 0.2, random_state: 42 },
      });
      setResult(r.result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur pendant l'entraînement");
    } finally {
      setBusy(false);
    }
  }

  const algorithms = task === "ml_regression"
    ? [["linear", "Régression linéaire"], ["random_forest", "Random Forest"], ["decision_tree", "Arbre de décision"]]
    : [["logistic", "Régression logistique"], ["random_forest", "Random Forest"], ["decision_tree", "Arbre de décision"]];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-night">Machine Learning supervisé</h1>
      <section className="card grid gap-4 md:grid-cols-2">
        <label className="text-sm">Projet
          <select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Choisir…</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Jeu de données
          <select className="input" value={datasetId} onChange={(e) => setDatasetId(e.target.value)} disabled={!projectId}>
            <option value="">Choisir…</option>{datasets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Type de modèle
          <select className="input" value={task} onChange={(e) => setTask(e.target.value as typeof task)}>
            <option value="ml_regression">Régression</option>
            <option value="ml_classification">Classification</option>
          </select>
        </label>
        <label className="text-sm">Algorithme
          <select className="input" value={algorithm} onChange={(e) => setAlgorithm(e.target.value)}>
            {algorithms.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-sm">Variable cible
          <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Choisir…</option>{columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Variables explicatives
          <select multiple className="input h-28" value={features} onChange={(e) =>
            setFeatures(Array.from(e.target.selectedOptions, (o) => o.value))}>
            {columns.filter((c) => c.name !== target).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
        </label>
        <button className="btn btn-primary md:col-span-2" disabled={!datasetId || !target || features.length === 0 || busy}
                onClick={train}>{busy ? "Entraînement…" : "Entraîner le modèle"}</button>
      </section>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {result && (
        <section className="card space-y-4">
          <h2 className="font-medium">Résultats — {result.algorithm}</h2>
          <p className="text-sm text-gray-500">{result.n_train} lignes d&apos;entraînement · {result.n_test} lignes de test</p>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(result.metrics).filter(([, v]) => typeof v === "number").map(([key, value]) => (
              <div key={key} className="rounded-lg bg-surface p-3">
                <dt className="text-xs uppercase text-gray-500">{key}</dt>
                <dd className="mt-1 text-lg font-semibold">{Number(value).toFixed(4)}</dd>
              </div>
            ))}
          </dl>
          {result.feature_importance?.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium">Importance des variables</h3>
              <div className="space-y-2">
                {result.feature_importance.slice(0, 15).map((item: any) => (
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
    </div>
  );
}
