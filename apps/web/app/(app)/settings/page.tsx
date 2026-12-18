"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, post, type User } from "@/lib/api";
import { ASSISTANT_ENABLED } from "@/lib/features";
import TeamSection from "@/components/TeamSection";
import PageHeader from "@/components/PageHeader";
import { tr, trf } from "@/lib/i18n";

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
    try { await fn(); setMsg({ ok: true, text: ok }); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : tr("Erreur") }); }
  };
  const view = msg && <p role={msg.ok ? "status" : "alert"} className={`anim-fade text-sm ${msg.ok ? "text-signal" : "text-alerte"}`}>{msg.text}</p>;
  return { run, view };
}

/** Double authentification : code à 6 chiffres d'une application (Google Authenticator, Microsoft Authenticator…). */
function TwoFactor({ user, onChange }: { user: User; onChange: (u: User) => void }) {
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);  // codes de secours, affichés une seule fois
  const renew = useStatus();
  const st = useStatus();
  const codeInput = (
    <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Code à 6 chiffres")}</span>
      <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7}
             className="input max-w-[12rem] tracking-[0.3em]" /></label>
  );
  const codesView = codes && (
    <div className="anim-fade rounded-xl border border-amber-200 bg-amber-50 p-4">
      <p className="text-sm font-semibold text-night">{tr("Vos codes de secours")}</p>
      <p className="mt-1 text-xs text-gray-600">{tr("Notez-les maintenant, ils ne seront plus affichés. Chacun permet une seule connexion si vous perdez votre téléphone.")}</p>
      <ul className="mt-3 grid grid-cols-2 gap-1 font-mono text-sm text-night">{codes.map((c) => <li key={c} className="select-all">{c}</li>)}</ul>
    </div>
  );
  if (user.totp_enabled) return (
    <div className="space-y-6">
    {codesView}
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      st.run(async () => onChange(await post<User>("/auth/2fa/disable", { password: f.get("password"), code: f.get("code") })),
             tr("Double authentification désactivée."));
    }}>
      <p className="text-sm font-medium text-signal">{tr("Activée : un code vous est demandé à chaque connexion.")}</p>
      <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Mot de passe actuel")}</span>
        <input name="password" type="password" required className="input" autoComplete="current-password" /></label>
      {codeInput}
      <button className="btn btn-ghost">{tr("Désactiver")}</button>
      {st.view}
    </form>
    <form className="space-y-3 border-t border-gray-100 pt-5" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), form = e.currentTarget;
      renew.run(async () => { setCodes((await post<{ recovery_codes: string[] }>("/auth/2fa/recovery-codes", { code: f.get("code") })).recovery_codes); form.reset(); },
                tr("Nouveaux codes de secours créés : les anciens ne fonctionnent plus."));
    }}>
      <p className="text-sm text-gray-600">{trf("Codes de secours restants : {0}.", user.recovery_codes_left ?? 0)}</p>
      {codeInput}
      <button className="btn btn-ghost">{tr("Générer de nouveaux codes de secours")}</button>
      {renew.view}
    </form>
    </div>
  );
  if (!setup) return (
    <div className="space-y-3">
      <button className="btn btn-primary" onClick={() => st.run(async () => setSetup(await post("/auth/2fa/setup")), "")}>
        {tr("Activer la double authentification")}</button>
      {st.view}
    </div>
  );
  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      st.run(async () => {
        const r = await post<User & { recovery_codes: string[] }>("/auth/2fa/enable", { code: f.get("code") });
        setCodes(r.recovery_codes); onChange(r); setSetup(null);
      },
             tr("Double authentification activée."));
    }}>
      <p className="text-sm text-gray-600">{tr("1. Scannez ce code avec votre application d'authentification.")}</p>
      <img src={setup.qr} alt={tr("Code QR de la double authentification")}
           className="h-40 w-40 rounded-lg border border-gray-200 bg-white p-1" />
      <p className="text-xs text-gray-500">{tr("Ou saisissez cette clé :")} <code className="select-all break-all text-night">{setup.secret}</code></p>
      <p className="text-xs text-gray-500">{tr("Gardez cette clé en lieu sûr : elle permet de retrouver vos codes si vous changez de téléphone.")}</p>
      <p className="text-sm text-gray-600">{tr("2. Saisissez le code affiché pour confirmer.")}</p>
      {codeInput}
      <button className="btn btn-primary">{tr("Confirmer")}</button>
      {st.view}
    </form>
  );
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
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.detail ?? tr("Envoi impossible"));
      await loadOrg(); setLogoV((v) => v + 1);
    }, tr("Logo enregistré."));
  }

  if (!user || !org) return <span className="compute-bars" aria-label={tr("Chargement")}><span /><span /><span /></span>;
  return (
    <div>
      <PageHeader icon="cog" title={tr("Paramètres")} lede={tr("Compte, sécurité et identité de votre espace dans les rapports.")} />
      <div className="mt-8" />

      <Section title={tr("Profil")} desc={trf("Connecté avec {0}.", user.email)}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); profile.run(() => api("/auth/me", { method: "PATCH", body: JSON.stringify({ full_name: name }) }), tr("Profil enregistré.")); }}>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Nom complet (auteur des rapports)")}</span>
            <input className="input" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <button className="btn btn-primary">{tr("Enregistrer le profil")}</button>
          {profile.view}
        </form>
      </Section>

      <Section title={tr("Mot de passe")} desc={tr("Changer de mot de passe déconnecte vos autres appareils.")}>
        <form className="space-y-3" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget), form = e.currentTarget;
          pwd.run(async () => { await post("/auth/change-password", { current_password: f.get("current"), new_password: f.get("new") }); form.reset(); }, tr("Mot de passe modifié."));
        }}>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Mot de passe actuel")}</span>
            <input name="current" type="password" required className="input" autoComplete="current-password" /></label>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Nouveau mot de passe (10 caractères minimum)")}</span>
            <input name="new" type="password" required minLength={10} className="input" autoComplete="new-password" /></label>
          <button className="btn btn-primary">{tr("Changer le mot de passe")}</button>
          {pwd.view}
        </form>
      </Section>

      <Section title={tr("Double authentification")} desc={tr("En plus du mot de passe, un code de votre téléphone est demandé à la connexion. Recommandé pour le compte propriétaire.")}>
        <TwoFactor user={user} onChange={setUser} />
      </Section>

      <Section title={tr("Espace et rapports")} desc={org.is_owner ? tr("Le nom et le logo apparaissent sur la page de titre des rapports.") : tr("Seul le propriétaire de l'espace peut modifier ces informations.")}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); orgS.run(async () => { await api("/organization", { method: "PATCH", body: JSON.stringify({ name: orgName }) }); await loadOrg(); }, tr("Nom de l'espace enregistré.")); }}>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Nom de l'organisation")}</span>
            <input className="input" required maxLength={200} value={orgName} disabled={!org.is_owner} onChange={(e) => setOrgName(e.target.value)} /></label>
          {org.is_owner && <button className="btn btn-primary">{tr("Enregistrer le nom")}</button>}
        </form>
        <div className="flex flex-wrap items-center gap-4 border-t border-gray-100 pt-4">
          <div className="graph-paper grid h-16 w-40 place-items-center overflow-hidden rounded-lg border border-gray-200">
            {org.has_logo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={`/api/organization/logo?v=${logoV}`} alt={tr("Logo de l'organisation")} className="max-h-14 max-w-36 object-contain" />
              : <span className="text-xs text-gray-500">{tr("Aucun logo")}</span>}
          </div>
          {org.is_owner && (
            <div className="flex flex-wrap gap-2">
              <label className="btn btn-ghost cursor-pointer">
                {org.has_logo ? tr("Remplacer le logo") : tr("Ajouter un logo")}
                <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])} />
              </label>
              {org.has_logo && <button className="btn text-gray-500 hover:text-alerte" onClick={() => orgS.run(async () => { await api("/organization/logo", { method: "DELETE" }); await loadOrg(); }, tr("Logo supprimé."))}>{tr("Supprimer")}</button>}
            </div>
          )}
          <p className="w-full text-xs text-gray-500">{tr("PNG ou JPEG, 512 Ko maximum.")}</p>
        </div>
        {orgS.view}
      </Section>

      <Section title={tr("Équipe")} desc={tr("Les membres partagent les projets, jeux de données, analyses et modèles de l'espace. Seul le propriétaire gère l'abonnement et l'équipe.")}>
        <TeamSection isOwner={org.is_owner} />
      </Section>

