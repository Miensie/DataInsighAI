"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Usage } from "@/lib/api";

/* L'offre n'est modifiée que par le webhook Stripe (côté serveur). Cette page ne fait que relire /usage,
   en patientant quelques secondes car le webhook peut arriver après la redirection. */
export default function Return() {
  const [plan, setPlan] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let stop = false;
    (async () => {
      for (let i = 0; i < 8 && !stop; i++) {
        const u = await api<Usage>("/usage").catch(() => null);
        if (u) setPlan(u.plan);
        if (u && u.plan !== "FREE") break;
        setTries(i + 1);
        await new Promise((r) => setTimeout(r, 2000));
      }
    })();
    return () => { stop = true; };
  }, []);
  return (
    <div className="card space-y-2 text-sm">
      <h1 className="text-xl font-semibold text-night">Paiement reçu</h1>
      {plan && plan !== "FREE" ? <p>Votre offre <strong>{plan}</strong> est active.</p>
        : <p>Confirmation en cours{tries >= 8 ? " — elle prend plus de temps que prévu ; actualisez dans un instant ou consultez la page Offre." : "…"}</p>}
      <Link href="/billing" className="btn btn-primary">Retour à l&apos;offre</Link>
    </div>
  );
}
