"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type PayStatus = { status: string; applied: boolean; plan: string; plan_expires_at: string | null };

/* Retour depuis la page de paiement Chariow. L'état affiché est celui que Chariow confirme (relu côté serveur) ;
   on patiente quelques secondes, la confirmation pouvant suivre la redirection. */
export default function Return() {
  const [s, setS] = useState<PayStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (!ref) { setError("Lien de retour incomplet."); return; }
    let stop = false;
    (async () => {
      for (let i = 0; i < 10 && !stop; i++) {
        try {
          const r = await api<PayStatus>(`/billing/payments/${encodeURIComponent(ref)}`);
          setS(r);
          if (r.applied || ["failed", "abandoned"].includes(r.status)) return;
        } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); return; }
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
        {error ? "Paiement" : !s ? "Vérification du paiement…" : s.applied ? "Pass activé" : failed ? "Paiement non abouti" : "Paiement en cours de confirmation"}
      </h1>
      {error && <p role="alert" className="text-alerte">{error}</p>}
      {!s && !error && <span className="compute-bars" aria-hidden="true"><span /><span /><span /></span>}
      {s?.applied && <p>Votre offre <strong>{s.plan}</strong> est active{s.plan_expires_at ? ` jusqu'au ${new Date(s.plan_expires_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}` : ""}. Merci !</p>}
      {failed && <p>Le paiement a échoué ou a été abandonné. Aucun montant n&apos;a été validé ; vous pouvez réessayer depuis la page Offre.</p>}
      {s && !s.applied && !failed && (
        <p>Chariow n&apos;a pas encore confirmé le paiement (statut : {s.status}).{waited ? " Les paiements Mobile Money peuvent prendre quelques minutes : l'offre sera activée automatiquement dès la confirmation." : ""}</p>
      )}
      <Link href="/billing" className="btn btn-primary">Retour à l&apos;offre</Link>
    </div>
  );
}
