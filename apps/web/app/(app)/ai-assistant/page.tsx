"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, post, type Dataset, type Project } from "@/lib/api";
import Markdown from "@/components/Markdown";
import { ASSISTANT_ENABLED } from "@/lib/features";

type AIStatus = {
  configured: boolean; provider: string | null; model: string | null; consent: boolean; consent_at: string | null;
  can_manage_consent: boolean; tokens: { used: number; limit: number }; data_sent: string[]; data_not_sent: string[];
  provider_notice?: string | null;
};
type ToolLog = { name: string; input: Record<string, unknown>; error: string | null };
type Msg = {
  id: string; role: "user" | "assistant"; content: string; tokens: number; created_at: string;
  meta: { tools?: ToolLog[]; analyses?: { id: string; kind: string }[]; unverified_numbers?: string[]; stopped?: string | null; error?: string };
};
type Conv = { id: string; dataset_id: string; title: string; created_at?: string };

const TOOL_LABELS: Record<string, string> = {
  get_dataset_profile: "Lecture du profil des données",
  list_analysis_kinds: "Liste des analyses disponibles",
  run_analysis: "Analyse exécutée par le moteur",
  list_previous_analyses: "Lecture de l'historique d'analyses",
  get_analysis_result: "Lecture d'un résultat d'analyse",
};
const EXAMPLES = [
  "Analyse ce jeu de données.",
  "Existe-t-il une différence significative entre les groupes ?",
  "Quel modèle de régression serait adapté à mes données ?",
  "Identifie les variables les plus influentes.",
];

