# Intégration Stripe Checkout (formulaire intégré) — DataInsight AI

> **Source de vérité unique** pour la configuration Stripe. Scénario détecté : **B** (aucun appel `checkout.sessions.create`
> n'existait ; un endpoint FastAPI minimal a été ajouté).

## 1. Valeurs à remplacer (`sample_only`)

| Valeur | Où | À faire |
|---|---|---|
| `mode` = `"subscription"` | [apps/api/app/routers/billing.py](apps/api/app/routers/billing.py) (`params`) | Gardé en `subscription` (offres récurrentes). Passer à `"payment"` imposerait de **retirer** `payment_method_collection`. |
| `line_items[].price` | variables `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PROFESSIONAL`, `STRIPE_PRICE_BUSINESS` ([.env.example](.env.example)) | Créer 3 **prix récurrents** dans Stripe (mode test) et coller les `price_...`. Les montants ne sont **pas** définis dans le code. |
| `return_url` | [apps/api/app/routers/billing.py](apps/api/app/routers/billing.py) — `${DOMAIN}/return?session_id={CHECKOUT_SESSION_ID}` | Définir `DOMAIN` (ex. `https://votre-site.pages.dev`). La page [apps/web/app/(app)/return/page.tsx](apps/web/app/(app)/return/page.tsx) existe. |
| Clés `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` | `apps/api/.env` | Clés **de test** (`sk_test_`, `pk_test_`, `whsec_`). |

## 2. Paramètres configurés (`fixed_by_ui`) — ne pas modifier

| Paramètre | Valeur | Fichier |
|---|---|---|
| `ui_mode` | `"form"` | [billing.py](apps/api/app/routers/billing.py) |
| `billing_address_collection` | `"auto"` | idem |
| `phone_number_collection` | `{enabled: false}` | idem |
| `automatic_tax` | `{enabled: false}` | idem |
| `payment_method_collection` | `"always"` (uniquement car `mode="subscription"`) | idem |
| `submit_type` | `"auto"` | idem |
| `integration_identifier` | `"custom_embedded_web_0001"` | idem |
| Version d'API | `2026-03-25.dahlia` (constante `STRIPE_API_VERSION`) | idem |
| Stripe.js | `https://js.stripe.com/dahlia/stripe.js` dans `<head>` | [apps/web/app/layout.tsx](apps/web/app/layout.tsx) |
| Apparence, `initCheckoutFormSdk`, `createForm({layout:'expanded'})`, `loadActions`, `confirm` | selon la spécification | [apps/web/components/StripeCheckout.tsx](apps/web/components/StripeCheckout.tsx) |

Paramètres retirés : **aucun**. Paramètres ajoutés par nous (hors spécification, pour relier Stripe à la base) :
`client_reference_id`, `metadata`, `subscription_data.metadata`, `customer` / `customer_email`.

## 3. Mise en route

1. Ajouter dans `apps/api/.env` les variables de [.env.example](.env.example) (section Stripe). Le serveur lit `STRIPE_*` ; la clé
   publique est **servie par l'API** (`GET /billing/config`) : aucune variable `NEXT_PUBLIC_`/`VITE_` à configurer (évite toute
   incertitude sur le préfixe exposé par le build Cloudflare/vinext).
2. Dépendance : `stripe>=17.1` (déjà dans `apps/api/pyproject.toml`). PowerShell : `.\.venv\Scripts\python.exe -m pip install -e apps/api`.
3. **Migration** : `alembic upgrade head` (colonnes `stripe_customer_id`, `stripe_subscription_id` + table `stripe_events`).
4. Webhook en local : installer la CLI Stripe, `stripe listen --forward-to localhost:8000/billing/webhook`, copier le `whsec_...`
   affiché dans `STRIPE_WEBHOOK_SECRET`. En production : créer un endpoint dans le tableau de bord vers `https://<API>/billing/webhook`
   avec les événements `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`. Le front passe par `/api/...` mais **le webhook doit pointer directement vers l'API** (ou `/api/billing/webhook` via le proxy Next).
5. Redémarrer l'API, ouvrir **Offre et quotas**.

## 4. Fichiers

```
apps/api/app/routers/billing.py                  NOUVEAU  /billing/config, /billing/checkout-session, /billing/webhook
apps/api/migrations/versions/7c1d2e9a4b10_*.py   NOUVEAU  migration
apps/api/tests/test_billing.py                   NOUVEAU  5 tests (sans réseau)
apps/web/components/StripeCheckout.tsx           NOUVEAU  formulaire intégré
apps/web/app/(app)/return/page.tsx               NOUVEAU  page de retour
modifiés : models.py, config.py, main.py, pyproject.toml, billing/page.tsx, layout.tsx, .env.example, README.md
```

## 5. Flux

1. Page Offre → choix d'une offre → `POST /billing/checkout-session {plan}` (authentifié, **propriétaire** uniquement, 409 si abonnement déjà actif) → `{client_secret}`.
2. Le navigateur monte le formulaire Stripe ; le client paie ; redirection vers `/return`.
3. **Le webhook (signature vérifiée, idempotent via `stripe_events`) est le seul à modifier `Organization.plan`.** La page de retour relit seulement `/usage`.
4. Annulation / impayé définitif (`canceled`, `unpaid`, `incomplete_expired`) → retour à `FREE`. `past_due` conserve l'offre (décision de conception, à valider).

## 6. Test

Mode test uniquement. Cartes : `4242 4242 4242 4242` (succès), `4000 0000 0000 9995` (refus, fonds insuffisants), `4000 0025 0000 3155` (3D Secure) — date future, CVC et code postal quelconques. À **vérifier** dans https://docs.stripe.com/testing (je ne les ai pas revérifiés en ligne).

## 7. Ce qui est vérifié / non vérifié

- ✅ 5 tests backend (paramètres de session, signature invalide → 400, cycle de vie d'offre, rejeu idempotent, paiement non réglé sans effet). Les appels Stripe y sont simulés.
- ✅ Migration Alembic montée/descendue/remontée sur SQLite ; `alembic check` sans écart. `next build` et `tsc` OK.
- ❌ **Jamais testé contre le vrai Stripe** (pas de clés ici) : ni le formulaire intégré, ni `initCheckoutFormSdk`/`createForm`/`loadActions` (noms repris de la spécification), ni un vrai webhook. Testez en mode test avant tout.
- ❌ Pas de portail client : changement d'offre, annulation, factures et moyens de paiement ne sont pas gérables par l'utilisateur.
- ❌ Je ne suis pas certain que Stripe accepte un compte marchand pour une société en Côte d'Ivoire : vérifier la liste des pays pris en charge.
- Le SDK installé (17.1.0) utilise par défaut une version d'API plus récente ; on force `2026-03-25.dahlia` par `StripeClient(stripe_version=...)`.
- Les prix par offre ne sont pas affichés dans l'interface (aucun montant inventé).

## 8. Suite

Portail client Stripe, changement d'offre, e-mails de facturation, CinetPay/Paystack via une abstraction `PaymentProvider`, journalisation des échecs de webhook.

Ressources : https://support.stripe.com — https://docs.stripe.com/mcp
