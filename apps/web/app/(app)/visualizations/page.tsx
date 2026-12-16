"use client";
import { useEffect, useState } from "react";
import ChartPanel from "@/components/ChartPanel";
import DatasetPicker from "@/components/DatasetPicker";
import { api, type ColumnProfile, type Dataset } from "@/lib/api";
import PageHeader from "@/components/PageHeader";
import { tr } from "@/lib/i18n";

export default function VisualizationsPage() {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [cols, setCols] = useState<ColumnProfile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setCols(null); setError(null);
    if (ds) api<{ columns: ColumnProfile[] }>(`/datasets/${ds.id}/profile`).then((p) => setCols(p.columns))
      .catch((e) => setError(e instanceof Error ? e.message : tr("Erreur")));
  }, [ds]);
  return (
    <div className="space-y-6">
      <PageHeader icon="chart" title={tr("Visualisations")}
        lede={<>{tr("Les données des graphiques sont calculées par le moteur (effectifs, quartiles, densités, ACP) à partir de l'état courant du jeu de données. Export SVG et PNG.")}</>} />
      <DatasetPicker onChange={setDs} />
      {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
      {ds && cols && <section className="card"><ChartPanel key={ds.id} datasetId={ds.id} columns={cols} bare /></section>}
    </div>
  );
}
