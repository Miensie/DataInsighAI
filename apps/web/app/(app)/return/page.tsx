"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { tr, nf } from "@/lib/i18n";

type PayStatus = { status: string; applied: boolean; plan: string; plan_expires_at: string | null };

/* Retour depuis la page de paiement Chariow. L'état affiché est celui que Chariow confirme (relu côté serveur) ;
   on patiente quelques secondes, la confirmation pouvant suivre la redirection. */
export default function Return() {
  const [s, setS] = useState<PayStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (!ref) { setError(tr("Lien de retour incomplet.")); return; }
    let stop = false;
    (async () => {
      for (let i = 0; i < 10 && !stop; i++) {
        try {
          const r = await api<PayStatus>(`/billing/payments/${encodeURIComponent(ref)}`);
          setS(r);
          if (r.applied || ["failed", "abandoned"].includes(r.status)) return;
        } catch (e) { setError(e instanceof Error ? e.message : tr("Erreur")); return; }
        await new Promise((res) => setTimeout(res, 3000));
      }
      setWaited(true);
    })();
    return () => { stop = true; };
  }, []);

  const failed = s && ["failed", "abandoned"].includes(s.status);
  return (
    <div className="card max-w-xl space-y-3 text-sm">
      <h1 className="text-2xl text-night">
        {error ? tr("Paiement") : !s ? tr("Vérification du paiement…") : s.applied ? tr("Pass activé") : failed ? tr("Paiement non abouti") : tr("Paiement en cours de confirmation")}
      </h1>
      {error && <p role="alert" className="text-alerte">{error}</p>}
      {!s && !error && <span className="compute-bars" aria-hidden="true"><span /><span /><span /></span>}
      {s?.applied && <p>{tr("Votre offre")} <strong>{s.plan}</strong> {tr("est active")}{s.plan_expires_at ? ` jusqu'au ${new Date(s.plan_expires_at).toLocaleDateString(nf(), { day: "numeric", month: "long", year: "numeric" })}` : ""}{tr(". Merci !")}</p>}
      {failed && <p>{tr("Le paiement a échoué ou a été abandonné. Aucun montant n'a été validé ; vous pouvez réessayer depuis la page Offre.")}</p>}
      {s && !s.applied && !failed && (
        <p>{tr("Chariow n'a pas encore confirmé le paiement (statut :")} {s.status}).{waited ? tr(" Les paiements Mobile Money peuvent prendre quelques minutes : l'offre sera activée automatiquement dès la confirmation.") : ""}</p>
      )}
      <Link href="/billing" className="btn btn-primary">{tr("Retour à l'offre")}</Link>
    </div>
  );
}
