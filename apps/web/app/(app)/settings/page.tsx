"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, post, type User } from "@/lib/api";
import { ASSISTANT_ENABLED } from "@/lib/features";
import TeamSection from "@/components/TeamSection";
import PageHeader from "@/components/PageHeader";

type Org = { id: string; name: string; plan: string; has_logo: boolean; members: number; is_owner: boolean; ai_consent: boolean };

function Section({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-gray-200/70 py-8 md:grid-cols-[1fr_2fr]">
      <div>
        <h2 className="text-lg font-bold text-night">{title}</h2>
        <p className="mt-1 text-sm text-gray-600">{desc}</p>
      </div>
      <div className="card space-y-4">{children}</div>
    </section>
  );
}

function useStatus() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(null);
    try { await fn(); setMsg({ ok: true, text: ok }); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" }); }
  };
  const view = msg && <p role={msg.ok ? "status" : "alert"} className={`anim-fade text-sm ${msg.ok ? "text-signal" : "text-alerte"}`}>{msg.text}</p>;
  return { run, view };
}

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [org, setOrg] = useState<Org | null>(null);
  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [logoV, setLogoV] = useState(0);
  const profile = useStatus(), pwd = useStatus(), orgS = useStatus(), del = useStatus();

  const loadOrg = () => api<Org>("/organization").then((o) => { setOrg(o); setOrgName(o.name); });
  useEffect(() => {
    api<User>("/auth/me").then((u) => { setUser(u); setName(u.full_name); });
    loadOrg();
  }, []);

  async function uploadLogo(file: File) {
    const f = new FormData();
    f.append("file", file);
    await orgS.run(async () => {
      const r = await fetch("/api/organization/logo", { method: "PUT", body: f, credentials: "same-origin", headers: { "X-Requested-With": "DataInsight" } });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.detail ?? "Envoi impossible");
      await loadOrg(); setLogoV((v) => v + 1);
    }, "Logo enregistré.");
  }

  if (!user || !org) return <span className="compute-bars" aria-label="Chargement"><span /><span /><span /></span>;
  return (
    <div>
      <PageHeader icon="cog" title="Paramètres" lede="Compte, sécurité et identité de votre espace dans les rapports." />
      <div className="mt-8" />

      <Section title="Profil" desc={`Connecté avec ${user.email}.`}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); profile.run(() => api("/auth/me", { method: "PATCH", body: JSON.stringify({ full_name: name }) }), "Profil enregistré."); }}>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">Nom complet (auteur des rapports)</span>
            <input className="input" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <button className="btn btn-primary">Enregistrer le profil</button>
          {profile.view}
        </form>
      </Section>

      <Section title="Mot de passe" desc="Changer de mot de passe déconnecte vos autres appareils.">
        <form className="space-y-3" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget), form = e.currentTarget;
          pwd.run(async () => { await post("/auth/change-password", { current_password: f.get("current"), new_password: f.get("new") }); form.reset(); }, "Mot de passe modifié.");
        }}>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">Mot de passe actuel</span>
            <input name="current" type="password" required className="input" autoComplete="current-password" /></label>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">Nouveau mot de passe (10 caractères minimum)</span>
            <input name="new" type="password" required minLength={10} className="input" autoComplete="new-password" /></label>
          <button className="btn btn-primary">Changer le mot de passe</button>
          {pwd.view}
        </form>
      </Section>

      <Section title="Espace et rapports" desc={org.is_owner ? "Le nom et le logo apparaissent sur la page de titre des rapports." : "Seul le propriétaire de l'espace peut modifier ces informations."}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); orgS.run(async () => { await api("/organization", { method: "PATCH", body: JSON.stringify({ name: orgName }) }); await loadOrg(); }, "Nom de l'espace enregistré."); }}>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">Nom de l&apos;organisation</span>
            <input className="input" required maxLength={200} value={orgName} disabled={!org.is_owner} onChange={(e) => setOrgName(e.target.value)} /></label>
          {org.is_owner && <button className="btn btn-primary">Enregistrer le nom</button>}
        </form>
        <div className="flex flex-wrap items-center gap-4 border-t border-gray-100 pt-4">
          <div className="graph-paper grid h-16 w-40 place-items-center overflow-hidden rounded-lg border border-gray-200">
            {org.has_logo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={`/api/organization/logo?v=${logoV}`} alt="Logo de l'organisation" className="max-h-14 max-w-36 object-contain" />
              : <span className="text-xs text-gray-500">Aucun logo</span>}
          </div>
          {org.is_owner && (
            <div className="flex flex-wrap gap-2">
              <label className="btn btn-ghost cursor-pointer">
                {org.has_logo ? "Remplacer le logo" : "Ajouter un logo"}
                <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])} />
              </label>
              {org.has_logo && <button className="btn text-gray-500 hover:text-alerte" onClick={() => orgS.run(async () => { await api("/organization/logo", { method: "DELETE" }); await loadOrg(); }, "Logo supprimé.")}>Supprimer</button>}
            </div>
          )}
          <p className="w-full text-xs text-gray-500">PNG ou JPEG, 512 Ko maximum.</p>
        </div>
        {orgS.view}
      </Section>

      <Section title="Équipe" desc="Les membres partagent les projets, jeux de données, analyses et modèles de l'espace. Seul le propriétaire gère l'abonnement et l'équipe.">
        <TeamSection isOwner={org.is_owner} />
      </Section>

{ASSISTANT_ENABLED && (
      <Section title="Assistant IA" desc="Consentement requis avant tout envoi à un fournisseur d'IA externe.">
        <p className="text-sm">Consentement : <strong>{org.ai_consent ? "donné" : "non donné"}</strong></p>
        <Link href="/ai-assistant" className="btn btn-ghost w-fit">Gérer dans l&apos;espace Assistant IA</Link>
      </Section>
      )}

      {(
        <Section title="Supprimer le compte" desc={org.is_owner
          ? "Supprime définitivement l'espace : fichiers, analyses, modèles, rapports, conversations et tous les membres. Irréversible."
          : "Supprime uniquement votre compte. Les projets et données de l'espace restent disponibles pour l'équipe. Irréversible."}>
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            del.run(async () => { await post("/auth/delete-account", { email: f.get("email"), password: f.get("password") }); router.replace("/"); }, "Compte supprimé.");
          }}>
            <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">Confirmez votre e-mail</span>
              <input name="email" type="email" required className="input" autoComplete="off" /></label>
            <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">Mot de passe</span>
              <input name="password" type="password" required className="input" autoComplete="current-password" /></label>
            <button className="btn bg-alerte text-white hover:bg-red-700">Supprimer définitivement</button>
            {del.view}
          </form>
        </Section>
      )}
    </div>
  );
}
