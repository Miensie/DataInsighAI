# DataInsight AI — Phases 1 à 4 MVP (v0.3.0)

Plateforme SaaS d'analyse de données : « De vos données brutes aux décisions intelligentes. »

Cette livraison couvre les **phases 1 à 3 en version réduite**. Tout ce qui est marqué ✅ a été exécuté et testé dans l'environnement de livraison ; rien n'est simulé : les résultats statistiques viennent de SciPy / Statsmodels.

## Statut des fonctionnalités

Légende : ✅ implémenté et testé · 🟡 implémenté, non vérifié complètement · ⛔ non implémenté

| Domaine | Statut | Détail |
|---|---|---|
| Inscription, connexion, déconnexion | ✅ | Argon2, cookies httpOnly, rotation des jetons de rafraîchissement + détection de réutilisation |
| Mot de passe oublié | 🟡 | Flux complet testé (jeton à usage unique, 1 h). **Aucun e-mail n'est envoyé** : en dev le lien est écrit dans les logs ; brancher un fournisseur dans `send_reset_email` |
| Projets (CRUD), historique d'analyses, duplication | ✅ | Duplication = relance avec mêmes paramètres (compte dans le quota) |
| Isolation entre organisations | ✅ | Testée sur toutes les routes de lecture/écriture |
| Quotas et droits par offre (FREE/STARTER/PROFESSIONAL/BUSINESS) | ✅ | Vérifiés côté serveur. Valeurs de `plans.py` à ajuster commercialement |
| Import CSV, XLSX, JSON, Parquet | ✅ | Validation d'extension, signature de fichier, taille par offre ; CSV `;` et Windows-1252 gérés |
| Import XLS (ancien format) | ⛔ | Nécessite `xlrd` |
| Profilage (types, manquants, doublons, aberrants IQR, constantes, formats incohérents) | ✅ | |
| Transformations traçables et annulables | ✅ | 9 opérations (doublons, manquants, imputation, standardisation, min-max, conversion de type, renommage, filtre par plage, **variable calculée** via liste blanche de fonctions — jamais d'évaluation de texte libre). Données d'origine jamais modifiées. Interface de préparation dans le Data Explorer (🟡 non vérifiée visuellement) |
| Statistiques descriptives, corrélations | ✅ | Pearson/Spearman/Kendall |
| Tests : t (Student/Welch), t apparié, ANOVA 1 facteur, post-hoc de Tukey, ANOVA de Welch, ANOVA à deux facteurs (avec interaction), Mann-Whitney, Wilcoxon, Kruskal-Wallis, Friedman, khi-deux, Shapiro-Wilk, Kolmogorov-Smirnov (Lilliefors), Levene, Bartlett | ✅ | Hypothèses, ddl, p-value, taille d'effet, décision, interprétation, vérification des conditions |
| ANOVA à mesures répétées (avec sphéricité), ANOVA à plus de 2 facteurs, post-hoc de Games-Howell, post-hoc non paramétriques, tests de puissance | ⛔ | |
| Régression linéaire multiple (R², R² aj., RMSE, MAE, MSE, MAPE, IC, VIF, Durbin-Watson, Breusch-Pagan, Cook) | ✅ | |
| Régression logistique (odds ratios, IC, pseudo-R²) | ✅ | Évaluation prédictive (ROC, etc.) : ⛔ |
| Intervalles de prédiction | 🟡 | Fonction `predict_linear` testée dans le moteur, non exposée par l'API |
| Régression polynomiale (degré 2 à 5, 1 variable), Ridge, Lasso, Elastic Net (hyperparamètres par validation croisée, coefficients standardisés) | ✅ | Pas de p-values pour les modèles pénalisés (inférence classique non valide). Polynomiale : l'affichage de la courbe est vérifié dans un DOM simulé, pas dans un vrai navigateur |
| Espace « Analyse statistique » (page dédiée + panneau du Data Explorer) : 21 analyses, résultats structurés (hypothèses, conditions, décision, taille d'effet, diagnostics, graphiques), historique, relance, suppression | 🟡 | Offres : les analyses non incluses sont grisées. Rendu visuel non vérifié dans un navigateur |
| Frontend : landing, connexion, tableau de bord, projets, Data Explorer (import par glisser-déposer, profil, aperçu, descriptives) | 🟡 | Compilation TypeScript OK et parcours vérifié par requêtes HTTP via le proxy ; **pas de tests automatisés d'interface**, non vérifié visuellement ni sur mobile |
| Graphiques : histogramme, barres, boîte à moustaches, nuage de points, matrice de corrélation | 🟡 | Données calculées par le moteur (✅ testé, recoupé avec pandas), **rendu non vérifié visuellement** (aucun navigateur disponible à la livraison). Export SVG/PNG codé, jamais essayé. Titre modifiable ; zoom, légende configurable, courbes ROC/calibration, ACP, violin, secteurs, export PDF, tableaux de bord personnalisés : ⛔ |
| Machine Learning supervisé | 🟡 | Régression linéaire, Random Forest et arbres ; classification logistique, Random Forest et arbres ; comparaison sans sélection automatique, split test tenu à l'écart, validation croisée (2–10 plis), imputation des variables explicatives, métriques et importance des variables. Le déploiement Docker utilise Python 3.12. |
| Multivarié, plans d'expériences, chimiométrie | ⛔ | Phases suivantes |
| Paiements Novakou | 🟡 | Checkout hébergé, webhook HMAC signé et échéance mensuelle codés/testés. Liens marchands Render à configurer; aucun paiement réel testé |
| Assistant IA, rapports PDF/Excel/Word | ⛔ | Phases suivantes |
| Migrations Alembic | 🟡 | Montée/descente vérifiées sur SQLite, **pas sur PostgreSQL** |
| Docker Compose | 🟡 | **Jamais lancé** (Docker indisponible à la livraison) |
| Stockage S3 | 🟡 | Code écrit, **jamais testé** |

## Tests réalisés

- Moteur : 38 tests. Valeurs calculées à la main (variance, ANOVA à 1 et 2 facteurs, Friedman, Lilliefors, d de Cohen), recoupements avec SciPy, Statsmodels, NumPy (`lstsq`, `polyfit`), propriétés mathématiques (ridge ne peut pas augmenter la norme des coefficients), reproductibilité.
- API : 28 tests (auth, CSRF, rotation, isolation, quotas, import, transformations, analyses statistiques, webhooks Novakou signés et idempotents, expiration des offres).
- Interface : les 15 types de résultats (tests, régressions, descriptives, corrélations) sont rendus côté serveur à partir de **vrais résultats du moteur** sans erreur ; l'apparence réelle dans un navigateur n'a pas été vérifiée.
- Parcours de bout en bout : API + Next.js démarrés, inscription → projet → import CSV → transformation → analyse via le proxy `/api`.

## Lancer en local (sans Docker)

Prérequis : Python ≥ 3.11, Node ≥ 20.

**Windows (PowerShell)**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e .\packages\engine -e ".\apps\api[dev]"

# API : créer apps\api\.env contenant la ligne  REFRESH_COOKIE_PATH=/api/auth
cd apps\api
python -m uvicorn app.main:app --reload --port 8000

# Frontend (autre terminal)
cd apps\web
npm install
npm run dev          # http://localhost:3000
```

**Linux / macOS**
```bash
python -m venv .venv && source .venv/bin/activate
python -m pip install -e packages/engine -e "apps/api[dev]"
cd apps/api && echo "REFRESH_COOKIE_PATH=/api/auth" > .env
python -m uvicorn app.main:app --reload --port 8000
# autre terminal : cd apps/web && npm install && npm run dev
```

Tests : `python -m pytest` dans `packages/engine`, puis dans `apps/api`.

## Avec Docker (à valider de votre côté)

```bash
cp .env.example .env        # puis changer SECRET_KEY et POSTGRES_PASSWORD
docker compose up --build
```
Si ça échoue, les endroits les plus probables sont : `apps/api/Dockerfile` (chemins de copie), l'URL de connexion PostgreSQL, et la migration Alembic sur PostgreSQL (jamais exécutée).

## Avant toute mise en production

1. `ENV=production`, `SECRET_KEY` aléatoire ≥ 32 caractères, `COOKIE_SECURE=true`, HTTPS devant l'application (le démarrage refuse sinon).
2. Envoi réel des e-mails de réinitialisation.
3. **Limitation du débit** (connexion, inscription, import) : non implémentée.
4. **Limites de ressources des calculs** : les analyses s'exécutent dans le processus de l'API, sans délai maximal ni quota mémoire. Prévoir un worker isolé (file de tâches) avant d'accepter des fichiers volumineux.
5. Validation sur PostgreSQL, test du stockage S3, sauvegardes.
6. Antivirus / analyse des fichiers importés.
7. Journal d'audit : les événements sont écrits en base, aucune interface de consultation.
8. Les modèles ML exportés (joblib/pickle) ne devront **jamais** être rechargés depuis des fichiers fournis par un utilisateur (exécution de code).

## Déploiement du frontend sur Cloudflare (Workers)

Le frontend est compatible avec la méthode « vinext » recommandée par Cloudflare (vérifiée avec `npx vinext check` : 100 % compatible ; build Cloudflare réussi). **vinext est signalé en bêta par Cloudflare** : vérifie sa documentation actuelle.

Dans Cloudflare (Workers Builds) :

| Champ | Valeur |
|---|---|
| Répertoire racine (*Root directory*) | `apps/web` |
| Commande de build | *(vide)* — la commande de déploiement construit elle-même |
| Commande de déploiement | `npm run deploy:vinext` |
| Variable de build `API_URL` | URL HTTPS publique de l'API (ex. `https://api.mondomaine.com`) |

Remarques :
- `API_URL` est **intégrée au build** : si l'adresse de l'API change, il faut redéployer.
- **Sans API hébergée et joignable, la page d'accueil s'affiche mais la connexion échoue.** L'API (FastAPI + PostgreSQL) doit être hébergée ailleurs : je n'ai pas vérifié que ses dépendances scientifiques (pandas, SciPy, Statsmodels) fonctionnent sur Cloudflare.
- Pas de build Docker du frontend : `NEXT_OUTPUT=standalone` y est défini ; sur Cloudflare cette option doit rester absente.
- À vérifier au premier essai : que les cookies de connexion traversent bien le proxy `/api`.

## Paiement

Novakou est le fournisseur retenu. Les montants facturés au client sont des abonnements mensuels en XOF : Starter 5 000, Professional 15 000 et Business 30 000. Novakou annonce une commission de 10 % par vente (soit respectivement 4 500, 13 500 et 27 000 XOF avant autres frais éventuels pour DataInsight AI). Le paiement utilise un lien hébergé par Novakou, créé séparément pour chaque offre; l'application ne manipule aucune donnée de carte et n'a pas besoin de clé API marchand pour ce flux.

Le navigateur revient sur `/billing/return`, mais seul le webhook signé `payment.succeeded` active l'offre. L'API vérifie le HMAC-SHA256 du corps brut, le lien, le montant, la devise et l'adresse e-mail; elle déduplique `paymentRef`. Chaque paiement confirmé donne un mois d'accès. En l'absence de paiement de renouvellement, les droits retombent automatiquement à FREE après la date d'expiration.

### Configuration Novakou et Render

1. Dans Novakou, créer un lien d'abonnement mensuel par offre avec les montants ci-dessus.
2. Pour chaque lien, configurer l'URL de retour `https://datainsighai.koffimiensie.workers.dev/billing/return` et le webhook `https://datainsighai.onrender.com/webhooks/novakou`.
3. Ajouter dans les variables d'environnement Render les identifiants `linkId`, `linkSlug` et le secret `whsec_…` propres à chaque lien :

   - `NOVAKOU_STARTER_LINK_ID`, `NOVAKOU_STARTER_LINK_SLUG`, `NOVAKOU_STARTER_WEBHOOK_SECRET`
   - `NOVAKOU_PROFESSIONAL_LINK_ID`, `NOVAKOU_PROFESSIONAL_LINK_SLUG`, `NOVAKOU_PROFESSIONAL_WEBHOOK_SECRET`
   - `NOVAKOU_BUSINESS_LINK_ID`, `NOVAKOU_BUSINESS_LINK_SLUG`, `NOVAKOU_BUSINESS_WEBHOOK_SECRET`

   Les secrets webhook ne doivent jamais être ajoutés au dépôt ni au frontend. Ne pas partager les identifiants secrets dans le chat.
4. Exécuter `alembic upgrade head` sur Render pour ajouter la date d'expiration et l'historique idempotent des paiements.
5. Tester chaque offre avec une transaction réelle ou le mode de test Novakou, et vérifier que le webhook arrive avec la même adresse e-mail que le compte DataInsight AI.

Un forfait payant actif bloque un second achat depuis DataInsight AI pour éviter les doubles abonnements. Les annulations se gèrent dans Novakou; l'accès reste actif jusqu'à l'expiration déjà payée.

## Structure

```
apps/api         FastAPI, SQLAlchemy, Alembic, tests
apps/web         Next.js (App Router), Tailwind
packages/engine  Moteur scientifique indépendant et testé
docs/            Architecture
```

## Prochaines étapes proposées

1. Prédictions sur nouvelles observations, persistance et export sûrs des modèles.
2. ANOVA à mesures répétées, post-hoc de Games-Howell ; Q-Q plot des résidus ; analyse de puissance.
3. Rapports PDF/Excel (les analyses sont déjà stockées avec leurs paramètres et la version du moteur).
4. Worker de calcul isolé + Assistant IA multi-fournisseurs, puis rapports PDF/Excel/Word.

## Réinitialisation du mot de passe

Pages : `/forgot-password` (demande) et `/reset-password?token=…` (nouveau mot de passe), lien « Mot de passe oublié ? » sur la page de connexion.
**Aucun e-mail n'est encore envoyé** : en développement, le lien apparaît dans le terminal de l'API (ligne `[DEV] Lien de réinitialisation…`). Avant la mise en ligne, brancher un fournisseur d'e-mail dans `send_reset_email` (`apps/api/app/routers/auth.py`).
