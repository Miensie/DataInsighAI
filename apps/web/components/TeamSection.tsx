"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, post } from "@/lib/api";
import { tr, trf, nf } from "@/lib/i18n";

type Team = {
  plan: string; max_members: number; seats_used: number; can_invite: boolean;
  members: { id: string; email: string; full_name: string; role: string; is_you: boolean; joined_at: string | null }[];
  invitations: { id: string; email: string; expires_at: string }[];
};

/** Gestion de l'équipe : membres, invitations par lien (le serveur n'envoie pas d'e-mail). */
export default function TeamSection({ isOwner }: { isOwner: boolean }) {
  const [team, setTeam] = useState<Team | null>(null);
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => api<Team>("/team").then(setTeam).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setLink(null); setCopied(false);
    try {
      const r = await post<{ email: string; link: string }>("/team/invitations", { email });
      setLink({ email: r.email, url: r.link }); setEmail(""); load();
    } catch (err) { setError(err instanceof Error ? err.message : tr("Invitation impossible")); }
  }
  async function act(path: string) {
    setError(null);
    try { await api(path, { method: "DELETE" }); load(); } catch (err) { setError(err instanceof Error ? err.message : tr("Action impossible")); }
  }
  async function copy() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link.url); setCopied(true); } catch { setCopied(false); }
  }

  if (!team) return <span className="compute-bars" aria-label={tr("Chargement")}><span /><span /><span /></span>;
  const full = team.seats_used >= team.max_members;
  return (
    <div className="space-y-4">
      <p className="text-sm">{trf("{0} / {1} places utilisées (invitations en attente comprises).", team.seats_used, team.max_members)}</p>
      <ul className="divide-y text-sm">
        {team.members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><strong>{m.full_name || m.email}</strong>{m.full_name && <span className="text-gray-500"> · {m.email}</span>}
              <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-xs text-gray-600">{m.role === "owner" ? tr("Propriétaire") : tr("Membre")}{m.is_you ? tr(" (vous)") : ""}</span></span>
            {isOwner && m.role !== "owner" && <button className="btn btn-ghost px-2 py-1 text-xs" onClick={() => confirm(trf("Retirer {0} de l'espace ? Son compte sera supprimé, les données de l'espace restent.", m.email)) && act(`/team/members/${m.id}`)}>{tr("Retirer")}</button>}
          </li>
        ))}
        {team.invitations.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-gray-600">
            <span>{i.email} <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800">{tr("Invitation en attente jusqu'au")} {new Date(i.expires_at).toLocaleDateString(nf())}</span></span>
            <button className="btn btn-ghost px-2 py-1 text-xs" onClick={() => act(`/team/invitations/${i.id}`)}>{tr("Annuler")}</button>
          </li>
        ))}
      </ul>

      {isOwner && team.can_invite && (
        <form className="grid items-end gap-3 border-t border-gray-100 pt-4 md:grid-cols-[1fr_auto]" onSubmit={invite}>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("E-mail de la personne à inviter")}</span>
            <input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" disabled={full} /></label>
          <button className="btn btn-primary" disabled={full}>{tr("Créer le lien d'invitation")}</button>
          {full && <p className="text-xs text-gray-500 md:col-span-2">{tr("Toutes les places sont occupées. Annulez une invitation ou retirez un membre pour en libérer une.")}</p>}
        </form>
      )}
      {isOwner && !team.can_invite && (
        <p className="text-sm text-gray-600">{tr("Le travail en équipe est inclus dans l'offre Business (jusqu'à 5 membres).")} <Link href="/billing" className="text-electric underline">{tr("Voir les offres")}</Link></p>
      )}

      {link && (
        <div className="anim-fade space-y-2 rounded-lg bg-blue-50 p-3 text-sm" role="status">
          <p>{tr("Lien créé pour")} <strong>{link.email}</strong>{tr(", valable 7 jours et utilisable une seule fois. Envoyez-le vous-même (e-mail, WhatsApp…).")}</p>
          <div className="flex gap-2">
            <input readOnly className="input font-mono text-xs" value={link.url} onFocus={(e) => e.currentTarget.select()} aria-label={tr("Lien d'invitation")} />
            <button type="button" className="btn btn-ghost" onClick={copy}>{copied ? tr("Copié") : tr("Copier")}</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-alerte">{error}</p>}
      {!isOwner && <p className="text-xs text-gray-500">{tr("Seul le propriétaire de l'espace peut inviter ou retirer des membres.")}</p>}
    </div>
  );
}
