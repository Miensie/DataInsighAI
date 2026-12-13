"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api } from "@/lib/api";

type PaymentStatus = {
  status: "pending" | "confirmed";
  plan?: string;
  expires_at?: string;
};

function PaymentReturn() {
  const search = useSearchParams();
  const ref = search.get("ref");
  const [result, setResult] = useState<PaymentStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!ref) return;
    const paymentRef = ref;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function poll(attempt: number) {
      try {
        const status = await api<PaymentStatus>(`/billing/payment-status?ref=${encodeURIComponent(paymentRef)}`);
        if (!active) return;
        setResult(status);
        if (status.status === "pending" && attempt < 15) {
          timer = setTimeout(() => poll(attempt + 1), 2000);
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Impossible de vérifier le paiement.");
      }
    }

    setResult(null);
    setError(null);
    void poll(0);
    return () => {
      active = false;
      if (timer !== null) clearTimeout(timer);
    };
  }, [ref, retry]);

  return (
    <section className="card mx-auto max-w-xl space-y-4 text-center">
      {result?.status === "confirmed" ? (
        <>
          <div
            aria-hidden="true"
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-lg font-bold text-green-700"
          >
            OK
          </div>
          <h1 className="text-2xl font-semibold text-night">Merci pour votre paiement !</h1>
          <p className="text-sm text-gray-600">
            Votre paiement est confirmé et votre abonnement est maintenant activé.
          </p>
        </>
      ) : (
        <h1 className="text-2xl font-semibold text-night">Vérification du paiement</h1>
      )}
      {!ref && <p role="alert" className="text-sm text-red-600">Référence de paiement manquante. Vérifiez votre offre depuis la facturation.</p>}
      {ref && !result && !error && <p className="text-sm text-gray-600">Vérification de la confirmation sécurisée Novakou…</p>}
      {result?.status === "confirmed" && (
        <div role="status" className="space-y-2 text-sm text-gray-700">
          <p>Offre activée : <strong>{result.plan}</strong></p>
          {result.expires_at && <p>Valable jusqu&apos;au {new Date(result.expires_at).toLocaleDateString("fr-FR")}.</p>}
        </div>
      )}
      {result?.status === "pending" && (
        <div role="status" className="space-y-2 text-sm text-gray-700">
          <p>Le paiement n&apos;est pas encore confirmé par le serveur Novakou. L&apos;accès ne sera activé qu&apos;après réception du webhook signé.</p>
          <button className="btn btn-ghost" onClick={() => setRetry((value) => value + 1)}>Vérifier à nouveau</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Link className="btn btn-primary inline-block" href="/billing">Retour aux offres</Link>
    </section>
  );
}

export default function BillingReturnPage() {
  return (
    <div className="p-6">
      <Suspense fallback={<p className="text-sm text-gray-600">Chargement…</p>}>
        <PaymentReturn />
      </Suspense>
    </div>
  );
}