{ASSISTANT_ENABLED && (
      <Section title={tr("Assistant IA")} desc={tr("Consentement requis avant tout envoi à un fournisseur d'IA externe.")}>
        <p className="text-sm">{tr("Consentement :")} <strong>{org.ai_consent ? tr("donné") : tr("non donné")}</strong></p>
        <Link href="/ai-assistant" className="btn btn-ghost w-fit">{tr("Gérer dans l'espace Assistant IA")}</Link>
      </Section>
      )}

      {(
        <Section title={tr("Supprimer le compte")} desc={org.is_owner
          ? tr("Supprime définitivement l'espace : fichiers, analyses, modèles, rapports, conversations et tous les membres. Irréversible.")
          : tr("Supprime uniquement votre compte. Les projets et données de l'espace restent disponibles pour l'équipe. Irréversible.")}>
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            del.run(async () => { await post("/auth/delete-account", { email: f.get("email"), password: f.get("password") }); router.replace("/"); }, tr("Compte supprimé."));
          }}>
            <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Confirmez votre e-mail")}</span>
              <input name="email" type="email" required className="input" autoComplete="off" /></label>
            <label className="block text-sm"><span className="mb-1.5 block font-medium text-gray-700">{tr("Mot de passe")}</span>
              <input name="password" type="password" required className="input" autoComplete="current-password" /></label>
            <button className="btn bg-alerte text-white hover:bg-red-700">{tr("Supprimer définitivement")}</button>
            {del.view}
          </form>
        </Section>
      )}
    </div>
  );
}
