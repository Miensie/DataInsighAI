"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { kindLabel } from "@/components/AnalysisPanel";
import Icon from "@/components/Icons";
import Logo from "@/components/Logo";
import ResultView from "@/components/ResultView";
import { api } from "@/lib/api";
import { tr, trf, nf } from "@/lib/i18n";

type Shared = {
  target_type: "analysis" | "report"; organization: string; project: string; expires_at: string | null;
  analysis?: { kind: string; params: Record<string, unknown>; result: any; created_at: string; dataset: string; engine_version: string };
  report?: { title: string; format: string; size_bytes: number; created_at: string };
};

const day = (iso: string) => new Date(iso).toLocaleDateString(nf(), { day: "numeric", month: "long", year: "numeric" });
const FORMAT: Record<string, string> = { pdf: "PDF", docx: tr("Word"), xlsx: tr("Excel"), csv: "CSV" };

/** Page publique d'un lien de partage : lecture seule, sans compte, avec une invitation discrète à essayer DataEasy. */
export default function SharedView({ token }: { token: string }) {
  const [data, setData] = useState<Shared | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Shared>(`/public/shares/${encodeURIComponent(token)}`).then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : tr("Lien introuvable")));
  }, [token]);
  const file = `/api/public/shares/${encodeURIComponent(token)}/file`;

  return (
    <div className="min-h-screen bg-[#f5f7fc]">
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/" aria-label="DataEasy"><Logo tone="dark" /></Link>
          <Link href="/register" className="btn btn-primary rounded-full px-4">{tr("Essayer gratuitement")}</Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {!data && !error && <span className="compute-bars" aria-label={tr("Chargement")}><span /><span /><span /></span>}
        {error && (
          <section className="card py-12 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gray-100 text-gray-500"><Icon name="share" className="h-7 w-7" /></span>
            <h1 className="mt-4 text-2xl font-extrabold text-night">{tr("Lien indisponible")}</h1>
            <p className="mx-auto mt-2 max-w-md text-gray-600">{error}</p>
          </section>
        )}

        {data && (
          <>
            <section className="relative overflow-hidden rounded-3xl bg-night px-6 py-8 text-white sm:px-9">
              <div aria-hidden="true" className="blob blob-a -right-10 -top-16 h-64 w-64 bg-electric/50" />
              <div className="relative">
                <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-sm">
                  <Icon name="share" className="h-4 w-4" />{tr("Partagé par")} {data.organization || tr("un utilisateur de DataEasy")}{tr(", en lecture seule")}</p>
                <h1 className="mt-4 text-3xl font-extrabold sm:text-4xl">
                  {data.analysis ? kindLabel(data.analysis.kind) : data.report?.title}
                </h1>
                <p className="mt-2 text-blue-100/85">
                  {data.project && <>{trf("Projet « {0} »", data.project)}</>}
                  {data.analysis?.dataset && <>{trf(", fichier « {0} »", data.analysis.dataset)}</>}
                  {(data.analysis || data.report) && <>, {day((data.analysis ?? data.report)!.created_at)}</>}
                </p>
              </div>
            </section>

            {data.analysis && (
              <section className="card space-y-4 p-6">
                <ResultView kind={data.analysis.kind} result={data.analysis.result} />
                <p className="text-xs text-gray-500">{tr("Calculé par le moteur scientifique de DataEasy")}{data.analysis.engine_version ? ` (version ${data.analysis.engine_version})` : ""}{tr(". Les paramètres et les conditions vérifiées sont indiqués avec le résultat.")}</p>
              </section>
            )}

            {data.report && (
              <section className="card space-y-4 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-3 text-sm text-gray-700">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-electric/10 text-xs font-extrabold text-electric">{FORMAT[data.report.format] ?? data.report.format}</span>
                    {tr("Rapport")} {FORMAT[data.report.format] ?? data.report.format}, {Math.max(1, Math.round(data.report.size_bytes / 1024))} {tr("Ko")}</p>
                  <a href={`${file}?download=true`} className="btn btn-primary rounded-full px-5"><Icon name="download" className="h-4 w-4" />{tr("Télécharger")}</a>
                </div>
                {data.report.format === "pdf" && (
                  <iframe src={file} title={data.report.title} className="h-[75vh] w-full rounded-2xl border border-gray-100 bg-white" />
                )}
              </section>
            )}

            <section className="relative overflow-hidden rounded-3xl border border-electric/20 bg-gradient-to-r from-electric/10 via-white to-white p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-5">
                <div className="max-w-xl">
                  <h2 className="text-xl font-extrabold text-night">{tr("Ce résultat a été produit avec DataEasy")}</h2>
                  <p className="mt-1 text-gray-600">{tr("Importez un fichier Excel ou CSV : DataEasy choisit les analyses adaptées, vérifie leurs conditions et vous explique les résultats en français simple.")}</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link href="/register" className="btn btn-primary rounded-full px-5 py-3">{tr("Créer un compte gratuit")}</Link>
                  <Link href="/" className="btn btn-ghost rounded-full px-5 py-3">{tr("Découvrir DataEasy")}</Link>
                </div>
              </div>
            </section>
            {data.expires_at && <p className="text-center text-xs text-gray-500">{tr("Ce lien est valable jusqu'au")} {day(data.expires_at)}.</p>}
          </>
        )}
      </main>
    </div>
  );
}
