"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

/* Types minimaux de Stripe.js (chargé depuis js.stripe.com dans app/layout.tsx).
   Les noms d'API ci-dessous proviennent de la spécification d'intégration fournie ; non testés contre le vrai Stripe.js. */
type FormEvent = unknown;
type LoadActionsResult =
  | { type: "success"; actions: { confirm: (o: { formConfirmEvent: FormEvent }) => Promise<unknown> } }
  | { type: "error"; error?: { message?: string } };
type StripeLike = {
  initCheckoutFormSdk: (o: { clientSecret: string; appearance: unknown }) => {
    createForm: (o: { layout: string }) => { mount: (sel: string) => void; on: (ev: string, cb: (e: FormEvent) => void) => void };
    loadActions: () => Promise<LoadActionsResult>;
  };
};
declare global { interface Window { Stripe?: (pk: string) => StripeLike } }

const appearance = {
  theme: "stripe", labels: "auto", inputs: "spaced",
  variables: {
    borderRadius: "4px", colorBackground: "#ffffff", colorDanger: "#df1b41", colorPrimary: "#0570de",
    colorSuccess: "#00c853", colorText: "#30313d", fontFamily: "Ideal Sans, system-ui, sans-serif",
    fontSizeBase: "16px", spacingUnit: "4px",
  },
};

async function waitForStripe(ms = 10000): Promise<NonNullable<Window["Stripe"]>> {
  const t0 = Date.now();
  while (!window.Stripe) {
    if (Date.now() - t0 > ms) throw new Error("Stripe.js n'a pas pu être chargé (réseau ou bloqueur de publicités ?).");
    await new Promise((r) => setTimeout(r, 100));
  }
  return window.Stripe;
}

export default function StripeCheckout({ plan, publishableKey }: { plan: string; publishableKey: string }) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // évite le double montage (React strict mode)
    started.current = true;
    (async () => {
      try {
        const Stripe = await waitForStripe();
        const stripe = Stripe(publishableKey);
        const { client_secret } = await api<{ client_secret: string }>("/billing/checkout-session", {
          method: "POST", body: JSON.stringify({ plan }),
        });
        const checkout = stripe.initCheckoutFormSdk({ clientSecret: client_secret, appearance });
        const form = checkout.createForm({ layout: "expanded" });
        form.mount("#checkout-form");
        const loadActionsResult = await checkout.loadActions();
        setLoading(false);
        if (loadActionsResult.type === "success") {
          form.on("confirm", async (event) => {
            try {
              await loadActionsResult.actions.confirm({ formConfirmEvent: event });
            } catch (e) {
              setError(e instanceof Error ? e.message : "Le paiement a échoué.");
            }
          });
        } else {
          setError(loadActionsResult.error?.message ?? "Impossible d'initialiser le paiement.");
        }
      } catch (e) {
        setLoading(false);
        setError(e instanceof Error ? e.message : "Erreur inconnue.");
      }
    })();
  }, [plan, publishableKey]);

  return (
    <div>
      {loading && <p className="text-sm text-gray-500">Chargement du formulaire de paiement…</p>}
      {error && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
      <div id="checkout-form" />
    </div>
  );
}
