"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import DatasetPicker from "@/components/DatasetPicker";
import ForecastView from "@/components/ForecastView";
import { api, post, type ColumnProfile, type Dataset } from "@/lib/api";
import PageHeader from "@/components/PageHeader";
import PlanNotice from "@/components/PlanNotice";
import Icon from "@/components/Icons";
import ShareButton from "@/components/ShareButton";
import { tr, trf } from "@/lib/i18n";

/* eslint-disable @typescript-eslint/no-explicit-any */
const DATE_HINT = /date|jour|mois|semaine|p[ée]riode|ann[ée]e|trimestre|day|month|week|year|time/i;

export default function ForecastingPage() {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [columns, setColumns] = useState<ColumnProfile[]>([]);
  const [date, setDate] = useState("");
  const [value, setValue] = useState("");
  const [horizon, setHorizon] = useState(12);
  const [freq, setFreq] = useState("auto");
  const [aggregation, setAggregation] = useState("sum");
  const [result, setResult] = useState<any>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    api<{ kind: string; available_in_plan: boolean }[]>("/analyses/kinds")
      .then((l) => setAllowed(l.some((k) => k.kind === "forecast" && k.available_in_plan))).catch(() => setAllowed(null));
  }, []);

  useEffect(() => {
    setColumns([]); setDate(""); setValue(""); setResult(null); setError(null);
    if (!ds) return;
    api<{ columns: ColumnProfile[] }>(`/datasets/${ds.id}/profile`).then((p) => {
      setColumns(p.columns);
      const candidates = p.columns.filter((c) => c.kind !== "numeric" && c.kind !== "boolean");
      setDate((candidates.find((c) => c.kind === "datetime" || DATE_HINT.test(c.name)) ?? candidates[0])?.name ?? "");
      setValue(p.columns.find((c) => c.kind === "numeric" && !c.is_constant)?.name ?? "");
    }).catch((e) => setError(e instanceof Error ? e.message : tr("Erreur de chargement")));
  }, [ds]);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!ds) return;
    setBusy(true); setError(null); setResult(null);
    try {
      const a = await post<{ id: string; result: any }>(`/datasets/${ds.id}/analyses`, {
        kind: "forecast", params: { date, value, horizon, freq, aggregation } });
      setResult(a.result); setResultId(a.id);
    } catch (err) { setError(err instanceof Error ? err.message : tr("Prévision impossible")); }
    finally { setBusy(false); }
  }

  const dateCols = columns.filter((c) => c.kind !== "numeric" && c.kind !== "boolean");
  const numCols = columns.filter((c) => c.kind === "numeric" && !c.is_constant);
  return (
    <div className="space-y-6">
      <PageHeader icon="forecast" title={tr("Prévisions")}
        lede={<>{tr("Prévoyez les prochains jours, mois ou trimestres à partir de votre historique : ventes, commandes, production, consommation… DataEasy repère la tendance et les saisons, et indique la marge d'incertitude.")}</>} />
      {allowed === false && (
        <PlanNotice>{tr("Les prévisions sont incluses à partir de l'offre Professional.")}</PlanNotice>
      )}
      <DatasetPicker onChange={setDs} />
      {ds && columns.length > 0 && (
        <form onSubmit={run} className="card grid gap-4 md:grid-cols-3">
          <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Colonne de dates")}</span>
            <select className="input" required value={date} onChange={(e) => setDate(e.target.value)}>
              <option value="">{tr("Choisir…")}</option>{dateCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select></label>
          <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Valeur à prévoir")}</span>
            <select className="input" required value={value} onChange={(e) => setValue(e.target.value)}>
              <option value="">{tr("Choisir…")}</option>{numCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select></label>
          <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Combien de périodes à prévoir")}</span>
            <input className="input" type="number" min={1} max={60} value={horizon} onChange={(e) => setHorizon(Number(e.target.value) || 1)} /></label>
          <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Regrouper par")}</span>
            <select className="input" value={freq} onChange={(e) => setFreq(e.target.value)}>
              <option value="auto">{tr("Automatique (selon l'écart entre les dates)")}</option><option value="D">{tr("Jour")}</option><option value="W">{tr("Semaine")}</option>
              <option value="M">{tr("Mois")}</option><option value="Q">{tr("Trimestre")}</option><option value="Y">{tr("Année")}</option>
            </select></label>
          <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Valeur par période")}</span>
            <select className="input" value={aggregation} onChange={(e) => setAggregation(e.target.value)}>
              <option value="sum">{tr("Somme (ventes, quantités, commandes)")}</option><option value="mean">{tr("Moyenne (prix, températures, taux)")}</option>
            </select></label>
          <div className="flex items-end">
            <button className="btn btn-primary w-full rounded-full py-2.5" disabled={busy || allowed === false}>{busy ? tr("Calcul en cours…") : tr("Lancer la prévision")}</button>
          </div>
          {dateCols.length === 0 && <p className="text-sm text-gray-500 md:col-span-3">{tr("Ce fichier ne contient pas de colonne de texte ou de dates : ajoutez une colonne de dates pour prévoir.")}</p>}
          {error && <p role="alert" className="text-sm text-alerte md:col-span-3">{error}</p>}
        </form>
      )}
      {result && (
        <section className="card anim-fade space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold text-night">{trf("Prévision de « {0} »", result.value)}</h2>
            <span className="flex flex-wrap gap-2">{resultId && <ShareButton targetType="analysis" targetId={resultId} label={trf("Prévision de « {0} »", result.value)} />}
            <Link href="/reports" className="btn btn-ghost rounded-full"><Icon name="file" className="h-4 w-4" />{tr("Ajouter à un rapport")}</Link></span>
          </div>
          <ForecastView r={result} />
        </section>
      )}
    </div>
  );
}