function AIAssistantPageInner() {
  const [status, setStatus] = useState<AIStatus | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [datasetId, setDatasetId] = useState("");
  const [convs, setConvs] = useState<Conv[]>([]);
  const [conv, setConv] = useState<Conv | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadStatus = useCallback(() => api<AIStatus>("/ai/status").then(setStatus).catch(() => {}), []);
  useEffect(() => { loadStatus(); api<Project[]>("/projects").then(setProjects).catch(() => {}); }, [loadStatus]);
  useEffect(() => {
    setDatasets([]); setDatasetId("");
    if (projectId) api<Dataset[]>(`/projects/${projectId}/datasets`).then(setDatasets).catch(() => {});
  }, [projectId]);
  useEffect(() => {
    setConvs([]); setConv(null); setMessages([]);
    if (datasetId) api<Conv[]>(`/ai/conversations?dataset_id=${datasetId}`).then(setConvs).catch(() => {});
  }, [datasetId]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, pending]);

  async function openConv(id: string) {
    const c = await api<Conv & { messages: Msg[] }>(`/ai/conversations/${id}`);
    setConv(c); setMessages(c.messages);
  }
  async function newConv() {
    const c = await post<Conv>("/ai/conversations", { dataset_id: datasetId });
    setConvs((l) => [{ ...c, title: "Nouvelle conversation" }, ...l]); setConv(c); setMessages([]);
  }
  async function setConsent(accept: boolean) {
    setError(null);
    try { await post("/ai/consent", { accept }); await loadStatus(); }
    catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
  }
  async function send(text: string) {
    if (!text.trim() || !datasetId || pending) return;
    setError(null); setPending(true);
    try {
      let c = conv;
      if (!c) { c = await post<Conv>("/ai/conversations", { dataset_id: datasetId }); setConv(c); }
      const temp: Msg = { id: "tmp", role: "user", content: text, tokens: 0, created_at: "", meta: {} };
      setMessages((m) => [...m, temp]); setQuestion("");
      const answer = await post<Msg>(`/ai/conversations/${c.id}/messages`, { question: text });
      setMessages((m) => [...m.filter((x) => x.id !== "tmp"), { ...temp, id: `u-${answer.id}` }, answer]);
      api<Conv[]>(`/ai/conversations?dataset_id=${datasetId}`).then(setConvs).catch(() => {});
      loadStatus();
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== "tmp")); setQuestion(text);
      setError(e instanceof Error ? e.message : "Erreur");
    } finally { setPending(false); }
  }

  const quotaLeft = status ? status.tokens.limit - status.tokens.used : 0;
  const ready = status?.configured && status.consent && datasetId && quotaLeft > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Assistant IA</h1>
        <p className="mt-1 text-sm text-gray-600">
          Posez vos questions en langage naturel. Les calculs sont exécutés par le moteur scientifique ; le modèle de langage
          interprète les résultats. Les chiffres qui ne sont pas retrouvés dans les résultats calculés sont signalés.
        </p>
      </div>

      {status && !status.configured && (
        <div className="card space-y-1 text-sm text-gray-600" role="status">
          <p className="font-medium text-night">L&apos;assistant IA est momentanément indisponible.</p>
          <p>Vos analyses, graphiques, modèles et rapports fonctionnent normalement. Réessayez plus tard.</p>
        </div>
      )}

      {status && !status.consent && (
        <section className="card space-y-3 text-sm">
          <h2 className="font-semibold text-night">Consentement avant tout envoi à un fournisseur d&apos;IA externe</h2>
          <p>Si vous activez l&apos;assistant{status.provider ? <> (fournisseur : <strong>{status.provider}</strong>)</> : null}, les éléments suivants lui sont transmis :</p>
          <ul className="list-disc pl-5">{status.data_sent.map((d) => <li key={d}>{d}</li>)}</ul>
          <p>Ne sont jamais transmis :</p>
          <ul className="list-disc pl-5">{status.data_not_sent.map((d) => <li key={d}>{d}</li>)}</ul>
          {status.provider_notice && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">{status.provider_notice}</p>}
          {status.can_manage_consent
            ? <button className="btn btn-primary" onClick={() => setConsent(true)}>J&apos;accepte pour mon espace</button>
            : <p className="text-gray-500">Seul le propriétaire de l&apos;espace peut donner ce consentement.</p>}
        </section>
      )}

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
        {projectId && datasets.length === 0 && (
          <p className="text-sm text-gray-500 md:col-span-2">Aucun jeu de données. <Link className="text-electric" href={`/projects/${projectId}`}>Importer un fichier</Link></p>
        )}
        {status && (
          <p className="text-xs text-gray-500 md:col-span-2">
            Tokens IA ce mois-ci : {status.tokens.used.toLocaleString("fr-FR")} / {status.tokens.limit.toLocaleString("fr-FR")}
            {status.model ? ` · modèle : ${status.model}` : ""}
            {status.consent && status.can_manage_consent && <> · <button className="underline" onClick={() => setConsent(false)}>retirer le consentement</button></>}
          </p>
        )}
      </section>

      {datasetId && (
        <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
          <aside className="space-y-2 text-sm">
            <button className="btn btn-ghost w-full" onClick={newConv} disabled={!status?.consent}>Nouvelle conversation</button>
            {convs.map((c) => (
              <button key={c.id} onClick={() => openConv(c.id)}
                className={`block w-full truncate rounded-lg px-3 py-2 text-left ${conv?.id === c.id ? "bg-electric text-white" : "hover:bg-white"}`}>
                {c.title || "Nouvelle conversation"}
              </button>
            ))}
          </aside>

          <section className="card flex min-h-[420px] flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto" aria-live="polite">
              {messages.length === 0 && !pending && (
                <div className="space-y-2 text-sm text-gray-500">
                  <p>Exemples :</p>
                  <div className="flex flex-wrap gap-2">
                    {EXAMPLES.map((q) => <button key={q} className="btn btn-ghost" disabled={!ready} onClick={() => send(q)}>{q}</button>)}
                  </div>
                </div>
              )}
              {messages.map((m) => <Bubble key={m.id} m={m} projectId={projectId} />)}
              {pending && <p className="flex items-center gap-3 text-sm text-gray-500"><span className="compute-bars" aria-hidden="true"><span /><span /><span /></span>L&apos;assistant choisit la méthode et lance les calculs…</p>}
              <div ref={endRef} />
            </div>
            {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
            <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(question); }}>
              <textarea className="input min-h-[44px] flex-1" rows={2} maxLength={4000} value={question}
                placeholder={ready ? "Votre question…" : "Assistant indisponible (configuration, consentement ou quota)"}
                disabled={!ready || pending} onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(question); } }} />
              <button className="btn btn-primary" disabled={!ready || pending || !question.trim()}>Envoyer</button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function Bubble({ m, projectId }: { m: Msg; projectId: string }) {
  if (m.role === "user") {
    return <div className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-xl bg-electric px-4 py-2 text-sm text-white">{m.content}</div>;
  }
  const tools = m.meta.tools ?? [];
  const unverified = m.meta.unverified_numbers ?? [];
  return (
    <div className="max-w-[95%] space-y-2 rounded-xl border border-gray-200 bg-surface px-4 py-3 text-sm">
      {m.meta.error && <p className="text-red-600">Échec du fournisseur d&apos;IA : aucune réponse.</p>}
      {m.content && <Markdown text={m.content} />}
      {unverified.length > 0 && (
        <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
          ⚠ Chiffres non retrouvés dans les résultats calculés : {unverified.join(", ")}. Ils peuvent être dérivés
          (différence, arrondi) ou erronés : vérifiez-les dans les analyses.
        </p>
      )}
      {tools.length > 0 && (
        <details className="text-xs text-gray-600">
          <summary className="cursor-pointer">{tools.length} étape(s) de calcul · {m.tokens.toLocaleString("fr-FR")} tokens</summary>
          <ul className="mt-1 space-y-1">
            {tools.map((t, i) => (
              <li key={i}>
                {TOOL_LABELS[t.name] ?? t.name}
                {t.name === "run_analysis" && typeof t.input.kind === "string" ? ` : ${t.input.kind}` : ""}
                {t.error ? <span className="text-red-600"> — refusé : {t.error.slice(0, 200)}</span> : " ✓"}
              </li>
            ))}
          </ul>
        </details>
      )}
      {(m.meta.analyses ?? []).length > 0 && (
        <p className="text-xs text-gray-500">
          Analyses enregistrées : {(m.meta.analyses ?? []).map((a) => a.kind).join(", ")} ·{" "}
          <Link className="text-electric" href={`/projects/${projectId}`}>voir dans le projet</Link>
        </p>
      )}
    </div>
  );
}

export default function AIAssistantPage() {
  if (!ASSISTANT_ENABLED) {
    return (
      <div className="card max-w-xl space-y-3">
        <h1 className="page-title">Assistant IA</h1>
        <p className="text-sm text-gray-600">L&apos;assistant n&apos;est pas disponible pour le moment. Pour obtenir des conclusions en langage simple,
          utilisez l&apos;analyse en un clic ou les modèles par métier.</p>
        <Link href="/statistical-analysis" className="btn btn-primary w-fit">Analyser mon fichier</Link>
      </div>
    );
  }
  return <AIAssistantPageInner />;
}
