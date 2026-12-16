# Paiement Chariow | DataEasy

> Référence unique pour la configuration du paiement (14/12/2026). Stripe a été abandonné : ton pays n'est pas éligible.
> Le contrat d'API ci-dessous vient de la documentation publique de Chariow (chariow.dev). Je n'ai pas pu tester avec
> ton compte Chariow : vérifie chaque point marqué ⚠ dans ton tableau de bord.

## 1. Modèle retenu : pass prépayés

La documentation de Chariow décrit des produits à **prix unique** (`one_time`), à prix libre ou gratuits, mais **aucun
abonnement à prélèvement automatique**. Chaque offre payante est donc vendue comme un **pass d'une durée fixe** :

- paiement confirmé → l'offre est activée jusqu'à une date de fin ;
- rachat du pass de la même offre avant l'échéance → la durée s'ajoute à la date de fin ;
- achat d'une autre offre → nouvelle période qui démarre au paiement (le temps restant n'est pas reporté) ;
- date de fin dépassée → l'espace repasse automatiquement en FREE (dès la première requête suivante).

## 2. À créer dans Chariow (app.chariow.com)

1. **Un produit par pass**, par exemple « DataEasy | Starter 30 jours », prix unique en XOF. Type de produit : ⚠ la doc
   précise que les types `service`, `coaching` et prix libre ne sont **pas** pris en charge par l'API de paiement ; un produit
   `downloadable` ou `license` convient a priori.
2. ⚠ **Rachat** : l'API renvoie `already_purchased` si un client a déjà acheté le produit. Vérifie qu'un même client peut
   racheter le même pass le mois suivant. Sinon, contacte le support Chariow (sujet « [DEV] »), ou crée un produit par période.
3. **Clé API** (Paramètres développeur) avec les portées `checkout.write` et `sales.read` uniquement.
4. **Pulse** (webhook) vers `https://datainsighai.onrender.com/billing/chariow/pulse`, événements `successful.sale`,
   `failed.sale`, `abandoned.sale`. Copie son secret `whsec_...`.

## 3. Configuration (`apps/api/.env`)

```
CHARIOW_API_KEY=sk_...
CHARIOW_PULSE_SECRET=whsec_...
DOMAIN=https://datainsighai.koffimiensie.workers.dev
CHARIOW_OFFERS=[{"id":"starter_30j","plan":"STARTER","days":30,"product_id":"<id ou slug du produit>","label":"Starter - 30 jours","price":"7 000 FCFA","price_note":"environ 11 $","price_note_en":"about $11"},{"id":"pro_30j","plan":"PROFESSIONAL","days":30,"product_id":"...","label":"Professional - 30 jours","price":"14 500 FCFA","price_note":"environ 22 $","price_note_en":"about $22"},{"id":"business_30j","plan":"BUSINESS","days":30,"product_id":"...","label":"Business - 30 jours","price":"31 000 FCFA","price_note":"environ 47 $","price_note_en":"about $47"}]
```

`price` sert uniquement à l'affichage : mets exactement le prix du produit Chariow (c'est Chariow qui encaisse ce prix).
`price_note` (facultatif) s'affiche en petit sous le prix, par exemple l'équivalent approximatif en dollars ; `price_note_en` est sa version pour le site en anglais.
Les pass sont aussi publiés, sans `product_id`, par `GET /billing/offers` pour la page d'accueil.
Tu peux ajouter d'autres durées (90 ou 365 jours) en ajoutant des lignes avec d'autres produits.

Après mise à jour : `alembic upgrade head` (tables `payments`, `pulse_deliveries`, colonne `plan_expires_at`).

## 4. Flux

1. Page **Offre et paiement** : le propriétaire choisit un pass, saisit prénom, nom, pays et téléphone (exigés par Chariow).
2. `POST /billing/checkout` enregistre le paiement puis appelle `POST https://api.chariow.com/v1/checkout` avec
   `product_id`, `email`, `first_name`, `last_name`, `phone{number,country_code}`, `custom_metadata{organization_id,
   payment_id, offer_id}` et `redirect_url = DOMAIN/return?ref=<payment_id>`. `customer_ip` n'est pas envoyé : derrière
   Cloudflare puis Render, l'IP vue par l'API n'est pas celle du client ; Chariow utilise alors le pays du téléphone.
3. Le navigateur est envoyé sur `data.payment.checkout_url` (page Chariow : Mobile Money, carte… selon le pays).
4. Chariow envoie le Pulse `successful.sale`. Le serveur :
   - vérifie `x-chariow-signature` (HMAC-SHA256 du **corps brut**, `sha256=<hex>`, comparaison à temps constant) ;
   - ignore une livraison déjà traitée (`x-pulse-delivery-id`) ;
   - **relit la vente** (`GET /v1/sales/{id}`) et n'active l'offre que si le statut est `completed` ou `settled` et que le
     produit correspond au pass ; une vente ne prolonge l'offre **qu'une fois**, même si le Pulse est rejoué ;
   - en cas d'erreur, répond 500 : Chariow réessaie (5 tentatives sur environ 3 heures). Sur l'offre gratuite de Render,
     l'API se met en veille : la première tentative peut échouer pendant le réveil (~1 min), les suivantes passent. ⚠ Après 5 échecs, Chariow
     **désactive le Pulse** : surveille-le dans le tableau de bord.
5. La page de retour relit aussi la vente : si le Pulse est en retard, c'est elle qui confirme l'activation.

## 5. Vérifié / non vérifié

- ✅ 9 tests (API Chariow simulée au niveau HTTP) : requête de paiement conforme à la doc, champs invalides, `already_purchased`,
  signature invalide refusée, confiance dans l'API plutôt que dans le Pulse, dédoublonnage, rejeu sans double prolongation,
  renouvellement, changement d'offre, produit inattendu refusé puis réessayé, page de retour limitée à son organisation, expiration.
- ❌ Aucun paiement réel ni Pulse réel (pas de clé ici). ⚠ Le format exact des réponses (`data.purchase.id`, statut de la vente
  dans `GET /v1/sales/{id}`) vient des exemples de la doc ; à confirmer au premier essai.
- ❌ Pas de mode test documenté chez Chariow (la doc ne mentionne que des clés `sk_` ou `sk_live_`). Fais un premier essai avec
  un produit à petit prix.
- ❌ Pas de remboursement géré automatiquement ; pas de rappel par e-mail avant l'échéance (pas d'envoi d'e-mails dans l'application).
- Les reçus sont envoyés par Chariow ; l'application affiche l'historique des paiements.

## 6. Retrait de Stripe

Supprimés : `components/StripeCheckout.tsx`, le script Stripe.js, `STRIPE_INTEGRATION_TODO.md`, la dépendance `stripe`, les
variables `STRIPE_*`. Les colonnes et la table Stripe restent en base (historique des migrations), inutilisées. Les objets créés
dans le compte Stripe de test (3 produits, le portail) peuvent être archivés depuis le Dashboard Stripe.

Sources : https://chariow.dev/en/guides/checkout.md — https://chariow.dev/en/guides/pulses.md —
https://chariow.dev/en/guides/pulse-security.md — https://chariow.dev/en/guides/sales.md — https://chariow.dev/en/introduction/authentication.md
