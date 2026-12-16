"use client";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icons";
import { api, post } from "@/lib/api";
import { tr, nf, trf } from "@/lib/i18n";

type Share = { id: string; url: string; expires_at: string | null; active: boolean; revoked: boolean; views: number; last_viewed_at: string | null; created_at: string };

const EXPIRY: [string, string][] = [["7", "7 jours"], ["30", "30 jours"], ["90", "90 jours"], ["", tr("Sans date de fin")]];
const day = (iso: string) => new Date(iso).toLocaleDateString(nf(), { day: "numeric", month: "short", year: "numeric" });

/** Bouton « Partager » : crée un lien public en lecture seule vers une analyse ou un rapport, et gère les liens existants. */
export default function ShareButton({ targetType, targetId, label, small = false }:
  { targetType: "analysis" | "report"; targetId: string; label: string; small?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shares, setShares] = useState<Share[] | null>(null);
  const [expiry, setExpiry] = useState("30");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = () => api<Share[]>(`/shares?target_type=${targetType}&target_id=${targetId}`).then(setShares).catch(() => setShares([]));
  useEffect(() => { setShares(null); }, [targetId]);

  function openDialog() { setError(null); load(); dialog.current?.showModal(); }

  async function create() {
    setBusy(true); setError(null);
    try {
      const s = await post<Share>("/shares", { target_type: targetType, target_id: targetId, expires_in_days: expiry ? Number(expiry) : null });
      await copy(s.url); load();
    } catch (e) { setError(e instanceof Error ? e.message : tr("Création du lien impossible")); }
    finally { setBusy(false); }
  }
  async function revoke(id: string) {
    try { await api(`/shares/${id}`, { method: "DELETE" }); load(); }
    catch (e) { setError(e instanceof Error ? e.message : tr("Erreur")); }
  }
  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); setCopied(url); setTimeout(() => setCopied(null), 2500); } catch { /* copie manuelle */ }
  }

  const active = (shares ?? []).filter((s) => s.active);
  return (
    <>
      <button type="button" onClick={openDialog} className={`btn btn-ghost rounded-full ${small ? "px-3 py-1 text-xs" : ""}`}>
        <Icon name="share" className={small ? "h-3.5 w-3.5" : "h-4 w-4"} />{tr("Partager")}</button>
      <dialog ref={dialog} className="m-auto w-[min(92vw,34rem)] rounded-3xl p-0 shadow-[0_40px_80px_-30px_rgba(11,31,75,.6)] backdrop:bg-night/40 backdrop:backdrop-blur-sm"
              onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}>
        <div className="space-y-5 p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-electric/10 text-electric"><Icon name="share" className="h-5 w-5" /></span>
              <div>
                <h2 className="font-bold text-night">{tr("Partager en lecture seule")}</h2>
                <p className="text-sm text-gray-500">{label}</p>
              </div>
            </div>
            <button type="button" onClick={() => dialog.current?.close()} aria-label={tr("Fermer")} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-night">
              <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
          </div>

          <p className="rounded-2xl bg-surface p-4 text-sm leading-relaxed text-gray-700">
            {tr("Toute personne qui a le lien voit")} {targetType === "report" ? tr("ce rapport") : tr("ce résultat")}{tr(", avec les valeurs qu'il affiche, sans créer de compte. Elle n'a accès ni à votre fichier, ni au reste du projet. Vous pouvez désactiver le lien à tout moment.")}</p>

          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Durée du lien")}</span>
              <select className="input rounded-xl" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
                {EXPIRY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <button type="button" onClick={create} disabled={busy} className="btn btn-primary rounded-full px-5 py-2.5">
              <Icon name="plus" className="h-4 w-4" />{busy ? tr("Création…") : tr("Créer et copier le lien")}
            </button>
          </div>
          {error && <p role="alert" className="text-sm text-alerte">{error}</p>}

          {shares && active.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-night">{tr("Liens actifs")}</h3>
              <ul className="mt-2 space-y-2">
                {active.map((s) => (
                  <li key={s.id} className="rounded-2xl border border-gray-100 p-3 text-sm">
                    <div className="flex items-center gap-2">
                      <input readOnly value={s.url} onFocus={(e) => e.currentTarget.select()} aria-label={tr("Lien de partage")}
                             className="min-w-0 flex-1 truncate rounded-lg bg-surface px-2.5 py-1.5 text-xs text-gray-700" />
                      <button type="button" onClick={() => copy(s.url)} className="btn btn-primary rounded-full px-3 py-1.5 text-xs">{copied === s.url ? tr("Copié") : tr("Copier")}</button>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                      <span>{trf(s.views > 1 ? "{0} vues" : "{0} vue", s.views)}{s.expires_at ? trf(", expire le {0}", day(s.expires_at)) : tr(", sans date de fin")}</span>
                      <button type="button" onClick={() => revoke(s.id)} className="font-semibold text-alerte hover:underline">{tr("Désactiver")}</button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
